# ADR Review Manifest

## ADR Review Completed

- Date: 2026-12-11
- Reviewer: Antigravity
- Change: saved-default-filters

## In-Force ADR Context Reviewed

- `adr/0001-theme-management-signals-css-variables.md` - Convention de gestion d'état par Signaux Angular et CSS standard natif (respectée pour `FiltersComponent`).
- `adr/0002-additive-filter-pinning.md` - Règle de filtrage additif (« Hors filtre » / `pinnedEmployees`), inclus dans `SavedFilterState`.
- `adr/0003-role-based-access-control-and-readonly-mode.md` - RBAC ; la sauvegarde de filtre par défaut reste accessible à tous les utilisateurs authentifiés (`viewer`, `editor`, `admin`) via la RLS de `cd_user_preferences`.
- `adr/0006-otp-digit-password-recovery-flow.md` - En vigueur (remplace ADR-0005), hors périmètre.
- `adr/0007-multi-step-otp-password-reset-and-direct-login.md` - En vigueur, hors périmètre.
- `adr/0008-authenticated-main-layout-and-anti-flicker-dark-mode.md` - En vigueur, hors périmètre.
- `adr/0009-materialized-recurring-absences-generator.md` - En vigueur, hors périmètre.
- `adr/0010-user-preferences-remote-persistence.md` - Fondation de la table `cd_user_preferences`, du store réactif `PreferencesService` et du flush événementiel ; complété par l'ADR 0012 sur le filtre par défaut explicite et le flush immédiat sur action volontaire.
- `adr/0011-backend-auth-hook-and-shared-access-rules.md` - En vigueur (remplace ADR-0004), hors périmètre.

## Repository-Level ADRs Created

- `adr/0012-explicit-default-filters-persistence.md` - Persistance explicite d'un filtre par défaut indépendant par écran (hors `search`) dans `cd_user_preferences`, flush immédiat sur action volontaire et hydratation post-GPO non destructive.

## Notes

- L'ADR 0010 reste en vigueur pour toute la mécanique `cd_user_preferences`, RLS, `deepEqual` et flush événementiel des préférences passives ; l'ADR 0012 précise la séparation entre explorations locales volatiles et filtre par défaut volontaire.
