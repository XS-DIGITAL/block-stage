import { getGrokApiKey, synthesizeGrokTTSSegment } from './grokTts';

const GROQ_TTS_URL = 'https://api.groq.com/openai/v1/audio/speech';
const ORPHEUS_MODEL = 'canopylabs/orpheus-v1-english';
const ORPHEUS_VOICES = new Set(['autumn', 'diana', 'hannah', 'austin', 'daniel', 'troy']);

type SynthesizedAudio = {
  audioBase64: string;
  mimeType: string;
  voiceId: string;
  provider: 'groq-orpheus' | 'grok-tts';
};

function resolveOrpheusVoice(voiceOrRole?: string): string {
  const value = (voiceOrRole || '').trim().toLowerCase();
  if (ORPHEUS_VOICES.has(value)) return value;
  switch (value) {
    case 'usher_whisper':
    case 'leo':
    case 'rex':
    case 'elder_male':
      return 'daniel';
    case 'doctor_female':
    case 'ara':
      return 'diana';
    case 'friend_female':
    case 'sal':
      return 'hannah';
    case 'autumn':
    case 'diana':
    case 'hannah':
    case 'austin':
    case 'daniel':
    case 'troy':
      return value;
    case 'narrator':
    case 'eve':
    case 'en-us-jennyneural':
    default:
      return 'troy';
  }
}

function applyVocalDirection(text: string, role?: string): string {
  const value = (role || '').toLowerCase();
  if (/usher_whisper|whisper|leo/.test(value)) return '[gravelly whisper] ' + text;
  if (/elder_male|rex/.test(value)) return '[authoritatively] ' + text;
  if (/doctor_female|ara/.test(value)) return '[calmly] ' + text;
  if (/friend_female|sal/.test(value)) return '[friendly] ' + text;
  return text;
}

function splitAtSentenceBoundaries(text: string, maxLength = 195): string[] {
  const normalized = text.trim().replace(/\s+/g, ' ');
  if (!normalized) return [];
  const sentences = normalized.match(/[^.!?]+[.!?]*/g) || [normalized];
  const chunks: string[] = [];
  let current = '';
  const pushWords = (value: string) => {
    const words = value.split(/\s+/);
    for (const word of words) {
      if (!word) continue;
      if (word.length > maxLength) throw new Error('A single narration token exceeds the TTS input limit.');
      const next = current ? current + ' ' + word : word;
      if (next.length > maxLength) {
        if (current) chunks.push(current);
        current = word;
      } else current = next;
    }
  };
  for (const sentence of sentences) {
    const part = sentence.trim();
    if (!part) continue;
    const next = current ? current + ' ' + part : part;
    if (next.length <= maxLength) current = next;
    else {
      if (current) chunks.push(current);
      current = '';
      pushWords(part);
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function extractWavData(buffer: Buffer): { format: Buffer; data: Buffer } {
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('Orpheus returned audio that was not a valid WAV file.');
  }
  let offset = 12;
  let format: Buffer | null = null;
  let data: Buffer | null = null;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = Math.min(buffer.length, start + size);
    if (id === 'fmt ') format = buffer.subarray(start, end);
    if (id === 'data') data = buffer.subarray(start, end);
    offset = start + size + (size % 2);
  }
  if (!format || !data) throw new Error('Orpheus WAV is missing its format or audio data chunk.');
  return { format, data };
}

function joinWavBuffers(parts: Buffer[]): Buffer {
  const parsed = parts.map(extractWavData);
  const format = parsed[0].format;
  const pcm = Buffer.concat(parsed.map((part) => part.data));
  const riffSize = 4 + (8 + format.length) + 8 + pcm.length;
  const header = Buffer.alloc(12);
  header.write('RIFF', 0);
  header.writeUInt32LE(riffSize, 4);
  header.write('WAVE', 8);
  const fmtHeader = Buffer.alloc(8);
  fmtHeader.write('fmt ', 0);
  fmtHeader.writeUInt32LE(format.length, 4);
  const dataHeader = Buffer.alloc(8);
  dataHeader.write('data', 0);
  dataHeader.writeUInt32LE(pcm.length, 4);
  return Buffer.concat([header, fmtHeader, format, dataHeader, pcm]);
}

async function synthesizeWithOrpheus(
  text: string,
  voiceOrRole?: string
): Promise<SynthesizedAudio> {
  const apiKey = (process.env.GROQ_API_KEY || '').trim();
  if (!apiKey) throw new Error('GROQ_API_KEY is not configured.');
  const voiceId = resolveOrpheusVoice(voiceOrRole);
  const chunks = splitAtSentenceBoundaries(applyVocalDirection(text, voiceOrRole));
  if (!chunks.length) throw new Error('Narration text cannot be empty.');

  const wavParts: Buffer[] = [];
  for (const input of chunks) {
    const response = await fetch(GROQ_TTS_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: ORPHEUS_MODEL,
        voice: voiceId,
        input,
        response_format: 'wav',
      }),
    });
    if (!response.ok) {
      const detail = (await response.text().catch(() => '')).slice(0, 300);
      throw new Error(`Groq Orpheus TTS failed (${response.status}): ${detail || response.statusText}`);
    }
    wavParts.push(Buffer.from(await response.arrayBuffer()));
  }

  const audio = wavParts.length === 1 ? wavParts[0] : joinWavBuffers(wavParts);
  return {
    audioBase64: audio.toString('base64'),
    mimeType: 'audio/wav',
    voiceId,
    provider: 'groq-orpheus',
  };
}

/**
 * Prefer Groq Orpheus for expressive character narration. If it is not
 * configured or temporarily unavailable, preserve the studio's existing
 * xAI Grok TTS provider as the fallback.
 */
export async function synthesizeStudioTTSSegment(
  text: string,
  voiceOrRole?: string,
  language = 'en'
): Promise<SynthesizedAudio> {
  let groqError: Error | null = null;
  if ((process.env.GROQ_API_KEY || '').trim()) {
    try {
      return await synthesizeWithOrpheus(text, voiceOrRole);
    } catch (error) {
      groqError = error instanceof Error ? error : new Error('Groq Orpheus synthesis failed.');
      console.warn('Groq Orpheus unavailable; trying existing Grok TTS fallback:', groqError.message);
    }
  }

  if (getGrokApiKey()) {
    const fallback = await synthesizeGrokTTSSegment(text, voiceOrRole, language);
    return { ...fallback, provider: 'grok-tts' };
  }

  if (groqError) throw groqError;
  throw new Error('No narration provider is configured. Add GROQ_API_KEY for Groq Orpheus or XAI_API_KEY for the existing Grok TTS fallback.');
}
