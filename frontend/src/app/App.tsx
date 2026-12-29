import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConfigProvider, theme as antdTheme, type ThemeConfig } from "antd";
import faIR from "antd/locale/fa_IR";
import { Refine } from "@refinedev/core";
import { HashRouter, Navigate, Outlet, Route, Routes } from "react-router";
import { IntelligenceSearchPage } from "../pages/IntelligenceSearchPage";
import { EvidenceReviewPage } from "../pages/EvidenceReviewPage";
import { ModuleOverviewPage } from "../pages/ModuleOverviewPage";
import { ModuleStatusPage } from "../pages/ModuleStatusPage";
import { theme } from "../theme/theme";
import { lazy, Suspense, type ReactNode, useSyncExternalStore } from "react";
const Workspace=lazy(()=>import("../workspace/Workspace.tsx").then(m=>({default:m.Workspace})));

const sharedRoutes = window.FooladkarRouteTable ?? [];
const embedded = typeof document !== "undefined" && document.getElementById("smartModulesReactRoot") !== null;

const queryClient = new QueryClient({defaultOptions:{queries:{staleTime:30_000,gcTime:300_000,retry:1,refetchOnWindowFocus:false},mutations:{retry:0}}});
const dataProvider = {
 getList: async () => ({data:[],total:0}),
 getOne: async () => {throw new Error("resource_endpoint_not_connected");},
 create: async () => {throw new Error("resource_endpoint_not_connected");},
 update: async () => {throw new Error("resource_endpoint_not_connected");},
 deleteOne: async () => {throw new Error("resource_endpoint_not_connected");},
 getApiUrl: () => "/api"
};

function AppShell(){
 return <div className="fk-embedded-content"><Outlet/></div>;
}

function ThemedWorkspace(){
 const dark=useSyncExternalStore((cb)=>{const o=new MutationObserver(cb);o.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});return()=>o.disconnect();},()=>document.documentElement.dataset.theme==="dark");
 const t:ThemeConfig=dark?{...theme,algorithm:antdTheme.darkAlgorithm,token:{...theme.token,colorBgBase:"#0d1117",colorBgLayout:"#0d1117",colorText:"#e6edf3",colorTextSecondary:"#9198a1",colorBorder:"#3d444d",colorPrimary:"#4493f8"}}:theme;
 return <ConfigProvider direction="rtl" locale={faIR} theme={t}><HashRouter><Suspense fallback={<div style={{padding:24}}>در حال بارگذاری…</div>}><Workspace/></Suspense></HashRouter></ConfigProvider>;
}

export function App(){
 if(!embedded)return <QueryClientProvider client={queryClient}><ThemedWorkspace/></QueryClientProvider>;
 const routeElements=sharedRoutes.map(route=>{
  let element:ReactNode=null;
  switch(route.view){
   case "module-overview": element=<ModuleOverviewPage/>; break;
   case "intelligence-search": element=<IntelligenceSearchPage/>; break;
   case "evidence-review": element=<EvidenceReviewPage/>; break;
   case "module-status": element=<ModuleStatusPage/>; break;
   case "redirect-intelligence": element=<Navigate to="/modules/intelligence/search" replace/>; break;
   case "redirect-evidence": element=<Navigate to="/modules/intelligence/evidence" replace/>; break;
  }
  return <Route key={route.path} path={route.path} element={element}/>;
 });
 return <QueryClientProvider client={queryClient}><ConfigProvider direction="rtl" locale={faIR} theme={theme}><HashRouter><Refine dataProvider={dataProvider} resources={[{name:"products",list:"/products"},{name:"sources",list:"/sources"},{name:"observations",list:"/observations"},{name:"evidence",list:"/evidence"},{name:"forecasts",list:"/forecasts"}]}><Routes><Route element={<AppShell/>}><Route path="/" element={<Navigate to="/dashboard" replace/>}/>{routeElements}<Route path="*" element={<Navigate to="/dashboard" replace/>}/></Route></Routes></Refine></HashRouter></ConfigProvider></QueryClientProvider>;
}