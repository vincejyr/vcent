# Ozzy: a cat of smooth-blended shapes hung on bones, with about 150,000 real hairs. Faces +x, y up, +z is his right side.
import numpy as np
from skimage.measure import marching_cubes
from scipy.spatial import cKDTree
V=lambda *a:np.array(a,float); TAU=2*np.pi
# --- bones: name, parent, joint
B=[('pelvis',None,(-.72,1.56,0)),('spine','pelvis',(-.12,1.60,0)),('chest','spine',(.48,1.58,0)),('neck','chest',(.98,1.72,0)),('head','neck',(1.30,2.06,0))]
T0=[(-1.06,1.66),(-1.40,1.70),(-1.74,1.72),(-2.08,1.72),(-2.42,1.72),(-2.76,1.72),(-3.02,1.72)]
for i in range(6): B.append((f't{i}','pelvis' if i==0 else f't{i-1}',(*T0[i],0)))
for s,z in(('R',1),('L',-1)):
    B+=[('fu'+s,'chest',(.86,1.36,.25*z)),('fl'+s,'fu'+s,(.66,.90,.27*z)),('fp'+s,'fl'+s,(.78,.30,.26*z)),
        ('hu'+s,'pelvis',(-.76,1.36,.25*z)),('hl'+s,'hu'+s,(-.36,.96,.31*z)),('hf'+s,'hl'+s,(-1.00,.52,.27*z)),('hp'+s,'hf'+s,(-.92,.10,.27*z)),
        ('ear'+s,'head',None),('lu'+s,'head',None),('ll'+s,'head',None)]
HC=V(1.52,2.32,0); HS=.67; h2w=lambda p:HC+HS*np.asarray(p,float); w2h=lambda p:(p-HC)/HS
EY=V(.610,.045,.370); ER=.262; EA=.40   # eye: centre, size, turned outwards
for i,(n,p,j) in enumerate(B):
    if j is None:
        z=1 if n[-1]=='R' else -1; q=(-.06,.60,.50*z) if n[:3]=='ear' else EY*V(1,1,z); B[i]=(n,p,tuple(h2w(q)))
NAMES=[b[0] for b in B]; ID={n:i for i,n in enumerate(NAMES)}; PA=[-1 if b[1] is None else ID[b[1]] for b in B]; J=np.array([b[2] for b in B],float)
ZW=1.33 # how wide he is
for i,n in enumerate(NAMES):
    if n[:2] in('fu','fl','fp','hu','hf','hp') or n in('hlR','hlL'): J[i,2]*=ZW
def rot(ax,a):
    ax=np.asarray(ax,float); ax=ax/np.linalg.norm(ax); K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]); return np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K
RX,RY,RZ=(lambda a:rot((1,0,0),a)),(lambda a:rot((0,1,0),a)),(lambda a:rot((0,0,1),a))
def fk(R={},root=V(0,0,0),T={}):
    M=np.zeros((len(B),4,4))
    for i,n in enumerate(NAMES):
        r=R.get(n,np.eye(3)); L=np.eye(4); L[:3,:3]=r; L[:3,3]=J[i]-r@J[i]+(root if PA[i]<0 else 0)+T.get(n,0); M[i]=L if PA[i]<0 else M[PA[i]]@L
    return M
# --- shapes
def seg(p,a,b,ra,rb,sc=(1,1,1)):
    a,b,sc=V(*a),V(*b),V(*sc); q=(p-a)/sc; d=(b-a)/sc; t=np.clip((q@d)/(d@d),0,1); return (np.linalg.norm(q-t[...,None]*d,axis=-1)-(ra+(rb-ra)*t))*sc.min()
