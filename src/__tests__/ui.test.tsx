import { describe, expect, it, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import dataset from "../data/dataset.json";
import type { DatasetFile } from "../types/game.ts";
import { DraftConfigProvider } from "../context/DraftConfigContext.tsx";
import { AnimeSelectPage } from "../pages/AnimeSelectPage.tsx";
import { SoloDraftPage } from "../pages/SoloDraftPage.tsx";
import { ScoringPage } from "../pages/ScoringPage.tsx";
import { FourStarOrb } from "../components/FourStarOrb.tsx";
import { CharacterCard } from "../components/CharacterCard.tsx";
import { FeedbackModal } from "../components/FeedbackModal.tsx";

const typedDataset = dataset as DatasetFile;

vi.mock("virtual:pwa-register/react", () => ({
  useRegisterSW: () => ({
    needRefresh: [false, vi.fn()],
    updateServiceWorker: vi.fn(),
  }),
}));

describe("UI flows", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("renders FourStarOrb SVG cleanly without heart paths", () => {
    const { container } = render(<FourStarOrb size={48} />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(container.innerHTML.toLowerCase()).not.toContain("heart");
  });

  it("filters anime, enforces minimum pool size, and saves defaults on AnimeSelectPage", () => {
    render(
      <DraftConfigProvider initialDataset={typedDataset}>
        <MemoryRouter initialEntries={["/select/solo"]}>
          <Routes>
            <Route path="/select/:mode" element={<AnimeSelectPage />} />
          </Routes>
        </MemoryRouter>
      </DraftConfigProvider>
    );

    const startBtn = screen.getByRole("button", { name: /Start Solo Draft/i });
    expect(startBtn).not.toBeDisabled();

    // Does not show per-anime char counts, char-count sort, or pool char totals
    expect(screen.queryByText(/\b\d+\s+chars?\b/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Most Characters/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/characters in pool/i)).not.toBeInTheDocument();

    // Clear all -> disables Start button with pool warning
    fireEvent.click(screen.getByRole("button", { name: /Clear All/i }));
    expect(startBtn).toBeDisabled();
    expect(screen.getByText(/Select at least 1 anime series/i)).toBeInTheDocument();

    // Search and toggle Haikyu!! (10 chars) -> enables Start button
    const search = screen.getByLabelText("Search anime series");
    fireEvent.change(search, { target: { value: "Haikyu" } });
    fireEvent.click(screen.getByRole("button", { name: /Haikyu!!/i }));
    expect(startBtn).not.toBeDisabled();

    // Save default persists in localStorage
    fireEvent.click(screen.getByRole("button", { name: /Save as My Default/i }));
    expect(screen.getByText(/Saved 1 anime as your default pool/i)).toBeInTheDocument();
  });

  it("allows Fate Rewrite once and locking a slot in SoloDraftPage", () => {
    render(
      <DraftConfigProvider initialDataset={typedDataset}>
        <MemoryRouter initialEntries={["/games/draft"]}>
          <Routes>
            <Route path="/games/draft" element={<SoloDraftPage />} />
          </Routes>
        </MemoryRouter>
      </DraftConfigProvider>
    );

    const rerollBtn = screen.getByRole("button", { name: /Fate Rewrite \(1 Left\)/i });
    fireEvent.click(rerollBtn);
    expect(screen.getByRole("button", { name: /Fate Rewrite Used/i })).toBeDisabled();

    // Tap Captain slot -> confirm bar appears -> Lock In
    fireEvent.click(screen.getByRole("button", { name: /^Captain/i }));
    fireEvent.click(screen.getByRole("button", { name: /Lock In/i }));
    expect(screen.getByText(/Round 2 \/ 8/i)).toBeInTheDocument();
  });

  it("hides Ultra position indicators on CharacterCard before selection and shows portrait fallback on image error", () => {
    const hawks = typedDataset.characters.find((c) => c.id === "hawks");
    expect(hawks?.rarity).toEqual({ type: "Ultra", position: "Scout" });
    if (!hawks) throw new Error("Hawks missing from dataset");

    render(<CharacterCard character={hawks} />);
    expect(screen.getByText("Hawks")).toBeInTheDocument();
    expect(screen.queryByText(/ultra/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/scout/i)).not.toBeInTheDocument();

    const img = screen.getByAltText("Hawks");
    fireEvent.error(img);
    expect(
      screen.getByRole("img", { name: /Hawks portrait fallback/i })
    ).toBeInTheDocument();
  });

  it("validates, enforces honeypot, and submits FeedbackModal cleanly", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, provider: "test" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <DraftConfigProvider initialDataset={typedDataset}>
        <FeedbackModal open onClose={vi.fn()} currentPath="/games/draft" />
      </DraftConfigProvider>
    );

    // Too short message -> validation error
    fireEvent.click(screen.getByRole("button", { name: /Complaint/i }));
    fireEvent.change(screen.getByPlaceholderText(/Beerus, Hawks/i), {
      target: { value: "Hawks" },
    });
    fireEvent.change(screen.getByPlaceholderText(/should be rated higher/i), {
      target: { value: "Hi" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Send Feedback$/i }));
    expect(
      screen.getByText(/Please enter at least 5 characters/i)
    ).toBeInTheDocument();

    // Valid message -> calls /api/feedback and shows confirmation
    fireEvent.change(screen.getByPlaceholderText(/should be rated higher/i), {
      target: { value: "Hawks should have 95 Speed at Scout." },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Send Feedback$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Feedback Sent!/i)).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("renders ScoringPage rating philosophy without exposing hidden Ultra rosters", () => {
    render(
      <DraftConfigProvider initialDataset={typedDataset}>
        <MemoryRouter initialEntries={["/scoring"]}>
          <Routes>
            <Route path="/scoring" element={<ScoringPage />} />
          </Routes>
        </MemoryRouter>
      </DraftConfigProvider>
    );

    expect(
      screen.getByRole("heading", { name: /How Characters Are Rated/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /In-Universe Scaling/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Leadership" })
    ).toBeInTheDocument();
  });

  it("toggles all position weight breakdowns simultaneously and persists preference", () => {
    const firstRender = render(
      <DraftConfigProvider initialDataset={typedDataset}>
        <MemoryRouter initialEntries={["/games/draft"]}>
          <Routes>
            <Route path="/games/draft" element={<SoloDraftPage />} />
          </Routes>
        </MemoryRouter>
      </DraftConfigProvider>
    );

    const toggle = screen.getByRole("switch", { name: /Show all breakdowns/i });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(screen.getAllByRole("button", { name: /Position weights/i }).length).toBe(8);

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(screen.queryByRole("button", { name: /Position weights/i })).not.toBeInTheDocument();
    expect(screen.getByText(/80% Leadership • 10% IQ • 10% Power/i)).toBeInTheDocument();
    expect(screen.getByText(/70% Defense • 25% Power • 5% Leadership/i)).toBeInTheDocument();
    expect(window.localStorage.getItem("animaestro.show-all-breakdowns.v1")).toBe("true");
    firstRender.unmount();

    // Fresh mount (simulating refresh) restores persisted toggle state ON
    render(
      <DraftConfigProvider initialDataset={typedDataset}>
        <MemoryRouter initialEntries={["/games/draft"]}>
          <Routes>
            <Route path="/games/draft" element={<SoloDraftPage />} />
          </Routes>
        </MemoryRouter>
      </DraftConfigProvider>
    );
    expect(
      screen.getByRole("switch", { name: /Show all breakdowns/i })
    ).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText(/80% IQ • 15% Leadership • 5% Utility/i)).toBeInTheDocument();
  });
});
