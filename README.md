This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.


## Version 0.29.0 — Présentation allégée des analyses

- Suppression des colonnes de décompte « Lignes » / « Prest. » dans les tableaux annuels, pluriannuels, par dimension, rapports de crédits de reports et analyses avancées.
- Conservation des indicateurs financiers, des taux, des totaux et des compteurs utiles aux contrôles de qualité.
- Exports CSV harmonisés avec les tableaux affichés.

## Analyses avancées & pilotage stratégique

Le menu **Analyses avancées** ajoute six modules au tableau de bord :

- Performance budgétaire : évolution annuelle des CP, engagements et ordonnancements, taux et reste à ordonnancer.
- Risques & anomalies : engagements sans ordonnancement, faible exécution et écarts à examiner.
- Prestataires : classement, concentration des engagements et export CSV.
- Ancienneté : ancienneté calculée à partir de l'année de démarrage et du dernier exercice de situation.
- Allocation des ressources : ventilation par programme, projet, entité, nature ou rubrique.
- Aide à la décision : alertes et actions de suivi proposées à partir des données disponibles.

Les analyses peuvent être filtrées par exercice ou sur l'ensemble de la période. Les exports sont disponibles au format CSV. En mode pluriannuel, les montants additionnent les situations annuelles et une même référence peut donc réapparaître sur plusieurs exercices.

Le classeur source est conservé dans `data-source/`. Pour régénérer les données initiales après remplacement du classeur :

```bash
npx tsx scripts/extract.ts "data-source/Situation_execution_consolidee_2020_2026_FINALE.xlsx"
```

**Contrôle de qualité des données :** dans le fichier actuellement fourni, les colonnes Paiements et Ordonnancements sont identiques sur les lignes importées. L'application signale ce point et n'interprète pas cet écart comme un reste à payer fiable.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.


## Version V4 — Analyse annuelle
- Déplacement du tableau détaillé des engagements dans un nouvel onglet annuel « Par prestation », placé après « Par entité ».
- Suppression du tableau détaillé en bas de la page annuelle.
- Déplacement des filtres au-dessus des analyses annuelles pour qu'ils s'appliquent à tous les onglets.
- Ajout des parts (%) par type de CP et de CE, ainsi que des taux ENG, ORD et PAY par catégorie de CP lorsque les données existent.


## Version V5 — Totaux dans chaque analyse
- Ajout d'une ligne « Total général » dans les tableaux par programme, projet, rubrique et entité.
- Les taux du total général sont recalculés sur les montants cumulés (taux pondérés), et la part CP totalise 100 %.
- Ajout d'un pied de tableau totalisant les montants financiers de toutes les prestations, sur toutes les lignes filtrées et non seulement sur la page affichée.
- Les tableaux des crédits affichent désormais leurs totaux CP et CE en pied de tableau, avec les parts et taux globaux correspondants.


## Version V6 — Classement des prestations par catégorie de projet
- Le tableau « Par prestation » est trié par défaut selon l'ordre demandé : PEI, Réhabilitation, PNEEI, Aménagement foncier, Service de l'eau, Soutien au développement agricole, Actions d'appui, Amélioration des parcours.
- À l'intérieur de chaque catégorie, les prestations sont classées par désignation, puis par numéro d'engagement.
- Le tableau « Par projet » reprend le même ordre de classement.
- Le libellé source « Améliorarion des parcours » est affiché sous la forme « Amélioration des parcours » pour corriger la coquille, sans modifier les données financières.
- La catégorie « Agriculture solidaire », présente dans le classeur source mais absente de la liste demandée, est conservée après les catégories demandées afin de ne perdre aucune prestation.


## Version V7 — Pourcentages calculés sur l'exécution réelle
- Correction des pourcentages Reports : ordonnancé Reports / CP Reports.
- Correction des pourcentages Nouveaux : ordonnancé Nouveaux / CP Nouveaux.
- Correction du pourcentage CE : crédits engagés / crédits d'engagement (CE) ouverts.
- Les mêmes formules sont appliquées à chaque groupe (programme, projet, rubrique, entité), à chaque prestation et aux lignes TOTAL GÉNÉRAL.
- Le pied de tableau « Total général » est désormais visible dans tous les tableaux de détail, y compris lorsque les colonnes détaillées sont repliées.
- Dans l'analyse des crédits, ajout de l'engagé CE et du taux CE au tableau des crédits d'engagement.
- Les pourcentages globaux sont recalculés à partir des montants cumulés, et non par moyenne des taux individuels.


