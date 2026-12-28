// Controle pelo celular: uma página servida só na rede da casa, protegida por uma chave que vai dentro do QR code.
const http = require('http');
const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');
const nacl = require('tweetnacl');

const PORTA = 8770;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png' };

let servidor = null, wss = null, chave = '', aoReceber = () => {}, aoMudar = () => {}, porta = PORTA;

// Tudo que passa pela rede vai criptografado com a chave do QR Code, que nunca é transmitida.
// Cada conexão tem um desafio próprio e cada mensagem um número crescente, para ninguém repetir uma gravação.
const segredo = c => nacl.hash(Buffer.from('minha-tv-box:' + c)).subarray(0, 32);
let cofre = null;
const fechar = o => { const n = nacl.randomBytes(24); return Buffer.concat([n, nacl.secretbox(Buffer.from(JSON.stringify(o)), n, cofre)]).toString('base64'); };
function abrir(d) {
  try {
    const b = new Uint8Array(Buffer.from(String(d), 'base64')), t = nacl.secretbox.open(b.subarray(24), b.subarray(0, 24), cofre);
    return t && JSON.parse(Buffer.from(t).toString('utf8'));
  } catch { return null; }
}
const mandar = (c, m) => c.send(fechar({ de: 'pc', s: c.desafio, m }));

// Só conversa com aparelhos da mesma rede deste computador, mesmo que a porta fique exposta por engano.
const num4 = a => a.split('.').reduce((t, x) => t * 256 + +x, 0);
function daRede(endereco) {
  const a = String(endereco || '').replace(/^::ffff:/, '');
  if (a === '127.0.0.1') return true;
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(a) || !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(a)) return false;
  return Object.values(os.networkInterfaces()).flat().some(e => {
    if (e.family !== 'IPv4' || e.internal) return false;
    const m = num4(e.netmask), tam = 2 ** 32 - m;
    return Math.floor(num4(e.address) / tam) === Math.floor(num4(a) / tam);
  });
}
exports.daRede = daRede;
function ip() {
  const c = [];
  for (const [n, l] of Object.entries(os.networkInterfaces()))
    for (const e of l) if (e.family === 'IPv4' && !e.internal && !e.address.startsWith('169.254.'))
      c.push({ ip: e.address, v: (/vether|virtual|vmware|vbox|docker|br-|virbr|tailscale|zerotier|wsl|tun|tap|veth/i.test(n) ? -10 : 0) + (e.address.startsWith('192.168.') ? 3 : e.address.startsWith('10.') ? 2 : 1) });
  return c.sort((a, b) => b.v - a.v)[0]?.ip || null;
}
exports.novaChave = () => crypto.randomBytes(16).toString('hex');
exports.conectados = () => wss ? [...wss.clients].filter(c => c.liberado).length : 0;
exports.ligado = () => !!servidor;
exports.info = async () => {
  const i = ip();
  if (!servidor || !i) return { ligado: !!servidor, rede: !!i, conectados: exports.conectados() };
  const url = `http://${i}:${porta}/#${chave}`;
  return { ligado: true, rede: true, url, qr: await QRCode.toDataURL(url, { margin: 2, width: 560, color: { dark: '#0E1C33', light: '#FFFFFF' } }), conectados: exports.conectados() };
};
exports.avisar = m => { if (wss) for (const c of wss.clients) if (c.liberado) mandar(c, m); };

