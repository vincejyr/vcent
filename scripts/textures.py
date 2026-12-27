# Surfaces for the homepage scene, all generated: walnut, pine, table (grey, tinted in the scene), fine grain (paper/leather bump)
import numpy as np
from PIL import Image
OUT='assets/images/turntable/' # run from the root of the repo
def field(h,w,sx,sy,seed,beta=0): # periodic gaussian-filtered noise, correlation lengths sx,sy px
    r=np.random.default_rng(seed); F=np.fft.fft2(r.normal(size=(h,w)))
    fy=np.fft.fftfreq(h)[:,None]; fx=np.fft.fftfreq(w)[None]
    x=np.real(np.fft.ifft2(F*np.exp(-2*np.pi**2*((fx*sx)**2+(fy*sy)**2)))); x-=x.mean(); return x/x.std()
def wood(h,w,rings,amp,seed,knots=0):
    y=np.arange(h)[:,None]/h; 
    warp=amp*(field(h,w,w*.42,h*.13,seed)*1.6+.16*field(h,w,w*.13,h*.03,seed+1)+.05*field(h,w,w*.05,h*.008,seed+8))
    r=np.random.default_rng(seed)
    X=np.arange(w)[None]/w
    for _ in range(knots):
        kx,ky=r.random(2); dx=(X-kx+.5)%1-.5; dy=(y-ky+.5)%1-.5; d=np.sqrt((dx*w/h*.55)**2+(dy*1.0)**2); warp=warp+1.5*np.exp(-(d/.055)**1.3)*np.sign(dy+1e-9)*0+2.2*np.exp(-(d/.05)**2)
    p=y*rings+warp; s=p%1
    late=np.clip((s-.25)/.62,0,1)**2.2*np.clip((1-s)/.09,0,1)          # slow darkening, sharp edge: a growth ring
    late*=.45+.55*np.clip(field(h,w,w*.12,h*.04,seed+2)*.5+.5,0,1)
    fib=field(h,w,w*.05,.9,seed+3)*.55+field(h,w,w*.018,.6,seed+4)*.45
    n=field(h,w,16,.75,seed+5); pores=np.clip((n-1.75)/1.2,0,1)
    tone=field(h,w,w*.3,h*.16,seed+6)
    return late,fib,pores,tone
def save(name,rgb,q=86): Image.fromarray(np.clip(rgb*255,0,255).astype(np.uint8)).save(OUT+name,quality=q,subsampling=1,optimize=False)
def ramp(t,cols): # t 0..1
    c=np.array([[int(x[i:i+2],16)/255 for i in(1,3,5)] for x in cols]); k=np.clip(t,0,1)*(len(c)-1); i=np.minimum(k.astype(int),len(c)-2); f=(k-i)[...,None]; return c[i]*(1-f)+c[i+1]*f
def normal(h_,strength):
    gx=(np.roll(h_,-1,1)-np.roll(h_,1,1))*strength; gy=(np.roll(h_,-1,0)-np.roll(h_,1,0))*strength
    n=np.stack([-gx,gy,np.ones_like(gx)],-1); return n/np.linalg.norm(n,axis=-1,keepdims=True)*.5+.5
l,f,p,t=wood(1024,1024,34,1.5,11)
v=.36+.24*l+.085*f+.09*t+.22*p; save('walnut.jpg',ramp(v,['#a8744a','#855230','#5f3519','#3d1f0e','#241008']))
l,f,p,t=wood(1024,1024,24,1.1,31,knots=2)
v=.2+.34*l+.065*f+.08*t+.1*p; save('pine.jpg',ramp(v,['#f0cf9c','#e2b67a','#cb9354','#a86c34','#7d4a20']))
# table: boards running along x, each cut from a different place
H=W=1536; B=3; rows=[]
hh=H//B
for b in range(B):
    l,f,p,t=wood(hh,W,8.0,.9,71+b*9); l,f,p,t=[np.roll(a,(b*433)%W,1) for a in(l,f,p,t)]
    v=.80-.10*l-.032*f-.03*t-.10*p+(-.02,.018,-.008,.012)[b]
    e=np.minimum(np.arange(hh),hh-1-np.arange(hh))[:,None]; v=v-.27*np.exp(-(e/1.2)**2)-.04*np.exp(-(e/7.)**2); rows.append(v)
T=np.concatenate(rows,0); save('table.jpg',np.repeat(np.clip(T,0,1)[...,None],3,-1),84); save('table-n.jpg',normal(T,2.2)[::2,::2],82)
g=field(512,512,1.1,1.1,91)*.5+field(512,512,3.2,3.2,92)*.5; save('grain-n.jpg',normal(g*.09,3.),84)
c=np.abs(field(512,512,5,5,95)); c=np.clip(c*1.6,0,1); save('leather-n.jpg',normal(c*.5,2.6),84)
