import { NotFoundError, ValidationError } from '../../../domain/errors/DomainError';
import type { BlobStoragePort } from '../../../domain/ports/BlobStoragePort';

export const DOWNLOAD_SAS_LIMITS = Object.freeze({ min: 5, max: 1440, default: 60 });

export interface GetClipDownloadSasInput {
  clipBlobName?: unknown;
  expiresInMinutes?: unknown;
}

export interface GetClipDownloadSasOutput {
  clipBlobName: string;
  downloadUrl: string;
  expiresAt: string;
}

export interface GetClipDownloadSasDeps {
  blobStorage: BlobStoragePort;
  clipsContainer: string;
}

/** Genera (o renueva) una SAS de solo lectura para descargar un clip. */
export class GetClipDownloadSasUseCase {
  private readonly blobStorage: BlobStoragePort;
  private readonly clipsContainer: string;

  constructor({ blobStorage, clipsContainer }: GetClipDownloadSasDeps) {
    this.blobStorage = blobStorage;
    this.clipsContainer = clipsContainer;
  }

  async execute({ clipBlobName, expiresInMinutes }: GetClipDownloadSasInput = {}): Promise<GetClipDownloadSasOutput> {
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

    return { clipBlobName, downloadUrl: url, expiresAt: expiresAt.toISOString() };
  }
}

function parseExpires(value: unknown): number {
  if (value === undefined || value === null || value === '') return DOWNLOAD_SAS_LIMITS.default;
  const minutes = Number(value);
  if (!Number.isInteger(minutes) || minutes < DOWNLOAD_SAS_LIMITS.min || minutes > DOWNLOAD_SAS_LIMITS.max) {
    throw new ValidationError(
      'INVALID_EXPIRES',
      `expiresInMinutes debe ser un entero entre ${DOWNLOAD_SAS_LIMITS.min} y ${DOWNLOAD_SAS_LIMITS.max}.`,
    );
  }
  return minutes;
}
