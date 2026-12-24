let scene, camera, renderer;
let clickable = [];
let isNight = false;
const labels = [];

const ZONES = {
  about:{title:"About House", caption:"This is my About House — who I am, my college and what I build.", mm:[46,42]},
  skills:{title:"Skills Forest", caption:"The Skills Forest — the languages and tools I work with.", mm:[72,26]},
  projects:{title:"Project Lab", caption:"The Project Lab — my flagship apps, games and websites with live links.", mm:[70,52]},
  certificates:{title:"Certificate Museum", caption:"The Certificate Museum — my real internship and workshop certificates.", mm:[22,52]},
  contact:{title:"Contact Booth", caption:"The Contact Booth — email, GitHub and LinkedIn to reach me.", mm:[46,76]}
};
const TOUR_ORDER = ["about","skills","projects","certificates","contact"];
/* Travel path: camera stops + look targets, entrance first, then the 5 zones */
const STOPS = [
  {zone:null, label:"Island Entrance", cam:[0,6.5,23], look:[0,2,0], mm:[46,92]},
  {zone:"about", label:"About House", cam:[0,3.4,9.5], look:[0,2.2,0], mm:[46,42]},
  {zone:"skills", label:"Skills Forest", cam:[14.5,3.6,-1], look:[9.5,2,-6.5], mm:[72,26]},
  {zone:"projects", label:"Project Lab", cam:[13.5,3.2,7.5], look:[8,1.6,1.8], mm:[70,52]},
  {zone:"certificates", label:"Certificate Museum", cam:[-13.5,3.2,7.5], look:[-8,2,1.5], mm:[22,52]},
  {zone:"contact", label:"Contact Booth", cam:[0,3.6,-15.5], look:[0,2.6,-9], mm:[46,76]}
];
let tourIndex = -1;
let camCurve = null, lookCurve = null;
let progress = 0, targetProgress = 0;      /* 0..1 along the travel path */
let lookYaw = 0, lookPitch = 0;            /* drag-to-look offsets */
let travelAnim = null;
let arrivedZone = null, cardZone = null;
const keysDown = {};
const stopProgress = i => i / (STOPS.length - 1);

try {
  if (typeof THREE === "undefined") throw new Error("Three.js unavailable");
  setLoadProgress(25);
  init();
  setLoadProgress(80);
  animate();
  setLoadProgress(100);
} catch (err) {
  showFallback();
}

function setLoadProgress(pct){
  const bar = document.getElementById("loaderBar");
  const label = document.getElementById("loaderPct");
  if (bar) bar.style.width = pct + "%";
  if (label) label.textContent = pct + "%";
}
function showFallback(){
  const loader = document.getElementById("loader");
  if (loader) loader.style.display = "none";
  const fb = document.getElementById("fallback");
  if (fb) fb.hidden = false;
}

