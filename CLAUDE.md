# Coach 2.0 — contexte pour Claude Code

## 1. Le projet

Application web perso, un seul utilisateur : elle récupère les courses d'une montre Garmin, calcule des statistiques et un plan d'entraînement, et affiche tout dans un tableau de bord cyberpunk néon. Contexte sportif : préparation d'un premier semi-marathon.

- **En ligne** : https://coach-20.vercel.app (Vercel Hobby, dépôt GitHub privé `Coach-2.0`). Pousser sur `main` met la production à jour : demander avant.
- **Stack** : Next.js 16 (App Router, TypeScript, lire `AGENTS.md`), Tailwind v4, Supabase (PostgreSQL) via Drizzle + `postgres`, MapLibre.
- **Dossiers** : l'appli est à la racine ; `src/lib/training/` contient les calculs purs, `src/lib/*.ts` les accès aux données. Maquettes d'origine dans `Design/maquettes/project/` (chiffres d'exemple).
- **Noms** : « Foulée » est l'ancien nom. Le cookie `foulee_session` et le paquet `foulee` le gardent.

**Décisions à ne pas rouvrir**
- **Pas de Strava** : ses conditions interdisent d'utiliser les données avec une IA.
- **Écrans Carte et Coach (chat) abandonnés** : ne pas les proposer.
- **Pas d'appel à l'API Claude pour l'instant** : c'est Claude Code qui rédige les rapports, à la demande (section 3).

## 2. Règles à respecter

- **La base est partagée entre le local et la production** : toute écriture est visible en ligne tout de suite. Tester les écritures sur une base jetable.
- **Accès aux données** (`src/lib/auth.ts`), en plus de `src/proxy.ts` : `requireAuth()` (propriétaire seul) dans chaque écriture, Server Action et Route Handler ; `requireViewer()` (propriétaire ou invité) seulement dans les lectures que les invités peuvent voir. En cas de doute : `requireAuth()`.
- **Bouton ou formulaire qui modifie** : l'entourer de `<OwnerOnly>` (`src/components/owner-only.tsx`), les invités ne doivent pas le voir.
- **Secrets** : `.env.local` en local, variables d'environnement sur Vercel. Jamais commités, jamais affichés.
- **Client `postgres`** : garder `max_pipeline: 1` (`src/db/index.ts`), sinon les requêtes simultanées se figent dans le pooler Supabase.
- **Nouvelle table** : activer la RLS (`.enableRLS()`).
- **Migrations** : `npm run db:generate` puis `npm run db:migrate`. `drizzle-kit migrate` peut échouer sans message : vérifier les tables après coup.
- **Nouveau domaine appelé par le navigateur** : l'ajouter à la CSP dans `next.config.ts` (aujourd'hui : `tiles.openfreemap.org`).
- **Nouvel écran** : l'ajouter à une catégorie de `GROUPS` (`src/components/main-nav.tsx`) et le vérifier à 360 px de large. Lui donner un squelette de chargement (`fallback` de son `<Suspense>`) avec les briques de `src/components/skeleton.tsx` : mêmes panneaux et mêmes titres que la vraie page, des barres à la place des données. Modifier une page = modifier son squelette. Les courbes se dessinent à la largeur réelle (`useWidth`).
- **Dates** : les jours et les semaines (lundi → dimanche) sont à l'heure de Paris (`src/lib/dates.ts`).

## 3. Rédiger un rapport hebdo

Utiliser le skill `/rapport-coach` (`.claude/skills/rapport-coach/`) : son script lit la semaine avec le code de l'appli, contrôle le brouillon et l'enregistre. À faire quand l'utilisateur le demande, pour une semaine du lundi au dimanche (Europe/Paris) :

1. Lire les séances dans `activities`, les ressentis dans `session_feedback` et ce que le plan prévoyait.
2. Écrire le rapport dans `weekly_reports` (upsert sur `week_start`), au format de `src/lib/reports.ts` (`stats`, `next_week_plan`), avec `model = 'claude-opus-5-5 (Claude Code, hors API)'`. Contenu : bilan, points forts, points à surveiller, programme de la semaine suivante.

