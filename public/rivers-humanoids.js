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
 function create(e,i){
  const m=s.models[i%s.models.length],root=SkeletonUtils.clone(m.root);root.scale.setScalar(m.scale);
  root.traverse(n=>{if(n.isMesh){n.frustumCulled=true;n.castShadow=false;n.receiveShadow=false;if(n.material)n.material=Array.isArray(n.material)?n.material.map(x=>x.clone()):n.material.clone();}});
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