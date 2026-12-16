// Gives the finder page the same desktop API it uses inside Claude's desktop app.
const { contextBridge, ipcRenderer } = require('electron');
const call = (ch, ...a) => ipcRenderer.invoke(ch, ...a);
let trayFns = [], shortcutFns = {};
ipcRenderer.on('tray-click', (e, i) => { try { trayFns[i] && trayFns[i](); } catch (er) {} });
ipcRenderer.on('shortcut', (e, acc) => { const f = shortcutFns[acc] || Object.values(shortcutFns)[0]; try { f && f(); } catch (er) {} });
const granted = { overlay: 'granted', shortcuts: 'granted', 'menu-bar': 'granted', notifications: 'unavailable', 'full-access': 'unavailable' };
const OPTS = { frame: false, dragHeight: 0, transparent: true, alwaysOnTop: true, hasShadow: false };
const desktop = {
  standalone: true,
  hiscore: (n) => call('hiscore', n),
  install: { state: async () => 'installed' },
  permissions: { state: async (n) => n ? granted[n] : { ...granted }, request: async () => ({ ...granted }), manage: async () => {} },
  window: {
    setOptions: async (o) => ({ applied: 'now', reloading: false, options: o }),
    getOptions: async () => ({ options: OPTS, applied: OPTS }),
    place: (p) => call('place', p), show: () => call('show'), hide: async () => {},
    getBounds: () => call('getBounds'), setBounds: (b) => call('setBounds', b),
    setIgnoreMouseEvents: (on, o) => call('ignore', on, o)
  },
  screen: { getCursorScreenPoint: () => call('cursor'), getAllDisplays: () => call('displays') },
  app: { dock: { setIcon: (u) => call('setIcon', u) }, quit: () => call('quit') },
  tray: { set: (o) => { trayFns = (o.menu || []).map(m => m.click); return call('tray', { icon: o.icon, toolTip: o.toolTip, menu: (o.menu || []).map(m => ({ label: m.label, type: m.type })) }); }, remove: async () => {} },
  globalShortcut: { register: (acc, fn) => { shortcutFns[acc] = fn; return call('shortcut', acc); }, unregister: async () => {}, unregisterAll: async () => {} }
};
contextBridge.exposeInMainWorld('claude', { use: async (n) => n === 'desktop' ? desktop : null });
