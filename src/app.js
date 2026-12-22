
(function(){
"use strict";
const D = window.SKIDATA, C = D.c, RS = window.RESORT, NA = RS.scheme==="na";
const $ = id => document.getElementById(id);
const esc = s => String(s||"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const DRAG = new Set(["drag_lift","t-bar","j-bar","platter","rope_tow","magic_carpet"]);
const LIFTNAME = {chair_lift:"Chairlift",gondola:"Gondola",cable_car:"Cable car",mixed_lift:"Gondola/chair",drag_lift:"Drag lift","t-bar":"T-bar","j-bar":"J-bar",platter:"Platter",rope_tow:"Rope tow",magic_carpet:"Magic carpet",funicular:"Funicular",railway:"Railway"};
const DIFFNAME = NA?{novice:"Green circle",easy:"Green circle",intermediate:"Blue square",advanced:"Black diamond",expert:"Double black diamond",freeride:"Glade / off-piste",extreme:"Extreme"}:{novice:"Beginner",easy:"Blue",intermediate:"Red",advanced:"Black",expert:"Expert / freeride",freeride:"Ski route / freeride",extreme:"Extreme"};
function dclass(d){if(NA&&d==="expert")return "advanced";return d==="novice"||d==="easy"?"easy":d==="intermediate"?"intermediate":d==="advanced"?"advanced":(d==="expert"||d==="freeride"||d==="extreme")?"freeride":"intermediate";}
function dcolor(d){const k=dclass(d);return k==="easy"?(NA?"#16a34a":"#3b82f6"):k==="intermediate"?(NA?"#2563eb":"#ef4444"):k==="advanced"?"#0a0a0a":"#f59e0b";}
function hav(a,b){const R=6371000,r=Math.PI/180,dl=(b[0]-a[0])*r,dn=(b[1]-a[1])*r;const h=Math.sin(dl/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(h));}

// ---------- features ----------
const F = {}; // key -> feature  (r123 / l456)
D.runs.forEach(r=>{F["r"+r.id]={key:"r"+r.id,kind:"run",o:r};});
D.lifts.forEach(l=>{F["l"+l.id]={key:"l"+l.id,kind:"lift",o:l};});
function fname(f){const o=f.o; if(f.kind==="lift") return o.n||((LIFTNAME[o.t]||"Lift")+(o.ref?" "+o.ref:""));
  return (o.r?o.r+" ":"")+(o.n||(o.r?"":"Connecting piste"));}
function flen(f){let s=0;const v=f.o.v;for(let i=1;i<v.length;i++)s+=hav(C[v[i-1]],C[v[i]]);return s;}

// ---------- state ----------
const KEY=RS.id==="matterhorn"?"msp-planner-v2":"msp-planner-v2-"+RS.id; const today=new Date().toISOString().slice(0,10);
let S={mode:"info",here:null,goal:null,hl:[],done:[],closed:{date:today,keys:[]},prefs:{avoidDrag:true,noBlack:false,free:false,down:false},trips:[],cur:0};
try{const s=JSON.parse(localStorage.getItem(KEY)||"null");if(s)S=Object.assign(S,s);}catch(e){}
if(S.closed.date!==today){S.closed={date:today,keys:[]};}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S));}catch(e){}}

// ---------- graph ----------
let ADJ=null; const routable=new Set();
function liftSecs(l,a,b){const tot=l.v.length-1;let len=0;for(let i=a;i<b;i++)len+=hav(C[l.v[i]],C[l.v[i+1]]);
  let full=0;for(let i=0;i<tot;i++)full+=hav(C[l.v[i]],C[l.v[i+1]]);
  const d=parseFloat(l.dur); const ride = d&&full ? d*60*(len/full) : len/(l.t==="cable_car"?8:l.t==="gondola"||l.t==="mixed_lift"?5:l.t==="funicular"||l.t==="railway"?6:2.6);
  return ride+150;}
function buildGraph(){
  ADJ=new Map(); const P=S.prefs, closed=new Set(S.closed.keys);
  const add=(a,b,w,key)=>{if(!ADJ.has(a))ADJ.set(a,[]);ADJ.get(a).push([b,w,key]);routable.add(a);routable.add(b);};
  D.runs.forEach(r=>{const k="r"+r.id; if(closed.has(k))return; const c=dclass(r.d);
    if(c==="freeride"&&!P.free)return; let mult=c==="freeride"?1.6:1; if(c==="advanced"&&P.noBlack)mult=6;
    const sp=c==="easy"?6.5:c==="intermediate"?7.5:c==="advanced"?6.5:4.5;
    for(let i=1;i<r.v.length;i++){add(r.v[i-1],r.v[i],hav(C[r.v[i-1]],C[r.v[i]])/sp*mult,k);}});
  D.lifts.forEach(l=>{const k="l"+l.id; if(closed.has(k)||l.acc==="private"||l.acc==="no")return;
    const pen=(DRAG.has(l.t)&&P.avoidDrag)?5:1;
    for(let j=1;j<l.s.length;j++){const a=l.s[j-1],b=l.s[j];const w=liftSecs(l,a,b)*pen;
      add(l.v[a],l.v[b],w,k);
      if(l.t==="funicular"||l.t==="railway")add(l.v[b],l.v[a],w,k);
      else if(P.down&&(l.t==="gondola"||l.t==="cable_car"||l.t==="mixed_lift"))add(l.v[b],l.v[a],w*1.15,k);}});
  D.links.forEach(([a,b,d,o])=>{const w=d/1.1+25;add(a,b,w,"x");if(!o)add(b,a,w,"x");});
}
function nearestV(ll){let best=-1,bd=1e12;for(const v of routable){const c=C[v];const dx=(c[0]-ll[0]),dy=(c[1]-ll[1])*0.69;const d=dx*dx+dy*dy;if(d<bd){bd=d;best=v;}}return best;}
function dijkstra(src,dst){
  if(src==null||dst==null)return null; if(src===dst)return {path:[src],keys:[],secs:0};
  const dist=new Map([[src,0]]),prev=new Map(),heap=[[0,src]];
  const push=(it)=>{heap.push(it);let i=heap.length-1;while(i>0){const p=(i-1)>>1;if(heap[p][0]<=heap[i][0])break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p;}};
  const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){heap[0]=last;let i=0;for(;;){let l=2*i+1,r=l+1,m=i;if(l<heap.length&&heap[l][0]<heap[m][0])m=l;if(r<heap.length&&heap[r][0]<heap[m][0])m=r;if(m===i)break;[heap[m],heap[i]]=[heap[i],heap[m]];i=m;}}return top;};
  while(heap.length){const [d,u]=pop(); if(d>(dist.get(u)??Infinity))continue; if(u===dst)break;
    const e=ADJ.get(u); if(!e)continue; for(const [v,w,k] of e){const nd=d+w; if(nd<(dist.get(v)??Infinity)){dist.set(v,nd);prev.set(v,[u,k]);push([nd,v]);}}}
  if(!prev.has(dst))return null;
  const path=[dst],keys=[];let c=dst;while(c!==src){const [p,k]=prev.get(c);path.push(p);keys.push(k);c=p;}
  path.reverse();keys.reverse();
  // true time (without preference penalties) for display
  return {path,keys,secs:dist.get(dst)};
}
function legSteps(res){ // group consecutive same-feature edges
  const out=[]; if(!res)return out;
  for(let i=0;i<res.keys.length;i++){const k=res.keys[i];const a=res.path[i],b=res.path[i+1];
    const last=out[out.length-1];
    if(last&&last.key===k){last.to=b;last.m+=hav(C[a],C[b]);}
    else out.push({key:k,from:a,to:b,m:hav(C[a],C[b]),i1:i+1});
    out[out.length-1].i1=i+1;}
  const res2=[];
  for(const s of out.filter(s=>!(s.key==="x"&&s.m<60))){const p=res2[res2.length-1];
    const nm=s.key==="x"?"x":(F[s.key].kind+":"+fname(F[s.key]));
    if(p&&p.nm===nm&&s.key!=="x"){p.to=s.to;p.m+=s.m;p.i1=s.i1;}else res2.push(Object.assign({nm},s));}
  return res2;
}

// ---------- trips ----------
function defaultTrip(){const t=RS.trip;
  return {name:t.name,stops:t.stops.map(([n,a,b,tm])=>({n,ll:[a,b],t:tm})),cut:t.cut.map(c=>c.slice())};
}
if(!S.trips.length){S.trips=[defaultTrip()];S.cur=0;}
const T=()=>S.trips[S.cur]||S.trips[0];

// ---------- map ----------
const map=L.map("map",{zoomControl:false,attributionControl:true,preferCanvas:true,zoomSnap:0.25,zoomDelta:0.5,minZoom:10.5,maxZoom:18,tap:true});
window.__map=map;
L.control.zoom({position:"bottomright"}).addTo(map);
L.control.scale({position:"bottomleft",imperial:false,maxWidth:90}).addTo(map);
map.attributionControl.setPrefix(false).addAttribution('© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors');
const ren=L.canvas({tolerance:10,padding:.5});
const allLL=[];D.runs.forEach(r=>r.v.forEach(v=>allLL.push(C[v])));
const bounds=L.latLngBounds(allLL);
function tripBounds(){const st=T().stops;if(st.length<2)return bounds;return L.latLngBounds(st.map(s=>s.ll)).pad(0.12);}
// view modes: 0 = zoomed in on you / first stop, 1 = trip area, 2 = whole ski area
let viewMode=0, userMoved=false;
function startCenter(){return S.here!=null?C[S.here]:(T().stops[0]?T().stops[0].ll:bounds.getCenter());}
function fitView(){
  if(viewMode===0)map.setView(startCenter(),14.5,{animate:false});
  else map.fitBounds(viewMode===1?tripBounds():bounds,{padding:[4,4],animate:false});
}
fitView();
// the page frame can still be sizing when the map is created: keep the start view until the user moves the map
map.on("dragstart zoomstart",e=>{if(e&&e.originalEvent!==undefined||e.type==="dragstart")userMoved=true;});
map.getContainer().addEventListener("touchstart",()=>{userMoved=true;},{passive:true});
map.getContainer().addEventListener("wheel",()=>{userMoved=true;},{passive:true});
if(window.ResizeObserver)new ResizeObserver(()=>{map.invalidateSize({animate:false});if(!userMoved)fitView();}).observe(map.getContainer());
[150,600,1500].forEach(t=>setTimeout(()=>{map.invalidateSize({animate:false});if(!userMoved)fitView();},t));
const FitCtl=L.Control.extend({options:{position:"bottomright"},onAdd(){const d=L.DomUtil.create("div","leaflet-bar");const b=L.DomUtil.create("a","fitc",d);b.href="#";b.title="Zoomed in / trip area / whole area";b.innerHTML="⤢";
  L.DomEvent.on(b,"click",e=>{L.DomEvent.stop(e);userMoved=true;viewMode=(viewMode+1)%3;fitView();toast(["Zoomed in on you","Trip area","Whole ski area"][viewMode]);});return d;}});
new FitCtl().addTo(map);
const RstCtl=L.Control.extend({options:{position:"bottomright"},onAdd(){const d=L.DomUtil.create("div","leaflet-bar");const b=L.DomUtil.create("a","rstc",d);b.href="#";b.title="Reset route and view";b.innerHTML="↺";
  L.DomEvent.on(b,"click",e=>{L.DomEvent.stop(e);resetAll();});return d;}});
new RstCtl().addTo(map);
function resetAll(){S.goal=null;S.here=null;S.prog=0;S.done=[];S.legsOpen=false;S.mode="info";save();
  $("sheet").classList.remove("show");restyle();drawArrows();renderModes();afterChange();viewMode=0;fitView();toast("Reset: back to the trip start");}
map.setMaxBounds(bounds.pad(0.4));
// terrain base map: pre-rendered WebP tiles (land cover, shaded relief, contours, water, roads, buildings)
let baseLayer=null;
if(window.BASEMAP){const BM=BASEMAP;
  const BaseGrid=L.GridLayer.extend({createTile(c){const s=BM.tiles[c.z+"/"+c.x+"/"+c.y];
    if(!s)return document.createElement("div");const im=document.createElement("img");im.alt="";im.decoding="async";im.src="data:image/webp;base64,"+s;return im;}});
  baseLayer=new BaseGrid({minNativeZoom:BM.minZ,maxNativeZoom:BM.maxZ,bounds:L.latLngBounds(BM.bounds),keepBuffer:3,updateWhenIdle:false,className:"basetiles"});
  if(S.terrain!==false)baseLayer.addTo(map);}
function setTerrain(on){S.terrain=on;save();if(!baseLayer)return;if(on)baseLayer.addTo(map);else map.removeLayer(baseLayer);const cb=$("terrainCb");if(cb)cb.checked=on;}
const gTrip=L.layerGroup().addTo(map), gBase=L.layerGroup().addTo(map), gOver=L.layerGroup().addTo(map), gRoute=L.layerGroup().addTo(map), gLabels=L.layerGroup().addTo(map), gPins=L.layerGroup().addTo(map);
const LYR={};
function zf(){const z=map.getZoom();return z<12.5?.75:z<14?1:z<15.5?1.35:1.7;}
function liftClass(t){return (t==="cable_car"||t==="gondola"||t==="mixed_lift")?"cable":t==="chair_lift"?"chair":(t==="railway"||t==="funicular")?"train":"drag";}
const LIFTSTYLE={cable:{color:"#0f172a",weight:2.6,dashArray:"10 4"},chair:{color:"#475569",weight:2.2,dashArray:"5 4"},drag:{color:"#94a3b8",weight:1.6,dashArray:"2 4"},train:{color:"#7c2d12",weight:3,dashArray:null}};
function styleFor(f){
  const closed=S.closed.keys.includes(f.key),done=S.done.includes(f.key),k=zf();
  if(f.kind==="lift"){const st=LIFTSTYLE[liftClass(f.o.t)];
    return {color:closed?"#dc2626":st.color,weight:st.weight*k,dashArray:closed?"3 7":st.dashArray,opacity:done?.25:.95,lineCap:"butt"};}
  const c=dclass(f.o.d);
  return {color:closed?"#9ca3af":dcolor(f.o.d),weight:(c==="freeride"?2.4:3.2)*k,opacity:done?.25:.95,dashArray:closed?"4 7":c==="freeride"?"3 5":null,lineCap:"round"};
}
function drawBase(){
  gBase.clearLayers();
  D.areas.forEach(a=>L.polygon(a.g,{renderer:ren,color:dcolor(a.d),weight:.8,opacity:.35,fillOpacity:.08,interactive:false}).addTo(gBase));
  const order=[...D.runs.map(r=>F["r"+r.id]),...D.lifts.map(l=>F["l"+l.id])];
  order.forEach(f=>{
    const ll=f.o.v.map(v=>C[v]);
    const pl=L.polyline(ll,Object.assign({renderer:ren},styleFor(f))).addTo(gBase);
    pl.on("click",e=>{L.DomEvent.stop(e);onFeature(f,e.latlng);});
    LYR[f.key]=pl;
  });
}
function restyle(){for(const k in LYR)LYR[k].setStyle(styleFor(F[k]));drawOver();}
function drawOver(){
  gOver.clearLayers();
  S.hl.forEach(k=>{if(!F[k])return;L.polyline(F[k].o.v.map(v=>C[v]),{renderer:ren,color:"#facc15",weight:13,opacity:.7,interactive:false}).addTo(gOver);});
}
// labels
const labelData=[];
function mid(f){const v=f.o.v;return C[v[Math.floor(v.length/2)]];}
D.lifts.forEach(l=>{const f=F["l"+l.id];if(fname(f))labelData.push({ll:mid(f),t:fname(f),c:"lift",z:14});});
D.runs.forEach(r=>{const f=F["r"+r.id];if(r.r||r.n){if(flen(f)>250)labelData.push({ll:mid(f),t:r.r||r.n,c:"run "+dclass(r.d),z:r.r?14:15});}});
const majorEnds=[];D.lifts.forEach(l=>{if(liftClass(l.t)==="cable"||liftClass(l.t)==="train"){majorEnds.push(C[l.v[0]],C[l.v[l.v.length-1]]);}});
D.pois.forEach(p=>{if(p.k==="station")labelData.push({ll:p.ll,t:p.n,c:"stn",z:majorEnds.some(e=>hav(e,p.ll)<150)?12.5:13.5,dot:true});
  else if(p.k==="peak"&&+p.e>3300&&!window.BASEMAP)labelData.push({ll:p.ll,t:"▲ "+p.n+(p.e?" "+Math.round(p.e):""),c:"peak",z:+p.e>4000?13:14.5});
  else if(p.k==="food")labelData.push({ll:p.ll,t:"🍴 "+p.n,c:"food",z:15});});
RS.villages.forEach(([n,la,lo])=>labelData.unshift({ll:[la,lo],t:n,c:"village",z:0}));
labelData.unshift({ll:RS.peak.ll,t:RS.peak.t,c:"peak",z:0});
if(window.BASEMAP){const fixed=RS.villages.map(v=>v[0]);
  BASEMAP.labels.forEach(b=>{if(b.c==="village"&&fixed.includes(b.t))return;if(b.c==="peak"&&hav(b.ll,RS.peak.ll)<400)return;if(b.c==="hamlet")b.z=Math.max(b.z,14);labelData.push(b);});}
const PRI={village:0,peak:1,stn:2,glacier:2.5,lift:3,hamlet:4.5,lake:4.6,food:5,pass:5.5,locality:6};
function lpri(c){return c.startsWith("run")?4:(PRI[c]??6);}
labelData.sort((x,y)=>lpri(x.c)-lpri(y.c));
function drawLabels(){
  gLabels.clearLayers(); const z=map.getZoom(), b=map.getBounds().pad(0.1); let n=0; const placed=[];
  for(const L0 of labelData){ if(z<L0.z||!b.contains(L0.ll))continue;
    const p=map.latLngToContainerPoint(L0.ll); const w=Math.min(200,L0.t.length*6.5+12);
    const x0=L0.dot?p.x+4:p.x-w/2, y0=p.y-8;
    let clash=false;
    for(const q of placed){
      if(q.t===L0.t&&Math.hypot(q.cx-p.x,q.cy-p.y)<(L0.c.startsWith("run")?140:260)){clash=true;break;}
      if(x0<q.x+q.w&&x0+w>q.x&&y0<q.y+16&&y0+16>q.y){clash=true;break;}}
    if(clash)continue; placed.push({x:x0,y:y0,w,t:L0.t,cx:p.x,cy:p.y}); if(++n>220)break;
    if(L0.dot)L.circleMarker(L0.ll,{renderer:ren,radius:4,color:"#0f172a",weight:1.5,fillColor:"#ffffff",fillOpacity:1,interactive:false}).addTo(gLabels);
    L.tooltip({permanent:true,direction:L0.dot?"right":"center",className:"lbl "+L0.c,offset:L0.dot?[4,0]:[0,0],interactive:false}).setLatLng(L0.ll).setContent(esc(L0.t)).addTo(gLabels);}
}
const gArrows=L.layerGroup().addTo(map);
function drawArrows(){
  gArrows.clearLayers(); const lines=[];
  if(tripPath.length>1)lines.push([tripPath.slice(S.prog||0),"#6d28d9"]);
  if(curRoute)lines.push([curRoute.path,"#a21caf"]);
  const b=map.getBounds().pad(0.1),SP=map.getZoom()<13?90:120,s=map.getZoom()<14?6:7.5;let n=0;
  for(const [path,col] of lines){let acc=SP/2;
    for(let i=1;i<path.length&&n<400;i++){const A=map.latLngToLayerPoint(C[path[i-1]]),B=map.latLngToLayerPoint(C[path[i]]);const L1=A.distanceTo(B);if(!L1)continue;
      const dx=(B.x-A.x)/L1,dy=(B.y-A.y)/L1;let t=acc;
      while(t<L1){const px=A.x+dx*t,py=A.y+dy*t;const ll=map.layerPointToLatLng([px,py]);
        if(b.contains(ll)){const tip=L.point(px+dx*s,py+dy*s),w1=L.point(tip.x-dx*s*1.7-dy*s,tip.y-dy*s*1.7+dx*s),w2=L.point(tip.x-dx*s*1.7+dy*s,tip.y-dy*s*1.7-dx*s);
          const pts=[w1,tip,w2].map(q=>map.layerPointToLatLng(q));
          L.polyline(pts,{renderer:ren,color:"#fff",weight:6,opacity:.95,interactive:false,lineCap:"round",lineJoin:"round"}).addTo(gArrows);
          L.polyline(pts,{renderer:ren,color:col,weight:3,opacity:1,interactive:false,lineCap:"round",lineJoin:"round"}).addTo(gArrows);n++;}
        t+=SP;}
      acc=t-L1;}}
}
let lastZf=null;
map.on("zoomend moveend",()=>{drawLabels();drawArrows();const k=zf();if(k!==lastZf){lastZf=k;for(const kk in LYR)LYR[kk].setStyle(styleFor(F[kk]));gTrip.eachLayer(l=>{if(l.options.weight>3)l.setStyle({weight:15*k});});}});

// pins & route
let curRoute=null;
function pinIcon(ch,cls){return L.divIcon({className:"",html:`<div class="${cls||"pin"}">${ch}</div>`,iconSize:[24,24],iconAnchor:[12,cls?12:22]});}
function riderIcon(){return L.divIcon({className:"",html:'<div class="rider">🏂</div>',iconSize:[34,34],iconAnchor:[17,17]});}
function drawPins(){
  gPins.clearLayers(); const st=T().stops;
  st.forEach((s,i)=>{if(i===0)return; if(hav(s.ll,st[0].ll)<60)return; L.marker(s.ll,{icon:pinIcon(i+1,"stopic"),interactive:false}).addTo(gPins);});
  const me=S.here!=null?C[S.here]:(st[0]?st[0].ll:null);
  if(me)L.marker(me,{icon:riderIcon(),interactive:false,zIndexOffset:1000}).addTo(gPins);
  if(S.goal!=null)L.marker(C[S.goal],{icon:pinIcon("🎯"),interactive:false,zIndexOffset:900}).addTo(gPins);
}
let tripLegs=[],tripPath=[],tripKeys=[],legOff=[];
function drawTrip(){
  gTrip.clearLayers(); tripLegs=[];tripPath=[];tripKeys=[];legOff=[]; const st=T().stops;
  for(let i=1;i<st.length;i++){const r=dijkstra(nearestV(st[i-1].ll),nearestV(st[i].ll)); tripLegs.push(r);
    legOff.push(Math.max(0,tripPath.length-1)); if(!r)continue;
    if(tripPath.length)tripPath.push(...r.path.slice(1));else tripPath.push(...r.path);
    tripKeys.push(...r.keys);}
  updateProgress();
  const rest=tripPath.slice(S.prog||0).map(v=>C[v]);
  if(rest.length>1){
    L.polyline(rest,{renderer:ren,color:"#7c3aed",weight:15*zf(),opacity:.28,interactive:false,lineCap:"round",lineJoin:"round"}).addTo(gTrip);
    L.polyline(rest,{renderer:ren,color:"#7c3aed",weight:2,opacity:.7,dashArray:"1 9",interactive:false,lineCap:"round"}).addTo(gTrip);}
  renderSum();
}
// progress along the planned trip: follows the 🏂 forward, never jumps back to an earlier pass of the same spot
function updateProgress(){
  let p=Math.min(S.prog||0,Math.max(0,tripPath.length-1));
  if(S.here==null)p=0;
  else{const here=C[S.here];let fwd=-1;
    for(let i=p;i<tripPath.length;i++){if(hav(here,C[tripPath[i]])<400){fwd=i;break;}}
    if(fwd>=0){let bj=fwd,bd=1e9;for(let j=fwd;j<tripPath.length;j++){const d=hav(here,C[tripPath[j]]);if(d>=400&&j>fwd+3)break;if(d<bd){bd=d;bj=j;}}p=bj;}}
  S.prog=p;
  if(p>0){const past=new Set(tripKeys.slice(0,p));const n=S.hl.length;S.hl=S.hl.filter(k=>!past.has(k));if(S.hl.length!==n){drawOver();}}
}
function advanceByFeature(k){ // marking a trip trail done moves you to its end
  const p=S.prog||0;let j=tripKeys.indexOf(k,p);if(j<0)return;while(j+1<tripKeys.length&&tripKeys[j+1]===k)j++;
  S.prog=j+1;S.here=tripPath[j+1];}
function stepEnd(legIdx,s){return legOff[legIdx]+s.i1;}
function drawRoute(){
  drawTrip();
  gRoute.clearLayers(); curRoute=null;
  if(S.here!=null&&S.goal!=null){curRoute=dijkstra(S.here,S.goal);
    if(curRoute){const ll=curRoute.path.map(v=>C[v]);
      L.polyline(ll,{renderer:ren,color:"#ffffff",weight:10,opacity:.9,interactive:false}).addTo(gRoute);
      L.polyline(ll,{renderer:ren,color:"#c026d3",weight:5.5,opacity:.95,interactive:false}).addTo(gRoute);}}
  drawArrows();
  if(typeof renderGuide==="function")renderGuide();
}

