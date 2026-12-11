## MODIFIED Requirements

### Requirement: Integration with Layout, Tables and Release Notes
Les composants existants consommant des préférences locales DOIVENT être raccordés au nouveau service `PreferencesService`.

#### Scenario: Column width restoration across table views
- **WHEN** les composants de tableau (`AnnualViewComponent`, `MonthlyViewComponent`, `EmployeeListComponent`) s'initialisent
- **THEN** ils appliquent les largeurs de colonnes issues du signal réactif des préférences utilisateur.

#### Scenario: Exclusion of view filters from remote persistence
- **WHEN** un utilisateur modifie les filtres de recherche ou critères de filtrage des tableaux au cours d'une session sans action explicite d'enregistrement
- **THEN** ces réglages d'exploration volatils demeurent gérés localement dans le navigateur (`localStorage`) et NE sont PAS synchronisés automatiquement dans `cd_user_preferences`.
- **AND** seul un filtre par défaut enregistré explicitement par l'utilisateur (hors champ texte libre `search`) est persisté dans `cd_user_preferences`.

#### Scenario: Release notes seen state persistence
- **WHEN** l'utilisateur consulte la dernière version des notes de version dans `ReleaseNotesComponent`
- **THEN** la version consultée est enregistrée dans le store des préférences pour ne plus réapparaître lors des sessions suivantes.

### Requirement: Screen-Specific Preferences Persistence
Le système DOIT persister en base de données Supabase dans la table `crewdayz.cd_user_preferences` les préférences visuelles, d'organisation et de filtre par défaut spécifiques à chaque écran de l'application (`monthly`, `annual`, `employeeList`, `dashboard`).

#### Scenario: Restoring screen name display format
- **GIVEN** un utilisateur s'étant connecté et ayant configuré l'affichage `Prénom NOM` sur la vue annuelle et `NOM Prénom` sur la vue mensuelle
- **WHEN** l'utilisateur recharge l'application ou se connecte depuis un autre navigateur
- **THEN** la vue annuelle restaure le format `Prénom NOM` et la vue mensuelle conserve le format `NOM Prénom`.

#### Scenario: Restoring expanded or collapsed extra columns
- **GIVEN** un utilisateur ayant replié (masqué) les colonnes Service, Équipe, Site et Type sur la vue mensuelle (`showColumns = false`)
- **WHEN** l'utilisateur revient sur la vue mensuelle lors d'une session ultérieure
- **THEN** les colonnes secondaires Service, Équipe, Site et Type restent masquées.
- **AND** l'état d'affichage des colonnes de la vue annuelle n'est pas impacté.

#### Scenario: Restoring employee sort preferences independently per screen
- **GIVEN** un utilisateur ayant trié les collaborateurs par ordre décroissant (`desc`) sur la liste des collaborateurs et par ordre croissant (`asc`) sur la vue mensuelle
- **WHEN** les préférences distantes sont chargées depuis `crewdayz.cd_user_preferences`
- **THEN** chaque écran applique son propre sens et champ de tri persisté sans conflit.

#### Scenario: Restoring independent default filters across all four screens
- **GIVEN** un utilisateur ayant enregistré un filtre par défaut différent sur `monthly`, `annual`, `employeeList` et `dashboard`
- **WHEN** les préférences distantes sont chargées depuis `crewdayz.cd_user_preferences` après un nettoyage du poste
- **THEN** chaque écran récupère indépendamment son propre objet `screens.<screenId>.defaultFilters` sans affecter les autres écrans.

## ADDED Requirements

### Requirement: Immediate Flush on Explicit User Actions
Le service `PreferencesService` DOIT exposer des méthodes dédiées permettant d'enregistrer, mettre à jour ou supprimer le filtre par défaut d'un écran ainsi que l'acquittement des infobulles de découverte, en déclenchant un `flush()` immédiat vers Supabase.

#### Scenario: Explicit default filter update triggers immediate persistence
- **WHEN** l'utilisateur déclenche une action explicite (`setScreenDefaultFilter`, `clearScreenDefaultFilter` ou `dismissSavedFiltersTip`)
- **THEN** l'état en mémoire dans `PreferencesService` est mis à jour immédiatement et un `flush()` asynchrone vers `crewdayz.cd_user_preferences` est exécuté sans attendre un événement `visibilitychange` ou `pagehide`.

### Requirement: Persisted Onboarding Hints State
Le modèle `UserPreferences` DOIT supporter une section optionnelle `hints` permettant de mémoriser de façon pérenne l'acquittement des aides contextuelles uniques (tel que `savedFiltersTipDismissed`).

#### Scenario: Preserving dismissed hints across GPO cleanups
- **GIVEN** un utilisateur ayant déjà acquitté l'infobulle `savedFiltersTipDismissed` lors d'une session précédente
- **WHEN** son poste subit une purge GPO du `localStorage` et qu'il se reconnecte
- **THEN** `PreferencesService` recharge `hints.savedFiltersTipDismissed = true` depuis Supabase et l'application n'affiche plus l'infobulle.
