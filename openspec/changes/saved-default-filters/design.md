## Context

Dans Crewdayz, 4 vues consomment le composant partagé `FiltersComponent` (`src/app/shared/filters/filters.component.ts`) :
- `MonthlyViewComponent` (`monthly`)
- `AnnualViewComponent` (`annual`)
- `EmployeeListComponent` (`employeeList`)
- `DashboardComponent` (`dashboard`)

Chaque vue conserve actuellement son `FilterState` localement via `storageSignal` (`localStorage`). En environnement d'entreprise, les politiques GPO purgent `localStorage` à chaque fin de session, faisant perdre quotidiennement aux utilisateurs leur périmètre de travail habituel (service, équipe, site, collaborateurs épinglés, etc.).

En parallèle, `PreferencesService` (`src/app/services/preferences.service.ts`, introduit par `adr/0010-user-preferences-remote-persistence.md`) gère déjà la persistance distante dans la colonne `JSONB` de `crewdayz.cd_user_preferences` (avec RLS `auth.uid() = user_id`), via un store réactif à base de signaux Angular et un flush événementiel avec comparaison `deepEqual`. L'ADR 0010 avait écarté la synchronisation automatique des filtres car les recherches ponctuelles sont volatiles.

## Goals / Non-Goals

**Goals:**
- Permettre à l'utilisateur d'enregistrer **volontairement** 1 filtre par défaut indépendant par écran (`monthly`, `annual`, `employeeList`, `dashboard`) dans `cd_user_preferences`, sans aucune migration SQL.
- Séparer clairement le périmètre habituel sauvegardé (persistant en base) des explorations temporaires de la session (locales dans `localStorage`).
- Fournir une UX ultra-sobre sur la ligne `.filters-options-row` de `FiltersComponent` (machine à 4 états) avec restauration en un clic (« Mon filtre »).
- Exclure le champ texte libre `search` de la persistance et de la comparaison d'état.
- Garantir une hydratation automatique post-GPO sans écraser une exploration en cours lors de la navigation interne.
- Proposer un *nudge* de découverte unique résilient au nettoyage GPO (stocké en base et conditionné à `PreferencesService.isLoaded()`).

**Non-Goals:**
- Presets multiples / nommés par écran (1 seul filtre par défaut par écran suffit pour couvrir le besoin principal sans complexifier l'UI).
- Partage de filtres entre utilisateurs ou filtres globaux imposés par les administrateurs.
- Synchronisation automatique de chaque changement de filtre à la volée.
- Nouvelle table ou migration PostgreSQL (on réutilise exclusivement la colonne `JSONB` `preferences` de `crewdayz.cd_user_preferences`).

## Decisions

### 1. Modèle de données dans `UserPreferences` (`JSONB`)
- **Choix** : Étendre `ScreenId` dans `src/app/models/preferences.model.ts` à `'monthly' | 'annual' | 'employeeList' | 'dashboard'`, ajouter `SavedFilterState = Omit<FilterState, 'search'>` dans `ScreenPreferences.defaultFilters`, et ajouter `hints?: { savedFiltersTipDismissed?: boolean }` dans `UserPreferences`.
- **Rationale** : Aucune migration SQL ni nouvelle politique RLS ; cohérence totale avec la structure `screens` déjà en place ; extensibilité naturelle pour d'autres infobulles uniques futures.
- **Alternative écartée** : Table dédiée `cd_saved_filters` — surdimensionnée pour un unique filtre par écran et nécessiterait des requêtes supplémentaires au chargement.

### 2. Machine à 4 états et comparaison normalisée dans `FiltersComponent`
- **Choix** : Passer un `screenId = input<ScreenId | undefined>(undefined)` à `FiltersComponent` (ou injecter `PreferencesService` de manière optionnelle si `screenId` est fourni) afin d'encapsuler toute la logique UX dans `FiltersComponent` (principe Deep Module — évite de dupliquer les handlers dans les 4 vues).
- **Normalisation pour la comparaison** : Comparer uniquement les champs de `SavedFilterState` (`employees`, `pinnedEmployees`, `service`, `team`, `work_site`, `contract_type`, `profile`, `onlyActive`), en normalisant les tableaux (tri ou comparaison indépendante de l'ordre) et les valeurs par défaut (`[]` vs `undefined`, `onlyActive ?? true`).
- **4 états calculés (`computed`)** :
  1. `neutral` : pas de `defaultFilters` sauvegardé ET filtre structurant courant vide (`onlyActive === true` et tous les tableaux vides).
  2. `can_save` : pas de `defaultFilters` sauvegardé ET au moins un filtre structurant actif → affiche `[☆ Enregistrer par défaut]`.
  3. `aligned` : `defaultFilters` sauvegardé existe ET égal au filtre structurant courant → affiche `★ Filtre par défaut [×]`.
  4. `divergent` : `defaultFilters` sauvegardé existe ET différent du filtre structurant courant → affiche `[↺ Mon filtre]` et `[☆ Mettre à jour]`.
- **Alternative écartée** : Gérer les boutons et la comparaison dans chacune des 4 vues parentes — dupliquerait la logique et violerait SRP/DRY.

### 3. Hydratation post-GPO sans écraser une exploration en cours
- **Choix** : Distinguer « `localStorage` absent au démarrage de la session » (cas post-GPO) de « `localStorage` déjà présent pour cette vue » (cas navigation interne entre vues ou rechargement en cours de session).
  - Au chargement de chaque vue, vérifier si la clé `localStorage` du filtre existait avant l'initialisation du `storageSignal` (ou si le filtre courant est encore strictement vierge/non touché par l'utilisateur dans la session).
  - Lorsque `PreferencesService.isLoaded()` passe à `true`, si la vue n'avait pas d'état de session dans `localStorage` et qu'un `defaultFilters` existe pour son `screenId`, appliquer automatiquement ce filtre à `activeFilters` (avec `search: ''`).
  - Dans `FiltersComponent`, remplacer l'initialisation unique dans `ngOnInit()` par une synchronisation réactive contrôlée (`effect` sur `initialFilters()` comparé à l'état interne) pour refléter immédiatement les mises à jour asynchrones provenant de l'hydratation Supabase sans créer de boucle d'émission `filterChange`.
