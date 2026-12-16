/* WASTELAND — configuration isolée du mode: data */
(function (root) {
  'use strict';
  var rules = root.WASTELAND_MODE_RULES || (root.WASTELAND_MODE_RULES = {});
  var intros = root.WASTELAND_MODE_INTROS || (root.WASTELAND_MODE_INTROS = {});
  rules["data"] = { n:'Récupération de données', ent:16, zs:.85, noZone:true, teamMode:true, desc:'Récupère 3 modules de données puis rapporte-les à ta base avant l’équipe adverse.' };
  intros["data"] = { kicker:'OPÉRATION CYBER · EXTRACTION DE DONNÉES', title:'RÉCUPÉRATION<br>DE DONNÉES', sub:'TERMINAL LOCALISÉ · RÉCUPÉRATION PRIORITAIRE', footer:'SÉCURISE LE TERMINAL ET LES DONNÉES', mission:'Un terminal contenant des données prioritaires a été localisé dans le secteur.', orders:'Rejoins le terminal, sécurise la zone et maintiens la position pendant la récupération.', win:'Complète la récupération des données avant l’équipe adverse.', color:'#65d5bd', tone:205 };
})(window);
