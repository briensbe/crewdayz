import { Component, inject, signal, computed, OnInit, HostListener, ViewChild, ElementRef, OnDestroy, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  LucideAngularModule,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Info,
  Filter,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Settings,
  Pin,
  X,
  FileDown,
} from 'lucide-angular';
import { EmployeeService } from '../../services/employee.service';
import { AbsenceService } from '../../services/absence.service';
import { SupabaseService } from '../../services/supabase.service';
import { CollaboratorPresenceExportService } from '../../services/collaborator-presence-export.service';
import { ToastService } from '../../services/toast.service';
import { Employee, Absence, CONTRACT_DEFAULT_BALANCES } from '../../models/types';
import { FiltersComponent, FilterState } from '../../shared/filters/filters.component';
import { AbsenceModalComponent, AbsenceSavePayload } from '../../shared/absence-modal/absence-modal.component';
import { storageSignal } from '../../../utils/storage-signal';
import { screenFilterSignal } from '../../../utils/screen-filter-signal';
import { isFrenchPublicHoliday, getFrenchPublicHolidayName } from '../../../utils/holidays';
import { SchoolHolidayService } from '../../services/school-holiday.service';
import { getTeamStyle } from '../../shared/utils/color-utils';
import { normalizeString, matchesEmployeeSearch } from '../../shared/utils/string-utils';
import { ResizableDirective } from '../../shared/directives/resizable.directive';

interface DayColumn {
  date: Date;
  dateStr: string; // YYYY-MM-DD
  dayNum: number;
  dayName: string;
  weekNum: number;
  isWeekend: boolean;
  isHoliday: boolean;
  isWeekEnd: boolean;
  holidayName?: string;
  isToday: boolean;
}

const FRENCH_DAYS = ['Di', 'Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa'];

function getISOWeek(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function getMondayOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayOfWeek = d.getDay();
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  d.setDate(d.getDate() + diffToMonday);
  return d;
}

export type EmployeeSortField = 'name' | 'contract_type' | 'service' | 'team' | 'work_site';

@Component({
  selector: 'app-monthly-view',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, FiltersComponent, AbsenceModalComponent, ResizableDirective],
  templateUrl: './monthly-view.component.html',
  styleUrl: './monthly-view.component.css',
})
export class MonthlyViewComponent implements OnInit, OnDestroy {
  private readonly zone = inject(NgZone);
  private tableBodyListenerCleanup?: () => void;

  @ViewChild('tableBody') set tableBody(elementRef: ElementRef<HTMLTableSectionElement> | undefined) {
    if (this.tableBodyListenerCleanup) {
      this.tableBodyListenerCleanup();
      this.tableBodyListenerCleanup = undefined;
    }
    if (elementRef) {
      this.setupTableBodyListener(elementRef.nativeElement);
    }
  }

  nameColWidth = storageSignal<number>('crewdayz_monthly_name_col_width', 150);
  protected readonly getTeamStyle = getTeamStyle;
  protected readonly isFrenchPublicHoliday = isFrenchPublicHoliday;
  protected readonly getFrenchPublicHolidayName = getFrenchPublicHolidayName;

  // Services
  protected readonly employeeService = inject(EmployeeService);
  protected readonly absenceService = inject(AbsenceService);
  protected readonly supabaseService = inject(SupabaseService);
  protected readonly holidayService = inject(SchoolHolidayService);
  protected readonly exportService = inject(CollaboratorPresenceExportService);
  protected readonly toastService = inject(ToastService);

  // Expose icons
  readonly ChevronLeft = ChevronLeft;
  readonly ChevronRight = ChevronRight;
  readonly MessageSquare = MessageSquare;
  readonly Info = Info;
  readonly Eye = Eye;
  readonly EyeOff = EyeOff;
  readonly ChevronDown = ChevronDown;
  readonly ChevronUp = ChevronUp;
  readonly ArrowUp = ArrowUp;
  readonly ArrowDown = ArrowDown;
  readonly ArrowUpDown = ArrowUpDown;
  readonly Settings = Settings;
  readonly Pin = Pin;
  readonly X = X;
  readonly FileDown = FileDown;

  // Popover State
  showNameFormatPopover = signal<boolean>(false);
  nameDisplayFormat = storageSignal<'last_first' | 'first_last'>('crewdayz_monthly_name_display_format', 'last_first');

  toggleNameFormatPopover(event: MouseEvent) {
    event.stopPropagation();
    this.showNameFormatPopover.update((v) => !v);
  }

  // Legend State
  showLegend = signal<boolean>(false);

  toggleLegend() {
    this.showLegend.set(!this.showLegend());
  }

  // Column Visibility State
  showColumns = storageSignal<boolean>('crewdayz_monthly_show_columns', true);
  showServiceCol = computed(() => this.showColumns());
  showTeamCol = computed(() => this.showColumns());
  showSiteCol = computed(() => this.showColumns());
  showTypeCol = computed(() => this.showColumns());
  showBalanceStartCol = computed(() => this.showColumns());

  toggleColumns() {
    this.showColumns.set(!this.showColumns());
  }

