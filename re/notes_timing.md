# Timing: what the code fixes and what it does not (session 2026-11)

**Derived from the code (exact):** the tick ISR (0x1c70c) period is the PIT one-shot `p = elapsed*960/1000/4/2` (0x27e80..0x27e98) with `elapsed` = 2 x PIT clocks per VGA frame; DSMI gets
`floor(p * 2500 * 3.4809245e-6)` units of 1/10000 s per call (0x1d010, called from 0x1c9e7 with `[0x199f00]` = p). At 70.09 Hz: elapsed 34050, p 4086, **35 units = 3.5 ms of music per tick = 285.714 ticks per music second**.
At 60 Hz it would be 41 units (243.9 ticks/s): the ticks-per-music-second figure is a function of the monitor refresh only, not of the CPU.

**Checked under DOSBox-X** (`re/pit_probe.asm`, the demo's measurement loop as a .COM, `dosbox-x.conf`, dummy SDL): elapsed = 34046..34108 (8 runs), i.e. DOSBox-X's emulated 70 Hz retrace + PIT mode 3 give exactly the nominal 35 units.
So the DOSBox-X calibration does NOT explain the 0.25 animation ratio of the reference video.

**ISR cost** (`re/isr_cost.py`, Unicorn, instructions inside 0x1c70c per tick): ~28,000 (intro 29.2k, nigga/twirl start 27.9k, flight 28.4k), about 8 M instr/s at 285.7 Hz = ~9 % of `cycles=fixed 90000`. So plain CPU saturation by the ISR does not explain 0.25 either (the main loop cannot starve the ISR).

**Reference video observations** (`inside-dosbox-x-fixed90000-ref.mp4`, 25 fps, 640 s): the whole demo (182.75 music s) lasts ~3.4x longer than the music; a 15-tick white-flash decay spans ~16 video frames (about one tick per video frame, mean brightness steps of ~14 per frame), which at 25 fps is 0.6 s, whereas 15 ticks at 285.7 Hz is 52 ms. The port currently runs fades/flashes on the music clock (nominal speed) while only the in-scene animation is scaled by `speed`; against the reference video flashes are therefore ~10x too short.

**Status before 2026-12-26 (superseded by the next section):** the 0.25 default is still an empirical fit (not derived). What is derived: nominal = 1.0 (285.714). Open: why the DOSBox-X run delivers fewer effective ticks (candidates: DOSBox-X video capture time base, PIT mode 0 re-arm latency in the ISR, irq0 coalescing); would need a DOSBox-X debugger log of `[0x1058c4]` against emulated time. Per-frame-state scenes (nigga FRAME_TICKS, flight FT, water x4, intro x2) additionally depend on frames per tick, which is CPU bound and not derivable.

## Why 0.25: the ISR works on one interrupt in four (2026-12-26)
The PIT handler 0x27ecf counts its interrupts in `[0x199f10]`; on the 4th (`>= [0x199f0c]`) it resets it to 0, waits for the retrace and restarts the one-shot. It then calls 0x1c70c (`[0x199f04]`) on every interrupt. 0x1c70c:
```
1c71f: inc dword [0x1058c4]        ; every interrupt: global tick
1c72a: inc dword [0x1058c8]        ;                  scene tick
1c730: call 0x1cfcc                ;                  music (DSMI) poll
1c752: cmp dword [0x199f10], 0
1c759: jne 0x1c7b8                 ; <- interrupts 1, 2, 3 of a refresh leave here
1c76e: call 0x1c540                ; palette step
1c78b: call 0x1c694                ; show the finished page (flag [0x103984] = 1)
1c7b2: call dword [0x1058b4]       ; scene callback A
```
So per refresh (70 Hz): counters +4, music +14 ms, palette 1 step, at most 1 new picture, A once. A per counter tick = 0.25, the value fitted on the DOSBox-X video. `emu.py` calls 0x1c70c without the PIT handler, `[0x199f10]` stays 0 and all three run at every tick.
Checked with `golden.py 157.451 60 DIR 1 --k=4 [--gate]`: 240 ISR calls, counters 240/236 in both; palette steps 240 without, 60 with the gate; mean DAC of the start flash back to its base after 4 pictures without, 15 with. Every `--gate`-less golden comparison in these notes stays valid as a check of the port's code, but not of its speeds.

## The player follows the gated runs (2026-12-26, second session)
`golden.py --gate` now starts the global tick [0x1058c4] at START_SEC, reads the music position from it at every script poll (hook 0x1cb3c) and, in the two scenes whose frame function waits for the flip (nigga 0x207a0, flower 0x255f8), injects interrupts only inside that wait: every iteration is 4 interrupts = one refresh.
(Bug fixed on the way: emu.py patches the interrupt count into its stub, and Unicorn kept running the old translation; runs that pass through flower had 1 interrupt per iteration afterwards.) Compared with `tools/gatecheck.mjs`, which draws what the player draws.
* **Confirmed**: palette 1 step per refresh (white flash back to its base after 15 pictures); closed forms of [0x1058c4] at 4 per refresh (temple, nigga 3/4); water spiral once per refresh, i.e. 0.0185 rad per 4 ticks.
* **Users of the counters** (xref of 0x1058c4 / 0x1058c8): flight 0x1de45..0x1df3c, intro 0x1f21b..0x1f291, temple 0x1ffe2..0x20394, nigga 3/4 0x20c1a..0x20e77, water 0x23423..0x235b2. Logo, credits, flower and twirl only accumulate in A, so 0.25 was already right for them.
* **Order inside a refresh**: 4th interrupt (palette step, flip, A), frame function, script poll. An entry fires at the first picture at or after its row; the palette shows it one picture later, the scene two pictures later (nigga and flower: one, they draw right after the poll).
  All lags of script.js (scriptLag 10, startLag 11, endLag 15, scriptQuant 10) and of the scenes (10, 15, 30 ticks) were the 10-interrupt pictures of the old captures; they are gone.
* **Handlers**: 0x25358 (flower) ends in 0x1c454 (inverted) for odd shapes, 0x1c498 for even ones; 0x26098 (twirl) sets its palette before the 0x1c454 listed after it; the intro's handler 0x1f8c8 does not set the palette again (that restarted the fade from truncated values); flight's 0x1ec28 has no inverted flash, it came from the catch-up of runs started at 98.38 s.
* **Frame-bound speeds**: only nigga and flower wait for the flip, so nigga's camera drift is 30 units per refresh on a PC that keeps up. Water, intro and temple draw as often as they can: fish, ripples and drops have no speed of their own.
* Numbers: README, "Faithful vs approximated".

## Music where the picture is (2026-12-27)
- Before: module sent with set_position_seconds (lands on the next row), the player only corrected more than 150 ms. Old/new, music minus picture in ms: start +29.2 / +1.2, 9 jumps +0.4 to +118.8 / -0.9 to +2.1, after a pause +16.6 / +0.5, after 20 s +3.8 / +0.3 (`node tools/musictest.mjs`).
- Now `web/js/playclock.js`: the audio clock smoothed (Firefox moves it in 10.7/21.3 ms steps; the first readings are averaged, a new context's clock is waited for), module placed by `setPosAt {pos, at}`, placed again if it is ever more than 30 ms off.
- In an uninterrupted render the module's rows stay within one 2.7 ms block of libopenmpt's row table, so there is no drift to correct.

## The original plays its module 1.7 % slower than written (2026-12-27)
Found in an audit of how each port's emulator models the timer chip. `emu.py` does not run the timer code at all: it calls 0x1c70c and takes 35 units per call as the length of an interrupt. That is what the *program believes*; nobody compared it with the time that passes.
- `timer_run.py` runs 0x27dad (measurement), 0x1d010 (unit) and the interrupt 0x27ecf with a correct 8254 (mode 3 counts down by two, latched count low byte first, one-shot mode 0) and a retrace of 70.086 Hz: one-shot 4085, 35 units, 280.35 interrupts/s, DSMI clock 0.98121 s per second. 59.94 Hz screen: 4776, 41 units, 239.76/s, 0.98303.
- The module's tick is 10000 / 52 cut to 192 units (0x29fab; frequency = BPM*50/125 = 52 for its 130 BPM), 0.16 % short, so its ticks come at **0.98278 of the written tempo** (counted over 60 s: 51.0992 per second, 0.98268; 60 Hz screen 0.98460). The first version of this section and of the player (commit 5b83729) missed that and was 0.16 % too slow.
- Why: unit = p * 0.0087023 = 35.56, 0x27a78 cuts it to 35; four interrupts take a whole refresh = 142.68 units, not 4 * 35 = 140. DSMI's clock [0x19a148] grows by the unit (0x2b620), and AMPlayer's poll 0x29878 takes its row steps from that clock.
- Not observed: a real PC or DOSBox-X with sound (the reference video has no sound). That DSMI takes the tempo from this clock with every sound card is read in the code.
- Player: script.js TEMPO 0.983, STRETCH 1.01733 (what libopenmpt makes of it at 48 kHz; the AudioContext is now made with 48 kHz), TICKS_PER_SECOND for the player's seconds, TICK_HZ still for the module's.
- Checks: `tools/tempotest.mjs` 2.6 ms at most over 2328 rows; `tools/seektest.mjs 300` 300/300; `tools/musictest.mjs` all passed (music minus picture +0.6 to +3.6 ms, 60.0 new pictures/s, end at 185.92 s); `--pictures` 9/9 equal to the old player at the same moments of the module.
