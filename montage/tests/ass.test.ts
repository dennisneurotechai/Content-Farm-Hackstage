// Teste pentru buildAss (src/ass.ts): timpii ASS, escape-ul textului, stilurile pe piste.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assText, assTime, buildAss } from '../src/ass.ts';
import { buildTimeline } from '../src/timeline.ts';

test('assTime: h:mm:ss.cc', () => {
  assert.equal(assTime(0), '0:00:00.00');
  assert.equal(assTime(65.456), '0:01:05.46');
  assert.equal(assTime(3725.1), '1:02:05.10');
});

test('assText: acoladele scoase, backslash dublat, rând nou ca \\N, diacriticele păstrate', () => {
  assert.equal(assText('Ți-am zis {tag}\\ și\nmai departe'), 'Ți-am zis tag\\\\ și\\Nmai departe');
});

test('buildAss: câte un eveniment pe subtitrare, text pe ecran și etichetă, cu stilul potrivit', () => {
  const tl = buildTimeline({ shots: [{ index: 1, dialogue: [{ line: 'Planul e pe mine.' }], on_screen_text: 'EVADAREA' }, { index: 2 }] },
    [{ shot_index: 1, src: 'a', duration_s: 3.3, has_audio: true }, { shot_index: 2, src: 'b', duration_s: 2.3, has_audio: true }]);   // 0,3 s sărite
  const ass = buildAss(tl)!;
  assert.match(ass, /PlayResX: 1080/); assert.match(ass, /PlayResY: 1920/);
  assert.match(ass, /Dialogue: 0,0:00:00.00,0:00:03.00,Sub,,0,0,0,,Planul e pe mine\./);
  assert.match(ass, /Dialogue: 0,0:00:00.00,0:00:03.00,Text,,0,0,0,,EVADAREA/);
  assert.match(ass, /Dialogue: 0,0:00:00.00,0:00:05.00,Label,,0,0,0,,Conținut generat cu AI/);
  assert.equal(ass.match(/^Style: /gm)?.length, 7);                      // Sub, Text, Label + Word, Kara (K1) + Head, HSub (Headline)
  assert.match(ass, /^Style: Sub,Inter Tight ExtraBold,/m);              // fontul NeuroEdits
});

test('buildAss: fără niciun text → null', () => {
  const tl = buildTimeline({ shots: [] }, [{ shot_index: 1, src: 'a', duration_s: 1, has_audio: false }]);
  tl.tracks = tl.tracks.filter((t) => t.kind !== 'label');
  assert.equal(buildAss(tl), null);
});
