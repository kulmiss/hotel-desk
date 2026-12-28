export const ACTIONS = [["view", "View"], ["add", "Add"], ["edit", "Edit"], ["del", "Delete"]] as const;
export type Action = (typeof ACTIONS)[number][0];

/** Every permission the superadmin can switch, and which actions each one has. */
export const MODULES = {
  Dashboard: ["view"],
  "Stay View": ["view"],
  "Rooms View": ["view"],
  Reservation: ["view", "add", "edit", "del"],
  Payments: ["view", "add"],
  Guests: ["view", "edit"],
  Reports: ["view"],
  Expenses: ["view", "add"],
  Logs: ["view"],
  Staff: ["view"],
  "Room Types": ["view", "add", "edit", "del"],
  Analytics: ["view"],
} as const satisfies Record<string, readonly Action[]>;

export type Module = keyof typeof MODULES;
export const MODULE_NAMES = Object.keys(MODULES) as Module[];
export type Permissions = Partial<Record<Module, Action[]>>;

export function allows(p: Permissions, module: Module, action: Action = "view") {
  return p[module]?.includes(action) ?? false;
}

export const ALL_PERMISSIONS: Permissions = Object.fromEntries(
  MODULE_NAMES.map((m) => [m, [...MODULES[m]]]),
);

/** Drops anything unknown, and gives View to every screen that has another action. */
export function cleanPermissions(input: Record<string, readonly string[]>): Permissions {
  const out: Permissions = {};
  for (const m of MODULE_NAMES) {
    const on = MODULES[m].filter((a) => input[m]?.includes(a)) as Action[];
    if (!on.length) continue;
    out[m] = on.includes("view") ? on : ["view", ...on];
  }
  return out;
}

export type Screen = { path: string; label: string; module: Module; icon: string; group: "PMS" | "Analytics" };
export const SCREENS: Screen[] = [
  { path: "dashboard", label: "Dashboard", module: "Dashboard", icon: "dash", group: "PMS" },
  { path: "stay-view", label: "Stay View", module: "Stay View", icon: "bed", group: "PMS" },
  { path: "rooms-view", label: "Rooms View", module: "Rooms View", icon: "cal", group: "PMS" },
  { path: "reservation", label: "Reservation", module: "Reservation", icon: "plus", group: "PMS" },
  { path: "guests", label: "Guests", module: "Guests", icon: "id", group: "PMS" },
  { path: "reports", label: "Reports", module: "Reports", icon: "doc", group: "PMS" },
  { path: "expenses", label: "Expenses", module: "Expenses", icon: "cash", group: "PMS" },
  { path: "logs", label: "Logs", module: "Logs", icon: "doc", group: "PMS" },
  { path: "staff", label: "Staff", module: "Staff", icon: "people", group: "PMS" },
  { path: "room-types", label: "Room Types", module: "Room Types", icon: "tag", group: "PMS" },
  { path: "analytics/performance", label: "Hotel Performance", module: "Analytics", icon: "line", group: "Analytics" },
  { path: "analytics/trends", label: "Trend Analysis", module: "Analytics", icon: "dash", group: "Analytics" },
];
export const screensFor = (p: Permissions) => SCREENS.filter((s) => allows(p, s.module));
