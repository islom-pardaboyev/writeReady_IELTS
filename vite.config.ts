import { defineConfig, normalizePath, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import { resolve } from 'path';
import { essayTypeOf, promptOf, type QuestionIndexData, type QuestionPageData } from './src/lib/questionData.ts';

// Vite names every module with forward slashes, on every OS. Node's path
// functions give '\' on Windows, so the paths below are built once from a
// normalized root with plain '/' joins, and every id Vite hands in is
// normalized before it is compared. (Windows reads files fine with '/'.)
const ROOT = normalizePath(__dirname);
const SHARED_DIR = `${ROOT}/api/_lib/`;
const SHARED_DEV_URL = '/src/__shared__/';
const SHARED_DEV_DIR = `${ROOT}${SHARED_DEV_URL}`;

/**
 * Dev only. `vercel dev` sends every /api/... request to the serverless
 * functions, so the browser could not load the @shared files from Vite at
 * their real address (/api/_lib/bandScore.ts was a 404, and every page that
 * imports @shared failed to open). While developing, they are served from a
 * made-up folder under /src instead, which vercel dev passes to Vite. The
 * build bundles them into the page code as before and never uses this.
 *
 * The dependency scan is left alone: it reads files straight from disk, not
 * through load() below, so it is given the real file instead.
 */
function sharedFilesOutsideApi(): Plugin {
  return {
    name: 'writeready:shared-files-outside-api',
    apply: 'serve',
    enforce: 'pre',
    resolveId(source, importer, options) {
      // Vite passes `scan` at runtime but leaves it out of the public type.
      if ((options as { scan?: boolean }).scan) return null;
      let path = normalizePath(source.split('?')[0]);
      // The report PDF's files name them by a relative path with .js, so the
      // server can load them too (src/lib/feedbackPdfDoc.ts).
      if (path.startsWith('.') && path.includes('api/_lib/') && importer) {
        path = normalizePath(resolve(importer, '..', path)).replace(/\.js$/, '');
      }
      // An @shared import, after the alias below has turned it into a path.
      if (path.startsWith(SHARED_DIR)) {
        const file = /\.[cm]?[jt]s$/.test(path) ? path : `${path}.ts`;
        if (!existsSync(file)) return null;
        return SHARED_DEV_DIR + file.slice(SHARED_DIR.length);
      }
      // The browser asking for one of them.
      if (path.startsWith(SHARED_DEV_URL)) return ROOT + path;
      if (path.startsWith(SHARED_DEV_DIR)) return path;
      return null;
    },
    async load(id) {
      const path = normalizePath(id.split('?')[0]);
      if (!path.startsWith(SHARED_DEV_DIR)) return null;
      const file = SHARED_DIR + path.slice(SHARED_DEV_DIR.length);
      this.addWatchFile(file);
      return readFile(file, 'utf8');
    },
    // A shared file is served from a made-up address, so Vite did not connect
    // an edit of the real file to it and kept serving the old copy until the
    // server was restarted. This drops the old copy and reloads the page.
    configureServer(server) {
      server.watcher.on('change', (changed) => {
        const file = normalizePath(changed);
        if (!file.startsWith(SHARED_DIR)) return;
        const mod = server.moduleGraph.getModuleById(SHARED_DEV_DIR + file.slice(SHARED_DIR.length));
        if (!mod) return;
        server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      });
    },
  };
}

const LIVE = 'https://www.writeready.uz';

/**
 * Dev only. The live question index is rebuilt once a day, so after the list
 * gains a field (a chart, an essay type) the live copy lacks it until the next
 * build. While developing, the index is read from the live site and every
 * question gets those fields from its own page data, so /questions looks as it
 * will after the build. The charts themselves come through the proxy below.
 */
function liveSampleIndex(): Plugin {
  let cached: Promise<string> | undefined;
  const build = async () => {
    const get = async <T>(path: string) => (await fetch(LIVE + path)).json() as Promise<T>;
    const index = await get<QuestionIndexData>('/question-data/index.json');
    await Promise.all(index.questions.map(async (q) => {
      const page = await get<QuestionPageData>(`/question-data/${q.taskType}/${q.slug}.json`);
      q.excerpt = promptOf(q.taskType, page.questionText);
      if (q.taskType === 'task2') q.essayType = essayTypeOf(page.questionText);
      if (page.image?.kind === 'image') q.image = { src: page.image.src, width: page.image.width, height: page.image.height };
    }));
    return JSON.stringify(index);
  };
  return {
    name: 'writeready:live-sample-index',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/question-data/index.json', (_req, res, next) => {
        cached ??= build();
        cached.then(
          (json) => { res.setHeader('Content-Type', 'application/json'); res.end(json); },
          () => { cached = undefined; next(); },
        );
      });
    },
  };
}

/**
 * The preview server in .claude/launch.json (`--mode preview-server`) often runs
 * beside `vercel dev` in this folder. Sharing node_modules/.vite, one rewrote the
 * pre-bundled packages under the other, whose page then loaded React twice
 * ("Cannot read properties of null (reading 'useRef')"). It gets its own cache.
 */
function previewServerCache(): Plugin {
  return {
    name: 'writeready:preview-server-cache',
    config: (_config, { mode }) => (mode === 'preview-server' ? { cacheDir: 'node_modules/.vite-preview' } : undefined),
  };
}

