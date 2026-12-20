// RIVERS — personnages humanoïdes GLB riggés.
// Modèles MIT de la collection Rigged Professions (CodeLove).
// Le rendu partage le canvas et le depth buffer du moteur WebGL existant.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/utils/SkeletonUtils.js';

(() => {
  const MODEL_URLS = [
    'https://models.codelove.in/models/military-male-02.glb',
    'https://models.codelove.in/models/military-male-05.glb',
    'https://models.codelove.in/models/military-male-06.glb'
  ];
  const state = { ready:false, renderer:null, scene:null, camera:null, models:[], actors:new Map(), failed:false, lastFrame:0 };
  window.RIVERS_HUMANOIDS = state;

  function chooseClip(clips, names) {
    const wanted = clips.find(c => names.some(n => c.name.toLowerCase().includes(n)));
    return wanted || clips[0] || null;
  }

  async function boot() {
    const canvas = document.getElementById('c3');
    if (!canvas) throw new Error('Canvas WebGL #c3 introuvable');
    const gl = canvas.getContext('webgl', { alpha:true, antialias:false, depth:true }) || canvas.getContext('experimental-webgl');
    if (!gl) throw new Error('WebGL indisponible');

    state.renderer = new THREE.WebGLRenderer({ canvas, context:gl, alpha:true, antialias:false, powerPreference:'low-power' });
    state.renderer.autoClear = false;
    state.renderer.setPixelRatio(1);
    state.scene = new THREE.Scene();
    state.camera = new THREE.Camera();
    state.camera.matrixAutoUpdate = false;
    state.camera.matrixWorldAutoUpdate = false;

    state.scene.add(new THREE.HemisphereLight(0xdce7ed, 0x30352e, 1.15));
    const key = new THREE.DirectionalLight(0xffe6c6, 2.0);
    key.position.set(-180, 260, 120);
    state.scene.add(key);

    const loader = new GLTFLoader();
    const loaded = await Promise.all(MODEL_URLS.map(url => loader.loadAsync(url)));
    state.models = loaded.map((gltf, index) => {
      const root = gltf.scene;
      root.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(root);
      const size = bounds.getSize(new THREE.Vector3());
      const height = Math.max(0.1, size.y);
      const scale = 55 / height;
      const clips = gltf.animations || [];
      return { root, clips, scale, minY:bounds.min.y, index };
    });
    state.ready = true;
    console.info('[RIVERS] Modèles humanoïdes GLB chargés:', state.models.length);
  }

  function makeActor(entity, index) {
    const source = state.models[index % state.models.length];
    const root = SkeletonUtils.clone(source.root);
    root.scale.setScalar(source.scale);
    root.traverse(node => {
      if (!node.isMesh) return;
      node.frustumCulled = true;
      node.castShadow = false;
      node.receiveShadow = false;
      if (node.material) {
        node.material = Array.isArray(node.material) ? node.material.map(m => m.clone()) : node.material.clone();
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        for (const m of mats) {
          if (m.color) m.color.multiplyScalar([1, 0.96, 0.91, 1.04, 0.98][index % 5]);
          m.needsUpdate = true;
        }
      }
    });
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 12),
      new THREE.MeshBasicMaterial({ color:0x090d0d, transparent:true, opacity:0.27, depthWrite:false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    root.add(shadow);
    state.scene.add(root);
    const mixer = new THREE.AnimationMixer(root);
    const clips = source.clips;
    const idle = chooseClip(clips, ['idle','stand']);
    const walk = chooseClip(clips, ['walk']);
    const run = chooseClip(clips, ['run']);
    const actions = {
      idle: idle ? mixer.clipAction(idle) : null,
      walk: walk ? mixer.clipAction(walk) : null,
      run: run ? mixer.clipAction(run) : null
    };
    const first = actions.idle || actions.walk || actions.run;
    if (first) first.play();
    const actor = { root, mixer, actions, current:first, source, entity, lastX:entity.x, lastY:entity.y, speed:0, lastAnim:'idle' };
    state.actors.set(entity, actor);
    return actor;
  }

  function switchAction(actor, name) {
    const next = actor.actions[name] || actor.actions.idle || actor.actions.walk || actor.actions.run;
    if (!next || next === actor.current) return;
    next.reset().play();
    if (actor.current) actor.current.crossFadeTo(next, 0.18, false);
    actor.current = next;
    actor.lastAnim = name;
  }

  state.render = function(data) {
    try {
      const { ents, p, zOf, heightAt, inR, view, proj, pw, ph, dt } = data;
      if (!state.ready || !view || !proj) return;
      state.camera.matrixWorldInverse.fromArray(view);
      state.camera.matrixWorld.copy(state.camera.matrixWorldInverse).invert();
      state.camera.projectionMatrix.fromArray(proj);
      state.camera.projectionMatrixInverse.copy(state.camera.projectionMatrix).invert();

      const visible = [];
      for (let i=0;i<ents.length;i++) {
        const e=ents[i];
        if (!e || e===p || e.zombie || !e.alive || !inR(e.x,e.y) || (e.lv||0)!==(p.lv||0) || (e.airDrop && e.airDrop.stage==='plane')) continue;
        visible.push({ e, i });
      }
      const active = new Set(visible.map(v=>v.e));
      for (const [e,a] of state.actors) {
        if (!active.has(e)) {
          state.scene.remove(a.root);
          a.mixer.stopAllAction();
          a.root.traverse(n => {
            if (n.isMesh) {
              // Les géométries sont partagées entre clones : ne pas les libérer
              // tant que d'autres bots utilisent le même modèle source.
              const mats=Array.isArray(n.material)?n.material:[n.material];
              for(const m of mats) if(m) m.dispose();
            }
          });
          state.actors.delete(e);
        }
      }

      for (const {e,i} of visible) {
        const actor = state.actors.get(e) || makeActor(e, i);
        const dx=e.x-actor.lastX, dz=e.y-actor.lastY;
        const moved=Math.hypot(dx,dz);
        const speed=dt>0?moved/dt:0;
        actor.speed += (speed-actor.speed)*Math.min(1,dt*8);
        actor.lastX=e.x; actor.lastY=e.y;
        const isMoving=actor.speed>13;
        const isRunning=!!e.sprint || actor.speed>105;
        switchAction(actor, isMoving?(isRunning?'run':'walk'):'idle');
        actor.mixer.update(Math.min(0.05,Math.max(0,dt)));
        const ground=(heightAt?heightAt(e.x,e.y):0)+(zOf?zOf(e):0)+(e.airDrop?e.airDrop.altitude||0:0);
        actor.root.position.set(e.x, ground-actor.source.minY*actor.source.scale, e.y);
        actor.root.rotation.y=Math.PI/2-(e.a||0);
        actor.root.visible=true;
      }

      state.renderer.setViewport(0,0,pw,ph);
      state.renderer.setScissorTest(false);
      state.renderer.resetState();
      state.renderer.render(state.scene,state.camera);
    } catch (error) {
      console.error('[RIVERS] rendu humanoïde désactivé, retour au modèle de secours:',error);
      state.ready=false;
      state.failed=true;
      for(const actor of state.actors.values()) state.scene.remove(actor.root);
      state.actors.clear();
    }
  };

  boot().catch(error => {
    console.warn('[RIVERS] chargement GLB impossible, conservation des personnages actuels:',error);
    state.failed=true;
    state.ready=false;
  });
})();