// ---------- interactions ----------
const shell=$("mapShell");
function openFs(){if(curPage!=="pMap")showPage("pMap");renderSheet();}
function closeFs(){$("results").style.display="none";}
$("expand").onclick=openFs; $("closeFs").onclick=closeFs;
document.querySelectorAll(".fsbar .mode").forEach(b=>b.onclick=()=>{S.mode=b.dataset.m;save();renderModes();renderSheet();});
function renderModes(){document.querySelectorAll(".fsbar .mode").forEach(b=>b.classList.toggle("on",b.dataset.m===S.mode));}
map.on("click",e=>onPoint([e.latlng.lat,e.latlng.lng]));
function onPoint(ll){
  if(!shell.classList.contains("fs"))return;
  const v=nearestV(ll);
  if(S.mode==="here"){S.here=v;afterChange();}
  else if(S.mode==="goto"){S.goal=v;afterChange();}
  else if(S.mode==="stop"){const nm=nearPlaceName(C[v]);T().stops.push({n:nm,ll:C[v].slice(),t:""});afterChange();showSheet(`<h4>Added stop ${T().stops.length}</h4><div class="sub">${esc(nm)}. Rename it or set a time under Trip stops.</div>`);}
  else { // info on empty spot: show nearest place
    showSheet(`<h4>${esc(nearPlaceName(C[v]))}</h4><div class="row"><button class="btn" data-a="here" data-v="${v}">📍 I'm here</button><button class="btn" data-a="goal" data-v="${v}">🎯 Go here</button></div>`);}
}
function placeOf(v){const st=[...T().stops].reverse().find(s=>nearestV(s.ll)===v);return st?st.n:nearPlaceName(C[v]);}
function nearPlaceName(ll){let best=null,bd=1e9;D.pois.forEach(p=>{if(p.k==="peak")return;const d=hav(ll,p.ll);if(d<bd){bd=d;best=p;}});
  if(best&&bd<250)return best.n; // else nearest named feature
  let bf=null;bd=1e9;for(const k in F){const f=F[k];if(!(f.o.n||f.o.r))continue;for(const v of f.o.v){const d=hav(ll,C[v]);if(d<bd){bd=d;bf=f;}}}
  return bf?("Near "+fname(bf)):"Pinned spot";}
function onFeature(f,latlng){
  if(!shell.classList.contains("fs")){openFs();return;}
  const ll=[latlng.lat,latlng.lng];
  if(S.mode==="mark"){tog(S.hl,f.key);save();drawOver();showSheet(featHtml(f));return;}
  if(S.mode==="here"||S.mode==="goto"||S.mode==="stop"){onPoint(ll);return;}
  showSheet(featHtml(f,nearestV(ll)));
}
function tog(a,k){const i=a.indexOf(k);i>=0?a.splice(i,1):a.push(k);}
function featHtml(f,v){
  const o=f.o, closed=S.closed.keys.includes(f.key);
  let tags="";
  if(f.kind==="lift"){tags+=`<span class="tag">${LIFTNAME[o.t]||o.t}</span>`;if(o.dur)tags+=`<span class="tag">~${esc(o.dur)} min ride</span>`;if(o.occ)tags+=`<span class="tag">${esc(o.occ)} seats</span>`;}
  else{tags+=`<span class="tag ${dclass(o.d)}">${DIFFNAME[o.d]||"Piste"}</span>`;tags+=`<span class="tag">${(flen(f)/1000).toFixed(1)} km segment</span>`;}
  const cut=T().cut.find(c=>fname(f)&&c[0].toLowerCase().includes((o.n||"").toLowerCase().split(/[\s-]/)[0])&&o.n);
  if(cut)tags+=`<span class="tag last">${esc(cut[0])} ${esc(cut[1])}</span>`;
  if(closed)tags+=`<span class="tag closed">Marked closed</span>`;
  const ends=f.kind==="lift"?`<div class="sub">${esc(nearPlaceName(C[o.v[0]]))} → ${esc(nearPlaceName(C[o.v[o.v.length-1]]))}</div>`:"";
  return `<h4>${esc(fname(f))}</h4><div>${tags}</div>${ends}
  <div class="row" style="margin-top:6px">
   <button class="btn" data-a="hl" data-k="${f.key}">${S.hl.includes(f.key)?"Unmark":"🖍 Mark"}</button>
   <button class="btn" data-a="done" data-k="${f.key}">${S.done.includes(f.key)?"Not done":"✓ Done"}</button>
   <button class="btn" data-a="closed" data-k="${f.key}">${closed?"Reopen":"⛔ Mark closed"}</button>
   ${v!=null?`<button class="btn" data-a="here" data-v="${v}">📍 I'm here</button><button class="btn" data-a="goal" data-v="${v}">🎯 Go here</button>`:""}
  </div>`;
}
function showSheet(h){const s=$("sheet");s.innerHTML=`<button class="sheetx" data-a="closeSheet" aria-label="Hide">✕</button>`+h;s.classList.add("show");}
$("sheet").addEventListener("click",ev=>{const b=ev.target.closest("button");if(!b)return;const a=b.dataset.a,k=b.dataset.k,v=b.dataset.v!=null?+b.dataset.v:null;
  if(a==="closeSheet"){$("sheet").classList.remove("show");return;}
  if(a==="hl"){tog(S.hl,k);drawOver();}
  if(a==="done"){tog(S.done,k);if(S.done.includes(k))advanceByFeature(k);restyle();}
  if(a==="closed"){tog(S.closed.keys,k);buildGraph();restyle();renderStatus();}
  if(a==="here"){S.here=v;} if(a==="goal"){S.goal=v;}
  if(a==="clearGoal"){S.goal=null;$("sheet").classList.remove("show");}
  if(a==="legs"){S.legsOpen=!S.legsOpen;save();showSheet(routeHtml(true));return;}
  if(a==="guide"){closeFs();showPage("pGuide");return;}
  if(a==="leg"){S.goal=nearestV(T().stops[+b.dataset.i].ll);}
  save(); afterChange(k&&F[k]?F[k]:null);
});
function afterChange(f){save();drawPins();drawRoute();renderRoute();if(window.__home&&!$("pHome").hidden)__home.render();renderWhere();if(f)showSheet(featHtml(f));else if(S.mode!=="stop"&&S.mode!=="info")renderSheet();renderStops();}
let toastT=null;
function toast(t){const el=$("toast");el.textContent=t;el.classList.add("show");clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove("show"),2600);}
const HINT={info:"ℹ️ Tap a piste or lift for details",here:"📍 Tap where you are (moves the 🏂)",goto:"🎯 Tap where you want to go",mark:"🖍 Tap trails to mark them",stop:"➕ Tap to add a trip stop"};
function renderSheet(){
  if(!shell.classList.contains("fs"))return;
  if(S.mode==="goto"&&S.here==null){toast("Set 📍 your spot first, then 🎯");return;}
  toast(HINT[S.mode]||"");
  if((S.mode==="goto"||S.mode==="info")&&curRoute)showSheet(routeHtml(true));
}

// ---------- route rendering ----------
function stepText(s){ if(s.key==="x")return {ic:"🚶",t:"Short walk / skate connection",cls:""};
  const f=F[s.key]; if(f.kind==="lift"){const up=s.to===f.o.v[f.o.v.length-1]||f.o.v.indexOf(s.to)>f.o.v.indexOf(s.from);
    return {ic:DRAG.has(f.o.t)?"🎿":"🚡",t:`${fname(f)} (${LIFTNAME[f.o.t]||"lift"}${up?"":", ride down"})`,f};}
  return {ic:"🏂",t:`${fname(f)} · ${(s.m/1000).toFixed(1)} km`,cls:dclass(f.o.d),f};}
const PACE={easy:4.5,intermediate:5.2,advanced:4.5,freeride:3.5}; // m/s average incl. short stops
function stepSecs(s){ if(s.key==="x")return s.m/1.1+25; const f=F[s.key];
  if(f.kind==="lift"){const v=f.o.v;let i=v.indexOf(s.from),j=v.indexOf(s.to);if(i>j)[i,j]=[j,i];return liftSecs(f.o,Math.max(0,i),Math.max(0,j));}
  return s.m/PACE[dclass(f.o.d)];}
function legStats(res){const steps=legSteps(res);let t=0,m=0,lifts=0;steps.forEach(s=>{s.secs=stepSecs(s);t+=s.secs;if(s.key!=="x"){if(F[s.key].kind==="run")m+=s.m;else lifts++;}});return {t,m,lifts,steps};}
function fmtDur(sec){const mm=Math.round(sec/60);return mm<1?"<1 min":mm<60?mm+" min":Math.floor(mm/60)+" h "+String(mm%60).padStart(2,"0")+" min";}
function km(m){return (m/1000).toFixed(m<10000?1:0)+" km";}
const DIFFWORD=NA?{easy:"green",intermediate:"blue",advanced:"black",freeride:"glade"}:{easy:"blue",intermediate:"red",advanced:"black",freeride:"ungroomed ski route"};
function stationNear(v){let best=null,bd=230;D.pois.forEach(p=>{if(p.k!=="station")return;const d=hav(C[v],p.ll);if(d<bd){bd=d;best=p.n;}});return best;}
function verbal(s,next){
  if(s.key==="x")return `Walk or skate about ${Math.max(20,Math.round(s.m/10)*10)} m to the ${next&&next.key!=="x"?(F[next.key].kind==="lift"?esc(fname(F[next.key]))+" "+(LIFTNAME[F[next.key].o.t]||"lift").toLowerCase():"start of the next piste"):"next lift or piste"}.`;
  const f=F[s.key],o=f.o,end=stationNear(s.to);
  if(f.kind==="lift"){const v=o.v,up=v.indexOf(s.to)>v.indexOf(s.from);const type=(LIFTNAME[o.t]||"lift").toLowerCase();
    const c=cutFor(f);
    return `${up?"Take":"Ride"} the <b>${esc(fname(f))}</b> ${type} ${up?"up":"down"}${end?" to <b>"+esc(end)+"</b>":""}. About ${Math.max(1,Math.round(s.secs/60))} min including the queue.${c?` <span class="tag last">last ${esc(c[1])}</span>`:""}`;}
  const dc=dclass(o.d);
  if(!o.n&&!o.r)return s.m<400?`Follow the short connecting ${DIFFWORD[dc]||""} piste (${Math.round(s.m/10)*10} m)${end?" to <b>"+esc(end)+"</b>":""}.`
    :`Continue on the unnamed ${DIFFWORD[dc]||""} piste (${km(s.m)})${end?" down to <b>"+esc(end)+"</b>":""}.`;
  let tail="";
  if(end)tail=` down to <b>${esc(end)}</b>`;
  else if(next&&next.key!=="x"&&F[next.key].kind==="lift")tail=` down to the <b>${esc(fname(F[next.key]))}</b> ${(LIFTNAME[F[next.key].o.t]||"lift").toLowerCase()}`;
  return `Ride ${o.r?"piste <b>"+esc(o.r)+"</b> ":""}${o.n?"<b>"+esc(o.n)+"</b> ":""}(${DIFFWORD[dc]}, ${km(s.m)})${tail}.`;
}
function stepsHtml(st){return `<ol class="gsteps">${st.steps.map((s,i)=>`<li class="${s.past?"past":""}">${s.past?"✓ ":""}${verbal(s,st.steps[i+1])} <span class="tm">· ${fmtDur(s.secs)}</span></li>`).join("")}</ol>`;}
function tripTotals(){let t=0,m=0,lifts=0,ok=true,rt=0,rm=0,rl=0;const p=S.prog||0;
  const per=tripLegs.map((r,li)=>{if(!r){ok=false;return null;}const s=legStats(r);t+=s.t;m+=s.m;lifts+=s.lifts;
    s.steps.forEach(x=>{x.past=stepEnd(li,x)<=p;if(!x.past){rt+=x.secs;if(x.key!=="x"){if(F[x.key].kind==="run")rm+=x.m;else rl++;}}});
    s.past=s.steps.every(x=>x.past);return s;});
  return {t,m,lifts,ok,per,rt,rm,rl,started:p>0};}
function renderSum(){const st=T().stops,el=$("tripSum");if(st.length<2){el.style.display="none";return;}const tt=tripTotals();el.style.display="block";
  el.innerHTML=tt.ok?(tt.started?`<b>${esc(T().name)}</b> · remaining<br>⏱ ${fmtDur(tt.rt)} · 🏂 ${km(tt.rm)} · 🚡 ${tt.rl} lifts`:`<b>${esc(T().name)}</b><br>⏱ ${fmtDur(tt.t)} moving · 🏂 ${km(tt.m)} · 🚡 ${tt.lifts} lifts`):`<b>${esc(T().name)}</b><br>⚠️ A leg can't be routed. Check closed lifts.`;
  el.innerHTML+='<div id="statLine" style="color:#7dd3fc"></div>';if(typeof Stats!=="undefined")Stats.line();}
function renderGuide(){
  const st=T().stops,tt=tripTotals();let h=`<div class="card"><h3>${esc(T().name)}: step by step</h3>`;
  if(st.length<2){h+=`<div class="sub">Add at least two stops to get a guide.</div></div>`;$("pGuide").innerHTML=h;return;}
  h+=`<div class="statrow"><div class="stat"><span>Moving time</span><b>${fmtDur(tt.t)}</b></div><div class="stat"><span>Snowboarded</span><b>${km(tt.m)}</b></div><div class="stat"><span>Lift rides</span><b>${tt.lifts}</b></div></div>
   ${tt.started?`<div class="statrow"><div class="stat"><span>Remaining time</span><b>${fmtDur(tt.rt)}</b></div><div class="stat"><span>Left to ride</span><b>${km(tt.rm)}</b></div><div class="stat"><span>Lifts left</span><b>${tt.rl}</b></div></div>`:""}
   <div class="sub">Moving time covers riding, lifts with typical queues, and short walks. Add your own time for lunch and breaks.${T().cut.length?" Watch the key times: "+T().cut.map(c=>esc(c[0])+" "+esc(c[1])).join(" · ")+".":""}</div></div>`;
  tt.per.forEach((s,i)=>{const a=st[i],b=st[i+1];
    h+=`<div class="card leg"><h4>${s&&s.past?"✓ ":""}Leg ${i+1}: ${esc(a.n)} → ${esc(b.n)}</h4>`;
    if(!s){h+=`<div class="sub">⚠️ No route. Something on the way is marked closed, or the stop can't be reached by lifts and pistes.</div></div>`;return;}
    h+=`<div class="sub">⏱ ${fmtDur(s.t)} · 🏂 ${km(s.m)} · 🚡 ${s.lifts} lifts${b.t?` · aim to arrive by <b>${esc(b.t)}</b>`:""}</div>${stepsHtml(s)}</div>`;});
  if(S.goal!=null&&curRoute){const s=legStats(curRoute);h=`<div class="card leg"><h4>🎯 Current route: ${S.here!=null?esc(placeOf(S.here)):"start"} → ${esc(placeOf(S.goal))}</h4><div class="sub">⏱ ${fmtDur(s.t)} · 🏂 ${km(s.m)} · 🚡 ${s.lifts} lifts</div>${stepsHtml(s)}</div>`+h;}
  h+=`<div class="sub" style="margin:4px 16px 12px">Directions come from OpenStreetMap data and may miss local details. Follow piste signs and closures on the mountain.</div>`;
  $("pGuide").innerHTML=h;
}
function cutFor(f){if(!f||f.kind!=="lift"||!f.o.n)return null;const nm=f.o.n.toLowerCase();
  return T().cut.find(([l])=>{const ll=l.toLowerCase();return nm.split(/[\s\-–]+/).some(w=>w.length>4&&ll.includes(w));})||null;}
function routeHtml(compact){
  if(S.goal==null)return "";
  if(!curRoute)return `<h4>🎯 No route found</h4><div class="sub">Something on the way may be marked closed, or the spot can't be reached by lifts and pistes. Try a nearby point.</div><div class="row"><button class="btn" data-a="clearGoal">Clear</button></div>`;
  const steps=legSteps(curRoute); const mins=Math.round(curRoute.secs/60);
  const now=nowMin(); let warn="";
  const li=steps.map(s=>{const t=stepText(s);const c=cutFor(t.f);let extra="";
    if(c){const left=toMin(c[1])-now;extra=` <span class="tag last">${esc(c[1])}${left<0?" passed":""}</span>`;if(left<0)warn="⚠️ A lift on this route may be past its last ride.";}
    return `<li>${t.ic} ${t.cls?`<span class="tag ${t.cls}" style="margin:0 2px 0 0">${t.cls==="easy"?"B":t.cls==="intermediate"?"R":t.cls==="advanced"?"K":"F"}</span>`:""}${esc(t.t)}${extra}</li>`;}).join("");
  const ls=legStats(curRoute);
  return `<h4>🎯 ${esc(placeOf(S.goal))} · ${fmtDur(ls.t)} · 🏂 ${km(ls.m)}</h4>
   ${warn?`<div style="color:var(--warn);font-size:13px">${warn}</div>`:""}
   <ol class="legs ${compact&&!S.legsOpen?"short":""}">${li}</ol>
   ${compact&&steps.length>3?`<button class="mini" data-a="legs">${S.legsOpen?"Fewer steps":"All "+steps.length+" steps"}</button> `:""}<button class="mini" data-a="clearGoal">Clear route</button> <button class="mini" data-a="guide">📋 Step-by-step</button>
   <div class="sub" style="margin-top:4px">Rough time incl. lift queues. Follow piste signs.</div>`;
}
function renderRoute(){
  const c=$("routeCard");
  if(S.goal!=null){c.innerHTML=routeHtml();return;}
  const st=T().stops; const nxt=nextStopIndex();
  c.innerHTML=`<h3>Where to next?</h3><div class="sub">Set 📍 your spot on the map, then route to any stop in this trip, or tap 🎯 Go to anywhere.</div>
   <div class="row" style="margin-top:8px">${st.map((s,i)=>`<button class="btn ${i===nxt?"pri":""}" data-a="leg" data-i="${i}">${i+1}. ${esc(s.n)}</button>`).join("")}</div>`;
}
$("routeCard").addEventListener("click",ev=>{const b=ev.target.closest("button");if(!b)return;
  if(b.dataset.a==="guide"){showPage("pGuide");return;}
  if(b.dataset.a==="leg"){if(S.here==null){S.here=nearestV(T().stops[0].ll);}S.goal=nearestV(T().stops[+b.dataset.i].ll);}
  if(b.dataset.a==="clearGoal")S.goal=null;
  afterChange(); if(S.goal!=null&&curRoute){openFs();fitRoute();showSheet(routeHtml(true));}
});
function nextStopIndex(){if(S.here==null)return 1;const st=T().stops;let bi=0,bd=1e9;st.forEach((s,i)=>{const d=hav(s.ll,C[S.here]);if(d<bd){bd=d;bi=i;}});return Math.min(bi+1,st.length-1);}
$("homeBtn").onclick=()=>{const st=T().stops;if(!st.length)return;if(S.here==null){showSheet(`<h4>Set 📍 where you are first</h4>`);S.mode="here";renderModes();return;}
  S.goal=nearestV(st[st.length-1].ll);afterChange();if(curRoute)fitRoute();showSheet(routeHtml(true));};


function fitRoute(){if(!curRoute)return;const h=Math.min(innerHeight*0.30,250);map.fitBounds(L.latLngBounds(curRoute.path.map(v=>C[v])),{paddingTopLeft:[20,56],paddingBottomRight:[56,h]});}
// ---------- page tabs ----------
const PAGES={pHome:["Ski Planner",null,"pHome"],pMap:["Map",null,"pMap"],pRide:["Ride",null,"pRide"],pStats:["Stats",null,"pStats"],pMore:["More",null,"pMore"],pPlan:["Plan route","pHome","pHome"],pGuide:["Steps","back","pHome"]};
let curPage="pHome",prevPage="pHome";
function showPage(id){if(!PAGES[id])id="pHome";const fromPg=curPage;if(id!==curPage){prevPage=curPage;curPage=id;}
  const P=PAGES[id];document.querySelectorAll("#ptabs button").forEach(b=>b.classList.toggle("on",b.dataset.p===P[2]));
  Object.keys(PAGES).forEach(p=>$(p).hidden=p!==id);
  $("pageTitle").textContent=P[0];$("backBtn").hidden=!P[1];
  const inMap=id==="pMap";shell.classList.toggle("fs",inMap);document.body.style.overflow=inMap?"hidden":"";document.querySelector("header").style.display=inMap?"none":"";
  if(inMap){setTimeout(()=>{map.invalidateSize();if(!userMoved)fitView();if(window.__globeIntro)__globeIntro();},50);}
  else{$("results").style.display="none";}
  if(id==="pGuide")renderGuide();else if(id==="pStats"){if(window.Stats)Stats.render();}else if(id==="pHome"&&window.__home)__home.render();
  else if(id==="pRide"&&window.__ride)__ride.render();else if(id==="pMore"&&window.__alerts)__alerts.render();else if(id==="pPlan"&&window.__plan)__plan.render();
  window.scrollTo(0,0);if(window.__ios)__ios.after(id,fromPg);}
$("backBtn").onclick=()=>{const P=PAGES[curPage];showPage(P[1]==="back"?(prevPage===curPage?"pHome":prevPage):P[1]);};
$("ptabs").addEventListener("click",e=>{const b=e.target.closest("button");if(b)showPage(b.dataset.p);});
// ---------- legend ----------
function sw(o){const d=o.dash?` stroke-dasharray="${o.dash}"`:"";return `<svg width="28" height="12" viewBox="0 0 28 12"><line x1="2" y1="6" x2="26" y2="6" stroke="${o.c}" stroke-width="${o.w||3.2}"${d} stroke-linecap="${o.cap||"round"}" opacity="${o.op||1}"/>${o.arrow?`<polyline points="11,2 17,6 11,10" fill="none" stroke="${o.c}" stroke-width="2" stroke-linecap="round"/>`:""}</svg>`;}
function ic(h){return `<svg width="28" height="20" viewBox="0 0 28 20">${h}</svg>`;}
function li(s,t){return `<div class="li">${s}<span>${t}</span></div>`;}
function sq(fill,stroke){return `<span class="sq" style="background:${fill};border:1px solid ${stroke||"rgba(0,0,0,.12)"}"></span>`;}
$("legendPanel").innerHTML=`<div class="ttl">Map key <button id="legendClose" aria-label="Close key">✕</button></div>${window.BASEMAP?`<label class="tog"><input type="checkbox" id="terrainCb" ${S.terrain!==false?"checked":""}> Terrain base map</label>`:""}<div class="grid">
<h5>Pistes</h5>
${NA?li(sw({c:"#16a34a"}),"Green circle · easy")+li(sw({c:"#2563eb"}),"Blue square · medium"):li(sw({c:"#3b82f6"}),"Blue · easy")+li(sw({c:"#ef4444"}),"Red · medium")}
${li(sw({c:"#0a0a0a"}),NA?"Black diamond · hard":"Black · hard")}${li(sw({c:"#f59e0b",dash:"3 5",w:2.4}),NA?"Glades / off-piste":"Freeride / route")}
${li(sw({c:"#6d28d9",arrow:true}),"Route direction")}${li(`<span style="flex:0 0 28px;text-align:center;font-weight:800;color:#b91c1c">72</span>`,"Piste number")}
<h5>Lifts</h5>
${li(sw({c:"#0f172a",dash:"7 3",w:2.6,cap:"butt"}),"Cable car / gondola")}${li(sw({c:"#475569",dash:"4 3",w:2.2,cap:"butt"}),"Chairlift")}
${li(sw({c:"#94a3b8",dash:"2 3",w:1.8,cap:"butt"}),"Drag / T-bar")}${li(sw({c:"#7c2d12",w:3}),"Train / funicular")}
${li(ic(`<circle cx="14" cy="11" r="4" fill="#fff" stroke="#0f172a" stroke-width="1.6"/>`),"Station")}
<h5>Places &amp; your plan</h5>
${li(ic(`<text x="14" y="16" text-anchor="middle" font-size="12">🍴</text>`),"Restaurant / hut")}${li(ic(`<text x="14" y="16" text-anchor="middle" font-size="11" fill="#475569">▲</text>`),"Peak")}
${li(ic(`<circle cx="14" cy="10" r="9" fill="#fff" stroke="#7c3aed" stroke-width="2"/><text x="14" y="15" text-anchor="middle" font-size="12">🏂</text>`),"You / trip start")}${li(ic(`<text x="14" y="16" text-anchor="middle" font-size="13">🎯</text>`),"Destination")}
${li(ic(`<circle cx="14" cy="11" r="8" fill="#e879f9" stroke="#0b1220" stroke-width="1.6"/><text x="14" y="15" text-anchor="middle" font-size="10" font-weight="800">1</text>`),"Trip stop")}${li(`<svg width="28" height="12" viewBox="0 0 28 12"><line x1="2" y1="6" x2="26" y2="6" stroke="#fff" stroke-width="9" stroke-linecap="round"/><line x1="2" y1="6" x2="26" y2="6" stroke="#c026d3" stroke-width="5" stroke-linecap="round"/></svg>`,"Your route")}
${li(`<svg width="28" height="14" viewBox="0 0 28 14"><line x1="3" y1="7" x2="25" y2="7" stroke="#7c3aed" stroke-width="12" stroke-linecap="round" opacity=".3"/><line x1="3" y1="7" x2="25" y2="7" stroke="#ef4444" stroke-width="3" stroke-linecap="round"/></svg>`,"Planned trip")}${li(sw({c:"#facc15",w:8,op:.8}),"Marked (clears once passed)")}${li(sw({c:"#ef4444",op:.25}),"Done")}
${li(sw({c:"#9ca3af",dash:"4 5"}),"Piste closed")}${li(sw({c:"#dc2626",dash:"3 5",w:2.2,cap:"butt"}),"Lift closed")}
${window.BASEMAP?`<h5>Terrain</h5>
${li(sq("#e2f0fb","#7fb3dc"),"Glacier")}${li(sq("#b3cea0","#8fb07b"),"Forest")}
${li(sq("#d5cec5"),"Rock")}${li(sq("#e7e2d9"),"Scree")}
${li(sq("#a3cbea","#6fa8d6"),"Lake / river")}${li(sq("#ece4d8"),"Village (buildings darker)")}
${li(`<svg width="28" height="12" viewBox="0 0 28 12"><line x1="2" y1="6" x2="26" y2="6" stroke="#a08f6b" stroke-width="5" stroke-linecap="round"/><line x1="2" y1="6" x2="26" y2="6" stroke="#fbe9a6" stroke-width="3" stroke-linecap="round"/></svg>`,"Main road")}${li(sw({c:"#6b7280",w:2.4,cap:"butt"}),"Railway")}
${li(`<svg width="28" height="12" viewBox="0 0 28 12"><path d="M2 9 Q14 1 26 7" fill="none" stroke="#8f6f50" stroke-width="1.2" opacity=".7"/><path d="M2 11 Q14 5 26 10" fill="none" stroke="#a98b6c" stroke-width=".7" opacity=".6"/></svg>`,"Contours (labels in m)")}${li(ic(`<text x="14" y="15" text-anchor="middle" font-size="11" fill="#57534e">◇</text>`),"Pass / col")}`:""}
</div><div class="note">Zoom in for station, piste-number, lift and hut labels.</div>`;
function setLegend(on){S.legend=on;save();$("legendPanel").classList.toggle("show",on);$("legendBtn").classList.toggle("on",on);}
$("legendBtn").onclick=()=>setLegend(!S.legend);
$("legendPanel").addEventListener("click",e=>{if(e.target.id==="legendClose")setLegend(false);});
$("legendPanel").addEventListener("change",e=>{if(e.target.id==="terrainCb")setTerrain(e.target.checked);});
L.DomEvent.disableClickPropagation($("legendPanel"));L.DomEvent.disableScrollPropagation($("legendPanel"));
$("searchBtn").onclick=()=>{const t=document.querySelector(".fstools");const on=!t.classList.contains("show");t.classList.toggle("show",on);$("searchBtn").classList.toggle("on",on);if(on){$("search").focus();}else{$("results").style.display="none";}};
// ---------- search ----------
const index=[];
for(const k in F){const f=F[k];const n=fname(f);if(n&&!/^Connecting/.test(n))index.push({n,k,ll:mid(f)});}
D.pois.forEach(p=>{if(p.k!=="peak")index.push({n:(p.k==="food"?"🍴 ":"🚡 ")+p.n,ll:p.ll});});
$("search").addEventListener("input",()=>{const q=$("search").value.trim().toLowerCase();const r=$("results");
  if(q.length<2){r.style.display="none";return;}
  const seen=new Set();const hits=index.filter(x=>x.n.toLowerCase().includes(q)).filter(x=>{const key=x.n;if(seen.has(key))return false;seen.add(key);return true;}).slice(0,25);
  r.innerHTML=hits.map((h,i)=>`<div data-i="${index.indexOf(h)}">${esc(h.n)}</div>`).join("")||"<div>No match</div>";r.style.display="block";});
