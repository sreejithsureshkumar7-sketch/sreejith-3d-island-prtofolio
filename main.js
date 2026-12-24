let scene, camera, renderer;
let clickable = [];
let isNight = false;
const labels = [];

const ZONES = {
  about:{title:"About House", caption:"This is my About House — who I am, my college and what I build.", mm:[18,62]},
  skills:{title:"Skills Forest", caption:"The Skills Forest — the languages and tools I work with.", mm:[22,38]},
  projects:{title:"Project Lab", caption:"The Project Lab — my flagship apps, games and websites with live links.", mm:[48,24]},
  certificates:{title:"Certificate Museum", caption:"The Certificate Museum — my real internship and workshop certificates.", mm:[72,42]},
  contact:{title:"Contact Booth", caption:"The Contact Booth — email, GitHub and LinkedIn to reach me.", mm:[84,18]}
};
const TOUR_ORDER = ["about","skills","projects","certificates","contact"];
/* Travel path: camera stops + look targets, entrance first, then the 5 zones */
const STOPS = [
  {zone:null, label:"Sunset Path", cam:[2,36,47], look:[0,0,-5], mm:[28,90]},
  {zone:"about", label:"About House", cam:[-3.4,3.4,19], look:[-11,2.6,8], mm:[18,62]},
  {zone:"skills", label:"Skills Forest", cam:[-4.6,3.2,4.5], look:[-14,3.4,-4], mm:[22,38]},
  {zone:"projects", label:"Project Lab", cam:[.4,3.6,-1.5], look:[0,4.2,-11], mm:[48,24]},
  {zone:"certificates", label:"Certificate Museum", cam:[4.2,3.4,-.5], look:[11.5,3.6,-6], mm:[72,42]},
  {zone:"contact", label:"Contact Booth", cam:[7.5,5.2,-6.5], look:[14,4.6,-15], mm:[84,18]}
];
let tourIndex = -1;
let camCurve = null, lookCurve = null;
let progress = 0, targetProgress = 0;      /* 0..1 along the travel path */
let lookYaw = 0, lookPitch = 0;            /* drag-to-look offsets */
let travelAnim = null;
let arrivedZone = null, cardZone = null;
const keysDown = {};
const stopProgress = i => i / (STOPS.length - 1);

function startIsland(){
  try {
    if (typeof THREE === "undefined") throw new Error("Three.js unavailable (CDN blocked or failed to load)");
    setLoadProgress(25);
    init();
    setLoadProgress(80);
    animate();
    setLoadProgress(100);
  } catch (err) {
    console.error('Island start failed:', err);
    showFallback(err);
  }
}

function setLoadProgress(pct){
  const bar = document.getElementById("loaderBar");
  const label = document.getElementById("loaderPct");
  if (bar) bar.style.width = pct + "%";
  if (label) label.textContent = pct + "%";
}
function showFallback(err){
  const loader = document.getElementById("loader");
  if (loader) loader.style.display = "none";
  const fb = document.getElementById("fallback");
  if (fb) fb.hidden = false;
  const detail = document.getElementById("fallbackError");
  if (detail && err) detail.textContent = "Error: " + (err && err.message ? err.message : String(err));
}
let shadowsOk = true;
function createRenderer(canvas){
  const attempts = [
    {canvas, antialias:false, powerPreference:"default", failIfMajorPerformanceCaveat:false},
    {canvas, antialias:false, failIfMajorPerformanceCaveat:false},
    {canvas}
  ];
  let lastErr = null;
  for (let i=0;i<attempts.length;i++){
    try {
      const r = new THREE.WebGLRenderer(attempts[i]);
      if (!r.getContext()) throw new Error("WebGL context is null");
      shadowsOk = i === 0;
      return r;
    } catch (e) { lastErr = e; console.warn("Renderer attempt "+(i+1)+" failed:", e); }
  }
  throw lastErr || new Error("WebGLRenderer creation failed");
}

function init(){
  const canvas = document.getElementById("bg");
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe88ca0);
  scene.fog = new THREE.Fog(0xf7a56b, 70, 230);

  camera = new THREE.PerspectiveCamera(50, window.innerWidth/window.innerHeight, 0.1, 1000);
  camera.position.set(STOPS[0].cam[0], STOPS[0].cam[1], STOPS[0].cam[2]);

  renderer = createRenderer(canvas);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = shadowsOk;
  if (shadowsOk) renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  if (THREE.ACESFilmicToneMapping) { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.18; }

  const hemi = new THREE.HemisphereLight(0xffd9a8, 0x3f6038, 1.25);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffa95e, 1.85);
  sun.position.set(-18, 26, -14);
  sun.castShadow = shadowsOk;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left=-34; sun.shadow.camera.right=34;
  sun.shadow.camera.top=34; sun.shadow.camera.bottom=-34;
  sun.shadow.camera.far=90; sun.shadow.bias=-0.0006;
  scene.add(sun);

  camCurve = new THREE.CatmullRomCurve3(STOPS.map(s=>new THREE.Vector3(...s.cam)), false, "catmullrom", 0.35);
  lookCurve = new THREE.CatmullRomCurve3(STOPS.map(s=>new THREE.Vector3(...s.look)), false, "catmullrom", 0.35);
  makeWorld();
  addDesignLayer();
  makeLabels();
  enableShadows();
  updateTravelUI();
  setupMouseControls();
  setupClicks();

  document.getElementById("closeBtn").onclick = closePanel;
  document.getElementById("modalClose").onclick = () => document.getElementById("imageModal").style.display = "none";
  document.getElementById("nightBtn").onclick = toggleNight;
  document.getElementById("projectsBtn").onclick = () => goToZone("projects", true);
  document.getElementById("tourBtn").onclick = startTour;
  document.getElementById("exploreBtn").onclick = () => goToZone("about", false);
  document.getElementById("resetBtn").onclick = resetView;
  document.getElementById("homeBtn").onclick = resetView;
  document.getElementById("tourNext").onclick = nextTourStep;
  document.getElementById("tourSkip").onclick = endTour;
  document.getElementById("prevZone").onclick = () => stepZone(-1);
  document.getElementById("nextZone").onclick = () => stepZone(1);
  document.getElementById("zoneOpen").onclick = () => { if (cardZone) { hideZoneCard(); openSection(cardZone); } };
  document.getElementById("zoneClose").onclick = hideZoneCard;
  document.querySelectorAll("[data-zone]").forEach(btn=>{
    btn.addEventListener("click", ()=>{ endTour(); goToZone(btn.dataset.zone, true); });
  });

  setTimeout(()=>{document.getElementById("loader").style.display="none";}, 900);
  window.addEventListener("resize", onResize);
}

