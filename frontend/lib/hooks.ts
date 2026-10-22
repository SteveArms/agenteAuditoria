"use client";

import { useCallback, useEffect, useState } from "react";

import { errorMessage } from "./api";

export interface AsyncState<T> {
  data: T | undefined;
  error: string | undefined;
  loading: boolean;
  reload: () => void;
  setData: (value: T) => void;
}

interface Result<T> {
  request: string;
  data?: T;
  error?: string;
}

/**
 * Carga datos de la API. `deps` identifica la petición: al cambiar se vuelve a pedir; `reload` repite
 * la misma. Mientras carga se conserva el dato anterior.
 */
export function useApi<T>(load: () => Promise<T>, deps: readonly unknown[] = []): AsyncState<T> {
  const [version, setVersion] = useState(0);
  const request = `${JSON.stringify(deps)}#${version}`;
  const [result, setResult] = useState<Result<T>>({ request: "" });

  useEffect(() => {
    let active = true;
    load().then(
      (data) => { if (active) setResult({ request, data }); },
      (reason: unknown) => { if (active) setResult((previous) => ({ request, data: previous.data, error: errorMessage(reason) })); },
    );
    return () => { active = false; };
    // `request` resume `deps` y la versión; `load` puede ser una función nueva en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const setData = useCallback((value: T) => setResult((previous) => ({ ...previous, data: value, error: undefined })), []);
  return { data: result.data, error: result.error, loading: result.request !== request, reload, setData };
}
