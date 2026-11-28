'use strict';

const {
  BlobServiceClient,
  StorageSharedKeyCredential,
  BlobSASPermissions,
  SASProtocol,
  generateBlobSASQueryParameters,
} = require('@azure/storage-blob');
const BlobStoragePort = require('../../domain/ports/BlobStoragePort');
const { ExternalServiceError } = require('../../domain/errors/DomainError');

const CLOCK_SKEW_MS = 5 * 60 * 1000;

class AzureBlobStorageAdapter extends BlobStoragePort {
  /**
   * @param {{accountName: string, accountKey: string, blobEndpoint?: string,
   *          blobServiceClient?: BlobServiceClient, clock?: () => number}} options
   */
  constructor({ accountName, accountKey, blobEndpoint, blobServiceClient, clock = () => Date.now() }) {
    super();
    this.credential = new StorageSharedKeyCredential(accountName, accountKey);
    this.endpoint = (blobEndpoint || `https://${accountName}.blob.core.windows.net`).replace(/\/+$/, '');
    this.client = blobServiceClient || new BlobServiceClient(this.endpoint, this.credential);
    this.clock = clock;
  }

  async generateSasUrl({ containerName, blobName, permissions, expiresInMinutes, contentType }) {
    const now = this.clock();
    const startsOn = new Date(now - CLOCK_SKEW_MS);
    const expiresOn = new Date(now + expiresInMinutes * 60 * 1000);

    const sas = generateBlobSASQueryParameters(
      {
        containerName,
        blobName,
        permissions: BlobSASPermissions.parse(permissions),
        startsOn,
        expiresOn,
        protocol: this.endpoint.startsWith('https') ? SASProtocol.Https : SASProtocol.HttpsAndHttp,
        ...(contentType ? { contentType } : {}),
      },
      this.credential,
    ).toString();

    const encodedBlob = blobName.split('/').map(encodeURIComponent).join('/');
    return {
      url: `${this.endpoint}/${containerName}/${encodedBlob}?${sas}`,
      expiresAt: expiresOn,
    };
  }

  async getBlobProperties(containerName, blobName) {
    try {
      const props = await this.#blob(containerName, blobName).getProperties();
      return { sizeBytes: props.contentLength ?? 0, contentType: props.contentType };
    } catch (error) {
      if (error?.statusCode === 404) return null;
      throw wrap('AZURE_STORAGE_ERROR', 'No se pudo consultar el blob en Azure Storage.', error);
    }
  }

  async downloadToFile(containerName, blobName, localPath) {
    try {
      await this.#blob(containerName, blobName).downloadToFile(localPath);
    } catch (error) {
      throw wrap('AZURE_STORAGE_ERROR', 'No se pudo descargar el blob desde Azure Storage.', error);
    }
  }

  async uploadFromFile(containerName, blobName, localPath, contentType) {
    try {
      await this.#blob(containerName, blobName).uploadFile(localPath, {
        blobHTTPHeaders: { blobContentType: contentType },
      });
    } catch (error) {
      throw wrap('AZURE_STORAGE_ERROR', 'No se pudo subir el clip a Azure Storage.', error);
    }
  }

  #blob(containerName, blobName) {
    return this.client.getContainerClient(containerName).getBlockBlobClient(blobName);
  }
}

function wrap(code, message, cause) {
  return new ExternalServiceError(code, message, cause);
}

module.exports = AzureBlobStorageAdapter;
