// GIM Item Finder - standalone Windows shell.
// The finder itself (index.html, items.json, map tiles...) lives in the "content" folder next to this app.
// Claude updates that folder from chat; the app reloads by itself when content/version.txt changes.
const { app, BrowserWindow, protocol, net, screen, Tray, Menu, nativeImage, globalShortcut, ipcMain, shell } = require('electron');
const path = require('path'), fs = require('fs'), crypto = require('crypto'), { pathToFileURL } = require('url');

const ROOT = path.resolve(process.env.GIM_CONTENT || path.join(path.dirname(process.execPath), 'content'));
protocol.registerSchemesAsPrivileged([{ scheme: 'gim', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
if (!app.requestSingleInstanceLock()) { app.quit(); }

let win = null, tray = null, trayMenu = [], icon = null;
const send = (ch, ...a) => { if (win && !win.isDestroyed()) win.webContents.send(ch, ...a); };

function createWindow(){
  const wa = screen.getPrimaryDisplay().workArea;
  win = new BrowserWindow({
    width: 460, height: 720, x: Math.round(wa.x + (wa.width - 460) / 2), y: Math.round(wa.y + (wa.height - 720) / 2),
    icon: path.join(__dirname, 'icon.ico'), frame: false, transparent: true, hasShadow: false, alwaysOnTop: true, skipTaskbar: false, resizable: true,
    minWidth: 1, minHeight: 1, backgroundColor: '#00000000', title: 'GIM Item Finder', show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false, backgroundThrottling: false }
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('gim://')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  win.once('ready-to-show', () => win.show());
  // a reload keeps click-through on; switch it off so the page starts clickable
  win.webContents.on('did-start-loading', () => { if (win) win.setIgnoreMouseEvents(false); });
  if (process.env.GIM_DEBUG) win.webContents.on('console-message', (e, lvl, msg) => fs.appendFileSync(process.env.GIM_DEBUG, msg + '\n'));
  win.loadURL('gim://app/index.html');
  win.on('closed', () => { win = null; });
}

// ---- the small desktop API the finder page uses (same shape as Claude's desktop apps)
ipcMain.handle('quit', () => app.quit());
ipcMain.handle('getBounds', () => win.getBounds());
ipcMain.handle('setBounds', (e, b) => { const c = win.getBounds(); win.setBounds({ x: Math.round(b.x ?? c.x), y: Math.round(b.y ?? c.y), width: Math.round(b.width ?? c.width), height: Math.round(b.height ?? c.height) }); });
ipcMain.handle('place', (e, p) => {
  const d = screen.getDisplayMatching(win.getBounds()).workArea, c = win.getBounds();
  const w = Math.min(Math.round(p.width ?? c.width), d.width), h = Math.min(Math.round(p.height ?? c.height), d.height);
  let x = c.x, y = c.y;
  if (p.anchor === 'center') { x = d.x + (d.width - w) / 2; y = d.y + (d.height - h) / 2; }
  else if (p.anchor) { const m = p.margin || 0; x = p.anchor.endsWith('left') ? d.x + m : d.x + d.width - w - m; y = p.anchor.startsWith('top') ? d.y + m : d.y + d.height - h - m; }
  win.setBounds({ x: Math.round(x), y: Math.round(y), width: w, height: h });
  const [aw, ah] = win.getSize(); return { width: aw, height: ah };
});
ipcMain.handle('show', () => { win.showInactive(); win.show(); win.focus(); });
ipcMain.handle('ignore', (e, on, opts) => win.setIgnoreMouseEvents(!!on, on ? { forward: true } : undefined));
// OSRS hiscores for the Slayer helper (the page can't read them itself: no CORS)
ipcMain.handle('hiscore', async (e, name) => {
  if (!/^[A-Za-z0-9 _-]{1,12}$/.test(String(name || ''))) return { error: 'name' };
  try { const r = await net.fetch('https://secure.runescape.com/m=hiscore_oldschool/index_lite.json?player=' + encodeURIComponent(name), { cache: 'no-store' }); if (!r.ok) return { error: r.status }; return await r.json(); } catch (er) { return { error: 'net' }; }
});
ipcMain.handle('cursor', () => screen.getCursorScreenPoint());
ipcMain.handle('displays', () => screen.getAllDisplays().map(d => ({ id: d.id, bounds: d.bounds, workArea: d.workArea, scaleFactor: d.scaleFactor })));
ipcMain.handle('setIcon', (e, url) => { icon = nativeImage.createFromDataURL(url); win.setIcon(icon); if (tray) tray.setImage(icon.resize({ width: 16, height: 16 })); return { written: true }; });
ipcMain.handle('tray', (e, opts) => {
  const img = (opts.icon ? nativeImage.createFromDataURL(opts.icon) : icon || nativeImage.createEmpty()).resize({ width: 16, height: 16 });
  if (!tray) tray = new Tray(img); else tray.setImage(img);
  tray.setToolTip(opts.toolTip || 'GIM Item Finder');
  const items = (opts.menu || []).map((m, i) => m.type === 'separator' ? { type: 'separator' } : { label: m.label, click: () => send('tray-click', i) });
  items.push({ type: 'separator' }, { label: 'Check for updates', click: () => checkUpdates(true) }, { label: 'Reload', click: () => win && win.reload() }, { label: 'Open the content folder', click: () => shell.openPath(ROOT) }, { label: 'Add desktop shortcut', click: () => note(makeShortcuts(true) ? 'Shortcut added to your desktop and Start menu.' : 'Could not add the shortcut.') }, { label: 'Quit', click: () => app.quit() });
  tray.setContextMenu(Menu.buildFromTemplate(items));
  tray.on('click', () => send('tray-click', 0));
  return true;
});
ipcMain.handle('shortcut', (e, acc) => { globalShortcut.unregister(acc); return globalShortcut.register(acc, () => send('shortcut', acc)); });

// ---- internet updates from GitHub: config.json says which repository to follow
let CFG = {}; try { CFG = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8')); } catch (e) {}
const RAW = (p, ref) => (CFG.base || `https://raw.githubusercontent.com/${CFG.repo}/${ref || CFG.branch || 'main'}/`) + p.split('/').map(encodeURIComponent).join('/');
// newest commit id straight from GitHub's API (no 5-minute cache); falls back to the branch if the API says no
let lastHead = '';
async function headSha(){
  if (CFG.base) return '';
  try {
    const r = await net.fetch(`https://api.github.com/repos/${CFG.repo}/commits/${CFG.branch || 'main'}`, { headers: { Accept: 'application/vnd.github.sha', 'User-Agent': 'GIM-Item-Finder' }, cache: 'no-store' });
    if (r.ok) { const s = (await r.text()).trim(); if (/^[0-9a-f]{40}$/.test(s)) return s; }
  } catch (e) {}
  return '';
}
const sha = f => { try { return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); } catch (e) { return ''; } };
const localPath = p => p.startsWith('content/') ? path.join(ROOT, p.slice(8)) : p.startsWith('app/') ? path.join(__dirname, p.slice(4)) : null;
let checking = false;
async function checkUpdates(manual){
  if (!CFG.repo || checking) { if (manual && !CFG.repo) note('Updates are not set up yet.'); return; }
  checking = true;
  try {
    const head = await headSha();
    if (head && head === lastHead && !manual) return;
    const ref = head || undefined;
    const r = await net.fetch(RAW('manifest.json', ref) + '?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('manifest ' + r.status);
    const m = await r.json(); let changed = [], appChanged = false;
    for (const [p, h] of Object.entries(m.files || {})) {
      const lp = localPath(p); if (!lp || sha(lp) === h) continue;
      const fr = await net.fetch(RAW(p, ref) + '?v=' + h.slice(0, 12), { cache: 'no-store' });
      if (!fr.ok) throw new Error(p + ' ' + fr.status);
      const buf = Buffer.from(await fr.arrayBuffer());
      if (crypto.createHash('sha256').update(buf).digest('hex') !== h) throw new Error(p + ' checksum mismatch (try again in a few minutes)');
      fs.mkdirSync(path.dirname(lp), { recursive: true }); fs.writeFileSync(lp + '.new', buf); fs.renameSync(lp + '.new', lp);
      changed.push(p); if (p.startsWith('app/')) appChanged = true;
    }
    if (head) lastHead = head;
    if (changed.length) {
      try { fs.writeFileSync(path.join(ROOT, 'installed-version.txt'), String(m.version || '')); } catch (e) {}
      if (appChanged) { app.relaunch(); app.exit(0); return; }
      note(`Updated to version ${m.version} (${changed.length} file${changed.length > 1 ? 's' : ''}).`);
      if (win) win.reload();
    } else if (manual) note(`You're on the latest version (${m.version}).`);
  } catch (e) { if (manual) note('Could not check for updates: ' + e.message); }
  finally { checking = false; }
}
function note(text){ if (tray && process.platform === 'win32') { try { tray.displayBalloon({ title: 'GIM Item Finder', content: text, iconType: 'info' }); } catch (e) {} } }

// ---- desktop + Start menu shortcuts (made once; tray menu can remake them)
function makeShortcuts(force){
  if (process.platform !== 'win32') return false;
  const flag = path.join(app.getPath('userData'), 'shortcuts-made');
  if (!force && fs.existsSync(flag)) return true;
  const icon = path.join(__dirname, 'icon.ico'), target = process.execPath;
  const opts = { target, cwd: path.dirname(target), description: 'GIM Item Finder', icon: fs.existsSync(icon) ? icon : target, iconIndex: 0, appUserModelId: 'GIM.ItemFinder' };
  let ok = true;
  for (const dir of [app.getPath('desktop'), path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs')]) {
    try { if (!shell.writeShortcutLink(path.join(dir, 'GIM Item Finder.lnk'), 'create', opts) && !shell.writeShortcutLink(path.join(dir, 'GIM Item Finder.lnk'), 'replace', opts)) ok = false; } catch (e) { ok = false; }
  }
  try { fs.writeFileSync(flag, String(Date.now())); } catch (e) {}
  return ok;
}

// ---- reload by itself when Claude drops in an update (version.txt is written last)
function watchUpdates(){
  const f = path.join(ROOT, 'version.txt'); let last = '';
  try { last = fs.readFileSync(f, 'utf8'); } catch (e) {}
  setInterval(() => {
    let v = ''; try { v = fs.readFileSync(f, 'utf8'); } catch (e) { return; }
    if (v && v !== last) { last = v; if (win) win.reload(); }
  }, 3000);
}

app.on('second-instance', () => { if (win) { win.show(); send('shortcut', 'open'); } });
if (process.platform === 'win32') app.setAppUserModelId('GIM.ItemFinder');
app.whenReady().then(() => {
  protocol.handle('gim', req => {
    const u = new URL(req.url); let p = decodeURIComponent(u.pathname); if (p === '/' || !p) p = '/index.html';
    const file = path.normalize(path.join(ROOT, p));
    if (!file.startsWith(ROOT)) return new Response('no', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  createWindow(); watchUpdates(); makeShortcuts(false);
  setTimeout(() => checkUpdates(false), 5000); setInterval(() => checkUpdates(false), 90 * 1000);
  let lastFocusCheck = 0; win.on('focus', () => { if (Date.now() - lastFocusCheck > 60000) { lastFocusCheck = Date.now(); checkUpdates(false); } });
});
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => app.quit());
