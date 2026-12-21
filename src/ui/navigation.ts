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

/** An item in the mobile bottom tab bar: nav key plus a glyph icon. */
export interface BottomNavItem extends NavItem {
  /** A single-glyph icon shown above the label on small screens. */
  icon: string;
}

/**
 * The most-used views, surfaced in the fixed bottom tab bar on phones so the
 * app can be driven one-handed. Kept to five finger-sized targets; the full
 * set stays reachable from the top navigation.
 */
export const BOTTOM_NAV_ITEMS: BottomNavItem[] = [
  { key: "dashboard", label: "Dashboard", icon: "⌂" },
  { key: "calendar", label: "Calendar", icon: "▦" },
  { key: "strength", label: "Strength", icon: "🏋" },
  { key: "running", label: "Running", icon: "🏃" },
  { key: "stats", label: "Statistics", icon: "📊" },
];
