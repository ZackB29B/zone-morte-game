// RIVERS — vrais modèles humanoïdes riggés (GLB, licence MIT).
// Canvas isolé du renderer de la carte pour protéger le moteur historique.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/utils/SkeletonUtils.js';
(() => {
 // Variantes militaires mid-poly, plus détaillées que les modèles de secours :
 // trois silhouettes masculines et une silhouette féminine, toutes riggées et texturées.
 const urls=[
  'https://models.codelove.in/models/military-male-01.glb',
  'https://models.codelove.in/models/military-male-03.glb',
  'https://models.codelove.in/models/military-male-05.glb',
  'https://models.codelove.in/models/military-female-01.glb'
 ];
 const s={ready:false,failed:false,renderer:null,scene:null,camera:null,models:[],actors:new Map(),w:0,h:0};
 window.RIVERS_HUMANOIDS=s;
 const clip=(clips,words)=>clips.find(c=>words.some(w=>c.name.toLowerCase().includes(w)))||null;
 async function boot(){
  const canvas=document.getElementById('riversHumanoidCanvas');
  if(!canvas) throw Error('Canvas humanoïde absent');
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,depth:true,powerPreference:'low-power'})
   ||canvas.getContext('webgl',{alpha:true,antialias:false,depth:true,powerPreference:'low-power'});
  if(!gl) throw Error('WebGL indisponible');
  s.renderer=new THREE.WebGLRenderer({canvas,context:gl,alpha:true,antialias:false,powerPreference:'low-power'});
  s.renderer.setPixelRatio(1);s.renderer.setClearColor(0x000000,0);s.renderer.autoClear=true;
  s.renderer.toneMapping=THREE.ACESFilmicToneMapping;s.renderer.toneMappingExposure=1.12;
  s.renderer.outputColorSpace=THREE.SRGBColorSpace;
  s.scene=new THREE.Scene();s.camera=new THREE.Camera();
  s.camera.matrixAutoUpdate=false;s.camera.matrixWorldAutoUpdate=false;
  s.scene.add(new THREE.HemisphereLight(0xe4edf4,0x27302d,1.45));
  const sun=new THREE.DirectionalLight(0xffe6c6,2.15);sun.position.set(-180,260,120);s.scene.add(sun);
  const loader=new GLTFLoader();
  // Un modèle qui échoue ne doit pas empêcher les autres de se charger.
  const loaded=await Promise.all(urls.map(async (url,i)=>{
   try{return {g:await loader.loadAsync(url),i};}
   catch(err){console.warn('[RIVERS] modèle indisponible:',url,err);return null;}
  }));
  s.models=loaded.filter(Boolean).map(({g,i})=>{
   const b=new THREE.Box3().setFromObject(g.scene),v=b.getSize(new THREE.Vector3());
   return {root:g.scene,clips:g.animations||[],minY:b.min.y,scale:55/Math.max(.1,v.y),i};
  });
  if(!s.models.length)throw Error('Aucun modèle soldat n’a pu être chargé');
  s.ready=true;console.info('[RIVERS] soldats 3D chargés',s.models.length);
 }
 // Armures cyberpunk légères : plaques, visière et circuits lumineux.
 // Le groupe est compensé par l'échelle du modèle pour utiliser des dimensions communes.
 function addCyberArmor(root, model, variant){
  const palettes=[
   {base:0x182b3d,edge:0x00d9ff,glow:0x00bfff,accent:0xff315f},
   {base:0x30213c,edge:0xff3fcf,glow:0xe82cff,accent:0x20e6ff},
   {base:0x30332b,edge:0xffa52f,glow:0xff6a00,accent:0xb8ff38},
   {base:0x202c32,edge:0x79ffdf,glow:0x25f5c5,accent:0xffd34d}
  ];
  const p=palettes[variant%palettes.length],g=new THREE.Group();
  g.scale.setScalar(1/model.scale);
  const armor=new THREE.MeshStandardMaterial({color:p.base,metalness:.78,roughness:.3});
  const trim=new THREE.MeshStandardMaterial({color:p.edge,metalness:.55,roughness:.24,emissive:p.glow,emissiveIntensity:2.1});
  const dark=new THREE.MeshStandardMaterial({color:0x080f18,metalness:.65,roughness:.42});
  function plate(w,h,d,x,y,z,mat,bevel=0){
   const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
   mesh.position.set(x,y,z);g.add(mesh);return mesh;
  }
  // Torse tactique segmenté, harnais dorsal et réacteur compact.
  plate(15,13,5,0,34,0,armor);
  plate(10,2,5.25,0,40.2,0,trim);
  plate(8,5,1.2,0,35,3.05,dark);
  plate(5.8,.65,.25,0,36.4,3.72,trim);
  plate(2.4,3.8,.3,-2.1,34.8,3.76,trim);
  plate(2.4,3.8,.3,2.1,34.8,3.76,trim);
  plate(5,7,3.5,0,34,-3.6,dark);
  plate(3.2,4,1,-1.9,34,-5.5,trim);
  plate(3.2,4,1,1.9,34,-5.5,trim);
  // Épaulières asymétriques, couleur et marquage distinctifs.
  for(const side of [-1,1]){
   const pad=new THREE.Mesh(new THREE.SphereGeometry(1,8,6),armor);
   pad.scale.set(4.6,2.8,3.8);pad.position.set(side*9.2,41,0);g.add(pad);
   plate(5.2,.65,4.2,side*9.2,42.4,.15,trim);
   // Brassard lumineux et modules d'avant-bras.
   plate(3.1,6.8,3.3,side*10.4,27.5,.1,dark);
   plate(.55,5.2,3.5,side*10.4,27.5,1.85,trim);
   // Poche tactique sur les cuisses.
   plate(4.2,5.5,3.2,side*4.1,15.2,.2,armor);
   plate(3.3,.55,3.35,side*4.1,17.4,1.8,trim);
   // Renfort de genou.
   plate(4.4,2.8,3.2,side*4.1,8.5,.1,dark);
  }
  // Visière fine au niveau du visage, sans masquer le casque ni la tête.
  plate(8.5,1.25,2.3,0,48.2,1.25,trim);
  // Insigne central variant : chevron / noyau énergétique.
  const core=new THREE.Mesh(new THREE.OctahedronGeometry(1.35,0),trim);
  core.position.set(0,34.4,4.05);g.add(core);
  // Petits points lumineux d'identification.
  for(let n=0;n<3;n++)plate(.55,.55,.3,(n-1)*1.5,31.2,3.9,n===1?trim:dark);
  root.add(g);
  return g;
 }
 function create(e,i){
  const m=s.models[i%s.models.length],root=SkeletonUtils.clone(m.root);root.scale.setScalar(m.scale);
  root.traverse(n=>{if(n.isMesh){n.frustumCulled=true;n.castShadow=false;n.receiveShadow=false;if(n.material)n.material=Array.isArray(n.material)?n.material.map(x=>x.clone()):n.material.clone();}});
  addCyberArmor(root,m,i);
  const shadow=new THREE.Mesh(new THREE.CircleGeometry(10,12),new THREE.MeshBasicMaterial({color:0x080c0e,transparent:true,opacity:.28,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.12;root.add(shadow);s.scene.add(root);
  const mixer=new THREE.AnimationMixer(root),a={idle:null,walk:null,run:null};
  for(const [k,words] of Object.entries({idle:['idle','stand'],walk:['walk'],run:['run']})){const c=clip(m.clips,words);if(c)a[k]=mixer.clipAction(c);}
  const first=a.idle||a.walk||a.run;if(first)first.play();
  const actor={root,mixer,actions:a,current:first,model:m,x:e.x,z:e.y,speed:0};
  s.actors.set(e,actor);return actor;
 }
 function action(a,k){const n=a.actions[k]||a.actions.idle||a.actions.walk||a.actions.run;if(!n||n===a.current)return;n.reset().play();if(a.current)a.current.crossFadeTo(n,.18,false);a.current=n;}
 s.render=data=>{
  if(!s.ready)return;
  try{
   const {ents,p,view,proj,pw,ph,dt,zOf,heightAt,inR}=data;if(!view||!proj||!pw||!ph)return;
   if(s.w!==pw||s.h!==ph){s.w=pw;s.h=ph;s.renderer.setSize(pw,ph,false);}
   s.camera.matrixWorldInverse.fromArray(view);s.camera.matrixWorld.copy(s.camera.matrixWorldInverse).invert();
   s.camera.projectionMatrix.fromArray(proj);s.camera.projectionMatrixInverse.copy(s.camera.projectionMatrix).invert();
   const list=[];for(let i=0;i<ents.length;i++){const e=ents[i];if(e&&e!==p&&!e.zombie&&e.alive&&inR(e.x,e.y)&&(e.lv||0)===(p.lv||0)&&!(e.airDrop&&e.airDrop.stage==='plane'))list.push({e,i});}
   const active=new Set(list.map(x=>x.e));
   for(const [e,a] of s.actors)if(!active.has(e)){s.scene.remove(a.root);a.mixer.stopAllAction();s.actors.delete(e);}
   for(const {e,i} of list){
    const a=s.actors.get(e)||create(e,i),dx=e.x-a.x,dz=e.y-a.z,dist=Math.hypot(dx,dz),v=dt>0?dist/dt:0;
    a.speed+=(v-a.speed)*Math.min(1,dt*8);a.x=e.x;a.z=e.y;
    action(a,a.speed>13?(e.sprint||a.speed>105?'run':'walk'):'idle');
    a.mixer.update(Math.min(.05,Math.max(0,dt)));
    const ground=(heightAt?heightAt(e.x,e.y):0)+(zOf?zOf(e):0)+(e.airDrop?(e.airDrop.altitude||0):0);
    a.root.position.set(e.x,ground-a.model.minY*a.model.scale,e.y);
    // Les modèles de la collection sont orientés vers -Z ; on aligne leur avant sur la direction de déplacement.
    a.root.rotation.order='YXZ';
    a.root.rotation.y=Math.PI/2-(e.a||0);
   }
   s.renderer.resetState();s.renderer.render(s.scene,s.camera);
  }catch(err){console.error('[RIVERS] GLB rendu en échec, retour aux modèles intégrés',err);s.failed=true;s.ready=false;for(const a of s.actors.values())s.scene.remove(a.root);s.actors.clear();
   if(s.renderer){s.renderer.dispose();s.renderer=null;}}
 };
 boot().catch(err=>{console.warn('[RIVERS] GLB indisponibles, modèles de secours conservés',err);s.failed=true;s.ready=false;});
})();