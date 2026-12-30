/** The digits that tell two phones apart: 0911 22 33 44 and +251911223344 are the same. */
export const phoneDigits = (p: string) => p.replace(/\D/g, "").slice(-9);

/** The digits to look for when a phone, or a part of one, is typed in a search box. Empty for other words and for short numbers. */
export function phoneQuery(q: string) {
  const d = /^[+\d\s()-]+$/.test(q) ? q.replace(/\D/g, "").replace(/^0+/, "").slice(-9) : "";
  return d.length >= 6 ? d : "";
}
