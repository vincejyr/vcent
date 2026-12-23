# The records on vcent.in: original instrumentals, one per section, written and synthesised here. No samples, no recordings.
#   writing: post-punk · music reviews: heavy metal · photography: house · side projects: folk · work: indie rock   (about me: house_party.py)
# Run: python3 scripts/music/bands.py [name…] (needs numpy, scipy, ffmpeg), then move the mp3s to assets/audio/
import numpy as np, subprocess, sys, json, re
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile
SR=24000; NN={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def m(n): a=n[1:-1]; return NN[n[0]]+a.count('#')-a.count('b')+12*(int(n[-1])+1)
hz=lambda k:440*2**((k-69)/12)
def P(s): w=s.replace('|',' ').split(); return [(w[i],float(w[i+1])) for i in range(0,len(w),2)]
CH={'':(0,4,7),'m':(0,3,7),'5':(0,7,12),'m7':(0,3,7,10),'m9':(0,3,7,10,14),'M9':(0,4,7,11,14)}
def chord(c,lo): # root at or just above lo, intervals
    k=2 if len(c)>1 and c[1] in '#b' else 1; r=m(c[:k]+'1')
    while r<lo: r+=12
    return r,CH[c[k:]]
tt=lambda d:np.arange(int(d*SR))/SR
lp=lambda x,f,n=1:sosfilt(butter(n,f,'low',fs=SR,output='sos'),x)
hp=lambda x,f,n=1:sosfilt(butter(n,f,'high',fs=SR,output='sos'),x)
rel=lambda t,d,k:np.where(t>d,np.exp(-(t-d)*k),1)
class Band:
    def __init__(s,bpm,bars,seed): s.B=60/bpm; s.n=int((bars*4*s.B+2.6)*SR); s.t={}; s.r=np.random.default_rng(seed); s.c={}
    def put(s,tr,x,beat,g=1,hum=.004):
        b=s.t.setdefault(tr,np.zeros(s.n)); i=int(max(0,beat*s.B+s.r.normal()*hum)*SR); x=x[:max(0,s.n-i)]; b[i:i+len(x)]+=x*g
    def memo(s,key,f):
        if key not in s.c: s.c[key]=f()
        return s.c[key]
    def pluck(s,k,d,pos=.15,ring=1.,bright=.9,bend=.004):
        def f():
            t=tt(d+.12); ph=2*np.pi*hz(k)*np.cumsum(1+bend*np.exp(-t*30))/SR; y=0*t
            for h in range(1,26):
                if h*hz(k)>SR*.42: break
                y+=np.sin(np.pi*h*pos)/h**bright*np.exp(-t*(1.2+.4*h)*(hz(k)/220)**.4/ring)*np.sin(h*ph)
            return y*np.minimum(1,t/.002)*rel(t,d,45)
        return s.memo(('p',k,round(d,2),pos,ring,bright),f)
    def fuzz(s,ks,d,mute=False,drive=7): # distorted power chord
        def f():
            x=sum(s.pluck(k,d,.12,.16 if mute else 3.5,.8,.002) for k in ks); x=np.tanh(hp(x,90)*drive); x=lp(x,3200,2)
            t=np.arange(len(x))/SR; return x*(np.exp(-t*16) if mute else rel(t,d,60))
        return s.memo(('f',tuple(ks),round(d,2),mute,drive),f)
    def sus(s,k,d,shape='saw',vib=.004,at=.03,drive=0,rate=5.4):
        t=tt(d+.14); f=hz(k); v=1+vib*np.sin(2*np.pi*rate*t+s.r.random()*6)*np.clip((t-.18)/.25,0,1)-.012*np.exp(-t*35); ph=2*np.pi*f*np.cumsum(v)/SR; y=0*t
        if shape=='whistle': y=np.sin(ph)+.22*np.sin(2*ph)+.06*np.sin(3*ph)+.05*lp(s.r.normal(size=len(t)),3000)
        else:
            for h in range(1,20):
                if h*f>SR*.42: break
                y+=np.sin(h*ph+h*h*.2)/h
        if drive: y=lp(np.tanh(y*drive),3400)
        return y*np.minimum(1,t/at)*rel(t,d,28)
    def pad(s,k,d):
        t=tt(d+.5); y=0*t
        for c in(-.09,0,.08):
            f=hz(k+c); a=s.r.random()*6
            for h in range(1,9):
                if h*f<SR*.4: y+=np.sin(2*np.pi*h*f*t+a*h)/h**1.3
        return y*np.minimum(1,t/.18)*rel(t,d,7)
    def piano(s,k,d):
        def f():
            t=tt(d+.2); y=0*t
            for h in range(1,10):
                fh=h*hz(k)*np.sqrt(1+.0004*h*h)
                if fh<SR*.42: y+=h**-1.1*np.exp(-t*(1.2+.5*h)*(hz(k)/260)**.5)*np.sin(2*np.pi*fh*t)
            return y*np.minimum(1,t/.003)*rel(t,d,25)
        return s.memo(('pn',k,round(d,2)),f)
    def kick(s,a=50,p=3.2,dk=14): t=tt(.26); return np.sin(2*np.pi*(a*t+p*(1-np.exp(-t*38))))*np.exp(-t*dk)+.12*np.exp(-t*300)
    def snare(s,v=1,dk=18): t=tt(.26); return v*(.55*np.sin(2*np.pi*(185*t+.6*(1-np.exp(-t*60))))*np.exp(-t*24)+.75*s.r.normal(size=len(t))*np.exp(-t*dk))
    def hat(s,dk=70): t=tt(.4 if dk<20 else .1); return np.diff(s.r.normal(size=len(t)+1))*np.exp(-t*dk)
    def clap(s): t=tt(.18); return s.r.normal(size=len(t))*sum(np.where(t>o,np.exp(-(t-o)*60),0) for o in(0,.011,.023))
    def tom(s,f): t=tt(.3); return np.sin(2*np.pi*(f*t+1.2*(1-np.exp(-t*30))))*np.exp(-t*11)
    def crash(s): t=tt(1.6); return np.diff(s.r.normal(size=len(t)+1))*np.exp(-t*2.6)
    def line(s,tr,M,b0,f,g,harm=None):
        b=b0
        for n,d in M:
            if n!='-': k=m(n); s.put(tr,f(harm(k) if harm else k,d*s.B*.95),b,g*(.92+.16*s.r.random()))
            b+=d
    def fill(s,b,toms=(165,130,98)):
        for i,o in enumerate((0,.25,.5,.75)): s.put('dr',s.snare(.5+.12*i),b+2+o,.5)
        for i,f in enumerate(toms): s.put('dr',s.tom(f),b+3+i/3,.8)
def scale_third(k,sc,step=-2): # a third below (or above) inside the scale
    notes=[n for n in range(20,110) if n%12 in sc]; return notes[notes.index(min(notes,key=lambda n:abs(n-k)))+step]
EM={4,6,7,9,11,0,2}

def writing(): # post-punk
    s=Band(156,56,1); b=0
    BA=P('E3 .5 E3 .5 G3 .5 E3 .5 B3 .5 A3 .5 G3 .5 A3 .5 | E3 .5 E3 .5 G3 .5 B3 .5 D4 .5 B3 .5 A3 .5 G3 .5 | C3 .5 C3 .5 E3 .5 G3 .5 B3 .5 A3 .5 G3 .5 E3 .5 | D3 .5 D3 .5 F#3 .5 A3 .5 B3 .5 A3 .5 F#3 .5 D3 .5')
    AC=['Em','Em','C','D']*2; BC=['Am','Am','Em','Em','C','C','B','B']
    HK=P('B4 1.5 D5 .5 E5 2 | G5 1.5 F#5 .5 E5 1 D5 1 | E5 3 D5 1 | A4 1.5 B4 .5 D5 2 | B4 1.5 D5 .5 E5 2 | G5 1.5 A5 .5 B5 1 G5 1 | E5 3 G5 1 | F#5 2 D5 2')
    bass=lambda k,d:np.tanh(1.8*s.pluck(k,d,.1,1.4,.75))
    gtr=lambda k,d:s.pluck(k,max(d,.7),.09,1.8,.8)
    for name,ch in(('i',AC[:4]),('A',AC),('A2',AC),('B',BC),('A2',AC),('C',BC),('A2',AC),('e',['Em','Em','Em','Em'])):
        for q,c in enumerate(ch):
            t=b+q*4; r,iv=chord(c,m('E2'))
            if name=='e' and q>1:
                if q==2:
                    for z in iv+(12,): s.put('gt',gtr(r+12+z,2.6),t,.5)
                    s.put('bs',bass(r,2.4),t,1); s.put('dr',s.kick(),t); s.put('dr',s.crash(),t,.25)
                continue
            if name in'BC':
                for i in range(8): s.put('bs',bass(r+(12 if i in(3,6) else 0),s.B*.45),t+i/2,.95)
            for i in range(16): s.put('dr',s.hat(90 if i%4 else 60),t+i/4,.16 if i%2==0 else .08)
            for o in((0,1.5,2) if q%2==0 else(0,.5,2,2.5)): s.put('dr',s.kick(),t+o,1)
            for o in(1,3): s.put('dr',s.snare(1,22),t+o,.62)
            if name!='i':
                hi=[r+24+z for z in iv]; hi=[h-12 if h>78 else h for h in hi]
                for o,z in((0,0),(.75,2),(1.5,1),(2.25,2),(3,0),(3.5,1)): s.put('gt',gtr(hi[z],1),t+o,.5); s.put('gt',gtr(hi[z]+.08,1),t+o+.045,.3)
            if name in('A2','B','C'):
                for z in iv: s.put('st',s.pad(r+24+z-(12 if r+24+z>70 else 0),4*s.B),t,.11 if name!='C' else .2)
            if q==len(ch)-1 and name!='e': s.fill(t)
        if name in('i','A','A2'): [s.line('bs',BA,b+16*z,bass,1) for z in range(len(ch)//4)]
        if name=='e': s.line('bs',BA[:16],b,bass,1)
        if name=='A2': s.line('ld',HK,b,lambda k,d:np.tanh(1.5*s.pluck(k,d+.25,.1,2.6,.75)),.62)
        if name!='i' and name!='e': s.put('dr',s.crash(),b,.22)
        b+=4*len(ch)
    return s,dict(bs=1,gt=.72,st=.45,ld=1.1,dr=.72),dict(lp=1750,wet=.5)

def music(): # heavy metal
    s=Band(164,63,2); b=0; G=lambda r:(r,r+7,r+12)
    RF=[('E','E','E','G'),('E','E','E','D'),('C','C','D','D'),('E','E','G','A'),('E','E','E','G'),('G','G','D','D'),('A','A','C','C'),('B','B','B','B')]
    TW=P('B4 1 E5 1 F#5 .5 G5 .5 F#5 .5 E5 .5 | G5 2 F#5 1 E5 1 | E5 1 G5 1 F#5 1 A5 1 | B5 3 A5 .5 G5 .5 | B5 1 A5 .5 G5 .5 F#5 1 E5 1 | D5 1 G5 1 B5 1 A5 1 | A5 1 C6 1 B5 1 A5 1 | F#5 3 D5 1')
    HC=['C','D','E','G','C','D','B','B']; HM=P('E5 2 G5 2 | F#5 2 A5 2 | G5 3 F#5 1 | D5 4 | E5 1 G5 1 C6 2 | A5 2 F#5 2 | F#5 4 | D#5 2 F#5 2')
    lead=lambda k,d:s.sus(k,d,'saw',.007,.012,2.6,5.9)
    E=sorted(n for n in range(64,92) if n%12 in EM)
    for name in('i','A','L','A','L','H','S','L','e'):
        N=dict(i=4,e=4).get(name,8)
        for q in range(N):
            t=b+q*4
            if name=='e' and q>1:
                if q==2: s.put('rg',s.fuzz(G(m('E2')),2.6),t,1); s.put('rg',s.fuzz(G(m('E2')+.06),2.6),t,.8); s.put('dr',s.crash(),t,.4); s.put('dr',s.kick(),t); s.put('bs',s.pluck(28,2.6,.2,3),t,1)
                continue
            if name=='H':
                r=chord(HC[q],m('E2'))[0]
                for dt in(0,.07): s.put('rg',s.fuzz(G(r+dt),4*s.B*.97),t,.8)
                for i in range(8): s.put('bs',s.pluck(r-12,s.B*.48,.2,2),t+i/2,.9)
                for o in(0,.5,2.5): s.put('dr',s.kick(),t+o)
                s.put('dr',s.snare(1.1,13),t+2,.75); [s.put('dr',s.hat(16),t+o,.13) for o in range(4)]
            else:
                for z,c in enumerate(RF[q]):
                    r=chord(c,m('E2'))[0]; acc=(z==3 or (q%4==2 and z%2==0) or q==7 and z in(0,2))
                    for dt in(0,.06):
                        if acc: s.put('rg',s.fuzz(G(r+dt),s.B*.9),t+z,.85)
                        else:
                            for o,g in((0,.95),(.5,.7),(.75,.75)): s.put('rg',s.fuzz((r+dt,r+7+dt),s.B*(.45 if o==0 else .22),True),t+z+o,g)
                    for o in(0,.5,.75): s.put('bs',s.pluck(r-12,s.B*.24,.2,1.5),t+z+o,.8); s.put('dr',s.kick(54,2.6,20),t+z+o,.95 if o==0 else .6)
                for o in(1,3): s.put('dr',s.snare(1.1,17),t+o,.72)
                for o in range(8): s.put('dr',s.hat(22 if name in'LS' else 55),t+o/2,.13)
            if q==N-1 and name!='e': s.fill(t)
        if name=='L': s.line('ld',TW,b,lead,.5); s.line('ld',TW,b,lead,.42,lambda k:scale_third(k,EM))
        if name=='H': s.line('ld',HM,b,lead,.5)
        if name=='S': # solo: sequences up and down the scale, landing on long notes
            i=6
            for q in range(8):
                if q in(3,7): s.put('ld',lead(E[i],s.B*3.6),b+q*4,.62); continue
                up=q%2==0
                for z in range(16):
                    j=i+(1 if up else -1)*(z//4+z%4)*(1); s.put('ld',lead(E[max(0,min(len(E)-1,j))],s.B*.24),b+q*4+z/4,.55,.002)
                i=max(2,min(len(E)-5,i+(5 if up else -4)))
        if name!='i': s.put('dr',s.crash(),b,.32)
        b+=N*4
    return s,dict(rg=1,bs=.6,ld=.8,dr=.78),dict(lp=2100,wet=.32)

def photography(): # house
    s=Band(123,48,3); b=0; C4=['Am9','FM9','Dm9','Em7']
    PR=P('E5 .75 G5 .75 A5 1 - .5 G5 .5 E5 .5 | C5 .75 E5 .75 G5 1.5 - 1 | A5 .75 F5 .75 D5 1 - .5 E5 .5 F5 .5 | E5 1.5 D5 .5 B4 1 - 1')
    def sub(k,d): t=tt(d+.05); f=hz(k); return np.tanh(1.6*(np.sin(2*np.pi*f*t)+.45*np.sin(4*np.pi*f*t)+.2*np.sin(6*np.pi*f*t)))*np.minimum(1,t/.005)*rel(t,d,50)
    def stab(ks,d): return s.memo(('st',tuple(ks),round(d,2)),lambda:sum(s.sus(k,d,'saw',0,.004) for k in ks))
    for name,N in(('i',4),('A',8),('B',8),('k',4),('C',16),('o',8)):
        for q in range(N):
            t=b+q*4; r,iv=chord(C4[q%4],m('A1')-5); v=[]
            for z in iv[1:]:
                k=r+24+z
                while k>69: k-=12
                while k<56: k+=12
                v.append(k)
            last=name=='o' and q==7
            if last: s.put('ky',sum(s.piano(k,3) for k in v),t,.4); s.put('dr',s.kick(47,3,9),t,1); s.put('bs',sub(33,1.6),t,.8); continue
            if name!='k':
                for o in range(4): s.put('dr',s.kick(47,3,11),t+o,1.15,0); s.put('dr',s.hat(28),t+o+.5,.3,0)
                for o in(1,3): s.put('dr',s.clap(),t+o,.33,0)
                for o in range(16): s.put('dr',s.hat(110),t+o/4+(.03 if o%2 else 0),.09,0)
                for o,z,d in((.5,0,.3),(.75,0,.2),(1.5,0,.4),(2.5,0,.3),(3.28,7,.2),(3.5,12,.35)): s.put('bs',sub(r+z,s.B*d),t+o,.95,0)
            if name!='i':
                for o,d in((0,.2),(.78,.2),(1.5,.35),(2.78,.2),(3.5,.25)): s.put('sb',stab(v,s.B*d),t+o,.3 if name!='k' else .16,0)
            if name in'kCo':
                for k in v: s.put('pd',s.pad(k+(12 if k<60 else 0),4*s.B),t,.14)
            if name in'BC':
                for o in(0,.78,1.5,2.5,3.28): s.put('ky',sum(s.piano(k+12,s.B*.6) for k in v[:3])+s.piano(v[0],s.B*.6),t+o,.3,.002)
        if name in'kC': [s.line('ld',PR,b+16*z,lambda k,d:s.pluck(k,d+.3,.4,2.2,1.5),.7) for z in range(N//4)]
        b+=N*4
    L=np.arange(s.n)/SR; duck=1-.55*np.exp(-((L/s.B)%1)*4.5) # everything breathes with the kick
    for k in('sb','pd','ky','bs'): s.t[k]=s.t[k]*duck
    s.t['sb']=lp(s.t['sb'],1500)
    return s,dict(dr=.95,bs=.85,sb=.5,pd=.4,ky=.55,ld=.5),dict(lp=1350,wet=.42)

def projects(): # folk
    s=Band(112,48,4); b=0; AC='G G C G Em C D G'.split(); BC='C G D Em C G D D'.split()
    A=P('G4 1 B4 1 D5 1.5 E5 .5 | D5 1 B4 1 G4 2 | E5 1 G5 1 E5 .5 D5 .5 C5 1 | D5 3 B4 .5 A4 .5 | G4 1 B4 1 E5 1.5 D5 .5 | C5 1 E5 1 D5 .5 C5 .5 A4 1 | B4 .5 A4 .5 F#4 1 A4 1 D5 1 | G4 3 - 1')
    Bm=P('E5 1.5 F#5 .5 G5 1 E5 1 | D5 1.5 B4 .5 G4 1 B4 1 | A4 1 D5 1 F#5 1 A5 1 | G5 2 E5 1 D5 1 | E5 1 C5 1 E5 1 G5 1 | D5 1 B4 1 D5 2 | A4 1 B4 .5 C5 .5 D5 1 F#5 1 | A5 3 - 1')
    fid=lambda k,d:lp(s.sus(k,d,'saw',.006,.05),2600); wh=lambda k,d:s.sus(k+12,d,'whistle',.006,.03,0,5)
    ac=lambda k,d:s.pluck(k,d,.22,2.4,1.05); G3={'e':64,'b':59,'g':55}
    for name,ch in(('i',AC[:4]),('A1',AC),('B1',BC),('A2',AC),('B2',BC),('A3',AC),('e',['C','D','G','G'])):
        for q,c in enumerate(ch):
            t=b+q*4; r,iv=chord(c,m('E2'))
            if name=='e' and q==3: continue
            if name=='e' and q==2:
                for z,k in enumerate((43,47,50,55,59,67)): s.put('gt',ac(k,3.2),t+z*.05,.9)
                continue
            tr=sorted({r+12+z+(12 if r+12+z<55 else 0) for z in iv}); tr=[x-12 if x>69 else x for x in tr]; tr.sort()
            for o,k in((0,r),(1,r+7),(2,r+12),(3,r+7)): s.put('gt',ac(k,s.B*1.1),t+o,1.0)       # thumb
            for o,z in((.5,1),(1.5,2),(2,2),(2.5,0),(3.5,1)): s.put('gt',ac(tr[z%len(tr)],s.B*1.2),t+o,.72) # fingers
            if name[-1] in'23':
                for o in(1,3):
                    for z,k in enumerate(tr+[tr[0]+12]): s.put('sm',ac(k,s.B*.7),t+o+z*.02,.4)
                for o in(0,2): s.put('dr',s.kick(62,1.2,18),t+o,.8)
                for o in range(8): s.put('dr',s.hat(48),t+o/2,.16 if o in(2,6) else .06)
                s.put('bs',s.pluck(r-12 if r>=40 else r,s.B*1.8,.3,1.4,1.3),t,.9); s.put('bs',s.pluck((r-12 if r>=40 else r)+7,s.B*1.6,.3,1.4,1.3),t+2,.75)
        M=dict(A=A,B=Bm).get(name[0])
        if name in('A1','B1','A3','B2'): s.line('ld',M,b,fid,.5)
        if name in('A2','A3'): s.line('ld',M,b,wh,.42)
        if name=='B2': s.line('ld',M,b,fid,.26,lambda k:scale_third(k,{7,9,11,0,2,4,6}))
        b+=4*len(ch)
    return s,dict(gt=.8,sm=.32,ld=.72,bs=.45,dr=.34),dict(lp=2100,wet=.36)

def work(): # indie rock
    s=Band(134,54,5); b=0; V='D D G G Bm A G G'.split(); C='G A Bm D G A D D'.split()
    HK=P('F#5 .5 E5 .5 D5 1 A4 .5 D5 .5 E5 1 | F#5 .5 E5 .5 D5 1 B4 2 | G5 .5 F#5 .5 D5 1 B4 .5 D5 .5 F#5 1 | E5 3 - 1')
    CM=P('B4 1 D5 1 G5 1.5 F#5 .5 | E5 2 C#5 1 E5 1 | F#5 1.5 E5 .5 D5 1 B4 1 | A4 3 - 1 | B4 1 D5 1 G5 1 A5 1 | A5 1.5 G5 .5 E5 2 | F#5 2 E5 1 D5 1 | D5 3 - 1')
    jan=lambda k,d:np.tanh(1.7*s.pluck(k,d,.08,2.2,.72)); bass=lambda k,d:np.tanh(1.7*s.pluck(k,d,.14,1.5,.85))
    glk=lambda k,d:(lambda t:(np.sin(2*np.pi*hz(k+12)*t)+.4*np.sin(2*np.pi*hz(k+12)*2.76*t)*np.exp(-t*9))*np.exp(-t*4)*np.minimum(1,t/.002))(tt(.8))
    for name,ch in(('i',V[:4]),('V',V),('C',C),('V2',V),('C',C),('k',['Bm','A','G','G']),('C2',C),('C2',C[:4]),('e',['D','D'])):
        for q,c in enumerate(ch):
            t=b+q*4; r,iv=chord(c,m('E2')); up=[r+12+z for z in iv]; up=[u+12 if u<57 else u for u in up]
            if name=='e':
                if q==0:
                    for z,k in enumerate((50,57,62,66,69,74)): s.put('jg',jan(k,3),t+z*.03,.6)
                    s.put('bs',bass(38,2.6),t); s.put('dr',s.crash(),t,.35); s.put('dr',s.kick(),t)
                continue
            big=name[0]=='C'
            for i,z in enumerate((0,2,1,2,'d',2,1,2)): s.put('jg',jan(74 if z=='d' else sorted(up)[z],s.B*.9),t+i/2,.55)
            for i in range(8): s.put('bs',bass(r-(12 if r>=45 else 0)+(7 if i==7 else 0),s.B*.46),t+i/2,.95) if name!='k' or i in(0,3,6) else None
            if big:
                for o,d in((0,1.4),(1.5,.45),(2,.9),(3,.45),(3.5,.45)): s.put('rg',s.fuzz([r,r+7,r+12]+[r+12+iv[1]],s.B*d,False,2.2),t+o,.7)
            if name=='k':
                for z in up: s.put('pd',s.pad(z,4*s.B),t,.2)
                for i in range(8): s.put('dr',s.tom(100),t+i/2,.45+.05*q)
                for i in range(4): s.put('dr',s.snare(.3+.15*q),t+i,.4)
                continue
            for o in((0,1.5,2,2.5) if q%2 else(0,2,2.5)): s.put('dr',s.kick(),t+o)
            for o in(1,3): s.put('dr',s.snare(1,17),t+o,.68)
            for i in range(8): s.put('dr',s.hat(24 if big else 70) ,t+i/2,(.17 if big else .2) if i%2==0 else .12)
            if q==len(ch)-1: s.fill(t)
        if name in('i','V2'): [s.line('ld',HK,b+16*z,lambda k,d:np.tanh(2*s.pluck(k,d+.15,.1,3,.7)),.62) for z in range(len(ch)//4)]
        if name[0]=='C':
            M=CM if len(ch)==8 else CM[:16]; n=0;MM=[]
            for x in M:
                if n<4*len(ch): MM.append(x); n+=x[1]
            s.line('ld',MM,b,lambda k,d:s.sus(k,d,'saw',.004,.015,1.8),.42)
            if name=='C2': s.line('ld',MM,b,glk,.3)
            s.put('dr',s.crash(),b,.3)
        b+=4*len(ch)
    return s,dict(jg=.62,bs=.68,rg=.62,ld=.78,pd=.4,dr=.78),dict(lp=1950,wet=.38)

def far(s,mixv,o,name): # small speaker, slightly wobbly record, the walls in between
    rms=lambda x:np.sqrt((x**2).mean()); dry=sum(v*s.t[k]/rms(s.t[k][np.abs(s.t[k])>1e-4]) *1. for k,v in mixv.items()); dry/=np.percentile(np.abs(dry),99.7)
    wavfile.write(f'{name}-dry.wav',SR,(np.clip(dry*.8,-1,1)*30000).astype(np.int16))
    x=np.tanh(dry*1.5); x=hp(x,85,2); t=np.arange(s.n)/SR; x=np.interp(t+.0008*np.sin(2*np.pi*.555*t),t,x)
    n=int(1.1*SR); g=np.random.default_rng(9); ir=lp(g.normal(size=n)*np.exp(-np.arange(n)/SR*6.5),1800); ir/=np.sqrt((ir**2).sum())
    x=x*.68+np.roll(fftconvolve(x,ir)[:s.n],int(.014*SR))*o['wet']; x=lp(lp(x,o['lp'],2),o['lp']*1.6); e=np.nonzero(np.abs(x)>.004*np.abs(x).max())[0][-1]; x=x[:e+int(1.2*SR)]; x[-SR:]*=np.linspace(1,0,SR)**2
    def lufs(x):
        wavfile.write('t.wav',SR,(np.clip(x,-1,1)*32767).astype(np.int16)); e=subprocess.run('ffmpeg -hide_banner -i t.wav -af ebur128 -f null -',shell=True,capture_output=True,text=True).stderr
        return float(re.findall(r'I:\s+(-?[\d.]+) LUFS',e)[-1])
    x*=.1/rms(x); x*=10**((-21.2-lufs(x))/20); x=np.where(np.abs(x)>.7,np.sign(x)*(.7+.28*np.tanh((np.abs(x)-.7)/.28)),x)
    print(name,'secs',round(len(x)/SR,1),'LUFS',lufs(x),'peak',round(np.abs(x).max(),2)); wavfile.write(f'{name}-far.wav',SR,(x*32767).astype(np.int16))
    subprocess.run(f'ffmpeg -y -loglevel error -i {name}-far.wav -c:a libmp3lame -b:a 48k -ac 1 {name}.mp3',shell=True)
ALL={'post-punk':writing,'heavy-metal':music,'house':photography,'folk':projects,'indie-rock':work}
if __name__=='__main__':
    for n in sys.argv[1:] or ALL: far(*ALL[n](),n)
