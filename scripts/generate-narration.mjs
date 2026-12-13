import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const MODEL = 'gemini-3.8-flash-tts';
const LANGUAGE = 'pt-BR';
const FALLBACK_VOICES = ['Sulafat', 'Vindemiatrix'];
const MIN_VALID_BYTES = 6 * 1024;
const REQUEST_PACING_MS = 450;
const MAX_RETRIES = 5;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT_DIR, 'public', 'assets', 'narration');
const MANIFEST_PATH = path.join(OUTPUT_DIR, 'manifest.json');

const NARRATOR_BASE =
  'Voz feminina brasileira calorosa de narradora literária de fábula noturna';

const CLIPS = [
  {
    id: 'prologue_1',
    transcript:
      'Quando a geada acordou as teias antigas, <short pause> nossa mãe não pediu socorro.',
    style: `${NARRATOR_BASE}; tom solene, dramático e pausado, com peso poético e respiração contida.`,
  },
  {
    id: 'prologue_2',
    transcript:
      'Ela partiu o próprio calor em dois — brasa para o passo, <short pause> luar para o olhar — e nos confiou à correnteza.',
    style: `${NARRATOR_BASE}; entrega suave, emotiva e agridoce, repleta de ternura maternal e cadência lírica.`,
  },
  {
    id: 'prologue_3',
    transcript:
      'Acordamos longe do ninho. <short pause> Mas lá no alto, na Árvore Ancestral, uma última fagulha ainda respira.',
    style: `${NARRATOR_BASE}; começo melancólico e baixo que se abre suavemente em uma centelha luminosa de esperança.`,
  },
  {
    id: 'prologue_4',
    transcript:
      'A floresta é grande demais para uma gata só. <short pause> Ainda bem que somos duas.',
    style: `${NARRATOR_BASE}; tom acolhedor e cúmplice, com sorriso suave na voz e determinação serena no desfecho.`,
  },
  {
    id: 'scene1',
    transcript:
      'A voz de Beatriz corta o medo como faísca. <short pause> A de Serena faz a floresta lembrar quem somos.',
    style: `${NARRATOR_BASE}; encantamento luminoso e maravilhamento de descoberta, com brilho gentil na entonação.`,
  },
  {
    id: 'scene2',
    transcript:
      'Sozinhas, somos pequenas demais para aquelas garras. <short pause> Mas um galho cai pesado quando alguém sabe chamar.',
    style: `${NARRATOR_BASE}; iniciando sussurrada em suspense tenso e virando para astúcia confiante e sorridente.`,
  },
  {
    id: 'scene3',
    transcript:
      'Por um instante, o frio lá em cima parece distante. <short pause> Com o calor da irmã ao lado, nenhuma ravina assusta.',
    style: `${NARRATOR_BASE}; leve, alegre, afetuosa e sorridente, transmitindo aconchego e cumplicidade.`,
  },
  {
    id: 'scene4',
    transcript:
      'A água guarda o que o vento levou. <short pause> Serena chama baixinho — e Beatriz responde com a única promessa que sabe fazer.',
    style: `${NARRATOR_BASE}; sussurro íntimo, nostálgico e melancólico, envolto em ternura silenciosa.`,
  },
  {
    id: 'scene5',
    transcript:
      'A flor da mãe jaz apagada sob a geada. <short pause> Se o escuro tentar nos derrubar, não corra — fique perto do meu passo.',
    style: `${NARRATOR_BASE}; tristeza profunda e contida no início, transformando-se em coragem firme, serena e protetora.`,
  },
  {
    id: 'scene6',
    transcript:
      'Falta pouco. <short pause> Lá em cima o ninho ainda nos espera — e agora o vento corre a nosso favor.',
    style: `${NARRATOR_BASE}; entusiasmada, luminosa e vibrante, com esperança crescente e ritmo impulsionado.`,
  },
  {
    id: 'scene7',
    transcript:
      'A Tecelã-Raiz guarda o inverno com garras e seda. <short pause> Nós guardamos uma à outra.',
    style: `${NARRATOR_BASE}; tensa, dramática e grave, culminando em coragem inabalável e devoção firme.`,
  },
  {
    id: 'scene8_1',
    transcript:
      'Na copa enfim quieta, o calor da mãe regressa — <short pause> não para ficar, mas para vê-las inteiras.',
    style: `${NARRATOR_BASE}; catártica e doce-amarga, voz suavemente embargada de carinho e despedida em paz.`,
  },
  {
    id: 'scene8_2',
    transcript:
      'O luar ainda tem fendas. <short pause> Mas onde duas irmãs dormem juntas, o inverno nunca mais entra.',
    style: `${NARRATOR_BASE}; paz profunda, acolhedora e reconfortante, como fechamento luminoso de canção de ninar.`,
  },
  {
    id: 'toast_fragment',
    transcript:
      'Uma centelha do ronronar de Mirela — o caminho até a copa é por aqui.',
    style: `${NARRATOR_BASE}; curiosidade gentil, sussurro encantado e brilho breve de descoberta.`,
  },
  {
    id: 'toast_downed',
    transcript: 'Não deixe o calor escapar — corra e lamba sua irmã!',
    style: `${NARRATOR_BASE}; urgente, preocupada e emotiva, com ritmo acelerado e apelo protetor.`,
  },
  {
    id: 'toast_revive',
    transcript: 'O gesto antigo da mãe ainda mora na ponta da língua.',
    style: `${NARRATOR_BASE}; alívio carinhoso, respiração solta e sorriso emocionado na voz.`,
  },
  {
    id: 'victory',
    transcript:
      'No oco iluminado da Árvore Ancestral, Beatriz e Serena descobriram que a promessa de Mirela nunca se apagou — viveu o tempo todo no calor entre uma irmã e outra.',
    style: `${NARRATOR_BASE}; serena, orgulhosa e luminosa, encerramento emocionante de conto atemporal.`,
  },
];

