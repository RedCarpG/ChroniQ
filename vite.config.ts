/// <reference types="vitest/config" />
import { configDefaults } from 'vitest/config'
import { realpathSync } from 'node:fs'
import { defineConfig, searchForWorkspaceRoot } from 'vite'
import react from '@vitejs/plugin-react'
import { calendarFeed } from './scripts/feed'
import { serviceWorker } from './scripts/pwa'
import { previewMarks } from './scripts/preview'

// CHRONIQ_CHANNEL=dev builds the preview of the next release, served from dev/ under the site
// (.github/workflows/pages.yml): marked as such, kept out of search engines, its offline cache apart
const preview = process.env.CHRONIQ_CHANNEL === 'dev'

export default defineConfig({
  plugins: [react(), calendarFeed(), serviceWorker({ preview }), ...(preview ? [previewMarks()] : [])],
  base: './',
  // The 3D 问事 page (RFC-oracle-3d) is shown in the preview only until its last step; the release keeps
  // the 2D page, and its build leaves the 3D one (and three.js) out altogether
  define: { __ORACLE_3D__: JSON.stringify(preview) },
  // A worktree (.claude/worktrees/…) may link node_modules to the main checkout's: let the dev server
  // serve files from where it really is too, or the fonts (马善政, 站酷小薇) are refused and the page
  // falls back to the system's
  server: { fs: { allow: [searchForWorkspaceRoot(process.cwd()), realpathSync('node_modules')] } },
  // The calendar needs tyme4ts; chart-page UI and iztro load on demand.
  // Keep the warning below the old 635 kB eager entry bundle.
  // three.js (the 3D 问事 page only) in a chunk of its own, loaded with the scene and cached apart from it
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: { output: { manualChunks: (id) => (/[\/]node_modules[\/]three[\/]/.test(id) ? 'three' : undefined) } },
  },
  // The 紫微 tests cast iztro charts (0.7–1.9 s each on their own); with the whole suite running in
  // parallel on a busy machine they have gone past vitest's 5 s default. 20 s still catches a hang.
  test: {
    testTimeout: 20_000,
    // Development sessions keep their git worktrees under .claude/worktrees/: without this a run in
    // the main checkout also collects every branch's copy of the tests, and the load makes them fail
    exclude: [...configDefaults.exclude, '.claude/**'],
  },
})
