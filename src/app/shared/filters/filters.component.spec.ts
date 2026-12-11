import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { signal, WritableSignal } from '@angular/core';
import { vi } from 'vitest';
import { FiltersComponent, FilterState } from './filters.component';
import { Employee } from '../../models/types';
import {
  DEFAULT_USER_PREFERENCES,
  SavedFilterState,
  ScreenId,
  UserPreferences,
} from '../../models/preferences.model';
import { PreferencesService } from '../../services/preferences.service';
import { ToastService } from '../../services/toast.service';

describe('FiltersComponent', () => {
  let component: FiltersComponent;
  let fixture: ComponentFixture<FiltersComponent>;

  const mockEmployees: Employee[] = [
    {
      id: 'emp-1',
      first_name: 'Jean',
      last_name: 'Dupont',
      company_name: 'Acme Corp',
      service: 'IT',
      team: 'Dev',
      work_site: 'Paris',
      contract_type: 'Interne',
      profile: 'Senior',
      created_at: '2026-01-01',
    },
    {
      id: 'emp-2',
      first_name: 'Alice',
      last_name: 'Martin',
      company_name: 'Globex',
      service: 'Marketing',
      team: 'Growth',
      work_site: 'Lyon',
      contract_type: 'Externe',
      profile: 'Lead',
      created_at: '2026-01-01',
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FiltersComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(FiltersComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('employees', mockEmployees);
    fixture.componentRef.setInput('services', ['IT', 'Marketing']);
    fixture.componentRef.setInput('teams', ['Dev', 'Growth']);
    fixture.componentRef.setInput('workSites', ['Paris', 'Lyon']);
    fixture.componentRef.setInput('contractTypes', ['Interne', 'Externe']);
    fixture.componentRef.setInput('profiles', ['Senior', 'Lead']);
    fixture.detectChanges();
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
    expect(component.hasOpenDropdown()).toBe(false);
  });

  it('should open and close dropdown on toggleDropdown', () => {
    const event = new MouseEvent('click');
    component.toggleDropdown('service', event);
    expect(component.activeDropdown()).toBe('service');
    expect(component.openServiceDropdown()).toBe(true);
    expect(component.hasOpenDropdown()).toBe(true);

    // Toggling the same dropdown closes it
    component.toggleDropdown('service', event);
    expect(component.activeDropdown()).toBeNull();
    expect(component.openServiceDropdown()).toBe(false);
    expect(component.hasOpenDropdown()).toBe(false);
  });

  it('should ensure mutually exclusive open dropdowns (only one open at a time)', () => {
    const event = new MouseEvent('click');
    component.toggleDropdown('service', event);
    expect(component.activeDropdown()).toBe('service');
    expect(component.openServiceDropdown()).toBe(true);

    component.toggleDropdown('team', event);
    expect(component.activeDropdown()).toBe('team');
    expect(component.openServiceDropdown()).toBe(false);
    expect(component.openTeamDropdown()).toBe(true);
  });

  it('should close any open dropdown when ESC key is pressed on the document', () => {
    component.toggleDropdown('employee', new MouseEvent('click'));
    expect(component.hasOpenDropdown()).toBe(true);

    const escapeEvent = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(escapeEvent);
    fixture.detectChanges();

    expect(component.activeDropdown()).toBeNull();
    expect(component.hasOpenDropdown()).toBe(false);
    expect(component.openEmployeeDropdown()).toBe(false);
  });

  it('should close dropdown when ESC is pressed on any of the filter types', () => {
    const dropdownTypes: Array<'employee' | 'pinned' | 'service' | 'team' | 'work_site' | 'contract_type'> = [
      'employee',
      'pinned',
      'service',
      'team',
      'work_site',
      'contract_type',
    ];

    for (const type of dropdownTypes) {
      component.toggleDropdown(type, new MouseEvent('click'));
      expect(component.activeDropdown()).toBe(type);

      const escapeEvent = new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      });
      document.dispatchEvent(escapeEvent);
      expect(component.activeDropdown()).toBeNull();
    }
  });

  it('should close open dropdown when clicking outside', () => {
    component.toggleDropdown('work_site', new MouseEvent('click'));
    expect(component.activeDropdown()).toBe('work_site');

    // Simulate click outside the component host element
    const outsideClick = new MouseEvent('click', { bubbles: true });
    document.body.dispatchEvent(outsideClick);
    fixture.detectChanges();

    expect(component.activeDropdown()).toBeNull();
  });

  it('should close open dropdown when clicking beside it inside the filter card', () => {
    component.toggleDropdown('service', new MouseEvent('click'));
    fixture.detectChanges();
    expect(component.activeDropdown()).toBe('service');

    // Click on the search input inside the filters card
    const searchInput = fixture.debugElement.query(By.css('.header-search-input'));
    expect(searchInput).toBeTruthy();
    searchInput.nativeElement.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();

    expect(component.activeDropdown()).toBeNull();
  });

  it('should keep dropdown open when clicking inside the dropdown menu', () => {
    component.toggleDropdown('service', new MouseEvent('click'));
    fixture.detectChanges();
    expect(component.activeDropdown()).toBe('service');

    const dropdownMenu = fixture.debugElement.query(By.css('.filters-dropdown'));
    expect(dropdownMenu).toBeTruthy();
    dropdownMenu.nativeElement.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();

    expect(component.activeDropdown()).toBe('service');
  });

  it('should clear search input when ESC is pressed in the header search input', () => {
    component.search.set('Jean');
    fixture.detectChanges();

    const searchInput = fixture.debugElement.query(By.css('.header-search-input'));
    expect(searchInput).toBeTruthy();

    const escapeEvent = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    searchInput.nativeElement.dispatchEvent(escapeEvent);
    fixture.detectChanges();

    expect(component.search()).toBe('');
  });

  it('should filter employees case-insensitively and accent-insensitively in Collaborateurs dropdown', () => {
    // Upper case search
    component.employeeSearch.set('ALICE');
    let filtered = component.filteredEmployeesForDropdown();
    expect(filtered.length).toBe(1);
    expect(filtered[0].first_name).toBe('Alice');

    // Lower case search
    component.employeeSearch.set('dupont');
    filtered = component.filteredEmployeesForDropdown();
    expect(filtered.length).toBe(1);
    expect(filtered[0].first_name).toBe('Jean');

    // Reversed full name search (first_name last_name)
    component.employeeSearch.set('jean dupont');
    filtered = component.filteredEmployeesForDropdown();
    expect(filtered.length).toBe(1);
    expect(filtered[0].first_name).toBe('Jean');

    // Filter by company (case-insensitive)
    component.employeeSearch.set('GLOBEX');
    filtered = component.filteredEmployeesForDropdown();
    expect(filtered.length).toBe(1);
    expect(filtered[0].first_name).toBe('Alice');
  });

  it('should filter employees case-insensitively and accent-insensitively in Hors filtre dropdown', () => {
    // Upper case search in pinned dropdown
    component.pinnedSearch.set('ALICE');
    let filtered = component.filteredEmployeesForPinnedDropdown();
    expect(filtered.length).toBe(1);
    expect(filtered[0].first_name).toBe('Alice');

    // Reversed name search
    component.pinnedSearch.set('Martin Alice');
    filtered = component.filteredEmployeesForPinnedDropdown();
    expect(filtered.length).toBe(1);
    expect(filtered[0].first_name).toBe('Alice');

    // Company search
    component.pinnedSearch.set('acme');
    filtered = component.filteredEmployeesForPinnedDropdown();
    expect(filtered.length).toBe(1);
    expect(filtered[0].first_name).toBe('Jean');
  });

  it('should toggle selection and emit filterChange', () => {
    let emitted: FilterState | undefined;
    component.filterChange.subscribe((state) => {
      emitted = state;
    });

    const event = { target: { checked: true } } as unknown as Event;
    component.toggleService('IT', event);

    expect(component.selectedService()).toEqual(['IT']);
    expect(emitted?.service).toEqual(['IT']);

    const uncheckEvent = { target: { checked: false } } as unknown as Event;
    component.toggleService('IT', uncheckEvent);

    expect(component.selectedService()).toEqual([]);
    expect(emitted?.service).toEqual([]);
  });

  it('should reset all filters and clear search on resetFilters', () => {
    component.search.set('test');
    component.selectedService.set(['IT']);
    component.selectedTeam.set(['Dev']);

    component.resetFilters();

    expect(component.search()).toBe('');
    expect(component.selectedService()).toEqual([]);
    expect(component.selectedTeam()).toEqual([]);
    expect(component.onlyActive()).toBe(true);
  });
});

