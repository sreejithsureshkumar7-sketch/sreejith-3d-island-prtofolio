/* 3D Island Travel Explore — approved design artwork as scene backdrop.
   Scroll = travel (zoom/pan toward zones), drag = look around. */
const ZONES={
 about:{title:"About House",caption:"This is my About House \u2014 who I am, my college and what I build.",scale:1.55,ox:13,oy:57,mm:[16,58]},
 skills:{title:"Skills Forest",caption:"The Skills Forest \u2014 the languages and tools I work with.",scale:1.6,ox:21,oy:37,mm:[28,34]},
 projects:{title:"Project Lab",caption:"The Project Lab \u2014 my flagship apps, games and websites with live links.",scale:1.6,ox:63,oy:43,mm:[56,40]},
 certificates:{title:"Certificate Museum",caption:"The Certificate Museum \u2014 my real internship and workshop certificates.",scale:1.55,ox:88,oy:45,mm:[82,42]},
 contact:{title:"Contact Booth",caption:"The Contact Booth \u2014 email, GitHub and LinkedIn to reach me.",scale:1.55,ox:74,oy:67,mm:[70,68]}
};
const STOPS=[{zone:null,label:"Sunset Path",scale:1.0,ox:50,oy:52,mm:[50,88]},
 ...["about","skills","projects","certificates","contact"].map(z=>({zone:z,label:ZONES[z].title,...ZONES[z]}))];
let idx=0,panX=0,panY=0,cardZone=null,tourTimer=null;
const $=id=>document.getElementById(id);
const backdrop=$("backdrop");
backdrop.style.backgroundImage=`url("${window.ISLAND_SCENE}")`;
document.getElementById("backdropFill").style.backgroundImage=`url("${window.ISLAND_SCENE}")`;
function applyView(){
 const s=STOPS[idx];
 backdrop.style.transformOrigin=`${s.ox}% ${s.oy}%`;
 backdrop.style.transform=`translate(-50%,-50%) scale(${s.scale}) translate(${panX}px,${panY}px)`;
 $("travelLabel").textContent="Now: "+s.label+(idx>0?` \u00b7 ${idx} / 5`:"");
 $("travelFill").style.width=(idx/5*100)+"%";
 const dot=$("mmPlayer"); dot.style.left=s.mm[0]+"%"; dot.style.top=s.mm[1]+"%";
 document.querySelectorAll("[data-zone]").forEach(b=>b.classList.toggle("active",b.dataset.zone===s.zone));
 document.querySelector("[data-home]").classList.toggle("active",idx===0);
 document.body.classList.toggle("travelling",idx>0);
 if(s.zone){cardZone=s.zone;$("zoneStep").textContent=`You arrived \u00b7 ${idx} / 5`;
  $("zoneTitle").textContent=ZONES[s.zone].title;$("zoneText").textContent=ZONES[s.zone].caption;
  $("zoneCard").hidden=false;} else $("zoneCard").hidden=true;
}
function goTo(i){idx=Math.max(0,Math.min(5,i));panX=0;panY=0;applyView();}
function goZone(z,open){const i=STOPS.findIndex(s=>s.zone===z);if(i<0)return;goTo(i);if(open)setTimeout(()=>openSection(z),900);}
let wheelLock=0;
window.addEventListener("wheel",e=>{
 if(e.target.closest("#panel,#imageModal"))return;
 document.body.classList.add("travelling");
 const now=Date.now(); if(now-wheelLock<650)return; wheelLock=now;
 goTo(idx+(e.deltaY>0?1:-1));
},{passive:true});
let down=false,lx=0,ly=0,moved=0;
backdrop.addEventListener("pointerdown",e=>{down=true;moved=0;lx=e.clientX;ly=e.clientY;});
window.addEventListener("pointerup",()=>setTimeout(()=>down=false,0));
window.addEventListener("pointermove",e=>{if(!down)return;
 const dx=e.clientX-lx,dy=e.clientY-ly;lx=e.clientX;ly=e.clientY;moved+=Math.abs(dx)+Math.abs(dy);
 if(e.pointerType==="touch"&&Math.abs(dy)>46){goTo(idx+(dy<0?1:-1));down=false;return;}
 panX=Math.max(-70,Math.min(70,panX+dx*.45));panY=Math.max(-44,Math.min(44,panY+dy*.45));applyView();});
