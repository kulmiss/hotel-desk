"use client";
import { unstable_isUnrecognizedActionError as isOldPage, usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode, type WheelEvent } from "react";
import type { Result } from "@/lib/result";

// ----- one form field

export type Option = string | { value: string; label: string };
export type FieldDef = {
  key: string; label: string; kind?: "text" | "date" | "number" | "email" | "tel" | "password" | "select" | "check";
  options?: readonly Option[]; placeholder?: string; disabled?: boolean; list?: string; autoComplete?: string; required?: boolean;
};
export type Values = Record<string, string | boolean>;

/** Scrolling down to the button must not change the amount under the mouse. */
const leave = (e: WheelEvent<HTMLInputElement>) => e.currentTarget.blur();

export function Field({ def: d, value, onChange }: { def: FieldDef; value: string | boolean | undefined; onChange: (v: string | boolean) => void }) {
  if (d.kind === "check") {
    return <label className="check"><input type="checkbox" checked={!!value} disabled={d.disabled} onChange={(e) => onChange(e.target.checked)} />{d.label}</label>;
  }
  const common = { className: "in", value: String(value ?? ""), disabled: d.disabled, required: d.required };
  return (
    <label className="fl">{d.label}
      {d.kind === "select" ? (
        <select {...common} onChange={(e) => onChange(e.target.value)}>
          {d.options?.map((o) => (typeof o === "string" ? { value: o, label: o } : o)).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : (
        <input {...common} type={d.kind ?? "text"} placeholder={d.placeholder} list={d.list} autoComplete={d.autoComplete ?? "off"}
          {...(d.kind === "number" ? { step: "any", min: 0, inputMode: "decimal" as const, onWheel: leave } : {})} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}
export function Fields({ defs, values, set, width }: { defs: FieldDef[]; values: Values; set: (key: string, v: string | boolean) => void; width?: number }) {
  return (
    <div className="fields" style={width ? { ["--w" as string]: `${width}px` } : undefined}>
      {defs.map((d) => <Field key={d.key} def={d} value={values[d.key]} onChange={(v) => set(d.key, v)} />)}
    </div>
  );
}

// ----- windows

export function Dialog({ label, onClose, children, width = 600, light, className = "dlg", outside }: {
  label: string; onClose: () => void; children: ReactNode; width?: number; light?: boolean; className?: string; outside?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // closing it before it leaves the page gives the focus back to the button that opened it
  useLayoutEffect(() => { const d = ref.current!; d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} className={`veil${light ? " light" : ""}`} aria-label={label} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (outside && e.target === e.currentTarget) onClose(); }}>
      <div className={className} style={{ maxWidth: width }}>{children}</div>
    </dialog>
  );
}

export type FormSpec = {
  title: string; fields: FieldDef[]; values: Values; note?: string; submitLabel?: string;
  /** Changes other fields while one is typed, like a username made from a name. */
  auto?: (values: Values, key: string) => Values;
  /** "once" stays the same while the window is open, so the server can tell a second try from a second payment. */
  submit: (values: Values, once?: string) => Promise<Result<unknown>> | Result<unknown>;
  /** Loads the open windows again. Also after a refusal, which often means that another person changed something. */
  done?: () => void;
};

function FormDialog({ spec, close }: { spec: FormSpec; close: () => void }) {
  const say = useSay(), [values, setValues] = useState(spec.values), [error, setError] = useState(""), [busy, setBusy] = useState(false), [once] = useState(() => crypto.randomUUID?.());
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const r = await attempt(() => spec.submit(values, once));
    setBusy(false);
    spec.done?.();
    if (!r.ok) return setError(r.error);
    if (r.message) say(r.message);
    close();
  };
  return (
    <Dialog label={spec.title} onClose={close}>
      <form className="stack" onSubmit={submit} noValidate>
        <div className="ph"><h2 className="h1">{spec.title}</h2></div>
        {spec.note && <p className="note">{spec.note}</p>}
        <Fields defs={spec.fields} values={values} set={(key, v) => { setError(""); setValues((o) => { const n = { ...o, [key]: v }; return spec.auto ? spec.auto(n, key) : n; }); }} />
        {error && <p role="alert" className="err">{error}</p>}
        <div className="row end">
          <button type="button" className="btn gray" onClick={close}>Cancel</button>
          <button type="submit" className="btn" disabled={busy}>{busy ? "Saving..." : spec.submitLabel ?? "Submit"}</button>
        </div>
      </form>
    </Dialog>
  );
}

/** A lost connection becomes a message instead of a broken screen. */
export async function attempt<T>(work: () => Promise<Result<T>> | Result<T>): Promise<Result<T>> {
  try {
    return await work();
  } catch (e) {
    if (isOldPage(e)) return { ok: false, error: "The system was updated. Reload this page and try again" };
    return { ok: false, error: "Could not reach the server. Check the internet and try again", lost: true };
  }
}
/** For reading: tries again every 2 seconds until the internet is back, as long as somebody still looks at it. */
export async function keepTrying<T>(work: () => Promise<Result<T>>, wanted: () => boolean, waiting?: () => void): Promise<Result<T>> {
  for (;;) {
    const r = await attempt(work);
    if (r.ok || !r.lost || !wanted()) return r;
    waiting?.();
    await new Promise((ok) => setTimeout(ok, 2000));
    if (!wanted()) return r;
  }
}

// ----- messages and forms, available on every screen

type UI = { say: (message: string) => void; form: (spec: FormSpec) => void };
const Context = createContext<UI | null>(null);
export const useUI = () => useContext(Context)!;
export const useSay = () => useUI().say;

export function UIProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null), [forms, setForms] = useState<{ id: number; spec: FormSpec }[]>([]);
  const next = useRef(0), box = useRef<HTMLDivElement>(null);
  // the browser's Back button closes the windows of the page it leaves
  const path = usePathname(), [shownOn, setShownOn] = useState(path);
  if (path !== shownOn) { setShownOn(path); setForms([]); }
  const say = useCallback((text: string) => setToast({ text, n: ++next.current }), []);
  const form = useCallback((spec: FormSpec) => setForms((f) => [...f, { id: ++next.current, spec }]), []);
  useEffect(() => {
    const el = box.current;
    if (!toast || !el) return;
    // a popover is drawn above every open window; browsers from before 2024 do not have it, and show the message under the window
    const over = typeof el.showPopover === "function", hide = () => { if (!over) el.style.display = "none"; else if (el.matches(":popover-open")) el.hidePopover(); };
    hide();
    if (over) el.showPopover(); else el.style.display = "block";
    const t = setTimeout(hide, 4000);
    return () => clearTimeout(t);
  }, [toast]);
  const ui = useMemo<UI>(() => ({ say, form }), [say, form]);
  return (
    <Context.Provider value={ui}>
      {children}
      {forms.map((f) => <FormDialog key={f.id} spec={f.spec} close={() => setForms((x) => x.filter((y) => y.id !== f.id))} />)}
      <div ref={box} popover="manual" role="status" className="toast" style={toast ? undefined : { display: "none" }}>{toast?.text}</div>
    </Context.Provider>
  );
}

// ----- filters that wait for Submit, then live in the address

export function FilterForm({ fields, values, children, width = 130, submitLabel = "Submit", flat }: {
  fields: FieldDef[]; values: Values; children?: ReactNode; width?: number; submitLabel?: string; flat?: boolean;
}) {
  const [v, setV] = useState(values), id = useId(), now = JSON.stringify(values), [shown, setShown] = useState(now);
  // the same screen opened again from the menu shows other days, so the boxes must say so
  if (now !== shown) { setShown(now); setV(values); }
  return (
    <form className="filt" method="get" style={flat ? { background: "#fff", boxShadow: "none" } : undefined}>
      <div style={{ flex: "1 1 460px" }}><Fields defs={fields} values={v} set={(k, x) => setV({ ...v, [k]: x })} width={width} /></div>
      {fields.map((f) => (v[f.key] === false || v[f.key] === "" ? null : <input key={id + f.key} type="hidden" name={f.key} value={v[f.key] === true ? "1" : String(v[f.key] ?? "")} />))}
      <button className="btn" type="submit">{submitLabel}</button>
      {children}
    </form>
  );
}
