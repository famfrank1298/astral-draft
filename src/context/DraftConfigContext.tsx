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

interface DraftConfigContextValue {
  datasetReady: boolean;
  allAnime: readonly AnimeSeries[];
  allCharacters: readonly Character[];
  selectedAnimeIds: string[];
  selectedPoolCharacters: Character[];
  hasSavedDefaults: boolean;
  sfxMuted: boolean;
  setSelectedAnimeIds: (ids: string[]) => void;
  toggleAnime: (id: string) => void;
  selectAllAnime: () => void;
  selectShonenOnly: () => void;
  clearAllAnime: () => void;
  saveCurrentAsDefaults: () => boolean;
  applySavedDefaults: () => boolean;
  resetSavedDefaults: () => void;
  toggleSfxMute: () => void;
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

  const value: DraftConfigContextValue = {
    datasetReady: loadedDataset !== null,
    allAnime,
    allCharacters,
    selectedAnimeIds,
    selectedPoolCharacters,
    hasSavedDefaults,
    sfxMuted,
    setSelectedAnimeIds,
    toggleAnime,
    selectAllAnime,
    selectShonenOnly,
    clearAllAnime,
    saveCurrentAsDefaults,
    applySavedDefaults,
    resetSavedDefaults,
    toggleSfxMute,
  };

  return (
    <DraftConfigContext.Provider value={value}>
      {children}
    </DraftConfigContext.Provider>
  );
}

export function useDraftConfig(): DraftConfigContextValue {
  const ctx = useContext(DraftConfigContext);
  if (!ctx) {
    throw new Error("useDraftConfig must be used inside DraftConfigProvider");
  }
  return ctx;
}
