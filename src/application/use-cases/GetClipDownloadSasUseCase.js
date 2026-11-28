'use strict';

const { ValidationError, NotFoundError } = require('../../domain/errors/DomainError');

const MIN_EXPIRES = 5;
const MAX_EXPIRES = 1440;
const DEFAULT_EXPIRES = 60;

/**
 * Genera (o renueva) una SAS de solo lectura para descargar un clip.
 */
class GetClipDownloadSasUseCase {
  constructor({ blobStorage, clipsContainer }) {
    this.blobStorage = blobStorage;
    this.clipsContainer = clipsContainer;
  }

  async execute({ clipBlobName, expiresInMinutes } = {}) {
    if (!clipBlobName || typeof clipBlobName !== 'string') {
      throw new ValidationError('INVALID_CLIP_BLOB_NAME', 'clipBlobName es obligatorio.');
    }
    if (clipBlobName.includes('..')) {
      throw new ValidationError('INVALID_CLIP_BLOB_NAME', 'clipBlobName contiene una ruta no permitida.');
    }

    const minutes = parseExpires(expiresInMinutes);

    const properties = await this.blobStorage.getBlobProperties(this.clipsContainer, clipBlobName);
    if (!properties) {
      throw new NotFoundError('CLIP_NOT_FOUND', `El clip '${clipBlobName}' no existe en el contenedor.`);
    }

    const { url, expiresAt } = await this.blobStorage.generateSasUrl({
      containerName: this.clipsContainer,
      blobName: clipBlobName,
      permissions: 'r',
      expiresInMinutes: minutes,
    });

    return {
      clipBlobName,
      downloadUrl: url,
      expiresAt: expiresAt.toISOString(),
    };
  }
}

function parseExpires(value) {
  if (value === undefined || value === null || value === '') return DEFAULT_EXPIRES;
  const minutes = Number(value);
  if (!Number.isInteger(minutes) || minutes < MIN_EXPIRES || minutes > MAX_EXPIRES) {
    throw new ValidationError(
      'INVALID_EXPIRES',
      `expiresInMinutes debe ser un entero entre ${MIN_EXPIRES} y ${MAX_EXPIRES}.`,
    );
  }
  return minutes;
}

module.exports = GetClipDownloadSasUseCase;
