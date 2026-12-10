import { describe, expect, it, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import dataset from "../data/dataset.json";
import type { DatasetFile } from "../types/game.ts";
import { DraftConfigProvider } from "../context/DraftConfigContext.tsx";
import { AnimeSelectPage } from "../pages/AnimeSelectPage.tsx";
import { SoloDraftPage } from "../pages/SoloDraftPage.tsx";
import { FourStarOrb } from "../components/FourStarOrb.tsx";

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

    // Clear all -> disables Start button with pool warning
    fireEvent.click(screen.getByRole("button", { name: /Clear All/i }));
    expect(startBtn).toBeDisabled();
    expect(screen.getByText(/Select at least 9 characters/i)).toBeInTheDocument();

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
});