function cleanSubtitleText(transcript) {
  return transcript
    .replace(/\s*<[^>]+>\s*/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function hasFfmpeg() {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function parseWavMetrics(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 44) {
    throw new Error(`WAV buffer too small (${buffer?.length ?? 0} bytes).`);
  }
  const riff = buffer.subarray(0, 4).toString('ascii');
  const wave = buffer.subarray(8, 12).toString('ascii');
  if (riff !== 'RIFF' || wave !== 'WAVE') {
    throw new Error(`Invalid WAV header: expected RIFF/WAVE, got ${riff}/${wave}.`);
  }

  let byteRate = 0;
  let dataSize = 0;
  let offset = 12;

  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.subarray(offset, offset + 4).toString('ascii');
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;

    if (chunkId === 'fmt ' && dataStart + 12 <= buffer.length) {
      byteRate = buffer.readUInt32LE(dataStart + 8);
    } else if (chunkId === 'data') {
      const remaining = Math.max(0, buffer.length - dataStart);
      dataSize = chunkSize > 0 && chunkSize <= remaining ? chunkSize : remaining;
    }

    const paddedSize = chunkSize + (chunkSize % 2);
    if (paddedSize <= 0 && chunkId !== 'data') {
      break;
    }
    offset = dataStart + paddedSize;
  }

  if (byteRate <= 0 || dataSize <= 0) {
    throw new Error(
      `Malformed WAV chunks (byteRate=${byteRate}, dataSize=${dataSize}).`,
    );
  }

  const durationSec = Math.round((dataSize / byteRate) * 100) / 100;
  return { byteRate, dataSize, durationSec };
}

function hasValidAudioHeader(filePath, ext) {
  if (!fs.existsSync(filePath)) return false;
  const stat = fs.statSync(filePath);
  if (stat.size <= MIN_VALID_BYTES) return false;

  const fd = fs.openSync(filePath, 'r');
  try {
    const head = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, head, 0, 12, 0);
    if (bytesRead < 12) return false;

    if (ext === '.wav') {
      return (
        head.subarray(0, 4).toString('ascii') === 'RIFF' &&
        head.subarray(8, 12).toString('ascii') === 'WAVE'
      );
    }

    if (ext === '.mp3') {
      const isId3 = head.subarray(0, 3).toString('ascii') === 'ID3';
      const isMpegSync = head[0] === 0xff && (head[1] & 0xe0) === 0xe0;
      return isId3 || isMpegSync;
    }
    return false;
  } finally {
    fs.closeSync(fd);
  }
}

