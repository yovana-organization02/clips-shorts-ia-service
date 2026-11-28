export const CLIPS_CONTAINER = 'viral-clips';
export const CLIP_BLOB_NAME = 'anonymous/1732789000-podcast/clip_1.mp4';
export const SAS_URL = `https://micuenta.blob.core.windows.net/${CLIPS_CONTAINER}/${CLIP_BLOB_NAME}?sp=r&sig=fake`;
export const SAS_EXPIRES_AT = new Date('2026-11-28T11:00:00.000Z');
export const EXISTING_CLIP_PROPERTIES = { sizeBytes: 2048, contentType: 'video/mp4' };
