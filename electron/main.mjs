import { app, BrowserWindow, BaseWindow, WebContentsView, ipcMain, protocol, net, shell, safeStorage, session, Menu, Tray, nativeImage, nativeTheme, dialog, screen } from 'electron';
import { macMenuTemplate, windowChrome, installMacWindowControls } from './macos.mjs';
import { createMpris } from './mpris.mjs';
import { createLinuxWindow } from './linux-window.mjs';
import { installTextMenu } from './text-menu.mjs';
import { readFile, writeFile, rename, mkdir, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { assetPath, trustedRenderer, externalUrl, fullscreenPermission, pointInBounds } from './policy.mjs';
import { apiHeaders, createApiFetch, createMediaRelay } from './network.mjs';
import { createChromiumFetch } from './chromium-fetch.mjs';
import { captureYouTubeSession, createAuthPersistence } from './login.mjs';
import { createDiscordPresence } from './discord.mjs';
import { createLastfm } from './lastfm.mjs';
import { createTaskbarControls } from './taskbar.mjs';
import { raiseWindow } from './raise-window.mjs';
import { createTrayMenu } from './tray-menu.mjs';
import { createPlaylistImageUpload } from './playlist-image.mjs';
import { createJumpLists, createPlaylistLaunch, playlistArgument } from './jump-list.mjs';
import { createUpdates, updateEnvironment } from './updates.mjs';
import { profileSize, cleanupSteps, clearSessionCaches } from './maintenance.mjs';
import { prepareWindowsIdentity } from './windows-identity.mjs';
import { createMigration, legacySettingsPaths, recoverMigration } from './migration.mjs';
import { createLegacyCredentialReader } from './legacy-credentials.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const assets = join(here, 'assets');
const devUrl = process.env.CHERRY_DEV_URL;
const smoke = process.argv.includes('--smoke-test');
// Production startup never loads the smoke-test module.
const smokeModule = smoke ? await import('./smoke.mjs') : null;
// Exercise light -> dark captions even when the developer's desktop is dark.
if (smoke) nativeTheme.themeSource = 'light';
if (devUrl && !/^http:\/\/127\.0\.0\.1:1423\/?$/.test(devUrl)) throw new Error('Invalid development origin');
app.setName('Cherry');
if (process.platform === 'linux') {
  const disabled = app.commandLine.getSwitchValue('disable-features');
  app.commandLine.appendSwitch('disable-features', [disabled, 'HardwareMediaKeyHandling', 'MediaSessionService'].filter(Boolean).join(','));
}
const appId = smoke ? 'tools.inane.cherry.electron.smoke' : 'tools.inane.cherry.electron';
app.setAppUserModelId(appId);
// Never reuse the released app's settings, cookies, updater state or keychain.
const profilePath = smoke ? process.env.CHERRY_SMOKE_PROFILE || join(app.getPath('temp'), 'cherry-electron-smoke-' + Date.now()) : join(app.getPath('appData'), 'cherry-electron');
app.setPath('userData', profilePath);
app.setPath('sessionData', profilePath);
if (smoke) process.env.CHERRY_SMOKE_PROFILE = profilePath;
protocol.registerSchemesAsPrivileged([
  { scheme: 'cherry', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
  { scheme: 'cherry-media', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);
let window;
let macWindowControls;
let linuxWindowControls;
let mpris;
let login;
let tray;
let settings = {};
let resettingData = false;
let migratingData = false;
let writeChain = Promise.resolve();
const data = name => join(app.getPath('userData'), name);
const migration = createMigration({
  profile: profilePath,
  candidates: legacySettingsPaths({ platform: process.platform, appData: app.getPath('appData'), home: app.getPath('home') }),
  credentials: {
    supported: !smoke && ['win32', 'linux'].includes(process.platform),
    available: () => safeStorage.isEncryptionAvailable() && !(process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text'),
    read: createLegacyCredentialReader({ helperPath: app.isPackaged
      ? join(process.resourcesPath, 'app.asar.unpacked', 'electron', 'legacy-credentials.ps1')
      : join(here, 'legacy-credentials.ps1') }),
    encrypt: plaintext => safeStorage.encryptString(plaintext),
    decrypt: encrypted => safeStorage.decryptString(encrypted),
  },
  chooseFile: async () => {
    const result = await dialog.showOpenDialog(window, { title: 'Choose Tauri Cherry settings',
      properties: ['openFile'], filters: [{ name: 'Cherry settings', extensions: ['json'] }] });
    return result.canceled ? null : result.filePaths[0];
  },
});
const send = (name, value) => { if (window && !window.isDestroyed()) window.webContents.send(name, value); };
const discord = createDiscordPresence();
const lastfm = createLastfm();
const fetchMedia = createMediaRelay(net);
const chromiumApiFetch = createChromiumFetch(options => net.request(options));
const fetchApi = createApiFetch(chromiumApiFetch);
const updates = createUpdates({
  environment: updateEnvironment({ packaged: app.isPackaged, platform: process.platform, env: process.env, smoke }),
  loadUpdater: async () => { const { default: module } = await import('electron-updater'); return module.autoUpdater; },
  emit: state => send('updater-state', state),
  beforeInstall: async () => { await writeChain; await session.defaultSession.flushStorageData(); await discord.clear().catch(() => {}); },
});
const updateTaskbar = createTaskbarControls({ nativeImage, dispatch: id => send('tray://action', id) });
const uploadPlaylistImage = createPlaylistImageUpload({ userAgent: browserAgent });
const playlistLaunch = createPlaylistLaunch(process.argv, id => {
  if (!smoke) { if (window?.isMinimized()) window.restore(); window?.show(); window?.focus(); }
  send('tray://action', 'open-playlist:' + id);
});
const jumpLists = createJumpLists({ app, nativeImage, directory: data('jump-artwork'), iconPath: data('branding/icon.ico') });
async function atomic(name, text) {
  await mkdir(app.getPath('userData'), { recursive: true });
  await writeFile(data(name + '.tmp'), text, { mode: 0o600 });
  await rename(data(name + '.tmp'), data(name));
}
function enqueueWrite(task) {
  const work = writeChain.then(task);
  writeChain = work.catch(() => {});
  return work;
}
async function secretRead(name) {
  try {
    const bytes = await readFile(data(name + '.encrypted'));
    if (!safeStorage.isEncryptionAvailable()) throw new Error('OS credential encryption is unavailable');
    return JSON.parse(safeStorage.decryptString(bytes));
  } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
async function secretWrite(name, value) {
  return enqueueWrite(async () => {
    if (value === null || value === '') { await rm(data(name + '.encrypted'), { force: true }); return; }
    if (!safeStorage.isEncryptionAvailable() || (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')) {
      throw new Error('Secure OS storage is unavailable. Unlock/install a Secret Service keyring first.');
    }
    await atomic(name + '.encrypted', safeStorage.encryptString(JSON.stringify(value)));
  });
}
function permissions(ses) {
  const allowed = (contents, permission, details) => !!window && !window.isDestroyed() && contents === window.webContents
    && fullscreenPermission(permission, details, contents.getURL(), devUrl);
  ses.setPermissionRequestHandler((contents, permission, answer, details) => answer(allowed(contents, permission, details)));
  ses.setPermissionCheckHandler((contents, permission, origin, details) => allowed(contents, permission,
    { ...details, requestingUrl: details.requestingUrl ?? origin }));
}
async function boundedBytes(response, max = 32 * 1024 * 1024) {
  if (Number(response.headers.get('content-length')) > max) { await response.body?.cancel(); throw new Error('Response too large'); }
  const chunks = []; let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.length;
    if (size > max) throw new Error('Response too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
const loginSession = () => session.fromPartition('persist:youtube-login');
let loginAttempt = false;
let loginGeneration = 0;
let loginContext = {};
const secureAuth = createAuthPersistence({
  available: () => safeStorage.isEncryptionAvailable() && !(process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text'),
  read: () => secretRead('auth'), write: value => secretWrite('auth', value), clear: () => secretWrite('auth', null),
});
async function captureLoginContext() {
  if (!login || login.isDestroyed() || new URL(login.webContents.getURL() || 'about:blank').origin !== 'https://music.youtube.com') return;
  const generation = loginGeneration;
  let timeout;
  const value = await Promise.race([
    login.webContents.executeJavaScript("globalThis.ytcfg?.get ? ({ accountIndex: Number(globalThis.ytcfg.get('SESSION_INDEX') ?? 0), selectedChannelId: String(globalThis.ytcfg.get('DELEGATED_SESSION_ID') ?? '') }) : null"),
    new Promise(resolve => { timeout = setTimeout(() => resolve(null), 1000); }),
  ]).catch(() => null).finally(() => clearTimeout(timeout));
  if (generation === loginGeneration && value && Number.isInteger(value.accountIndex) && value.accountIndex >= 0) loginContext = value;
}
async function capturedSession() {
  await captureLoginContext();
  if (!Number.isInteger(loginContext.accountIndex)) throw new Error('Waiting for the YouTube Music account page to finish loading.');
  return captureYouTubeSession(loginSession().cookies, Date.now(), loginContext);
}
function cancelLogin() {
  loginGeneration++;
  loginAttempt = false;
  loginContext = {};
  // Destroy bypasses the normal close handler that captures a successful login.
  if (login && !login.isDestroyed()) login.destroy();
  login = undefined;
}
async function clearAuth() {
  cancelLogin();
  const result = await cleanupSteps([
    ['saved sign-in', () => secureAuth.clear()],
    ['login browser data', () => loginSession().clearData()],
    ['login HTTP credentials', () => loginSession().clearAuthCache()],
    ['login connections', () => loginSession().closeAllConnections()],
  ]);
  if (result.locked.length) throw new Error('Could not clear ' + result.locked.join(', ') + '. Try signing out again.');
}
function browserAgent() { return app.userAgentFallback.replace(/\s(?:Electron|Cherry[^ /]*)\/[^ ]+/g, ''); }
function openLogin() {
  if (resettingData) throw new Error('Restart Cherry to finish clearing data.');
  loginAttempt = true;
  if (login && !login.isDestroyed()) { login.focus(); return; }
  loginContext = {};
  const ses = loginSession(); permissions(ses);
  login = new BrowserWindow({ title: 'Sign in to YouTube Music', width: 1020, height: 780, parent: window,
    webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false } });
  const popup = login;
  const valid = value => { try { const u = new URL(value); return u.protocol === 'https:' && ['youtube.com', 'google.com'].some(host => u.hostname === host || u.hostname.endsWith('.' + host)); } catch { return false; } };
  login.webContents.on('will-navigate', (event, url) => { if (!valid(url)) event.preventDefault(); });
  login.webContents.on('will-redirect', (event, url) => { if (!valid(url)) event.preventDefault(); });
  login.webContents.setWindowOpenHandler(({ url }) => { if (valid(url)) void login.loadURL(url); return { action: 'deny' }; });
  let closing = false;
  login.webContents.on('did-finish-load', () => { void captureLoginContext(); });
  login.on('close', event => {
    if (closing) return;
    event.preventDefault(); closing = true;
    void captureLoginContext().finally(() => { if (!popup.isDestroyed()) popup.close(); });
  });
  login.on('closed', () => { if (login === popup) login = undefined; });
  void login.loadURL('https://music.youtube.com');
}
let updateTrayMenu;
function updateTray(state) {
  mpris?.setModes(state);
  updateTaskbar(window, state);
  // macOS uses the main application's Dock entry, without a menu-bar tray.
  if (process.platform === 'darwin') return;
  if (!tray) {
    tray = new Tray(nativeImage.createFromPath(join(assets, 'icon.png')).resize({ width: 20, height: 20 }));
    tray.setToolTip('Cherry'); tray.on('click', () => raiseWindow(window));
    updateTrayMenu = createTrayMenu({
      apply: template => tray.setContextMenu(Menu.buildFromTemplate(template)),
      action: id => () => send('tray://action', id),
      show: () => raiseWindow(window), quit: () => app.quit(),
    });
  }
  updateTrayMenu(state);
}
const commands = {
  ...(smoke ? smokeModule.smokeCommands({ getWindow: () => window, send }) : {}),
  updater_state: () => updates.state(),
  updater_check: () => updates.check(),
  updater_download: () => updates.download(),
  updater_install: () => updates.install(),
  media_now_playing: ({ info }) => mpris?.update(info),
  media_cleared: () => mpris?.clear(),
  desktop_platform: () => process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'macos' : 'linux',
  'window:minimize': () => window.minimize(),
  'window:close': () => window.close(),
  'window:toggle-maximize': () => window.isMaximized() ? window.unmaximize() : window.maximize(),
  'window:is-maximized': () => window.isMaximized(),
  'window:is-fullscreen': () => window.isFullScreen(),
  // The page gets no pointer events over window-drag regions, so it asks
  // whether the cursor is still over the window at all (video controls).
  'window:cursor-inside': () => pointInBounds(screen.getCursorScreenPoint(), window.getBounds()),
  'window:title': ({ title }) => window.setTitle(String(title).slice(0, 300)),
  set_window_controls_theme: ({ dark }) => { if (typeof dark !== 'boolean') throw new Error('Invalid window controls theme'); linuxControlsDark = dark; refreshLinuxWindowControls(); },
  set_window_zoom: ({ scale }) => { if (!Number.isFinite(scale) || scale < .5 || scale > 3) throw new Error('Invalid zoom'); window.webContents.setZoomFactor(scale); macWindowControls?.refresh(); refreshLinuxWindowControls(); },
  'settings:get': ({ key }) => { if (key !== 'settings') throw new Error('Unknown settings key'); return settings; },
  'settings:set': ({ key, value }) => { if (key !== 'settings' || !value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid settings'); return enqueueWrite(async () => { settings = value; macWindowControls?.setVisible(settings.windowControls !== false); await atomic('settings.json', JSON.stringify(settings)); linuxWindowControls?.setVisible(settings.windowControls !== false); }); },
  'app:relaunch': () => {
    if (migratingData && !migration.committed) throw new Error('Wait for the import to finish before restarting.');
    app.relaunch(); app.quit();
  },
  migration_inspect: args => migration.inspect(args),
  migration_import: args => {
    if (args.accepted !== true) throw new Error('Accept the disclaimer before importing data.');
    migratingData = true;
    cancelLogin();
    return enqueueWrite(() => migration.import(args)).finally(() => { migratingData = migration.committed; });
  },
  'app:open-url': ({ url }) => shell.openExternal(externalUrl(url)),
  open_devtools: () => window.webContents.openDevTools({ mode: 'detach' }),
  close_devtools: () => window.webContents.closeDevTools(),
  auth_load: () => secureAuth.load(),
  auth_save: ({ session: value }) => { if (value?.kind !== 'cookie' || typeof value.cookie !== 'string' || value.cookie.length > 100000) throw new Error('Invalid session'); return secureAuth.save(value); },
  auth_clear: clearAuth,
  secret_load: ({ name }) => { if (name !== 'lastfm') throw new Error('Unknown secret'); return secretRead('lastfm'); },
  secret_save: ({ name, value }) => { if (name !== 'lastfm' || typeof value !== 'string' || value.length > 100000) throw new Error('Invalid secret'); return secretWrite('lastfm', value); },
  open_ytm_login: openLogin,
  close_ytm_login: () => { loginAttempt = false; login?.close(); },
  ytm_login_status: async () => ({ open: !!login, url: login?.webContents.getURL() ?? '', loggedIn: loginAttempt && await capturedSession().then(() => true, () => false) }),
  ytm_login_finish: async () => {
    const generation = loginGeneration;
    if (!loginAttempt || resettingData) throw new Error('Sign-in was cancelled.');
    const captured = await capturedSession();
    if (generation !== loginGeneration || !loginAttempt) throw new Error('Sign-in was cancelled.');
    const value = await secureAuth.save(captured);
    await loginSession().cookies.flushStore();
    if (generation !== loginGeneration) throw new Error('Sign-in was cancelled.');
    login?.close(); loginAttempt = false; return value;
  },
  http_proxy_fetch: async ({ url, method = 'GET', headers = {}, body }) => {
    if (!['GET', 'POST', 'PUT', 'DELETE', 'HEAD'].includes(method) || (body && (typeof body !== 'string' || body.length > 20 * 1024 * 1024))) throw new Error('Invalid HTTP request');
    const clean = apiHeaders(url, headers, browserAgent());
    const response = await fetchApi(url, { method, headers: clean, body: body ?? undefined });
    const bytes = await boundedBytes(response);
    return { status: response.status, headers: Object.fromEntries(response.headers), body: bytes.toString('utf8') };
  },
  http_proxy_fetch_base64: async ({ url }) => (await boundedBytes(await fetchApi(url))).toString('base64'),
  cache_size: () => profileSize(profilePath),
  clear_cache: () => clearSessionCaches([['App', session.defaultSession], ['Login', loginSession()]]),
  clear_local_data: async () => {
    // Ignore subsequent stale renderer writes until relaunch, including queued
    // settings and secret saves. Existing writes finish before deletion.
    resettingData = true;
    cancelLogin();
    await writeChain;
    const result = await cleanupSteps([
      // Chromium clearData does not cover localStorage on our custom scheme.
      ['app browser data', async () => {
        await window.webContents.executeJavaScript('localStorage.clear(); sessionStorage.clear();');
        await session.defaultSession.clearStorageData();
        await session.defaultSession.clearData();
      }],
      ['login browser data', () => clearAuth()],
      ['Last.fm credentials', () => secretWrite('lastfm', null)],
      ['settings', () => enqueueWrite(async () => { settings = {}; await rm(data('settings.json'), { force: true }); })],
      ['migration backups', async () => {
        await rm(data('migration-backups'), { recursive: true, force: true });
        await rm(data('tauri-migration.json'), { force: true });
      }],
      ['Windows playlist shortcuts', () => jumpLists.update([], [])],
      ['shortcut artwork', () => rm(data('jump-artwork'), { recursive: true, force: true })],
      ['Discord presence', () => discord.clear()],
    ]);
    return [...result.removed, ...result.locked.map(name => 'locked:' + name)];
  },
  take_playlist_launch: () => playlistLaunch.take(),
  update_tray: ({ state }) => updateTray(state),
  update_jump_list: ({ pinned, recent }) => jumpLists.update(pinned, recent),
  jump_artwork_cached: ({ thumbnail }) => jumpLists.artworkCached(thumbnail),
  cache_jump_artwork: ({ thumbnail, pngBase64 }) => jumpLists.cacheArtwork(thumbnail, pngBase64),
  upload_playlist_thumbnail: args => uploadPlaylistImage(args),
  lastfm_get_token: args => lastfm.getToken(args),
  lastfm_get_session: args => lastfm.getSession(args),
  lastfm_now_playing: args => lastfm.nowPlaying(args),
  lastfm_scrobble: args => lastfm.scrobble(args),
  discord_set_app_id: ({ appId }) => discord.setAppId(appId),
  discord_status: () => discord.status(),
  discord_clear_presence: () => discord.clear(),
  discord_set_presence: ({ payload }) => discord.setPresence(payload),
};
// Overlay height is in native DIPs; keep it aligned with the 48 CSS-pixel bar.
// Enabling/disabling overlays replaces the native frame, retaining WebContents.
let linuxControlsEnabled = false;
let linuxControlsDark = true;
function refreshLinuxWindowControls() {
  if (linuxControlsEnabled && window && !window.isDestroyed()) {
    window.setTitleBarOverlay({ color: '#00000000', symbolColor: linuxControlsDark ? '#ffffff' : '#000000', height: Math.round(48 * window.webContents.getZoomFactor()) });
  }
}

function attachWindowEvents(host) {
  host.once('ready-to-show', () => { if (!smoke && window === host) host.show(); });
  host.on('resize', () => { if (window === host) send('window-resized', null); });
  host.on('focus', () => { if (window === host) send('window-focus', true); });
  host.on('blur', () => { if (window === host) send('window-focus', false); });
  // Retiring a Linux frame must not quit the app or close its sign-in window.
  host.on('closed', () => { if (window === host) { login?.close(); app.quit(); } });
}

async function main() {
  await app.whenReady();
  try { await recoverMigration(profilePath); }
  catch {
    dialog.showErrorBox('Cherry migration recovery', 'An interrupted import could not be restored. Close Cherry and restore the files in migration-backups inside ' + profilePath + ' before starting again.');
    app.quit(); return;
  }
  permissions(session.defaultSession);
  if (process.platform === 'linux') {
    const { default: Player } = await import('@jellybrick/mpris-service');
    mpris = createMpris({ Player, name: smoke ? 'cherry.smoke.instance' + process.pid : 'cherry',
      dispatch: send,
      raise: () => raiseWindow(window),
      quit: () => app.quit(), onError: error => console.warn('[mpris]', error.message),
    });
  }
  await prepareWindowsIdentity({ appId, assets, directory: data('branding'), register: !smoke }).catch(error => console.warn('[windows] Could not register app name/icon:', error.message));
  try { settings = JSON.parse(await readFile(data('settings.json'), 'utf8')); } catch { settings = {}; }
  protocol.handle('cherry', async request => {
    try {
      const url = new URL(request.url);
      if (url.host !== 'app' || request.method !== 'GET') return new Response('Not found', { status: 404 });
      const response = await net.fetch(pathToFileURL(assetPath(join(here, '../dist'), url.pathname === '/' ? '/index.html' : url.pathname)).href);
      const headers = new Headers(response.headers);
      headers.set('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; font-src 'self' data:; media-src 'self' https: blob: cherry-media:; connect-src 'self' https: blob: cherry-media:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-src 'none'");
      return new Response(response.body, { status: response.status, headers });
    } catch { return new Response('Not found', { status: 404 }); }
  });
  protocol.handle('cherry-media', async request => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Range', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges' };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: cors });
    try {
      const source = new URL(request.url).searchParams.get('url');
      const headers = new Headers(); const range = request.headers.get('range'); if (range) headers.set('range', range);
      headers.set('user-agent', browserAgent()); headers.set('accept-encoding', 'identity');
      const response = await fetchMedia(source, { headers, signal: request.signal });
      if (!response.ok) console.warn('[media] CDN returned HTTP ' + response.status);
      const output = new Headers(cors);
      for (const name of ['content-type', 'content-length', 'content-range', 'accept-ranges']) if (response.headers.has(name)) output.set(name, response.headers.get(name));
      return new Response(response.body, { status: response.status, headers: output });
    } catch { return new Response('Media request failed', { status: 502, headers: cors }); }
  });
  const windowOptions = { title: 'Cherry', width: 1280, height: 850, minWidth: 460, minHeight: 540,
    ...windowChrome(process.platform, settings.windowControls !== false), show: false, backgroundColor: '#0a0a0f', icon: join(assets, 'icon.png'),
    webPreferences: { preload: join(here, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, backgroundThrottling: !smoke } };
  linuxControlsDark = settings.theme === 'dark' || (settings.theme !== 'light' && nativeTheme.shouldUseDarkColors);
  if (process.platform === 'linux') {
    linuxWindowControls = createLinuxWindow({ BaseWindow, WebContentsView, options: windowOptions,
      controlsVisible: settings.windowControls !== false,
      onCreated: (next, controlsVisible) => {
        window = next;
        linuxControlsEnabled = controlsVisible;
        login?.setParentWindow(next);
        attachWindowEvents(next);
        refreshLinuxWindowControls();
      },
    });
  } else {
    window = new BrowserWindow(windowOptions);
    attachWindowEvents(window);
  }
  if (process.platform === 'darwin') {
    macWindowControls = installMacWindowControls(window);
    macWindowControls.setVisible(settings.windowControls !== false);
    Menu.setApplicationMenu(Menu.buildFromTemplate(macMenuTemplate()));
    app.on('activate', () => {
      if (!window || window.isDestroyed()) return;
      if (window.isMinimized()) window.restore();
      window.show(); window.focus();
    });
  }
  installTextMenu(window, Menu, () => window);
  if (process.platform === 'win32') window.setAppDetails({ appId, appIconPath: data('branding/icon.ico'), relaunchDisplayName: 'Cherry', relaunchCommand: [process.execPath, ...(!app.isPackaged ? [app.getAppPath()] : [])].map(value => '"' + value + '"').join(' ') });
  ipcMain.handle('desktop:invoke', async (event, command, args = {}) => {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame || !trustedRenderer(event.senderFrame.url, devUrl)) throw new Error('Untrusted IPC sender');
    if (!Object.hasOwn(commands, command)) throw new Error('Desktop feature not ported: ' + String(command));
    if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Invalid command arguments');
    if (migratingData) {
      // The renderer still holds the pre-import settings. Ignore its delayed
      // saves until restart so an unrelated subscription cannot undo the import.
      if (['settings:set', 'secret_save', 'update_jump_list', 'cache_jump_artwork'].includes(command)) return;
      if (['migration_inspect', 'migration_import', 'auth_save', 'auth_clear', 'ytm_login_finish', 'open_ytm_login', 'clear_local_data', 'updater_check', 'updater_download', 'updater_install'].includes(command)) throw new Error('Restart Cherry to finish importing data.');
    }
    if (resettingData) {
      if (['settings:set', 'secret_save', 'update_jump_list', 'cache_jump_artwork'].includes(command)) return;
      if (['migration_inspect', 'migration_import', 'auth_save', 'ytm_login_finish', 'open_ytm_login', 'updater_check', 'updater_download', 'updater_install'].includes(command)) throw new Error('Restart Cherry to finish clearing data.');
      if (command === 'auth_load' || command === 'secret_load') return null;
    }
    return commands[command](args);
  });
  window.webContents.on('did-start-navigation', details => { if (details.isMainFrame && !details.isSameDocument) playlistLaunch.reset(); });
  window.webContents.on('render-process-gone', () => { playlistLaunch.reset(); void discord.clear().catch(() => {}); });
  window.webContents.on('will-navigate', (event, url) => { if (!trustedRenderer(url, devUrl)) event.preventDefault(); });
  window.webContents.setWindowOpenHandler(({ url }) => { try { void shell.openExternal(externalUrl(url)); } catch {} return { action: 'deny' }; });
  if (devUrl) console.log('[desktop] Loading ' + devUrl);
  await window.loadURL(devUrl ?? 'cherry://app/index.html');
  // Some Windows launch configurations suppress the first native ShowWindow.
  // Reveal again after navigation instead of relying only on ready-to-show.
  if (!smoke) { window.show(); window.focus(); }
  // CI owns an isolated desktop. Let Chromium paint the test window there;
  // hidden/throttled server windows can retain stale native computed colors.
  else if (process.env.CI === 'true') window.showInactive();
  if (devUrl) console.log('[desktop] App loaded' + (smoke ? ' (hidden smoke test)' : ''));
  if (smoke) await smokeModule.runSmokeTest({
    window, assets, data, loginSession, chromiumApiFetch, updateTray, updateTaskbar, getTray: () => tray,
    primeLogin: context => { loginAttempt = true; loginContext = context; },
  });
}
if (!app.requestSingleInstanceLock({ playlistId: playlistArgument(process.argv) })) {
  // A relaunch only focuses the owner; don't leave a second Dock tile while exiting.
  if (process.platform === 'darwin') app.dock.hide();
  app.quit();
}
else {
  app.on('second-instance', (_event, argv, _directory, extra) => {
    playlistLaunch.receive(typeof extra?.playlistId === 'string' ? ['--open-playlist', extra.playlistId] : argv); if (!smoke) { if (window?.isMinimized()) window.restore(); window?.show(); window?.focus(); } });
  app.on('will-quit', () => { mpris?.close(); discord.close(); tray?.destroy(); });
  void main().catch(error => { console.error('Electron startup failed:', error); app.exit(1); });
}
