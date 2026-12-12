// Teste pentru buildTimeline (src/timeline.ts): ordinea cadrelor, tăierea la durata din storyboard,
// cadre lipsă, subtitrări, drop-ul muzicii, eticheta AI.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTimeline, track, type Storyboard } from '../src/timeline.ts';
import { AI_LABEL_TEXT, OUTPUT } from '../src/constants.ts';

const sb: Storyboard = {
  music: { asset: 'music/m.mp3', drop_at_shot: 2, drop_s: 20 },
  shots: [
    { index: 2, duration_s: 3, dialogue: [{ line: 'Acum.' }] },
    { index: 1, duration_s: 4, dialogue: [{ line: 'Planul e' }, { line: 'pe mine.' }], on_screen_text: 'Planul' },
    { index: 3, duration_s: 5 },
  ],
};
const media = [
  { shot_index: 1, src: 's1.mp4', duration_s: 6, has_audio: true },   // mai lung decât storyboard-ul: tăiat la 4
  { shot_index: 2, src: 's2.mp4', duration_s: 2.5, has_audio: false }, // mai scurt: rămâne 2,5
];

test('cadrele în ordinea storyboard-ului, tăiate la durata cerută, cadrul fără video sărit', () => {
  const tl = buildTimeline(sb, media);
  const v = track(tl, 'video');
  assert.deepEqual(v.map((x) => [x.shot_index, x.start_s, x.duration_s, x.audio]), [[1, 0, 4, true], [2, 4, 2.5, false]]);
  assert.equal(tl.duration_s, 6.5);
  assert.equal(tl.width, OUTPUT.width); assert.equal(tl.fps, OUTPUT.fps);
});

test('subtitrări din replici, text pe ecran, eticheta AI pe tot clipul', () => {
  const tl = buildTimeline(sb, media);
  assert.deepEqual(track(tl, 'subtitles').map((x) => x.text), ['Planul e pe mine.', 'Acum.']);
  assert.deepEqual(track(tl, 'text').map((x) => x.text), ['Planul']);
  assert.deepEqual(track(tl, 'label'), [{ text: AI_LABEL_TEXT, start_s: 0, duration_s: 6.5 }]);
});

test('drop-ul: secunda 20 din piesă cade pe începutul cadrului 2 (secunda 4 din clip)', () => {
  const m = track(buildTimeline(sb, media, 'music/m.mp3', 60), 'music')[0];
  assert.equal(m.in_s, 16); assert.equal(m.duration_s, 6.5);
});

test('fără drop_s sau cu drop după finalul piesei: muzica de la 0', () => {
  assert.equal(track(buildTimeline({ ...sb, music: { drop_at_shot: 2 } }, media, 'm'), 'music')[0].in_s, 0);
  assert.equal(track(buildTimeline(sb, media, 'm', 10), 'music')[0].in_s, 0);
});

test('fără muzică: pista goală', () => {
  assert.deepEqual(track(buildTimeline(sb, media), 'music'), []);
});

test('niciun cadru video: eroare', () => {
  assert.throws(() => buildTimeline(sb, []), /niciun cadru/);
});

test('storyboard fără cadre: ia toate fișierele în ordinea lor', () => {
  assert.equal(buildTimeline({ shots: [] }, media).duration_s, 8.5);
});

test('J-cut: imaginea cadrului nou pierde 0,5 s din față, sunetul lui intră cu 0,5 s înainte, sincron cu sursa', () => {
  const tl = buildTimeline({ shots: [{ index: 1, duration_s: 3 }, { index: 2, duration_s: 3, cut_in: { type: 'j_cut' } }] },
    [{ shot_index: 1, src: 'a', duration_s: 3, has_audio: true }, { shot_index: 2, src: 'b', duration_s: 3, has_audio: true }]);
  const [a, b] = track(tl, 'video');
  assert.deepEqual([b.start_s, b.in_s, b.duration_s], [3, 0.5, 2.5]);
  assert.deepEqual([b.audio_start_s, b.audio_in_s, b.audio_duration_s], [2.5, 0, 3]);
  assert.equal(a.audio_duration_s, 2.5);                      // sunetul vechi se oprește unde intră cel nou
  // sincron: momentul din sursă e același pentru imagine și sunet
  assert.equal(b.start_s - b.in_s!, b.audio_start_s! - b.audio_in_s!);
  assert.equal(tl.duration_s, 5.5);
});

test('L-cut: sunetul cadrului vechi continuă peste cel nou cât are sursa (max 0,6 s)', () => {
  const tl = buildTimeline({ shots: [{ index: 1, duration_s: 3 }, { index: 2, duration_s: 3, cut_in: { type: 'l_cut' } }] },
    [{ shot_index: 1, src: 'a', duration_s: 5, has_audio: true }, { shot_index: 2, src: 'b', duration_s: 3, has_audio: true }]);
  const [a, b] = track(tl, 'video');
  assert.equal(a.audio_duration_s, 3.6);
  assert.deepEqual([b.audio_start_s, b.audio_in_s, b.audio_duration_s], [3.6, 0.6, 2.4]);
  assert.equal(b.start_s - b.in_s!, b.audio_start_s! - b.audio_in_s!);
});

test('L-cut fără sursă mai lungă: rămâne tăietură simplă; tipurile fără sunet decalat nu schimbă nimic', () => {
  const tl = buildTimeline({ shots: [{ index: 1 }, { index: 2, cut_in: { type: 'l_cut' } }, { index: 3, cut_in: { type: 'smash' } }] },
    [1, 2, 3].map((i) => ({ shot_index: i, src: `s${i}`, duration_s: 2, has_audio: true })));
  const v = track(tl, 'video');
  assert.deepEqual(v.map((x) => [x.start_s, x.audio_start_s, x.audio_duration_s, x.cut_in]), [[0, 0, 2, 'hard'], [2, 2, 2, 'l_cut'], [4, 4, 2, 'smash']]);
});

test('subtitrările urmează imaginea scurtată de J-cut', () => {
  const tl = buildTimeline({ shots: [{ index: 1, duration_s: 3 }, { index: 2, duration_s: 3, cut_in: { type: 'j_cut' }, dialogue: [{ line: 'Acum.' }] }] },
    [{ shot_index: 1, src: 'a', duration_s: 3, has_audio: true }, { shot_index: 2, src: 'b', duration_s: 3, has_audio: true }]);
  assert.deepEqual(track(tl, 'subtitles').map((x) => [x.start_s, x.duration_s]), [[3, 2.5]]);
});
