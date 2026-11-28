'use strict';

const GetClipDownloadSasUseCase = require('../../../src/application/use-cases/GetClipDownloadSasUseCase');
const { createFakeBlobStorage } = require('../../helpers/fakes');

describe('GetClipDownloadSasUseCase', () => {
  const clipBlobName = 'anonymous/1732789000-podcast/clip_1.mp4';

  const build = () => {
    const blobStorage = createFakeBlobStorage({ [`viral-clips/${clipBlobName}`]: 2048 });
    return { blobStorage, useCase: new GetClipDownloadSasUseCase({ blobStorage, clipsContainer: 'viral-clips' }) };
  };

  it('genera una SAS de solo lectura con 60 minutos por defecto', async () => {
    const { useCase, blobStorage } = build();

    const result = await useCase.execute({ clipBlobName });

    expect(blobStorage.generateSasUrl).toHaveBeenCalledWith({
      containerName: 'viral-clips',
      blobName: clipBlobName,
      permissions: 'r',
      expiresInMinutes: 60,
    });
    expect(result).toEqual({
      clipBlobName,
      downloadUrl: expect.stringContaining('sp=r'),
      expiresAt: '2026-11-28T11:00:00.000Z',
    });
  });

  it('acepta expiresInMinutes como string de query', async () => {
    const { useCase, blobStorage } = build();
    await useCase.execute({ clipBlobName, expiresInMinutes: '120' });
    expect(blobStorage.generateSasUrl).toHaveBeenCalledWith(expect.objectContaining({ expiresInMinutes: 120 }));
  });

  it.each(['4', '1441', '10.5', 'abc'])('rechaza expiresInMinutes=%s', async (value) => {
    const { useCase } = build();
    await expect(useCase.execute({ clipBlobName, expiresInMinutes: value })).rejects.toMatchObject({
      code: 'INVALID_EXPIRES',
      kind: 'VALIDATION',
    });
  });

  it.each([undefined, '', '../secret.mp4'])('rechaza clipBlobName inválido (%s)', async (value) => {
    const { useCase } = build();
    await expect(useCase.execute({ clipBlobName: value })).rejects.toMatchObject({ code: 'INVALID_CLIP_BLOB_NAME' });
  });

  it('lanza NOT_FOUND si el clip no existe', async () => {
    const { useCase, blobStorage } = build();
    await expect(useCase.execute({ clipBlobName: 'otro/clip.mp4' })).rejects.toMatchObject({
      code: 'CLIP_NOT_FOUND',
      kind: 'NOT_FOUND',
    });
    expect(blobStorage.generateSasUrl).not.toHaveBeenCalled();
  });
});