def ell(p,c,r): r=V(*r); q=(p-V(*c))/r; k=np.linalg.norm(q,axis=-1); g=np.linalg.norm(q/r,axis=-1)+1e-9; return k*(k-1)/g
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*h-k*h*(1-h)
smax=lambda a,b,k:-smin(-a,-b,k)
def head(q,earR=None,earL=None): # head space, about 1 in radius
    m=q.copy(); m[...,2]=np.abs(m[...,2])
    d=ell(q,(-.02,.06,0),(.86,.74,.82)); d=smin(d,ell(m,(.19,-.30,.49),(.57,.48,.52)),.22)
    d=smin(d,seg(q,(.40,.10,0),(.90,-.16,0),.34,.175,(1,1,1)),.20)
    d=smin(d,ell(m,(.90,-.325,.145),(.205,.165,.185)),.08); d=smin(d,ell(q,(.83,-.52,0),(.19,.12,.17)),.07)
    d=smin(d,ell(m,(.52,.26,.36),(.24,.16,.25)),.14)
    # the eye: skin drawn over the ball, with an almond-shaped opening whose outer corner is a little higher
    e=(m-EY)@RY(-EA); b=np.linalg.norm(e,axis=-1); d=smin(d,b-ER*1.10,.10); yy=e[...,1]-.14*e[...,2]-.005; w=np.clip(e[...,2]/.262,-1,1)
    slot=np.maximum(np.abs(yy)-.196*np.sqrt(np.clip(1-np.abs(w)**1.8,0,1))-.0,np.abs(e[...,2])-.262); d=smax(d,-np.maximum(slot*.8,-e[...,0]+.02),.012); d=smax(d,-(b-ER*1.01),.006)
    for z,E in((1,earR),(-1,earL)):
        k=(q if E is None else E)*V(1,1,z); o=seg(k,(-.10,.50,.42),(-.16,1.14,.62),.44,.11,(.40,1,1)); o=np.maximum(o,-seg(k,(.10,.56,.47),(.02,1.08,.63),.34,.075,(.55,1,1))); d=smin(d,o,.07)
    return d
def sdf(p,M=None):
    if M is None: P=lambda n:p
    else:
        inv={}
        def P(n):
            if n not in inv: I=np.linalg.inv(M[ID[n]]); inv[n]=p@I[:3,:3].T+I[:3,3]
            return inv[n]
    P0=P; P=lambda n:P0(n)*V(1,1,1/ZW)
    d=ell(P('pelvis'),(-.78,1.37,0),(.58,.56,.42)); d=smin(d,ell(P('spine'),(-.18,1.26,0),(.80,.63,.50)),.26); d=smin(d,ell(P('spine'),(-.30,.97,0),(.60,.40,.41)),.22) # a proper belly, with the pouch cats have
    d=smin(d,ell(P('chest'),(.54,1.28,0),(.60,.60,.45)),.24)
    d=smin(d,ell(P('chest'),(.92,1.40,0),(.37,.44,.37)),.18); d=smin(d,seg(P('neck'),(.98,1.66,0),(1.30,2.06,0),.40,.38),.22)
    d=smin(d,head(w2h(P0('head')),w2h(P0('earR')),w2h(P0('earL')))*HS,.15)
    t=1e9
    for i in range(6): t=np.minimum(t,seg(P(f't{i}'),(*T0[i],0),(*T0[i+1],0),[.12,.10,.095,.09,.08,.065][i],[.10,.095,.09,.08,.065,.04][i]))
    d=smin(d,t,.12)
    for s,z in(('R',1),('L',-1)):
        a,b,c=P('fu'+s),P('fl'+s),P('fp'+s)
        f=seg(a,(.84,1.40,.21*z),(.68,.94,.27*z),.31,.19,(1,1,.80)); f=smin(f,seg(b,(.66,.90,.27*z),(.77,.34,.26*z),.172,.125),.08); f=smin(f,seg(c,(.78,.30,.26*z),(.83,.15,.26*z),.110,.105),.05)
        f=smin(f,ell(c,(.90,.105,.26*z),(.20,.105,.145)),.05)
        for i in range(4): f=smin(f,ell(c,((1.0,1.05,1.05,1.0)[i],.085,(.26+(i-1.5)*.068)*z),(.085,.075,.043)),.02)
        d=smin(d,f,.12)
        a,b,c,e=P('hu'+s),P('hl'+s),P('hf'+s),P('hp'+s)
        g=seg(a,(-.78,1.30,.19*z),(-.46,1.02,.27*z),.47,.32,(1,1,.72)); g=smin(g,seg(b,(-.38,.97,.29*z),(-.96,.55,.27*z),.245,.130),.12); g=smin(g,seg(c,(-1.0,.52,.27*z),(-.93,.15,.27*z),.112,.100),.05)
        g=smin(g,ell(e,(-.82,.10,.27*z),(.215,.10,.14)),.05)
        for i in range(4): g=smin(g,ell(e,((-.70,-.65,-.65,-.70)[i],.082,(.27+(i-1.5)*.066)*z),(.085,.073,.042)),.02)
        d=smin(d,g,.14)
    return d