/* ===== Rich low-poly world matching approved image (first-person path) ===== */
const animated = { waterfall:null, sea:null, laptop:null, clouds:[], lamps:[], birds:[], butterflies:[], stars:null };
function markClickable(obj, type){
  if(!obj) return;
  obj.traverse ? obj.traverse(o=>{ if(o.isMesh){ o.userData.type=type; clickable.push(o); } })
               : (obj.userData.type=type, clickable.push(obj));
}
function enableShadows(){
  if (!shadowsOk) return;
  scene.traverse(o=>{
    if(o.isMesh && o.material && o.material.type!=="MeshBasicMaterial"){
      o.castShadow=true; o.receiveShadow=true;
    }
  });
}
function canvasTex(w,h,draw){
  const c=document.createElement("canvas"); c.width=w; c.height=h;
  draw(c.getContext("2d"),w,h);
  const t=new THREE.CanvasTexture(c); return t;
}
function std(color,rough=.8,extra={}){ return new THREE.MeshStandardMaterial({color,roughness:rough,...extra}); }
function box(w,h,d,color,x=0,y=0,z=0,rough=.8){
  const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),std(color,rough));
  m.position.set(x,y,z); return m;
}
function cyl(rt,rb,h,color,x=0,y=0,z=0,seg=14){
  const m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg),std(color,.85));
  m.position.set(x,y,z); return m;
}
function cone(r,h,color,x=0,y=0,z=0,seg=10){
  const m=new THREE.Mesh(new THREE.ConeGeometry(r,h,seg),std(color,.9,{flatShading:true}));
  m.position.set(x,y,z); return m;
}
function ball(r,color,x=0,y=0,z=0,flat=false){
  const m=new THREE.Mesh(new THREE.SphereGeometry(r,16,12),std(color,.9,flat?{flatShading:true}:{}));
  m.position.set(x,y,z); return m;
}
function prismRoof(w,h,d,color){
  /* triangular prism via extruded shape */
  const s=new THREE.Shape();
  s.moveTo(-w/2,0); s.lineTo(w/2,0); s.lineTo(0,h); s.closePath();
  const g=new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:false});
  g.translate(0,0,-d/2);
  return new THREE.Mesh(g,std(color,.85,{flatShading:true}));
}
function signPost(text,x,z,ry=0,scale=1){
  const g=new THREE.Group();
  g.add(cyl(.07,.09,1.5,0x6d4520,0,.75,0,8));
  const tex=canvasTex(512,128,(ctx)=>{
    ctx.fillStyle="#7a4b22"; ctx.fillRect(0,0,512,128);
    ctx.strokeStyle="#5a3413"; ctx.lineWidth=10; ctx.strokeRect(5,5,502,118);
    ctx.fillStyle="#fff3dd"; ctx.font="700 44px Georgia,serif";
    ctx.textAlign="center"; ctx.textBaseline="middle"; ctx.fillText(text,256,66);
  });
  const board=new THREE.Mesh(new THREE.BoxGeometry(1.9,.48,.08),
    [std(0x7a4b22),std(0x7a4b22),std(0x7a4b22),std(0x7a4b22),
     new THREE.MeshStandardMaterial({map:tex,roughness:.85}),std(0x7a4b22)]);
  board.position.y=1.35; g.add(board);
  g.position.set(x,0,z); g.rotation.y=ry; g.scale.setScalar(scale);
  return g;
}
function lamp(x,z){
  const g=new THREE.Group();
  g.add(cyl(.05,.07,1.7,0x3a2c1c,0,.85,0,8));
  const bulb=ball(.17,0xffd27a,0,1.85,0);
  bulb.material=new THREE.MeshStandardMaterial({color:0xffd27a,emissive:0xffb36b,emissiveIntensity:1.6});
  const cap=cone(.3,.28,0x4a2f18,0,2.08,0,8);
  g.add(bulb,cap); g.position.set(x,0,z);
  animated.lamps.push(bulb);
  return g;
}
function pineTree(s=1){
  const g=new THREE.Group();
  g.add(cyl(.14,.2,1.1,0x6d4520,0,.55,0,8));
  const greens=[0x1e6b34,0x257a3c,0x2e8a45];
  [[1.15,1.9,1.55],[.9,1.6,2.55],[.62,1.35,3.45]].forEach(([r,h,y],i)=>{
    g.add(cone(r,h,greens[i],0,y,0,9));
  });
  g.scale.setScalar(s); return g;
}
function roundTree(s=1,leaf=0x2e8a45){
  const g=new THREE.Group();
  g.add(cyl(.16,.24,1.5,0x7a4b22,0,.75,0,8));
  [[0,2.2,0,1.05],[.7,1.8,.2,.72],[-.7,1.85,-.15,.75],[.1,2.85,-.2,.7]].forEach(([x,y,z,r])=>{
    const b=ball(r,leaf,x,y,z,true); b.scale.y=.88; g.add(b);
  });
  g.scale.setScalar(s); return g;
}
function palmTree(s=1){
  const g=new THREE.Group();
  const trunk=cyl(.11,.17,2.6,0x8a6238,0,1.3,0,8); trunk.rotation.z=.14; g.add(trunk);
  for(let i=0;i<7;i++){
    const leaf=cone(.32,2.1,0x2e9a4a,0,0,0,6);
    leaf.scale.z=.18;
    const holder=new THREE.Group();
    leaf.position.y=1.0; holder.add(leaf);
    holder.position.set(.36,2.6,0);
    holder.rotation.z=1.15; holder.rotation.y=(i/7)*Math.PI*2;
    const wrap=new THREE.Group(); wrap.add(holder);
    wrap.rotation.y=(i/7)*Math.PI*2; g.add(wrap);
  }
  g.scale.setScalar(s); return g;
}
function rock(x,z,s=1){
  const m=new THREE.Mesh(new THREE.DodecahedronGeometry(.55,0),std(0x8d8578,.95,{flatShading:true}));
  m.position.set(x,.28*s,z); m.scale.set(s,s*.72,s); m.rotation.set(.4,x,.7);
  return m;
}
function flowers(cx,cz,n,spread=2.2){
  const g=new THREE.Group();
  const cols=[0xff7aa8,0xffd166,0xffffff,0xff8c5a,0xc39bff];
  for(let i=0;i<n;i++){
    const x=cx+(Math.random()-.5)*spread*2, z=cz+(Math.random()-.5)*spread*2;
    g.add(cyl(.02,.02,.34,0x2e7a3c,x,.17,z,5));
    g.add(ball(.09,cols[i%cols.length],x,.4,z));
  }
  return g;
}
function bush(x,z,s=1){
  const g=new THREE.Group();
  [[0,.45,0,.62],[.5,.38,.15,.45],[-.5,.4,-.1,.48]].forEach(([bx,by,bz,r])=>{
    const b=ball(r,0x2b7a3e,bx,by,bz,true); b.scale.y=.75; g.add(b);
  });
  g.position.set(x,0,z); g.scale.setScalar(s); return g;
}

