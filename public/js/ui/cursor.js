/* Zone Morte — gestion centralisée du curseur souris et du pointer lock. */
(function(root){
  'use strict';
  function set(stage, value){
    if(stage && stage.style) stage.style.cursor = value || 'default';
  }
  function release(stage){
    try { if(document.pointerLockElement) document.exitPointerLock(); } catch(_){}
    set(stage, 'default');
  }
  function capture(stage){
    if(!stage || !stage.requestPointerLock) return false;
    try {
      const result = stage.requestPointerLock();
      if(result && typeof result.catch === 'function') result.catch(()=>{});
      return true;
    } catch(_) { return false; }
  }
  root.ZMCursor = { set, release, capture, isLocked(stage){ return !!stage && document.pointerLockElement === stage; } };
})(window);
