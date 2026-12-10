// Packaged-app smoke test (`npm run test:smoke`, `--smoke-test`).
// Kept out of main.mjs so production startup never loads it: main.mjs only
// imports this module when the smoke flag is present. It still ships in the
// package because the smoke test runs against the packaged build.
import { app, Menu, nativeImage, net, session } from 'electron';
import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';

/** Smoke-only IPC commands, merged into the main command table. */
export function smokeCommands({ getWindow, send }) {
  return {
    'smoke:traffic-lights': () => getWindow().getWindowButtonPosition(),
    'smoke:zoom': () => getWindow().webContents.getZoomFactor(),
    'smoke:mpris': async ({ shuffle, loopStatus } = {}) => {
      const { sessionBus, Variant } = await import('@jellybrick/dbus-next');
      const bus = sessionBus();
      try {
        const proxy = await bus.getProxyObject('org.mpris.MediaPlayer2.cherry.smoke.instance' + process.pid, '/org/mpris/MediaPlayer2');
        const properties = proxy.getInterface('org.freedesktop.DBus.Properties');
        const iface = 'org.mpris.MediaPlayer2.Player';
        if (typeof shuffle === 'boolean') await properties.Set(iface, 'Shuffle', new Variant('b', shuffle));
        if (loopStatus) await properties.Set(iface, 'LoopStatus', new Variant('s', loopStatus));
        return { shuffle: (await properties.Get(iface, 'Shuffle')).value, loopStatus: (await properties.Get(iface, 'LoopStatus')).value };
      } finally { bus.disconnect(); }
    },
    'smoke:dispatch': ({ action }) => send('tray://action', action),
    'smoke:second-instance': ({ legacy = false }) => promisify(execFile)(process.execPath, [...(!app.isPackaged ? [app.getAppPath()] : []), '--smoke-test', ...(legacy ? ['--open-playlist', 'VLSMOKE'] : ['--open-playlist=VLSMOKE'])], { windowsHide: true, timeout: 10000 }),
  };
}

/**
 * Runs the smoke checks against the loaded window, prints ELECTRON_SMOKE_PASS
 * and quits. Any failure throws, which main.mjs turns into a non-zero exit.
 */
