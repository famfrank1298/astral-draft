import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { DraftConfigProvider } from "./context/DraftConfigContext.tsx";
import { Layout } from "./components/Layout.tsx";
import { FourStarOrb } from "./components/FourStarOrb.tsx";
import { HomePage } from "./pages/HomePage.tsx";

const GamesHubPage = lazy(() =>
  import("./pages/GamesHubPage.tsx").then((m) => ({ default: m.GamesHubPage }))
);
const AnimeSelectPage = lazy(() =>
  import("./pages/AnimeSelectPage.tsx").then((m) => ({
    default: m.AnimeSelectPage,
  }))
);
const SoloDraftPage = lazy(() =>
  import("./pages/SoloDraftPage.tsx").then((m) => ({ default: m.SoloDraftPage }))
);
const SoloResultsPage = lazy(() =>
  import("./pages/SoloResultsPage.tsx").then((m) => ({
    default: m.SoloResultsPage,
  }))
);
const DailyDraftPage = lazy(() =>
  import("./pages/DailyDraftPage.tsx").then((m) => ({
    default: m.DailyDraftPage,
  }))
);
const MultiplayerPage = lazy(() =>
  import("./pages/MultiplayerPage.tsx").then((m) => ({
    default: m.MultiplayerPage,
  }))
);
const ScoringPage = lazy(() =>
  import("./pages/ScoringPage.tsx").then((m) => ({
    default: m.ScoringPage,
  }))
);

function RouteFallback() {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-3">
      <div className="animate-astral-pulse">
        <FourStarOrb size={56} />
      </div>
      <span className="text-xs font-extrabold uppercase tracking-[0.22em] text-amber-200">
        Loading Arena…
      </span>
    </div>
  );
}

export default function App() {
  return (
    <DraftConfigProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <Layout>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/games" element={<GamesHubPage />} />
              <Route
                path="/select"
                element={<Navigate to="/select/solo" replace />}
              />
              <Route path="/select/:mode" element={<AnimeSelectPage />} />
              <Route path="/games/draft" element={<SoloDraftPage />} />
              <Route
                path="/games/draft/results"
                element={<SoloResultsPage />}
              />
              <Route path="/daily" element={<DailyDraftPage />} />
              <Route
                path="/games/draft/multiplayer"
                element={<MultiplayerPage />}
              />
              <Route path="/scoring" element={<ScoringPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </Layout>
      </BrowserRouter>
    </DraftConfigProvider>
  );
}
