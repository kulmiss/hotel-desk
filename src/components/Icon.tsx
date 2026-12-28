const PATHS: Record<string, string> = {
  half: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 3v18M15 5v14M18 7.5v9",
  cashbox: "M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
  wide: "M4 5v14M12 5v14M20 5v14",
  thin: "M3 5v14M7.5 5v14M12 5v14M16.5 5v14M21 5v14",
  key: "M7.5 19a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9M10.700 11.300L20 3M15.5 7l3 3",
  power: "M12 3v9M6.5 7a8 8 0 1 0 11 0",
  cal: "M4 6h16v14H4zM4 11h16M8 3v5M16 3v5",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2",
  tag: "M4 4h8l8 8-8 8-8-8zM8.5 8.5h.01",
  dash: "M4 20V10M10 20V4M16 20v-8M22 20H2",
  bed: "M3 18v-6h18v6M3 12V6M21 18v2M3 18v2M7 12V9h6v3",
  grid: "M4 4h16v16H4zM4 10h16M10 4v16",
  plus: "M12 5v14M5 12h14",
  id: "M3 5h18v14H3zM8 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4M5 16c1-3 5-3 6 0M14 9h4M14 13h4",
  doc: "M6 3h9l4 4v14H6zM9 12h7M9 16h7",
  cash: "M12 3v18M16 7c-1-2-8-2-8 1s8 3 8 6-7 3-8 1",
  people: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M3 20c0-5 12-5 12 0M16 5a3 3 0 0 1 0 6M18 15c2 1 3 3 3 5",
  line: "M3 20h18M4 15l5-5 4 3 7-8",
  pms: "M4 21V4h10v17M14 9h6v12M8 8h2M8 12h2M8 16h2M2 21h20",
  edit: "M4 20h4L20 8l-4-4L4 16z",
  noshow: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M6 6l12 12",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
  menu: "M4 6h16M4 12h16M4 18h16",
  bell: "M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0",
  refresh: "M20 11a8 8 0 0 0-14-5L4 8M4 4v4h4M4 13a8 8 0 0 0 14 5l2-2M20 20v-4h-4",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M16 16l5 5",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2",
  mail: "M3 6h18v12H3zM3 7l9 6 9-6",
};

export function Icon({ name, size = 16 }: { name: string; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" style={{ flex: "none" }}>
      <path d={PATHS[name]} />
    </svg>
  );
}
