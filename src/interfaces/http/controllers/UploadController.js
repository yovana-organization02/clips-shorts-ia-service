'use strict';

class UploadController {
  constructor({ generateUploadSasUseCase }) {
    this.generateUploadSasUseCase = generateUploadSasUseCase;
  }

  generateSas = async (req, res) => {
    const { fileName, contentType, userId } = req.body || {};
    const result = await this.generateUploadSasUseCase.execute({ fileName, contentType, userId });
    res.status(200).json(result);
  };
}

module.exports = UploadController;
