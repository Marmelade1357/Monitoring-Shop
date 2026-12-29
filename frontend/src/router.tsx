import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate, useLocation } from "react-router-dom";
import { AppShell } from "@/components/layout/app-shell";
import { AppLoading, RequireAuth, RequireRole } from "@/features/auth/require-auth";

// Seiten werden lazy geladen - die Startseite bleibt klein, Admin/Chat kommen bei Bedarf.
const LoginPage = lazy(() => import("@/features/auth/login-page"));
const AbsaetzePage = lazy(() => import("@/features/absaetze/absaetze-page"));
const WochenmonitoringPage = lazy(() => import("@/features/wochenmonitoring/wochenmonitoring-page"));
const WochenplanPage = lazy(() => import("@/features/wochenplan/wochenplan-page"));
const ChatLayout = lazy(() => import("@/features/chat/chat-layout"));
const ConversationPage = lazy(() => import("@/features/chat/conversation"));
const ProvisionierungPage = lazy(() => import("@/features/provisionierung/provisionierung-page"));
const AppAktivierungPage = lazy(() => import("@/features/app-aktivierung/app-aktivierung-page"));
const AufschluesselungPage = lazy(() => import("@/features/aufschluesselung/aufschluesselung-page"));
const AdminLayout = lazy(() => import("@/features/admin/admin-layout"));
const AdminUsersTab = lazy(() => import("@/features/admin/users-tab"));
const AdminTargetsTab = lazy(() => import("@/features/admin/targets-tab"));
const AdminProductsTab = lazy(() => import("@/features/admin/products-tab"));
const AdminPlanTab = lazy(() => import("@/features/admin/plan-tab"));
const AdminSettingsTab = lazy(() => import("@/features/admin/settings-tab"));
const DesignSystemPage = import.meta.env.DEV ? lazy(() => import("@/features/dev/design-system-page")) : null;

function LegacyRedirect({ to }: { to: string }) {
  const { search } = useLocation();
  return <Navigate to={`${to}${search}`} replace />;
}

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
          ...(DesignSystemPage
            ? [{ path: "designsystem", handle: { title: "Designsystem" }, element: <DesignSystemPage /> }]
            : []),
          {
            index: true,
            handle: { title: "Aktuelle Absätze" },
            element: <AbsaetzePage />,
          },
          {
            path: "wochenmonitoring",
            handle: { title: "Wochenmonitoring" },
            element: <WochenmonitoringPage />,
          },
          {
            path: "wochenplan",
            handle: { title: "Wochenplan" },
            element: <WochenplanPage />,
          },
          {
            path: "chat",
            handle: { title: "Chat" },
            element: <ChatLayout />,
            children: [
              { index: true, element: null },
              { path: "team", handle: { title: "Team-Chat" }, element: <ConversationPage /> },
              { path: "dm/:userId", handle: { title: "Chat" }, element: <ConversationPage /> },
            ],
          },
          {
            path: "provisionierung",
            handle: { title: "Provisionierung" },
            element: <ProvisionierungPage />,
          },
          {
            path: "app-aktivierung",
            handle: { title: "App-Aktivierung CR" },
            element: <AppAktivierungPage />,
          },
          {
            element: <RequireRole requiredRole="admin" />,
            children: [
              {
                path: "aufschluesselung",
                handle: { title: "Aufschlüsselung" },
                element: <AufschluesselungPage />,
              },
              {
                path: "admin",
                handle: { title: "Admin" },
                element: <AdminLayout />,
                children: [
                  { index: true, element: <Navigate to="benutzer" replace /> },
                  { path: "benutzer", handle: { title: "Admin · Benutzer" }, element: <AdminUsersTab /> },
                  {
                    path: "wochenziele",
                    handle: { title: "Admin · Wochenziele" },
                    element: <AdminTargetsTab />,
                  },
                  { path: "produkte", handle: { title: "Admin · Produkte" }, element: <AdminProductsTab /> },
                  { path: "wochenplan", handle: { title: "Admin · Wochenplan" }, element: <AdminPlanTab /> },
                  {
                    path: "einstellungen",
                    handle: { title: "Admin · Einstellungen" },
                    element: <AdminSettingsTab />,
                  },
                  { path: "*", element: <Navigate to="/admin/benutzer" replace /> },
                ],
              },
            ],
          },
          // Alte Pfade weiterleiten (Lesezeichen, PWA-Startseite).
          { path: "history", element: <LegacyRedirect to="/wochenmonitoring" /> },
          { path: "breakdown", element: <LegacyRedirect to="/aufschluesselung" /> },
          { path: "*", element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
]);
