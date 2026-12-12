# ORMVAG — Bilan d'exécution budgétaire 2020–2025

Application de pilotage et d'analyse de l'exécution du budget d'investissement, destinée à la Direction de l'ORMVAG.

## Version de référence

**V32 — Engagements annuels par prestation**

La version V32 comprend notamment :
- les analyses annuelles par exercice (2020 à 2025) ;
- les analyses pluriannuelles consolidées par dimension ;
- les analyses avancées et le centre de rapports ;
- l'analyse « Engagement initial & futur par prestation » ;
- pour chaque prestation et chaque exercice : engagements CP sur reports, engagements CP nouveaux, total CP et engagements CE ;
- les ordonnancements annuels présentés à côté des engagements ;
- les totaux annuels et l'export CSV reprenant la même ventilation.

Les montants des tableaux sont présentés en MDH et les taux sont arrondis sans décimales, conformément aux règles de présentation retenues dans le projet.

## Technologies

- Next.js 16
- React 19
- TypeScript
- Recharts
- xlsx

## Structure du projet

L'archive V32 de référence contient le projet dans le dossier `bilan-app/`. Pour le déploiement Vercel, définir **Root Directory = `bilan-app`** après l'ajout des fichiers de l'application.

## Installation et lancement

Depuis le dossier `bilan-app` :

```bash
npm ci
npm run dev
```

Pour vérifier la compilation :

```bash
npm run build
```

## Déploiement Vercel

1. Importer ce dépôt GitHub dans Vercel.
2. Définir le dossier racine du projet sur `bilan-app`.
3. Laisser le framework sur Next.js.
4. Utiliser `npm run build` comme commande de build.
5. Déployer.

## Données sources

Le classeur source est conservé dans `bilan-app/data-source/`. Les données initiales de l'application sont générées dans `bilan-app/public/data/initial-data.json`.

Pour régénérer les données après remplacement du classeur :

```bash
npx tsx scripts/extract.ts "data-source/Situation_execution_marches_2020_2025_FINAL.xlsx"
```

## État du dépôt

Le dépôt a été créé en privé. Ce premier commit initialise la documentation ; les fichiers applicatifs de l'archive V32 restent à importer dans `bilan-app/` avant le déploiement.
