// Testele clipping-ului (K1), partea pură: momentele potrivite pe cuvinte și limitele lor, scenele, cadrajul 9:16 pe față,
// expresia de crop, filmarea reală în timeline (fără tăieri, hook doar la început, eticheta) și stilurile de subtitrare.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cropExpr, cropX, parseSceneCuts, scenes, snapMoments, transcriptForPrompt, wordsIn, facelessSamples, facesSplit, mergePlan, pickSpeaker, speechPieces } from '../src/clipping.ts';
import { buildTimeline, track } from '../src/timeline.ts';
import { buildAss } from '../src/ass.ts';
import { CLIPPING } from '../src/constants.ts';
import { ytDlpArgs } from '../src/clip-cut.ts';

const words = Array.from({ length: 300 }, (_, i) => ({ w: `c${i}`, s: i * 0.5, e: i * 0.5 + 0.4 }));   // 150 s de vorbire

test('momentele: pe cuvinte, între 15 și 60 s, fără suprapuneri, cel mult 10', () => {
  const m = snapMoments([
    { start_s: 10.2, end_s: 40.1, title: 'a', hook: 'h' },
    { start_s: 30, end_s: 50, title: 'suprapus', hook: 'h' },
    { start_s: 60, end_s: 65, title: 'prea scurt', hook: 'h' },       // întins la 15 s
    { start_s: 100, end_s: 190, title: 'prea lung', hook: 'h' },      // tăiat la 60 s, cât are episodul
    { start_s: 20, end_s: 10, title: 'invers', hook: 'h' },
  ], words, 150);
  assert.deepEqual(m.map((x) => x.title), ['a', 'prea scurt', 'prea lung']);
  assert.equal(m[0].start_s, 9.85);                                     // cuvântul de la 10 s, minus 0,15
  for (const x of m) assert.ok(x.end_s - x.start_s >= CLIPPING.minS && x.end_s - x.start_s <= CLIPPING.maxS + 0.5, `${x.title}: ${x.end_s - x.start_s}`);
  assert.deepEqual(wordsIn(words, 10, 11), [{ w: 'c20', s: 0, e: 0.4 }, { w: 'c21', s: 0.5, e: 0.9 }]);
  assert.match(transcriptForPrompt([{ text: ' Bună seara ', s: 12.34, e: 13 }]), /^\[12\.3\] Bună seara\n$/);
});

test('scenele și cadrajul: un cadraj pe scenă, pe fața cea mai mare; fără față, centrul', () => {
  assert.deepEqual(parseSceneCuts('n:0 pts_time:4.2 x\nn:1 pts_time:9.9 y'), [4.2, 9.9]);
  assert.deepEqual(scenes([0.3, 4.2, 4.5, 9.9], 12), [[0, 4.5], [4.5, 9.9], [9.9, 12]]);   // scenele sub 0,8 s lipite de cea dinainte
  // 1920x1080: cadrajul are 608 px lățime; fața mare la x 0,7
  assert.equal(cropX([{ t: 1, x: 0.65, y: 0.2, w: 0.1, h: 0.2 }, { t: 1, x: 0.1, y: 0.2, w: 0.02, h: 0.03 }], 1920, 1080), 1040);   // centrul feței 1344 px, minus jumătate din 608
  assert.equal(cropX([], 1920, 1080), 656);
  // doi oameni apropiați (încap amândoi în 608 px), cel mai mare alternează: crop pe grup, nu între ei pe jumătate
  const pair = [1, 2, 3, 4].flatMap((t) => [{ t, x: 0.40, y: 0.2, w: t % 2 ? 0.08 : 0.07, h: 0.2 }, { t, x: 0.55, y: 0.2, w: t % 2 ? 0.07 : 0.08, h: 0.2 }]);
  const x = cropX(pair, 1920, 1080);
  assert.ok(x <= 0.40 * 1920 && x + 608 >= 0.63 * 1920, `ambele fețe întregi în cadraj (x=${x})`);
  assert.equal(cropX([{ x: 0.98, y: 0, w: 0.02, h: 0.1 }], 1920, 1080), 1312);   // lipit de margine
  assert.equal(cropExpr([{ start: 0, x: 100 }, { start: 4.2, x: 300 }]), 'if(lt(t\\,4.200)\\,100\\,300)');
});

