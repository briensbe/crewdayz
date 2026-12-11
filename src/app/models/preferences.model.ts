import { ThemePreference } from '../services/theme.service';

export type ScreenId = 'monthly' | 'annual' | 'employeeList' | 'dashboard';

export type NameDisplayFormat = 'last_first' | 'first_last';

export interface SavedFilterState {
  employees?: string[];
  pinnedEmployees?: string[];
  service: string[];
  team: string[];
  work_site: string[];
  contract_type: string[];
  profile?: string[];
  onlyActive?: boolean;
}

export interface ScreenPreferences {
  nameDisplayFormat?: NameDisplayFormat;
  showExtraColumns?: boolean;
  sortField?: string;
  sortDirection?: 'asc' | 'desc';
  defaultFilters?: SavedFilterState;
}

export interface UserHintsPreferences {
  savedFiltersTipDismissed?: boolean;
}

export interface UserPreferences {
  theme?: ThemePreference;
  columnWidths?: {
    annualNameCol?: number;
    monthlyNameCol?: number;
    employeeNameCol?: number;
    [key: string]: number | undefined;
  };
  releaseNotes?: {
    lastSeenVersion?: string;
  };
  hints?: UserHintsPreferences;
  screens?: {
    monthly?: ScreenPreferences;
    annual?: ScreenPreferences;
    employeeList?: ScreenPreferences;
    dashboard?: ScreenPreferences;
    [key: string]: ScreenPreferences | undefined;
  };
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  theme: 'system',
  columnWidths: {},
  releaseNotes: {},
  hints: {},
  screens: {},
};
