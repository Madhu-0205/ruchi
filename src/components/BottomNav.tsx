"use client";

import { Home, Search, ScanLine, Refrigerator, User } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useScreen } from "@/lib/store/screens";

const TABS = [
  { id: "home", label: "Home", Icon: Home },
  { id: "discover", label: "Discover", Icon: Search },
  { id: "kitchen", label: "Kitchen", Icon: Refrigerator },
  { id: "profile", label: "Profile", Icon: User },
] as const;

export default function BottomNav() {
  const screen = useScreen((s) => s.screen);
  const go = useScreen((s) => s.go);
  const reduce = useReducedMotion();

  return (
    <nav
      className="bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-line bg-cream/92 backdrop-blur-md"
      aria-label="Primary"
    >
      <div className="mx-auto flex max-w-md items-stretch justify-between px-4 pb-[max(env(safe-area-inset-bottom),10px)] pt-1.5 sm:max-w-2xl sm:px-6">
        {TABS.slice(0, 2).map(({ id, label, Icon }) => (
          <NavTab key={id} id={id} label={label} Icon={Icon} screen={screen} go={go} reduce={reduce} />
        ))}

        {/* Scan — the signature action, emphasized but integrated (no raised
            square breaking the bar; a filled flame disc inside the rhythm) */}
        <button
          onClick={() => go("scan")}
          aria-label="Scan ingredients"
          aria-current={screen === "scan" ? "page" : undefined}
          className="nav-scan group relative flex w-16 shrink-0 flex-col items-center gap-0.5 py-2.5"
        >
          <motion.span
            whileTap={reduce ? undefined : { scale: 0.92 }}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-flame text-white shadow-cta transition-colors group-hover:bg-flame-deep"
          >
            <ScanLine size={18} strokeWidth={2.2} />
          </motion.span>
          <span
            className={`nav-label text-[10px] font-semibold uppercase tracking-wider transition-colors ${
              // No /75: at 10px that lands at 3.03:1. Full muted is 4.94:1.
              screen === "scan" ? "text-ink" : "text-muted group-hover:text-ink"
            }`}
          >
            Scan
          </span>
        </button>

        {TABS.slice(2).map(({ id, label, Icon }) => (
          <NavTab key={id} id={id} label={label} Icon={Icon} screen={screen} go={go} reduce={reduce} />
        ))}
      </div>
    </nav>
  );
}

function NavTab({
  id,
  label,
  Icon,
  screen,
  go,
  reduce,
}: {
  id: string;
  label: string;
  Icon: typeof Home;
  screen: string;
  go: (s: "home" | "discover" | "kitchen" | "profile") => void;
  reduce: boolean | null;
}) {
  const active = screen === id;
  return (
    <button
      onClick={() => go(id as "home" | "discover" | "kitchen" | "profile")}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={`relative flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[10px] font-semibold uppercase tracking-wider transition-colors duration-150 ${
        active ? "text-ink" : "text-muted hover:text-ink"
      }`}
    >
      <Icon size={21} strokeWidth={active ? 2.4 : 1.8} />
      <span className="nav-label">{label}</span>
      {active &&
        (reduce ? (
          <span className="absolute inset-x-[30%] bottom-0.5 h-0.5 rounded-full bg-flame" />
        ) : (
          <motion.span
            layoutId="nav-underline"
            className="absolute inset-x-[30%] bottom-0.5 h-0.5 rounded-full bg-flame"
          />
        ))}
    </button>
  );
}
