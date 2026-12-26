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
Not done: no scene was compared with a gated run, and the player was not changed. Following the original would mean: palette at one step per 4 ticks; closed forms of the counters at 4 per picture; the factors x2 (intro) and x4 (water) gone; frame-wait scenes (flower, nigga wait for the page flip) one picture per refresh.
