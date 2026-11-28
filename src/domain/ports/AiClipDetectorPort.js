'use strict';

/* eslint-disable no-unused-vars */

/**
 * Contrato para detectar momentos virales a partir del audio de un video.
 */
class AiClipDetectorPort {
  /**
   * @param {{audioPath: string, maxClips: number, clipDurationSeconds: number,
   *          videoDurationSeconds: number}} params
   * @returns {Promise<import('../entities/ViralSegment')[]>}
   */
  async detectViralSegments(params) {
    throw new Error('AiClipDetectorPort.detectViralSegments no implementado');
  }
}

module.exports = AiClipDetectorPort;