describe('FiltersComponent — Saved Default Filters', () => {
  let component: FiltersComponent;
  let fixture: ComponentFixture<FiltersComponent>;
  let prefsSignal: WritableSignal<UserPreferences>;
  let isLoadedSignal: WritableSignal<boolean>;
  let mockPreferencesService: {
    preferences: WritableSignal<UserPreferences>;
    isLoaded: WritableSignal<boolean>;
    setScreenDefaultFilter: ReturnType<typeof vi.fn>;
    clearScreenDefaultFilter: ReturnType<typeof vi.fn>;
    dismissSavedFiltersTip: ReturnType<typeof vi.fn>;
  };
  let mockToastService: {
    success: ReturnType<typeof vi.fn>;
    info: ReturnType<typeof vi.fn>;
  };

  const mockEmployees: Employee[] = [
    {
      id: 'emp-1',
      first_name: 'Jean',
      last_name: 'Dupont',
      company_name: 'Acme Corp',
      service: 'IT',
      team: 'Dev',
      work_site: 'Paris',
      contract_type: 'Interne',
      profile: 'Senior',
      created_at: '2026-01-01',
    },
  ];

  beforeEach(async () => {
    prefsSignal = signal<UserPreferences>(structuredClone(DEFAULT_USER_PREFERENCES));
    isLoadedSignal = signal<boolean>(false);

    mockPreferencesService = {
      preferences: prefsSignal,
      isLoaded: isLoadedSignal,
      setScreenDefaultFilter: vi.fn(async (screenId: ScreenId, filters: SavedFilterState) => {
        prefsSignal.update((current) => ({
          ...current,
          hints: { ...(current.hints || {}), savedFiltersTipDismissed: true },
          screens: {
            ...(current.screens || {}),
            [screenId]: {
              ...(current.screens?.[screenId] || {}),
              defaultFilters: structuredClone(filters),
            },
          },
        }));
      }),
      clearScreenDefaultFilter: vi.fn(async (screenId: ScreenId) => {
        prefsSignal.update((current) => {
          const updatedScreen = { ...(current.screens?.[screenId] || {}) };
          delete updatedScreen.defaultFilters;
          return {
            ...current,
            screens: {
              ...(current.screens || {}),
              [screenId]: updatedScreen,
            },
          };
        });
      }),
      dismissSavedFiltersTip: vi.fn(async () => {
        prefsSignal.update((current) => ({
          ...current,
          hints: { ...(current.hints || {}), savedFiltersTipDismissed: true },
        }));
      }),
    };

    mockToastService = {
      success: vi.fn(),
      info: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [FiltersComponent],
      providers: [
        { provide: PreferencesService, useValue: mockPreferencesService },
        { provide: ToastService, useValue: mockToastService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FiltersComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('screenId', 'monthly');
    fixture.componentRef.setInput('employees', mockEmployees);
    fixture.componentRef.setInput('services', ['IT', 'Marketing']);
    fixture.componentRef.setInput('teams', ['Dev', 'Growth']);
    fixture.componentRef.setInput('workSites', ['Paris', 'Lyon']);
    fixture.componentRef.setInput('profiles', ['Senior']);
    fixture.detectChanges();
  });

  it('should transition through neutral, can_save, aligned and divergent states', async () => {
    expect(component.defaultFilterState()).toBe('neutral');

    // Apply structural filter -> can_save
    component.selectedService.set(['IT']);
    fixture.detectChanges();
    expect(component.defaultFilterState()).toBe('can_save');

    // Save -> aligned
    await component.saveDefaultFilter();
    fixture.detectChanges();
    expect(component.defaultFilterState()).toBe('aligned');
    expect(mockPreferencesService.setScreenDefaultFilter).toHaveBeenCalledTimes(1);
    expect(mockToastService.success).toHaveBeenCalledWith('Filtre par défaut enregistré', 3000);

    // Diverge -> divergent
    component.selectedTeam.set(['Dev']);
    fixture.detectChanges();
    expect(component.defaultFilterState()).toBe('divergent');

    // Update -> aligned + updated toast
    await component.saveDefaultFilter();
    fixture.detectChanges();
    expect(component.defaultFilterState()).toBe('aligned');
    expect(mockToastService.success).toHaveBeenCalledWith('Filtre par défaut mis à jour', 3000);
  });

  it('should exclude free-text search from comparison and persistence', async () => {
    component.search.set('Dupont');
    component.selectedService.set(['IT']);
    await component.saveDefaultFilter();

    const savedPayload = mockPreferencesService.setScreenDefaultFilter.mock.calls[0][1];
    expect('search' in savedPayload).toBe(false);
    expect(component.defaultFilterState()).toBe('aligned');

    // Typing another search term keeps aligned state
    component.search.set('Autre');
    expect(component.defaultFilterState()).toBe('aligned');
  });

  it('should restore saved default filter and clear search on restoreDefaultFilter', async () => {
    component.selectedService.set(['IT']);
    await component.saveDefaultFilter();

    component.search.set('temp');
    component.selectedService.set(['Marketing']);
    expect(component.defaultFilterState()).toBe('divergent');

    let emitted: FilterState | undefined;
    component.filterChange.subscribe((state) => {
      emitted = state;
    });

    component.restoreDefaultFilter();

    expect(component.selectedService()).toEqual(['IT']);
    expect(component.search()).toBe('');
    expect(component.defaultFilterState()).toBe('aligned');
    expect(emitted?.service).toEqual(['IT']);
    expect(emitted?.search).toBe('');
  });

  it('should delete saved default filter without clearing currently applied filters', async () => {
    component.selectedService.set(['IT']);
    await component.saveDefaultFilter();

    await component.clearDefaultFilter();

    expect(mockPreferencesService.clearScreenDefaultFilter).toHaveBeenCalledWith('monthly');
    expect(mockToastService.info).toHaveBeenCalledWith('Filtre par défaut supprimé', 3000);
    expect(component.selectedService()).toEqual(['IT']);
    expect(component.defaultFilterState()).toBe('can_save');
  });

  it('should tolerate obsolete employee IDs or values in saved default filter', () => {
    prefsSignal.set({
      ...DEFAULT_USER_PREFERENCES,
      screens: {
        monthly: {
          defaultFilters: {
            employees: ['deleted-emp-id'],
            pinnedEmployees: ['deleted-pinned-id'],
            service: ['OldService'],
            team: [],
            work_site: [],
            contract_type: [],
            profile: [],
            onlyActive: true,
          },
        },
      },
    });

    fixture.componentRef.setInput('initialFilters', {
      search: '',
      employees: ['deleted-emp-id'],
      pinnedEmployees: ['deleted-pinned-id'],
      service: ['OldService'],
      team: [],
      work_site: [],
      contract_type: [],
      profile: [],
      onlyActive: true,
    });
    fixture.detectChanges();

    expect(component.defaultFilterState()).toBe('aligned');
    expect(component.getEmployeeName('deleted-emp-id')).toBe('deleted-emp-id');
  });

  it('should gate one-time discovery nudge on isLoaded and dismiss permanently', async () => {
    component.selectedService.set(['IT']);
    fixture.detectChanges();

    // Not loaded yet -> no flash!
    expect(component.showDiscoveryNudge()).toBe(false);

    // Preferences loaded -> nudge visible
    isLoadedSignal.set(true);
    fixture.detectChanges();
    expect(component.showDiscoveryNudge()).toBe(true);

    // Dismissed -> hidden forever
    await component.dismissNudge();
    fixture.detectChanges();
    expect(mockPreferencesService.dismissSavedFiltersTip).toHaveBeenCalledTimes(1);
    expect(component.showDiscoveryNudge()).toBe(false);
  });

  it('should sync descending initialFilters updates without re-emitting filterChange', () => {
    const emitSpy = vi.fn();
    component.filterChange.subscribe(emitSpy);

    fixture.componentRef.setInput('initialFilters', {
      search: '',
      employees: [],
      pinnedEmployees: [],
      service: ['IT'],
      team: ['Dev'],
      work_site: [],
      contract_type: [],
      profile: [],
      onlyActive: true,
    });
    fixture.detectChanges();

    expect(component.selectedService()).toEqual(['IT']);
    expect(component.selectedTeam()).toEqual(['Dev']);
    expect(emitSpy).not.toHaveBeenCalled();
  });
});
