// Teste pentru buildTimeline cu analizele cadrelor (M2d–M2g, M3c): subtitrări după vorbire, vorbirea netăiată,
// cadrele arse scurtate, textul mutat de pe fețe, nivelul și patul de ambient, efectele sonore, cardul final.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTimeline, track, type Storyboard, type TimelineExtras } from '../src/timeline.ts';
import { buildAss } from '../src/ass.ts';
import { END_CARD, SFX_GAIN_DB, SFX_LEVEL, SOUND, TRANSITIONS } from '../src/constants.ts';

const sb: Storyboard = {
  shots: [
    { index: 1, duration_s: 2.5, dialogue: [{ line: 'Tunelul iese la mare.' }], on_screen_text: 'Ai fugi după o hartă tatuată?' },
    { index: 2, duration_s: 3, dialogue: [{ line: 'La mare? Noaptea?' }, { line: 'Exact noaptea.' }] },
    { index: 3, duration_s: 3, cut_in: { type: 'smash' } },
  ],
  cta: { text: 'Ia-ți bilet de pe beachplease.ro', url: 'https://beachplease.ro' },
};
const media = [1, 2, 3].map((i) => ({ shot_index: i, src: `s${i}.mp4`, duration_s: 4, has_audio: true }));
const extras: TimelineExtras = {
  analysis: {
    1: { speech: { text: 'Tunelul iese la mare.', segments: [{ text: 'Tunelul iese la mare.', s: 0.1, e: 1.6 }] },
         faces: [{ t: 1, x: 0.3, y: 0.06, w: 0.4, h: 0.33 }], audio: { lufs: -20, room_in_s: 2, room_duration_s: 1 } },
    2: { speech: { text: 'Noaptea? Exact noaptea.', segments: [
           { text: 'Noaptea?', s: 0.4, e: 1.8 }, { text: 'Exact noaptea.', s: 2, e: 3.9 }] }, audio: { lufs: -45, room_in_s: 0, room_duration_s: 1 } },
    3: { clean: [2.4, 4], audio: { lufs: -10 } },
  },
  sfx: { 2: { src: 'scripts/x/sfx-2.mp3', lufs: -42 } },
  endCard: { src: 'clips/c/A-card.mp4', text: 'Ia-ți bilet de pe beachplease.ro' },
};

test('vorbirea: începutul static se sare doar până la prima vorbă, finalul se lungește până la ultima', () => {
  const v = track(buildTimeline(sb, media, undefined, undefined, extras), 'video');
  assert.equal(v[0].in_s, 0.05);                                         // vorba începe la 0,1: nu se sar 0,3 s
  assert.equal(v[1].in_s, TRANSITIONS.headSkipS);
  assert.equal(v[1].duration_s, 3.7);                                    // spre 3,9 + 0,15, peste cele 3 s din storyboard, cât are fișierul
});

test('subtitrările urmează vorbirea: o replică pe eveniment, ce s-a rostit e scris pe cadru', () => {
  const tl = buildTimeline(sb, media, undefined, undefined, extras);
  const subs = track(tl, 'subtitles');
  assert.deepEqual(subs.map((x) => x.text), ['Tunelul iese la mare.', 'Noaptea?', 'Exact noaptea.']);
  const v = track(tl, 'video');
  assert.equal(subs[1].start_s, v[1].start_s + 0.1);                     // 0,4 în sursă, cadrul pornește de la 0,3
  assert.equal(v[1].spoken, 'Noaptea? Exact noaptea.');                  // fără timpi pe cuvânt: din segmente
  assert.equal(v[0].spoken, 'Tunelul iese la mare.');
});

test('cadrul ars: rămâne bucata curată', () => {
  const v = track(buildTimeline(sb, media, undefined, undefined, extras), 'video');
  assert.equal(v[2].in_s, 2.7); assert.equal(v[2].duration_s, 1.3);       // bucata 2,4–4, apoi head skip (rămâne peste 1 s)
});

test('textul pe ecran se mută de pe față; în ASS cu \\an și marginea locului', () => {
  const tl = buildTimeline(sb, media, undefined, undefined, extras);
  const t = track(tl, 'text');
  assert.equal(t[0].place, 'lower');
  assert.match(buildAss(tl)!, /,Text,,0,0,760,,\{\\an2\}Ai fugi/);
});

