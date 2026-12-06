/* WASTELAND — configuration isolée du mode: zombie */
(function (root) {
  'use strict';
  var rules = root.WASTELAND_MODE_RULES || (root.WASTELAND_MODE_RULES = {});
  var intros = root.WASTELAND_MODE_INTROS || (root.WASTELAND_MODE_INTROS = {});
  rules["zombie"] = { n: 'Survie zombie', ent: 7, zs: .62, noZone: true, desc: 'Survis aux vagues de morts-vivants. Les vagues deviennent plus difficiles.' };
  intros["zombie"] = { kicker:'ALERTE BIOLOGIQUE · SECTEUR CONTAMINÉ', title:'SURVIE<br>ZOMBIE', sub:'SIGNATURES HOSTILES DÉTECTÉES · VAGUE IMMINENTE', footer:'TIENS JUSQU’À LA DERNIÈRE VAGUE', mission:'Le secteur est envahi par des vagues successives de zombies.', orders:'Reste mobile, surveille les accès et récupère des ressources entre les vagues.', win:'Survis au plus grand nombre de vagues possible.', color:'#a6d65b', tone:65 };
})(window);
