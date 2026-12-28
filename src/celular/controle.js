const $ = s => document.querySelector(s);
// A chave vem depois do # do link; fica guardada para o atalho na tela inicial continuar funcionando.
let chave = location.hash.slice(1);
try { if (chave) localStorage.chave = chave; else chave = localStorage.chave || ''; } catch { /* navegação privada */ }

let ws, tentar, recusado = false, noLauncher = null, simples = false;
const estado = (t, ruim) => { $('#estado').textContent = t; $('#estado').classList.toggle('ruim', !!ruim); };
const enviar = m => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
const vibrar = ms => navigator.vibrate?.(ms);
function conectar() {
  clearTimeout(tentar);
  if (!chave) return estado('Leia de novo o código na tela do computador.', true);
  if (ws && ws.readyState < 2) return;
  ws = new WebSocket(`ws://${location.host}`);
  ws.onopen = () => { ws.send(JSON.stringify({ chave })); };
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.aviso) estado(m.aviso, true);
    if ('simples' in m) { simples = m.simples; document.body.classList.toggle('simples', simples); $('[data-k=inicio]').textContent = simples ? 'Tela inicial' : 'Início'; }
    if ('launcher' in m) {
      estado(m.launcher ? 'Conectado à tela inicial' : 'Conectado. Controlando o computador');
      if (noLauncher !== m.launcher) { noLauncher = m.launcher; aba(m.launcher ? 'setas' : 'mouse'); }
    }
  };
  ws.onclose = e => {
    if (e.code === 4001) { recusado = true; return estado('Este código não vale mais. Leia o novo na tela do computador.', true); }
    estado('Sem conexão. Confira se está no mesmo Wi-Fi e se o launcher está aberto.', true);
    tentar = setTimeout(conectar, 1500);
  };
}
addEventListener('visibilitychange', () => { if (!document.hidden && !recusado) conectar(); });

function aba(n) {
  $('#setas').hidden = n !== 'setas'; $('#mouse').hidden = n !== 'mouse';
  $('#aSetas').setAttribute('aria-selected', n === 'setas'); $('#aMouse').setAttribute('aria-selected', n === 'mouse');
}
$('#aSetas').onclick = () => aba('setas'); $('#aMouse').onclick = () => aba('mouse');

// Botões: respondem no toque; setas, volume e apagar repetem enquanto segurados.
for (const b of document.querySelectorAll('[data-k], [data-c]')) {
  let t;
  const parar = () => { clearTimeout(t); clearInterval(t); b.classList.remove('on'); };
  const agir = () => enviar(b.dataset.k ? { k: b.dataset.k } : { c: b.dataset.c });
  b.addEventListener('pointerdown', e => {
    e.preventDefault(); b.classList.add('on'); vibrar(12); agir();
    if ('rep' in b.dataset) t = setTimeout(() => { t = setInterval(agir, 110); }, 380);
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, parar);
  b.addEventListener('click', e => { if (e.detail === 0) agir(); }); // leitor de tela e teclado
}
let segura, longo;
$('#ok').addEventListener('pointerdown', e => { e.preventDefault(); vibrar(12); longo = false; if (!simples) segura = setTimeout(() => { longo = true; vibrar(40); enviar({ k: 'editar' }); }, 600); });
$('#ok').addEventListener('pointerup', () => { clearTimeout(segura); if (!longo) enviar({ k: 'ok' }); longo = true; });
for (const ev of ['pointerleave', 'pointercancel']) $('#ok').addEventListener(ev, () => { clearTimeout(segura); longo = true; });
$('#ok').addEventListener('click', e => { if (e.detail === 0) enviar({ k: 'ok' }); });

/* Área de toque: um dedo move, toque clica, toque duplo segurando arrasta, dois dedos rolam. */
const area = $('#toque'), dedos = new Map();
let x = 0, y = 0, rola = 0, andou = 0, inicio = 0, maximo = 0, ultimoToque = 0, arrastando = false, quadro = 0;
const despejar = () => {
  quadro = 0;
  const X = Math.trunc(x), Y = Math.trunc(y), R = Math.trunc(rola);
  if (X || Y) { enviar({ m: [X, Y] }); x -= X; y -= Y; }
  if (R) { enviar({ r: R }); rola -= R; }
};
area.addEventListener('pointerdown', e => {
  e.preventDefault(); area.setPointerCapture(e.pointerId); area.classList.add('on');
  dedos.set(e.pointerId, [e.clientX, e.clientY]); maximo = Math.max(maximo, dedos.size);
  if (dedos.size === 1) { inicio = Date.now(); andou = 0; if (inicio - ultimoToque < 260) { arrastando = true; enviar({ b: 1 }); } }
});
area.addEventListener('pointermove', e => {
  const d = dedos.get(e.pointerId); if (!d) return;
  const dx = e.clientX - d[0], dy = e.clientY - d[1]; dedos.set(e.pointerId, [e.clientX, e.clientY]);
  andou += Math.abs(dx) + Math.abs(dy);
  if (dedos.size === 1 && maximo === 1) { const v = 1.3 + Math.min(2.2, Math.hypot(dx, dy) / 9); x += dx * v; y += dy * v; }
  else rola += dy * 2.4;
  quadro ||= requestAnimationFrame(despejar);
});
const soltar = e => {
  if (!dedos.delete(e.pointerId) || dedos.size) return;
  area.classList.remove('on');
  const toque = andou < 9 && Date.now() - inicio < 260;
  if (arrastando) { enviar({ b: 0 }); arrastando = false; ultimoToque = 0; }
  else if (toque) { vibrar(10); enviar({ c: maximo > 1 ? 'r' : 'l' }); ultimoToque = maximo > 1 ? 0 : Date.now(); }
  maximo = 0;
};
area.addEventListener('pointerup', soltar); area.addEventListener('pointercancel', soltar);

$('#escrever').addEventListener('submit', e => {
  e.preventDefault();
  const t = $('#texto').value;
  if (t) enviar({ t });
  setTimeout(() => enviar({ k: 'enter' }), t ? 350 : 0);
  $('#texto').value = '';
});
addEventListener('contextmenu', e => { if (!e.target.matches('input')) e.preventDefault(); });
conectar();
