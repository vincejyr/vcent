# Ozzy: body from smooth-blended shapes, coat painted from photos, bones for walking. Faces +x, y up; 1 unit is 10 cm.
import numpy as np, struct, sys, json
from skimage.measure import marching_cubes
import scipy.sparse as sp
V=np.array; HO,HN,HK=V((2.95,2.55,0.)),V((2.62,2.50,0.)),1.86; XS,XO=.80,.36; X=lambda x:x*XS+XO  # a short body under a big head
#      # the head is modelled in its own space, then scaled and moved
hw=lambda q:(V(q,float)-HO)*HK+HN
HJ=tuple(hw((2.70,2.46,0)))
BONES=[('pelvis',-1,(.10,1.72,0),(-.3,1.72,0)),('spine',0,(.10,1.72,0),(1.0,1.78,0)),('chest',1,(1.0,1.78,0),(1.98,1.74,0)),
('neck',2,(2.05,1.80,0),HJ),('head',3,HJ,tuple(hw((3.3,2.54,0)))),
('t1',0,(-.42,1.80,0),(-.82,1.80,0)),('t2',5,(-.82,1.80,0),(-1.22,1.80,0)),('t3',6,(-1.22,1.80,0),(-1.62,1.80,0)),('t4',7,(-1.62,1.80,0),(-2.02,1.80,0)),('t5',8,(-2.02,1.80,0),(-2.42,1.80,0))]
for s,z in(('L',1),('R',-1)):
    n=len(BONES);z*=.27; BONES+=[('fu'+s,2,(1.98,1.48,z),(1.78,.98,z)),('fl'+s,n,(1.78,.98,z),(1.90,.33,z)),('fp'+s,n+1,(1.90,.33,z),(2.08,.08,z))]
    n=len(BONES); BONES+=[('hu'+s,0,(.02,1.50,z),(.44,1.06,z)),('hl'+s,n,(.44,1.06,z),(-.30,.62,z)),('hf'+s,n+1,(-.30,.62,z),(-.20,.14,z)),('hp'+s,n+2,(-.20,.14,z),(.02,.08,z))]
for s,z in(('L',1),('R',-1)): BONES.append(('e'+s,4,tuple(hw((2.87,2.80,.21*z))),tuple(hw((2.83,3.10,.30*z)))))
BONES=[(n,p,a if n[:4]=='head' or n[0]=='e' else (X(a[0]),*a[1:]),b if n in('head','neck') or n[0]=='e' else (X(b[0]),*b[1:])) for n,p,a,b in BONES]
def seg(p,a,b,ra,rb,sc=(1,1,1)):
    a,b,sc=V(a,float),V(b,float),V(sc,float); q=(p-a)/sc; d=(b-a)/sc; L=d@d
    t=np.clip((q@d)/L,0,1) if L>1e-9 else np.zeros(q.shape[:-1]); return (np.linalg.norm(q-t[...,None]*d,axis=-1)-(ra+(rb-ra)*t))*sc.min()
def ell(p,c,r): r=V(r,float); q=(p-V(c,float))/r; k=np.linalg.norm(q,axis=-1); return (k-1)*r.min()
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*h-k*h*(1-h)
def smax(a,b,k): return -smin(-a,-b,k)
EYE=V((3.13,2.585,.172)); ER=.150
def skull(p):
    m=p.copy(); m[...,2]=np.abs(m[...,2])
    h=ell(p,(2.93,2.60,0),(.35,.325,.385)); h=smin(h,ell(m,(3.00,2.455,.185),(.235,.175,.195)),.14)      # round head, full cheeks
    h=smin(h,ell(p,(3.10,2.47,0),(.20,.13,.17)),.10); h=smin(h,seg(p,(3.15,2.55,0),(3.27,2.49,0),.075,.05),.10)
    h=smin(h,ell(m,(3.275,2.425,.050),(.082,.060,.068)),.04); h=smin(h,ell(p,(3.235,2.365,0),(.075,.045,.060)),.035)
    return h
def head(p): # in head space
    m=p.copy(); m[...,2]=np.abs(m[...,2]); h=skull(p)
    q=m-EYE; a=.34; x=q[...,0]*np.cos(a)+q[...,2]*np.sin(a); z=-q[...,0]*np.sin(a)+q[...,2]*np.cos(a); y=q[...,1]
    slot=np.maximum(np.sqrt((y/1.0)**2+(z/.90)**2)-.128,-x-.02); h=smax(h,-slot,.022)                       # big round eyes
    e=seg(m,(2.87,2.76,.22),(2.83,3.09,.335),.20,.045,(.50,1,1)); e=np.maximum(e,-seg(m,(2.97,2.80,.235),(2.90,3.04,.325),.150,.028,(.55,1,1))); return smin(h,e,.06)
