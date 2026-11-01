"use client";

import { useCallback, useSyncExternalStore } from "react";

import type { Mode } from "./api";

// Ajustes de la persona (modo de respuesta, modelo y nombre con el que firma sus decisiones) en localStorage;
// si no está disponible, en memoria.
export interface Settings {
  mode: Mode;
  model: string;
  reviewer: string;
}

const KEY = "dsar-ajustes";
const EVENT = "dsar-ajustes";
const DEFAULT = JSON.stringify({ mode: "guided", model: "", reviewer: "" } satisfies Settings);
let memory = DEFAULT;

function read(): string {
  try {
    return window.localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

function subscribe(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(EVENT, callback);
  };
}

function parse(raw: string): Settings {
  try {
    const value = JSON.parse(raw) as Partial<Settings>;
    return { mode: value.mode ?? "guided", model: value.model ?? "", reviewer: value.reviewer ?? "" };
  } catch {
    return { mode: "guided", model: "", reviewer: "" };
  }
}

export function useStoredSettings(): [Settings, (change: Partial<Settings>) => void] {
  const raw = useSyncExternalStore(subscribe, read, () => DEFAULT);
  const settings = parse(raw);
  const update = useCallback((change: Partial<Settings>) => {
    memory = JSON.stringify({ ...parse(read()), ...change });
    try {
      window.localStorage.setItem(KEY, memory);
    } catch {
      // Sin almacenamiento local: el valor queda en memoria durante la sesión.
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [settings, update];
}
