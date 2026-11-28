'use strict';

const { loadConfig } = require('../../../src/config/env');

describe('loadConfig', () => {
  it('aplica valores por defecto', () => {
    const config = loadConfig({});
    expect(config.port).toBe(3000);
    expect(config.corsOrigin).toBe('*');
    expect(config.azure).toMatchObject({ rawContainer: 'raw-videos', clipsContainer: 'viral-clips', uploadSasExpiresMinutes: 15 });
    expect(config.groq).toMatchObject({ transcriptionModel: 'whisper-large-v3-turbo', llmModel: 'llama-3.3-70b-versatile' });
    expect(config.ffmpeg).toEqual({ ffmpegPath: 'ffmpeg', ffprobePath: 'ffprobe' });
    expect(Object.isFrozen(config)).toBe(true);
  });

  it('lee valores del entorno', () => {
    const config = loadConfig({ PORT: '8080', UPLOAD_SAS_EXPIRES_MINUTES: 'abc', AZURE_RAW_CONTAINER: 'raw' });
    expect(config.port).toBe(8080);
    expect(config.azure.uploadSasExpiresMinutes).toBe(15);
    expect(config.azure.rawContainer).toBe('raw');
  });

  it('en modo estricto exige las variables obligatorias', () => {
    expect(() => loadConfig({ GROQ_API_KEY: 'x' }, { strict: true })).toThrow(
      'AZURE_STORAGE_ACCOUNT_NAME, AZURE_STORAGE_ACCOUNT_KEY',
    );
    expect(() =>
      loadConfig(
        { GROQ_API_KEY: 'x', AZURE_STORAGE_ACCOUNT_NAME: 'a', AZURE_STORAGE_ACCOUNT_KEY: 'b' },
        { strict: true },
      ),
    ).not.toThrow();
  });
});
