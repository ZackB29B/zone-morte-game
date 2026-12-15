/* WASTELAND — mode Gun Game en équipe */
(function (root) {
  'use strict';
  var rules = root.WASTELAND_MODE_RULES || (root.WASTELAND_MODE_RULES = {});
  var intros = root.WASTELAND_MODE_INTROS || (root.WASTELAND_MODE_INTROS = {});
  rules["team-gun"] = { n:'Gun Game en équipe', ent:12, zs:.68, noZone:true, teamMode:true, desc:'Deux équipes · progression individuelle de 10 armes · réapparition automatique. Le premier allié à finir la série fait gagner son équipe.' };
  intros["team-gun"] = { kicker:'ARSENAL BASTION 9 · OPÉRATION COLLECTIVE', title:'GUN GAME<br>EN ÉQUIPE', sub:'10 RANGS D’ARMES · BLEU CONTRE ROUGE', footer:'FAIS PROGRESSER TON ARSENAL POUR TON ÉQUIPE', mission:'Chaque combattant commence au premier rang avec la même arme. Les deux équipes progressent en parallèle.', orders:'Chaque élimination fait avancer ton propre arsenal d’un rang. La mort ne remet pas ta progression à zéro : tu réapparais avec l’arme de ton rang. Protège les alliés proches du dernier rang.', win:'Le premier combattant qui atteint le dixième rang offre la victoire à toute son équipe.', color:'#e4b45c', tone:155 };
})(window);
