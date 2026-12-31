import "../theme/github.css";
import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router";
import { Refine, type DataProviders } from "@refinedev/core";
import { Shell } from "../shell/Shell.tsx";
import { AutoBackupRunner } from "../components/BackupPanel.tsx";
import { WorkspaceProvider, useWorkspace } from "./state.tsx";
import { Overview } from "./Overview.tsx";

// بارگذاری تنبل هر صفحه: بستهٔ اولیه کوچک می‌ماند و صفحه‌های سنگین (تحلیل، شواهد، ماژول‌ها) فقط هنگام ورود دریافت می‌شوند.
const ProductList = lazy(() => import("./Products.tsx").then((m) => ({ default: m.ProductList })));
const ProductDetail = lazy(() => import("./Products.tsx").then((m) => ({ default: m.ProductDetail })));
const Opportunities = lazy(() => import("./Pages.tsx").then((m) => ({ default: m.Opportunities })));
const Analysis = lazy(() => import("./Pages.tsx").then((m) => ({ default: m.Analysis })));
const Sources = lazy(() => import("./Pages.tsx").then((m) => ({ default: m.Sources })));
const Admin = lazy(() => import("./Pages.tsx").then((m) => ({ default: m.Admin })));
const Login = lazy(() => import("./Pages.tsx").then((m) => ({ default: m.Login })));
const SettingsPage = lazy(() => import("./Pages.tsx").then((m) => ({ default: m.SettingsPage })));
const IntelligenceSearchPage = lazy(() => import("../pages/IntelligenceSearchPage").then((m) => ({ default: m.IntelligenceSearchPage })));
const EvidenceReviewPage = lazy(() => import("../pages/EvidenceReviewPage").then((m) => ({ default: m.EvidenceReviewPage })));
const ModuleOverviewPage = lazy(() => import("../pages/ModuleOverviewPage").then((m) => ({ default: m.ModuleOverviewPage })));
const ModuleStatusPage = lazy(() => import("../pages/ModuleStatusPage").then((m) => ({ default: m.ModuleStatusPage })));

function Routed() {
  const { providers, localProvider } = useWorkspace();
  return (
    <Refine dataProvider={{ default: providers.dataProvider, local: localProvider } as unknown as DataProviders} authProvider={providers.authProvider} accessControlProvider={providers.accessControlProvider}
      resources={[{ name: "products", list: "/products", show: "/products/:id", meta: { dataProviderName: "local" } }, { name: "users", list: "/admin" }, { name: "audit" }, { name: "sources", list: "/sources" }]} options={{ disableTelemetry: true, syncWithLocation: false }}>
      <Suspense fallback={<div className="gh-empty-sm">در حال بارگذاری…</div>}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<Shell />}>
          <Route index element={<Overview />} />
          <Route path="/dashboard" element={<Navigate to="/" replace />} />
          <Route path="/products" element={<ProductList />} />
          <Route path="/products/:id" element={<ProductDetail />} />
          <Route path="/opportunities" element={<Opportunities />} />
          <Route path="/analysis" element={<Analysis />} />
          <Route path="/assistant" element={<Navigate to="/opportunities" replace />} />
          <Route path="/sources" element={<Sources />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/modules" element={<ModuleOverviewPage />} />
          <Route path="/modules/intelligence" element={<Navigate to="/modules/intelligence/search" replace />} />
          <Route path="/modules/intelligence/search" element={<IntelligenceSearchPage />} />
          <Route path="/modules/intelligence/evidence" element={<EvidenceReviewPage />} />
          <Route path="/modules/:moduleKey" element={<ModuleStatusPage />} />
          <Route path="/intelligence/search" element={<Navigate to="/modules/intelligence/search" replace />} />
          <Route path="/evidence/review" element={<Navigate to="/modules/intelligence/evidence" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      </Suspense>
    </Refine>
  );
}
export function Workspace() { return <WorkspaceProvider><AutoBackupRunner /><Routed /></WorkspaceProvider>; }
