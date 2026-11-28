import path from 'node:path';
import { ViralSegment } from '../../../../domain/entities/ViralSegment';
import type { AiClipDetectorPort } from '../../../../domain/ports/AiClipDetectorPort';
import type { BlobStoragePort, GenerateSasParams } from '../../../../domain/ports/BlobStoragePort';
import type { VideoProcessorPort } from '../../../../domain/ports/VideoProcessorPort';
import { ProcessVideoClipsUseCase, selectSegments } from '../ProcessVideoClipsUseCase';
import {
  AI_SEGMENTS,
  buildSasUrl,
  CLIP_PREFIX,
  CLIPS_CONTAINER,
  RAW_CONTAINER,
  SAS_EXPIRES_AT,
  SOURCE_BLOB_NAME,
  SOURCE_SIZE_BYTES,
  VIDEO_DURATION_SECONDS,
  WORKSPACE,
} from './constants';

const toSegments = (props: typeof AI_SEGMENTS): ViralSegment[] => props.map((p) => new ViralSegment(p));

describe('ProcessVideoClipsUseCase', () => {
  let blobStorage: jest.Mocked<BlobStoragePort>;
  let videoProcessor: jest.Mocked<VideoProcessorPort>;
  let aiClipDetector: jest.Mocked<AiClipDetectorPort>;
  let useCase: ProcessVideoClipsUseCase;

  beforeEach(() => {
    blobStorage = {
      generateSasUrl: jest.fn(async ({ blobName }: GenerateSasParams) => ({
        url: buildSasUrl(blobName),
        expiresAt: SAS_EXPIRES_AT,
      })),
      getBlobProperties: jest.fn().mockResolvedValue({ sizeBytes: SOURCE_SIZE_BYTES }),
      downloadToFile: jest.fn().mockResolvedValue(undefined),
      uploadFromFile: jest.fn().mockResolvedValue(undefined),
    };
    videoProcessor = {
      createWorkspace: jest.fn().mockResolvedValue(WORKSPACE),
      removeWorkspace: jest.fn().mockResolvedValue(undefined),
      getDurationSeconds: jest.fn().mockResolvedValue(VIDEO_DURATION_SECONDS),
      extractAudio: jest.fn().mockResolvedValue(undefined),
      cutClip: jest.fn().mockResolvedValue(undefined),
    };
    aiClipDetector = {
      detectViralSegments: jest.fn().mockResolvedValue(toSegments(AI_SEGMENTS)),
    };
    useCase = new ProcessVideoClipsUseCase({
      blobStorage,
      aiClipDetector,
      videoProcessor,
      rawContainer: RAW_CONTAINER,
      clipsContainer: CLIPS_CONTAINER,
    });
  });

  describe('flujo exitoso', () => {
    it('descarga el video, extrae audio y consulta a la IA con los parámetros', async () => {
      await useCase.execute({ blobName: SOURCE_BLOB_NAME, maxClips: 2, clipDurationSeconds: 45 });

      const videoPath = path.join(WORKSPACE, 'source.mp4');
      expect(blobStorage.getBlobProperties).toHaveBeenCalledWith(RAW_CONTAINER, SOURCE_BLOB_NAME);
      expect(blobStorage.downloadToFile).toHaveBeenCalledWith(RAW_CONTAINER, SOURCE_BLOB_NAME, videoPath);
      expect(videoProcessor.getDurationSeconds).toHaveBeenCalledWith(videoPath);
      expect(videoProcessor.extractAudio).toHaveBeenCalledWith(videoPath, path.join(WORKSPACE, 'audio.mp3'));
      expect(aiClipDetector.detectViralSegments).toHaveBeenCalledWith({
        audioPath: path.join(WORKSPACE, 'audio.mp3'),
        maxClips: 2,
        clipDurationSeconds: 45,
        videoDurationSeconds: VIDEO_DURATION_SECONDS,
      });
    });

    it('recorta, sube y firma cada clip en orden cronológico', async () => {
      const result = await useCase.execute({ blobName: SOURCE_BLOB_NAME });

      expect(videoProcessor.cutClip).toHaveBeenNthCalledWith(
        1,
        path.join(WORKSPACE, 'source.mp4'),
        10,
        40,
        path.join(WORKSPACE, 'clip_1.mp4'),
      );
      expect(blobStorage.uploadFromFile).toHaveBeenCalledWith(
        CLIPS_CONTAINER,
        `${CLIP_PREFIX}/clip_1.mp4`,
        path.join(WORKSPACE, 'clip_1.mp4'),
        'video/mp4',
      );
      expect(blobStorage.generateSasUrl).toHaveBeenCalledWith({
        containerName: CLIPS_CONTAINER,
        blobName: `${CLIP_PREFIX}/clip_2.mp4`,
        permissions: 'r',
        expiresInMinutes: 60,
      });

      expect(result).toEqual({
        sourceBlobName: SOURCE_BLOB_NAME,
        totalClips: 2,
        clips: [
          {
            clipId: 'clip_1',
            title: 'Primero',
            startSeconds: 10,
            endSeconds: 40,
            clipBlobName: `${CLIP_PREFIX}/clip_1.mp4`,
            downloadUrl: buildSasUrl(`${CLIP_PREFIX}/clip_1.mp4`),
            expiresAt: SAS_EXPIRES_AT.toISOString(),
          },
          {
            clipId: 'clip_2',
            title: 'Segundo',
            startSeconds: 120,
            endSeconds: 150,
            clipBlobName: `${CLIP_PREFIX}/clip_2.mp4`,
            downloadUrl: buildSasUrl(`${CLIP_PREFIX}/clip_2.mp4`),
            expiresAt: SAS_EXPIRES_AT.toISOString(),
          },
        ],
      });
      expect(videoProcessor.removeWorkspace).toHaveBeenCalledWith(WORKSPACE);
    });

    it('usa valores por defecto: 3 clips de 30 segundos', async () => {
      await useCase.execute({ blobName: SOURCE_BLOB_NAME });
      expect(aiClipDetector.detectViralSegments).toHaveBeenCalledWith(
        expect.objectContaining({ maxClips: 3, clipDurationSeconds: 30 }),
      );
    });

    it('acepta parámetros numéricos como string', async () => {
      await useCase.execute({ blobName: SOURCE_BLOB_NAME, maxClips: '5', clipDurationSeconds: '90' });
      expect(aiClipDetector.detectViralSegments).toHaveBeenCalledWith(
        expect.objectContaining({ maxClips: 5, clipDurationSeconds: 90 }),
      );
    });

    it('usa .mp4 como extensión local cuando el blob no tiene extensión', async () => {
      await useCase.execute({ blobName: 'anonymous/video-sin-extension' });
      expect(blobStorage.downloadToFile).toHaveBeenCalledWith(
        RAW_CONTAINER,
        'anonymous/video-sin-extension',
        path.join(WORKSPACE, 'source.mp4'),
      );
    });

    it('respeta maxClips aunque la IA devuelva más segmentos', async () => {
      aiClipDetector.detectViralSegments.mockResolvedValueOnce(
        toSegments([
          { startSeconds: 0, endSeconds: 30 },
          { startSeconds: 100, endSeconds: 130 },
          { startSeconds: 200, endSeconds: 230 },
        ]),
      );
      const result = await useCase.execute({ blobName: SOURCE_BLOB_NAME, maxClips: 1 });
      expect(result.totalClips).toBe(1);
      expect(videoProcessor.cutClip).toHaveBeenCalledTimes(1);
    });

    it('devuelve 0 clips si la IA no encuentra segmentos', async () => {
      aiClipDetector.detectViralSegments.mockResolvedValueOnce([]);

      const result = await useCase.execute({ blobName: SOURCE_BLOB_NAME });

      expect(result).toEqual({ sourceBlobName: SOURCE_BLOB_NAME, totalClips: 0, clips: [] });
      expect(blobStorage.uploadFromFile).not.toHaveBeenCalled();
    });
  });

  describe('validaciones', () => {
    it.each([
      [{ blobName: '' }, 'INVALID_BLOB_NAME'],
      [{ blobName: 123 }, 'INVALID_BLOB_NAME'],
      [{ blobName: '../etc/passwd' }, 'INVALID_BLOB_NAME'],
      [{ blobName: SOURCE_BLOB_NAME, maxClips: 0 }, 'INVALID_PARAMETER'],
      [{ blobName: SOURCE_BLOB_NAME, maxClips: 6 }, 'INVALID_PARAMETER'],
      [{ blobName: SOURCE_BLOB_NAME, maxClips: 2.5 }, 'INVALID_PARAMETER'],
      [{ blobName: SOURCE_BLOB_NAME, clipDurationSeconds: 14 }, 'INVALID_PARAMETER'],
      [{ blobName: SOURCE_BLOB_NAME, clipDurationSeconds: 91 }, 'INVALID_PARAMETER'],
    ])('rechaza %j con %s', async (input, code) => {
      await expect(useCase.execute(input)).rejects.toMatchObject({ code, kind: 'VALIDATION' });
      expect(blobStorage.getBlobProperties).not.toHaveBeenCalled();
    });

    it('rechaza una petición sin datos', async () => {
      await expect(useCase.execute()).rejects.toMatchObject({ code: 'INVALID_BLOB_NAME' });
    });

    it('lanza BLOB_NOT_FOUND si el blob no existe', async () => {
      blobStorage.getBlobProperties.mockResolvedValueOnce(null);

      await expect(useCase.execute({ blobName: SOURCE_BLOB_NAME })).rejects.toMatchObject({
        code: 'BLOB_NOT_FOUND',
        kind: 'NOT_FOUND',
      });
      expect(videoProcessor.createWorkspace).not.toHaveBeenCalled();
    });

    it('lanza BLOB_EMPTY si el blob tiene 0 bytes', async () => {
      blobStorage.getBlobProperties.mockResolvedValueOnce({ sizeBytes: 0 });

      await expect(useCase.execute({ blobName: SOURCE_BLOB_NAME })).rejects.toMatchObject({
        code: 'BLOB_EMPTY',
        kind: 'VALIDATION',
      });
      expect(videoProcessor.createWorkspace).not.toHaveBeenCalled();
    });
  });

  describe('errores durante el procesamiento', () => {
    it.each([
      ['la descarga', () => blobStorage.downloadToFile.mockRejectedValueOnce(new Error('fallo'))],
      ['la extracción de audio', () => videoProcessor.extractAudio.mockRejectedValueOnce(new Error('fallo'))],
      ['la IA', () => aiClipDetector.detectViralSegments.mockRejectedValueOnce(new Error('fallo'))],
      ['el recorte', () => videoProcessor.cutClip.mockRejectedValueOnce(new Error('fallo'))],
      ['la subida', () => blobStorage.uploadFromFile.mockRejectedValueOnce(new Error('fallo'))],
    ])('limpia el workspace si falla %s', async (_step, arrangeFailure) => {
      arrangeFailure();

      await expect(useCase.execute({ blobName: SOURCE_BLOB_NAME })).rejects.toThrow('fallo');
      expect(videoProcessor.removeWorkspace).toHaveBeenCalledWith(WORKSPACE);
    });
  });
});

describe('selectSegments', () => {
  const seg = (startSeconds: number, endSeconds: number) => new ViralSegment({ startSeconds, endSeconds });

  it('descarta solapados y fuera de rango, respeta el límite y ordena', () => {
    const result = selectSegments([seg(50, 80), seg(60, 90), seg(700, 730), seg(0, 30), seg(100, 130)], 2, 600);
    expect(result.map((s) => [s.startSeconds, s.endSeconds])).toEqual([
      [0, 30],
      [50, 80],
    ]);
  });

  it('acota el final de un segmento a la duración del video', () => {
    const [segment] = selectSegments([seg(580, 620)], 3, 600);
    expect(segment.endSeconds).toBe(600);
  });

  it('tolera una lista nula', () => {
    expect(selectSegments(null, 3, 100)).toEqual([]);
  });
});
