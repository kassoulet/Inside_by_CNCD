// node tools/tempotest.mjs : does libopenmpt, slowed down as the player asks (TEMPO in web/js/script.js), play every row of the module STRETCH times later than music_times.json says, also after jumps?
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { RATE, STRETCH, TEMPO, TICK_HZ } from '../web/js/script.js';
const web = fileURLToPath(new URL('../web', import.meta.url)); let Processor;
globalThis.AudioWorkletProcessor = class { constructor() { this.port = { postMessage: m => { this.said = m; } }; } }; globalThis.registerProcessor = (_n, c) => { Processor = c; };
globalThis.sampleRate = RATE; globalThis.currentTime = 0;
await import(path.join(web, 'vendor/chiptune3.worklet.js')); await new Promise(r => setTimeout(r, 200));
const times = JSON.parse(fs.readFileSync(path.join(web, 'assets/music_times.json'))).times, l = new Float32Array(128), r = new Float32Array(128);
const make = () => { const m = new Processor(), send = (cmd, val) => m.handleMessage_({ data: { cmd, val } });
  send('config', { repeatCount: 0, stereoSeparation: 50, interpolationFilter: 8 }); send('play', fs.readFileSync(path.join(web, 'assets/EYE.AMF'))); send('setCtl', { name: 'play.tempo_factor', val: String(TEMPO) }); return m; };
// the rows as they begin in the next `secs` seconds: [order, row, second]
const rows = (m, from, secs) => { const out = []; let was = ''; for (let n = 0; n < secs * RATE; n += 128) { m.process([], [[l, r]], {}); const { order, row } = m.said, k = order + ':' + row; if (k !== was) out.push([order, row, from + n / RATE]); was = k; } return out; };
const end = times[36][24], off = R => Math.max(...R.filter(([o, row]) => times[o][row] <= end).map(([o, row, t]) => Math.abs(t - times[o][row] * STRETCH)));
const whole = rows(make(), 0, end * STRETCH), far = off(whole), last = whole.at(-1);
let jumps = 0; for (let t = 3; t < end; t += 7.3) { const m = make(); m.jump(t); jumps = Math.max(jumps, off(rows(m, t, 1).slice(1))); }
const said = `the original's timer: ${(10000 / 35 / (4 * 25175000 / (800 * 449)) * 192 * 52 / 10000).toFixed(6)} s per music second; here ${(last[2] / times[last[0]][last[1]]).toFixed(6)}, STRETCH ${STRETCH}`;
console.log(`${said}\n${whole.length} rows, the farthest ${(far * 1000).toFixed(1)} ms from its time; after jumps ${(jumps * 1000).toFixed(1)} ms (blocks of ${(128000 / RATE).toFixed(1)} ms)`);
process.exit(far < 0.006 && jumps < 0.006 ? 0 : 1);