test('filmarea reală: tot fișierul, hook doar la început, eticheta clipping-ului; subtitrări word și karaoke', () => {
  const sb = { source_footage: true, label: CLIPPING.label, subtitle_style: 'karaoke' as const,
    shots: [{ index: 1, duration_s: 5, on_screen_text: 'Hook-ul' }] };
  const an = { 1: { speech: { text: 'Bună seara tuturor', segments: [{ text: 'Bună seara tuturor', s: 0.1, e: 2,
    words: [{ w: 'Bună', s: 0.1, e: 0.5 }, { w: 'seara', s: 0.6, e: 1.1 }, { w: 'tuturor', s: 1.2, e: 2 }] }] } } };
  const tl = buildTimeline(sb, [{ shot_index: 1, src: 'm.mp4', duration_s: 30, has_audio: true }], undefined, undefined, { analysis: an });
  const v = track(tl, 'video')[0];
  assert.equal(v.in_s, 0); assert.equal(v.duration_s, 30);             // fără head skip, fără tăiere la duration_s
  assert.equal(track(tl, 'text')[0].duration_s, CLIPPING.hookS);
  assert.equal(track(tl, 'label')[0].text, CLIPPING.label);
  assert.equal(tl.subtitle_style, 'karaoke');
  const kara = buildAss(tl)!;
  assert.match(kara, /,Kara,,0,0,0,,\{\\k40\}Bună \{\\k10\}\{\\k50\}seara \{\\k10\}\{\\k80\}tuturor/);   // pauzele dintre cuvinte ca \k separat
  const word = buildAss({ ...tl, subtitle_style: 'word' })!;
  assert.equal(word.match(/,Word,,/g)?.length, 3);
  assert.match(word, /Dialogue: 0,0:00:00.10,0:00:00.60,Word,,0,0,0,,Bună/);   // stă până începe cuvântul următor
});

test('yt-dlp: selectorul de format chiar urmează după -f, URL-ul după --', () => {
  const a = ytDlpArgs('https://youtu.be/x', '/tmp/j', '/usr/bin/node');
  assert.match(a[a.indexOf('-f') + 1], /^bv\*\[height<=1080\]\[vcodec\^=avc1\]/);
  assert.deepEqual(a.slice(-2), ['--', 'https://youtu.be/x']);
  assert.equal(a[a.indexOf('--js-runtimes') + 1], 'node:/usr/bin/node');
});

import { buildFfmpegArgs } from '../src/render.ts';

