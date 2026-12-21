import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { AppShell } from "./ui/AppShell";
import { NAV_ITEMS } from "./ui/navigation";

describe("AppShell", () => {
  it("renders the app title and all navigation items", () => {
    render(
      <AppShell active="dashboard" onNavigate={() => {}}>
        <p>content</p>
      </AppShell>,
    );

    expect(
      screen.getByRole("heading", { name: /multi-sport training log/i }),
    ).toBeInTheDocument();

    const primaryNav = screen.getByRole("navigation", { name: "Primary" });
    for (const item of NAV_ITEMS) {
      expect(
        within(primaryNav).getByRole("button", { name: item.label }),
      ).toBeInTheDocument();
    }
  });

  it("marks the active navigation item as the current page", () => {
    render(
      <AppShell active="running" onNavigate={() => {}}>
        <p>content</p>
      </AppShell>,
    );

    const primaryNav = screen.getByRole("navigation", { name: "Primary" });
    const runningButton = within(primaryNav).getByRole("button", {
      name: "Running",
    });
    expect(runningButton).toHaveAttribute("aria-current", "page");
  });
});
