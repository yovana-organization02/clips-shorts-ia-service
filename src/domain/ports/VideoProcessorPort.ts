/** Contrato para el procesamiento local de video (FFmpeg u otro). */
export interface VideoProcessorPort {
  /** Crea un directorio de trabajo temporal y devuelve su ruta. */
  createWorkspace(): Promise<string>;
  removeWorkspace(workspacePath: string): Promise<void>;
  getDurationSeconds(videoPath: string): Promise<number>;
  /** Extrae el audio comprimido (apto para transcripción). */
  extractAudio(videoPath: string, outputPath: string): Promise<void>;
  cutClip(videoPath: string, startSeconds: number, endSeconds: number, outputPath: string): Promise<void>;
}
