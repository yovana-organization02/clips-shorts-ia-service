'use strict';

/* eslint-disable no-unused-vars */

/**
 * Contrato para el procesamiento local de video (FFmpeg u otro).
 */
class VideoProcessorPort {
  /** Crea un directorio de trabajo temporal y devuelve su ruta. */
  async createWorkspace() {
    throw new Error('VideoProcessorPort.createWorkspace no implementado');
  }

  /** Elimina el directorio de trabajo temporal. */
  async removeWorkspace(workspacePath) {
    throw new Error('VideoProcessorPort.removeWorkspace no implementado');
  }

  /** @returns {Promise<number>} duración en segundos */
  async getDurationSeconds(videoPath) {
    throw new Error('VideoProcessorPort.getDurationSeconds no implementado');
  }

  /** Extrae el audio comprimido (apto para transcripción). */
  async extractAudio(videoPath, outputPath) {
    throw new Error('VideoProcessorPort.extractAudio no implementado');
  }

  /** Recorta el video entre startSeconds y endSeconds. */
  async cutClip(videoPath, startSeconds, endSeconds, outputPath) {
    throw new Error('VideoProcessorPort.cutClip no implementado');
  }
}

module.exports = VideoProcessorPort;