$("results").addEventListener("click",ev=>{const d=ev.target.closest("div[data-i]");if(!d)return;const h=index[+d.dataset.i];
  $("results").style.display="none";$("search").value="";$("search").blur();document.querySelector(".fstools").classList.remove("show");$("searchBtn").classList.remove("on");
  map.setView(h.ll,15.5);
  if(h.k){const f=F[h.k];const fl=L.polyline(f.o.v.map(v=>C[v]),{renderer:ren,color:"#38bdf8",weight:12,opacity:.6,interactive:false}).addTo(gRoute);setTimeout(()=>{gRoute.removeLayer(fl);},3500);showSheet(featHtml(f,nearestV(h.ll)));}
  else showSheet(`<h4>${esc(h.n)}</h4><div class="row"><button class="btn" data-a="here" data-v="${nearestV(h.ll)}">📍 I'm here</button><button class="btn" data-a="goal" data-v="${nearestV(h.ll)}">🎯 Go here</button></div>`);});

// ---------- trips UI ----------
function renderTripSel(){$("tripSel").innerHTML=S.trips.map((t,i)=>`<option value="${i}" ${i===S.cur?"selected":""}>${esc(t.name)}</option>`).join("");}
$("tripSel").onchange=e=>{S.cur=+e.target.value;S.goal=null;afterChange();renderAllTrip();};
$("newTrip").onclick=()=>{S.trips.push({name:"New trip "+(S.trips.length+1),stops:[],cut:[]});S.cur=S.trips.length-1;S.goal=null;afterChange();renderAllTrip();
  openFs();S.mode="stop";renderModes();renderSheet();};
$("renameTrip").onclick=()=>{const el=$("tripName");if(el){el.focus();return;}
  const s=$("stops");s.insertAdjacentHTML("beforebegin",`<input id="tripName" class="fld" style="width:100%;margin-bottom:6px" value="${esc(T().name)}">`);
  const i=$("tripName");i.focus();i.onchange=i.onblur=()=>{T().name=i.value||T().name;i.remove();save();renderTripSel();};};
$("dupTrip").onclick=()=>{S.trips.push(JSON.parse(JSON.stringify(Object.assign({},T(),{name:T().name+" (copy)"}))));S.cur=S.trips.length-1;save();renderAllTrip();};
$("delTrip").onclick=()=>{const b=$("delTrip");if(b.dataset.c!=="1"){b.dataset.c="1";b.textContent="Tap again to delete";setTimeout(()=>{b.dataset.c="";b.textContent="Delete";},3000);return;}
  S.trips.splice(S.cur,1);if(!S.trips.length)S.trips=[defaultTrip()];S.cur=0;b.dataset.c="";b.textContent="Delete";S.goal=null;afterChange();renderAllTrip();};
function renderStops(){
  const st=T().stops;
  $("stops").innerHTML=st.length?st.map((s,i)=>`<li><div class="num">${i+1}</div><div class="nm"><input data-i="${i}" data-f="n" value="${esc(s.n)}"></div>
    <input class="tm" data-i="${i}" data-f="t" placeholder="time" value="${esc(s.t)}" inputmode="numeric">
    <button class="mini" data-a="up" data-i="${i}" ${i?"":"disabled"}>↑</button><button class="mini" data-a="del" data-i="${i}">✕</button></li>`).join("")
    :`<li class="sub">No stops yet. Open the map and use ➕ Stop.</li>`;
}
$("stops").addEventListener("change",ev=>{const i=ev.target.dataset.i,f=ev.target.dataset.f;if(i==null)return;T().stops[+i][f]=ev.target.value;save();renderRoute();});
$("stops").addEventListener("click",ev=>{const b=ev.target.closest("button");if(!b)return;const i=+b.dataset.i,st=T().stops;
  if(b.dataset.a==="del")st.splice(i,1); if(b.dataset.a==="up"&&i>0)[st[i-1],st[i]]=[st[i],st[i-1]];
  save();drawPins();drawRoute();renderStops();renderRoute();});
function renderCuts(){
  const c=T().cut;
  $("cutoffs").innerHTML=c.length?c.map(([l,t],i)=>`<li><div class="nm"><input data-i="${i}" data-f="0" value="${esc(l)}"></div><input class="tm" data-i="${i}" data-f="1" value="${esc(t)}" placeholder="HH:MM"><button class="mini" data-a="del" data-i="${i}">✕</button></li>`).join("")
   :`<li class="sub">No key times. Add last-lift times for the lifts you depend on.</li>`;
}
$("cutoffs").addEventListener("change",ev=>{const i=ev.target.dataset.i,f=ev.target.dataset.f;if(i==null)return;T().cut[+i][+f]=ev.target.value;save();renderChips();if(window.onCutsChanged)onCutsChanged();});
$("cutoffs").addEventListener("click",ev=>{const b=ev.target.closest("button");if(!b)return;T().cut.splice(+b.dataset.i,1);save();renderCuts();renderChips();});
$("addCut").onclick=()=>{T().cut.push(["Last lift","16:00"]);save();renderCuts();renderChips();};

// ---------- clock ----------
function toMin(s){const m=/^(\d{1,2})[:.h]?(\d{2})$/.exec(String(s).trim());return m?(+m[1])*60+(+m[2]):NaN;}
function nowMin(){const d=new Date();return d.getHours()*60+d.getMinutes();}
function fmt(m){if(isNaN(m))return"—";if(m<0)return"passed";const h=Math.floor(m/60);return(h?h+"h ":"")+(m%60)+"m";}
function renderChips(){
  const d=new Date(),now=nowMin();
  let h=`<div class="chip"><span>Phone time</span><b>${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}</b></div>`;
  h+=T().cut.map(([l,t])=>{const left=toMin(t)-now;const c=isNaN(left)?"off":left<0?"off":left<20?"bad":left<60?"warn":"ok";
    return `<div class="chip ${c}"><span>${esc(l)} · ${esc(t)}</span><b>${fmt(left)}</b></div>`;}).join("");
  $("chips").innerHTML=h;
}
function renderWhere(){
  $("whereLine").innerHTML=S.here==null?"Open the map and tap 📍 I'm here to set your spot.":`📍 ${esc(placeOf(S.here))}`;
}
// ---------- status ----------
function renderStatus(){
  const k=S.closed.keys;
  $("statusList").innerHTML=k.length?`<div class="sub" style="margin-bottom:4px">Marked closed today:</div>`+k.map(x=>F[x]?`<div class="statusitem"><span>⛔ ${esc(fname(F[x]))}</span><button class="mini" data-k="${x}">Reopen</button></div>`:"").join("")+`<div class="row" style="margin-top:6px"><button class="mini" id="reopenAll">Reopen all</button></div>`
   :`<div class="sub">Nothing marked closed today.</div>`;
}
$("statusList").addEventListener("click",ev=>{const b=ev.target.closest("button");if(!b)return;
  if(b.id==="reopenAll")S.closed.keys=[];else tog(S.closed.keys,b.dataset.k);
  save();buildGraph();restyle();renderStatus();drawRoute();renderRoute();});
// prefs
[["pAvoidDrag","avoidDrag"],["pNoBlack","noBlack"],["pFree","free"],["pDown","down"]].forEach(([id,k])=>{const el=$(id);el.checked=!!S.prefs[k];
  el.onchange=()=>{S.prefs[k]=el.checked;save();buildGraph();drawRoute();renderRoute();};});
// tabs
$("tabbar").addEventListener("click",ev=>{const b=ev.target.closest("button");if(!b)return;document.querySelectorAll("#tabbar button").forEach(x=>x.classList.toggle("on",x===b));document.querySelectorAll(".tab").forEach(t=>t.hidden=t.id!==b.dataset.t);});

function renderAllTrip(){renderTripSel();renderStops();renderCuts();renderChips();drawPins();renderRoute();}
// ---------- boot ----------
if(S.legend===undefined)S.legend=false; setLegend(!!S.legend);
buildGraph(); drawBase(); drawOver(); drawLabels(); drawArrows();
// ---------- globe: intro animation + "where am I" view ----------
const G=(function(){
  const el=$("globe"), cv=el.querySelector("canvas"), ctx=cv.getContext("2d"), cap=$("globeCap");
  if(!window.d3||!window.topojson||!window.WORLD)return {intro(){},open(){},close(){},setMe(){},isOpen:()=>false};
  const countries=topojson.feature(WORLD,WORLD.objects.countries), land=topojson.feature(WORLD,WORLD.objects.land);
  const borders=topojson.mesh(WORLD,WORLD.objects.countries,(a,b)=>a!==b);
  const MH=[RS.center[1],RS.center[0]]; const sw=bounds.getSouthWest(),ne=bounds.getNorthEast();
  const area={type:"Polygon",coordinates:[[[sw.lng,sw.lat],[sw.lng,ne.lat],[ne.lng,ne.lat],[ne.lng,sw.lat],[sw.lng,sw.lat]]]};
  const proj=d3.geoOrthographic().clipAngle(90).precision(.4), path=d3.geoPath(proj,ctx), grat=d3.geoGraticule10();
  let me=null, W=0,H=0, raf=null, isOpen=false, view={c:MH,s:300}, pulse=0;
  function sizeIt(){const r=el.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);W=r.width;H=r.height;cv.width=W*dpr;cv.height=H*dpr;cv.style.width=W+"px";cv.style.height=H+"px";ctx.setTransform(dpr,0,0,dpr,0,0);}
  const R0=()=>0.42*Math.min(W,H);
  function draw(c,s){
    proj.translate([W/2,H/2]).scale(s).rotate([-c[0],-c[1]]);
    ctx.clearRect(0,0,W,H);
    const g=ctx.createRadialGradient(W/2,H/2,s*.9,W/2,H/2,s*1.18);g.addColorStop(0,"rgba(96,165,250,.35)");g.addColorStop(1,"rgba(96,165,250,0)");
    if(s<Math.max(W,H)){ctx.fillStyle=g;ctx.beginPath();ctx.arc(W/2,H/2,s*1.18,0,7);ctx.fill();}
    ctx.beginPath();path({type:"Sphere"});ctx.fillStyle="#0f2a52";ctx.fill();
    ctx.beginPath();path(grat);ctx.strokeStyle="rgba(148,163,184,.18)";ctx.lineWidth=.6;ctx.stroke();
    ctx.beginPath();path(land);ctx.fillStyle="#e7edf4";ctx.fill();
    ctx.beginPath();path(borders);ctx.strokeStyle="rgba(100,116,139,.7)";ctx.lineWidth=.7;ctx.stroke();
    ctx.beginPath();path(area);ctx.fillStyle="rgba(124,58,237,.35)";ctx.fill();ctx.strokeStyle="#7c3aed";ctx.lineWidth=1.5;ctx.stroke();
    if(me){ctx.beginPath();path({type:"LineString",coordinates:[me,MH]});ctx.setLineDash([6,5]);ctx.strokeStyle="#7c3aed";ctx.lineWidth=2.5;ctx.stroke();ctx.setLineDash([]);
      dot(me,"#2563eb","You");}
    dot(MH,"#ef4444",RS.name,true);
  }
  function dot(p,col,label,pul){const vis=d3.geoDistance(p,proj.invert([W/2,H/2]))<Math.PI/2-0.02;if(!vis)return;const q=proj(p);
    if(pul){const r=6+6*((pulse%60)/60);ctx.beginPath();ctx.arc(q[0],q[1],r,0,7);ctx.fillStyle=`rgba(239,68,68,${.45*(1-(pulse%60)/60)})`;ctx.fill();}
    ctx.beginPath();ctx.arc(q[0],q[1],5.5,0,7);ctx.fillStyle=col;ctx.fill();ctx.lineWidth=2;ctx.strokeStyle="#fff";ctx.stroke();
    ctx.font="600 12px -apple-system,Segoe UI,Roboto,sans-serif";ctx.lineWidth=3;ctx.strokeStyle="rgba(2,6,23,.8)";ctx.strokeText(label,q[0]+9,q[1]+4);ctx.fillStyle="#fff";ctx.fillText(label,q[0]+9,q[1]+4);}
  const ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
  function show(on){el.style.display=on?"block":"none";el.style.opacity=1;}
  function stop(){if(raf)cancelAnimationFrame(raf);raf=null;}
  function intro(){
    if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    show(true);sizeIt();cap.textContent="";$("globeX").style.display="none";$("globeSkip").style.display="block";
    const from=me||[-38,30], interp=d3.geoInterpolate(from,MH), r0=R0(), rMax=r0*55, t0=performance.now();
    const T1=1700,T2=1500,FADE=900;
    function frame(now){const t=now-t0;pulse++;
      if(t<T1){draw(interp(ease(t/T1)),r0);}
      else{const u=Math.min(1,(t-T1)/T2);draw(MH,r0*Math.pow(rMax/r0,ease(u)));
        if(t>T1+T2-FADE)el.style.opacity=Math.max(0,1-(t-(T1+T2-FADE))/FADE);}
      if(t<T1+T2)raf=requestAnimationFrame(frame);else{stop();show(false);}}
    raf=requestAnimationFrame(frame);
  }
  function fit(){if(!me){view={c:MH,s:R0()*1.2};return;}
    const d=d3.geoDistance(me,MH);view.c=d3.geoInterpolate(me,MH)(.5);
    view.s=Math.min(R0()*400,Math.max(R0(),0.36*Math.min(W,H)/Math.max(0.002,Math.sin(d/2))));}
  function caption(){if(!me){cap.innerHTML=`🌍 ${RS.name}<br><span>Turn on 📡 GPS to see where you are</span>`;return;}
    const km=6371*d3.geoDistance(me,MH);
    cap.innerHTML=`📡 You're <b>${km<10?km.toFixed(1):Math.round(km).toLocaleString()} km</b> from ${RS.centerName}<br><span>Drag to spin · ✕ back to the trail map</span>`;}
  function loop(){pulse++;draw(view.c,view.s);raf=requestAnimationFrame(loop);}
  function open(){stop();isOpen=true;show(true);sizeIt();$("globeX").style.display="block";$("globeSkip").style.display="none";fit();caption();loop();}
  function close(){isOpen=false;stop();show(false);}
  // drag to spin
  let drag=null;
  el.addEventListener("pointerdown",e=>{if(!isOpen||e.target.tagName==="BUTTON")return;drag=[e.clientX,e.clientY,view.c.slice()];el.setPointerCapture(e.pointerId);});
  el.addEventListener("pointermove",e=>{if(!drag)return;const k=90/view.s;view.c=[drag[2][0]-(e.clientX-drag[0])*k,Math.max(-80,Math.min(80,drag[2][1]+(e.clientY-drag[1])*k))];});
  el.addEventListener("pointerup",()=>{drag=null;});
  $("globeSkip").onclick=e=>{e.stopPropagation();stop();el.style.transition="opacity .3s";el.style.opacity=0;setTimeout(()=>{show(false);el.style.transition="";},300);};
  $("globeX").onclick=e=>{e.stopPropagation();close();};
  window.addEventListener("resize",()=>{if(isOpen){sizeIt();fit();}});
  return {intro,open,close,isOpen:()=>isOpen,setMe(p){me=p;if(isOpen){fit();caption();}}};
})();
const GlobeCtl=L.Control.extend({options:{position:"bottomright"},onAdd(){const d=L.DomUtil.create("div","leaflet-bar");const b=L.DomUtil.create("a","rstc",d);b.href="#";b.title="Globe: where am I?";b.innerHTML="🌍";
  L.DomEvent.on(b,"click",e=>{L.DomEvent.stop(e);G.open();});return d;}});
new GlobeCtl().addTo(map);
if(S.lastPos)G.setMe(S.lastPos);
window.__globeIntro=()=>{if(window.__introDone)return;window.__introDone=true;setTimeout(()=>G.intro(),60);};

