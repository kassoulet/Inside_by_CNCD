# INSIDE (CNCD, The Gathering 1996) - JavaScript port + reverse engineering

<!-- screenshots -->
<p align="center">
<a href="https://kassoulet.github.io/Inside_by_CNCD/"><img src="figures/screenshots/1.webp" width="24%" alt="Screenshot 1 of the web port"></a>
<a href="https://kassoulet.github.io/Inside_by_CNCD/"><img src="figures/screenshots/2.webp" width="24%" alt="Screenshot 2 of the web port"></a>
<a href="https://kassoulet.github.io/Inside_by_CNCD/"><img src="figures/screenshots/3.webp" width="24%" alt="Screenshot 3 of the web port"></a>
<a href="https://kassoulet.github.io/Inside_by_CNCD/"><img src="figures/screenshots/4.webp" width="24%" alt="Screenshot 4 of the web port"></a>
</p>

Pictures of the web port. [Play it in the browser](https://kassoulet.github.io/Inside_by_CNCD/).
<!-- /screenshots -->

## Run
```
cd web && python3 -m http.server 8000      # http://localhost:8000/  (click / Space to start: sound needs a user gesture)
```
Player: the real 320x200 mode-13h index buffer, stretched to a **4:3** display box (the original's pixels are not square), music `EYE.AMF` through libopenmpt (`web/vendor`),
play/pause, a **seek bar that works anywhere** (the whole demo is a function of the music position: the original's script table is keyed on AMF order/row, and the scenes are pure functions
of the tick, so seeking = set the module position and re-render), scene jump list, fullscreen. Keys: Space, Left/Right (5 s; Shift 1 s; Ctrl 30 s), `,` `.` one picture back/forward when paused, 1-9 scene, Home/End, F, M, P, D, C.
**CRT option** (checkbox / `C`, remembered, default off): a CSS-only scanline overlay (one soft dark band per source row + faint vignette), display only. To avoid moire the picture is then sized to a whole number k of device pixels per source row (k = floor(available height / 200), 4:3 kept); unavailable when k < 2 (small window).
Write-ups: `web/doc.html?f=WRITEUP-asm.md` and `?f=WRITEUP-effects.md` (the sources are `WRITEUP-asm.md`, `WRITEUP-effects.md` next to this file).

## What is here
* `INSIDE.EXE INSIDE.DAT EYE.AMF ...` originals (untouched).
* `re/` reverse engineering: `unpack_pmodew.py` (PMODE/W loader under Unicorn -> `mem0.bin`, pristine image at the entry point), `emu.py` (boots the real program), `golden.py` (virtual 285.7 Hz clock,
  ground-truth frames), `ds.py`/`xref.py` (disassembly helpers), `script.py` (script table), `notes_*.md` (per-scene notes with function maps and verified snippets), `SCENE_CONTRACT.md`, `dat_listing.txt`, `assets/` (the 96 unpacked files).
* `tools/` `dat.py` (INSIDE.DAT unpacker), `timemap.py`, `cmp.py` (golden vs port), `render_node.mjs`, `test_mappers.mjs` ...
* `web/` the player (ES modules, no build). `js/engine3d.js` = the 3D engine; `js/scenes/*.js` = one module per scene.
* `WRITEUP-asm.md`: 15 verified asm snippets. `WRITEUP-effects.md`: timeline, 3D engine, tricks, objects and scenes.

INSIDE.DAT: `u32 usize` + LZSS (flag byte LSB first; literal = 1; 2-byte match = 12-bit distance, 4-bit length+3); the 2.7 MB result ends with a 96-entry directory (name[0x20], size, offset, pad[2]).

## Faithful vs approximated (honest)
**The player against the original with its interrupt counter (2026-12-26).** `golden.py --k=4 --gate` runs the original with one interrupt in four doing the visible work and one drawn picture per refresh; `tools/gatecheck.mjs` compares every picture the player shows (default speed) with it.
```
cd re && python3 golden.py 0 13070 ~/tmp/claude/inside/run0 1 --k=4 --gate      # the whole demo in one run, 837 MB, about 10 minutes (or START_SEC N for a part)
node tools/gatecheck.mjs ~/tmp/claude/inside/run0
```
The palette (768 DAC bytes) is identical on **all 13053 pictures** of the demo. The pictures (64000 bytes each):

| scene | identical | the others |
|---|---|---|
| intro | 3/1401 | twice the original's speed by choice, see below |
| logo | 703/704 | the first (*) |
| credits | 2105/2109 | the first (*); three with 1 to 9 pixels off |
| `nigga` 1 | 708/709 | one with 32 pixels off |
| flower | 903/2104 | 79 pixels (median), at most 3434, cause not pinned down; needs that run's `rand()` state (`--opt='flower:{"seed":983235173}'`), see below |
| flight | 1406/1407 | the first (226 pixels) |
| water | 1/1324 | fish and ripples held by choice, see below |
| `nigga` 2 | 768/786 | up to 101 pixels off in a corner |
| twirl | 153/703 | 1 to 3 pixels, cause unknown; the first (*) |
| temple | 1661/1806 | 15 with 1 or 2 pixels off; the last 130 are after the stop handler, on a black screen |

(*) in the first picture of a scene the original still shows the previous scene's last page, the port shows black (under the white flash in most scenes).

What this corrected in the player (before, everything below ran at a wrong speed or time):
* **Flashes and fades last 4 times longer**: one palette step per refresh. White flash 0.21 s (was 0.05), inverted flash 0.28 s (0.07), fade to black 0.56 s (0.14), the intro's fade-in 1.68 s (0.42), the flight's 0.84 s (0.21).
* **What the original computes from its tick counters runs 4 times faster** (4 per refresh, was 1): in the temple the beams, flares, zoom and light (the beams swing in 3.9 s, was 15.7 s), in `nigga` the light and the shadow.
* **The water's spiral turns 4 times slower**: once in 4.8 s (was 1.2 s).
* `nigga`: this scene waits for the page flip, so its camera drift (last seconds of both parts) has a real speed, 30 units per refresh; it was held at a fifth of that. The change of the warp at 61.5 s and 146.4 s never came at the default speed (counted in the wrong ticks); it now does. The grid of the last variant (144.6 s) starts from the right angle.
* `flower`: every second shape opens with an inverted flash, not a white one. `flight` fades in from black; the inverted flash the player had there came from captures started in the middle of the demo.
* Pictures come one refresh after they are drawn, as in the original. The player had the delay of the old captures (10 to 30 scene ticks), so logo, `nigga` and twirl were 0.13 s late, the flower 0.20 s and the credits 0.41 s.
* **`flight`** (98.4-118 s): the ships steer 4 times faster, so ships and camera fly the original's path; ships and camera take one step per refresh. The path also depends on the `rand()` state, which depends on how many pictures were drawn before: the player uses the state of this whole run (78589 draws after `srand(0x45eafc)`).

**Still not the original's speed:**
* **`intro`**: twice the original's animation speed, by choice (the user asked for it). Its fade-in is the original's.
* **`water`**: fish and ripples by choice at 28.6 states/s; the original moves them once per drawn picture and does not wait for the screen, so it has no speed of its own there. With one state per refresh (`--opt='water:{"frameTicks":4,"t0":33740}'`) and that run's `rand()` state the port gives 1319/1324 pictures; the other five differ by at most 7 pixels.

The numbers in the rest of this section are older: they come from captures **without** the interrupt counter and at 10 interrupts per picture. They check the drawing code, not speeds, and the palette comparisons among them can no longer be repeated with the player's timeline.

Bit-exact in palette-index space against the original run in the emulator (0 differing pixels): **logo, intro, water, credits (842/843; the 1 other frame is the previous scene's stale page still on screen; palette DAC also exact, RGB MAE 3.41 -> 0.21, only the 2 first frames of the golden run differ)**; the six face functions (180/180 recorded triangles).
Bit-exact (palette-index space, 0 differing pixels): **nigga, all four variants** (3 and 4: the lit room box rebuilt with the engine, 140+ frames each; 1 and 2: the warped grid is an engine mesh drawn by the LIGHTMAP face function with float32 phase accumulators, every checked frame exact, was ~96 % of pixels).
Near-exact: **twirl** (except around palette flashes), **flower** (75 % of frames exact, the rest are flash frames), **temple** (bit exact on all frames from the scene start (including its first two palette-flash frames since the start flash is deferred by the script lag; formerly ~10 ticks early) to the end; the 181 s fade-out palette now matches the golden run too, the script poll of this scene runs one frame late; the 1.4 px/frame residue was a depth-sort tie order, fixed).
**Sound.** `EYE.AMF` is a 4-channel module with hard L/R panning; the player renders it with libopenmpt's stereo separation at 50 % (`stereoSeparation` in `web/js/main.js`, 100 = panning exactly as written, 0 = mono) so the voices are not stuck in one speaker.
Bit-exact in palette-index space: **flight** (at the old captures' steering speed, no longer in the player: 519/519 golden frames from 98.38 s, 0 differing pixels; `selfCheck()` in `flightlib.js` still compares that path, 0 differing; engine mappers and sprite code, ship scale 0x1999/65536, camera/ship path re-derived and simulated (rand()-driven, integer positions identical to the emulator over the whole scene); its start positions are derived (init `srand(0x45eafc)` + the original's rand draws, `INIT` in `flightlib.js`; the rand state at the flight start = that seed advanced by the 1055 draws of the catch-up run from 98.38 s, a run-dependent count: from t=0 it depends on the frame rate), and RGB is exact too: MAE 0.00, the palette matches the DAC on 518 of 519 golden frames; the remaining one is golden frame 0, a capture-start artefact: 580 DAC bytes, max 5, residue of the previous black fade that the golden run did not play from the start). The scene END was checked against a second golden (113.99 s, 600 frames, ends in the water scene; scene state differs there because of the catch-up start, so only the palette is comparable): the end fade-out (0x1c438) and the start of the next scene (white flash + palette, water) run 15 ticks after the generic firing tick (`endLag: 15` in `scenes/flight.js`); before: 761 DAC bytes off on 4 + 3 golden frames of the fade and 768/755/735 at the water start, after: 0 differing DAC bytes over all 600 frames (except the catch-up frame 0). Water's own pixels in that run are not exact (604 px off at best, other rand history), so the water start tick itself is not verified there.
Data embedded instead of regenerated because they depend on `rand()` history: credits flight path (`creditsdata.js`), flight height field and the flight's rand count (run-dependent), temple flare directions. (The water seed and the fish start are no longer captured: derived from `srand(0x45eafc)` + the original's 1055 rand draws, see `re/notes_water.md`; the draw count is exact for a run started mid-demo like the golden captures, in a run from t=0 it depends on the machine speed/frame rate.)
Palette flashes and fades are run by `script.js`/`fade.js` (exact on every picture, table above).

Figures and 3D: `figures/` (`tools/make_figures.py`), `web/viewer3d.html` (interactive viewer of the `.sro` meshes, `tools/export_meshes.py`).

**Speed of the whole demo (corrected 2026-12-27: it ran 1.7 % too fast).** The program calls its music player four times per screen refresh and tells it each time that 35 units of 1/10000 s have passed. The value it computes is 35.56, cut to 35, and what really passes is 35.67.
Its player's clock is therefore 1.9 % slow; a tick of the module (1/52 s) is rounded down to 192 of these units instead of 192.3, which gives 0.16 % back. So on a 70 Hz screen the original plays its module 1.7 % slower than the module says: 0.9827 s of music per second
(`python3 re/timer_run.py` runs the program's own timer and player clock against a correct timer chip and retrace for a minute), and the demo lasts 185.9 s. The port played the module at its written tempo (182.75 s) with everything else tied to it.
Now libopenmpt plays it slower (`play.tempo_factor`, same pitch) and the pictures follow. It rounds its ticks to whole samples and gets 0.02 % faster than the original (1.01733 instead of 1.01752 s per music second, 0.03 s over the demo). `node tools/tempotest.mjs`: 2328 rows at most 2.6 ms from that, also after jumps.
Only the speed changed: at nine moments of the module the page shows the same pictures as before (`node tools/musictest.mjs --pictures`, old and new). On a 60 Hz screen the original would play at 0.985. The times in the write-ups are seconds of the module; multiply by 1.0173 for the player's.

**Picture rate.** The player draws one picture per refresh of the original's 70 Hz mode 13h screen (4 tick interrupts = 14 ms of music, 71.4 pictures per second of music = 70.21 a second; a 60 Hz display shows 60), and no other rate.
The original has no fixed rate: its main loop runs freely and the tick interrupt shows the last finished picture, so 70/s is what a PC fast enough for the screen would show.
What the original counts in ticks looks the same at any rate. What it does once per drawn picture depends on the rate:
* **temple (`tunnel2`)**: it never clears its two pages, so uncovered pixels show the picture before the last one. The port does this at the native rate, like the original: against a run of the original at one picture per scene tick (`--k=1`,
  tick callback at every interrupt) 1849/1850 pictures are identical (picture 693 differs by 1 pixel, cause not looked for), and at the golden step (`--k=10`) all 673 pictures before the end of the fade-out, as before.
* **camera drift in `nigga`** (last seconds of both parts): 30 units per drawn picture; the scene waits for the page flip, so that is 30 per refresh on a PC that keeps up. The player does the same.
* **Fish and ripples in `water`**: once per drawn picture in the original, so at 70 pictures/s they would run 2.5 times faster than now. **Our choice:** they keep the speed of the golden captures (28.6 states/s); the pictures in between blend the two neighbouring
  states (wave heights, fish positions and headings), which lowers the ripple height by at most 4 % halfway. The spiral (once per refresh) and the fins (tick counter) move at every picture. On the states themselves the picture is the original's: 500/500 at `--k=10`.
  The original at 70 pictures/s (`--k=4`) was reproduced too, for comparison only (`node tools/ratecheck.mjs DIR water 4 --opt='{"frameTicks":4,"t0":8}'`): 1293/1340 identical; the 47 others are unexplained (15 pixels in the one looked at).
* **Drops of light in `intro`**: they jump, light the picture and spread once per drawn picture in the original, so at 70 pictures/s the picture would be uncovered much faster than now (after 5 s 62 % of the pixels instead of 18 %). **Our choice:** they keep today's 14.3 states/s; the pictures in between blend the two neighbouring light buffers.
  On the states themselves the picture is the original's: 558/560 at `--k=10` (all but the first two). The original at the player's step (`--k=2`) was reproduced for comparison only (`node tools/ratecheck.mjs DIR intro 2 --opt='{"frameTicks":2}'`): 1398/1400, again all but the first two (before the restart of the drops).
  Fixed on the way: the script event at 14.77 s (all drops restart, then grow from 22 to 128) never came at the default speed, because it was counted in unscaled scene ticks; it now comes on its music row.
Commands: `python3 re/golden.py START N DIR 1 --k=K --hash` (needs `unicorn` and `capstone`), then `node tools/ratecheck.mjs DIR SCENE K`; `node tools/seektest.mjs 600`: 600/600 jumps give the picture and palette that playing gave
(this found and fixed one error: the last flower shapes kept vertices of whatever was drawn before the jump), 0.5 to 2.9 ms per picture in node on average per scene (load average 8; up to 4.8 in a run at load 11), first jump to the end of a scene at most 0.35 s.
Checked in headless Firefox at 60 Hz: 58 to 60 different pictures per second in every scene, except across the black between `nigga` and `flower`. Not checked: a 70 Hz or faster display, Chrome, and the sound (nobody listened).

**Animation speed.** The player has a *speed* selector (`?speed=0.5` in the URL, remembered in `localStorage`) that scales the animation *inside* the scenes; music, scene changes, flashes and fades stay on the music rows. **0.25 is the original** and the default: one call of the scene callback per refresh, on every fourth of the 285.7 tick interrupts per second of music. The other values are only for fun.
Before the reason was known, 0.25 was a fit on a DOSBox-X run (`dosbox-x.conf`, cycles=fixed 90000): logo, credits, flower and water gave it sharply (NCC 0.83-0.92 against 0.6-0.84 at 0.20/0.30/0.50). The number of interrupts per second of music depends on the monitor, which the demo measures at start (285.7 at 70 Hz).

**Timing audit (2026-11, `re/notes_timing.md`).** Derived from the code: the nominal tick is exactly 285.714 per music second at 70 Hz (35 units per tick), and the demo's own PIT calibration measured under DOSBox-X gives the same 35 units, and the ISR costs only ~28k instructions per tick (~9 % of cycles=fixed 90000). **The 0.25 is explained (2026-12-26):** the tick ISR counts every interrupt, but it does its palette step, the page flip and the scene's callback only when the PIT handler's counter `[0x199f10]` is 0, i.e. on one interrupt in four = once per refresh.
The first captures called the ISR without that counter, so there these ran 4 times too often; since 2026-12-26 the player follows runs that have it ("Faithful vs approximated" above).

## Music and picture

libopenmpt goes to the next row when it is sent to a time, so after a jump the music was ahead of the picture by up to a row, and the player only corrected more than 150 ms. Now the picture's time comes from the audio clock without its steps (`web/js/playclock.js`), and the module starts at the picture's time to the sample (`setPosAt`, added to `web/vendor/chiptune3.worklet.js`).

| music minus picture, ms (Firefox, 48 kHz, 2026-12-27) | before | now |
|---|---|---|
| played from the start | +29.2 | +1.2 |
| after 9 jumps | +0.4 to +118.8 | -0.9 to +2.1 |
| after a pause | +16.6 | +0.5 |
| after 20 s of playing | +3.8 | +0.3 |

Measured with `node tools/musictest.mjs` (headless, muted): the samples the player really puts out are recorded in the page, found again in an uninterrupted rendering of the module, and compared with the picture's time at every refresh; one run each. It fails on the old player (`WEB=DIR` serves another copy). The pictures at the 9 jump times are the same as before (`--pictures`). Not checked: the delay of the sound card and the screen, 44.1 kHz, Chrome, the sound by ear.

Play after the end starts the demo again; before, the music stayed at its end and pulled the picture back there. New pictures per second in Firefox at 60 refreshes per second: 55.4 before, 55.5 now.
