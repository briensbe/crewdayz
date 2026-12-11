# ADR 0012: Persistance Explicite d'un Filtre par Défaut par Écran et Flush Immédiat sur Action Volontaire

## Status
Accepted

## Date
2026-12-11

## Context
L'ADR 0010 (`adr/0010-user-preferences-remote-persistence.md`) a introduit la table `crewdayz.cd_user_preferences` (JSONB) avec une stratégie d'écriture par flush événementiel (`visibilitychange`, `pagehide`, `signOut`) et a écarté (Option écartée n°6) la persistance distante des filtres de tableaux au motif que les filtres sont des états d'exploration très volatils.

À l'usage en entreprise, le nettoyage GPO quotidien du `localStorage` oblige toutefois les utilisateurs à reconfigurer chaque matin leur périmètre de travail habituel (service, équipe, site, collaborateurs épinglés) sur les 4 vues filtrables (`monthly`, `annual`, `employeeList`, `dashboard`).

Le mécanisme de flush consolidé déjà en place démontre que le véritable enjeu n'est pas le coût réseau, mais la **distinction d'intention UX** :
- Les explorations ponctuelles en cours de session doivent rester locales et ne pas écraser le périmètre habituel.
- Un **filtre par défaut explicitement enregistré** par l'utilisateur constitue une préférence structurelle durable qui doit survivre aux purges GPO.

## Decision
Nous complétons l'architecture de l'ADR 0010 par les principes suivants :

1. **Séparation stricte « Exploration locale » vs « Filtre par défaut explicite »** :
   - Les changements de filtres en cours de session restent gérés localement (`localStorage` via `storageSignal`) et ne déclenchent aucune synchronisation distante.
   - L'utilisateur peut explicitement enregistrer, mettre à jour ou supprimer **1 filtre par défaut indépendant par écran** (`monthly`, `annual`, `employeeList`, `dashboard`) dans `cd_user_preferences.preferences.screens.<screenId>.defaultFilters`.
   - Le champ texte libre `search` est systématiquement exclu de la sauvegarde et de la comparaison afin de ne jamais figer une recherche ponctuelle.

2. **Flush immédiat sur action explicite rare** :
   - Le flush événementiel différé de l'ADR 0010 reste la règle pour les réglages passifs/fréquents (thème, largeurs de colonnes, tris, affichage de colonnes).
   - En complément, les actions explicites et intentionnelles liées aux filtres par défaut (`setScreenDefaultFilter`, `clearScreenDefaultFilter`) ainsi que l'acquittement d'aides uniques (`hints.savedFiltersTipDismissed`) déclenchent un `flush()` immédiat vers Supabase afin de garantir une persistance instantanée et un retour visuel fiable (toast).

3. **Hydratation post-GPO non destructive et *nudge* résilient** :
   - Au chargement de `PreferencesService` (`isLoaded() === true`), chaque écran n'applique automatiquement son `defaultFilters` que si aucune session locale n'existait dans `localStorage` pour cette vue (cas post-GPO), préservant ainsi les explorations en cours lors de la navigation interne.
   - Les flags d'aides uniques (`hints`) sont stockés en base et ne sont évalués qu'après `isLoaded() === true` pour éliminer toute réapparition ou flash après purge GPO.

## Consequences

- **Positives** :
  - Les utilisateurs retrouvent automatiquement leur périmètre habituel sur chaque écran après un nettoyage GPO, sans aucune migration SQL.
  - Confort quotidien accru grâce à la restauration en un clic (« Mon filtre ») après une recherche temporaire.
  - Coût Supabase minimal (0 requête sur les explorations courantes ; 1 `UPSERT` uniquement lors d'un clic volontaire d'enregistrement/mise à jour/suppression).
  - Les aides de première découverte ne réapparaissent jamais après purge GPO.
- **Négatives / Précautions** :
  - Si un collaborateur ou une équipe enregistré dans `defaultFilters` disparaît ultérieurement du référentiel, l'application doit tolérer silencieusement les valeurs obsolètes sans erreur d'affichage.
  - `FiltersComponent` doit synchroniser ses signaux internes avec les mises à jour asynchrones du parent sans provoquer de boucle d'émission `filterChange`.
