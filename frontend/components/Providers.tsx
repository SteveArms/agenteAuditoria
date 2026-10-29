"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";

import { api, type Catalog, type Mode } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { useStoredSettings } from "@/lib/settings";

interface CatalogValue {
  catalog: Catalog | undefined;
  error: string | undefined;
  rightLabel: (id: string) => string;
  stateLabel: (id: string) => string;
  profileLabel: (id: string) => string;
}

interface SettingsValue {
  mode: Mode;
  model: string;
  setMode: (mode: Mode) => void;
  setModel: (model: string) => void;
}

const CatalogContext = createContext<CatalogValue | null>(null);
const SettingsContext = createContext<SettingsValue | null>(null);

export function Providers({ children }: { children: ReactNode }) {
  const { data: catalog, error } = useApi(api.catalog);
  const [settings, update] = useStoredSettings();

  const catalogValue = useMemo<CatalogValue>(() => {
    // Las etiquetas vienen de /api/catalogo; si aún no llegó, se muestra el identificador.
    const find = (list: { id: string; label: string }[] | undefined, id: string) =>
      list?.find((item) => item.id === id)?.label ?? id;
    return {
      catalog,
      error,
      rightLabel: (id) => find(catalog?.rights, id),
      stateLabel: (id) => find(catalog?.states, id),
      profileLabel: (id) => find(catalog?.profiles, id),
    };
  }, [catalog, error]);

  const settingsValue = useMemo<SettingsValue>(() => ({
    mode: settings.mode,
    // El modelo elegido es de Ollama: con Gemini o Claude Code se usa el modelo por defecto del proveedor.
    model: settings.mode === "ollama" ? settings.model : "",
    setMode: (mode) => update({ mode }),
    setModel: (model) => update({ model }),
  }), [settings.mode, settings.model, update]);

  return (
    <CatalogContext.Provider value={catalogValue}>
      <SettingsContext.Provider value={settingsValue}>{children}</SettingsContext.Provider>
    </CatalogContext.Provider>
  );
}

export function useCatalog(): CatalogValue {
  const value = useContext(CatalogContext);
  if (!value) throw new Error("useCatalog fuera de <Providers>");
  return value;
}

export function useSettings(): SettingsValue {
  const value = useContext(SettingsContext);
  if (!value) throw new Error("useSettings fuera de <Providers>");
  return value;
}
