// Scene 'flower' (68.9 .. 98.4 s).  See re/notes_flower.md.  Start handler 0x258c4, init 0x25730, callback A (per tick) 0x2540c, frame function B 0x255f8, stop 0x25e90.
//  - tunnel (tunneli1.sro: 732 vertices, 1440 faces) textured with jeesus2.raw: face uv comes from the material rectangle (mat+0x20..0x34, scrolled by 59/refresh), vertex shade = two waves
//    plus noise made by the start handler, a sliding window of 349 faces is visible (A advances it 0.75 face/refresh); camera flies along the .lws camera path (266 frames, 0.15 frame/refresh).
//  - flower: kukka1.sro (111 vertices, 125 faces) morphing between kukka1 and one of the other 9 shape files, t = |sin(phase)|, child of the camera 1500 units ahead, spinning;
//    unshaded texture (jeesus1.raw) with env-map uv generated from the normals (ENV_UV_N2).  Script events 0x25358 (open: next shape, white/invert flash) and 0x253f0 (close).
import { Node, Mesh, Material, mat3, FLAG } from '../engine3d.js';
import { Rand } from '../engine.js';
import { FlowerScene, parseSROAny, identityShade, loadLWS, sampleCamera, morphMesh } from '../engine3d_flower.js';

// Per vertex shade of the tunnel, made by the start handler (0x259e9): two waves plus noise, clamped to 0..0x3ff.  The noise is rand()%600, so it depends on how often rand() was called before
// (once per drawn picture and drop in earlier scenes): another PC, another noise.  SEED is the rand() state of a run of the original started just before this scene.
const SEED = 137939659;
function tunnelShade(mesh, seed) {
  const r = new Rand(seed);
  for (let i = 0; i < mesh.nv; i++) {
    const v = Math.trunc(Math.sin(mesh.vx[i] * 0.05) * 300 * Math.cos(mesh.vy[i] * 0.04) + Math.sin(i * 0.04926108374384237) * 700) + r.next() % 600 - 300;
    mesh.vsh[i] = v < 0 ? 0 : v > 0x3ff ? 0x3ff : v;
  }
}
const f32 = Math.fround;
const PITCH_DEG = [-100, -70, -130, -80, -120, -90, -100, -110, -80];      // [0x103918]
const SHAPES = ['kukka1', 'kukka1-2', 'kukka1-3', 'kukka1-4', 'kukka1-5', 'kukka1-6', 'kukka1-7', 'kukka1-8', 'kukka2', 'kukka2-2'];
const SPEED = f32(0.02);   // [0x1038f4..] float table
const LAG = 1;             // the picture on screen was drawn one picture earlier

