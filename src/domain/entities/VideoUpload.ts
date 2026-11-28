import { ValidationError } from '../errors/DomainError';

export const ALLOWED_VIDEO_CONTENT_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'] as const;
export type VideoContentType = (typeof ALLOWED_VIDEO_CONTENT_TYPES)[number];

const MAX_FILE_NAME_LENGTH = 100;

export interface VideoUploadProps {
  fileName?: unknown;
  contentType?: unknown;
  userId?: unknown;
}

/** Reglas de negocio para nombrar el blob del video original. */
export class VideoUpload {
  readonly fileName: string;
  readonly contentType: VideoContentType;
  readonly userId: string | null;

  constructor({ fileName, contentType, userId }: VideoUploadProps) {
    if (!fileName || typeof fileName !== 'string') {
      throw new ValidationError('INVALID_FILE_NAME', 'fileName es obligatorio.');
    }
    if (!isAllowedContentType(contentType)) {
      throw new ValidationError(
        'INVALID_CONTENT_TYPE',
        `contentType debe ser uno de: ${ALLOWED_VIDEO_CONTENT_TYPES.join(', ')}.`,
      );
    }

    const safeName = VideoUpload.sanitizeFileName(fileName);
    if (!safeName) {
      throw new ValidationError('INVALID_FILE_NAME', 'fileName no contiene caracteres válidos.');
    }

    this.fileName = safeName;
    this.contentType = contentType;
    this.userId = userId ? VideoUpload.sanitizeSegment(String(userId)) || null : null;
  }

  static sanitizeFileName(fileName: string): string {
    const base = fileName.split(/[\\/]/).pop() ?? '';
    return base
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9._-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^[-.]+/, '')
      .slice(-MAX_FILE_NAME_LENGTH);
  }

  static sanitizeSegment(value: string): string {
    return value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  }

  /** Nombre del blob: `<userId|anonymous>/<timestamp>-<fileName>` */
  buildBlobName(timestampMs: number): string {
    return `${this.userId ?? 'anonymous'}/${timestampMs}-${this.fileName}`;
  }
}

function isAllowedContentType(value: unknown): value is VideoContentType {
  return typeof value === 'string' && (ALLOWED_VIDEO_CONTENT_TYPES as readonly string[]).includes(value);
}
