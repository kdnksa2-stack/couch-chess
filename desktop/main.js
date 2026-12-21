// Playora for Windows: opens the live site; with no internet it opens the copy built into the app.
const { app, BrowserWindow, protocol, net, shell, Menu } = require('electron');
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url');
const LIVE = process.env.PLAYORA_LIVE || 'https://couch-chess.kdnksa2.workers.dev/';
protocol.registerSchemesAsPrivileged([{ scheme: 'playora', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
function win() {
  const w = new BrowserWindow({ width: 1280, height: 860, minWidth: 420, minHeight: 600, backgroundColor: '#000000', title: 'Playora', icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: true, webPreferences: { contextIsolation: true, sandbox: true } });
  let fell = false;
  w.webContents.on('did-fail-load', (e, code, desc, url, main) => { if (main && !fell && url.startsWith(LIVE)) { fell = true; w.loadURL('playora://app/') } });
  // links to other sites open in the normal browser
  w.webContents.setWindowOpenHandler(({ url }) => { if (!url.startsWith(LIVE) && !url.startsWith('playora://')) shell.openExternal(url); return { action: 'deny' } });
  w.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(LIVE) && !url.startsWith('playora://')) { e.preventDefault(); shell.openExternal(url) } });
  w.loadURL(LIVE);
}
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  // the built-in copy: playora://app/games/ludo serves site/games/ludo.html
  const root = path.join(__dirname, 'site');
  protocol.handle('playora', req => {
    let p = decodeURIComponent(new URL(req.url).pathname); if (p.endsWith('/')) p += 'index.html';
    let f = path.normalize(path.join(root, p)); if (!f.startsWith(root)) return new Response('Not found', { status: 404 });
    if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html';
    if (!fs.existsSync(f)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(f).toString());
  });
  win();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) win() });
});
app.on('window-all-closed', () => app.quit());