test('Headline: 16:9 pe negru, titlul pe tot clipul cu *cuvântul-cheie* în serif, subtitrări de cel mult 4 cuvinte în banda de jos, rupte la punctuație', () => {
  const sb = { source_footage: true, layout: 'letterbox' as const, subtitle_style: 'headline' as const,
    shots: [{ index: 1, on_screen_text: 'Am furat *săpunuri* din RDG' }] };
  const words = ['Unu', 'doi', 'trei', 'patru', 'cinci', 'spune.', 'când', 'îmi'].map((w, i) => ({ w, s: i * 0.5, e: i * 0.5 + 0.4 }));
  const an = { 1: { speech: { text: 'x', segments: [{ text: words.map((w) => w.w).join(' '), s: 0, e: 3.9, words }] } } };
  const tl = buildTimeline(sb, [{ shot_index: 1, src: 'e.mp4', duration_s: 20, has_audio: true }], undefined, undefined, { analysis: an });
  assert.equal(tl.layout, 'letterbox');
  assert.equal(track(tl, 'text')[0].duration_s, 20);                     // titlul stă tot clipul, nu doar 3,5 s
  const ass = buildAss(tl)!;
  assert.match(ass, /,Head,,0,0,0,,Am furat \{\\fnInstrument Serif\\i1\\fs92\\c&H00F6BB8D&\}săpunuri\{\\fnInter Tight ExtraBold\\i0/);
  assert.deepEqual([...ass.matchAll(/,HSub,,0,0,0,,(.+)$/gm)].map((m) => m[1]), ['Unu doi trei patru', 'cinci spune.', 'Când îmi']);
  const args = buildFfmpegArgs(tl, { 'e.mp4': '/x/e.mp4' }, '/x/o.mp4', '/x/s.ass').join(' ');
  assert.match(args, /force_original_aspect_ratio=decrease,pad=1080:1920:\(ow-iw\)\/2:\(oh-ih\)\/2:black/);
  assert.match(args, /fontsdir='[^']*assets\/fonts\/'/);
});

test('CC3 facesSplit: doi oameni la capetele cadrului 16:9 nu încap în 9:16; doi apropiați da; publicul mic nu contează', () => {
  const W = 1920, H = 1080;                                                // lățimea 9:16 = 608 px
  const far = [{ t: 1, x: 0.1, y: 0.3, w: 0.1, h: 0.2 }, { t: 1, x: 0.75, y: 0.3, w: 0.1, h: 0.2 }];
  const near = [{ t: 1, x: 0.4, y: 0.3, w: 0.08, h: 0.2 }, { t: 1, x: 0.52, y: 0.3, w: 0.08, h: 0.2 }];
  const crowd = [{ t: 1, x: 0.45, y: 0.3, w: 0.12, h: 0.2 }, { t: 1, x: 0.9, y: 0.1, w: 0.03, h: 0.05 }];
  assert.equal(facesSplit(far, W, H), true);
  assert.equal(facesSplit(near, W, H), false);
  assert.equal(facesSplit(crowd, W, H), false);
  assert.equal(facesSplit([far[0], { ...far[1], t: 2 }], W, H), false);     // în eșantioane diferite: nu e split
});

test('CC3 facelessSamples: eșantioanele fără nicio față întreagă pe lățime (tăiată la margine = lipsă)', () => {
  const faces = [{ t: 1, x: 0.3, y: 0.2, w: 0.3, h: 0.2 }, { t: 1, x: 0.8, y: 0.2, w: 0.3, h: 0.2 },
    { t: 2, x: -0.1, y: 0.2, w: 0.3, h: 0.2 }, { t: 3, x: 0.2, y: 0.2, w: 0.3, h: 0.2 }];
  assert.equal(facelessSamples(faces, 8), 6);                              // doar t=1 și t=3 au față întreagă
  assert.equal(facelessSamples([], 8), 8);
});

test('CC3 pickSpeaker: fața cu gura care se mișcă mai mult; la egalitate rămâne vorbitorul de dinainte; insigna mică nu contează', () => {
  const a = { x: 0.1, y: 0.3, w: 0.15, h: 0.3, motion: 3 }, b = { x: 0.7, y: 0.3, w: 0.15, h: 0.3, motion: 1 };
  const icon = { x: 0.02, y: 0.8, w: 0.05, h: 0.08, motion: 9 };
  assert.equal(pickSpeaker([a, b, icon]), a);
  assert.equal(pickSpeaker([{ ...a, motion: 1.1 }, b], b)?.x, 0.7);        // 1,1 vs 1: sub prag, rămâne b
  assert.equal(pickSpeaker([{ ...a, motion: 1.1 }, b], null)?.x, 0.1);     // fără istoric: cea mai mare mișcare
  assert.equal(pickSpeaker([], b), b);
});

test('CC3 speechPieces: scena tăiată la începuturile de frază, fără bucăți sub 1,5 s', () => {
  assert.deepEqual(speechPieces(0, 10, [[0, 3], [3.2, 6], [6.5, 7], [7.1, 10]]), [[0, 3.2], [3.2, 7.1], [7.1, 10]]);
  assert.deepEqual(speechPieces(2, 4, [[2.5, 3]]), [[2, 4]]);                // scenă scurtă: o singură bucată
});

test('CC3 mergePlan: pașii vecini cu același cadraj se unesc, un pas nerezolvat rămâne', () => {
  const p = mergePlan([{ start: 0, x: 100, split: false }, { start: 2, x: 120, split: false }, { start: 4, x: 900, split: false }, { start: 6, x: 905, split: true }], 1920);
  assert.deepEqual(p.map((s) => s.start), [0, 4, 6]);
});
