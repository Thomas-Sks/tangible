// Transcribes the presenter recording locally (whisper.cpp, CPU) into word-level
// captions for the video, and prints where speech starts to help set the offset.
// Usage: node scripts/transcribe.mjs public/facecam.mp4 [language] [model]
//   language: en, fr, fi… (default: auto)   model: base | small | medium (default: small)
// Output: public/<name>.captions.json  (import it in storyboard.ts as { transcript })
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { downloadWhisperModel, installWhisperCpp, toCaptions, transcribe } from '@remotion/install-whisper-cpp';

const [input, language = null, model = 'small'] = process.argv.slice(2);
if (!input) { console.error('Usage: node scripts/transcribe.mjs <video> [language] [model]'); process.exit(1); }

const whisperPath = path.resolve('whisper.cpp');
const version = '1.7.6';
await installWhisperCpp({ to: whisperPath, version });
await downloadWhisperModel({ model, folder: whisperPath });

const wav = path.resolve('out', `${path.parse(input).name}.16k.wav`);
fs.mkdirSync(path.dirname(wav), { recursive: true });
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', input, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wav]);

const result = await transcribe({
  inputPath: wav, whisperPath, whisperCppVersion: version, model,
  tokenLevelTimestamps: true, splitOnWord: true, language,
});
const { captions } = toCaptions({ whisperCppOutput: result });
const out = path.join(path.dirname(input), `${path.parse(input).name}.captions.json`);
fs.writeFileSync(out, JSON.stringify(captions, null, 1));
const first = captions.find((c) => c.text.trim());
console.log(`${captions.length} words -> ${out}`);
if (first) console.log(`Speech starts at ${(first.startMs / 1000).toFixed(2)} s: "${first.text.trim()}"`);