def grad(p,M=None,e=.004): return np.stack([sdf(p+V(*o)*e,M)-sdf(p-V(*o)*e,M) for o in((1,0,0),(0,1,0),(0,0,1))],-1)/(2*e)
def project(v,M=None,n=3,lim=.05):
    for _ in range(n): g=grad(v,M); l=np.linalg.norm(g,axis=-1,keepdims=True)+1e-6; v=v-g/l*np.clip(sdf(v,M)[:,None]/l,-lim,lim)
    return v
def normals(v,f):
    n=np.zeros_like(v); a=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])
    for k in range(3): np.add.at(n,f[:,k],a)
    return n/(np.linalg.norm(n,axis=1,keepdims=True)+1e-12)
def build(st=.026):
    xs=np.arange(-3.2,2.4,st); ys=np.arange(-.06,3.3,st); zs=np.arange(-1.04,1.041,st); D=np.empty((len(xs),len(ys),len(zs)),np.float32)
    for i in range(0,len(xs),16): D[i:i+16]=sdf(np.stack(np.meshgrid(xs[i:i+16],ys,zs,indexing='ij'),-1))
    v,f,_,_=marching_cubes(D,0,spacing=(st,)*3); v=v+V(xs[0],ys[0],zs[0]); v=project(v,n=4,lim=.02)
    n=normals(v,f); 
    if (grad(v)*n).sum()<0: f=f[:,::-1]
    return v,f
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
# --- how much each bone moves a point
def weights(v,f):
    E={n:None for n in NAMES}; ends={'pelvis':((-1.0,1.50,0),(-.5,1.52,0),.45),'spine':((-.4,1.45,0),(.2,1.45,0),.45),'chest':((.3,1.42,0),(.95,1.45,0),.45),'neck':((1.02,1.74,0),(1.20,1.96,0),.30)}
    W=np.zeros((len(v),len(B))); sg=lambda q:1/(1+np.exp(-np.clip(q,-50,50))); q=w2h(v)
    headness=sg(((v-V(1.24,1.98,0))@V(.62,.78,0))/.05)*(v[:,0]>.9)
    for i,n in enumerate(NAMES):
        k,z=n[:2],(1 if n[-1]=='R' else -1)
        if n in ends: a,b,r=ends[n]
        elif n=='head': W[:,i]=1e5*headness; continue
        elif n[:3]=='ear': W[:,i]=1e8*headness*sg((q[:,1]-.66)/.03)*sg((q[:,2]*z-.18)/.03); continue
        elif k in('lu','ll'): continue
        elif n[0]=='t': t=int(n[1]); a,b,r=(*T0[t],0),(*T0[t+1],0),.12
        else:
            ch=[j for j in range(len(B)) if PA[j]==i]; a=J[i]; b=J[ch[0]] if ch else J[i]+V(.16,-.02,0); r={'fu':.24,'fl':.15,'fp':.13,'hu':.34,'hl':.18,'hf':.12,'hp':.12}[k]
        w=np.maximum(seg(v,a,b,0,0)/r,.05)**-6.
        if k in('fu','fl','fp','hu','hl','hf','hp'): w=w*sg((v[:,2]*z-.05)/.04)
        if k=='fu': w*=sg(-(v[:,1]-1.36)/.10)
        if k=='hu': w*=sg(-(v[:,1]-1.36)/.12)
        if n[0]=='t': w*=sg(-(v[:,0]+1.05)/.04)
        W[:,i]=w*(1-headness)
    W/=W.sum(1,keepdims=True)
    import scipy.sparse as sp
    ij=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]); ij=np.concatenate([ij,ij[:,::-1]]); A=sp.csr_matrix((np.ones(len(ij)),(ij[:,0],ij[:,1])),shape=(len(v),)*2); A=sp.diags(1/np.asarray(A.sum(1)).ravel())@A
    for _ in range(17): W=.45*W+.55*(A@W)
    for s,z in(('R',1),('L',-1)): # paws bend as one piece
        side=ss(0,.06,v[:,2]*z)
        for n,k in(('fp'+s,ss(.36,.24,v[:,1])*ss(.3,.5,v[:,0])),('hp'+s,ss(-1.0,-.86,v[:,0])*ss(.27,.18,v[:,1])*ss(.0,-.3,v[:,0]))): k=(k*side)[:,None]; W=W*(1-k); W[:,ID[n]]+=k[:,0]
    return W
