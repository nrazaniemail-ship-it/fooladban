import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({plugins:[react()],base:"/fooladban/react/",build:{outDir:"dist",sourcemap:true,emptyOutDir:true},server:{port:5173,fs:{allow:["..",".."]}}});