function convertWavToMp3(wavPath, mp3Path) {
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-v',
      'error',
      '-i',
      wavPath,
      '-codec:a',
      'libmp3lame',
      '-b:a',
      '128k',
      '-ar',
      '24000',
      '-ac',
      '1',
      mp3Path,
    ],
    { stdio: 'inherit' },
  );
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableError(err) {
  const status = err?.status ?? err?.statusCode;
  if (status === 429 || status === 408 || status === 409) return true;
  if (typeof status === 'number' && status >= 500 && status < 600) return true;
  const msg = String(err?.message ?? '');
  return /429|rate.?limit|resource.?exhausted|timeout|ECONNRESET|ETIMEDOUT|fetch failed/i.test(
    msg,
  );
}

async function withRetry(label, fn) {
  let attempt = 0;
  while (true) {
    attempt += 1;
    try {
      return await fn();
    } catch (err) {
      if (attempt >= MAX_RETRIES || !isRetryableError(err)) {
        throw err;
      }
      const backoffMs = Math.min(30_000, 2000 * 2 ** (attempt - 1)) + Math.floor(Math.random() * 500);
      console.warn(
        `[retry ${attempt}/${MAX_RETRIES - 1}] ${label} failed (${err?.status ?? err?.message}); waiting ${backoffMs}ms...`,
      );
      await sleep(backoffMs);
    }
  }
}

function scorePtBrNarratorVoice(voice) {
  const id = String(voice.id ?? '').toLowerCase();
  const display = String(voice.display_name ?? '').toLowerCase();
  const persona = String(voice.persona ?? '').toLowerCase();
  const desc = String(voice.description ?? '').toLowerCase();
  const pitch = String(voice.pitch ?? '').toLowerCase();
  const combined = `${id} ${display} ${persona} ${desc}`;

  let score = 0;
  if (id.includes('storyteller') || persona.includes('storyteller') || persona.includes('narrator')) {
    score += 50;
  }
  if (combined.includes('audiobook') || combined.includes('nature documentary')) {
    score += 20;
  }
  if (desc.includes('warm') || desc.includes('engaging') || desc.includes('empathic')) {
    score += 25;
  }
  if (desc.includes('calm') || desc.includes('reassuring') || desc.includes('gentle') || desc.includes('reflective')) {
    score += 12;
  }
  if (pitch === 'medium') score += 10;
  if (pitch === 'low') score += 6;
  if (combined.includes('commercial') || combined.includes('csagent') || combined.includes('fast-paced')) {
    score -= 30;
  }
  return score;
}

async function selectPtBrVoice(client) {
  try {
    const res = await withRetry('voices.list', () =>
      client.voices.list({
        language_code: [LANGUAGE],
        gender: ['female'],
        type: ['prebuilt'],
        page_size: 200,
      }),
    );

    const voices = res?.voices ?? [];
    if (voices.length > 0) {
      const ranked = voices
        .map((v) => ({ voice: v, score: scorePtBrNarratorVoice(v) }))
        .sort((a, b) => b.score - a.score || String(a.voice.id).localeCompare(String(b.voice.id)));

      const best = ranked[0];
      if (best && best.score >= 40 && best.voice.id) {
        return {
          id: best.voice.id,
          displayName: best.voice.display_name ?? best.voice.id,
          description: best.voice.description ?? '',
          source: 'extended-library',
        };
      }
    }
  } catch (err) {
    console.warn(
      `Warning: voices.list failed (${err?.status ?? err?.message}); falling back to studio voice.`,
    );
  }

  return {
    id: FALLBACK_VOICES[0],
    displayName: FALLBACK_VOICES[0],
    description: 'Studio fallback voice (Warm)',
    source: 'studio-fallback',
  };
}

function loadExistingManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) return null;
  try {
    return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch {
    return null;
  }
}

