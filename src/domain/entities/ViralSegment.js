'use strict';

const { ValidationError } = require('../errors/DomainError');

const MIN_SEGMENT_SECONDS = 1;

/**
 * Fragmento de un video considerado "viral" por la IA.
 */
class ViralSegment {
  constructor({ title, startSeconds, endSeconds, reason = '' }) {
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
    Object.freeze(this);
  }

  get durationSeconds() {
    return round(this.endSeconds - this.startSeconds);
  }

  /**
   * Devuelve un nuevo segmento acotado a la duración real del video,
   * o null si tras acotarlo queda vacío.
   */
  clampTo(videoDurationSeconds) {
    if (!Number.isFinite(videoDurationSeconds)) return this;
    const end = Math.min(this.endSeconds, videoDurationSeconds);
    if (end - this.startSeconds < MIN_SEGMENT_SECONDS) return null;
    return new ViralSegment({ ...this, endSeconds: end });
  }

  overlaps(other) {
    return this.startSeconds < other.endSeconds && other.startSeconds < this.endSeconds;
  }
}

function round(value) {
  return Math.round(value * 100) / 100;
}

module.exports = ViralSegment;