def sdf(p):
    P0=p; p=p.copy(); p[...,0]=(p[...,0]-XO)/XS; m=p.copy(); m[...,2]=np.abs(m[...,2])
    d=ell(p,(.02,1.52,0),(.60,.56,.45)); d=smin(d,seg(p,(.25,1.50,0),(1.35,1.44,0),.53,.55,(1,1,.84)),.25); d=smin(d,ell(p,(1.72,1.44,0),(.62,.61,.47)),.25)
    d=smin(d,seg(p,(2.02,1.42,0),(2.18,1.60,0),.42,.40,(1,1,.88)),.2); d=smin(d,seg(p,(2.02,1.74,0),(2.45,2.10,0),.44,.40),.25)
    d=smin(d,head((P0-HN)/HK+HO)*HK,.14)
    f=seg(m,(1.96,1.50,.24),(1.78,1.00,.27),.38,.225); f=smin(f,seg(m,(1.78,.98,.27),(1.90,.33,.27),.215,.165),.08); f=smin(f,seg(m,(1.90,.33,.27),(1.98,.14,.27),.165,.16),.05)
    f=smin(f,ell(m,(2.05,.125,.27),(.25,.118,.19)),.05)
    for i,z in enumerate((.145,.228,.312,.395)): f=smin(f,ell(m,((2.135,2.18,2.18,2.135)[i],.098,z),(.105,.090,.054)),.03)
    d=smin(d,f,.14)
    g=seg(m,(.0,1.44,.20),(.36,1.10,.26),.50,.33,(1,1,.72)); g=smin(g,seg(m,(.38,1.06,.27),(-.28,.62,.27),.30,.165),.12); g=smin(g,seg(m,(-.28,.62,.27),(-.21,.16,.27),.160,.145),.06)
    g=smin(g,ell(m,(-.06,.115,.27),(.26,.112,.175)),.05)
    for i,z in enumerate((.15,.23,.31,.39)): g=smin(g,ell(m,((.055,.095,.095,.055)[i],.092,z),(.10,.086,.052)),.03)
    d=smin(d,g,.18)
    T=[(-.36,1.72,0),(-.82,1.80,0),(-1.22,1.80,0),(-1.62,1.80,0),(-2.02,1.80,0),(-2.36,1.80,0)]; R=[.18,.15,.16,.18,.19,.13]; t=1e9
    for i in range(5): t=np.minimum(t,seg(p,T[i],T[i+1],R[i],R[i+1]))
    return np.maximum(smin(d,t,.14),.016-p[...,1])
def mesh(st):
    xs=np.arange(-1.9,3.5,st); ys=np.arange(-.04,3.72,st); zs=np.arange(-.98,.981,st); D=np.empty((len(xs),len(ys),len(zs)),np.float32)
    for i in range(0,len(xs),24): D[i:i+24]=sdf(np.stack(np.meshgrid(xs[i:i+24],ys,zs,indexing='ij'),-1))
    v,f,_,_=marching_cubes(D,0,spacing=(st,)*3); return v+V((xs[0],ys[0],zs[0])),f
