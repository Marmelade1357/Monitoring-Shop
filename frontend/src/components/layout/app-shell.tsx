import { Suspense, useEffect } from "react";
import { Outlet, useLocation, useMatches } from "react-router-dom";
import { cn } from "cn";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { BottomNav } from "@/components/layout/bottom-nav";
import { BrandMark } from "@/components/shared/brand";
import { QuarterCountdown } from "@/components/shared/quarter-countdown";
import { SaveStatus } from "@/components/shared/save-status";
import { PageSkeleton } from "@/components/shared/states";
import { RouteErrorBoundary } from "@/components/layout/route-error-boundary";
import { SocketProvider } from "@/hooks/use-socket";

interface RouteHandle {
  title?: string;
}

function readSidebarCookie(): boolean {
  const m = /(?:^|; )sidebar_state=(true|false)/.exec(document.cookie);
  return m ? m[1] === "true" : window.innerWidth >= 1024;
}

function usePageTitle(): string {
  const matches = useMatches();
  const title = [...matches].reverse().find((m) => (m.handle as RouteHandle | undefined)?.title)?.handle as
    RouteHandle | undefined;
  return title?.title ?? "";
}

export function AppShell() {
  const title = usePageTitle();
  const { pathname } = useLocation();
  const isChat = pathname.startsWith("/chat");

  useEffect(() => {
    document.title = title ? `${title} · Absatz-Monitoring` : "Absatz-Monitoring";
  }, [title]);

  return (
    <SocketProvider>
      <SidebarProvider
        defaultOpen={readSidebarCookie()}
        className={isChat ? "h-dvh overflow-hidden" : undefined}
      >
        {/* Erster Tab-Stopp: überspringt Seitenleiste und Kopfzeile. */}
        <a
          href="#hauptinhalt"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:ring-3 focus:ring-ring/50"
        >
          Zum Inhalt springen
        </a>
        <AppSidebar />
        <SidebarInset className="min-h-0 min-w-0">
          <header className="sticky top-0 z-30 shrink-0 border-b bg-background">
            <div
              className={cn(
                "mx-auto flex min-h-20 w-full items-center gap-3 px-4 py-3 md:px-6 xl:px-8",
                !isChat && "max-w-[1440px]"
              )}
            >
              <SidebarTrigger className="hidden md:inline-flex" aria-label="Seitenleiste umschalten" />
              <Separator orientation="vertical" className="hidden !h-5 md:block" />
              <BrandMark className="md:hidden" />
              <h1 className="min-w-0 flex-1 text-lg font-semibold tracking-tight md:text-2xl">{title}</h1>
              <div className="ml-auto flex items-center gap-3">
                <SaveStatus className="hidden sm:flex" />
                <QuarterCountdown className="hidden lg:flex" />
              </div>
            </div>
          </header>
          <main
            id="hauptinhalt"
            tabIndex={-1}
            className={cn(
              "mx-auto w-full min-h-0 flex-1",
              isChat
                ? "flex max-w-none flex-col p-0 pb-[calc(4rem+env(safe-area-inset-bottom,0px))] md:pb-0"
                : "max-w-[1440px] px-4 pt-6 pb-24 md:px-6 md:pb-8 xl:px-8"
            )}
          >
            {!isChat && <QuarterCountdown variant="card" className="mb-6 w-full lg:hidden" />}
            <RouteErrorBoundary>
              <Suspense fallback={<PageSkeleton />}>
                <Outlet />
              </Suspense>
            </RouteErrorBoundary>
          </main>
          <BottomNav className="md:hidden" />
        </SidebarInset>
      </SidebarProvider>
    </SocketProvider>
  );
}
