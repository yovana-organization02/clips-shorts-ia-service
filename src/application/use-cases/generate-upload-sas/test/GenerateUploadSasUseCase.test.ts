import { ValidationError } from '../../../../domain/errors/DomainError';
import type { BlobStoragePort } from '../../../../domain/ports/BlobStoragePort';
import { GenerateUploadSasUseCase } from '../GenerateUploadSasUseCase';
import {
  EXPECTED_BLOB_NAME,
  EXPIRES_IN_MINUTES,
  FIXED_NOW_MS,
  RAW_CONTAINER,
  SAS_EXPIRES_AT,
  SAS_URL,
  VALID_INPUT,
} from './constants';

describe('GenerateUploadSasUseCase', () => {
  let blobStorage: jest.Mocked<BlobStoragePort>;
  let useCase: GenerateUploadSasUseCase;

  beforeEach(() => {
    blobStorage = {
      generateSasUrl: jest.fn().mockResolvedValue({ url: SAS_URL, expiresAt: SAS_EXPIRES_AT }),
      getBlobProperties: jest.fn(),
      downloadToFile: jest.fn(),
      uploadFromFile: jest.fn(),
    };
    useCase = new GenerateUploadSasUseCase({
      blobStorage,
      rawContainer: RAW_CONTAINER,
      expiresInMinutes: EXPIRES_IN_MINUTES,
      clock: () => FIXED_NOW_MS,
    });
  });

  it('genera una SAS de escritura (cw) en el contenedor de videos originales', async () => {
    const result = await useCase.execute(VALID_INPUT);

    expect(blobStorage.generateSasUrl).toHaveBeenCalledWith({
      containerName: RAW_CONTAINER,
      blobName: EXPECTED_BLOB_NAME,
      permissions: 'cw',
      expiresInMinutes: EXPIRES_IN_MINUTES,
      contentType: 'video/mp4',
    });
    expect(result).toEqual({
      uploadUrl: SAS_URL,
      blobName: EXPECTED_BLOB_NAME,
      containerName: RAW_CONTAINER,
      expiresAt: SAS_EXPIRES_AT.toISOString(),
    });
  });

  it('usa "anonymous" cuando no llega userId', async () => {
    const result = await useCase.execute({ fileName: 'a.webm', contentType: 'video/webm' });
    expect(result.blobName).toBe(`anonymous/${FIXED_NOW_MS}-a.webm`);
  });

  it('sanitiza el nombre del archivo y el userId', async () => {
    const result = await useCase.execute({
      fileName: 'C:\\videos\\Mi vídeo final!!.mov',
      contentType: 'video/quicktime',
      userId: 'usr/../123',
    });
    expect(result.blobName).toBe(`usr123/${FIXED_NOW_MS}-Mi-video-final-.mov`);
  });

  it('aplica 15 minutos de expiración por defecto', async () => {
    const defaultUseCase = new GenerateUploadSasUseCase({ blobStorage, rawContainer: RAW_CONTAINER });
    await defaultUseCase.execute(VALID_INPUT);
    expect(blobStorage.generateSasUrl).toHaveBeenCalledWith(expect.objectContaining({ expiresInMinutes: 15 }));
  });

  it.each([
    [{ fileName: 'a.avi', contentType: 'video/avi' }, 'INVALID_CONTENT_TYPE'],
    [{ contentType: 'video/mp4' }, 'INVALID_FILE_NAME'],
    [{ fileName: 123, contentType: 'video/mp4' }, 'INVALID_FILE_NAME'],
    [{ fileName: '...', contentType: 'video/mp4' }, 'INVALID_FILE_NAME'],
    [undefined, 'INVALID_FILE_NAME'],
  ])('rechaza la entrada %j con %s sin llamar al storage', async (input, code) => {
    const promise = useCase.execute(input);

    await expect(promise).rejects.toBeInstanceOf(ValidationError);
    await expect(promise).rejects.toMatchObject({ code });
    expect(blobStorage.generateSasUrl).not.toHaveBeenCalled();
  });

  it('propaga los errores del storage', async () => {
    blobStorage.generateSasUrl.mockRejectedValueOnce(new Error('azure caído'));
    await expect(useCase.execute(VALID_INPUT)).rejects.toThrow('azure caído');
  });
});
