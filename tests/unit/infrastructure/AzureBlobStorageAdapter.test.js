'use strict';

const AzureBlobStorageAdapter = require('../../../src/infrastructure/storage/AzureBlobStorageAdapter');
const { ExternalServiceError } = require('../../../src/domain/errors/DomainError');

const ACCOUNT_KEY = Buffer.from('k'.repeat(64)).toString('base64');
const NOW = Date.UTC(2026, 10, 28, 10, 0, 0);

function buildAdapter({ blockBlobClient = {}, blobEndpoint } = {}) {
  const getBlockBlobClient = jest.fn(() => blockBlobClient);
  const getContainerClient = jest.fn(() => ({ getBlockBlobClient }));
  const adapter = new AzureBlobStorageAdapter({
    accountName: 'micuenta',
    accountKey: ACCOUNT_KEY,
    blobEndpoint,
    blobServiceClient: { getContainerClient },
    clock: () => NOW,
  });
  return { adapter, getContainerClient, getBlockBlobClient };
}

describe('AzureBlobStorageAdapter', () => {
  describe('generateSasUrl', () => {
    it('genera una URL firmada con permisos, expiración y content-type', async () => {
      const { adapter } = buildAdapter();

      const { url, expiresAt } = await adapter.generateSasUrl({
        containerName: 'raw-videos',
        blobName: 'anonymous/123-mi video.mp4',
        permissions: 'cw',
        expiresInMinutes: 15,
        contentType: 'video/mp4',
      });

      const parsed = new URL(url);
      expect(parsed.origin).toBe('https://micuenta.blob.core.windows.net');
      expect(parsed.pathname).toBe('/raw-videos/anonymous/123-mi%20video.mp4');
      expect(parsed.searchParams.get('sp')).toBe('cw');
      expect(parsed.searchParams.get('sr')).toBe('b');
      expect(parsed.searchParams.get('spr')).toBe('https');
      expect(parsed.searchParams.get('rsct')).toBe('video/mp4');
      expect(parsed.searchParams.get('sig')).toBeTruthy();
      expect(expiresAt.toISOString()).toBe('2026-11-28T10:15:00.000Z');
    });

    it('permite http con un endpoint personalizado (Azurite)', async () => {
      const { adapter } = buildAdapter({ blobEndpoint: 'http://127.0.0.1:10000/devstoreaccount1/' });
      const { url } = await adapter.generateSasUrl({
        containerName: 'viral-clips',
        blobName: 'a/clip_1.mp4',
        permissions: 'r',
        expiresInMinutes: 60,
      });
      expect(url.startsWith('http://127.0.0.1:10000/devstoreaccount1/viral-clips/a/clip_1.mp4?')).toBe(true);
      expect(new URL(url).searchParams.get('spr')).toBe('https,http');
      expect(new URL(url).searchParams.get('rsct')).toBeNull();
    });
  });

  describe('getBlobProperties', () => {
    it('devuelve el tamaño del blob', async () => {
      const getProperties = jest.fn().mockResolvedValue({ contentLength: 2048, contentType: 'video/mp4' });
      const { adapter, getContainerClient, getBlockBlobClient } = buildAdapter({ blockBlobClient: { getProperties } });

      await expect(adapter.getBlobProperties('raw-videos', 'a.mp4')).resolves.toEqual({
        sizeBytes: 2048,
        contentType: 'video/mp4',
      });
      expect(getContainerClient).toHaveBeenCalledWith('raw-videos');
      expect(getBlockBlobClient).toHaveBeenCalledWith('a.mp4');
    });

    it('devuelve null cuando Azure responde 404', async () => {
      const getProperties = jest.fn().mockRejectedValue(Object.assign(new Error('not found'), { statusCode: 404 }));
      const { adapter } = buildAdapter({ blockBlobClient: { getProperties } });
      await expect(adapter.getBlobProperties('raw-videos', 'x.mp4')).resolves.toBeNull();
    });

    it('envuelve otros errores como ExternalServiceError', async () => {
      const getProperties = jest.fn().mockRejectedValue(Object.assign(new Error('boom'), { statusCode: 500 }));
      const { adapter } = buildAdapter({ blockBlobClient: { getProperties } });
      await expect(adapter.getBlobProperties('raw-videos', 'x.mp4')).rejects.toBeInstanceOf(ExternalServiceError);
    });
  });

  describe('downloadToFile / uploadFromFile', () => {
    it('delegan en el SDK', async () => {
      const blockBlobClient = { downloadToFile: jest.fn(), uploadFile: jest.fn() };
      const { adapter } = buildAdapter({ blockBlobClient });

      await adapter.downloadToFile('raw-videos', 'a.mp4', '/tmp/a.mp4');
      await adapter.uploadFromFile('viral-clips', 'a/clip_1.mp4', '/tmp/clip_1.mp4', 'video/mp4');

      expect(blockBlobClient.downloadToFile).toHaveBeenCalledWith('/tmp/a.mp4');
      expect(blockBlobClient.uploadFile).toHaveBeenCalledWith('/tmp/clip_1.mp4', {
        blobHTTPHeaders: { blobContentType: 'video/mp4' },
      });
    });

    it('envuelven los errores del SDK', async () => {
      const blockBlobClient = {
        downloadToFile: jest.fn().mockRejectedValue(new Error('x')),
        uploadFile: jest.fn().mockRejectedValue(new Error('y')),
      };
      const { adapter } = buildAdapter({ blockBlobClient });
      await expect(adapter.downloadToFile('c', 'b', '/p')).rejects.toMatchObject({ code: 'AZURE_STORAGE_ERROR' });
      await expect(adapter.uploadFromFile('c', 'b', '/p', 'video/mp4')).rejects.toMatchObject({ code: 'AZURE_STORAGE_ERROR' });
    });
  });
});
