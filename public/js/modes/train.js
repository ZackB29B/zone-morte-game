/* WASTELAND — configuration isolée du mode: train */
(function (root) {
  'use strict';
  var rules = root.WASTELAND_MODE_RULES || (root.WASTELAND_MODE_RULES = {});
  var intros = root.WASTELAND_MODE_INTROS || (root.WASTELAND_MODE_INTROS = {});
  rules["train"] = { n: 'Entraînement', ent: 6, zs: 1, noZone: true, desc: '6 bots, sans zone, pour apprendre la carte.' };
  intros["train"] = { kicker:'SIMULATEUR BASTION 9 · MODE INSTRUCTION', title:'ZONE<br>D’ENTRAÎNEMENT', sub:'SIMULATION ACTIVE · PARCOURS DE FORMATION', footer:'ENTRAÎNE-TOI ET MAÎTRISE LA CARTE', mission:'Un secteur d’exercice est ouvert pour découvrir les commandes et les environnements.', orders:'Teste les déplacements, explore les bâtiments, récupère de l’équipement et entraîne-toi contre les bots.', win:'Aucun classement : prends le temps de maîtriser les mécaniques.', color:'#72d59a', tone:220 };
})(window);
