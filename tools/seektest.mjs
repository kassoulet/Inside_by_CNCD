// node tools/seektest.mjs [JUMPS]
// Plays the whole demo at the player's rate (one picture per 4 tick interrupts, default speed 0.25), then jumps around: every jump must give the picture and palette that playing gave.
// Per scene: different pictures per second, ms per picture; and the time of a first jump to the scene's last picture on a fresh page.
import { loadScenes, fnv } from './portlib.mjs';
import { PICTURE_TICKS, TICK_HZ } from '../web/js/script.js';
const jumps = +(process.argv[2] || 300), fb = new Uint8Array(64000);
const player = () => { const p = loadScenes(); p.tl.setSpeed(0.25); return p; };
const show = ({ tl, scenes }, k) => { const st = tl.at(k), sg = st.seg; if (sg) scenes[sg.id].render(fb, st.sceneTick, { events: sg.events, seg: sg, tick: Math.floor(k * tl.spd(sg)), spd: tl.spd(sg), step: tl.step(sg) }); else fb.fill(0); return fnv(fb) + Buffer.from(st.pal).toString('latin1'); };
const p = player(), N = Math.floor((p.tl.endTick - 1) / PICTURE_TICKS), H = [], segs = p.tl.segs;
for (const s of segs) { const a = Math.ceil(s.start / PICTURE_TICKS) + 1, b = Math.min(N, Math.floor(s.end / PICTURE_TICKS)); let diff = 0, same = 0, worst = 0; const t0 = performance.now();
  for (let j = H.length; j <= b; j++) { const t = performance.now(); H.push(show(p, j * PICTURE_TICKS)); worst = Math.max(worst, performance.now() - t); if (j > a) H[j].slice(0, 8) !== H[j - 1].slice(0, 8) ? diff++ : same++; }
  const ms = (performance.now() - t0) / (b - a + 1), q = player(), t1 = performance.now(); show(q, b * PICTURE_TICKS - 4 * PICTURE_TICKS);
  console.log(`${s.id.padEnd(8)} pictures ${a}-${b}: ${(diff / (diff + same) * TICK_HZ / PICTURE_TICKS).toFixed(1)} different pictures/s, ${ms.toFixed(2)} ms each (worst ${worst.toFixed(0)}), first jump to its end ${(performance.now() - t1).toFixed(0)} ms`); }
let bad = 0; let s = 12345; const q = player();
for (let i = 0; i < jumps; i++) { s = Math.imul(s, 1103515245) + 12345 >>> 0; const j = (s >>> 8) % H.length; if (show(q, j * PICTURE_TICKS) !== H[j]) { bad++; if (bad < 9) console.log('jump to picture', j, 'differs'); } }
console.log(`${jumps - bad}/${jumps} jumps identical (picture and palette)`); process.exit(bad ? 1 : 0);
