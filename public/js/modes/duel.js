/* WASTELAND — configuration isolée du mode: duel */
(function (root) {
  'use strict';
  var rules = root.WASTELAND_MODE_RULES || (root.WASTELAND_MODE_RULES = {});
  var intros = root.WASTELAND_MODE_INTROS || (root.WASTELAND_MODE_INTROS = {});
  rules["duel"] = { n: 'Duel', ent: 2, zs: .35, desc: 'Toi contre un seul ennemi, petite zone.' };
  intros["duel"] = { kicker:'PROTOCOLE D’ARÈNE · COMBAT SINGULIER', title:'DUEL<br>À MORT', sub:'UN ADVERSAIRE · UNE SEULE ISSUE', footer:'QUE LE MEILLEUR SURVIVE', mission:'Affronte un seul adversaire dans une arène fermée.', orders:'Observe ses déplacements, utilise le terrain et adapte ton équipement entre les manches.', win:'Remporte 3 manches avant ton adversaire.', color:'#ed665d', tone:85 };
})(window);
