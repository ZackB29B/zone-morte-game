/* WASTELAND — configuration isolée du mode: ctf */
(function (root) {
  'use strict';
  var rules = root.WASTELAND_MODE_RULES || (root.WASTELAND_MODE_RULES = {});
  var intros = root.WASTELAND_MODE_INTROS || (root.WASTELAND_MODE_INTROS = {});
  rules["ctf"] = { n:'Capture du drapeau', ent:16, zs:.85, noZone:true, teamMode:true, desc:'Deux équipes · vole le drapeau adverse et rapporte-le à ta base. 3 captures pour gagner.' };
  intros["ctf"] = { kicker:'OPÉRATION FRONTALIER · DEUX BASES', title:'CAPTURE DU<br>DRAPEAU', sub:'INFILTRE LA BASE ADVERSE ET RAMÈNE LE DRAPEAU', footer:'PROTÈGE TA BASE · RAMÈNE LEUR DRAPEAU', mission:'Deux bases opposées abritent chacune un drapeau.', orders:'Récupère le drapeau adverse et rapporte-le à ta base. Protège aussi ton propre drapeau.', win:'Marque le nombre de captures requis avant l’équipe adverse.', color:'#e5b34d', tone:145 };
})(window);
