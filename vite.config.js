import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv } from 'vite';
import { apiMiddleware } from './server/api.mjs';

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };
  const api = apiMiddleware(env);
  return {
    plugins: [
      react(), tailwindcss(),
      {
        name: 'karigarbazaar-api',
        configureServer(server) { server.middlewares.use(api); },
        configurePreviewServer(server) { server.middlewares.use(api); },
      },
    ],
    build: {
      rolldownOptions: { output: { codeSplitting: { groups: [
        { name: 'locales', test: /studioLocales\.json$/ },
        { name: 'framework', test: /node_modules[\\/](?:react|react-dom|scheduler|lenis)[\\/]/ },
      ] } } },
    },
    server: {
      fs: { deny: ['.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**', '**/data/*.sqlite*', '**/server/**', '**/*.sql'] },
    },
  };
});
