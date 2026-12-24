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
 // Géométrie et matériau d'ombre partagés : pas d'allocation par apparition.
 const shadowGeometry=new THREE.CircleGeometry(10,12);
 const shadowMaterial=new THREE.MeshBasicMaterial({color:0x080c0e,transparent:true,opacity:.28,depthWrite:false});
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
  // Charger progressivement : un hébergeur lent ne bloque pas tous les soldats.
  // Les indices restent stables même si certaines ressources sont indisponibles.
  await Promise.all(urls.map(async (url,i)=>{
   try{
    const g=await loader.loadAsync(url);
    const b=new THREE.Box3().setFromObject(g.scene),v=b.getSize(new THREE.Vector3());
    if(!Number.isFinite(v.y)||v.y<=0)throw Error('Dimensions du modèle invalides');
    s.models[i]={root:g.scene,clips:g.animations||[],minY:b.min.y,scale:55/Math.max(.1,v.y),i};
    s.ready=true;
   }catch(err){console.warn('[RIVERS] modèle indisponible:',url,err);}
  }));
  if(!s.models.some(Boolean))throw Error('Aucun modèle soldat n’a pu être chargé');
  s.ready=true;console.info('[RIVERS] soldats 3D chargés',s.models.length);
 }
 // Armures cyberpunk légères : plaques, visière et circuits lumineux.
 // Le groupe est compensé par l'échelle du modèle pour utiliser des dimensions communes.
 function addCyberArmor(root, model, variant, agentId){
  const palettes=[
   {base:0x182b3d,edge:0x00d9ff,glow:0x00bfff,accent:0xff315f},
   {base:0x30213c,edge:0xff3fcf,glow:0xe82cff,accent:0x20e6ff},
   {base:0x30332b,edge:0xffa52f,glow:0xff6a00,accent:0xb8ff38},
   {base:0x202c32,edge:0x79ffdf,glow:0x25f5c5,accent:0xffd34d}
  ];
  const agentIds=['rook','viper','medic','bastion','spectre','muzzle','echo','anchor','flare','mender','cipher','drift','forge','medusa','volt','ranger','wraith','doc','titan','blitz','oracle','rivet','mako','suture','glitch','kestrel','onyx','bulwark','nova','atlas'];
  const profile=Math.max(0,agentIds.indexOf(String(agentId||'rook'))),p=palettes[profile%palettes.length],g=new THREE.Group();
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
  // Silhouette propre à l'agent : modules visibles aussi pendant les combats,
  // pas uniquement dans l'écran de sélection.
  const signature=new THREE.MeshStandardMaterial({color:p.accent,metalness:.62,roughness:.28,emissive:p.glow,emissiveIntensity:1.15});
  const secondary=new THREE.MeshStandardMaterial({color:[0x1b2b38,0x29302a,0x302438,0x34302a,0x23343a][profile%5],metalness:.48,roughness:.48});
  const style=profile%10;
  // Dix silhouettes d'équipement combinées aux trois palettes et aux 30 agents.
  if(style===0){plate(4.5,2.4,3.8,-9.6,42.8,.1,signature);plate(4.5,2.4,3.8,9.6,42.8,.1,secondary);plate(7,.8,2.2,0,49.5,0,signature);}
  else if(style===1){plate(6,7,3.8,0,34,-6.8,secondary);plate(4,.9,1,0,38,-8,signature);plate(2,4,2,-11,28,0,signature);}
  else if(style===2){plate(5,5,3,-10.8,28,0,signature);plate(5,5,3,10.8,28,0,secondary);plate(5,.9,1,0,48,1.8,signature);}
  else if(style===3){plate(7,9,4,0,35,-6.5,secondary);plate(3,5,1.5,-11,28,1.8,signature);plate(3,5,1.5,11,28,1.8,signature);}
  else if(style===4){plate(5,8,3,0,35,-7,signature);plate(2,2,2,0,49,0,signature);plate(3,4,2,-11,31,0,secondary);}
  else if(style===5){plate(2,8,2,-11,30,1.8,signature);plate(2,8,2,11,30,1.8,signature);plate(5,2,2,0,49,0,secondary);}
  else if(style===6){plate(4,4,3,-9.5,42,0,signature);plate(4,4,3,9.5,42,0,signature);plate(7,5,3,0,34,-6.5,secondary);}
  else if(style===7){plate(7,8,4,0,35,-7,signature);plate(4,2,2,0,49,0,secondary);plate(4,6,2,11,28,0,signature);}
  else if(style===8){plate(4,7,3,-11,29,0,signature);plate(4,7,3,11,29,0,secondary);plate(6,2,2,0,47,0,signature);}
  else{plate(6,8,4,0,35,-7,secondary);plate(2,7,2,-11,28,1.8,signature);plate(2,7,2,11,28,1.8,signature);}
  // Une marque lumineuse distincte sur le casque et un module d'avant-bras.
  plate(4.5,.8,2.4,0,49.8,1.4,signature);
  plate(1.1,4.2,2.4,(profile%2?10.8:-10.8),26,1.9,signature);
  root.add(g);
  return g;
 }
 function create(e,i){
  const ids=['rook','viper','medic','bastion','spectre','muzzle','echo','anchor','flare','mender','cipher','drift','forge','medusa','volt','ranger','wraith','doc','titan','blitz','oracle','rivet','mako','suture','glitch','kestrel','onyx','bulwark','nova','atlas'];
  const agentIndex=ids.indexOf(String(e.agentId||'').toLowerCase());
  const available=s.models.filter(Boolean), preferred=s.models[(agentIndex>=0?agentIndex:i)%urls.length];
  const m=preferred||available[(agentIndex>=0?agentIndex:i)%available.length],root=SkeletonUtils.clone(m.root);root.scale.setScalar(m.scale);
  root.traverse(n=>{if(n.isMesh){n.frustumCulled=true;n.castShadow=false;n.receiveShadow=false;/* Matériaux partagés entre les clones. */}});
  // Les plaques procédurales étaient fixes dans le repère du modèle, sans suivre les os.
  // Conserver les matériaux et l’équipement du GLB pour éviter les blocs flottants.

  const shadow=new THREE.Mesh(shadowGeometry,shadowMaterial);
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.12;root.add(shadow);s.scene.add(root);
  const mixer=new THREE.AnimationMixer(root),a={idle:null,walk:null,run:null};
  for(const [k,words] of Object.entries({idle:['idle','stand'],walk:['walk'],run:['run']})){const c=clip(m.clips,words);if(c)a[k]=mixer.clipAction(c);}
  // Certains GLB ne contiennent aucune animation : éviter une pose en T.
  // Aligner les bras sur les os enfants, dans le repère du parent.
  if(!a.idle&&!a.walk&&!a.run){
   root.updateMatrixWorld(true);
   const arms=[];
   root.traverse(n=>{
    if(!n.isBone||!/(upper.?arm|arm[._ ]?[lr]$|leftarm$|rightarm$)/i.test(n.name)||!n.parent)return;
    const child=n.children.find(c=>c.isBone&&/(fore.?arm|lower.?arm|elbow)/i.test(c.name))||n.children.find(c=>c.isBone);
    if(child)arms.push([n,child]);
   });
   for(const [bone,child] of arms){
    const from=new THREE.Vector3(),to=new THREE.Vector3(),q=new THREE.Quaternion();
    bone.getWorldPosition(from);child.getWorldPosition(to);to.sub(from).normalize();
    if(to.lengthSq()<.5)continue;
    const delta=new THREE.Quaternion().setFromUnitVectors(to,new THREE.Vector3(0,-1,0));
    bone.parent.getWorldQuaternion(q);
    bone.quaternion.premultiply(q.clone().invert().multiply(delta).multiply(q));
    bone.updateMatrixWorld(true);
   }
  }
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
   for(const [e,a] of s.actors)if(!active.has(e)){s.scene.remove(a.root);a.mixer.stopAllAction();a.mixer.uncacheRoot(a.root);s.actors.delete(e);}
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