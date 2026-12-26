import {defineConfig,loadEnv} from 'vite';
import react from '@vitejs/plugin-react';
import {resolve} from 'node:path';
export default defineConfig(({mode})=>{
 const env=loadEnv(mode,process.cwd(),'');const port=Number(process.env.PORT||env.PORT||5000);
 return {root:resolve(import.meta.dirname,'client'),plugins:[react()],server:{port:5173,strictPort:true,proxy:{'/api':{target:'http://127.0.0.1:'+port,changeOrigin:false}}},build:{outDir:resolve(import.meta.dirname,'dist'),emptyOutDir:true}};
});
