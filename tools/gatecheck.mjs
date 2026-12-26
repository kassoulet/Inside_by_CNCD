// node tools/gatecheck.mjs GOLDEN_DIR [--from=TICK] [--to=TICK] [--list] [--shift=N] [--opt=SCENE:JSON ...]
// The player's own pictures (Timeline at the default speed 0.25, one picture per 4 tick interrupts) against a run of the original with its interrupt counter emulated:
//   python3 re/golden.py START_SEC NFRAMES GOLDEN_DIR 1 --k=4 --gate [--hash]
// Golden picture with global tick k is compared with the player at tick k (+ N pictures with --shift): palette (768 DAC bytes) and picture (hash, or bytes when the run kept its frames).
// Two scenes start from the state of rand(), which depends on how many pictures were drawn before; meta.json has it for every picture: --opt='flower:{"seed":N}' (N at tick 19688) and
// --opt='water:{"frameTicks":4,"t0":33740,"seed":N}' (N at tick 33736; one fish and ripple state per refresh, which the player holds at 28.6 per second).
import fs from 'fs'; import { loadScenes, fnv } from './portlib.mjs';
const dir = process.argv[2], arg = (n, d) => { const a = process.argv.find(x => x.startsWith('--' + n)); return a ? a.slice(n.length + 3) || true : d; };
const meta = JSON.parse(fs.readFileSync(dir + '/meta.json')), npy = f => { const b = fs.readFileSync(f); return b.subarray(10 + b.readUInt16LE(8)); };
const pals = npy(dir + '/pals.npy'), hashes = fs.existsSync(dir + '/hashes.json') ? JSON.parse(fs.readFileSync(dir + '/hashes.json')) : null, fd = hashes ? 0 : fs.openSync(dir + '/frames.npy'), off = hashes ? 0 : fs.fstatSync(fd).size - 64000 * meta.length;
const from = +arg('from', 0), to = +arg('to', 1e9), shift = +arg('shift', 0) * 4, p = loadScenes(), { tl } = p; tl.setSpeed(0.25);
for (const a of process.argv.filter(x => x.startsWith('--opt='))) { const o = a.slice(6), i = o.indexOf(':'); Object.assign(p.scenes, { [o.slice(0, i)]: p.make(o.slice(0, i), JSON.parse(o.slice(i + 1))) }); }
const fb = new Uint8Array(64000), g = Buffer.alloc(64000), res = new Map();
meta.forEach((m, i) => {
  const k = m.tick_total + shift; if (k < from || k > to || k < 0) return;
  const st = tl.at(k), sg = st.seg, raw = tl.segs[tl.seg]; if (!sg || st.ended) return;
  p.scenes[sg.id].render(fb, st.sceneTick, tl.rt(k, sg));
  let px = 0, dac = 0, max = 0;
  if (hashes) px = fnv(fb) === hashes[i] ? 0 : 1; else { fs.readSync(fd, g, 0, 64000, off + i * 64000); for (let j = 0; j < 64000; j++) if (g[j] !== fb[j]) px++; }
  for (let j = 0; j < 768; j++) { const d = Math.abs(pals[i * 768 + j] - st.pal[j]); if (d) { dac++; if (d > max) max = d; } }
  let r = res.get(raw); if (!r) res.set(raw, r = { id: sg.id, n: 0, okp: 0, okd: 0, px: 0, badp: [], badd: [] });
  r.n++; const at = (k - raw.start) >> 2; if (!px) r.okp++; else { r.px += px; r.badp.push(hashes ? at : at + ':' + px); } if (!dac) r.okd++; else r.badd.push(at + ':' + dac + '/' + max);
});
const some = a => arg('list') ? a.join(' ') : a.slice(0, 12).join(' ') + (a.length > 12 ? ' ...' : '');
for (const r of res.values()) console.log(`${r.id.padEnd(8)} pictures ${r.okp}/${r.n} identical${hashes || !r.badp.length ? '' : ` (mean ${(r.px / r.n).toFixed(0)} px off)`}, palettes ${r.okd}/${r.n}\n  pictures off: ${some(r.badp)}\n  palettes off (bytes/max): ${some(r.badd)}`);