// Launcher minimizado: derruba os celulares e não aceita nenhum até ele voltar a ser aberto no computador.
let pausado = false;
const despedir = motivo => { for (const c of wss?.clients || []) { c.liberado = false; c.solto = true; c.close(4002, motivo); setTimeout(() => c.terminate(), 1000).unref(); } };
exports.pausar = v => { if (v === pausado) return; pausado = v; if (v) despedir('minimizado'); };
exports.despedir = despedir;
exports.ligar = ({ raiz, segredo: qr, receber, mudou }) => new Promise((ok, erro) => {
  chave = qr; cofre = segredo(qr); aoReceber = receber; aoMudar = mudou;
  if (servidor) return ok();
  const pagina = {
    '/': 'celular/index.html', '/controle.js': 'celular/controle.js', '/controle.css': 'celular/controle.css', '/nacl.js': require.resolve('tweetnacl/nacl-fast.min.js'), '/icone.png': 'celular/icone.png',
    '/fonts/lexend.woff2': 'fonts/lexend.woff2', '/fonts/unbounded.woff2': 'fonts/unbounded.woff2'
  };
  for (const [k, arq] of Object.entries(pagina)) pagina[k] = { tipo: TIPOS[path.extname(arq)], dados: fs.readFileSync(path.resolve(raiz, arq)) };
  // O endereço pedido tem que ser o número deste computador: barra sites que tentem se passar por ele.
  const hostBom = h => /^(localhost|\d{1,3}(\.\d{1,3}){3}):\d{4,5}$/.test(h || '') && +h.split(':')[1] === porta;
  const s = http.createServer({ headersTimeout: 5000, requestTimeout: 5000, maxHeaderSize: 8192 }, (req, res) => {
    const caminho = req.url.split('?')[0], arq = Object.hasOwn(pagina, caminho) && pagina[caminho];
    if (req.method !== 'GET' || !arq || !hostBom(req.headers.host)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, {
      'Content-Type': arq.tipo, 'Cache-Control': 'no-cache', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy': `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src ws://${req.headers.host}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
    });
    res.end(arq.dados);
  });
  s.maxConnections = 60;
  s.on('connection', c => { if (!daRede(c.remoteAddress)) c.destroy(); });
  const w = new WebSocketServer({
    server: s, maxPayload: 8192, perMessageDeflate: false,
    // Só aceita a página servida daqui, e um número limitado de aparelhos.
    verifyClient: ({ origin, req }) => !pausado && hostBom(req.headers.host) && origin === 'http://' + req.headers.host && w.clients.size < 16
      && [...w.clients].filter(c => c.de === req.socket.remoteAddress).length < 5
  });
  w.on('error', () => {});
  w.on('connection', (c, req) => {
    c.liberado = false; c.vivo = true; c.de = req.socket.remoteAddress; c.folga = 60; c.visto = Date.now();
    const prazo = setTimeout(() => c.liberado || c.terminate(), 4000);
    c.on('pong', () => { c.vivo = true; });
    c.on('error', () => {});
    c.on('close', () => { clearTimeout(prazo); aoMudar(); });
    c.desafio = Buffer.from(nacl.randomBytes(18)).toString('base64'); c.ultimo = 0;
    c.send(JSON.stringify({ desafio: c.desafio }));
    c.on('message', d => {
      // No máximo 30 comandos por segundo, com folga para rajadas curtas.
      if (pausado || c.solto) return;
      const agora = Date.now(); c.folga = Math.min(60, c.folga + (agora - c.visto) * .03); c.visto = agora;
      if (c.folga < 1) return;
      c.folga--;
      const p = abrir(d);
      if (!p || p.de !== 'cel' || p.s !== c.desafio || !Number.isSafeInteger(p.n) || p.n <= c.ultimo || !p.m || typeof p.m !== 'object') return c.liberado ? undefined : c.close(4001, 'chave');
      c.ultimo = p.n;
      if (!c.liberado) { c.liberado = true; aoMudar(c); }
      if (!p.m.oi) aoReceber(p.m);
    });
  });
  const vigia = setInterval(() => { for (const c of w.clients) { if (!c.vivo) { c.terminate(); continue; } c.vivo = false; c.ping(); } }, 10000);
  s.on('close', () => clearInterval(vigia));
  let tentativas = 0;
  s.on('error', e => {
    if (e.code === 'EADDRINUSE' && tentativas++ < 5) return s.listen(++porta, '0.0.0.0');
    servidor = null; erro(e);
  });
  s.on('listening', () => { servidor = s; wss = w; ok(); });
  porta = PORTA;
  s.listen(porta, '0.0.0.0');
});
exports.desligar = () => {
  if (wss) for (const c of wss.clients) c.terminate();
  servidor?.close(); servidor = null; wss = null;
};
