// Homepage turntable: pick a record, it plays, its section opens. Markup in _layouts/default.html, words in index.html.
{
// ---------- The records, in crate order. id matches data-sec in index.html; path is where the section's pages live; song is its file in assets/audio. ----------
const R=[
 {id:'about',title:'About me',side:'The title track',song:'house-party',vinyl:'#2F5D78',lab:'#F4F2ED',ink:'#1D1C1A'},
 {id:'writing',title:'Writing',side:'Side A',song:'post-punk',vinyl:'#17171a',lab:'#EFE8DA',ink:'#1D1C1A',path:/^\/writing\//},
 {id:'music',title:'Music Reviews',side:'Play it loud',song:'heavy-metal',vinyl:'#8E1B10',lab:'#17130F',ink:'#F4E9DA',path:/^\/music-reviews\//},
 {id:'photo',title:'Photography',side:'Shot on film',song:'house',vinyl:'#C9791A',lab:'#F4F2ED',ink:'#1D1C1A',path:/^\/photography\//},
 {id:'projects',title:'Side projects',side:'The B-sides',song:'folk',vinyl:'#1C55A8',lab:'#F3C63B',ink:'#1D1C1A',path:/^\/(projects|newsletter)\//},
 {id:'work',title:'Work',side:'Private pressing',song:'indie-rock',vinyl:'#8b8983',lab:'#A2321F',ink:'#F4F2ED',path:/^\/work\//,direct:'/work/'} // direct: skips the side panel
];
const $=i=>document.getElementById('tt-'+i), root=document.documentElement, menu=$('change');
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const HOME=document.body.dataset.homeTitle,NAME=document.body.dataset.site;

// ---------- Pages of the site, fetched once and shown full screen ----------
const pages={};
const getDoc=url=>fetch(url).then(r=>{if(!r.ok)throw new Error(r.status);return r.text()}).then(h=>new DOMParser().parseFromString(h,'text/html'));
const h1=(el,t)=>(el.querySelector('h1')||{textContent:t}).textContent.trim();
function getPage(url){ return pages[url]||(pages[url]=getDoc(url).then(d=>{
  const m=d.querySelector('#tt-body>.page');if(!m)throw new Error('not a site page');
  return{title:d.title,name:h1(m,d.title),html:m.innerHTML}}).catch(e=>{delete pages[url];throw e})); }
// The records' sections are written into the homepage; any other page borrows them from there.
let sections=null;
function getSections(){ return $('sections')?Promise.resolve():sections||(sections=getDoc('/').then(d=>{const x=d.getElementById('tt-sections');if(!x)throw new Error('no sections');document.body.append(document.adoptNode(x))}).catch(e=>{sections=null;throw e})); }
// The 3D scene: built at once on the homepage, on the way to the crate anywhere else.
let S=null,flat=false,three=null;
const loadThree=()=>window.THREE?Promise.resolve():three||(three=new Promise((ok,no)=>{const x=document.createElement('script');x.src='/assets/js/three.min.js';x.onload=ok;x.onerror=()=>{three=null;no(new Error('three.js'))};document.head.append(x)}));
async function scene(){
  if(S||flat)return;
  try{await loadThree();S=build();if(cur>=0){S.swap(cur);S.sleep(covered())}}
  catch(e){console.error(e);S=null;flat=true;$('gl').style.display='none';root.classList.add('flat')} // no WebGL: plain list of links
}
function show(r,page){
  const b=$('body');b.innerHTML=`<div class="${page?'page':'sec'}">${page?page.html:document.querySelector(`#tt-sections>section[data-sec=${r.id}]`).innerHTML}</div>`;
  if(page)b.querySelectorAll('script').forEach(o=>{const n=document.createElement('script');for(const a of o.attributes)n.setAttribute(a.name,a.value);n.textContent=o.textContent;o.replaceWith(n)});
  const t=b.querySelector(page?'h1':'h2')||b.firstChild;t.id='ttl';t.tabIndex=-1;t.style.outline='none';return t;
}

// ---------- Sound: the record player's own noises, and a band heard through the wall: a different one for each record. ----------
// The tunes are original, written for this site (scripts/music/), and the noises are made here, so nothing needs a licence or a credit.
// On by default, but browsers allow sound only after a click: picking a record starts it. The button's choice is remembered.
const MUSIC=.34,NOISES=.9; // volumes
const sound=(()=>{
  let on=true,auto=true,cx=null,out,fx,room,crackle,file=null,cued=-1,src=null,flicked=0,playing=-1,turn=0,sleep=0;
  try{auto=localStorage.getItem('sound')!=='off'}catch(e){}
  const btn=$('sound'),show=()=>{btn.classList.toggle('off',!on);btn.setAttribute('aria-label',on?'Turn sound off':'Turn sound on');btn.title=on?'Sound on':'Sound off'};
  const noise=(s,f)=>{const n=cx.sampleRate*s|0,b=cx.createBuffer(1,n,cx.sampleRate),d=b.getChannelData(0);f(d,n);return b};
  function open(){
    const C=window.AudioContext||window.webkitAudioContext;if(!C)return;cx=new C();
    const g=(v,to)=>{const n=cx.createGain();n.gain.value=v;n.connect(to);return n};
    out=g(1,cx.destination);fx=g(NOISES,out);room=g(0,out);crackle=g(0,out);
    // surface noise: a faint hiss with ticks at random, looped
    const b=noise(7.3,(d,n)=>{let h=0;for(let i=0;i<n;i++){h+=.25*((Math.random()*2-1)-h);d[i]=h*.02}
      for(let k=0;k<60;k++){const p=Math.random()*(n-400)|0,a=.05+.5*Math.pow(Math.random(),5),w=8+Math.random()*40;for(let i=0;i<w*5;i++)d[p+i]+=a*(Math.random()*2-1)*Math.exp(-i/w)}});
    const s=cx.createBufferSource();s.buffer=b;s.loop=true;const f=cx.createBiquadFilter();f.type='bandpass';f.frequency.value=2200;f.Q.value=.4;s.connect(f);f.connect(crackle);s.start();
  }
  const cue=i=>{ // load a record's song; only the latest is kept in memory
    if(cued===i&&file)return;cued=i;file=fetch('/assets/audio/'+R[i].song+'.mp3').then(r=>{if(!r.ok)throw new Error(r.status);return r.arrayBuffer()}).then(a=>new Promise((ok,no)=>cx.decodeAudioData(a,ok,no))).catch(e=>{console.error('music',e);if(cued===i)cued=-1;return null});
  };
  const ramp=(g,v,s,at)=>{const t=at||cx.currentTime;g.gain.cancelScheduledValues(t);g.gain.setTargetAtTime(v,t,s/3)};
  // one filtered burst of noise: frequency from → to, volume, length, attack
  const burst=(at,o)=>{const t=cx.currentTime+at,s=cx.createBufferSource(),f=cx.createBiquadFilter(),g=cx.createGain();
    s.buffer=noise(o.len,(d,n)=>{for(let i=0;i<n;i++)d[i]=Math.random()*2-1});f.type=o.type||'bandpass';f.Q.value=o.q||.8;f.frequency.setValueAtTime(o.from,t);f.frequency.exponentialRampToValueAtTime(o.to||o.from,t+o.len);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(o.vol,t+(o.att||.003));g.gain.exponentialRampToValueAtTime(.0005,t+o.len);s.connect(f);f.connect(g);g.connect(fx);s.start(t)};
  const thump=(at,a,b,vol,len)=>{const t=cx.currentTime+at,s=cx.createOscillator(),g=cx.createGain();s.frequency.setValueAtTime(a,t);s.frequency.exponentialRampToValueAtTime(b,t+len);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.004);g.gain.exponentialRampToValueAtTime(.0005,t+len);s.connect(g);g.connect(fx);s.start(t);s.stop(t+len)};
  const live=()=>on&&cx;
  const stop=()=>{turn++;if(!cx)return;ramp(room,0,.09);ramp(crackle,0,.06);if(src){try{src.stop(cx.currentTime+.4)}catch(e){}src=null}};
  const start=(i,at)=>{const my=++turn;cue(i);ramp(crackle,.5,.12,cx.currentTime+at);
    file.then(b=>{if(!b||my!==turn||!on)return;const t=cx.currentTime+.45;if(src)try{src.stop()}catch(e){}src=cx.createBufferSource();src.buffer=b;src.loop=true;src.connect(room);src.start(t);ramp(room,MUSIC,2.2,t)})};
  const A={
    wake(i){if(auto&&!on){on=true;show()}if(!on)return;if(!cx)open();if(cx&&cx.state!=='running'){clearTimeout(sleep);cx.resume().catch(()=>{})}if(cx&&i>=0)cue(i)}, // must run inside a click
    flick(i){ // sifting through the crate: a fingertip on a cardboard edge, a little different for each record
      const now=performance.now();if(!live()||cx.state!=='running'||now-flicked<45)return;flicked=now;const k=1+(i-2.5)*.05+Math.random()*.08;
      burst(.01,{from:2300*k,to:1100*k,q:.9,len:.055,att:.006,vol:.13});burst(.038,{from:3600*k,to:2400*k,q:1.2,len:.03,vol:.05});thump(.014,210*k,130*k,.05,.045)},
    lift(){playing=-1;if(live()){burst(0,{from:1500,len:.05,vol:.35});thump(0,150,70,.25,.09)}stop()},       // needle up
    sleeve(at){if(live())burst(at||0,{from:1800,to:4200,q:.7,len:.42,att:.16,vol:.2})},                          // record out of, or into, its cover
    platter(at){if(live()){thump(at||0,105,48,.7,.17);burst(at||0,{type:'lowpass',from:900,to:200,len:.12,vol:.4})}}, // record lands
    motor(at){if(live()){burst(at||0,{from:2600,len:.025,vol:.4,q:2});thump(at||0,190,120,.2,.05)}},           // switch
    drop(i,at){playing=i;at=at||0;if(!live())return;thump(at,120,45,.55,.2);burst(at,{type:'lowpass',from:3000,to:500,len:.16,vol:.4});burst(at+.09,{from:2400,len:.05,vol:.22});start(i,at)}, // needle down
    quick(i){this.lift();this.sleeve(.12);this.platter(.5);this.drop(i,.8)}                                      // a change the visitor doesn't see
  };
  btn.onclick=()=>{on=!on;auto=on;try{localStorage.setItem('sound',on?'on':'off')}catch(e){}show();clearTimeout(sleep);
    if(on){A.wake();if(cx){ramp(out,1,.1);A.motor();if(playing>=0)A.drop(playing,.15)}}
    else if(cx){ramp(out,0,.25);stop();sleep=setTimeout(()=>cx.suspend(),500)}};
  // browsers keep a page silent until its first click or key press, wherever that is
  for(const e of['pointerup','keydown'])document.addEventListener(e,x=>{if(on&&!cx&&!btn.contains(x.target))A.wake()});
  document.addEventListener('visibilitychange',()=>{if(!cx||!on)return;if(document.hidden)cx.suspend();else cx.resume().catch(()=>{})});
  A.init=(i,deep)=>{playing=i;on=auto&&!deep;show()}; // on a page opened directly nothing can play yet, so the button says off
  return A;
})();

// ---------- Reading: a section opens in the side panel (/#writing), a page opens full screen at its own address. ----------
let cur=-1,art='',page=null,popped=false,busy=false,want='',last=null,pt=null;
const scrolls={};
const parse=w=>{ // '' = home, '#writing' = section, '/writing/…' = page
  if(w[0]==='/'){const i=R.findIndex(r=>r.path&&r.path.test(w.split('?')[0]+'/'));return{i:i<0?Math.max(cur,0):i,n:w}}
  return{i:R.findIndex(r=>'#'+r.id===w),n:''}};
// /writing/, /work/ and the like lead back to the crate; pages inside a section lead back to its panel
const top=()=>!art||R[cur].direct||/^\/[a-z-]+\/?$/.test(art)&&!art.startsWith('/newsletter');
const covered=()=>cur>=0&&!!art;
const wait=ms=>new Promise(ok=>setTimeout(ok,calm?0:ms));
const wash=$('wash');let washAnim=null;
async function washTo(from,to,ms){ if(calm||!wash.animate)return; const a=wash.animate([from,to],{duration:ms,easing:'cubic-bezier(.6,0,.2,1)',fill:'forwards'});await a.finished.catch(()=>{});if(washAnim)washAnim.cancel();washAnim=a; }
const circ=(p,q)=>({clipPath:`circle(${q} at ${p[0]}px ${p[1]}px)`,opacity:1});
const mid=()=>[innerWidth/2,innerHeight/2];
async function cover(c,p){ wash.style.background=c;wash.style.display='block';await washTo(circ(p,'0px'),circ(p,'150vmax'),520); }
async function clear(){ await washTo({opacity:1},{opacity:0},300);wash.style.display='none';if(washAnim){washAnim.cancel();washAnim=null} }

const keyOf=()=>art||(cur>=0?R[cur].id:'');
function chrome(){ // everything around the page itself
  const c=covered(),r=R[cur];
  root.classList.toggle('open',cur>=0);root.classList.toggle('full',c);if(S)S.sleep(c);
  if(cur<0)return;
  $('bar').classList.toggle('deep',c);$('back').textContent=top()?'← Back to the crate':'← '+r.title;
  menu.style.cssText=`--v:${r.vinyl};--l:${r.lab}`;
  menu.querySelectorAll('[data-sec]').forEach(a=>a.dataset.sec===r.id?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current'));
}
function draw(){ // put the current state on the page
  document.title=art?page.title:cur<0?HOME:R[cur].title+' | '+NAME;
  const t=cur<0?null:show(R[cur],art&&page);chrome();
  if(t){$('body').scrollTop=art&&!popped?0:scrolls[keyOf()]||0;t.focus({preventScroll:true})}
}
async function step(t){
  if(cur>=0)scrolls[keyOf()]=$('body').scrollTop;
  const was=covered(),old=cur;
  if(t.n)page=await getPage(t.n);else if(t.i>=0)await getSections();
  if(cur<0){
    if(S&&!calm){await S.load(t.i,sound);S.view(true)}else{if(S){S.load(t.i);S.view(true)}sound.quick(t.i)}
    if(t.n)await cover(R[t.i].vinyl,S?S.center():mid());
    cur=t.i;art=t.n;draw();
    if(t.n)await clear();
  }else if(t.i<0){
    if(was){ wash.style.background=R[old].vinyl;wash.style.display='block';await washTo({opacity:0,clipPath:'none'},{opacity:1,clipPath:'none'},180); }
    if(was){await scene();if(S)S.sleep(false)}
    root.classList.remove('open','full');
    if(was){ await wait(90);const p=S?S.center():mid();await washTo(circ(p,'150vmax'),circ(p,'0px'),480);wash.style.display='none';if(washAnim){washAnim.cancel();washAnim=null} }
    if(S&&!calm){S.view(false);await S.eject(old,sound)}else{sound.lift();if(S){S.view(false);await S.eject(old)}}
    cur=-1;art='';document.title=HOME;if(S)S.sleep(false);const f=last||document.querySelectorAll('#tt-bins a')[old];f.focus({preventScroll:true});
  }else if(t.i!==cur){
    if(was){ sound.quick(t.i);await cover(R[t.i].vinyl,pt||mid());if(!t.n)await scene();if(S)S.swap(t.i);cur=t.i;art=t.n;draw();await clear(); }
    else{ root.classList.remove('open');if(S){S.view(false);const x=calm?null:sound;if(!x)sound.quick(t.i);await S.eject(old,x);await S.load(t.i,x);S.view(true)}else sound.quick(t.i);cur=t.i;art=t.n;draw(); }
  }else{
    const b=$('body');b.style.opacity=0;await wait(140);if(!t.n)await scene();art=t.n;draw();b.style.opacity='';
  }
}
async function run(){
  if(busy)return;busy=true;
  for(;;){const t=parse(want);if(t.i===cur&&(t.i<0||t.n===art))break;
    try{await step(t)}catch(e){console.error(e);if(t.n){location.assign(t.n);return}cur=t.i;art='';wash.style.display='none';draw()}}
  busy=false;
}
const here=()=>location.pathname==='/'?(location.hash==='#work'?'/work/':location.hash):location.pathname+location.search;
function nav(w,src){ popped=false;if(src)last=src;want=w;if(here()!==w){history.pushState(null,'',w[0]==='/'?w:'/'+w);if(window.posthog&&posthog.capture)posthog.capture('$pageview')}run(); }
addEventListener('popstate',()=>{popped=true;want=here();run()});
const play=(i,src)=>{sound.wake(i);nav(R[i].direct||'#'+R[i].id,src)},back=()=>nav(cur>=0&&!top()?'#'+R[cur].id:''),crate=()=>nav('');

// the Change record menu closes on a choice, a click elsewhere, or Escape
document.addEventListener('click',e=>{if(menu.open&&(!menu.contains(e.target)||e.target.closest('a')))menu.open=false});
document.addEventListener('click',e=>{
  pt=e.clientX||e.clientY?[e.clientX,e.clientY]:null;
  const a=e.target.closest('a[href]');if(!a||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  if(a===$('back')){e.preventDefault();back();return}
  if(a.dataset.sec){e.preventDefault();play(R.findIndex(r=>r.id===a.dataset.sec),a.closest('#tt-bins')?a:null);return}
  const h=a.getAttribute('href');
  if(h[0]==='#'){const x=document.getElementById(h.slice(1));if(x){e.preventDefault();x.scrollIntoView()}return}
  const u=new URL(a.href);if(u.origin!==location.origin||a.target||a.hasAttribute('download')||u.hash)return;
  if(u.pathname==='/'){e.preventDefault();crate();return}
  if(R.some(r=>r.path&&r.path.test(u.pathname+'/'))){e.preventDefault();nav(u.pathname+u.search)}
});
$('next').onclick=()=>play((cur+1)%R.length);
addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.open){menu.open=false;menu.firstElementChild.focus();return}if(e.key==='Escape'&&cur>=0&&!document.querySelector('.lightbox.is-open'))back()},true);

// ---------- Start: at the crate, or on the page the visitor came for ----------
(async()=>{
  want=here();const p=$('body').querySelector('.page');
  if(p){
    const t=parse(want);cur=t.i;art=t.n;page={title:document.title,name:h1(p,document.title)};chrome();
    sound.init(cur,true);
    if(document.activeElement===document.body&&!location.hash)$('body').focus({preventScroll:true}); // so the arrow keys scroll it
    addEventListener('load',()=>setTimeout(()=>{getSections().catch(()=>{});for(const h of['/assets/js/three.min.js']){const l=document.createElement('link');l.rel='prefetch';l.as='script';l.href=h;document.head.append(l)}},1500));
  }else{sound.init(-1,!!want);await scene()}
  run();
})();

// ---------- The 3D scene ----------
function build(){
  const T=THREE,cv=$('gl'),ren=new T.WebGLRenderer({canvas:cv,antialias:true,alpha:true});
  ren.setPixelRatio(Math.min(devicePixelRatio||1,2)); ren.outputEncoding=T.sRGBEncoding; ren.shadowMap.enabled=true; ren.shadowMap.type=T.PCFSoftShadowMap;
  const sc=new T.Scene(),cam=new T.PerspectiveCamera(30,1,.1,100);
  // Studio reflections
  { const e=new T.Scene();e.background=new T.Color('#5a5048');
    const box=(x,y,z,w,h,d,c)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color:c}));m.position.set(x,y,z);e.add(m)};
    box(0,9,0,9,.2,5,'#ffffff');box(-9,4,2,.2,6,6,'#fff0d8');box(9,3,-4,.2,4,5,'#cfdcf0');box(0,-5,0,30,.2,30,'#8a7560');
    sc.environment=new T.PMREMGenerator(ren).fromScene(e,.03).texture; }
  sc.add(new T.HemisphereLight('#fff8ec','#b09a80',.22));
  const sun=new T.DirectionalLight('#fff4e2',.78);sun.position.set(-4,9,5);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.radius=5;sun.shadow.bias=-.0006;sun.shadow.normalBias=.02;
  Object.assign(sun.shadow.camera,{left:-10,right:10,top:10,bottom:-10,far:30});sc.add(sun);
  const floor=new T.Mesh(new T.PlaneGeometry(60,60),new T.ShadowMaterial({opacity:.17}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;sc.add(floor);

  const mat=(c,rough,metal,x)=>new T.MeshStandardMaterial(Object.assign({color:new T.Color(c).convertSRGBToLinear(),roughness:rough,metalness:metal,envMapIntensity:.6},x));
  const put=(g,m,p,x,y,z)=>{const o=new T.Mesh(g,m);o.position.set(x||0,y||0,z||0);o.castShadow=o.receiveShadow=true;p.add(o);return o};
  const cyl=(a,b,h,n)=>new T.CylinderGeometry(a,b,h,n||64);
  const texs=[],tex=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.anisotropy=8;const go=()=>{const g=c.getContext('2d');g.clearRect(0,0,w,h);draw(g,w,h);t.needsUpdate=true};go();texs.push(go);return t};
  const rounded=(w,d,h,r)=>{const s=new T.Shape(),a=w/2,b=d/2;s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);s.lineTo(a,b-r);s.quadraticCurveTo(a,b,a-r,b);s.lineTo(-a+r,b);s.quadraticCurveTo(-a,b,-a,b-r);s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b);
    const g=new T.ExtrudeGeometry(s,{depth:h-.08,bevelEnabled:true,bevelSize:.04,bevelThickness:.04,bevelSegments:4,curveSegments:10});g.rotateX(-Math.PI/2);g.translate(0,.04,0);return g};
  const wood=(base,line,rep)=>{const t=tex(512,512,(g,w,h)=>{g.fillStyle=base;g.fillRect(0,0,w,h);let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
    for(let i=0;i<150;i++){const y=rnd()*h,a=2+rnd()*7,f=rnd()*6;g.strokeStyle=line;g.globalAlpha=.05+rnd()*.2;g.lineWidth=.6+rnd()*2.4;g.beginPath();for(let x=0;x<=w;x+=16)g.lineTo(x,y+Math.sin(x/w*Math.PI*2+f)*a);g.stroke()}g.globalAlpha=1});t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rep,rep);return t};

  // Turntable
  const deck=new T.Group();sc.add(deck);
  put(rounded(5,4,.62,.22),mat('#fff',.45,0,{map:wood('#7a4726','#2c1406',.25)}),deck,0,.14,0);
  put(rounded(4.76,3.76,.09,.16),mat('#2b2925',.5,.2),deck,0,.72,0);
  for(const x of[-2,2])for(const z of[-1.5,1.5])put(cyl(.26,.22,.16,32),mat('#141414',.7,.1),deck,x,.08,z);
  const PX=-.65,TOP=1.0,steel=mat('#d9d6d0',.22,1),dark=mat('#1b1b1c',.5,.4);
  put(cyl(1.66,1.7,.17,96),steel,deck,PX,.89,0);
  const spin=new T.Group();spin.position.set(PX,TOP,0);deck.add(spin);
  { // strobe dots on the platter rim
    const g=new T.SphereGeometry(.018,6,6),m=new T.InstancedMesh(g,dark,90),o=new T.Object3D();for(let i=0;i<90;i++){const a=i/90*Math.PI*2;o.position.set(Math.cos(a)*1.685,-.1,Math.sin(a)*1.685);o.updateMatrix();m.setMatrixAt(i,o.matrix)}spin.add(m);
    const slip=tex(512,512,(g,w)=>{g.fillStyle='#24211E';g.fillRect(0,0,w,w);g.strokeStyle='rgba(244,242,237,.7)';g.lineWidth=5;g.beginPath();g.arc(256,256,222,0,7);g.stroke();g.fillStyle='#F4F2ED';g.textAlign='center';g.textBaseline='middle';g.font='500 250px Newsreader, Georgia, serif';g.fillText('v.',262,212)});
    put(cyl(1.55,1.55,.03,96).rotateY(Math.PI/2),[dark,mat('#fff',.95,0,{map:slip}),dark],spin,0,.0,0); }
  put(cyl(.035,.035,.22,16),steel,spin,0,.1,0);
  // Tonearm. Pivot and lengths are set so the needle lands in the grooves.
  const PVX=1.75,PVZ=-1.2;put(cyl(.42,.46,.1,48),mat('#2f2d29',.35,.6),deck,PVX,.86,PVZ);put(cyl(.2,.22,.36,40),steel,deck,PVX,1.05,PVZ);
  const arm=new T.Group();arm.position.set(PVX,1.27,PVZ);arm.rotation.order='YXZ';deck.add(arm);
  { const c=new T.CatmullRomCurve3([[0,0,-.1],[0,0,.7],[.07,0,1.35],[.05,0,1.9],[0,-.02,2.2]].map(p=>new T.Vector3(...p)));
    put(new T.TubeGeometry(c,50,.036,12),steel,arm);
    const w=put(cyl(.15,.15,.32,36),mat('#33312d',.35,.7),arm,0,0,-.38);w.rotation.x=Math.PI/2;
    put(new T.SphereGeometry(.11,24,18),steel,arm);
    put(new T.BoxGeometry(.17,.05,.42),mat('#1b1b1c',.4,.3),arm,0,-.03,2.36);put(new T.BoxGeometry(.12,.1,.2),mat('#A2321F',.45,.1),arm,0,-.1,2.42);
    const n=put(cyl(.014,.004,.08,8),steel,arm,0,-.18,2.5); }
  const REST=0,IN=-.585,OUT=-.80,UP=-.07;arm.rotation.set(UP,REST,0);
  put(cyl(.04,.05,.34,16),dark,deck,PVX,.98,.35);
  // Start button, light, pitch slider
  put(cyl(.23,.23,.07,40),steel,deck,-2.02,.84,1.52);const led=new T.MeshStandardMaterial({color:'#4a130b',emissive:'#ff4a22',emissiveIntensity:0});put(new T.SphereGeometry(.045,16,12),led,deck,-1.62,.83,1.62);
  put(new T.BoxGeometry(.05,.02,1),dark,deck,2.17,.82,.95);const pitch=put(new T.BoxGeometry(.2,.09,.11),steel,deck,2.17,.86,.95);

  // Record covers and labels
  const photo=new Image(),me=new Image();
  const cover=(r,i)=>tex(768,768,(g,w)=>{
    const F=(t,x,y,s,c,al,it)=>{g.fillStyle=c;g.textAlign=al||'left';g.textBaseline='alphabetic';g.font=`${it?'italic ':''}500 ${s}px Newsreader, Georgia, serif`;g.fillText(t,x,y)};
    if(r.id==='about'){g.fillStyle='#4d6473';g.fillRect(0,0,w,w);if(me.complete&&me.naturalWidth)g.drawImage(me,0,0,w,w);F('About me',38,70,68,'#FBF9F4')}
    if(r.id==='writing'){g.fillStyle='#F1EADB';g.fillRect(0,0,w,w);F('Writing',38,70,68,'#1D1C1A');g.fillStyle='#A2321F';g.beginPath();g.arc(384,470,215,0,7);g.fill();F('“',384,770,620,'#F1EADB','center')}
    if(r.id==='music'){g.fillStyle='#17110E';g.fillRect(0,0,w,w);g.save();g.translate(384,460);g.fillStyle='#D8351B';g.beginPath();for(let k=0;k<56;k++){const a=k/56*Math.PI*2,q=k%2?120:(230+((k*37)%90));g.lineTo(Math.cos(a)*q,Math.sin(a)*q)}g.fill();g.fillStyle='#17110E';g.beginPath();g.arc(0,0,84,0,7);g.fill();g.restore();F('Music Reviews',38,70,68,'#F4E9DA')}
    if(r.id==='photo'){g.fillStyle='#F4F2ED';g.fillRect(0,0,w,w);if(photo.complete&&photo.naturalWidth)g.drawImage(photo,36,140,696,592);F('Photography',38,70,68,'#1D1C1A')}
    if(r.id==='projects'){g.fillStyle='#F3C63B';g.fillRect(0,0,w,w);const c=['#1C55A8','#D8452B','#1D1C1A','#FBF7EC'];for(let y=0;y<3;y++)for(let x=0;x<4;x++){const k=(x*3+y*5)%4,X=40+x*172,Y=160+y*186;g.fillStyle=c[k];g.beginPath();if((x+y)%3===0)g.arc(X+80,Y+80,80,0,7);else if((x+y)%3===1)g.rect(X,Y,160,160);else{g.moveTo(X,Y+160);g.lineTo(X+80,Y);g.lineTo(X+160,Y+160)}g.fill()}F('Side projects',38,70,68,'#1D1C1A')}
    if(r.id==='work'){g.fillStyle='#A2321F';g.fillRect(0,0,w,w);F('Work',38,70,68,'#F4F2ED');g.fillStyle='#F4F2ED';g.beginPath();g.arc(384,410,96,0,7);g.fill();g.beginPath();g.moveTo(340,450);g.lineTo(428,450);g.lineTo(468,660);g.lineTo(300,660);g.fill()}
    g.strokeStyle='rgba(0,0,0,.14)';g.lineWidth=4;g.strokeRect(2,2,w-4,w-4)});
  const disc=r=>tex(1024,1024,(g,w)=>{const c=512;g.fillStyle=r.vinyl;g.fillRect(0,0,w,w);
    for(let q=190;q<500;q+=2.5){const gap=[262,338,412].some(b=>Math.abs(q-b)<4);g.strokeStyle=gap?'rgba(255,255,255,.16)':((q*7|0)%3?'rgba(0,0,0,.30)':'rgba(255,255,255,.06)');g.lineWidth=1.3;g.beginPath();g.arc(c,c,q,0,7);g.stroke()}
    g.fillStyle=r.lab;g.beginPath();g.arc(c,c,172,0,7);g.fill();g.strokeStyle=r.ink;g.globalAlpha=.5;g.lineWidth=2;g.beginPath();g.arc(c,c,158,0,7);g.stroke();g.globalAlpha=1;
    g.fillStyle=r.ink;g.textAlign='center';g.font='500 '+(r.title.length>9?44:58)+'px Newsreader, Georgia, serif';g.fillText(r.title,c,c-46);g.font='500 24px "Hanken Grotesk", sans-serif';g.fillText(r.side,c,c+62);g.fillText('33⅓ rpm',c,c+96)});
  const sheen=tex(512,512,(g,w)=>{if(!g.createConicGradient)return;const k=g.createConicGradient(.6,256,256);[[0,0],[.06,.0],[.11,.42],[.16,0],[.52,0],[.6,.34],[.68,0],[1,0]].forEach(([p,a])=>k.addColorStop(p,`rgba(255,250,240,${a})`));g.fillStyle=k;g.beginPath();g.arc(256,256,250,0,7);g.arc(256,256,90,0,7,true);g.fill()});

  // Crate and sleeves
  const crate=new T.Group();sc.add(crate);
  { const m=mat('#fff',.8,0,{map:wood('#c89b64','#6b4219',.5)}),slat=(w,h,d,x,y,z)=>put(new T.BoxGeometry(w,h,d),m,crate,x,y,z);
    for(const y of[.32,.92]){slat(3.7,.5,.1,0,y,1.95);slat(3.7,.5,.1,0,y,-1.95);slat(.1,.5,3.8,-1.8,y,0);slat(.1,.5,3.8,1.8,y,0)}slat(3.6,.08,3.8,0,.06,0);
    for(const x of[-1.68,1.68])for(const z of[-1.83,1.83])slat(.16,1.24,.16,x,.62,z); }
  const pick=[],recs=R.map((r,i)=>{
    const h=new T.Group();h.position.set((i%2?.05:-.05),.12,1.5-i*.66);h.rotation.x=-.2;crate.add(h);
    const edge=mat('#e9e2d4',.9,0),s=put(new T.BoxGeometry(3.1,3.1,.07),[edge,edge,edge,edge,mat('#fff',.62,0,{map:cover(r,i),envMapIntensity:.4}),edge],h,0,1.55,0);s.userData.i=i;pick.push(s);
    const v=new T.Group(),side=mat(r.vinyl,.3,.1),face=mat('#fff',.34,.05,{map:disc(r),envMapIntensity:.6});
    put(cyl(1.46,1.46,.035,96).rotateY(Math.PI/2),[side,face,side],v);
    v.visible=false;sc.add(v);return{h,s,v,lift:0,want:0};
  });
  const shine=new T.Mesh(new T.CircleGeometry(1.45,96),new T.MeshBasicMaterial({map:sheen,transparent:true,opacity:0,depthWrite:false}));shine.rotation.x=-Math.PI/2;shine.position.set(PX,TOP+.075,0);deck.add(shine);
  photo.onload=me.onload=()=>{texs.forEach(f=>f());dirty=2};photo.src='/assets/images/turntable/cover-photography.jpg';me.src='/assets/images/turntable/cover-about.jpg';
  if(document.fonts&&document.fonts.load)Promise.all(['500 60px Newsreader','500 24px "Hanken Grotesk"'].map(f=>document.fonts.load(f))).then(()=>{texs.forEach(f=>f());dirty=2}).catch(()=>{});

  // Camera: fit the scene into the free part of the window
  let W=1,H=1,narrow=false,openT=0,openTo=0,dirty=2,mx=0,my=0,px=0,py=0;
  const V=new T.Vector3(),dirH=new T.Vector3(),tgt=new T.Vector3();
  const frame=(b,ins,az,el)=>{ // b: box corners, ins: px insets
    const c=new T.Vector3((b[0]+b[3])/2,(b[1]+b[4])/2,(b[2]+b[5])/2),d=new T.Vector3(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el));
    const lx=(W-ins.l-ins.r)/W,ly=(H-ins.t-ins.b)/H;let lo=3,hi=70,cx=0,cy=0;
    cam.clearViewOffset();cam.aspect=W/H;cam.updateProjectionMatrix();
    for(let k=0;k<18;k++){const m=(lo+hi)/2;cam.position.copy(c).addScaledVector(d,m);cam.lookAt(c);cam.updateMatrixWorld();let x0=9,x1=-9,y0=9,y1=-9;
      for(let q=0;q<8;q++){V.set(b[q&1?3:0],b[q&2?4:1],b[q&4?5:2]).project(cam);x0=Math.min(x0,V.x);x1=Math.max(x1,V.x);y0=Math.min(y0,V.y);y1=Math.max(y1,V.y)}
      cx=(x0+x1)/2;cy=(y0+y1)/2;if((x1-x0)/2<=lx&&(y1-y0)/2<=ly)hi=m;else lo=m}
    return{c,az,el,m:hi,ox:cx*W/2-(ins.l-ins.r)/2,oy:-cy*H/2-(ins.t-ins.b)/2}};
  let A,B;const home=new T.Vector3();
  function size(){
    W=innerWidth;H=innerHeight;narrow=W<=760;const low=H-$('bins').getBoundingClientRect().top;ren.setSize(W,H,false);
    if(narrow){crate.position.set(0,0,5.9);A=frame([-2.6,0,-2,2.6,1.3,7.9],{l:14,r:14,t:136,b:low+12},0,.9);B=frame([-2.5,0,-2,2.5,1.2,2],{l:18,r:18,t:16,b:H*.64+18},0,.95)}
    else{crate.position.set(5,0,.1);const p=Math.min(580,W*.46);A=frame([-2.6,0,-2.1,6.9,2.9,2.2],{l:W*.04,r:W*.04,t:H*.13,b:low+14},.12,.74);B=frame([-2.6,0,-2,2.6,1.3,2],{l:W*.03,r:p+W*.03,t:H*.06,b:Math.max(H*.06,84)},-.3,.82)}
    home.copy(crate.position);dirty=2}
  addEventListener('resize',size);size();

  // Tweens
  let rate=1,plays=0,asleep=false;
  const tw=[],ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
  const go=(ms,f)=>new Promise(ok=>{if(calm){f(1);dirty=2;ok()}else tw.push({t:0,ms:ms*rate,f,ok})});
  const flat=new T.Quaternion(),upr=new T.Quaternion(),P0=new T.Vector3(),P1=new T.Vector3();
  const ends=i=>{const h=recs[i].h;h.updateWorldMatrix(true,false);P0.set(0,1.9,-.09).applyMatrix4(h.matrixWorld);h.getWorldQuaternion(upr).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI/2));P1.set(PX,TOP+.04,0)};
  let speed=0,speedTo=0,on=-1,playT=0;
  const fly=(i,t)=>{ // 0 in sleeve, .35 pulled clear, 1 on the platter
    const v=recs[i].v,up=2.5;ends(i);if(t<.35){const k=t/.35;v.position.copy(P0);v.position.y+=up*k;v.quaternion.copy(upr)}
    else{const k=ease((t-.35)/.65);v.position.set(P0.x+(P1.x-P0.x)*k,0,P0.z+(P1.z-P0.z)*k);v.position.y=(P0.y+up)*(1-k)+P1.y*k+Math.sin(k*Math.PI)*.7;v.quaternion.copy(upr).slerp(flat,Math.min(1,k*1.25))}};
  const swing=(a,b,ms)=>go(ms,t=>{arm.rotation.y=a+(b-a)*ease(t)}),drop=(a,b)=>go(260,t=>{arm.rotation.x=a+(b-a)*t});
  const DOWN=.003;
  async function load(i,a){ // a: the sounds to make on the way
    rate=plays++?.6:1;const r=recs[i];r.want=.9;await go(200,()=>{});ends(i);r.v.visible=true;if(a)a.sleeve();await go(1150,t=>fly(i,t));r.want=0;if(a){a.platter();a.motor(.16)}
    on=i;speedTo=1;led.emissiveIntensity=1.6;go(400,t=>shine.material.opacity=t*.55);await swing(arm.rotation.y,IN,520);await drop(UP,DOWN);if(a)a.drop(i);playT=0}
  async function eject(i,a){
    const r=recs[i];if(a)a.lift();await drop(arm.rotation.x,UP);speedTo=0;led.emissiveIntensity=0;go(300,t=>shine.material.opacity=.55*(1-t));await swing(arm.rotation.y,REST,480);
    on=-1;r.want=.9;flat.identity();ends(i);if(a)a.sleeve(.5*rate);await go(900,t=>fly(i,1-t));r.v.visible=false;r.want=0}

  // Change the record while the page covers the deck
  function swap(i){
    tw.length=0;recs.forEach((r,k)=>{r.v.visible=k===i;r.want=0});P1.set(PX,TOP+.04,0);recs[i].v.position.copy(P1);recs[i].v.rotation.set(0,0,0);
    on=i;speed=speedTo=1;led.emissiveIntensity=1.6;shine.material.opacity=.55;arm.rotation.set(DOWN,IN,0);playT=0;openT=openTo=1;dirty=2}
  const center=()=>{V.set(PX,TOP,0);deck.localToWorld(V);V.project(cam);return[(V.x+1)/2*W,(1-V.y)/2*H]};

  // Pointer
  const ray=new T.Raycaster(),m2=new T.Vector2();let hot=-1;
  const hit=e=>{m2.set(e.clientX/W*2-1,1-e.clientY/H*2);ray.setFromCamera(m2,cam);const h=ray.intersectObjects(pick)[0];return h?h.object.userData.i:-1};
  const heat=i=>{if(i===hot)return;hot=i;if(i>=0)sound.flick(i);cv.style.cursor=i>=0?'pointer':'';document.querySelectorAll('#tt-bins a').forEach((b,k)=>b.classList.toggle('hot',k===i));$('hint').textContent=i>=0?`Play ${R[i].title}`:'I’m a product guy at heart. Here’s my life on vinyl. Pick a record to play it.';dirty=2};
  cv.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;mx=e.clientX/W-.5;my=e.clientY/H-.5;if(cur<0&&!busy)heat(hit(e));else heat(-1);dirty=2});
  cv.addEventListener('pointerleave',()=>heat(-1));
  cv.addEventListener('click',e=>{if(busy)return;if(cur>=0){crate();return}const i=hit(e);if(i>=0){heat(-1);play(i,document.querySelectorAll('#tt-bins a')[i])}});
  document.querySelectorAll('#tt-bins a').forEach((b,i)=>{b.onpointerenter=b.onfocus=()=>{if(cur<0&&!busy)heat(i)};b.onpointerleave=b.onblur=()=>heat(-1)});

  let prev=performance.now();
  function tick(now){
    requestAnimationFrame(tick);const dt=Math.min(50,now-prev);prev=now;if(asleep&&!tw.length)return;let live=dirty>0;if(dirty>0)dirty--;
    for(let k=tw.length-1;k>=0;k--){const q=tw[k];q.t+=dt/q.ms;q.f(Math.min(1,q.t));live=true;if(q.t>=1){tw.splice(k,1);q.ok()}}
    recs.forEach((r,i)=>{const w=Math.max(r.want,i===hot&&cur<0&&!busy?.85:0),d=w-r.lift;if(Math.abs(d)>.002){r.lift+=calm?d:d*Math.min(1,dt/90);r.h.children[0].position.y=1.55+r.lift;live=true}});
    speed+=(speedTo-speed)*Math.min(1,dt/350);if(speed>.004&&!calm){spin.rotation.y-=speed*dt*.0035;if(on>=0)recs[on].v.rotation.set(0,(recs[on].v.rotation.y-speed*dt*.0035)%(Math.PI*2),0);live=true}
    if(on>=0&&arm.rotation.x===DOWN&&!busy){playT+=dt;arm.rotation.y=IN+(OUT-IN)*Math.min(1,playT/180000)}
    if(on<0&&!busy&&speed<.01)spin.rotation.y*=.9;
    const o=openTo-openT;if(Math.abs(o)>.0005){openT+=calm?o:o*Math.min(1,dt/170);live=true}
    if(!calm){px+=(mx-px)*.07;py+=(my-py)*.07;if(Math.abs(mx-px)+Math.abs(my-py)>.002)live=true}
    if(!live)return;
    crate.position.set(home.x+(narrow?0:openT*4),0,home.z+(narrow?openT*5:0));const L=(a,b)=>a+(b-a)*openT,az=L(A.az,B.az)+px*.16,el=L(A.el,B.el)+py*.08,m=L(A.m,B.m);
    tgt.copy(A.c).lerp(B.c,openT);cam.position.set(tgt.x+Math.sin(az)*Math.cos(el)*m,tgt.y+Math.sin(el)*m,tgt.z+Math.cos(az)*Math.cos(el)*m);cam.lookAt(tgt);
    cam.setViewOffset(W,H,L(A.ox,B.ox),L(A.oy,B.oy),W,H);ren.render(sc,cam);}
  requestAnimationFrame(tick);
  return{load,eject,swap,center,resize:size,sleep(o){asleep=o;if(!o)dirty=2},view(o){openTo=o?1:0}};
}
}
