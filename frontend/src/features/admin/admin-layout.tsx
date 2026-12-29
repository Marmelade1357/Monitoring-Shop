import { Suspense } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  CalendarDaysIcon,
  ImageIcon,
  PackageIcon,
  TargetIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import { TableSkeleton } from "@/components/shared/states";
import { useAdminUsers } from "./use-admin";

interface AdminTab {
  path: string;
  label: string;
  icon: LucideIcon;
}

const ADMIN_TABS: AdminTab[] = [
  { path: "benutzer", label: "Benutzer", icon: UsersIcon },
  { path: "wochenziele", label: "Wochenziele", icon: TargetIcon },
  { path: "produkte", label: "Produkte & Kategorien", icon: PackageIcon },
  { path: "wochenplan", label: "Wochenplan", icon: CalendarDaysIcon },
  { path: "einstellungen", label: "Einstellungen", icon: ImageIcon },
];

/** Admin-Bereich: Unterseiten als URL-gebundene Tabs (/admin/<tab>), mobil horizontal scrollbar. */
export default function AdminLayout() {
  const location = useLocation();
  const users = useAdminUsers();
  const pendingCount = users.data?.filter((u) => u.pending_approval).length ?? 0;
  const current =
    ADMIN_TABS.find((t) => location.pathname.startsWith(`/admin/${t.path}`))?.path ?? ADMIN_TABS[0].path;

  return (
    <div className="page-stack">
      <p className="max-w-3xl text-sm text-muted-foreground">
        Zugänge, Produkte und gemeinsame Ziele verwalten. Änderungen an Stammdaten wirken auf das gesamte
        Team.
      </p>
      <nav aria-label="Admin-Bereiche">
        <ul className="flex flex-wrap items-stretch gap-1 border-b">
          {ADMIN_TABS.map((tab) => {
            const active = current === tab.path;
            return (
              <li key={tab.path} className="flex">
                <NavLink
                  to={`/admin/${tab.path}`}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-2 border-b-2 px-4 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                    active
                      ? "border-foreground text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  <tab.icon aria-hidden="true" className="size-4" />
                  {tab.label}
                  {tab.path === "benutzer" && pendingCount > 0 && (
                    <span
                      className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums"
                      aria-label={`${pendingCount} offene Registrierungen`}
                    >
                      {pendingCount}
                    </span>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
      <Suspense fallback={<TableSkeleton rows={6} cols={4} />}>
        <Outlet />
      </Suspense>
    </div>
  );
}
