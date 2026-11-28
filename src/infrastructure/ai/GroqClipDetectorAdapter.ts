import fs from 'node:fs';
import type Groq from 'groq-sdk';
import { ViralSegment, type ViralSegmentProps } from '../../domain/entities/ViralSegment';
import { ExternalServiceError } from '../../domain/errors/DomainError';
import type { AiClipDetectorPort, DetectViralSegmentsParams } from '../../domain/ports/AiClipDetectorPort';

interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

export interface GroqClipDetectorOptions {
  groqClient: Groq;
  transcriptionModel: string;
  llmModel: string;
}

/**
 * Detecta momentos virales en dos pasos con Groq:
 *  1. Whisper transcribe el audio con timestamps por segmento.
 *  2. Un LLM elige los fragmentos más virales y devuelve JSON.
 */
export class GroqClipDetectorAdapter implements AiClipDetectorPort {
  private readonly groq: Groq;
  private readonly transcriptionModel: string;
  private readonly llmModel: string;

  constructor({ groqClient, transcriptionModel, llmModel }: GroqClipDetectorOptions) {
    this.groq = groqClient;
    this.transcriptionModel = transcriptionModel;
    this.llmModel = llmModel;
  }

  async detectViralSegments(params: DetectViralSegmentsParams): Promise<ViralSegment[]> {
    const transcript = await this.transcribe(params.audioPath);
    if (transcript.length === 0) return [];

    const raw = await this.askLlm(transcript, params);
    return parseSegments(raw);
  }

  private async transcribe(audioPath: string): Promise<TranscriptSegment[]> {
    try {
      const result = await this.groq.audio.transcriptions.create({
        file: fs.createReadStream(audioPath),
        model: this.transcriptionModel,
        response_format: 'verbose_json',
        timestamp_granularities: ['segment'],
      });
      // verbose_json incluye `segments`, que el tipo base de la SDK no declara.
      const segments = (result as unknown as { segments?: TranscriptSegment[] }).segments ?? [];
      return segments.map((s) => ({ start: s.start, end: s.end, text: String(s.text).trim() }));
    } catch (error) {
      throw new ExternalServiceError('AI_PROVIDER_ERROR', 'Error al transcribir el audio con Groq.', error);
    }
  }

  private async askLlm(transcript: TranscriptSegment[], params: DetectViralSegmentsParams): Promise<string> {
    const content = transcript.map((s) => `[${s.start.toFixed(1)}-${s.end.toFixed(1)}] ${s.text}`).join('\n');

    try {
      const completion = await this.groq.chat.completions.create({
        model: this.llmModel,
        temperature: 0.3,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: buildSystemPrompt(params) },
          { role: 'user', content },
        ],
      });
      return completion.choices[0]?.message?.content ?? '{}';
    } catch (error) {
      throw new ExternalServiceError('AI_PROVIDER_ERROR', 'Error al detectar clips virales con Groq.', error);
    }
  }
}

function buildSystemPrompt({ maxClips, clipDurationSeconds, videoDurationSeconds }: DetectViralSegmentsParams): string {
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

export function parseSegments(rawContent: string): ViralSegment[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawContent);
  } catch (error) {
    throw new ExternalServiceError('AI_INVALID_RESPONSE', 'La IA devolvió una respuesta que no es JSON válido.', error);
  }

  const items = Array.isArray(parsed) ? parsed : (parsed as { clips?: unknown })?.clips;
  if (!Array.isArray(items)) return [];

  const segments: ViralSegment[] = [];
  for (const item of items as ViralSegmentProps[]) {
    try {
      segments.push(new ViralSegment(item));
    } catch {
      // Se ignoran segmentos con timestamps inválidos.
    }
  }
  return segments;
}
