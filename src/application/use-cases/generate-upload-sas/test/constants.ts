export const RAW_CONTAINER = 'raw-videos';
export const EXPIRES_IN_MINUTES = 15;
export const FIXED_NOW_MS = 1732789000000;
export const SAS_EXPIRES_AT = new Date('2026-11-28T10:15:00.000Z');
export const SAS_URL = 'https://micuenta.blob.core.windows.net/raw-videos/blob?sp=cw&sig=fake';

export const VALID_INPUT = {
  fileName: 'podcast.mp4',
  contentType: 'video/mp4',
  userId: '550e8400',
} as const;

export const EXPECTED_BLOB_NAME = `550e8400/${FIXED_NOW_MS}-podcast.mp4`;