test('sunetul: nivel pe cadru plafonat, pat de ambient oprit înainte de smash, efect pe cadrul 2', () => {
  const tl = buildTimeline(sb, media, undefined, undefined, extras);
  const v = track(tl, 'video');
  assert.equal(v[0].gain_db, SOUND.shotTargetLufs + 20);                 // −20 → −18: +2 dB
  assert.equal(v[1].gain_db, SOUND.maxShotGainDb);                       // −45 ar cere +27: plafonat
  assert.equal(v[2].gain_db, -8);
  assert.equal(v[1].bed_duration_s, v[1].duration_s - TRANSITIONS.smashSilenceS);
  assert.equal(v[0].bed_duration_s, v[0].duration_s);
  assert.equal(v[2].room_in_s, undefined);                               // fără room tone: fără pat
  assert.deepEqual(track(tl, 'sfx').map((x) => [x.shot_index, x.start_s, x.gain_db]), [[2, v[1].start_s, SFX_LEVEL.targetLufs + 42]]);   // -42 → -26
  const plain = buildTimeline(sb, media, undefined, undefined, { ...extras, sfx: { 2: { src: 'a.mp3' } } });
  assert.equal(track(plain, 'sfx')[0].gain_db, SFX_GAIN_DB);              // nivel necunoscut: coborât fix
});

test('cardul final: după ultimul cadru, cu CTA-ul în centru; muzica și eticheta acoperă și cardul', () => {
  const tl = buildTimeline(sb, media, 'm.mp3', 60, extras);
  const v = track(tl, 'video'), last = v[v.length - 1];
  assert.equal(last.card, true); assert.equal(last.audio, false); assert.equal(last.duration_s, END_CARD.durationS);
  assert.equal(last.start_s + last.duration_s, tl.duration_s);
  const card = track(tl, 'text').find((x) => x.place === 'center')!;
  assert.equal(card.text, sb.cta!.text); assert.equal(card.start_s, last.start_s);
  assert.equal(track(tl, 'music')[0].duration_s, tl.duration_s);
  assert.equal(track(tl, 'label')[0].duration_s, tl.duration_s);
});

test('fără analize: comportamentul de dinainte (replicile din storyboard pe tot cadrul)', () => {
  const tl = buildTimeline(sb, media);
  assert.deepEqual(track(tl, 'subtitles').map((x) => x.text), ['Tunelul iese la mare.', 'La mare? Noaptea? Exact noaptea.']);
  assert.equal(track(tl, 'video')[0].in_s, TRANSITIONS.headSkipS);
  assert.equal(track(tl, 'text')[0].place, undefined);
});

test('varianta fără subtitrări le scoate și pe cele din vorbire; ce s-a rostit rămâne scris', () => {
  const tl = buildTimeline({ ...sb, subtitles: false }, media, undefined, undefined, extras);
  assert.equal(track(tl, 'subtitles').length, 0);
  assert.equal(track(tl, 'video')[0].spoken, 'Tunelul iese la mare.');
});

test('eticheta AI scrisă în textul generat se scoate (o pune montajul o dată); patul ultimului cadru continuă sub card', async () => {
  const { stripAiLabel } = await import('../src/timeline.ts');
  assert.equal(stripAiLabel('Ai fugi după o hartă tatuată? · Conținut generat cu AI'), 'Ai fugi după o hartă tatuată?');
  assert.equal(stripAiLabel('Conținut generat cu AI'), undefined);
  assert.equal(stripAiLabel('Beach, Please! · Costinești'), 'Beach, Please! · Costinești');
  const tl = buildTimeline({ ...sb, shots: sb.shots.map((s) => (s.index === 1 ? { ...s, on_screen_text: 'Titlu · Conținut generat cu AI' } : s)) },
    media, undefined, undefined, { ...extras, analysis: { ...extras.analysis, 3: { audio: { lufs: -18, room_in_s: 0, room_duration_s: 1 } } } });
  assert.equal(track(tl, 'text')[0].text, 'Titlu');
  const v = track(tl, 'video');
  assert.equal(v[2].bed_duration_s, v[2].duration_s + END_CARD.durationS);
});
