/** Permisos SAS: r = lectura, c = crear, w = escribir. */
export type SasPermissions = 'r' | 'cw';

export interface GenerateSasParams {
  containerName: string;
  blobName: string;
  permissions: SasPermissions;
  expiresInMinutes: number;
  contentType?: string;
}

export interface SignedUrl {
  url: string;
  expiresAt: Date;
}

export interface BlobProperties {
  sizeBytes: number;
  contentType?: string;
}

/** Contrato para el almacenamiento de blobs (Azure Blob Storage u otro). */
export interface BlobStoragePort {
  generateSasUrl(params: GenerateSasParams): Promise<SignedUrl>;
  /** Devuelve null si el blob no existe. */
  getBlobProperties(containerName: string, blobName: string): Promise<BlobProperties | null>;
  downloadToFile(containerName: string, blobName: string, localPath: string): Promise<void>;
  uploadFromFile(containerName: string, blobName: string, localPath: string, contentType: string): Promise<void>;
}
