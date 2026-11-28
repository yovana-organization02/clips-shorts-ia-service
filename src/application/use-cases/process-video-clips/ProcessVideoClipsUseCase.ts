import path from 'node:path';
import type { ViralSegment } from '../../../domain/entities/ViralSegment';
import { NotFoundError, ValidationError } from '../../../domain/errors/DomainError';
import type { AiClipDetectorPort } from '../../../domain/ports/AiClipDetectorPort';
import type { BlobStoragePort } from '../../../domain/ports/BlobStoragePort';
import type { VideoProcessorPort } from '../../../domain/ports/VideoProcessorPort';

interface Range {
  min: number;
  max: number;
  default: number;
}

export const PROCESS_LIMITS = Object.freeze({
  maxClips: { min: 1, max: 5, default: 3 } satisfies Range,
  clipDurationSeconds: { min: 15, max: 90, default: 30 } satisfies Range,
});

const DOWNLOAD_SAS_MINUTES = 60;

export interface ProcessVideoClipsInput {
  blobName?: unknown;
  maxClips?: unknown;
  clipDurationSeconds?: unknown;
}

export interface GeneratedClip {
  clipId: string;
  title: string;
  startSeconds: number;
  endSeconds: number;
  clipBlobName: string;
  downloadUrl: string;
  expiresAt: string;
}

export interface ProcessVideoClipsOutput {
  sourceBlobName: string;
  totalClips: number;
  clips: GeneratedClip[];
}

export interface ProcessVideoClipsDeps {
  blobStorage: BlobStoragePort;
  aiClipDetector: AiClipDetectorPort;
  videoProcessor: VideoProcessorPort;
  rawContainer: string;
  clipsContainer: string;
}

/**
 * Orquesta: validar blob -> descargar -> extraer audio -> detectar
 * segmentos con IA -> recortar -> subir clips -> firmar descargas.
 */
export class ProcessVideoClipsUseCase {
  private readonly blobStorage: BlobStoragePort;
  private readonly aiClipDetector: AiClipDetectorPort;
  private readonly videoProcessor: VideoProcessorPort;
  private readonly rawContainer: string;
  private readonly clipsContainer: string;

  constructor(deps: ProcessVideoClipsDeps) {
    this.blobStorage = deps.blobStorage;
    this.aiClipDetector = deps.aiClipDetector;
    this.videoProcessor = deps.videoProcessor;
    this.rawContainer = deps.rawContainer;
    this.clipsContainer = deps.clipsContainer;
  }

  async execute(input: ProcessVideoClipsInput = {}): Promise<ProcessVideoClipsOutput> {
    const { blobName } = input;
    if (!blobName || typeof blobName !== 'string' || blobName.includes('..')) {
      throw new ValidationError('INVALID_BLOB_NAME', 'blobName es obligatorio y debe ser una ruta válida.');
    }
    const maxClips = parseIntInRange('maxClips', input.maxClips, PROCESS_LIMITS.maxClips);
    const clipDurationSeconds = parseIntInRange(
      'clipDurationSeconds',
      input.clipDurationSeconds,
      PROCESS_LIMITS.clipDurationSeconds,
    );

    await this.assertSourceBlobHasContent(blobName);

    const workspace = await this.videoProcessor.createWorkspace();
    try {
      const videoPath = path.join(workspace, `source${path.extname(blobName) || '.mp4'}`);
      const audioPath = path.join(workspace, 'audio.mp3');

      await this.blobStorage.downloadToFile(this.rawContainer, blobName, videoPath);
      const videoDurationSeconds = await this.videoProcessor.getDurationSeconds(videoPath);
      await this.videoProcessor.extractAudio(videoPath, audioPath);

      const detected = await this.aiClipDetector.detectViralSegments({
        audioPath,
        maxClips,
        clipDurationSeconds,
        videoDurationSeconds,
      });

      const segments = selectSegments(detected, maxClips, videoDurationSeconds);
      const clipPrefix = blobName.replace(/\.[^/.]+$/, '');

      const clips: GeneratedClip[] = [];
      for (const [index, segment] of segments.entries()) {
        clips.push(await this.generateClip({ workspace, videoPath, clipPrefix, segment, index }));
      }

      return { sourceBlobName: blobName, totalClips: clips.length, clips };
    } finally {
      await this.videoProcessor.removeWorkspace(workspace);
    }
  }

  private async generateClip(params: {
    workspace: string;
    videoPath: string;
    clipPrefix: string;
    segment: ViralSegment;
    index: number;
  }): Promise<GeneratedClip> {
    const { workspace, videoPath, clipPrefix, segment, index } = params;
    const clipId = `clip_${index + 1}`;
    const localClipPath = path.join(workspace, `${clipId}.mp4`);
    const clipBlobName = `${clipPrefix}/${clipId}.mp4`;

    await this.videoProcessor.cutClip(videoPath, segment.startSeconds, segment.endSeconds, localClipPath);
    await this.blobStorage.uploadFromFile(this.clipsContainer, clipBlobName, localClipPath, 'video/mp4');

    const { url, expiresAt } = await this.blobStorage.generateSasUrl({
      containerName: this.clipsContainer,
      blobName: clipBlobName,
      permissions: 'r',
      expiresInMinutes: DOWNLOAD_SAS_MINUTES,
    });

    return {
      clipId,
      title: segment.title,
      startSeconds: segment.startSeconds,
      endSeconds: segment.endSeconds,
      clipBlobName,
      downloadUrl: url,
      expiresAt: expiresAt.toISOString(),
    };
  }

  private async assertSourceBlobHasContent(blobName: string): Promise<void> {
    const properties = await this.blobStorage.getBlobProperties(this.rawContainer, blobName);
    if (!properties) {
      throw new NotFoundError('BLOB_NOT_FOUND', `El blob '${blobName}' no existe en Azure Blob Storage.`);
    }
    if (!properties.sizeBytes || properties.sizeBytes <= 0) {
      throw new ValidationError('BLOB_EMPTY', `El blob '${blobName}' está vacío (0 bytes).`);
    }
  }
}

/** Acota a la duración real, descarta solapados y ordena cronológicamente. */
export function selectSegments(
  segments: ViralSegment[] | null | undefined,
  limit: number,
  videoDurationSeconds: number,
): ViralSegment[] {
  const selected: ViralSegment[] = [];
  for (const raw of segments ?? []) {
    const segment = raw.clampTo(videoDurationSeconds);
    if (!segment) continue;
    if (selected.some((s) => s.overlaps(segment))) continue;
    selected.push(segment);
    if (selected.length === limit) break;
  }
  return selected.sort((a, b) => a.startSeconds - b.startSeconds);
}

function parseIntInRange(field: string, value: unknown, { min, max, default: fallback }: Range): number {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new ValidationError('INVALID_PARAMETER', `${field} debe ser un entero entre ${min} y ${max}.`);
  }
  return parsed;
}