v,f=mesh(.040)
e=.006; grad=lambda v:np.stack([sdf(v+V(o)*e)-sdf(v-V(o)*e) for o in((1,0,0),(0,1,0),(0,0,1))],-1)
for _ in range(2): g=grad(v); gl=np.linalg.norm(g,axis=-1,keepdims=True)+1e-9; v=v-g/gl*np.clip(sdf(v)[:,None]/(gl/(2*e)),-.02,.02)
g=grad(v); n=g/(np.linalg.norm(g,axis=-1,keepdims=True)+1e-9)
if (np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])*n[f[:,0]]).sum()<0: f=f[:,::-1]
ao=np.ones(len(v))
for d,w in((.08,.5),(.18,.45),(.34,.40),(.6,.32)): q=v+n*d; ao-=w*np.clip((d-np.minimum(sdf(q),q[:,1]+.02))/d,0,1)*.62
ao=np.clip(ao,.12,1)
th={'pelvis':.52,'spine':.55,'chest':.58,'neck':.38,'head':.60}; W=np.zeros((len(v),len(BONES))); hv=(v-HN)/HK+HO
sg=lambda q:1/(1+np.exp(-np.clip(q,-50,50)))
for i,(nm,pa,a,b) in enumerate(BONES):
    k=nm[:2]; r=th.get(nm,.12 if nm[0]=='t' else {'fu':.27,'fl':.16,'fp':.13,'hu':.42,'hl':.20,'hf':.115,'hp':.115}.get(k,.1))
    w=np.maximum(seg(v,a,b,0,0)/r,.05)**-7.
    if nm[-1]=='L' and k!='eL': w*=sg((v[:,2]-.05)/.04)
    if nm[-1]=='R' and k!='eR': w*=sg(-(v[:,2]+.05)/.04)
    hd=sg((v[:,0]*.45+v[:,1]*.89-(HJ[0]*.45+HJ[1]*.89)+.10)/.05)
    if nm=='head': w=np.where(hd>.5,w*40,w)*hd
    if k in('eL','eR'): w=1e6*sg((hv[:,1]-2.90)/.015)*sg((hv[:,2]*(1 if k=='eL' else -1)-.02)/.01)*(hv[:,0]>2.5)
    if nm[0]=='t': w*=sg(-(v[:,0]-X(-.42))/.04)
    if k=='fu': w*=sg(-(v[:,1]-1.40)/.12)
    if k=='hu': w*=sg(-(v[:,1]-1.04)/.12)
    if k=='fl': w*=sg(-(v[:,1]-1.12)/.05)
    if k=='hl': w*=sg(-(v[:,1]-.94)/.07)
    W[:,i]=w
W/=W.sum(1,keepdims=True)
ij=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]); ij=np.concatenate([ij,ij[:,::-1]]); M=sp.csr_matrix((np.ones(len(ij)),(ij[:,0],ij[:,1])),shape=(len(v),)*2); M=sp.diags(1/np.maximum(np.asarray(M.sum(1)).ravel(),1))@M
soft=np.where(v[:,1]<.22,.3,.62)[:,None]
for _ in range(14): W=W*(1-soft)+soft*(M@W)
x,y,z=v.T; x=(x-XO)/XS; az=np.abs(z); body=W[:,:3].sum(1); headw=W[:,4]+W[:,-2:].sum(1); neck=W[:,3]; tail=W[:,5:10].sum(1); legs=W[:,10:24].sum(1); hx,hy,hz=hv.T; ha=np.abs(hz)
s=lambda a,b,q:np.clip((q-a)/(b-a),0,1)
wob=.05*np.sin(x*7.1+1)+.05*np.sin(z*8+x*3)
thr=np.interp(x,[-.6,-.35,.0,.35,.8,1.3,1.58,1.74],[1.15,1.36,1.80,1.64,1.36,1.40,1.66,2.5])
black=s(-.03,.03,y-thr+wob)*(x<1.8)*(x>-.75)*(headw<.3)
black=np.maximum(black,s(.0,.06,-x-.40)*(y>1.5)*(tail>.2)); black=np.where(tail>.7,1,black)
wb=.006*np.sin(hy*37)+.005*np.sin(ha*41+hy*19)
bl=np.interp(hy,[2.42,2.49,2.55,2.62,2.70,2.78,2.84,2.87],[.40,.27,.125,.070,.060,.042,.012,-.05])+wb; low=np.where(hz>0,2.515,2.475)+.05*s(.30,.18,ha)+wb
cap=np.minimum(s(-.012,.012,ha-bl),s(-.015,.015,hy-low)); back=s(-.02,.02,hy-np.interp(hx,[2.45,2.62,2.80,2.95],[2.66,2.55,2.50,2.50])-wb*2)
cap=np.where(hx<2.93,np.where(hy>2.70,np.minimum(1,s(-.012,.012,ha-bl)+(hx<2.80)),back),cap); cap=np.where(hy>2.90,1,cap)
black=np.where((headw>.35)&(hx>2.40),cap,black)
white,blk=V((.90,.865,.81)),V((.016,.014,.015)); col=white*(1-black[:,None])+blk*black[:,None]
def tint(c,k): 
    global col; col=col*(1-k[:,None])+V(c)*k[:,None]
