// Testele analizelor pure ale montajului: cadrele arse (burn.ts), locul textului (placement.ts),
// subtitrările pe vorbire (speech.ts) și room tone-ul (shot-audio.ts). Fără FFmpeg și fără modele.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { burntFrames, cleanRange } from '../src/burn.ts';
import { placeText, band, textHeight } from '../src/placement.ts';
import { charsPerLine, maxChars, noOverlap, speechEvents, splitSegment, spokenIn, speechSpan, type Speech } from '../src/speech.ts';
import { roomTone } from '../src/shot-audio.ts';
import { SUBS } from '../src/constants.ts';

test('cadrele arse: lanterna (YLOW de 3× mediana) e tăiată, laserele (1,4×) nu', () => {
  // ca a880b631 cadrul 4: 24 fps, 4 s, arsura între 1,4 și 2,7 s
  const lamp = Array.from({ length: 96 }, (_, i) => (i >= 34 && i < 65 ? 79 : 27));
  const r = cleanRange(lamp, 24)!;
  assert.deepEqual(r, [0, 1.417]);
  // după arsură rămân 31 de frame-uri, înainte 34: rămâne bucata dinainte
  const lasers = Array.from({ length: 96 }, (_, i) => (i >= 30 && i < 60 ? 47 : 33));
  assert.equal(burntFrames(lasers).some(Boolean), false);
  assert.equal(cleanRange(lasers, 24), undefined);
  // arsura la început: rămâne finalul
  assert.deepEqual(cleanRange([90, 90, 90, 30, 30, 30, 30, 30], 4), [0.75, 2]);
});

test('textul: fără fețe sus; fața sus îl mută jos; înălțimea crește cu rândurile', () => {
  assert.equal(placeText('Ai fugi după o hartă tatuată?', [], 1080, 1920), 'top');
  const head = [{ x: 0.3, y: 0.06, w: 0.4, h: 0.33 }];                 // ca a880b631 cadrul 1: capul sus
  const p = placeText('Ai fugi după o hartă tatuată?', head, 1080, 1920);
  assert.equal(p, 'lower');
  const [a, b] = band(p, textHeight('Ai fugi după o hartă tatuată?', 1080, 1920), 1920);
  assert.ok(a > 0.39 && b < 0.65, `banda ${a}–${b}`);
  assert.ok(textHeight('x'.repeat(80), 1080, 1920) > textHeight('x', 1080, 1920));
});

const sp: Speech = { text: 'Noaptea? Exact noaptea.', segments: [
  { text: 'Noaptea?', s: 0.3, e: 1.86, words: [{ w: 'Noaptea?', s: 0.3, e: 1.86 }] },
  { text: 'Exact noaptea.', s: 1.94, e: 2.88, words: [{ w: 'Exact', s: 1.94, e: 2.34 }, { w: 'noaptea.', s: 2.34, e: 2.88 }] }] };

test('subtitrări: o replică pe eveniment, la momentul ei pe axa clipului', () => {
  const ev = speechEvents(sp, 0.3, 2.5, 3.71);
  assert.deepEqual(ev.map(({ words: _w, ...e }) => e), [{ text: 'Noaptea?', start_s: 2.5, end_s: 4.06 }, { text: 'Exact noaptea.', start_s: 4.14, end_s: 5.08 }]);
  assert.deepEqual(ev[1].words, [{ w: 'Exact', s: 4.14, e: 4.54 }, { w: 'noaptea.', s: 4.54, e: 5.08 }]);   // cuvintele pe axa clipului
  // tăiate la fereastra sunetului; ce rămâne sub minEventS dispare
  assert.deepEqual(speechEvents(sp, 0.3, 0, 1.7).map((e) => e.text), ['Noaptea?']);
  assert.equal(spokenIn(sp, 0.3, 1.5), 'Noaptea?');
  assert.equal(spokenIn(sp, 0, 5), 'Noaptea? Exact noaptea.');
  assert.deepEqual(speechSpan(sp), [0.3, 2.88]);
});

test('subtitrări: replicile lungi se rup în cel mult 2 rânduri, suprapunerile se taie', () => {
  const words = 'Și tu ce ai acolo acum în noaptea asta lungă de vară la mare cu toți'.split(' ').map((w, i) => ({ w, s: i * 0.3, e: i * 0.3 + 0.25 }));
  const parts = splitSegment({ text: words.map((w) => w.w).join(' '), s: 0, e: 5, words });
  assert.ok(parts.length >= 2);
  for (const p of parts) assert.ok(p.text.length <= maxChars, p.text);
  assert.equal(charsPerLine, 22);                                         // 900 px utili / (72 × 0,56)
  assert.equal(maxChars, SUBS.maxLines * 22);
  assert.equal(parts.map((p) => p.text).join(' '), words.map((w) => w.w).join(' '));
  const n = noOverlap([{ text: 'b', start_s: 1, end_s: 2 }, { text: 'a', start_s: 0, end_s: 1.5 }]);
  assert.deepEqual(n, [{ text: 'a', start_s: 0, end_s: 1 }, { text: 'b', start_s: 1, end_s: 2 }]);
});

test('room tone: bucata cea mai liniștită, dar nu liniștea digitală', () => {
  const rate = 1000, x = new Float32Array(4000);
  for (let i = 0; i < 4000; i++) x[i] = i < 1000 ? 0 : i < 2000 ? 0.5 * Math.sin(i) : 0.01 * Math.sin(i);
  const r = roomTone(x, rate, 10)!;
  assert.ok(r.in_s >= 12 && r.in_s <= 13, `room la ${r.in_s}`);       // în a treia secundă, decalată cu 10
  assert.equal(roomTone(new Float32Array(4000), rate), undefined);
});
