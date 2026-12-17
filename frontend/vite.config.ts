import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const currentDir =
  typeof __dirname !== 'undefined'
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, '..');

function readRepoText(filename: string, fallback: string, trimOutput: boolean): string {
  try {
    const raw = fs.readFileSync(path.join(repoRoot, filename), 'utf-8');
    if (raw.trim().length === 0) {
      return fallback;
    }
    return trimOutput ? raw.trim() : raw;
  } catch {
    return fallback;
  }
}

const appVersion = readRepoText('VERSION', '1.0.0', true);
const changelogMd = readRepoText('CHANGELOG.md', '# Changelog\n', false);

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_CHANGELOG_MD__: JSON.stringify(changelogMd),
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
});