- **Alternative écartée** : Toujours écraser les filtres au montage de la vue avec `defaultFilters` — détruirait une exploration en cours lorsque l'utilisateur bascule entre la vue mensuelle et la vue annuelle.

### 4. Flush immédiat sur action explicite + Toast discret
- **Choix** : Ajouter dans `PreferencesService` les méthodes :
  - `setScreenDefaultFilter(screen: ScreenId, filters: SavedFilterState): Promise<void>`
  - `clearScreenDefaultFilter(screen: ScreenId): Promise<void>`
  - `dismissSavedFiltersTip(): Promise<void>`
  Chacune met à jour le signal `_preferences` et appelle immédiatement `this.flush()`.
- **Rationale** : Ces actions sont rares et intentionnelles (quelques clics par mois). Un flush immédiat garantit la persistance instantanée (zéro perte en cas de crash navigateur) et justifie un toast de confirmation honnête via `ToastService` (« Filtre par défaut enregistré », « Filtre par défaut mis à jour », « Filtre par défaut supprimé »).

### 5. Infobulle de découverte (*nudge*) résiliente au GPO
- **Choix** : Afficher le *nudge* uniquement lorsque **toutes** ces conditions sont réunies :
  - `preferencesService.isLoaded() === true` (empêche tout flash fugace pendant les 200 ms avant réponse Supabase après un nettoyage GPO) ;
  - `!preferencesService.preferences().hints?.savedFiltersTipDismissed` ;
  - état courant de `FiltersComponent === 'can_save'` (l'utilisateur vient de poser au moins un filtre et n'a pas encore de filtre par défaut).
- Cliquer sur « Compris » ou sur « Enregistrer par défaut » appelle `dismissSavedFiltersTip()` (avec flush immédiat).

## Risks / Trade-offs

- **[Valeurs obsolètes dans un filtre sauvegardé]** → Si un collaborateur quitte l'entreprise ou si une équipe est renommée plusieurs mois après l'enregistrement, `defaultFilters` peut contenir un ID ou un libellé qui n'existe plus dans le jeu de données courant. *Mitigation* : lors de la comparaison et de l'affichage des badges, tolérer proprement les valeurs absentes (ne jamais lever d'exception) et permettre à l'utilisateur de cliquer sur « Mettre à jour » ou supprimer le filtre.
- **[Boucle de synchronisation entre `FiltersComponent` et `activeFilters` parent]** → L'utilisation d'un `effect()` sur `initialFilters()` dans `FiltersComponent` pourrait ré-émettre `filterChange` en boucle. *Mitigation* : ne mettre à jour les signaux internes que si `initialFilters()` diffère réellement de l'état courant (`!deepEqual`), et ne **pas** appeler `onFilterChange()` lors d'une synchronisation descendante depuis le parent.
- **[Espace horizontal réduit sur petits écrans]** → La ligne `.filters-options-row` doit rester lisible sur mobile/tablette. *Mitigation* : utiliser `display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem;` en CSS standard afin que les boutons passent proprement à la ligne sur écrans étroits.

## Migration Plan

- Aucune migration de schéma PostgreSQL requise : la table `crewdayz.cd_user_preferences` et sa colonne `preferences JSONB` supportent nativement les nouvelles clés optionnelles `screens.dashboard`, `screens.<id>.defaultFilters` et `hints.savedFiltersTipDismissed`.
- Rétrocompatibilité totale : les utilisateurs existants dont le JSONB ne contient ni `defaultFilters` ni `hints` démarrent simplement à l'état `neutral` sans erreur.
- Rollback trivial : la suppression ou la désactivation du code frontend n'affecte ni le schéma ni les autres préférences persistées.

## Open Questions

- **ADR en vigueur à amender** : L'ADR `adr/0010-user-preferences-remote-persistence.md` (Option écartée n°6) excluait globalement tous les filtres de `cd_user_preferences` et posait le principe du flush exclusivement différé. L'étape `adr` devra enregistrer un nouvel ADR (`0012`) documentant cette évolution (distinction filtres volatils vs filtre par défaut explicite + flush immédiat sur action explicite) afin de garder l'historique architectural cohérent sans réécrire l'ADR 0010.
