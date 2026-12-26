// node tools/ratecheck.mjs GOLDEN_DIR SCENE K [--opt=JSON] [--off=N]
// Compares a scene drawn with one picture per K scene ticks with a run of the original at the same K:
//   python3 re/golden.py START_SEC NFRAMES GOLDEN_DIR 1 --k=K --hash   (hashes.json: one FNV-1a hash per screen)
// Golden frame i is compared with the scene at tick K*(i+off) (off: the capture starts one or two frames before the scene).
import fs from 'fs'; import { loadScenes, fnv } from './portlib.mjs';
const [dir, id, k] = process.argv.slice(2), K = +k, arg = (n, d) => { const a = process.argv.find(x => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : d; };
const gold = JSON.parse(fs.readFileSync(dir + '/hashes.json')), { tl, make } = loadScenes();
const opt = JSON.parse(arg('opt', '{}')), fb = new Uint8Array(64000);
const run = (off, n) => { const sc = make(id, opt), seg = tl.segs.find(s => s.id === id), bad = []; const t0 = performance.now();
  for (let i = 0; i < n; i++) { const tick = K * (i + off); if (tick < 0) { bad.push(i); continue; } sc.render(fb, tick, { step: K, tick, spd: 1, seg, events: seg.events }); if (fnv(fb) !== gold[i]) bad.push(i); }
  return { off, bad, ms: (performance.now() - t0) / n }; };
const n = gold.length, o = arg('off'), best = o !== undefined ? { off: +o } : [-2, -1, 0, 1, 2, 3].map(x => run(x, Math.min(n, 60))).sort((a, b) => a.bad.length - b.bad.length)[0];
const r = run(best.off, n);
console.log(`${id} K=${K}: ${n - r.bad.length}/${n} frames identical (offset ${r.off}), ${r.ms.toFixed(2)} ms per picture; differing: ${r.bad.slice(0, 20).join(' ')}${r.bad.length > 20 ? ' ...' : ''}`);
