# "Next Door": an original slow foxtrot, written and synthesised for vcent.in. No samples, no recordings.
# Run: python3 scripts/make-music.py (needs numpy, scipy, ffmpeg), then move next-door.mp3 to assets/audio/
import numpy as np, subprocess
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile
SR=24000; BPM=88; B=60/BPM; rng=np.random.default_rng(26)
N={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def m(n):
    k=N[n[0]]; a=n[1:-1]; return k+a.count('#')-a.count('b')+12*(int(n[-1])+1)
hz=lambda k:440*2**((k-69)/12)
Q={'6':(0,4,7,9),'7':(0,4,7,10),'m7':(0,3,7,10),'m6':(0,3,7,9),'dim':(0,3,6,9),'9+':(0,4,8,10)}
def ch(s):
    r=s[0]+(s[1] if len(s)>1 and s[1] in 'b#' else ''); return m(r+'2'), Q[s[len(r):]]
A1='F6|D7|Gm7|C7|Am7 D7|Gm7 C7|F6 Abdim|Gm7 C7'; A2='F6|D7|Gm7|C7|Am7 D7|Gm7 C7|F6 Bbm6|F6 F7'
BR='Bb6|Bbm6|F6|D7|G7|G7|Gm7|C7 C9+'; A3='F6|D7|Gm7|C7|Am7 D7|Gm7 C7|F6 Bbm6|F6 C7'
IN='F6 D7|Gm7 C7|F6 Abdim|Gm7 C7'; END='F6 Bbm6|F6'
a_=[('-',1),('C5',1),('A4',1),('B4',.5),('C5',.5), ('D5',3),('C5',1), ('-',1),('Bb4',1),('G4',1),('A4',.5),('Bb4',.5), ('E5',3),('D5',1),
    ('C5',1.5),('A4',.5),('F#4',1),('A4',1), ('Bb4',1.5),('G4',.5),('E4',1),('G4',1)]
M1=a_+[('A4',2),('Ab4',2),('G4',3),('-',1)]
M2=a_+[('A4',1),('G4',1),('F4',2),('F4',3),('C5',.5),('C#5',.5)]
MB=[('D5',2),('F5',1),('D5',1),('Db5',3),('Bb4',1),('C5',2),('A4',1),('C5',1),('C5',3),('A4',1),
    ('B4',1.5),('D5',.5),('F5',2),('E5',1.5),('D5',.5),('B4',2),('Bb4',1),('D5',1),('F5',2),('E5',2),('Ab4',1),('Bb4',1)]
M3=a_+[('A4',1),('G4',1),('F4',2),('F4',3),('-',1)]
# answers played by the clarinet in the lead's long notes
OB=[('-',5),('F#5',.5),('A5',.5),('C6',1),('A5',1),('-',5),('G5',.5),('Bb5',.5),('C6',1),('Bb5',1),('-',12),('-',4)]
S=[('i',IN,None,None,None),('A1',A1,M1,'tpt',OB),('A2',A2,M2,'tpt',OB),('B',BR,MB,'cl',None),('A3',A3,M3,'tpt',OB),
   ('A1b',A1,M1,'cl',None),('A2b',A2,M2,'cl',None),('Bb',BR,MB,'vln',None),('A3b',A3,M3,'tpt',OB),('e',END,None,None,None)]
bars=sum(len(s[1].split('|')) for s in S); L=int((bars*4*B+4)*SR); mix=np.zeros(L); 
def at(x,t,g):
    i=int(max(0,t)*SR); x=x[:L-i]; mix[i:i+len(x)]+=x*g
def t_(d): return np.arange(int(d*SR))/SR
def piano(k,d,v):
    f=hz(k); t=t_(d+1.2); y=0
    for h in range(1,9):
        fh=h*f*np.sqrt(1+.0004*h*h)
        if fh<SR*.45: y=y+h**-1.25*np.exp(-t*(1.1+.5*h)*(f/260)**.5)*(np.sin(2*np.pi*fh*t)+.6*np.sin(2*np.pi*fh*1.0012*t+1))
    e=np.minimum(1,t/.004)*np.where(t>d,np.exp(-(t-d)*9),1); return y*e*v
def bass(k,d,v):
    f=hz(k); t=t_(d+.3); return (np.sin(2*np.pi*f*t)+.5*np.sin(4*np.pi*f*t)+.2*np.sin(6*np.pi*f*t))*np.exp(-t*2.2)*np.minimum(1,t/.012)*np.where(t>d,np.exp(-(t-d)*18),1)*v
def horn(k,d,v,kind):
    f=hz(k); t=t_(d+.25); vib={'tpt':.0045,'cl':.0028,'vln':.0065,'pad':.003}[kind]; r=5.1+rng.normal()*.2
    inst=f*(1+vib*np.sin(2*np.pi*r*t+rng.random()*6)*np.clip((t-.22)/.35,0,1)-.018*np.exp(-t*22)); ph=2*np.pi*np.cumsum(inst)/SR; y=0
    for h in range(1,14):
        if h*f>SR*.42: break
        if kind=='cl': a=(1 if h%2 else .12)/h**1.1
        elif kind=='tpt': a=np.exp(-((h*f-1100)/900)**2)+.35/h
        else: a=1/h
        y=y+a*np.sin(h*ph+h*h*.3)
    at_={'tpt':.035,'cl':.05,'vln':.11,'pad':.16}[kind]
    e=np.minimum(1,t/at_)*np.where(t>d,np.exp(-(t-d)*(11 if kind!='pad' else 7)),1)*(1-.18*np.clip(t/d,0,1)); return y*e*v
sw=lambda b:b if abs(b%1-.5)>.01 else b+.14   # swung quavers
def line(M,t0,kind,g,up=0):
    b=0
    for n,d in M:
        if n!='-':
            s,e=sw(b),sw(b+d); hum=rng.normal()*.012+.02; v=.85+.15*rng.random()
            x=horn(m(n)+up,(e-s)*B*.93,v,kind); at(x,t0+s*B+hum,g)
            if kind=='vln':
                for c in(-.07,.08): at(horn(m(n)+up+c,(e-s)*B*.93,v,kind),t0+s*B+hum+rng.random()*.03,g*.7)
        b+=d
prev=[57,60,64]; T0=0; marks={}
for name,chs,M,kind,ob in S:
    marks[name]=T0
    for q,bar in enumerate(chs.split('|')):
        cs=bar.split(); cs=cs if len(cs)==2 else cs*2; tb=T0+q*4*B
        for half,c in enumerate(cs):
            r,iv=ch(c); th=tb+half*2*B; last=name=='e' and q==1
            lo=r if r<=43 else r-12
            bn=lo if (half==0 or cs[0]!=cs[1]) else lo+7-(12 if lo+7>45 else 0)
            if last and half: continue
            at(bass(bn,B*(3 if last else .9),1),th+rng.normal()*.006,.5); at(piano(bn+12,B*.8,.8),th+rng.normal()*.008,.13)
            # closest voicing around middle C
            tones=[p for p in range(53,70) if (p-r)%12 in iv]; best=None
            for i in range(len(tones)-2):
                for j in range(i+1,len(tones)-1):
                    for k in range(j+1,len(tones)):
                        t3=(tones[i],tones[j],tones[k]); pc={(p-r)%12 for p in t3}
                        if len(pc)<3 or not pc&{3,4}: continue
                        cst=sum(abs(a-b) for a,b in zip(t3,prev))
                        if best is None or cst<best[0]: best=(cst,t3)
            prev=list(best[1])
            for p in prev:
                at(piano(p,B*(3 if last else .42),.9+.2*rng.random()),th+(0 if last else B)+rng.normal()*.009+.004*(p%3),.17)
                if name not in('i',) : at(horn(p,2*B*(1.6 if last else .96),1,'pad'),th,.028)
            n=int(.13*SR); at(rng.normal(size=n)*np.exp(-np.arange(n)/SR*28),th+B,.05)
        if name=='i' or (name=='e' and q==0): # piano fills
            for k_,(b_,n_) in enumerate(zip((0,1,1.5,2,3,3.5),(('C5','D5','F5','D5','C5','A4'),('Bb4','C5','D5','E5','D5','Bb4'),('A4','C5','F5','D5','B4','Ab4'),('G4','Bb4','D5','C5','E4','G4'))[q])): at(piano(m(n_)+12,B*.6,.8),tb+sw(b_)*B,.12)
    if M: line(M,T0,kind,{'tpt':.16,'cl':.2,'vln':.15}[kind],0)
    if name in('A1b','A2b'): line(M,T0,'vln',.03,-12)
    if ob: line(ob,T0,'cl',.085)
    T0+=len(chs.split('|'))*4*B
dry=mix/np.abs(mix).max()
wavfile.write('dry.wav',SR,(dry*30000).astype(np.int16))
# --- the room next door: gramophone, wobble, walls
x=np.tanh(dry*1.8)
x=sosfilt(butter(2,170,'high',fs=SR,output='sos'),x)
t=np.arange(L)/SR; warp=t+.0011*np.sin(2*np.pi*.555*t)+.00016*np.sin(2*np.pi*4.3*t+1); x=np.interp(warp,t,x)
n=int(1.9*SR); ir=rng.normal(size=n)*np.exp(-np.arange(n)/SR*3.6); ir=sosfilt(butter(1,1600,'low',fs=SR,output='sos'),ir); ir/=np.sqrt((ir**2).sum())
wet=fftconvolve(x,ir)[:L]; x=x*.5+np.roll(wet,int(.018*SR))*.62
x=sosfilt(butter(2,1350,'low',fs=SR,output='sos'),x); x=sosfilt(butter(1,2200,'low',fs=SR,output='sos'),x)
x[-int(1.5*SR):]*=np.linspace(1,0,int(1.5*SR))**2
x*=10**(-20/20)/np.sqrt((x**2).mean()); print('peak',np.abs(x).max(),'len',L/SR); x=np.clip(x,-.98,.98)
wavfile.write('far.wav',SR,(x*32767).astype(np.int16)); print({k:round(v,2) for k,v in marks.items()})
subprocess.run('ffmpeg -y -loglevel error -i far.wav -c:a libmp3lame -b:a 48k -ac 1 next-door.mp3',shell=True)
X=np.abs(np.fft.rfft(x))**2;f=np.fft.rfftfreq(L,1/SR);print('centroid',(X*f).sum()/X.sum(),'>2k %',100*X[f>2000].sum()/X.sum())
env=np.sqrt(np.convolve(x**2,np.ones(SR*4)/SR/4,'same'))[::SR*8];print(np.round(20*np.log10(env+1e-6)))
