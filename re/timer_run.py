"""usage: python3 re/timer_run.py   (needs re/mem.bin, see emu.py)
INSIDE's own timer code (measurement 0x27dad, time unit 0x1d010, interrupt 0x27ecf) with a correct 8254 on a 70.086 Hz (449 lines) or 59.94 Hz screen: interrupts per second and the music time the program tells its player per second."""
import struct,os
from unicorn import *; from unicorn.x86_const import *
PIT=1193182.0; BPM=130; I=os.path.join(os.path.dirname(os.path.abspath(__file__)),'mem.bin')
def run(hz,lines,secs=60.0):
    mu=Uc(UC_ARCH_X86,UC_MODE_32); mu.mem_map(0,0x5000000); mu.mem_write(0,open(I,'rb').read()[:0x4000000])
    G=0x4800000; mu.mem_write(G,struct.pack('<HHBBBB',0xffff,0,0,0x93,0xcf,0)*0x2000); CSS=0xfff8; mu.mem_write(G+CSS,struct.pack('<HHBBBB',0xffff,0,0,0x9b,0xcf,0)); mu.reg_write(UC_X86_REG_GDTR,(0,G,0xffff,0))
    for r,v in ((UC_X86_REG_SS,0x10),(UC_X86_REG_DS,0x10),(UC_X86_REG_ES,0x10),(UC_X86_REG_CS,CSS)): mu.reg_write(r,v)
    st=dict(t=0.0,start=0.0,lat=None,hi=False,mode=3,lo=None,due=None); P=1/hz; vr=2*P/lines
    def rin(uc,port,size,u):
        st['t']+=1e-6
        if port==0x3da: return 8 if st['t']%P>P-vr else 0
        if port==0x40:
            c=(65536-int((st['t']-st['start'])*PIT)*2)&0xffff if st['lat'] is None else st['lat']; v=(c>>8 if st['hi'] else c)&255; st['hi']=not st['hi']; return v
        return 0
    def rout(uc,port,size,val,u):
        st['t']+=1e-6; val&=255
        if port==0x43:
            st['hi']=False
            if val&0x30==0: st['lat']=(65536-int((st['t']-st['start'])*PIT)*2)&0xffff
            else: st['mode']=val>>1&7; st['lat']=None; st['lo']=None
        elif port==0x40:
            if st['lo'] is None: st['lo']=val
            else: c=(val<<8|st['lo']) or 65536; st['lo']=None; st['start']=st['t']; st['due']=st['t']+c/PIT if st['mode']==0 else None
    mu.hook_add(UC_HOOK_INSN,rin,None,1,0,UC_X86_INS_IN); mu.hook_add(UC_HOOK_INSN,rout,None,1,0,UC_X86_INS_OUT)
    def code(uc,a,sz,u): st['t']+=1e-8
    mu.hook_add(UC_HOOK_CODE,code); STOP=0x4700200; ESP=0x4600000; w=lambda a,v:mu.mem_write(a,struct.pack('<I',v)); r=lambda a:struct.unpack('<I',mu.mem_read(a,4))[0]
    mu.mem_write(0x197ea0,struct.pack('<HI',0x10,0x4680000)); w(0x199f08,0); w(0x199f04,0)
    def call(f,eax=0,args=()):
        mu.mem_write(ESP,struct.pack('<%dI'%(1+len(args)),STOP,*args)); mu.reg_write(UC_X86_REG_ESP,ESP); mu.reg_write(UC_X86_REG_EAX,eax); mu.emu_start(f,STOP)
    mu.mem_write(0x37dfa,b'\xc2\x04\x00'); mu.mem_write(0x26d14,b'\xc3'); mu.mem_write(0x27fd8,b'\xcf')      # stack check and ds loader: the segments are flat here
    call(0x27dad,4); p=r(0x199f00); w(0x1037a0,1); call(0x1d010,p); unit=r(0x19a144); w(0x19a148,0); mu.mem_write(0x4700400,b'\xe8'+struct.pack('<i',0x2b620-0x4700405)+b'\xe8'+struct.pack('<i',0x29878-0x470040a)+b'\xc3'); w(0x199f04,0x4700400)   # the tick interrupt's music part (0x1cfcc)
    mu.mem_write(0x297c0,b'\xc3'); steps=[0]; mu.hook_add(UC_HOOK_CODE,lambda *a:steps.__setitem__(0,steps[0]+1),begin=0x297c0,end=0x297c0)              # one tick of the module: only counted
    mu.mem_write(0x104399,b'\x01'); mu.mem_write(0x1043a6,b'\0'); w(0x19a140,0); w(0x1043aa,0); mu.mem_write(0x1043a8,struct.pack('<H',BPM*50//125)); t0=st['t']; n=0
    while st['t']-t0<secs:
        st['t']=max(st['t'],st['due']); st['due']=None
        mu.mem_write(ESP-12,struct.pack('<III',STOP,CSS,0x202)); mu.reg_write(UC_X86_REG_ESP,ESP-12);  mu.emu_start(0x27ecf,STOP); n+=1
    dt=st['t']-t0; print('screen %.3f Hz: PIT one-shot %d, %d units (1/10000 s) per interrupt, %.2f interrupts/s, DSMI clock %.5f s per second; module ticks %.4f per second, %.5f of the module\'s tempo'%(hz,p,unit,n/dt,r(0x19a148)/1e4/dt,steps[0]/dt,steps[0]/dt/(BPM*0.4)))
run(25175000/800/449,449); run(25175000/800/525,525)
