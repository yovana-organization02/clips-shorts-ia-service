'use strict';

const fs = require('node:fs');
const FfmpegVideoProcessorAdapter = require('../../../src/infrastructure/media/FfmpegVideoProcessorAdapter');

describe('FfmpegVideoProcessorAdapter', () => {
  const build = (stdout = '') => {
    const runner = jest.fn(async () => ({ stdout, stderr: '' }));
    return { runner, adapter: new FfmpegVideoProcessorAdapter({ ffmpegPath: 'ffmpeg', ffprobePath: 'ffprobe', runner }) };
  };

  it('crea y elimina un workspace temporal', async () => {
    const { adapter } = build();
    const dir = await adapter.createWorkspace();
    expect(fs.existsSync(dir)).toBe(true);
    await adapter.removeWorkspace(dir);
    expect(fs.existsSync(dir)).toBe(false);
    await expect(adapter.removeWorkspace(undefined)).resolves.toBeUndefined();
  });

  it('lee la duración con ffprobe', async () => {
    const { adapter, runner } = build('123.45\n');
    await expect(adapter.getDurationSeconds('/v.mp4')).resolves.toBe(123.45);
    expect(runner).toHaveBeenCalledWith('ffprobe', expect.arrayContaining(['format=duration', '/v.mp4']));
  });

  it('falla si ffprobe no devuelve un número', async () => {
    const { adapter } = build('N/A');
    await expect(adapter.getDurationSeconds('/v.mp4')).rejects.toMatchObject({ code: 'MEDIA_PROCESSING_ERROR' });
  });

  it('extrae audio mono a 16 kHz', async () => {
    const { adapter, runner } = build();
    await adapter.extractAudio('/v.mp4', '/a.mp3');
    expect(runner).toHaveBeenCalledWith('ffmpeg', ['-y', '-i', '/v.mp4', '-vn', '-ac', '1', '-ar', '16000', '-b:a', '32k', '/a.mp3']);
  });

  it('recorta el clip con inicio y duración', async () => {
    const { adapter, runner } = build();
    await adapter.cutClip('/v.mp4', 10, 40.5, '/c.mp4');
    const args = runner.mock.calls[0][1];
    expect(args.slice(0, 7)).toEqual(['-y', '-ss', '10', '-i', '/v.mp4', '-t', '30.50']);
    expect(args.at(-1)).toBe('/c.mp4');
  });

  it('el runner real reporta un error si el binario no existe', async () => {
    const adapter = new FfmpegVideoProcessorAdapter({ ffprobePath: 'binario-que-no-existe-xyz' });
    await expect(adapter.getDurationSeconds('/v.mp4')).rejects.toMatchObject({ code: 'MEDIA_PROCESSING_ERROR' });
  });

  it('el runner real reporta código de salida distinto de 0', async () => {
    const adapter = new FfmpegVideoProcessorAdapter({ ffprobePath: process.execPath });
    // `node <ruta-inexistente>` termina con código 1.
    await expect(adapter.getDurationSeconds('/ruta/que/no/existe.mp4')).rejects.toMatchObject({
      code: 'MEDIA_PROCESSING_ERROR',
    });
  });
});
