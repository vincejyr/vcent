// Homepage turntable: pick a record, it plays, its section opens. Markup in _layouts/default.html, words in index.html.
{
// ---------- The records, in crate order. id matches data-sec in index.html; path is where the section's pages live; song is its file in assets/audio, bpm its tempo. ----------
const R=[
 {id:'about',title:'About me',side:'The title track',song:'house-party',bpm:140,vinyl:'#2F5D78',lab:'#F4F2ED',ink:'#1D1C1A'},
 {id:'writing',title:'Writing',side:'Side A',song:'post-punk',bpm:156,vinyl:'#17171a',lab:'#EFE8DA',ink:'#1D1C1A',path:/^\/writing\//},
 {id:'music',title:'Music Reviews',side:'Play it loud',song:'heavy-metal',bpm:164,vinyl:'#8E1B10',lab:'#17130F',ink:'#F4E9DA',path:/^\/music-reviews\//},
 {id:'photo',title:'Photography',side:'Shot on film',song:'house',bpm:123,vinyl:'#C9791A',lab:'#F4F2ED',ink:'#1D1C1A',path:/^\/photography\//},
 {id:'projects',title:'Side projects',side:'The B-sides',song:'folk',bpm:112,vinyl:'#1C55A8',lab:'#F3C63B',ink:'#1D1C1A',path:/^\/(projects|newsletter)\//},
 {id:'work',title:'Work',side:'Private pressing',song:'indie-rock',bpm:134,vinyl:'#8b8983',lab:'#A2321F',ink:'#F4F2ED',path:/^\/work\//,direct:'/work/'} // direct: skips the side panel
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
  let rustled=0,began=0;const live=()=>on&&cx;
  const stop=()=>{turn++;if(!cx)return;ramp(room,0,.09);ramp(crackle,0,.06);if(src){try{src.stop(cx.currentTime+.4)}catch(e){}src=null}};
  const start=(i,at)=>{const my=++turn;cue(i);ramp(crackle,.5,.12,cx.currentTime+at);
    file.then(b=>{if(!b||my!==turn||!on)return;const t=cx.currentTime+.45;if(src)try{src.stop()}catch(e){}src=cx.createBufferSource();src.buffer=b;src.loop=true;src.connect(room);src.start(t);began=t;ramp(room,MUSIC,2.2,t)})};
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
    purr(){if(!live())return;const t=cx.currentTime+.02,L=3.6,s=cx.createBufferSource(),f=cx.createBiquadFilter(),g=cx.createGain(); // Ozzy, when petted
      s.buffer=noise(L,(d,n)=>{let y=0;for(let i=0;i<n;i++){const u=i/cx.sampleRate,br=u%1.8<.95?1:.72,ph=u*(br===1?25:22.5)%1;y+=.09*((Math.random()*2-1)-y);d[i]=y*Math.exp(-ph*5.5)*br*4}});
      f.type='lowpass';f.frequency.value=420;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.55,t+.35);g.gain.setValueAtTime(.55,t+L-.8);g.gain.linearRampToValueAtTime(0,t+L);s.connect(f);f.connect(g);g.connect(fx);s.start(t)},
    knock(v){if(live()&&cx.state==='running'){thump(0,150,62,.34*v,.13);burst(0,{type:'lowpass',from:900,to:240,len:.07,vol:.3*v});if(src&&v>.5){const p=src.playbackRate,t=cx.currentTime;p.cancelScheduledValues(t);p.setTargetAtTime(.94,t,.03);p.setTargetAtTime(1,t+.12,.09)}}}, // the turntable is bumped: the music dips with it
    rustle(v){const now=performance.now();if(!live()||cx.state!=='running'||now-rustled<90)return;rustled=now;burst(0,{from:3200+Math.random()*1800,to:2200,q:.7,len:.10+Math.random()*.08,att:.03,vol:.07*v})},
    shutter(){if(live()){burst(0,{from:3400,len:.02,vol:.34,q:1.5});thump(0,320,180,.12,.04);burst(.075,{from:2600,len:.03,vol:.26,q:1.5})}},
    beat(){return src&&live()&&cx.state==='running'&&cx.currentTime>began?(cx.currentTime-began)*R[cued].bpm/60:-1},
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
  const T=THREE,cv=$('gl'),small=Math.min(screen.width,screen.height)<700;
  // Shadows that are sharp where things touch and soften with distance (percentage-closer soft shadows), plus daylight falling through a window with leaves
  if(!T.ShaderChunk.shadowmap_pars_fragment.includes('PCSS'))T.ShaderChunk.shadowmap_pars_fragment=T.ShaderChunk.shadowmap_pars_fragment.replace('#ifdef USE_SHADOWMAP',`#ifdef USE_SHADOWMAP
  #define PCSS
  float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
  vec2 vogel(int i,float n,float a){float r=sqrt((float(i)+.5)/n),t=float(i)*2.39996323+a;return r*vec2(cos(t),sin(t));}
  float softShadow(sampler2D m,vec3 c){
    float a=ign(gl_FragCoord.xy)*6.2831853,z=0.,n=0.;
    for(int i=0;i<${small?10:16};i++){float d=unpackRGBAToDepth(texture2D(m,c.xy+vogel(i,${small?10:16}.,a)*.016));if(d<c.z-.0012){z+=d;n++;}}
    if(n<.5)return 1.;
    float w=clamp((c.z-z/n)*.15,.0007,.015),s=0.;
    for(int i=0;i<${small?16:40};i++)s+=step(c.z-w*.09,unpackRGBAToDepth(texture2D(m,c.xy+vogel(i,${small?16:40}.,a)*w)));
    return s/${small?16:40}.;}
  float leaf(vec2 p,vec2 o,float a,float l){p-=o;float c=cos(a),s=sin(a);p=vec2(c*p.x+s*p.y,-s*p.x+c*p.y)/vec2(l,l*.36);return 1.-smoothstep(.55,1.35,length(p));}
  float window(vec2 u){
    vec2 p=(u-.5)*24.;p=vec2(p.x*.93+p.y*.36,-p.x*.36+p.y*.93);
    float w=1.;for(int i=-2;i<=2;i++)w*=1.-.8*(1.-smoothstep(.12,.62,abs(p.x-float(i)*5.4-1.2)));
    w*=1.-.8*(1.-smoothstep(.12,.62,abs(p.y+4.6)));w*=1.-.8*(1.-smoothstep(.12,.62,abs(p.y-3.4)));
    float l=0.;for(int i=0;i<9;i++){float f=float(i);l=max(l,leaf(p,vec2(5.2+sin(f*2.1)*2.6,6.2-f*.95+cos(f*1.7)*.7),.7+sin(f*3.3)*1.1,1.25+.35*sin(f*5.)));}
    return w*(1.-.72*l);}`).replace('#if defined( SHADOWMAP_TYPE_PCF )','return mix(1.,window(shadowCoord.xy),shadowRadius)*softShadow(shadowMap,shadowCoord.xyz);\n\t\t#if defined( SHADOWMAP_TYPE_PCF )');
  const ren=new T.WebGLRenderer({canvas:cv,antialias:true,alpha:true});
  ren.setPixelRatio(Math.min(devicePixelRatio||1,2)); ren.outputEncoding=T.sRGBEncoding; ren.shadowMap.enabled=true; ren.shadowMap.type=T.PCFShadowMap;ren.shadowMap.autoUpdate=false;
  ren.toneMapping=T.ACESFilmicToneMapping;
  const sc=new T.Scene(),cam=new T.PerspectiveCamera(30,1,.1,100);
  // What shiny things reflect: a room with a tall window on the left
  { const e=new T.Scene();e.background=new T.Color('#2b2622');
    const box=(x,y,z,w,h,d,c,k)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k||1)}));m.position.set(x,y,z);e.add(m)};
    for(const z of[-4.2,-.6,3])for(const y of[2.2,6])box(-10,y,z,.2,3.4,3.2,'#fff6e6',5);
    box(0,10,0,16,.2,14,'#d9cfc0',.8);box(10,4,-2,.2,9,16,'#8a7a68',.7);box(0,4,-10,20,9,.2,'#a3927d',.6);box(4,7,8,5,1.4,.2,'#e9f0ff',2.2);box(0,-5,0,30,.2,30,'#7a6650',.6);
    sc.environment=new T.PMREMGenerator(ren).fromScene(e,.02).texture; }
  const hemi=new T.HemisphereLight('#f4f1ea','#8c7358',.2);sc.add(hemi);
  const sun=new T.DirectionalLight('#fff',1);sun.position.set(-9,10.5,6);sun.target.position.set(2,0,1.5);sun.castShadow=true;sun.shadow.mapSize.set(small?1536:3072,small?1536:3072);sun.shadow.normalBias=.03;
  Object.assign(sun.shadow.camera,{left:-12,right:12,top:12,bottom:-12,near:1,far:31});sc.add(sun,sun.target);

  const lin=c=>new T.Color(c).convertSRGBToLinear();
  const mat=(c,rough,metal,x)=>new T.MeshStandardMaterial(Object.assign({color:lin(c),roughness:rough,metalness:metal,envMapIntensity:1},x));
  const lacquer=(c,rough,cc,x)=>new T.MeshPhysicalMaterial(Object.assign({color:lin(c),roughness:rough,metalness:0,clearcoat:cc,clearcoatRoughness:.12},x));
  const put=(g,m,p,x,y,z)=>{const o=new T.Mesh(g,m);o.position.set(x||0,y||0,z||0);o.castShadow=o.receiveShadow=true;p.add(o);return o};
  const cyl=(a,b,h,n)=>new T.CylinderGeometry(a,b,h,n||64);
  const lathe=(pts,n)=>new T.LatheGeometry(pts.map(p=>new T.Vector2(p[0],p[1])),n||96);
  const texs=[],tex=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.anisotropy=8;const go=()=>{const g=c.getContext('2d');g.clearRect(0,0,w,h);draw(g,w,h);t.needsUpdate=true};go();texs.push(go);return t};
  const ready=new T.LoadingManager(()=>{dirty=2;cv.classList.add('ready')});setTimeout(()=>cv.classList.add('ready'),4000);
  const surf=(f,rx,ry,col)=>{const t=new T.TextureLoader(ready).load('/assets/images/turntable/'+f,()=>{dirty=2});t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=8;if(col)t.encoding=T.sRGBEncoding;return t};
  const nrm=k=>new T.Vector2(k,k);
  const rounded=(w,d,h,r,bv)=>{bv=bv||.04;const s=new T.Shape(),a=w/2-bv,b=d/2-bv;s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);s.lineTo(a,b-r);s.quadraticCurveTo(a,b,a-r,b);s.lineTo(-a+r,b);s.quadraticCurveTo(-a,b,-a,b-r);s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b);
    const g=new T.ExtrudeGeometry(s,{depth:h-bv*2,bevelEnabled:true,bevelSize:bv,bevelThickness:bv,bevelSegments:5,curveSegments:12});g.rotateX(-Math.PI/2);g.translate(0,bv,0);return g};
  // A box with rounded edges. The grain follows its longest side; o shifts it so no two pieces match.
  const rbox=(w,h,d,r,rep,o)=>{const g=new T.BoxGeometry(1,1,1,5,5,5).toNonIndexed(),p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv,s=[w,h,d],L=s.indexOf(Math.max(w,h,d));rep=rep||0;o=o||0;
    for(let i=0;i<p.count;i++){const c=[p.getX(i),p.getY(i),p.getZ(i)],f=[n.getX(i),n.getY(i),n.getZ(i)].findIndex(q=>Math.abs(q)>.9);
      const q=c.map(k=>Math.sign(k)*Math.max(0,(Math.abs(k)-.1)/.4)),l=Math.hypot(...q)||1,e=q.map((k,j)=>Math.sign(c[j])*(s[j]/2-r)+k/l*r);p.setXYZ(i,...e);n.setXYZ(i,q[0]/l,q[1]/l,q[2]/l);
      if(rep){const a=[0,1,2].filter(j=>j!==f),x=a.includes(L)?L:a[0],y=a.find(j=>j!==x);u.setXY(i,e[x]*rep+o,e[y]*rep+o*1.7+f*.31)}else{const a=[[2,1],[0,2],[0,1]][f];u.setXY(i,e[a[0]]/s[a[0]]+.5,e[a[1]]/s[a[1]]+.5)}}
    return g};
  // The dark line where an object meets the table
  const blob=tex(256,256,(g,w)=>{g.filter='blur(16px)';g.fillStyle='#000';g.fillRect(44,44,w-88,w-88)});
  const blobR=tex(256,256,(g,w)=>{const k=g.createRadialGradient(128,128,50,128,128,126);k.addColorStop(0,'rgba(0,0,0,1)');k.addColorStop(.5,'rgba(0,0,0,.55)');k.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=k;g.fillRect(0,0,w,w)});
  const contact=(p,w,d,a,x,z,round)=>{const m=new T.Mesh(new T.PlaneGeometry(w*1.52,d*1.52),new T.MeshBasicMaterial({map:round?blobR:blob,transparent:true,opacity:a,depthWrite:false,toneMapped:false}));m.rotation.x=-Math.PI/2;m.position.set(x||0,.006,z||0);m.renderOrder=1;p.add(m);return m};

  // The table
  const table=mat('#fff',.62,0,{map:surf('table.jpg',6.2,6.2,1),normalMap:surf('table-n.jpg',6.2,6.2),normalScale:nrm(.4),envMapIntensity:.55});
  const floor=new T.Mesh(new T.PlaneGeometry(80,80),table);floor.rotation.x=-Math.PI/2;floor.position.set(1.3,0,.9);floor.receiveShadow=true;sc.add(floor);
  // Daylight or evening, following the visitor's light or dark setting
  const night=matchMedia('(prefers-color-scheme:dark)'),mood=()=>{const n=night.matches;
    table.color=lin(n?'#5f4a38':'#f6e4ca');table.roughness=n?.48:.6;table.envMapIntensity=n?.26:.34;
    sun.color.set(n?'#ffbd78':'#ffeccf');sun.intensity=n?1.75:2.5;sun.shadow.radius=n?.75:.5;hemi.intensity=n?.05:.16;hemi.color.set(n?'#8fa0c0':'#f4f1ea');ren.toneMappingExposure=n?.74:.92;dirty=2};

  const grain=surf('grain-n.jpg',3,3),hide=surf('leather-n.jpg',3,3);
  // Turntable
  const deck=new T.Group();sc.add(deck);contact(deck,5.1,4.1,.62);
  put(rounded(5,4,.62,.2,.05),lacquer('#fff',.42,.35,{map:surf('walnut.jpg',.22,.22,1),clearcoatRoughness:.3}),deck,0,.14,0);
  put(rounded(4.74,3.74,.08,.14,.02),mat('#26241f',.55,.35,{normalMap:grain,normalScale:nrm(.25)}),deck,0,.735,0);
  const steel=mat('#bdbab5',.17,1),satin=mat('#a5a29c',.33,1),dark=mat('#17171a',.42,.35),rubber=mat('#121212',.85,0);
  for(const x of[-2,2])for(const z of[-1.5,1.5])put(cyl(.27,.23,.15,40),rubber,deck,x,.075,z);
  const PX=-.65,TOP=1.0;
  put(lathe([[0,-.09],[1.6,-.09],[1.69,-.07],[1.7,-.045],[1.7,.045],[1.685,.07],[1.65,.085],[1.57,.085],[1.56,.075],[0,.075]],128),satin,deck,PX,.9,0);
  put(new T.TorusGeometry(1.74,.012,8,128).rotateX(Math.PI/2),dark,deck,PX,.815,0);
  const spin=new T.Group();spin.position.set(PX,TOP,0);deck.add(spin);
  { // strobe dots on the platter rim
    const g=new T.SphereGeometry(.016,8,8),m=new T.InstancedMesh(g,dark,240),o=new T.Object3D();for(let i=0;i<240;i++){const k=i%2,a=(i>>1)/120*Math.PI*2+(k?.026:0);o.position.set(Math.cos(a)*1.697,k?-.078:-.122,Math.sin(a)*1.697);o.updateMatrix();m.setMatrixAt(i,o.matrix)}spin.add(m);
    const slip=tex(1024,1024,(g,w)=>{g.fillStyle='#211F1D';g.fillRect(0,0,w,w);let s=5;const q=()=>(s=(s*16807)%2147483647)/2147483647;for(let i=0;i<26000;i++){g.fillStyle=q()>.5?'rgba(255,250,240,.045)':'rgba(0,0,0,.14)';g.fillRect(q()*w,q()*w,1+q()*3,1)}
      g.strokeStyle='rgba(236,231,220,.72)';g.lineWidth=9;g.beginPath();g.arc(512,512,444,0,7);g.stroke();g.fillStyle='#E9E4D8';g.textAlign='center';g.textBaseline='middle';g.font='500 500px Newsreader, Georgia, serif';g.fillText('v.',524,424)});
    put(cyl(1.55,1.55,.03,128).rotateY(Math.PI/2),[rubber,mat('#fff',1,0,{map:slip,envMapIntensity:.4,normalMap:grain,normalScale:nrm(.6)}),rubber],spin,0,0,0); }
  put(lathe([[.06,-.02],[.036,0],[.034,.17],[.018,.198],[0,.2]],24),steel,spin,0,.02,0);
  // Tonearm. Pivot and lengths are set so the needle lands in the grooves.
  const PVX=1.75,PVZ=-1.2;
  put(lathe([[0,0],[.5,0],[.5,.05],[.47,.08],[.3,.09],[.29,.13],[0,.13]],64),satin,deck,PVX,.81,PVZ);put(cyl(.2,.21,.2,48),dark,deck,PVX,1.03,PVZ);
  put(cyl(.075,.075,.1,32),satin,deck,PVX+.36,.93,PVZ+.12);                                                   // anti-skate dial
  for(const s of[-1,1])put(rbox(.045,.3,.2,.02),satin,deck,PVX+s*.17,1.24,PVZ);                                 // gimbal
  put(new T.CylinderGeometry(.035,.035,.42,20).rotateZ(Math.PI/2),steel,deck,PVX,1.27,PVZ);
  const arm=new T.Group();arm.position.set(PVX,1.27,PVZ);arm.rotation.order='YXZ';deck.add(arm);
  { const c=new T.CatmullRomCurve3([[0,0,-.1],[0,0,.55],[.03,0,.95],[.085,0,1.4],[.05,0,1.85],[-.005,-.02,2.14]].map(p=>new T.Vector3(...p)));
    put(new T.TubeGeometry(c,80,.033,18),steel,arm);
    put(rbox(.2,.17,.3,.05),dark,arm,0,0,0);put(new T.CylinderGeometry(.045,.045,.5,24).rotateX(Math.PI/2),steel,arm,0,0,-.3);
    const w=new T.Group();w.position.z=-.44;arm.add(w);put(lathe([[0,-.16],[.13,-.16],[.155,-.14],[.155,.05],[.14,.06],[.14,.085],[.16,.095],[.16,.15],[.14,.165],[0,.165]],64).rotateX(Math.PI/2),dark,w);put(new T.TorusGeometry(.157,.006,8,64),steel,w,0,0,.09);
    put(new T.CylinderGeometry(.05,.045,.13,28).rotateX(Math.PI/2),satin,arm,0,-.02,2.17);                       // collar
    put(rbox(.19,.035,.44,.015),mat('#1c1c1e',.35,.5),arm,0,-.03,2.4);put(rbox(.13,.1,.24,.02),lacquer('#A2321F',.35,.8),arm,0,-.095,2.42);
    const f=new T.CatmullRomCurve3([[.09,-.02,2.5],[.18,-.01,2.55],[.24,.05,2.58]].map(p=>new T.Vector3(...p)));put(new T.TubeGeometry(f,16,.011,8),steel,arm); // finger lift
    for(const x of[-.045,.045])put(cyl(.016,.016,.02,12),steel,arm,x,-.008,2.42);
    put(cyl(.014,.004,.08,8),steel,arm,0,-.18,2.5); }
  const REST=0,IN=-.585,OUT=-.80,UP=-.07;arm.rotation.set(UP,REST,0);
  put(cyl(.035,.05,.32,24),satin,deck,PVX,.97,.35);{const t=put(new T.TorusGeometry(.055,.016,10,24,Math.PI),dark,deck,PVX,1.17,.35);t.rotation.z=Math.PI}
  // Start button, speed buttons, light, pitch slider
  put(lathe([[.24,0],[.24,.015],[.22,.02],[.215,.06],[.19,.075],[0,.075]],56),satin,deck,-2.02,.815,1.48);
  for(const x of[-1.56,-1.3])put(rbox(.18,.05,.11,.018),satin,deck,x,.835,1.62);
  const led=new T.MeshStandardMaterial({color:'#4a130b',emissive:'#ff4a22',emissiveIntensity:0,roughness:.3});put(new T.SphereGeometry(.032,20,14),led,deck,-1.74,.825,1.66);
  put(rbox(.3,.012,1.24,.005),mat('#1d1c1a',.5,.3),deck,2.13,.815,.95);put(rbox(.05,.012,1.02,.005),rubber,deck,2.13,.82,.95);put(rbox(.21,.09,.12,.025),satin,deck,2.13,.865,.95);put(rbox(.21,.004,.014,.001),dark,deck,2.13,.912,.95);
  { const marks=tex(128,512,(g,w,h)=>{g.fillStyle='#cfcac0';for(let i=0;i<=16;i++)g.fillRect(i%4?w*.72:w*.6,20+i*29.5,i%4?w*.16:w*.28,3)});const m=new T.Mesh(new T.PlaneGeometry(.3,1.1),new T.MeshStandardMaterial({map:marks,transparent:true,roughness:.6}));m.rotation.x=-Math.PI/2;m.position.set(2.13,.823,.95);deck.add(m); }

  // On the table: a plant, a film camera, a roll of film
  const things=[],thing=()=>{const g=new T.Group();sc.add(g);things.push(g);return g};
  const leaves=[],plant=thing();{ contact(plant,1.0,1.0,.75,.02,.02,1);
    const clay=mat('#b4623c',.85,0,{normalMap:grain,normalScale:nrm(.7),side:T.DoubleSide});
    put(lathe([[0,0],[.5,0],[.56,.06],[.57,.09],[.54,.09],[.5,.05],[0,.05]],64),clay,plant);
    put(lathe([[0,0],[.33,0],[.35,.02],[.45,.62],[.5,.62],[.51,.64],[.51,.8],[.49,.82],[.45,.81],[.44,.66],[0,.66]],64),clay,plant,0,.05,0);
    const soil=put(new T.CircleGeometry(.45,40),mat('#2a1d14',1,0,{normalMap:hide,normalScale:nrm(2)}),plant,0,.75,0);soil.rotation.x=-Math.PI/2;
    const leafT=tex(256,256,(g,w)=>{const k=g.createRadialGradient(128,116,6,128,128,128);k.addColorStop(0,'#c6d79a');k.addColorStop(.06,'#8db063');k.addColorStop(.2,'#4f8440');k.addColorStop(.8,'#3a6e34');k.addColorStop(1,'#5c8a48');g.fillStyle=k;g.fillRect(0,0,w,w);g.strokeStyle='rgba(190,215,150,.35)';g.lineWidth=1.6;for(let a=0;a<9;a++){const t=a/9*6.283;g.beginPath();g.moveTo(128,116);g.quadraticCurveTo(128+Math.cos(t+.2)*60,116+Math.sin(t+.2)*60,128+Math.cos(t)*122,128+Math.sin(t)*122);g.stroke()}});
    const leafM=lacquer('#dfe6d6',.55,.12,{map:leafT,side:T.DoubleSide,clearcoatRoughness:.4,envMapIntensity:.7}),stem=mat('#7d8f4a',.6,0);let q=11;const rnd=()=>(q=(q*16807)%2147483647)/2147483647;
    for(let n=0;n<30;n++){const k=n/30,a=n*2.39996,out=.28+.62*Math.pow(1-k,.8)*(.8+rnd()*.35),h=1.0+1.05*Math.pow(k,.7)+rnd()*.14,z=.24+.13*(1-k)+rnd()*.04,x0=Math.cos(a)*.07,z0=Math.sin(a)*.07,e=new T.Vector3(Math.cos(a)*out,h,Math.sin(a)*out),piv=new T.Group(),stalk=new T.Group();piv.position.set(x0,.74,z0);stalk.position.set(-x0,-.74,-z0);piv.add(stalk);plant.add(piv);
      put(new T.TubeGeometry(new T.QuadraticBezierCurve3(new T.Vector3(x0,.74,z0),new T.Vector3(e.x*.35,h*.92,e.z*.35),e),14,.014,7),stem,stalk);
      const g=new T.CircleGeometry(z,36),v=g.attributes.position;/* rings, so that the leaf can cup */const G=new T.RingGeometry(.001,z,36,5),w=G.attributes.position,u=G.attributes.uv;for(let i=0;i<w.count;i++){const X=w.getX(i),Y=w.getY(i),d=Math.hypot(X,Y)/z;w.setZ(i,-.16*z*d*d+.03*z*Math.sin(Math.atan2(Y,X)*3+n)*d);u.setXY(i,X/z*.5+.5,Y/z*.5+.5)}G.computeVertexNormals();
      const l=put(G,leafM,stalk,e.x,e.y+.01,e.z);l.rotation.set(-Math.PI/2+.55*(1-k*.6),0,0);l.rotation.order='YXZ';l.rotation.y=Math.PI/2-a;leaves.push({piv,l,tilt:l.rotation.x,x:0,z:0,vx:0,vz:0,k:70+rnd()*70,at:new T.Vector2()})} }
  const slr=thing();{ contact(slr,1.5,.62,.75);const body=mat('#1a1a1b',.62,.1,{normalMap:hide,normalScale:nrm(.8)}),plate=mat('#232325',.42,.3);
    put(rbox(1.44,.62,.4,.07),body,slr,0,.35,0);put(rbox(1.44,.2,.4,.06),plate,slr,0,.7,0);put(rbox(1.42,.07,.38,.03),plate,slr,0,.04,0);put(rbox(.27,.74,.32,.1),body,slr,-.6,.41,.14);
    put(rbox(.5,.3,.44,.1),plate,slr,.02,.86,.01);put(rbox(.2,.03,.2,.008),satin,slr,.02,1.02,-.03);
    const ribs=tex(512,16,(g,w,h)=>{g.fillStyle='#2b2b2d';g.fillRect(0,0,w,h);g.fillStyle='#0b0b0c';for(let x=0;x<w;x+=8)g.fillRect(x,0,4,h)});
    const L=(r1,r2,h,z,m)=>put(new T.CylinderGeometry(r1,r2,h,72,1).rotateX(Math.PI/2),m,slr,.02,.42,z);
    L(.37,.38,.06,.23,satin);L(.345,.36,.16,.33,plate);L(.365,.365,.17,.49,mat('#fff',.7,.1,{map:ribs}));L(.35,.35,.05,.6,plate);L(.37,.37,.07,.65,plate);
    put(new T.RingGeometry(.25,.355,72),dark,slr,.02,.42,.688);const gl=put(new T.SphereGeometry(.42,48,24,0,Math.PI*2,0,.66).rotateX(Math.PI/2),lacquer('#1a1030',.08,1,{clearcoatRoughness:.02,envMapIntensity:1.6}),slr,.02,.42,.29);gl.castShadow=false;
    put(cyl(.13,.13,.09,40),satin,slr,.5,.84,0);put(cyl(.06,.06,.05,28),steel,slr,-.58,.83,.1);put(cyl(.1,.1,.06,36),plate,slr,-.34,.83,-.04);
    const win=put(rbox(.13,.09,.02,.008),lacquer('#0c0f16',.1,1),slr,-.42,.73,.2);win.castShadow=false;
    const s=new T.CatmullRomCurve3([[.72,.7,0],[.98,.4,-.05],[1.15,.05,.1],[.95,.04,.62],[.3,.04,.98],[-.5,.04,.95],[-1.05,.04,.5],[-1.0,.35,.05],[-.72,.7,0]].map(p=>new T.Vector3(...p)));
    const g=new T.TubeGeometry(s,140,.05,8),q=g.attributes.position,c=new T.Vector3();for(let i=0;i<q.count;i++){const k=Math.floor(i/9)/140;s.getPointAt(Math.min(1,k),c);q.setY(i,c.y+(q.getY(i)-c.y)*.28)}g.computeVertexNormals();put(g,mat('#26211c',.8,0,{normalMap:hide}),slr); }
  const film=thing();{ contact(film,.42,.42,.7,0,0,1);const lab=tex(512,256,(g,w,h)=>{g.fillStyle='#E0A526';g.fillRect(0,0,w,h);g.fillStyle='#1D1C1A';g.fillRect(0,0,w,34);g.fillRect(0,h-34,w,34);for(const x of[20,276]){g.font='600 74px "Hanken Grotesk", sans-serif';g.fillText('v.400',x,132);g.font='500 30px "Hanken Grotesk", sans-serif';g.fillText('35 mm · 36 exp',x,180)}});
    put(cyl(.13,.13,.44,48),[mat('#fff',.35,.3,{map:lab}),dark,dark],film,0,.27,0);for(const y of[.045,.495])put(cyl(.14,.14,.03,48),dark,film,0,y,0);put(cyl(.05,.05,.08,24),dark,film,0,.55,0);
    const g=new T.PlaneGeometry(.62,.36,24,1),q=g.attributes.position;for(let i=0;i<q.count;i++){const x=q.getX(i)+.31;q.setXYZ(i,.13+x*.95,q.getY(i),.05*Math.sin(x*4)+x*x*.35)}g.computeVertexNormals();
    const strip=tex(256,128,(g,w,h)=>{g.fillStyle='#4a2c20';g.fillRect(0,0,w,h);g.clearRect(0,0,0,0);g.globalCompositeOperation='destination-out';for(let x=6;x<w;x+=20){g.fillRect(x,8,10,13);g.fillRect(x,h-21,10,13)}g.globalCompositeOperation='source-over'});
    put(g,lacquer('#fff',.3,.6,{map:strip,side:T.DoubleSide,alphaTest:.5}),film,0,.27,0); }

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
    // print and handling: a soft fold, worn corners and edges, the ring a record leaves, shade from the cover in front
    let s=i*977+3;const q=()=>(s=(s*16807)%2147483647)/2147483647;
    let k=g.createLinearGradient(0,0,w,w);k.addColorStop(0,'rgba(255,255,255,.10)');k.addColorStop(.45,'rgba(255,255,255,0)');k.addColorStop(1,'rgba(0,0,0,.10)');g.fillStyle=k;g.fillRect(0,0,w,w);
    if(r.id!=='about'){g.strokeStyle='rgba(255,250,240,.045)';g.lineWidth=9;g.beginPath();g.arc(w/2,w/2+6,w*.455,0,7);g.stroke()}
    for(let n=0;n<110;n++){const e=n%4,t=Math.pow(q(),n%3?1:3)*w*(q()>.5?1:-1)+(q()>.5?w:0),a=Math.abs(t)%w,d=.4+q()*1.5,l=8+q()*46;g.fillStyle=`rgba(250,244,232,${.08+q()*.26})`;e<2?g.fillRect(a,e?w-d:0,l,d):g.fillRect(e===2?0:w-d,a,d,l)}
    if(i>0){k=g.createLinearGradient(0,w*.06,0,w*.34);k.addColorStop(0,'rgba(20,12,5,0)');k.addColorStop(1,'rgba(20,12,5,.55)')}else{k=g.createLinearGradient(0,w*.62,0,w*.95);k.addColorStop(0,'rgba(20,12,5,0)');k.addColorStop(1,'rgba(20,12,5,.45)')}g.fillStyle=k;g.fillRect(0,0,w,w)});
  const disc=r=>tex(1024,1024,(g,w)=>{const c=512;g.fillStyle=r.vinyl;g.fillRect(0,0,w,w);
    for(let q=190;q<500;q+=2.5){const gap=[262,338,412].some(b=>Math.abs(q-b)<4);g.strokeStyle=gap?'rgba(255,255,255,.16)':((q*7|0)%3?'rgba(0,0,0,.30)':'rgba(255,255,255,.06)');g.lineWidth=1.3;g.beginPath();g.arc(c,c,q,0,7);g.stroke()}
    g.fillStyle=r.lab;g.beginPath();g.arc(c,c,172,0,7);g.fill();g.strokeStyle=r.ink;g.globalAlpha=.5;g.lineWidth=2;g.beginPath();g.arc(c,c,158,0,7);g.stroke();g.globalAlpha=1;
    g.fillStyle=r.ink;g.textAlign='center';g.font='500 '+(r.title.length>9?44:58)+'px Newsreader, Georgia, serif';g.fillText(r.title,c,c-46);g.font='500 24px "Hanken Grotesk", sans-serif';g.fillText(r.side,c,c+62);g.fillText('33⅓ rpm',c,c+96)});
  const sheen=tex(512,512,(g,w)=>{if(!g.createConicGradient)return;const k=g.createConicGradient(.6,256,256);[[0,0],[.06,.0],[.11,.42],[.16,0],[.52,0],[.6,.34],[.68,0],[1,0]].forEach(([p,a])=>k.addColorStop(p,`rgba(255,250,240,${a})`));g.fillStyle=k;g.beginPath();g.arc(256,256,250,0,7);g.arc(256,256,90,0,7,true);g.fill()});

  // Light on grooves runs in two bright wedges that stay put while the record turns
  const vinyl=map=>{const m=new T.MeshPhysicalMaterial({map,color:lin('#b4b4b4'),roughness:.38,metalness:0,clearcoat:.5,clearcoatRoughness:.16});m.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vTan;varying float vRad;').replace('#include <begin_vertex>','#include <begin_vertex>\nvTan=(modelViewMatrix*vec4(-position.z,0.,position.x,0.)).xyz;vRad=length(position.xz);');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vTan;varying float vRad;').replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      {vec3 t=normalize(vTan);float g=smoothstep(.52,.56,vRad)*(1.-smoothstep(1.41,1.44,vRad))*(.75+.25*sin(vRad*420.));
      #if NUM_DIR_LIGHTS > 0
      vec3 h=normalize(directionalLights[0].direction+geometry.viewDir);float a=dot(t,h);reflectedLight.directSpecular+=g*directionalLights[0].color*(.2*exp(-a*a*300.)+.05*exp(-a*a*24.));
      #endif
      vec3 h2=normalize(normalize((viewMatrix*vec4(.75,.6,-.5,0.)).xyz)+geometry.viewDir);float b=dot(t,h2);reflectedLight.directSpecular+=g*vec3(.13,.145,.17)*exp(-b*b*420.);}`)};return m};

  // Crate and sleeves
  const crate=new T.Group();sc.add(crate);
  contact(crate,3.8,4.05,.7);
  { const m=mat('#f3e4cd',.72,0,{map:surf('pine.jpg',1,1,1),normalMap:grain,normalScale:nrm(.35),envMapIntensity:.7}),inner=mat('#8d6f4c',.85,0,{map:m.map,envMapIntensity:.3}),nail=mat('#8b8780',.35,1);let o=0;
    const slat=(w,h,d,x,y,z)=>put(rbox(w,h,d,.018,.27,o+=.37),h<.1||w<.2&&d<.2?inner:m,crate,x,y,z);
    for(const y of[.32,.92])for(const x of[-1.68,1.68])for(const k of[-.12,.12]){const n=put(new T.CylinderGeometry(.026,.026,.012,16).rotateX(Math.PI/2),nail,crate,x,y+k,2.002);n.castShadow=false}
    for(const y of[.32,.92]){slat(3.7,.5,.1,0,y,1.95);slat(3.7,.5,.1,0,y,-1.95);slat(.1,.5,3.8,-1.8,y,0);slat(.1,.5,3.8,1.8,y,0)}slat(3.6,.08,3.8,0,.06,0);
    for(const x of[-1.68,1.68])for(const z of[-1.83,1.83])slat(.16,1.24,.16,x,.62,z); }
  const pick=[],recs=R.map((r,i)=>{
    const h=new T.Group();h.position.set((i%2?.05:-.05),.12,1.5-i*.66);h.rotation.x=-.2;crate.add(h);
    const edge=mat('#e9e2d4',.9,0),s=put(new T.BoxGeometry(3.1,3.1,.07),[edge,edge,edge,edge,mat('#fff',.5,0,{map:cover(r,i),envMapIntensity:.45,normalMap:grain,normalScale:nrm(.18)}),edge],h,0,1.55,0);s.userData.i=i;pick.push(s);
    const v=new T.Group(),side=mat(r.vinyl,.3,.1),face=vinyl(disc(r));
    put(cyl(1.46,1.46,.035,96).rotateY(Math.PI/2),[side,face,side],v);
    v.visible=false;sc.add(v);return{h,s,v,lift:0,want:0};
  });
  const shine=new T.Mesh(new T.CircleGeometry(1.45,96),new T.MeshBasicMaterial({map:sheen,transparent:true,opacity:0,depthWrite:false}));shine.rotation.x=-Math.PI/2;shine.visible=false;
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
    if(narrow){crate.position.set(0,0,5.9);A=frame([-2.6,0,-2,2.6,1.3,7.9],{l:14,r:14,t:136,b:low+34},0,.9);B=frame([-2.5,0,-2,2.5,1.2,2],{l:18,r:18,t:16,b:H*.64+18},0,.95)}
    else{crate.position.set(5,0,.1);const p=Math.min(580,W*.46);A=frame([-2.6,0,-2.1,6.9,2.9,2.2],{l:W*.04,r:W*.04,t:H*.13,b:low+Math.min(52,H*.06)},.12,.74);B=frame([-2.6,0,-2,2.6,1.3,2],{l:W*.03,r:p+W*.03,t:H*.06,b:Math.max(H*.06,84)},-.3,.82)}
    const set=(o,x,z,a,s)=>{o.visible=s!==0;o.position.set(x,0,z);o.rotation.y=a};
    if(narrow){for(const o of things)set(o,0,0,0,0)}else{set(plant,-3.62,-1.35,.4);set(slr,1.3,-3.25,-.32);set(film,2.75,-2.75,.5)}
    home.copy(crate.position);dirty=2}
  addEventListener('resize',size);size();mood();night.addEventListener?night.addEventListener('change',mood):night.addListener(mood);

  // Ozzy comes by: he strolls along the front of the table, sits down to watch the pointer, and leaves again
  let oz=null;const cat={mode:'away',t:0,dir:1,x:0,cyc:0,w:0,sit:0,look:0,tilt:0,up:1,yaw:0,wait:3,blink:0,next:3,purr:0,glance:0,gd:0,gt:.3,ear:[0,0],twitch:2,back:'',hold:0,happy:0,wave:0,roll:0,rt:0,bop:0,hop:9};
  let seat=0; // 0: by the crate, 1: by the player, while a section is open
  const lane=()=>narrow&&!seat?8.16:2.72,spot=()=>seat?(narrow?.7:.9):narrow?.5:2.95,size1=()=>narrow&&!seat?.42:.68;
  const edge=d=>{for(let x=0;x<16;x+=.25){V.set(d*x,.6,lane()).project(cam);if(Math.abs(V.x)>1)return d*x}return d*16};
  const settle=(a,b,k)=>a+(b-a)*Math.min(1,k);
  if(!/[?&]nocat/.test(location.search))Promise.all([fetch('/assets/images/turntable/ozzy.bin').then(r=>{if(!r.ok)throw new Error(r.status);return r.arrayBuffer()}),window.ozzy||new Promise((ok,no)=>{const x=document.createElement('script');x.src='/assets/js/ozzy.js';x.onload=ok;x.onerror=no;document.head.append(x)})]).then(([b])=>{
    const o=window.ozzy(T,b,small);o.root=new T.Group();o.root.add(o.cat);o.cat.position.x=-1;o.shade=contact(o.root,3.0,1.15,.5,.1,0,1);o.root.visible=false;sc.add(o.root);
    o.body=new T.Mesh(new T.BoxGeometry(3.4,2.8,1.2),new T.MeshBasicMaterial({visible:false}));o.body.position.set(.3,1.4,0);o.root.add(o.body);oz=o;
    if(calm){cat.mode='sit';cat.sit=1;cat.x=spot();cat.yaw=-.75;stroll(16);dirty=2}}).catch(e=>console.error('cat',e));
  function stroll(dt){
    const s=dt/1000,c=cat;c.t+=s;
    if(seat!==openTo){ // the view changed: on a phone he is out of the picture now, elsewhere he gets up and comes back to the better seat
      if(c.mode==='away'){seat=openTo;c.wait=Math.min(c.wait,c.t+3)}
      else if(narrow){if(Math.abs(openT-openTo)<.05){c.mode='away';c.t=0;c.wait=3;seat=openTo;oz.root.visible=false;return true}}
      else if(c.mode==='sit')c.stay=Math.min(c.stay,c.t+2.5);else if(c.mode==='in'&&(openTo?.9-c.x:2.95-c.x)*c.dir>.6)seat=openTo}
    const k=size1(),end=c.dir>0?0:Math.PI;
    if(c.mode==='away'){if(c.t<c.wait)return false;c.mode='in';c.t=0;c.x=edge(-c.dir)-c.dir*3*k;c.yaw=end;c.sit=0;c.w=1;c.up=1;oz.root.visible=true}
    let go=1;
    if(c.mode==='in'){const left=(spot()-c.x)*c.dir;go=Math.min(1,Math.max(.34,left/.95));if(left<.04){c.mode='sit';c.t=0;c.stay=16+Math.random()*10}}
    if(c.mode==='sit'){go=0;if(c.t>c.stay&&!calm){c.mode='up';c.t=0}}
    if(c.mode==='stop'){go=0;if(c.t>c.stay){c.mode=c.back;c.t=c.mode==='out'?0:c.t}} // someone touched him: he stands still and looks at them
    if(c.mode==='up'){go=0;if(c.t>1.3){c.mode='out';c.t=0}}
    if(c.mode==='out'){go=Math.min(1,.15+c.t*.8);if((c.x-edge(c.dir))*c.dir>3*k){c.mode='away';c.t=0;c.wait=18+Math.random()*16;c.dir*=-1;oz.root.visible=false;return true}}
    c.w=settle(c.w,go>.02?Math.min(1,.35+go*1.1):0,s*6);c.sit=c.mode==='sit'&&c.w<.25?Math.min(1,c.sit+s/1.05):Math.max(0,c.sit-s/.85);c.up=settle(c.up,c.mode==='sit'?0:1,s*2.5);
    const v=2.35*go*(c.mode==='sit'||c.mode==='stop'?0:1);c.x+=v*k*s*c.dir;c.cyc+=v*s/oz.stride;
    c.yaw=settle(c.yaw,c.mode==='sit'?end-c.dir*(narrow?.95:.7):c.mode==='stop'?end-c.dir*.6:end,s*(c.mode==='sit'?1.6:c.mode==='stop'?5:2.2));
    // cats don't track smoothly: he picks something to look at (the pointer, you, the record), turns quickly, holds it, then picks again
    const h=V.set(c.x,2.0*k,lane());dirH.copy(cam.position).sub(h).normalize();const face=(x,z)=>{const q=Math.atan2(-z,x)-c.yaw;return Math.atan2(Math.sin(q),Math.cos(q))};
    if(c.mode==='stop'||c.purr>0||c.wave>0){c.gd=face(dirH.x,dirH.z);c.gt=c.mode==='stop'?.42:.5;c.glance=.5;c.hold=.5}
    c.glance-=s;const far=Math.abs(mx-(c.mx||0))+Math.abs(my-(c.my||0))>.16;
    if(c.glance<0||far&&c.mode==='sit'&&c.glance<c.hold-.35){c.mx=mx;c.my=my;const r=Math.random();
      if(c.mode==='sit'||c.mode==='up'){if(on>=0&&r<.22){c.gd=face(PX-c.x,-lane());c.gt=.18}else if(!far&&r>.86){c.gd=(Math.random()-.5)*1.6;c.gt=.4}else{c.gd=face(dirH.x+mx*2.4,dirH.z);c.gt=Math.max(.2,Math.min(.85,.60-my*.6))}c.hold=1.4+Math.random()*3.2;c.rt=Math.random()<.5?(Math.random()<.5?-1:1)*(.10+Math.random()*.12):0}
      else{const at=r<.45;c.gd=at?face(dirH.x,dirH.z)*.72:0;c.gt=at?.30:-.02;c.hold=at?.9+Math.random():1.2+Math.random()*1.6;c.rt=0}c.glance=c.hold}
    c.look=settle(c.look,Math.max(-1.1,Math.min(1.1,-c.gd/1.07)),s*(c.mode==='sit'?7:4.5));c.tilt=settle(c.tilt,c.gt,s*6);
    c.twitch-=s;if(c.twitch<0){c.twitch=1.5+Math.random()*4.5;c.which=Math.random()<.5?0:1;c.tw=.28}c.tw=Math.max(0,(c.tw||0)-s);for(const e of[0,1])c.ear[e]=settle(c.ear[e],c.tw>.1&&c.which===e?1:0,s*22);
    c.next-=s;if(c.next<0){c.blink=.26;c.next=1.8+Math.random()*3.6}c.blink=Math.max(0,c.blink-s);c.purr=Math.max(0,c.purr-s);c.wave=Math.max(0,c.wave-s);
    c.happy=settle(c.happy,c.purr>0?1:0,s*9);c.roll=settle(c.roll,c.purr>0?.14*Math.sin(now0*3.2):c.rt,s*6);
    const b=c.mode==='sit'&&c.sit>.9&&!c.wave?sound.beat():-1;c.bop=settle(c.bop,b>=0?1:0,s*2);if(b>=0)c.beat=b;else c.beat=(c.beat||0)+s*1.6; // with music on, he nods along
    oz.lids(c.blink>0?Math.sin(c.blink/.26*Math.PI):0,c.happy,c.look*.3);
    c.hop+=s;const jump=c.hop<.42?Math.sin(c.hop/.42*Math.PI):0,land=c.hop>.42&&c.hop<.72?Math.sin((c.hop-.42)/.3*Math.PI):0,q1=1+.07*jump-.09*land;
    oz.root.position.set(c.x,0,lane());oz.cat.position.y=jump*.42;oz.cat.scale.set(1/Math.sqrt(q1),q1,1/Math.sqrt(q1));oz.root.scale.setScalar(k);oz.side=c.dir;oz.root.rotation.y=c.yaw;oz.shade.scale.set(1-.42*c.sit,1+.15*c.sit,1);
    oz.pose(now0,c.cyc,c.w,c.sit,c.look,c.tilt,c.up*.55+.12,c.ear,{roll:c.roll,wave:c.wave>0?Math.min(1,c.wave/.35,(1.9-c.wave)/.3):0,bop:c.bop*(1-c.happy),beat:c.beat*.5});return true}
  let now0=0;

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
  // Things that react to a touch: the turntable rocks on its feet, leaves swing, the camera clicks, and Ozzy stops to look at whoever touched him
  const proxy=(o,w,h,d,x,y,z)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({visible:false}));m.position.set(x,y,z);o.add(m);return m},deckB=proxy(deck,5,1.1,4,0,.55,0),slrB=proxy(slr,1.5,1.05,1.1,0,.52,.2);
  const petting=()=>under()==='cat',under=()=>{const l=[deckB];if(slr.visible)l.push(slrB);if(oz&&oz.root.visible)l.push(oz.body);const h=ray.intersectObjects(l)[0];return!h?'':h.object===deckB?'deck':h.object===slrB?'slr':'cat'}; // after hit()
  const rock={x:0,z:0,vx:0,vz:0,on:false},click1={v:0,y:0};let swaying=false,was='',lx=0,ly=0,lt=0,bumped=0;
  const bump=(dx,dy,k)=>{if(calm)return;const l=Math.hypot(dx,dy)||1;rock.vz-=dx/l*k*1.8;rock.vx+=dy/l*k*1.8;rock.on=true};
  const brush=(x,y,dx,dy,R1,k)=>{if(calm||!plant.visible)return 0;let n=0;plant.updateWorldMatrix(true,true);const c=Math.cos(plant.rotation.y),s=Math.sin(plant.rotation.y);for(const f of leaves){V.setFromMatrixPosition(f.l.matrixWorld).project(cam);const ex=(V.x+1)/2*W-x,ey=(1-V.y)/2*H-y,d=Math.hypot(ex,ey);if(d>R1)continue;const a=(1-d/R1)*k,wx=(dx===null?ex/R1*40:dx)*a,wz=(dy===null?ey/R1*40:dy)*a,qx=wx*c-wz*s,qz=wx*s+wz*c;f.vz-=qx;f.vx+=qz;n++}if(n)swaying=true;return n};
  const spring=dt=>{ // small steps, so that a slow frame can't make it jump
    let busy1=false;for(let n=Math.ceil(dt/6),h=dt/1000/n,i=0;i<n;i++){
      if(rock.on)for(const a of['x','z']){rock['v'+a]+=(-1500*rock[a]-7*rock['v'+a])*h;rock[a]+=rock['v'+a]*h}
      if(swaying)for(const f of leaves)for(const a of['x','z']){f['v'+a]+=(-f.k*f[a]-3.2*f['v'+a])*h;f[a]+=f['v'+a]*h;if(Math.abs(f[a])>.42){f[a]=Math.sign(f[a])*.42;f['v'+a]*=-.2}}
      if(click1.y||click1.v){click1.v+=(-900*click1.y-22*click1.v)*h;click1.y+=click1.v*h}}
    if(rock.on){const e=Math.abs(rock.x)+Math.abs(rock.z);if(e+(Math.abs(rock.vx)+Math.abs(rock.vz))*.03<.0004){rock.x=rock.z=rock.vx=rock.vz=0;rock.on=false}
      deck.rotation.set(rock.x,0,rock.z);deck.position.set(-rock.z*1.2,Math.abs(rock.z)*2+Math.abs(rock.x)*1.5,rock.x*1.2);arm.position.y=1.27+Math.min(.05,e*1.4);busy1=true}
    if(swaying){let e=0;for(const f of leaves){f.piv.rotation.set(f.x,0,f.z);f.l.rotation.x=f.tilt+f.vx*.035-f.vz*.02;e+=Math.abs(f.x)+Math.abs(f.z)+(Math.abs(f.vx)+Math.abs(f.vz))*.1}if(e<.02){swaying=false;for(const f of leaves){f.x=f.z=f.vx=f.vz=0;f.piv.rotation.set(0,0,0);f.l.rotation.x=f.tilt}}busy1=true}
    if(click1.y||click1.v){if(Math.abs(click1.y)+Math.abs(click1.v)*.03<.0005)click1.y=click1.v=0;slr.position.y=Math.max(0,click1.y);busy1=true}
    return busy1};
  // Ozzy notices: stop:true also while he is walking
  const notice=()=>{if(!oz||calm)return;const c=cat;if(c.mode==='in'||c.mode==='out'){c.back=c.mode;c.mode='stop';c.t=0;c.stay=2.6;c.tw=.28;c.which=Math.random()<.5?0:1;c.next=.7;c.rt=(Math.random()<.5?-1:1)*.13}
    else if(c.mode==='stop')c.stay=Math.min(9,Math.max(c.stay,c.t+1.8));else if(c.mode==='sit'){c.glance=0;c.gd=0;c.stay=Math.max(c.stay,c.t+4);if(was!=='cat'){c.rt=(c.roll>0?-1:1)*.16}}};
  const touch=e=>{const t=performance.now(),dx=e.clientX-lx,dy=e.clientY-ly,q=Math.max(8,t-lt),far=t-lt>200,v=far?.3:Math.min(1.6,Math.hypot(dx,dy)/q);lx=e.clientX;ly=e.clientY;lt=t;const u=under();
    if(u==='deck'&&(was!=='deck'||v>.9&&t-bumped>260)){const k=was!=='deck'?.12+.22*Math.min(1,v):.12;bump(dx,dy,k);if(t-bumped>400)sound.knock(k);bumped=t}
    if(u==='cat')notice();
    if(!far&&u!=='cat'&&brush(e.clientX,e.clientY,Math.max(-40,Math.min(40,dx)),Math.max(-40,Math.min(40,dy)),70,.05))sound.rustle(Math.min(1,.3+v));
    was=u;return u};
  const heat=i=>{if(i===hot)return;hot=i;if(i>=0)sound.flick(i);cv.style.cursor=i>=0?'pointer':'';document.querySelectorAll('#tt-bins a').forEach((b,k)=>b.classList.toggle('hot',k===i));$('hint').textContent=i>=0?`Play ${R[i].title}`:'I’m a product guy at heart. Here’s my life on vinyl. Pick a record to play it.';dirty=2};
  cv.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;mx=e.clientX/W-.5;my=e.clientY/H-.5;if(cur<0&&!busy){const i=hit(e);heat(i);if(i<0){const u=touch(e);cv.style.cursor=u==='cat'||u==='slr'?'pointer':''}else was=''}else{heat(-1);if(!busy){hit(e);touch(e)}}dirty=dirty||1});
  cv.addEventListener('pointerleave',()=>{heat(-1);was=''});
  cv.addEventListener('click',e=>{const i=hit(e),u=under();
    if((i<0||cur>=0)&&u==='cat'){const c=cat;notice();c.purr=c.mode==='sit'&&Math.random()<.5&&!calm?(c.wave=1.9,0):3.6;if(c.mode==='stop'){c.hop=0;c.stay=Math.max(c.stay,c.t+4)}else c.stay=Math.max(c.stay,c.t+9);sound.wake();sound.purr();return}
    if(busy)return;if(cur>=0){crate();return}
    if(i>=0){heat(-1);play(i,document.querySelectorAll('#tt-bins a')[i]);return}
    if(brush(e.clientX,e.clientY,null,null,90,.12)){sound.wake();sound.rustle(1.6);return}
    if(u==='deck'){bump(e.clientX/W-.5||.1,.4,.75);sound.wake();sound.knock(1)}
    if(u==='slr'){if(!calm)click1.v=1.1;sound.wake();sound.shutter()}});
  document.querySelectorAll('#tt-bins a').forEach((b,i)=>{b.onpointerenter=b.onfocus=()=>{if(cur<0&&!busy)heat(i)};b.onpointerleave=b.onblur=()=>heat(-1)});

  let prev=performance.now(),pace=16,frames=0;
  function tick(now){
    requestAnimationFrame(tick);const dt=Math.min(50,now-prev);prev=now;if(asleep&&!tw.length)return;let live=dirty>0,moved=dirty>1||tw.length>0;if(dirty>0)dirty--;
    for(let k=tw.length-1;k>=0;k--){const q=tw[k];q.t+=dt/q.ms;q.f(Math.min(1,q.t));live=true;if(q.t>=1){tw.splice(k,1);q.ok()}}
    recs.forEach((r,i)=>{const w=Math.max(r.want,i===hot&&cur<0&&!busy?.85:0),d=w-r.lift;if(Math.abs(d)>.002){r.lift+=calm?d:d*Math.min(1,dt/90);r.h.children[0].position.y=1.55+r.lift;live=moved=true}});
    speed+=(speedTo-speed)*Math.min(1,dt/350);if(speed>.004&&!calm){spin.rotation.y-=speed*dt*.0035;if(on>=0)recs[on].v.rotation.y=(recs[on].v.rotation.y-speed*dt*.0035)%(Math.PI*2);live=true}
    if(on>=0&&arm.rotation.x===DOWN&&!busy){playT+=dt;arm.rotation.y=IN+(OUT-IN)*Math.min(1,playT/180000)}
    if(on<0&&!busy&&speed<.01)spin.rotation.y*=.9;
    const o=openTo-openT;if(Math.abs(o)>.0005){openT+=calm?o:o*Math.min(1,dt/170);live=moved=true}
    if(!calm){px+=(mx-px)*.07;py+=(my-py)*.07;if(Math.abs(mx-px)+Math.abs(my-py)>.002)live=true}
    if(oz&&!calm){now0+=dt/1000;if(stroll(dt))live=moved=true}
    if((rock.on||swaying||click1.v||click1.y)&&spring(dt))live=moved=true;
    if(on>=0&&!busy){const v=recs[on].v;if(rock.on){deck.updateMatrix();v.position.set(PX,TOP+.04,0).applyMatrix4(deck.matrix);v.rotation.order='XZY';v.rotation.x=rock.x;v.rotation.z=rock.z}else if(v.rotation.x||v.rotation.z){v.position.set(PX,TOP+.04,0);v.rotation.x=v.rotation.z=0}}
    if(!live)return;
    crate.position.set(home.x+(narrow?0:openT*4),0,home.z+(narrow?openT*5:0));const L=(a,b)=>a+(b-a)*openT,az=L(A.az,B.az)+px*.16,el=L(A.el,B.el)+py*.08,m=L(A.m,B.m);
    tgt.copy(A.c).lerp(B.c,openT);cam.position.set(tgt.x+Math.sin(az)*Math.cos(el)*m,tgt.y+Math.sin(el)*m,tgt.z+Math.cos(az)*Math.cos(el)*m);cam.lookAt(tgt);
    cam.setViewOffset(W,H,L(A.ox,B.ox),L(A.oy,B.oy),W,H);if(moved)ren.shadowMap.needsUpdate=true;ren.render(sc,cam);
    // a slow device gets fewer pixels rather than a jerky record
    if(dt<50){pace+=(dt-pace)*.06;if(++frames>50&&pace>27&&ren.getPixelRatio()>1){ren.setPixelRatio(Math.max(1,ren.getPixelRatio()*.75));frames=0;pace=16;size()}}}
  requestAnimationFrame(tick);
  return{load,eject,swap,center,resize:size,sleep(o){asleep=o;if(!o)dirty=2},view(o){openTo=o?1:0}};
}
}
