import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ExternalServiceError } from '../../domain/errors/DomainError';
import type { VideoProcessorPort } from '../../domain/ports/VideoProcessorPort';

export interface FfmpegOptions {
  ffmpegPath?: string;
  ffprobePath?: string;
  tmpRoot?: string;
}

export class FfmpegVideoProcessorAdapter implements VideoProcessorPort {
  private readonly ffmpegPath: string;
  private readonly ffprobePath: string;
  private readonly tmpRoot: string;

  constructor({ ffmpegPath = 'ffmpeg', ffprobePath = 'ffprobe', tmpRoot = os.tmpdir() }: FfmpegOptions = {}) {
    this.ffmpegPath = ffmpegPath;
    this.ffprobePath = ffprobePath;
    this.tmpRoot = tmpRoot;
  }

  async createWorkspace(): Promise<string> {
    return fs.mkdtemp(path.join(this.tmpRoot, 'viral-clips-'));
  }

  async removeWorkspace(workspacePath: string): Promise<void> {
    if (workspacePath) await fs.rm(workspacePath, { recursive: true, force: true });
  }

  async getDurationSeconds(videoPath: string): Promise<number> {
    const { stdout } = await runProcess(this.ffprobePath, [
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

  async extractAudio(videoPath: string, outputPath: string): Promise<void> {
    // Mono, 16 kHz, 32 kbps: suficiente para Whisper y mantiene el archivo bajo el límite de Groq.
    await runProcess(this.ffmpegPath, ['-y', '-i', videoPath, '-vn', '-ac', '1', '-ar', '16000', '-b:a', '32k', outputPath]);
  }

  async cutClip(videoPath: string, startSeconds: number, endSeconds: number, outputPath: string): Promise<void> {
    await runProcess(this.ffmpegPath, [
      '-y',
      '-ss', String(startSeconds),
      '-i', videoPath,
      '-t', (endSeconds - startSeconds).toFixed(2),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
      '-c:a', 'aac', '-b:a', '128k',
      '-movflags', '+faststart',
      outputPath,
    ]);
  }
}

function runProcess(command: string, args: string[]): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => { stdout += chunk; });
    child.stderr.on('data', (chunk: Buffer) => { stderr += chunk; });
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