function makeWorld(){
  /* --- Sunset sky dome: blue top -> peach -> orange horizon (image) --- */
  const skyTex=canvasTex(16,512,(ctx)=>{
    const gr=ctx.createLinearGradient(0,0,0,512);
    gr.addColorStop(0,"#4a6fb5"); gr.addColorStop(.32,"#8d7fc0");
    gr.addColorStop(.55,"#e88ca0"); gr.addColorStop(.75,"#ffb36b");
    gr.addColorStop(1,"#ffd9a0");
    ctx.fillStyle=gr; ctx.fillRect(0,0,16,512);
  });
  const sky=new THREE.Mesh(new THREE.SphereGeometry(220,28,18),
    new THREE.MeshBasicMaterial({map:skyTex,side:THREE.BackSide,fog:false}));
  sky.name="skyDome"; scene.add(sky);
  /* low sun over the sea, centre-left like image */
  const sunBall=new THREE.Mesh(new THREE.SphereGeometry(5,24,16),
    new THREE.MeshBasicMaterial({color:0xffe3ae,fog:false}));
  sunBall.position.set(-16,7.5,-120); sunBall.name="sunBall"; scene.add(sunBall);
  const sunGlow=new THREE.Mesh(new THREE.SphereGeometry(10,24,16),
    new THREE.MeshBasicMaterial({color:0xffb36b,transparent:true,opacity:.32,fog:false}));
  sunGlow.position.copy(sunBall.position); sunGlow.name="sunGlow"; scene.add(sunGlow);

  /* --- Sea beyond island (back, -Z) with sunset sparkle --- */
  const seaTex=canvasTex(512,512,(ctx)=>{
    const gr=ctx.createLinearGradient(0,0,0,512);
    gr.addColorStop(0,"#f7a56b"); gr.addColorStop(.25,"#7d86b8");
    gr.addColorStop(.6,"#3d6ea5"); gr.addColorStop(1,"#2c5a8f");
    ctx.fillStyle=gr; ctx.fillRect(0,0,512,512);
    ctx.fillStyle="rgba(255,220,170,.75)";
    for(let i=0;i<260;i++){
      const y=Math.random()*512, w=8+Math.random()*46*(1-y/700);
      ctx.globalAlpha=.25+Math.random()*.6;
      ctx.fillRect(190+Math.random()*130-w/2,y,w,2.2);
    }
    ctx.globalAlpha=1;
  });
  seaTex.wrapS=seaTex.wrapT=THREE.RepeatWrapping; seaTex.repeat.set(3,2);
  const sea=new THREE.Mesh(new THREE.PlaneGeometry(340,150),
    new THREE.MeshStandardMaterial({map:seaTex,roughness:.35,metalness:.1}));
  sea.rotation.x=-Math.PI/2; sea.position.set(0,-.55,-95);
  scene.add(sea); animated.sea=seaTex;
  /* side water strips so island sits in sea */
  const waterMat=std(0x3d6ea5,.4);
  [[-70,10],[70,10],[0,80]].forEach(([x,z])=>{
    const w=new THREE.Mesh(new THREE.PlaneGeometry(120,90),waterMat);
    w.rotation.x=-Math.PI/2; w.position.set(x,-.55,z); scene.add(w);
  });

  /* --- Distant mountains / islands on horizon --- */
  [[-55,-105,26,15,0x6b5b95],[-28,-112,20,11,0x7d6ba8],[38,-108,30,14,0x6b5b95],
   [70,-100,22,10,0x7d6ba8],[8,-118,24,9,0x8d7fb5]].forEach(([x,z,r,h,c])=>{
    const m=cone(r,h,c,x,h/2-1,z,7); m.scale.z=.55; scene.add(m);
  });

  /* --- Island ground: grass with procedural texture, sandy rim --- */
  const grassTex=canvasTex(512,512,(ctx)=>{
    ctx.fillStyle="#4da34e"; ctx.fillRect(0,0,512,512);
    for(let i=0;i<5200;i++){
      ctx.fillStyle=["#57b356","#439546","#63bd5c","#3d8a42"][i%4];
      ctx.fillRect(Math.random()*512,Math.random()*512,3,5);
    }
    for(let i=0;i<130;i++){ ctx.fillStyle="rgba(255,240,180,.5)";
      ctx.fillRect(Math.random()*512,Math.random()*512,2,2); }
  });
  grassTex.wrapS=grassTex.wrapT=THREE.RepeatWrapping; grassTex.repeat.set(7,7);
  const ground=new THREE.Mesh(new THREE.CylinderGeometry(30,34,1.6,56),
    new THREE.MeshStandardMaterial({map:grassTex,roughness:.95}));
  ground.position.set(0,-.8,-2); ground.scale.z=1.18; scene.add(ground);
  const sand=new THREE.Mesh(new THREE.CylinderGeometry(33,37,1.2,56),std(0xf0c98d,.95));
  sand.position.set(0,-1.45,-2); sand.scale.z=1.18; scene.add(sand);

  /* --- Stone path: winding foreground path like image --- */
  const pathPts=[[0,30],[.6,24],[-.4,18],[.8,12],[0,6],[-1,0],[.6,-6],[0,-12],[0,-17]];
  const pathCurve=new THREE.CatmullRomCurve3(pathPts.map(([x,z])=>new THREE.Vector3(x,0,z)));
  for(let i=0;i<=64;i++){
    const p=pathCurve.getPoint(i/64);
    const w=2.5-(i/64)*.9;
    [-w/2.6,0,w/2.6].forEach((off,j)=>{
      if((i+j)%7===3) return;
      const st=new THREE.Mesh(new THREE.CylinderGeometry(.62,.72,.16,9),
        std([0xdccdb2,0xcdbb9c,0xe6d8bc,0xc2ad8a][(i+j)%4],.95,{flatShading:true}));
      st.position.set(p.x+off+(Math.random()-.5)*.22,.05,p.z+(Math.random()-.5)*.3);
      st.scale.set(1.15,1,.92); st.rotation.y=Math.random()*3;
      scene.add(st);
    });
  }
  /* path edge pebbles + lamps + flowers + rocks */
  for(let i=0;i<=16;i++){
    const p=pathCurve.getPoint(i/16);
    if(i%2===0){ scene.add(lamp(p.x-2.1,p.z)); scene.add(lamp(p.x+2.1,p.z-1.6)); }
    scene.add(flowers(p.x-2.9,p.z+.8,7,1.1));
    scene.add(flowers(p.x+2.9,p.z-.6,7,1.1));
    if(i%3===0) scene.add(rock(p.x+(i%2?3.4:-3.4),p.z+1,.8+((i*7)%5)*.16));
    if(i%4===1) scene.add(bush(p.x+(i%2?-3.8:3.8),p.z-1,1));
  }

  /* --- ABOUT HOUSE cottage, left foreground (image) --- */
  const cottage=new THREE.Group();
  const walls=box(5.4,3.1,4.6,0xf3e2c2,0,1.55,0,.9); cottage.add(walls);
  /* timber framing */
  [[-2.68,1.55,2.31],[2.68,1.55,2.31],[0,3.02,2.31]].forEach(([x,y,z],i)=>{
    cottage.add(i<2?box(.22,3.1,.1,0x7a4b22,x,y,z):box(5.5,.24,.1,0x7a4b22,x,y,z));
  });
  const roof=prismRoof(6.6,2.5,5.8,0xa8432f); roof.position.y=3.1; cottage.add(roof);
  const roofTrim=prismRoof(6.75,.5,5.95,0x8a3524); roofTrim.position.y=3.05; cottage.add(roofTrim);
  cottage.add(box(.7,1.7,.7,0xb08a68,1.7,4.6,-.8));           /* chimney */
  const door=box(1.05,2.05,.14,0x6d3f1d,-1.15,1.03,2.36); cottage.add(door);
  cottage.add(ball(.07,0xffd27a,-.78,1.05,2.46));
  /* glowing windows with frames + flower boxes */
  [[1.35,1.85],[-2.0,1.9]].forEach(([x,y])=>{
    cottage.add(box(1.15,1.15,.1,0x7a4b22,x,y,2.34));
    const win=box(.95,.95,.06,0xffd98a,x,y,2.4);
    win.material=new THREE.MeshStandardMaterial({color:0xffd98a,emissive:0xffb36b,emissiveIntensity:.85});
    cottage.add(win);
    cottage.add(box(.07,.95,.07,0x7a4b22,x,y,2.44));
    cottage.add(box(.95,.07,.07,0x7a4b22,x,y,2.44));
    cottage.add(box(1.25,.3,.4,0x8a5a30,x,y-.78,2.45));
  });
  cottage.add(box(3.4,.22,1.3,0xc9a06a,-.4,.11,2.95));       /* porch step */
  cottage.position.set(-11,0,8); cottage.rotation.y=.42;
  scene.add(cottage);
  markClickable(walls,"about"); markClickable(door,"about"); markClickable(roof,"about");
  scene.add(signPost("About House",-6.8,11.8,.35,1.15));
  scene.add(lamp(-7.4,10));
  scene.add(flowers(-8.4,11.4,16,1.6)); scene.add(bush(-14.5,10.5,1.2)); scene.add(bush(-7.6,6.2,1));

  /* --- SKILLS FOREST: pines left + round trees --- */
  const forest=new THREE.Group();
  [[-14,4,1.5],[-16.5,-1,1.8],[-13,-4,1.35],[-17,7,1.25],[-11.5,1,1.1],
   [-15,-8,1.6],[-12,-9.5,1.2],[-18,-5,1.45]].forEach(([x,z,s])=>{
    const t=pineTree(s); t.position.set(x,0,z); forest.add(t);
    markClickable(t.children[1],"skills");
  });
  [[-10.5,-6,1.15],[-16,10.5,1.05],[-8.5,-11,1.2]].forEach(([x,z,s])=>{
    const t=roundTree(s); t.position.set(x,0,z); forest.add(t);
    markClickable(t.children[1],"skills");
  });
  scene.add(forest);
  scene.add(signPost("Skills Forest",-8.6,-2.4,.5,1.05));
  scene.add(flowers(-10,-3.6,14,1.8)); scene.add(rock(-9.4,-6.4,1.1));

  /* --- PROJECT LAB: floating laptop centre (image) --- */
  const laptop=new THREE.Group();
  const lapBase=box(5.6,.34,3.7,0x232a36,0,0,0,.45);
  const kb=box(4.9,.06,2.9,0x39424f,0,.2,.1,.5);
  laptop.add(lapBase,kb);
  for(let r=0;r<4;r++) for(let c=0;c<11;c++)
    laptop.add(box(.34,.05,.4,0x59636f,-2.1+c*.42,.25,-.95+r*.55,.5));
  const screenG=new THREE.Group();
  screenG.add(box(5.6,3.7,.24,0x1a2029,0,1.85,0,.4));
  const codeTex=canvasTex(640,400,(ctx)=>{
    ctx.fillStyle="#0d1b2e"; ctx.fillRect(0,0,640,400);
    ctx.fillStyle="#132a45"; ctx.fillRect(0,0,640,44);
    ["#ff6b5e","#ffd166","#3ddc84"].forEach((c,i)=>{
      ctx.fillStyle=c; ctx.beginPath(); ctx.arc(30+i*34,22,10,0,7); ctx.fill();
    });
    ctx.font="700 120px Consolas,monospace"; ctx.textAlign="center";
    ctx.fillStyle="#ffd166"; ctx.fillText("</>",320,215);
    const cols=["#7ee0ff","#ffd166","#ff9ecb","#9be15d","#c39bff"];
    for(let r=0;r<5;r++){ let x=70+r*36;
      for(let s=0;s<4;s++){ const w=44+((r*37+s*53)%90);
        ctx.fillStyle=cols[(r+s)%5]; ctx.globalAlpha=.9;
        ctx.fillRect(x,262+r*26,w,11); x+=w+16; if(x>540) break; } }
    ctx.globalAlpha=1;
  });
  const screenFace=new THREE.Mesh(new THREE.PlaneGeometry(5.15,3.25),
    new THREE.MeshBasicMaterial({map:codeTex}));
  screenFace.position.set(0,1.85,.14); screenG.add(screenFace);
  screenG.position.set(0,.15,-1.78); screenG.rotation.x=-.16;
  laptop.add(screenG);
  laptop.position.set(0,3.8,-11); laptop.rotation.y=-.32;
  scene.add(laptop); animated.laptop=laptop;
  markClickable(lapBase,"projects"); markClickable(screenFace,"projects");
  /* floating glow ring + rocks under laptop */
  const ring=new THREE.Mesh(new THREE.TorusGeometry(3.4,.09,10,48),
    new THREE.MeshStandardMaterial({color:0xffb36b,emissive:0xff8c3c,emissiveIntensity:1.1}));
  ring.rotation.x=Math.PI/2; ring.position.set(0,.35,-11); scene.add(ring);
  animated.ring=ring;
  scene.add(rock(-3.2,-8.4,1.2)); scene.add(rock(3.4,-13.4,1.4)); scene.add(flowers(3.2,-8,12,1.5));
  scene.add(signPost("Project Lab",-4.2,-6.8,.4,1.05));

  /* --- CERTIFICATE MUSEUM right (classical, image) --- */
  const museum=new THREE.Group();
  museum.add(box(8.4,.7,5.6,0xd9c49a,0,.35,0,.9));            /* plinth */
  museum.add(box(7.6,3.6,4.6,0xf0dfba,0,2.5,0,.9));           /* hall */
  for(let i=0;i<5;i++){                                        /* columns */
    const cx=-3.2+i*1.6;
    museum.add(cyl(.3,.34,3.6,0xf7ecd2,cx,2.5,2.75,12));
    museum.add(box(.85,.3,.85,0xd9c49a,cx,4.42,2.75));
    museum.add(box(.85,.3,.85,0xd9c49a,cx,.62,2.75));
  }
  museum.add(box(8.6,.55,5.9,0xe6d2a4,0,4.75,0,.9));           /* entablature */
  const ped=prismRoof(8.8,1.9,6.1,0xc9a24d); ped.position.y=5.02; museum.add(ped);
  const dome=ball(1.15,0xc9a24d,0,6.6,0); dome.scale.y=.95; museum.add(dome);
  museum.add(cyl(.09,.09,1.1,0x8a6a24,0,7.9,0,8));
  museum.add(ball(.2,0xffd27a,0,8.55,0));
  /* framed certificates between columns */
  [-2.4,-.8,.8,2.4].forEach(x=>{
    museum.add(box(1.15,1.5,.1,0x6d4a1f,x,2.6,2.36));
    museum.add(box(.95,1.3,.06,0xfff6dd,x,2.6,2.42));
    museum.add(ball(.14,0xc9a24d,x,2.25,2.47));
  });
  /* steps */
  [0,1,2].forEach(i=>museum.add(box(5.4-i*.7,.24,1.0,0xe0cda2,0,.12+i*.24,3.6-i*.42,.9)));
  museum.position.set(11.5,0,-6); museum.rotation.y=-.48;
  scene.add(museum);
  museum.children.forEach(c=>{ if(c.isMesh) markClickable(c,"certificates"); });
  scene.add(signPost("Certificate Museum",6.8,-1.4,-.35,1.0));
  scene.add(lamp(7.6,-3.4)); scene.add(flowers(8.2,-.4,12,1.5)); scene.add(bush(15.5,-1.5,1.15));

  /* --- CONTACT BOOTH stall right foreground (image) --- */
  const booth=new THREE.Group();
  booth.add(box(4.6,1.15,2.2,0x8a5a30,0,.58,0,.85));          /* counter */
  booth.add(box(4.9,.18,2.5,0xa06a38,0,1.24,0,.85));
  [[-2.15,1.0],[2.15,1.0],[-2.15,-1.0],[2.15,-1.0]].forEach(([x,z])=>
    booth.add(cyl(.09,.11,3.4,0x6d4520,x,1.7,z,8)));
  /* striped awning */
  const awnTex=canvasTex(512,128,(ctx)=>{
    for(let i=0;i<8;i++){ ctx.fillStyle=i%2?"#fff3dd":"#e2703a"; ctx.fillRect(i*64,0,64,128); }
  });
  const awning=new THREE.Mesh(new THREE.BoxGeometry(5.4,.14,3.2),
    new THREE.MeshStandardMaterial({map:awnTex,roughness:.85}));
  awning.position.set(0,3.55,.25); awning.rotation.x=.22; booth.add(awning);
  booth.add(box(5.4,.5,.08,0xe2703a,0,3.18,1.78));
  /* crates, jars, globe, lanterns on counter */
  booth.add(box(.85,.7,.85,0xb07a42,-1.6,1.7,.3));
  booth.add(box(.7,.55,.7,0xc98d4e,-1.55,2.32,.3));
  [[.2,0xff8c5a],[.85,0x7ee0ff],[1.5,0xffd166]].forEach(([x,c])=>{
    booth.add(cyl(.21,.25,.62,c,x,1.64,.55,12));
    booth.add(cyl(.23,.23,.1,0x6d4520,x,1.99,.55,12));
  });
  const globe=ball(.52,0x4a90c2,1.75,2.05,-.45); booth.add(globe);
  booth.add(ball(.3,0x57b356,1.58,2.2,-.1,true));
  booth.add(cyl(.06,.2,.5,0x6d4520,1.75,1.5,-.45,8));
  [[-2.15,1.0],[2.15,1.0]].forEach(([x,z])=>{
    const lb=ball(.16,0xffd27a,x,3.0,z);
    lb.material=new THREE.MeshStandardMaterial({color:0xffd27a,emissive:0xffb36b,emissiveIntensity:1.5});
    booth.add(lb); animated.lamps.push(lb);
  });
  /* back shelf with books */
  booth.add(box(4.2,.14,.7,0x8a5a30,0,2.2,-.95));
  for(let i=0;i<9;i++)
    booth.add(box(.3,.72,.5,[0xc94f4f,0x4a7ec2,0x57a65a,0xe0a83c,0x8a5fb0][i%5],-1.8+i*.45,2.63,-.95));
  booth.position.set(14,2.6,-15); booth.rotation.y=-.55;
  scene.add(booth);
  booth.children.forEach(c=>{ if(c.isMesh) markClickable(c,"contact"); });
  scene.add(signPost("Contact Booth",10.2,-11.2,-.3,1.1));
  scene.add(lamp(10.8,-13)); scene.add(flowers(11.4,-10.4,14,1.5)); scene.add(bush(17.6,-12.4,1.1));

  /* --- Waterfall cliff right-back (image) --- */
  const cliff=new THREE.Group();
  [[0,4.5,0,5.5,9],[4,3.4,-2,4.2,6.8],[-4.2,3,-1,3.8,6],[1.5,6,-3,4,12]].forEach(([x,y,z,r,h])=>{
    const c=cone(r,h,0x7d7468,x,y,z,7); c.scale.z=.8; cliff.add(c);
  });
  [[-2,8.6,1],[2.5,7.4,-1]].forEach(([x,y,z])=>{
    const t=pineTree(.9); t.position.set(x,y,z); cliff.add(t);
  });
  const fallTex=canvasTex(128,512,(ctx)=>{
    ctx.fillStyle="rgba(170,220,245,.85)"; ctx.fillRect(0,0,128,512);
    for(let i=0;i<46;i++){ ctx.fillStyle=`rgba(255,255,255,${.35+Math.random()*.5})`;
      ctx.fillRect(Math.random()*128,Math.random()*512,3+Math.random()*5,40+Math.random()*90); }
  });
  fallTex.wrapS=fallTex.wrapT=THREE.RepeatWrapping;
  const fall=new THREE.Mesh(new THREE.PlaneGeometry(2.6,10.5),
    new THREE.MeshBasicMaterial({map:fallTex,transparent:true,opacity:.88,side:THREE.DoubleSide}));
  fall.position.set(-.6,4.6,3.4); fall.rotation.x=.1; cliff.add(fall);
  animated.waterfall=fallTex;
  const pool=new THREE.Mesh(new THREE.CylinderGeometry(3.2,3.6,.35,24),std(0x5fb6d9,.3));
  pool.position.set(-.6,.1,5.2); cliff.add(pool);
  cliff.position.set(21.5,0,-7); cliff.rotation.y=-.5;
  scene.add(cliff);

  /* --- Palms + extra trees framing scene --- */
  [[-19,13,1.2],[16.5,6,1.1],[-20,-6,1.3],[19,-8,1.0],[-7,-16,1.15],[7,-15,1.05]].forEach(([x,z,s])=>{
    const p=palmTree(s); p.position.set(x,0,z); scene.add(p);
  });
  [[15,14,1.1],[-15,16,1.0],[13,-13,1.2],[-13,-14,1.1]].forEach(([x,z,s])=>{
    const t=roundTree(s); t.position.set(x,0,z); scene.add(t);
  });
  scene.add(rock(-4.6,19,1.3)); scene.add(rock(5.2,20.5,1.0)); scene.add(rock(-6.4,6,0.9));
  scene.add(flowers(-4.2,21,16,1.7)); scene.add(flowers(4.4,17.5,14,1.6));

  addExtras();
  addClouds();
}

