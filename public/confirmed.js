/* WASTELAND — configuration isolée du mode: confirmed */
(function (root) {
  'use strict';
  var rules = root.WASTELAND_MODE_RULES || (root.WASTELAND_MODE_RULES = {});
  var intros = root.WASTELAND_MODE_INTROS || (root.WASTELAND_MODE_INTROS = {});
  rules["confirmed"] = { n: 'Élimination confirmée', ent: 12, zs: .72, noZone: true, desc: '12 participants · réapparition automatique · premier à 6 plaques : victoire.' };
  intros["confirmed"] = { kicker:'PROTOCOLE DE RÉCUPÉRATION · SECTEUR CONTESTÉ', title:'ÉLIMINATION<br>CONFIRMÉE', sub:'MARQUEURS À RÉCUPÉRER · 6 VALIDATIONS POUR GAGNER', footer:'RÉCUPÈRE LES PLAQUES DE TON ÉQUIPE', mission:'Les combattants éliminés laissent des plaques à récupérer sur le terrain.', orders:'Récupère les plaques adverses et sécurise celles de ton équipe en empêchant l’adversaire de les prendre.', win:'La première équipe à valider 6 plaques remporte la partie.', color:'#f0c65b', tone:125 };
})(window);
