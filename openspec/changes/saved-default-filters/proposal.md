## Why

Dans le contexte d'entreprise de Crewdayz, les scripts GPO purgent le `localStorage` à chaque fin de session, obligeant les utilisateurs à reconfigurer quotidiennement leurs filtres de travail (service, équipe, site, collaborateurs épinglés, etc.). Jusqu'ici, les filtres étaient exclus de la persistance distante (`cd_user_preferences`, voir `adr/0010-user-preferences-remote-persistence.md`) afin d'éviter de synchroniser des explorations volatiles ; permettre à l'utilisateur d'enregistrer **volontairement** un filtre par défaut par écran résout ce irritant quotidien tout en gardant un coût réseau quasi nul et une séparation claire entre périmètre habituel et recherches ponctuelles.

## What Changes

- Ajout de la possibilité d'enregistrer, réappliquer, mettre à jour ou supprimer **1 filtre par défaut indépendant par écran** sur les 4 vues filtrables (`monthly`, `annual`, `employeeList`, `dashboard`).
- Exclusion du champ de recherche texte libre (`search`) du filtre persisté : seuls les critères structurants (`employees`, `pinnedEmployees`, `service`, `team`, `work_site`, `contract_type`, `profile`, `onlyActive`) sont sauvegardés.
- Intégration d'un contrôle discret à 4 états à droite de la ligne d'options (`.filters-options-row`) de `FiltersComponent`, sans alourdir la grille des filtres existante.
- Ajout d'une infobulle de découverte unique (*nudge*) lors de la première utilisation de filtres, dont l'état de fermeture est persisté en base (`cd_user_preferences`) afin qu'elle ne réapparaisse jamais après un nettoyage GPO.
- Déclenchement d'un `flush()` immédiat vers Supabase sur les actions explicites (enregistrer, mettre à jour, supprimer le filtre par défaut, fermer le *nudge*), accompagné d'un toast discret de confirmation.
- Hydratation automatique du filtre par défaut au chargement des préférences Supabase lorsque le `localStorage` de la vue est vide (ex. après purge GPO), sans écraser une exploration en cours lors de la navigation interne.
- Mise à jour de la documentation architecturale (ADR) pour nuancer la décision d'exclusion globale des filtres de l'ADR 0010.

## Capabilities

### New Capabilities
- `saved-default-filters`: Gestion UX et comportementale du filtre par défaut volontaire par écran dans `FiltersComponent` (machine à 4 états, exclusion de `search`, restauration en un clic, hydratation post-GPO et *nudge* de première découverte).

### Modified Capabilities
- `user-preferences`: Extension de `ScreenId` à `dashboard`, ajout du champ `defaultFilters` par écran et de `hints.savedFiltersTipDismissed` dans `UserPreferences`, distinction entre filtres volatils locaux et filtre par défaut persisté volontairement, et support du `flush()` immédiat sur action explicite.

## Impact

- **Modèle & Services** : `src/app/models/preferences.model.ts`, `src/app/services/preferences.service.ts` (aucune migration SQL requise, stockage dans la colonne `JSONB` existante de `crewdayz.cd_user_preferences`).
- **Composant partagé** : `src/app/shared/filters/filters.component.{ts,html,css}` (nouvelle zone d'actions sur la ligne `.filters-options-row`, synchronisation réactive des signaux, *nudge* unique).
- **Vues consommatrices** : `src/app/views/monthly-view/`, `src/app/views/annual-view/`, `src/app/views/employee-list/`, `src/app/views/dashboard/`.
- **Tests & Documentation** : tests unitaires associés (`preferences.service.spec.ts`, `filters.component.spec.ts`) et nouvel ADR complétant `adr/0010-user-preferences-remote-persistence.md`.
