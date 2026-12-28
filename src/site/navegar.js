// Roda dentro dos sites abertos pelo launcher: setas pulam entre links e botões, como numa TV.
const { ipcRenderer } = require('electron');
if (window.top === window) {
  const SEL = 'a[href],button,input:not([type=hidden]),textarea,select,summary,[contenteditable=true],[role=button],[role=link],[role=tab],[role=menuitem],[role=option],[role=checkbox]';
  const TEXTO = 'textarea,[contenteditable=true],input:not([type]),input[type=text],input[type=search],input[type=email],input[type=url],input[type=tel],input[type=password],input[type=number]';
  let atual = null, moldura, espera = 0;
  const digitando = () => document.activeElement?.matches?.(TEXTO);

  function visivel(e) {
    const r = e.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || r.right < 4 || r.left > innerWidth - 4 || r.bottom < -innerHeight * .5 || r.top > innerHeight * 1.5) return null;
    if (e.disabled || e.closest('[aria-hidden=true],[inert]') || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return null;
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (x > 0 && y > 0 && x < innerWidth && y < innerHeight) { // coberto por outra coisa (um aviso, por exemplo)
      const t = document.elementFromPoint(x, y);
      if (t && t !== moldura && !e.contains(t) && !t.contains(e) && !t.shadowRoot) return null;
    }
    return r;
  }
  function candidatos() {
    const l = [];
    for (const e of document.querySelectorAll(SEL)) { const r = visivel(e); if (r) l.push({ e, r, a: r.width * r.height, h: e.href || '' }); }
    // Miniatura e título levam ao mesmo lugar: fica só o maior.
    const maior = new Map();
    for (const c of l) if (c.h) { const m = maior.get(c.h); if (!m || c.a > m.a) maior.set(c.h, c); }
    return l.filter(c => !c.h || maior.get(c.h) === c || c.e === atual);
  }
  function desenhar() {
    if (!moldura) {
      moldura = document.createElement('div');
      moldura.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;border:5px solid #fff;border-radius:14px;box-shadow:0 0 0 3px #0B1526,0 0 26px 6px rgba(47,107,216,.75);display:none;box-sizing:border-box;margin:0;padding:0;background:none';
    }
    if (!moldura.isConnected && document.documentElement) document.documentElement.append(moldura);
    const r = atual?.isConnected && !document.fullscreenElement && atual.getBoundingClientRect();
    if (!r || !r.width) { moldura.style.display = 'none'; return; }
    Object.assign(moldura.style, { display: 'block', left: r.left - 9 + 'px', top: r.top - 9 + 'px', width: r.width + 18 + 'px', height: r.height + 18 + 'px' });
  }
  // Avisa o controle quando o campo escolhido é de senha, para ele esconder o que for digitado.
  let campoSenha = null;
  (function laco() {
    if (atual) desenhar();
    const s = !!document.activeElement?.matches?.('input[type=password]') || (!digitando() && !!atual?.isConnected && atual.matches('input[type=password]'));
    if (s !== campoSenha) { campoSenha = s; ipcRenderer.send('site-senha', s); }
    requestAnimationFrame(laco);
  })();

  function ir(e) {
    atual = e;
    if (!e.matches(TEXTO)) { document.activeElement?.blur?.(); e.focus({ preventScroll: true }); } else document.activeElement?.blur?.();
    e.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
  }
  function andar(d, tentou) {
    const l = candidatos();
    if (!atual?.isConnected || !visivel(atual)) {
      const m = l.filter(c => c.r.top >= 0 && c.r.bottom <= innerHeight).sort((a, b) => b.a - a.a)[0] || l[0];
      return m && ir(m.e);
    }
    const a = atual.getBoundingClientRect(), hor = d === 'esquerda' || d === 'direita', s = d === 'direita' || d === 'baixo' ? 1 : -1;
    let melhor, nota = Infinity;
    for (const { e, r } of l) {
      if (e === atual || atual.contains(e)) continue;
      const dx = r.x + r.width / 2 - a.x - a.width / 2, dy = r.y + r.height / 2 - a.y - a.height / 2;
      const frente = (hor ? dx : dy) * s; if (frente < 6) continue;
      const cruza = hor ? Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top) : Math.min(a.right, r.right) - Math.max(a.left, r.left);
      if (hor && cruza <= 0) continue;
      const vao = Math.max(0, hor ? (s > 0 ? r.left - a.right : a.left - r.right) : (s > 0 ? r.top - a.bottom : a.top - r.bottom));
      const n = vao + Math.abs(hor ? dy : dx) * (cruza > 0 ? .3 : 1.6) + frente * .15;
      if (n < nota) { nota = n; melhor = e; }
    }
    if (melhor) return ir(melhor);
    if (!hor && !tentou) { scrollBy({ top: s * innerHeight * .6, behavior: 'smooth' }); clearTimeout(espera); espera = setTimeout(() => andar(d, true), 420); }
  }
  const video = () => [...document.querySelectorAll('video')].filter(v => v.readyState > 0 && v.offsetWidth > 200).sort((a, b) => b.offsetWidth - a.offsetWidth)[0];
  const alternar = v => v && (v.paused ? v.play().catch(() => {}) : v.pause());

  function comando(k) {
    const cheia = !!document.fullscreenElement, v = video();
    if (cheia && v) {
      if (k === 'esquerda' || k === 'direita') { v.currentTime = Math.max(0, v.currentTime + (k === 'direita' ? 10 : -10)); return; }
      if (k === 'ok') return alternar(v);
      if (k === 'cima' || k === 'baixo') return;
    }
    if (k === 'play') return alternar(v);
    if (k === 'voltar') {
      if (cheia) return document.exitFullscreen();
      if (digitando()) return document.activeElement.blur();
      return ipcRenderer.send('site-voltar');
    }
    if (k === 'ok') {
      if (!atual?.isConnected) return andar('baixo');
      if (atual.matches(TEXTO)) { atual.focus(); return ipcRenderer.send('site-digitar'); }
      const r = atual.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, t = document.elementFromPoint(x, y);
      return t && document.hasFocus() && (atual.contains(t) || t.contains(atual)) ? ipcRenderer.send('site-clicar', x, y) : atual.click();
    }
    andar(k);
  }
  ipcRenderer.on('comando', (_e, k) => comando(k));
  // Antes de receber o texto do celular, põe o cursor no campo certo.
  ipcRenderer.on('preparar-texto', () => {
    if (!digitando()) {
      const c = [...document.querySelectorAll(TEXTO)].filter(visivel);
      const e = c.find(x => x === atual) || c.find(x => /search|busca|pesquis|query|^q$/i.test(`${x.type} ${x.name} ${x.id} ${x.getAttribute('role')} ${x.placeholder}`)) || c[0];
      if (e) { atual = e; e.focus(); }
    }
    if (digitando()) document.activeElement.select?.();
    ipcRenderer.send('texto-pronto', !!digitando());
  });
  addEventListener('keydown', e => {
    if (!e.isTrusted || e.ctrlKey || e.altKey || e.metaKey) return;
    const k = { ArrowUp: 'cima', ArrowDown: 'baixo', ArrowLeft: 'esquerda', ArrowRight: 'direita', Escape: 'voltar', BrowserBack: 'voltar', GoBack: 'voltar' }[e.key];
    const enter = e.key === 'Enter' && !digitando() && atual?.isConnected;
    if (!k && !enter) return;
    if (digitando() && (k === 'esquerda' || k === 'direita')) return;
    e.preventDefault(); e.stopImmediatePropagation(); comando(enter ? 'ok' : k);
  }, true);
}
