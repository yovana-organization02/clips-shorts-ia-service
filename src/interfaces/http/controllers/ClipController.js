'use strict';

class ClipController {
  constructor({ processVideoClipsUseCase, getClipDownloadSasUseCase }) {
    this.processVideoClipsUseCase = processVideoClipsUseCase;
    this.getClipDownloadSasUseCase = getClipDownloadSasUseCase;
  }

  process = async (req, res) => {
    const { blobName, userId, maxClips, clipDurationSeconds } = req.body || {};
    const result = await this.processVideoClipsUseCase.execute({ blobName, userId, maxClips, clipDurationSeconds });
    res.status(200).json(result);
  };

  downloadSas = async (req, res) => {
    const { clipBlobName, expiresInMinutes } = req.query;
    const result = await this.getClipDownloadSasUseCase.execute({ clipBlobName, expiresInMinutes });
    res.status(200).json(result);
  };
}

module.exports = ClipController;
