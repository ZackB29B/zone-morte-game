/* WASTELAND — configuration isolée du mode: br */
(function (root) {
  'use strict';
  var rules = root.WASTELAND_MODE_RULES || (root.WASTELAND_MODE_RULES = {});
  var intros = root.WASTELAND_MODE_INTROS || (root.WASTELAND_MODE_INTROS = {});
  rules["br"] = { n: 'Battle royale', ent: 25, zs: 1,   desc: '25 combattants, grande zone qui se referme.' };
  intros["br"] = { kicker:'BASTION 9 · PROTOCOLE DE DÉPLOIEMENT', title:'BATTLE<br>ROYALE', sub:'ZONE DE COMBAT DÉTECTÉE · INSERTION IMMINENTE', footer:'PRÉPARE-TOI À SURVIVRE', mission:'Tu es déployé dans une zone hostile avec les autres combattants. Fouille les bâtiments et récupère ton équipement.', orders:'Choisis ton point d’atterrissage, équipe-toi et reste attentif à la zone qui se referme.', win:'Sois le dernier joueur ou la dernière équipe encore en jeu.', color:'#d4a537', tone:110 };
})(window);
