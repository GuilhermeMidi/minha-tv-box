const $ = s => document.querySelector(s);
// A chave vem depois do # do link; fica guardada para o atalho na tela inicial continuar funcionando.
let chave = location.hash.slice(1);
try { if (chave) localStorage.chave = chave; else chave = localStorage.chave || ''; } catch { /* navegação privada */ }

let ws, tentar, recusado = false, simples = false;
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
    if (m.lugar) { $('[data-k=telacheia]').disabled = m.lugar !== 'site'; $('[data-k=play]').disabled = m.lugar === 'launcher'; }
    if (m.lugar) estado({ launcher: 'Conectado à tela inicial', site: 'Conectado ao site', programa: 'Outro programa aberto. Início volta ao launcher.' }[m.lugar]);
    if (m.digitar) { $('#texto').focus(); estado('Escreva ou fale, e toque em Enviar'); }
  };
  ws.onclose = e => {
    if (e.code === 4001) { recusado = true; return estado('Este código não vale mais. Leia o novo na tela do computador.', true); }
    estado('Sem conexão. Confira se está no mesmo Wi-Fi e se o launcher está aberto.', true);
    tentar = setTimeout(conectar, 1500);
  };
}
addEventListener('visibilitychange', () => { if (!document.hidden && !recusado) conectar(); });

// Botões: respondem no toque; setas, volume e apagar repetem enquanto segurados.
for (const b of document.querySelectorAll('[data-k]')) {
  let t;
  const parar = () => { clearTimeout(t); clearInterval(t); b.classList.remove('on'); };
  const agir = () => enviar({ k: b.dataset.k });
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

/* Texto e voz. O navegador não libera o microfone numa página da rede de casa (sem https),
   então a voz usa o microfone do próprio teclado do celular. */
let falando = false, pausa;
const mandar = () => {
  clearTimeout(pausa);
  const t = $('#texto').value.trim();
  if (t) { enviar({ t }); vibrar(20); }
  $('#texto').value = ''; $('#texto').blur();
};
$('#falar').addEventListener('click', () => { $('#texto').value = ''; $('#texto').focus(); falando = true; $('#ajuda').hidden = false; });
$('#texto').addEventListener('input', () => { clearTimeout(pausa); if (falando && $('#texto').value.trim()) pausa = setTimeout(mandar, 2000); });
$('#texto').addEventListener('focus', () => document.body.classList.add('digitando'));
$('#texto').addEventListener('blur', () => { document.body.classList.remove('digitando'); setTimeout(() => { if (document.activeElement !== $('#texto')) { falando = false; clearTimeout(pausa); $('#ajuda').hidden = true; } }, 150); });
$('#escrever').addEventListener('submit', e => { e.preventDefault(); mandar(); });
addEventListener('contextmenu', e => { if (!e.target.matches('input')) e.preventDefault(); });
conectar();
