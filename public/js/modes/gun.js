/* WASTELAND — configuration isolée du mode: gun */
(function (root) {
  'use strict';
  var rules = root.WASTELAND_MODE_RULES || (root.WASTELAND_MODE_RULES = {});
  var intros = root.WASTELAND_MODE_INTROS || (root.WASTELAND_MODE_INTROS = {});
  rules["gun"] = { n: 'Gun Game', ent: 11, zs: .72, noZone: true, desc: 'Chaque élimination débloque automatiquement la prochaine arme. Premier à terminer la série : victoire.' };
  intros["gun"] = { kicker:'ARSENAL BASTION 9 · ÉPREUVE PROGRESSIVE', title:'GUN<br>GAME', sub:'ÉQUIPEMENT ÉVOLUTIF · PROGRESSION À CHAQUE POINT', footer:'TERMINE LA SÉRIE EN PREMIER', mission:'Tous les participants commencent avec le même principe de progression d’armes.', orders:'Chaque élimination fait avancer automatiquement vers l’arme suivante.', win:'Termine la série d’armes avant les autres joueurs.', color:'#e4b45c', tone:155 };
})(window);
