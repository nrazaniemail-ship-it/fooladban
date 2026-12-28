import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Button, ConfigProvider, Layout, Menu, Space, Typography } from "antd";
import faIR from "antd/locale/fa_IR";
import { Refine } from "@refinedev/core";
import { HashRouter, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from "react-router";
import { IntelligenceSearchPage } from "../pages/IntelligenceSearchPage";
import { EvidenceReviewPage } from "../pages/EvidenceReviewPage";
import { ModuleOverviewPage } from "../pages/ModuleOverviewPage";
import { ModuleStatusPage } from "../pages/ModuleStatusPage";
import { canonicalRoute } from "./moduleRegistry";
import { theme } from "../theme/theme";
import { BrandMark, NavGlyph } from "../components/BrandIdentity";
const queryClient = new QueryClient({defaultOptions:{queries:{staleTime:30_000,gcTime:300_000,retry:1,refetchOnWindowFocus:false},mutations:{retry:0}}});
const dataProvider = {
 getList: async () => ({data:[],total:0}),
 getOne: async () => {throw new Error("resource_endpoint_not_connected");},
 create: async () => {throw new Error("resource_endpoint_not_connected");},
 update: async () => {throw new Error("resource_endpoint_not_connected");},
 deleteOne: async () => {throw new Error("resource_endpoint_not_connected");},
 getApiUrl: () => "/api"
};
function AppShell(){const location=useLocation();const navigate=useNavigate();const activeKey=location.pathname.startsWith("/modules/intelligence")?"/modules/intelligence/search":location.pathname;const items=[{key:"/modules",icon:<NavGlyph name="overview"/>,label:"نمای کلی"},{key:"/modules/intelligence/search",icon:<NavGlyph name="intelligence"/>,label:"هوشمندی بازار"},{key:"/modules/procurement",icon:<NavGlyph name="procurement"/>,label:"خرید و تأمین"},{key:"/modules/sales",icon:<NavGlyph name="sales"/>,label:"فروش"},{key:"/modules/supply-chain",icon:<NavGlyph name="supply"/>,label:"زنجیره فولاد"}];const signedIn=(()=>{try{const s=JSON.parse(sessionStorage.getItem("fooladban.session.v1")||"null");return !!s?.user}catch{return false}})();const goMain=(query="")=>{if(query.includes("openLogin"))sessionStorage.setItem("fooladban.returnTo",window.location.href);window.location.href=new URL("../"+query,window.location.href).toString()};return <Layout className="fb-app"><Layout.Header className="fb-react-topbar"><div className="fb-react-brand"><BrandMark size={46}/><div><Typography.Text strong>فولادکار</Typography.Text><Typography.Text className="fb-brand-caption">سامانه یکپارچه هوشمندی زنجیره فولاد</Typography.Text></div></div><Space wrap><Button type="default" onClick={()=>window.location.href=new URL("../",window.location.href).toString()}>بازگشت به برنامه اصلی</Button><Button type="default" onClick={()=>goMain(signedIn?"?openAccount=1":"?openLogin=1")}>{signedIn?"حساب کاربری":"ورود کارشناس"}</Button><Button type="default" onClick={()=>navigate("/modules")}>داشبورد ماژول‌ها</Button></Space></Layout.Header><div className="fb-react-nav"><Menu mode="horizontal" selectedKeys={[activeKey]} items={items} onClick={({key})=>navigate(key)} /></div><Layout.Content className="fb-react-content"><Outlet/></Layout.Content><footer className="fb-react-footer">فولادکار · بستر یکپارچه تحلیل و مدیریت زنجیره ارزش فولاد</footer></Layout>}
export function App(){return <QueryClientProvider client={queryClient}><ConfigProvider direction="rtl" locale={faIR} theme={theme}><HashRouter><Refine dataProvider={dataProvider} resources={[{name:"products",list:"/products"},{name:"sources",list:"/sources"},{name:"observations",list:"/observations"},{name:"evidence",list:"/evidence"},{name:"forecasts",list:"/forecasts"}]}><Routes><Route element={<AppShell/>}><Route path="/" element={<Navigate to="/modules" replace/>}/><Route path="/modules" element={<ModuleOverviewPage/>}/><Route path="/modules/intelligence" element={<Navigate to="/modules/intelligence/search" replace/>}/><Route path="/modules/intelligence/search" element={<IntelligenceSearchPage/>}/><Route path="/modules/intelligence/evidence" element={<EvidenceReviewPage/>}/><Route path="/modules/:moduleKey" element={<ModuleStatusPage/>}/><Route path="/intelligence/search" element={<Navigate to={canonicalRoute("/intelligence/search")} replace/>}/><Route path="/evidence/review" element={<Navigate to={canonicalRoute("/evidence/review")} replace/>}/><Route path="*" element={<Navigate to="/modules" replace/>}/></Route></Routes></Refine></HashRouter></ConfigProvider></QueryClientProvider>;}
