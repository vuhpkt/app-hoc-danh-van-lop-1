import { defineConfig } from 'vite';
import { readdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { INDEX_PATH, PACK_VERSION, PACKS } from './src/core/audio/generatedPackManifest.ts';

// https://vite.dev/config/
export default defineConfig({
  base: process.env.VITE_BASE_URL || (process.env.GITHUB_ACTIONS ? '/app-hoc-danh-van-lop-1/' : './'),
  plugins: [
    react(),
    {
      name: 'publish-current-audio',
      apply: 'build',
      writeBundle(options) {
        if (!options.dir) return;
        const audioDir = resolve(options.dir, 'audio');
        for (const file of readdirSync(audioDir)) {
          if (file !== INDEX_PATH.split('/').at(-1) && /^(?:audio-map\.json|sprite-main\.|(?:syllables|learning)-index\.)/.test(file)) {
            rmSync(resolve(audioDir, file), { force: true });
          }
        }
        const activeFiles = new Set(PACKS.map(pack => pack.url.split('/').at(-1)));
        const packDir = resolve(audioDir, 'packs', PACK_VERSION);
        for (const file of readdirSync(packDir)) {
          if (file.endsWith('.bin') && !activeFiles.has(file)) rmSync(resolve(packDir, file), { force: true });
        }
      },
    },
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      manifest: false,
      includeAssets: ['manifest.webmanifest'],
      injectManifest: {
        globPatterns: [
          '**/*.{js,css,html,ico,png,jpg,svg,woff2}',
          INDEX_PATH,
        ],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
});
