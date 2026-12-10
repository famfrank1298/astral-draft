import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Filter,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useDraftConfig } from "../context/DraftConfigContext.tsx";
import { validatePoolSize } from "../engine/pool.ts";
import type { AnimeCategory, AnimeEra, AnimeSeries } from "../types/game.ts";
import { playClickSfx } from "../utils/sfx.ts";

type ModeParam = "solo" | "daily" | "multiplayer";

const CATEGORIES: Array<"All" | "Shonen Only" | AnimeCategory> = [
  "All",
  "Shonen Only",
  "Battle Shonen",
  "New-Gen Shonen",
  "Dark Shonen",
  "Sports Shonen",
  "Supernatural Shonen",
  "Classic Shonen",
  "Isekai & Fantasy",
  "Seinen & Sci-Fi",
  "Comedy & Slice of Life",
];

const ERAS: Array<"All" | AnimeEra> = [
  "All",
  "Classic (Pre-2000)",
  "Golden Era (2000–2014)",
  "Modern (2015+)",
];

export function AnimeSelectPage() {
  const { datasetReady } = useDraftConfig();
  if (!datasetReady) {
    return (
      <div className="flex min-h-[60dvh] items-center justify-center text-sm font-bold text-amber-200">
        Loading 85 Anime Series…
      </div>
    );
  }
  return <AnimeSelectInner />;
}

