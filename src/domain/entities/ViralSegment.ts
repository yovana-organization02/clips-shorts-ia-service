import { ValidationError } from '../errors/DomainError';

const MIN_SEGMENT_SECONDS = 1;

export interface ViralSegmentProps {
  title?: string;
  startSeconds: number | string;
  endSeconds: number | string;
  reason?: string;
}

/** Fragmento de un video considerado "viral" por la IA. */
export class ViralSegment {
  readonly title: string;
  readonly startSeconds: number;
  readonly endSeconds: number;
  readonly reason: string;

  constructor({ title, startSeconds, endSeconds, reason = '' }: ViralSegmentProps) {
    const start = Number(startSeconds);
    const end = Number(endSeconds);

    if (!Number.isFinite(start) || !Number.isFinite(end)) {
      throw new ValidationError('INVALID_SEGMENT', 'Los tiempos del segmento deben ser numéricos.');
    }
    if (start < 0) {
      throw new ValidationError('INVALID_SEGMENT', 'El inicio del segmento no puede ser negativo.');
    }
    if (end - start < MIN_SEGMENT_SECONDS) {
      throw new ValidationError('INVALID_SEGMENT', 'El fin del segmento debe ser posterior al inicio.');
    }

    this.title = String(title || 'Clip viral').trim().slice(0, 120);
    this.startSeconds = round(start);
    this.endSeconds = round(end);
    this.reason = String(reason || '').trim();
  }

  get durationSeconds(): number {
    return round(this.endSeconds - this.startSeconds);
  }

  /** Nuevo segmento acotado a la duración real del video, o null si queda vacío. */
  clampTo(videoDurationSeconds: number): ViralSegment | null {
    if (!Number.isFinite(videoDurationSeconds)) return this;
    const end = Math.min(this.endSeconds, videoDurationSeconds);
    if (end - this.startSeconds < MIN_SEGMENT_SECONDS) return null;
    return new ViralSegment({ ...this, endSeconds: end });
  }

  overlaps(other: ViralSegment): boolean {
    return this.startSeconds < other.endSeconds && other.startSeconds < this.endSeconds;
  }
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