function init(){
  const canvas = document.getElementById("bg");
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x7a4a8f);
  scene.fog = new THREE.Fog(0xc96f6a, 30, 95);

  camera = new THREE.PerspectiveCamera(60, window.innerWidth/window.innerHeight, 0.1, 1000);
  camera.position.set(STOPS[0].cam[0], STOPS[0].cam[1], STOPS[0].cam[2]);

  renderer = new THREE.WebGLRenderer({canvas, antialias:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  const hemi = new THREE.HemisphereLight(0xffd9b0, 0x3a2c5b, 1.55);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffb36b, 2.0);
  sun.position.set(12, 20, 8);
  scene.add(sun);

  camCurve = new THREE.CatmullRomCurve3(STOPS.map(s=>new THREE.Vector3(...s.cam)), false, "catmullrom", 0.35);
  lookCurve = new THREE.CatmullRomCurve3(STOPS.map(s=>new THREE.Vector3(...s.look)), false, "catmullrom", 0.35);
  makeWorld();
  makeLabels();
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

function makeWorld(){
  // Sunset sky dome (orange horizon to purple top)
  const skyCanvas = document.createElement("canvas");
  skyCanvas.width = 16; skyCanvas.height = 256;
  const sctx = skyCanvas.getContext("2d");
  const grad = sctx.createLinearGradient(0,0,0,256);
  grad.addColorStop(0,"#3b2a6d"); grad.addColorStop(.45,"#8a4a8f");
  grad.addColorStop(.72,"#e2705f"); grad.addColorStop(1,"#ffb36b");
  sctx.fillStyle = grad; sctx.fillRect(0,0,16,256);
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(160, 24, 16),
    new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(skyCanvas), side:THREE.BackSide, fog:false})
  );
  sky.name = "skyDome";
  scene.add(sky);
  const sunBall = mesh(new THREE.SphereGeometry(4,24,16), 0xffd27a, true);
  sunBall.position.set(-38, 10, -70);
  sunBall.name = "sunBall";
  scene.add(sunBall);

  // Ocean
  const ocean = new THREE.Mesh(
    new THREE.CylinderGeometry(55,55,1,96),
    new THREE.MeshStandardMaterial({color:0x2c4a8f, roughness:.42, metalness:.05})
  );
  ocean.position.y = -3.8;
  scene.add(ocean);

  // Island layers
  const sand = new THREE.Mesh(new THREE.CylinderGeometry(16,18,2.1,80), new THREE.MeshStandardMaterial({color:0xf2b879, roughness:.9}));
  sand.position.y = -2;
  scene.add(sand);

  const grass = new THREE.Mesh(new THREE.CylinderGeometry(14,15.5,1.05,80), new THREE.MeshStandardMaterial({color:0x29a64a, roughness:.85}));
  grass.position.y = -0.75;
  scene.add(grass);

  // House
  const house = new THREE.Group();
  const base = mesh(new THREE.BoxGeometry(5,3.2,4.4), 0xc58a4a);
  base.position.y = 1.15;
  const roof = mesh(new THREE.ConeGeometry(4.3,2.4,4), 0x7b2d26);
  roof.rotation.y = Math.PI/4;
  roof.position.y = 3.9;
  const door = mesh(new THREE.BoxGeometry(1.15,1.9,.18), 0x4a2418);
  door.position.set(0,.45,2.25);
  house.add(base, roof, door);
  house.position.set(0,0,0);
  scene.add(house);
  markClickable(base, "about");
  markClickable(door, "about");

  // Project laptop
  const laptop = new THREE.Group();
  const lapBase = mesh(new THREE.BoxGeometry(3.2,.22,2.1), 0x141922);
  const screen = mesh(new THREE.BoxGeometry(3.1,2,.18), 0x0b1220);
  screen.position.set(0,1.15,-.95);
  screen.rotation.x = -0.25;
  const screenLight = mesh(new THREE.BoxGeometry(2.65,1.55,.05), 0x00c8ff, true);
  screenLight.position.set(0,1.15,-1.055);
  screenLight.rotation.x = -0.25;
  laptop.add(lapBase, screen, screenLight);
  laptop.position.set(8,.35,1.8);
  laptop.rotation.y = -0.7;
  scene.add(laptop);
  markClickable(screen, "projects");
  markClickable(screenLight, "projects");

  // Certificate museum
  const museum = new THREE.Group();
  const wall = mesh(new THREE.BoxGeometry(6,3.5,.35), 0xd9b34c);
  wall.position.y = 1.8;
  const frame1 = makeFrame(-1.9,2.0,.25);
  const frame2 = makeFrame(0,2.0,.25);
  const frame3 = makeFrame(1.9,2.0,.25);
  museum.add(wall, frame1, frame2, frame3);
  museum.position.set(-8,0,1.5);
  museum.rotation.y = 0.5;
  scene.add(museum);
  markClickable(wall, "certificates");
  markClickable(frame1, "certificates");
  markClickable(frame2, "certificates");
  markClickable(frame3, "certificates");

  // Contact booth
  const booth = new THREE.Group();
  const pole = mesh(new THREE.CylinderGeometry(.6,.6,3.5,24), 0x1565c0);
  pole.position.y = 1.5;
  const top = mesh(new THREE.SphereGeometry(1.15,24,16), 0x21d4fd);
  top.position.y = 3.4;
  booth.add(pole, top);
  booth.position.set(0,0,-9);
  scene.add(booth);
  markClickable(pole,"contact");
  markClickable(top,"contact");

  // Skill forest trees
  for(let i=0;i<10;i++){
    const a = (i/10)*Math.PI*2;
    const r = 10.7 + (i%2)*1.2;
    const tree = makeTree();
    tree.position.set(Math.cos(a)*r,0,Math.sin(a)*r);
    scene.add(tree);
    markClickable(tree.children[1],"skills");
  }

  // Boat entry
  const boat = new THREE.Group();
  const hull = mesh(new THREE.BoxGeometry(4,.7,1.2), 0x6d3b16);
  hull.position.y = -2.7;
  const sail = mesh(new THREE.ConeGeometry(1.2,2.3,3), 0xffffff);
  sail.position.set(.5,-1.15,0);
  sail.rotation.z = -0.25;
  boat.add(hull,sail);
  boat.position.set(0,0,18);
  scene.add(boat);

  // Travel path stones along the camera route (ground level)
  if (camCurve) {
    for (let i=0;i<=40;i++){
      const p = camCurve.getPoint(i/40);
      const stone = mesh(new THREE.CylinderGeometry(.55,.65,.16,18), i%2 ? 0xffe3b3 : 0xff9a5c, true);
      stone.position.set(p.x, -0.12, p.z);
      scene.add(stone);
    }
  }
  addClouds();
  addFloatingStars();
}

