import { useState } from "react";
import { NavLink, useLocation, useMatch } from "react-router-dom";
import { useTheme } from "next-themes";
import { KeyRoundIcon, LogOutIcon, MenuIcon, MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { cn } from "cn";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Separator } from "@/components/ui/separator";
import { UserAvatar } from "@/components/shared/user-avatar";
import { ADMIN_NAV, MAIN_NAV, visibleFor, type NavItem } from "@/components/layout/nav-items";
import { useAuth } from "@/hooks/use-auth";
import { useSocket } from "@/hooks/use-socket";
import { useWeekSearch } from "@/lib/week-params";
import { ChangePasswordDialog } from "@/features/auth/change-password-dialog";

function TabLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const weekSearch = useWeekSearch();
  const { totalUnread } = useSocket();
  const isActive = !!useMatch({ path: item.to, end: item.end ?? false });
  const to = item.keepsWeek ? `${item.to}${weekSearch}` : item.to;
  const badge =
    item.badge === "chat" && totalUnread > 0 ? (totalUnread > 99 ? "99+" : String(totalUnread)) : null;

  return (
    <NavLink
      to={to}
      end={item.end}
      onClick={onNavigate}
      aria-current={isActive ? "page" : undefined}
      aria-label={item.label}
      className={cn(
        "relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-xs leading-tight font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
        isActive ? "text-primary" : "text-muted-foreground active:text-foreground"
      )}
    >
      <span
        className={cn(
          "relative flex h-7 w-12 items-center justify-center rounded-full",
          isActive && "bg-primary/10"
        )}
      >
        <item.icon className="size-5" />
        {badge && (
          <span className="absolute -top-0.5 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
            {badge}
          </span>
        )}
      </span>
      <span className="line-clamp-2 max-w-full text-center leading-[1.1] hyphens-manual" lang="de">
        {item.shortLabel ?? item.label}
      </span>
    </NavLink>
  );
}

const ROLE_LABEL = { admin: "Admin", employee: "Mitarbeiter" } as const;

/** Mobile Bottom-Navigation: Hauptziele + "Mehr" (Sheet mit weiteren Seiten, Admin, Farbschema, Konto). */
export function BottomNav({ className }: { className?: string }) {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const [moreOpen, setMoreOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const mainAll = visibleFor(MAIN_NAV, user?.role);
  const main = mainAll.filter((i) => !i.mobileMore);
  const admin = visibleFor(ADMIN_NAV, user?.role);
  const moreSections = [
    { label: "Weitere Seiten", items: mainAll.filter((i) => i.mobileMore) },
    { label: "Verwaltung", items: admin },
  ].filter((s) => s.items.length > 0);
  const { pathname } = useLocation();
  const weekSearch = useWeekSearch();
  const moreActive = moreSections.some((s) => s.items.some((i) => pathname.startsWith(i.to)));

  if (!user) return null;

  return (
    <>
      <nav
        aria-label="Hauptnavigation"
        className={cn(
          "fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 safe-bottom",
          className
        )}
      >
        <div className="flex h-16 items-stretch px-1">
          {main.map((item) => (
            <TabLink key={item.to} item={item} />
          ))}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            className={cn(
              "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-xs leading-tight font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
              moreActive ? "text-primary" : "text-muted-foreground"
            )}
          >
            <span
              className={cn(
                "flex h-7 w-12 items-center justify-center rounded-full",
                moreActive && "bg-primary/10"
              )}
            >
              <MenuIcon className="size-5" />
            </span>
            <span>Mehr</span>
          </button>
        </div>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="safe-bottom rounded-t-2xl">
          <SheetHeader className="pb-2">
            <SheetTitle className="flex items-center gap-3 text-left">
              <UserAvatar name={user.displayName} size="lg" />
              <span className="flex flex-col leading-tight">
                <span>{user.displayName}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  @{user.username} · {ROLE_LABEL[user.role]}
                </span>
              </span>
            </SheetTitle>
            <SheetDescription className="sr-only">Weitere Seiten und Kontoeinstellungen</SheetDescription>
          </SheetHeader>

          <div className="space-y-4 px-4 pb-4">
            {moreSections.map((section) => (
              <div key={section.label}>
                <p className="mb-1 px-1 text-xs font-medium text-muted-foreground uppercase">
                  {section.label}
                </p>
                <ul className="grid grid-cols-2 gap-2">
                  {section.items.map((item) => (
                    <li key={item.to}>
                      <NavLink
                        to={item.keepsWeek ? `${item.to}${weekSearch}` : item.to}
                        onClick={() => setMoreOpen(false)}
                        className={({ isActive }) =>
                          cn(
                            "flex h-12 items-center gap-3 rounded-xl border px-3 text-sm font-medium transition-colors",
                            isActive
                              ? "border-primary/30 bg-primary/10 text-primary"
                              : "bg-card active:bg-muted"
                          )
                        }
                      >
                        <item.icon className="size-5" />
                        {item.label}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            <div>
              <p className="mb-1 px-1 text-xs font-medium text-muted-foreground uppercase">Farbschema</p>
              <ToggleGroup
                type="single"
                variant="outline"
                value={theme ?? "system"}
                onValueChange={(v) => v && setTheme(v)}
                className="w-full"
                aria-label="Farbschema"
              >
                <ToggleGroupItem value="light" className="h-11 flex-1">
                  <SunIcon /> Hell
                </ToggleGroupItem>
                <ToggleGroupItem value="dark" className="h-11 flex-1">
                  <MoonIcon /> Dunkel
                </ToggleGroupItem>
                <ToggleGroupItem value="system" className="h-11 flex-1">
                  <MonitorIcon /> System
                </ToggleGroupItem>
              </ToggleGroup>
            </div>

            <Separator />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setPwOpen(true);
                }}
                className="flex h-12 items-center gap-3 rounded-xl border bg-card px-3 text-sm font-medium active:bg-muted"
              >
                <KeyRoundIcon className="size-5" />
                Passwort ändern
              </button>
              <button
                type="button"
                onClick={logout}
                className="flex h-12 items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-3 text-sm font-medium text-destructive active:bg-destructive/10"
              >
                <LogOutIcon className="size-5" />
                Abmelden
              </button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
      <ChangePasswordDialog open={pwOpen} onOpenChange={setPwOpen} />
    </>
  );
}
