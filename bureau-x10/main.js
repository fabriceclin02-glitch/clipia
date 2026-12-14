// Clipia X10 Ultra — version ordinateur (Windows, Mac, Linux).
// Embarque l'app web app-plus/ (copiée dans ./app au moment de la construction) et la sert
// sous une adresse sûre « clipia://app/ » : stockage, voix, micro et service worker y marchent.
const { app, BrowserWindow, protocol, net, shell, session, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

protocol.registerSchemesAsPrivileged([{ scheme: 'clipia', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, allowServiceWorkers: true } }]);
app.setName('Clipia X10 Ultra');
const TEST = process.argv.includes('--autotest');
if (!TEST && !app.requestSingleInstanceLock()) app.quit();
let win;

function servir() {
  const racine = path.join(__dirname, 'app');
  protocol.handle('clipia', req => {
    let p = decodeURIComponent(new URL(req.url).pathname);
    if (p === '/' || p === '') p = '/index.html';
    const f = path.normalize(path.join(racine, p));
    if (!f.startsWith(racine) || !fs.existsSync(f)) return new Response('Introuvable', { status: 404 });
    return net.fetch(pathToFileURL(f).toString());
  });
}

function fenetre() {
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 380, minHeight: 600, backgroundColor: '#05061a',
    title: 'Clipia X10 Ultra', autoHideMenuBar: true, show: !TEST,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required' }
  });
  Menu.setApplicationMenu(null);
  // liens externes (Stripe, Google, GitHub…) : dans le navigateur de l'ordinateur
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('clipia://')) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); } });
  win.loadURL('clipia://app/index.html');
  win.on('closed', () => { win = null; });
}

app.whenReady().then(() => {
  servir();
  // micro, haut-parleurs, notifications : autorisés pour Clipia uniquement
  session.defaultSession.setPermissionRequestHandler((wc, perm, ok) => ok(['media', 'notifications', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen'].includes(perm) && wc.getURL().startsWith('clipia://')));
  fenetre();
  if (TEST) {
    // autotest de la construction : l'app se charge, ses modules répondent, la présentation démarre
    const sortie = process.argv[process.argv.indexOf('--autotest') + 1] || 'autotest.json';
    setTimeout(async () => {
      let r = { ok: false };
      try {
        r = await win.webContents.executeJavaScript(`({ok:!!(window.PLUS&&PLUS.lancerIntro&&PLUS.vueEquipe),titre:document.title,intro:!!document.querySelector('#introX10.on'),scripts:document.scripts.length,version:(document.querySelector('meta[name=version]')||{}).content||''})`);
      } catch (e) { r = { ok: false, erreur: String(e) }; }
      fs.writeFileSync(sortie, JSON.stringify(r, null, 1));
      app.exit(r.ok ? 0 : 1);
    }, 8000);
  }
});
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => { if (process.platform !== 'darwin' || TEST) app.quit(); });
app.on('activate', () => { if (!win) fenetre(); });