function AnimeSelectInner() {
  const { mode: rawMode } = useParams<{ mode?: string }>();
  const mode: ModeParam =
    rawMode === "daily" || rawMode === "multiplayer" ? rawMode : "solo";
  const navigate = useNavigate();

  const {
    allAnime,
    selectedAnimeIds,
    selectedPoolCharacters,
    hasSavedDefaults,
    toggleAnime,
    selectAllAnime,
    selectShonenOnly,
    clearAllAnime,
    saveCurrentAsDefaults,
    applySavedDefaults,
    resetSavedDefaults,
    setSelectedAnimeIds,
  } = useDraftConfig();

  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] =
    useState<(typeof CATEGORIES)[number]>("All");
  const [eraFilter, setEraFilter] = useState<(typeof ERAS)[number]>("All");
  const [sortBy, setSortBy] = useState<"alpha" | "chars">("alpha");
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<string | null>(null);

  const selectedSet = useMemo(() => new Set(selectedAnimeIds), [selectedAnimeIds]);

  const poolCheck = useMemo(
    () => validatePoolSize(selectedPoolCharacters.length, mode),
    [selectedPoolCharacters.length, mode]
  );

  const filteredAnime = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = allAnime.filter((a) => {
      if (q && !a.title.toLowerCase().includes(q) && !a.category.toLowerCase().includes(q)) {
        return false;
      }
      if (categoryFilter === "Shonen Only" && !a.isShonen) return false;
      if (
        categoryFilter !== "All" &&
        categoryFilter !== "Shonen Only" &&
        a.category !== categoryFilter
      ) {
        return false;
      }
      if (eraFilter !== "All" && a.era !== eraFilter) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "chars" && b.characterCount !== a.characterCount) {
        return b.characterCount - a.characterCount;
      }
      return a.title.localeCompare(b.title);
    });
  }, [allAnime, query, categoryFilter, eraFilter, sortBy]);

  // Group by category for clean collapsible mobile sections
  const grouped = useMemo(() => {
    const map = new Map<string, AnimeSeries[]>();
    for (const a of filteredAnime) {
      const arr = map.get(a.category) ?? [];
      arr.push(a);
      map.set(a.category, arr);
    }
    return [...map.entries()];
  }, [filteredAnime]);

  function notify(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  }

  function handleSelectVisible() {
    playClickSfx();
    const next = new Set(selectedAnimeIds);
    for (const a of filteredAnime) next.add(a.id);
    setSelectedAnimeIds([...next]);
  }

  function handleStartMatch() {
    if (!poolCheck.valid) return;
    playClickSfx();
    if (mode === "daily") navigate("/daily");
    else if (mode === "multiplayer") navigate("/games/draft/multiplayer");
    else navigate("/games/draft");
  }

  const modeLabel =
    mode === "daily"
      ? "Daily Draft"
      : mode === "multiplayer"
      ? "1v1 Multiplayer"
      : "Solo Draft";

  return (
    <div className="mx-auto max-w-7xl px-3 pt-4 pb-32 sm:px-6 sm:py-8 sm:pb-32">
      {/* Header & Mode Switcher */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.24em] text-amber-300">
            Pre-Match Roster Pool
          </p>
          <h1 className="font-display mt-1 text-2xl sm:text-4xl font-extrabold text-white">
            Select Anime for {modeLabel}
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-300">
            Characters will be drawn exclusively from your checked series. Expanded
            catalog includes 25 Shonen anime (top 10 characters each).
          </p>
        </div>

        {/* Target Mode Pills */}
        <div className="flex flex-wrap gap-1.5 rounded-2xl border border-blue-300/15 bg-[#0A1229] p-1.5">
          {(["solo", "daily", "multiplayer"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                playClickSfx();
                navigate(`/select/${m}`);
              }}
              className={`min-h-[40px] rounded-xl px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider transition ${
                mode === m
                  ? "gold-cta"
                  : "text-slate-300 hover:bg-blue-900/40 hover:text-white"
              }`}
            >
              {m === "solo" ? "Solo" : m === "daily" ? "Daily" : "1v1 Arena"}
            </button>
          ))}
        </div>
      </div>

      {/* Sticky Search + Controls Bar */}
      <div className="sticky top-16 z-30 -mx-3 mt-5 border-y border-blue-300/15 bg-[#050914]/92 px-3 py-3 backdrop-blur-xl sm:mx-0 sm:rounded-2xl sm:border sm:px-4">
        <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search 85 anime or categories (e.g. Naruto, Haikyu, Sports)..."
              aria-label="Search anime series"
              className="min-h-[44px] w-full rounded-xl border border-blue-300/20 bg-[#0A1229] pl-10 pr-9 text-sm text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                playClickSfx();
                selectAllAnime();
              }}
              className="min-h-[44px] rounded-xl border border-blue-300/20 bg-[#0A1229] px-3 text-xs font-bold text-slate-100 hover:border-amber-400/50"
            >
              Select All ({allAnime.length})
            </button>

            <button
              type="button"
              onClick={() => {
                playClickSfx();
                selectShonenOnly();
              }}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 text-xs font-bold text-amber-200 hover:bg-amber-400/20"
            >
              <Sparkles className="h-3.5 w-3.5" />
              All Shonen
            </button>

            <button
              type="button"
              onClick={() => {
                playClickSfx();
                clearAllAnime();
              }}
              className="min-h-[44px] rounded-xl border border-blue-300/20 bg-[#0A1229] px-3 text-xs font-bold text-slate-300 hover:border-rose-400/40 hover:text-rose-200"
            >
              Clear All
            </button>

            <button
              type="button"
              onClick={() => setShowMobileFilters((v) => !v)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-blue-300/25 bg-blue-950/60 px-3 text-xs font-bold text-sky-200 md:hidden"
            >
              <Filter className="h-3.5 w-3.5" />
              Filters
            </button>
          </div>
        </div>

        {/* Category & Era Filters */}
        <div
          className={`mt-3 space-y-2.5 ${
            showMobileFilters ? "block" : "hidden md:block"
          }`}
        >
          <div className="flex items-center gap-1.5 overflow-x-auto md:flex-wrap pb-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  playClickSfx();
                  setCategoryFilter(cat);
                }}
                className={`min-h-[36px] shrink-0 rounded-full px-3 py-1 text-xs font-bold transition ${
                  categoryFilter === cat
                    ? "bg-amber-400 text-[#071026]"
                    : "border border-blue-300/20 bg-[#0A1229] text-slate-200 hover:border-amber-400/40"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {ERAS.map((era) => (
                <button
                  key={era}
                  type="button"
                  onClick={() => setEraFilter(era)}
                  className={`min-h-[34px] rounded-lg px-2.5 py-1 font-semibold transition ${
                    eraFilter === era
                      ? "border border-sky-300/60 bg-sky-400/20 text-sky-100"
                      : "border border-blue-300/15 bg-[#0A1229] text-slate-300 hover:text-white"
                  }`}
                >
                  {era}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-slate-300">
                <span>Sort:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as "alpha" | "chars")}
                  className="min-h-[34px] rounded-lg border border-blue-300/20 bg-[#0A1229] px-2.5 text-xs font-bold text-white"
                >
                  <option value="alpha">A → Z</option>
                  <option value="chars">Most Characters</option>
                </select>
              </label>

              {filteredAnime.length < allAnime.length && (
                <button
                  type="button"
                  onClick={handleSelectVisible}
                  className="min-h-[34px] rounded-lg border border-sky-400/35 bg-sky-400/10 px-2.5 font-bold text-sky-200 hover:bg-sky-400/20"
                >
                  + Select {filteredAnime.length} Filtered
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Saved Defaults Toolbar */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-blue-300/10 pt-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (saveCurrentAsDefaults()) {
                  playClickSfx();
                  notify(
                    `Saved ${selectedAnimeIds.length} anime as your default pool.`
                  );
                }
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-1 font-bold text-amber-200 hover:bg-amber-400/20"
            >
              <Bookmark className="h-3.5 w-3.5" />
              Save as My Default
            </button>

            {hasSavedDefaults && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (applySavedDefaults()) {
                      playClickSfx();
                      notify("Loaded your saved default anime pool.");
                    }
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-1 font-bold text-emerald-200 hover:bg-emerald-500/20"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Load My Defaults
                </button>

                <button
                  type="button"
                  onClick={() => {
                    resetSavedDefaults();
                    playClickSfx();
                    notify("Reset saved defaults to all anime.");
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-blue-300/15 bg-[#0A1229] px-3 py-1 font-semibold text-slate-300 hover:text-rose-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Reset Default
                </button>
              </>
            )}
          </div>

          {toast && (
            <span role="status" className="font-bold text-emerald-300">
              {toast}
            </span>
          )}
        </div>
      </div>

      {/* Collapsible Category Sections */}
      {grouped.length === 0 ? (
        <div className="mt-10 rounded-3xl border border-blue-300/15 bg-[#0A1229] p-10 text-center">
          <p className="text-base font-bold text-white">No anime match your filters.</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCategoryFilter("All");
              setEraFilter("All");
            }}
            className="mt-4 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-xs font-bold text-amber-200"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          {grouped.map(([catName, items]) => {
            const isCollapsed = Boolean(collapsedCats[catName]);
            const selectedInCat = items.filter((a) => selectedSet.has(a.id)).length;
            return (
              <section
                key={catName}
                className="rounded-2xl border border-blue-300/15 bg-[#0A1229]/75 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedCats((prev) => ({
                      ...prev,
                      [catName]: !prev[catName],
                    }))
                  }
                  aria-expanded={!isCollapsed}
                  className="flex min-h-[50px] w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-blue-950/50"
                >
                  <div className="flex items-center gap-2.5">
                    <h2 className="font-display text-sm sm:text-base font-bold text-amber-200">
                      {catName}
                    </h2>
                    <span className="font-mono-num rounded-full border border-blue-300/20 bg-blue-950/70 px-2 py-0.5 text-[11px] font-bold text-slate-200">
                      {selectedInCat}/{items.length}
                    </span>
                  </div>
                  {isCollapsed ? (
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  ) : (
                    <ChevronUp className="h-4 w-4 text-slate-400" />
                  )}
                </button>

                {!isCollapsed && (
                  <div className="grid gap-2.5 border-t border-blue-300/10 p-3 sm:grid-cols-2 lg:grid-cols-3">
                    {items.map((anime) => {
                      const checked = selectedSet.has(anime.id);
                      return (
                        <button
                          key={anime.id}
                          type="button"
                          onClick={() => {
                            playClickSfx();
                            toggleAnime(anime.id);
                          }}
                          aria-pressed={checked}
                          className={`flex min-h-[58px] items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                            checked
                              ? "border-amber-400/60 bg-blue-900/55 shadow-[0_0_16px_rgba(245,196,81,0.14)]"
                              : "border-blue-300/15 bg-[#071026]/80 opacity-75 hover:opacity-100 hover:border-blue-300/35"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-white">
                              {anime.title}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
                              <span className="font-mono-num text-amber-200/90 font-semibold">
                                {anime.characterCount}{" "}
                                {anime.characterCount === 1 ? "char" : "chars"}
                              </span>
                              <span>•</span>
                              <span>{anime.era.split(" ")[0]}</span>
                              {anime.source === "expanded" && (
                                <span className="rounded bg-sky-400/15 px-1.5 py-0.2 text-[10px] font-bold text-sky-200">
                                  New Shonen
                                </span>
                              )}
                            </div>
                          </div>

                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
                              checked
                                ? "border-amber-300 bg-amber-400 text-[#071026]"
                                : "border-blue-300/25 bg-[#0A1229] text-transparent"
                            }`}
                          >
                            <Check className="h-4 w-4 stroke-[3]" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Sticky Thumb-Reachable Bottom Action Bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-amber-400/30 bg-[#050914]/95 px-3 py-3 backdrop-blur-xl safe-bottom">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white">
              <span className="font-mono-num text-amber-300">
                {selectedAnimeIds.length} anime
              </span>
              <span className="text-slate-400">•</span>
              <span className="font-mono-num text-sky-200">
                {selectedPoolCharacters.length} characters in pool
              </span>
            </div>
            {!poolCheck.valid && (
              <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-rose-300">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>{poolCheck.reason}</span>
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={!poolCheck.valid}
            onClick={handleStartMatch}
            className="gold-cta inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold transition disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span>Start {modeLabel}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
