# Projet « Coach 2.0 » — contexte pour Claude Code

> Export d'une discussion avec Claude (8 décembre 2026), installé comme `CLAUDE.md` à la racine du projet.

## 1. Objectif

Application web perso (site + API) qui :

1. récupère automatiquement les séances de course enregistrées sur une montre **Garmin** ;
2. génère **chaque lundi matin** un compte rendu de la semaine passée grâce à l'**API Claude** (bilan, points forts, points à surveiller, programme de la semaine suivante) ;
3. affiche tout ça dans un tableau de bord au style **cyberpunk néon**.

Usage : personnel, un seul utilisateur (moi). Contexte sportif : préparation d'un premier semi-marathon (plan de 12 semaines).

## 2. Décisions prises

### Source des données : API personnelle Garmin (pas Strava)
- **Garmin Connect Personal API** (lancée en octobre 2026) : accès à ses propres données Garmin Connect via une clé générée soi-même.
  - Clé à créer sur Garmin Connect (version web) → paramètres du compte → page du jeton d'API personnel. Pas de demande ni de validation.
  - Données d'activité (JSON et .FIT) + données santé.
  - **Lecture seule** (pull-only) : impossible d'envoyer des séances ou des parcours vers la montre.
  - Réservée à un usage personnel, pas à une appli multi-utilisateurs.
- **Strava écarté** : depuis fin 2024, les conditions de l'API Strava interdisent d'utiliser les données dans des modèles d'IA, et les changements de 2026 visent explicitement les « prompts de coaching IA ».