  // Column positions for sticky columns
  teamColLeft = computed(() => {
    let pos = this.nameColWidth();
    if (this.showServiceCol()) pos += 100;
    return `${pos}px`;
  });

  siteColLeft = computed(() => {
    let pos = this.nameColWidth();
    if (this.showServiceCol()) pos += 100;
    if (this.showTeamCol()) pos += 80;
    return `${pos}px`;
  });

  typeColLeft = computed(() => {
    let pos = this.nameColWidth();
    if (this.showServiceCol()) pos += 100;
    if (this.showTeamCol()) pos += 80;
    if (this.showSiteCol()) pos += 90;
    return `${pos}px`;
  });

  balanceStartColLeft = computed(() => {
    let pos = this.nameColWidth();
    if (this.showServiceCol()) pos += 100;
    if (this.showTeamCol()) pos += 80;
    if (this.showSiteCol()) pos += 90;
    if (this.showTypeCol()) pos += 80;
    return `${pos}px`;
  });

  lastVisibleStickyCol = computed(() => {
    if (this.showBalanceStartCol()) return 'balanceStart';
    if (this.showTypeCol()) return 'type';
    if (this.showSiteCol()) return 'site';
    if (this.showTeamCol()) return 'team';
    if (this.showServiceCol()) return 'service';
    return 'name';
  });

  // Calendar State
  currentDate = signal<Date>(new Date());
  months = [
    'Janvier',
    'Février',
    'Mars',
    'Avril',
    'Mai',
    'Juin',
    'Juillet',
    'Août',
    'Septembre',
    'Octobre',
    'Novembre',
    'Décembre',
  ];

  // Filter State
  activeFilters = screenFilterSignal('crewdayz_monthly_view_filters', 'monthly', {
    search: '',
    service: [],
    team: [],
    work_site: [],
    contract_type: [],
    profile: [],
  });

  // Mouse Selection State
  isSelecting = signal(false);
  selectionEmployeeId = signal<string | null>(null);
  selectionStartDayStr = signal<string | null>(null);
  selectionEndDayStr = signal<string | null>(null);
  selectedDays = signal<string[]>([]); // Array of YYYY-MM-DD

  // Modal State
  showModal = signal(false);
  modalEmployeeId = signal('');
  modalInitialDate = signal('');
  modalInitialEndDate = signal('');
  modalExistingAbsence = signal<Absence | null>(null);

  // Pre-indexed absences map: employeeId -> date -> Absence[]
  absencesMap = computed(() => {
    const map = new Map<string, Map<string, Absence[]>>();
    const allAbsences = this.absenceService.absences();
    for (const a of allAbsences) {
      if (!map.has(a.employee_id)) {
        map.set(a.employee_id, new Map<string, Absence[]>());
      }
      const empMap = map.get(a.employee_id)!;
      if (!empMap.has(a.date)) {
        empMap.set(a.date, []);
      }
      empMap.get(a.date)!.push(a);
    }
    return map;
  });

  // Extract unique options for filters
  services = computed(() => {
    const list = this.employeeService.employees().map((e) => e.service);
    return Array.from(new Set(list)).filter(Boolean).sort();
  });

  teams = computed(() => {
    const list = this.employeeService.employees().map((e) => e.team);
    return Array.from(new Set(list)).filter(Boolean).sort();
  });

  workSites = computed(() => {
    const list = this.employeeService.employees().map((e) => e.work_site);
    return Array.from(new Set(list)).filter(Boolean).sort();
  });

  profiles = computed(() => {
    const list = this.employeeService.employees().map((e) => e.profile);
    return Array.from(new Set(list)).filter(Boolean).sort();
  });

  // Calculate year and month numbers
  year = computed(() => this.currentDate().getFullYear());
  month = computed(() => this.currentDate().getMonth());