Le corps du rapport donne la vue d'ensemble, sans répéter chaque séance : elles ont déjà leur compte rendu automatique. Claude n'en écrit plus par séance.

## 4. Écrans

Rien n'est stocké pour Zones, Nutrition, Progression, Records et le texte des notifications : tout est calculé à la lecture, par des règles fixes, sans IA.

| Route | Contenu |
|---|---|
| `/` Dashboard | Semaine en cours, dernière et prochaine séance, volume sur 8 semaines, dernier rapport, objectif, synchro Garmin, rappel du ressenti, ajustement proposé |
| `/plan?s=<id>` | Plan de course ou de progression : grille semaines × jours, séance choisie et sa cible, tests de 5 km |
| `/courses` | Course principale et courses secondaires |
| `/trouver` | Trouver une course : distance, zone, mois, lien vers Finishers et week-ends conseillés |
| `/zones` | Zones FC et allures cibles |
| `/nutrition` | Formulaire (séance, durée, temps pour manger) et quoi manger avant, pendant, après ; banque d'aliments ; dernière sortie |
| `/rapports/AAAA-MM-JJ` | Rapport d'une semaine (daté du lundi). Régénérer, Envoyer par mail et la question à Claude sont désactivés |
| `/historique?type=…&seance=…` | Séances filtrables, correction du type |
| `/seance/<id>` | Carte, courbes, splits, zones FC, compte rendu automatique, ressenti |
| `/ressenti?seance=<id>` | Noter une séance (par défaut la dernière). Pas dans le menu : s'ouvre depuis Séance et le rappel du Dashboard |
| `/progression?vue=objectif\|forme\|regularite&periode=3m\|6m\|1a` | Trois onglets avec un chiffre clé chacun, tous chargés d'un coup. Objectif : route vers la course, temps estimés. Forme : VO2max, allure en endurance, forme / fatigue. Régularité : jours de course, totaux, mois comparés. `/stats` y redirige |
| `/records?succes=debloques\|en-cours` | Records personnels et succès |
| `/config` | Clé Garmin, clé Intervals.icu (séances sur la montre), notifications de l'appareil, réglages du rapport (pas encore utilisés). Propriétaire seul |

**Plan** (`generate.ts`, `cycle.ts`, `draft.ts`, `match.ts`, `pace.ts`)
- **Deux sortes de plan** : de course, vers la course principale, ou **de progression** (`cycle.ts`), sans course principale à venir, ou si son plan ne peut pas encore commencer (plus de 14 semaines). `getPlanPage` choisit (`kind`). Le cycle : course, récupération, progression, course suivante.
- **Plan de progression** : 8 semaines, deux fois 3 semaines + 1 allégée. But au choix : courir plus longtemps, plus vite, garder la forme. Il est enregistré dans `training_plans.name` (`cycleName` / `aimOf`), avec `goal_id` NULL : **ne pas changer ces noms**. Un test de 5 km au début et à la fin, reconnu au début de sa description (`isTest`) ; l'écran compare les meilleurs 5 km des deux séances. Il commence après la récupération, au plus tôt la semaine en cours, au plus tard la suivante. Toutes les courses de `goals` y sont intégrées comme des courses secondaires.
- Une course principale ajoutée pendant un plan de progression ne change rien toute seule : l'écran Plan propose de passer au plan de course.
- **Les entraînements sont en durée** (`planned_sessions.target_duration_s`), seules les courses sont en distance (durée NULL). Les kilomètres affichés sont une **idée, jamais un objectif** : durée × allure habituelle (`usualPace` : médiane des 10 derniers footings, sans les fractionnés reconnus à leur nom), recalculés à la lecture. `target_distance_m` ne sert donc que pour les courses.
- L'utilisateur choisit ses jours (2 à 5), celui de la sortie longue et la date de début. Le plan est construit à rebours depuis la course : 14 semaines max, +12 min 30 par sortie longue au plus (2 h 15 au maximum pour un semi), semaine allégée toutes les 4, fractionné après le premier tiers, affûtage.
- **Refaire le plan** n'est possible que si le formulaire a changé (jours, début, sortie longue, but) ou si la course principale a changé. Il demande confirmation et garde les séances de la semaine en cours déjà passées ou faites (`sessionsToKeep`), en semaine 1 du nouveau plan : les jours habituels se lisent donc à partir de la semaine 2.
- L'état fait / manqué est **calculé à la lecture** (même jour, puis séance la plus proche de la semaine). Sans course, elle reste « en attente » tant qu'aucune synchro n'a eu lieu après la fin de sa journée (`sessionState`), puis devient manquée.
- Après une semaine trop peu courue, ou d'après les ressentis, un ajustement est proposé (`src/components/adjustment.tsx`, sur Plan et Dashboard). Dans un plan de progression, accepter retire aussi les séances rapides et le test de la semaine en cours et de la suivante. La réponse est gardée dans `planned_sessions.proposed_change`.

