// Teste pentru variante (src/variants.ts): validarea overrides și efectul lor asupra timeline-ului.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyOverrides, parseOverrides } from '../src/variants.ts';
import { buildTimeline, track, type Storyboard } from '../src/timeline.ts';

const sb: Storyboard = {
  music: { asset: 'music/a.mp3', drop_at_shot: 2, drop_s: 10 },
  shots: [
    { index: 1, duration_s: 2, dialogue: [{ line: 'Unu.' }], on_screen_text: 'Început' },
    { index: 2, duration_s: 2, dialogue: [{ line: 'Doi.' }] },
    { index: 3, duration_s: 2, on_screen_text: 'Final' },
  ],
};
const media = [1, 2, 3].map((i) => ({ shot_index: i, src: `s${i}.mp4`, duration_s: 2.3, has_audio: true }));   // 2 s după primele 0,3 s sărite

test('alt hook: shot_order mută cadrul 3 în față, hook_text pe el; originalul rămâne neatins', () => {
  const v = applyOverrides(sb, { shot_order: [3, 1, 2], hook_text: 'Nu o să crezi cum a ieșit' });
  const tl = buildTimeline(v, media);
  assert.deepEqual(track(tl, 'video').map((x) => [x.shot_index, x.start_s]), [[3, 0], [1, 2], [2, 4]]);
  assert.deepEqual(track(tl, 'text').map((x) => [x.text, x.start_s]), [['Nu o să crezi cum a ieșit', 0], ['Început', 2]]);
  assert.equal(sb.shots[2].on_screen_text, 'Final');
});

test('alt text: textul pe cadru schimbat sau scos; subtitrările oprite', () => {
  const tl = buildTimeline(applyOverrides(sb, { on_screen_text: { 1: '', 2: 'Nou' }, subtitles: false }), media);
  assert.deepEqual(track(tl, 'text').map((x) => x.text), ['Nou', 'Final']);
  assert.deepEqual(track(tl, 'subtitles'), []);
});

test('alt sunet: altă piesă și alt drop; null = fără muzică', () => {
  const v = applyOverrides(sb, { music: 'music/b.mp3', drop_s: 5 });
  assert.equal(v.music?.asset, 'music/b.mp3'); assert.equal(v.music?.drop_s, 5); assert.equal(v.music?.drop_at_shot, 2);
  assert.equal(applyOverrides(sb, { music: null }).music?.asset, undefined);
});

test('shot_order poate scurta clipul (cadrele omise nu intră)', () => {
  assert.equal(buildTimeline(applyOverrides(sb, { shot_order: [2, 3] }), media).duration_s, 4);
});

test('parseOverrides: gol e ok, câmpurile greșite sunt refuzate cu mesaj clar', () => {
  assert.deepEqual(parseOverrides(undefined), {});
  assert.throws(() => parseOverrides({ hook: 'x' }), /necunoscute: hook/);
  assert.throws(() => parseOverrides({ shot_order: [] }), /shot_order/);
  assert.throws(() => parseOverrides({ subtitles: 'nu' }), /subtitles/);
  assert.throws(() => parseOverrides({ music: 3 }), /music/);
  assert.throws(() => parseOverrides([1]), /obiect/);
  assert.deepEqual(parseOverrides({ music: null, hook_text: 'x' }), { music: null, hook_text: 'x' });
});
