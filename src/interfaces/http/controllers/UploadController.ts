import type { Request, Response } from 'express';
import type { GenerateUploadSasUseCase } from '../../../application/use-cases/generate-upload-sas/GenerateUploadSasUseCase';

export class UploadController {
  constructor(private readonly generateUploadSasUseCase: GenerateUploadSasUseCase) {}

  generateSas = async (req: Request, res: Response): Promise<void> => {
    const { fileName, contentType, userId } = req.body ?? {};
    const result = await this.generateUploadSasUseCase.execute({ fileName, contentType, userId });
    res.status(200).json(result);
  };
}