function addExtras(){
  /* wooden fence along path near entrance */
  [[-2.6,22],[2.6,22],[-2.8,15],[2.8,15],[-2.6,8],[2.7,8]].forEach(([x,z])=>{
    scene.add(cyl(.06,.07,1.0,0x7a4b22,x,.5,z,7));
    scene.add(ball(.09,0x8a5a30,x,1.02,z));
  });
  [[-2.7,18.5],[2.7,18.5],[-2.75,11.5],[2.75,11.5]].forEach(([x,z])=>{
    const rail=box(.09,.12,7,0x8a5a30,x,.78,z); scene.add(rail);
    const rail2=box(.09,.12,7,0x8a5a30,x,.45,z); scene.add(rail2);
  });
  /* grass tufts scattered */
  for(let i=0;i<90;i++){
    const a=Math.random()*Math.PI*2, r=4+Math.random()*22;
    const x=Math.cos(a)*r, z=-2+Math.sin(a)*r*1.1;
    if(Math.abs(x)<2.4) continue;
    const tuft=cone(.22,.55,[0x3d9a46,0x57b356,0x2e8a45][i%3],x,.26,z,6);
    scene.add(tuft);
  }
  /* butterflies */
  const bcols=[0xff9ecb,0xffd166,0x7ee0ff,0xc39bff,0xff8c5a];
  for(let i=0;i<7;i++){
    const b=new THREE.Group();
    [-1,1].forEach(side=>{
      const wing=new THREE.Mesh(new THREE.CircleGeometry(.17,10),
        new THREE.MeshBasicMaterial({color:bcols[i%5],side:THREE.DoubleSide}));
      wing.position.x=side*.15; wing.rotation.x=-Math.PI/2.6;
      wing.name=side<0?"wl":"wr"; b.add(wing);
    });
    b.userData={cx:(Math.random()-.5)*16, cz:4+Math.random()*16, ph:Math.random()*7, r:1.6+Math.random()*2};
    scene.add(b); animated.butterflies.push(b);
  }
  /* birds circling high */
  for(let i=0;i<6;i++){
    const bird=new THREE.Group();
    [-1,1].forEach(side=>{
      const wing=box(.85,.05,.26,0x333a4a,side*.45,0,0);
      wing.name=side<0?"wl":"wr"; bird.add(wing);
    });
    bird.add(ball(.16,0x454f63,0,0,0));
    bird.userData={ph:i*1.05, r:26+i*3, h:19+i*1.4, sp:.05+i*.008};
    scene.add(bird); animated.birds.push(bird);
  }
  /* stars (night) */
  const starGeo=new THREE.BufferGeometry();
  const pts=[];
  for(let i=0;i<700;i++){
    const a=Math.random()*Math.PI*2, e=Math.random()*Math.PI*.48+.06, R=200;
    pts.push(Math.cos(a)*Math.cos(e)*R, Math.sin(e)*R, Math.sin(a)*Math.cos(e)*R);
  }
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts,3));
  const stars=new THREE.Points(starGeo,new THREE.PointsMaterial({color:0xffffff,size:1.5,sizeAttenuation:false,transparent:true,opacity:0,fog:false}));
  stars.name="stars"; scene.add(stars); animated.stars=stars;
  /* moon (night) */
  const moon=new THREE.Mesh(new THREE.SphereGeometry(4,20,14),
    new THREE.MeshBasicMaterial({color:0xf4f0dc,fog:false}));
  moon.position.set(38,34,-110); moon.name="moon"; moon.visible=false; scene.add(moon);
}