## Version V8 — Ventilation complète des CP
- Ajout dans toutes les analyses par programme, projet, rubrique et entité des montants Reports, Consolidés, Nouveaux, CP et Total CP.
- Le champ source « CP » correspond à Consolidés + Nouveaux ; le champ « Total CP » correspond à Reports + CP. Ces égalités ont été vérifiées sur les 1 400 lignes des exercices 2020 à 2025.
- Les taux Reports sont calculés par Ordonnancé Reports / Montant Reports.
- Les taux Nouveaux sont calculés par Ordonnancé Nouveaux / Montant Nouveaux.
- Le taux CE reste calculé par Crédits engagés / Total CE.
- Les colonnes Consolidés et CP sont visibles par défaut dans le tableau « Par prestation ».
- Ajout d'une ligne « CP (Consolidés + Nouveaux) » dans le tableau de composition des crédits de paiement.
- Les totaux généraux reprennent les cinq montants et recalculent les taux sur les montants cumulés.


## Version V9 — Classement financier unifié et taux des totaux
- Réorganisation de toutes les analyses agrégées (programme, projet, rubrique, entité) selon l'ordre : Reports, Consolidés, Nouveaux, CP, Total CP, CE CONS, CE NOUV, TOTAL CE, puis les trois blocs d'exécution Reports, Nouveaux et Total.
- Chaque bloc d'exécution comprend ENGAG., TAUX ENG, ORDON. et TAUX ORD.
- Les taux sont calculés sur leur base respective : ENG Reports / CP Reports, ORD Reports / CP Reports, ENG Nouveaux / CP Nouveaux, ORD Nouveaux / CP Nouveaux, ENG Total / Total CP et ORD Total / Total CP.
- Le tableau « Par prestation » reprend le même ordre, avec des en-têtes groupés CP, CE, Exécution Reports, Exécution Nouveaux et Exécution Total.
- L'analyse « Types de crédits » comprend également une synthèse globale selon le même classement.
- Les lignes TOTAL GÉNÉRAL recalculent tous les taux à partir des montants cumulés (ratios pondérés), et non par moyenne ou addition des pourcentages.
- Les colonnes complémentaires (paiements, N+1, source et bénéficiaires) restent accessibles dans le détail du tableau des prestations.


## Correctif V10 — Dénominateur des taux d'exécution Nouveaux
- Taux ENG Nouveaux = Engagements Nouveaux / CP × 100.
- Taux ORD Nouveaux = Ordonnancements Nouveaux / CP × 100.
- Le dénominateur CP correspond au champ CP (crédits courants : consolidés + nouveaux), et non au seul montant Nouveaux.
- Correctif appliqué aux lignes, aux regroupements, aux synthèses et aux totaux généraux.


## Correctif V11 — Affichage intégral des désignations
- Suppression de la coupure automatique des désignations après 72 caractères.
- La colonne « Désignation » est élargie et le texte complet est affiché sur plusieurs lignes.
- Les colonnes « Intitulé rubrique », « Projets » et « Prestataire » peuvent également revenir à la ligne.
- Suppression de la troncature CSS sur ces colonnes descriptives ; le texte complet reste disponible directement dans le tableau.


## Version V12 — Tableaux en affichage continu, sans barres internes
- Suppression des défilements horizontaux et verticaux internes dans les tableaux de l'application.
- Suppression de la pagination du tableau détaillé : toutes les lignes filtrées sont présentées dans un seul tableau continu.
- Les tableaux sont ajustés à la largeur disponible avec une mise en page fixe et des en-têtes/colonnes qui reviennent à la ligne.
- Les montants du tableau détaillé sont affichés en format compact pour faciliter la lecture ; le montant exact reste visible au survol.
- Le contenu principal utilise désormais le défilement normal de la page, sans conteneur principal à hauteur fixe.
- La barre latérale reste fixe pendant le défilement de la page.
- Les analyses annuelles, les vues par dimension, les rapports, la synthèse et les analyses avancées utilisent le même principe d'affichage ajusté.


## Version V13 — Analyse annuelle par année de démarrage
- Ajout de l'onglet « Par année de démarrage » immédiatement à côté de « Par prestation » dans l'analyse harmonisée de chaque exercice.
- L'analyse est recalculée sur les prestations de l'exercice sélectionné (2020, 2021, 2022, 2023, 2024 ou 2025).
- Regroupement selon le champ « Année de démarrage » de chaque prestation.
- Présentation chronologique des années de démarrage ; les valeurs non renseignées apparaissent à la fin.
- Graphique et tableau financier reprennent les mêmes colonnes, taux, totaux et règles de calcul que les autres analyses annuelles.


