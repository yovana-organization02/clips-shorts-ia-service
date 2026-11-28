'use strict';

const ViralSegment = require('../../src/domain/entities/ViralSegment');

/** Blob storage en memoria: `blobs` es un Map "container/blob" -> sizeBytes. */
function createFakeBlobStorage(initialBlobs = {}) {
  const blobs = new Map(Object.entries(initialBlobs));
  return {
    blobs,
    generateSasUrl: jest.fn(async ({ containerName, blobName, permissions, expiresInMinutes }) => ({
      url: `https://fake.blob/${containerName}/${blobName}?sp=${permissions}&sig=fake`,
      expiresAt: new Date(Date.UTC(2026, 10, 28, 10, 0, 0) + expiresInMinutes * 60_000),
    })),
    getBlobProperties: jest.fn(async (containerName, blobName) => {
      const key = `${containerName}/${blobName}`;
      return blobs.has(key) ? { sizeBytes: blobs.get(key) } : null;
    }),
    downloadToFile: jest.fn(async () => {}),
    uploadFromFile: jest.fn(async (containerName, blobName) => {
      blobs.set(`${containerName}/${blobName}`, 1024);
    }),
  };
}

function createFakeVideoProcessor({ durationSeconds = 600 } = {}) {
  return {
    createWorkspace: jest.fn(async () => '/tmp/fake-workspace'),
    removeWorkspace: jest.fn(async () => {}),
    getDurationSeconds: jest.fn(async () => durationSeconds),
    extractAudio: jest.fn(async () => {}),
    cutClip: jest.fn(async () => {}),
  };
}

function createFakeAiDetector(segments = []) {
  return {
    detectViralSegments: jest.fn(async () => segments.map((s) => new ViralSegment(s))),
  };
}

module.exports = { createFakeBlobStorage, createFakeVideoProcessor, createFakeAiDetector };
