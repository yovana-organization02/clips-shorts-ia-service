import type { Request, Response } from 'express';
import type { GetClipDownloadSasUseCase } from '../../../application/use-cases/get-clip-download-sas/GetClipDownloadSasUseCase';
import type { ProcessVideoClipsUseCase } from '../../../application/use-cases/process-video-clips/ProcessVideoClipsUseCase';

export class ClipController {
  constructor(
    private readonly processVideoClipsUseCase: ProcessVideoClipsUseCase,
    private readonly getClipDownloadSasUseCase: GetClipDownloadSasUseCase,
  ) {}

  process = async (req: Request, res: Response): Promise<void> => {
    const { blobName, maxClips, clipDurationSeconds } = req.body ?? {};
    const result = await this.processVideoClipsUseCase.execute({ blobName, maxClips, clipDurationSeconds });
    res.status(200).json(result);
  };

  downloadSas = async (req: Request, res: Response): Promise<void> => {
    const { clipBlobName, expiresInMinutes } = req.query;
    const result = await this.getClipDownloadSasUseCase.execute({ clipBlobName, expiresInMinutes });
    res.status(200).json(result);
  };
}
