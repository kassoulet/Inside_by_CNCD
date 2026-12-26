// Shared by the node tools: the player's own Timeline and scenes, without a browser.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const web = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
const { Dat } = await import(web + '/js/dat.js'); const { Timeline } = await import(web + '/js/script.js'); const { FACTORIES } = await import(web + '/js/scenes/index.js');
const json = f => JSON.parse(fs.readFileSync(web + '/assets/' + f));
export function loadScenes() {
  const buf = fs.readFileSync(web + '/assets/INSIDE.DAT'), dat = new Dat(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
  const scenes = {}; for (const [id, f] of Object.entries(FACTORIES)) scenes[id] = f(dat);
  return { dat, scenes, tl: new Timeline(json('music_times.json').times, json('script_table.json'), scenes), make: (id, opt) => FACTORIES[id](dat, opt) };
}
/** FNV-1a over the 32-bit words of a 64000-byte screen (same as re/golden.py --hash) */
export function fnv(fb) { const w = new Uint32Array(fb.buffer, fb.byteOffset, 16000); let h = 0x811c9dc5; for (let i = 0; i < 16000; i++) h = Math.imul(h ^ w[i], 16777619); return (h >>> 0).toString(16).padStart(8, '0'); }
