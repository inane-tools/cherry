import { defineConfig, type Plugin } from 'vite';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { createReadStream, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';

const dirname = path.dirname(fileURLToPath(import.meta.url));
const host = '127.0.0.1';

/** Single source of truth for the app version shown in Settings. */
function appVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(path.join(dirname, 'package.json'), 'utf8')) as {
      version?: string;
    };
    return pkg.version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

function buildStamp(): string {
  let rev = 'nogit';
  try {
    rev = execSync('git rev-parse --short HEAD', { cwd: dirname }).toString().trim();
  } catch {
    /* not a git checkout */
  }
  return `${rev} · ${new Date().toISOString().replace('T', ' ').slice(0, 19)}Z`;
}

/**
 * The build number shown beside the version: the GitHub Actions run number on
 * CI builds (it increases with every run of the Desktop builds workflow), the
 * git short hash for local builds.
 */
function buildNumber(): string {
  const run = process.env.GITHUB_RUN_NUMBER;
  if (run && /^\d+$/.test(run)) return run;
  try {
    return execSync('git rev-parse --short HEAD', { cwd: dirname }).toString().trim() || 'dev';
  } catch {
    return 'dev';
  }
}

/**
 * The Japanese dictionary for romaji (kuromoji's IPA dictionary, 12 gzipped
 * files, ~17 MB) served at /kuromoji/ in development and copied into the
 * build, rather than kept in the repository. The romaji worker fetches the
 * files only when Japanese lyrics are shown with romanization on.
 */
function kuromojiDictionary(): Plugin {
  const source = path.join(dirname, 'node_modules/@patdx/kuromoji/dict');
  const files = () => readdirSync(source).filter(name => /^[a-z_]+\.dat\.gz$/.test(name));
  return {
    name: 'cherry-kuromoji-dictionary',
    configureServer(server) {
      server.middlewares.use('/kuromoji/', (request, response, next) => {
        const name = (request.url ?? '').split('?')[0].replace(/^\//, '');
        if (!files().includes(name)) return next();
        // Plain bytes, no Content-Encoding: the worker gunzips them itself.
        response.setHeader('Content-Type', 'application/octet-stream');
        createReadStream(path.join(source, name)).pipe(response);
      });
    },
    generateBundle() {
      for (const name of files()) {
        this.emitFile({ type: 'asset', fileName: `kuromoji/${name}`, source: readFileSync(path.join(source, name)) });
      }
    },
  };
}

/**
 * Third-party notices for everything bundled into the renderer. Bundling drops
 * the packages' own LICENSE files, and their licenses (MIT, Apache-2.0, BSD,
 * OFL) ask that the notice ships with the code, so the build writes them to
 * licenses/third-party-notices.txt from the modules actually in the bundle.
 * The worker is built separately, and fonts and icons come in through CSS, so
 * those packages are listed by name. The main process keeps its
 * node_modules (with their license files) in the app archive.
 */
function thirdPartyNotices(): Plugin {
  const always = ['@patdx/kuromoji', 'wanakana', '@phosphor-icons/web', '@fontsource-variable/onest',
    '@fontsource-variable/m-plus-2', '@fontsource-variable/noto-sans-sc', 'pretendard'];
  const isLicense = (name: string) => /^(licen[cs]e|copying|notice)/i.test(name);
  /** The package's license files (at its root, else in dist/), else ours in build/notices. */
  const licenseTexts = (root: string, name: string): string[] => {
    for (const folder of [root, path.join(root, 'dist')]) {
      let names: string[] = [];
      try { names = readdirSync(folder).filter(isLicense).sort(); } catch { continue; }
      if (names.length) return names.map(file => readFileSync(path.join(folder, file), 'utf8').trim());
    }
    try { return [readFileSync(path.join(dirname, 'build/notices', `${name.replace('/', '__')}.txt`), 'utf8').trim()]; } catch { return []; }
  };
  const packageRoot = (id: string): string | null => {
    const file = id.replace(/^\0/, '').split('?')[0].replace(/\\/g, '/');
    const match = file.match(/^(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//);
    return match ? match[1] : null;
  };
  return {
    name: 'cherry-third-party-notices',
    apply: 'build',
    generateBundle() {
      const roots = new Set<string>();
      for (const id of this.getModuleIds()) { const root = packageRoot(id); if (root) roots.add(root); }
      for (const name of always) roots.add(path.join(dirname, 'node_modules', name).replace(/\\/g, '/'));
      const sections = [...roots].flatMap(root => {
        let pkg: { name?: string; version?: string; license?: string; homepage?: string };
        try { pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')); } catch { return []; }
        const texts = licenseTexts(root, pkg.name ?? '');
        return [{ name: pkg.name ?? path.basename(root), body: [`${pkg.name}@${pkg.version} (${pkg.license ?? 'see below'})`,
          ...(pkg.homepage ? [pkg.homepage] : []), '', texts.length ? texts.join('\n\n') : `License: ${pkg.license ?? 'unknown'} (no license file in the package)`].join('\n') }];
      }).sort((a, b) => a.name.localeCompare(b.name));
      const header = 'Cherry is MIT licensed. It includes the following third-party software, with their notices.\n'
        + 'The IPADIC dictionary notice is in ipadic.txt beside this file.';
      this.emitFile({ type: 'asset', fileName: 'licenses/third-party-notices.txt',
        source: [header, ...sections.map(section => section.body)].join(`\n\n${'='.repeat(78)}\n\n`) + '\n' });
    },
  };
}

// Frontend served by Vite in development and the app protocol when packaged.
export default defineConfig({
  plugins: [svelte(), tailwindcss(), kuromojiDictionary(), thirdPartyNotices()],
  resolve: { alias: { $lib: path.resolve(dirname, 'src/lib') } },
  define: {
    __CHERRY_BUILD__: JSON.stringify(buildStamp()),
    __APP_VERSION__: JSON.stringify(appVersion()),
    __CHERRY_BUILD_NUMBER__: JSON.stringify(buildNumber()),
  },
  clearScreen: false,
  server: {
    port: 1423,
    strictPort: true,
    host: host || '127.0.0.1',
    // Electron caches dev modules across app restarts, which made edits look
    // like they were not applied. Never cache them while developing.
    headers: { 'Cache-Control': 'no-store' },
    hmr: { host, port: 1423 },
    watch: { ignored: ['**/electron/**'] },
  },
  build: {
    // Match Tailwind 4's browser floor; older browsers cannot render the UI.
    target: 'chrome146',
    minify: 'oxc',
    sourcemap: false,
  },
});
