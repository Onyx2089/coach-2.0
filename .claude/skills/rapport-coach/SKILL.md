---
name: rapport-coach
description: Rédige et publie le rapport hebdomadaire de course à pied de Coach 2.0 (bilan, points forts, points à surveiller, programme de la semaine suivante, compte rendu de chaque séance). À utiliser dès que l'utilisateur demande son rapport, son bilan ou le résumé de sa semaine de course, ou veut refaire un rapport existant, même sans dire « rapport hebdo ». Ne pas utiliser pour modifier l'écran Rapports ou son code.
argument-hint: "[AAAA-MM-JJ : un jour de la semaine voulue]"
---

# Rapport hebdo

Tu écris à une personne qui prépare son premier semi-marathon. Le rapport apparaît **tout de suite sur le site en ligne** : la base est la même en local et en production.

Le script `.claude/skills/rapport-coach/scripts/rapport.mjs` lit les données, calcule les chiffres et enregistre. Tu n'écris que les textes. Lance-le depuis la racine du dépôt (`git rev-parse --show-toplevel`).

## 1. Lire la semaine

```bash
node .claude/skills/rapport-coach/scripts/rapport.mjs lire [AAAA-MM-JJ]
```

Sans date : la semaine en cours si on est dimanche, sinon la dernière semaine terminée. Si l'utilisateur dit « cette semaine » un autre jour, passe la date du jour. N'importe quel jour de la semaine convient.

Cette commande ne modifie rien. Elle donne les séances (splits, zones FC, ressenti, séance prévue), le plan de la semaine et de la suivante, les quatre semaines d'avant, le rapport précédent et des `alertes`.

Lis les `alertes` avant d'écrire :
- **Synchro trop ancienne** : il manque peut-être des séances. Demande à l'utilisateur de cliquer sur Synchroniser (Dashboard), puis relance `lire`.
- **Rapport déjà existant** : demande avant de le remplacer, sauf si l'utilisateur a demandé de le refaire.
- **Semaine pas finie** : continue seulement si c'est bien ce que l'utilisateur veut, et dis dans le rapport qu'il est provisoire.
- **Ressenti manquant** : écris quand même, sans deviner ce que l'utilisateur a ressenti. Signale-le à la fin.

## 2. Rédiger

Écris un fichier JSON dans le dossier temporaire de la session (pas dans le dépôt) :

```json
{
  "semaine": "2026-12-07",
  "summary": "Une ou deux phrases, affichées sur le Dashboard.",
  "body": "Premier paragraphe.\n\nDeuxième paragraphe.",
  "strengths": ["…"],
  "watchouts": ["…"],
  "score": 7,
  "nextWeekPlan": [{ "day": 2, "title": "Footing 30 min", "detail": "zone 2, en pouvant parler" }],
  "notes": { "12": "Compte rendu de la séance 12." }
}
```

- **body** : 2 à 4 paragraphes de texte simple (le site n'affiche pas le Markdown). Vue d'ensemble : ce qui ressort, pourquoi, ce que ça change pour la suite. Les séances ont leur propre compte rendu, ne les répète pas une par une.
- **strengths**, **watchouts** : 2 à 3 phrases courtes chacun, avec un chiffre quand il y en a un. S'il n'y a vraiment rien à signaler, laisse la liste plus courte au lieu d'inventer.
- **score** sur 10 : surtout la régularité par rapport au plan et le respect de l'allure facile, pas la vitesse. Une semaine sans course à cause d'une douleur ou d'un repos voulu n'est pas une faute : `null` est permis.
- **nextWeekPlan** : pars de `semaineSuivante.programme`, donné par `lire`. Garde les jours et les titres du plan, écris seulement `detail`. Si la semaine montre qu'il faut alléger, dis-le dans `body` : le plan, lui, se change depuis l'écran Plan. Sans plan, propose 2 ou 3 séances faciles.
- **notes** : une entrée par séance de la semaine (clé = `id`), 3 à 5 phrases : ce qui était prévu, ce qui a été couru, ce que montrent les splits et les zones FC, le ressenti, un conseil concret.

**Ton et contenu**
- Français simple, tutoiement, formulations neutres (pas d'accord qui suppose un genre).
- Chaque chiffre vient de `lire`. Les séances du plan se comptent en durée : les kilomètres sont une idée, jamais un objectif manqué.
- Sois honnête sans dramatiser : dis ce qui n'a pas marché, pourquoi c'est important et quoi faire.
- En course (`type: course`), une fréquence haute est normale. En séance facile, beaucoup de temps en zones 4 et 5 est le principal point à corriger.
- Douleur notée : conseille d'alléger, et de voir un professionnel de santé si elle dure. Pas de diagnostic.

## 3. Vérifier puis publier

```bash
node .claude/skills/rapport-coach/scripts/rapport.mjs verifier <fichier.json>
node .claude/skills/rapport-coach/scripts/rapport.mjs publier <fichier.json>
```

`verifier` n'écrit rien et liste les erreurs : corrige-les. `publier` refait ces contrôles, puis enregistre le rapport et les comptes rendus ensemble. La demande de rapport vaut accord pour publier un **nouveau** rapport. Pour en remplacer un, ajoute `--remplacer`, seulement après l'accord de l'utilisateur.

## 4. Répondre

Donne le lien `https://coach-20.vercel.app/rapports/<lundi>`, puis l'essentiel en quelques lignes : le score, le point fort, le point à surveiller, la première séance de la semaine suivante. Signale les ressentis manquants. Aucun commit ni push n'est nécessaire : le rapport est dans la base, pas dans le code.
