'use strict';

const BlobStoragePort = require('../../../src/domain/ports/BlobStoragePort');
const AiClipDetectorPort = require('../../../src/domain/ports/AiClipDetectorPort');
const VideoProcessorPort = require('../../../src/domain/ports/VideoProcessorPort');

describe('Puertos del dominio', () => {
  it.each([
    [BlobStoragePort, ['generateSasUrl', 'getBlobProperties', 'downloadToFile', 'uploadFromFile']],
    [AiClipDetectorPort, ['detectViralSegments']],
    [VideoProcessorPort, ['createWorkspace', 'removeWorkspace', 'getDurationSeconds', 'extractAudio', 'cutClip']],
  ])('%p exige implementar sus métodos', async (Port, methods) => {
    const port = new Port();
    for (const method of methods) {
      await expect(port[method]()).rejects.toThrow('no implementado');
    }
  });
});