export default defineConfig({
  plugins: [
    previewServerCache(),
    sharedFilesOutsideApi(),
    liveSampleIndex(),
    react(),
    tailwindcss(),
    VitePWA({
      // 'prompt', not 'autoUpdate': autoUpdate reloads the page the moment a
      // deploy lands, and someone forty minutes into a Task 2 essay would lose
      // the tab out from under them. src/components/ui/AppUpdater.tsx waits for
      // the next link they click instead.
      registerType: 'prompt',
      includeAssets: ['logo.svg', 'logo.png', 'apple-touch-icon.png', 'robots.txt'],
      manifest: {
        id: '/',
        name: 'WriteReady IELTS: AI Writing Coach',
        short_name: 'WriteReady',
        description:
          'Practise IELTS Writing with AI feedback in Uzbek and English. Band scores, grammar corrections and vocabulary upgrades for Task 1 and Task 2.',
        // The landing page, not /dashboard: nothing redirects a signed-out
        // visitor away from the dashboard, so opening the installed app while
        // logged out would land on an empty one.
        start_url: '/',
        scope: '/',
        display: 'standalone',
        lang: 'en',
        categories: ['education'],
        // Same pair index.html sets as <meta name="theme-color">. A manifest
        // cannot vary by colour scheme, so this is the light one.
        theme_color: '#4f46e5',
        background_color: '#f8f9fa',
        icons: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      // vercel.json sends /sw.js with `max-age=0, must-revalidate`. Without
      // that a cached service worker would pin visitors to the deploy they
      // first saw, and AppUpdater would never find a new build.
      workbox: {
        // Pages come from the network first, not from the cache. A cached
        // index.html kept a returning visitor on the old build for the ~10
        // seconds it took the new worker to download everything, and only
        // then did the update notice appear. Now a fresh visit gets the new build
        // at once; the cache is only for when the network is down or slow.
        // /api/ is left out so the API keeps returning real statuses,
        // including the /api/not-found that vercel.json rewrites unknown URLs to.
        // null, not left out: vite-plugin-pwa fills in 'index.html' by default,
        // which would answer every page from the cache again.
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: ({ request, url }) =>
              request.mode === 'navigate' && !url.pathname.startsWith('/api/'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'pages',
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 20 },
            },
          },
        ],
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest}'],
        // Precaching runs for every visitor, not just the ones who install, so
        // it should not spend a student's mobile data on the admin console.
        // These two chunks are ~600 KB together and load from the network on
        // the rare visit that needs them. Vite names a lazy chunk after its
        // module, so renaming those pages means renaming these. index.html is
        // left out too: precached, it would answer '/' from the cache and
        // skip the network-first rule above.
        // The sample-answer pages, their data and charts (built after Vite by
        // scripts/prerender-questions.tsx) are hundreds of files a visitor
        // opens one at a time; they come from the network like any page.
        // The PDF report download (jspdf with canvg and html2canvas) is ~750 KB
        // more that only a download uses; every new visitor fetched it in the
        // background, on a phone's data too.
        globIgnores: [
          '**/AdminPage-*.js', '**/CenterAdminPage-*.js', 'index.html', 'questions/**', 'question-data/**', 'question-images/**',
          '**/jspdf.es.min-*.js', '**/index.es-*.js', '**/html2canvas-*.js',
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
      // Files in api/_lib with no imports, shared by the site and the API.
      '@shared': resolve(__dirname, './api/_lib'),
      // Firestore loads re2js for Pipelines, which the site never uses: about
      // 300 KB off every first visit (src/lib/stubs/re2js.ts).
      're2js': resolve(__dirname, './src/lib/stubs/re2js.ts'),
    },
  },
  // brag-output holds a Chrome profile (its SingletonSocket is a socket file),
  // which the file watcher cannot watch: `vercel dev` then stops with DEV_SYSCALL_ERROR.
  server: {
    watch: {
      ignored: ['**/brag-output/**'],
    },
    // The sample-answer data and charts are written by the production build
    // (scripts/prerender-questions.tsx), so they do not exist while developing.
    // Read them from the live site instead, and /questions is no longer empty.
    proxy: {
      '/question-data': { target: 'https://www.writeready.uz', changeOrigin: true },
      '/question-images': { target: 'https://www.writeready.uz', changeOrigin: true },
    },
  },
  build: {
    rollupOptions: {
      external: ['firebase-admin'],
    },
    rolldownOptions: {
      output: {
        // Fewer, larger shared files. Each lucide icon and each React piece used to be its
        // own tiny file (about 40 small requests on the first visit); a slow connection
        // queued them one after another, so the page waited seconds before it could draw.
        codeSplitting: {
          groups: [
            { name: 'react-vendor', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 20 },
            { name: 'icons', test: /node_modules[\\/]lucide-react[\\/]/, priority: 10 },
            { name: 'firebase', test: /node_modules[\\/](firebase|@firebase)[\\/]/, priority: 15 },
            // Class-name helpers, used by nearly every component. Radix has no group on purpose: one
            // would put every Radix piece on the site into the first visit, used there or not.
            { name: 'classnames', test: /node_modules[\\/](class-variance-authority|clsx|tailwind-merge)[\\/]/, priority: 5 },
          ],
        },
      },
    },
  },
});