**Courses** (`races.ts`)
- Table `goals` : une seule course principale (`active = true`). `target_time_s` NULL = la finir. Changer la principale ne refait pas le plan : l'écran Plan le signale.
- Les courses secondaires ne sont **pas écrites** dans `planned_sessions` : elles sont intégrées à la lecture, avec un `id` négatif dans `PlanView`. Elles remplacent la séance du jour et la sortie longue voisine (1 jour, 2 si la course fait au moins la moitié de sa distance), sinon la séance la plus proche. Pas de fractionné dans les 6 jours avant ; avec un temps visé, dernière séance courte. Les séances antérieures à l'ajout ne bougent pas.
- **Veille de course** (`addEves`, `eve: true` dans `PlanView`) : séance de 20 min avec 4 accélérations la veille de chaque course, principale comprise. Calculée à la lecture, jamais enregistrée. Elle remplace la séance de ce jour, sinon le footing de l'avant-veille, sinon elle s'ajoute. Pas de veille si une autre course vient d'avoir lieu (jours sans courir).
- Récupération (`recoveryAfter`) : environ 1 jour sans courir par tranche de 5 km moins un, pas de fractionné pendant 0,7 jour par km (7 au moins avec un temps visé). Première moitié : 35 min au plus. Sortie longue réduite de 30 % dans la première moitié, ou si la course fait au moins 15 km. Une course courue avant le début du plan compte aussi.
- Après la course principale, `recoveryPlan` ajoute 2 semaines à l'affichage (4 après un marathon) (`PlanView.recovery`), jamais enregistrées. Les courses secondaires y sont intégrées aussi.

**Trouver une course** (`training/race-finder.ts`)
- **Ne jamais récupérer les courses de Finishers** : leurs conditions (article 13.4) l'interdisent, IA et calendriers compris. La page ouvre seulement leur site, avec les filtres dans l'adresse (`finishersUrl`). L'identifiant d'un lieu (`PLACES`) se relève dans l'adresse d'une recherche faite à la main : si l'un d'eux ne marche plus, demander le lien à l'utilisateur. Aucun calendrier libre trouvé en décembre 2026.
- Week-ends jugés par des règles fixes : 14 jours libres autour de la course principale, récupération des autres, distance à 1,3 fois au plus ce qui aura été couru.

**Zones** (`zones.ts`)
- Garmin ne donne pas les limites des zones : elles sont retrouvées avec les courbes FC et le temps par zone des 15 dernières séances (erreur < 2 %).
- Allure facile = moitié centrale des allures tenues en zone 2. Allure soutenue = 88 % de VO2max (Daniels), d'après le meilleur effort des 90 derniers jours. Allure de course = temps visé, sinon estimation de Riegel.

**Ressenti** (`feeling.ts`)
- Effort 1 à 5, douleur 0 à 2. Rappel si la dernière séance a moins de 5 jours et n'est pas notée.
- Sur 7 jours, une douleur, deux fois la même gêne ou deux séances faciles ressenties dures déclenchent l'ajustement, avant la règle de volume. Seuls les ressentis notés depuis la dernière réponse comptent.