// ---------- elevation grid + 3D view ----------
(function(){
  const DM=window.DEMDATA; if(!DM)return;
  const raw=atob(DM.b64), Z=new Int16Array(raw.length/2);
  for(let i=0;i<Z.length;i++)Z[i]=raw.charCodeAt(2*i)|(raw.charCodeAt(2*i+1)<<8);
  const NX=DM.nx,NY=DM.ny;
  window.ELEV=function(lat,lng){const fx=(lng-DM.w)/(DM.e-DM.w)*(NX-1),fy=(DM.n-lat)/(DM.n-DM.s)*(NY-1);
    if(fx<0||fy<0||fx>NX-1||fy>NY-1)return null;const i=Math.min(NX-2,Math.floor(fx)),j=Math.min(NY-2,Math.floor(fy)),dx=fx-i,dy=fy-j;
    const a=Z[j*NX+i],b=Z[j*NX+i+1],c=Z[(j+1)*NX+i],d=Z[(j+1)*NX+i+1];return a*(1-dx)*(1-dy)+b*dx*(1-dy)+c*(1-dx)*dy+d*dx*dy;};
  if(!window.THREE)return;
  const el=$("v3d"); let R=null;
  const LAT0=(DM.n+DM.s)/2, KX=111320*Math.cos(LAT0*Math.PI/180), KY=110540, EX=RS.view3d.ex, V3D=RS.view3d, LS=RS.view3d.lab||1;
  const Wm=(DM.e-DM.w)*KX, Hm=(DM.n-DM.s)*KY;
  const toXYZ=(lat,lng,lift=0)=>{const e=(ELEV(lat,lng)||1500)+lift;return new THREE.Vector3((lng-DM.w)*KX-Wm/2,e*EX,(DM.n-lat)*KY-Hm/2);};
  const TEX=2048;
  function texPt(lat,lng){return [(lng-DM.w)/(DM.e-DM.w)*TEX,(DM.n-lat)/(DM.n-DM.s)*TEX];}
  // shaded relief + trails, drawn into one texture draped over the terrain
  let reliefCanvas=null;
  function relief(){
    if(reliefCanvas)return reliefCanvas;
    const cv=document.createElement("canvas");cv.width=NX;cv.height=NY;const g=cv.getContext("2d"),img=g.createImageData(NX,NY);
    const cell=((DM.e-DM.w)*KX)/(NX-1), cellY=((DM.n-DM.s)*KY)/(NY-1), L=[-0.55,-0.6,0.58];
    for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){
      const zl=Z[j*NX+Math.max(0,i-1)],zr=Z[j*NX+Math.min(NX-1,i+1)],zu=Z[Math.max(0,j-1)*NX+i],zd=Z[Math.min(NY-1,j+1)*NX+i],z=Z[j*NX+i];
      const dzdx=(zr-zl)/(2*cell),dzdy=(zd-zu)/(2*cellY);let nx=-dzdx,ny=-dzdy,nz=1;const nl=Math.hypot(nx,ny,nz);nx/=nl;ny/=nl;nz/=nl;
      let sh=Math.max(0,nx*L[0]+ny*L[1]+nz*L[2]);const slope=Math.acos(nz)*180/Math.PI;
      // snow above ~1700 m, forest/valley tint below; steep faces show rock
      let r,gg,b;
      if(z<1700){r=150;gg=170;b=150;}else{r=246;gg=248;b=252;}
      if(slope>38){const k=Math.min(1,(slope-38)/14);r=r*(1-k)+120*k;gg=gg*(1-k)+118*k;b=b*(1-k)+122*k;}
      const s=0.62+0.48*sh;const o=(j*NX+i)*4;img.data[o]=Math.min(255,r*s);img.data[o+1]=Math.min(255,gg*s);img.data[o+2]=Math.min(255,b*s*1.03);img.data[o+3]=255;}
    g.putImageData(img,0,0);reliefCanvas=cv;return cv;}
  // terrain base map tiles (z13) re-projected onto the texture, loaded once in the background
  let baseTex=null;
  function loadBaseTex(cb){
    const BM=window.BASEMAP;if(!BM||baseTex)return;const keys=Object.keys(BM.tiles).filter(k=>k.startsWith("13/"));if(!keys.length)return;
    const cv=document.createElement("canvas");cv.width=cv.height=TEX;const g=cv.getContext("2d");let left=keys.length;
    const lon=(x)=>x/8192*360-180, lat=(y)=>{const n=Math.PI-2*Math.PI*y/8192;return 180/Math.PI*Math.atan(Math.sinh(n));};
    g.fillStyle="#f7f9fb";g.fillRect(0,0,TEX,TEX);
    keys.forEach(k=>{const [,x,y]=k.split("/").map(Number);const im=new Image();
      im.onload=im.onerror=()=>{if(im.naturalWidth){const a=texPt(lat(y),lon(x)),b=texPt(lat(y+1),lon(x+1));g.drawImage(im,a[0],a[1],b[0]-a[0]+.6,b[1]-a[1]+.6);}
        if(--left===0){baseTex=cv;if(cb)cb();}};
      im.src="data:image/webp;base64,"+BM.tiles[k];});}
  setTimeout(()=>loadBaseTex(()=>{if(R&&el.style.display==="block"){paintTexture(R.cv);R.tex.needsUpdate=true;}}),2500);
  function paintTexture(cv){
    const g=cv.getContext("2d");g.imageSmoothingEnabled=true;g.drawImage(baseTex||relief(),0,0,TEX,TEX);
    const line=(pts,col,w,dash)=>{g.beginPath();pts.forEach((p,i)=>{const q=texPt(p[0],p[1]);i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]);});g.strokeStyle=col;g.lineWidth=w;g.setLineDash(dash||[]);g.lineCap="round";g.lineJoin="round";g.stroke();g.setLineDash([]);};
    // planned trip (remaining) as a soft band
    if(typeof tripPath!=="undefined"&&tripPath.length>1)line(tripPath.slice(S.prog||0).map(v=>C[v]),"rgba(124,58,237,.45)",16);
    for(const k in F){const f=F[k];if(f.kind!=="run")continue;const c=dclass(f.o.d);
      line(f.o.v.map(v=>C[v]),S.closed.keys.includes(k)?"#9ca3af":dcolor(f.o.d),c==="freeride"?2.5:4,c==="freeride"?[4,6]:null);}
    S.hl.forEach(k=>{if(F[k])line(F[k].o.v.map(v=>C[v]),"rgba(250,204,21,.8)",9);});
    if(curRoute)line(curRoute.path.map(v=>C[v]),"#c026d3",6);
  }
  function sprite(text,opts){opts=opts||{};const fs=opts.fs||30,pad=10;const c=document.createElement("canvas"),g=c.getContext("2d");
    g.font=`${opts.bold?"800":"600"} ${fs}px -apple-system,Segoe UI,Roboto,sans-serif`;const w=Math.ceil(g.measureText(text).width)+pad*2,h=fs+pad*1.6;c.width=w;c.height=h;
    g.font=`${opts.bold?"800":"600"} ${fs}px -apple-system,Segoe UI,Roboto,sans-serif`;
    if(!opts.plain){g.fillStyle=opts.bg||"rgba(255,255,255,.88)";const r=h/2.4;g.beginPath();g.moveTo(r,0);g.arcTo(w,0,w,h,r);g.arcTo(w,h,0,h,r);g.arcTo(0,h,0,0,r);g.arcTo(0,0,w,0,r);g.fill();}
    g.fillStyle=opts.color||"#0f172a";g.textBaseline="middle";g.fillText(text,pad,h/2+1);
    const t=new THREE.CanvasTexture(c);t.minFilter=THREE.LinearFilter;const m=new THREE.SpriteMaterial({map:t,depthTest:false,transparent:true});
    const s=new THREE.Sprite(m);const k=opts.scale||5.5;s.scale.set(w*k,h*k,1);s.renderOrder=10;return s;}
  function build(){
    const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
    el.insertBefore(renderer.domElement,el.firstChild);
    const scene=new THREE.Scene();scene.background=new THREE.Color(0x9cc3e6);scene.fog=new THREE.Fog(0xb7d3ec,V3D.fog[0],V3D.fog[1]);
    const cam=new THREE.PerspectiveCamera(50,1,30,120000);
    const ST=2,MX=Math.floor((NX-1)/ST)+1,MY=Math.floor((NY-1)/ST)+1;const geo=new THREE.PlaneGeometry(Wm*(MX-1)*ST/(NX-1),Hm*(MY-1)*ST/(NY-1),MX-1,MY-1);geo.rotateX(-Math.PI/2);
    geo.translate(-(Wm-Wm*(MX-1)*ST/(NX-1))/2,0,-(Hm-Hm*(MY-1)*ST/(NY-1))/2);
    const pos=geo.attributes.position;for(let j=0;j<MY;j++)for(let i=0;i<MX;i++){pos.setY(j*MX+i,Z[(j*ST)*NX+i*ST]*EX);}
    geo.computeVertexNormals();
    const cv=document.createElement("canvas");cv.width=cv.height=TEX;paintTexture(cv);
    const tex=new THREE.CanvasTexture(cv);tex.anisotropy=renderer.capabilities.getMaxAnisotropy();
    const mat=new THREE.MeshBasicMaterial({map:tex});const mesh=new THREE.Mesh(geo,mat);scene.add(mesh);
    // skirt so the edges don't look paper-thin
    scene.add(new THREE.AmbientLight(0xffffff,.55));const sun=new THREE.DirectionalLight(0xffffff,.65);sun.position.set(-1,1.4,-.6);scene.add(sun);
    // lifts as cables above the ground
    const liftGroup=new THREE.Group();scene.add(liftGroup);
    for(const k in F){const f=F[k];if(f.kind!=="lift")continue;const v=f.o.v;const a=C[v[0]],b=C[v[v.length-1]];
      const pa=toXYZ(a[0],a[1],12),pb=toXYZ(b[0],b[1],12);const mid=pa.clone().lerp(pb,.5);mid.y=Math.max(mid.y,(ELEV((a[0]+b[0])/2,(a[1]+b[1])/2)||0)*EX+25);
      const curve=new THREE.QuadraticBezierCurve3(pa,mid,pb);const g2=new THREE.BufferGeometry().setFromPoints(curve.getPoints(24));
      const closed=S.closed.keys.includes(k);liftGroup.add(new THREE.Line(g2,new THREE.LineBasicMaterial({color:closed?0xdc2626:0x111827})));}
    // labels
    const labels=new THREE.Group();scene.add(labels);
    RS.villages.forEach(([n,la,lo])=>{const s=sprite(n.toUpperCase(),{bold:true,fs:34,scale:7*LS});s.position.copy(toXYZ(la,lo,250));labels.add(s);});
    const mh=sprite(RS.peak.t,{fs:32,scale:7*LS,bg:"rgba(15,23,42,.75)",color:"#fff"});mh.position.copy(toXYZ(RS.peak.ll[0],RS.peak.ll[1],180*EX/1.12));labels.add(mh);
    const seen=new Set();D.pois.forEach(p=>{if(p.k!=="station"||seen.has(p.n))return;if(!majorEnds.some(e=>hav(e,p.ll)<150))return;seen.add(p.n);const s=sprite(p.n,{fs:26,scale:5*LS});s.position.copy(toXYZ(p.ll[0],p.ll[1],90));labels.add(s);});
    const rider=sprite("🏂",{fs:48,scale:8*LS,plain:true});scene.add(rider);
    const ctl=new THREE.OrbitControls(cam,renderer.domElement);ctl.enableDamping=true;ctl.dampingFactor=.08;ctl.maxPolarAngle=Math.PI*.47;ctl.minDistance=600;ctl.maxDistance=45000;ctl.screenSpacePanning=false;
    R={renderer,scene,cam,ctl,tex,cv,rider,liftGroup};
  }
  function frameOn(lat,lng,dist){const t=toXYZ(lat,lng);R.ctl.target.copy(t);R.cam.position.set(t.x+dist*.55,t.y+dist*.62,t.z+dist*.75);R.ctl.update();}
  let raf=null;
  function resize(){const r=el.getBoundingClientRect();R.renderer.setSize(r.width,r.height,false);R.renderer.domElement.style.width=r.width+"px";R.renderer.domElement.style.height=r.height+"px";R.cam.aspect=r.width/Math.max(1,r.height);R.cam.updateProjectionMatrix();}
  function loop(){R.ctl.update();R.renderer.render(R.scene,R.cam);raf=requestAnimationFrame(loop);}
  function open(){
    if(!shell.classList.contains("fs"))openFs();
    el.style.display="block";shell.classList.add("in3d");if(!R){build();}else{paintTexture(R.cv);R.tex.needsUpdate=true;}
    const me=S.here!=null?C[S.here]:(T().stops[0]?T().stops[0].ll:RS.center);R.rider.position.copy(toXYZ(me[0],me[1],140));
    setTimeout(()=>{resize();if(!R.framed){const tg=V3D.center&&S.here==null?RS.center:me;frameOn(tg[0],tg[1],V3D.dist);R.framed=true;}if(!raf)loop();},30);
    toast("🏔️ 3D: drag to rotate, pinch to zoom, two fingers to tilt");
  }
  function close(){el.style.display="none";shell.classList.remove("in3d");if(raf)cancelAnimationFrame(raf);raf=null;}
  $("v3dX").onclick=e=>{e.stopPropagation();close();};
  $("v3dHome").onclick=e=>{e.stopPropagation();const me=S.here!=null?C[S.here]:T().stops[0].ll;frameOn(me[0],me[1],V3D.dist);};
  window.addEventListener("resize",()=>{if(R&&el.style.display==="block")resize();});
  const Ctl3D=L.Control.extend({options:{position:"bottomright"},onAdd(){const d=L.DomUtil.create("div","leaflet-bar");const b=L.DomUtil.create("a","rstc",d);b.href="#";b.title="3D view";b.innerHTML="<b style='font-size:13px'>3D</b>";
    L.DomEvent.on(b,"click",e=>{L.DomEvent.stop(e);open();});return d;}});
  new Ctl3D().addTo(map);
  const _close=closeFs; // leaving full screen also leaves 3D
  $("closeFs").addEventListener("click",close);
})();

// ---------- run stats: record GPS track, detect lifts & runs ----------
const Stats=(function(){
  const PFX="msp-day-", dayKey=d=>PFX+d;
  const today=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");};
  let day=today(), pts=load(day), view=day, cache=null, live=false;
  function load(d){try{return JSON.parse(localStorage.getItem(dayKey(d))||"[]");}catch(e){return [];}}
  function store(){try{localStorage.setItem(dayKey(day),JSON.stringify(pts));}catch(e){}}
  function days(){const out=[];try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith(PFX))out.push(k.slice(PFX.length));}}catch(e){}return out.sort().reverse();}
  const elevAt=(la,lo,gpsAlt)=>{if(window.ELEV){const e=ELEV(la,lo);if(e!=null)return e;}return gpsAlt!=null?Math.round(gpsAlt):null;};
  let lastSave=0,lastRender=0;
  function add(p){ // p: {coords:{latitude,longitude,accuracy,altitude,speed}, timestamp?}
    const c=p.coords; if((c.accuracy||0)>60)return; const d=today(); if(d!==day){day=d;pts=load(d);}
    const t=Math.round((p.timestamp||Date.now())/1000), la=+c.latitude.toFixed(5), lo=+c.longitude.toFixed(5);
    const last=pts[pts.length-1]; if(last&&t-last[0]<2)return;
    if(last&&hav([last[1],last[2]],[la,lo])<4&&t-last[0]<30)return; // standing still
    pts.push([t,la,lo,elevAt(la,lo,c.altitude),c.speed!=null&&c.speed>=0?+c.speed.toFixed(1):null]);
    cache=null; live=true; const now=Date.now(); if(now-lastSave>15000){lastSave=now;store();}
    if(view===day&&now-lastRender>5000){lastRender=now;render();}
  }
  function smoothElev(P){const n=P.length,out=new Array(n);let j0=0,j1=0,sum=0,cnt=0;
    for(let i=0;i<n;i++){while(j1<n&&P[j1][0]-P[i][0]<=20){if(P[j1][3]!=null){sum+=P[j1][3];cnt++;}j1++;}
      while(P[i][0]-P[j0][0]>20){if(P[j0][3]!=null){sum-=P[j0][3];cnt--;}j0++;}out[i]=cnt?sum/cnt:null;}return out;}
  const GR=0.0005, grid=new Map();
  for(const k in F){const f=F[k];f.o.v.forEach(v=>{const c=C[v],g=Math.floor(c[0]/GR)+":"+Math.floor(c[1]/GR);if(!grid.has(g))grid.set(g,[]);grid.get(g).push([v,k,f.kind]);});}
  function nearestFeat(la,lo,kind){let best=null,bd=45;const gx=Math.floor(la/GR),gy=Math.floor(lo/GR);
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){const L0=grid.get((gx+dx)+":"+(gy+dy));if(!L0)continue;
      for(const [v,k,kd] of L0){if(kd!==kind)continue;const d=hav(C[v],[la,lo]);if(d<bd){bd=d;best=k;}}}return best;}
  function analyse(P){
    if(P.length<5)return {legs:[],runs:[],lifts:[],tot:null};
    const E=smoothElev(P), TH=25; const turns=[0]; let dir=0, ext=0;
    for(let i=1;i<P.length;i++){if(E[i]==null||E[ext]==null){if(E[ext]==null)ext=i;continue;}
      if(dir>=0){if(E[i]>E[ext]){ext=i;if(dir===0&&E[i]-E[turns[0]]>TH)dir=1;}else if(E[ext]-E[i]>TH){if(dir===0&&ext!==0){turns.push(ext);}else if(dir===1)turns.push(ext);dir=-1;ext=i;}}
      if(dir<=0&&dir!==0||dir===-1){if(E[i]<E[ext]){ext=i;}else if(E[i]-E[ext]>TH){turns.push(ext);dir=1;ext=i;}}
      if(dir===0&&E[turns[0]]-E[i]>TH){dir=-1;ext=i;}}
    turns.push(P.length-1);
    const legs=[];
    for(let k=1;k<turns.length;k++){const a=turns[k-1],b=turns[k];if(b<=a)continue;const dz=(E[b]??0)-(E[a]??0);
      let dist=0,top=0;for(let i=a+1;i<=b;i++){dist+=hav([P[i-1][1],P[i-1][2]],[P[i][1],P[i][2]]);}
      for(let i=a;i<=b;i++){let s=P[i][4];if(s==null&&i>a){const dt=P[i][0]-P[i-1][0];if(dt>0)s=hav([P[i-1][1],P[i-1][2]],[P[i][1],P[i][2]])/dt;}if(s!=null&&s<36)top=Math.max(top,s);}
      legs.push({a,b,t0:P[a][0],t1:P[b][0],dz,dist,top,up:dz>0});}
    // name runs/lifts by the features they follow
    for(const L0 of legs){const cnt={};const step=Math.max(1,Math.floor((L0.b-L0.a)/25));
      for(let i=L0.a;i<=L0.b;i+=step){const k=nearestFeat(P[i][1],P[i][2],L0.up?"lift":"run");if(k)cnt[k]=(cnt[k]||0)+1;}
      const ks=Object.keys(cnt).sort((x,y)=>cnt[y]-cnt[x]);
      if(L0.up)L0.name=ks[0]?fname(F[ks[0]]):"Lift";
      else{const seen=[];for(let i=L0.a;i<=L0.b;i+=step){const k=nearestFeat(P[i][1],P[i][2],"run");if(k){const n=fname(F[k]);if(!/^Connecting/.test(n)&&seen[seen.length-1]!==n)seen.push(n);}}L0.name=seen.slice(0,4).join(" → ")||"Off-piste / unmapped";}}
    const runs=legs.filter(l=>!l.up&&-l.dz>=40), lifts=legs.filter(l=>l.up&&l.dz>=40);
    const tot={runs:runs.length,vert:runs.reduce((s,l)=>s-l.dz,0),dist:runs.reduce((s,l)=>s+l.dist,0),top:Math.max(0,...runs.map(l=>l.top)),
      ride:runs.reduce((s,l)=>s+l.t1-l.t0,0),lift:lifts.reduce((s,l)=>s+l.t1-l.t0,0),liftN:lifts.length,
      hi:Math.max(...E.filter(e=>e!=null)),start:P[0][0],end:P[P.length-1][0],longest:runs.reduce((m,l)=>l.dist>(m?m.dist:0)?l:m,null)};
    tot.avg=tot.ride?tot.dist/tot.ride:0;
    return {legs,runs,lifts,tot};
  }
  function get(d){if(d===day){if(!cache)cache=analyse(pts);return cache;}return analyse(load(d));}
  const kmh=v=>Math.round(v*3.6), mph=v=>Math.round(v*2.237), hm=s=>{const m=Math.round(s/60);return m<60?m+" min":Math.floor(m/60)+" h "+String(m%60).padStart(2,"0");};
  const clock=t=>{const d=new Date(t*1000);return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");};
  function render(){
    const el=$("pStats"); if(!el||el.hidden&&!$("tripSum"))return;
    const A=get(view), T0=A.tot, ds=days(); if(!ds.includes(day)&&pts.length)ds.unshift(day);
    const gpsOK=!!document.getElementById("gpsBtn")&&!$("gpsBtn").hidden;
    let h=`<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">📊 ${view===today()?"Today":esc(view)}</h3>
      ${ds.length>1?`<select id="dayPick">${ds.map(d=>`<option ${d===view?"selected":""}>${d}</option>`).join("")}</select>`:""}</div>`;
    if(!T0||!T0.runs&&!A.lifts.length){
      if(false){}
      h+=`<div class="sub" style="margin-top:6px">${gpsOK?"Turn on 📡 GPS on the map and ride. Lifts and runs are detected automatically, and stats appear here.":"Run stats need your phone's GPS. They work in the Ski Planner iPhone app, not inside Claude."}</div>${pts.length?`<div class="sub">${pts.length} GPS points recorded so far.</div>`:""}</div>`;}
    else{
      h+=`<div class="statrow">
        <div class="stat"><span>Runs</span><b>${T0.runs}</b></div>
        <div class="stat"><span>Vertical ↓</span><b>${Math.round(T0.vert).toLocaleString()} m</b></div>
        <div class="stat"><span>Distance ridden</span><b>${(T0.dist/1000).toFixed(1)} km</b></div>
        <div class="stat"><span>Top speed</span><b>${kmh(T0.top)} km/h</b><span>${mph(T0.top)} mph</span></div>
        <div class="stat"><span>Avg speed</span><b>${kmh(T0.avg)} km/h</b></div>
        <div class="stat"><span>Riding time</span><b>${hm(T0.ride)}</b></div>
        <div class="stat"><span>On lifts</span><b>${hm(T0.lift)}</b><span>${T0.liftN} rides</span></div>
        <div class="stat"><span>Highest point</span><b>${Math.round(T0.hi).toLocaleString()} m</b></div></div>
        <div class="sub">${clock(T0.start)}–${clock(T0.end)}${T0.longest?` · Longest run ${(T0.longest.dist/1000).toFixed(1)} km`:""}</div></div>
        <div class="card"><h3>Timeline</h3><ol class="gsteps" style="padding-left:0;list-style:none">${A.legs.filter(l=>Math.abs(l.dz)>=40).map((l,i)=>`<li data-t0="${l.t0}" data-t1="${l.t1}">${l.up?"🚡":"🏂"} <b>${clock(l.t0)}</b> ${esc(l.name)}<br><span class="tm">${l.up?"+"+Math.round(l.dz)+" m · "+hm(l.t1-l.t0):Math.round(-l.dz)+" m ↓ · "+(l.dist/1000).toFixed(1)+" km · top "+kmh(l.top)+" km/h · "+hm(l.t1-l.t0)}</span></li>`).join("")}</ol></div>`;}
    h+=`<div class="sub" style="margin:4px 16px 12px">Stats come from your phone's GPS and terrain elevation, so expect small differences from other apps. Data stays on this phone.${view===day&&pts.length?` <button class="mini" id="clearDay">Clear today</button>`:""}</div>`;
    el.innerHTML=h;
    const dp=$("dayPick");if(dp)dp.onchange=()=>{view=dp.value;render();drawTrack();};
    const cd=$("clearDay");if(cd)cd.onclick=()=>{if(cd.dataset.c!=="1"){cd.dataset.c="1";cd.textContent="Tap again to clear";return;}pts=[];cache=null;store();render();drawTrack();};
    summaryLine(); drawTrack();
    if(window.__integrations)window.__integrations.render(el,view);
  }
  function summaryLine(){const A=get(day);const el=$("statLine");if(!el)return;if(!A.tot||!A.tot.runs){el.textContent="";return;}
    el.textContent=`Today: ${A.tot.runs} runs · ${Math.round(A.tot.vert).toLocaleString()} m ↓ · top ${kmh(A.tot.top)} km/h`;}
  let trackLayer=null;
  function drawTrack(){if(trackLayer){map.removeLayer(trackLayer);trackLayer=null;}const P=view===day?pts:load(view);if(P.length<2)return;
    trackLayer=L.polyline(P.map(p=>[p[1],p[2]]),{renderer:ren,color:"#0ea5e9",weight:3,opacity:.85,dashArray:"1 5",lineCap:"round",interactive:false}).addTo(map);}
  window.addEventListener("pagehide",store);document.addEventListener("visibilitychange",()=>{if(document.hidden)store();});
  return {add,render,get,analyse,line:summaryLine,points:d=>d===day?pts:load(d),days:()=>{const ds=days();if(pts.length&&!ds.includes(day))ds.unshift(day);return ds;},show(d){view=d;render();},_pts:()=>pts,_load(arr){pts=arr;cache=null;render();}};
})();