export default function make(dat, opt = {}) {      // opt.seed: rand() state at the scene start (tests against another run)
  const pal = dat.pal('flower/jeesus.pal');
  const texFlower = dat.get('flower/jeesus1.raw'), texTunnel = dat.get('flower/jeesus2.raw'), shd = dat.get('flower/jeesus.shd');
  const matT1 = new Material({ tex: texTunnel, shade: shd }), matT2 = new Material({ tex: texTunnel, shade: shd }), matF = new Material({ tex: texFlower, shade: identityShade() });
  const scene = new FlowerScene({ width: 320, height: 200, fov: 256, near: 0x2000 });      // 0x2c878 + [+0x3c]=0x100, [+0x44]=0x2000
  const cam = scene.camera = new Node(); scene.add(cam);
  const tunnel = new Mesh(parseSROAny(dat.get('flower/tunneli1.sro')), matT1, 1); tunnel.flags = 0;
  tunnelShade(tunnel, opt.seed || SEED);
  for (let f = 1; f < tunnel.nf; f += 2) tunnel.fmat[f] = matT2;
  const quad = (sc, m, f, fb) => { const mt = m.fmat[f]; const c = mt.corner; m.vu[m.fa[f]] = c[0]; m.vv[m.fa[f]] = c[1]; m.vu[m.fb[f]] = c[2]; m.vv[m.fb[f]] = c[3]; m.vu[m.fc[f]] = c[4]; m.vv[m.fc[f]] = c[5]; sc.drawFace(fb, m, f); };
  tunnel.setMapper(quad);
  scene.add(tunnel);
  const flower = new Mesh(parseSROAny(dat.get('flower/kukka1.sro')), matF, 1); flower.flags = FLAG.ENV_UV_N2; flower.bias = 0x35200;
  flower.parent = cam; flower.setPos(0, 0, 1500);
  scene.add(flower);
  const targets = SHAPES.map(n => new Mesh(parseSROAny(dat.get('flower/' + n + '.sro')), matF, 1));
  const small = (idx) => targets[idx + 1].nv < flower.nv || targets[idx + 1].nf < flower.nf;
  const lws = loadLWS(new TextDecoder().decode(dat.get('flower/tunnel1.lws')), 3000);
  const NF = tunnel.nf, ff = tunnel.fflags;

  // ---- A (0x2540c) as a pure function of the tick: state after n ticks, replayed from checkpoints (ticks 1..n; script events applied before the tick that follows them)
  const fresh = () => ({ n: 0, ctr: 0, f: 0, phase: 0, spin: 0, idx: 0, open: 1, ev: 0, past: [] });   // past: [shape, final phase] of the shapes shown before
  let cps = [fresh()], evSig = '';
  const cur = fresh();
  function fire(s, evs) {                            // script events up to now
    while (s.ev < evs.length && evs[s.ev].tick <= s.n) {
      const e = evs[s.ev++];
      if (e.fn === '0x25358') { s.past = [...s.past, [s.idx, s.phase]]; s.phase = 0; s.open = 1; s.spin = 0; s.idx = (s.idx + 1) % 9; } else if (e.fn === '0x253f0') s.open = 0;
    }
  }
  function stepA(s, evs) {
    fire(s, evs);
    s.n++; s.ctr++;
    if (s.open === 1) s.phase = f32(s.phase + SPEED);
    s.f = f32(s.f + 0.15);
    if (s.f > 260) { s.ctr = 0; s.f = 0; }
    s.spin = f32(s.spin + 0.02);
  }
  function stateAt(n, evs) {
    const sig = evs.map(e => e.fn + e.tick).join();
    if (sig !== evSig) { evSig = sig; cps = [fresh()]; }
    let k = Math.min(Math.floor(n / 256), cps.length - 1); Object.assign(cur, cps[k]);
    if (cur.n > n) Object.assign(cur, fresh());
    while (cur.n < n) { stepA(cur, evs); if (cur.n % 256 === 0 && cps.length === cur.n / 256) cps.push({ ...cur }); }
    fire(cur, evs);                                  // the frame function runs right after the script poll (it waits for the page flip)
    return cur;
  }
  const cv = new Float64Array(6);
  let evsRef = null, evs = [];
  return {
    id: 'flower', palette: pal, scene, tunnel, flower, stateAt,
    render(fb, tick, rt) {
      if (tick <= LAG) { fb.fill(0); return; }          // nothing has been drawn yet (the first frame appears LAG ticks after the start)
      const raw = rt && rt.events;
      if (raw !== evsRef) {                              // script events 0x25358 / 0x253f0
        evsRef = raw;
        evs = (raw || []).filter(e => e.fn === '0x25358' || e.fn === '0x253f0');
      }
      const s = stateAt(tick - LAG, evs);
      // tunnel face window (A: faces idx+348 appear, face idx disappears, idx = trunc(ctr*0.75), frozen once idx+348 >= nf)
      const k = Math.min(Math.trunc(s.ctr * 0.75), NF - 349), lo = s.ctr === 0 ? -1 : k, hi = s.ctr === 0 ? 349 : Math.max(k + 348, 349);
      for (let i = 0; i < NF; i++) ff[i] = (i > lo && i <= hi) ? ff[i] & ~1 : ff[i] | 1;
      const X = (59 * (tick - LAG)) & 0xfff;           // texture scroll [0x10393c]: +0x3b per tick, & 0xfff
      matT1.corner = [X, X, X + 0x1000, X, X + 0x1000, X + 0x1000]; matT2.corner = [X, X, X + 0x1000, X + 0x1000, X, X + 0x1000];
      // flower: open/close, rotation (pitch from the shape table, spin), morph target0 -> target idx+1
      if (s.open) flower.flags &= ~FLAG.DISABLED; else flower.flags |= FLAG.DISABLED;
      mat3.euler(f32(PITCH_DEG[s.idx]) * 0.01745329252, s.spin, 0, flower.mat);
      // the last shapes have fewer vertices/faces than the flower mesh: the rest keeps the previous shape, so it is redone here (the picture then does not depend on what was drawn before a jump)
      if (small(s.idx)) for (const [idx, phase] of s.past.slice(-2)) morphMesh(flower, targets[0], targets[idx + 1], f32(Math.abs(Math.sin(phase))));
      morphMesh(flower, targets[0], targets[s.idx + 1], f32(Math.abs(Math.sin(s.phase))));
      // camera (0x240d8)
      sampleCamera(lws, s.f, cv);
      cam.setPos(Math.trunc(cv[0]), Math.trunc(cv[1]), Math.trunc(cv[2]));
      mat3.identity(cam.mat); mat3.rotY(cam.mat, cv[4]); mat3.rotX(cam.mat, -cv[3]); mat3.rotZ(cam.mat, -cv[5]);
      scene.clear(fb, 0); scene.render(fb);
    },
  };
}
