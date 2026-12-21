/**
 * Minimal async-read hook used by the data-access hooks.
 *
 * This is the project's lightweight stand-in for a query library (the task
 * allows "React Query or equivalent"). It runs an async repository read,
 * exposes `{ data, loading, error, refetch }`, ignores the result of a stale
 * run when inputs change or the component unmounts, and re-runs when its
 * dependency key changes. All data still flows through a repository interface
 * supplied by the caller, keeping the UI off direct storage access
 * (Requirement 3.3).
 */

import { useCallback, useEffect, useRef, useState } from "react";

/** State and controls returned by {@link useRepositoryQuery}. */
export interface RepositoryQueryResult<T> {
  /** Latest successful result, or `undefined` before the first load. */
  data: T | undefined;
  /** True while a read is in flight. */
  loading: boolean;
  /** The error from the most recent failed read, or `null`. */
  error: Error | null;
  /** Manually re-run the query (e.g. after a mutation). */
  refetch: () => void;
}

/**
 * Run `queryFn` and track its state. The query re-runs whenever a value in
 * `deps` changes. `queryFn` should be stable or depend only on `deps`.
 */
export function useRepositoryQuery<T>(
  queryFn: () => Promise<T>,
  deps: ReadonlyArray<unknown>,
): RepositoryQueryResult<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  // Bumped to force a re-run on refetch().
  const [nonce, setNonce] = useState(0);

  // Identifies the latest run so stale resolutions are discarded.
  const runIdRef = useRef(0);

  // Keep the query function current without making it a dependency itself;
  // callers pass `deps` to express what should trigger a re-run.
  const queryFnRef = useRef(queryFn);
  queryFnRef.current = queryFn;

  useEffect(() => {
    const runId = ++runIdRef.current;
    let active = true;
    setLoading(true);
    setError(null);

    queryFnRef
      .current()
      .then((result) => {
        if (!active || runId !== runIdRef.current) return;
        setData(result);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active || runId !== runIdRef.current) return;
        setError(err instanceof Error ? err : new Error(String(err)));
        setLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  const refetch = useCallback(() => {
    setNonce((n) => n + 1);
  }, []);

  return { data, loading, error, refetch };
}