// ---------- integrations: Apple Health, Strava, Whoop ----------
const Integrations=(function(){
  const NATIVE=!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform());
  const WEBAPP=!NATIVE&&location.protocol==="https:"&&/github\.io$/.test(location.hostname);
  const CB="https://boreder13.github.io/ski-planner/callback.html";
  const Health=NATIVE?Capacitor.registerPlugin("Health"):null, CapApp=NATIVE?Capacitor.registerPlugin("App"):null;
  const K="msp-int"; let I={}; try{I=JSON.parse(localStorage.getItem(K)||"{}");}catch(e){}
  I.strava=I.strava||{}; I.whoop=I.whoop||{}; I.health=I.health||{}; 
  const saveI=()=>{try{localStorage.setItem(K,JSON.stringify(I));}catch(e){}};
  const dayRange=d=>{const s=new Date(d+"T00:00:00");return [s,new Date(s.getTime()+864e5)];};
  const busy={};
  // ----- OAuth -----
  const SVC={
    strava:{auth:p=>`https://www.strava.com/oauth/${NATIVE?"mobile/":""}authorize?client_id=${encodeURIComponent(p.id)}&redirect_uri=${encodeURIComponent(CB)}&response_type=code&approval_prompt=auto&scope=activity:write,activity:read&state=`,
      token:"https://www.strava.com/oauth/token"},
    whoop:{auth:p=>`https://api.prod.whoop.com/oauth/oauth2/auth?client_id=${encodeURIComponent(p.id)}&redirect_uri=${encodeURIComponent(CB)}&response_type=code&scope=${encodeURIComponent("read:workout read:cycles offline")}&state=`,
      token:"https://api.prod.whoop.com/oauth/oauth2/token"}};
  function connect(svc){const st=(NATIVE?"native-":"web-")+svc+"-"+Math.random().toString(36).slice(2,12);I.pending={svc,state:st};saveI();
    const url=SVC[svc].auth(I[svc])+st; if(NATIVE)window.open(url,"_blank"); else location.href=url;}
  async function tokenRequest(svc,params){
    const body=new URLSearchParams(Object.assign({client_id:I[svc].id,client_secret:I[svc].secret},params));
    const r=await fetch(SVC[svc].token,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:body.toString()});
    const j=await r.json().catch(()=>({})); if(!r.ok||!j.access_token)throw new Error(j.message||j.error_description||j.error||("HTTP "+r.status));
    I[svc].tok={access:j.access_token,refresh:j.refresh_token||I[svc].tok&&I[svc].tok.refresh,exp:j.expires_at?j.expires_at*1000:Date.now()+(j.expires_in||3600)*1000};
    if(j.athlete)I[svc].who=[j.athlete.firstname,j.athlete.lastname].filter(Boolean).join(" ");
    saveI(); return I[svc].tok;}
  async function finish(code,state){
    const svc=(state||"").split("-")[1]||(I.pending&&I.pending.svc); if(!SVC[svc]||!code)return;
    try{await tokenRequest(svc,{code,grant_type:"authorization_code",redirect_uri:CB});I.pending=null;saveI();toast(`✅ ${svc==="strava"?"Strava":"Whoop"} connected`);}
    catch(e){toast(`Couldn't connect ${svc}: ${e.message}`);}
    rerender();}
  async function accessToken(svc){const t=I[svc].tok;if(!t)throw new Error("Not connected");
    if(Date.now()>t.exp-60000){if(!t.refresh)throw new Error("Session expired: connect again");await tokenRequest(svc,{grant_type:"refresh_token",refresh_token:t.refresh,scope:"offline"});}
    return I[svc].tok.access;}
  async function api(svc,url,opts){opts=opts||{};const tok=await accessToken(svc);opts.headers=Object.assign({},opts.headers,{Authorization:"Bearer "+tok});
    const r=await fetch(url,opts);const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.message||j.error||("HTTP "+r.status));return j;}
  // return paths: native deep link, web app query string, or pasted code
  if(NATIVE&&CapApp)CapApp.addListener("appUrlOpen",e=>{try{const u=new URL(e.url);if(u.protocol==="skiplanner:"&&!/[?&]g=skg-/.test(e.url))finish(u.searchParams.get("code"),u.searchParams.get("state"));}catch(err){}});
  if(WEBAPP){const q=new URLSearchParams(location.search);if(q.get("code")&&q.get("state")){history.replaceState(null,"",location.pathname);setTimeout(()=>{finish(q.get("code"),q.get("state"));showPage("pStats");},400);}}
  // ----- GPX for Strava -----
  function gpx(P,name){const iso=t=>new Date(t*1000).toISOString();
    return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Ski Planner" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>${esc(name)}</name><time>${iso(P[0][0])}</time></metadata><trk><name>${esc(name)}</name><type>snowboarding</type><trkseg>`+
      P.map(p=>`<trkpt lat="${p[1]}" lon="${p[2]}">${p[3]!=null?`<ele>${p[3]}</ele>`:""}<time>${iso(p[0])}</time></trkpt>`).join("")+`</trkseg></trk></gpx>`;}
  async function stravaUpload(day){
    const P=Stats.points(day),A=Stats.get(day).tot; if(P.length<10||!A)throw new Error("Not enough GPS data for this day");
    const name=`Snowboarding · ${A.runs} runs · ${Math.round(A.vert).toLocaleString()} m`;
    const desc=`${A.runs} runs, ${Math.round(A.vert)} m vertical, ${(A.dist/1000).toFixed(1)} km ridden, top ${Math.round(A.top*3.6)} km/h. Recorded with Ski Planner.`;
    const fd=new FormData();fd.append("file",new Blob([gpx(P,name)],{type:"application/gpx+xml"}),`ski-${day}.gpx`);
    fd.append("data_type","gpx");fd.append("sport_type","Snowboard");fd.append("activity_type","snowboard");fd.append("name",name);fd.append("description",desc);fd.append("external_id",`skiplanner-${day}-${P[P.length-1][0]}`);
    let up=await api("strava","https://www.strava.com/api/v3/uploads",{method:"POST",body:fd});
    for(let i=0;i<15&&!up.activity_id&&!up.error;i++){await new Promise(r=>setTimeout(r,2000));up=await api("strava",`https://www.strava.com/api/v3/uploads/${up.id}`);}
    if(up.error)throw new Error(up.error); if(!up.activity_id)throw new Error("Strava is still processing it: check the Strava app in a minute");
    I.strava.done=I.strava.done||{};I.strava.done[day]=up.activity_id;saveI();return up.activity_id;}
  async function shareGpx(day){
    const P=Stats.points(day),A=Stats.get(day).tot; if(P.length<10||!A)throw new Error("Not enough GPS data for this day");
    const name=`Snowboarding · ${A.runs} runs · ${Math.round(A.vert).toLocaleString()} m`, file=`ski-${day}.gpx`, text=gpx(P,name);
    if(NATIVE){await Health.shareFile({name:file,text});return;}
    const f=new File([text],file,{type:"application/gpx+xml"});
    if(navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f],title:name});}catch(e){if(e.name!=="AbortError")throw e;}return;}
    const a=document.createElement("a");a.href=URL.createObjectURL(f);a.download=file;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},2000);}
  // ----- Apple Health -----
  async function healthAuth(){const r=await Health.requestAuthorization();I.health.ok=true;saveI();return r;}
  async function healthSave(day){const P=Stats.points(day),A=Stats.get(day).tot;if(P.length<10||!A)throw new Error("Not enough GPS data for this day");
    await healthAuth();await Health.saveWorkout({points:P,distance:Math.round(A.dist),title:"Ski Planner"});I.health.saved=I.health.saved||{};I.health.saved[day]=true;saveI();}
  const hrCache={};
  async function heartFor(day){if(!NATIVE||!I.health.ok)return null;const c=hrCache[day];if(c&&Date.now()-c.at<120000)return c.s;
    const [s,e]=dayRange(day);try{const r=await Health.heartRate({start:s.getTime()/1000,end:e.getTime()/1000});hrCache[day]={at:Date.now(),s:r.samples||[]};return hrCache[day].s;}catch(err){return null;}}
  // ----- Whoop: strain + heart rate only -----
  const whoopCache={};
  async function whoopDay(day){if(!I.whoop.tok)return null;const c=whoopCache[day];if(c&&Date.now()-c.at<300000)return c.d;
    const [s,e]=dayRange(day),q=`start=${encodeURIComponent(s.toISOString())}&end=${encodeURIComponent(e.toISOString())}`;
    const [cyc,wo]=await Promise.all([api("whoop",`https://api.prod.whoop.com/developer/v2/cycle?${q}&limit=5`),api("whoop",`https://api.prod.whoop.com/developer/v2/activity/workout?${q}&limit=25`)]);
    const d={cycle:(cyc.records||[])[0]||null,workouts:wo.records||[]};whoopCache[day]={at:Date.now(),d};return d;}
  // ----- UI -----
  let lastEl=null,lastDay=null;
  function rerender(){if(lastEl)render(lastEl,lastDay);}
  const setupFields=(svc)=>`<div class="row" style="margin-top:6px"><input class="fld" id="${svc}Id" placeholder="Client ID" value="${esc(I[svc].id||"")}" style="flex:1;min-width:0"><input class="fld" id="${svc}Sec" placeholder="Client Secret" type="password" value="${esc(I[svc].secret||"")}" style="flex:1;min-width:0"><button class="btn" data-x="save-${svc}">Save</button></div>`;
  function render(el,day){
    lastEl=el;lastDay=day; const old=document.getElementById("intCard");if(old)old.remove();
    const has=Stats.points(day).length>=10, card=document.createElement("div");card.className="card";card.id="intCard";
    const gpxBox=`<div class="leg"><h4>🟧 Strava</h4><div class="sub">Share the day as a GPX file (save it to Files or AirDrop it to your Mac), then upload it at <a href="https://www.strava.com/upload/select" target="_blank" rel="noopener">strava.com/upload</a> and pick <b>Snowboard</b> as the sport.</div>
      <div class="row" style="margin-top:6px"><button class="btn ${has?"pri":""}" data-x="gpx-share" ${has?"":"disabled"}>📤 Share GPX file</button><a class="btn" href="https://www.strava.com/upload/select" target="_blank" rel="noopener" style="color:inherit;text-decoration:none">Open Strava upload</a></div>`;
    if(!NATIVE&&!WEBAPP){card.innerHTML=`<h3>Connections</h3><div class="sub">Apple Health and Whoop work in the Ski Planner iPhone app.</div>${gpxBox}</div>`;el.appendChild(card);card.onclick=onClick;return;}
    let h=`<h3>Connections</h3>`;
    // Apple Health
    h+=`<div class="leg"><h4>❤️ Apple Health</h4>`;
    if(!NATIVE)h+=`<div class="sub">Needs the native iPhone app (installed from Xcode).</div>`;
    else h+=`<div class="sub">${I.health.ok?"Connected. Heart rate shows per run in the timeline above.":"Saves days as Snowboarding workouts and reads heart rate for each run."}</div>
      <div class="row" style="margin-top:6px">${I.health.ok?"":`<button class="btn" data-x="health-auth">Connect</button>`}
      <button class="btn ${has?"pri":""}" data-x="health-save" ${has?"":"disabled"}>${I.health.saved&&I.health.saved[day]?"✓ Saved to Health (save again)":"Save this day to Health"}</button></div>`;
    h+=`</div>`;
    // Strava
    h+=gpxBox+`
      <details style="margin-top:8px"><summary class="sub" style="cursor:pointer">Strava subscriber? Set up one-tap upload</summary>`;
    if(!I.strava.id||!I.strava.secret)h+=`<div class="sub">One-time setup: create an app at <a href="https://www.strava.com/settings/api" target="_blank" rel="noopener">strava.com/settings/api</a> (any name, website <b>boreder13.github.io</b>, Authorization Callback Domain <b>boreder13.github.io</b>), then paste its Client ID and Client Secret:</div>${setupFields("strava")}`;
    else if(!I.strava.tok)h+=`<div class="row" style="margin-top:4px"><button class="btn pri" data-x="connect-strava">Connect Strava</button><button class="mini" data-x="reset-strava">Change app keys</button></div>${pasteRow("strava")}`;
    else{const done=I.strava.done&&I.strava.done[day];
      h+=`<div class="sub">Connected${I.strava.who?" as "+esc(I.strava.who):""}.</div><div class="row" style="margin-top:6px"><button class="btn ${has?"pri":""}" data-x="strava-up" ${has?"":"disabled"}>${done?"Upload again":"⬆️ Upload this day"}</button>${done?`<a class="btn" href="https://www.strava.com/activities/${done}" target="_blank" rel="noopener">View on Strava</a>`:""}<button class="mini" data-x="disc-strava">Disconnect</button></div>`;}
    h+=`</details></div>`;
    // Whoop
    h+=`<div class="leg"><h4>⚫ Whoop</h4>`;
    if(!NATIVE)h+=`<div class="sub">Needs the native iPhone app (Whoop doesn't allow web pages to connect).</div>`;
    else if(!I.whoop.id||!I.whoop.secret)h+=`<div class="sub">One-time setup: create an app at <a href="https://developer-dashboard.whoop.com/apps/create" target="_blank" rel="noopener">developer-dashboard.whoop.com</a> with redirect URL <b>${CB}</b> and scopes <b>read:workout</b>, <b>read:cycles</b> and <b>offline</b>, then paste:</div>${setupFields("whoop")}`;
    else if(!I.whoop.tok)h+=`<div class="row" style="margin-top:4px"><button class="btn pri" data-x="connect-whoop">Connect Whoop</button><button class="mini" data-x="reset-whoop">Change app keys</button></div>${pasteRow("whoop")}`;
    else h+=`<div id="whoopData" class="sub">Loading strain and heart rate…</div><div class="row" style="margin-top:6px"><button class="mini" data-x="disc-whoop">Disconnect</button></div>`;
    h+=`</div>`;
    card.innerHTML=h; el.appendChild(card);
    card.onclick=onClick;
    // async extras
    if(NATIVE&&I.health.ok)heartFor(day).then(s=>annotateHR(el,s));
    if(NATIVE&&I.whoop.tok)whoopDay(day).then(d=>showWhoop(d)).catch(e=>{const w=$("whoopData");if(w)w.textContent="Whoop: "+e.message;});
  }
  const pasteRow=svc=>`<div class="sub" style="margin-top:6px">Not sent back to the app after approving? Paste the code shown on the page:</div><div class="row"><input class="fld" id="${svc}Code" placeholder="Code" style="flex:1;min-width:0"><button class="btn" data-x="code-${svc}">OK</button></div>`;
  function annotateHR(el,s){if(!s||!s.length)return;el.querySelectorAll("li[data-t0]").forEach(li=>{const a=+li.dataset.t0,b=+li.dataset.t1;const v=s.filter(x=>x.t>=a&&x.t<=b).map(x=>x.bpm);
      if(!v.length||li.querySelector(".hr"))return;const avg=Math.round(v.reduce((p,c)=>p+c,0)/v.length),mx=Math.round(Math.max(...v));
      li.insertAdjacentHTML("beforeend",`<br><span class="tm hr">♥ ${avg} avg · ${mx} max bpm</span>`);});}
  function showWhoop(d){const w=$("whoopData");if(!w||!d)return;const c=d.cycle&&d.cycle.score;
    const fmt=t=>new Date(t).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
    let h=c?`<div class="statrow"><div class="stat"><span>Day strain</span><b>${(+c.strain).toFixed(1)}</b></div><div class="stat"><span>Avg heart rate</span><b>${c.average_heart_rate} bpm</b></div><div class="stat"><span>Max heart rate</span><b>${c.max_heart_rate} bpm</b></div></div>`:"No Whoop day data yet.";
    if(d.workouts.length)h+=d.workouts.map(x=>{const s=x.score||{};return `<div>🏂 ${esc(x.sport_name||"Workout")} ${fmt(x.start)}–${fmt(x.end)} · strain <b>${s.strain!=null?(+s.strain).toFixed(1):"–"}</b> · ♥ ${s.average_heart_rate||"–"} avg / ${s.max_heart_rate||"–"} max</div>`;}).join("");
    w.innerHTML=h;}
  async function onClick(ev){const b=ev.target.closest("[data-x]");if(!b||busy[b.dataset.x])return;const x=b.dataset.x,day=lastDay;busy[x]=1;const label=b.textContent;
    try{
      if(x.startsWith("save-")){const s=x.slice(5);I[s].id=$(s+"Id").value.trim();I[s].secret=$(s+"Sec").value.trim();saveI();}
      else if(x.startsWith("connect-"))connect(x.slice(8));
      else if(x.startsWith("reset-")){const s=x.slice(6);I[s]={};saveI();}
      else if(x.startsWith("disc-")){const s=x.slice(5);delete I[s].tok;saveI();}
      else if(x.startsWith("code-")){const s=x.slice(5),c=$(s+"Code").value.trim();if(c)await finish(c,`x-${s}`);}
      else if(x==="gpx-share"){b.textContent="Preparing…";await shareGpx(day);}
      else if(x==="health-auth"){await healthAuth();toast("❤️ Apple Health connected");}
      else if(x==="health-save"){b.textContent="Saving…";await healthSave(day);toast("❤️ Saved to Apple Health");}
      else if(x==="strava-up"){b.textContent="Uploading…";const id=await stravaUpload(day);toast("🟧 Uploaded to Strava");}
    }catch(e){toast(e.message||String(e));b.textContent=label;}
    busy[x]=0;rerender();}
  return {render,native:NATIVE};
})();

// ---------- Home dashboard: planned routes + run history ----------
const Home=(function(){
  const cache={};
  function summary(trip){
    const key=JSON.stringify([trip.stops.map(s=>s.ll),S.closed.keys,S.prefs]);
    if(cache[key])return cache[key];
    let t=0,m=0,lifts=0,ok=trip.stops.length>=2;const path=[];
    for(let i=1;i<trip.stops.length;i++){const r=dijkstra(nearestV(trip.stops[i-1].ll),nearestV(trip.stops[i].ll));
      if(!r){ok=false;continue;}const s=legStats(r);t+=s.t;m+=s.m;lifts+=s.lifts;r.path.forEach(v=>path.push(C[v]));}
    return cache[key]={t,m,lifts,ok,path};
  }
  function thumb(trip,sm){
    const pts=sm.path.length?sm.path:trip.stops.map(s=>s.ll); if(pts.length<2)return `<div class="thumb empty">🗺️</div>`;
    let a=1e9,b=-1e9,c=1e9,d=-1e9;pts.forEach(p=>{a=Math.min(a,p[0]);b=Math.max(b,p[0]);c=Math.min(c,p[1]);d=Math.max(d,p[1]);});
    const W=96,H=72,pad=7,kx=0.69,sx=(d-c)*kx||1e-6,sy=(b-a)||1e-6,k=Math.min((W-2*pad)/sx,(H-2*pad)/sy);
    const X=p=>pad+((p[1]-c)*kx)*k+((W-2*pad)-sx*k)/2, Y=p=>H-pad-((p[0]-a))*k-((H-2*pad)-sy*k)/2;
    const step=Math.max(1,Math.floor(pts.length/160)),line=pts.filter((_,i)=>i%step===0).map(p=>X(p).toFixed(1)+","+Y(p).toFixed(1)).join(" ");
    const st=trip.stops.map((s,i)=>`<circle cx="${X(s.ll).toFixed(1)}" cy="${Y(s.ll).toFixed(1)}" r="${i?3:4}" fill="${i?"#e879f9":"#fff"}" stroke="#7c3aed" stroke-width="1.5"/>`).join("");
    return `<svg class="thumb" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" rx="10" fill="#eef2f7"/><polyline points="${line}" fill="none" stroke="#7c3aed" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" opacity=".85"/>${st}</svg>`;
  }
  const kmh=v=>Math.round(v*3.6);
  function render(){
    const el=$("pHome"); if(!el)return;
    let h=`<button class="resortchip" data-pick-resort>${RS.flag} ${esc(RS.name)} <span>⌄</span></button><div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">🗺️ Planned routes</h3><button class="btn pri" data-h="new">＋ Plan a new route</button></div>`;
    h+=S.trips.map((tr,i)=>{const sm=summary(tr),cur=i===S.cur,prog=cur&&tripPath.length>1?Math.min(1,(S.prog||0)/(tripPath.length-1)):0;
      const from=tr.stops[0]?tr.stops[0].n:"No stops yet",to=tr.stops.length>1?tr.stops[tr.stops.length-1].n:"";
      return `<div class="tripcard ${cur?"cur":""}" data-h="open" data-i="${i}">${thumb(tr,sm)}<div class="tc">
        <b>${esc(tr.name)}</b>${cur?` <span class="tag" style="background:#2b4472;color:#dbeafe">current</span>`:""}
        <div class="sub">${esc(from)}${to&&to!==from?" → "+esc(to):to?" (loop)":""} · ${tr.stops.length} stop${tr.stops.length===1?"":"s"}</div>
        <div class="sub">${sm.ok?`⏱ ${fmtDur(sm.t)} · 🏂 ${km(sm.m)} · 🚡 ${sm.lifts} lifts`:tr.stops.length<2?"Add stops on the map to plan this route":"⚠️ A leg can't be routed"}</div>
        ${prog>0?`<div class="pbar"><i style="width:${Math.round(prog*100)}%"></i></div><div class="sub">${Math.round(prog*100)}% done</div>`:""}
        <div class="row" style="margin-top:6px"><button class="mini" data-h="ride" data-i="${i}">🏂 Ride</button><button class="mini" data-h="edit" data-i="${i}">✏️ Edit</button><button class="mini" data-h="map" data-i="${i}">🗺️ Map</button>${cur&&prog>0?`<button class="mini" data-h="home" data-i="${i}">🏠 Route home</button>`:""}</div></div></div>`;}).join("");
    h+=`</div>`;
    // run history
    const days=Stats.days(); const rows=days.map(d=>({d,A:Stats.get(d).tot})).filter(r=>r.A&&r.A.runs);
    h+=`<div class="card"><h3>📊 Run history</h3>`;
    if(!rows.length)h+=`<div class="sub">${Integrations.native||/github\.io$/.test(location.hostname)?"No runs recorded yet. On the map, turn on 📡 GPS and ride: lifts and runs are detected automatically.":"Run history is recorded by the Ski Planner iPhone app's GPS."}</div>`;
    else{const T0=rows.reduce((s,r)=>({runs:s.runs+r.A.runs,vert:s.vert+r.A.vert,dist:s.dist+r.A.dist,top:Math.max(s.top,r.A.top),ride:s.ride+r.A.ride}),{runs:0,vert:0,dist:0,top:0,ride:0});
      h+=`<div class="statrow"><div class="stat"><span>Days</span><b>${rows.length}</b></div><div class="stat"><span>Runs</span><b>${T0.runs}</b></div><div class="stat"><span>Vertical ↓</span><b>${Math.round(T0.vert).toLocaleString()} m</b></div><div class="stat"><span>Ridden</span><b>${(T0.dist/1000).toFixed(1)} km</b></div><div class="stat"><span>Top speed</span><b>${kmh(T0.top)} km/h</b></div></div>`;
      h+=rows.map(r=>{const dt=new Date(r.d+"T12:00:00");return `<div class="dayrow" data-h="day" data-d="${r.d}"><div><b>${dt.toLocaleDateString([],{weekday:"short",month:"short",day:"numeric"})}</b><div class="sub">${r.A.runs} runs · ${Math.round(r.A.vert).toLocaleString()} m ↓ · ${(r.A.dist/1000).toFixed(1)} km · top ${kmh(r.A.top)} km/h</div></div><span class="chev">›</span></div>`;}).join("");}
    h+=`</div>`;
    el.innerHTML=h;
  }
  $("pHome").addEventListener("click",ev=>{const b=ev.target.closest("[data-h]");if(!b)return;const a=b.dataset.h,i=b.dataset.i!=null?+b.dataset.i:null;
    if(a==="day"){showPage("pStats");Stats.show(b.dataset.d);return;}
    if(a==="new"){S.trips.push({name:"New route "+(S.trips.length+1),stops:[],cut:[]});S.cur=S.trips.length-1;S.goal=null;S.here=null;S.prog=0;save();afterChange();renderAllTrip();showPage("pPlan");return;}
    if(i!=null&&i!==S.cur){S.cur=i;S.goal=null;S.here=null;S.prog=0;save();afterChange();renderAllTrip();}
    if(a==="steps"){showPage("pGuide");return;}
    if(a==="ride"){showPage("pRide");return;}
    if(a==="edit"||a==="open"){showPage("pPlan");return;}
    if(a==="home"){showPage("pMap");setTimeout(()=>{openFs();$("homeBtn").click();},120);return;}
    showPage("pMap");setTimeout(()=>{viewMode=1;userMoved=true;fitView();},120);
  });
  return {render};
})();

// ---------- route planner, ride mode, run details, onboarding ----------
const todayKey=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");};
// ===== places index for adding stops =====
const PLACES=(function(){
  const out=[],seen=new Set();
  const add=(n,ll,ic,kind)=>{const k=n+"|"+ll[0].toFixed(3)+ll[1].toFixed(3);if(seen.has(k))return;seen.add(k);out.push({n,ll,ic,kind});};
  RS.places.forEach(([n,a,b,ic])=>add(n,[a,b],ic,ic==="🏨"?"hotel":"village"));
  D.pois.forEach(p=>{if(p.k==="station")add(p.n,p.ll,"🚡","station");else if(p.k==="food")add(p.n,p.ll,"🍴","food");});
  D.lifts.forEach(l=>{if(!l.n)return;add(l.n+" (bottom)",C[l.v[0]],"⬆️","lift");add(l.n+" (top)",C[l.v[l.v.length-1]],"⛰️","lift");});
  return out;})();
function searchPlaces(q){q=q.trim().toLowerCase();if(q.length<2)return [];const w=q.split(/\s+/);
  return PLACES.filter(p=>w.every(x=>p.n.toLowerCase().includes(x))).sort((a,b)=>{const ra=a.n.toLowerCase().startsWith(q)?0:1,rb=b.n.toLowerCase().startsWith(q)?0:1;return ra-rb||a.n.length-b.n.length;}).slice(0,20);}

// ===== route planner =====
const Plan=(function(){
  const box=$("planBox");
  function legsHtml(){const st=T().stops;if(st.length<2)return `<div class="sub">Add at least two stops to see the route.</div>`;
    const tt=tripTotals();
    let h=`<div class="statrow"><div class="stat"><span>Moving time</span><b>${tt.ok?fmtDur(tt.t):"–"}</b></div><div class="stat"><span>Snowboarded</span><b>${tt.ok?km(tt.m):"–"}</b></div><div class="stat"><span>Lift rides</span><b>${tt.ok?tt.lifts:"–"}</b></div></div>`;
    h+=tt.per.map((s,i)=>`<div class="legrow"><span class="lnum">${i+1}</span><div style="flex:1;min-width:0"><b>${esc(st[i].n)} → ${esc(st[i+1].n)}</b><div class="sub">${s?`⏱ ${fmtDur(s.t)} · 🏂 ${km(s.m)} · 🚡 ${s.lifts}`:"⚠️ Can't route this leg: check closures or move a stop"}</div></div></div>`).join("");
    return h;}
  function render(){
    const kc=$("ktCard");if(kc)$("keyTimesCard").appendChild(kc);
    const tr=T(),st=tr.stops;
    box.innerHTML=`<div class="card"><input class="fld title" id="planName" value="${esc(tr.name)}" aria-label="Route name">
      <div class="row" style="margin-top:8px"><button class="btn pri" id="planRide">🏂 Start ride</button><button class="btn" id="planSteps">📋 Steps</button><button class="btn" id="planMap">🗺️ Map</button></div></div>
      <div class="card"><h3>📍 Stops</h3>
      <ul class="planstops" id="planStops">${st.map((s,i)=>`<li data-i="${i}"><span class="grip" aria-label="Drag to reorder">⠿</span><span class="num">${i+1}</span>
        <input class="nm" data-i="${i}" data-f="n" value="${esc(s.n)}"><input class="tm" data-i="${i}" data-f="t" placeholder="arrive by" value="${esc(s.t||"")}"><button class="mini" data-del="${i}" aria-label="Remove stop">✕</button></li>`).join("")||`<li class="sub" style="padding:8px 0">No stops yet. Search below or pick them on the map.</li>`}</ul>
      <div class="addstop"><input class="fld" id="placeQ" placeholder="🔍 Add a stop: hotel, hut, lift, station…" autocomplete="off"><div id="placeRes"></div></div>
      <div class="row" style="margin-top:8px"><button class="btn" id="pickMap">📍 Pick stops on the map</button></div>
      <div class="sub" style="margin-top:6px">Drag ⠿ to reorder. “Arrive by” times show in Ride mode, and you'll be warned if you're running late.</div></div>
      <div class="card"><h3>🧭 Route</h3>${legsHtml()}</div>
      <div id="ktSlot"></div>
      <div class="card"><div class="row"><button class="mini" id="planDup">Duplicate route</button><button class="mini" id="planDel">Delete route</button></div></div>`;
    $("ktSlot").appendChild($("ktCard"));
    $("planName").onchange=e=>{tr.name=e.target.value.trim()||tr.name;save();renderTripSel();renderSum();};
    $("planRide").onclick=()=>{showPage("pRide");if(window.GPS)GPS.start();};
    $("planSteps").onclick=()=>showPage("pGuide");
    $("planMap").onclick=()=>{showPage("pMap");setTimeout(()=>{viewMode=1;userMoved=true;fitView();},80);};
    $("pickMap").onclick=()=>{S.mode="stop";save();renderModes();showPage("pMap");$("doneStops").hidden=false;toast("➕ Tap the map to add stops, then ✓ Done");};
    $("planDup").onclick=()=>$("dupTrip").click();
    $("planDel").onclick=e=>{const b=e.target;if(b.dataset.c!=="1"){b.dataset.c="1";b.textContent="Tap again to delete";return;}$("delTrip").dataset.c="1";$("delTrip").click();showPage("pHome");};
    const list=$("planStops");
    list.addEventListener("change",ev=>{const i=ev.target.dataset.i,f=ev.target.dataset.f;if(i==null)return;st[+i][f]=ev.target.value;save();if(f==="n")afterTripEdit(false);});
    list.addEventListener("click",ev=>{const d=ev.target.closest("[data-del]");if(!d)return;st.splice(+d.dataset.del,1);afterTripEdit(true);});
    enableDrag(list);
    const q=$("placeQ"),res=$("placeRes");
    q.oninput=()=>{const r=searchPlaces(q.value);res.innerHTML=r.map((p,i)=>`<div data-p="${PLACES.indexOf(p)}">${p.ic} ${esc(p.n)}</div>`).join("")||(q.value.trim().length>1?`<div class="sub">No match. Try “Pick stops on the map”.</div>`:"");};
    res.onclick=ev=>{const d=ev.target.closest("[data-p]");if(!d)return;const p=PLACES[+d.dataset.p];st.push({n:p.n,ll:C[nearestV(p.ll)].slice(),t:""});q.value="";res.innerHTML="";afterTripEdit(true);toast("Added "+p.n);};
  }
  function afterTripEdit(full){save();S.goal=null;drawPins();drawRoute();renderStops();renderRoute();if(full)render();else{const r=box.querySelector(".card:nth-of-type(3)");if(r)r.innerHTML=`<h3>🧭 Route</h3>`+legsHtml();}}
  function enableDrag(list){let drag=null;
    list.addEventListener("pointerdown",ev=>{const g=ev.target.closest(".grip");if(!g)return;const li=g.closest("li");ev.preventDefault();
      drag={li,from:+li.dataset.i,y0:ev.clientY,h:li.getBoundingClientRect().height};li.classList.add("dragging");g.setPointerCapture(ev.pointerId);});
    list.addEventListener("pointermove",ev=>{if(!drag)return;const dy=ev.clientY-drag.y0;drag.li.style.transform=`translateY(${dy}px)`;
      const items=[...list.querySelectorAll("li[data-i]")];let to=drag.from+Math.round(dy/drag.h);to=Math.max(0,Math.min(items.length-1,to));drag.to=to;
      items.forEach(it=>{const i=+it.dataset.i;if(it===drag.li)return;let off=0;if(drag.from<to&&i>drag.from&&i<=to)off=-drag.h;if(drag.from>to&&i<drag.from&&i>=to)off=drag.h;it.style.transform=off?`translateY(${off}px)`:"";});});
    const end=()=>{if(!drag)return;const {from,to}=drag;drag=null;if(to!=null&&to!==from){const st=T().stops;const [m]=st.splice(from,1);st.splice(to,0,m);}afterTripEdit(true);};
    list.addEventListener("pointerup",end);list.addEventListener("pointercancel",end);}
  return {render};
})();
window.__plan=Plan;
$("doneStops").onclick=()=>{$("doneStops").hidden=true;S.mode="info";save();renderModes();showPage("pPlan");};

