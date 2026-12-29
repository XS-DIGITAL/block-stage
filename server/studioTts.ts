const CARTESIA_URL = 'https://api.cartesia.ai/tts/bytes';
const ASSEMBLYAI_URL = process.env.ASSEMBLYAI_TTS_URL || 'https://tts.us.assemblyai.com/v1/speech';
type Provider = 'groq-orpheus' | 'cartesia-sonic' | 'assemblyai-tts';
type AudioResult = { audioBase64: string; mimeType: string; voiceId: string; provider: Provider };

const orpheusVoice = (role?: string) => {
  const v = (role || '').toLowerCase();
  if (['autumn','diana','hannah','austin','daniel','troy'].includes(v)) return v;
  if (/whisper|leo|usher/.test(v)) return 'daniel';
  if (/elder|rex|male/.test(v)) return 'austin';
  if (/doctor|ara|female/.test(v)) return 'diana';
  if (/friend|sal/.test(v)) return 'hannah';
  return 'troy';
};
const cartesiaVoice = (role?: string) => {
  const key = role ? `CARTESIA_VOICE_ID_${role.toUpperCase().replace(/[^A-Z0-9]+/g,'_')}` : '';
  return (key && process.env[key]) || process.env.CARTESIA_VOICE_ID || 'db6b0ed5-d5d3-463d-ae85-518a07d3c2b4';
};
const assemblyVoice = (role?: string) => {
  const key = role ? `ASSEMBLYAI_VOICE_ID_${role.toUpperCase().replace(/[^A-Z0-9]+/g,'_')}` : '';
  return (key && process.env[key]) || process.env.ASSEMBLYAI_VOICE_ID || 'aai-montgomery';
};
function chunks(text: string, max: number): string[] {
  const words = text.trim().replace(/\s+/g,' ').split(' ');
  const result: string[] = [];
  let current = '';
  for (const word of words) {
    if (!word) continue;
    if (word.length > max) throw new Error('A narration word exceeds the provider text limit.');
    const next = current ? current + ' ' + word : word;
    if (next.length > max) { if (current) result.push(current); current = word; }
    else current = next;
  }
  if (current) result.push(current);
  return result;
}
function wavParts(parts: Buffer[]): Buffer {
  if (parts.length === 1) return parts[0];
  const parsed = parts.map((b) => {
    if (b.toString('ascii',0,4)!=='RIFF' || b.toString('ascii',8,12)!=='WAVE') throw new Error('TTS provider did not return WAV audio.');
    let offset=12, fmt:Buffer|null=null, data:Buffer|null=null;
    while(offset+8<=b.length) {
      const id=b.toString('ascii',offset,offset+4), size=b.readUInt32LE(offset+4), begin=offset+8;
      if(id==='fmt ') fmt=b.subarray(begin,Math.min(b.length,begin+size));
      if(id==='data') data=b.subarray(begin,Math.min(b.length,begin+size));
      offset=begin+size+(size%2);
    }
    if(!fmt||!data) throw new Error('Invalid WAV chunks.');
    return {fmt,data};
  });
  const fmt=parsed[0].fmt, data=Buffer.concat(parsed.map(p=>p.data));
  const h=Buffer.alloc(12); h.write('RIFF'); h.writeUInt32LE(4+8+fmt.length+8+data.length,4); h.write('WAVE',8);
  const fh=Buffer.alloc(8); fh.write('fmt '); fh.writeUInt32LE(fmt.length,4);
  const dh=Buffer.alloc(8); dh.write('data'); dh.writeUInt32LE(data.length,4);
  return Buffer.concat([h,fh,fmt,dh,data]);
}
async function requestAudio(url:string, headers:Record<string,string>, body:unknown, label:string):Promise<Buffer> {
  const response=await fetch(url,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(60000)});
  if(!response.ok) throw new Error(`${label} ${response.status}: ${(await response.text().catch(()=>'' )).slice(0,300)}`);
  const audio=Buffer.from(await response.arrayBuffer());
  if(!audio.length) throw new Error(`${label} returned empty audio.`);
  return audio;
}
async function groq(text:string, role?:string):Promise<AudioResult> {
  const key=(process.env.GROQ_API_KEY||'').trim(); if(!key) throw new Error('GROQ_API_KEY not configured');
  const voice=orpheusVoice(role), parts:Buffer[]=[];
  for(const input of chunks(text,195)) {
    const response=await requestAudio('https://api.groq.com/openai/v1/audio/speech',{Authorization:`Bearer ${key}`},{model:'canopylabs/orpheus-v1-english',voice,input,response_format:'wav'},'Groq Orpheus');
    parts.push(response);
  }
  return {audioBase64:wavParts(parts).toString('base64'),mimeType:'audio/wav',voiceId:voice,provider:'groq-orpheus'};
}
async function cartesia(text:string, role?:string):Promise<AudioResult> {
  const keys:string[]=[];
  for(let i=1;i<=10;i++){const k=(process.env[`CARTESIA_API_KEY_${i}`]||'').trim();if(k&&!keys.includes(k))keys.push(k);}
  const legacy=(process.env.CARTESIA_API_KEY||'').trim();if(legacy&&!keys.includes(legacy))keys.push(legacy);
  if(!keys.length) throw new Error('No Cartesia API keys configured');
  const voice=cartesiaVoice(role), parts:Buffer[]=[];
  for(const input of chunks(text,900)){
    let audio:Buffer|undefined, errors:string[]=[];
    for(const key of keys){
      try {
        audio=await requestAudio(CARTESIA_URL,{'X-API-Key':key,'Cartesia-Version':'2025-04-16'},{model_id:process.env.CARTESIA_MODEL_ID||'sonic-3.6',transcript:input,voice:{mode:'id',id:voice},output_format:{container:'wav',encoding:'pcm_s16le',sample_rate:44100}},'Cartesia Sonic');
        break;
      } catch(e){errors.push(e instanceof Error?e.message:'Unknown error');}
    }
    if(!audio) throw new Error(`All Cartesia keys failed: ${errors.slice(-3).join(' | ')}`);
    parts.push(audio);
  }
  return {audioBase64:wavParts(parts).toString('base64'),mimeType:'audio/wav',voiceId:voice,provider:'cartesia-sonic'};
}
async function assembly(text:string, role?:string, language='english'):Promise<AudioResult> {
  const key=(process.env.ASSEMBLYAI_API_KEY||'').trim();if(!key)throw new Error('ASSEMBLYAI_API_KEY not configured');
  const voice=assemblyVoice(role),parts:Buffer[]=[];
  const languageName:Record<string,string>={en:'english',es:'spanish',de:'german',fr:'french',it:'italian',pt:'portuguese',hi:'hindi',ar:'arabic',ja:'japanese',ko:'korean',zh:'chinese',ur:'urdu',nl:'dutch',sv:'swedish',ru:'russian',da:'danish',vi:'vietnamese',tr:'turkish',he:'hebrew',fi:'finnish',no:'norwegian',ro:'romanian',ca:'catalan',af:'afrikaans'};
  const assemblyLanguage=languageName[language.toLowerCase()]||language||'english';
  for(const input of chunks(text,4800)) parts.push(await requestAudio(ASSEMBLYAI_URL,{Authorization:key},{text:input,voice_id:voice,language:assemblyLanguage,container:'wav',stream:false},'AssemblyAI TTS'));
  return {audioBase64:wavParts(parts).toString('base64'),mimeType:'audio/wav',voiceId:voice,provider:'assemblyai-tts'};
}

/** Provider order: Groq Orpheus -> Cartesia Sonic (10-key rotation) -> AssemblyAI TTS. No xAI/Grok fallback. */
export async function synthesizeStudioTTSSegment(text:string, voiceOrRole?:string, language='en'):Promise<AudioResult> {
  const errors:string[]=[];
  for(const [name,run] of [
    ['Groq Orpheus',()=>groq(text,voiceOrRole)],
    ['Cartesia Sonic',()=>cartesia(text,voiceOrRole)],
    ['AssemblyAI TTS',()=>assembly(text,voiceOrRole,language)]
  ] as Array<[string,()=>Promise<AudioResult>]>) {
    try { return await run(); }
    catch(e) { const message=e instanceof Error?e.message:'Unknown error';errors.push(`${name}: ${message}`);console.warn(`${name} failed; trying next narration provider`,message); }
  }
  throw new Error(`All narration providers failed. Configure GROQ_API_KEY, CARTESIA_API_KEY_1..10 (or CARTESIA_API_KEY), or ASSEMBLYAI_API_KEY. ${errors.join(' || ')}`);
}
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
