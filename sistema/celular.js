// Controle pelo celular: uma página servida só na rede da casa, protegida por uma chave que vai dentro do QR code.
const http = require('http');
const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');

const PORTA = 8770;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png' };

let servidor = null, wss = null, chave = '', aoReceber = () => {}, aoMudar = () => {}, porta = PORTA;

const confere = c => {
  const a = Buffer.from(String(c)), b = Buffer.from(chave);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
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
exports.avisar = m => { if (wss) for (const c of wss.clients) if (c.liberado) c.send(JSON.stringify(m)); };

exports.ligar = ({ raiz, segredo, receber, mudou }) => new Promise((ok, erro) => {
  chave = segredo; aoReceber = receber; aoMudar = mudou;
  if (servidor) return ok();
  const pagina = {
    '/': 'celular/index.html', '/controle.js': 'celular/controle.js', '/controle.css': 'celular/controle.css', '/icone.png': 'celular/icone.png',
    '/fonts/lexend.woff2': 'fonts/lexend.woff2', '/fonts/unbounded.woff2': 'fonts/unbounded.woff2'
  };
  const s = http.createServer((req, res) => {
    const arq = pagina[req.url.split('?')[0]];
    if (req.method !== 'GET' || !arq) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)], 'Cache-Control': 'no-cache', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
    res.end(fs.readFileSync(path.join(raiz, arq)));
  });
  const w = new WebSocketServer({ server: s, maxPayload: 8192 });
  w.on('error', () => {});
  w.on('connection', c => {
    c.liberado = false; c.vivo = true;
    const prazo = setTimeout(() => c.liberado || c.terminate(), 4000);
    c.on('pong', () => { c.vivo = true; });
    c.on('error', () => {});
    c.on('close', () => { clearTimeout(prazo); aoMudar(); });
    c.on('message', d => {
      let m; try { m = JSON.parse(d); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (!c.liberado) {
        if (!confere(m.chave)) return c.close(4001, 'chave');
        c.liberado = true; aoMudar(c); return;
      }
      aoReceber(m);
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
