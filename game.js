import * as THREE from 'three';

const places = [
  { key:'norway', title:'NORWAY', name:'Fjordland', full:'FJORDLAND, NORWAY', subtitle:'Where mountains meet the sea', kind:'fjord', sky:'#9bc6cd', sea:'#588f97', land:'#718875', hill:'#344c4a', hill2:'#617b72', accent:'#d5b782', trees:'#315247', ground:'#81917a', terrain:'#788d7b', index:'01', icon:'⌁' },
  { key:'costa-rica', title:'COSTA RICA', name:'Osa Peninsula', full:'OSA PENINSULA, COSTA RICA', subtitle:'A green world at the edge of the ocean', kind:'tropical', sky:'#9fcfc6', sea:'#42a9a0', land:'#698c68', hill:'#315b50', hill2:'#4c8065', accent:'#e7bd75', trees:'#2c654d', ground:'#718c64', terrain:'#80956d', index:'02', icon:'⌁' },
  { key:'new-zealand', title:'NEW ZEALAND', name:'Aoraki Valley', full:'AORAKI VALLEY, NEW ZEALAND', subtitle:'A long way from everywhere', kind:'alpine', sky:'#abcbd0', sea:'#669ba2', land:'#7d8e78', hill:'#445858', hill2:'#738b81', accent:'#dfc99e', trees:'#34564c', ground:'#8b9478', terrain:'#84937c', index:'03', icon:'⌁' },
  { key:'switzerland', title:'SWITZERLAND', name:'The Engadine', full:'THE ENGADINE, SWITZERLAND', subtitle:'High meadows and endless peaks', kind:'alpine', sky:'#a9c9d6', sea:'#78a9a8', land:'#799277', hill:'#455558', hill2:'#738b80', accent:'#e3c692', trees:'#315347', ground:'#91a078', terrain:'#82947b', index:'04', icon:'⌁' },
  { key:'tanzania', title:'TANZANIA', name:'Serengeti', full:'SERENGETI, TANZANIA', subtitle:'Under a wide and golden sky', kind:'savanna', sky:'#dfc8a1', sea:'#91a897', land:'#a68d5d', hill:'#5b624b', hill2:'#898357', accent:'#f0ca83', trees:'#5b6043', ground:'#ab985f', terrain:'#aa9967', index:'05', icon:'⌁' }
];

const root = document.querySelector('#world');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#a8c9c8');
scene.fog = new THREE.FogExp2('#a8c9c8', 0.0046);
const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.1, 950);
camera.rotation.order = 'YXZ';
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias:true, powerPreference:'high-performance', alpha:false });
} catch (error) {
  document.querySelector('#loading').classList.add('hide');
  document.querySelector('#error').textContent='This landscape needs WebGL enabled in your browser.';
  document.querySelector('#error').classList.remove('hidden');
  throw error;
}
const lowPower = /SwiftShader|HeadlessChrome/i.test(navigator.userAgent) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
renderer.setPixelRatio(Math.min(devicePixelRatio, lowPower ? 1 : 1.7));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = !lowPower;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
root.appendChild(renderer.domElement);

const hemi = new THREE.HemisphereLight(0xe4f3ef, 0x596958, 1.45); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe7c1, 3.0); sun.position.set(-48, 105, 42); sun.castShadow = !lowPower;
sun.shadow.mapSize.set(1024,1024); sun.shadow.camera.left=-95; sun.shadow.camera.right=95; sun.shadow.camera.top=95; sun.shadow.camera.bottom=-95; sun.shadow.bias=-0.0004; scene.add(sun);
const fill = new THREE.DirectionalLight(0xaed9e2, 0.7); fill.position.set(50,40,-90); scene.add(fill);

const world = new THREE.Group(); scene.add(world);
let activePlace = places[0]; let terrainMesh, waterMesh, starsGroup; let decor = [];
let cameraYaw = 0, cameraPitch = -0.05, isPlaying = false, isMenuOpen = false, soundOn = false;
const player = { x:0, z:25, y:0, speed:0 };
const pressed = new Set();
const clock = new THREE.Clock();
let audioContext, windGain, ambienceGain, birdTimer;

