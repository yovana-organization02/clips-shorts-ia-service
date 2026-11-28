import type { ViralSegment } from '../entities/ViralSegment';

export interface DetectViralSegmentsParams {
  audioPath: string;
  maxClips: number;
  clipDurationSeconds: number;
  videoDurationSeconds: number;
}

/** Contrato para detectar momentos virales a partir del audio de un video. */
export interface AiClipDetectorPort {
  detectViralSegments(params: DetectViralSegmentsParams): Promise<ViralSegment[]>;
}
