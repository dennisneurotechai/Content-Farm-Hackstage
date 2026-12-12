// Test pentru intervalCerut din web/functions/neurotech-ai.mp4.js (răspunsurile 206 pentru video-ul demo). Rulare: node docs/video-demo/range.test.mjs
import assert from 'node:assert/strict'
const { intervalCerut } = await import(new URL("../../web/functions/neurotech-ai.mp4.js", import.meta.url))
assert.deepEqual(intervalCerut('bytes=0-1023', 5000), [0, 1023])
assert.deepEqual(intervalCerut('bytes=100-', 5000), [100, 4999])
assert.deepEqual(intervalCerut('bytes=-500', 5000), [4500, 4999])
assert.deepEqual(intervalCerut('bytes=0-99999', 5000), [0, 4999])
assert.equal(intervalCerut('bytes=6000-', 5000), null)
assert.equal(intervalCerut('bytes=-', 5000), null)
assert.equal(intervalCerut('items=0-1', 5000), null)
console.log('7 trecute, 0 picate')
