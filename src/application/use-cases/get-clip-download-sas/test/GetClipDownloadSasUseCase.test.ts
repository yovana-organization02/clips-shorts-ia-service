import type { BlobStoragePort } from '../../../../domain/ports/BlobStoragePort';
import { GetClipDownloadSasUseCase } from '../GetClipDownloadSasUseCase';
import { CLIP_BLOB_NAME, CLIPS_CONTAINER, EXISTING_CLIP_PROPERTIES, SAS_EXPIRES_AT, SAS_URL } from './constants';

describe('GetClipDownloadSasUseCase', () => {
  let blobStorage: jest.Mocked<BlobStoragePort>;
  let useCase: GetClipDownloadSasUseCase;

  beforeEach(() => {
    blobStorage = {
      generateSasUrl: jest.fn().mockResolvedValue({ url: SAS_URL, expiresAt: SAS_EXPIRES_AT }),
      getBlobProperties: jest.fn().mockResolvedValue(EXISTING_CLIP_PROPERTIES),
      downloadToFile: jest.fn(),
      uploadFromFile: jest.fn(),
    };
    useCase = new GetClipDownloadSasUseCase({ blobStorage, clipsContainer: CLIPS_CONTAINER });
  });

  it('genera una SAS de solo lectura con 60 minutos por defecto', async () => {
    const result = await useCase.execute({ clipBlobName: CLIP_BLOB_NAME });

    expect(blobStorage.getBlobProperties).toHaveBeenCalledWith(CLIPS_CONTAINER, CLIP_BLOB_NAME);
    expect(blobStorage.generateSasUrl).toHaveBeenCalledWith({
      containerName: CLIPS_CONTAINER,
      blobName: CLIP_BLOB_NAME,
      permissions: 'r',
      expiresInMinutes: 60,
    });
    expect(result).toEqual({
      clipBlobName: CLIP_BLOB_NAME,
      downloadUrl: SAS_URL,
      expiresAt: SAS_EXPIRES_AT.toISOString(),
    });
  });

  it.each([
    ['120', 120],
    [5, 5],
    [1440, 1440],
    ['', 60],
  ])('acepta expiresInMinutes=%p (→ %p)', async (value, expected) => {
    await useCase.execute({ clipBlobName: CLIP_BLOB_NAME, expiresInMinutes: value });
    expect(blobStorage.generateSasUrl).toHaveBeenCalledWith(expect.objectContaining({ expiresInMinutes: expected }));
  });

  it.each(['4', '1441', '10.5', 'abc'])('rechaza expiresInMinutes=%p', async (value) => {
    await expect(useCase.execute({ clipBlobName: CLIP_BLOB_NAME, expiresInMinutes: value })).rejects.toMatchObject({
      code: 'INVALID_EXPIRES',
      kind: 'VALIDATION',
    });
    expect(blobStorage.getBlobProperties).not.toHaveBeenCalled();
  });

  it.each([undefined, '', 42, '../secret.mp4'])('rechaza clipBlobName inválido (%p)', async (value) => {
    await expect(useCase.execute({ clipBlobName: value })).rejects.toMatchObject({ code: 'INVALID_CLIP_BLOB_NAME' });
  });

  it('rechaza una petición sin datos', async () => {
    await expect(useCase.execute()).rejects.toMatchObject({ code: 'INVALID_CLIP_BLOB_NAME' });
  });

  it('lanza CLIP_NOT_FOUND si el clip no existe y no firma nada', async () => {
    blobStorage.getBlobProperties.mockResolvedValueOnce(null);

    await expect(useCase.execute({ clipBlobName: CLIP_BLOB_NAME })).rejects.toMatchObject({
      code: 'CLIP_NOT_FOUND',
      kind: 'NOT_FOUND',
    });
    expect(blobStorage.generateSasUrl).not.toHaveBeenCalled();
  });
});
