import { num } from "@/lib/money";

export type Series = { name: string; colour: string; values: number[]; line?: boolean };
const short = (v: number) => (v >= 1e6 ? `${num(v / 1e6)}M` : v >= 1000 ? `${num(v / 1000)}k` : String(+v.toFixed(1)));

/** The smallest round number that is not below the highest value. */
export function niceMax(v: number) {
  const p = 10 ** Math.floor(Math.log10(Math.max(1, v)));
  return [1, 2, 3, 4, 5, 6, 8, 10].map((k) => k * p).find((k) => k >= v) ?? p * 10;
}

export function Chart({ title, labels, series, max: fixed, unit = "month", width = 480 }: { title: string; labels: string[]; series: Series[]; max?: number; unit?: string; width?: number }) {
  const max = fixed ?? niceMax(Math.max(0, ...series.flatMap((s) => s.values))), x0 = 66, y0 = 202, high = 188, wide = width - 72;
  const y = (v: number) => y0 - (Math.min(v, max) / max) * high, step = wide / Math.max(1, labels.length), bars = series.filter((s) => !s.line), bar = Math.min(34, (step * 0.72) / Math.max(1, bars.length));
  const every = Math.max(1, Math.ceil(labels.length / (width / 48 - 1)));
  return (
    <section style={{ display: "grid", gap: 6, alignContent: "start", background: "#fff", padding: 12 }}>
      <h2 className="h2">{title}</h2>
      <div className="row" style={{ gap: "6px 16px", fontSize: 14 }}>{series.map((s) => <span key={s.name} className="row" style={{ gap: 6 }}><span style={{ width: 22, height: 12, borderRadius: 3, background: s.colour }} />{s.name}</span>)}</div>
      <svg role="img" aria-label={`${title} by ${unit}`} viewBox={`0 0 ${width} 230`} style={{ width: "100%", height: "auto", display: "block" }}>
        {[0, 1, 2, 3, 4].map((i) => { const v = (max * i) / 4; return <g key={i}><line x1={62} x2={width - 6} y1={y(v)} y2={y(v)} stroke="#eeeff1" /><text x={55} y={y(v) + 4} textAnchor="end" fontSize={13} fill="#5a636d">{short(v)}</text></g>; })}
        {bars.map((s, j) => s.values.map((v, i) => (
          <rect key={`${s.name}-${i}`} x={x0 + step * (i + 0.5) - (bar * bars.length) / 2 + j * bar} y={y(v)} width={Math.max(1.5, bar - 2)} height={Math.max(0, y0 - y(v))} fill={s.colour}><title>{`${labels[i]}: ${num(v)}`}</title></rect>
        )))}
        {series.filter((s) => s.line).map((s) => (
          <g key={s.name}><path d={s.values.map((v, i) => `${i ? "L" : "M"}${(x0 + step * (i + 0.5)).toFixed(1)} ${y(v).toFixed(1)}`).join(" ")} fill="none" stroke={s.colour} strokeWidth={3} strokeLinejoin="round" />
            {s.values.map((v, i) => <circle key={i} cx={x0 + step * (i + 0.5)} cy={y(v)} r={labels.length > 40 ? 2 : 4} fill={s.colour}><title>{`${labels[i]}: ${num(v)}`}</title></circle>)}</g>
        ))}
        {labels.map((t, i) => i % every === 0 && <text key={i} x={x0 + step * (i + 0.5)} y={222} textAnchor="middle" fontSize={13} fill="#5a636d">{t}</text>)}
      </svg>
    </section>
  );
}
