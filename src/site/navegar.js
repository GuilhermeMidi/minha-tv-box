// Roda dentro dos sites abertos pelo launcher: setas pulam entre links e botões, como numa TV.
const { ipcRenderer } = require('electron');
if (window.top === window) {
  const SEL = 'a[href],a[title],a#endpoint,button,input:not([type=hidden]),textarea,select,summary,[contenteditable=true],[role=button],[role=link],[role=tab],[role=menuitem],[role=option],[role=checkbox]';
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
  // YouTube: cada vídeo é um cartão só (imagem, título e canal juntos), como numa TV. OK abre o vídeo.
  const noYoutube = () => /(^|\.)youtube\.com$|^localhost$/.test(location.hostname);
  const CARTAO = 'ytd-rich-item-renderer,ytd-video-renderer,ytd-compact-video-renderer,ytd-grid-video-renderer,ytd-playlist-video-renderer,ytd-playlist-panel-video-renderer,ytd-reel-item-renderer,ytm-shorts-lockup-view-model-v2,ytm-shorts-lockup-view-model,yt-lockup-view-model';
  const VIDEO = 'a[href*="/watch?"],a[href*="/shorts/"]';
  const idVideo = h => /[?&]v=([\w-]+)/.exec(h)?.[1] || /\/shorts\/([\w-]+)/.exec(h)?.[1];
  const alvo = new WeakMap(); // cartão -> link do vídeo
  function cartoes() {
    const achados = new Set();
    if (!noYoutube()) return achados;
    const agora = idVideo(location.href);
    for (const a of document.querySelectorAll(VIDEO)) {
      const id = idVideo(a.href);
      if (!id || id === agora || a.closest('#movie_player,.html5-video-player,nav,ytd-guide-renderer,ytd-mini-guide-renderer,#guide')) continue;
      let c = a.closest(CARTAO);
      if (!c) { // desenho novo do site: sobe até onde só existe este vídeo
        c = a;
        for (let p = a.parentElement; p && p !== document.body; p = p.parentElement) {
          const r = p.getBoundingClientRect();
          if (r.width > innerWidth * .85 || r.height > innerHeight * .9 || [...p.querySelectorAll(VIDEO)].some(x => { const i = idVideo(x.href); return i && i !== id; })) break;
          c = p;
        }
      } else c = c.parentElement?.closest('ytd-rich-item-renderer') || c;
      if (!alvo.get(c)?.isConnected || !c.contains(alvo.get(c))) alvo.set(c, a);
      achados.add(c);
    }
    return achados;
  }
  const GUIA = 'nav,ytd-guide-renderer,ytd-mini-guide-renderer,#guide';
  // O vídeo principal da página é um item só: dentro dele, as setas avançam e voltam, e OK pausa.
  function jogador() {
    if (emShorts()) return null;
    const p = document.querySelector('#movie_player');
    if (p && p.querySelector('video') && !p.closest('ytd-miniplayer') && p.offsetWidth > 300) return p;
    if (noYoutube() && location.hostname !== 'localhost') return null;
    const v = video(); return v && v.offsetWidth > innerWidth * .35 ? v : null;
  }
  function candidatos() {
    const l = [], cs = cartoes(), jg = jogador();
    if (jg) { const r = jg.getBoundingClientRect(); if (r.bottom > -innerHeight * .5) l.push({ e: jg, r, a: r.width * r.height, h: '' }); }
    for (const c of cs) { const r = visivel(c); if (r) l.push({ e: c, r, a: r.width * r.height, h: '' }); }
    const dentro = e => { for (let p = e; p; p = p.parentElement) if (cs.has(p)) return true; return false; };
    for (const e of document.querySelectorAll(SEL)) {
      if ((cs.size && dentro(e)) || jg?.contains(e)) continue; const r = visivel(e); if (r) l.push({ e, r, a: r.width * r.height, h: e.href || '' }); }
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
  // Avisa o controle do que existe na página: campo de senha, Shorts, vídeo e anúncio que já dá para pular.
  let campoSenha = null, shorts = null, sinalVideo = '', pagina = '';
  function laco() {
    if (atual) desenhar();
    const s = !!document.activeElement?.matches?.('input[type=password]') || (!digitando() && !!atual?.isConnected && atual.matches('input[type=password]'));
    if (s !== campoSenha) { campoSenha = s; ipcRenderer.send('site-senha', s); }
    const sh = emShorts();
    if (sh !== shorts) { shorts = sh; lado = null; if (sh) { atual = null; desenhar(); } ipcRenderer.send('site-shorts', sh); }
    const jg = jogador(), v = { video: !!jg, pular: !!botaoPular() }, sv = JSON.stringify(v);
    if (sv !== sinalVideo) { sinalVideo = sv; ipcRenderer.send('site-video', v); }
    // Abriu um vídeo: já começa com ele escolhido.
    const pg = jg ? location.pathname + (idVideo(location.href) || '') : '';
    if (pg !== pagina) { pagina = pg; if (jg && !digitando()) { atual = jg; desenhar(); } }
    requestAnimationFrame(laco);
  }

  function ir(e) {
    atual = e;
    if (!e.matches(TEXTO)) { document.activeElement?.blur?.(); e.focus({ preventScroll: true }); } else document.activeElement?.blur?.();
    e.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
  }
  const vaoLado = (a, r, s) => s > 0 ? r.left - a.right : a.left - r.right;
  function andar(d, vez = 0) {
    let l = candidatos();
    // Subindo ou descendo pela página, não cai no menu lateral: para ele, use a seta da esquerda.
    if ((d === 'cima' || d === 'baixo') && atual && !atual.closest(GUIA)) l = l.filter(c => !c.e.closest(GUIA));
    if (!atual?.isConnected || !visivel(atual)) {
      const m = l.filter(c => c.r.top >= 0 && c.r.bottom <= innerHeight).sort((a, b) => b.a - a.a)[0] || l[0];
      return m && ir(m.e);
    }
    const a = atual.getBoundingClientRect(), hor = d === 'esquerda' || d === 'direita', s = d === 'direita' || d === 'baixo' ? 1 : -1;
    let melhor, nota = Infinity;
    // Segunda volta: para os lados, aceita algo fora da mesma linha, senão a seleção fica presa num menu lateral.
    for (const solto of hor ? [false, true] : [false]) if (!melhor) for (const { e, r } of l) {
      if (e === atual || atual.contains(e)) continue;
      const dx = r.x + r.width / 2 - a.x - a.width / 2, dy = r.y + r.height / 2 - a.y - a.height / 2;
      const frente = (hor ? dx : dy) * s; if (frente < 6) continue;
      const cruza = hor ? Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top) : Math.min(a.right, r.right) - Math.max(a.left, r.left);
      if (hor && cruza <= 0 && (!solto || vaoLado(a, r, s) < 0)) continue;
      const vao = Math.max(0, hor ? (s > 0 ? r.left - a.right : a.left - r.right) : (s > 0 ? r.top - a.bottom : a.top - r.bottom));
      const n = vao + Math.abs(hor ? dy : dx) * (cruza > 0 ? .3 : 1.6) + frente * .15;
      if (n < nota) { nota = n; melhor = e; }
    }
    if (melhor) return ir(melhor);
    // Nada por perto: rola e espera o site carregar mais, por uns 4 segundos.
    if (hor || vez > 7 || (s < 0 && scrollY < 2)) return;
    if (!vez) scrollBy({ top: s * innerHeight * .6, behavior: 'smooth' });
    espera = setTimeout(() => andar(d, vez + 1), 500);
  }
  const video = () => [...document.querySelectorAll('video')].filter(v => v.readyState > 0 && v.offsetWidth > 200)
    .map(v => { const r = v.getBoundingClientRect(); return { v, a: Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) }; })
    .sort((a, b) => b.a - a.a)[0]?.v;

  // Shorts: cima e baixo trocam de vídeo, OK pausa. Esquerda vai para o menu; direita, para curtir e comentar.
  const emShorts = () => /^\/shorts(\/|$)/.test(location.pathname) && /(^|\.)youtube\.com$|^localhost$/.test(location.hostname);
  let lado = null; // nos Shorts: null no vídeo, 'menu' à esquerda ou 'acoes' à direita
  const rotulo = e => `${e.getAttribute('aria-label') || ''} ${e.title || ''} ${e.textContent || ''}`;
  function botaoShort(tipo) {
    const quer = tipo === 'curtir' ? /gostei|curtir|\blike/i : /coment|comment/i, nao = tipo === 'curtir' ? /não gostei|dislike/i : /$^/;
    const v = video()?.getBoundingClientRect();
    return [...document.querySelectorAll('button,[role=button]')].map(e => ({ e, r: visivel(e) }))
      .filter(b => b.r && b.r.top >= 0 && b.r.bottom <= innerHeight && (!v || b.r.left > v.left + v.width * .5) && quer.test(rotulo(b.e)) && !nao.test(rotulo(b.e)))
      .sort((a, b) => a.r.left - b.r.left)[0]?.e;
  }
  const painelComentarios = () => [...document.querySelectorAll('ytd-engagement-panel-section-list-renderer')].find(p => /EXPANDED/.test(p.getAttribute('visibility') || '') && p.offsetWidth > 100);
  const rolavel = p => [p, ...p.querySelectorAll('*')].find(e => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY));

  // Anúncio: só usa o botão do próprio YouTube, quando ele aparece. Durante o anúncio não dá para avançar.
  const emAnuncio = () => !!document.querySelector('#movie_player.ad-showing');
  const botaoPular = () => [...document.querySelectorAll('.ytp-skip-ad-button,.ytp-ad-skip-button-modern,.ytp-ad-skip-button')].find(b => b.offsetWidth > 10 && !b.disabled && b.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
  function clicarEm(b) {
    const r = b.getBoundingClientRect(); ipcRenderer.send('site-clicar', r.x + r.width / 2, r.y + r.height / 2);
  }
  function pulo(v, s) {
    if (!v || emAnuncio()) return;
    const fim = v.seekable.length ? v.seekable.end(v.seekable.length - 1) : v.duration || Infinity;
    v.currentTime = Math.max(0, Math.min(fim, v.currentTime + s));
  }
  function trocarShort(s) {
    const b = document.querySelector(`#navigation-button-${s > 0 ? 'down' : 'up'} button`);
    if (b && !b.disabled) return b.click();
    const c = document.querySelector('#shorts-container') || document.scrollingElement;
    c.scrollBy({ top: s * innerHeight, behavior: 'smooth' });
  }
  const alternar = v => v && (v.paused ? v.play().catch(() => {}) : v.pause());

  function comando(k) {
    clearTimeout(espera);
    const cheia = !!document.fullscreenElement, v = video(), jg = jogador(), pular = botaoPular();
    if (k === 'pular') return pular && clicarEm(pular);
    if (k === 'avancar10' || k === 'voltar10') return pulo(v, k === 'avancar10' ? 10 : -10);
    if (v && (cheia || (jg && atual === jg && !digitando()))) {
      if (k === 'esquerda' || k === 'direita') return pulo(v, k === 'direita' ? 10 : -10);
      if (k === 'ok') return pular ? clicarEm(pular) : alternar(v);
      if (cheia && (k === 'cima' || k === 'baixo')) return;
    }
    if (emShorts()) {
      const com = painelComentarios();
      if (k === 'proximo' || k === 'anterior') return trocarShort(k === 'proximo' ? 1 : -1);
      if (k === 'curtir' || k === 'comentarios') { const b = botaoShort(k); return b && clicarEm(b); }
      if (com && k === 'voltar') { const b = com.querySelector('#visibility-button button') || botaoShort('comentarios'); if (b) return clicarEm(b); }
      if (com && !lado && (k === 'cima' || k === 'baixo')) { const e = rolavel(com); return e?.scrollBy({ top: (k === 'baixo' ? 1 : -1) * e.clientHeight * .6, behavior: 'smooth' }); }
      if ((lado === 'menu' && k === 'direita') || (lado === 'acoes' && k === 'esquerda')) { lado = null; atual = null; desenhar(); return; }
      if (!lado && !digitando()) {
        if (k === 'cima' || k === 'baixo') return trocarShort(k === 'baixo' ? 1 : -1);
        if (k === 'ok') return alternar(v);
        if (k === 'direita') { const b = botaoShort('curtir') || botaoShort('comentarios'); if (b) { lado = 'acoes'; ir(b); } return; }
        if (k === 'esquerda') {
          const m = candidatos().filter(c => c.r.left < innerWidth * .25 && c.r.top >= 0 && c.r.bottom <= innerHeight).sort((a, b) => a.r.top - b.r.top);
          const e = m.find(c => /shorts/i.test(c.e.textContent) || /\/shorts/.test(c.h)) || m[0];
          if (e) { lado = 'menu'; ir(e.e); }
          return;
        }
      }
    } else if (['proximo', 'anterior', 'curtir', 'comentarios'].includes(k)) return;
    if (k === 'play') return alternar(v);
    if (k === 'voltar') {
      if (cheia) return document.exitFullscreen();
      if (digitando()) return document.activeElement.blur();
      return ipcRenderer.send('site-voltar');
    }
    if (k === 'ok') {
      if (!atual?.isConnected) return andar('baixo');
      if (alvo.get(atual)?.isConnected) return alvo.get(atual).click();
      if (atual.matches(TEXTO)) { atual.focus(); return ipcRenderer.send('site-digitar'); }
      const r = atual.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, t = document.elementFromPoint(x, y);
      return t && document.hasFocus() && (atual.contains(t) || t.contains(atual)) ? ipcRenderer.send('site-clicar', x, y) : atual.click();
    }
    andar(k);
  }
  laco();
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
