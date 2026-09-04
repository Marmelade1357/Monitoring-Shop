import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import { AppShell } from "@/components/layout/app-shell";
import { AppLoading, RequireAuth, RequireRole } from "@/features/auth/require-auth";
import { LegacyPage } from "@/legacy/legacy-page";

// Seiten werden lazy geladen - die Startseite bleibt klein, Admin/Chat kommen bei Bedarf.
const LoginPage = lazy(() => import("@/features/auth/login-page"));
const MyWeekPage = lazy(() => import("@/legacy/pages/MyWeek"));
const WeekMonitoringPage = lazy(() => import("@/legacy/pages/WeekMonitoring"));
const ChatPage = lazy(() => import("@/legacy/pages/Chat"));
const ProvisionierungPage = lazy(() => import("@/legacy/pages/Provisionierung"));
const BreakdownPage = lazy(() => import("@/legacy/pages/Breakdown"));
const AdminPage = lazy(() => import("@/legacy/pages/Admin"));

export const router = createBrowserRouter([
  {
    path: "/login",
    element: (
      <Suspense fallback={<AppLoading />}>
        <LoginPage />
      </Suspense>
    ),
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          {
            index: true,
            handle: { title: "Aktuelle Absätze" },
            element: (
              <LegacyPage>
                <MyWeekPage />
              </LegacyPage>
            ),
          },
          {
            path: "wochenmonitoring",
            handle: { title: "Wochenmonitoring" },
            element: (
              <LegacyPage>
                <WeekMonitoringPage />
              </LegacyPage>
            ),
          },
          {
            path: "chat",
            handle: { title: "Chat" },
            element: (
              <LegacyPage>
                <ChatPage />
              </LegacyPage>
            ),
          },
          {
            path: "provisionierung",
            handle: { title: "Provisionierung" },
            element: (
              <LegacyPage>
                <ProvisionierungPage />
              </LegacyPage>
            ),
          },
          {
            element: <RequireRole requiredRole="admin" />,
            children: [
              {
                path: "aufschluesselung",
                handle: { title: "Aufschlüsselung" },
                element: (
                  <LegacyPage>
                    <BreakdownPage />
                  </LegacyPage>
                ),
              },
              {
                path: "admin",
                handle: { title: "Admin" },
                element: (
                  <LegacyPage>
                    <AdminPage />
                  </LegacyPage>
                ),
              },
            ],
          },
          // Alte Pfade weiterleiten (Lesezeichen, PWA-Startseite).
          { path: "history", element: <Navigate to="/wochenmonitoring" replace /> },
          { path: "breakdown", element: <Navigate to="/aufschluesselung" replace /> },
          { path: "*", element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
]);
