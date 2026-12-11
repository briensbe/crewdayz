import { WritableSignal, effect, inject } from '@angular/core';
import { FilterState } from '../app/shared/filters/filters.component';
import { ScreenId } from '../app/models/preferences.model';
import { PreferencesService, deepEqual } from '../app/services/preferences.service';
import { storageSignal } from './storage-signal';

/**
 * Creates a filter WritableSignal backed by localStorage for in-session persistence,
 * and automatically hydrates the screen's saved default filter from PreferencesService
 * when localStorage had no prior entry (e.g. after a GPO cleanup).
 */
export function screenFilterSignal(
  storageKey: string,
  screenId: ScreenId,
  initialValue: FilterState
): WritableSignal<FilterState> {
  const hadLocalStorageAtInit =
    typeof localStorage !== 'undefined' && localStorage.getItem(storageKey) !== null;

  let preferencesService: PreferencesService | null = null;
  try {
    preferencesService = inject(PreferencesService, { optional: true });
  } catch {
    // Outside injection context
  }

  const filterSignal = storageSignal<FilterState>(storageKey, initialValue);

  if (!hadLocalStorageAtInit && preferencesService) {
    let hydrated = false;
    effect(() => {
      if (hydrated || !preferencesService?.isLoaded()) {
        return;
      }
      hydrated = true;

      const savedDefault = preferencesService.getScreenDefaultFilter(screenId);
      if (savedDefault && deepEqual(filterSignal(), initialValue)) {
        filterSignal.set({
          ...initialValue,
          ...structuredClone(savedDefault),
          search: '',
        });
      }
    });
  }

  return filterSignal;
}