  // Generate days array for the current month
  daysInMonth = computed<DayColumn[]>(() => {
    const y = this.year();
    const m = this.month();
    const daysCount = new Date(y, m + 1, 0).getDate();
    const list: DayColumn[] = [];
    const today = new Date();
    const todayY = today.getFullYear();
    const todayM = today.getMonth();
    const todayD = today.getDate();

    for (let d = 1; d <= daysCount; d++) {
      const date = new Date(y, m, d);
      // Format as YYYY-MM-DD locally without timezone shift
      const mm = String(m + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      const dateStr = `${y}-${mm}-${dd}`;
      const dayOfWeek = date.getDay();

      list.push({
        date,
        dateStr,
        dayNum: d,
        dayName: FRENCH_DAYS[dayOfWeek],
        weekNum: getISOWeek(date),
        isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
        isHoliday: isFrenchPublicHoliday(date),
        isWeekEnd: dayOfWeek === 0,
        holidayName: getFrenchPublicHolidayName(date) || undefined,
        isToday: y === todayY && m === todayM && d === todayD,
      });
    }
    return list;
  });

  // Calculate weeks in the month for colspan headers
  weeksInMonth = computed<{ weekNum: number; colSpan: number; startDateFormatted: string }[]>(() => {
    const days = this.daysInMonth();
    if (days.length === 0) return [];

    const weeks: { weekNum: number; colSpan: number; startDateFormatted: string }[] = [];
    let currentWeekNum = days[0].weekNum;
    let currentSpan = 0;
    let currentStartDay = days[0];

    for (const day of days) {
      if (day.weekNum === currentWeekNum) {
        currentSpan++;
      } else {
        const monday = getMondayOfWeek(currentStartDay.date);
        const dd = String(monday.getDate()).padStart(2, '0');
        const mm = String(monday.getMonth() + 1).padStart(2, '0');
        weeks.push({
          weekNum: currentWeekNum,
          colSpan: currentSpan,
          startDateFormatted: `${dd}/${mm}`,
        });
        currentWeekNum = day.weekNum;
        currentSpan = 1;
        currentStartDay = day;
      }
    }
    if (currentSpan > 0) {
      const monday = getMondayOfWeek(currentStartDay.date);
      const dd = String(monday.getDate()).padStart(2, '0');
      const mm = String(monday.getMonth() + 1).padStart(2, '0');
      weeks.push({
        weekNum: currentWeekNum,
        colSpan: currentSpan,
        startDateFormatted: `${dd}/${mm}`,
      });
    }
    return weeks;
  });

  // Calculate left sticky columns count for colspan
  leftColsCount = computed(() => {
    let count = 1; // Name is always visible
    if (this.showServiceCol()) count++;
    if (this.showTeamCol()) count++;
    if (this.showSiteCol()) count++;
    if (this.showTypeCol()) count++;
    if (this.showBalanceStartCol()) count++;
    return count;
  });

  // Sort State
  sortField = storageSignal<EmployeeSortField>('crewdayz_monthly_list_sort_field', 'name');
  sortDirection = storageSignal<'asc' | 'desc'>('crewdayz_monthly_list_sort_direction', 'asc');

  toggleSort(field: EmployeeSortField) {
    if (this.sortField() === field) {
      this.sortDirection.set(this.sortDirection() === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortField.set(field);
      this.sortDirection.set('asc');
    }
  }

  matchesStandardFilters(emp: Employee, filters: FilterState): boolean {
    if (filters.employees && filters.employees.length > 0 && !filters.employees.includes(emp.id || '')) return false;
    if (filters.service && filters.service.length > 0 && !filters.service.includes(emp.service)) return false;
    if (filters.team && filters.team.length > 0 && !filters.team.includes(emp.team)) return false;
    if (filters.work_site && filters.work_site.length > 0 && !filters.work_site.includes(emp.work_site)) return false;
    if (
      filters.contract_type &&
      filters.contract_type.length > 0 &&
      !filters.contract_type.includes(emp.contract_type)
    )
      return false;
    if (filters.profile && filters.profile.length > 0 && !filters.profile.includes(emp.profile)) return false;
    return true;
  }

  isHorsFiltre(emp: Employee): boolean {
    const filters = this.activeFilters();
    const isPinned = (filters.pinnedEmployees || []).includes(emp.id || '');
    if (!isPinned) return false;
    return !this.matchesStandardFilters(emp, filters);
  }

  unpinEmployee(empId: string, event?: Event) {
    if (event) {
      event.stopPropagation();
    }
    const current = this.activeFilters();
    const updatedPinned = (current.pinnedEmployees || []).filter((id) => id !== empId);
    this.activeFilters.set({
      ...current,
      pinnedEmployees: updatedPinned,
    });
  }

  // List of filtered employees
  filteredEmployees = computed(() => {
    const filters = this.activeFilters();
    const currentYear = this.year();
    const field = this.sortField();
    const direction = this.sortDirection();

    const list = this.employeeService.employees().filter((emp) => {
      if (filters.onlyActive) {
        // Exclude employees who have not arrived yet relative to this month
        if (emp.arrival_date) {
          const arrParts = emp.arrival_date.split('-');
          const arrYear = parseInt(arrParts[0], 10);
          const arrMonth = parseInt(arrParts[1], 10) - 1;
          if (currentYear < arrYear || (currentYear === arrYear && this.month() < arrMonth)) return false;
        }
        // Exclude employees who departed in a previous month relative to this month
        if (emp.departure_date) {
          const depParts = emp.departure_date.split('-');
          const depYear = parseInt(depParts[0], 10);
          const depMonth = parseInt(depParts[1], 10) - 1;
          if (currentYear > depYear || (currentYear === depYear && this.month() > depMonth)) return false;
        }
      }
      if (filters.search && !matchesEmployeeSearch(emp, filters.search)) {
        return false;
      }
      const isPinned = (filters.pinnedEmployees || []).includes(emp.id || '');
      const matchesStandard = this.matchesStandardFilters(emp, filters);
      return matchesStandard || isPinned;
    });

    return [...list].sort((a, b) => {
      let comparison = 0;
      switch (field) {
        case 'name': {
          const nameA = this.nameDisplayFormat() === 'last_first'
            ? `${a.last_name || ''} ${a.first_name || ''}`.toLowerCase()
            : `${a.first_name || ''} ${a.last_name || ''}`.toLowerCase();
          const nameB = this.nameDisplayFormat() === 'last_first'
            ? `${b.last_name || ''} ${b.first_name || ''}`.toLowerCase()
            : `${b.first_name || ''} ${b.last_name || ''}`.toLowerCase();
          comparison = nameA.localeCompare(nameB, 'fr', { sensitivity: 'base' });
          break;
        }
        case 'contract_type': {
          const valA = `${a.contract_type || ''} ${a.company_name || ''}`.toLowerCase();
          const valB = `${b.contract_type || ''} ${b.company_name || ''}`.toLowerCase();
          comparison = valA.localeCompare(valB, 'fr', { sensitivity: 'base' });
          break;
        }
        case 'service':
          comparison = (a.service || '').localeCompare(b.service || '', 'fr', { sensitivity: 'base' });
          break;
        case 'team':
          comparison = (a.team || '').localeCompare(b.team || '', 'fr', { sensitivity: 'base' });
          break;
        case 'work_site':
          comparison = (a.work_site || '').localeCompare(b.work_site || '', 'fr', { sensitivity: 'base' });
          break;
        default:
          comparison = 0;
      }
      return direction === 'asc' ? comparison : -comparison;
    });
  });

  // Calculate profile availability grouped by profile and week to prevent duplication of profiles
  profileWeeklyAvailability = computed(() => {
    const days = this.daysInMonth();
    const employees = this.filteredEmployees();
    const weeksList = this.weeksInMonth();
    const absMap = this.absencesMap();

    // Group days by weekNum
    const daysByWeek = new Map<number, DayColumn[]>();
    for (const day of days) {
      if (!daysByWeek.has(day.weekNum)) {
        daysByWeek.set(day.weekNum, []);
      }
      daysByWeek.get(day.weekNum)!.push(day);
    }

    // Helper to get absence value on a date
    const getAbsenceVal = (emp: Employee, dateStr: string): number => {
      // If the employee is not yet arrived or has departed on this date, we treat it as 1.0 absence (unavailable)
      if (emp.arrival_date && dateStr < emp.arrival_date) {
        return 1.0;
      }
      if (emp.departure_date && dateStr > emp.departure_date) {
        return 1.0;
      }
      const list = absMap.get(emp.id!)?.get(dateStr) || [];
      let total = 0;
      for (const a of list) {
        if (a.category === 'Formation') continue;
        if (a.period === 'full') {
          total += 1.0;
        } else {
          total += 0.5;
        }
      }
      return Math.min(total, 1.0);
    };

    // Get unique profiles alphabetically
    const profiles = Array.from(new Set(employees.map((e) => e.profile?.trim() || 'Non défini'))).sort();

    const result = profiles.map((profileName) => {
      // For each profile, compute availability for each week
      const weeksData = weeksList.map((w) => {
        const weekDays = daysByWeek.get(w.weekNum) || [];
        const workingDays = weekDays.filter((d) => !d.isWeekend);

        // Group by percentage
        const pctGroup = new Map<number, string[]>();

        const profileEmployees = employees.filter((e) => (e.profile?.trim() || 'Non défini') === profileName);
        for (const emp of profileEmployees) {
          let percentage = 100;
          if (workingDays.length > 0) {
            let totalAbsence = 0;
            for (const day of workingDays) {
              if (day.isHoliday) {
                totalAbsence += 1.0;
              } else {
                totalAbsence += getAbsenceVal(emp, day.dateStr);
              }
            }
            const worked = workingDays.length - totalAbsence;
            percentage = Math.max(0, Math.min(100, Math.round((worked / workingDays.length) * 100)));
          }

          if (!pctGroup.has(percentage)) {
            pctGroup.set(percentage, []);
          }
          pctGroup.get(percentage)!.push(`${(emp.last_name || '').toUpperCase()} ${emp.first_name}`);
        }

        const availabilities = Array.from(pctGroup.entries())
          .map(([percentage, names]) => ({
            percentage,
            count: names.length,
            employeeNames: names.sort(),
          }))
          .sort((a, b) => b.percentage - a.percentage);

        return {
          weekNum: w.weekNum,
          availabilities,
        };
      });

      return {
        profileName,
        weeks: weeksData,
      };
    });

    return result;
  });

  // Calculate the count of active filters
  activeFiltersCount = computed(() => {
    const filters = this.activeFilters();
    let count = 0;
    if (filters.search?.trim()) count++;
    if (filters.service && filters.service.length > 0) count++;
    if (filters.team && filters.team.length > 0) count++;
    if (filters.work_site && filters.work_site.length > 0) count++;
    if (filters.contract_type && filters.contract_type.length > 0) count++;
    return count;
  });

  ngOnInit() {
    this.employeeService.fetchEmployees();
    this.fetchAbsencesForCurrentYear();
  }

  private setupTableBodyListener(tbody: HTMLTableSectionElement) {
    this.zone.runOutsideAngular(() => {
      const handler = (event: MouseEvent) => {
        if (!this.isSelecting()) return;
        const cell = (event.target as HTMLElement).closest('.day-cell');
        if (!cell) return;

        const employeeId = cell.getAttribute('data-employee-id');
        const dateStr = cell.getAttribute('data-date-str');
        if (!employeeId || !dateStr) return;

        if (this.selectionEmployeeId() !== employeeId) return;

        const emp = this.employeeService.employees().find((e) => e.id === employeeId);
        if (emp && this.isEmployeeUnavailable(emp, dateStr)) return;

        if (this.selectionEndDayStr() === dateStr) return;

        this.zone.run(() => {
          this.selectionEndDayStr.set(dateStr);
          this.updateSelectedDaysList();
        });
      };

      tbody.addEventListener('mouseover', handler);
      this.tableBodyListenerCleanup = () => tbody.removeEventListener('mouseover', handler);
    });
  }

  ngOnDestroy() {
    if (this.tableBodyListenerCleanup) {
      this.tableBodyListenerCleanup();
    }
  }

  // Fetch absences for current year
  async fetchAbsencesForCurrentYear() {
    await this.absenceService.fetchAbsencesForYear(this.year());
  }

  // Navigate to previous month
  prevMonth() {
    const current = this.currentDate();
    const currentYear = current.getFullYear();
    const newDate = new Date(current.getFullYear(), current.getMonth() - 1, 1);
    this.currentDate.set(newDate);

    // If we transition to a different year, reload absences
    if (newDate.getFullYear() !== currentYear) {
      this.fetchAbsencesForCurrentYear();
    }
  }

  // Navigate to next month
  nextMonth() {
    const current = this.currentDate();
    const currentYear = current.getFullYear();
    const newDate = new Date(current.getFullYear(), current.getMonth() + 1, 1);
    this.currentDate.set(newDate);

    // If we transition to a different year, reload absences
    if (newDate.getFullYear() !== currentYear) {
      this.fetchAbsencesForCurrentYear();
    }
  }

  handleFilterChange(newFilters: FilterState) {
    this.activeFilters.set(newFilters);
  }

  // Get employee absences in the selected month
  getAbsenceForCell(employeeId: string, dateStr: string): Absence | null {
    const match = this.absencesMap().get(employeeId)?.get(dateStr) || [];
    // If we have any, return the first one (since constraint ensures uniqueness per period, we just pick the primary or merge)
    return match.length > 0 ? match[0] : null;
  }

  getCategoryLabel(category: string): string {
    switch (category) {
      case 'CP':
        return 'Congé Payé (CP)';
      case 'RTT':
        return 'RTT';
      case 'Maladie':
        return 'Maladie';
      case 'Congé maternité':
        return 'Congé Maternité / Paternité';
      case 'Exceptionnel':
        return 'Congé Exceptionnel';
      case 'Formation':
        return 'Formation';
      case 'Temps partiel':
        return 'Temps partiel';
      case 'Prévisionnel':
        return 'Prévisionnel (Simulation)';
      case 'Autre':
        return 'Absence';
      default:
        return category;
    }
  }

  // Determine the display value for a cell: 1, 0.5, 0 or empty
  getCellVal(
    employeeId: string,
    dateStr: string,
  ): { val: string; class: string; comment?: string; absence: Absence; tooltip: string } | null {
    const emp = this.employeeService.employees().find((e) => e.id === employeeId);
    if (emp) {
      const isBeforeArrival = emp.arrival_date && dateStr < emp.arrival_date;
      const isAfterDeparture = emp.departure_date && dateStr > emp.departure_date;

      if (isBeforeArrival || isAfterDeparture) {
        const date = new Date(dateStr);
        const dayOfWeek = date.getDay();
        const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
        const isHoliday = isFrenchPublicHoliday(date);
        if (!isWeekend && !isHoliday) {
          const reason = isBeforeArrival
            ? `Arrivée le ${this.formatDepartureDateForTooltip(emp.arrival_date!)}`
            : `Départ le ${this.formatDepartureDateForTooltip(emp.departure_date!)}`;
          return {
            val: 'I',
            class: 'abs-unavailable',
            tooltip: `Indisponible (${reason})`,
            absence: null as any,
          };
        }
      }
    }

    const list = this.absencesMap().get(employeeId)?.get(dateStr) || [];
    if (list.length === 0) return null;

    // Sum periods
    let totalAbsenceVal = 0;
    let category = list[0].category;
    let comment = list
      .map((a) => a.comment)
      .filter(Boolean)
      .join(' | ');

    list.forEach((a) => {
      // Formation counts for 0 in absence
      if (a.category === 'Formation') {
        // Keeps absence value at 0, but registers it as a training event
        return;
      }
      if (a.period === 'full') {
        totalAbsenceVal += 1.0;
      } else {
        totalAbsenceVal += 0.5;
      }
    });

    // Determine category styling
    let catClass = 'abs-other';
    switch (category) {
      case 'CP':
        catClass = 'abs-cp';
        break;
      case 'RTT':
        catClass = 'abs-rtt';
        break;
      case 'Maladie':
        catClass = 'abs-maladie';
        break;
      case 'Congé maternité':
        catClass = 'abs-maternite';
        break;
      case 'Exceptionnel':
        catClass = 'abs-exceptionnel';
        break;
      case 'Formation':
        catClass = 'abs-formation';
        break;
      case 'Temps partiel':
        catClass = 'abs-partiel';
        break;
      case 'Prévisionnel':
        catClass = 'abs-previsionnel';
        break;
    }

    const tooltipParts = list.map((a) => {
      let label = this.getCategoryLabel(a.category);
      if (a.period === 'morning') {
        label += ' (Matin)';
      } else if (a.period === 'afternoon') {
        label += ' (Après-midi)';
      } else {
        label += ' (Journée)';
      }
      if (a.comment) {
        label += ` : ${a.comment}`;
      }
      return label;
    });
    const tooltip = tooltipParts.join('\n');

    return {
      val: category === 'Formation' ? 'F' : String(totalAbsenceVal),
      class: catClass,
      comment: comment || undefined,
      absence: list[0],
      tooltip: tooltip,
    };
  }

  // Calculate beginning of month balance (Initial - used in active year before this month)
  getBeginningBalance(emp: Employee): number {
    const y = this.year();
    const m = this.month();

    // If the employee departed in a previous month, the balance is 0
    if (emp.departure_date) {
      const mm = String(m + 1).padStart(2, '0');
      const firstDayStr = `${y}-${mm}-01`;
      if (emp.departure_date < firstDayStr) {
        return 0;
      }
    }

    const balance = emp.cd_employee_balances?.find((b) => b.year === y);
    const defaults =
      emp.contract_type === 'Interne' ? CONTRACT_DEFAULT_BALANCES.Interne : CONTRACT_DEFAULT_BALANCES.Externe;

    const initialCp = balance ? balance.initial_cp : defaults.initial_cp;
    const initialRtt = balance ? balance.initial_rtt : defaults.initial_rtt;
    const initialExceptional = balance ? balance.initial_exceptional : defaults.initial_exceptional;
    const initial = initialCp + initialRtt + initialExceptional;

    // Start of current month date limit
    const startOfSelectedMonth = new Date(y, m, 1);

    // Sum all eligible absences before the start of this month (all except Formation)
    const mm = String(m + 1).padStart(2, '0');
    const startOfSelectedMonthStr = `${y}-${mm}-01`;
    const empMap = this.absencesMap().get(emp.id!);
    let used = 0;
    if (empMap) {
      for (const [dateStr, list] of empMap.entries()) {
        if (dateStr >= startOfSelectedMonthStr) continue;
        if (!dateStr.startsWith(`${y}-`)) continue;
        for (const a of list) {
          if (a.category === 'Formation') continue;
          used += a.period === 'full' ? 1.0 : 0.5;
        }
      }
    }

    return initial - used;
  }

  // Calculate end of month balance (Beginning balance - used in selected month)
  getEndingBalance(emp: Employee): number {
    const y = this.year();
    const m = this.month();

    // If the employee departs in this month or has already departed, the balance is 0
    if (emp.departure_date) {
      const totalDays = new Date(y, m + 1, 0).getDate();
      const mm = String(m + 1).padStart(2, '0');
      const lastDayStr = `${y}-${mm}-${String(totalDays).padStart(2, '0')}`;
      if (emp.departure_date <= lastDayStr) {
        return 0;
      }
    }

    const startBalance = this.getBeginningBalance(emp);

    // Sum eligible absences in the selected month (all except Formation)
    const mm = String(m + 1).padStart(2, '0');
    const monthPrefix = `${y}-${mm}-`;
    const empMap = this.absencesMap().get(emp.id!);
    let usedInMonth = 0;
    if (empMap) {
      for (const [dateStr, list] of empMap.entries()) {
        if (!dateStr.startsWith(monthPrefix)) continue;
        for (const a of list) {
          if (a.category === 'Formation') continue;
          usedInMonth += a.period === 'full' ? 1.0 : 0.5;
        }
      }
    }

    return startBalance - usedInMonth;
  }

  // Calculate actual worked days in the month (Mon-Fri business days minus absences)
  getWorkedDays(emp: Employee): number {
    const y = this.year();
    const m = this.month();
    const totalDays = new Date(y, m + 1, 0).getDate();
    let businessDaysCount = 0;

    // Count standard Mon-Fri business days in this month (excluding holidays and days before arrival / after departure)
    for (let d = 1; d <= totalDays; d++) {
      const date = new Date(y, m, d);
      const mm = String(m + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      const dateStr = `${y}-${mm}-${dd}`;

      if (emp.arrival_date && dateStr < emp.arrival_date) {
        continue;
      }
      if (emp.departure_date && dateStr > emp.departure_date) {
        continue;
      }

      const dayOfWeek = date.getDay();
      if (dayOfWeek !== 0 && dayOfWeek !== 6 && !isFrenchPublicHoliday(date)) {
        businessDaysCount++;
      }
    }

    // Count absences that reduce working days (i.e. everything except Formation, on business days and not holidays)
    const mm = String(m + 1).padStart(2, '0');
    const monthPrefix = `${y}-${mm}-`;
    const empMap = this.absencesMap().get(emp.id!);
    let totalAbsenceDays = 0;

    if (empMap) {
      const dateMap = new Map<string, number>();
      for (const [dateStr, list] of empMap.entries()) {
        if (!dateStr.startsWith(monthPrefix)) continue;
        if (emp.arrival_date && dateStr < emp.arrival_date) continue;
        if (emp.departure_date && dateStr > emp.departure_date) continue;

        const absDate = new Date(dateStr);
        const dayOfWeek = absDate.getDay();
        if (dayOfWeek === 0 || dayOfWeek === 6 || isFrenchPublicHoliday(absDate)) continue;

        for (const a of list) {
          if (a.category === 'Formation') continue;
          const current = dateMap.get(dateStr) || 0;
          dateMap.set(dateStr, current + (a.period === 'full' ? 1.0 : 0.5));
        }
      }
      dateMap.forEach((val) => {
        totalAbsenceDays += Math.min(val, 1.0); // Caps at 1.0 day of absence per calendar date
      });
    }

    const worked = businessDaysCount - totalAbsenceDays;
    return Math.max(worked, 0);
  }

  isEmployeeUnavailable(emp: Employee, dateStr: string): boolean {
    const isBeforeArrival = !!(emp.arrival_date && dateStr < emp.arrival_date);
    const isAfterDeparture = !!(emp.departure_date && dateStr > emp.departure_date);
    return isBeforeArrival || isAfterDeparture;
  }

  formatDepartureDateForTooltip(dateStr: string): string {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return dateStr;
  }

  // ----------------------------------------------------
  // Drag Selection Handlers
  // ----------------------------------------------------

  private readOnlyToastShown = false;

  private notifyReadOnlyOnce(): void {
    if (this.readOnlyToastShown) {
      return;
    }
    this.readOnlyToastShown = true;
    this.toastService.info('Mode lecture seule : la saisie d’absences est réservée aux profils éditeurs.');
  }

  onCellMouseDown(employeeId: string, dateStr: string, event: MouseEvent) {
    if (this.supabaseService.isReadOnly()) {
      this.notifyReadOnlyOnce();
      return;
    }
    if (event.button !== 0) return; // Only left click

    this.isSelecting.set(true);
    this.selectionEmployeeId.set(employeeId);
    this.selectionStartDayStr.set(dateStr);
    this.selectionEndDayStr.set(dateStr);
    this.updateSelectedDaysList();
  }

  // cell hover is delegated via event delegation in ngAfterViewInit

  @HostListener('document:keydown.escape')
  onEscapeKeydown() {
    this.showNameFormatPopover.set(false);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (!target.closest('.name-format-popover-container')) {
      this.showNameFormatPopover.set(false);
    }
  }

  @HostListener('document:mouseup')
  onMouseUp() {
    if (!this.isSelecting()) return;

    const empId = this.selectionEmployeeId();
    const startStr = this.selectionStartDayStr();
    const endStr = this.selectionEndDayStr();

    this.isSelecting.set(false);

    if (empId && startStr && endStr) {
      if (startStr === endStr) {
        // Single cell clicked: if it already has an absence, open edit modal; otherwise, open add modal
        const existing = this.getAbsenceForCell(empId, startStr);
        if (existing) {
          this.openEditAbsenceModal(empId, existing);
        } else {
          this.openAddAbsenceModal(empId, startStr, startStr);
        }
      } else {
        // Multi-cell selection: open add modal for the whole range to overwrite/declare absences
        const start = new Date(startStr);
        const end = new Date(endStr);

        const actualStartStr = start < end ? startStr : endStr;
        const actualEndStr = start < end ? endStr : startStr;

        this.openAddAbsenceModal(empId, actualStartStr, actualEndStr);
      }
    }

    this.selectionEmployeeId.set(null);
    this.selectionStartDayStr.set(null);
    this.selectionEndDayStr.set(null);
    this.selectedDays.set([]);
  }

  private updateSelectedDaysList() {
    const empId = this.selectionEmployeeId();
    const startStr = this.selectionStartDayStr();
    const endStr = this.selectionEndDayStr();

    if (!empId || !startStr || !endStr) {
      this.selectedDays.set([]);
      return;
    }

    const emp = this.employeeService.employees().find((e) => e.id === empId);

    const start = new Date(startStr);
    const end = new Date(endStr);
    const sDate = start < end ? start : end;
    const eDate = start < end ? end : start;

    const list: string[] = [];
    const temp = new Date(sDate);
    while (temp <= eDate) {
      const y = temp.getFullYear();
      const mm = String(temp.getMonth() + 1).padStart(2, '0');
      const dd = String(temp.getDate()).padStart(2, '0');
      const dateStr = `${y}-${mm}-${dd}`;

      const dayOfWeek = temp.getDay();
      const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
      const isHoliday = isFrenchPublicHoliday(temp);
      const isUnavailable = !!(
        emp &&
        ((emp.arrival_date && dateStr < emp.arrival_date) || (emp.departure_date && dateStr > emp.departure_date))
      );

      if (!isWeekend && !isHoliday && !isUnavailable) {
        list.push(dateStr);
      }
      temp.setDate(temp.getDate() + 1);
    }
    this.selectedDays.set(list);
  }

  isCellSelected(employeeId: string, dateStr: string): boolean {
    return this.isSelecting() && this.selectionEmployeeId() === employeeId && this.selectedDays().includes(dateStr);
  }

  // ----------------------------------------------------
  // Modal Handlers
  // ----------------------------------------------------

  openAddAbsenceModal(employeeId: string, startDateStr: string, endDateStr?: string) {
    if (this.supabaseService.isReadOnly()) {
      this.notifyReadOnlyOnce();
      return;
    }
    this.modalEmployeeId.set(employeeId);
    this.modalInitialDate.set(startDateStr);
    this.modalInitialEndDate.set(endDateStr || '');
    this.modalExistingAbsence.set(null);
    this.showModal.set(true);
  }

  openEditAbsenceModal(employeeId: string, absence: Absence) {
    if (this.supabaseService.isReadOnly()) {
      this.notifyReadOnlyOnce();
      return;
    }
    this.modalEmployeeId.set(employeeId);
    this.modalInitialDate.set(absence.date);
    this.modalInitialEndDate.set('');
    this.modalExistingAbsence.set(absence);
    this.showModal.set(true);
  }

  async onModalSave(payload: AbsenceSavePayload) {
    this.showModal.set(false);

    // Case 1: Recurring absences generation
    if (payload.isRecurring && payload.recurringDates && payload.recurringDates.length > 0) {
      const absencesToUpsert: Absence[] = payload.recurringDates.map((item) => ({
        employee_id: payload.employee_id,
        date: item.date,
        period: item.period,
        category: payload.category,
        comment: payload.comment || undefined,
      }));

      try {
        await this.absenceService.upsertAbsences(absencesToUpsert, this.year());
        this.toastService.success(
          `${absencesToUpsert.length} absence(s) récurrente(s) enregistrée(s) avec succès.`,
        );
      } catch (err: any) {
        this.toastService.error(`Erreur lors de la sauvegarde récurrente : ${err.message || err}`);
      }
      return;
    }

    // Case 2: Standard single date or range save
    const start = new Date(payload.startDate);
    const end = new Date(payload.endDate);

    const absencesToUpsert: Absence[] = [];
    const datesToDelete: string[] = [];
    const temp = new Date(start);

    while (temp <= end) {
      const y = temp.getFullYear();
      const mm = String(temp.getMonth() + 1).padStart(2, '0');
      const dd = String(temp.getDate()).padStart(2, '0');
      const dateStr = `${y}-${mm}-${dd}`;

      const dayOfWeek = temp.getDay();
      const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
      const isHoliday = isFrenchPublicHoliday(temp);
      const isMultiSelect = payload.startDate !== payload.endDate;

      if (isMultiSelect && (isWeekend || isHoliday)) {
        temp.setDate(temp.getDate() + 1);
        continue;
      }

      datesToDelete.push(dateStr);

      // Determine period for this date
      let period: 'full' | 'morning' | 'afternoon' = 'full';

      if (payload.startDate === payload.endDate) {
        if (payload.startPeriod === 'morning' && payload.endPeriod === 'morning') {
          period = 'morning';
        } else if (payload.startPeriod === 'afternoon' && payload.endPeriod === 'afternoon') {
          period = 'afternoon';
        } else {
          period = 'full';
        }
      } else if (dateStr === payload.startDate) {
        period = payload.startPeriod === 'afternoon' ? 'afternoon' : 'full';
      } else if (dateStr === payload.endDate) {
        period = payload.endPeriod === 'morning' ? 'morning' : 'full';
      }

      absencesToUpsert.push({
        employee_id: payload.employee_id,
        date: dateStr,
        period,
        category: payload.category,
        comment: payload.comment || undefined,
      });

      temp.setDate(temp.getDate() + 1);
    }

    try {
      await this.absenceService.replaceEmployeeAbsences(
        payload.employee_id,
        datesToDelete,
        absencesToUpsert,
        this.year(),
      );
    } catch (err: any) {
      this.toastService.error(`Erreur lors de la sauvegarde de l'absence : ${err.message || err}`);
    }
  }

  async onModalDelete(payload: {
    employeeId: string;
    dates: { date: string; period: 'full' | 'morning' | 'afternoon' }[];
  }) {
    this.showModal.set(false);
    try {
      await this.absenceService.deleteEmployeeAbsencesForDates(payload.employeeId, payload.dates, this.year());
    } catch (err: any) {
      alert("Erreur lors de la suppression de l'absence : " + err.message);
    }
  }

  async exportCollaborator(emp: Employee, event: MouseEvent) {
    event.stopPropagation();
    await this.exportService.exportCollaboratorMonthlyPresence(emp, this.year(), this.month());
  }
}