### Hébergement retenu : Vercel Hobby (décidé le 8 décembre 2026)
- Déploiement du dépôt GitHub `Coach-2.0` sur Vercel (gratuit, usage perso non commercial).
- Cron du lundi via **Vercel Cron** (1 exécution/jour max, fenêtre d'1 h : suffisant).
- Base : **Supabase** (projet gratuit), accédée via **Drizzle ORM** + `postgres` → le code reste portable vers un PostgreSQL seul (Pi/VPS) si on change d'avis.

### Stack
- **Next.js** (App Router, TypeScript) : site + routes API. L'appli est à la racine du dépôt ; les maquettes sont dans `Design/maquettes/project/`.
- **Base de données** : Supabase (PostgreSQL) + Drizzle (`src/db/schema.ts`).
- **API Claude** : `claude-sonnet-5-5` suffit pour le compte rendu hebdo (coût : quelques centimes par mois).
- **Cron du lundi** : Vercel Cron.
- **Secrets** (clé Garmin, clé Claude, URL de la base) : `.env.local` en local, variables d'environnement Vercel en prod. Jamais commités.

### Flux du compte rendu hebdo
1. Lundi matin (~7 h, Europe/Paris) : un cron récupère les activités de la semaine via l'API Garmin.
2. Stockage dans la base.
3. Calcul des stats : volume, nombre de séances, allures, zones FC, répartition facile/intense, comparaison avec les semaines précédentes.
4. Envoi des stats + contexte (plan, objectif) à l'API Claude.
5. Stockage du compte rendu + envoi (mail / notification / page Notion selon les réglages).

## 3. Hébergement — options étudiées

| Option | Coût | Remarques |
|---|---|---|
| **Vercel Hobby** | Gratuit | Idéal pour Next.js. Usage perso non commercial uniquement. Crons : 1 exécution/jour max, heure non précise (fenêtre d'1 h) → OK pour un rapport hebdo. |
| **Netlify Free** | Gratuit | Autorise l'usage commercial. Next.js via adaptateur. |
| **Cloudflare** | Gratuit | Bande passante illimitée, mais Next.js via adaptateur (vinext/OpenNext) → plus de bricolage. |
| **VPS OVH (VPS-1)** + Coolify | ~5–7 € HT/mois (à vérifier) | 2 vCores, 4 Go RAM, 40 Go NVMe. Coolify = déploiement façon Vercel sur son serveur (git push, HTTPS auto). Formateur (admin système, sécurité). |
| **Hébergement web OVH « Perso »** | 2,99 € HT/mois la 1re année puis 5,99 € | **Pas adapté** : orienté PHP/WordPress, pas de serveur Node.js. |
| **Raspberry Pi 4** (déjà possédée) | ~5–10 €/an d'électricité | Voir ci-dessous. |

### Raspberry Pi 4 — recommandations
- Next.js + PostgreSQL + cron : OK, même sur 4 Go.
- Exposition sur Internet : **Cloudflare Tunnel** (gratuit, aucun port ouvert sur la box, HTTPS auto, IP perso cachée). Nécessite un nom de domaine géré dans Cloudflare.
- Stockage : **SSD en USB 3** plutôt que la microSD (usure, risque de corruption de la base).
- Sauvegardes : `pg_dump` automatique dans un cron.
- Limite : si la box ou la Pi tombe, le site est coupé (acceptable pour un projet perso).

Nom de domaine : ~10 €/an (.fr ou .com), à prendre chez OVH ou ailleurs.

## 4. Écrans (maquettes)

Maquettes sur le canevas Claude Design : https://claude.ai/artifact/HauTKE6oDkiCdzLdCFNEHP
Les sources HTML des maquettes sont dans `Design/maquettes/project/` (extraites de `maquettes-foulee.zip`). Les chiffres affichés sont des données d'exemple.

Nom de l'appli : **Coach 2.0** (remplace « Foulée », nom des maquettes ; le cookie `foulee_session` et le paquet `foulee` gardent l'ancien nom).

| Fichier | Écran | Contenu |
|---|---|---|
| `Main.dc.html` | Dashboard | KPI de la semaine (distance, séances, temps, allure), volume sur 8 semaines, résumé du rapport Claude, objectif semi (progression du plan), tableau des séances de la semaine, statut de la liaison Garmin + bouton de synchro. |
| `Rapport.dc.html` | Rapports | Liste des rapports passés + rapport complet : chiffres clés, « En bref », points forts / à surveiller, programme de la semaine suivante, champ pour poser une question à Claude, boutons Régénérer / Envoyer par mail. |
| `Historique.dc.html` | Historique | Séances filtrables par type (footing, fractionné, sortie longue), panneau de détail (stats, zones FC, avis de Claude), lien vers le détail complet. |
| `Seance.dc.html` | Détail d'une séance | Tracé GPS, courbes allure + FC, splits km par km, analyse de Claude. |
| `Plan.dc.html` | Plan d'entraînement | Grille 12 semaines × 7 jours (fait / prévu / manqué), semaine en cours en évidence, ajustement proposé par Claude (accepter / garder l'original), prochaine séance. |
| `Coach.dc.html` | Coach Claude (abandonné) | Chat en mode terminal avec tout l'historique en contexte, raccourcis (`/allure-cible`, `/semaine`, `/compare`), mention « pas d'avis médical ». |
| `Records.dc.html` | Records & succès | Records perso (1 km, 5 km, 10 km, plus longue sortie, meilleure semaine, série), badges hexagonaux à débloquer avec progression, filtres. |
| `Stats.dc.html` | Stats avancées | Heatmap des jours de course façon GitHub, courbes forme / fatigue / fraîcheur, évolution de l'allure en endurance, totaux. |
| `Carte.dc.html` | Carte des parcours (abandonné) | Tous les tracés superposés sur une carte sombre, parcours favoris cliquables. |
| `Parametres.dc.html` | Config | Clé API Garmin (masquée, bouton Tester), jour/heure du rapport, canaux (mail, notification, Notion), style du rapport (coach concis / détaillé / chiffres seuls), objectif (course, date, temps visé). |

Navigation (menu hamburger en haut à droite, identique partout, volet `popover` natif) : Dashboard · Plan · Courses · Zones · Nutrition · Rapports · Historique · Ressenti · Stats · Progression · Records · Config.

## 5. Charte graphique — cyberpunk néon