export async function runSmokeTest({ window, assets, data, loginSession, primeLogin, updateTray, getTray, updateTaskbar, chromiumApiFetch }) {
  await loginSession().cookies.set({ url: 'https://music.youtube.com/', name: 'SID', value: 'smoke-session-identity' });
  await loginSession().cookies.set({ url: 'https://www.youtube.com/', name: 'SAPISID', value: 'smoke-signing-cookie' });
  primeLogin({ accountIndex: 2, selectedChannelId: 'smoke-brand' });
  const smokeArtwork = nativeImage.createFromPath(join(assets, 'icon.png')).resize({ width: 64, height: 64 }).toPNG().toString('base64');
  if (process.platform === 'darwin') {
    if (!Menu.getApplicationMenu()?.getMenuItemById('mac-edit-menu')) throw new Error('macOS application menu missing');
    updateTray({});
    if (getTray()) throw new Error('macOS must not create a tray');
  }
  if (process.platform === 'win32' && updateTaskbar(window, { hasTrack: true, playing: true }) !== true) throw new Error('Native taskbar toolbar rejected enabled buttons');
  const { testMediaTransport } = await import('./media-transport.smoke.mjs');
  await testMediaTransport((url, options) => net.fetch(url, options));
  const { testApiTransport } = await import('./api-transport.smoke.mjs');
  await testApiTransport(chromiumApiFetch, session.defaultSession.cookies);
  const { default: updaterModule } = await import('electron-updater');
  if (typeof updaterModule.autoUpdater.checkForUpdates !== 'function') throw new Error('Packaged updater dependency missing');
  const errors = [];
  window.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
  const result = await window.webContents.executeJavaScript(`(async () => {
    const bridge = window.cherryDesktop;
    if (!bridge || typeof require !== 'undefined' || typeof process !== 'undefined') throw Error('Renderer isolation failed');
    for (let i = 0; i < 100 && !document.querySelector('[data-auth-gate]'); i++) await new Promise(r => setTimeout(r, 100));
    if (!document.querySelector('[data-auth-gate]')) throw Error('App did not mount');
    const actionProbe = [];
    const stopActionProbe = bridge.subscribe('tray://action', payload => actionProbe.push(payload));
    await bridge.invoke('smoke:dispatch', { action: 'probe' });
    await new Promise(resolve => setTimeout(resolve, 50));
    if (actionProbe[0] !== 'probe') throw Error('Native action event did not reach renderer');
    await bridge.invoke('smoke:second-instance');
    for (let i = 0; i < 50 && !actionProbe.includes('open-playlist:VLSMOKE'); i++) await new Promise(resolve => setTimeout(resolve, 20));
    if (!actionProbe.includes('open-playlist:VLSMOKE')) throw Error('Second-instance playlist launch was not delivered: ' + JSON.stringify(actionProbe));
    await bridge.invoke('smoke:second-instance', { legacy: true });
    for (let i = 0; i < 50 && actionProbe.filter(action => action === 'open-playlist:VLSMOKE').length < 2; i++) await new Promise(resolve => setTimeout(resolve, 20));
    if (actionProbe.filter(action => action === 'open-playlist:VLSMOKE').length !== 2) throw Error('Legacy playlist launch did not survive Chromium argument reordering');
    stopActionProbe();
    await bridge.invoke('smoke:dispatch', { action: 'shuffle' });
    for (let i = 0; i < 250 && !(await bridge.invoke('settings:get', { key: 'settings' })).shuffle; i++) await new Promise(resolve => setTimeout(resolve, 20));
    if (!(await bridge.invoke('settings:get', { key: 'settings' })).shuffle) throw Error('Native action did not reach the app action router');
    // DASH initializes from a generated Blob manifest in installed builds.
    const manifestProbe = URL.createObjectURL(new Blob(['<MPD/>'], { type: 'application/dash+xml' }));
    try {
      const manifestText = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest(); xhr.open('GET', manifestProbe);
        xhr.onload = () => resolve(xhr.responseText); xhr.onerror = () => reject(Error('Packaged CSP blocked the DASH manifest'));
        xhr.send();
      });
      if (manifestText !== '<MPD/>') throw Error('Packaged manifest load failed');
    } finally { URL.revokeObjectURL(manifestProbe); }
    const platform = await bridge.invoke('desktop_platform');
    const updateState = await bridge.invoke('updater_state');
    if (updateState.environment !== 'development' || (await bridge.invoke('updater_check')).phase !== 'idle') throw Error('Smoke profile attempted real updates');
    if (platform === 'windows') {
      const caption = document.querySelector('.win-caption');
      if (!caption || caption.querySelectorAll('.win-glyph').length !== 3) throw Error('Windows Segoe captions missing');
      const glyph = caption.querySelector('.win-glyph');
      if (glyph.textContent !== '\uE921' || !getComputedStyle(glyph).fontFamily.includes('Segoe')) throw Error('Incorrect native caption glyph');
      const root = document.documentElement;
      const wasLight = root.classList.contains('light');
      const wasDark = root.classList.contains('dark');
      // Exercise the same class pair as appearance.ts, allowing the renderer
      // to finish recalculating native colors on a fresh/headless Windows VM.
      async function checkCaptionTheme(light, expected) {
        root.classList.toggle('light', light);
        root.classList.toggle('dark', !light);
        const button = caption.querySelector('button');
        let actual;
        for (let i = 0; i < 25; i++) {
          actual = getComputedStyle(button).color;
          if (actual === expected) return;
          await new Promise(resolve => setTimeout(resolve, 20));
        }
        const rules = [];
        function scanRules(list) {
          for (const rule of list) {
            if (rule.selectorText?.includes('win-caption')) rules.push(rule.cssText);
            if (rule.cssRules) scanRules(rule.cssRules);
          }
        }
        for (const sheet of document.styleSheets) { try { scanRules(sheet.cssRules); } catch {} }
        throw Error('Caption color mismatch: ' + JSON.stringify({ light, expected, actual, classes: root.className, captionClass: caption.className, connected: caption.isConnected, buttonMatches: button.matches('html:not(.light) .win-caption > button'), forcedColors: matchMedia('(forced-colors: active)').matches, rules, html: button.outerHTML, scheme: getComputedStyle(root).colorScheme }));
      }
      try {
        await checkCaptionTheme(true, 'rgb(0, 0, 0)');
        await checkCaptionTheme(false, 'rgb(255, 255, 255)');
      } finally {
        root.classList.toggle('light', wasLight);
        root.classList.toggle('dark', wasDark);
      }
      await bridge.invoke('set_window_zoom', { scale: 1.65 });
      if (Math.abs(await bridge.invoke('smoke:zoom') - 1.65) > .001) throw Error('Caption/app zoom mismatch');
      await bridge.invoke('set_window_zoom', { scale: 1.1 });
    }
    await bridge.invoke('settings:set', { key: 'settings', value: { lyricsEnabled: true, theme: 'dark' } });
    const settings = await bridge.invoke('settings:get', { key: 'settings' });
    if (!settings.lyricsEnabled) throw Error('Settings round trip failed');
    await bridge.invoke('secret_save', { name: 'lastfm', value: 'smoke-secret' });
    if (await bridge.invoke('secret_load', { name: 'lastfm' }) !== 'smoke-secret') throw Error('Encrypted secret round trip failed');
    const login = await bridge.invoke('ytm_login_status');
    if (!login.loggedIn || login.open) throw Error('Closed login cookie detection failed');
    const captured = await bridge.invoke('ytm_login_finish');
    if (!captured.cookie.includes('SID=smoke-session-identity') || !captured.cookie.includes('SAPISID=smoke-signing-cookie')) throw Error('Cookie capture incomplete');
    if (captured.accountIndex !== 2 || captured.selectedChannelId !== 'smoke-brand') throw Error('Account identity capture incomplete');
    if ((await bridge.invoke('auth_load')).cookie !== captured.cookie) throw Error('Captured auth was not persisted');
    await bridge.invoke('auth_clear');
    if (await bridge.invoke('auth_load')) throw Error('Logout retained saved auth');
    if ((await bridge.invoke('ytm_login_status')).loggedIn) throw Error('Logout retained login cookies');
    if (!(await bridge.invoke('discord_set_app_id', { appId: '' })).configured) throw Error('Discord configuration failed');
    await bridge.invoke('discord_clear_presence');
    await bridge.invoke('cache_jump_artwork', { thumbnail: 'smoke-artwork', pngBase64: ${JSON.stringify(smokeArtwork)} });
    if (!(await bridge.invoke('jump_artwork_cached', { thumbnail: 'smoke-artwork' }))) throw Error('Shortcut artwork round trip failed');
    const checkbox = document.querySelector('.cherry-gate input[type="checkbox"]');
    if (!checkbox) throw Error('Welcome acceptance control missing');
    checkbox.click(); await new Promise(resolve => setTimeout(resolve, 0));
    // The welcome card has no Settings button; Settings opens over the gate
    // with its shortcut (Ctrl/Cmd + ,), as it does for a user.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ',', ctrlKey: platform !== 'macos', metaKey: platform === 'macos', bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 50));
    if (platform === 'linux' || platform === 'macos') {
      // Reproduce the right queue rail without requiring a live signed-in account.
      const rail = document.createElement('aside');
      rail.className = 'cherry-sidebar';
      rail.style.cssText = 'width:320px;flex-shrink:0';
      rail.setAttribute('aria-label', 'Playback queue');
      document.querySelector('main').parentElement.parentElement.appendChild(rail);
      const actions = document.querySelector('.cherry-topbar-actions');
      const probe = document.createElement('button');
      probe.style.cssText = 'width:32px;height:32px';
      actions.appendChild(probe);
      try {
        const before = getComputedStyle(rail, '::before');
        if (!['none', 'normal', ''].includes(before.content)) throw Error('Queue rail adds a titlebar drag strip');
        const bounds = probe.getBoundingClientRect();
        if (getComputedStyle(probe).getPropertyValue('-webkit-app-region') !== 'no-drag') throw Error('Topbar menu is a drag region');
        if (document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2) !== probe) throw Error('Queue or overlay blocks the topbar menu');
      } finally { rail.remove(); probe.remove(); }
    }
    if (platform === 'linux') {
      const overlay = navigator.windowControlsOverlay;
      if (!overlay?.visible) throw Error('Linux native window controls missing');
      if (document.querySelector('.win-caption')) throw Error('Duplicate renderer captions on Linux');
      const beforeSettings = await bridge.invoke('settings:get', { key: 'settings' });
      const marker = document.createElement('span');
      marker.id = 'smoke-window-survived';
      document.body.appendChild(marker);
      for (const visible of [false, true, false, true]) {
        await bridge.invoke('settings:set', { key: 'settings', value: { ...beforeSettings, windowControls: visible } });
        for (let attempt = 0; attempt < 50 && overlay.visible !== visible; attempt++) await new Promise(resolve => setTimeout(resolve, 20));
        if (overlay.visible !== visible) throw Error('Linux controls visibility did not update live');
        if (document.getElementById(marker.id) !== marker) throw Error('Changing Linux controls reloaded the app');
      }
      marker.remove();

      for (const [request, expected] of [
        [{ shuffle: false }, { shuffle: false }], [{ shuffle: true }, { shuffle: true }],
        [{ loopStatus: 'Track' }, { repeat: 'one' }], [{ loopStatus: 'Playlist' }, { repeat: 'all' }],
        [{ loopStatus: 'None' }, { repeat: 'off' }],
      ]) {
        await bridge.invoke('smoke:mpris', request);
        let converged = false;
        for (let attempt = 0; attempt < 100; attempt++) {
          const saved = await bridge.invoke('settings:get', { key: 'settings' });
          const reported = await bridge.invoke('smoke:mpris');
          converged = Object.entries(expected).every(([key, value]) => saved[key] === value)
            && Object.entries(request).every(([key, value]) => reported[key] === value);
          if (converged) break;
          await new Promise(resolve => setTimeout(resolve, 20));
        }
        if (!converged) throw Error('MPRIS request did not synchronize queue, settings and desktop: ' + JSON.stringify(request));
      }

      for (const scale of [0.55, 1.1, 1.65, 2.2, 1.1]) {
        await bridge.invoke('set_window_zoom', { scale });
        await new Promise(resolve => setTimeout(resolve, 100));
        const rect = overlay.getTitlebarAreaRect();
        if (Math.abs(rect.height - 48) > 2) throw Error('Linux controls did not follow UI zoom: ' + JSON.stringify(rect));
        const shell = document.querySelector('.cherry-shell');
        const header = document.querySelector('header');
        if (shell.classList.contains('left-controls') !== (rect.x > 0)) throw Error('Linux control side not reflected in layout');
        const right = innerWidth - rect.x - rect.width;
        if (parseFloat(getComputedStyle(header).paddingRight) + 1 < right) throw Error('Header overlaps native Linux controls');
        if (rect.x > 0 && header.getBoundingClientRect().left + parseFloat(getComputedStyle(header).paddingLeft) + 1 < rect.x) throw Error('Header overlaps left Linux controls');
      }
    }
    if (platform === 'macos') {
      const header = document.querySelector('header.macos');
      if (!header) throw Error('macOS topbar missing');
      const shell = document.querySelector('.cherry-shell');
      // Drive the same state as a user. Mutating Svelte-owned inline styles
      // races with resize renders when Chromium applies the native zoom.
      const zoom = document.querySelector('input[aria-label="UI zoom"]');
      if (!zoom) throw Error('UI zoom control missing');
      const previousZoom = zoom.value;
      try {
        for (const value of [0.5, 1, 2]) {
          const scale = value * 1.1;
          zoom.value = value;
          zoom.dispatchEvent(new Event('input', { bubbles: true }));
          let measured;
          let aligned = false;
          for (let attempt = 0; attempt < 50; attempt++) {
            const nativeZoom = await bridge.invoke('smoke:zoom');
            const position = await bridge.invoke('smoke:traffic-lights');
            const bounds = header.getBoundingClientRect();
            const padding = parseFloat(getComputedStyle(header).paddingLeft);
            measured = { scale, nativeZoom, position, left: bounds.left, height: bounds.height, padding,
              cssScale: getComputedStyle(shell).getPropertyValue('--cherry-ui-scale'), sidebar: shell.dataset.sidebarLayout };
            aligned = Math.abs(nativeZoom - scale) < .001
              && Math.abs(position.y + 7 - bounds.height * scale / 2) <= 1
              && bounds.left + padding >= 78 / scale - .5;
            if (aligned) break;
            await new Promise(resolve => setTimeout(resolve, 20));
          }
          if (!aligned) throw Error('macOS window controls/layout did not align: ' + JSON.stringify(measured));
        }
      } finally {
        zoom.value = previousZoom;
        zoom.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (header.querySelector('button[aria-label=Minimize]')) throw Error('Duplicate macOS window controls');
    }
    const heading = [...document.querySelectorAll('h2')].find(node => node.textContent === 'Integrations');
    const integrations = heading?.closest('section');
    if (!integrations) throw Error('Integrations settings missing');
    // Integrations starts collapsed; open it the way a user would.
    const integrationsHeader = integrations.querySelector('[role="button"][aria-expanded]');
    if (integrationsHeader?.getAttribute('aria-expanded') === 'false') integrationsHeader.click();
    await new Promise(resolve => setTimeout(resolve, 250));
    const discordSwitch = integrations.querySelector('button[role="switch"][aria-label="Discord"]');
    if (!discordSwitch || discordSwitch.disabled || discordSwitch.closest('[inert]')) throw Error('Discord integration cannot be enabled');
    discordSwitch.click();
    for (let attempt = 0; attempt < 50; attempt++) {
      if ((await bridge.invoke('settings:get', { key: 'settings' })).discordEnabled) break;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    if (!(await bridge.invoke('settings:get', { key: 'settings' })).discordEnabled) throw Error('Discord toggle did not persist');
    discordSwitch.click();
    for (const placeholder of ['API key', 'Shared secret']) {
      const input = integrations.querySelector('input[placeholder="' + placeholder + '"]');
      if (!input || input.disabled) throw Error('Last.fm settings unavailable');
      input.value = 'synthetic-test'; input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await new Promise(resolve => setTimeout(resolve, 0));
    const connectLastfm = [...integrations.querySelectorAll('button')].find(button => button.textContent.includes('Connect Last.fm'));
    if (!connectLastfm || connectLastfm.disabled || connectLastfm.closest('[inert]')) throw Error('Last.fm cannot be connected from settings');
    let rejected = false;
    try { await bridge.invoke('http_proxy_fetch', { url: 'file:///private' }); } catch { rejected = true; }
    if (!rejected) throw Error('Network validation failed');
    localStorage.setItem('smoke-preserved', 'queue and preferences');
    const cleanup = await bridge.invoke('clear_cache');
    if (cleanup.locked.length) throw Error('Native cache clear failed: ' + cleanup.locked.join(', '));
    if (localStorage.getItem('smoke-preserved') !== 'queue and preferences') throw Error('Cache clear removed app data');
    if (await bridge.invoke('secret_load', { name: 'lastfm' }) !== 'smoke-secret') throw Error('Cache clear removed credentials');
    if (!(await bridge.invoke('cache_size') > 0)) throw Error('Profile size did not include local data');
    const wiped = await bridge.invoke('clear_local_data');
    if (wiped.some(name => name.startsWith('locked:'))) throw Error('Full reset incomplete: ' + wiped.join(', '));
    await bridge.invoke('settings:set', { key: 'settings', value: { stale: true } });
    await bridge.invoke('secret_save', { name: 'lastfm', value: 'stale-secret' });
    if (Object.keys(await bridge.invoke('settings:get', { key: 'settings' })).length) throw Error('Stale renderer settings survived reset');
    if (localStorage.getItem('smoke-preserved')) throw Error('Full reset retained localStorage');
    return { platform, dashManifest: true, mediaTransport: true, updater: true, windowsCaptions: platform === 'windows', maintenance: true, logout: true, mounted: true, isolated: true, settings: true, encryptedSecrets: true, loginCapture: true, networkPolicy: true, discordConfiguration: true, shortcutArtwork: true, integrationSettings: true, nativeActionIPC: true, warmPlaylistLaunch: true, nativeToolbar: true };
  })()`);
  for (const name of ['settings.json', 'lastfm.encrypted', 'auth.encrypted']) {
    try { await readFile(data(name)); throw new Error('Reset retained ' + name); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  if ((await loginSession().cookies.get({})).length) throw new Error('Logout retained browser cookies');
  if (errors.length) throw new Error(errors.join('\n'));
  console.log('ELECTRON_SMOKE_PASS ' + JSON.stringify(result));
  app.quit();
}
