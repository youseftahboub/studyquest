import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Content Security Policy for the website build: only the game's own scripts may run, so even if
// some text slipped into the page as markup, inline handlers like onerror="..." are blocked.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' data: blob:",
  "connect-src 'self' https://raxlocdktulfrptbzbgn.supabase.co wss://raxlocdktulfrptbzbgn.supabase.co https://generativelanguage.googleapis.com https://api.anthropic.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');
const csp = () => ({
  name: 'studyquest-csp',
  transformIndexHtml: (html) => html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
});

// `npm run build` -> dist/ for GitHub Pages; `npm run build:single` -> one self-contained HTML file.
export default defineConfig(({ mode, command }) => ({
  base: './',
  plugins: mode === 'single' ? [viteSingleFile()] : command === 'build' ? [csp()] : [],
  build: {
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    chunkSizeWarningLimit: 2000,
  },
}));
