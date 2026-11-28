import { VideoUpload } from '../../../domain/entities/VideoUpload';
import type { BlobStoragePort } from '../../../domain/ports/BlobStoragePort';

export interface GenerateUploadSasInput {
  fileName?: unknown;
  contentType?: unknown;
  userId?: unknown;
}

export interface GenerateUploadSasOutput {
  uploadUrl: string;
  blobName: string;
  containerName: string;
  expiresAt: string;
}

export interface GenerateUploadSasDeps {
  blobStorage: BlobStoragePort;
  rawContainer: string;
  expiresInMinutes?: number;
  clock?: () => number;
}

/**
 * Genera una SAS de escritura (create + write) para que el frontend
 * suba el video original directamente a Azure Blob Storage.
 */
export class GenerateUploadSasUseCase {
  private readonly blobStorage: BlobStoragePort;
  private readonly rawContainer: string;
  private readonly expiresInMinutes: number;
  private readonly clock: () => number;

  constructor({ blobStorage, rawContainer, expiresInMinutes = 15, clock = Date.now }: GenerateUploadSasDeps) {
    this.blobStorage = blobStorage;
    this.rawContainer = rawContainer;
    this.expiresInMinutes = expiresInMinutes;
    this.clock = clock;
  }

  async execute(input: GenerateUploadSasInput = {}): Promise<GenerateUploadSasOutput> {
    const upload = new VideoUpload(input);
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
