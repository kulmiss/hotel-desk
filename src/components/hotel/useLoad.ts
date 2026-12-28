"use client";
import { useEffect, useState } from "react";
import { attempt } from "@/components/ui";
import type { Result } from "@/lib/result";

/** Loads data for a window, and again whenever "key" changes. The old data stays on screen meanwhile. */
export function useLoad<T>(load: () => Promise<Result<T>>, key: string | number): { data?: T; error?: string } {
  const [state, setState] = useState<{ data?: T; error?: string }>({});
  useEffect(() => {
    let live = true;
    attempt(load).then((r) => { if (live) setState((old) => (r.ok ? { data: r.data } : { data: old.data, error: r.error })); });
    return () => { live = false; };
    // "key" stands for everything the loader depends on
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}