function seeded(seed){let s=seed>>>0;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296}}
function smoother(a,b,x){x=THREE.MathUtils.clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)}
function heightAt(x,z){
  const p=activePlace;
  const broad=Math.sin(x*.021+1.4)*3.3 + Math.cos(z*.024-.5)*2.6 + Math.sin((x+z)*.012)*4;
  const ridge=Math.pow(Math.max(0,Math.sin(z*.035+x*.009+1.2)),2)*13 + Math.pow(Math.max(0,Math.cos(x*.026-z*.018)),3)*8;
  const swell=7*Math.exp(-((x+40)*(x+40)+(z+64)*(z+64))/3700)+6*Math.exp(-((x-48)*(x-48)+(z+105)*(z+105))/2800);
  const edge=smoother(118,150,Math.max(Math.abs(x),Math.abs(z)));
  let base=5.8+broad+ridge+swell;
  if(p.kind==='tropical')base=5+broad*.7+Math.sin(z*.028)*3+Math.max(0,Math.sin((x+z)*.018))*7;
  if(p.kind==='savanna')base=5+broad*.32+Math.sin(x*.018)*2.3+Math.cos(z*.025)*2;
  if(p.kind==='alpine')base=6+broad+ridge*1.2+swell*1.5;
  return THREE.MathUtils.lerp(base,2.4,edge);
}
function addToWorld(obj){world.add(obj);decor.push(obj);return obj}
function makeSky(p){
  scene.background.set(p.sky);scene.fog.color.set(p.sky);scene.fog.density=p.kind==='savanna'?.0035:.0046;
  const skyGeo=new THREE.SphereGeometry(490,32,18);const skyMat=new THREE.MeshBasicMaterial({color:p.sky,side:THREE.BackSide,fog:false});
  const dome=addToWorld(new THREE.Mesh(skyGeo,skyMat));dome.position.y=5;
  const sunDisc=new THREE.Mesh(new THREE.CircleGeometry(8,40),new THREE.MeshBasicMaterial({color:p.accent,transparent:true,opacity:.66,side:THREE.DoubleSide,fog:false}));sunDisc.position.set(-105,86,-245);sunDisc.lookAt(0,15,0);addToWorld(sunDisc);
  for(let i=0;i<7;i++){
    const cloud=new THREE.Group();const rng=seeded(i+5);
    for(let j=0;j<5;j++){const m=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),new THREE.MeshBasicMaterial({color:0xf8f5e9,transparent:true,opacity:.2,fog:false}));m.scale.set(8+rng()*10,1.7+rng()*2.2,3+rng()*4);m.position.set(j*7,Math.sin(j*1.4)*1.3,rng()*4);cloud.add(m)}
    cloud.position.set(-160+i*56,48+rng()*35,-195-rng()*100);addToWorld(cloud);
  }
}
function makeTerrain(p){
  const n=146,size=300,step=size/n,positions=[],colors=[],indices=[];const c=new THREE.Color();const low=new THREE.Color(p.ground),mid=new THREE.Color(p.terrain),high=new THREE.Color(p.hill2),snow=new THREE.Color('#e3e4dc');
  for(let iz=0;iz<=n;iz++)for(let ix=0;ix<=n;ix++){
    const x=-size/2+ix*step,z=-size/2+iz*step,y=heightAt(x,z);positions.push(x,y,z);
    const h=THREE.MathUtils.clamp((y-3)/28,0,1);
    if(h<.32)c.copy(low).lerp(mid,h/.32);else if(h<.74)c.copy(mid).lerp(high,(h-.32)/.42);else c.copy(high).lerp(snow,(h-.74)/.26);
    const variation=(Math.sin(x*.3)*Math.cos(z*.27))*.035;c.offsetHSL(variation*.16,0,variation);colors.push(c.r,c.g,c.b);
    if(ix<n&&iz<n){const a=iz*(n+1)+ix,b=a+n+1;indices.push(a,b,a+1,b,b+1,a+1)}
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.97});terrainMesh=new THREE.Mesh(geo,mat);terrainMesh.receiveShadow=true;addToWorld(terrainMesh);
  const waterGeo=new THREE.PlaneGeometry(1100,1100,1,1);waterGeo.rotateX(-Math.PI/2);
  const waterMat=new THREE.ShaderMaterial({uniforms:{time:{value:0},color:{value:new THREE.Color(p.sea)},sunColor:{value:new THREE.Color(p.accent)}},vertexShader:`varying vec2 vUv; varying vec3 vPos; uniform float time; void main(){vUv=uv; vec3 p=position; p.y+=sin(p.x*.055+time*.45)*.22+cos(p.z*.07-time*.35)*.16; vPos=p; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}`,fragmentShader:`uniform float time; uniform vec3 color; uniform vec3 sunColor; varying vec2 vUv; varying vec3 vPos; void main(){float w=sin(vPos.x*.12+time*.6)*cos(vPos.z*.1-time*.4);float shimmer=smoothstep(.72,.98,sin(vPos.x*.24+vPos.z*.18+time)*.5+.5);vec3 col=mix(color,color*1.32, .18+w*.08);col=mix(col,sunColor,shimmer*.16);gl_FragColor=vec4(col,1.0);}`});
  waterMat.transparent=false;waterMesh=new THREE.Mesh(waterGeo,waterMat);waterMesh.position.y=2.8;addToWorld(waterMesh);
}
function makeMountains(p){
 const rng=seeded(p.index.charCodeAt(1)*83);const range=[];
 for(let i=0;i<15;i++){
   const x=-175+i*25+rng()*14,z=-125-rng()*53,r=17+rng()*25,h=(p.kind==='alpine'?38:29)+rng()*55;
   const geo=new THREE.ConeGeometry(r,h,6,2);geo.translate(0,h*.47,0);
   const col=new THREE.Color(p.hill).lerp(new THREE.Color(p.hill2),rng()*.55);
   const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:col,roughness:1,flatShading:true}));m.position.set(x,0,z);m.rotation.y=rng()*Math.PI;m.castShadow=true;m.receiveShadow=true;addToWorld(m);range.push(m);
   if(p.kind==='alpine'||p.kind==='fjord'){
    const cap=new THREE.Mesh(new THREE.ConeGeometry(r*.35,h*.25,6),new THREE.MeshStandardMaterial({color:0xe1e5dc,roughness:1,flatShading:true}));cap.position.set(x,h*.88,z);cap.rotation.y=m.rotation.y;addToWorld(cap);
   }
 }
 // distant ridges create layered depth behind the valley
 for(let i=0;i<3;i++){const ridge=new THREE.Mesh(new THREE.ConeGeometry(112+i*12,51+i*11,7),new THREE.MeshStandardMaterial({color:p.hill,roughness:1,flatShading:true}));ridge.scale.set(1.5,.8,.34);ridge.position.set((i-1)*84,8+i*2,-210-i*18);ridge.rotation.y=.4;addToWorld(ridge)}
}
function addForest(p){
 const rng=seeded(p.index.charCodeAt(1)*105+17),count=p.kind==='savanna'?48:p.kind==='tropical'?83:138;
 const trunkGeo=new THREE.CylinderGeometry(.25,.48,5,6);const trunkMat=new THREE.MeshStandardMaterial({color:p.kind==='tropical'?0x695440:0x594b3b,roughness:1});
 const trunks=new THREE.InstancedMesh(trunkGeo,trunkMat,count);trunks.castShadow=true;const dummy=new THREE.Object3D();let placed=0;const positions=[];
 for(let i=0;i<count*4&&placed<count;i++){
  const x=(rng()-.5)*224,z=(rng()-.5)*224;if(Math.hypot(x,z-25)<19)continue;if(z<-20&&Math.abs(x)<18)continue;
  const y=heightAt(x,z);if(y<3.5)continue;const scale=.7+rng()*.8;dummy.position.set(x,y+2.1*scale,z);dummy.scale.set(scale,scale*(.8+rng()*.6),scale);dummy.rotation.y=rng()*Math.PI*2;dummy.updateMatrix();trunks.setMatrixAt(placed,dummy.matrix);positions.push({x,y,z,scale});placed++;
 }
 trunks.count=placed;addToWorld(trunks);
 if(p.kind==='savanna'){
  const canopyGeo=new THREE.SphereGeometry(1,9,6);const canopyMat=new THREE.MeshStandardMaterial({color:p.trees,roughness:1,flatShading:true});const crowns=new THREE.InstancedMesh(canopyGeo,canopyMat,placed);
  positions.forEach((t,i)=>{dummy.position.set(t.x,t.y+4.7*t.scale,t.z);dummy.scale.set(2.7*t.scale,.65*t.scale,2.4*t.scale);dummy.rotation.set(.1,0,.1);dummy.updateMatrix();crowns.setMatrixAt(i,dummy.matrix)});crowns.castShadow=true;addToWorld(crowns);
 }else if(p.kind==='tropical'){
  const leafGeo=new THREE.ConeGeometry(.28,5.4,5);leafGeo.translate(0,-2.1,0);const leafMat=new THREE.MeshStandardMaterial({color:p.trees,roughness:.9,flatShading:true});const leaves=new THREE.InstancedMesh(leafGeo,leafMat,placed*7);let n=0;
  positions.forEach(t=>{for(let j=0;j<7;j++){const angle=j/7*Math.PI*2;const direction=new THREE.Vector3(Math.cos(angle),-.48,Math.sin(angle));dummy.position.set(t.x+Math.cos(angle)*.5*t.scale,t.y+4.8*t.scale,t.z+Math.sin(angle)*.5*t.scale);dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());dummy.scale.set(t.scale,t.scale,t.scale);dummy.updateMatrix();leaves.setMatrixAt(n++,dummy.matrix)}});leaves.count=n;leaves.castShadow=true;addToWorld(leaves);
 }else{
  for(let tier=0;tier<3;tier++){
   const geometry=new THREE.ConeGeometry(2.2-tier*.42,4.6-tier*.32,7);const material=new THREE.MeshStandardMaterial({color:new THREE.Color(p.trees).lerp(new THREE.Color(p.ground),tier*.045),roughness:1,flatShading:true});const crowns=new THREE.InstancedMesh(geometry,material,placed);crowns.castShadow=true;
   positions.forEach((t,i)=>{dummy.position.set(t.x,t.y+(4.2+tier*1.7)*t.scale,t.z);dummy.scale.set(t.scale,t.scale*(.86+rng()*.2),t.scale);dummy.rotation.y=rng()*6;dummy.updateMatrix();crowns.setMatrixAt(i,dummy.matrix)});addToWorld(crowns);
  }
 }
}
function addMeadow(p){
 const rng=seeded(703+Number(p.index)),rockGeo=new THREE.DodecahedronGeometry(1,0),rockMat=new THREE.MeshStandardMaterial({color:p.kind==='tropical'?0x7e8171:0x777c76,roughness:1,flatShading:true}),rocks=new THREE.InstancedMesh(rockGeo,rockMat,85),dummy=new THREE.Object3D();let n=0;
 for(let i=0;i<210;i++){const x=(rng()-.5)*220,z=(rng()-.5)*210,y=heightAt(x,z);if(y<4||Math.hypot(x,z-25)<8)continue;const s=.35+rng()*2.2;dummy.position.set(x,y+s*.25,z);dummy.scale.set(s*(.7+rng()),s*.55,s*.7);dummy.rotation.set(rng(),rng()*4,rng());dummy.updateMatrix();rocks.setMatrixAt(n++,dummy.matrix)}rocks.count=n;rocks.castShadow=true;addToWorld(rocks);
 const flowerGeo=new THREE.SphereGeometry(.085,6,5),flowerMat=new THREE.MeshStandardMaterial({color:p.accent,roughness:.7}),flowers=new THREE.InstancedMesh(flowerGeo,flowerMat,460);let f=0;
 for(let i=0;i<460;i++){const x=(rng()-.5)*54,z=5-rng()*105;if(Math.hypot(x,z-25)<13)continue;const y=heightAt(x,z);if(y<4)continue;dummy.position.set(x,y+.13,z);dummy.scale.set(1,.7,1);dummy.rotation.set(0,rng()*6,0);dummy.updateMatrix();flowers.setMatrixAt(f++,dummy.matrix)}flowers.count=f;addToWorld(flowers);
}
function addLandmark(p){
 const wood=new THREE.MeshStandardMaterial({color:0x826d51,roughness:.9}),roof=new THREE.MeshStandardMaterial({color:p.kind==='tropical'?0x725d45:0x63564a,roughness:1}),stone=new THREE.MeshStandardMaterial({color:0xc5b99c,roughness:.95});
 if(p.kind==='savanna'){
  // lone umbrella acacia silhouette on the golden plain
  const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.45,.8,9,7),wood);trunk.position.set(-25,heightAt(-25,-55)+4,-55);trunk.rotation.z=-.12;trunk.castShadow=true;addToWorld(trunk);
  const crown=new THREE.Mesh(new THREE.SphereGeometry(1,12,7),new THREE.MeshStandardMaterial({color:0x62654a,roughness:1,flatShading:true}));crown.scale.set(8,1.4,5.7);crown.position.set(-25,heightAt(-25,-55)+9,-55);crown.castShadow=true;addToWorld(crown);
 }else if(p.kind==='tropical'){
  // a little palmwood lookout on the headland
  const x=28,z=-41,y=heightAt(x,z);const deck=new THREE.Mesh(new THREE.BoxGeometry(7,.5,6),wood);deck.position.set(x,y+2.1,z);deck.castShadow=true;addToWorld(deck);
  for(let dx of [-3,3])for(let dz of [-2,2]){const post=new THREE.Mesh(new THREE.CylinderGeometry(.12,.18,4,6),wood);post.position.set(x+dx,y+2,z+dz);post.castShadow=true;addToWorld(post)}
  const roofMesh=new THREE.Mesh(new THREE.ConeGeometry(5,2.1,4),roof);roofMesh.position.set(x,y+5.1,z);roofMesh.rotation.y=Math.PI/4;addToWorld(roofMesh);
 }else{
  const x=20,z=-37,y=heightAt(x,z);const body=new THREE.Mesh(new THREE.BoxGeometry(7,3.4,5.5),stone);body.position.set(x,y+1.7,z);body.castShadow=true;body.receiveShadow=true;addToWorld(body);
  const roofMesh=new THREE.Mesh(new THREE.ConeGeometry(5.1,3.5,4),roof);roofMesh.position.set(x,y+5.05,z);roofMesh.rotation.y=Math.PI/4;roofMesh.castShadow=true;addToWorld(roofMesh);
  const door=new THREE.Mesh(new THREE.BoxGeometry(.9,1.9,.12),new THREE.MeshStandardMaterial({color:0x433b34}));door.position.set(x,y+1,z+2.81);addToWorld(door);
 }
 // a weathered wooden trail marker
 const sx=-5,sz=-10,sy=heightAt(sx,sz);const pole=new THREE.Mesh(new THREE.CylinderGeometry(.09,.14,2.7,6),wood);pole.position.set(sx,sy+1.35,sz);pole.castShadow=true;addToWorld(pole);
 const sign=new THREE.Mesh(new THREE.BoxGeometry(2.7,.8,.12),wood);sign.position.set(sx+.55,sy+2.1,sz);sign.rotation.y=-.12;addToWorld(sign);
}
function buildPlace(p){
 activePlace=p;world.clear();decor=[];makeSky(p);makeTerrain(p);makeMountains(p);addForest(p);addMeadow(p);addLandmark(p);
 sun.color.set(p.accent);hemi.groundColor.set(p.ground);sun.position.set(-48,105,42);
 player.x=0;player.z=25;player.y=heightAt(0,25);cameraYaw=0;cameraPitch=-.055;camera.position.set(0,player.y+1.72,25);camera.rotation.set(cameraPitch,cameraYaw,0,'YXZ');
 document.querySelector('#header-place').textContent=p.title+'  /  '+p.name.toUpperCase();
 document.querySelector('#hud-name').textContent=p.full;document.querySelector('#hud-subtitle').textContent=p.subtitle;
 document.querySelectorAll('.destination').forEach((el,i)=>el.classList.toggle('selected',places[i]===p));
 document.querySelectorAll('.menu-card').forEach((el,i)=>el.classList.toggle('active',places[i]===p));
}
function destinationHTML(p){return `<button class="destination ${p===activePlace?'selected':''}" data-place="${p.key}"><span class="destination-number">${p.index}</span><span class="destination-main"><span class="destination-name">${p.name}</span><span class="destination-region">${p.title}</span></span><span class="destination-arrow">↗</span></button>`}
function menuCardHTML(p){return `<button class="menu-card ${p===activePlace?'active':''}" data-place="${p.key}" style="--sky:${p.sky};--sea:${p.sea};--hill:${p.hill};--hill2:${p.hill2}"><span class="mini-landscape"></span><strong>${p.name}</strong><small>${p.title}</small></button>`}
document.querySelector('#destinations').innerHTML=places.map(destinationHTML).join('');
document.querySelector('#menu-destinations').innerHTML=places.map(menuCardHTML).join('');
function selectPlace(key){const p=places.find(x=>x.key===key);if(!p)return;buildPlace(p);showArrival(p.name);if(isPlaying){closePlaceMenu();document.body.classList.add('playing')}}
function showArrival(name){const toast=document.querySelector('#arrival-toast');document.querySelector('#arrival-text').textContent=`A new horizon: ${name}`;toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),2600)}
function enterWorld(){isPlaying=true;isMenuOpen=false;document.querySelector('#welcome').classList.add('hidden');document.querySelector('#hud').classList.remove('hidden');document.querySelector('#place-menu').classList.add('hidden');document.body.classList.add('playing');startAudio();try{renderer.domElement.requestPointerLock?.()}catch{} }
function openPlaceMenu(){if(!isPlaying)return;isMenuOpen=true;document.querySelector('#place-menu').classList.remove('hidden');document.exitPointerLock?.()}
function closePlaceMenu(){isMenuOpen=false;document.querySelector('#place-menu').classList.add('hidden');if(isPlaying){document.body.classList.add('playing');try{renderer.domElement.requestPointerLock?.()}catch{}}}
document.querySelector('#enter-world').addEventListener('click',enterWorld);
document.querySelector('#destinations').addEventListener('click',e=>{const b=e.target.closest('[data-place]');if(b)selectPlace(b.dataset.place)});
document.querySelector('#menu-destinations').addEventListener('click',e=>{const b=e.target.closest('[data-place]');if(b)selectPlace(b.dataset.place)});
document.querySelector('#open-places').addEventListener('click',openPlaceMenu);
document.querySelector('#close-places').addEventListener('click',closePlaceMenu);
document.querySelector('#place-menu').addEventListener('click',e=>{if(e.target.id==='place-menu')closePlaceMenu()});
document.querySelector('#sound-toggle').addEventListener('click',()=>{soundOn=!soundOn;document.querySelector('#sound-label').textContent=soundOn?'SOUND ON':'SOUND OFF';document.querySelector('#sound-toggle').classList.toggle('sound-active',soundOn);if(soundOn)startAudio();else stopAudio()});
function startAudio(){
 if(!soundOn||!isPlaying)return;
 if(!audioContext){audioContext=new AudioContext();const length=audioContext.sampleRate*2,buffer=audioContext.createBuffer(1,length,audioContext.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*.22;
  const source=audioContext.createBufferSource();source.buffer=buffer;source.loop=true;const filter=audioContext.createBiquadFilter();filter.type='lowpass';filter.frequency.value=520;windGain=audioContext.createGain();windGain.gain.value=.09;ambienceGain=audioContext.createGain();ambienceGain.gain.value=0;source.connect(filter).connect(windGain).connect(ambienceGain).connect(audioContext.destination);source.start();
 }
 audioContext.resume();ambienceGain.gain.setTargetAtTime(1,audioContext.currentTime,.25);scheduleBirds();
}
function scheduleBirds(){if(!soundOn||!isPlaying)return;const delay=3200+Math.random()*5200;birdTimer=setTimeout(()=>{if(!audioContext||!soundOn||!isPlaying)return;const osc=audioContext.createOscillator(),gain=audioContext.createGain();osc.type='sine';const base=1000+Math.random()*900;osc.frequency.setValueAtTime(base,audioContext.currentTime);osc.frequency.exponentialRampToValueAtTime(base*1.42,audioContext.currentTime+.11);osc.frequency.exponentialRampToValueAtTime(base*.92,audioContext.currentTime+.25);gain.gain.setValueAtTime(.0001,audioContext.currentTime);gain.gain.exponentialRampToValueAtTime(.025,audioContext.currentTime+.025);gain.gain.exponentialRampToValueAtTime(.0001,audioContext.currentTime+.31);osc.connect(gain).connect(audioContext.destination);osc.start();osc.stop(audioContext.currentTime+.32);scheduleBirds()},delay)}
function stopAudio(){if(audioContext){ambienceGain?.gain.setTargetAtTime(.0001,audioContext.currentTime,.18);clearTimeout(birdTimer)}}

renderer.domElement.addEventListener('click',()=>{if(isPlaying&&!isMenuOpen)renderer.domElement.requestPointerLock?.()});
document.addEventListener('pointerlockchange',()=>{if(isPlaying&&!document.pointerLockElement&&!isMenuOpen){/* ESC pauses the wander; the places panel is the pause menu. */openPlaceMenu()}});
document.addEventListener('mousemove',e=>{if(document.pointerLockElement===renderer.domElement){cameraYaw-=e.movementX*.0022;cameraPitch-=e.movementY*.0018;cameraPitch=THREE.MathUtils.clamp(cameraPitch,-1.18,1.18)}});
document.addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright',' ','shift','tab'].includes(k))e.preventDefault();if(k==='escape'&&isPlaying){if(isMenuOpen)closePlaceMenu();else openPlaceMenu();return}if(k==='tab'&&isPlaying){isMenuOpen?closePlaceMenu():openPlaceMenu();return}if(/^[1-5]$/.test(k)){selectPlace(places[Number(k)-1].key);return}pressed.add(k)});
document.addEventListener('keyup',e=>pressed.delete(e.key.toLowerCase()));
window.addEventListener('blur',()=>pressed.clear());
let touchLook=null;renderer.domElement.addEventListener('touchstart',e=>{if(!isPlaying||isMenuOpen)return;const t=e.changedTouches[0];touchLook={x:t.clientX,y:t.clientY}}, {passive:true});
renderer.domElement.addEventListener('touchmove',e=>{if(!touchLook||!isPlaying)return;const t=e.changedTouches[0];cameraYaw-=(t.clientX-touchLook.x)*.004;cameraPitch=THREE.MathUtils.clamp(cameraPitch-(t.clientY-touchLook.y)*.003,-1.18,1.18);touchLook={x:t.clientX,y:t.clientY}}, {passive:true});
renderer.domElement.addEventListener('touchend',()=>touchLook=null);
if('ontouchstart' in window){
 const pad=document.createElement('div');pad.className='touch-pad';pad.innerHTML='<button data-key="w">▲</button><div><button data-key="a">◀</button><button data-key="s">▼</button><button data-key="d">▶</button></div>';document.querySelector('#hud').appendChild(pad);
 pad.querySelectorAll('button').forEach(b=>{const down=e=>{e.preventDefault();pressed.add(b.dataset.key)},up=e=>{e.preventDefault();pressed.delete(b.dataset.key)};b.addEventListener('pointerdown',down);b.addEventListener('pointerup',up);b.addEventListener('pointerleave',up);b.addEventListener('pointercancel',up)});
}
function update(dt,time){
 if(waterMesh?.material.uniforms.time)waterMesh.material.uniforms.time.value=time;
 if(isPlaying&&!isMenuOpen){
  const forward=(pressed.has('w')||pressed.has('arrowup')?1:0)-(pressed.has('s')||pressed.has('arrowdown')?1:0);
  const side=(pressed.has('d')||pressed.has('arrowright')?1:0)-(pressed.has('a')||pressed.has('arrowleft')?1:0);
  const length=Math.hypot(forward,side)||1,fast=pressed.has('shift'),speed=fast?9.6:5.2;
  const targetSpeed=forward||side?speed:0;player.speed=THREE.MathUtils.damp(player.speed,targetSpeed,forward||side?8:6,dt);
  const fx=-Math.sin(cameraYaw),fz=-Math.cos(cameraYaw),rx=Math.cos(cameraYaw),rz=-Math.sin(cameraYaw);
  let nx=player.x+((fx*forward+rx*side)/length)*player.speed*dt,nz=player.z+((fz*forward+rz*side)/length)*player.speed*dt;
  nx=THREE.MathUtils.clamp(nx,-137,137);nz=THREE.MathUtils.clamp(nz,-137,137);
  if(heightAt(nx,nz)>2.7){player.x=nx;player.z=nz}
  player.y=THREE.MathUtils.damp(player.y,heightAt(player.x,player.z),10,dt);
  const bob=player.speed>.35?Math.sin(time*(fast?12:8))*.045*Math.min(player.speed/4,1):0;
  camera.position.set(player.x,player.y+1.72+bob,player.z);camera.rotation.set(cameraPitch,cameraYaw,0,'YXZ');
 }
 for(const o of world.children){if(o.isGroup&&o.children.length===5&&o.position.y>38){o.position.x+=Math.sin(time*.04+o.position.z)*dt*.5}}
}
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04),time=clock.elapsedTime;update(dt,time);renderer.render(scene,camera)}
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,lowPower?1:1.7))});
try{buildPlace(places[0]);animate();setTimeout(()=>{const loading=document.querySelector('#loading');loading.classList.add('hide');setTimeout(()=>loading.remove(),600)},500)}catch(error){console.error(error);document.querySelector('#loading').classList.add('hide');document.querySelector('#error').classList.remove('hidden')}
