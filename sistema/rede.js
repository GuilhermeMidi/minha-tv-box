// Endereços que são deste computador ou da rede de casa (roteador, câmeras, outros aparelhos), e não da internet.
function interno4(a) {
  const [x, y] = a.split('.').map(Number);
  return x === 0 || x === 10 || x === 127 || (x === 100 && y >= 64 && y < 128) || (x === 169 && y === 254) || (x === 172 && y >= 16 && y < 32) || (x === 192 && y === 168) || x >= 224;
}
function ipInterno(ip) {
  const a = String(ip).toLowerCase().replace(/^\[|\]$/g, '');
  if (/^\d+\.\d+\.\d+\.\d+$/.test(a)) return interno4(a);
  const m = /^(?:::ffff:|64:ff9b::)([\da-f]{1,4}):([\da-f]{1,4})$/.exec(a); // IPv4 escrito como IPv6
  if (m) { const n = parseInt(m[1], 16) * 65536 + parseInt(m[2], 16); return interno4([n >>> 24, n >>> 16 & 255, 0, 0].join('.')); }
  const v4 = /:(\d+\.\d+\.\d+\.\d+)$/.exec(a); if (v4) return interno4(v4[1]);
  return !/^[23]/.test(a); // na internet, IPv6 começa com 2 ou 3
}
const ehIp = h => /^\d+\.\d+\.\d+\.\d+$/.test(h) || h.includes(':');
const hostInterno = h => ehIp(h) ? ipInterno(h) : !h.includes('.') || /\.(local|localhost|lan|home|internal|intranet|corp|arpa)\.?$/i.test(h) || /^localhost\.?$/i.test(h);
module.exports = { ipInterno, hostInterno, ehIp };
