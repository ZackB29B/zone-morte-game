/* WASTELAND — configuration isolée du mode: squad */
(function (root) {
  'use strict';
  var rules = root.WASTELAND_MODE_RULES || (root.WASTELAND_MODE_RULES = {});
  var intros = root.WASTELAND_MODE_INTROS || (root.WASTELAND_MODE_INTROS = {});
  rules["squad"] = { n: 'Escouade rapide', ent: 26, zs: 1, desc: 'Battle royale en 13 équipes de 2 joueurs · 26 combattants.' };
  intros["squad"] = { kicker:'BATTLE ROYALE · 13 DUOS', title:'ESCOUADE<br>RAPIDE', sub:'26 JOUEURS · 13 ÉQUIPES DE 2', footer:'TON DUO CONTRE LES 12 AUTRES', mission:'Déploie-toi avec un seul coéquipier dans une grande zone de combat. Treize duos s’affrontent jusqu’à ce qu’il n’en reste qu’un.', orders:'Reste avec ton partenaire, partage les ressources et couvre ses déplacements. Vous pouvez vous réanimer si l’un de vous est à terre.', win:'Sois le dernier duo encore en vie pour remporter la partie.', color:'#55c9e8', tone:175 };
})(window);
