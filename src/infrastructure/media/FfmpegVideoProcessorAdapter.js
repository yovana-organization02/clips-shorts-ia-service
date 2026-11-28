'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const VideoProcessorPort = require('../../domain/ports/VideoProcessorPort');
const { ExternalServiceError } = require('../../domain/errors/DomainError');

class FfmpegVideoProcessorAdapter extends VideoProcessorPort {
  /**
   * @param {{ffmpegPath?: string, ffprobePath?: string, tmpRoot?: string, runner?: Function}} options
   *  `runner(command, args)` permite inyectar un ejecutor falso en pruebas.
   */
  constructor({ ffmpegPath = 'ffmpeg', ffprobePath = 'ffprobe', tmpRoot = os.tmpdir(), runner = runProcess } = {}) {
    super();
    this.ffmpegPath = ffmpegPath;
    this.ffprobePath = ffprobePath;
    this.tmpRoot = tmpRoot;
    this.run = runner;
  }

  async createWorkspace() {
    return fs.mkdtemp(path.join(this.tmpRoot, 'viral-clips-'));
  }

  async removeWorkspace(workspacePath) {
    if (workspacePath) await fs.rm(workspacePath, { recursive: true, force: true });
  }

  async getDurationSeconds(videoPath) {
    const { stdout } = await this.run(this.ffprobePath, [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      videoPath,
    ]);
    const duration = Number.parseFloat(stdout.trim());
    if (!Number.isFinite(duration)) {
      throw new ExternalServiceError('MEDIA_PROCESSING_ERROR', 'No se pudo leer la duración del video.');
    }
    return duration;
  }

  async extractAudio(videoPath, outputPath) {
    // Mono, 16 kHz, 32 kbps: suficiente para Whisper y mantiene el archivo pequeño.
    await this.run(this.ffmpegPath, [
      '-y', '-i', videoPath,
      '-vn', '-ac', '1', '-ar', '16000', '-b:a', '32k',
      outputPath,
    ]);
  }

  async cutClip(videoPath, startSeconds, endSeconds, outputPath) {
    const duration = (endSeconds - startSeconds).toFixed(2);
    await this.run(this.ffmpegPath, [
      '-y',
      '-ss', String(startSeconds),
      '-i', videoPath,
      '-t', duration,
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
      '-c:a', 'aac', '-b:a', '128k',
      '-movflags', '+faststart',
      outputPath,
    ]);
  }
}

function runProcess(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', (error) => {
      reject(new ExternalServiceError('MEDIA_PROCESSING_ERROR', `No se pudo ejecutar ${command}.`, error));
    });
    child.on('close', (code) => {
      if (code === 0) return resolve({ stdout, stderr });
      return reject(new ExternalServiceError(
        'MEDIA_PROCESSING_ERROR',
        `${path.basename(command)} terminó con código ${code}: ${stderr.slice(-500)}`,
      ));
    });
  });
}

module.exports = FfmpegVideoProcessorAdapter;
