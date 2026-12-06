/* WASTELAND — configuration isolée du mode: domination */
(function (root) {
  'use strict';
  var rules = root.WASTELAND_MODE_RULES || (root.WASTELAND_MODE_RULES = {});
  var intros = root.WASTELAND_MODE_INTROS || (root.WASTELAND_MODE_INTROS = {});
  intros["domination"] = { kicker:'OPÉRATION DE CONTRÔLE · TROIS SECTEURS', title:'DOMINATION', sub:'CAPTURE LES ZONES ET MAINTIENS LE CONTRÔLE', footer:'CONTRÔLE LE TERRAIN POUR MARQUER', mission:'Trois secteurs stratégiques sont répartis sur la carte.', orders:'Entre dans les zones pour les capturer. Reste sur place avec ton équipe et reprends les secteurs contestés.', win:'La première équipe à atteindre le score objectif gagne.', color:'#59c6e8', tone:185 };
})(window);