window.addEventListener("keydown",e=>{const k=e.key.toLowerCase();
 if(k==="w"||k==="arrowup")goTo(idx+1); else if(k==="s"||k==="arrowdown")goTo(idx-1);
 else if(k==="a"||k==="arrowleft"){panX=Math.min(70,panX+26);applyView();}
 else if(k==="d"||k==="arrowright"){panX=Math.max(-70,panX-26);applyView();}});
document.querySelectorAll("[data-zone]").forEach(b=>b.addEventListener("click",()=>{stopTour();goZone(b.dataset.zone,b.classList.contains("hotspot")); }));
document.querySelector("[data-home]").onclick=()=>{stopTour();goTo(0);};
$("prevZone").onclick=()=>{stopTour();goTo(idx-1);};
$("nextZone").onclick=()=>{stopTour();goTo(idx+1);};
$("resetBtn").onclick=()=>{stopTour();closePanel();goTo(0);};
$("exploreBtn").onclick=()=>goTo(1);
$("zoneOpen").onclick=()=>{if(cardZone)openSection(cardZone);};
$("zoneClose").onclick=()=>{$("zoneCard").hidden=true;};
$("closeBtn").onclick=closePanel;
$("modalClose").onclick=()=>{$("imageModal").hidden=true;};
function stopTour(){if(tourTimer){clearInterval(tourTimer);tourTimer=null;$("tourBtn").innerHTML="&#9654; Guided Tour";}}
$("tourBtn").onclick=()=>{if(tourTimer)return stopTour();
 $("tourBtn").textContent="\u23f9 Stop Tour";let i=1;goTo(i);
 tourTimer=setInterval(()=>{i++;if(i>5)return stopTour();goTo(i);},3400);};
function openSection(type){
 if(type==="about")return showPanel("About Me",`<img class="profile" src="${portfolioData.about.photo}" alt="Sreejith S" onerror="this.style.display='none'"><div class="card"><h3>${portfolioData.about.name}</h3><p>${portfolioData.about.degree} - ${portfolioData.about.year}</p><p>${portfolioData.about.college}</p><p>${portfolioData.about.location}</p><p>${portfolioData.about.goal}</p></div><p>${portfolioData.about.intro}</p>`);
 if(type==="skills")return showPanel("Skills Forest",`<ul class="badges">${portfolioData.skills.map(s=>`<li class="badge">${s}</li>`).join("")}</ul>`);
 if(type==="projects")return showPanel("Featured Projects",portfolioData.projects.map(p=>`<div class="card"><h3>${p.name}</h3>${p.desc?`<p>${p.desc}</p>`:""}${p.tag?`<p class="project-tag">${p.tag}</p>`:""}${p.note?`<p>${p.note}</p>`:""}${p.live?`<p><a class="live-link" href="${p.live}" target="_blank" rel="noopener noreferrer">Live Link &#8599;</a></p>`:""}${p.github?`<p><a href="${p.github}" target="_blank" rel="noopener noreferrer">Open Page</a></p>`:""}</div>`).join(""));
 if(type==="certificates")return showPanel("Certificate Museum",`<div class="cert-grid">${portfolioData.certificates.map(c=>`<button type="button" class="card cert" onclick="openImage('${c.img}')"><img src="${c.img}" alt="" onerror="this.style.display='none'"><strong>${c.title}</strong></button>`).join("")}</div>`);
 if(type==="contact")return showPanel("Contact Booth",`<div class="card"><h3>Email</h3><a href="mailto:${portfolioData.contact.email}">${portfolioData.contact.email}</a></div><div class="card"><h3>GitHub</h3><a target="_blank" rel="noopener noreferrer" href="${portfolioData.contact.github}">${portfolioData.contact.github}</a></div><div class="card"><h3>LinkedIn</h3><a target="_blank" rel="noopener noreferrer" href="${portfolioData.contact.linkedin}">LinkedIn Profile</a></div><div class="card"><h3>Main Portfolio</h3><a target="_blank" rel="noopener noreferrer" href="https://sreejithsureshkumar7-sketch.github.io/sreejith-s-portfolio/">Open main portfolio</a></div>`);
}
function showPanel(t,h){$("panelTitle").textContent=t;$("panelContent").innerHTML=h;$("panel").hidden=false;$("panel").scrollTop=0;}
function closePanel(){$("panel").hidden=true;}
function openImage(src){$("modalImage").src=src;$("imageModal").hidden=false;}
window.openImage=openImage;
applyView();
