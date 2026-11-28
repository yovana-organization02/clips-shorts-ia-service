'use strict';

const GenerateUploadSasUseCase = require('../../../src/application/use-cases/GenerateUploadSasUseCase');
const { ValidationError } = require('../../../src/domain/errors/DomainError');
const { createFakeBlobStorage } = require('../../helpers/fakes');

describe('GenerateUploadSasUseCase', () => {
  const build = (blobStorage = createFakeBlobStorage()) => ({
    blobStorage,
    useCase: new GenerateUploadSasUseCase({
      blobStorage,
      rawContainer: 'raw-videos',
      expiresInMinutes: 15,
      clock: () => 1732789000000,
    }),
  });

  it('devuelve una SAS de escritura (cw) para el contenedor de videos originales', async () => {
    const { useCase, blobStorage } = build();

    const result = await useCase.execute({
      fileName: 'podcast.mp4',
      contentType: 'video/mp4',
      userId: '550e8400',
    });

    expect(blobStorage.generateSasUrl).toHaveBeenCalledWith({
      containerName: 'raw-videos',
      blobName: '550e8400/1732789000000-podcast.mp4',
      permissions: 'cw',
      expiresInMinutes: 15,
      contentType: 'video/mp4',
    });
    expect(result).toEqual({
      uploadUrl: expect.stringContaining('sp=cw'),
      blobName: '550e8400/1732789000000-podcast.mp4',
      containerName: 'raw-videos',
      expiresAt: '2026-11-28T10:15:00.000Z',
    });
  });

  it('rechaza un tipo MIME no permitido sin llamar al storage', async () => {
    const { useCase, blobStorage } = build();
    await expect(useCase.execute({ fileName: 'a.avi', contentType: 'video/avi' })).rejects.toThrow(ValidationError);
    expect(blobStorage.generateSasUrl).not.toHaveBeenCalled();
  });

  it('rechaza una petición sin datos', async () => {
    const { useCase } = build();
    await expect(useCase.execute()).rejects.toMatchObject({ code: 'INVALID_FILE_NAME' });
  });
});