// ===== ride mode =====
const Ride=(function(){
  const box=$("rideBox"); let timer=null,lastRender=0;
  function nextStop(){const st=T().stops;if(st.length<2||!tripLegs.length)return null;const p=S.prog||0;
    for(let i=0;i<tripLegs.length;i++){const r=tripLegs[i];if(!r)continue;const end=legOff[i]+r.path.length-1;if(p<end)return {i:i+1,stop:st[i+1],legIdx:i};}
    return {done:true};}
  function offRoute(){if(S.here==null||tripPath.length<2)return false;const rest=tripPath.slice(Math.max(0,(S.prog||0)-3));let md=1e9;
    for(const v of rest){const d=hav(C[v],C[S.here]);if(d<md)md=d;if(md<120)return false;}return md>150;}
  function short(s){if(s.key==="x")return {ic:"🚶",big:"Walk / skate",sub:`${Math.round(s.m)} m to the next lift or piste`};
    const f=F[s.key],o=f.o;
    if(f.kind==="lift"){const end=stationNear(s.to);return {ic:DRAG.has(o.t)?"🎿":"🚡",big:`Take ${fname(f)}`,sub:`${(LIFTNAME[o.t]||"lift").toLowerCase()}${end?" up to "+end:""} · ~${Math.max(1,Math.round(s.secs/60))} min`,f};}
    const dc=dclass(o.d);return {ic:"🏂",big:o.n||o.r?`Ride ${o.r?o.r+" ":""}${o.n||""}`.trim():"Follow the connecting piste",sub:`${DIFFWORD[dc]} · ${km(s.m)}`,dc,f};}
  function live(){const P=Stats.points(todayKey());const last=P[P.length-1];const A=Stats.get(todayKey());
    let state="—",cur=null;if(last&&Date.now()/1000-last[0]<180){const L=A.legs[A.legs.length-1];if(L){state=L.up?"On a lift":"Riding";if(!L.up)cur=L;}}
    return {spd:last&&last[4]!=null&&Date.now()/1000-last[0]<60?last[4]:null,alt:S.here!=null&&window.ELEV?ELEV(C[S.here][0],C[S.here][1]):null,A,state,cur};}
  function render(){
    if($("pRide").hidden)return; lastRender=Date.now();
    const st=T().stops,gps=window.GPS,rec=gps&&gps.on();
    let h=`<div class="card ridehead"><div class="row" style="justify-content:space-between"><div><b>${esc(T().name)}</b><div class="sub">${rec?`<span class="recbadge">● REC</span> GPS on: tracking and recording`:gps?"GPS off":"Set your spot on the map (no GPS inside Claude)"}</div></div>
      ${gps?`<button class="btn ${rec?"":"pri"}" id="rideToggle">${rec?"■ Stop":"▶ Start ride"}</button>`:`<button class="btn pri" id="rideHere">📍 Set my spot</button>`}</div></div>`;
    if(st.length<2){box.innerHTML=h+`<div class="card"><div class="sub">This route has no stops yet.</div><button class="btn pri" id="ridePlan" style="margin-top:8px">Plan the route</button></div>`;bind();return;}
    const ns=nextStop();
    if(ns&&ns.done){h+=`<div class="card banner done"><div class="bic">🏁</div><div><div class="big">Route complete</div><div class="sub">You've reached ${esc(st[st.length-1].n)}.</div></div></div>`;}
    else if(ns){
      const from=S.here!=null?S.here:nearestV(st[0].ll), res=dijkstra(from,nearestV(ns.stop.ll));
      if(offRoute())h+=`<div class="card banner warn"><div class="bic">⚠️</div><div><div class="big">Off your planned route</div><div class="sub">Here's the best way from where you are to ${esc(ns.stop.n)}.</div></div></div>`;
      if(!res)h+=`<div class="card banner warn"><div class="bic">⛔</div><div><div class="big">No route to ${esc(ns.stop.n)}</div><div class="sub">Something on the way may be marked closed.</div></div></div>`;
      else{const ls=legStats(res),steps=ls.steps,now=steps[0],then=steps[1];
        const eta=new Date(Date.now()+ls.t*1000),etaS=String(eta.getHours()).padStart(2,"0")+":"+String(eta.getMinutes()).padStart(2,"0");
        const tgt=toMin(ns.stop.t||""),late=!isNaN(tgt)&&eta.getHours()*60+eta.getMinutes()>tgt;
        if(now){const a=short(now);h+=`<div class="card banner ${a.dc||""}"><div class="bic">${a.ic}</div><div style="min-width:0"><div class="big">${esc(a.big)}</div><div class="sub">${esc(a.sub)}</div>${then?`<div class="then">Then: ${esc(short(then).big)}</div>`:""}</div></div>`;}
        h+=`<div class="card"><div class="sub">Next stop · ${ns.i+1} of ${st.length}</div><div class="nstop">${esc(ns.stop.n)}</div>
          <div class="statrow"><div class="stat"><span>Time left</span><b>${fmtDur(ls.t)}</b></div><div class="stat"><span>Distance</span><b>${km(ls.m)}</b></div><div class="stat ${late?"lateS":""}"><span>ETA${ns.stop.t?" (aim "+esc(ns.stop.t)+")":""}</span><b>${etaS}</b></div></div>
          ${late?`<div class="latebox">You're running late for ${esc(ns.stop.t)}. Consider skipping ahead or heading back now.</div>`:""}
          <div class="row" style="margin-top:6px"><button class="mini" id="rideAll">📋 All ${steps.length} steps</button><button class="mini" id="rideMap">🗺️ Show on map</button><button class="mini" id="rideHome">🏠 Route home</button></div></div>`;}
    }
    const wr=window.__alerts&&__alerts.windRisk();
    if(wr)h+=`<div class="card banner ${wr.lvl==="close"?"warn":""}" id="rideWind"><div class="bic">💨</div><div><div class="big">${wr.lvl==="close"?"Wind closure risk today":"Windy today"}</div><div class="sub">Gusts up to ${wr.worst.g} km/h at ${esc(wr.worst.p)}. Check live lift status, and see More → Wind alerts.</div></div></div>`;
    const L=live(),A=L.A.tot;
    h+=`<div class="card"><h3>📈 Live</h3><div class="statrow">
      <div class="stat"><span>Speed</span><b>${L.spd!=null?Math.round(L.spd*3.6)+" km/h":"–"}</b></div>
      <div class="stat"><span>Altitude</span><b>${L.alt!=null?Math.round(L.alt).toLocaleString()+" m":"–"}</b></div>
      <div class="stat"><span>Now</span><b style="font-size:15px">${L.state}</b></div></div>
      ${L.cur?`<div class="sub">This run: ${Math.round(-L.cur.dz)} m ↓ · ${(L.cur.dist/1000).toFixed(1)} km · top ${Math.round(L.cur.top*3.6)} km/h · ${Math.round((L.cur.t1-L.cur.t0)/60)} min</div>`:""}
      <div class="sub">Today: ${A&&A.runs?`${A.runs} runs · ${Math.round(A.vert).toLocaleString()} m ↓ · ${(A.dist/1000).toFixed(1)} km · top ${Math.round(A.top*3.6)} km/h`:"no runs recorded yet"}</div></div>`;
    box.innerHTML=h;bind();renderChips();
  }
  function bind(){
    const t=$("rideToggle");if(t)t.onclick=()=>{if(GPS.on())GPS.stop();else GPS.start();setTimeout(render,200);};
    const hr=$("rideHere");if(hr)hr.onclick=()=>{S.mode="here";save();renderModes();showPage("pMap");toast("📍 Tap where you are");};
    const rp=$("ridePlan");if(rp)rp.onclick=()=>showPage("pPlan");
    const ra=$("rideAll");if(ra)ra.onclick=()=>showPage("pGuide");
    const rm=$("rideMap");if(rm)rm.onclick=()=>{const ns=nextStop();if(ns&&ns.stop){S.goal=nearestV(ns.stop.ll);if(S.here==null)S.here=nearestV(T().stops[0].ll);afterChange();}showPage("pMap");setTimeout(()=>{fitRoute();showSheet(routeHtml(true));},120);};
    const rh=$("rideHome"),st=T().stops;if(rh)rh.onclick=()=>{if(S.here==null)S.here=nearestV(st[0].ll);S.goal=nearestV(st[st.length-1].ll);afterChange();showPage("pMap");setTimeout(()=>{fitRoute();showSheet(routeHtml(true));},120);};
  }
  setInterval(()=>{if(!$("pRide").hidden&&Date.now()-lastRender>4000)render();},5000);
  // compact state for the Lock Screen / Dynamic Island
  function state(){const st=T().stops;if(st.length<2)return null;const ns=nextStop();if(!ns)return null;
    const base={trip:T().name,stops:st.length,progress:tripPath.length>1?Math.min(1,(S.prog||0)/(tripPath.length-1)):0,then:"",late:false,off:false,color:"#7c3aed"};
    const now=new Date(),nowMin=now.getHours()*60+now.getMinutes();
    const cut=(T().cut||[]).map(c=>({l:c[0],m:toMin(c[1])})).filter(c=>!isNaN(c.m)&&c.m>nowMin).sort((a,b)=>a.m-b.m)[0];
    if(cut){const d=new Date();d.setHours(0,0,0,0);base.cutLabel=cut.l;base.cutAt=d.getTime()+cut.m*60000;}else{base.cutLabel="";base.cutAt=0;}
    if(ns.done)return Object.assign(base,{icon:"🏁",title:"Route complete",sub:"You've reached "+st[st.length-1].n,stop:st[st.length-1].n,stopIdx:st.length,dist:"–",eta:"–",progress:1});
    const from=S.here!=null?S.here:nearestV(st[0].ll),res=dijkstra(from,nearestV(ns.stop.ll));
    if(!res)return Object.assign(base,{icon:"⛔",title:"No route to "+ns.stop.n,sub:"Something on the way may be closed",stop:ns.stop.n,stopIdx:ns.i+1,dist:"–",eta:"–"});
    const ls=legStats(res),steps=ls.steps,a=steps[0]?short(steps[0]):{ic:"📍",big:"You're there",sub:""};
    const eta=new Date(Date.now()+ls.t*1000),tgt=toMin(ns.stop.t||"");
    const col=a.f?(a.f.kind==="lift"?"#64748b":dcolor(a.f.o.d)):"#7c3aed";
    return Object.assign(base,{icon:a.ic,title:a.big,sub:a.sub||"",then:steps[1]?short(steps[1]).big:"",stop:ns.stop.n,stopIdx:ns.i+1,dist:km(ls.m),
      eta:String(eta.getHours()).padStart(2,"0")+":"+String(eta.getMinutes()).padStart(2,"0"),late:!isNaN(tgt)&&eta.getHours()*60+eta.getMinutes()>tgt,off:offRoute(),color:col});}
  return {render,state};
})();
// ===== Lock Screen Live Activity + Dynamic Island (native app) =====
const LiveAct=(function(){
  const NATIVE=!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform());
  const P=NATIVE?Capacitor.registerPlugin("Health"):null;
  let on=false,lastKey="",lastAt=0,err="";
  const enabled=()=>S.liveAct!==false;
  async function start(){if(!P||!enabled())return;const s=Ride.state();if(!s)return;
    try{await P.liveStart(s);on=true;err="";lastAt=Date.now();lastKey="";}catch(e){err=e.message||String(e);on=false;}render();}
  async function tick(force){if(!P||!on)return;const now=Date.now();if(!force&&now-lastAt<8000)return;const s=Ride.state();if(!s)return;
    const key=JSON.stringify([s.title,s.sub,s.dist,s.eta,s.late,s.off,s.stopIdx,Math.round(s.progress*40)]);
    if(!force&&key===lastKey&&now-lastAt<90000)return;lastKey=key;lastAt=now;
    try{const r=await P.liveUpdate(s);if(r&&r.active===false)on=false;}catch(e){}}
  async function end(){if(!P)return;on=false;try{await P.liveEnd({});}catch(e){}render();}
  function render(){const el=$("liveActBox");if(!el)return;
    el.innerHTML=`<h3>Lock Screen</h3><label class="switch"><input type="checkbox" id="laChk" ${enabled()?"checked":""}> Show directions on the Lock Screen and Dynamic Island while riding</label>
      <div class="sub">${NATIVE?(err?"⚠️ "+esc(err):on?"🟢 Showing now.":"Starts when you tap ▶ Start ride, ends when you stop."):"Available in the Ski Planner iPhone app."}</div>`;}
  document.addEventListener("change",e=>{if(e.target.id!=="laChk")return;S.liveAct=e.target.checked;save();if(!S.liveAct)end();else if(window.GPS&&GPS.on())start();render();});
  setInterval(()=>tick(),15000);
  render();
  return {start,tick,end,on:()=>on,state:()=>Ride.state()};
})();
window.__liveAct=LiveAct;

window.__ride=Ride;

// ===== run details (tap a run in Stats) =====
const RunSheet=(function(){
  const el=$("runSheet");
  function chart(vals,col,unit,h){const n=vals.length;if(n<2)return "";const W=320,H=h||80,mn=Math.min(...vals),mx=Math.max(...vals),r=(mx-mn)||1;
    const pts=vals.map((v,i)=>`${(i/(n-1)*W).toFixed(1)},${(H-4-(v-mn)/r*(H-12)).toFixed(1)}`).join(" ");
    return `<svg viewBox="0 0 ${W} ${H}" class="chart"><polyline points="0,${H} ${pts} ${W},${H}" fill="${col}" opacity=".18"/><polyline points="${pts}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round"/><text x="4" y="12" class="ct">${Math.round(mx)} ${unit}</text><text x="4" y="${H-6}" class="ct">${Math.round(mn)} ${unit}</text></svg>`;}
  function trackSvg(P){let a=1e9,b=-1e9,c=1e9,d=-1e9;P.forEach(p=>{a=Math.min(a,p[1]);b=Math.max(b,p[1]);c=Math.min(c,p[2]);d=Math.max(d,p[2]);});
    const padLL=0.002;a-=padLL;b+=padLL;c-=padLL*1.4;d+=padLL*1.4;const W=320,H=220,kx=0.69,sx=(d-c)*kx,sy=b-a,k=Math.min(W/sx,H/sy);
    const X=lo=>((lo-c)*kx)*k+(W-sx*k)/2,Y=la=>H-(la-a)*k-(H-sy*k)/2,inb=ll=>ll[0]>a&&ll[0]<b&&ll[1]>c&&ll[1]<d;
    let bg="";for(const key in F){const f=F[key];if(!f.o.v.some(v=>inb(C[v])))continue;const pts=f.o.v.map(v=>X(C[v][1]).toFixed(1)+","+Y(C[v][0]).toFixed(1)).join(" ");
      bg+=f.kind==="lift"?`<polyline points="${pts}" fill="none" stroke="#334155" stroke-width="1.2" stroke-dasharray="5 3"/>`:`<polyline points="${pts}" fill="none" stroke="${dcolor(f.o.d)}" stroke-width="2.2" opacity=".55"/>`;}
    const tr=P.map(p=>X(p[2]).toFixed(1)+","+Y(p[1]).toFixed(1)).join(" "),s=P[0],e=P[P.length-1];
    return `<svg viewBox="0 0 ${W} ${H}" class="trk"><rect width="${W}" height="${H}" fill="#eef2f7" rx="10"/>${bg}<polyline points="${tr}" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><polyline points="${tr}" fill="none" stroke="#0ea5e9" stroke-width="3.2" stroke-linejoin="round"/><circle cx="${X(s[2])}" cy="${Y(s[1])}" r="5" fill="#22c55e" stroke="#fff" stroke-width="2"/><circle cx="${X(e[2])}" cy="${Y(e[1])}" r="5" fill="#ef4444" stroke="#fff" stroke-width="2"/></svg>`;}
  function open(day,t0){
    const A=Stats.get(day),L=A.legs.find(l=>l.t0===t0);if(!L)return;const P=Stats.points(day).slice(L.a,L.b+1);if(P.length<2)return;
    const spd=[];for(let i=1;i<P.length;i++){let s=P[i][4];if(s==null){const dt=P[i][0]-P[i-1][0];s=dt>0?hav([P[i-1][1],P[i-1][2]],[P[i][1],P[i][2]])/dt:0;}spd.push(Math.min(36,s)*3.6);}
    const sm=spd.map((v,i)=>{const w=spd.slice(Math.max(0,i-2),i+3);return w.reduce((x,y)=>x+y,0)/w.length;});
    const ele=P.map(p=>p[3]).filter(v=>v!=null),dur=L.t1-L.t0,clock=t=>{const d=new Date(t*1000);return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");};
    el.innerHTML=`<div class="rs"><div class="rshead"><b>${L.up?"🚡":"🏂"} ${esc(L.name)}</b><button id="rsX" aria-label="Close">✕</button></div>
      <div class="sub">${clock(L.t0)}–${clock(L.t1)}</div>${trackSvg(P)}
      <div class="statrow">${L.up?`<div class="stat"><span>Climb</span><b>+${Math.round(L.dz)} m</b></div>`:`<div class="stat"><span>Vertical ↓</span><b>${Math.round(-L.dz)} m</b></div>`}
        <div class="stat"><span>Distance</span><b>${(L.dist/1000).toFixed(2)} km</b></div><div class="stat"><span>Time</span><b>${Math.floor(dur/60)}:${String(dur%60).padStart(2,"0")}</b></div>
        ${L.up?"":`<div class="stat"><span>Top speed</span><b>${Math.round(L.top*3.6)} km/h</b></div><div class="stat"><span>Avg speed</span><b>${dur?Math.round(L.dist/dur*3.6):0} km/h</b></div>`}</div>
      ${L.up?"":`<h4>Speed</h4>${chart(sm,"#0ea5e9","km/h")}`}${ele.length>1?`<h4>Elevation</h4>${chart(ele,"#7c3aed","m")}`:""}</div>`;
    el.hidden=false;$("rsX").onclick=()=>{el.hidden=true;};el.onclick=e=>{if(e.target===el)el.hidden=true;};}
  $("pStats").addEventListener("click",ev=>{const li=ev.target.closest("li[data-t0]");if(!li)return;const dp=$("dayPick");open(dp?dp.value:todayKey(),+li.dataset.t0);});
  return {open};
})();

// ===== first-run intro =====
const Onboard=(function(){
  const el=$("onboard"),slides=[
    ["🗺️","Plan your day","Create a route with stops like your hotel, a lunch spot and the far side of the mountain. The planner finds the way over real lifts and pistes."],
    ["🏂","Ride with guidance","Ride mode shows the next lift or piste, time to your next stop and countdowns to the last lifts back. It warns you if you go off route."],
    ["📊","Record every run","Turn on GPS and your runs, vertical and top speed are recorded automatically. Save days to Apple Health or Strava."]];
  let i=0;
  function show(){el.innerHTML=`<div class="ob"><div class="obic">${slides[i][0]}</div><h2>${slides[i][1]}</h2><p>${slides[i][2]}</p>
    <div class="dots">${slides.map((_,k)=>`<i class="${k===i?"on":""}"></i>`).join("")}</div>
    <button class="btn pri obgo" id="obNext">${i<slides.length-1?"Next":"Get started"}</button>${i<slides.length-1?`<button class="obskip" id="obSkip">Skip</button>`:""}</div>`;
    $("obNext").onclick=()=>{if(i<slides.length-1){i++;show();}else done();};const sk=$("obSkip");if(sk)sk.onclick=done;}
  function done(){el.hidden=true;S.onboarded=true;save();}
  function start(){i=0;el.hidden=false;show();}
  if(!S.onboarded)start();
  $("replayIntro").onclick=start;
  return {start};
})();

// ---------- lift closing + wind alerts (More tab) ----------
const Alerts=(function(){
  const NATIVE=!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform());
  const CAN_FETCH=NATIVE||/github\.io$/.test(location.hostname)||location.hostname==="localhost";
  const LN=NATIVE?Capacitor.registerPlugin("LocalNotifications"):null;
  const DEFAULT_TIMES=RS.liftTimes, WIND_POINTS=RS.wind;
  S.al=Object.assign({lift:true,mins:30,routeOnly:true,wind:true,watch:45,close:65,brief:"07:30"},S.al||{});
  if(!S.liftTimes)S.liftTimes=JSON.parse(JSON.stringify(DEFAULT_TIMES));
  S.sent=S.sent||{};
  const today=()=>todayKey();
  // ----- which lifts matter today -----
  function liftKeyMatches(entry,f){const n=(f.o.n||""),t=f.o.t;return entry.keys.some(k=>{const [kn,kt]=k.split("|");return n.toLowerCase()===kn.toLowerCase()&&(!kt||kt===t);});}
  function routeLiftKeys(){const ks=new Set();tripKeys.slice(S.prog||0).forEach(k=>{if(k[0]==="l")ks.add(k);});if(curRoute)curRoute.keys.forEach(k=>{if(k[0]==="l")ks.add(k);});return ks;}
  function relevant(){const ks=[...routeLiftKeys()].map(k=>F[k]).filter(Boolean);
    return S.liftTimes.filter(e=>!S.al.routeOnly||ks.some(f=>liftKeyMatches(e,f)));}
  const atToday=hm=>{const m=toMin(hm);if(isNaN(m))return null;const d=new Date();d.setHours(0,0,0,0);d.setMinutes(m);return d;};
  // ----- in-app alert bar -----
  const bar=$("alertBar");
  function showBar(ic,title,body,kind){if(window.__ios)__ios.haptic(kind==="bad"?"error":"warning");const it=document.createElement("div");it.className="ab "+(kind||"");
    it.innerHTML=`<span class="abi">${ic}</span><div><b>${esc(title)}</b><div>${esc(body)}</div></div><button aria-label="Dismiss">✕</button>`;
    const kill=()=>{it.remove();if(!bar.children.length)bar.hidden=true;};it.querySelector("button").onclick=kill;setTimeout(kill,45000);
    bar.prepend(it);while(bar.children.length>3)bar.lastChild.remove();bar.hidden=false;}
  function once(key){const k=today()+"|"+key;if(S.sent[k])return false;S.sent[k]=1;
    for(const x in S.sent)if(!x.startsWith(today()))delete S.sent[x];save();return true;}
  // ----- native notifications -----
  async function perm(){if(!LN)return false;try{const p=await LN.requestPermissions();return p.display==="granted";}catch(e){return false;}}
  async function cancelRange(a,n){if(!LN)return;const ids=[];for(let i=0;i<n;i++)ids.push({id:a+i});try{await LN.cancel({notifications:ids});}catch(e){}}
  async function scheduleLift(){if(!LN)return;await cancelRange(3000,60);if(!S.al.lift)return;if(!(await perm()))return;
    const now=new Date(),list=[];relevant().forEach((e,i)=>{const c=atToday(e.close);if(!c)return;const at=new Date(c.getTime()-S.al.mins*60000);
      if(at>now)list.push({id:3000+i,title:`⏱ ${e.label} closes at ${e.close}`,body:`${S.al.mins} minutes left. Open Ski Planner for the fastest way.`,schedule:{at}});});
    if(list.length)try{await LN.schedule({notifications:list});}catch(e){}}
  async function notifyNow(id,title,body){if(LN&&await perm()){try{await LN.schedule({notifications:[{id,title,body,schedule:{at:new Date(Date.now()+1500)}}]});}catch(e){}}}
  // ----- lift check (runs every 30 s while the app is open) -----
  function checkLifts(){if(!S.al.lift)return;const now=Date.now();
    relevant().forEach(e=>{const c=atToday(e.close);if(!c)return;const left=(c.getTime()-now)/60000;
      if(left>0&&left<=S.al.mins&&once("lift:"+e.label))showBar("⏱",`${e.label} closes at ${e.close}`,`${Math.ceil(left)} min left. Check Ride for the fastest way.`,"warn");});}
  // ----- wind forecast -----
  const romeHour=t=>+new Date(t).toLocaleString("en-GB",{timeZone:RS.tz,hour:"2-digit",hour12:false});
  const romeDay=t=>new Date(t).toLocaleDateString("en-CA",{timeZone:RS.tz});
  const romeHM=t=>new Date(t).toLocaleTimeString("en-GB",{timeZone:RS.tz,hour:"2-digit",minute:"2-digit"});
  let fetching=false;
  async function fetchWind(force){
    if(!CAN_FETCH||fetching)return; if(!force&&S.wind&&Date.now()-S.wind.at<60*60000)return; fetching=true;
    const q=k=>WIND_POINTS.map(p=>k==="lat"?p.ll[0]:k==="lon"?p.ll[1]:p.e).join(",");
    const url=`https://api.open-meteo.com/v1/forecast?latitude=${q("lat")}&longitude=${q("lon")}&elevation=${q("e")}&hourly=wind_speed_10m,wind_gusts_10m&wind_speed_unit=kmh&timezone=GMT&forecast_days=3`;
    try{const r=await fetch(url);const j=await r.json();const arr=Array.isArray(j)?j:[j];
      S.wind={at:Date.now(),pts:arr.map((x,i)=>({n:WIND_POINTS[i].n,h:x.hourly.time.map((t,k)=>[Date.parse(t+"Z"),Math.round(x.hourly.wind_speed_10m[k]),Math.round(x.hourly.wind_gusts_10m[k])])}))};save();
      evaluateWind(true);}catch(e){S.windErr=String(e.message||e);}
    fetching=false; if(!$("pMore").hidden)render();}
  function liftHours(h,day){return h.filter(x=>romeDay(x[0])===day&&romeHour(x[0])>=8&&romeHour(x[0])<=17);}
  function level(g){return g>=S.al.close?"close":g>=S.al.watch?"watch":"ok";}
  function windSummary(){if(!S.wind)return null;const days=[...new Set(S.wind.pts[0].h.map(x=>romeDay(x[0])))].slice(0,3);
    return days.map(d=>{let worst={g:0};S.wind.pts.forEach(p=>liftHours(p.h,d).forEach(x=>{if(x[2]>worst.g)worst={g:x[2],t:x[0],p:p.n,s:x[1]};}));return {d,worst,lvl:level(worst.g)};});}
  async function evaluateWind(fresh){
    if(!S.al.wind||!S.wind)return; const now=Date.now(), soon=now+3*3600e3;
    // closure-level gusts expected within the next 3 hours
    let hit=null;S.wind.pts.forEach(p=>p.h.forEach(x=>{if(x[0]>=now-3600e3&&x[0]<=soon&&romeHour(x[0])>=8&&romeHour(x[0])<=17&&x[2]>=S.al.close&&(!hit||x[2]>hit.g))hit={g:x[2],t:x[0],p:p.n};}));
    if(hit&&once("wind-soon:"+romeDay(hit.t))){const title=`💨 Wind may close lifts: gusts ${hit.g} km/h`,body=`Forecast at ${hit.p} around ${romeHM(hit.t)}. Exposed lifts often stop in strong wind: plan your way back early.`;
      showBar("💨",title,body,"bad");notifyNow(3150,title,body);}
    // morning briefing notifications (native) for days with watch/closure-level wind
    if(LN){await cancelRange(3100,5);if(!(await perm()))return;const list=[];(windSummary()||[]).forEach((s,i)=>{if(s.lvl==="ok")return;
      const [hh,mm]=(S.al.brief||"07:30").split(":").map(Number);const at=new Date(s.d+"T00:00:00");at.setHours(hh||7,mm||0,0,0);if(at<=new Date())return;
      list.push({id:3100+i,title:s.lvl==="close"?`💨 Wind closure risk today: gusts ${s.worst.g} km/h`:`💨 Windy today: gusts ${s.worst.g} km/h`,
        body:`Strongest at ${s.worst.p} around ${romeHM(s.worst.t)}. ${s.lvl==="close"?"Exposed lifts may close: check live status before you go.":"Exposed lifts may slow or close in gusts."}`,schedule:{at}});});
      if(list.length)try{await LN.schedule({notifications:list});}catch(e){}}
  }
  // ----- UI -----
  const badge=l=>l==="close"?`<span class="wb close">Closure risk</span>`:l==="watch"?`<span class="wb watch">Windy</span>`:`<span class="wb ok">OK</span>`;
  function render(){
    const el=$("alertsBox");if(!el)return;const rel=relevant();
    const where=NATIVE?"iPhone notifications":CAN_FETCH?"a banner while the app is open (full notifications need the native app)":"a banner while this page is open";
    let h=`<div class="card"><h3>🔔 Lift closing alerts</h3>
      <label class="switch"><input type="checkbox" id="alLift" ${S.al.lift?"checked":""}> Warn me before lifts close</label>
      <div class="row" style="margin:4px 0 6px">Notify me <select id="alMins">${[10,15,20,30,45,60,90].map(m=>`<option ${m===S.al.mins?"selected":""}>${m}</option>`).join("")}</select> minutes before closing</div>
      <label class="switch"><input type="checkbox" id="alRoute" ${S.al.routeOnly?"checked":""}> Only lifts on my planned route</label>
      <div class="sub">Alerts arrive as ${where}. ${S.al.routeOnly?`Today that's ${rel.length?rel.map(e=>esc(e.label)).join(", "):"none of the listed lifts"}.`:""}</div>
      <h4 class="sh">Closing times</h4><div class="sub">Winter 2026/27 times from the resorts' timetables. They change through the season, so check them on the day.</div>
      <ul class="lt">${S.liftTimes.map((e,i)=>`<li class="${rel.includes(e)?"onroute":""}"><input data-i="${i}" data-f="label" value="${esc(e.label)}"><input class="tm" data-i="${i}" data-f="close" value="${esc(e.close)}"><button class="mini" data-del="${i}" aria-label="Remove">✕</button></li>`).join("")}</ul>
      <div class="row" style="margin-top:6px"><input class="fld" id="alNewLift" list="liftNames" placeholder="Add a lift…" style="flex:1;min-width:0"><input class="fld" id="alNewTime" placeholder="16:00" style="width:74px;text-align:center"><button class="btn" id="alAdd">Add</button></div>
      <datalist id="liftNames">${[...new Set(D.lifts.map(l=>l.n).filter(Boolean))].sort().map(n=>`<option value="${esc(n)}">`).join("")}</datalist>
      <div class="row" style="margin-top:6px"><button class="mini" id="alReset">Restore default times</button></div></div>`;
    // wind
    const ws=windSummary();
    h+=`<div class="card"><h3>💨 Wind alerts</h3>
      <label class="switch"><input type="checkbox" id="alWind" ${S.al.wind?"checked":""}> Warn me when wind could close lifts</label>
      <div class="row" style="margin:4px 0">Windy from <input class="fld num" id="alWatch" type="number" min="20" max="120" value="${S.al.watch}"> km/h gusts</div>
      <div class="row" style="margin:4px 0">Closure risk from <input class="fld num" id="alClose" type="number" min="30" max="150" value="${S.al.close}"> km/h gusts</div>
      ${NATIVE?`<div class="row" style="margin:4px 0">Morning briefing at <input class="fld num" id="alBrief" value="${esc(S.al.brief)}" style="width:74px"> on windy days</div>`:""}
      <div class="sub">You'll get ${where} when closure-level gusts are forecast within 3 hours${NATIVE?", plus a morning briefing on windy days":""}. Thresholds are estimates: each lift has its own limit, so always confirm with live status.</div>`;
    if(!CAN_FETCH)h+=`<div class="sub" style="margin-top:8px">The live wind forecast works in the Ski Planner iPhone apps. Pages inside Claude can't reach the forecast service.</div>`;
    else if(!S.wind)h+=`<div class="sub" style="margin-top:8px">${S.windErr?"Couldn't load the forecast: "+esc(S.windErr):"Loading forecast…"}</div>`;
    else{h+=`<h4 class="sh">Lift hours outlook (08–17)</h4><div class="wdays">${ws.map(s=>`<div class="wd ${s.lvl}"><span>${new Date(s.d+"T12:00:00").toLocaleDateString([],{weekday:"short",day:"numeric"})}</span><b>${s.worst.g} km/h</b>${badge(s.lvl)}</div>`).join("")}</div>`;
      const now=Date.now(),d0=ws[0]&&ws[0].d;
      h+=`<h4 class="sh">By lift station, today</h4>`+S.wind.pts.map((p,i)=>{const cur=p.h.reduce((b,x)=>Math.abs(x[0]-now)<Math.abs(b[0]-now)?x:b,p.h[0]);const lh=liftHours(p.h,d0);const mx=lh.reduce((b,x)=>x[2]>b[2]?x:b,lh[0]||cur);
        return `<div class="wrow"><div style="flex:1;min-width:0"><b>${esc(p.n)}</b> <span class="sub">${WIND_POINTS[i].e.toLocaleString()} m</span><div class="sub">Affects ${esc(WIND_POINTS[i].lifts)}</div></div><div class="wnum"><div>now ${cur[1]}/<b>${cur[2]}</b></div><div class="sub">max ${mx[2]} at ${romeHM(mx[0])}</div>${badge(level(mx[2]))}</div></div>`;}).join("");
      h+=`<div class="sub" style="margin-top:6px">Wind / gusts in km/h, Open-Meteo forecast at station altitude · updated ${new Date(S.wind.at).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})} <button class="mini" id="alRefresh">Refresh</button></div>`;}
    h+=`</div>`;
    el.innerHTML=h; bind();
  }
  function changed(){save();render();scheduleLift();evaluateWind();}
  function bind(){
    const on=(id,ev,fn)=>{const x=$(id);if(x)x[ev]=fn;};
    on("alLift","onchange",e=>{S.al.lift=e.target.checked;changed();});
    on("alMins","onchange",e=>{S.al.mins=+e.target.value;Object.keys(S.sent).forEach(k=>{if(k.includes("|lift:"))delete S.sent[k];});changed();});
    on("alRoute","onchange",e=>{S.al.routeOnly=e.target.checked;changed();});
    on("alWind","onchange",e=>{S.al.wind=e.target.checked;changed();});
    on("alWatch","onchange",e=>{S.al.watch=Math.max(10,+e.target.value||45);changed();});
    on("alClose","onchange",e=>{S.al.close=Math.max(S.al.watch+5,+e.target.value||65);changed();});
    on("alBrief","onchange",e=>{if(/^\d{1,2}:\d{2}$/.test(e.target.value))S.al.brief=e.target.value;changed();});
    on("alRefresh","onclick",()=>fetchWind(true));
    on("alReset","onclick",()=>{S.liftTimes=JSON.parse(JSON.stringify(DEFAULT_TIMES));changed();});
    on("alAdd","onclick",()=>{const n=$("alNewLift").value.trim(),t=$("alNewTime").value.trim();if(!n||isNaN(toMin(t))){toast("Pick a lift and a time like 16:00");return;}
      S.liftTimes.push({label:n,keys:[n],close:t});changed();});
    const lt=document.querySelector("#alertsBox .lt");
    if(lt){lt.onchange=ev=>{const i=ev.target.dataset.i,f=ev.target.dataset.f;if(i==null)return;S.liftTimes[+i][f]=ev.target.value.trim();changed();};
      lt.onclick=ev=>{const d=ev.target.closest("[data-del]");if(!d)return;S.liftTimes.splice(+d.dataset.del,1);changed();};}
  }
  function windRisk(){const ws=windSummary();return ws&&ws[0]&&ws[0].lvl!=="ok"?ws[0]:null;}
  setInterval(()=>{checkLifts();evaluateWind();},30000);
  setInterval(()=>{fetchWind(false);scheduleLift();},10*60000);
  setTimeout(()=>{fetchWind(false);scheduleLift();checkLifts();evaluateWind();},2500);
  return {render,windRisk,relevant,fetchWind,_check:checkLifts};
})();
window.__alerts=Alerts;

// ---------- share location with friends (one-time link or live link) ----------
const Share=(function(){
  const NATIVE=!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform());
  const Native=NATIVE?Capacitor.registerPlugin("Health"):null;
  const VIEW="https://boreder13.github.io/ski-planner/live.html", RELAY="https://ntfy.sh/";
  const K="msp-share"; let L={}; try{L=JSON.parse(localStorage.getItem(K)||"{}");}catch(e){}
  const saveL=()=>{try{localStorage.setItem(K,JSON.stringify(L));}catch(e){}};
  const rid=(n,p)=>{const a=new Uint8Array(n);crypto.getRandomValues(a);return (p||"")+Array.from(a,b=>(b%36).toString(36)).join("");};
  if(!L.me){L.me=rid(8);saveL();}
  const hhmm=t=>new Date(t).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
  const live=()=>!!(L.topic&&L.until>Date.now());
  const who=()=>(L.name||"").trim()||"Your friend";
  const COLORS=["#7c3aed","#ea580c","#0891b2","#db2777","#16a34a","#ca8a04","#2563eb","#dc2626"];
  const colorOf=id=>{let h=0;for(const c of String(id))h=(h*31+c.charCodeAt(0))>>>0;return COLORS[h%COLORS.length];};
  const initials=n=>String(n||"?").trim().split(/\s+/).map(w=>w[0]).join("").slice(0,2).toUpperCase()||"?";
  const ago=t=>{const m=Math.round((Date.now()-t)/60000);return m<1?"just now":m<60?m+" min ago":Math.floor(m/60)+" h "+(m%60)+" min ago";};

  function near(lat,lon){let best=null,bd=1e9;
    for(const l of labelData){if(!/^(village|stn|hamlet|peak|lift|food|glacier|lake|pass)$/.test(l.c))continue;const d=hav([lat,lon],l.ll);if(d<bd){bd=d;best=l;}}
    if(!best||bd>2500)return "";const n=String(best.t).replace(/^[▲◇]\s*/,"").replace(/\s\d{3,4}$/,"");return (bd<150?"at ":"near ")+n;}
  function links(lat,lon,name){const q=encodeURIComponent(name||who());
    return {apple:`https://maps.apple.com/?ll=${lat},${lon}&q=${q}`,google:`https://www.google.com/maps/search/?api=1&query=${lat},${lon}`};}
  async function share(text,url){
    if(NATIVE){try{await Native.shareText({text:url?text+"\n"+url:text});return;}catch(e){}}
    if(navigator.share){try{await navigator.share(url?{text,url}:{text});return;}catch(e){if(e.name==="AbortError")return;}}
    try{await navigator.clipboard.writeText(url?text+"\n"+url:text);toast("📋 Copied: paste it into a message");}catch(e){prompt("Copy and send this:",url?text+"\n"+url:text);}}
  function here(){return new Promise((res,rej)=>{
    if(L.last&&Date.now()-L.last.t<120000)return res(L.last);
    if(!navigator.geolocation){return S.lastPos?res({lat:S.lastPos[1],lon:S.lastPos[0],t:Date.now()}):rej(new Error("Location isn't available"));}
    navigator.geolocation.getCurrentPosition(p=>res(fromPos(p)),e=>{if(S.lastPos)res({lat:S.lastPos[1],lon:S.lastPos[0],t:Date.now()});else rej(new Error(e.code===1?"Location is off for Ski Planner":"Couldn't get your location"));},{enableHighAccuracy:true,timeout:15000,maximumAge:60000});});}
  function fromPos(p){const c=p.coords;const lat=+c.latitude.toFixed(6),lon=+c.longitude.toFixed(6);
    let alt=c.altitude;try{const e=window.ELEV&&ELEV(lat,lon);if(e)alt=e;}catch(e){}
    return {lat,lon,alt:alt!=null?Math.round(alt):null,acc:c.accuracy?Math.round(c.accuracy):null,spd:c.speed!=null&&c.speed>=0?+(c.speed*3.6).toFixed(1):null,t:p.timestamp||Date.now()};}

  async function sendOnce(){const p=await here();const l=links(p.lat,p.lon),w=near(p.lat,p.lon);
    const text=`📍 ${who()} is ${w||"here"}${p.alt?` (${p.alt.toLocaleString()} m)`:""} · ${hhmm(p.t)}\nApple Maps: ${l.apple}\nGoogle Maps: ${l.google}`;
    await share(text);}

  // ----- live sharing (personal link, or to the group when you're in one) -----
  async function post(p,extra){if(!L.topic)return;const body=Object.assign({id:L.me,name:who(),near:near(p.lat,p.lon),until:L.until,resort:RS.id},p,extra||{});
    L.sentAt=Date.now();L.lastSent=p;
    try{const r=await fetch(RELAY+L.topic,{method:"POST",body:JSON.stringify(body)});if(!r.ok)throw new Error("HTTP "+r.status);L.sentAt=Date.now();L.err="";saveL();}
    catch(e){L.err="Couldn't send (no signal?). Retrying.";saveL();}
    render();}
  async function startLive(hours){
    const end=hours==="day"?(()=>{const d=new Date();d.setHours(23,59,0,0);return d.getTime();})():Date.now()+hours*3600e3;
    L.topic=L.group?L.group.topic:(live()&&L.topic&&!L.topic.startsWith("skg-")?L.topic:rid(12,"skp-"));L.until=end;L.sentAt=0;saveL();
    if(window.GPS&&!GPS.on())GPS.start();
    try{const p=await here();L.last=p;saveL();await post(p);}catch(e){toast(e.message);}
    if(!L.group)await shareLink();render();}
  async function shareLink(){if(L.group)return inviteGroup();if(!live())return;
    await share(`📍 Follow ${who()==="Your friend"?"me":who()} live on the map until ${hhmm(L.until)}. The page has buttons to open my spot in Apple Maps or Google Maps:`,`${VIEW}#${L.topic}`);}
  async function stopLive(){if(L.topic&&L.last)await post(L.last,{ended:true,until:Date.now()});L.topic=null;L.until=0;saveL();render();toast("Live sharing stopped");}
  function onPos(p){const q=fromPos(p);L.last=q;
    if(!L.topic)return;
    if(L.until<=Date.now()){post(q,{ended:true});L.topic=null;saveL();return;}
    const since=Date.now()-(L.sentAt||0), prev=L.lastSent;
    const moved=prev?hav([prev.lat,prev.lon],[q.lat,q.lon]):1e9;
    if(since>=110000||(moved>150&&since>=30000)){L.lastSent=q;post(q);}}

  // ----- group: everyone shares to one private channel, everyone sees everyone -----
  let friends={}, lastPoll=0, polling=false, fLayer=null;
  function groupLink(){return `${VIEW}#g=${L.group.topic}`;}
  async function newGroup(){L.group={topic:rid(14,"skg-"),at:Date.now()};friends={};saveL();
    if(live()){L.topic=L.group.topic;saveL();}
    await inviteGroup();poll(true);render();}
  async function inviteGroup(){if(!L.group)return;
    await share(`⛷️ Join my ski group on the map: see where everyone is and share your spot. Opens in any browser, with buttons for Apple Maps and Google Maps:`,groupLink());}
  function parseCode(t){t=String(t||"").trim();const m=t.match(/(?:[#?&]g=|group[/?=]+|^)(skg-[a-z0-9]{6,30})/i);return m?m[1].toLowerCase():null;}
  function joinGroup(code){const topic=parseCode(code);if(!topic){toast("That doesn't look like a group link");return false;}
    L.group={topic,at:Date.now()};friends={};if(live()){L.topic=topic;saveL();if(L.last)post(L.last);}saveL();toast("👋 Joined the group");poll(true);render();return true;}
  function leaveGroup(){if(L.topic===(L.group&&L.group.topic)){if(L.last)post(L.last,{ended:true,until:Date.now()});L.topic=null;L.until=0;}
    L.group=null;friends={};saveL();drawFriends();render();}
  async function poll(force){if(!L.group||polling)return;if(!force&&Date.now()-lastPoll<25000)return;polling=true;lastPoll=Date.now();
    try{const r=await fetch(`${RELAY}${L.group.topic}/json?poll=1&since=12h`,{cache:"no-store"});const txt=await r.text();const seen={};
      txt.split("\n").forEach(l=>{if(!l.trim())return;try{const e=JSON.parse(l);if(e.event!=="message")return;const m=JSON.parse(e.message);
        if(!m.id||!isFinite(m.lat)||!isFinite(m.lon))return;if(!seen[m.id]||seen[m.id].t<m.t){seen[m.id]=m;(seen[m.id].trail=(seen[m.id].trail||[]));}}catch(x){}});
      delete seen[L.me];friends=seen;L.gErr="";}
    catch(e){L.gErr="Can't reach the group right now";}
    polling=false;drawFriends();render();}
  function drawFriends(){if(!window.L||!map)return;if(!fLayer)fLayer=window.L.layerGroup().addTo(map);fLayer.clearLayers();
    Object.values(friends).forEach(f=>{if(f.ended)return;const old=Date.now()-f.t>15*60000;const c=colorOf(f.id);
      const m=window.L.marker([f.lat,f.lon],{icon:window.L.divIcon({className:"",html:`<div class="fmark${old?" old":""}" style="background:${c}">${esc(initials(f.name))}</div>`,iconSize:[30,30],iconAnchor:[15,15]}),zIndexOffset:900});
      m.bindTooltip(`${esc(f.name||"Friend")} · ${ago(f.t)}`,{direction:"top",offset:[0,-14]});m.addTo(fLayer);});}
  function friendRows(){const list=Object.values(friends).sort((a,b)=>(a.name||"").localeCompare(b.name||""));
    if(!list.length)return `<div class="sub" style="margin-top:6px">No one else is sharing yet. Send the invite: friends can watch and join from any phone browser.</div>`;
    return list.map(f=>{const d=L.last?hav([L.last.lat,L.last.lon],[f.lat,f.lon]):null;
      return `<div class="friend" data-f="${esc(f.id)}"><span class="fav" style="background:${colorOf(f.id)}">${esc(initials(f.name))}</span><div style="flex:1;min-width:0"><b>${esc(f.name||"Friend")}</b><div class="sub">${f.ended?"Stopped sharing":[f.near||near(f.lat,f.lon),ago(f.t)].filter(Boolean).map(esc).join(" · ")}${d!=null&&!f.ended?" · "+(d<1000?Math.round(d)+" m":(d/1000).toFixed(1)+" km")+" away":""}</div></div><button class="mini" data-s="fmap" data-id="${esc(f.id)}">Map</button></div>`;}).join("");}

  setInterval(()=>{if(L.topic&&L.until<=Date.now()&&L.last){post(L.last,{ended:true});L.topic=null;saveL();}
    if(live()&&L.last&&Date.now()-(L.sentAt||0)>300000)post(L.last);
    if(L.group&&!document.hidden)poll();
    const pg=$("pRide");if(pg&&!pg.hidden)render();},30000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&L.group)poll(true);});

  function render(){const el=$("shareBox");if(!el)return;const on=live(),g=L.group;
    let h=`<h3>📍 Share my location</h3>
      <div class="row" style="margin-top:2px"><input class="fld" id="shName" placeholder="Your name (shown to friends)" value="${esc(L.name||"")}" style="flex:1;min-width:0"></div>
      <div class="row" style="margin-top:8px"><button class="btn" data-s="once">📤 Send where I am now</button></div>
      <div class="sub" style="margin-top:4px">A one-time link friends can open in Apple Maps, Google Maps or any map app.</div>`;
    if(!on)h+=`<div class="row" style="margin-top:10px"><select class="fld" id="shDur" style="flex:0 0 auto"><option value="2">for 2 hours</option><option value="4">for 4 hours</option><option value="day" selected>until end of day</option></select>
        <button class="btn pri" data-s="start">🟢 ${g?"Share with the group":"Start live sharing"}</button></div>
      <div class="sub" style="margin-top:4px">${g?"Your spot goes to everyone in your group, every couple of minutes while you ride.":"Sends a link to a live map that updates every couple of minutes while you ride."} It runs through ntfy.sh, a free relay: only people with the link can see it, and old positions are deleted after 12 hours.</div>`;
    else h+=`<div class="sub" style="margin-top:10px;color:var(--ink)"><b>🟢 ${g?"Sharing with the group":"Live"} until ${hhmm(L.until)}</b>${L.sentAt?` · last sent ${Math.max(0,Math.round((Date.now()-L.sentAt)/60000))} min ago`:" · waiting for GPS"}${L.err?`<br>⚠️ ${esc(L.err)}`:""}</div>
      <div class="row" style="margin-top:6px">${g?"":`<button class="btn pri" data-s="link">📤 Share live link</button>`}<button class="btn" data-s="stop">Stop sharing</button></div>`;
    h+=`<div class="leg" style="margin-top:14px"><h4 style="margin:0 0 2px">👥 Group</h4>`;
    if(!g)h+=`<div class="sub">See your friends on your map and let them see you. Everyone shares to one private group link.</div>
      <div class="row" style="margin-top:8px"><button class="btn pri" data-s="gnew">＋ Start a group</button></div>
      <div class="row" style="margin-top:8px"><input class="fld" id="gCode" placeholder="Paste a group link to join" style="flex:1;min-width:0" autocapitalize="off" autocorrect="off"><button class="btn" data-s="gjoin">Join</button></div>`;
    else h+=`${L.gErr?`<div class="sub">⚠️ ${esc(L.gErr)}</div>`:""}${friendRows()}
      <div class="row" style="margin-top:8px"><button class="btn pri" data-s="ginvite">📤 Invite</button><button class="btn" data-s="gall">Show all on map</button><button class="btn" data-s="gleave">Leave</button></div>`;
    h+=`</div>`;
    el.innerHTML=h;}
  function showOnMap(list){if(!list.length)return;showPage("pMap");setTimeout(()=>{userMoved=true;
    if(list.length===1)map.setView([list[0].lat,list[0].lon],15.5);else map.fitBounds(window.L.latLngBounds(list.map(f=>[f.lat,f.lon])).pad(.3),{maxZoom:15.5});},150);}
  document.addEventListener("click",async ev=>{const b=ev.target.closest("#shareBox [data-s]");if(!b||b.disabled)return;const x=b.dataset.s,lbl=b.textContent;b.disabled=true;
    try{if(x==="once"){b.textContent="Finding you…";await sendOnce();}else if(x==="start")await startLive($("shDur").value==="day"?"day":+$("shDur").value);
      else if(x==="link")await shareLink();else if(x==="stop")await stopLive();
      else if(x==="gnew")await newGroup();else if(x==="ginvite")await inviteGroup();else if(x==="gleave")leaveGroup();
      else if(x==="gjoin")joinGroup($("gCode").value);
      else if(x==="gall"){const l=Object.values(friends).filter(f=>!f.ended);if(L.last)l.push(L.last);showOnMap(l);}
      else if(x==="fmap"){const f=friends[b.dataset.id];if(f)showOnMap([f]);}}
    catch(e){toast(e.message||String(e));}
    finally{if(b.isConnected){b.disabled=false;b.textContent=lbl;}}});
  document.addEventListener("change",ev=>{if(ev.target.id==="shName"){L.name=ev.target.value.trim();saveL();}});
  // links like skiplanner://group?g=skg-… (from the group page's "Open in Ski Planner" button)
  if(NATIVE)try{Capacitor.registerPlugin("App").addListener("appUrlOpen",e=>{const t=parseCode(e.url);if(t&&/group|g=/.test(e.url)){showPage("pRide");joinGroup(t);}});}catch(e){}
  { const t=parseCode(location.hash);if(t&&/g=/.test(location.hash)){joinGroup(t);history.replaceState(null,"",location.pathname);} }
  render();if(L.group)setTimeout(()=>poll(true),1500);
  return {onPos,render,friends:()=>friends,_state:()=>L};
})();
window.__share=Share;

// ---------- iOS look & feel: appearance, large titles, icons, transitions, swipe back, haptics ----------
const IOS=(function(){
  const NATIVE=!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform());
  const Native=NATIVE?Capacitor.registerPlugin("Health"):null;
  const html=document.documentElement, header=document.querySelector("header");
  // haptics (native only; silently ignored elsewhere)
  function haptic(style){if(!Native)return;try{Native.haptic({style:style||"light"}).catch(()=>{});}catch(e){}}
  // appearance: auto | light | dark
  const mq=window.matchMedia?matchMedia("(prefers-color-scheme: light)"):null;
  function applyTheme(){const a=S.appearance||"auto",light=a==="light"||(a==="auto"&&mq&&mq.matches);
    html.classList.toggle("light",light);
    const mc=document.querySelector('meta[name=theme-color]');if(mc)mc.content=light?"#f2f2f7":"#000000";
    if(Native)try{Native.setAppearance({style:a}).catch(()=>{});}catch(e){}
    document.querySelectorAll("#appearSeg button").forEach(b=>b.classList.toggle("on",b.dataset.a===a));}
  if(mq&&mq.addEventListener)mq.addEventListener("change",applyTheme);
  applyTheme();
  document.addEventListener("click",e=>{const b=e.target.closest("#appearSeg button");if(!b)return;S.appearance=b.dataset.a;save();applyTheme();haptic("selection");});

  // icons (SF Symbols style)
  const svg=(d,extra)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra||""}>${d}</svg>`;
  const pair=d=>svg(d,'class="ico-off"')+svg(d,'class="ico-on" fill="currentColor" fill-opacity=".22" stroke-width="2.1"');
  const TAB={pHome:'<path d="M3.5 10.5 12 3.5l8.5 7V19.5a1.5 1.5 0 0 1-1.5 1.5H15v-6H9v6H5a1.5 1.5 0 0 1-1.5-1.5z"/>',
    pMap:'<path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6zM9 4v14M15 6v14"/>',
    pRide:'<path d="M12 3.2 19 20l-7-3.8L5 20z"/>',
    pStats:'<rect x="3.5" y="12" width="3.6" height="8.5" rx="1"/><rect x="10.2" y="5" width="3.6" height="15.5" rx="1"/><rect x="16.9" y="9" width="3.6" height="11.5" rx="1"/>',
    pMore:'<circle cx="12" cy="12" r="9"/><circle cx="7.8" cy="12" r=".9" fill="currentColor"/><circle cx="12" cy="12" r=".9" fill="currentColor"/><circle cx="16.2" cy="12" r=".9" fill="currentColor"/>'};
  document.querySelectorAll("#ptabs button").forEach(b=>{const d=TAB[b.dataset.p];if(!d)return;const sp=b.querySelector("span");if(sp)sp.insertAdjacentHTML("beforebegin",pair(d));});
  const TOOL={info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.2"/>',
    here:'<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    goto:'<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    mark:'<path d="m14.5 5 4.5 4.5L9 19.5H4.5V15z"/><path d="M12.5 7l4.5 4.5"/>',
    stop:'<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
    gpsBtn:'<path d="M20.5 3.5 3.5 10.6l7.2 2.7 2.7 7.2z"/>',
    searchBtn:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
    legendBtn:'<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/>',
    homeBtn:'<path d="M3.5 10.5 12 3.5l8.5 7V19.5a1.5 1.5 0 0 1-1.5 1.5H15v-6H9v6H5a1.5 1.5 0 0 1-1.5-1.5z"/>'};
  document.querySelectorAll(".fsbar button").forEach(b=>{const d=TOOL[b.dataset.m]||TOOL[b.id];if(d){b.innerHTML=svg(d);b.setAttribute("aria-label",b.title||"");}});
  const chev='<svg width="13" height="21" viewBox="0 0 13 21" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10.5 2 2.5 10.5l8 8.5"/></svg>';

  // large titles + back label + transitions
  const ROOT=["pHome","pMap","pRide","pStats","pMore"];
  let goingBack=false;
  function after(id,from){const P=PAGES[id];const isRoot=!P[1];
    header.classList.toggle("large",isRoot);header.classList.toggle("sub",!isRoot);
    $("largeTitle").textContent=P[0];
    if(!isRoot){const parent=P[1]==="back"?from:P[1];const TABN={pHome:"Home",pMap:"Map",pRide:"Ride",pStats:"Stats",pMore:"More"};let lbl=TABN[parent]||(PAGES[parent]||PAGES.pHome)[0];if(lbl.length>10)lbl="Back";$("backBtn").innerHTML=chev+"<span>"+lbl+"</span>";}
    onScroll();
    const el=$(id);el.classList.remove("pg-push","pg-pop","pg-fade");void el.offsetWidth;
    if(from&&from!==id&&id!=="pMap"){const fromRoot=!PAGES[from][1];
      if(!isRoot&&!goingBack)el.classList.add("pg-push");else if(goingBack||(!fromRoot&&isRoot))el.classList.add("pg-pop");else el.classList.add("pg-fade");
      setTimeout(()=>el.classList.remove("pg-push","pg-pop","pg-fade"),420);}
    goingBack=false;}
  function onScroll(){const y=window.scrollY||0;header.classList.toggle("scrolled",header.classList.contains("large")?y>34:y>2);}
  window.addEventListener("scroll",onScroll,{passive:true});
  $("backBtn").addEventListener("click",()=>{goingBack=true;haptic("light");},true);
  $("ptabs").addEventListener("click",e=>{if(e.target.closest("button"))haptic("selection");},true);

  // edge swipe to go back on pushed pages
  let sx=null,sy=0,dx=0,pg=null,drag=false;
  document.addEventListener("touchstart",e=>{const P=PAGES[curPage];if(!P||!P[1]||curPage==="pMap")return;const t=e.touches[0];if(t.clientX>24)return;sx=t.clientX;sy=t.clientY;dx=0;drag=false;pg=$(curPage);},{passive:true});
  document.addEventListener("touchmove",e=>{if(sx==null)return;const t=e.touches[0];dx=t.clientX-sx;
    if(!drag){if(Math.abs(t.clientY-sy)>Math.abs(dx)){sx=null;return;}if(dx>8){drag=true;pg.classList.add("pg-drag");}}
    if(drag)pg.style.transform=`translateX(${Math.max(0,dx)}px)`;},{passive:true});
  document.addEventListener("touchend",()=>{if(sx==null)return;sx=null;if(!drag)return;
    const w=window.innerWidth;pg.classList.remove("pg-drag");pg.style.transition="transform .25s cubic-bezier(.2,.9,.25,1)";
    if(dx>w*0.3){pg.style.transform=`translateX(${w}px)`;setTimeout(()=>{pg.style.transition="";pg.style.transform="";$("backBtn").click();},230);}
    else{pg.style.transform="";setTimeout(()=>pg.style.transition="",260);}});

  // light haptics on primary actions and switches
  document.addEventListener("click",e=>{if(e.target.closest(".btn.pri,.obgo,#doneStops"))haptic("light");else if(e.target.closest(".ptabs button,.tabs button,.seg button"))haptic("selection");},true);
  document.addEventListener("change",e=>{if(e.target.matches('input[type=checkbox]'))haptic("light");},true);
  after(curPage,null);
  return {after,haptic,applyTheme};
})();
window.__ios=IOS;

window.__integrations=Integrations;window.__home=Home;window.Stats=Stats;Stats.render();Home.render();
// ---------- iPhone web app: live GPS ----------
(function(){
  const NATIVE=!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform());
  const BG=NATIVE?Capacitor.registerPlugin("BackgroundGeolocation"):null;
  const btn=$("gpsBtn"); if(!NATIVE&&!("geolocation" in navigator))return; btn.hidden=false;
  let watch=null, follow=false, lastV=null, lastT=0, accCircle=null, dot=null;
  function setBtn(){const rd=document.getElementById("recDot");if(rd)rd.hidden=!watch;if(window.__ride)__ride.render();btn.classList.toggle("on",!!watch);btn.title=watch?(follow?"GPS on, following":"GPS on"):"Follow my GPS";}
  let lastSave=0;
  function onPos(p){ const now0=Date.now(); if(window.Stats&&bounds.pad(0.15).contains([p.coords.latitude,p.coords.longitude]))Stats.add(p);
    const ll=[p.coords.latitude,p.coords.longitude], acc=p.coords.accuracy||50;
    if(!accCircle){accCircle=L.circle(ll,{radius:acc,color:"#2563eb",weight:1,fillColor:"#3b82f6",fillOpacity:.12,interactive:false}).addTo(map);
      dot=L.circleMarker(ll,{radius:6,color:"#fff",weight:2.5,fillColor:"#2563eb",fillOpacity:1,interactive:false}).addTo(map);}
    accCircle.setLatLng(ll).setRadius(acc); dot.setLatLng(ll);
    if(follow) map.panTo(ll,{animate:true});
    const lonlat=[ll[1],ll[0]]; S.lastPos=lonlat; G.setMe(lonlat); if(window.__share)__share.onPos(p); if(window.__liveAct)__liveAct.tick();
    const pill=$("awayPill");
    if(!bounds.pad(0.15).contains(ll)){
      const kmAway=hav(ll,RS.center)/1000, txt=kmAway<10?kmAway.toFixed(1):Math.round(kmAway).toLocaleString();
      pill.hidden=false; pill.textContent=`📡 ${txt} km from ${RS.centerName} · 🌍 view`;
      $("whereLine").textContent=`📡 You're ${txt} km from ${RS.centerName}. Tap 🌍 to see where.`;
      if(now0-lastSave>60000){lastSave=now0;save();}
      return; }
    pill.hidden=true;
    const v=nearestV(ll); const d=hav(C[v],ll);
    if(d>Math.max(120,acc*1.5))return;           // too far from any piste/lift: keep the last spot
    const now=Date.now();
    if(v===lastV||(now-lastT<4000&&lastV!=null&&hav(C[v],C[lastV])<40))return;
    lastV=v;lastT=now; S.here=v; afterChange();
  }
  function onErr(e){toast(e.code===1?(NATIVE?"Location is off: Settings › Ski Planner › Location › Always":"Location is off: allow it in Settings › Privacy › Location Services"):"GPS: "+e.message);stop();}
  function start(){
    if(NATIVE){watch="pending";
      BG.addWatcher({backgroundMessage:"Following your ski route",backgroundTitle:"Ski Planner",requestPermissions:true,stale:false,distanceFilter:10},
        (loc,err)=>{if(err){onErr({code:err.code==="NOT_AUTHORIZED"?1:0,message:err.message});return;}
          if(loc)onPos({coords:{latitude:loc.latitude,longitude:loc.longitude,accuracy:loc.accuracy}});})
        .then(id=>{watch=id;setBtn();});}
    else watch=navigator.geolocation.watchPosition(onPos,onErr,{enableHighAccuracy:true,maximumAge:3000,timeout:30000});
    follow=true;S.gps=true;save();setBtn();toast(NATIVE?"📡 GPS on: keeps tracking with the screen locked":"📡 GPS on: the 🏂 follows you");}
  function stop(){if(watch!=null){if(NATIVE){if(watch!=="pending")BG.removeWatcher({id:watch});}else navigator.geolocation.clearWatch(watch);}watch=null;follow=false;S.gps=false;save();setBtn();
    if(accCircle){map.removeLayer(accCircle);map.removeLayer(dot);accCircle=dot=null;}}
  $("awayPill").onclick=()=>G.open();
  window.GPS={start(){if(!watch){start();setTimeout(()=>window.__liveAct&&__liveAct.start(),1500);}},stop(){stop();if(window.__liveAct)__liveAct.end();},on:()=>watch!=null,native:NATIVE};
  btn.onclick=()=>{ if(!watch)start(); else if(!follow){follow=true;setBtn();toast("Following you");} else {stop();toast("GPS off");} };
  map.on("dragstart",()=>{if(follow){follow=false;setBtn();}});
  if(S.gps)start();
  if(!NATIVE&&"serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});
  if(NATIVE||window.navigator.standalone||matchMedia("(display-mode: standalone)").matches)document.documentElement.classList.add("standalone");
  // ---- native only: last-lift reminders as iPhone notifications ----
  if(NATIVE){
    const LN=Capacitor.registerPlugin("LocalNotifications"), row=$("alertRow"), chk=$("alertChk"); row.hidden=false; chk.checked=!!S.alerts;
    async function schedule(){
      try{const ids=[];for(let i=0;i<80;i++)ids.push({id:1000+i});await LN.cancel({notifications:ids});}catch(e){}
      if(!S.alerts)return;
      const perm=await LN.requestPermissions(); if(perm.display!=="granted"){toast("Notifications are off: Settings › Ski Planner › Notifications");S.alerts=false;chk.checked=false;save();return;}
      const now=new Date(),list=[];
      T().cut.forEach(([l,t],i)=>{const m=toMin(t);if(isNaN(m))return;[30,10].forEach((b,j)=>{const d=new Date(now);d.setHours(0,0,0,0);d.setMinutes(m-b);
        if(d>now)list.push({id:1000+i*2+j,title:`⏱ ${l} at ${t}`,body:`${b} minutes left. Open Ski Planner for the fastest way.`,schedule:{at:d}});});});
      if(list.length)await LN.schedule({notifications:list});
      toast(list.length?`🔔 ${list.length} reminders set for today`:"No key times left today");}
    chk.onchange=()=>{S.alerts=chk.checked;save();schedule();};
    window.onCutsChanged=()=>{if(S.alerts)schedule();};
    if(S.alerts)schedule();
  }
})();

