#!/usr/bin/env python3
"""golden.py  START_SEC  NFRAMES  OUTDIR  [every=1] [--png] [--k=10] [--hash] [--gate]
Run the ORIGINAL INSIDE code headlessly under Unicorn (emu.py): no sound (the DSMI init is skipped; the AMF order/row the script table keys on is fed from a
virtual clock using the libopenmpt time map web/assets/music_times.json); the demo's tick ISR (0x1c70c, 285.7 Hz) is injected once per main-loop iteration and in
the frame-wait spin loops, i.e. K ISR ticks (default K=10, i.e. 28.6 frames/s - an idealised Pentium) are injected per main-loop iteration; ISR rate = 285.714 ticks per music second (see emu.py).  Starting at any START_SEC works: the script table fires every
entry up to that position in one go (the scene state is then 'frames since its trigger' - but a scene triggered by the catch-up starts at START_SEC).
Output in OUTDIR: frames.npy (N,200,320) uint8 mode-13h screen, pals.npy (N,768) uint8 6-bit VGA DAC, meta.json (per frame: time, order, row, tick1058c4, tick1058c8, frame#)
[--png: also indexed PNGs]. [--hash: long runs: hashes.json (FNV-1a over the 32-bit words of every screen, 8 hex digits) instead of frames.npy]. [--gate: also emulate the interrupt counter [0x199f10] of the PIT handler 0x27ecf, 1 2 3 0 1 2 3 0 ...: the tick ISR
counts every call but does its palette step, page flip and scene callback A only when it is 0, i.e. once per refresh (re/notes_timing.md); without it they run on every call, 4 times too often.
With --gate the global tick [0x1058c4] starts at START_SEC as in a run from the beginning, the music position is read from it at every script poll, and a main-loop iteration lasts K ticks (use --k=4: one picture
per refresh) or, in the two scenes that wait for the page flip (nigga, flower), until that flip. Compare with tools/gatecheck.mjs].   Usage example: python3 golden.py 98.38 520 ~/tmp/claude/flight 1"""
import sys,json,os,struct,time
import emu as E
from emu import *
import numpy as np
from PIL import Image
TM=json.load(open(E.ROOT+'/web/assets/music_times.json'))['times']
def pos(t):
    t+=1e-9; o=0
    while o+1<len(TM) and TM[o+1][0]<=t: o+=1
    r=0
    while r+1<len(TM[o]) and TM[o][r+1]<=t: r+=1
    return o,r
E.at(0x1d0b4,lambda:E.wr32(0x103784,1))   # skip audio init (DSMI): with the 'sound error' flag set 0x1d0b4 returns at once
for a in (0x20fd6,0x25724): E.tick_at(a)  # frame-wait spin loops: ticks must pass
args=[a for a in sys.argv[1:] if not a.startswith('--')]
t0=float(args[0]); NF=int(args[1]); OUT=args[2]; EVERY=int(args[3]) if len(args)>3 else 1; PNG='--png' in sys.argv; HASH='--hash' in sys.argv; hashes=[]
def fnv(raw):   # same hash as tools/ratecheck.mjs
    h=0x811c9dc5
    for w in struct.unpack('<16000I',raw): h=((h^w)*16777619)&0xffffffff
    return '%08x'%h
os.makedirs(OUT,exist_ok=True)
K=int(next((a[4:] for a in sys.argv if a.startswith('--k=')),10)); DT=K/E.TICK_HZ; fr=[0]; pals=[]; meta=[]
GATE='--gate' in sys.argv; WAITS=(0x207a0,0x255f8)   # frame functions that wait for the page flip
def setpos(t):
    o,r=pos(t); wr(0x104399,b'\x01'); wr(0x103a5d,bytes([o])); wr(0x103a61,struct.pack('<H',r)); return o,r
def ticks(): return rd32(0x1058c4)/E.TICK_HZ
out=None if HASH else open(OUT+'/frames.npy','w+b')
if out: out.write(b' '*128)   # frames go straight to the file, its .npy header is written at the end
def loop():
    if GATE and fr[0]==0: wr32(0x1058c4,round(t0*E.TICK_HZ/4)*4)
    o,r=setpos(ticks() if GATE else t0+fr[0]*DT)
    if fr[0]>0 and (fr[0]-1)%EVERY==0:
        raw=np.frombuffer(rd(0xA0000,64000),'u1').reshape(200,320).copy()
        if HASH: hashes.append(fnv(raw.tobytes()))
        else: out.write(raw.tobytes())
        pals.append(np.array(E.vga['pal'],dtype='u1'))
        meta.append(dict(t=round((0 if GATE else t0)+ticks(),4),order=o,row=r,tick_total=rd32(0x1058c4),tick_scene=rd32(0x1058c8),rand=rd32(0x104818),frame=fr[0]-1,note='t = time of the ISR tick count at capture (what is on screen then)'))
        if PNG:
            im=Image.fromarray(raw,'P'); P=(np.array(pals[-1],dtype=np.int32)*255//63).astype('u1'); im.putpalette(P.tobytes()); im.save('%s/f_%07.3f.png'%(OUT,meta[-1]['t']))
    fr[0]+=1
    if fr[0]>NF: mu.emu_stop()
calls=dict(isr=0,palette=0,flip=0)
def count(n): calls[n]+=1
if GATE: E.at(0x1cb3c,lambda:setpos(ticks())); E.at(0x1c70c,lambda:(count('isr'),wr32(0x199f10,(rd32(0x199f10)+1)&3)))
else: E.at(0x1c70c,lambda:count('isr'))
E.at(0x1c540,lambda:count('palette')); E.at(0x1c694,lambda:count('flip'))
E.tick_at(0x1ccbf,loop,n=lambda:0 if GATE and fr[0]>1 and rd32(0x105888) in WAITS else K)
T=time.time(); E.start(0)
if HASH: json.dump(hashes,open(OUT+'/hashes.json','w'))
else:
    h=repr(dict(descr='|u1',fortran_order=False,shape=(len(meta),200,320))).ljust(117)+'\n'; out.seek(0); out.write(b'\x93NUMPY\x01\x00'+struct.pack('<H',118)+h.encode()); out.close()
np.save(OUT+'/pals.npy',np.array(pals)); json.dump(meta,open(OUT+'/meta.json','w'))
print('frames',fr[0],'captured',len(meta),'secs %.1f'%(time.time()-T),'eip',hex(ireg('EIP')),E.log[-3:])
print('calls',calls,'counters',rd32(0x1058c4),rd32(0x1058c8))
