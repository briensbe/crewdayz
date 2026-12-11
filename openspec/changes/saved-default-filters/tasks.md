## 1. Modèle de données et PreferencesService

- [ ] 1.1 Étendre `ScreenId` dans `src/app/models/preferences.model.ts` pour inclure `'dashboard'`, ajouter `SavedFilterState` (sans `search`), `ScreenPreferences.defaultFilters` et `UserPreferences.hints.savedFiltersTipDismissed` (avec valeurs par défaut dans `DEFAULT_USER_PREFERENCES`).
- [ ] 1.2 Ajouter dans `src/app/services/preferences.service.ts` les méthodes `setScreenDefaultFilter(screen, filters)`, `clearScreenDefaultFilter(screen)` et `dismissSavedFiltersTip()`, chacune mettant à jour `_preferences` et déclenchant un `flush()` immédiat vers Supabase.
- [ ] 1.3 Vérifier la fusion sécurisée de `screens` (incluant `dashboard` et `defaultFilters`) et `hints` dans `loadPreferences()` de `PreferencesService`.

## 2. Composant FiltersComponent (Machine à 4 états, synchronisation et nudge)

- [ ] 2.1 Ajouter l'input optionnel `screenId = input<ScreenId | undefined>(undefined)` à `src/app/shared/filters/filters.component.ts` et injecter `PreferencesService` (optionnel) et `ToastService` (optionnel).
- [ ] 2.2 Implémenter la synchronisation descendante sécurisée entre `initialFilters()` et les signaux internes de `FiltersComponent` (via `effect` avec comparaison anti-boucle, sans ré-émettre `filterChange`).
- [ ] 2.3 Implémenter les fonctions utilitaires de normalisation/comparaison de `SavedFilterState` (hors `search`) et le signal `computed` de la machine à 4 états (`neutral`, `can_save`, `aligned`, `divergent`).
- [ ] 2.4 Implémenter les actions `saveDefaultFilter()`, `restoreDefaultFilter()`, `clearDefaultFilter()` et `dismissNudge()` (avec `flush()` immédiat via `PreferencesService` et feedback toast discret).
- [ ] 2.5 Ajouter la zone d'actions à droite de `.filters-options-row` dans `src/app/shared/filters/filters.component.html` et son style CSS natif responsive (flex-wrap, état calme vs boutons d'action, infobulle *nudge* non bloquante) dans `src/app/shared/filters/filters.component.css`.

## 3. Intégration et hydratation post-GPO sur les 4 écrans

- [ ] 3.1 Raccorder `MonthlyViewComponent` (`screenId="monthly"`), `AnnualViewComponent` (`screenId="annual"`), `EmployeeListComponent` (`screenId="employeeList"`) et `DashboardComponent` (`screenId="dashboard"`) à `<app-filters>`.
- [ ] 3.2 Mettre en place l'hydratation post-GPO sur chacun des 4 écrans : lorsque `PreferencesService.isLoaded()` passe à `true` et que la clé `localStorage` de la vue était absente au démarrage, appliquer `defaultFilters` (avec `search: ''`) sans écraser une exploration déjà présente en session.

## 4. Tests et vérifications

- [ ] 4.1 Ajouter les tests unitaires dans `src/app/services/preferences.service.spec.ts` couvrant `setScreenDefaultFilter`, `clearScreenDefaultFilter`, `dismissSavedFiltersTip`, le `flush()` immédiat et le chargement de `dashboard` + `hints`.
- [ ] 4.2 Ajouter les tests unitaires dans `src/app/shared/filters/filters.component.spec.ts` couvrant les 4 états, l'exclusion de `search`, la restauration « Mon filtre », la suppression, la résilience aux valeurs obsolètes et la condition `isLoaded()` du *nudge*.
- [ ] 4.3 Exécuter les tests unitaires et `pnpm build` pour vérifier la compilation stricte TypeScript et l'absence de régression.