if(S.here!=null&&!routable.has(S.here))S.here=null;
if(S.goal!=null&&!routable.has(S.goal))S.goal=null;
drawRoute(); renderModes(); renderAllTrip(); renderWhere(); renderStatus();
setInterval(renderChips,30000);
// ---------- live lift status (native app: reads the resorts' own status pages) ----------
const LiveStatus=(function(){
  const NATIVE=!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform());
  const SRC={
    zermatt:{flag:"🇨🇭",name:"Zermatt",url:"https://www.matterhornparadise.ch/en/information/lifts-and-pistes",
      parse(t){const out={};let m=t.match(/Last connection\s*Zermatt\s*:?\s*(\d{1,2}[:.]\d{2})/i);if(m)out.lastFromZermatt=m[1].replace(".",":");
        m=t.match(/Last connection\s*Cervinia\s*:?\s*(\d{1,2}[:.]\d{2})/i);if(m)out.lastFromCervinia=m[1].replace(".",":");
        return out;}},
    cervinia:{flag:"🇮🇹",name:"Cervinia",url:"https://www.cervinia.it/en/impianti",
      parse(t){const out={};let m=t.match(/Zermatt link\s*(Open|Closed|Aperto|Chiuso)/i);if(m)out.link=/open|aperto/i.test(m[1])?"open":"closed";
        m=t.match(/Alpine Crossing\s*(Open|Closed|Aperto|Chiuso)/i);if(m)out.crossing=/open|aperto/i.test(m[1])?"open":"closed";
        m=t.match(/Ski lifts\s*(\d+)\s*(?:di|of|\/)\s*(\d+)/i);if(m)out.lifts=[+m[1],+m[2]];
        m=t.match(/Slopes\s*(\d+)\s*(?:di|of|\/)\s*(\d+)/i);if(m)out.slopes=[+m[1],+m[2]];return out;}}};
  const ids=(RS.live||[]).filter(k=>SRC[k]);
  S.liveSt=S.liveSt||{};let busy=false;
  const text=html=>{try{const d=new DOMParser().parseFromString(html,"text/html");d.querySelectorAll("script,style,noscript").forEach(x=>x.remove());return (d.body?d.body.textContent:html).replace(/\s+/g," ");}catch(e){return String(html).replace(/<[^>]+>/g," ").replace(/\s+/g," ");}};
  async function refresh(force){if(!NATIVE||busy||!ids.length)return;const st=S.liveSt;if(!force&&st.at&&Date.now()-st.at<20*60000)return;busy=true;render();
    const res={at:Date.now()};
    await Promise.all(ids.map(async k=>{try{const r=await fetch(SRC[k].url,{headers:{"Accept-Language":"en"}});if(!r.ok)throw new Error("HTTP "+r.status);
      const t=text(await r.text());res[k]=SRC[k].parse(t);res[k].ok=Object.keys(res[k]).length>0;}catch(e){res[k]={ok:false,err:String(e.message||e)};}}));
    busy=false;S.liveSt=res;save();apply(res);render();}
  // use what we learned: the real last connection time home, and a warning if the link is shut
  function apply(res){const z=res.zermatt,c=res.cervinia;
    if(z&&z.lastFromZermatt){const t=T(),i=(t.cut||[]).findIndex(x=>/zermatt.*cervinia/i.test(x[0]));
      if(i>=0&&t.cut[i][1]!==z.lastFromZermatt){t.cut[i][1]=z.lastFromZermatt;toast(`⏱ Last lift back to Cervinia today: ${z.lastFromZermatt} (live from Zermatt)`);if(typeof renderCuts==="function")renderCuts();renderChips();}
      const e=(S.liftTimes||[]).find(x=>/last up for Cervinia/i.test(x.label));if(e)e.close=z.lastFromZermatt;save();}
    if(c&&c.link==="closed"&&S.liveWarn!==todayKey()){S.liveWarn=todayKey();save();
      const bar=$("alertBar");if(bar){const it=document.createElement("div");it.className="ab bad";it.innerHTML=`<span class="abi">⛔</span><div><b>Zermatt link is closed</b><div>Cervinia reports the connection to Zermatt is closed right now. Don't cross until it reopens.</div></div><button aria-label="Dismiss">✕</button>`;
        it.querySelector("button").onclick=()=>{it.remove();if(!bar.children.length)bar.hidden=true;};bar.prepend(it);bar.hidden=false;if(window.__ios)__ios.haptic("error");}}}
  const hm=t=>new Date(t).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
  const dot=v=>`<span class="lsdot ${v==="open"?"ok":v==="closed"?"bad":""}"></span>`;
  function render(){const el=$("liveStatus");if(!el)return;
    if(!ids.length){el.innerHTML=`<div class="sub" style="margin-top:6px">Automatic live status isn't available for ${esc(RS.name)} yet. Use the official page below.</div>`;return;}
    if(!NATIVE){el.innerHTML=`<div class="sub" style="margin-top:6px">Live status loads automatically in the Ski Planner iPhone app. Here, use the official pages below.</div>`;return;}
    const st=S.liveSt||{},z=st.zermatt||{},c=st.cervinia||{};let chips=[];
    if(z.lastFromZermatt)chips.push(`<div class="lsx">🇨🇭→🇮🇹 Last lift home from Zermatt <b>${esc(z.lastFromZermatt)}</b></div>`);
    if(z.lastFromCervinia)chips.push(`<div class="lsx">🇮🇹→🇨🇭 Last crossing to Zermatt <b>${esc(z.lastFromCervinia)}</b></div>`);
    if(c.link)chips.push(`<div class="lsx">${dot(c.link)} Zermatt link <b>${c.link==="open"?"Open":"Closed"}</b></div>`);
    if(c.lifts&&c.lifts[1])chips.push(`<div class="lsx">🇮🇹 Lifts open <b>${c.lifts[0]}/${c.lifts[1]}</b></div>`);
    const bad=ids.filter(k=>st[k]&&!st[k].ok).map(k=>SRC[k].name);
    el.innerHTML=`<div class="livest">${chips.join("")||`<div class="sub">${busy?"Checking the resorts…":"No live data yet."}</div>`}</div>
      <div class="sub">${busy?"Updating…":st.at?"Live from the resorts' pages · "+hm(st.at):""}${bad.length?` · couldn't read ${bad.join(", ")}`:""} <button class="mini" id="lsRefresh">Refresh</button></div>`;
    const b=$("lsRefresh");if(b)b.onclick=()=>refresh(true);}
  render();setTimeout(()=>refresh(),2500);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});
  setInterval(()=>{if(!document.hidden)refresh();},5*60000);
  return {refresh,render,state:()=>S.liveSt};
})();
// ---------- resort: status links, tips, picker ----------
(function(){
  const sl=$("statusLinks");if(sl)sl.innerHTML=RS.status.map(x=>`<a class="btn pri" href="${x.url}" target="_blank" rel="noopener">${x.flag} ${esc(x.label)}</a>`).join("");
  RS.tips.forEach(([lbl,html],i)=>{const b=document.querySelector(`#tabbar button[data-t="t${i+1}"]`),c=$("t"+(i+1));if(b)b.textContent=lbl;if(c)c.innerHTML="<ul>"+html+"</ul>";});
  const rc=$("resortCard");
  function list(){return Object.values(RESORTS).filter(r=>RESORT_DATA[r.id]).map(r=>`<button class="resortrow ${r.id===RS.id?"on":""}" data-resort="${r.id}"><span class="rf">${r.flag}</span><span class="rn"><b>${esc(r.name)}</b><span class="sub">${esc(r.short)}</span></span>${r.id===RS.id?'<span class="rk">✓</span>':''}</button>`).join("");}
  if(rc)rc.innerHTML=`<h3>Resort</h3><div class="resortlist">${list()}</div><div class="sub" style="margin-top:6px">Each resort keeps its own trips, closures and lift times. Run history is shared.</div>`;
  function pick(){let ov=$("resortPick");if(!ov){ov=document.createElement("div");ov.id="resortPick";document.body.appendChild(ov);}
    ov.innerHTML=`<div class="rs"><div class="rshead"><b>Choose a resort</b><button aria-label="Close">✕</button></div><div class="resortlist" style="margin-top:10px">${list()}</div></div>`;
    ov.hidden=false;ov.onclick=e=>{if(e.target===ov||e.target.closest(".rshead button"))ov.hidden=true;};}
  document.addEventListener("click",e=>{if(e.target.closest("[data-pick-resort]")){pick();return;}
    const r=e.target.closest("[data-resort]");if(!r||r.tagName!=="BUTTON")return;const id=r.dataset.resort;if(id===RS.id){const ov=$("resortPick");if(ov)ov.hidden=true;return;}
    try{localStorage.setItem("msp-resort",id);}catch(x){}
    if(window.__ios)__ios.haptic("success");
    document.body.style.opacity=".4";setTimeout(()=>{location.hash="";location.reload();},60);});
})();
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeFs();});
})();
