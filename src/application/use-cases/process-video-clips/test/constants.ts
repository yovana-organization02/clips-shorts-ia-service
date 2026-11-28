import type { ViralSegmentProps } from '../../../../domain/entities/ViralSegment';

export const RAW_CONTAINER = 'raw-videos';
export const CLIPS_CONTAINER = 'viral-clips';
export const WORKSPACE = '/tmp/fake-workspace';

export const SOURCE_BLOB_NAME = 'anonymous/1732789000-podcast.mp4';
export const CLIP_PREFIX = 'anonymous/1732789000-podcast';
export const SOURCE_SIZE_BYTES = 5_000_000;
export const VIDEO_DURATION_SECONDS = 600;

export const SAS_EXPIRES_AT = new Date('2026-11-28T11:00:00.000Z');
export const buildSasUrl = (blobName: string): string =>
  `https://micuenta.blob.core.windows.net/${CLIPS_CONTAINER}/${blobName}?sp=r&sig=fake`;

/** Segmentos que "devuelve la IA", desordenados a propósito. */
export const AI_SEGMENTS: ViralSegmentProps[] = [
  { title: 'Segundo', startSeconds: 120, endSeconds: 150 },
  { title: 'Primero', startSeconds: 10, endSeconds: 40 },
];
