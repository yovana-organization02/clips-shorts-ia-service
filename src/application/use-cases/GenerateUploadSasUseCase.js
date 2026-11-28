'use strict';

const VideoUpload = require('../../domain/entities/VideoUpload');

/**
 * Genera una SAS de escritura (create + write) para que el frontend
 * suba el video original directamente a Azure Blob Storage.
 */
class GenerateUploadSasUseCase {
  constructor({ blobStorage, rawContainer, expiresInMinutes = 15, clock = () => Date.now() }) {
    this.blobStorage = blobStorage;
    this.rawContainer = rawContainer;
    this.expiresInMinutes = expiresInMinutes;
    this.clock = clock;
  }

  async execute({ fileName, contentType, userId } = {}) {
    const upload = new VideoUpload({ fileName, contentType, userId });
    const blobName = upload.buildBlobName(this.clock());

    const { url, expiresAt } = await this.blobStorage.generateSasUrl({
      containerName: this.rawContainer,
      blobName,
      permissions: 'cw',
      expiresInMinutes: this.expiresInMinutes,
      contentType: upload.contentType,
    });

    return {
      uploadUrl: url,
      blobName,
      containerName: this.rawContainer,
      expiresAt: expiresAt.toISOString(),
    };
  }
}

module.exports = GenerateUploadSasUseCase;
