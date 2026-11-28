'use strict';

const fs = require('node:fs');
const AiClipDetectorPort = require('../../domain/ports/AiClipDetectorPort');
const ViralSegment = require('../../domain/entities/ViralSegment');
const { ExternalServiceError } = require('../../domain/errors/DomainError');

/**
 * Detecta momentos virales en dos pasos con Groq:
 *  1. Whisper transcribe el audio con timestamps por segmento.
 *  2. Un LLM elige los fragmentos más virales y devuelve JSON.
 */
class GroqClipDetectorAdapter extends AiClipDetectorPort {
  /**
   * @param {{groqClient: import('groq-sdk').default, transcriptionModel: string, llmModel: string}} options
   */
  constructor({ groqClient, transcriptionModel, llmModel }) {
    super();
    this.groq = groqClient;
    this.transcriptionModel = transcriptionModel;
    this.llmModel = llmModel;
  }

  async detectViralSegments({ audioPath, maxClips, clipDurationSeconds, videoDurationSeconds }) {
    const transcriptSegments = await this.#transcribe(audioPath);
    if (transcriptSegments.length === 0) return [];

    const raw = await this.#askLlm({ transcriptSegments, maxClips, clipDurationSeconds, videoDurationSeconds });
    return parseSegments(raw);
  }

  async #transcribe(audioPath) {
    try {
      const result = await this.groq.audio.transcriptions.create({
        file: fs.createReadStream(audioPath),
        model: this.transcriptionModel,
        response_format: 'verbose_json',
        timestamp_granularities: ['segment'],
      });
      return (result.segments || []).map((s) => ({ start: s.start, end: s.end, text: String(s.text).trim() }));
    } catch (error) {
      throw new ExternalServiceError('AI_PROVIDER_ERROR', 'Error al transcribir el audio con Groq.', error);
    }
  }

  async #askLlm({ transcriptSegments, maxClips, clipDurationSeconds, videoDurationSeconds }) {
    const transcript = transcriptSegments
      .map((s) => `[${s.start.toFixed(1)}-${s.end.toFixed(1)}] ${s.text}`)
      .join('\n');

    try {
      const completion = await this.groq.chat.completions.create({
        model: this.llmModel,
        temperature: 0.3,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: buildSystemPrompt({ maxClips, clipDurationSeconds, videoDurationSeconds }) },
          { role: 'user', content: transcript },
        ],
      });
      return completion.choices?.[0]?.message?.content || '{}';
    } catch (error) {
      throw new ExternalServiceError('AI_PROVIDER_ERROR', 'Error al detectar clips virales con Groq.', error);
    }
  }
}

function buildSystemPrompt({ maxClips, clipDurationSeconds, videoDurationSeconds }) {
  return [
    'Eres un editor experto en contenido viral para TikTok, Reels y YouTube Shorts.',
    'Recibirás la transcripción de un video con timestamps en segundos con el formato [inicio-fin] texto.',
    `Elige hasta ${maxClips} fragmentos NO solapados con mayor potencial viral (gancho fuerte, emoción, dato sorprendente o frase citable).`,
    `Cada fragmento debe durar aproximadamente ${clipDurationSeconds} segundos y empezar/terminar en frases completas.`,
    Number.isFinite(videoDurationSeconds) ? `El video dura ${videoDurationSeconds.toFixed(1)} segundos.` : '',
    'Responde ÚNICAMENTE con JSON con esta forma:',
    '{"clips":[{"title":"string corto y llamativo","startSeconds":number,"endSeconds":number,"reason":"string"}]}',
  ]
    .filter(Boolean)
    .join('\n');
}

function parseSegments(rawContent) {
  let parsed;
  try {
    parsed = JSON.parse(rawContent);
  } catch (error) {
    throw new ExternalServiceError('AI_INVALID_RESPONSE', 'La IA devolvió una respuesta que no es JSON válido.', error);
  }

  const items = Array.isArray(parsed) ? parsed : parsed?.clips;
  if (!Array.isArray(items)) return [];

  const segments = [];
  for (const item of items) {
    try {
      segments.push(new ViralSegment(item));
    } catch {
      // Se ignoran segmentos con timestamps inválidos.
    }
  }
  return segments;
}

module.exports = GroqClipDetectorAdapter;
module.exports.parseSegments = parseSegments;
