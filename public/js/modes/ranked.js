/* WASTELAND — configuration isolée du mode: ranked */
(function (root) {
  'use strict';
  var rules = root.WASTELAND_MODE_RULES || (root.WASTELAND_MODE_RULES = {});
  var intros = root.WASTELAND_MODE_INTROS || (root.WASTELAND_MODE_INTROS = {});
  rules["ranked"] = { n: 'Classé', ent: 16, zs: 1, desc: 'Parties compétitives : +25 points en victoire, −15 en défaite. Compte requis.' };
  intros["ranked"] = { kicker:'LIGUE COMPÉTITIVE · MATCH HOMOLOGUÉ', title:'MODE<br>CLASSÉ', sub:'RANG EN JEU · CHAQUE POINT COMPTE', footer:'PROUVE TA VALEUR SUR LE TERRAIN', mission:'Participe à une opération compétitive où le résultat influence ton classement.', orders:'Joue avec méthode, coordonne-toi avec ton équipe et évite les prises de risque inutiles.', win:'Termine la partie en victoire pour gagner des points de rang.', color:'#c58cff', tone:130 };
})(window);
