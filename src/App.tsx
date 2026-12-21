import { useState } from "react";
import { AppShell } from "./ui/AppShell";
import { NAV_ITEMS, type NavKey } from "./ui/navigation";

export default function App() {
  const [active, setActive] = useState<NavKey>("dashboard");
  const activeItem = NAV_ITEMS.find((item) => item.key === active) ?? NAV_ITEMS[0];

  return (
    <AppShell active={active} onNavigate={setActive}>
      <section aria-labelledby="view-heading" className="space-y-2">
        <h2 id="view-heading" className="text-2xl font-semibold text-slate-100">
          {activeItem.label}
        </h2>
        <p className="text-slate-400">
          This area is scaffolded. Features arrive in later tasks.
        </p>
      </section>
    </AppShell>
  );
}
