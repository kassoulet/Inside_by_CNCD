// node tools/musictest.mjs [URL] [--short] [--pictures] : music against picture (musiclib.mjs says how).
//   URL: a live page instead of web/; WEB=DIR: serve another copy of web/ (e.g. an older version)
//   --short: start, jumps and pause only; --pictures: only print a fingerprint of the paused picture at each jump time
import { fileURLToPath } from 'url';
import { chiptuneRender, musicTest } from './musiclib.mjs';
import { STRETCH, TEMPO } from '../web/js/script.js';
const web = fileURLToPath(new URL('../web', import.meta.url));
const playing = "(document.querySelector('#play').textContent !== '\\u25b6')";
await musicTest({
  web, root: process.env.WEB, canvas: '#screen', ready: 'window.__inside && !!__inside.tl',
  render: await chiptuneRender(web, 'vendor/chiptune3.worklet.js', { interpolationFilter: 8, stereoSeparation: 50 }, TEMPO),
  modules: [{ file: 'assets/EYE.AMF', from: 0, secs: 195 }],
  play: `${playing} || document.querySelector('#play').click()`, pause: '__inside.pause()', playing, jump: t => `__inside.seek(${t})`, time: '__inside.nowT()',
  jumps: [5.33, 23.1, 47.7, 80.05, 121.3, 140.6, 160.2, 170.3, 100.3].map(t => t * STRETCH), long: 110,   // seconds of the module -> seconds of the player
  end: { near: 184, is: "document.querySelector('#scene').textContent === 'end'" },
});