def lid_mesh(n,up): # a half ball that turns over the eye
    z=1 if n[-1]=='R' else -1; th=np.append(np.linspace(0,1.45,13),np.pi/2); ph=np.linspace(-np.pi/2,np.pi/2,33); P=np.array([[np.cos(b)*np.sin(a),np.cos(a)*(1 if up else -1),np.sin(b)*np.sin(a)] for a in th for b in ph])*ER*1.004
    F=[]; 
    for i in range(13):
        for j in range(32): a=i*33+j; F+=[(a,a+1,a+34),(a,a+34,a+33)]
    v=h2w((P@RY(-EA*z).T)+EY*V(1,1,z)); F=np.array(F); c=v[F].mean(1)-h2w(EY*V(1,1,z)); 
    if (np.cross(v[F[:,1]]-v[F[:,0]],v[F[:,2]]-v[F[:,0]])*c).sum()<0: F=F[:,::-1]
    return v,F
def lidR(n,a): z=1 if n[-1]=='R' else -1; Q=RY(-EA*z); return Q@RZ(a)@Q.T  # +: up
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
# --- the coat: colour, hair length, direction, at points of the standing cat
def coat(v,n,W,lid):
    x,y,z=v.T; q=w2h(v); hx,hy,hz=q.T; az=np.abs(hz); g=lambda *k:sum(W[:,ID[i]] for i in k); hd=g('head','earR','earL','luR','luL','llR','llL'); neck=g('neck'); tail=g(*[f't{i}' for i in range(6)])
    fr=g('fuR','fuL','flR','flL','fpR','fpL'); hi=g('huR','huL','hlR','hlL','hfR','hfL','hpR','hpL'); body=g('pelvis','spine','chest')
    r=np.random.default_rng(4); ns=.05*np.sin(x*7.1+1+z*3)+.05*np.sin(z*8+x*3.3)+.03*np.sin(x*17+y*9)
    thr=np.interp(x,[-1.4,-1.05,-.75,-.4,0,.35,.62,.80],[1.0,1.12,1.42,1.50,1.38,1.42,1.62,2.6])
    bl=ss(-.05,.05,y-thr+ns)*(hd<.4); bl=np.maximum(bl,ss(.4,.7,tail))
    bl=np.where((neck>.3)&(hd<.4),ss(.02,.10,(1.02-x)+(y-1.95)*.9+ns),bl)
    # face: black cap and ears, a white blaze; his right eye sits in white, his left one is half in black
    w1=.018*np.sin(hy*31+hx*9)+.014*np.sin(az*37+hy*21)
    blaze=np.interp(hy,[-.3,0,.2,.40,.58,.70],[.60,.30,.235,.17,.07,-.05])+w1; lowR=np.interp(az,[.1,.35,.6,.9],[.40,.30,.16,-.10])+w1; lowL=np.interp(az,[.1,.35,.6,.9],[.12,.03,-.12,-.26])+w1
    low=np.where(hz>0,lowR,lowL); face=np.minimum(ss(-.025,.025,az-blaze),ss(-.03,.03,hy-low)); back=ss(-.05,.05,hy-np.interp(hx,[-.9,-.3,.1],[-.35,-.20,.0])+w1)
    k=ss(.10,-.12,hx); cap=face*(1-k)+np.maximum(back,0)*k; cap=np.where(hy>.74,1,cap); bl=np.where(hd>.4,cap,bl)
    white=V(.86,.82,.76); black=V(.0075,.006,.0055); col=white*(1-bl[:,None])+black*bl[:,None]
    L=.27*body+.30*neck+.37*tail+.12*fr+.16*hi+.10*hd
    L+=.13*np.exp(-((x-1.02)/.30)**2-((y-1.42)/.42)**2)*(hd<.5)+.10*ss(1.15,.92,y)*body+.17*ss(.62,1.0,y)*ss(-.72,-1.05,x)*hi+.07*ss(.7,1.2,y)*ss(.72,.55,x)*fr # ruff, belly, trousers, elbows
    ck=np.exp(-((hx+.02)/.34)**2-((hy+.30)/.36)**2)*ss(.35,.62,az); H=.055+.10*ss(.55,-.2,hx)+.24*ck; H=np.where(hx>.55,.040,H); H=np.where((hx>.78)&(az<.30),.022,H); H=np.where(hy>.72,.050,H); L=np.where(hd>.5,H,L)
    paw=ss(.30,.16,y)*(fr+hi>.4); L=L*(1-paw)+.035*paw; L*=np.interp(x,[-3.1,-2.8,-1.2],[1.0,1.15,.85])*tail+1-tail
    # flow: away from the nose, down the neck, back along the body, down the legs
    nose=V(1.12,-.18,0); d=q-nose; d/=np.linalg.norm(d,axis=1,keepdims=True)
    fl=body[:,None]*V(-1,-.55,0)+neck[:,None]*V(-.35,-1,0)+hd[:,None]*d+tail[:,None]*V(-1,-.25,0)+fr[:,None]*V(-.35,-1,0)+hi[:,None]*V(-.55,-.9,0); fl[:,2]+=np.sign(z)*.25*neck
    fl-=n*(fl*n).sum(1,keepdims=True); fl/=np.linalg.norm(fl,axis=1,keepdims=True)+1e-6
    inner=np.exp(-((q-V(.0,.86,0))[:,1]/.24)**2-((az-.58)/.14)**2)*(n[:,0]>.15)*(hd>.5)*(hy>.55); col=col*(1-.9*inner[:,None])+V(.40,.23,.20)*.9*inner[:,None]
    # bare parts: nose leather, mouth, the rims of the eyes
    L=np.where((hx>.97)&(az<.125)&(hy>-.30)&(hy<-.09),0,L)
    mouth=(np.abs(hy+.445-.05*np.clip(az/.2,0,1)**2)<.016)&(az<.24)&(hx>.8); phil=(az<.012)&(hy<-.27)&(hy>-.45)&(hx>.9); bare=mouth|phil; L=np.where(bare,0,L); col=np.where(bare[:,None],V(.16,.08,.07),col)
    e=(np.stack([hx,hy,az],-1)-EY)@RY(-EA); w_=np.clip(e[:,2]/.262,-1,1); rim=(np.abs(e[:,1]-.14*e[:,2]-.005)<.196*np.sqrt(1-np.abs(w_)**1.8)+.007)&(np.abs(e[:,2])<.270)&(e[:,0]>.03); rim&=lid==0; rim|=(np.linalg.norm(e,axis=1)<ER*1.04)&(lid==0); L=np.where(rim,.0,L); col=np.where(rim[:,None],col*V(.62,.50,.46),col); L=np.where(lid>0,.050,L); e=(np.stack([hx,hy,az],-1)-EY)@RY(-EA); edge=(lid>0)&(np.abs(e[:,1])<.012); L=np.where(edge,0,L); col=np.where(edge[:,None],V(.02,.014,.013),col)
    L=np.where((inner>.25)&(az<.62)&(hy<.98),.17,L); fl=np.where(((inner>.25)&(az<.62))[:,None],V(.25,.75,0)+np.stack([0*z,0*z,np.sign(z)*.75],-1),fl)
    return col,L,fl
