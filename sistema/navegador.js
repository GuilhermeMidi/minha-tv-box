// Globoplay, Spotify, Netflix e outros usam vídeo ou música protegidos, que só tocam em um navegador completo.
// Aqui o launcher abre esse navegador com perfil próprio e o comanda por um canal particular entre os dois
// programas (sem porta de rede). As mesmas setas, o OK e os botões do celular funcionam na página.
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const MUNDO = 'minha-tv-box';
const CODIGO = `(() => { if (globalThis.__tvbox) return; const f = {}; globalThis.__tvbox = (c, ...a) => f[c]?.(null, ...a);
const require = () => ({ ipcRenderer: { send: (...a) => tvboxEnviar(JSON.stringify(a)), on: (c, g) => { f[c] = g; } } });
${fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'navegar.js'), 'utf8')}
})()`;
let nav = null;
const http = u => /^https?:/.test(u || '');

exports.aberto = () => !!nav?.pronto;
exports.abrir = async ({ exe, args, env, url, registrar, aoFechar, aoDigitar, aoSenha, aoShorts, aoVideo }) => {
  await exports.fechar();
  const p = spawn(exe, [...args, '--remote-debugging-pipe'], { env, detached: process.platform !== 'win32', stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const n = nav = { p, url, pronto: false, seq: 0, espera: new Map(), paginas: [], texto: null };
  n.saiu = new Promise(r => { p.once('exit', r); p.once('error', r); });
  const envia = (method, params = {}, sessionId) => new Promise((ok, erro) => {
    const id = ++n.seq; n.espera.set(id, { ok, erro });
    p.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
    setTimeout(() => { if (n.espera.delete(id)) erro(new Error('sem resposta: ' + method)); }, 8000);
  });
  n.envia = envia;
  for (const s of [p.stdio[3], p.stdio[4]]) s.on('error', () => {});
  const recados = {
    'site-voltar': async s => {
      const h = await envia('Page.getNavigationHistory', {}, s.id), a = h.entries[h.currentIndex - 1];
      if (a && http(a.url)) return envia('Page.navigateToHistoryEntry', { entryId: a.id }, s.id);
      if (n.paginas.length > 1) return envia('Target.closeTarget', { targetId: s.alvo });
      exports.fechar();
    },
    'site-clicar': (s, x, y) => clicar(s, x, y),
    'site-mover': (s, x, y) => Number.isFinite(x) && Number.isFinite(y) && envia('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }, s.id),
    'site-tecla': (s, t) => TECLAS[t] && tecla(s, t),
    'site-video': (_s, v) => aoVideo(v), 'site-shorts': (_s, v) => aoShorts(v === true), 'site-senha': (_s, v) => aoSenha(v === true), 'site-digitar': () => aoDigitar(),
    'texto-pronto': async (s, ok) => {
      const t = n.texto; n.texto = null;
      if (!ok || !t) return;
      if (t.t) await envia('Input.insertText', { text: t.t }, s.id);
      if (t.enter) await tecla(s, 'Enter');
    }
  };
  async function clicar(s, x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    await envia('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }, s.id);
    for (const type of ['mousePressed', 'mouseReleased']) await envia('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }, s.id);
  }
  async function preparar(sessionId, info) {
    const s = { id: sessionId, alvo: info.targetId };
    n.paginas.push(s);
    await envia('Page.enable', {}, sessionId);
    await envia('Runtime.enable', {}, sessionId);
    await envia('Runtime.addBinding', { name: 'tvboxEnviar', executionContextName: MUNDO }, sessionId);
    await envia('Page.addScriptToEvaluateOnNewDocument', { source: `if (window.top === window) ${CODIGO}`, worldName: MUNDO, runImmediately: true }, sessionId);
    envia('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId).catch(() => {});
  }
  function chegou(m) {
    if (m.id) { const e = n.espera.get(m.id); n.espera.delete(m.id); return e && (m.error ? e.erro(new Error(m.error.message)) : e.ok(m.result)); }
    const q = m.params || {}, s = n.paginas.find(x => x.id === m.sessionId);
    if (m.method === 'Target.attachedToTarget') {
      const seguir = () => envia('Runtime.runIfWaitingForDebugger', {}, q.sessionId).catch(() => {});
      if (q.targetInfo.type === 'page' && !/^(devtools|chrome-extension):/.test(q.targetInfo.url)) return preparar(q.sessionId, q.targetInfo).catch(e => registrar('navegador', e)).then(seguir);
      return seguir();
    }
    if (m.method === 'Target.detachedFromTarget') { n.paginas = n.paginas.filter(x => x.id !== q.sessionId); return; }
    if (m.method === 'Runtime.executionContextCreated' && s && q.context.name === MUNDO && q.context.auxData?.frameId === s.alvo) s.ctx = q.context.id;
    else if (m.method === 'Runtime.executionContextDestroyed' && s && s.ctx === q.executionContextId) s.ctx = null;
    else if (m.method === 'Runtime.bindingCalled' && s && q.executionContextId === s.ctx && s === n.paginas.at(-1)) {
      let a; try { a = JSON.parse(q.payload); } catch { return; }
      if (Array.isArray(a) && Object.hasOwn(recados, a[0])) Promise.resolve(recados[a[0]](s, ...a.slice(1))).catch(e => registrar('navegador ' + a[0], e));
    }
  }
  let resto = Buffer.alloc(0);
  p.stdio[4].on('data', d => {
    resto = Buffer.concat([resto, d]);
    for (let i; (i = resto.indexOf(0)) >= 0; resto = resto.subarray(i + 1)) { try { chegou(JSON.parse(resto.toString('utf8', 0, i))); } catch (e) { registrar('navegador', e); } }
  });
  n.saiu.then(() => { for (const e of n.espera.values()) e.erro(new Error('navegador fechou')); n.espera.clear(); if (nav === n) nav = null; if (!n.trocando) aoFechar(); });
  try {
    await envia('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
    n.pronto = true;
  } catch (e) { registrar('navegador sem controle', e); }
  if (nav !== n) throw new Error('O navegador fechou ao abrir');
  return n.pronto;
};
const TECLAS = { ArrowRight: 39, ArrowLeft: 37, Escape: 27, Enter: 13, ' ': 32, f: 70, Backspace: 8 };
async function tecla(s, key) {
  const c = { key, code: key === ' ' ? 'Space' : key === 'f' ? 'KeyF' : key, windowsVirtualKeyCode: TECLAS[key], nativeVirtualKeyCode: TECLAS[key] }, text = { Enter: '\r', ' ': ' ', f: 'f' }[key];
  await nav?.envia('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', text, ...c }, s.id);
  await nav?.envia('Input.dispatchKeyEvent', { type: 'keyUp', ...c }, s.id);
}
const atual = () => nav?.paginas.at(-1);
const rodar = (expression, naPagina) => { const s = atual(); if (s && (naPagina || s.ctx)) return nav.envia('Runtime.evaluate', { expression, userGesture: true, ...(naPagina ? {} : { contextId: s.ctx }) }, s.id).catch(() => {}); };
exports.comando = k => rodar(`__tvbox('comando', ${JSON.stringify(k)})`);
exports.texto = (t, enter) => { if (nav) { nav.texto = { t, enter }; rodar(`__tvbox('preparar-texto')`); } };
exports.apagar = () => { const s = atual(); if (s) tecla(s, 'Backspace').catch(() => {}); };
exports.emFoco = () => !!nav?.pronto;
// Fecha de verdade: pede para sair e, se demorar, encerra o navegador do launcher (nunca o do dia a dia).
let fechando = Promise.resolve();
exports.fechar = () => { fechando = Promise.all([fechando, encerrar()]).then(() => {}); return fechando; };
async function encerrar() {
  const n = nav; if (!n) return;
  nav = null; n.trocando = true;
  n.envia('Browser.close').catch(() => {});
  if (await Promise.race([n.saiu.then(() => false), new Promise(r => setTimeout(() => r(true), 2500))])) {
    if (process.platform === 'win32') spawn('taskkill', ['/PID', String(n.p.pid), '/T', '/F'], { windowsHide: true }).on('error', () => {});
    else try { process.kill(-n.p.pid, 'SIGKILL'); } catch { /* já fechou */ }
    await Promise.race([n.saiu, new Promise(r => setTimeout(r, 1500))]);
  }
}
