import {
  BlobSASPermissions,
  BlobServiceClient,
  SASProtocol,
  StorageSharedKeyCredential,
  generateBlobSASQueryParameters,
} from '@azure/storage-blob';
import { ExternalServiceError } from '../../domain/errors/DomainError';
import type {
  BlobProperties,
  BlobStoragePort,
  GenerateSasParams,
  SignedUrl,
} from '../../domain/ports/BlobStoragePort';

const CLOCK_SKEW_MS = 5 * 60 * 1000;

export interface AzureBlobStorageOptions {
  accountName: string;
  accountKey: string;
  /** Endpoint personalizado (p. ej. Azurite). Por defecto https://<cuenta>.blob.core.windows.net */
  blobEndpoint?: string;
}

export class AzureBlobStorageAdapter implements BlobStoragePort {
  private readonly credential: StorageSharedKeyCredential;
  private readonly endpoint: string;
  private readonly client: BlobServiceClient;

  constructor({ accountName, accountKey, blobEndpoint }: AzureBlobStorageOptions) {
    this.credential = new StorageSharedKeyCredential(accountName, accountKey);
    this.endpoint = (blobEndpoint || `https://${accountName}.blob.core.windows.net`).replace(/\/+$/, '');
    this.client = new BlobServiceClient(this.endpoint, this.credential);
  }

  async generateSasUrl({
    containerName,
    blobName,
    permissions,
    expiresInMinutes,
    contentType,
  }: GenerateSasParams): Promise<SignedUrl> {
    const now = Date.now();
    const expiresOn = new Date(now + expiresInMinutes * 60 * 1000);

    const sas = generateBlobSASQueryParameters(
      {
        containerName,
        blobName,
        permissions: BlobSASPermissions.parse(permissions),
        startsOn: new Date(now - CLOCK_SKEW_MS),
        expiresOn,
        protocol: this.endpoint.startsWith('https') ? SASProtocol.Https : SASProtocol.HttpsAndHttp,
        contentType,
      },
      this.credential,
    ).toString();

    const encodedBlob = blobName.split('/').map(encodeURIComponent).join('/');
    return { url: `${this.endpoint}/${containerName}/${encodedBlob}?${sas}`, expiresAt: expiresOn };
  }

  async getBlobProperties(containerName: string, blobName: string): Promise<BlobProperties | null> {
    try {
      const props = await this.blob(containerName, blobName).getProperties();
      return { sizeBytes: props.contentLength ?? 0, contentType: props.contentType };
    } catch (error) {
      if ((error as { statusCode?: number })?.statusCode === 404) return null;
      throw new ExternalServiceError('AZURE_STORAGE_ERROR', 'No se pudo consultar el blob en Azure Storage.', error);
    }
  }

  async downloadToFile(containerName: string, blobName: string, localPath: string): Promise<void> {
    try {
      await this.blob(containerName, blobName).downloadToFile(localPath);
    } catch (error) {
      throw new ExternalServiceError('AZURE_STORAGE_ERROR', 'No se pudo descargar el blob desde Azure Storage.', error);
    }
  }

  async uploadFromFile(containerName: string, blobName: string, localPath: string, contentType: string): Promise<void> {
    try {
      await this.blob(containerName, blobName).uploadFile(localPath, {
        blobHTTPHeaders: { blobContentType: contentType },
      });
    } catch (error) {
      throw new ExternalServiceError('AZURE_STORAGE_ERROR', 'No se pudo subir el clip a Azure Storage.', error);
    }
  }

  private blob(containerName: string, blobName: string) {
    return this.client.getContainerClient(containerName).getBlockBlobClient(blobName);
  }
}