function makeLabels(){
  addLabel("About House",-11,7.8,8);
  addLabel("Skills Forest",-14,7.2,-4);
  addLabel("Project Lab",0,8.6,-11);
  addLabel("Certificate Museum",11.5,10.2,-6);
  addLabel("Contact Booth",14,8.6,-15);
}
function addLabel(text,x,y,z){
  const canvas=document.createElement("canvas");
  canvas.width=512; canvas.height=112;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="rgba(255,250,240,.94)";
  if(ctx.roundRect){ ctx.beginPath(); ctx.roundRect(56,14,400,84,42); ctx.fill(); }
  else ctx.fillRect(56,14,400,84);
  ctx.fillStyle="#e2703a"; ctx.beginPath(); ctx.arc(104,56,13,0,7); ctx.fill();
  ctx.font="700 37px -apple-system,Segoe UI,Roboto,Arial,sans-serif";
  ctx.fillStyle="#33302a"; ctx.textAlign="center"; ctx.textBaseline="middle";
  ctx.fillText(text,272,58);
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({
    map:new THREE.CanvasTexture(canvas),transparent:true,depthTest:false}));
  sprite.position.set(x,y,z); sprite.scale.set(4.1,0.9,1);
  sprite.renderOrder=5;
  scene.add(sprite); labels.push(sprite);
}
function addClouds(){
  const spots=[[-26,20,-42],[14,23,-55],[34,18,-30],[-40,16,-18],[2,26,-70],[-12,22,-60]];
  spots.forEach(([x,y,z],idx)=>{
    const cloud=new THREE.Group();
    [[0,0,0,3.2],[3.2,-.5,0,2.2],[-3.2,-.5,0,2.3],[1.4,.8,0,2.0]].forEach(([cx,cy,cz,r])=>{
      const puff=new THREE.Mesh(new THREE.SphereGeometry(r,16,12),
        new THREE.MeshStandardMaterial({color:idx%2?0xffd9c9:0xffe9dd,roughness:1,transparent:true,opacity:.92}));
      puff.position.set(cx,cy,cz); puff.scale.y=.5; cloud.add(puff);
    });
    cloud.position.set(x,y,z);
    scene.add(cloud); animated.clouds.push(cloud);
  });
}

