import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

/**
 * Names the built entry in /version.json. The running bundle reads its own file name from
 * import.meta.url, so an app left open can tell it is a build behind.
 */
function versionFile(): Plugin {
  return {
    name: 'version-file',
    apply: 'build',
    generateBundle(_options, bundle) {
      const entry = Object.values(bundle).find((item) => item.type === 'chunk' && item.isEntry)
      if (!entry || entry.type !== 'chunk') return
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ entry: entry.fileName.split('/').pop() }),
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    versionFile(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      // The app owns the "new version" prompt; see src/lib/serviceWorker.ts.
      registerType: 'prompt',
      injectRegister: null,
      // public/site.webmanifest stays the one manifest.
      manifest: false,
      injectManifest: {
        globPatterns: [
          '**/*.{js,css,html,svg,png,ico,webmanifest}',
          '**/*-latin-wght-normal-*.woff2',
          '**/*-latin-opsz-normal-*.woff2',
        ],
        globIgnores: ['pads/**', 'fonts/pdf/**', 'og-image.png'],
      },
      devOptions: { enabled: false },
    }),
  ],
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5001/demo-chords/us-central1/api',
        changeOrigin: true,
      },
      '/og': {
        target: 'http://127.0.0.1:5001/demo-chords/us-central1/sharePreview',
        changeOrigin: true,
      },
    },
  },
  test: {
    include: ['srcTest/**/*.test.{ts,tsx}', 'functions/srcTest/**/*.test.ts'],
  },
})
