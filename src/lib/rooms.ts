/** Reads "101-110, 201" into numbers. Returns null when the text is not valid. */
export function parseRooms(text: string): number[] | null {
  const out = new Set<number>();
  // phones type a long dash, and people put spaces around it
  for (const part of text.replace(/\s*[-\u2013\u2014]\s*/g, "-").split(/[,\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d{1,6})(?:-(\d{1,6}))?$/);
    if (!m) return null;
    const a = +m[1], z = +(m[2] ?? m[1]);
    if (a < 1 || z < a || z - a > 200) return null;
    for (let i = a; i <= z; i++) out.add(i);
  }
  return out.size ? [...out].sort((a, b) => a - b) : null;
}

/** The opposite: [101, 102, 103, 201] becomes "101-103, 201". */
export function showRooms(numbers: number[]) {
  const s = [...numbers].sort((a, b) => a - b), out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (s[j + 1] === s[j] + 1) j++;
    out.push(j - i >= 2 ? `${s[i]}-${s[j]}` : s.slice(i, j + 1).join(", "));
    i = j;
  }
  return out.join(", ");
}
export const floorOf = (n: number) => Math.floor(n / 100);
