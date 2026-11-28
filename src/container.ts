import Groq from 'groq-sdk';

import { GenerateUploadSasUseCase } from './application/use-cases/generate-upload-sas/GenerateUploadSasUseCase';
import { GetClipDownloadSasUseCase } from './application/use-cases/get-clip-download-sas/GetClipDownloadSasUseCase';
import { ProcessVideoClipsUseCase } from './application/use-cases/process-video-clips/ProcessVideoClipsUseCase';
import type { AppConfig } from './config/env';
import { GroqClipDetectorAdapter } from './infrastructure/ai/GroqClipDetectorAdapter';
import { FfmpegVideoProcessorAdapter } from './infrastructure/media/FfmpegVideoProcessorAdapter';
import { AzureBlobStorageAdapter } from './infrastructure/storage/AzureBlobStorageAdapter';

export interface UseCases {
  generateUploadSasUseCase: GenerateUploadSasUseCase;
  processVideoClipsUseCase: ProcessVideoClipsUseCase;
  getClipDownloadSasUseCase: GetClipDownloadSasUseCase;
}

/**
 * Composition root: único lugar donde se conectan los casos de uso
 * con sus implementaciones concretas.
 */
export function buildContainer(config: AppConfig): UseCases {
  const blobStorage = new AzureBlobStorageAdapter(config.azure);

  const aiClipDetector = new GroqClipDetectorAdapter({
    groqClient: new Groq({ apiKey: config.groq.apiKey }),
    transcriptionModel: config.groq.transcriptionModel,
    llmModel: config.groq.llmModel,
  });

  const videoProcessor = new FfmpegVideoProcessorAdapter(config.ffmpeg);

  return {
    generateUploadSasUseCase: new GenerateUploadSasUseCase({
      blobStorage,
      rawContainer: config.azure.rawContainer,
      expiresInMinutes: config.azure.uploadSasExpiresMinutes,
    }),
    processVideoClipsUseCase: new ProcessVideoClipsUseCase({
      blobStorage,
      aiClipDetector,
      videoProcessor,
      rawContainer: config.azure.rawContainer,
      clipsContainer: config.azure.clipsContainer,
    }),
    getClipDownloadSasUseCase: new GetClipDownloadSasUseCase({
      blobStorage,
      clipsContainer: config.azure.clipsContainer,
    }),
  };
}