let down=false,lastX=0,lastY=0,downMoved=0;
function setupMouseControls(){
  const canvas = renderer.domElement;
  canvas.style.touchAction = "none";
  canvas.addEventListener("pointerdown",e=>{down=true;downMoved=0;lastX=e.clientX;lastY=e.clientY;});
  window.addEventListener("pointerup",()=>{ setTimeout(()=>down=false,0); });
  window.addEventListener("pointermove",e=>{
    if(!down) return;
    const dx = e.clientX-lastX;
    const dy = e.clientY-lastY;
    lastX=e.clientX; lastY=e.clientY;
    downMoved += Math.abs(dx)+Math.abs(dy);
    lookYaw = Math.max(-1.1, Math.min(1.1, lookYaw - dx*.004));
    if (e.pointerType === "touch") {
      /* swipe up travels forward, swipe down travels back */
      setTargetProgress(targetProgress + dy*.00045);
    } else {
      lookPitch = Math.max(-.45, Math.min(.45, lookPitch - dy*.003));
    }
  });
  window.addEventListener("wheel",e=>{
    if (e.target.closest("#panel, #imageModal, #tourCard, #zoneCard")) return;
    setTargetProgress(targetProgress + e.deltaY*.00032);
  }, {passive:true});
  window.addEventListener("keydown",e=>{
    if (e.target.closest("input, textarea, select")) return;
    keysDown[e.key.toLowerCase()] = true;
    if (["arrowup","arrowdown","arrowleft","arrowright"," "].includes(e.key.toLowerCase())) e.preventDefault();
  });
  window.addEventListener("keyup",e=>{ keysDown[e.key.toLowerCase()] = false; });
}
function setTargetProgress(p){
  targetProgress = Math.max(0, Math.min(1, p));
  travelAnim = null;
}
function nearestStopIndex(p){
  let best=0, bd=1e9;
  STOPS.forEach((_,i)=>{ const d=Math.abs(stopProgress(i)-p); if(d<bd){bd=d;best=i;} });
  return best;
}
function stepZone(dir){
  const cur = nearestStopIndex(targetProgress);
  const next = Math.max(0, Math.min(STOPS.length-1, cur+dir));
  travelTo(stopProgress(next));
}
function travelTo(p, onDone){
  travelAnim = {from:targetProgress, to:p, start:performance.now(), dur:1600, onDone};
}
function updateTravelUI(){
  const fill = document.getElementById("travelFill");
  if (fill) fill.style.width = (progress*100).toFixed(1) + "%";
  const idx = nearestStopIndex(progress);
  const label = document.getElementById("travelLabel");
  if (label) label.textContent = "Now: " + STOPS[idx].label + (idx>0 ? "  ·  " + idx + " / " + (STOPS.length-1) : "");
  /* minimap player dot interpolated between stop coords */
  const seg = Math.min(STOPS.length-2, Math.floor(progress*(STOPS.length-1)));
  const f = progress*(STOPS.length-1) - seg;
  const a = STOPS[seg].mm, b = STOPS[seg+1].mm;
  const dot = document.getElementById("mmPlayer");
  if (dot){ dot.style.left = (a[0]+(b[0]-a[0])*f)+"%"; dot.style.top = (a[1]+(b[1]-a[1])*f)+"%"; }
  const zone = STOPS[idx].zone;
  document.querySelectorAll("[data-mm]").forEach(d=>d.classList.toggle("active", d.dataset.mm===zone));
  document.querySelectorAll(".zone-nav [data-zone], .minimap-legend [data-zone]").forEach(btn=>{
    btn.classList.toggle("active", btn.dataset.zone===zone);
  });
  document.body.classList.toggle("travelling", progress > 0.015);
  /* arrival card */
  if (zone && Math.abs(stopProgress(idx)-progress) < 0.012) {
    if (arrivedZone !== zone) { arrivedZone = zone; showZoneCard(zone, idx); }
  } else if (!zone || Math.abs(stopProgress(idx)-progress) >= 0.03) {
    if (arrivedZone && Math.abs(stopProgress(idx)-progress) >= 0.03) arrivedZone = null;
  }
}
function showZoneCard(zone, idx){
  cardZone = zone;
  document.getElementById("zoneStep").textContent = "You arrived · " + idx + " / " + (STOPS.length-1);
  document.getElementById("zoneTitle").textContent = ZONES[zone].title;
  document.getElementById("zoneText").textContent = ZONES[zone].caption;
  document.getElementById("zoneCard").hidden = false;
}
function hideZoneCard(){
  const card = document.getElementById("zoneCard");
  if (card) card.hidden = true;
}

function setupClicks(){
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  window.addEventListener("click", e=>{
    if(down || downMoved > 6) return;
    if(e.target.closest("button, a, #panel, #imageModal, #topBar, #minimap, #travelBar, #zoneCard, #hero")) return;
    mouse.x = (e.clientX/window.innerWidth)*2-1;
    mouse.y = -(e.clientY/window.innerHeight)*2+1;
    ray.setFromCamera(mouse,camera);
    const hit = ray.intersectObjects(clickable, true)[0];
    if(hit) openSection(hit.object.userData.type);
  });
}

