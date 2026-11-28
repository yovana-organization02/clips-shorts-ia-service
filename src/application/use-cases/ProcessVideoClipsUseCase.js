'use strict';

const path = require('node:path');
const { ValidationError, NotFoundError } = require('../../domain/errors/DomainError');

const LIMITS = Object.freeze({
  maxClips: { min: 1, max: 5, default: 3 },
  clipDurationSeconds: { min: 15, max: 90, default: 30 },
});

const DOWNLOAD_SAS_MINUTES = 60;

/**
 * Orquesta: validar blob -> descargar -> extraer audio -> detectar
 * segmentos con IA -> recortar -> subir clips -> firmar descargas.
 */
class ProcessVideoClipsUseCase {
  constructor({ blobStorage, aiClipDetector, videoProcessor, rawContainer, clipsContainer }) {
    this.blobStorage = blobStorage;
    this.aiClipDetector = aiClipDetector;
    this.videoProcessor = videoProcessor;
    this.rawContainer = rawContainer;
    this.clipsContainer = clipsContainer;
  }

  async execute({ blobName, maxClips, clipDurationSeconds } = {}) {
    if (!blobName || typeof blobName !== 'string' || blobName.includes('..')) {
      throw new ValidationError('INVALID_BLOB_NAME', 'blobName es obligatorio y debe ser una ruta válida.');
    }
    const clipsLimit = parseIntInRange('maxClips', maxClips, LIMITS.maxClips);
    const duration = parseIntInRange('clipDurationSeconds', clipDurationSeconds, LIMITS.clipDurationSeconds);

    await this.#assertSourceBlobHasContent(blobName);

    const workspace = await this.videoProcessor.createWorkspace();
    try {
      const videoPath = path.join(workspace, `source${path.extname(blobName) || '.mp4'}`);
      const audioPath = path.join(workspace, 'audio.mp3');

      await this.blobStorage.downloadToFile(this.rawContainer, blobName, videoPath);
      const videoDurationSeconds = await this.videoProcessor.getDurationSeconds(videoPath);
      await this.videoProcessor.extractAudio(videoPath, audioPath);

      const detected = await this.aiClipDetector.detectViralSegments({
        audioPath,
        maxClips: clipsLimit,
        clipDurationSeconds: duration,
        videoDurationSeconds,
      });

      const segments = selectSegments(detected, clipsLimit, videoDurationSeconds);
      const clipPrefix = blobName.replace(/\.[^/.]+$/, '');

      const clips = [];
      for (const [index, segment] of segments.entries()) {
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

        clips.push({
          clipId,
          title: segment.title,
          startSeconds: segment.startSeconds,
          endSeconds: segment.endSeconds,
          clipBlobName,
          downloadUrl: url,
          expiresAt: expiresAt.toISOString(),
        });
      }

      return { sourceBlobName: blobName, totalClips: clips.length, clips };
    } finally {
      await this.videoProcessor.removeWorkspace(workspace);
    }
  }

  async #assertSourceBlobHasContent(blobName) {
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
function selectSegments(segments, limit, videoDurationSeconds) {
  const selected = [];
  for (const raw of segments || []) {
    const segment = raw.clampTo(videoDurationSeconds);
    if (!segment) continue;
    if (selected.some((s) => s.overlaps(segment))) continue;
    selected.push(segment);
    if (selected.length === limit) break;
  }
  return selected.sort((a, b) => a.startSeconds - b.startSeconds);
}

function parseIntInRange(field, value, { min, max, default: fallback }) {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new ValidationError('INVALID_PARAMETER', `${field} debe ser un entero entre ${min} y ${max}.`);
  }
  return parsed;
}

module.exports = ProcessVideoClipsUseCase;
module.exports.selectSegments = selectSegments;
