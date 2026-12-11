import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { AnimeSeries, Character, DatasetFile } from "../types/game.ts";
import {
  clearSavedAnimeDefaults,
  filterCharactersByAnimeIds,
  loadSavedAnimeDefaults,
  saveAnimeDefaults,
} from "../engine/pool.ts";
import { isSfxMuted, setSfxMuted } from "../utils/sfx.ts";

const SHOW_ALL_BREAKDOWNS_KEY = "animaestro.show-all-breakdowns.v1";

function loadShowAllBreakdowns(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SHOW_ALL_BREAKDOWNS_KEY) === "true";
  } catch {
    return false;
  }
}

interface DraftConfigContextValue {
  datasetReady: boolean;
  allAnime: readonly AnimeSeries[];
  allCharacters: readonly Character[];
  selectedAnimeIds: string[];
  selectedPoolCharacters: Character[];
  hasSavedDefaults: boolean;
  sfxMuted: boolean;
  showAllBreakdowns: boolean;
  setSelectedAnimeIds: (ids: string[]) => void;
  toggleAnime: (id: string) => void;
  selectAllAnime: () => void;
  selectShonenOnly: () => void;
  clearAllAnime: () => void;
  saveCurrentAsDefaults: () => boolean;
  applySavedDefaults: () => boolean;
  resetSavedDefaults: () => void;
  toggleSfxMute: () => void;
  toggleShowAllBreakdowns: () => void;
}

const DraftConfigContext = createContext<DraftConfigContextValue | null>(null);

export function DraftConfigProvider({
  children,
  initialDataset,
}: {
  children: ReactNode;
  initialDataset?: DatasetFile;
}) {
  const [loadedDataset, setLoadedDataset] = useState<DatasetFile | null>(
    initialDataset ?? null
  );

  const allAnime = useMemo(
    () => loadedDataset?.anime ?? [],
    [loadedDataset]
  );
  const allCharacters = useMemo(
    () => loadedDataset?.characters ?? [],
    [loadedDataset]
  );

  const validIds = useMemo(
    () => new Set(allAnime.map((a) => a.id)),
    [allAnime]
  );

  const [hasSavedDefaults, setHasSavedDefaults] = useState<boolean>(() => {
    if (!initialDataset) return false;
    return (
      loadSavedAnimeDefaults(new Set(initialDataset.anime.map((a) => a.id))) !==
      null
    );
  });
  const [selectedAnimeIds, setSelectedAnimeIds] = useState<string[]>(() => {
    if (!initialDataset) return [];
    const saved = loadSavedAnimeDefaults(
      new Set(initialDataset.anime.map((a) => a.id))
    );
    return saved ?? initialDataset.anime.map((a) => a.id);
  });
  const [sfxMuted, setSfxMutedState] = useState<boolean>(() => isSfxMuted());
  const [showAllBreakdowns, setShowAllBreakdowns] = useState<boolean>(() =>
    loadShowAllBreakdowns()
  );

  useEffect(() => {
    if (loadedDataset) return;

    let cancelled = false;
    void import("../data/dataset.json").then((mod) => {
      if (cancelled) return;
      const ds = (mod.default ?? mod) as DatasetFile;
      const ids = new Set(ds.anime.map((a) => a.id));
      const saved = loadSavedAnimeDefaults(ids);
      setLoadedDataset(ds);
      setHasSavedDefaults(saved !== null);
      setSelectedAnimeIds(saved ?? ds.anime.map((a) => a.id));
    });
    return () => {
      cancelled = true;
    };
  }, [loadedDataset]);

  const selectedPoolCharacters = useMemo(
    () => filterCharactersByAnimeIds(allCharacters, allAnime, selectedAnimeIds),
    [allCharacters, allAnime, selectedAnimeIds]
  );

  const toggleAnime = useCallback((id: string) => {
    setSelectedAnimeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }, []);

  const selectAllAnime = useCallback(() => {
    setSelectedAnimeIds(allAnime.map((a) => a.id));
  }, [allAnime]);

  const selectShonenOnly = useCallback(() => {
    setSelectedAnimeIds(allAnime.filter((a) => a.isShonen).map((a) => a.id));
  }, [allAnime]);

  const clearAllAnime = useCallback(() => {
    setSelectedAnimeIds([]);
  }, []);

  const saveCurrentAsDefaults = useCallback(() => {
    const ok = saveAnimeDefaults(selectedAnimeIds);
    if (ok) setHasSavedDefaults(true);
    return ok;
  }, [selectedAnimeIds]);

  const applySavedDefaults = useCallback(() => {
    const saved = loadSavedAnimeDefaults(validIds);
    if (!saved) return false;
    setSelectedAnimeIds(saved);
    return true;
  }, [validIds]);

  const resetSavedDefaults = useCallback(() => {
    clearSavedAnimeDefaults();
    setHasSavedDefaults(false);
    setSelectedAnimeIds(allAnime.map((a) => a.id));
  }, [allAnime]);

  const toggleSfxMute = useCallback(() => {
    setSfxMutedState((prev) => {
      const next = !prev;
      setSfxMuted(next);
      return next;
    });
  }, []);

  const toggleShowAllBreakdowns = useCallback(() => {
    setShowAllBreakdowns((prev) => {
      const next = !prev;
      try {
        if (typeof window !== "undefined") {
          window.localStorage.setItem(SHOW_ALL_BREAKDOWNS_KEY, String(next));
        }
      } catch {
        // Ignore storage write errors in restricted browsing modes.
      }
      return next;
    });
  }, []);

  const value: DraftConfigContextValue = {
    datasetReady: loadedDataset !== null,
    allAnime,
    allCharacters,
    selectedAnimeIds,
    selectedPoolCharacters,
    hasSavedDefaults,
    sfxMuted,
    showAllBreakdowns,
    setSelectedAnimeIds,
    toggleAnime,
    selectAllAnime,
    selectShonenOnly,
    clearAllAnime,
    saveCurrentAsDefaults,
    applySavedDefaults,
    resetSavedDefaults,
    toggleSfxMute,
    toggleShowAllBreakdowns,
  };

  return (
    <DraftConfigContext.Provider value={value}>
      {children}
    </DraftConfigContext.Provider>
  );
}

export function useOptionalDraftConfig(): DraftConfigContextValue | null {
  return useContext(DraftConfigContext);
}

export function useDraftConfig(): DraftConfigContextValue {
  const ctx = useContext(DraftConfigContext);
  if (!ctx) {
    throw new Error("useDraftConfig must be used inside DraftConfigProvider");
  }
  return ctx;
}
