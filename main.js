const { app, BrowserWindow, ipcMain, dialog, shell, screen, globalShortcut, net } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const injetor = require('./sistema/injetor');
const celular = require('./sistema/celular');
const site = require('./sistema/site');

// Mantém a leitura do joystick viva mesmo com outro app cobrindo a tela.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWindowOcclusion');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
if (process.env.TVBOX_DATA) app.setPath('userData', process.env.TVBOX_DATA);
if (!app.requestSingleInstanceLock()) app.exit();

const WIN = process.platform === 'win32';
const pasta = app.isPackaged ? process.resourcesPath : __dirname;
const dados = app.getPath('userData');
fs.mkdirSync(dados, { recursive: true });
const arqConfig = path.join(dados, 'config.json');
const dirIcones = path.join(dados, 'icones');
const sistema = require(WIN ? './sistema/windows' : './sistema/linux')({ pasta, dados, iniciar });

let win, config, cacheApps = null, siteAberto = null, noSite = false, abriuAlgo = false, lugar = 'launcher', senhaNoSite = false, shortsNoSite = false, videoNoSite = {}, modoAtual = null, atalhoOk = false, ultimoCelular = 0;

const PADRAO = {
  versao: 5, sons: true, iniciarComSistema: true, modo: null, wifi: '', tela: null, dicas: 'auto', mouseJoystick: true,
  celular: false, chave: '', padroes: 0,
itens: []
};
// O que já vem na tela inicial, nesta ordem. Com o programa oficial instalado, usa ele; senão, o site.
// Globoplay, HBO Max, Netflix e Prime usam vídeo protegido, que só toca em um navegador completo.
const PADROES = [
  { nome: 'Globo ao vivo', alvo: 'https://globoplay.globo.com/tv-globo/ao-vivo/6120663/', navegador: 'padrao', cheia: true },
  { nome: 'Spotify', programa: /^spotify$/i, alvo: 'https://open.spotify.com/', navegador: 'padrao', cheia: true },
  { nome: 'YouTube', alvo: 'https://www.youtube.com/', navegador: 'interno', cheia: false },
  { nome: 'HBO Max', programa: /^(hbo )?max$/i, alvo: 'https://www.hbomax.com/', navegador: 'padrao', cheia: true },
  { nome: 'Netflix', programa: /^netflix$/i, alvo: 'https://www.netflix.com/', navegador: 'padrao', cheia: true },
  { nome: 'Prime Video', programa: /^(amazon )?prime video( for windows| para windows)?$/i, alvo: 'https://www.primevideo.com/', navegador: 'padrao', cheia: true },
  { nome: 'SBT', alvo: 'https://www.youtube.com/@sbt/live', navegador: 'interno', cheia: false }
];
const MODOS = ['padrao', 'simples'];
function registrar(onde, e) {
  const arq = path.join(dados, 'registro.txt');
  try {
    if (fs.existsSync(arq) && fs.statSync(arq).size > 200000) fs.rmSync(arq);
    fs.appendFileSync(arq, `${new Date().toISOString()} ${onde}: ${e?.message || e}\n`);
  } catch { /* sem registro */ }
}
function carregar() {
  let lido = {};
  try { lido = JSON.parse(fs.readFileSync(arqConfig, 'utf8')); }
  catch { if (fs.existsSync(arqConfig)) fs.copyFileSync(arqConfig, arqConfig + '.defeito'); }
  config = { ...structuredClone(PADRAO), ...lido };
  if (lido.versao === 1) {
    config.iniciarComSistema = !!lido.iniciarComWindows; delete config.iniciarComWindows; delete config.primeiraVez;
    config.itens.forEach(i => { if (i.tipo === 'site') { i.navegador ||= 'padrao'; i.cheia ??= false; } });
  }
  if (lido.versao && lido.versao < 3) config.iniciarComSistema = true;
  // O YouTube passa a abrir dentro do launcher, onde o celular consegue controlar.
  if (lido.versao && lido.versao < 4) for (const i of config.itens) if (i.tipo === 'site' && i.navegador === 'padrao' && !i.cheia && /^https:\/\/(www\.)?youtube\.com\//.test(i.alvo)) i.navegador = 'interno';
  delete config.sugeridos;
  config.versao = 5;
  // O instalador do Windows grava aqui o modo escolhido; vale uma vez por instalação.
  const escolha = path.join(path.dirname(process.execPath), 'modo.txt');
  if (WIN && fs.existsSync(escolha)) {
    const carimbo = fs.statSync(escolha).mtimeMs, m = fs.readFileSync(escolha, 'utf8').trim();
    if (config.carimboModo !== carimbo && MODOS.includes(m)) { config.modo = m; config.carimboModo = carimbo; }
  }
  if (!MODOS.includes(config.modo)) config.modo = null;
  modoAtual = config.modo; // trocar o modo só vale na próxima abertura
  if (modoAtual === 'simples') config.chave = celular.novaChave(); // QR novo a cada abertura: quem usou ontem não controla hoje
  if (!config.chave) config.chave = celular.novaChave();
}
function salvar() {
  const tmp = arqConfig + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(config, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, arqConfig);
}
function iniciar(exe, args, env) {
  return new Promise((ok, erro) => {
    const p = spawn(exe, args, { detached: true, stdio: 'ignore', env: env || process.env });
    p.once('error', erro);
    p.once('spawn', () => { p.unref(); ok(p); });
  });
}

/* ---------- Programas e ícones ---------- */
const LIXO = /desinstal|uninstall|readme|leia-me|release notes|\bhelp\b|\bajuda\b|manual|documentation|website/i;
async function listarApps() {
  if (cacheApps) return cacheApps;
  const vistos = new Set();
  cacheApps = (await sistema.listarApps())
    .filter(a => !LIXO.test(a.nome) && !vistos.has(a.id) && vistos.add(a.id))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  return cacheApps;
}
const nomeIcone = c => path.join(dirIcones, crypto.createHash('sha1').update('2:' + c).digest('hex') + '.img');
function lerImagem(arq) {
  try {
    const b = fs.readFileSync(arq);
    if (!b.length) return null;
    const tipo = b[0] === 0x89 ? 'png' : b[0] === 0xFF ? 'jpeg' : b.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : b[0] === 0 ? 'x-icon' : b.toString('latin1', 0, 3) === 'GIF' ? 'gif' : 'svg+xml';
    return `data:image/${tipo};base64,${b.toString('base64')}`;
  } catch { return null; }
}
async function iconesDe(itens) {
  fs.mkdirSync(dirIcones, { recursive: true });
  const falta = itens.map(item => ({ item, arquivo: nomeIcone(item.alvo) })).filter(f => !fs.existsSync(f.arquivo));
  if (falta.length) await sistema.extrairIcones(falta).catch(e => registrar('icones', e));
  return itens.map(i => lerImagem(nomeIcone(i.alvo)));
}
// Pega o maior ícone que o próprio site oferece; se não achar, usa o serviço de ícones do Google.
async function iconeSite(url) {
  const u = new URL(url), canal = /(^|\.)youtube\.com$/.test(u.hostname) && /^\/(@[^/]+|(?:channel|c|user)\/[^/]+)/.exec(u.pathname)?.[0];
  const arq = nomeIcone('site:' + u.hostname + (canal || ''));
  if (fs.existsSync(arq)) return lerImagem(arq);
  const pegar = (x, ms = 7000) => net.fetch(x, { signal: AbortSignal.timeout(ms) });
  const candidatos = [];
  if (canal) { // canal do YouTube: usa a foto do canal, não o logo do YouTube
    try {
      const html = await (await pegar(u.origin + canal)).text(), foto = /<meta property="og:image" content="(https:[^"]+)"/.exec(html)?.[1];
      if (foto) candidatos.push({ url: foto.replaceAll('&amp;', '&'), t: 900 });
    } catch (e) { registrar('foto do canal', e); }
  } else
  try {
    const r = await pegar(u.origin), html = (await r.text()).slice(0, 400000);
    for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
      const at = n => new RegExp(`\\b${n}\\s*=\\s*["']?([^"'>]+)`, 'i').exec(tag)?.[1];
      const rel = at('rel') || '', href = at('href');
      if (!href || !/icon/i.test(rel) || /mask-icon/i.test(rel)) continue;
      const abs = new URL(href.trim().replaceAll('&amp;', '&'), r.url || u.origin);
      if (!/^https?:$/.test(abs.protocol)) continue;
      candidatos.push({ url: abs.href, t: /apple/i.test(rel) ? 180 : /\.svg/i.test(abs.pathname) ? 170 : parseInt(at('sizes')) || 16 });
    }
  } catch (e) { registrar('icone do site', e); }
  candidatos.sort((a, b) => b.t - a.t);
  const lista = candidatos.filter(c => c.t >= 96).slice(0, 3).map(c => c.url)
    .concat(`https://www.google.com/s2/favicons?sz=256&domain=${encodeURIComponent(u.hostname)}`);
  for (const c of lista) {
    try {
      const r = await pegar(c);
      if (!r.ok || !/^image\//.test(r.headers.get('content-type') || '')) continue;
      fs.mkdirSync(dirIcones, { recursive: true });
      fs.writeFileSync(arq, Buffer.from(await r.arrayBuffer()));
      return lerImagem(arq);
    } catch (e) { registrar('icone ' + u.hostname, e); }
  }
  return null;
}

