import { defineConfig } from 'vite';

// `npm run build`          -> self-contained build in dist/ (what Cloudflare Pages serves)
// `npm run build:artifact` -> same game, but three.js and Rapier load from the jsDelivr CDN
//                             (used for the private Claude preview link)
const CDN = {
  three: 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js',
  '@dimforge/rapier3d-compat': 'https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.14.0/rapier.es.js',
};

export default defineConfig(({ mode }) => ({
  base: './',
  build: {
    target: 'es2022',
    outDir: mode === 'artifact' ? 'dist-artifact' : 'dist',
    chunkSizeWarningLimit: 4000,
    minify: mode === 'artifact' ? false : 'esbuild',
    rollupOptions: mode === 'artifact'
      ? { external: Object.keys(CDN), output: { paths: CDN, entryFileNames: 'game.js', inlineDynamicImports: true } }
      : {},
  },
  server: { host: true },
}));