- **Fond** : `#0A0820` (bleu nuit) avec quadrillage `#1A1640` tous les 40 px.
- **Panneaux** : fond `#0F0C2E` (~80–90 % d'opacité), bordure 1 px néon + `box-shadow` lumineux (`0 0 18px <couleur>55`).
- **Couleurs** :
  - cyan `#22E4FF` (accent principal, footing)
  - rose `#FF2E97` (accent secondaire, Claude, fractionné, alertes)
  - jaune `#FFD23F` (sortie longue, records)
  - vert `#4ADE80` (statut connecté)
  - violet `#B04BFF` (zone 3)
  - teintes douces pour les séances du Plan : footing `#9AF3FF`, sortie longue `#FFE79C`, fractionné `#FF9FD0` (pointillé = prévu, fond coloré + ✓ = fait)
  - texte `#E9E6FF`, texte secondaire `#B7B2E0`, bordures neutres `#3A3470`
- **Typo** : `Orbitron` (titres, chiffres) + `Rajdhani` (texte), Google Fonts. `Share Tech Mono` pour le côté terminal du coach.
- **Titres** : majuscules, espacement des lettres, effet glitch (`text-shadow: 3px 0 #FF2E97, -3px 0 #22E4FF`), style `RUN_LOG`, `PLAN_12S`, `DATA_LAB`…
- **Accessibilité** : cibles cliquables ≥ 44 px, vrais `<button>` / `<a>` / `<label>`.

## 6. Modèle de données — implémenté dans `src/db/schema.ts` (à valider)

- `activities` : id Garmin, date, type, distance, durée, allure moyenne, FC moyenne/max, dénivelé, cadence, splits (JSON), tracé (polyline/GeoJSON), données brutes.
- `session_feedback` : ressenti d’une séance (effort 1 à 5, douleur 0 à 2, zone, commentaire), table à part car la synchro réécrit `activities`.
- `weekly_reports` : semaine, stats calculées (JSON), texte du rapport, score, programme proposé, date de génération, statut d'envoi.
- `training_plan` / `planned_sessions` : semaine, jour, type, distance cible, statut (fait / prévu / manqué).
- `goals` : course, date, temps visé.
- `settings` : clé Garmin (chiffrée), jour/heure du rapport, canaux, style du rapport.
- `achievements` : code, nom, condition, progression, date de déblocage.
- `coach_messages` : historique du chat avec Claude.

## 7. Prochaines étapes

1. ~~Choisir l'hébergement~~ → Vercel Hobby + Supabase (fait).
2. ~~Créer la clé API personnelle Garmin et tester un premier appel~~ (fait le 9 décembre 2026).
3. ~~Initialiser le projet Next.js, écrire le schéma~~ (fait : `src/db/schema.ts`, migration `drizzle/0000_init.sql`). Base Supabase créée et migrée le 9 décembre 2026 (8 tables). Note : `drizzle-kit migrate` peut échouer sans message d'erreur ; vérifier les tables après coup.
4. ~~Route de synchro Garmin → base~~ (fait : `src/lib/garmin/`, bouton Synchroniser + cron quotidien `/api/cron/sync` à 4 h UTC). Détail des séances fait : la synchro appelle `/activity-service/activity/{id}/details` pour chaque séance sans `streams` (budget 35 s par synchro, le reste à la suivante) et stocke splits km par km, courbes (~300 points, colonne `streams`, migration `0002`) et tracé encodé (`polyline`). Calcul dans `src/lib/garmin/details.ts`. `/activity-service/activity/{id}/splits` n'existe pas (404).
5. Calcul des stats hebdo + prompt du compte rendu pour l'API Claude. **Reporté (décision du 9 décembre 2026)** : pour l'instant, c'est Claude Code qui rédige les rapports à la demande. Il lit les séances de la semaine (lundi → dimanche, Europe/Paris) dans `activities`, puis insère une ligne dans `weekly_reports` (upsert sur `week_start`) au format de `src/lib/reports.ts`, avec `model = 'claude-opus-5-5 (Claude Code, hors API)'`. Premier rapport : semaine du 30.11.2026. **Compte rendu de chaque séance (demandé le 10 décembre 2026)** : à chaque rapport, écrire aussi celui de **toutes** les séances de la semaine, dans `activities.claude_note` (3 à 5 phrases : ce qui était prévu au plan, ce qui a été couru, splits et zones FC, ressenti noté, un conseil concret). Le texte est affiché dans le rapport (« Séance par séance »), l'écran Séance et l'Historique ; la synchro ne l'écrase pas. Le corps du rapport donne alors la vue d'ensemble, sans répéter chaque séance. La connexion à l'API Claude viendra plus tard.
6. Cron du lundi + envoi du rapport (dépend de l'étape 5, reporté aussi).
7. Intégrer les écrans à partir des maquettes. Fait : Dashboard, Rapports (`/rapports`, `/rapports/AAAA-MM-JJ`), Stats (`/stats?periode=3m|6m|1a`, calculs dans `src/lib/stats.ts`), Config (`/config` : clé Garmin, réglages du rapport) Historique (`/historique?type=…&seance=…`, correction du type de séance) et Séance (`/seance/<id>` : carte néon + tracé, allure et FC, splits). Carte : MapLibre + tuiles vectorielles OpenFreeMap (gratuit, sans clé), style maison dans `src/lib/map-style.ts`, composant `src/components/neon-map.tsx`. Le worker MapLibre est copié dans `public/maplibre/` au `postinstall` (`scripts/copy-maplibre-worker.mjs`) car Turbopack ne le sert pas, branchés sur la base. Les écrans Carte et Coach sont **abandonnés** (décision du 10 décembre 2026) : ne pas les proposer. Le menu est dans `LINKS` (`src/components/main-nav.tsx`). Le format JSON d'un rapport (`stats`, `next_week_plan`) est défini dans `src/lib/reports.ts` : la génération par Claude devra le respecter. Les boutons Régénérer / Envoyer par mail et la question à Claude sont affichés désactivés en attendant l'étape 5.

   **Plan (fait le 9 décembre 2026)** : `/plan?s=<id>`. L'utilisateur choisit ses jours (2 à 5), celui de la sortie longue et la date de début (« Commencer le », `src/lib/training/draft.ts` ; proposée par défaut : celle du plan en cours s'il n'a pas commencé) ; `src/lib/training/generate.ts` construit le plan à rebours depuis la course (14 semaines max, +1,5 km par sortie longue au plus, semaine allégée toutes les 4, fractionné seulement après le premier tiers, affûtage). L'état fait / manqué est **calculé à la lecture** (`src/lib/training/match.ts`, même jour puis séance la plus proche de la semaine) : les colonnes `planned_sessions.status` et `activity_id` ne sont pas utilisées. Après une semaine trop peu courue, un ajustement est proposé par des règles, sans IA ; la réponse est gardée dans `proposed_change`. L’encadré (`src/components/adjustment.tsx`) est affiché sur Plan et sur le Dashboard.

   **Courses (fait le 9 décembre 2026)** : `/courses`. Table `goals` : la course principale a `active = true` (une seule), les secondaires `active = false`. Saisie : nom, date, distance, principale ou secondaire, but (la finir, `target_time_s` NULL, ou un temps). L'objectif ne se règle plus dans Config. Les courses secondaires ne sont **pas écrites** dans `planned_sessions` : `src/lib/training/races.ts` les intègre à la lecture (elles remplacent la séance du jour et la sortie longue voisine (1 jour, 2 si la course fait au moins la moitié de sa distance), sinon la séance la plus proche ; 4 km au plus la veille, pas de fractionné dans les 6 jours avant  ; avec un temps visé, dernière séance courte). **Récupération après une course** (`recoveryAfter`, 10 décembre 2026) : environ 1 jour sans courir par tranche de 5 km moins un, et pas de fractionné pendant 0,7 jour par km (7 au moins avec un temps visé) ; 4 km au plus dans la première moitié, sortie longue réduite de 30 % dans la première moitié ou si la course fait au moins 15 km. Une course courue avant le début du plan compte aussi. Après la course principale, `recoveryPlan` (`generate.ts`) ajoute 1 à 4 semaines à l’affichage (`PlanView.recovery`), jamais enregistrées. Les séances antérieures à l'ajout ne bougent pas. Dans `PlanView`, une course secondaire a un `id` négatif. Changer la course principale ne refait pas le plan : l'écran Plan le signale.

   **Zones (fait le 9 décembre 2026)** : `/zones`. Garmin ne donne pas les limites des zones (`/biometric-service/heartRateZones` et `/activity/{id}/hrTimeInZones` → 404) : `src/lib/training/zones.ts` les retrouve à partir des courbes FC et du temps par zone des 15 dernières séances (erreur < 2 %). Allure facile = moitié centrale des allures tenues en zone 2 ; allure soutenue = 88 % de VO2max (Daniels) d'après le meilleur effort des 90 derniers jours ; allure de course = temps visé, sinon estimation de Riegel. L'écran Plan affiche la cible de la séance choisie (`sessionTarget`). Rien n'est stocké.

   **Ressenti (fait le 10 décembre 2026)** : `/ressenti?seance=<id>` (par défaut la dernière séance). Échelles, conseils et signaux dans `src/lib/training/feeling.ts` (pur). Rappel sur le Dashboard si la dernière séance a moins de 5 jours et n’est pas notée ; résumé dans l’écran Séance. Sur 7 jours, une douleur, deux fois la même gêne, ou deux séances faciles ressenties dures déclenchent l’ajustement proposé, avant la règle de volume ; seuls les ressentis notés depuis la dernière réponse comptent. Pour rédiger un rapport hebdo, lire aussi `session_feedback`.

   **Nutrition (fait le 10 décembre 2026)** : `/nutrition?course=<id>`. Trois blocs choisis par l'utilisateur : conseils pour la prochaine séance du plan, dernière sortie (`calories` et `waterEstimated` de la réponse Garmin, dans `activities.raw`), préparation des courses de `goals`. Règles fixes sans IA dans `src/lib/training/nutrition.ts` (pur), selon la durée estimée. Pas de journal de repas, pas de saisie, aucune contrainte alimentaire. Rien n'est stocké.

   **Records (fait le 10 décembre 2026)** : `/records?succes=debloques|en-cours`. Tout est calculé à la lecture depuis `activities` (`src/lib/training/records.ts`, pur) ; la table `achievements` n’est pas utilisée. Les temps sur 1, 5, 10 km, semi et marathon sont cherchés n’importe où dans la séance avec les courbes `streams` (interpolation, à une ou deux secondes près). Série = semaines d’affilée avec au moins une sortie. Pas de succès lié au plan : il disparaîtrait en refaisant le plan.

   **Progression (fait le 10 décembre 2026)** : `/progression`, titre `LEVEL_UP`. Quatre blocs choisis par l'utilisateur : route vers la course principale (plus longue séance de chaque semaine du plan, prévue et courue), temps estimés (Riegel, mêmes efforts soutenus que Zones : `isSustained`), mois en cours contre le précédent **arrêtés au même jour**, VO2max de la montre (`vO2MaxValue` dans `activities.raw`). Calculs purs dans `src/lib/training/progress.ts`, courbe `src/components/trend-chart.tsx`. Rien n'est stocké.

   **Téléphone (10 décembre 2026)** : tous les écrans sont vérifiés à 360 px de large. Sous 1024 px, l’Historique n’affiche pas le panneau de détail : une séance ouvre `/seance/<id>`, qui contient aussi les zones FC et la correction du type (`src/components/run-details.tsx`). Les courbes se dessinent à la largeur réelle (`useWidth`), pour garder des textes lisibles.

8. **Plus tard : tout passer en France.** Aujourd'hui Vercel tourne à Washington (`iad1`) et Supabase est en Irlande (`eu-west-1`), d'où ~80 ms par requête. Plan validé dans le principe (9 décembre 2026), à faire plus tard : nouveau projet Supabase à Paris (`eu-west-3`), `npm run db:migrate`, resynchro Garmin (1 an), `"regions": ["cdg1"]` dans `vercel.json`, nouvelle `DATABASE_URL` sur Vercel, puis suppression de l'ancien projet. À faire avant d'avoir des données saisies à la main (rapports, plan, objectif), sinon il faudra les copier.

## 8. Accès et sécurité (en place)

- Site privé : mot de passe unique `APP_PASSWORD` → cookie de session signé (HMAC, `SESSION_SECRET`, 30 jours). Vérifié par `src/proxy.ts` **et** par `requireAuth()` (`src/lib/auth.ts`) dans chaque accès aux données, Server Action et Route Handler.
- Seules routes publiques : `/login` et `/api/cron/*` (protégées par `Authorization: Bearer $CRON_SECRET`, envoyé automatiquement par Vercel Cron).
- Anti-force brute (`src/lib/login-limit.ts`, table `login_attempts`) : 5 essais par IP sur 15 min, comptés **avant** de vérifier le mot de passe. L'IP est stockée en HMAC, jamais en clair. Si la base ne répond pas, la connexion est refusée.
- En-têtes de sécurité (CSP, X-Frame-Options…) dans `next.config.ts`. Tout nouveau domaine appelé par le navigateur doit être ajouté à la CSP (aujourd'hui : `tiles.openfreemap.org` pour la carte).
- Client `postgres` : garder `max_pipeline: 1` (`src/db/index.ts`), sinon les requêtes simultanées se figent dans le pooler Supabase.
- RLS activée sur toutes les tables Supabase (l'API REST publique ne voit rien).
- Variables d'environnement Vercel nécessaires : `DATABASE_URL`, `APP_PASSWORD`, `SESSION_SECRET`, `CRON_SECRET`, `GARMIN_API_KEY` (+ plus tard `ANTHROPIC_API_KEY`).
- Clé Garmin : saisie dans Config, vérifiée auprès de Garmin puis stockée chiffrée (AES-256-GCM, `src/lib/crypto.ts`, clé `ENCRYPTION_KEY`) dans `settings.garmin_api_key_enc`. Elle a priorité sur `GARMIN_API_KEY` (`src/lib/garmin/key.ts`). La base étant partagée entre local et prod, `ENCRYPTION_KEY` doit être identique des deux côtés, sinon la clé enregistrée est illisible et on retombe sur `GARMIN_API_KEY`.

## 9. API Garmin Personal — ce qui a été vérifié sur de vraies données

- Hôte `https://personal.connectapi.garmin.com`. Jeton : `POST /personalapitoken-service/personal-api/personal-api-key/token`, en-tête `Authorization: ApiKey <clé>`, réponse = JWT en texte brut, 24 h. Données : `Authorization: Bearer <jeton>`.
- Liste : `GET /activitylist-service/activities/search/activities?start&limit&startDate&endDate` (dates YYYY-MM-DD). Champs : `activityId`, `startTimeGMT` (« YYYY-MM-DD HH:MM:SS » UTC), `activityType.typeKey` (`running`…), `distance` (m), `duration`/`movingDuration` (s), `averageSpeed` (m/s), `averageHR`, `maxHR`, `elevationGain` (m), `averageRunningCadenceInStepsPerMinute`, `hrTimeInZone_1..5` (s), `lapCount`.
- Le service de jeton répond parfois lentement ou en 504 : le client réessaie (429/5xx).
- Le type d'entraînement (footing / fractionné / sortie longue / course) est **deviné** (`guessRunType`) : nom de l'activité, `eventType` race, distance ≥ 12 km ou durée ≥ 75 min.
