'use strict';

const Groq = require('groq-sdk');

const AzureBlobStorageAdapter = require('./infrastructure/storage/AzureBlobStorageAdapter');
const GroqClipDetectorAdapter = require('./infrastructure/ai/GroqClipDetectorAdapter');
const FfmpegVideoProcessorAdapter = require('./infrastructure/media/FfmpegVideoProcessorAdapter');

const GenerateUploadSasUseCase = require('./application/use-cases/GenerateUploadSasUseCase');
const ProcessVideoClipsUseCase = require('./application/use-cases/ProcessVideoClipsUseCase');
const GetClipDownloadSasUseCase = require('./application/use-cases/GetClipDownloadSasUseCase');

/**
 * Composition root: único lugar donde se conectan los casos de uso
 * con sus implementaciones concretas.
 */
function buildContainer(config) {
  const blobStorage = new AzureBlobStorageAdapter({
    accountName: config.azure.accountName,
    accountKey: config.azure.accountKey,
    blobEndpoint: config.azure.blobEndpoint,
  });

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

module.exports = { buildContainer };
