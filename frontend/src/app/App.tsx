import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Button, ConfigProvider, Input, Layout, Menu, Space, Typography } from "antd";
import { AppstoreOutlined, BarChartOutlined, DatabaseOutlined, FileSearchOutlined, HomeOutlined, MenuFoldOutlined, MenuUnfoldOutlined, SettingOutlined, ShoppingCartOutlined, ShopOutlined, TeamOutlined } from "@ant-design/icons";
import faIR from "antd/locale/fa_IR";
import { Refine } from "@refinedev/core";
import { HashRouter, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from "react-router";
import { IntelligenceSearchPage } from "../pages/IntelligenceSearchPage";
import { EvidenceReviewPage } from "../pages/EvidenceReviewPage";
import { ModuleOverviewPage } from "../pages/ModuleOverviewPage";
import { ModuleStatusPage } from "../pages/ModuleStatusPage";
import { canonicalRoute, modules } from "./moduleRegistry";
import { theme } from "../theme/theme";
import { BrandMark } from "../components/BrandIdentity";
import { useState, type ReactNode } from "react";

const sharedRoutes = window.FooladkarRouteTable ?? [];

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
 const location=useLocation();
 const navigate=useNavigate();
 const [collapsed,setCollapsed]=useState(false);
 const path=location.pathname;
 const module=modules.find(item=>path.startsWith("/modules/"+item.key));
 const matchedRoute=sharedRoutes.find(route=>route.path===path) ?? (path.startsWith("/modules/")?sharedRoutes.find(route=>route.path==="/modules/:moduleKey"):undefined);
 const pageTitle=matchedRoute?.title ?? module?.title ?? "نمای کلی";
 const selectedKey=path.includes("/evidence")?"/modules/intelligence/evidence":path.includes("/intelligence")?"/modules/intelligence/search":module?"/modules/"+module.key:"/modules";
 const embedded=!!document.getElementById("smartModulesReactRoot");
 const signedIn=(()=>{try{const s=JSON.parse(sessionStorage.getItem("fooladban.session.v1")||"null");return !!s?.user}catch{return false}})();
 if(embedded)return <div className="fk-embedded-content"><Outlet/></div>;
 const goMain=(query="")=>{if(query.includes("openLogin"))sessionStorage.setItem("fooladban.returnTo",window.location.href);window.location.href=new URL("../"+query,window.location.href).toString()};
 const menuItems=[
  {key:"/modules",icon:<HomeOutlined/>,label:"نمای کلی"},
  {key:"smart-modules",icon:<AppstoreOutlined/>,label:"ماژول‌های هوشمند",children:[
   {key:"/modules/intelligence/search",icon:<BarChartOutlined/>,label:"جست‌وجو و تحلیل بازار"},
   {key:"/modules/intelligence/evidence",icon:<FileSearchOutlined/>,label:"بررسی شواهد"}
  ]},
  {type:"group" as const,label:"عملیات تجاری",children:[
   {key:"/modules/procurement",icon:<ShoppingCartOutlined/>,label:"خرید و تأمین"},
   {key:"/modules/sales",icon:<ShopOutlined/>,label:"فروش و مشتریان"},
   {key:"/modules/supply-chain",icon:<DatabaseOutlined/>,label:"زنجیره فولاد"}
  ]},
  {type:"group" as const,label:"مدیریت سامانه",children:[
   {key:"/modules/settings",icon:<SettingOutlined/>,label:"تنظیمات"},
   {key:"/modules/access",icon:<TeamOutlined/>,label:"کاربران و دسترسی"}
  ]}
 ];
 return <Layout className="fk-shell" hasSider>
  <Layout.Sider className="fk-sidebar" theme="light" width={252} collapsedWidth={72} collapsible collapsed={collapsed} onCollapse={setCollapsed} trigger={null}>
   <div className="fk-sidebar-brand"><BrandMark size={38}/>{!collapsed&&<div><Typography.Text strong>فولادکار</Typography.Text><Typography.Text className="fk-brand-sub">FOOLADKAR</Typography.Text></div>}</div>
   {!collapsed&&<div className="fk-sidebar-search"><Input size="middle" placeholder="جست‌وجو در بخش‌ها" prefix={<AppstoreOutlined/>}/></div>}
   <Menu className="fk-sidebar-menu" mode="inline" selectedKeys={[selectedKey]} items={menuItems} onClick={({key})=>navigate(key)}/>
   <div className="fk-sidebar-bottom"><Button type="text" block icon={collapsed?<MenuUnfoldOutlined/>:<MenuFoldOutlined/>} onClick={()=>setCollapsed(v=>!v)}>{collapsed?"":"جمع‌کردن منو"}</Button></div>
  </Layout.Sider>
  <Layout className="fk-workspace">
   <Layout.Header className="fk-topbar">
    <div className="fk-topbar-context"><Typography.Text type="secondary">فضای کاری</Typography.Text><span>/</span><Typography.Text strong>{pageTitle}</Typography.Text></div>
    <Space wrap size={8}><Button onClick={()=>goMain(signedIn?"?openAccount=1":"?openLogin=1")}>{signedIn?"حساب کاربری":"ورود کارشناس"}</Button><Button type="primary" onClick={()=>navigate("/modules")}>داشبورد</Button></Space>
   </Layout.Header>
   <Layout.Content className="fk-content"><Outlet/></Layout.Content>
   <Layout.Footer className="fk-footer">FOOLADKAR · کار هوشمندانه در بازار فولاد</Layout.Footer>
  </Layout>
 </Layout>;
}
export function App(){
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