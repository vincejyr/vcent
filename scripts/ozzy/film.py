# Needs: pip install bpy numpy scipy scikit-image pillow. Then: python3 film.py frames 120 130000 16 1 (about 45 minutes) and python3 pack.py frames ../../assets/images/turntable/ozzy
# Films Ozzy's moves: python3 film.py out_dir pixels_per_unit hairs samples step
import sys,os,json,time
from scene import *; from moves import *
from PIL import Image; from scipy.ndimage import gaussian_filter
from scipy.interpolate import RegularGridInterpolator
AZ,EL,DI=.12,.74,20
AT=dict(look=.60,tilt=.36)              # looking at you from the seat, body turned YS
YS,YW=-.70,-.55
def seat(**k): return dict(dict(sit=1,tail=.0),**{**AT,**k}),YS
def lerp(a,b,t): return {k:(mix(np.array(a.get(k,D0.get(k,0)),float),np.array(b.get(k,D0.get(k,0)),float),t)) for k in set(a)|set(b)}
D0=dict(open=1)
def blink(i,at): return [1,.45,.02,.30,.8][i-at+1] if at-1<=i<=at+3 else 1
C={}
C['walk']=[(dict(look=.26,cyc=i/24,w=1,tail=i/24,tilt=.02),0) for i in range(24)]
for nm,c0 in(('stopA',0),('stopB',.5)):
    C[nm]=[(lerp(dict(look=.26,cyc=c0,w=1,tail=c0,tilt=.02),dict(cyc=c0+.10,w=0,tail=c0+.25,look=.62,tilt=.36,tailup=1,roll=.10,ear=(0,0)),sm(i/7)),YW*sm(i/7)) for i in range(8)]
ST_=lambda i,n=20,**k:(dict(dict(cyc=.1,w=0,look=.62,tilt=.36,tailup=1,roll=.10,tail=.25+i/n,breath=np.sin(i/n*TAU),open=blink(i,9)),**k),YW)
C['stand']=[ST_(i) for i in range(20)]
C['standhappy']=[ST_(0,happy=sm(i/5),roll=mix(.10,.20,sm(i/5)),ear=(.3*sm(i/5),)*2) for i in range(6)]
C['sit']=[(lerp(dict(look=.26,cyc=0,w=1,tilt=.02,tail=0),dict(cyc=.10,w=0,tail=0,look=.60,tilt=.36),sm(i/9))|dict(sit=max(0,(i-2)/13)),YS*sm(i/15)) for i in range(16)]
C['idle']=[seat(tail=i/36,breath=np.sin(i/18*TAU),open=blink(i,12),ear=(0,.9*np.sin(np.pi*max(0,min(1,(i-22)/5)))),roll=.03*np.sin(i/36*TAU)) for i in range(36)]
C['left']=[seat(look=mix(.60,-.35,sm(i/6)),tilt=mix(.36,.10,sm(i/6)),eyes=(.12*sm(i/6),0)) for i in range(7)]   # towards the record player (from the seat by the crate: his right)
C['up']=[seat(look=mix(.60,.25,sm(i/6)),tilt=mix(.36,.62,sm(i/6)),roll=-.12*sm(i/6)) for i in range(7)]
C['tilt']=[seat(roll=.30*sm(i/6),ear=(.4*sm(i/6),0),tilt=.40) for i in range(7)]
C['happy']=[seat(happy=sm(i/6),roll=.14*sm(i/6),tilt=mix(.36,.44,sm(i/6)),ear=(.35*sm(i/6),)*2) for i in range(7)]
C['nod']=[seat(nod=np.sin(i/12*TAU),roll=.10*np.sin(i/12*TAU+.6),tail=0,happy=0) for i in range(12)]
C['wave']=[seat(wave=sm(min(i,17-i)/4),wag=max(0,i-3)/5.5,roll=.10*sm(min(i,17-i)/4)) for i in range(18)]
def ground(oz,Mv,px,box): # soft contact shadow: how much cat hangs over each bit of table
    x0,x1,z0,z1=box; n=(int((x1-x0)*40),int((z1-z0)*40)); out=np.zeros(n)
    for lo,hi,sg,k in((0,.16,2.0,1.25),(.16,.7,6,.55),(.7,1.6,13,.45)):
        q=(Mv[:,1]>=lo)&(Mv[:,1]<hi); H,_,_=np.histogram2d(Mv[q,0]+Mv[q,1]*.10,Mv[q,2]-Mv[q,1]*.10,bins=n,range=((x0,x1),(z0,z1))); out=1-(1-out)*(1-np.clip(gaussian_filter((H>0).astype(float),sg)*k,0,1)*.62)
    return out
if __name__=='__main__':
    out,ppu,hairs,smp,step=sys.argv[1],float(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5]); only=sys.argv[6].split(',') if len(sys.argv)>6 else list(C); os.makedirs(out,exist_ok=True)
    W_,H_=6.0,5.2; at=(-.35,1.32,0); oz=Ozzy(hairs); S=Stage(oz,(int(W_*ppu),int(H_*ppu)),smp,shadow=False); S.view(AZ,EL,DI,at,W_); w,h=int(W_*ppu),int(H_*ppu)
    d=V(np.sin(AZ)*np.cos(EL),np.sin(EL),np.cos(AZ)*np.cos(EL)); eye=V(*at)+d*DI; rt=np.cross((0,1,0),d); rt/=np.linalg.norm(rt); upv=np.cross(d,rt); foc=w/2/(W_/2/DI)
    def screen(p): q=p-eye; z=-(q@d); return w/2+q@rt/z*foc,h/2-q@upv/z*foc
    ys,xs=np.mgrid[0:h,0:w]; ray=-d+((xs+.5-w/2)/foc)[...,None]*rt-((ys+.5-h/2)/foc)[...,None]*upv; t=-eye[1]/ray[...,1]; G=eye+ray*t[...,None]; box=(-6,6,-5,5)
    json.dump(dict(origin=[float(a) for a in screen(V(0,0,0))],ppu=ppu,size=[w,h]),open(f'{out}/meta.json','w'))
    for c in only:
        for i in range(0,len(C[c]),step):
            fn=f'{out}/{c}-{i:02d}.png'
            if os.path.exists(fn): continue
            k,yaw=C[c][i]; k={a:(tuple(b) if np.ndim(b) else float(b)) for a,b in k.items()}; M,e=pose(**k); Y=np.eye(4); Y[:3,:3]=RY(yaw); S.set(Y@M,**e); S.shoot('/tmp/f_%d.png'%os.getpid())
            im=np.asarray(Image.open('/tmp/f_%d.png'%os.getpid()).convert('RGBA'),float)/255; co=np.zeros(len(oz.v)*3,'f'); S.me.vertices.foreach_get('co',co); co=co.reshape(-1,3); mv=np.stack([co[:,0],co[:,2],-co[:,1]],1)
            sh=RegularGridInterpolator((np.linspace(-6,6,480),np.linspace(-5,5,400)),ground(oz,mv,ppu,box),bounds_error=False,fill_value=0)(np.stack([G[...,0],G[...,2]],-1))
            a=im[...,3]; A=a+sh*(1-a); rgb=im[...,:3]*(a/np.maximum(A,1e-4))[...,None]; Image.fromarray((np.dstack([rgb,A])*255+.5).clip(0,255).astype('u1')).save(fn); print(c,i,flush=True)
