import "../theme/github.css";
import { Navigate, Route, Routes } from "react-router";
import { Refine, type DataProviders } from "@refinedev/core";
import { Shell } from "../shell/Shell.tsx";
import { WorkspaceProvider, useWorkspace } from "./state.tsx";
import { Overview } from "./Overview.tsx";
import { ProductDetail, ProductList } from "./Products.tsx";
import { Admin, Analysis, Login, Opportunities, SettingsPage, Sources } from "./Pages.tsx";
import { IntelligenceSearchPage } from "../pages/IntelligenceSearchPage";
import { EvidenceReviewPage } from "../pages/EvidenceReviewPage";
import { ModuleOverviewPage } from "../pages/ModuleOverviewPage";
import { ModuleStatusPage } from "../pages/ModuleStatusPage";

function Routed() {
  const { providers, localProvider } = useWorkspace();
  return (
    <Refine dataProvider={{ default: providers.dataProvider, local: localProvider } as unknown as DataProviders} authProvider={providers.authProvider} accessControlProvider={providers.accessControlProvider}
      resources={[{ name: "products", list: "/products", show: "/products/:id", meta: { dataProviderName: "local" } }, { name: "users", list: "/admin" }, { name: "audit" }, { name: "sources", list: "/sources" }]} options={{ disableTelemetry: true, syncWithLocation: false }}>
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
    </Refine>
  );
}
export function Workspace() { return <WorkspaceProvider><Routed /></WorkspaceProvider>; }
