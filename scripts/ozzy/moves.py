from cat import *
mix=lambda a,b,t:a+(b-a)*t; sm=lambda t:(lambda t:t*t*(3-2*t))(min(1,max(0,t))); D=.62; ST=1.12; STRIDE=ST/D
def foot(front,q): # x -1/2..1/2, height, heel lift
    if q<D: k=q/D; return .5-k,0,-(.75 if front else .80)*max(0,(k-.68)/.32)**1.5
    k=(q-D)/(1-D); e=2*k*k if k<.5 else 1-(-2*k+2)**2/2
    if front: return mix(-.5,.5,e),.26*np.sin(np.pi*k**.85)**1.1,(mix(-.75,-1.45,sm(k/.45)) if k<.45 else mix(-1.45,.12,sm((k-.45)/.5)))*(mix(1,0,(k-.95)/.05) if k>.95 else 1)
    return mix(-.5,.5,e),.13*np.sin(np.pi*k**.9),mix(-.80,-.85,k/.25) if k<.25 else mix(-.85,.03,sm((k-.25)/.6))
def pose(cyc=0,w=0,sit=0,look=0,tilt=0,roll=0,open=1,happy=0,ear=(0,0),tail=0,tailup=0,wave=0,wag=0,breath=0,hop=0,nod=0,crouch=0,eyes=(0,0),lean=0):
    c=cyc*TAU; S=sm(sit); mid=np.sin(np.pi*S); s1,s2=np.sin(c),np.sin(2*c); W={}; T={} # W: world pitch of the trunk
    root=V(mix(0,-.02,S),mix(w*(.030*np.sin(2*c+.6)-.03)-crouch*.30,-.70,S)+hop,w*.02*np.sin(c+.3)); yaw=w*.10*np.sin(c+.2); ro=w*.07*np.sin(c+.4)
    pel=mix(w*.02*s2,.92,S); spi=mix(.015*w*np.sin(2*c+1.2),.86,S)+.10*mid; che=mix(-w*.02*s2,.60,S)-.05*mid+.012*breath+lean
    R={'pelvis':RY(yaw)@RX(ro)@RZ(pel),'spine':RY(-yaw*.9)@RX(-ro*.6)@RZ(spi-pel),'chest':RY(-yaw*.9)@RX(-ro*.4+w*.04*np.sin(c-1.2))@RZ(che-spi)}
    T['spine']=V(-.05,.02,0)*S; T['chest']=V(-.10,.05,0)*S+V(0,.010,0)*breath
    nk=mix(mix(.06,-.02,w),.16,S)+.04*w*np.sin(2*c-.5)+tilt*.35; hd=mix(mix(-.02,.04,w),-.06,S)-.02*w*np.sin(2*c-.5)+tilt-.10*nod
    R['neck']=RY(-look*.42)@RZ(nk-che-0*look); R['head']=RY(-look*.62)@RX(roll+w*.03*np.sin(c+.4))@RZ(hd-nk)
    for n,z,e in(('earR',1,ear[0]),('earL',-1,ear[1])): R[n]=RY(-z*(-.05+.45*e))@RX(z*(-.10*e))@RZ(.10*e+w*.04*np.sin(2*c-1.4))
    up=[.55,.42,.10,-.30,-.55,-.55]; tall=[.75,1.10,1.20,1.0,.55,.05]; flat=[-1.0,-.80,-.34,-.06,.04,.10]; Wp=R['pelvis']
    for i in range(6): # each piece of the tail: how far it lifts, how far it swings round
        k=i/5; a=mix(mix(up[i],tall[i],tailup),flat[i],S)+w*.03*np.sin(2*c-i*.8)+S*.10*k**2*(1+np.sin(tail*TAU-1)); sw=np.sin(tail*TAU-i*.7); y=mix(sw*(.06+.20*k)*(1+w*.3),.50+.36*i+sw*(.02+.20*k*k),S)
        Wt=RY(y)@RZ(-a); R[f't{i}']=Wp.T@Wt; Wp=Wt
    for z,s in((1,'R'),(-1,'L')):
        for n in('lu','ll'):
            a=(mix(-.10,.66,open) if n=='lu' else mix(-.10,-.74,open)); a=mix(a,.34 if n=='lu' else .32,happy); R[n+s]=lidR(n+s,a)
    M=fk(R,root,T)
    for s,z in(('R',1),('L',-1)):
        for fr in(1,0):
            u,l,p,pa=(('fu','fl','fp','chest') if fr else ('hu','hl','hf','pelvis')); q=(cyc+({(1,1):.75,(1,-1):.25,(0,1):0.,(0,-1):.5}[(fr,z)]))%1; x,y,a=foot(fr,q); x*=ST*w; y*=w; a*=w
            Mp=M[ID[pa]]; A,E_,C=J[ID[u+s]],J[ID[l+s]],J[ID[p+s]]; sl=V(.20*x if fr else .06*x,(w*.035*np.sin(np.pi*q/D) if q<D else 0) if fr else 0,0); S0=Mp[:3,:3]@A+Mp[:3,3]+sl
            toe=V(1.02 if fr else -.70,0,A[2]*(1.0-.25*w)); st=sm((S-(0 if z>0 else .25))/.75); stp=np.sin(np.pi*st)
            if fr: goal=toe+V(mix(x,-.62,st),y+.12*stp,mix(0,-.05*z,st)); ang=a; tw=C-V(1.02,0,C[2])
            else: goal=toe+V(mix(x,.20,st),y+.07*stp+.02*st,mix(0,.10*z,st)); ang=mix(a,1.12,st); tw=C-V(-.70,0,C[2])
            if hop>0: ang=ang-(.5 if fr else .7)*min(1,hop*3); goal=goal+V(0,hop*.9,0)
            if fr and s=='R' and wave>0: goal=goal+wave*V(.95,1.75+.10*np.cos(wag*TAU),.30+.22*np.sin(wag*TAU)); ang=mix(ang,1.9+.25*np.sin(wag*TAU),wave)
            G=goal+RZ(ang)@tw if fr else goal+RZ(ang)@tw
            d=G-S0; v=np.hypot(d[1],d[2]); ab=-np.arctan2(d[2],-d[1]) if d[1]<0 else -np.sign(d[2])*(np.pi-np.arctan2(abs(d[2]),d[1])); vy=-v
            if fr and wave>0 and s=='R' : ab=-np.arctan2(d[2],max(.55,abs(d[1]))); vy=d[1]
            l1=np.hypot(*(E_-A)[:2]); l2=np.hypot(*(C-E_)[:2]); L=np.clip(np.hypot(d[0],vy),abs(l1-l2)+.04,(l1+l2)*.997); b=np.arctan2(vy,d[0]); k=np.arccos(np.clip((l1*l1+L*L-l2*l2)/(2*l1*L),-1,1)); w1=b+(-k if fr else k)
            e=V(np.cos(w1)*l1,np.sin(w1)*l1); w2=np.arctan2(np.sin(b)*L-e[1],np.cos(b)*L-e[0]); a1=np.arctan2(*(E_-A)[1::-1]); a2=np.arctan2(*(C-E_)[1::-1]); Rx=RX(ab)
            Ru=Rx@RZ(w1-a1); Rl=Rx@RZ(w2-a2)
            def put(n,Rw,parent,at): i=ID[n]; m=np.eye(4); m[:3,:3]=Rw; j=J[i]; m[:3,3]=at-Rw@j; M[i]=m
            put(u+s,Ru,None,S0); K=Ru@(E_-A)+S0; put(l+s,Rl,None,K); H=Rl@(C-E_)+K; put(p+s,RZ(ang) if not(fr and wave and s=='R') else Rx@RZ(ang),None,H)
            if not fr: j=J[ID['hp'+s]]; B_=M[ID['hf'+s]][:3,:3]@j+M[ID['hf'+s]][:3,3]; put('hp'+s,RZ(min(0,a)*.35*0+(a if y>.01 else a*.25)*(1-st)-(.7*min(1,hop*3) if hop>0 else 0)),None,B_)
    return M,dict(look=eyes,pupil=mix(.60,.70,wave))
