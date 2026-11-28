'use strict';

const ProcessVideoClipsUseCase = require('../../../src/application/use-cases/ProcessVideoClipsUseCase');
const { selectSegments } = require('../../../src/application/use-cases/ProcessVideoClipsUseCase');
const ViralSegment = require('../../../src/domain/entities/ViralSegment');
const {
  createFakeBlobStorage,
  createFakeVideoProcessor,
  createFakeAiDetector,
} = require('../../helpers/fakes');

const SOURCE = 'anonymous/1732789000-podcast.mp4';

function build({ blobs = { [`raw-videos/${SOURCE}`]: 5_000_000 }, segments, durationSeconds } = {}) {
  const blobStorage = createFakeBlobStorage(blobs);
  const videoProcessor = createFakeVideoProcessor({ durationSeconds });
  const aiClipDetector = createFakeAiDetector(
    segments || [
      { title: 'Segundo', startSeconds: 120, endSeconds: 150 },
      { title: 'Primero', startSeconds: 10, endSeconds: 40 },
    ],
  );
  const useCase = new ProcessVideoClipsUseCase({
    blobStorage,
    aiClipDetector,
    videoProcessor,
    rawContainer: 'raw-videos',
    clipsContainer: 'viral-clips',
  });
  return { useCase, blobStorage, videoProcessor, aiClipDetector };
}

describe('ProcessVideoClipsUseCase', () => {
  it('procesa el video y devuelve los clips firmados en orden cronológico', async () => {
    const { useCase, blobStorage, videoProcessor, aiClipDetector } = build();

    const result = await useCase.execute({ blobName: SOURCE, maxClips: 2, clipDurationSeconds: 30 });

    expect(blobStorage.downloadToFile).toHaveBeenCalledWith('raw-videos', SOURCE, expect.stringContaining('source.mp4'));
    expect(videoProcessor.extractAudio).toHaveBeenCalledTimes(1);
    expect(aiClipDetector.detectViralSegments).toHaveBeenCalledWith(
      expect.objectContaining({ maxClips: 2, clipDurationSeconds: 30, videoDurationSeconds: 600 }),
    );
    expect(videoProcessor.cutClip).toHaveBeenCalledTimes(2);
    expect(blobStorage.uploadFromFile).toHaveBeenCalledWith(
      'viral-clips',
      'anonymous/1732789000-podcast/clip_1.mp4',
      expect.stringContaining('clip_1.mp4'),
      'video/mp4',
    );

    expect(result.sourceBlobName).toBe(SOURCE);
    expect(result.totalClips).toBe(2);
    expect(result.clips.map((c) => c.title)).toEqual(['Primero', 'Segundo']);
    expect(result.clips[0]).toEqual({
      clipId: 'clip_1',
      title: 'Primero',
      startSeconds: 10,
      endSeconds: 40,
      clipBlobName: 'anonymous/1732789000-podcast/clip_1.mp4',
      downloadUrl: expect.stringContaining('sp=r'),
      expiresAt: expect.any(String),
    });
    expect(videoProcessor.removeWorkspace).toHaveBeenCalledWith('/tmp/fake-workspace');
  });

  it('usa valores por defecto (3 clips de 30s)', async () => {
    const { useCase, aiClipDetector } = build();
    await useCase.execute({ blobName: SOURCE });
    expect(aiClipDetector.detectViralSegments).toHaveBeenCalledWith(
      expect.objectContaining({ maxClips: 3, clipDurationSeconds: 30 }),
    );
  });

  it('lanza BLOB_NOT_FOUND si el blob no existe', async () => {
    const { useCase, videoProcessor } = build({ blobs: {} });
    await expect(useCase.execute({ blobName: SOURCE })).rejects.toMatchObject({ code: 'BLOB_NOT_FOUND', kind: 'NOT_FOUND' });
    expect(videoProcessor.createWorkspace).not.toHaveBeenCalled();
  });

  it('lanza BLOB_EMPTY si el blob tiene 0 bytes', async () => {
    const { useCase } = build({ blobs: { [`raw-videos/${SOURCE}`]: 0 } });
    await expect(useCase.execute({ blobName: SOURCE })).rejects.toMatchObject({ code: 'BLOB_EMPTY', kind: 'VALIDATION' });
  });

  it.each([
    [{ blobName: '' }, 'INVALID_BLOB_NAME'],
    [{ blobName: '../etc/passwd' }, 'INVALID_BLOB_NAME'],
    [{ blobName: SOURCE, maxClips: 6 }, 'INVALID_PARAMETER'],
    [{ blobName: SOURCE, clipDurationSeconds: 10 }, 'INVALID_PARAMETER'],
  ])('valida los parámetros %j', async (input, code) => {
    const { useCase } = build();
    await expect(useCase.execute(input)).rejects.toMatchObject({ code });
  });

  it('limpia el workspace aunque falle el procesamiento', async () => {
    const { useCase, videoProcessor } = build();
    videoProcessor.extractAudio.mockRejectedValueOnce(new Error('ffmpeg roto'));
    await expect(useCase.execute({ blobName: SOURCE })).rejects.toThrow('ffmpeg roto');
    expect(videoProcessor.removeWorkspace).toHaveBeenCalledWith('/tmp/fake-workspace');
  });

  it('devuelve 0 clips si la IA no encuentra segmentos', async () => {
    const { useCase, blobStorage } = build({ segments: [] });
    const result = await useCase.execute({ blobName: SOURCE });
    expect(result).toEqual({ sourceBlobName: SOURCE, totalClips: 0, clips: [] });
    expect(blobStorage.uploadFromFile).not.toHaveBeenCalled();
  });
});

describe('selectSegments', () => {
  const seg = (startSeconds, endSeconds) => new ViralSegment({ startSeconds, endSeconds });

  it('descarta solapados, fuera de rango y respeta el límite', () => {
    const result = selectSegments([seg(50, 80), seg(60, 90), seg(700, 730), seg(0, 30), seg(100, 130)], 2, 600);
    expect(result.map((s) => s.startSeconds)).toEqual([0, 50]);
  });

  it('tolera una lista nula', () => {
    expect(selectSegments(null, 3, 100)).toEqual([]);
  });
});
