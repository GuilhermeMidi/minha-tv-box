// Sites abertos dentro do launcher. O celular só mexe nesta janela, nunca no resto do computador.
const { BrowserWindow, ipcMain, session } = require('electron');
const path = require('path');
let jan = null;
const http = u => { try { return /^https?:$/.test(new URL(u).protocol); } catch { return false; } };

exports.aberto = () => !!jan;
exports.emFoco = () => !!jan?.isFocused();
exports.fechar = () => { const j = jan; jan = null; j?.destroy(); };
exports.abrir = (url, { limites, icone, aoFechar, aoFocar, aoDigitar, aoSenha, aoShorts, aoVideo }) => {
  exports.fechar();
  const s = session.fromPartition('persist:sites');
  s.setPermissionRequestHandler((_w, p, ok) => ok(p === 'fullscreen'));
  s.setPermissionCheckHandler((_w, p) => p === 'fullscreen');
  s.setDevicePermissionHandler(() => false);
  if (!s.semDownload) { s.semDownload = true; s.on('will-download', e => e.preventDefault()); }
  const j = jan = new BrowserWindow({
    ...limites, frame: false, fullscreen: true, backgroundColor: '#0B1526', icon: icone,
    webPreferences: { session: s, preload: path.join(__dirname, '..', 'src', 'site', 'navegar.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, safeDialogs: true, autoplayPolicy: 'no-user-gesture-required' }
  });
  j.removeMenu();
  const c = j.webContents;
  c.setWindowOpenHandler(({ url: u }) => { if (http(u)) setImmediate(() => { if (jan === j) c.loadURL(u).catch(() => {}); }); return { action: 'deny' }; });
  for (const ev of ['will-navigate', 'will-redirect']) c.on(ev, (e, u) => { if (!http(e.url || u)) e.preventDefault(); });
  c.ipc.on('site-voltar', () => { const h = c.navigationHistory, i = h.getActiveIndex(); if (i > 0) h.goToIndex(i - 1); else j.close(); });
  // Clique de verdade, mas só dentro desta janela: alguns botões ignoram cliques simulados pela página.
  c.ipc.on('site-clicar', (_e, x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (!j.isFocused()) j.focus();
    const p = { x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1 };
    c.sendInputEvent({ type: 'mouseMove', x: p.x, y: p.y }); c.sendInputEvent({ type: 'mouseDown', ...p }); c.sendInputEvent({ type: 'mouseUp', ...p });
  });
  c.ipc.on('site-video', (_e, v) => aoVideo(v));
  c.ipc.on('site-mover', (_e, x, y) => { if (Number.isFinite(x) && Number.isFinite(y)) c.sendInputEvent({ type: 'mouseMove', x: Math.round(x), y: Math.round(y) }); });
  c.ipc.on('site-tecla', (_e, t) => { if (['ArrowRight', 'ArrowLeft', 'Escape', ' ', 'f'].includes(t)) { const keyCode = { ArrowRight: 'Right', ArrowLeft: 'Left', ' ': 'Space' }[t] || t; c.sendInputEvent({ type: 'keyDown', keyCode }); c.sendInputEvent({ type: 'keyUp', keyCode }); } });
  c.ipc.on('site-shorts', (_e, v) => aoShorts(v === true));
  c.ipc.on('site-senha', (_e, v) => aoSenha(v === true));
  c.ipc.on('site-digitar', () => aoDigitar());
  j.on('app-command', (_e, k) => { if (k === 'browser-backward') c.send('comando', 'voltar'); });
  j.on('focus', aoFocar); j.on('blur', aoFocar);
  j.on('closed', () => { if (jan === j) jan = null; aoFechar(); });
  c.on('did-fail-load', (_e, cod, _d, _u, principal) => {
    if (principal && cod !== -3 && jan === j) c.loadFile(path.join(__dirname, '..', 'src', 'site', 'erro.html')).catch(() => {});
  });
  c.loadURL(url).catch(() => {});
};
exports.comando = k => {
  if (!jan) return;
  const c = jan.webContents;
  if (k !== 'telacheia') return c.send('comando', k);
  // Tela cheia exige um "gesto" da pessoa; o toque no celular ou no joystick vale como gesto.
  c.executeJavaScript(`(() => { if (document.fullscreenElement) return document.exitFullscreen();
    const b = document.querySelector('.ytp-fullscreen-button'); if (b && b.offsetParent) return void b.click();
    const v = [...document.querySelectorAll('video')].sort((a, b) => b.offsetWidth - a.offsetWidth)[0]; if (v) return v.requestFullscreen(); })()`, true).catch(() => {});
};
exports.texto = (t, enter) => {
  if (!jan) return;
  if (!jan.isFocused()) jan.focus();
  const c = jan.webContents;
  c.ipc.removeAllListeners('texto-pronto');
  c.ipc.once('texto-pronto', async (_e, ok) => {
    if (!ok) return;
    if (t) await c.insertText(t);
    if (enter) { c.sendInputEvent({ type: 'keyDown', keyCode: 'Return' }); c.sendInputEvent({ type: 'char', keyCode: '\r' }); c.sendInputEvent({ type: 'keyUp', keyCode: 'Return' }); }
  });
  c.send('preparar-texto');
};
exports.apagar = () => { if (jan) { if (!jan.isFocused()) jan.focus(); const c = jan.webContents; c.sendInputEvent({ type: 'keyDown', keyCode: 'Backspace' }); c.sendInputEvent({ type: 'keyUp', keyCode: 'Backspace' }); } };
