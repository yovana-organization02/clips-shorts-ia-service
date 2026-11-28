'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const GroqClipDetectorAdapter = require('../../../src/infrastructure/ai/GroqClipDetectorAdapter');
const { parseSegments } = require('../../../src/infrastructure/ai/GroqClipDetectorAdapter');
const ViralSegment = require('../../../src/domain/entities/ViralSegment');

describe('GroqClipDetectorAdapter', () => {
  let audioPath;

  beforeAll(() => {
    audioPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'groq-test-')), 'audio.mp3');
    fs.writeFileSync(audioPath, 'fake-audio');
  });

  afterAll(() => fs.rmSync(path.dirname(audioPath), { recursive: true, force: true }));

  function buildGroq({ segments, llmContent, transcriptionError, llmError } = {}) {
    return {
      audio: {
        transcriptions: {
          create: jest.fn(async (params) => {
            // Consumir el stream para que se cierre antes de borrar el archivo.
            for await (const chunk of params.file) void chunk;
            if (transcriptionError) throw transcriptionError;
            return { segments: segments ?? [{ start: 0, end: 12.5, text: ' Hola a todos ' }] };
          }),
        },
      },
      chat: {
        completions: {
          create: jest.fn(async () => {
            if (llmError) throw llmError;
            return { choices: [{ message: { content: llmContent } }] };
          }),
        },
      },
    };
  }

  const adapterWith = (groqClient) =>
    new GroqClipDetectorAdapter({ groqClient, transcriptionModel: 'whisper-test', llmModel: 'llm-test' });

  const params = { audioPath: '', maxClips: 2, clipDurationSeconds: 30, videoDurationSeconds: 300 };

  it('transcribe, consulta al LLM y devuelve ViralSegment', async () => {
    const groq = buildGroq({
      llmContent: JSON.stringify({ clips: [{ title: 'Gancho', startSeconds: 5, endSeconds: 35, reason: 'emoción' }] }),
    });

    const result = await adapterWith(groq).detectViralSegments({ ...params, audioPath });

    expect(groq.audio.transcriptions.create).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'whisper-test', response_format: 'verbose_json' }),
    );
    const llmCall = groq.chat.completions.create.mock.calls[0][0];
    expect(llmCall.model).toBe('llm-test');
    expect(llmCall.response_format).toEqual({ type: 'json_object' });
    expect(llmCall.messages[0].content).toContain('hasta 2 fragmentos');
    expect(llmCall.messages[1].content).toBe('[0.0-12.5] Hola a todos');

    expect(result).toHaveLength(1);
    expect(result[0]).toBeInstanceOf(ViralSegment);
    expect(result[0]).toMatchObject({ title: 'Gancho', startSeconds: 5, endSeconds: 35 });
  });

  it('no llama al LLM si la transcripción está vacía', async () => {
    const groq = buildGroq({ segments: [] });
    await expect(adapterWith(groq).detectViralSegments({ ...params, audioPath })).resolves.toEqual([]);
    expect(groq.chat.completions.create).not.toHaveBeenCalled();
  });

  it('envuelve errores de transcripción y del LLM', async () => {
    await expect(
      adapterWith(buildGroq({ transcriptionError: new Error('429') })).detectViralSegments({ ...params, audioPath }),
    ).rejects.toMatchObject({ code: 'AI_PROVIDER_ERROR', kind: 'EXTERNAL_SERVICE' });

    await expect(
      adapterWith(buildGroq({ llmError: new Error('500') })).detectViralSegments({ ...params, audioPath }),
    ).rejects.toMatchObject({ code: 'AI_PROVIDER_ERROR' });
  });

  describe('parseSegments', () => {
    it('acepta un array plano e ignora segmentos inválidos', () => {
      const result = parseSegments(JSON.stringify([
        { startSeconds: 0, endSeconds: 30 },
        { startSeconds: 50, endSeconds: 10 },
      ]));
      expect(result).toHaveLength(1);
    });

    it('devuelve [] si no hay clips', () => {
      expect(parseSegments('{"foo":1}')).toEqual([]);
    });

    it('lanza AI_INVALID_RESPONSE si no es JSON', () => {
      expect(() => parseSegments('no-json')).toThrow(expect.objectContaining({ code: 'AI_INVALID_RESPONSE' }));
    });
  });
});