## Version V14 — Vue « Par prestation » repensée
- Remplacement de l'affichage initial à très nombreuses colonnes par un registre synthétique lisible.
- Présentation par prestation : projet/programme, désignation, numéro d'engagement, année de démarrage, prestataire, nature et entité.
- Affichage direct des principaux indicateurs financiers : total CP, total CE, engagement total avec taux, ordonnancement total avec taux.
- Les totaux généraux sont conservés en pied de tableau.
- Un clic sur une ligne ouvre la fiche détaillée de la prestation.
- Le bouton « Afficher toutes les colonnes » permet toujours de retrouver le tableau financier exhaustif ; « Revenir à la vue synthétique » restaure la présentation lisible.
- Les autres analyses, notamment les analyses par année de démarrage, restent inchangées.


## Version V15 — Analyses annuelles séparées des reports et des nouveaux
- Ajout de deux onglets distincts dans chaque exercice (2020 à 2025) : « Analyse des reports » et « Analyse des nouveaux ».
- Chaque analyse dispose de ses propres indicateurs de crédits, CE, engagements, ordonnancements, paiements, taux, graphique et tableau de synthèse.
- Ventilation indépendante par programme, projet, rubrique, entité et prestation.
- Totaux généraux recalculés à partir des montants agrégés ; parts de crédit calculées sur le total de l'origine analysée.
- Analyse des reports : CP reports, CP consolidés, CE consolidés, engagements/ordonnancements/paiements sur reports.
- Analyse des nouveaux : CP nouveaux, CP de référence (champ CP), CE nouveaux, engagements/ordonnancements/paiements sur nouveaux.
- Règle de calcul conservée à la demande de l'utilisateur : taux engagement nouveau = engagements nouveaux / CP ; taux ordonnancement nouveau = ordonnancements nouveaux / CP.
- Les analyses annuelles précédentes et la vue synthétique « Par prestation » sont conservées.


## Version V16 — Affichage de tous les tableaux en MDH
- Tous les montants affichés dans les tableaux sont désormais convertis en millions de dirhams (MDH), y compris les lignes de total et les tableaux détaillés.
- Les pourcentages restent affichés en % ; les nombres de prestations, les références et les années restent inchangés.
- Les unités MDH sont indiquées dans les titres, en-têtes ou légendes des tableaux.
- La précision de l'affichage s'adapte aux montants afin de conserver la lisibilité sans masquer les petits montants : deux décimales pour les montants importants et davantage de décimales pour les montants plus faibles.
- Les fiches détaillées et les info-bulles des graphiques conservent leur affichage précédent en DH ; les cellules et totaux des tableaux sont en MDH.
- Les analyses V15 (reports et nouveaux séparés par exercice) sont conservées.


