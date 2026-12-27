// Ozzy the cat: body, coat and bones come from assets/images/turntable/ozzy.bin (made by scripts/ozzy.py); fur, walk and manners are here.
function ozzy(T,buf,small){
  const dv=new DataView(buf),N=dv.getUint32(4,true),I=dv.getUint32(8,true),B=dv.getUint32(12,true);let o=16;
  const take=(C,n)=>{const a=new C(buf,o,n);o+=n*C.BYTES_PER_ELEMENT;return a};
  const p=take(Int16Array,N*4),ix=take(Uint16Array,I);o+=-o&3;const nr=take(Int8Array,N*4),fl=take(Int8Array,N*4),co=take(Uint8Array,N*4),si=take(Uint8Array,N*4),sw=take(Uint8Array,N*4);
  const g=new T.BufferGeometry(),pos=new Float32Array(N*3);for(let i=0;i<N;i++)for(let k=0;k<3;k++)pos[i*3+k]=p[i*4+k]/8000;
  g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(nr,4,true));g.setAttribute('aFlow',new T.BufferAttribute(fl,4,true));g.setAttribute('aCol',new T.BufferAttribute(co,4,true));
  g.setAttribute('skinIndex',new T.BufferAttribute(si,4));g.setAttribute('skinWeight',new T.BufferAttribute(sw,4,true));g.setIndex(new T.BufferAttribute(ix,1));
  const cat=new T.Group(),bones=[],rest=[];for(let i=0;i<B;i++){const b=new T.Bone(),q=o+i*16,pa=dv.getFloat32(q,true);rest.push(new T.Vector3(dv.getFloat32(q+4,true),dv.getFloat32(q+8,true),dv.getFloat32(q+12,true)));b.position.copy(rest[i]);if(pa>=0){b.position.sub(rest[pa]);bones[pa].add(b)}else cat.add(b);bones.push(b)}
  cat.updateMatrixWorld(true);const sk=new T.Skeleton(bones);

  // Fur: thin shells around the body, each showing a slice through every strand
  const S=small?12:22,coat=h=>{const m=new T.MeshStandardMaterial({roughness:.8,metalness:0,envMapIntensity:.8,skinning:true});if(h>0){m.alphaToCoverage=true;m.transparent=true;m.blending=T.CustomBlending;m.blendSrc=T.OneFactor;m.blendDst=T.ZeroFactor;m.blendSrcAlpha=T.ZeroFactor;m.blendDstAlpha=T.OneFactor;m.depthWrite=true}m.customProgramCacheKey=()=>'fur';m.onBeforeCompile=s=>{s.uniforms.uH={value:h};
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aFlow;attribute vec4 aCol;uniform float uH;varying vec3 vRoot;varying vec3 vCoat;varying float vLen;varying float vAo;').replace('#include <shadowmap_vertex>',`#include <shadowmap_vertex>
      #if NUM_DIR_LIGHT_SHADOWS > 0
      vDirectionalShadowCoord[0].z-=.022;
      #endif`).replace('#include <begin_vertex>',`#include <begin_vertex>
      vRoot=position;vCoat=aCol.rgb*aCol.rgb;vAo=aCol.a;vLen=aFlow.w*.5;float tuft=.74+.26*sin(position.x*11.+sin(position.y*9.)*1.9+position.z*8.)*sin(position.y*7.+position.z*13.+1.);
      transformed+=normalize(normal.xyz*(1.05-.72*uH)+aFlow.xyz*(.35+1.05*uH))*vLen*tuft*uH;transformed.y=max(transformed.y,.012);`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
      uniform float uH;varying vec3 vRoot;varying vec3 vCoat;varying float vLen;varying float vAo;
      vec3 h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
      vec2 strand(vec3 q){vec3 c=floor(q),r=h3(c),f=q-c-.5-(r-.5)*.5;return vec2(length(f),r.x);}`).replace('#include <color_fragment>',`
      float tone=1.;if(uH>0.){float k=mix(112.,30.,smoothstep(.03,.17,vLen));vec2 a=strand(vRoot*k),b=strand(vRoot*k*1.41+7.);
        float ra=.60*sqrt(max(0.,1.-uH/(.42+.62*a.y))),rb=.52*sqrt(max(0.,1.-uH/(.34+.62*b.y)));
        float w=max(.03,length(fwidth(vRoot*k))*.6),near=1.-.55*smoothstep(.35,1.2,w),c=max(smoothstep(w,-w,a.x-ra),smoothstep(w*1.4,-w*1.4,b.x-rb));
        c=mix(pow(1.-uH,2.)*.8,c,near);if(c<.04)discard;diffuseColor.a=c;tone=1.+near*(.30*(a.x-ra<b.x-rb?a.y:b.y)-.15);}
      float lum=dot(vCoat,vec3(.33)),deep=smoothstep(.04,.2,vLen);
      vec3 under=mix(vCoat,vCoat*vCoat*vec3(1.,.93,.84),.45);diffuseColor.rgb=mix(under*mix(.86,.62,deep),vCoat*1.04,pow(uH,.75))*tone;
      diffuseColor.rgb*=mix(vec3(.30,.27,.25),vec3(1.),pow(vAo,1.15));diffuseColor.rgb+=(1.-smoothstep(.0,.2,lum))*vec3(.008,.0068,.0066)*uH*vAo;`).replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\nmaterial.specularColor*=.22;')};return m};
  for(let i=0;i<S;i++){const h=i/(S-1),m=new T.SkinnedMesh(g,coat(h));m.bind(sk,new T.Matrix4());m.frustumCulled=false;m.castShadow=i===0||i===(S>>1);m.receiveShadow=true;m.renderOrder=2+i*.001;cat.add(m)}

  // The face. The head was modelled in its own space: hs() takes a point from there to here
  const lin=c=>new T.Color(c).convertSRGBToLinear(),head=bones[4],K=1.86,hs=(x,y,z)=>new T.Vector3((x-2.95)*K+2.62,(y-2.55)*K+2.50,z*K),hp=(x,y,z)=>hs(x,y,z).sub(rest[4]),
    on=(geo,mat,x,y,z,p)=>{const q=new T.Mesh(geo,mat);if(p)q.position.set(x,y,z);else{q.position.copy(hp(x,y,z));q.scale.setScalar(K)}q.renderOrder=3;(p||head).add(q);return q};
  const c=document.createElement('canvas');c.width=c.height=512;{const k=c.getContext('2d');k.fillStyle='#f4efe4';k.fillRect(0,0,512,512);k.translate(256,256);k.scale(.5,1); // half as wide: the picture wraps right round the eyeball
    const r=k.createRadialGradient(0,60,30,0,0,178);r.addColorStop(0,'#e9dc6a');r.addColorStop(.45,'#b9c24a');r.addColorStop(.8,'#7f9a35');r.addColorStop(.93,'#3f5520');r.addColorStop(1,'#1f2a12');k.fillStyle=r;k.beginPath();k.arc(0,0,178,0,7);k.fill();
    for(let i=0;i<150;i++){k.strokeStyle=i%2?'rgba(60,80,20,.20)':'rgba(255,250,170,.20)';k.lineWidth=2+i%3;k.beginPath();const a=i/150*6.283;k.moveTo(Math.cos(a)*100,Math.sin(a)*100);k.lineTo(Math.cos(a+.03)*164,Math.sin(a+.03)*164);k.stroke()}
    k.fillStyle='#060505';k.beginPath();k.ellipse(0,0,104,118,0,0,7);k.fill()}
  const iris=new T.CanvasTexture(c);iris.encoding=T.sRGBEncoding;iris.anisotropy=4;const eyeM=new T.MeshPhysicalMaterial({map:iris,roughness:.22,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:.8}),glint=new T.MeshBasicMaterial({color:'#fff',toneMapped:false,transparent:true,opacity:.95}),lash=new T.MeshStandardMaterial({color:lin('#140f0e'),roughness:.7}),seam=lash.clone(),pale=lin('#d8c8b4'),inky=lin('#140f0e');
  const eyes=[-1,1].map(s=>{const g=new T.Group();g.position.copy(hp(3.134,2.585,s*.126));g.scale.setScalar(K);g.rotation.y=-s*.34;head.add(g);const ball=on(new T.SphereGeometry(.150,48,36),eyeM,0,0,0,g);
    const skin=new T.MeshStandardMaterial({color:lin('#191514'),roughness:.85,side:T.DoubleSide});
    // lids: two halves of a slightly bigger ball, turned over the eye to close it
    const lid=(t0,t1)=>{const h=on(new T.SphereGeometry(.1545,40,20,0,Math.PI*2,t0,t1),skin,0,0,0,g),e=on(new T.TorusGeometry(.1545,.0075,8,56).rotateX(Math.PI/2),seam,0,0,0,h);e.renderOrder=3;return h},up=lid(0,Math.PI/2),low=lid(Math.PI/2,Math.PI/2);
    const g1=on(new T.CircleGeometry(.022,24).rotateY(Math.PI/2),glint,.1535,.048,-s*.004-.030,g),g2=on(new T.CircleGeometry(.010,16).rotateY(Math.PI/2),glint,.1535,-.040,.034,g);for(const q of[g1,g2]){q.position.setLength(.1555);q.lookAt(0,0,0);q.rotation.set(0,0,0);q.renderOrder=4}
    return{ball,up,low,g1,g2,s}});
  const pink=new T.MeshPhysicalMaterial({color:lin('#d9756f'),roughness:.4,clearcoat:.6,clearcoatRoughness:.25});
  { const s=new T.Shape();s.moveTo(-.034,.016);s.quadraticCurveTo(0,.026,.034,.016);s.quadraticCurveTo(.040,.002,.018,-.014);s.quadraticCurveTo(0,-.030,-.018,-.014);s.quadraticCurveTo(-.040,.002,-.034,.016); // a small round nose
    const g=new T.ExtrudeGeometry(s,{depth:.010,bevelEnabled:true,bevelSize:.010,bevelThickness:.014,bevelSegments:6,curveSegments:12});g.rotateY(Math.PI/2);on(g,pink,3.338,2.482,0).rotation.z=.12 }
  { const M=[[3.352,2.462,0],[3.3505,2.435,0],[3.3455,2.412,.004],[3.348,2.400,.022],[3.3505,2.396,.045],[3.3493,2.400,.070],[3.3417,2.413,.093],[3.328,2.435,.112]]; // and a smile
    for(const d of[-1,1]){const cv=new T.CatmullRomCurve3(M.map(p=>hp(p[0],p[1],p[2]*d))),m=new T.Mesh(new T.TubeGeometry(cv,40,.0085,8),lash);m.renderOrder=3;head.add(m)} }
  const wm=new T.MeshBasicMaterial({color:lin('#fbf7ef'),transparent:true,opacity:.85});
  const hair=(a,b,d,r)=>{const cv=new T.QuadraticBezierCurve3(a,b,d),g=new T.TubeGeometry(cv,14,r,5),p=g.attributes.position,q=new T.Vector3();for(let i=0;i<p.count;i++){const t=Math.floor(i/6)/14;cv.getPoint(t,q);for(const x of['X','Y','Z'])p['set'+x](i,q[x.toLowerCase()]+(p['get'+x](i)-q[x.toLowerCase()])*(1-.8*t))}const m=new T.Mesh(g,wm);m.renderOrder=4;head.add(m)};
  for(const s of[-1,1])for(let i=0;i<3;i++){const y=2.452-i*.026,L=.26+.03*(i===1);hair(hp(3.31,y,s*.100),hp(3.31,y+.035-i*.024,s*(.12+L*.55)),hp(3.22,y+.012-i*.050,s*(.11+L)),.0062)}

  // Bones
  const ang=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x),v=new T.Vector3(),inv=new T.Matrix4(),D=.62,ST=1.36,X=x=>x*.80+.36;
  const legs=[[10,1,1],[17,1,-1],[13,0,1],[20,0,-1]].map(([i,front,side])=>{const J=[0,1,2,3].map(k=>rest[i+k]||rest[i+2]),L={i,front,side,a1:ang(J[0],J[1]),a2:ang(J[1],J[2]),l1:Math.hypot(J[1].x-J[0].x,J[1].y-J[0].y),l2:Math.hypot(J[2].x-J[1].x,J[2].y-J[1].y)};
    L.toe=front?new T.Vector2(X(2.20),0):new T.Vector2(X(.12),0);L.off=new T.Vector2(J[2].x-L.toe.x,J[2].y);
    L.phase=front?(side>0?.75:.25):(side>0?0:.5);L.t={x:0,y:0,a:0,z:0};return L}); // hind foot, then the front foot of the same side, a quarter of a step apart
  const pitch=[],turn=(i,z)=>{const pa=bones[i].parent;pitch[i]=z;bones[i].rotation.z=z-(pa.isBone?pitch[bones.indexOf(pa)]:0)}; // z: tilt in the cat's own space
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),cl=(x,a,b)=>Math.max(a,Math.min(b,x));
  function stand(L){ // bend a leg so that its foot lands at L.t: along x, height y, heel lift a, sideways z
    const cs=Math.cos(L.t.a),sn=Math.sin(L.t.a),tx=L.t.x+L.off.x*cs-L.off.y*sn,ty=L.t.y+L.off.x*sn+L.off.y*cs;
    v.setFromMatrixPosition(bones[L.i].matrixWorld).applyMatrix4(inv);const dx=tx-v.x,dy=ty-v.y,d=cl(Math.hypot(dx,dy),Math.abs(L.l1-L.l2)+.05,(L.l1+L.l2)*.995),b=Math.atan2(dy,dx),
      k=Math.acos(cl((L.l1*L.l1+d*d-L.l2*L.l2)/(2*L.l1*d),-1,1)),s=L.front?-1:1,w1=b+s*k,ex=Math.cos(w1)*L.l1,ey=Math.sin(w1)*L.l1,w2=Math.atan2(Math.sin(b)*d-ey,Math.cos(b)*d-ex);
    turn(L.i,wrap(w1-L.a1));turn(L.i+1,wrap(w2-L.a2));turn(L.i+2,L.t.a);if(!L.front)turn(L.i+3,L.t.b);
    bones[L.i].rotation.x=cl(-Math.atan2(L.t.z*L.side,Math.max(.6,v.y-ty)),-.4-.5*(L.front?smooth(act.wave||0):0),.4+.5*(L.front?smooth(act.wave||0):0))}
  const smooth=t=>{t=cl(t,0,1);return t*t*(3-2*t)},mix=(a,b,t)=>a+(b-a)*t,TAU=Math.PI*2;
  // where a foot is at moment q of its step: x −½…½, height, heel lift
  function foot(L,q){
    if(q<D){const k=q/D;return[.5-k,0,-(L.front?.85:.95)*Math.pow(Math.max(0,(k-.70)/.30),1.5)]}
    const k=(q-D)/(1-D),e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2; // quick through the middle
    return L.front?[mix(-.5,.5,e),.30*Math.pow(Math.sin(Math.PI*Math.pow(k,.85)),1.1),k<.45?mix(-.85,-1.55,smooth(k/.45)):mix(-1.55,.16,smooth((k-.45)/.5))*(k>.95?mix(1,0,(k-.95)/.05):1)]
      :[mix(-.5,.5,e),.13*Math.sin(Math.PI*Math.pow(k,.9)),k<.25?mix(-.95,-.9,k/.25):mix(-.9,.05,smooth((k-.25)/.6))]}
  // t: seconds, cyc: steps taken, w: 0 standing … 1 walking, sit: 0…1, look: head turn, tilt: head up/down, ear: twitches
  let act={};
  function pose(t,cyc,w,sit,look,tilt,tailUp,ear,A){
    act=A||{};const roll=act.roll||0,wave=smooth(act.wave||0),bop=act.bop||0,beat=act.beat||0,nod=Math.sin(beat*Math.PI*2);
    const c=cyc*TAU,s1=Math.sin(c),s2=Math.sin(c*2),br=Math.sin(t*1.9);sit=smooth(sit);const mid=Math.sin(Math.PI*sit); // mid: folding down or getting up
    const P=bones[0];P.position.set(rest[0].x+mix(0,.10,sit),mix(rest[0].y+w*(.055*Math.sin(c*2+.6)-.045),.74,sit)+sit*bop*.028*nod,w*.022*Math.sin(c+.3));P.rotation.x=w*.11*Math.sin(c+.4);P.rotation.y=w*.13*Math.sin(c+.2);
    turn(0,mix(w*.018*s2,.66,sit));turn(1,mix(.015*w*Math.sin(c*2+1.2),.70,sit)+.008*br*(1-w)+mid*.04);turn(2,mix(-w*.020*s2,.56,sit)+.012*br*(1-w)-mid*.06);
    bones[1].rotation.y=-w*.12*Math.sin(c+.2);bones[2].rotation.y=-w*.10*Math.sin(c+.7);bones[1].rotation.x=-w*.035*Math.sin(c+.4);bones[2].rotation.x=w*.045*Math.sin(c-1.2)-w*.02*Math.sin(c+.4)+sit*bop*.035*Math.sin(beat*Math.PI);
    // the head floats: the neck takes up the body's movement
    turn(3,mix(mix(.02,-.24,w)+.05*w*Math.sin(c*2-.5),.30,sit)+tilt*.35);turn(4,mix(mix(.03,-.02,w)-.02*w*Math.sin(c*2-.5),.04,sit)+tilt-bop*.085*nod);
    bones[3].rotation.y=-look*.45+w*.05*Math.sin(c+.5);bones[4].rotation.y=-look*.62+w*.02*Math.sin(c+.7);bones[4].rotation.x=look*.08*(1-w)+.02*Math.sin(t*.6)*(1-w)+roll+w*.05*Math.sin(c+.4)+bop*.07*Math.sin(beat*Math.PI);
    for(const[i,s,e]of[[24,1,ear[0]],[25,-1,ear[1]]]){bones[i].rotation.y=s*(-.05-.55*e);bones[i].rotation.x=s*(.02+.20*e+w*.05*Math.sin(c*2-1.2)+bop*.05*Math.sin(beat*Math.PI*2-1.1));bones[i].rotation.z=w*.07*Math.sin(c*2-1.4)-bop*.08*Math.sin(beat*Math.PI*2-1.2)}
    // tail: a slow wave that runs to the tip; it hangs back and lifts at the end when he walks, and curls round him when he sits
    for(let i=0;i<5;i++){const k=i/4,f=sit>.5?.75:1.25,sw=Math.sin(t*f*2-i*.75),tip=Math.pow(k,1.6);turn(5+i,mix(mix([.50,.42,.14,-.28,-.62][i],[-.75,-1.18,-1.36,-1.22,-.70][i],tailUp)+w*.03*Math.sin(c*2-i*.8),[.58,.22,.06,.02,-.03][i]-.10*tip*Math.max(0,Math.sin(t*.9))*(i>3?1:0),sit));
      bones[5+i].rotation.y=mix(sw*(.08+.12*k)+w*.10*Math.sin(c-i*.6),sw*(.03+.16*tip),sit)+sit*api.side*(.62+.10*i)}
    for(const L of legs){const q=((cyc+L.phase)%1+1)%1,F=foot(L,q);L.F=F; // shoulder blades and hips slide with the leg; the loaded shoulder rises
      const b=bones[L.i],r=rest[L.i],pr=rest[bones.indexOf(b.parent)];b.position.set(r.x-pr.x+w*F[0]*(L.front?.30:.10),r.y-pr.y+(L.front?w*(q<D?.055*Math.sin(Math.PI*q/D):-.03):0)-(L.front?sit*.04:0),r.z-pr.z);b.rotation.set(0,0,0)}
    cat.updateMatrixWorld(true);inv.copy(cat.matrixWorld).invert();
    for(const L of legs){const[x,y,a]=L.F,lift=L.front?0:.22*Math.max(0,Math.sin(Math.PI*cl((sit-(L.side>0?0:.25))/.75,0,1)));
      L.t.x=mix(L.toe.x+(x*ST+(L.front?.0:.04))*w,L.front?X(2.10):X(1.36),sit);L.t.y=y*w*(1-sit)+lift*.35*mid+(L.front?0:.055*sit);L.t.a=mix(a*w,L.front?0:1.02,sit);L.t.b=L.front?0:mix((y>.01?a*.75:Math.max(a,-.0))*w,0,sit);L.t.z=mix(w*-.10,L.front?-.06:.05,sit);
      if(L.front&&L.side===api.side&&wave>0){const f=Math.sin(t*9.5)*wave;L.t.x=mix(L.t.x,X(2.10)+1.0,wave);L.t.y=mix(L.t.y,2.0+.14*f,wave);L.t.a=mix(L.t.a,1.9+.35*f,wave);L.t.z=mix(L.t.z,.55+.28*f,wave)} // hello
      if(!L.front)bones[L.i+3].scale.set(1,1+.7*sit,1+.45*sit); // sitting, the long hind foot lies flat
      stand(L)}
  }
  // shut 0…1 closes the eyes; happy 0…1 pushes the lower lids up into a smile; turn: the eyes lead the head
  const lids=(shut,happy,turn)=>{seam.color.lerpColors(inky,pale,cl(Math.max(shut||0,happy||0)*2-1,0,1)); // a pale line, or closed eyes would vanish in the black fur
    eyes.forEach(e=>{shut=cl(shut,0,1);happy=cl(happy||0,0,1);e.up.rotation.z=mix(mix(1.02,.60,happy),-.36,shut*(1-happy));e.low.rotation.z=mix(mix(-1.05,.58,happy),-.34,shut*(1-happy));e.ball.rotation.set(0,(turn||0)*-.16+e.s*.20,0);const v=shut<.35&&happy<.45;e.g1.visible=v;e.g2.visible=shut<.2&&happy<.3})};lids(0,0,0);
  const api={cat,pose,lids,head,side:1, // side: which way the tail curls when he sits, 1 or -1
    stride:1.36/.62};return api;
}
window.ozzy=ozzy;
