/* WASTELAND — configuration isolée du mode: extraction */
(function (root) {
  'use strict';
  var rules = root.WASTELAND_MODE_RULES || (root.WASTELAND_MODE_RULES = {});
  var intros = root.WASTELAND_MODE_INTROS || (root.WASTELAND_MODE_INTROS = {});
  rules["extraction"] = { n:'Extraction de données', ent:16, zs:.85, noZone:true, teamMode:true, desc:'Récupère la mallette et tiens le point d’évacuation pendant 5 secondes.' };
  intros["extraction"] = { kicker:'PROTOCOLE D’ÉVACUATION · POINT DE RENDEZ-VOUS', title:'EXTRACTION', sub:'ZONE D’ÉVACUATION ACTIVE · RENDEZ-VOUS CONFIRMÉ', footer:'REJOINS LA ZONE ET TIENS LA POSITION', mission:'Un point d’évacuation est ouvert dans le secteur.', orders:'Rejoins la zone de rendez-vous, sécurise son périmètre et reste en position.', win:'Tiens le point jusqu’à la fin du compte à rebours.', color:'#75c7e9', tone:195 };
})(window);