hp=np.stack([hx,hy,ha],-1); inner=np.exp(-np.linalg.norm((hp-V((2.955,2.92,.28)))/V((.06,.14,.09)),axis=-1)**2)*(n[:,0]>.05); tint((.62,.30,.28),inner*np.clip((n[:,0]-.25)/.3,0,1)*.85)
q_=np.stack([hx,hy,ha],-1)-EYE; a_=.34; zz=-q_[:,0]*np.sin(a_)+q_[:,2]*np.cos(a_); rr=np.sqrt(q_[:,1]**2+(zz/.90)**2); rim=np.exp(-((rr-.128)/.013)**2)*(hx>3.0)*(headw>.5); tint((.020,.016,.016),rim*.95)
blush=np.exp(-np.linalg.norm((hp-V((3.17,2.405,.215)))/V((.12,.055,.075)),axis=-1)**2); tint((.86,.52,.47),blush*.32)
tint((.62,.42,.33),s(.16,.03,y)*.25)
ln=.12*body+.16*neck+.05*headw+.26*tail+.055*legs
ln+=.15*s(1.35,.95,y)*body+.16*np.exp(-((x-2.30)/.34)**2-((y-1.55)/.45)**2)*(body+neck)+.12*s(.72,1.3,y)*s(.6,-.25,x)*legs+.10*s(.6,1.1,y)*s(1.9,1.6,x)*(x>1.2)*legs
ck=np.exp(-((hx-2.86)/.15)**2-((hy-2.42)/.16)**2)*s(.14,.27,ha); ln+=.10*ck*headw
fc=(headw>.5)&(hx>2.98); ln=np.where(fc,.020+.030*s(3.24,3.02,hx),ln); ln=np.where((headw>.5)&(hy>2.88),.022,ln)
tuft=np.exp(-np.linalg.norm((hp-V((2.99,2.82,.19)))/V((.06,.05,.05)),axis=-1)**2)
ln*=1-.97*np.clip(rim+inner*.4,0,1); ln=np.where(y<.24,np.minimum(ln,.028),ln); ln*=np.interp(x,[-2.4,-2.1,-.5],[1.2,1.15,.8])*tail+1-tail
nose=V((3.42,2.50,0)); hd=hv-nose; hd/=np.linalg.norm(hd,axis=1,keepdims=True)
fl=body[:,None]*V((-1,-.55,0))+neck[:,None]*V((-.45,-.95,0))+headw[:,None]*hd+tail[:,None]*V((-1,-.35,0))+legs[:,None]*V((-.3,-1,0)); fl+=.12*np.stack([np.sin(y*6+z*5),np.sin(x*5+1),np.sin(x*7+y*4)*1.4],-1)*(1-headw[:,None]); fl-=n*(fl*n).sum(1,keepdims=True); fl/=np.linalg.norm(fl,axis=1,keepdims=True)+1e-6
for _ in range(3): ln=.5*ln+.5*(M@ln)
idx=np.argsort(-W,1)[:,:4]; w4=np.take_along_axis(W,idx,1); w4/=w4.sum(1,keepdims=True); N=len(v); assert N<65536
q16=lambda a,k:np.round(np.clip(a*k,-32767,32767)).astype('<i2'); u8=lambda a:np.round(np.clip(a,0,1)*255).astype('u1'); i8=lambda a:np.round(np.clip(a,-1,1)*127).astype('i1'); pd=lambda a:np.concatenate([a,np.zeros((N,1),a.dtype)],1)
out=struct.pack('<4sIII',b'OZZY',N,len(f)*3,len(BONES))+pd(q16(v,8000)).tobytes()+f.astype('<u2').tobytes(); out+=b'\0'*(-len(out)%4)
out+=pd(i8(n)).tobytes()+np.concatenate([i8(fl),i8(ln[:,None]*2)],1).tobytes()+np.concatenate([u8(np.sqrt(np.clip(col,0,1))),u8(ao[:,None])],1).tobytes()+idx.astype('u1').tobytes()+u8(w4).tobytes()
for nm,pa,a,b in BONES: out+=struct.pack('<4f',float(pa),*a)
open('assets/images/turntable/ozzy.bin','wb').write(out); 
q=np.linspace(3.0,3.5,400); full=lambda:None
import builtins
def front(yy,zz):
    L_=np.stack([q,np.full(400,yy),np.full(400,zz)],-1); d=skull(L_); k=np.nonzero(d<0)[0]; return float(q[k[-1]]) if len(k) else 0
print('eye skin',front(EYE[1],EYE[2])); print('nose',front(2.485,0),front(2.46,0))
print('mouth',json.dumps([[round(front(a,b)+.010,4),a,b] for a,b in((2.462,0),(2.435,0),(2.412,.004),(2.400,.022),(2.396,.045),(2.400,.070),(2.413,.093),(2.433,.110))]))
sys.stderr.write(f'verts {N} tris {len(f)} {len(out)//1024} KB\n')
