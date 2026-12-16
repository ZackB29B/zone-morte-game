/* WASTELAND — mode Match à mort en équipe */
(function (root) {
  'use strict';
  var rules = root.WASTELAND_MODE_RULES || (root.WASTELAND_MODE_RULES = {});
  var intros = root.WASTELAND_MODE_INTROS || (root.WASTELAND_MODE_INTROS = {});
  rules["team-deathmatch"] = { n:'Match à mort en équipe', ent:12, zs:.72, noZone:true, teamMode:true, desc:'Deux équipes équilibrées · réapparition illimitée · 1 point par élimination. Première équipe à 50.' };
  intros["team-deathmatch"] = { kicker:'OPÉRATION FRONT COMMUN · DEUX UNITÉS', title:'MATCH À MORT<br>EN ÉQUIPE', sub:'BLEU CONTRE ROUGE · PREMIÈRE ÉQUIPE À 50', footer:'COUVRE TES ALLIÉS · FAIS MONTER LE SCORE', mission:'Deux unités rivales s’affrontent sans zone de restriction. Chaque élimination rapporte un point à toute ton équipe.', orders:'Identifie les brassards bleus comme tes alliés et concentre tes tirs sur l’unité rouge. Après chaque élimination, tu reviens automatiquement au combat.', win:'La première équipe à totaliser 50 éliminations remporte l’opération.', color:'#55bde8', tone:190 };
})(window);
