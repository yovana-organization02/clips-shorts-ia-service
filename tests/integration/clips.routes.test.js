'use strict';

const request = require('supertest');
const { createApp } = require('../../src/app');
const GenerateUploadSasUseCase = require('../../src/application/use-cases/GenerateUploadSasUseCase');
const ProcessVideoClipsUseCase = require('../../src/application/use-cases/ProcessVideoClipsUseCase');
const GetClipDownloadSasUseCase = require('../../src/application/use-cases/GetClipDownloadSasUseCase');
const { ExternalServiceError } = require('../../src/domain/errors/DomainError');
const {
  createFakeBlobStorage,
  createFakeVideoProcessor,
  createFakeAiDetector,
} = require('../helpers/fakes');

const SOURCE = 'anonymous/1732789000-podcast.mp4';

/** Casos de uso reales con puertos falsos: prueba HTTP + aplicación de punta a punta. */
function buildTestApp() {
  const blobStorage = createFakeBlobStorage({
    [`raw-videos/${SOURCE}`]: 10_000,
    'raw-videos/anonymous/empty.mp4': 0,
  });
  const videoProcessor = createFakeVideoProcessor({ durationSeconds: 300 });
  const aiClipDetector = createFakeAiDetector([
    { title: 'Momento épico', startSeconds: 30, endSeconds: 60 },
    { title: 'Remate', startSeconds: 200, endSeconds: 230 },
  ]);

  const useCases = {
    generateUploadSasUseCase: new GenerateUploadSasUseCase({ blobStorage, rawContainer: 'raw-videos', clock: () => 1 }),
    processVideoClipsUseCase: new ProcessVideoClipsUseCase({
      blobStorage,
      aiClipDetector,
      videoProcessor,
      rawContainer: 'raw-videos',
      clipsContainer: 'viral-clips',
    }),
    getClipDownloadSasUseCase: new GetClipDownloadSasUseCase({ blobStorage, clipsContainer: 'viral-clips' }),
  };

  return { app: createApp({ useCases }), blobStorage, aiClipDetector };
}

describe('API /api/v1', () => {
  let ctx;
  beforeEach(() => {
    ctx = buildTestApp();
  });

  describe('GET /health', () => {
    it('responde ok', async () => {
      const res = await request(ctx.app).get('/api/v1/health');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ status: 'ok' });
    });
  });

  describe('POST /uploads/sas', () => {
    it('200 con la firma de subida', async () => {
      const res = await request(ctx.app)
        .post('/api/v1/uploads/sas')
        .send({ fileName: 'podcast.mp4', contentType: 'video/mp4' });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        blobName: 'anonymous/1-podcast.mp4',
        containerName: 'raw-videos',
        uploadUrl: expect.stringContaining('sp=cw'),
        expiresAt: expect.any(String),
      });
    });

    it('400 con tipo MIME no permitido', async () => {
      const res = await request(ctx.app)
        .post('/api/v1/uploads/sas')
        .send({ fileName: 'a.avi', contentType: 'video/avi' });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('INVALID_CONTENT_TYPE');
    });

    it('400 con JSON mal formado', async () => {
      const res = await request(ctx.app)
        .post('/api/v1/uploads/sas')
        .set('Content-Type', 'application/json')
        .send('{"fileName":');
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('INVALID_JSON');
    });
  });

  describe('POST /clips/process', () => {
    it('200 con los clips generados', async () => {
      const res = await request(ctx.app).post('/api/v1/clips/process').send({ blobName: SOURCE, maxClips: 2 });

      expect(res.status).toBe(200);
      expect(res.body.sourceBlobName).toBe(SOURCE);
      expect(res.body.totalClips).toBe(2);
      expect(res.body.clips[0]).toMatchObject({
        clipId: 'clip_1',
        title: 'Momento épico',
        clipBlobName: 'anonymous/1732789000-podcast/clip_1.mp4',
        downloadUrl: expect.stringContaining('sp=r'),
      });
    });

    it('404 si el blob no existe', async () => {
      const res = await request(ctx.app).post('/api/v1/clips/process').send({ blobName: 'no/existe.mp4' });
      expect(res.status).toBe(404);
      expect(res.body.code).toBe('BLOB_NOT_FOUND');
    });

    it('400 si el blob está vacío', async () => {
      const res = await request(ctx.app).post('/api/v1/clips/process').send({ blobName: 'anonymous/empty.mp4' });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('BLOB_EMPTY');
    });

    it('400 sin blobName', async () => {
      const res = await request(ctx.app).post('/api/v1/clips/process').send({});
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('INVALID_BLOB_NAME');
    });

    it('502 si falla el proveedor de IA', async () => {
      ctx.aiClipDetector.detectViralSegments.mockRejectedValueOnce(
        new ExternalServiceError('AI_PROVIDER_ERROR', 'Groq no disponible'),
      );
      const res = await request(ctx.app).post('/api/v1/clips/process').send({ blobName: SOURCE });
      expect(res.status).toBe(502);
      expect(res.body).toEqual({ code: 'AI_PROVIDER_ERROR', message: 'Groq no disponible' });
    });

    it('500 ante un error inesperado', async () => {
      ctx.aiClipDetector.detectViralSegments.mockRejectedValueOnce(new TypeError('bug'));
      const res = await request(ctx.app).post('/api/v1/clips/process').send({ blobName: SOURCE });
      expect(res.status).toBe(500);
      expect(res.body.code).toBe('INTERNAL_ERROR');
    });
  });

  describe('GET /clips/download-sas', () => {
    it('200 con la firma de descarga de un clip generado', async () => {
      await request(ctx.app).post('/api/v1/clips/process').send({ blobName: SOURCE });

      const res = await request(ctx.app)
        .get('/api/v1/clips/download-sas')
        .query({ clipBlobName: 'anonymous/1732789000-podcast/clip_1.mp4', expiresInMinutes: 30 });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        clipBlobName: 'anonymous/1732789000-podcast/clip_1.mp4',
        downloadUrl: expect.stringContaining('sp=r'),
      });
    });

    it('404 si el clip no existe', async () => {
      const res = await request(ctx.app).get('/api/v1/clips/download-sas').query({ clipBlobName: 'x/clip_9.mp4' });
      expect(res.status).toBe(404);
      expect(res.body.code).toBe('CLIP_NOT_FOUND');
    });

    it('400 con expiresInMinutes fuera de rango', async () => {
      const res = await request(ctx.app)
        .get('/api/v1/clips/download-sas')
        .query({ clipBlobName: 'x/clip_1.mp4', expiresInMinutes: 2 });
      expect(res.status).toBe(400);
    });
  });

  it('404 en rutas desconocidas', async () => {
    const res = await request(ctx.app).get('/api/v1/nada');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('ROUTE_NOT_FOUND');
  });

  it('sirve Swagger UI en /api-docs', async () => {
    const res = await request(ctx.app).get('/api-docs/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('swagger-ui');
  });
});
