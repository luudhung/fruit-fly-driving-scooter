import { defineConfig,type UserConfig } from "vite";
import { resolve } from "node:path";
import {rm} from 'node:fs/promises';
import {prepareLibertyBuildPublic,verifyLibertyBuildPublic} from './tools/liberty-build-public.mjs';

export default defineConfig(async({command}):Promise<UserConfig>=>{
 // Production defaults to the current city, including local/CLI deployments.
 // Reference pages require an explicit opt-in and are never a Vercel target.
 const gtaOnly=Boolean(process.env.VERCEL)||process.env.VITE_GTA_ONLY==='1'||(command==='build'&&process.env.VITE_GTA_ONLY!=='0');
 const publicDir=command==='build'&&gtaOnly?await prepareLibertyBuildPublic(__dirname):'public';
 return{
  define: { "import.meta.env.VITE_GTA_ONLY": JSON.stringify(gtaOnly?'1':'0') },
  base: process.env.VITE_BASE_PATH || "/",
  publicDir,
  plugins:command==='build'&&gtaOnly?[{name:'verify-current-city-deployment',closeBundle:async()=>{try{await verifyLibertyBuildPublic(resolve(__dirname,'dist'));}finally{await rm(publicDir,{recursive:true,force:true});}}}]:[],
  assetsInclude: ["**/*.wgsl"],
  build: {
    outDir: "dist",
    target: "esnext",
    rollupOptions: {
      input: gtaOnly?{main:resolve(__dirname,'index.html'),fulllife:resolve(__dirname,'fulllife.html')}:{
        main: resolve(__dirname, "index.html"),
        play: resolve(__dirname, "play.html"),
        bench: resolve(__dirname, "bench.html"),
        upstream: resolve(__dirname, "upstream.html"),
        fulllife: resolve(__dirname, "fulllife.html"),
      },
    },
  },
  server: { port: 8766, host: "127.0.0.1" },
};});