## Version V17 — Tableau pluriannuel consolidé par dimension
- Les analyses pluriannuelles (programme, projet, rubrique, numéro d'engagement, prestataire, entité et nature) présentent désormais un tableau consolidé unique : une ligne par groupe et une colonne de synthèse par exercice.
- Chaque cellule annuelle détaille les CP, les engagements CP et leur taux, les ordonnancements CP et leur taux, les CE, les crédits engagés CE sur N+1 et ultérieurs et leur taux, ainsi que l'ordonnancement CE lorsqu'il est disponible.
- Le total général est recalculé séparément pour chaque exercice ; les taux sont recalculés à partir des montants cumulés et non par moyenne des taux.
- Les montants des tableaux et de l'export CSV sont exprimés en MDH.
- Le classeur source ne fournit pas de montant d'ordonnancement CE distinct : l'indicateur est signalé par un tiret, sans reconstitution.
- Les analyses annuelles, les graphiques, les filtres, le tri, la recherche et le détail des prestations sont conservés.


## Version V18 — Correction des analyses pluriannuelles
- Suppression de l'indicateur « ORD CE » dans les tableaux pluriannuels et dans leur export CSV.
- Les crédits d'engagement (CE) destinés aux exercices ultérieurs (N+1 et suivants) sont suivis uniquement en crédits ouverts, crédits engagés et taux d'engagement.
- Les indicateurs CP conservent les montants engagés, ordonnancés et leurs taux respectifs.
- Correction de l'erreur d'exécution « TauxBadge is not defined » dans l'analyse pluriannuelle.


## Version V19 — Taux détaillés pour chaque exercice dans les analyses pluriannuelles
- Pour chaque dimension (programme, projet, rubrique, entité, prestataire, nature et autres dimensions), chaque colonne annuelle affiche désormais les indicateurs de l'exercice.
- CP en MDH.
- Engagement CP en MDH et taux d'engagement calculé sur le CP du même exercice.
- Ordonnancement CP en MDH et taux d'ordonnancement calculé sur le CP du même exercice.
- Paiement CP en MDH et taux de paiement calculé sur le CP du même exercice.
- CE en MDH, crédits CE engagés en MDH et taux CE engagé calculé sur les crédits CE ouverts.
- La ligne TOTAL recalcule les taux à partir des montants totalisés de chaque exercice, sans moyenne des pourcentages.
- L'export CSV reprend les mêmes indicateurs et taux annuels.
- Aucun indicateur d'ordonnancement CE n'est affiché.


## Version V20 — Correction du graphique des analyses pluriannuelles
- Correction de l'erreur d'exécution `axisFmtM is not defined` dans le graphique de la page d'analyse par dimension.
- Ajout du formateur des graduations de l'axe en milliers (k) et millions (M).
- Conservation des taux annuels V19 (ENG CP, ORD CP, PAY CP et ENG CE) dans les tableaux de toutes les dimensions.
- Le composant `TauxBadge` reste défini dans `DimensionView.tsx`.


## Version V21 — Allègement des analyses pluriannuelles
- Suppression du tableau inférieur « Détail des engagements » qui listait toutes les lignes d'engagement du groupe sélectionné dans les analyses pluriannuelles par dimension.
- Conservation du tableau croisé pluriannuel, des montants et taux annuels, de la ligne TOTAL et des indicateurs synthétiques du groupe sélectionné.
- Les tableaux détaillés des analyses annuelles et les autres modules ne sont pas modifiés.


## Version V22 — Tableaux pluriannuels compacts
- Réorganisation des cellules annuelles : CP, ENG, ORD, PAY et CE/E-CE en lignes courtes.
- Conservation de tous les montants et taux annuels ; aucune donnée financière n'est supprimée.
- Suppression de la répétition de l'unité MDH dans chaque cellule ; l'unité est rappelée dans l'en-tête du tableau.
- Abréviations expliquées dans la légende du tableau et libellés complets disponibles dans les infobulles.
- Réduction de la largeur des colonnes annuelles de 220 px à 155 px afin de limiter le défilement horizontal.
- Mise en page partagée par toutes les analyses pluriannuelles par dimension.


## Version V23 — Libellés des indicateurs affichés une seule fois à gauche
- Ajout d'une colonne « Indicateurs » à gauche des colonnes annuelles.
- Les libellés CP, ENG, ORD, PAY et CE / E-CE ne sont plus répétés dans chaque en-tête annuel ni dans chaque cellule annuelle.
- Les valeurs et les taux restent alignés horizontalement avec leur libellé.
- La même présentation est appliquée aux lignes de données et à la ligne TOTAL.
- Tous les montants, taux, calculs et données sources sont conservés.


## Version V24 — Pourcentages sans décimales
- Tous les taux et parts sont affichés arrondis à l'entier le plus proche, sans chiffre après la virgule.
- Harmonisation de la fonction commune de formatage des pourcentages dans les analyses annuelles, pluriannuelles, les synthèses, les rapports et les tableaux de détail.
- Mise à jour des pourcentages dans les infobulles des graphiques et les exports CSV.
- La précision des montants financiers n'est pas modifiée.


## Version V25 — Analyse dédiée aux crédits de reports
- L'onglet « Analyse des crédits de reports » ne présente plus que les CP reportés, les engagements sur reports et les ordonnancements sur reports.
- Affichage des taux d'engagement et d'ordonnancement calculés sur les CP reportés.
- Simplification des indicateurs cumulés, du graphique, du tableau annuel et des ventilations par programme, projet, rubrique, entité et prestataire.
- Suppression de cette analyse des crédits consolidés, crédits nouveaux, paiements et autres indicateurs non liés aux reports.
- Les autres modules de l'application sont conservés.


## Version V26 — Menu latéral en quatre rubriques dépliables
- Réorganisation du menu latéral en quatre sections : Analyse par année, Analyses pluriannuelles, Analyses avancées et Rapports.
- Chaque rubrique peut être ouverte ou refermée ; une seule rubrique est développée à la fois pour garder le menu lisible.
- L'ouverture automatique suit l'analyse actuellement sélectionnée.
- Les analyses avancées (performance, risques, prestataires, ancienneté, allocation et aide à la décision) sont accessibles directement depuis le menu latéral.
- La rubrique Rapports regroupe la synthèse 2020–2026 et l'analyse dédiée aux crédits de reports.
- Le choix d'une sous-analyse avancée est synchronisé entre le menu latéral et les onglets internes.


## Version V27 — Centre de rapports ORMVAG (PDF et Excel)
- Ajout d'un centre de rapports accessible depuis la rubrique latérale « Rapports ».
- Rapports disponibles : annuel d'exécution, pluriannuel, structure des crédits, par prestation, par entité, engagements par année de démarrage, contrôle et points de vigilance, synthèse pluriannuelle et analyse des crédits de reports.
- Chaque rapport dispose d'une prévisualisation, d'un filtre par exercice lorsque pertinent, d'une impression A4 paysage permettant l'enregistrement en PDF et d'un export Excel multi-feuilles.
- Les classeurs Excel comportent une feuille de synthèse et une feuille par tableau, avec montants numériques en MDH et taux en pourcentage sans décimales.
- Les rapports par prestation respectent le classement PEI, Réhabilitation, PNEEI, Aménagement foncier, Service de l'eau, Soutien au développement agricole, Actions d'appui, Amélioration des parcours et catégories complémentaires présentes dans les données.
- Les rapports annuels et pluriannuels recalculent les taux à partir des montants totalisés. Les taux des nouveaux crédits utilisent le CP de référence (champ CP), selon la règle définie dans l'application.
- Le rapport de contrôle distingue les points à vérifier des reliquats engagés non ordonnancés ; ces reliquats sont présentés comme un suivi et non comme une anomalie automatique.
- L'analyse des crédits de reports conserve exclusivement les CP reports, engagements reports, ordonnancements reports et leurs taux.

## Version V28 — Observatoire stratégique des investissements
- Conservation intégrale du centre de rapports V27 et de ses neuf rapports PDF/Excel.
- Ajout d'un « Observatoire stratégique » dans la rubrique « Analyses pluriannuelles », avec 15 axes : trajectoire financière, comparaison par programme, comparaison par entité, structure CP/CE et sources, crédits non engagés, suivi CE, projets/prestations, performance physique-financière, territoire, programmation pluriannuelle, réaménagements, prestataires/marchés, risques/alertes, scénarios et qualité des données.
- Ajout de filtres partagés par exercice, programme et entité, ainsi que d'exports CSV par analyse.
- Le parseur reconnaît désormais, lorsqu'elles existent dans un classeur enrichi, des colonnes facultatives relatives aux cibles/réalisations physiques, unités, provinces, communes, secteurs, stations, superficies, bénéficiaires, coûts, versions budgétaires et réaménagements.
- Les analyses calculables exploitent les champs du classeur 2020–2026 ; les analyses physiques, territoriales et de réaménagements affichent explicitement les données requises lorsqu'elles ne sont pas présentes. Aucun indicateur manquant n'est estimé artificiellement.
- Les crédits non engagés sont présentés comme une estimation de suivi `max(CP total - engagements totaux, 0)` sur la dernière situation disponible. Les engagements supérieurs aux CP sont isolés pour vérification, sans conclusion automatique d'irrégularité.
- Les scénarios de prévision sont des simulations paramétrables appliquant une variation de CP et les taux d'exécution du dernier exercice ; ils ne constituent pas une prévision budgétaire validée.
- Les cumuls pluriannuels additionnent les situations annuelles et peuvent contenir une même référence sur plusieurs exercices. Les rapports existants n'ont pas été supprimés ni réécrits.


## Version V32 — Engagements annuels par prestation
- Dans l'analyse « Engagement initial & futur par prestation », ajout pour chaque exercice des engagements CP sur reports, engagements CP nouveaux, total CP et engagements CE.
- Les ordonnancements annuels par exercice restent visibles à côté des engagements annuels.
- La ligne TOTAL calcule les sommes annuelles de chaque composante sur les prestations filtrées.
- L'export CSV reprend la même ventilation annuelle.
- Les détails annuels dépliables et les règles de calcul de l'engagement initial/futur sont conservés.
