export type GrokVoiceId = 'eve' | 'ara' | 'rex' | 'sal' | 'leo';

const GROK_VOICE_SET = new Set<string>(['eve', 'ara', 'rex', 'sal', 'leo']);

export function resolveGrokVoiceId(voiceOrRole?: string): GrokVoiceId {
  const raw = (voiceOrRole || '').trim().toLowerCase();
  if (GROK_VOICE_SET.has(raw)) {
    return raw as GrokVoiceId;
  }
  switch (raw) {
    case 'usher_whisper':
      return 'leo';
    case 'en-us-guyneural':
    case 'elder_male':
      return 'rex';
    case 'doctor_female':
    case 'en-us-arianeural':
      return 'ara';
    case 'friend_female':
    case 'en-us-ananeural':
      return 'sal';
    case 'narrator':
    case 'en-us-jennyneural':
    default:
      return 'eve';
  }
}

export function getGrokApiKey(): string | null {
  const key = (process.env.XAI_API_KEY || process.env.GROK_API_KEY || '').trim();
  if (!key || key === 'MY_XAI_API_KEY' || key === 'MY_GROK_API_KEY') {
    return null;
  }
  return key;
}

export async function synthesizeGrokTTSSegment(
  text: string,
  voiceOrRole?: string,
  language = 'en',
  apiKeyOverride?: string
): Promise<{ audioBase64: string; mimeType: string; voiceId: GrokVoiceId }> {
  const apiKey = apiKeyOverride || getGrokApiKey();
  if (!apiKey) {
    throw new Error(
      'XAI_API_KEY is not configured. Add your xAI Grok API key as XAI_API_KEY in the AI Studio Secrets panel.'
    );
  }

  const voiceId = resolveGrokVoiceId(voiceOrRole);
  const cleanText = text.trim();
  if (!cleanText) {
    throw new Error('Narration text cannot be empty.');
  }

  let lastErr: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ttsRes = await fetch('https://api.x.ai/v1/tts', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'grok-tts',
        text: cleanText,
        voice_id: voiceId,
        language: (language || 'en').trim() || 'en',
        output_format: {
          codec: 'mp3',
        },
      }),
    });

    const contentType = (ttsRes.headers.get('content-type') || '').toLowerCase();

    if (!ttsRes.ok) {
      let detail = `Grok TTS API error (${ttsRes.status})`;
      if (contentType.includes('application/json')) {
        const errJson = (await ttsRes.json().catch(() => ({}))) as {
          error?: string | { message?: string };
          message?: string;
        };
        if (typeof errJson.error === 'string') detail = errJson.error;
        else if (errJson.error && typeof errJson.error.message === 'string') {
          detail = errJson.error.message;
        } else if (typeof errJson.message === 'string') {
          detail = errJson.message;
        }
      } else {
        const errText = await ttsRes.text().catch(() => '');
        if (errText) detail = errText.slice(0, 240);
      }

      if (ttsRes.status === 429 || ttsRes.status >= 500) {
        lastErr = new Error(detail);
        await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
        continue;
      }
      throw new Error(detail);
    }

    if (contentType.includes('application/json')) {
      const jsonBody = (await ttsRes.json().catch(() => ({}))) as {
        audio?: string;
        audio_base64?: string;
        audio_url?: string;
        error?: string;
      };
      if (jsonBody.audio_base64 || jsonBody.audio) {
        return {
          audioBase64: String(jsonBody.audio_base64 || jsonBody.audio),
          mimeType: 'audio/mpeg',
          voiceId,
        };
      }
      if (jsonBody.audio_url) {
        const parsedAudioUrl = new URL(jsonBody.audio_url);
        if (parsedAudioUrl.protocol !== 'https:') {
          throw new Error('Grok TTS returned a non-HTTPS audio URL.');
        }
        const dl = await fetch(parsedAudioUrl.toString());
        if (!dl.ok) {
          throw new Error(`Failed to fetch Grok TTS audio URL (${dl.status}).`);
        }
        const buf = Buffer.from(await dl.arrayBuffer());
        return {
          audioBase64: buf.toString('base64'),
          mimeType: (dl.headers.get('content-type') || 'audio/mpeg').split(';')[0],
          voiceId,
        };
      }
      throw new Error(jsonBody.error || 'Grok TTS returned JSON without audio data.');
    }

    const audioBuf = Buffer.from(await ttsRes.arrayBuffer());
    if (audioBuf.length === 0) {
      throw new Error('Grok TTS returned an empty audio stream.');
    }

    const resolvedMime =
      contentType && (contentType.startsWith('audio/') || contentType === 'application/octet-stream')
        ? contentType === 'application/octet-stream'
          ? 'audio/mpeg'
          : contentType.split(';')[0]
        : 'audio/mpeg';

    return {
      audioBase64: audioBuf.toString('base64'),
      mimeType: resolvedMime,
      voiceId,
    };
  }

  throw lastErr ?? new Error('Grok TTS synthesis failed.');
}