class Ozzy:
    def __init__(s,hairs=150000,st=.026,seed=2):
        v,f=build(st); W=weights(v,f); s.nb=len(v); lid=np.zeros(len(v))
        for n in('luR','luL','llR','llL'):
            a,F=lid_mesh(n,n[1]=='u'); w=np.zeros((len(a),len(B))); w[:,ID[n]]=1; f=np.concatenate([f,F+len(v)]); v=np.concatenate([v,a]); W=np.concatenate([W,w]); lid=np.concatenate([lid,np.ones(len(a))])
        ij=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]); ij=np.concatenate([ij,ij[:,::-1]]); import scipy.sparse as sp; A=sp.csr_matrix((np.ones(len(ij)),(ij[:,0],ij[:,1])),shape=(len(v),)*2); s.A=sp.diags(1/np.asarray(A.sum(1)).ravel())@A; s.v,s.f,s.W=v,f,W; n=normals(v,f); s.col,L,fl=coat(v,n,W,lid); r=np.random.default_rng(seed); s.lid=lid
        ar=np.linalg.norm(np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]),axis=1)*np.where(w2h(v[f].mean(1))[:,0]>0,2.6,1); ar*=np.where(lid[f].max(1)>0,3,1)*(L[f].min(1)>0) # more, finer hairs on the head
        t=r.choice(len(f),hairs,p=ar/ar.sum()); a,b=np.sqrt(r.random(hairs)),r.random(hairs); bc=np.stack([1-a,a*(1-b),a*b],1); s.t,s.bc=t,bc; I=f[t]; s.lidh=lid[f[t]].max(1)>0; m=lambda q:(q[I]*bc.reshape(-1,3,*[1]*(q.ndim-1))).sum(1)
        s.root=m(v); s.len=m(L)*(.62+.5*r.random(hairs))*np.where(r.random(hairs)<.03,1.25,1); c=m(s.col); c=np.where((r.random(hairs)<np.clip((c[:,1:2].ravel()-.05)/.75,0,1))[:,None],V(.86,.82,.76),V(.018,.015,.014)) if 0 else c
        s.hc=np.clip(c*(1+.16*r.standard_normal((hairs,1))),.004,.95); s.fl=m(fl); s.rn=r.standard_normal((hairs,3)); s.lift=np.where(s.len<.06,.38,.42)+.10*r.standard_normal(hairs)
        g=r.choice(hairs,hairs//22,replace=False); s.gi=g[cKDTree(s.root[g]).query(s.root)[1]]; s.clump=np.clip((s.len-.05)/.15,0,1)*(.35+.3*r.random(hairs)) # tufts
        # the frame each hair is described in: its triangle
        s.F0=s.frame(v,t); s.fl0=np.einsum('nji,nj->ni',s.F0,s.fl); s.rad=np.interp(s.len,[.02,.1,.3],[.0045,.0052,.0062])
    def frame(s,v,t):
        a,b,c=(v[s.f[t,k]] for k in range(3)); x=b-a; x/=np.linalg.norm(x,axis=1,keepdims=True)+1e-9; n=np.cross(x,c-a); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9; return np.stack([x,np.cross(n,x),n],-1)
    def pose(s,M,grav=.30,wind=V(0,0,0),pts=6):
        vh=np.concatenate([s.v,np.ones((len(s.v),1))],1); v=np.einsum('ni,ijk,nk->nj',s.W,M[:,:3],vh); b=s.nb; v[:b]=project(v[:b],M,3,.06); 
        for _ in range(4): m=s.A@v; q=np.linalg.norm(v-m,axis=1)>.030; q[b:]=False; v[q]=m[q]   # no stray points
        v[:b,1]=np.maximum(v[:b,1],.012)
        n=normals(v,s.f); I=s.f[s.t]; root=(v[I]*s.bc[...,None]).sum(1); nn=(n[I]*s.bc[...,None]).sum(1); nn/=np.linalg.norm(nn,axis=1,keepdims=True)
        F=s.frame(v,s.t); fl=np.einsum('nij,nj->ni',F,s.fl0); fl-=nn*(fl*nn).sum(1,keepdims=True); fl/=np.linalg.norm(fl,axis=1,keepdims=True)+1e-6
        d=fl+nn*s.lift[:,None]*1.35+s.rn*.13; d/=np.linalg.norm(d,axis=1,keepdims=True); L=s.len[:,None]; P=[root-nn*.006]; k=np.linspace(0,1,pts)
        for i in range(1,pts):
            dd=d+(V(0,-grav,0)+wind)*k[i]*np.clip(L*5,0,1.2)-nn*.22*k[i]; dd/=np.linalg.norm(dd,axis=1,keepdims=True); P.append(P[-1]+dd*L/(pts-1))
        P=np.stack(P,1); G=P[s.gi]-P[s.gi][:,:1]+root[:,None]*.35+root[s.gi][:,None]*.65; w=(k**1.4)[None,:,None]*s.clump[:,None,None]; P=P*(1-w)+G*w; P[...,1]=np.maximum(P[...,1],.012); return v,n,P