function openSection(type){
  if(type==="about") return showPanel("About Me", `
    <img class="profile" src="${portfolioData.about.photo}" alt="Sreejith S" onerror="this.style.display='none'">
    <div class="card"><h3>${portfolioData.about.name}</h3>
    <p>${portfolioData.about.degree} - ${portfolioData.about.year}</p>
    <p>${portfolioData.about.college}</p><p>${portfolioData.about.location}</p>
    <p>${portfolioData.about.goal}</p></div>
    <p>${portfolioData.about.intro}</p>
  `);

  if(type==="skills") return showPanel("Skills Forest", `
    <ul class="badges">${portfolioData.skills.map(s=>`<li class="badge">${s}</li>`).join("")}</ul>
  `);

  if(type==="projects") return showPanel("Featured Projects", portfolioData.projects.map(p=>`
    <div class="card project-card"><h3>${p.name}</h3>
    ${p.desc?`<p>${p.desc}</p>`:""}
    ${p.tag?`<p class="project-tag">${p.tag}</p>`:""}
    ${p.note?`<p class="project-note">${p.note}</p>`:""}
    ${p.live?`<a class="live-link" href="${p.live}" target="_blank" rel="noopener noreferrer">Live Link &#8599;</a>`:""}
    ${p.github?`<a href="${p.github}" target="_blank" rel="noopener noreferrer">Open Page</a>`:""}
    </div>`).join(""));

  if(type==="certificates") return showPanel("Certificate Museum", `
    <div class="cert-grid">${portfolioData.certificates.map(c=>`
      <button type="button" class="card cert" onclick="openImage('${c.img}')" aria-label="View ${c.title} certificate">
        <img src="${c.img}" alt="" onerror="this.style.display='none'">
        <strong>${c.title}</strong>
      </button>`).join("")}</div>
  `);

  if(type==="contact") return showPanel("Contact Booth", `
    <div class="card"><h3>Email</h3><a href="mailto:${portfolioData.contact.email}">${portfolioData.contact.email}</a></div>
    <div class="card"><h3>GitHub</h3><a target="_blank" rel="noopener noreferrer" href="${portfolioData.contact.github}">${portfolioData.contact.github}</a></div>
    <div class="card"><h3>LinkedIn</h3><a target="_blank" rel="noopener noreferrer" href="${portfolioData.contact.linkedin}">LinkedIn Profile</a></div>
    <div class="card"><h3>Main Portfolio</h3><a target="_blank" rel="noopener noreferrer" href="https://sreejithsureshkumar7-sketch.github.io/sreejith-s-portfolio/">Open main portfolio</a></div>
  `);
}

function showPanel(title, html){
  document.getElementById("panelTitle").innerHTML = title;
  document.getElementById("panelContent").innerHTML = html;
  document.getElementById("panel").style.display = "block";
}
function closePanel(){ document.getElementById("panel").style.display = "none"; }
function openImage(src){
  document.getElementById("modalImage").src = src;
  document.getElementById("imageModal").style.display = "grid";
}
window.openImage = openImage;

function goToZone(type, open){
  const idx = STOPS.findIndex(s=>s.zone===type);
  if (idx < 0) return;
  hideZoneCard();
  travelTo(stopProgress(idx), open ? ()=>openSection(type) : null);
}
function resetView(){
  endTour();
  closePanel();
  hideZoneCard();
  arrivedZone = null;
  lookYaw = 0; lookPitch = 0;
  travelTo(0);
}
function startTour(){
  tourIndex = 0;
  showTourStep();
}
function showTourStep(){
  const type = TOUR_ORDER[tourIndex];
  const zone = ZONES[type];
  document.getElementById("tourCard").hidden = false;
  document.getElementById("tourStep").textContent = "Guided Tour · " + (tourIndex+1) + " / " + TOUR_ORDER.length;
  document.getElementById("tourTitle").textContent = zone.title;
  document.getElementById("tourText").textContent = zone.caption;
  document.getElementById("tourNext").innerHTML = tourIndex === TOUR_ORDER.length-1 ? "Finish" : "Next &rarr;";
  goToZone(type, false);
}
function nextTourStep(){
  if (tourIndex >= TOUR_ORDER.length-1) { const last = TOUR_ORDER[tourIndex]; endTour(); openSection(last); return; }
  tourIndex++;
  showTourStep();
}
function endTour(){
  tourIndex = -1;
  const card = document.getElementById("tourCard");
  if (card) card.hidden = true;
}

function toggleNight(){
  isNight = !isNight;
  scene.background = new THREE.Color(isNight ? 0x0b1030 : 0xe88ca0);
  scene.fog.color = new THREE.Color(isNight ? 0x141a3d : 0xf2a37e);
  const sky = scene.getObjectByName("skyDome");
  if (sky) sky.visible = !isNight;
  const sunBall = scene.getObjectByName("sunBall");
  if (sunBall) sunBall.visible = !isNight;
  const sunGlow = scene.getObjectByName("sunGlow");
  if (sunGlow) sunGlow.visible = !isNight;
  if (animated.stars) animated.stars.material.opacity = isNight ? .95 : 0;
  const moon = scene.getObjectByName("moon");
  if (moon) moon.visible = isNight;
  document.body.classList.toggle("night", isNight);
  document.getElementById("nightBtn").setAttribute("aria-pressed", String(isNight));
}

function animate(){
  requestAnimationFrame(animate);
  const t = performance.now()*.001;
  /* keyboard travel */
  const fwd = (keysDown["w"]||keysDown["arrowup"]) ? 1 : 0;
  const back = (keysDown["s"]||keysDown["arrowdown"]) ? 1 : 0;
  if (fwd || back) setTargetProgress(targetProgress + (fwd-back)*.0016);
  if (keysDown["a"]||keysDown["arrowleft"]) lookYaw = Math.min(1.1, lookYaw + .02);
  if (keysDown["d"]||keysDown["arrowright"]) lookYaw = Math.max(-1.1, lookYaw - .02);
  /* animated fast-travel */
  if (travelAnim) {
    const k = Math.min(1, (performance.now()-travelAnim.start)/travelAnim.dur);
    const ease = k<.5 ? 4*k*k*k : 1 - Math.pow(-2*k+2,3)/2;
    targetProgress = travelAnim.from + (travelAnim.to - travelAnim.from)*ease;
    if (k >= 1) { const done = travelAnim.onDone; travelAnim = null; if (done) done(); }
  }
  /* smooth follow */
  progress += (targetProgress - progress) * .07;
  if (Math.abs(targetProgress-progress) < .00005) progress = targetProgress;
  if (camCurve && lookCurve) {
    const pos = camCurve.getPoint(progress);
    pos.y += Math.sin(t*1.6)*.06; /* gentle travel bob */
    camera.position.copy(pos);
    const look = lookCurve.getPoint(progress);
    const dir = look.clone().sub(pos).normalize();
    dir.applyAxisAngle(new THREE.Vector3(0,1,0), lookYaw);
    const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0,1,0)).normalize();
    dir.applyAxisAngle(side, lookPitch);
    camera.lookAt(pos.clone().add(dir));
  }
  if (animated.waterfall) animated.waterfall.offset.y = -(t*.55 % 1);
  if (animated.sea) animated.sea.offset.x = Math.sin(t*.05)*.02;
  if (animated.pins) animated.pins.forEach(p=>{ p.position.y=p.userData.baseY+Math.sin(t*1.6+p.userData.ph)*.22; });
  if (animated.laptop) { animated.laptop.position.y = 3.8 + Math.sin(t*1.1)*.28;
    animated.laptop.rotation.y = -.32 + Math.sin(t*.5)*.07; }
  if (animated.ring) animated.ring.rotation.z = t*.4;
  animated.clouds.forEach((c,i)=>{ c.position.x += Math.sin(t*.05+i)*.004; });
  animated.lamps.forEach((l,i)=>{ l.material.emissiveIntensity = 1.35 + Math.sin(t*3+i*1.7)*.3; });
  updateTravelUI();
  labels.forEach((l,i)=>{ l.position.y += Math.sin(t+i)*.002; });
  animated.birds.forEach(b=>{
    const u=b.userData, a=t*u.sp+u.ph;
    b.position.set(Math.cos(a)*u.r, u.h+Math.sin(t*.7+u.ph)*.8, -14+Math.sin(a)*u.r*.7);
    b.rotation.y=-a;
    const flap=Math.sin(t*7+u.ph)*.55;
    b.children.forEach(w=>{ if(w.name==="wl") w.rotation.z=flap; if(w.name==="wr") w.rotation.z=-flap; });
  });
  animated.butterflies.forEach(b=>{
    const u=b.userData;
    b.position.set(u.cx+Math.cos(t*.45+u.ph)*u.r, 1.15+Math.sin(t*1.7+u.ph)*.4, u.cz+Math.sin(t*.45+u.ph)*u.r);
    b.rotation.y=-(t*.45+u.ph);
    const flap=Math.sin(t*16+u.ph)*.9;
    b.children.forEach(w=>{ if(w.name==="wl") w.rotation.y=flap; if(w.name==="wr") w.rotation.y=-flap; });
  });
  renderer.render(scene,camera);
}

function onResize(){
  camera.aspect = window.innerWidth/window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

startIsland();

/* ===== Design-image match layer: numbered pins, dotted path, dock, free CC0 GLB models (Kenney) ===== */
function pinSprite(num,color){
  const c=document.createElement("canvas"); c.width=c.height=192;
  const x=c.getContext("2d");
  x.shadowColor=color; x.shadowBlur=26;
  x.fillStyle=color;
  x.beginPath(); x.arc(96,78,58,0,7); x.fill();
  x.beginPath(); x.moveTo(62,118); x.lineTo(130,118); x.lineTo(96,182); x.closePath(); x.fill();
  x.shadowBlur=0; x.fillStyle="#fff";
  x.beginPath(); x.arc(96,78,46,0,7); x.fill();
  x.fillStyle=color; x.font="800 64px Arial"; x.textAlign="center"; x.textBaseline="middle";
  x.fillText(String(num),96,82);
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthTest:false}));
  sp.scale.set(1.7,1.7,1); sp.renderOrder=6; return sp;
}
function addDesignLayer(){
  /* numbered glowing pins 1-5 like explore board */
  const pins=[[1,"#ff7a1a",-11,9.8,8],[2,"#22c55e",-14,9.2,-4],[3,"#8b5cf6",0,10.6,-11],
              [4,"#f59e0b",11.5,12.2,-6],[5,"#ec4899",14,10.6,-15]];
  animated.pins=[];
  pins.forEach(([n,col,x,y,z])=>{ const p=pinSprite(n,col); p.position.set(x,y,z);
    p.userData={baseY:y,ph:n*1.3}; scene.add(p); animated.pins.push(p); });
  /* dotted glowing travel path */
  const pts=[[0,30],[.6,24],[-.4,18],[.8,12],[0,6],[-1,0],[.6,-6],[0,-12],[0,-17]];
  const curve=new THREE.CatmullRomCurve3(pts.map(([x,z])=>new THREE.Vector3(x,.32,z)));
  for(let i=0;i<=90;i++){ const p=curve.getPoint(i/90);
    const d=new THREE.Mesh(new THREE.SphereGeometry(.13,10,8),
      new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xffd9a0,emissiveIntensity:1.4}));
    d.position.copy(p); scene.add(d); }
  /* rolling green hills behind zones */
  [[-22,-14,9,3.2],[20,-20,11,4],[-24,2,8,2.6],[24,0,9,3],[0,-26,13,3.6]].forEach(([x,z,r,h])=>{
    const hill=ball(r,0x4da34e,x,-r+h,z,true); hill.scale.y=.55; scene.add(hill); });
  /* wooden dock at entrance (image START) + posts */
  const dock=new THREE.Group();
  for(let i=0;i<9;i++) dock.add(box(2.6,.16,.95,i%2?0x9a6a3c:0x8a5a30,0,.28,i*1.02));
  [[-1.15,0],[1.15,0],[-1.15,4],[1.15,4],[-1.15,8],[1.15,8]].forEach(([x,z])=>
    dock.add(cyl(.11,.13,1.5,0x6d4520,x,-.25,z,8)));
  dock.position.set(-9,0,27); dock.rotation.y=.85; scene.add(dock);
  const startSign=signPost("START",-6.2,25.2,.4,1.1); scene.add(startSign);
  /* --- v2 composition: booth hill, cliff coast ring, denser nature --- */
  const boothHill=ball(7.5,0x4da34e,14,-4.9,-15,true); boothHill.scale.y=.62; scene.add(boothHill);
  const boothRock=ball(8.2,0x8d8578,14,-6.4,-15,true); boothRock.scale.y=.55; scene.add(boothRock);
  for(let i=0;i<46;i++){ /* cliff/coast rocks around island rim */
    const a=(i/46)*Math.PI*2, rx=Math.cos(a)*29.5, rz=-2+Math.sin(a)*34.5;
    if(rz>24 && rx>-14 && rx<2) continue; /* keep dock cove open */
    const r=rock(rx,rz,.9+((i*13)%7)*.22); r.position.y=-.15; scene.add(r);
  }
  for(let i=0;i<70;i++){ /* denser trees/flowers/rocks, deterministic-ish scatter */
    const a=i*2.39996, rad=6+((i*37)%21), x=Math.cos(a)*rad, z=-3+Math.sin(a)*rad*1.12;
    if(Math.abs(x)<3.2 || z>23) continue;
    if(i%3===0){ const t=i%2?pineTree(.8+((i*7)%5)*.14):roundTree(.75+((i*5)%4)*.14);
      t.position.set(x,0,z); scene.add(t); }
    else if(i%3===1) scene.add(flowers(x,z,6,1.0));
    else scene.add(bush(x,z,.8+((i*3)%4)*.16));
  }
  [[-20,18],[18,16],[-22,-2],[22,4],[-6,-20],[6,20]].forEach(([x,z])=>scene.add(flowers(x,z,18,2.0)));
  loadIslandModels();
}
function b64ToBuffer(b64){
  const bin=atob(b64), buf=new ArrayBuffer(bin.length), view=new Uint8Array(buf);
  for(let i=0;i<bin.length;i++) view[i]=bin.charCodeAt(i);
  return buf;
}
function placeModel(loader,name,targetH,x,y,z,ry,zone){
  const data=window.ISLAND_MODELS && window.ISLAND_MODELS[name];
  if(!data||!loader) return;
  try{
    loader.parse(b64ToBuffer(data),"",gltf=>{
      const inner=gltf.scene;
      const bb=new THREE.Box3().setFromObject(inner);
      const size=new THREE.Vector3(); bb.getSize(size);
      const sc=targetH/Math.max(size.y,.001);
      inner.scale.setScalar(sc);
      inner.position.set(-(bb.min.x+bb.max.x)/2*sc, -bb.min.y*sc, -(bb.min.z+bb.max.z)/2*sc);
      const obj=new THREE.Group(); obj.add(inner);
      obj.position.set(x,y,z); obj.rotation.y=ry||0;
      obj.traverse(m=>{ if(m.isMesh){ m.castShadow=shadowsOk; m.receiveShadow=true;
        if(zone) markClickable(m,zone); }});
      scene.add(obj);
    },err=>console.warn("Model "+name+" failed, procedural fallback kept",err));
  }catch(e){ console.warn("Model "+name+" error",e); }
}
function loadIslandModels(){
  if(typeof THREE.GLTFLoader==="undefined"){ console.warn("GLTFLoader unavailable, procedural world only"); return; }
  const loader=new THREE.GLTFLoader();
  /* About: real Kenney house beside cottage + fence + planter */
  placeModel(loader,"house",5.2,-17.5,0,10.5,.7,"about");
  placeModel(loader,"fence",1.1,-6,0,16.5,.2,null);
  placeModel(loader,"planter",1.0,-5.8,0,10.5,0,null);
  placeModel(loader,"bench",1.0,-4.6,0,20.5,.4,null);
  /* Skills forest: real pine models */
  [[-12.5,6.5,4.6],[-15.5,2,5.6],[-11,-2,4.2],[-17,-10,5.2],[-9.5,-8,3.8]].forEach(([x,z,h],i)=>
    placeModel(loader,i%2?"treeHigh":"tree",h,x,0,z,i*.8,"skills"));
  placeModel(loader,"treeLarge",4.6,-18.5,0,9,.5,"skills");
  placeModel(loader,"rocks",1.6,-8,0,2.5,.6,null);
  placeModel(loader,"plant",1.2,-7.5,0,-5,0,null);
  /* Project Lab: computer console + hologram props under laptop */
  placeModel(loader,"computer",2.0,4.2,0,-9.2,-.6,"projects");
  placeModel(loader,"flowers",1.1,-2.6,0,-8.5,0,null);
  /* Museum: castle tower + columns + gate */
  placeModel(loader,"tower",7.5,17.5,0,-9.5,-.4,"certificates");
  placeModel(loader,"column",3.6,7.2,0,-8.8,0,"certificates");
  placeModel(loader,"gate",3.4,6.4,0,-3.4,.9,"certificates");
  /* Contact booth: fruit stand + awning + barrels */
  placeModel(loader,"fruitStand",2.2,17.8,2.6,-13.2,-.7,"contact");
  placeModel(loader,"awning",1.4,17.8,4.7,-13.2,-.7,null);
  placeModel(loader,"barrel",1.1,10.6,2.6,-16.8,0,null);
  placeModel(loader,"barrel",1.1,11.4,2.6,-17.4,.8,null);
  /* Sea + dock boats, bridge, windmill hill */
  placeModel(loader,"boatSail",4.2,-16,-.4,30,.8,null);
  placeModel(loader,"boatHouse",3.4,16,-.4,30,-.9,null);
  placeModel(loader,"boatSail",5.5,-30,-.4,-46,1.2,null);
  placeModel(loader,"bridge",2.2,4.8,0,24.5,1.35,null);
  placeModel(loader,"windmill",6.5,-21,1.2,-16,.6,null);
  placeModel(loader,"rocks",2.4,15,0,3,.4,null);
  placeModel(loader,"flowers",1.2,11.8,2.6,-11.6,0,null);
  placeModel(loader,"plant",1.3,17.2,2.6,-17.5,0,null);
}
