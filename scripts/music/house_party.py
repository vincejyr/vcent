# "House Party": an original early-60s style rock and roll instrumental, written and synthesised for vcent.in. No samples, no recordings.
# Run: python3 scripts/music/house_party.py (needs numpy, scipy, ffmpeg), then move house-party.mp3 to assets/audio/
import numpy as np, subprocess
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile
SR=24000; BPM=140; B=60/BPM; rng=np.random.default_rng(63)
N={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def m(n): a=n[1:-1]; return N[n[0]]+a.count('#')-a.count('b')+12*(int(n[-1])+1)
hz=lambda k:440*2**((k-69)/12)
def P(s): # "E4 .5 F#4 .5 - 1": note, beats
    w=s.replace('|',' ').split(); return [(w[i],float(w[i+1])) for i in range(0,len(w),2)]
BL='A A A A D D A A E D A E'.split()
GT=P('''E4 .5 F#4 .5 A4 1 C#5 .5 B4 .5 A4 1 | F#4 .5 A4 1.5 - 2 | E4 .5 F#4 .5 A4 1 C5 .5 C#5 .5 E5 1 | C#5 .5 A4 1.5 - 2
 F#4 .5 A4 .5 D5 1 F#5 .5 E5 .5 D5 1 | B4 .5 D5 1.5 - 2 | E4 .5 F#4 .5 A4 1 C#5 .5 B4 .5 A4 1 | F#4 .5 E4 1.5 - 2
 G#4 .5 B4 .5 E5 1 D5 .5 B4 .5 G#4 1 | F#4 .5 A4 .5 D5 1 C5 .5 A4 .5 F#4 1 | A4 1 C#5 .5 E5 .5 A4 2 | E4 .5 G#4 .5 B4 .5 D5 .5 E5 2''')
AN=P('- 6 A4 .5 C#5 .5 E5 1 | - 6 E5 .5 C#5 .5 A4 1 | - 6 F#5 .5 D5 .5 A4 1 | - 6 A4 .5 C#5 .5 E5 1 | - 16')
OR=P('''A5 1.5 G5 .5 E5 1 C#5 1 | D5 .5 C5 .5 A4 1 - 2 | A5 1.5 G5 .5 E5 1 G5 1 | A5 3 - 1
 F#5 1.5 D5 .5 A5 1 F#5 1 | D5 .5 C5 .5 A4 1 - 2 | E5 1.5 C#5 .5 A4 1 C#5 1 | E5 3 - 1
 G#5 1 B5 1 G#5 .5 E5 .5 B4 1 | F#5 1 A5 1 F#5 .5 D5 .5 A4 1 | C#5 .5 E5 .5 A5 1 G5 .5 E5 .5 C#5 1 | E5 1 D5 1 B4 1 G#4 1''')
BR='F#m F#m D D B B E E'.split()
OB=P('C#5 2 A4 1 C#5 1 | F#5 3 E5 1 | D5 2 F#5 1 A5 1 | F#5 3 - 1 | D#5 2 B4 1 D#5 1 | A5 2 F#5 2 | G#5 3 B5 1 | G#5 1 E5 1 D5 1 B4 1')
GI=P('A3 .5 A3 .5 C#4 .5 E4 .5 F#4 .5 E4 .5 C#4 1 | '*2+'D4 .5 D4 .5 F#4 .5 A4 .5 B4 .5 A4 .5 F#4 1 | E4 .5 G#4 .5 B4 .5 D5 .5 E5 2')
GE=P('F#4 .5 A4 .5 D5 1 C5 .5 A4 .5 F#4 1 | G#4 .5 B4 .5 E5 1 D5 .5 B4 .5 G#4 1 | A4 .5 E4 .5 F#4 .5 G#4 .5 A4 2')
S=[('intro',['A','A','D','E'],GI,None),('A1',BL,GT,AN),('A2',BL,GT,AN),('B1',BR,None,OB),('A3',BL,GT,AN),
   ('O1',BL,None,OR),('A4',BL,GT,AN),('B2',BR,None,OB),('A5',BL,GT,AN),('end',['D','E','A','A'],GE,None)]
L=int((sum(len(s[1]) for s in S)*4*B+3)*SR); lead=np.zeros(L); back=np.zeros(L); drums=np.zeros(L); cache={}
def at(buf,x,t,g):
    i=int(max(0,t)*SR); x=x[:L-i]; buf[i:i+len(x)]+=x*g
tt=lambda d: np.arange(int(d*SR))/SR
def pluck(k,d,pos=.13,ring=1.,twang=1.):
    key=(k,round(d,2),pos,ring)
    if key not in cache:
        f=hz(k); t=tt(d+.12); y=0
        bend=1+.006*np.exp(-t*30)*twang; ph=2*np.pi*f*np.cumsum(bend)/SR
        for h in range(1,24):
            if h*f>SR*.42: break
            y=y+np.sin(np.pi*h*pos)/h**.9*np.exp(-t*(1.3+.42*h)*(f/220)**.4/ring)*np.sin(h*ph)
        cache[key]=y*np.minimum(1,t/.002)*np.where(t>d,np.exp(-(t-d)*45),1)
    return cache[key]
def organ(k,d,v=1):
    f=hz(k); t=tt(d+.05); vib=2*np.pi*f*t+.35*np.sin(2*np.pi*6.6*t)*(f/440)
    y=sum(a*np.sin(r*vib) for r,a in((.5,.5),(1,1),(2,.75),(3,.45),(4,.4),(6,.15),(8,.2)) if r*f<SR*.42)
    return v*y*np.minimum(1,t/.006)*np.where(t>d,np.exp(-(t-d)*90),1)
def kick():
    t=tt(.22); return np.sin(2*np.pi*(52*t+3.2*(1-np.exp(-t*38))))*np.exp(-t*15)
def snare(v):
    t=tt(.24); return v*(.55*np.sin(2*np.pi*(185*t+.6*(1-np.exp(-t*60))))*np.exp(-t*24)+.75*rng.normal(size=len(t))*np.exp(-t*19))
def hat(d=60):
    t=tt(.1); return np.diff(rng.normal(size=len(t)+1))*np.exp(-t*d)
def clap():
    t=tt(.16); e=sum(np.where(t>o,np.exp(-(t-o)*70),0) for o in(0,.011,.023)); return rng.normal(size=len(t))*e
def line(M,t0,play,g,harm=0):
    b=0
    for n,d in M:
        if n!='-': at(lead,play(m(n)+harm,d*B*.94),t0+b*B+rng.normal()*.004,g*(.9+.2*rng.random()))
        b+=d
root={'A':33,'D':38,'E':40,'F#m':30,'B':35}; third={'F#m':3}
T0=0; marks={}
for name,ch,g,o in S:
    marks[name]=round(T0,2)
    for q,c in enumerate(ch):
        tb=T0+q*4*B; r=root[c]; th=third.get(c,4); final=name=='end' and q==3; stop=name=='end' and q==2
        if final: # last chord
            for p in(45,52,57,61,64,66): at(back,pluck(p,2.4,.2,1.6),tb+.012*(p-45)/4,.3)
            at(back,pluck(33,2.4,.25,1.6),tb,1.1); at(drums,kick(),tb,1); at(drums,snare(1),tb,.6); continue
        for i,s in enumerate((0,0,th,th,7,7,9,7) if name[0]!='B' else (0,0,7,7,12,12,7,th)): # boogie bass
            if stop and i>3: break
            at(back,pluck(r+s,B*.46,.28,1.1),tb+i*B/2+rng.normal()*.003,1.0 if i%2==0 else .8)
        for i in range(8): # chopped rhythm guitar on the off-beats, tambourine-like hats
            if i in(2,6) or (i in(3,7) and name[0]=='A' and i==7):
                for z,p in enumerate((0,th,7,10 if c in'EB' else 9)):
                    k=r+24+p; k-=12*(k>66); at(back,pluck(k,B*.3,.2),tb+i*B/2+.006*z,.24)
            at(drums,hat(45 if i%2 else 75),tb+i*B/2+rng.normal()*.002,.10 if i%2 else .15)
        for b in((0,2,2.5) if q%2 else (0,1.5,2)): at(drums,kick(),tb+b*B,1)
        for b in(1,3): at(drums,snare(1),tb+b*B+.003,.62); (name[0] in'BO') and at(drums,clap(),tb+b*B+.008,.16)
        if q==len(ch)-1 and name!='end': # fill
            for i,b in enumerate((2,2.5,3,3.25,3.5,3.75)): at(drums,snare(.5+.1*i),tb+b*B,.55)
        if name[0]=='B' : # held organ under the bridge
            for p in(0,th,7): k=r+24+p; k-=12*(k>66); at(back,organ(k,4*B*.97),tb,.05)
    if g:
        line(g,T0,lambda k,d:pluck(k,d*1.25,.11,1.5),.95)
        if name in('A2','A5'): line(g,T0,lambda k,d:pluck(k,d,.2,1.2),.4,12)
    if o: line(o,T0,organ,.17 if name[0]=='A' else .24)
    T0+=len(ch)*4*B
t=np.arange(L)/SR
lead*=1-.28*(.5+.5*np.sin(2*np.pi*5.6*t))  # amp tremolo
lead=np.tanh(lead*1.6)/1.2
nrm=lambda x:x/np.sqrt((x**2).mean()); mix=1.0*nrm(lead)+.8*nrm(back)+.72*nrm(drums); dry=mix/np.abs(mix).max()
wavfile.write('dry.wav',SR,(dry*30000).astype(np.int16))
# --- the party next door: small speaker, wobble, walls
x=np.tanh(dry*2.6)
x=sosfilt(butter(2,110,'high',fs=SR,output='sos'),x)
x=np.interp(t+.0009*np.sin(2*np.pi*.555*t)+.00012*np.sin(2*np.pi*4.3*t+1),t,x)
n=int(1.1*SR); ir=rng.normal(size=n)*np.exp(-np.arange(n)/SR*6.5); ir=sosfilt(butter(1,1800,'low',fs=SR,output='sos'),ir); ir/=np.sqrt((ir**2).sum())
wet=fftconvolve(x,ir)[:L]; x=x*.68+np.roll(wet,int(.014*SR))*.42
x=sosfilt(butter(2,1500,'low',fs=SR,output='sos'),x); x=sosfilt(butter(1,2400,'low',fs=SR,output='sos'),x)
x[-int(SR):]*=np.linspace(1,0,int(SR))**2
x*=10**(-20/20)/np.sqrt((x**2).mean()); print('peak',round(np.abs(x).max(),2),'len',round(L/SR,1)); x=np.clip(x,-.98,.98)
wavfile.write('far.wav',SR,(x*32767).astype(np.int16)); print(marks)
subprocess.run('ffmpeg -y -loglevel error -i far.wav -c:a libmp3lame -b:a 48k -ac 1 house-party.mp3',shell=True)
