// Teste pentru analiza piesei (src/music.ts): tempo, beat-uri, drop, pe un semnal sintetic cunoscut
// (120 BPM, kick slab apoi drop cu bas la 15,25 s) și pe același semnal trecut prin MP3 cu FFmpeg.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { analyzeMusic, analyzeSamples } from '../src/music.ts';
import { MUSIC_ANALYSIS } from '../src/constants.ts';

const RATE = MUSIC_ANALYSIS.rate;
const TMP = fileURLToPath(new URL('../tmp/music-test/', import.meta.url));

/** Piesa de probă: beat la fiecare 0,5 s (de la 0,25 s); după dropAt kick-ul crește și intră basul continuu. */
function track(seconds: number, dropAt?: number): Float32Array {
  const x = new Float32Array(seconds * RATE);
  let seed = 7;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE, loud = dropAt !== undefined && t >= dropAt;
    const sinceBeat = (t - 0.25 + 0.5) % 0.5;                         // timpul de la ultimul beat
    const kick = Math.sin(2 * Math.PI * 60 * sinceBeat) * Math.exp(-sinceBeat * 30) * (loud ? 0.8 : 0.15);
    const hat = noise() * 0.02 * Math.exp(-((t + 0.25) % 0.5) * 60);
    const bass = loud ? 0.3 * Math.sin(2 * Math.PI * 50 * t) : 0;
    x[i] = kick + hat + bass;
  }
  return x;
}

test('tempo 120 BPM, beat-urile pe grilă, drop-ul la 15,25 s', () => {
  const m = analyzeSamples(track(30, 15.25));
  assert.ok(Math.abs(m.bpm! - 120) < 3, `bpm ${m.bpm}`);
  const off = m.beats.map((b) => Math.abs(((b - 0.25 + 0.25) % 0.5) - 0.25));
  assert.ok(Math.max(...off.slice(2)) < 0.05, `beat-uri decalate: ${Math.max(...off)}`);
  assert.ok(Math.abs(m.drop_s! - 15.25) < 0.06, `drop ${m.drop_s}`);
  assert.ok(Math.abs(m.duration_s - 30) < 0.01);
});

test('piesă fără schimbare de energie: fără drop', () => {
  assert.equal(analyzeSamples(track(20)).drop_s, undefined);
});

test('semnal prea scurt: fără beat-uri', () => {
  assert.deepEqual(analyzeSamples(new Float32Array(1000)).beats, []);
});

test('analyzeMusic: același drop găsit într-un MP3 decodat cu FFmpeg', async () => {
  rmSync(TMP, { recursive: true, force: true }); mkdirSync(TMP, { recursive: true });
  const x = track(30, 15.25);
  writeFileSync(`${TMP}x.f32`, Buffer.from(x.buffer));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', `${TMP}x.f32`, '-ar', '44100', '-b:a', '192k', `${TMP}x.mp3`]);
  const m = await analyzeMusic(`${TMP}x.mp3`);
  assert.ok(Math.abs(m.drop_s! - 15.25) < 0.1, `drop ${m.drop_s}`);
  assert.ok(Math.abs(m.bpm! - 120) < 3, `bpm ${m.bpm}`);
});