**Compte rendu automatique** (`training/session-report.ts`, écran Séance)
- Règles fixes, sans IA, calculées à la lecture, rien n'est enregistré : résumé, points forts, points à améliorer (3 au plus), **un seul** conseil et les repères de la prochaine séance (du plan pour la dernière course), puis le détail (prévu, cœur, déroulé, foulée, effet Garmin, comparaison, contexte, ressenti), replié sur téléphone. Une partie sans donnée n'apparaît pas.
- Séance facile à plus de 30 % en zones 4 et 5 : simple remarque si la fréquence moyenne dépasse de 5 bpm au plus le début de la zone 4, alerte au-delà (`easyWarning` dans `training/analysis.ts`, aussi sur l'écran Plan).

**Nutrition** (`nutrition.ts`, `training/foods.ts`)
- Le formulaire est réglé au départ sur la prochaine séance, calculé dans le navigateur, rien n'est enregistré. Quantités pour 70 kg (`REFERENCE_KG`).
- Les idées de repas sont des portions de la banque `FOODS` : leur total de glucides est calculé, il doit rester proche de la quantité conseillée.
- Dernière sortie : dépense et eau viennent de `calories` et `waterEstimated` (`activities.raw`). Pas de journal de repas, aucune contrainte alimentaire.

**Progression** (`progress.ts`)
- Temps estimés avec Riegel, sur les mêmes efforts soutenus que Zones (`isSustained`). Les mois sont comparés **arrêtés au même jour**. VO2max = `vO2MaxValue` dans `activities.raw`.

**Records** (`records.ts`)
- Les temps sur 1, 5, 10 km, semi et marathon sont cherchés n'importe où dans la séance, avec `streams` (à une ou deux secondes près). Série = semaines d'affilée avec une sortie. Pas de succès lié au plan : il disparaîtrait en refaisant le plan.

**Notifications** (`push.ts`, `training/tomorrow.ts`, `public/sw.js`)
- Web Push, une seule notification par jour : la séance de demain (nom, durée ou distance, consigne), sinon « Demain : repos ». Calculée par le plan comme l'écran Plan (`getPlanForCron`, sans session : seulement pour les routes du cron).
- Activée appareil par appareil dans Config (table `push_subscriptions`). Sur iPhone, seulement depuis l'appli installée. « Envoyer un essai » envoie tout de suite celle du soir.
- `/api/cron/notify` est appelé à 19 h et 20 h UTC : seul l'appel qui tombe à 21 h à Paris envoie (heure d'été comprise). Vercel Hobby déclenche dans l'heure : elle arrive entre 21 h et 22 h.

