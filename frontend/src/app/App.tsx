import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConfigProvider } from "antd";
import faIR from "antd/locale/fa_IR";
import { Refine } from "@refinedev/core";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { IntelligenceSearchPage } from "../pages/IntelligenceSearchPage";
import { theme } from "../theme/theme";
const queryClient = new QueryClient({defaultOptions:{queries:{staleTime:30_000,gcTime:300_000,retry:1,refetchOnWindowFocus:false},mutations:{retry:0}}});
const dataProvider = {
 getList: async () => ({data:[],total:0}),
 getOne: async () => {throw new Error("resource_endpoint_not_connected");},
 create: async () => {throw new Error("resource_endpoint_not_connected");},
 update: async () => {throw new Error("resource_endpoint_not_connected");},
 deleteOne: async () => {throw new Error("resource_endpoint_not_connected");},
 getApiUrl: () => "/api"
};
export function App(){return <QueryClientProvider client={queryClient}><ConfigProvider direction="rtl" locale={faIR} theme={theme}><BrowserRouter basename="/fooladban/react"><Refine dataProvider={dataProvider} resources={[{name:"products",list:"/products"},{name:"sources",list:"/sources"},{name:"observations",list:"/observations"},{name:"evidence",list:"/evidence"},{name:"forecasts",list:"/forecasts"}]}><Routes><Route path="/intelligence/search" element={<IntelligenceSearchPage/>}/><Route path="*" element={<Navigate to="/intelligence/search" replace/>}/></Routes></Refine></BrowserRouter></ConfigProvider></QueryClientProvider>;}