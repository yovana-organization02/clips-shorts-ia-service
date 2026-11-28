'use strict';

/* eslint-disable no-unused-vars */

/**
 * Contrato para el almacenamiento de blobs (Azure Blob Storage u otro).
 * Las implementaciones concretas viven en infrastructure/.
 */
class BlobStoragePort {
  /**
   * Genera una URL firmada temporal.
   * @param {{containerName: string, blobName: string, permissions: string,
   *          expiresInMinutes: number, contentType?: string}} params
   * @returns {Promise<{url: string, expiresAt: Date}>}
   */
  async generateSasUrl(params) {
    throw new Error('BlobStoragePort.generateSasUrl no implementado');
  }

  /**
   * @returns {Promise<{sizeBytes: number, contentType?: string} | null>} null si no existe
   */
  async getBlobProperties(containerName, blobName) {
    throw new Error('BlobStoragePort.getBlobProperties no implementado');
  }

  async downloadToFile(containerName, blobName, localPath) {
    throw new Error('BlobStoragePort.downloadToFile no implementado');
  }

  async uploadFromFile(containerName, blobName, localPath, contentType) {
    throw new Error('BlobStoragePort.uploadFromFile no implementado');
  }
}

module.exports = BlobStoragePort;
