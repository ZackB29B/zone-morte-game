/* WASTELAND — configuration isolée du mode: gun */
(function (root) {
  'use strict';
  var rules = root.WASTELAND_MODE_RULES || (root.WASTELAND_MODE_RULES = {});
  var intros = root.WASTELAND_MODE_INTROS || (root.WASTELAND_MODE_INTROS = {});
  rules["gun"] = { n: 'Gun Game', ent: 12, zs: .58, noZone: true, desc: '12 participants · réapparition automatique · 6 rangs d’armes. Premier au dernier rang : victoire.' };
  intros["gun"] = { kicker:'ARSENAL BASTION 9 · ÉPREUVE PROGRESSIVE', title:'GUN<br>GAME', sub:'ÉQUIPEMENT ÉVOLUTIF · PROGRESSION À CHAQUE POINT', footer:'TERMINE LA SÉRIE EN PREMIER', mission:'Tous les participants commencent avec le même principe de progression d’armes.', orders:'Tout le monde réapparaît après chaque élimination. Une élimination fait avancer d’un rang.', win:'Commence au M9, conserve uniquement l’arme du rang actuel et atteins le M24 avant les autres.', color:'#e4b45c', tone:155 };
})(window);