/* ---------- Abrir ---------- */
function fecharSite() {
  site.fechar();
  noSite = false;
  if (siteAberto) { sistema.fechar(siteAberto.pid); siteAberto = null; }
}
async function abrirSite(item) {
  const url = new URL(item.alvo);
  if (!/^https?:$/.test(url.protocol)) throw new Error('Endereço inválido');
  if (item.navegador === 'interno') {
    senhaNoSite = shortsNoSite = false; videoNoSite = {};
    site.abrir(url.href, {
      limites: telaEscolhida().bounds, icone: path.join(__dirname, 'build', 'icon.png'), aoFocar: () => { if (site.aberto()) irPara('site'); },
      aoFechar: () => { if (win && !site.aberto()) { irPara('launcher'); win.show(); win.focus(); } }, aoVideo: v => { videoNoSite = v; celular.avisar(v); }, aoShorts: v => { shortsNoSite = v; celular.avisar({ shorts: v }); }, aoSenha: v => { senhaNoSite = v; celular.avisar({ senha: v }); }, aoDigitar: () => celular.avisar({ digitar: true })
    });
    irPara('site');
    return;
  }
  const todos = sistema.navegadores(), env = sistema.ambiente?.();
  if (item.cheia) {
    const n = todos.find(x => x.id === item.navegador) || todos[0];
    if (n) {
      fecharSite();
      fs.mkdirSync(n.perfil, { recursive: true });
      const args = n.id === 'firefox' ? ['--new-instance', '--profile', n.perfil, '--kiosk', url.href]
        : [`--app=${url.href}`, '--start-fullscreen', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${n.perfil}`];
      const p = siteAberto = await iniciar(n.exe, args, env);
      p.once('exit', () => { if (siteAberto !== p) return; siteAberto = null; if (lugar === 'navegador') { irPara('launcher'); win?.focus(); } });
      noSite = true;
      return;
    }
  }
  const n = todos.find(x => x.id === item.navegador);
  if (n) await iniciar(n.exe, ['--new-window', url.href], env); else await shell.openExternal(url.href);
  noSite = true;
}
async function abrir(item) {
  abriuAlgo = true;
  try {
    if (item.tipo === 'site') await abrirSite(item);
    else { noSite = false; await sistema.abrirApp(item); }
    if (item.navegador !== 'interno') irPara(item.tipo === 'site' ? 'navegador' : 'programa');
  } catch (e) { irPara('launcher'); throw e; }
  if (noSite && config.mouseJoystick) injetor.ligar(pasta);
}
function voltarAoLauncher() {
  // Já está na tela inicial (talvez em outro monitor): só garante que nada o cubra, sem roubar o foco nem mexer na janela.
  if (win && lugar === 'launcher' && !site.aberto() && !siteAberto && win.isVisible() && !win.isMinimized()) {
    contarLugar();
    if (!win.isFocused()) { win.setAlwaysOnTop(true); win.moveTop(); setTimeout(() => win?.setAlwaysOnTop(false), 200); }
    return;
  }
  fecharSite();
  irPara('launcher');
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.setAlwaysOnTop(true); win.show(); win.moveTop(); win.focus(); win.setAlwaysOnTop(false);
  // Alguns ambientes Linux seguram o foco; reabrir a janela resolve.
  if (!WIN) setTimeout(() => { if (win && !win.isFocused()) { win.hide(); win.show(); win.focus(); } }, 250);
}

/* ---------- Controle pelo celular ---------- */
const num = (v, max) => Math.max(-max, Math.min(max, Math.round(Number(v) || 0)));
const LAUNCHER = ['cima', 'baixo', 'esquerda', 'direita', 'ok', 'voltar']; // editar, adicionar, opções e sair: só no computador
const SITE = ['cima', 'baixo', 'esquerda', 'direita', 'ok', 'voltar', 'play', 'telacheia', 'proximo', 'anterior', 'curtir', 'comentarios', 'pular', 'avancar10', 'voltar10'];
const SISTEMA = ['volmais', 'volmenos', 'mudo']; // únicas teclas que o celular manda para fora do launcher
const navegar = c => win?.webContents.send('comando', c);
// Por segurança, o celular só mexe na tela do launcher e nos sites abertos dentro dele.
// Não há mouse nem digitação no resto do computador, mesmo para quem tem o QR Code.
async function receber(m) {
  ultimoCelular = Date.now();
  if (typeof m.t === 'string') {
    const t = m.t.slice(0, 500).replace(/[\r\n]+/g, ' ');
    if (lugar === 'site') return site.texto(t, true);
    return;
  }
  if (typeof m.k !== 'string') return;
  if (m.k === 'inicio') { voltarAoLauncher(); return navegar('celular'); }
  if (lugar === 'site' && SITE.includes(m.k)) return site.comando(m.k);
  if (lugar === 'site' && m.k === 'apagar') return site.apagar();
  if (lugar === 'launcher' && LAUNCHER.includes(m.k)) return navegar(m.k);
  // Com um programa aberto (Spotify, por exemplo), as setas trazem a tela inicial de volta. O programa continua aberto.
  if (lugar === 'programa' && LAUNCHER.includes(m.k)) { voltarAoLauncher(); return navegar(['ok', 'voltar'].includes(m.k) ? 'celular' : m.k); }
  // Play fora dos sites é a tecla de mídia do sistema: só vale depois de abrir um programa por aqui (o Spotify, por exemplo).
  if ((SISTEMA.includes(m.k) || (m.k === 'play' && (lugar === 'programa' || lugar === 'navegador'))) && await injetor.ligar(pasta)) injetor.tecla(m.k);
}
// Onde a pessoa está: 'launcher', 'site' (dentro do launcher), 'navegador' (site em outro navegador) ou 'programa'.
// Não depende de qual janela está na frente, para o controle continuar valendo se outra janela roubar o foco.
const irPara = l => { lugar = l; contarLugar(); };
const contarLugar = () => celular.avisar({ lugar, senha: lugar === 'site' && senhaNoSite, shorts: lugar === 'site' && shortsNoSite, video: lugar === 'site' && !!videoNoSite.video, pular: lugar === 'site' && !!videoNoSite.pular, simples: modoAtual === 'simples' });
async function ligarCelular() {
  await celular.ligar({ raiz: path.join(__dirname, 'src'), segredo: config.chave, receber,
    mudou: () => { win?.webContents.send('celulares', celular.conectados()); contarLugar(); } });
  injetor.ligar(pasta);
}

/* ---------- Janela ---------- */
const telaEscolhida = () => screen.getAllDisplays().find(d => d.id === config.tela) || screen.getPrimaryDisplay();
function criarJanela() {
  win = new BrowserWindow({
    ...telaEscolhida().bounds, frame: false, fullscreen: true, show: false, backgroundColor: '#0B1526', title: 'Minha TV Box',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' }
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  // No modo simples, Alt+F4 não fecha o launcher sem querer.
  win.webContents.on('before-input-event', (e, i) => { if (modoAtual === 'simples' && i.alt && i.key === 'F4') e.preventDefault(); });
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.on('app-command', (e, c) => { if (c === 'browser-backward') win.webContents.send('comando', 'voltar-tv'); });
  win.on('focus', () => { noSite = false; if (!site.aberto()) irPara('launcher'); });
  win.on('closed', () => { win = null; });
}
const executavel = () => process.env.TVBOX_EXEC || (WIN ? process.execPath : '/usr/bin/minha-tv-box');

function iniciarJunto(liga) {
  if (!app.isPackaged) return;
  if (WIN) app.setLoginItemSettings({ openAtLogin: liga, path: process.execPath, args: ['--inicio'], name: 'MinhaTVBox' });
  else sistema.iniciarJunto(liga, executavel() + ' --inicio');
}
const rota = (n, f) => ipcMain.handle(n, async (_e, ...a) => {
  try { return { ok: true, valor: await f(...a) }; }
  catch (e) { registrar(n, e); return { ok: false, erro: e.message }; }
});
rota('estado', () => ({
  config: { ...config, chave: undefined }, modo: modoAtual, atalhoOk, windows: WIN,
  navegadores: sistema.navegadores().map(({ id, nome }) => ({ id, nome })),
  telas: screen.getAllDisplays().map((d, i) => ({ id: d.id, nome: `${i + 1}: ${d.label || 'Tela'} (${Math.round(d.size.width * d.scaleFactor)}×${Math.round(d.size.height * d.scaleFactor)})` })),
  telaAtual: telaEscolhida().id
}));
rota('salvarItens', itens => { config.itens = itens; salvar(); });
rota('sugerir', async () => {
  if (config.padroes) return [];
  const apps = await listarApps().catch(e => { registrar('padroes', e); return []; }), novos = [];
  const casa = u => { try { const x = new URL(u); return x.hostname.replace(/^www\./, '') + (x.hostname.endsWith('youtube.com') ? x.pathname : ''); } catch { return u; } };
  for (const p of PADROES) {
    if (config.itens.some(i => i.nome.toLowerCase() === p.nome.toLowerCase() || (p.alvo && i.tipo === 'site' && casa(i.alvo) === casa(p.alvo)))) continue;
    const a = p.programa && apps.find(x => p.programa.test(x.nome.trim()) && !config.itens.some(i => i.alvo === x.id));
    novos.push({ uid: crypto.randomUUID(), nome: p.nome, icone: null, ...(a ? { tipo: 'app', alvo: a.id } : { tipo: 'site', alvo: p.alvo, navegador: p.navegador, cheia: p.cheia }) });
  }
  config.padroes = 1; salvar();
  return novos;
});
// O mouse passou pelo launcher: ele está à vista, então o controle volta a valer aqui.
rota('aqui', () => { if (lugar !== 'launcher' && !site.aberto()) irPara('launcher'); });
rota('salvarOpcao', (chave, valor) => {
  if (!['sons', 'iniciarComSistema', 'tela', 'dicas', 'mouseJoystick', 'modo', 'wifi'].includes(chave)) throw new Error('Opção desconhecida');
  if (chave === 'modo' && !MODOS.includes(valor)) throw new Error('Modo desconhecido');
  if (chave === 'iniciarComSistema') iniciarJunto(valor);
  config[chave] = valor; salvar();
  if (chave === 'tela') { win.setFullScreen(false); win.setBounds(telaEscolhida().bounds); win.setFullScreen(true); }
});
rota('listarApps', atualizar => { if (atualizar) cacheApps = null; return listarApps(); });
rota('iconesApps', ids => iconesDe(ids.map(alvo => ({ tipo: 'app', alvo }))));
rota('iconeItem', async i => i.icone ? lerImagem(i.icone) : i.tipo === 'site' ? iconeSite(i.alvo) : (await iconesDe([i]))[0]);
rota('abrir', abrir);
rota('escolherArquivo', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Escolha o programa ou atalho', properties: ['openFile', 'noResolveAliases'], filters: sistema.filtroArquivo });
  return r.canceled ? null : { alvo: r.filePaths[0], nome: path.parse(r.filePaths[0]).name };
});
rota('escolherImagem', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Escolha a imagem do bloco', properties: ['openFile'], filters: [{ name: 'Imagens', extensions: ['png', 'jpg', 'jpeg', 'webp', 'svg'] }] });
  if (r.canceled) return null;
  fs.mkdirSync(dirIcones, { recursive: true });
  const dest = path.join(dirIcones, 'img-' + crypto.randomUUID());
  fs.copyFileSync(r.filePaths[0], dest);
  return dest;
});
// Só na primeira vez, quando o instalador não perguntou (Zorin).
rota('primeiroModo', async m => {
  if (modoAtual || !MODOS.includes(m)) throw new Error('Modo inválido');
  config.modo = modoAtual = m; salvar();
  if (m === 'simples') await ligarCelular();
  return m;
});
rota('reabrir', () => { app.relaunch(); app.quit(); });
rota('voltarAoLauncher', voltarAoLauncher);
let vistaEm = 0, publica = false;
async function redePublica() {
  if (sistema.redePublica && Date.now() - vistaEm > 30000) { vistaEm = Date.now(); publica = await sistema.redePublica(); }
  return publica;
}
rota('celular', async acao => {
  if (acao === 'ligar') { await ligarCelular(); config.celular = true; salvar(); }
  if (acao === 'desligar') { celular.desligar(); config.celular = false; salvar(); }
  if (acao === 'trocar') { celular.desligar(); config.chave = celular.novaChave(); salvar(); await ligarCelular(); }
  return { ...await celular.info(), redePublica: await redePublica() };
});
// Joystick como mouse, só enquanto um site aberto pelo launcher está na frente.
rota('joystick', async e => {
  if (!noSite || !config.mouseJoystick || win?.isFocused() || !await injetor.ligar(pasta)) return false;
  if (e.x || e.y) injetor.mover(num(e.x, 100), num(e.y, 100));
  if (e.r) injetor.rolar(num(e.r, 480));
  if (e.b !== undefined) injetor.botao('l', e.b);
  if (['voltar', 'telacheia', 'cima', 'baixo', 'esquerda', 'direita', 'enter'].includes(e.k)) injetor.tecla(e.k);
  return true;
});
rota('navSite', k => { if (!site.emFoco()) return false; if (SITE.includes(k)) site.comando(k); return true; });
rota('usandoCelular', () => Date.now() - ultimoCelular < 1200);
rota('energia', acao => {
  if (acao === 'fechar') { fecharSite(); return app.quit(); }
  if (acao === 'minimizar') return win.minimize();
  if (acao === 'desligar' && !process.env.TVBOX_DATA) sistema.desligar();
});

app.on('second-instance', voltarAoLauncher);
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => { globalShortcut.unregisterAll(); celular.desligar(); injetor.desligar(); });
app.whenReady().then(async () => {
  carregar(); salvar();
  if (!WIN && process.env.XDG_SESSION_TYPE === 'wayland') atalhoOk = await sistema.atalhoGnome(executavel());
  else atalhoOk = globalShortcut.register('Control+Alt+H', voltarAoLauncher);
  iniciarJunto(config.iniciarComSistema);
  if (config.celular || modoAtual === 'simples') ligarCelular().catch(e => registrar('celular', e));
  criarJanela();
  // Ao ligar o computador, outros programas abrem por cima; volta para a frente uma vez.
  if (process.argv.includes('--inicio')) setTimeout(() => { if (!abriuAlgo && win && !win.isFocused()) voltarAoLauncher(); }, 8000);
});