**Séances sur la montre** (`intervals.ts`, `training/intervals.ts`, panneau Config)
- Garmin ne permet pas d'envoyer des séances avec l'accès Personal : elles passent par Intervals.icu (gratuit, relié au compte Garmin de l'utilisateur), qui les transmet à Garmin Connect 7 jours à l'avance. Clé API Intervals.icu saisie dans Config, chiffrée dans `settings.intervals_api_key_enc`.
- Envoi des 7 prochaines séances (`COUNT`) : bouton Envoyer maintenant, et après chaque changement de plan, d'ajustement ou de course (`syncIntervalsLater`, via `after`). Pas d'envoi par le cron de la nuit, à la demande de l'utilisateur. Nos séances plus lointaines (180 jours) sont retirées. **Phase de test : rien avant le 1er janvier 2027** (`FROM`).
- Seules les séances dont l'`external_id` commence par `coach2-` sont créées, modifiées ou supprimées : celles ajoutées à la main dans Intervals.icu ne sont jamais touchées.
- Étapes au format texte d'Intervals.icu : footing et sortie longue en « Z2 HR », fractionné reconnu à son texte (`parseIntervals`) avec l'allure soutenue ou de course de Zones, veille, test de 5 km, course. Les zones FC de Garmin sont recopiées dans les réglages Run d'Intervals.icu, pour que « Z2 » y ait le même sens.
- `INTERVALS_API_URL` ne sert qu'à tester contre un faux serveur local.

**Historique et Séance**
- Sous 1024 px, l'Historique n'a pas de panneau de détail : une séance ouvre `/seance/<id>` (`src/components/run-details.tsx`).
- Carte : tuiles OpenFreeMap (sans clé), style dans `src/lib/map-style.ts`, composant `neon-map.tsx`, sans déplacement ni zoom. Le worker MapLibre est copié dans `public/maplibre/` au `postinstall` (`scripts/copy-maplibre-worker.mjs`), car Turbopack ne le sert pas.

## 5. Charte graphique — cyberpunk néon

- **Fond** `#0A0820`, quadrillage `#1A1640` tous les 40 px. **Panneaux** `#0F0C2E` (80 à 90 % d'opacité), bordure 1 px néon et lueur `0 0 18px <couleur>55`.
- **Couleurs** (variables dans `src/app/globals.css`) :
  - cyan `#22E4FF` : accent principal, footing
  - rose `#FF2E97` : Claude, fractionné, alertes
  - jaune `#FFD23F` : course principale, records ; orange `#FF7A3D` : sortie longue
  - vert `#4ADE80` : connecté ; violet `#B04BFF` : zone 3
  - texte `#E9E6FF`, texte secondaire `#B7B2E0`, bordures `#3A3470`
  - séances du Plan, teintes douces : footing `#9AF3FF`, sortie longue `#FFA06B`, fractionné `#FF9FD0` (pointillé = prévu, fond coloré + ✓ = fait)
- **Typo** : Orbitron (titres, chiffres), Rajdhani (texte), Share Tech Mono (terminal).
- **Titres** : majuscules, lettres espacées, effet glitch (classe `glitch`), style `LEVEL_UP`, `HALL_OF_FAME`.
- **Accessibilité** : cibles cliquables ≥ 44 px, vrais `<button>` / `<a>` / `<label>`.

- **Logo** : deux versions du C blanc glitch. Avec la flèche rose pour l'onglet du navigateur (`src/app/icon.svg`, `favicon.ico`) ; avec « 2.0 » pour l'application installée (`public/icons/icon.svg`, d'où sont tirés les PNG de `public/icons/` et `src/app/apple-icon.png`).
- **Écran d'accueil** : `src/app/manifest.ts` (Android) et `appleWebApp` dans `src/app/layout.tsx` (iPhone) ouvrent le site en plein écran, sans bouton Retour. Chaque écran doit donc garder un lien pour revenir.
- **Animation de lancement** (`src/components/splash.tsx`, styles `.splash` dans `globals.css`) : 1,5 s, une fois par ouverture, seulement dans l'application installée sur un écran tactile. Logo recopié de `public/icons/icon.svg` : changer l'un = changer l'autre.

## 6. Données

Le schéma commenté est dans `src/db/schema.ts`. À savoir en plus :
- La synchro **réécrit** `activities`, sauf `type` (corrigé à la main). Toute autre saisie va dans une autre table, comme `session_feedback`.
- Pas utilisés : les tables `achievements` et `coach_messages`, les colonnes `planned_sessions.status` et `activity_id`.

**Synchro Garmin** (`src/lib/garmin/`) : bouton Synchroniser et cron quotidien `/api/cron/sync` (4 h UTC). Le détail des séances sans `streams` est récupéré dans la limite de 35 s par synchro, le reste à la suivante (`details.ts` : splits, courbes d'environ 300 points, tracé encodé).

**API personnelle Garmin** (lecture seule, vérifiée sur de vraies données)
- Hôte `https://personal.connectapi.garmin.com`. Jeton : `POST /personalapitoken-service/personal-api/personal-api-key/token`, en-tête `Authorization: ApiKey <clé>`, réponse = JWT en texte brut, 24 h. Données : `Authorization: Bearer <jeton>`.
- Liste : `GET /activitylist-service/activities/search/activities?start&limit&startDate&endDate` (dates AAAA-MM-JJ). Champs : `activityId`, `startTimeGMT` (« AAAA-MM-JJ HH:MM:SS » UTC), `activityType.typeKey`, `distance` (m), `duration` / `movingDuration` (s), `averageSpeed` (m/s), `averageHR`, `maxHR`, `elevationGain` (m), `averageRunningCadenceInStepsPerMinute`, `hrTimeInZone_1..5` (s), `lapCount`.
- Détail : `/activity-service/activity/{id}/details`. N'existent pas (404) : `/activity/{id}/splits`, `/activity/{id}/hrTimeInZones`, `/biometric-service/heartRateZones`.
- Le service de jeton est parfois lent ou en 504 : le client réessaie (429 et 5xx).
- Le type de séance est **deviné** (`guessRunType`), une seule fois à l'arrivée : course si `eventType` race ou si une course de `goals` tombe le même jour à 15 % près de la distance, puis nom de l'activité, distance ≥ 12 km ou durée ≥ 75 min.

## 7. Accès et sécurité

- **Connexion** : mot de passe `APP_PASSWORD` → cookie signé (HMAC, `SESSION_SECRET`, 30 jours). Seules routes publiques : `/login`, `/manifest.webmanifest` (nom et icône) et `/api/cron/*` (protégées par `Authorization: Bearer $CRON_SECRET`, envoyé par Vercel Cron).
- **Invités** : second champ sur `/login`, lecture seule, sans Config. « MODE INVITÉ » s'affiche sous l'en-tête de tous les écrans (`src/app/(app)/layout.tsx`). Mot de passe : variable `GUEST_PASSWORD`. Le changer déconnecte tous les invités ; sans elle, l'accès invité est fermé. Le proxy refuse à un invité toute requête autre que GET ou HEAD. Cacher certaines informations (GPS, ressentis…) : à voir plus tard avec l'utilisateur.
- **Anti-force brute** (`src/lib/login-limit.ts`, table `login_attempts`) : 5 essais par IP et par mode (propriétaire, invité) sur 15 min, comptés **avant** de vérifier le mot de passe. IP stockée en HMAC. Si la base ne répond pas, la connexion est refusée.
- **RLS** activée sur toutes les tables : l'API REST publique de Supabase ne voit rien.
- **Clé Garmin** : saisie dans Config, vérifiée, puis stockée chiffrée (AES-256-GCM, `src/lib/crypto.ts`) dans `settings.garmin_api_key_enc`. Elle a priorité sur `GARMIN_API_KEY` (`src/lib/garmin/key.ts`).
- **Variables Vercel** : `DATABASE_URL`, `APP_PASSWORD`, `GUEST_PASSWORD`, `SESSION_SECRET`, `CRON_SECRET`, `ENCRYPTION_KEY`, `GARMIN_API_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (notifications : les mêmes en local et en production, la base étant partagée ; les changer désabonne tous les appareils). `ENCRYPTION_KEY` doit être identique en local et en production, sinon la clé enregistrée est illisible et on retombe sur `GARMIN_API_KEY`.

## 8. Plus tard

À faire seulement quand l'utilisateur le demande.

1. **Rapports automatiques** : appel à l'API Claude (`ANTHROPIC_API_KEY`), cron du lundi matin (Vercel Hobby : une exécution par jour au plus, dans une fenêtre d'une heure), envoi par mail, notification ou Notion. Garder le format de `src/lib/reports.ts`.
2. **Hébergement en France** : Vercel tourne à Washington (`iad1`) et Supabase en Irlande (`eu-west-1`), soit environ 80 ms par requête. Nouveau projet Supabase à Paris (`eu-west-3`), `npm run db:migrate`, **copie des données** (la synchro Garmin ne ramène que les séances : copier aussi rapports, types corrigés, courses, plan, ressentis et réglages), `"regions": ["cdg1"]` dans `vercel.json`, nouvelle `DATABASE_URL` sur Vercel, puis suppression de l'ancien projet.
