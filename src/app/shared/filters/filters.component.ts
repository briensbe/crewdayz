import {
  Component,
  input,
  output,
  signal,
  computed,
  effect,
  HostListener,
  ElementRef,
  inject,
  WritableSignal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, Search, X, Filter, Pin, Star, RotateCcw } from 'lucide-angular';
import { Employee } from '../../models/types';
import { SavedFilterState, ScreenId } from '../../models/preferences.model';
import { PreferencesService, deepEqual } from '../../services/preferences.service';
import { ToastService } from '../../services/toast.service';
import { matchesEmployeeSearch } from '../utils/string-utils';

export type FilterDropdownType =
  | 'employee'
  | 'pinned'
  | 'service'
  | 'team'
  | 'work_site'
  | 'contract_type'
  | 'profile';

export interface FilterState extends SavedFilterState {
  search: string;
}

export type DefaultFilterUiState = 'neutral' | 'can_save' | 'aligned' | 'divergent';

function normalizeStringList(values?: string[]): string[] {
  if (!values || values.length === 0) {
    return [];
  }
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

export function normalizeSavedFilterState(state?: Partial<SavedFilterState>): SavedFilterState {
  return {
    employees: normalizeStringList(state?.employees),
    pinnedEmployees: normalizeStringList(state?.pinnedEmployees),
    service: normalizeStringList(state?.service),
    team: normalizeStringList(state?.team),
    work_site: normalizeStringList(state?.work_site),
    contract_type: normalizeStringList(state?.contract_type),
    profile: normalizeStringList(state?.profile),
    onlyActive: state?.onlyActive !== undefined ? state.onlyActive : true,
  };
}

export function hasStructuralFilters(state: SavedFilterState): boolean {
  const normalized = normalizeSavedFilterState(state);
  return (
    (normalized.employees?.length ?? 0) > 0 ||
    (normalized.pinnedEmployees?.length ?? 0) > 0 ||
    normalized.service.length > 0 ||
    normalized.team.length > 0 ||
    normalized.work_site.length > 0 ||
    normalized.contract_type.length > 0 ||
    (normalized.profile?.length ?? 0) > 0 ||
    normalized.onlyActive === false
  );
}

export function areSavedFiltersEqual(a?: Partial<SavedFilterState>, b?: Partial<SavedFilterState>): boolean {
  return deepEqual(normalizeSavedFilterState(a), normalizeSavedFilterState(b));
}

@Component({
  selector: 'app-filters',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './filters.component.html',
  styleUrl: './filters.component.css',
})
export class FiltersComponent {
  private elementRef = inject(ElementRef);
  private readonly preferencesService = inject(PreferencesService, { optional: true });
  private readonly toastService = inject(ToastService, { optional: true });

  // Available filter options generated from the dataset
  employees = input<Employee[]>([]);
  services = input<string[]>([]);
  teams = input<string[]>([]);
  workSites = input<string[]>([]);
  contractTypes = input<string[]>(['Interne', 'Externe']);
  profiles = input<string[]>([]);

  // Optional screen identifier to enable explicit default filter persistence
  screenId = input<ScreenId | undefined>(undefined);

  // Initial filter state passed from parent
  initialFilters = input<FilterState>();

  // Emits the filter state whenever it changes
  filterChange = output<FilterState>();

  // Expose icons
  readonly Search = Search;
  readonly X = X;
  readonly Filter = Filter;
  readonly Pin = Pin;
  readonly Star = Star;
  readonly RotateCcw = RotateCcw;

  // Active filter state
  search = signal('');
  selectedEmployees = signal<string[]>([]);
  selectedPinnedEmployees = signal<string[]>([]);
  selectedService = signal<string[]>([]);
  selectedTeam = signal<string[]>([]);
  selectedWorkSite = signal<string[]>([]);
  selectedContractType = signal<string[]>([]);
  selectedProfile = signal<string[]>([]);
  onlyActive = signal(true);

  // Dropdown states managed cleanly via a single source of truth (DRY / Single Responsibility)
  readonly activeDropdown = signal<FilterDropdownType | null>(null);
  readonly hasOpenDropdown = computed(() => this.activeDropdown() !== null);

  readonly openEmployeeDropdown = computed(() => this.activeDropdown() === 'employee');
  readonly openPinnedDropdown = computed(() => this.activeDropdown() === 'pinned');
  readonly openServiceDropdown = computed(() => this.activeDropdown() === 'service');
  readonly openTeamDropdown = computed(() => this.activeDropdown() === 'team');
  readonly openWorkSiteDropdown = computed(() => this.activeDropdown() === 'work_site');
  readonly openContractTypeDropdown = computed(() => this.activeDropdown() === 'contract_type');
  readonly openProfileDropdown = computed(() => this.activeDropdown() === 'profile');

  // Search inputs inside dropdowns
  employeeSearch = signal('');
  pinnedSearch = signal('');

  // Active filter helper labels
  activeFilterLabels = computed(() => {
    const labels: { key: keyof FilterState; label: string; value: string }[] = [];
    if (this.search()) labels.push({ key: 'search', label: 'Recherche', value: this.search() });
    
    if (this.selectedEmployees().length > 0) {
      const names = this.selectedEmployees().map(id => {
        const emp = this.employees().find(e => e.id === id);
        return emp ? `${emp.last_name.toUpperCase()} ${emp.first_name}` : id;
      });
      labels.push({ key: 'employees', label: 'Collaborateurs', value: names.join(', ') });
    }
    
    if (this.selectedService().length > 0)
      labels.push({ key: 'service', label: 'Service', value: this.selectedService().join(', ') });
    if (this.selectedTeam().length > 0)
      labels.push({ key: 'team', label: 'Équipe', value: this.selectedTeam().join(', ') });
    if (this.selectedWorkSite().length > 0)
      labels.push({ key: 'work_site', label: 'Site', value: this.selectedWorkSite().join(', ') });
    if (this.selectedContractType().length > 0)
      labels.push({ key: 'contract_type', label: 'Contrat', value: this.selectedContractType().join(', ') });
    if (this.selectedProfile().length > 0)
      labels.push({ key: 'profile', label: 'Profil', value: this.selectedProfile().join(', ') });
    return labels;
  });

  // Pinned employees helper for badges
  pinnedEmployeeItems = computed(() => {
    return this.selectedPinnedEmployees().map((id) => {
      const emp = this.employees().find((e) => e.id === id);
      return {
        id,
        name: emp ? `${emp.last_name.toUpperCase()} ${emp.first_name}` : id,
      };
    });
  });

  @HostListener('document:keydown.escape', ['$event'])
  onEscapeKeydown(event?: Event) {
    if (this.hasOpenDropdown()) {
      event?.preventDefault();
      event?.stopPropagation();
      this.closeAllDropdowns();
    }
  }

  @HostListener('document:click', ['$event'])
  onClickOutside(event: MouseEvent) {
    if (!this.hasOpenDropdown()) {
      return;
    }

    const target = event.target as Element | null;
    if (!target) {
      this.closeAllDropdowns();
      return;
    }

    const clickedInsideDropdown = target.closest?.('.filters-dropdown');
    const clickedTrigger = target.closest?.('.custom-select-trigger');

    if (!clickedInsideDropdown && !clickedTrigger) {
      this.closeAllDropdowns();
    }
  }

  closeAllDropdowns() {
    if (this.activeDropdown() !== null) {
      this.activeDropdown.set(null);
      this.employeeSearch.set('');
      this.pinnedSearch.set('');
    }
  }

  toggleDropdown(dropdown: FilterDropdownType, event?: Event) {
    event?.stopPropagation();
    this.activeDropdown.update((current) => (current === dropdown ? null : dropdown));
    this.employeeSearch.set('');
    this.pinnedSearch.set('');
  }

  clearSearch(event?: Event) {
    if (this.search()) {
      event?.preventDefault();
      event?.stopPropagation();
      this.search.set('');
      this.onFilterChange();
    }
  }

  // Current structural filter state (excluding free-text search)
  readonly currentSavedFilterState = computed<SavedFilterState>(() => ({
    employees: this.selectedEmployees(),
    pinnedEmployees: this.selectedPinnedEmployees(),
    service: this.selectedService(),
    team: this.selectedTeam(),
    work_site: this.selectedWorkSite(),
    contract_type: this.selectedContractType(),
    profile: this.selectedProfile(),
    onlyActive: this.onlyActive(),
  }));

  // Saved default filter for the active screen from PreferencesService
  readonly savedDefaultFilter = computed<SavedFilterState | undefined>(() => {
    const id = this.screenId();
    if (!id || !this.preferencesService) {
      return undefined;
    }
    return this.preferencesService.preferences().screens?.[id]?.defaultFilters;
  });

  // 4-state machine for the default filter control
  readonly defaultFilterState = computed<DefaultFilterUiState>(() => {
    const id = this.screenId();
    if (!id || !this.preferencesService) {
      return 'neutral';
    }

    const saved = this.savedDefaultFilter();
    const current = this.currentSavedFilterState();

    if (saved) {
      return areSavedFiltersEqual(current, saved) ? 'aligned' : 'divergent';
    }

    return hasStructuralFilters(current) ? 'can_save' : 'neutral';
  });

  // One-time discovery nudge (shown only after remote preferences have loaded to prevent GPO flash)
  readonly showDiscoveryNudge = computed<boolean>(() => {
    const id = this.screenId();
    if (!id || !this.preferencesService) {
      return false;
    }
    if (!this.preferencesService.isLoaded()) {
      return false;
    }
    if (this.preferencesService.preferences().hints?.savedFiltersTipDismissed) {
      return false;
    }
    return this.defaultFilterState() === 'can_save';
  });

  constructor() {
    effect(() => {
      const initial = this.initialFilters();
      if (!initial) {
        return;
      }
      this.syncFromInput(initial);
    });
  }

  private syncFromInput(initial: FilterState) {
    const nextSearch = initial.search || '';
    const nextEmployees = initial.employees || [];
    const nextPinned = initial.pinnedEmployees || [];
    const nextService = initial.service || [];
    const nextTeam = initial.team || [];
    const nextWorkSite = initial.work_site || [];
    const nextContractType = initial.contract_type || [];
    const nextProfile = initial.profile || [];
    const nextOnlyActive = initial.onlyActive !== undefined ? initial.onlyActive : true;

    if (this.search() !== nextSearch) this.search.set(nextSearch);
    if (!deepEqual(this.selectedEmployees(), nextEmployees)) this.selectedEmployees.set([...nextEmployees]);
    if (!deepEqual(this.selectedPinnedEmployees(), nextPinned)) this.selectedPinnedEmployees.set([...nextPinned]);
    if (!deepEqual(this.selectedService(), nextService)) this.selectedService.set([...nextService]);
    if (!deepEqual(this.selectedTeam(), nextTeam)) this.selectedTeam.set([...nextTeam]);
    if (!deepEqual(this.selectedWorkSite(), nextWorkSite)) this.selectedWorkSite.set([...nextWorkSite]);
    if (!deepEqual(this.selectedContractType(), nextContractType)) this.selectedContractType.set([...nextContractType]);
    if (!deepEqual(this.selectedProfile(), nextProfile)) this.selectedProfile.set([...nextProfile]);
    if (this.onlyActive() !== nextOnlyActive) this.onlyActive.set(nextOnlyActive);
  }

  async saveDefaultFilter() {
    const id = this.screenId();
    if (!id || !this.preferencesService) {
      return;
    }
    const hadSaved = !!this.savedDefaultFilter();
    const payload = normalizeSavedFilterState(this.currentSavedFilterState());
    await this.preferencesService.setScreenDefaultFilter(id, payload);
    this.toastService?.success(
      hadSaved ? 'Filtre par défaut mis à jour' : 'Filtre par défaut enregistré',
      3000
    );
  }

  restoreDefaultFilter() {
    const saved = this.savedDefaultFilter();
    if (!saved) {
      return;
    }
    this.search.set('');
    this.selectedEmployees.set([...(saved.employees || [])]);
    this.selectedPinnedEmployees.set([...(saved.pinnedEmployees || [])]);
    this.selectedService.set([...(saved.service || [])]);
    this.selectedTeam.set([...(saved.team || [])]);
    this.selectedWorkSite.set([...(saved.work_site || [])]);
    this.selectedContractType.set([...(saved.contract_type || [])]);
    this.selectedProfile.set([...(saved.profile || [])]);
    this.onlyActive.set(saved.onlyActive !== undefined ? saved.onlyActive : true);
    this.onFilterChange();
  }

  async clearDefaultFilter() {
    const id = this.screenId();
    if (!id || !this.preferencesService) {
      return;
    }
    await this.preferencesService.clearScreenDefaultFilter(id);
    this.toastService?.info('Filtre par défaut supprimé', 3000);
  }

  async dismissNudge() {
    if (!this.preferencesService) {
      return;
    }
    await this.preferencesService.dismissSavedFiltersTip();
  }

  onFilterChange() {
    this.filterChange.emit({
      search: this.search(),
      employees: this.selectedEmployees(),
      pinnedEmployees: this.selectedPinnedEmployees(),
      service: this.selectedService(),
      team: this.selectedTeam(),
      work_site: this.selectedWorkSite(),
      contract_type: this.selectedContractType(),
      profile: this.selectedProfile(),
      onlyActive: this.onlyActive(),
    });
  }

  private toggleItem(targetSignal: WritableSignal<string[]>, val: string, event: Event) {
    const checked = (event.target as HTMLInputElement).checked;
    targetSignal.update((vals) => (checked ? [...vals, val] : vals.filter((v) => v !== val)));
    this.onFilterChange();
  }

  toggleEmployee(val: string, event: Event) {
    this.toggleItem(this.selectedEmployees, val, event);
  }

  togglePinnedEmployee(val: string, event: Event) {
    this.toggleItem(this.selectedPinnedEmployees, val, event);
  }

  unpinEmployee(id: string) {
    this.selectedPinnedEmployees.update((vals) => vals.filter((v) => v !== id));
    this.onFilterChange();
  }

  clearPinnedEmployees() {
    this.selectedPinnedEmployees.set([]);
    this.onFilterChange();
  }

  getEmployeeName(id: string): string {
    const emp = this.employees().find((e) => e.id === id);
    return emp ? `${emp.last_name.toUpperCase()} ${emp.first_name}` : id;
  }

  private filterEmployees(employees: Employee[], searchTerm: string): Employee[] {
    const trimmed = searchTerm.trim();
    let result = employees;
    if (trimmed) {
      result = employees.filter((emp) => matchesEmployeeSearch(emp, trimmed));
    }
    return [...result].sort((a, b) => {
      const nameA = `${a.last_name} ${a.first_name}`.toLowerCase();
      const nameB = `${b.last_name} ${b.first_name}`.toLowerCase();
      return nameA.localeCompare(nameB);
    });
  }

  filteredEmployeesForDropdown = computed(() =>
    this.filterEmployees(this.employees(), this.employeeSearch())
  );

  filteredEmployeesForPinnedDropdown = computed(() =>
    this.filterEmployees(this.employees(), this.pinnedSearch())
  );

  toggleService(val: string, event: Event) {
    this.toggleItem(this.selectedService, val, event);
  }

  toggleTeam(val: string, event: Event) {
    this.toggleItem(this.selectedTeam, val, event);
  }

  toggleWorkSite(val: string, event: Event) {
    this.toggleItem(this.selectedWorkSite, val, event);
  }

  toggleContractType(val: string, event: Event) {
    this.toggleItem(this.selectedContractType, val, event);
  }

  toggleProfile(val: string, event: Event) {
    this.toggleItem(this.selectedProfile, val, event);
  }

  clearFilter(key: keyof FilterState) {
    if (key === 'search') this.search.set('');
    if (key === 'employees') this.selectedEmployees.set([]);
    if (key === 'pinnedEmployees') this.selectedPinnedEmployees.set([]);
    if (key === 'service') this.selectedService.set([]);
    if (key === 'team') this.selectedTeam.set([]);
    if (key === 'work_site') this.selectedWorkSite.set([]);
    if (key === 'contract_type') this.selectedContractType.set([]);
    if (key === 'profile') this.selectedProfile.set([]);
    if (key === 'onlyActive') this.onlyActive.set(false);
    this.onFilterChange();
  }

  resetFilters() {
    this.search.set('');
    this.selectedEmployees.set([]);
    this.selectedPinnedEmployees.set([]);
    this.selectedService.set([]);
    this.selectedTeam.set([]);
    this.selectedWorkSite.set([]);
    this.selectedContractType.set([]);
    this.selectedProfile.set([]);
    this.onlyActive.set(true);
    this.onFilterChange();
  }
}

