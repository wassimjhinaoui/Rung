import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// base './' so the build works on any static host or sub-path (GitHub Pages, Cloudflare Pages).
export default defineConfig({
  base: './',
  plugins: [preact()],
});
