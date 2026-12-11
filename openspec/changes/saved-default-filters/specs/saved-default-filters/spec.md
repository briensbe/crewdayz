## ADDED Requirements

### Requirement: Default Filter Action Bar in Filters Component
Le composant `FiltersComponent` DOIT afficher un contrôle discret à droite de la ligne d'options (`.filters-options-row`, face à la case « Collaborateurs actifs sur la période ») permettant de gérer le filtre par défaut de l'écran courant selon une machine à 4 états basée sur la comparaison entre le filtre actif (hors `search`) et le filtre sauvegardé.

#### Scenario: Neutral state with no saved filter and no active structural filter
- **GIVEN** l'utilisateur ne dispose d'aucun filtre par défaut enregistré pour l'écran courant
- **WHEN** aucun filtre structurant n'est actif (tous les sélecteurs sont vides, aucun collaborateur épinglé et `onlyActive` vaut `true`)
- **THEN** aucun bouton d'action de filtre par défaut n'est affiché sur la ligne d'options.

#### Scenario: Discovery state when structural filters are applied for the first time
- **GIVEN** l'utilisateur ne dispose d'aucun filtre par défaut enregistré pour l'écran courant
- **WHEN** l'utilisateur sélectionne au moins un critère structurant (service, équipe, site, contrat, profil, collaborateurs, collaborateurs épinglés ou `onlyActive = false`)
- **THEN** le bouton « Enregistrer par défaut » apparaît à droite de la ligne d'options.

#### Scenario: Aligned state when active filters match the saved default filter
- **GIVEN** un filtre par défaut est enregistré pour l'écran courant
- **WHEN** les critères structurants actifs correspondent exactement au filtre par défaut sauvegardé
- **THEN** la ligne d'options affiche un indicateur calme « Filtre par défaut » accompagné d'une action discrète de suppression.

#### Scenario: Divergent state when user temporarily modifies or clears filters
- **GIVEN** un filtre par défaut est enregistré pour l'écran courant
- **WHEN** l'utilisateur modifie un critère structurant ou clique sur « Effacer »
- **THEN** la ligne d'options affiche deux actions : « Mon filtre » (pour réappliquer le filtre par défaut en un clic) et « Mettre à jour » (pour remplacer le filtre par défaut par la sélection courante).

### Requirement: Free-Text Search Exclusion from Saved Default Filter
Le champ texte libre `search` DOIT être exclu de la persistance et de la comparaison du filtre par défaut afin qu'une recherche rapide ponctuelle ne soit jamais figée par erreur et ne provoque pas de bascule visuelle intempestive.

#### Scenario: Typing in search bar does not trigger divergence
- **GIVEN** le filtre par défaut de l'écran est actif (état aligné)
- **WHEN** l'utilisateur saisit un texte dans le champ de recherche libre `search`
- **THEN** l'état affiché reste « Filtre par défaut » (aucune bascule vers l'état divergent).

#### Scenario: Saving a default filter omits the free-text search field
- **GIVEN** l'utilisateur a saisi un texte dans `search` et sélectionné `Service = IT`
- **WHEN** l'utilisateur clique sur « Enregistrer par défaut »
- **THEN** seul l'objet `SavedFilterState` (sans `search`) est persisté en base de données.

### Requirement: Explicit Save, Restore, Update and Delete Actions
Chaque action explicite sur le filtre par défaut DOIT mettre à jour l'état local et distant immédiatement et fournir un retour discret à l'utilisateur.

#### Scenario: Saving or updating the default filter
- **WHEN** l'utilisateur clique sur « Enregistrer par défaut » ou « Mettre à jour »
- **THEN** le filtre structurant courant est sauvegardé pour l'écran actif dans `PreferencesService`, un `flush()` immédiat vers Supabase est déclenché, le contrôle passe à l'état aligné et un toast discret confirme l'enregistrement.

#### Scenario: Restoring the saved default filter in one click
- **GIVEN** l'écran est dans l'état divergent
- **WHEN** l'utilisateur clique sur « Mon filtre »
- **THEN** tous les critères structurants de `FiltersComponent` et de la vue parente sont réinitialisés aux valeurs du filtre par défaut sauvegardé (le champ `search` est réinitialisé à vide) et le contrôle repasse à l'état aligné.

#### Scenario: Deleting the saved default filter
- **GIVEN** un filtre par défaut existe pour l'écran courant
- **WHEN** l'utilisateur clique sur l'action de suppression du filtre par défaut
- **THEN** `defaultFilters` est supprimé pour cet écran dans `PreferencesService`, un `flush()` immédiat vers Supabase est déclenché, les filtres actuellement affichés à l'écran restent appliqués pour la session en cours, et un toast discret confirme la suppression.

### Requirement: Post-GPO Automatic Hydration Without Overwriting Active Session Exploration
Au démarrage d'une session (notamment après nettoyage GPO du `localStorage`), chaque écran DOIT hydrater automatiquement son filtre par défaut dès le chargement des préférences Supabase, sans écraser une exploration déjà présente dans le `localStorage` de la session courante.

#### Scenario: Restoring default filter after GPO localStorage purge
- **GIVEN** le `localStorage` du navigateur est vide pour la vue `monthly` et l'utilisateur possède un `defaultFilters` enregistré en base pour `monthly`
- **WHEN** `PreferencesService.isLoaded()` passe à `true` après récupération depuis Supabase
- **THEN** la vue `monthly` applique automatiquement son `defaultFilters` et `FiltersComponent` met à jour ses signaux internes pour refléter ces sélections.

#### Scenario: Preserving in-session filter modifications across internal navigation
- **GIVEN** l'utilisateur a temporairement modifié ses filtres sur la vue `monthly` (stockés dans `localStorage` pour la session)
- **WHEN** l'utilisateur navigue vers `annual` puis revient sur `monthly`
- **THEN** la vue `monthly` conserve l'état de session du `localStorage` et affiche l'état divergent avec le bouton « Mon filtre ».

### Requirement: One-Time Discovery Nudge Resilient to GPO Purge
L'application DOIT afficher une infobulle de découverte discrète et non bloquante la toute première fois que l'utilisateur applique un filtre structurant sans filtre par défaut enregistré, et garantir qu'elle ne réapparaîtra jamais après un nettoyage GPO une fois acquittée.

#### Scenario: Displaying the one-time nudge after preferences are loaded
- **GIVEN** `PreferencesService.isLoaded()` vaut `true`, `hints.savedFiltersTipDismissed` n'est pas `true` et l'utilisateur n'a aucun filtre par défaut enregistré sur l'écran courant
- **WHEN** l'utilisateur applique au moins un filtre structurant
- **THEN** une infobulle non bloquante s'affiche à proximité du bouton « Enregistrer par défaut » pour l'inviter à sauvegarder sa sélection.

#### Scenario: Preventing flash before remote preferences load
- **GIVEN** le `localStorage` vient d'être purgé par GPO et `PreferencesService.isLoaded()` vaut encore `false`
- **WHEN** le composant `FiltersComponent` s'affiche
- **THEN** l'infobulle de découverte n'est PAS affichée tant que les préférences distantes n'ont pas été chargées.

#### Scenario: Permanently dismissing the nudge
- **GIVEN** l'infobulle de découverte est visible
- **WHEN** l'utilisateur clique sur « Compris » (ou ferme l'infobulle) OU clique sur « Enregistrer par défaut »
- **THEN** `hints.savedFiltersTipDismissed` est fixé à `true` dans `PreferencesService` avec un `flush()` immédiat vers Supabase, et l'infobulle ne réapparaît plus lors des sessions suivantes même après purge du `localStorage`.
