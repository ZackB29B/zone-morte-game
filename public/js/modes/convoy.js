/* WASTELAND — configuration isolée du mode: convoy */
(function (root) {
  'use strict';
  var rules = root.WASTELAND_MODE_RULES || (root.WASTELAND_MODE_RULES = {});
  var intros = root.WASTELAND_MODE_INTROS || (root.WASTELAND_MODE_INTROS = {});
  rules["convoy"] = { n:'Escorte de convoi', ent:16, zs:.85, noZone:true, teamMode:true, desc:'Équipe bleue : escorte le véhicule. Équipe rouge : bloque sa progression.' };
  intros["convoy"] = { kicker:'OPÉRATION MOBILE · ESCORTE', title:'CONVOI', sub:'VÉHICULE EN TRANSIT · ITINÉRAIRE À SÉCURISER', footer:'ESCORTE LE CONVOI JUSQU’À DESTINATION', mission:'Un véhicule allié doit traverser le secteur. Tu rejoins directement son escorte au point de rassemblement.', orders:'Monte avec l’escorte, protège le véhicule et aide-le à progresser sur son itinéraire.', win:'Accompagne le convoi jusqu’à sa destination et empêche son arrêt.', color:'#d6a45c', tone:105 };
})(window);