function makeFrame(x,y,z){
  const f = mesh(new THREE.BoxGeometry(1.35,1,.12), 0xffffff);
  const b = mesh(new THREE.BoxGeometry(1.55,1.2,.08), 0x4b2a12);
  const g = new THREE.Group();
  g.add(b,f); f.position.z=.08; g.position.set(x,y,z);
  return g;
}

function makeTree(){
  const g = new THREE.Group();
  const trunk = mesh(new THREE.CylinderGeometry(.25,.35,2.1,16), 0x7a4b22);
  trunk.position.y = .6;
  const leaves = mesh(new THREE.SphereGeometry(1.05,18,14), 0x0d7a32);
  leaves.position.y = 1.9;
  g.add(trunk, leaves);
  return g;
}

function mesh(geo,color,emissive=false){
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color,
    roughness:.65,
    emissive: emissive ? color : 0x000000,
    emissiveIntensity: emissive ? .65 : 0
  }));
}

function markClickable(obj,type){
  obj.userData.type = type;
  clickable.push(obj);
}

function makeLabels(){
  addLabel("About House", 0, 5.6, 0);
  addLabel("Project Lab", 8, 3.2, 1.8);
  addLabel("Certificate Museum", -8, 4.1, 1.5);
  addLabel("Contact Booth", 0, 4.9, -9);
  addLabel("Skills Forest", 9.5, 3.2, -6.5);
}

function addLabel(text,x,y,z){
  const canvas = document.createElement("canvas");
  canvas.width = 512; canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "rgba(17,24,39,.88)";
  ctx.roundRect?.(18,18,476,90,12);
  ctx.fill();
  ctx.font = "600 36px -apple-system, Segoe UI, Roboto, Arial, sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.fillText(text,256,74);
  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({map:tex, transparent:true});
  const sprite = new THREE.Sprite(mat);
  sprite.position.set(x,y,z);
  sprite.scale.set(5.2,1.3,1);
  scene.add(sprite);
  labels.push(sprite);
}

function addClouds(){
  const spots = [[-14,12,-8],[10,14,-14],[16,11,6],[-18,13,8],[0,15,-20]];
  spots.forEach(([x,y,z])=>{
    const cloud = new THREE.Group();
    [[0,0,0,1.6],[1.5,-.2,0,1.1],[-1.5,-.2,0,1.15]].forEach(([cx,cy,cz,r])=>{
      const puff = mesh(new THREE.SphereGeometry(r,18,14), 0xffd9c9);
      puff.position.set(cx,cy,cz);
      puff.scale.y = .55;
      cloud.add(puff);
    });
    cloud.position.set(x,y,z);
    scene.add(cloud);
  });
}

function addFloatingStars(){
  for(let i=0;i<90;i++){
    const star = mesh(new THREE.SphereGeometry(.035,8,8), 0xffffff, true);
    star.position.set((Math.random()-.5)*70, Math.random()*25+8, (Math.random()-.5)*70);
    scene.add(star);
  }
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
  if (label) label.textContent = STOPS[idx].label + (idx>0 ? "  ·  " + idx + " / " + (STOPS.length-1) : "");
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
  scene.background = new THREE.Color(isNight ? 0x0b1030 : 0x7a4a8f);
  scene.fog.color = new THREE.Color(isNight ? 0x141a3d : 0xc96f6a);
  const sky = scene.getObjectByName("skyDome");
  if (sky) sky.visible = !isNight;
  const sunBall = scene.getObjectByName("sunBall");
  if (sunBall) sunBall.visible = !isNight;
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
  updateTravelUI();
  labels.forEach((l,i)=>{ l.position.y += Math.sin(t+i)*.002; });
  renderer.render(scene,camera);
}

function onResize(){
  camera.aspect = window.innerWidth/window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