async function generateClipWav(client, clip, voiceId) {
  const interaction = await withRetry(`TTS ${clip.id}`, () =>
    client.interactions.create({
      model: MODEL,
      input: [
        {
          type: 'user_input',
          content: [
            {
              type: 'text',
              text: clip.transcript,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: clip.style,
                },
              ],
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [{ voice: voiceId, language: LANGUAGE }],
      },
    }),
  );

  const b64 = interaction?.output_audio?.data;
  if (!b64) {
    throw new Error(
      `No audio returned for ${clip.id} (status=${interaction?.status ?? 'unknown'}).`,
    );
  }
  return Buffer.from(b64, 'base64');
}

async function main() {
  if (!process.env.GEMINI_API_KEY) {
    console.error('Error: GEMINI_API_KEY environment variable is not set.');
    process.exit(1);
  }

  const force = process.argv.includes('--force');
  const useMp3 = hasFfmpeg();
  const ext = useMp3 ? '.mp3' : '.wav';

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const client = new GoogleGenAI({ httpOptions: { apiVersion: 'v1beta' } });
  const chosenVoice = await selectPtBrVoice(client);

  console.log(`Model:  ${MODEL}`);
  console.log(
    `Voice:  ${chosenVoice.id} (${chosenVoice.displayName} | ${chosenVoice.source})`,
  );
  if (chosenVoice.description) {
    console.log(`Detail: ${chosenVoice.description}`);
  }
  console.log(`Format: ${useMp3 ? 'MP3 128kbps (via ffmpeg)' : 'WAV 24kHz PCM (ffmpeg not found)'}`);

  const existingManifest = loadExistingManifest();
  const manifestClips = {};

  let generatedCount = 0;
  let reusedCount = 0;

  for (let i = 0; i < CLIPS.length; i += 1) {
    const clip = CLIPS[i];
    const cleanText = cleanSubtitleText(clip.transcript);
    const targetFileName = `${clip.id}${ext}`;
    const targetPath = path.join(OUTPUT_DIR, targetFileName);
    const targetUrl = `/assets/narration/${targetFileName}`;
    const existingEntry = existingManifest?.clips?.[clip.id];

    const canReuse =
      !force &&
      existingManifest?.model === MODEL &&
      existingManifest?.voice === chosenVoice.id &&
      existingEntry?.url === targetUrl &&
      existingEntry?.text === cleanText &&
      typeof existingEntry?.durationSec === 'number' &&
      existingEntry.durationSec > 0 &&
      hasValidAudioHeader(targetPath, ext);

    if (canReuse) {
      manifestClips[clip.id] = existingEntry;
      reusedCount += 1;
      console.log(
        `[${i + 1}/${CLIPS.length}] skip  ${clip.id} (${existingEntry.durationSec.toFixed(2)}s, cached)`,
      );
      continue;
    }

    const wavBuffer = await generateClipWav(client, clip, chosenVoice.id);
    const { durationSec } = parseWavMetrics(wavBuffer);

    if (useMp3) {
      const tmpWavPath = path.join(OUTPUT_DIR, `${clip.id}.tmp.wav`);
      const staleWavPath = path.join(OUTPUT_DIR, `${clip.id}.wav`);
      fs.writeFileSync(tmpWavPath, wavBuffer);
      try {
        convertWavToMp3(tmpWavPath, targetPath);
      } finally {
        if (fs.existsSync(tmpWavPath)) fs.unlinkSync(tmpWavPath);
      }
      if (fs.existsSync(staleWavPath)) fs.unlinkSync(staleWavPath);
    } else {
      const staleMp3Path = path.join(OUTPUT_DIR, `${clip.id}.mp3`);
      fs.writeFileSync(targetPath, wavBuffer);
      if (fs.existsSync(staleMp3Path)) fs.unlinkSync(staleMp3Path);
    }

    if (!hasValidAudioHeader(targetPath, ext)) {
      throw new Error(`Generated file failed validation: ${targetPath}`);
    }

    const finalBytes = fs.statSync(targetPath).size;
    manifestClips[clip.id] = {
      url: targetUrl,
      durationSec,
      text: cleanText,
    };
    generatedCount += 1;

    console.log(
      `[${i + 1}/${CLIPS.length}] ok    ${clip.id}${ext} (${durationSec.toFixed(2)}s, ${(finalBytes / 1024).toFixed(1)} KB)`,
    );

    if (i < CLIPS.length - 1) {
      await sleep(REQUEST_PACING_MS);
    }
  }

  const manifest = {
    model: MODEL,
    voice: chosenVoice.id,
    clips: manifestClips,
  };

  fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(
    `\nDone! Generated: ${generatedCount}, Reused: ${reusedCount}, Manifest: ${MANIFEST_PATH}`,
  );
}

main().catch((err) => {
  console.error('Narration generation failed:', err?.message ?? err);
  process.exit(1);
});
