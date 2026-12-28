// Transforma os botões do controle em mouse e teclado de verdade, para usar dentro de outros apps.
const { spawn } = require('child_process');
const { clipboard } = require('electron');
const path = require('path');
const WIN = process.platform === 'win32';

//            Windows (VK) / Linux (KEY_)
const T = {
  cima: [0x26, 103], baixo: [0x28, 108], esquerda: [0x25, 105], direita: [0x27, 106],
  enter: [0x0D, 28], esc: [0x1B, 1], tab: [0x09, 15], apagar: [0x08, 14], espaco: [0x20, 57],
  alt: [0x12, 56], ctrl: [0x11, 29], shift: [0x10, 42], f10: [0x79, 68], f11: [0x7A, 87], v: [0x56, 47], l: [0x4C, 38],
  volmais: [0xAF, 115], volmenos: [0xAE, 114], mudo: [0xAD, 113], play: [0xB3, 164], proxima: [0xB0, 163], anterior: [0xB1, 165]
};
const COMBOS = { ok: ['enter'], voltar: ['alt', 'esquerda'], editar: ['shift', 'f10'], telacheia: ['f11'], endereco: ['ctrl', 'l'], colar: ['ctrl', 'v'] };

let proc = null, pronto = null;
exports.erro = null;

exports.ligar = pasta => {
  if (pronto) return pronto;
  exports.erro = null;
  pronto = new Promise(ok => {
    proc = WIN
      ? spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32\\WindowsPowerShell\\v1.0\\powershell.exe'),
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(pasta, 'ps', 'injetor.ps1')], { windowsHide: true })
      : spawn('python3', [path.join(pasta, 'linux', 'injetor.py')]);
    const p = proc;
    const falha = m => { if (proc === p) { proc = null; pronto = null; } exports.erro = m; ok(false); };
    p.on('error', e => falha(e.message));
    p.on('exit', () => falha(exports.erro || 'encerrou'));
    p.stdin.on('error', () => {});
    p.stderr.on('data', d => { exports.erro = String(d).slice(0, 300); });
    p.stdout.on('data', d => { const s = String(d); if (s.includes('pronto')) ok(true); else if (s.startsWith('erro')) falha(s.slice(5).trim()); });
  });
  return pronto;
};
exports.desligar = () => { proc?.stdin.end(); proc = null; pronto = null; };

const enviar = l => { if (proc?.stdin.writable) proc.stdin.write(l + '\n'); };
const cod = n => T[n][WIN ? 0 : 1];
exports.conhece = n => n in T || n in COMBOS;
exports.tecla = n => {
  const c = COMBOS[n] || [n];
  c.forEach(k => enviar(`k ${cod(k)} 1`));
  [...c].reverse().forEach(k => enviar(`k ${cod(k)} 0`));
};
exports.mover = (x, y) => enviar(`m ${x} ${y}`);
exports.rolar = v => enviar(`w ${v}`);
exports.botao = (b, v) => enviar(`b ${b === 'r' ? 'r' : 'l'} ${v ? 1 : 0}`);
exports.clicar = b => { exports.botao(b, 1); exports.botao(b, 0); };
exports.texto = t => {
  if (WIN) { for (let i = 0; i < t.length; i++) enviar(`u ${t.charCodeAt(i)}`); return; }
  // No Linux o teclado virtual depende do idioma; colar preserva acentos e ç.
  const antes = clipboard.readText();
  clipboard.writeText(t);
  setTimeout(() => exports.tecla('colar'), 60);
  setTimeout(() => { if (clipboard.readText() === t) clipboard.writeText(antes); }, 900);
};
