export type NavKey =
  | "dashboard"
  | "calendar"
  | "strength"
  | "running"
  | "simple"
  | "stats"
  | "settings";

export interface NavItem {
  key: NavKey;
  label: string;
}

export const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", label: "Dashboard" },
  { key: "calendar", label: "Calendar" },
  { key: "strength", label: "Strength" },
  { key: "running", label: "Running" },
  { key: "simple", label: "Other Sports" },
  { key: "stats", label: "Statistics" },
  { key: "settings", label: "Settings" },
];
