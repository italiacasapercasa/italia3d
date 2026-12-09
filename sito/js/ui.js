// Interface: busca, abas, painéis (casa, cidade, região, Palazzo, classifica, tabellone, senza padrone, come funziona).
import { REGOLE, NOMI_CARICHE, DESCR_CARICHE, FONTI, COME_GUADAGNARE, num, punti, dataBreve, dataLunga, ora, nataleAttivo } from './regole.js';
import { contaNegozio } from './statnegozi.js';
import { iconaLivello } from './icone.js';
import { Fotografo } from './foto.js';
import { immagineCasa, immagineFondazione, immagineCitta, immagineNegozio, PERFIL } from './storie.js';
import { tipoDi, linkWhatsapp, TIPI, pianoDi, euro } from './commerci.js';
import { raggiunti, prossimo, inaugurazioni, sogliaDi } from './traguardi.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9._ ']/g, '').trim();
const COLORI_PROVA = ['#E0473C', '#F28C28', '#FFC93C', '#3E8E4E', '#1F9E89', '#2F7DD1', '#6C4FD3', '#D94F8A', '#7A4B2A', '#152033'];   // as mesmas do negozio.html
const ler = k => { try { return localStorage.getItem(k); } catch { return null; } };
const gravar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sem storage */ } };

export class UI {
  constructor(D, mappa, citta, etichette, festa = null, decori = null) {
    this.D = D; this.mappa = mappa; this.citta = citta; this.et = etichette; this.festa = festa; this.decori = decori;
    this.painel = $('#pannello');
    this.conteudo = $('#pannello-contenuto');
    this.minha = ler('minha_casa');
    if (this.minha && !D.porConta.has(this.minha)) this.minha = null;
    this.et.destaque = this.minha;
    this.mandatoFim = Date.parse(D.snap.mandato.fine);
    this.fot = new Fotografo(mappa, citta);

    this.ligarBusca();
    this.ligarAbas();
    this.ligarPainel();
    this.ligarChips();
    this.ligarControles();
    this.rodape();
    if (D.snap.demo) $('#avviso-demo').hidden = false;
    setInterval(() => { const c = $('#conto'); if (c) c.textContent = this.contagem(); }, 1000);
    this.rota(location.hash.slice(1));
    addEventListener('hashchange', () => this.rota(location.hash.slice(1)));
  }

  // voa deixando o ponto fora da área coberta pelo painel
  focar(x, z, dist, az, kCel = 0.13) {
    const k = innerWidth >= 900 ? [-0.32, 0] : [0, kCel];   // [lateral, para a câmera]
    const dx = Math.cos(az) * k[0] * dist + Math.sin(az) * k[1] * dist;
    const dz = -Math.sin(az) * k[0] * dist + Math.cos(az) * k[1] * dist;
    this.mappa.voar({ x: x + dx, z: z + dz, dist, az });
  }

  // ---------- painel ----------
  abrir(html, aba = null) {
    this.selez = null;          // outro painel: casa deixa de estar selecionada (casa() regrava depois)
    this.botaoCasa();
    this.conteudo.innerHTML = html;
    this.painel.hidden = false;
    this.painel.classList.remove('mini');
    this.painel.scrollTop = 0;
    this.conteudo.scrollTop = 0;
    const atual = this.conteudo.querySelector('.scala .attuale');
    if (atual) atual.parentElement.scrollLeft = atual.offsetLeft - atual.parentElement.clientWidth / 2 + atual.clientWidth / 2;
    document.querySelectorAll('#schede button').forEach(b => b.classList.toggle('attiva', b.dataset.aba === (aba ?? '')));
  }
  fechar() {
    this.decori?.chiudi();
    this.painel.hidden = true;
    this.citta.evidenzia(null);
    this.selez = null;
    this.botaoCasa();
    document.querySelectorAll('#schede button').forEach(b => b.classList.toggle('attiva', b.dataset.aba === 'mappa'));
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  }
  ligarPainel() {
    this.painel.querySelector('.chiudi').onclick = () => this.fechar();
    this.painel.querySelector('.maniglia').onclick = () => this.painel.classList.toggle('mini');
    // ações dentro dos painéis (delegadas)
    this.painel.addEventListener('click', e => {
      const t = e.target.closest('button, [data-casa], [data-luogo], [data-regione], [data-comune], [data-commercio]');
      if (!t) return;
      const d = t.dataset;
      if (d.casa) this.casa(this.D.porConta.get(d.casa));
      else if (d.luogo) this.luogo(this.D.luoghi[+d.luogo]);
      else if (d.regione) this.regione(this.D.regPorCod.get(d.regione));
      else if (d.comune) this.comuneVuoto(this.D.comunePorIstat.get(d.comune));
      else if (d.commercio) { const cm = this.D.commerci.find(x => x.id === d.commercio); if (cm) { const p = this.citta.posCommercio?.(cm); if (p) this.focar(p.x, p.z, cm.prodotto === 'cartellone' ? 0.34 : 0.27, (cm.rot ?? 0) + 0.45, 0.12); this.commercio(cm); } }
      else if ('minha' in d) this.definirMinha(d.minha);
      else if (d.storia) this.storiaCasa(this.D.porConta.get(d.storia));
      else if (d.atto) this.attoFondazione(this.D.luoghi[+d.atto]);
      else if ('condividi' in d) this.condividir(d.condividi);
      else if ('copia' in d) this.copiarConvite(t);
      else if (d.dp) this.decori?.azione(t);
      else if (d.ms) this.missioni?.azione(t);
      else if (d.ct) this.conto?.azione(t);
      else if (d.passeggia) this.passeggio?.avvia(d.passeggia);
      else if (d.interni) { const [a, conta] = [d.interni.slice(0, d.interni.indexOf(':')), d.interni.slice(d.interni.indexOf(':') + 1)]; if (a === 'compra') this.interni?.compraCasa(conta); else this.interni?.apri(conta); }
      else if (d.decora) this.decori?.apri(d.decora, d.modo);
      else if (d.prova) this.provaAzione(t);
      else if (d.ir) this.rota(d.ir);
    });
  }

  aviso(txt) {
    let t = $('#avviso');
    if (!t) { t = document.createElement('div'); t.id = 'avviso'; document.body.appendChild(t); }
    t.textContent = txt;
    t.classList.add('on');
    clearTimeout(this._av);
    this._av = setTimeout(() => t.classList.remove('on'), 2600);
  }

  rota(r) {
    const mapa = { palazzo: () => this.palazzo(), classifica: () => this.classifica(), tabellone: () => this.tabellone(), negozi: () => this.negozi(), senzapadrone: () => this.senzaPadrone(), fiamme: () => this.fiamme(), 'come-funziona': () => this.comeFunziona(), video: () => this.video(), decora: () => this.decori?.aperto && this.decori.home(), derby: () => this.derby(), meta: () => this.meta(), giochi: () => this.missioni?.home(), conto: () => this.conto?.apri() };
    if (mapa[r]) mapa[r]();
  }

  // ---------- abas, chips, controles ----------
  ligarAbas() {
    document.querySelectorAll('#schede button').forEach(b => b.addEventListener('click', () => {
      const a = b.dataset.aba;
      if (a === 'mappa') this.fechar();
      else this.rota(a);
    }));
    // no celular as abas rolam de lado: o degradê na direita some quando chega ao fim
    const sc = $('#schede'), fim = () => sc.classList.toggle('fine', sc.scrollLeft + sc.clientWidth >= sc.scrollWidth - 4);
    sc.addEventListener('scroll', fim, { passive: true }); addEventListener('resize', fim); fim();
    $('#aiuto').onclick = () => this.comeFunziona();
    $('#fai-video').onclick = () => this.video();
  }
  // chips sob a busca: um de cada vez, em rodízio
  ligarChips() {
    const D = this.D, agora = Date.now(), caixa = $('#chips'), lista = [];
    this.emFiamme = D.casas.filter(c => c.fiamme > agora / 1000).sort((a, b) => b.tot - a.tot);
    const add = (id, html, fn) => {
      let b = document.getElementById(id);
      if (!b) { b = document.createElement('button'); b.id = id; b.type = 'button'; b.className = 'chip'; caixa.appendChild(b); }
      b.innerHTML = html; b.onclick = fn; b.hidden = true;
      lista.push(b);
    };
    // festas do dia (padroeiro, eleição, Ferragosto...) vêm primeiro
    for (const [i, txt] of (this.festa?.avvisi ?? []).entries()) add(`chip-festa-${i}`, esc(txt), () => {
      const f = this.festa, pres = D.snap.cariche.presidente;
      if (txt.startsWith('🏛') && pres) return this.casa(D.porConta.get(pres.conta));
      if (f.patronoOggi && txt.includes(f.patronoOggi.nome)) return f.patronoOggi.luogo ? this.luogo(f.patronoOggi.luogo) : this.comuneVuoto(f.patronoOggi);
      this.mappa.verPais();
    });
    // patrocínios de Natal (data/natale.json): o dia do Avvento e o sponsor oficial
    const nat = D.natale ?? {}, oggiRoma = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Rome' });
    const avv = D.commerci.find(cm => cm.id === nat.avvento?.[oggiRoma]);
    if (avv && nataleAttivo()) add('chip-avvento', `🎁 <b>Avvento ${Number(oggiRoma.slice(8))}/${Number(oggiRoma.slice(5, 7))}</b>: oggi è offerto da <b>${esc(avv.nome)}</b> · ${esc(avv.luogo.nome)}`, () => this.commercio(avv));   // 05/12: sem "tesoro ×2" (tesouros saíram em 03/12)
    const spo = D.commerci.find(cm => cm.id === nat.sponsor?.id);
    if (spo && nataleAttivo()) add('chip-sponsor', `🎄 Il Natale sulla mappa è offerto da <b>${esc(spo.nome)}</b>`, () => this.commercio(spo));
    // 07/12: albero più alto d'Italia + "Regalo sotto l'albero" + Sponsor del mese
    if (nataleAttivo() && D.alberi?.[0]) add('chip-albero', `🎄 L’albero più alto d’Italia: <b>${esc(D.alberi[0].nome)}</b> · commenta e fai crescere il tuo`, () => this.luogo(D.alberi[0]));
    if (this.cuoreAttivo()) add('chip-cuore', `❤️ <b>Negozio del Cuore</b>: vota il tuo negozio preferito`, () => this.cuore());
    if (this.regaliAttivi()) add('chip-regali', `🎁 <b>Tagga un amico</b>: gli lasci un regalo sotto casa`, () => this.regaliInfo());
    if (D.sponsor?.length) add('chip-sponsor-mese', `👑 Sponsor del mese: <b>${esc(D.sponsor.map(s => s.nome).join(' · '))}</b>`, () => this.sponsor());
    this.doppio = (D.snap.doppi ?? []).find(d => agora >= Date.parse(d.da) && agora < Date.parse(d.a)) ?? null;
    if (this.doppio) add('chip-doppi', `⚡ <b>Punti doppi</b> ${this.doppio.tipi.includes('storia') ? 'nelle storie ' : ''}fino alle ${ora(Date.parse(this.doppio.a))}`, () => this.comeFunziona());
    this.speciale = (D.snap.speciali ?? []).find(s => agora >= Date.parse(s.da) && agora < Date.parse(s.a)) ?? null;
    if (this.speciale && !this.speciale.recluta) add('chip-speciale', `🎃 <b>Solo oggi</b>: ogni amico diverso senza casa che tagghi = <b>+${this.speciale.tag_nuovo}</b>`, () => this.comeFunziona());
    this.bannerEvento();
    if (this.emFiamme.length) add('chip-fiamme', `🔥 <b>${num(this.emFiamme.length)}</b> ${this.emFiamme.length === 1 ? 'casa in fiamme' : 'case in fiamme'} ora`, () => this.fiamme());
    const dz = D.snap.derby;
    if (dz) add('chip-derby', `⚔️ ${esc(D.comunePorIstat.get(dz.a).nome)} <b>${num(dz.pts_a)}</b> – <b>${num(dz.pts_b)}</b> ${esc(D.comunePorIstat.get(dz.b).nome)}`, () => this.derby());
    // traguardi: inaugurações das últimas 24 h (as maiores primeiro) e a corrida pelo primeiro grande prédio d'Italia
    const desde = Date.parse(D.snap.dati_fino) - 24 * 3600e3;
    inaugurazioni(D).lista.filter(f => f.ts >= desde).sort((a, b) => b.t.casas - a.t.casas).slice(0, 2)
      .forEach((f, k) => add(`chip-inaug-${k}`, `🎉 <b>${esc(f.l.nome)}</b> ha inaugurato ${esc(f.t.art)}!`, () => this.luogo(f.l)));
    const corsa = ['ospedale', 'stadio'].find(id => !D.luoghi.some(l => l.case >= sogliaDi(id)));
    if (corsa) {
      const [a, b] = [...D.luoghi].sort((x, y) => y.case - x.case), s = sogliaDi(corsa), t = REGOLE.traguardi.find(x => x[0] === corsa);
      add('chip-corsa', `${t[2]} Primo ${esc(t[3].toLowerCase())} d’Italia: <b>${esc(a.nome)}</b> ${num(a.case)} · <b>${esc(b.nome)}</b> ${num(b.case)} / ${num(s)}`, () => this.luogo(a));
    }
    if (REGOLE.missioni?.attive) add('chip-giochi', `🎮 <b>Nuovo gioco</b>: indovina il comune del giorno`, () => this.rota('giochi'));
    const meta = this.metaCase();
    add('chip-meta', `🎯 <b>${num(D.casas.length)}</b> / ${num(meta)} case`, () => this.meta());
    // celular: um chip por vez, em rodízio; tela larga: até 3 juntos (rodando os seguintes)
    let i = 0;
    const girar = () => {
      const juntos = innerWidth >= 900 ? Math.min(3, lista.length) : 1;
      lista.forEach((b, k) => { b.hidden = !Array.from({ length: juntos }, (_, j) => (i + j) % lista.length).includes(k); });
      i = (i + juntos) % lista.length;
    };
    girar();
    clearInterval(this._chips);
    if (lista.length > 1) this._chips = setInterval(girar, 4500);
  }
  metaCase() { const p = REGOLE.meta_passo; return Math.ceil((this.D.casas.length + 1) / p) * p; }
  ligarControles() {
    $('#zoom-piu').onclick = () => this.mappa.zoom(0.45);
    $('#zoom-meno').onclick = () => this.mappa.zoom(2.2);
    $('#vedi-paese').onclick = () => { this.mappa.verPais(); };
    // girar a câmera no PC (no celular: dois dedos): botões ⟲ ⟳, teclas Q/E; botão direito ou Shift + arrastar também gira
    const ruota = s => { const m = this.mappa; m.voar({ x: m.alvo.x, z: m.alvo.z, dist: m.dist, az: m.az + s * Math.PI / 6 }, 450); };
    $('#ruota-sx').onclick = () => ruota(-1);
    $('#ruota-dx').onclick = () => ruota(1);
    addEventListener('keydown', e => {
      if (this.mappa.passeggio || /input|textarea|select/i.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'q') ruota(-1);
      else if (k === 'e') ruota(1);
    });
    // 🏠: volta à casa selecionada (qualquer uma); sem seleção, à minha casa
    $('#vai-casa').onclick = () => {
      if (this.selez) { const p = this.citta.posCasa(this.selez); this.focar(p.x, p.z, 0.6, 0.62); }
      else if (this.minha) this.casa(this.D.porConta.get(this.minha));
    };
    this.botaoCasa();
  }
  botaoCasa() {
    const b = $('#vai-casa');
    if (!b) return;
    const alvo = this.selez?.conta ?? this.minha;
    b.hidden = !alvo;
    const txt = !alvo ? 'Vai alla mia casa' : alvo === this.minha ? 'Torna alla mia casa' : `Torna alla casa di @${alvo}`;
    b.title = txt;
    b.setAttribute('aria-label', txt);
  }
  rodape() {
    const s = this.D.snap, t = Date.parse(s.dati_fino);
    // curto para caber numa linha no celular (em duas, a de cima some atrás das abas); a versão fica no title
    const v = $('#versione');
    v.textContent = `Aggiornato alle ${ora(t)} del ${dataBreve(t)}`;
    v.title = s.versao;
  }

  // ---------- busca ----------
  ligarBusca() {
    const D = this.D, q = $('#q'), res = $('#risultati');
    this.idxContas = D.casas.map(c => [c.conta.toLowerCase(), c]).sort((a, b) => b[1].tot - a[1].tot);
    this.idxComuni = D.comuni.map(c => [norm(c.nome), c]).sort((a, b) => (b[1].luogo?.case ?? -1) - (a[1].luogo?.case ?? -1) || b[1].pop - a[1].pop);
    this.idxReg = D.regioni.map(r => [norm(r.nome), r]);
    const mostrar = () => {
      const bruto = q.value.trim(), t = bruto.replace(/^@/, '');
      if (t.length < 2) { res.hidden = true; return; }
      res.innerHTML = this.sugestoes(t, bruto.startsWith('@')) || '<div class="vuoto">Nessun risultato. Hai già commentato la tua città?</div>';
      res.hidden = false;
    };
    q.addEventListener('input', mostrar);
    q.addEventListener('focus', mostrar);
    document.addEventListener('pointerdown', e => { if (!e.target.closest('#cerca, #risultati')) res.hidden = true; });
    $('#cerca').addEventListener('submit', e => {
      e.preventDefault();
      const primeiro = res.querySelector('[data-r]');
      if (primeiro) primeiro.click(); else mostrar();
    });
    res.addEventListener('click', e => {
      const t = e.target.closest('[data-r]');
      if (!t) return;
      const [tipo, id] = t.dataset.r.split(':');
      res.hidden = true; q.blur();
      if (tipo === 'c') this.casa(D.porConta.get(id));
      else if (tipo === 'm') { const c = D.comunePorIstat.get(id); c.luogo ? this.luogo(c.luogo) : this.comuneVuoto(c); }
      else if (tipo === 'r') this.regione(D.regPorCod.get(id));
    });
  }
  sugestoes(t, contaPrimeiro) {
    const lc = t.toLowerCase(), n = norm(t), out = [];
    for (const [k, c] of this.idxContas) { if (k.startsWith(lc)) out.push(c); if (out.length >= 5) break; }
    const com = [];
    for (const [k, c] of this.idxComuni) { if (k.startsWith(n)) com.push(c); if (com.length >= 5) break; }
    const reg = this.idxReg.filter(([k]) => k.startsWith(n)).map(([, r]) => r).slice(0, 2);
    const D = this.D;
    const contas = out.map(c => `<button data-r="c:${esc(c.conta)}"><b>@${esc(c.conta)}</b><small>${esc(D.luoghi[c.luogo].nome)} · ${punti(c.tot)}</small></button>`);
    const lugares = [
      ...reg.map(r => `<button data-r="r:${r.cod}"><b>🗺 ${esc(r.nome)}</b><small>${num(r.case)} case</small></button>`),
      ...com.map(c => `<button data-r="m:${c.istat}"><b>📍 ${esc(c.nome)}</b><small>${esc(D.regPorCod.get(c.reg).nome)} · ${c.luogo ? `${num(c.luogo.case)} case` : 'ancora nessuna casa'}</small></button>`),
    ];
    return (contaPrimeiro ? [...contas, ...lugares] : [...lugares, ...contas]).join('');
  }

  // ---------- helpers de conteúdo ----------
  cargoTexto(c) {
    if (!c?.carica) return '';
    const k = c.carica;
    if (k.tipo === 'presidente') return NOMI_CARICHE.presidente;
    if (k.regione) return `${NOMI_CARICHE[k.tipo]} · ${this.D.regPorCod.get(k.regione).nome}`;
    return `${NOMI_CARICHE[k.tipo]} di ${this.D.comunePorIstat.get(k.comune).nome}`;
  }
  linhaRank(c, i, extra = '') {
    const l = this.D.luoghi[c.luogo], fogo = c.fiamme > Date.now() / 1000;
    const TAG = { presidente: 'PRESIDENTE', senatore: 'SENATORE', presidente_regione: 'PRES. REGIONE', deputato: 'DEPUTATO', sindaco: 'SINDACO', consigliere: 'CONSIGLIERE' };
    const tag = c.carica ? `<span class="tag-carica c-${c.carica.tipo}">${TAG[c.carica.tipo] ?? ''}</span> · ` : '';
    return `<li data-casa="${esc(c.conta)}"${c.conta === this.minha ? ' class="mia"' : ''}><span class="pos">${i + 1}</span><span class="ico-liv">${iconaLivello(c.livello)}</span><span class="quem"><b>${fogo ? '🔥 ' : ''}@${esc(c.conta)}</b><small>${tag}${esc(l.nome)}${extra}</small></span><span class="pts">${num(c.sett)}</span></li>`;
  }
  contagem() {
    let s = Math.max(0, Math.floor((this.mandatoFim - Date.now()) / 1000));
    const g = Math.floor(s / 86400); s %= 86400;
    const h = Math.floor(s / 3600); s %= 3600;
    const m = Math.floor(s / 60); s %= 60;
    return `${g} g ${h} h ${String(m).padStart(2, '0')} min ${String(s).padStart(2, '0')} s`;
  }
  fimMandato() { return `${dataLunga(this.mandatoFim)}, ${ora(this.mandatoFim)}`; }

  // ---------- casa ----------
  casa(c, voar = true) {
    if (!c) return;
    if (this.decori?.ed) this.decori.chiudi();   // tocou outra casa no meio da prévia: desfaz
    const D = this.D, l = D.luoghi[c.luogo], r = l.regione, niv = REGOLE.livelli;
    if (voar) { const p = this.citta.posCasa(c); this.focar(p.x, p.z, 0.6, 0.62); }
    this.et.destaque = c.conta;
    this.citta.evidenzia(c);
    const agora = Date.now() / 1000, fogo = c.fiamme > agora;
    const prox = niv[c.livello + 1];
    const pct = prox ? Math.round(100 * (c.tot - niv[c.livello].min) / (prox.min - niv[c.livello].min)) : 100;
    const fondatore = l.fondatore === c.conta;
    const tot = c.fonti.reduce((a, b) => a + b, 0);
    const barra = FONTI.map(([k, , cor], i) => c.fonti[i] ? `<i style="width:${(100 * c.fonti[i] / tot).toFixed(2)}%;background:${cor}" title="${k}"></i>` : '').join('');
    const legenda = FONTI.map(([, nome, cor], i) => c.fonti[i] ? `<div class="leg"><i style="background:${cor}"></i><span>${nome}</span><b>+${num(c.fonti[i])}</b></div>` : '').join('');
    const eMinha = this.minha === c.conta;
    this.abrir(`
      <div class="tag-luogo" data-luogo="${l.id}">📍 ${esc(l.nome)} · ${esc(r.nome)}</div>
      <h2 class="conta">@${esc(c.conta)}</h2>
      <div class="sub">casa n. ${num(c.lote + 1)} di ${esc(l.nome)} · dal ${dataBreve(c.ts)}</div>
      <div class="badges">
        ${fondatore ? `<span class="badge fond">★ Fondatore/Fondatrice di ${esc(l.nome)}</span>` : ''}
        ${c.fonti[8] > 0 ? '<span class="badge mec">🏅 Mecenate · ha un’attività sulla mappa</span>' : ''}
        ${(inaugurazioni(this.D).porEroe.get(c.conta) ?? []).map(f => `<span class="badge eroe">🏗️ Ha costruito ${esc(f.t.art)} di ${esc(f.l.nome)}</span>`).join('')}
        ${c.carica ? `<span class="badge car c-${c.carica.tipo}">🏛 ${esc(this.cargoTexto(c))}</span>` : ''}
        ${fogo ? `<span class="badge fuoco">🔥 in fiamme fino alle ${ora(c.fiamme * 1000)}</span>` : ''}
        ${this.decori?.badge(c) ?? ''}${this.missioni?.badge(c) ?? ''}
      </div>
      ${this.cartaCasa(c)}
      ${this.cartaRegali(c)}
      ${this.cartaPasseggia(`casa:${c.conta}`, `Cammina per ${l.nome} partendo da questa casa`)}
      <div class="cresce">
        <div class="cresce-topo"><b>La tua casa · livello ${c.livello + 1} di ${niv.length}</b><span>${esc(niv[c.livello].nome)}</span></div>
        <div class="scala">${niv.map((n, i) => `<div class="gradino ${i < c.livello ? 'passato' : i === c.livello ? 'attuale' : 'futuro'}">${iconaLivello(i)}<small>${esc(n.nome)}</small></div>`).join('')}</div>
        <div class="progresso"><i style="width:${pct}%"></i></div>
        <div class="prossimo">${prox ? `Mancano <b>${punti(prox.min - c.tot)}</b> per: ${esc(prox.nome)}` : 'Sei in cima alla mappa! 👑'}</div>
      </div>
      <h3>Da dove vengono i tuoi punti <small>(${num(tot)} in totale)</small></h3>
      <div class="pila">${barra}</div>
      <div class="legenda">${legenda}</div>
      <div class="linha"><span>Punti del mandato ${D.snap.mandato.n}</span><span><b>${num(c.sett)}</b> · n. ${num(c.pos)} in Italia</span></div>
      <div class="linha"><span>Carica</span><span>${c.carica ? esc(this.cargoTexto(c)) : '—'}</span></div>
      <div class="linha"><span>Serie</span><span>${c.serie ? `🔥 <b>${num(c.serie)}</b> ${c.serie === 1 ? 'giorno' : 'giorni di fila'}` : 'commenta oggi per iniziare'}</span></div>
      <button class="storia" data-storia="${esc(c.conta)}">📸 Carica la tua casa nella storia<small>tagga @${PERFIL}: +${REGOLE.punti.storia * (this.doppio?.tipi.includes('storia') ? 2 : 1)} punti${this.doppio ? ' (doppi oggi!)' : ''} (1 volta al giorno) e la tua casa in fiamme 24 h</small></button>
      <h3>Come guadagnare più punti</h3>
      <div class="azioni">${COME_GUADAGNARE(REGOLE.punti).filter(([k]) => k !== 'casa').map(([k, nome, txt]) => `<div class="azione"><i style="background:${FONTI.find(f => f[0] === k)[2]}"></i><div><b>${nome}</b><small>${txt}</small></div></div>`).join('')}</div>
      <div class="bottoni">
        <button class="sec" data-luogo="${l.id}">vedi ${esc(l.nome)}</button>
        ${eMinha ? '<button class="sec" data-minha="">non è la mia casa</button>' : `<button data-minha="${esc(c.conta)}">è la mia casa 🏠</button>`}
      </div>
      ${this.decori?.bottone(c, eMinha) ?? ''}`);
    this.selez = c;
    this.botaoCasa();
  }
  // cartão "La tua casa" (03/12: com o pass). Própria casa com pass = 🎨 Fuori + 🛋️ Dentro e, discreto, villa/castelo;
  // sem pass = 🎨 Prova fuori + ⭐ Pass; casa de outra pessoa = 👀 Guarda dentro (se arredata e com pass ativo)
  cartaCasa(c) {
    const it = this.interni, ct = this.conto; if (!it) return '';
    const p = ct?.p, cfg = ct?.cfg, mio = p?.conta === c.conta, pass = !!ct?.passAttivo();
    const k = esc(c.conta);
    if (p?.proprietario && !mio) return `<div class="ms-card in-card nuova"><span class="ms-ic">🛠️</span><div class="ms-tx"><b>Prova questa casa</b><small>Solo per il proprietario: dentro, fuori, villa e castello di prova. La casa di @${k} non cambia.</small></div><button data-ct="prova" data-v="${k}">Prova</button></div>`;
    if (mio || (!p?.conta && this.minha === c.conta)) {
      const min = Math.min(...(cfg?.pass?.offerte ?? [{ prezzo: 4.99 }]).map(o => o.prezzo)), da = `${min.toFixed(2).replace('.', ',')} €`;
      let corpo;
      if (pass && mio) corpo = `<small>Con il tuo pass ⭐: cambiala quando vuoi.</small><div class="casa-duo"><button data-dp="fuori" data-v="${k}">🎨 Fuori</button><button data-interni="entra:${k}">🛋️ Dentro</button></div>`;
      else if (pass) corpo = `<small>Hai il pass ⭐: collega il tuo Instagram per arredarla.</small><div class="casa-duo"><button data-ct="accedi">📸 Collega @${k}</button></div>`;
      else corpo = `<small>Arredala dentro (5 stanze) e decorala fuori · con il ⭐ pass da ${da}</small><div class="casa-duo"><button data-dp="fuori" data-v="${k}">🎨 Prova fuori</button><button data-interni="compra:${k}">⭐ Pass</button></div>`;
      let extra = '';
      if (pass && mio && cfg) {
        const own = new Set(p.oggetti ?? []), cat = id => cfg.catalogo?.find(x => x.id === id && x.vendita), cm = ct.castelloMio(), chip = [];
        if (cat('villa') && !own.has('villa') && !own.has('castello')) chip.push(`<button class="sec" data-ct="compra" data-item="villa">🏡 Villa</button>`);
        if (cat('castello') && !own.has('castello') && cm && !cm.chi) chip.push(`<button class="sec" data-ct="compra" data-item="castello">🏰 Castello · libero!</button>`);
        if (chip.length) extra = `<div class="casa-duo piu">${chip.join('')}</div>`;
      }
      return `<div class="ms-card in-card casa-card"><span class="ms-ic">🏠</span><div class="ms-tx"><b>La tua casa</b>${corpo}${extra}</div></div>`;
    }
    return it.ha(c.conta) ? `<div class="ms-card in-card"><span class="ms-ic">👀</span><div class="ms-tx"><b>Guarda dentro</b><small>La casa di @${k} è arredata</small></div><button data-interni="vedi:${k}">Entra</button></div>` : '';
  }
  // ---------- Natale 07/12: "Regalo sotto l'albero" e Sponsor del mese ----------
  regaliAttivi() { const r = REGOLE.regali, t = Date.now(); return !!r && nataleAttivo() && t >= Date.parse(r.da) - 864e5 && t < Date.parse(r.a); }
  cartaRegali(c) {
    if (!this.regaliAttivi()) return '';
    const rg = c.regali, da = rg ? rg.da.slice(0, 6).map(x => `<a data-casa="${esc(x)}">@${esc(x)}</a>`).join(', ') + (rg.n > 6 ? ` e altri ${num(rg.n - 6)}` : '') : '';
    return rg
      ? `<div class="ms-card in-card"><span class="ms-ic">🎁</span><div class="ms-tx"><b>${num(rg.n)} ${rg.n === 1 ? 'regalo' : 'regali'} sotto l’albero</b><small>da ${da}</small></div></div>`
      : `<div class="ms-card in-card"><span class="ms-ic">🎁</span><div class="ms-tx"><b>Ancora nessun regalo qui</b><small>Tagga @${esc(c.conta)} in un commento su @${PERFIL}: il tuo regalo appare davanti a questa casa.</small></div></div>`;
  }
  regaliInfo() {
    this.abrir(`
      <h2>🎁 Regalo sotto l’albero</h2>
      <div class="carta meta"><b>Tagga un amico in un commento su @${PERFIL}.</b><small>Davanti alla sua casa compare un pacco regalo 3D con il tuo nome. Più amici ti taggano, più regali trovi sotto casa (fino a 3 pacchi sulla mappa, tutti i nomi nella scheda della casa).</small></div>
      <p class="nota">Se il tuo amico non ha ancora una casa, il regalo lo aspetta: appare quando commenta la sua città. Fino al 6 gennaio.</p>`);
  }
  // ---------- 09/12: Negozio del Cuore ("cuore @negozio" nos comentários; ranking só de lojas no mapa) ----------
  cuoreAttivo() { const r = REGOLE.cuore, t = Date.now(); return !!r && !!this.D.snap.cuore && t >= Date.parse(r.da) && t < Date.parse(r.a); }
  igCm(cm) { return String(cm.instagram ?? '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').split(/[/?#\s]/)[0]; }
  votiCuore(cm) { return (this.D.snap.cuore?.settimana ?? []).find(([id]) => id === cm.id)?.[1] ?? 0; }
  cartaCuore(cm) {
    const ig = this.igCm(cm);
    if (!this.cuoreAttivo() || !ig) return '';
    const n = this.votiCuore(cm);
    return `<div class="ms-card in-card"><span class="ms-ic">❤️</span><div class="ms-tx"><b>${n ? `${num(n)} ${n === 1 ? 'voto' : 'voti'} questa settimana` : 'Negozio del Cuore: ancora nessun voto'}</b><small>Votalo: commenta «cuore @${esc(ig)}» sotto un post di @${PERFIL}</small></div></div>`;
  }
  cuore() {
    const D = this.D, cu = D.snap.cuore ?? { settimana: [], vincitori: [], candidati: 0 };
    const cm = id => D.commerci.find(c => c.id === id);
    const righe = cu.settimana.map(([id, n], i) => [cm(id), n, i]).filter(([c]) => c)
      .map(([c, n, i]) => `<div class="linha" data-cuore="${esc(c.id)}"><span>${i + 1}. <b>${esc(c.nome)}</b> · ${esc(c.luogo.nome)}</span><span>❤️ ${num(n)}</span></div>`).join('');
    const ultimo = cu.vincitori?.at(-1);
    this.abrir(`
      <h2>❤️ Il Negozio del Cuore</h2>
      <div class="sub">Il bar, la pizzeria o il negozio che ami di più · fino al 6 gennaio</div>
      <div class="carta meta"><b>Commenta «cuore @negozio» sotto un post di @${PERFIL}.</b><small>Scrivi «cuore» e tagga l’Instagram del tuo negozio preferito: vale un voto a settimana per ogni negozio. Il negozio riceve la notifica e scopre che lo hai votato tu.</small></div>
      <div class="carta meta"><b>🏆 Ogni domenica alle 21</b><small>il negozio sulla mappa con più voti della settimana vince un reel dedicato sul nostro profilo.${ultimo ? ` Ultimo vincitore: <b>${esc(ultimo.nome)}</b> (${num(ultimo.voti)} voti).` : ''}</small></div>
      <h3>Classifica della settimana</h3>
      ${righe || '<p class="nota">Ancora nessun voto questa settimana: il primo puoi essere tu.</p>'}
      <div class="carta meta"><b>📍 Il tuo negozio preferito non è sulla mappa?</b><small>Votalo lo stesso: gli faremo sapere quante persone lo vogliono.${cu.candidati ? ` Già ${num(cu.candidati)} ${cu.candidati === 1 ? 'negozio votato aspetta' : 'negozi votati aspettano'} di entrare.` : ''}</small></div>
      <div class="bottoni"><a class="botao sec" href="negozio.html">🏪 Hai un’attività? Mettila sulla mappa</a></div>`);
    this.conteudo.querySelectorAll('[data-cuore]').forEach(el => el.addEventListener('click', () => this.commercio(cm(el.dataset.cuore))));
  }
  sponsor(l) {
    const sps = this.D.sponsor ?? [];
    if (sps.length) {
      const sp = this.citta.sponsorAtual ?? sps[0];
      if (sp.commercio) return this.commercio(sp.commercio);
      return this.abrir(`<h2>👑 ${esc(sp.nome)}</h2><div class="sub">Sponsor del mese di Italia Casa per Casa</div>
        ${sp.logo ? `<img class="logo-commercio" src="${esc(sp.logo)}" alt="">` : ''}${sp.testo ? `<p class="intro">${esc(sp.testo)}</p>` : ''}
        ${sp.link ? `<div class="bottoni"><a class="botao" href="${esc(sp.link)}" target="_blank" rel="noopener">Visita ${esc(sp.nome)}</a></div>` : ''}`);
    }
    this.abrir(`
      <h2>👑 Sponsor del mese</h2>
      <div class="sub">${l ? `Maxischermo della piazza di ${esc(l.nome)} · ` : ''}libero</div>
      <div class="carta meta"><b>Il tuo negozio sul maxischermo di tutte le piazze d’Italia.</b><small>Per un mese: maxischermo in ogni città della mappa, un reel sul nostro profilo, storie, il tuo link nella nostra bio e un’evidenza per sempre.</small></div>
      <div class="bottoni"><a class="botao" href="https://ig.me/m/${PERFIL}" target="_blank" rel="noopener">📩 Scrivici «PUBBLICITÀ» in Direct</a></div>`);
  }
  // cartão "🚶 Passeggia" (passeggio.js); grátis, sem conta
  cartaPasseggia(alvo, txt) {
    if (!this.passeggio) return '';
    return `<div class="ms-card ps-card"><span class="ms-ic">🚶</span><div class="ms-tx"><b>Passeggia <span class="ps-new">GRATIS</span></b><small>${esc(txt)}</small></div><button data-passeggia="${esc(alvo)}">${this.passeggio.ativo ? 'Vai qui' : 'Inizia'}</button></div>`;
  }
  definirMinha(conta) {
    this.minha = conta || null;
    gravar('minha_casa', conta || '');
    this.et.destaque = this.minha;
    this.botaoCasa();
    if (conta) { this.aviso('Fatto! Il bottone 🏠 ti riporta qui.'); this.casa(this.D.porConta.get(conta), false); }
    else this.fechar();
  }

  // ---------- cidade ----------
  // traguardi: próxima meta (barra) + prédios já inaugurados, com quem trouxe a casa que completou cada um
  traguardiCitta(l) {
    const p = prossimo(l), fatti = raggiunti(this.D, l);
    const pct = p ? Math.min(100, Math.round(100 * l.case / p.casas)) : 100;
    return `
      <h3>🏗️ Traguardi di ${esc(l.nome)}</h3>
      ${p ? `<div class="carta traguardo"><b>${p.emoji} ${esc(p.nome)}</b> a ${num(p.casas)} case · mancano <b>${num(p.casas - l.case)}</b><div class="progresso"><i style="width:${pct}%"></i></div><small>Chi porta la ${num(p.casas)}ª casa costruisce ${esc(p.art)} di ${esc(l.nome)}: il suo nome resta per sempre.</small></div>` : ''}
      ${fatti.length ? `<ol class="ranking traguardi">${[...fatti].reverse().map(f => `<li${f.eroe ? ` data-casa="${esc(f.eroe)}"` : ''}><span class="em">${f.t.emoji}</span><span class="quem"><b>${esc(f.t.nome)}</b><small>inaugurato il ${dataBreve(f.ts)}${f.eroe ? ` · 🏗️ @${esc(f.eroe)}, la ${num(f.t.casas)}ª casa` : ''}</small></span></li>`).join('')}</ol>` : ''}`;
  }
  luogo(l, voar = true) {
    if (!l) return;
    const D = this.D, k = D.snap.cariche;
    if (voar) this.focar(l.x, l.z, Math.min(5, 0.9 + Math.sqrt(l.case) * 0.075), 0.55);
    const sindaco = k.sindaci[l.comune.istat], cons = k.consiglieri[l.comune.istat] ?? [];
    const casas = l.casas.map(i => D.casas[i]).sort((a, b) => b.sett - a.sett || a.ts - b.ts);
    this.abrir(`
      <h2>⚑ ${esc(l.nome)}</h2>
      <div class="sub"><span data-regione="${l.regione.cod}" class="link">${esc(l.regione.nome)}</span> · ${num(l.case)} ${l.case === 1 ? 'casa' : 'case'} · ${num(l.comune.pop)} abitanti</div>
      ${nataleAttivo() ? `<div class="ms-card in-card"><span class="ms-ic">🎄</span><div class="ms-tx"><b>${l.posAlbero ? `L’albero di ${esc(l.nome)}: n. ${num(l.posAlbero)} in Italia` : `L’albero di ${esc(l.nome)} è ancora spento`}</b><small>${l.posAlbero ? `${punti(l.sett)} questa settimana. ` : ''}Ogni commento da ${esc(l.nome)} lo fa crescere${l.posAlbero === 1 ? ': oggi è il più alto d’Italia! 👑' : '.'}</small></div></div>` : ''}
      ${this.cartaPasseggia(`luogo:${l.id}`, `Cammina per le strade di ${l.nome}, tra case e negozi`)}
      <div class="carta fond" data-casa="${esc(l.fondatore)}">★ <b>Fondatore/Fondatrice: @${esc(l.fondatore)}</b><small>la prima casa di ${esc(l.nome)}, il ${dataBreve(l.fondatore_ts)} · per sempre</small></div>
      <h3>Governo di ${esc(l.nome)}</h3>
      <div class="linha"><span>Sindaco/a</span><span>${sindaco ? `<a data-casa="${esc(sindaco.conta)}">@${esc(sindaco.conta)}</a> · eletto/a domenica · ${num(sindaco.pts)} pt` : 'si elegge domenica alle 21'}</span></div>
      <div class="linha"><span>🏁 Prossima elezione</span><span>${casas[0]?.sett ? `in testa <a data-casa="${esc(casas[0].conta)}">@${esc(casas[0].conta)}</a> · ${punti(casas[0].sett)}` : 'nessuno ha ancora punti questa settimana'}</span></div>
      <div class="linha col"><span>Consiglieri comunali (${cons.length}/${REGOLE.posti.consiglieri})</span><span class="chips-mini">${cons.map(x => `<a data-casa="${esc(x.conta)}">@${esc(x.conta)}</a>`).join('') || '—'}</span></div>
      ${this.traguardiCitta(l)}
      <h3>Classifica di ${esc(l.nome)} <small>(punti del mandato)</small></h3>
      <ol class="ranking">${casas.slice(0, 10).map((c, i) => this.linhaRank(c, i)).join('')}</ol>
      <div class="bottoni"><button data-condividi="luogo:${l.id}">📸 Condividi ${esc(l.nome)}</button><button class="sec" data-atto="${l.id}">📜 Atto di fondazione</button></div>
      ${this.attivitaCitta(l)}`);
  }
  // comércios da cidade + convite para anunciar
  attivitaCitta(l) {
    const lista = l.commerci ?? [];
    return `
      <h3>🏪 Attività a ${esc(l.nome)}</h3>
      ${lista.length ? `<ol class="ranking citta">${lista.map(cm => { const [, e, t] = tipoDi(cm.tipo); return `<li data-commercio="${esc(cm.id)}"><span class="pos">${e}</span><span class="quem"><b>${esc(cm.nome)}</b><small>${esc(t)}${cm.prodotto === 'cartellone' ? ' · cartellone' : ''}</small></span></li>`; }).join('')}</ol>` : ''}
      <div class="carta meta"><b>${lista.length ? 'Vuoi esserci anche tu?' : `Ancora nessuna attività a ${esc(l.nome)}: la prima si vede di più!`}</b><small>Un negozio in 3D con il tuo nome, il tuo logo e il tuo WhatsApp, qui in città. Lo vede chi cerca la sua casa a ${esc(l.nome)}.</small>
      <div class="bottoni"><a class="botao" href="negozio.html?citta=${l.comune.istat}">🏪 Il tuo negozio a ${esc(l.nome)}</a><a class="botao sec" href="negozio.html?prodotto=cartellone&citta=${l.comune.istat}">📣 Cartellone</a></div></div>
      ${this.cartaProva(l)}`;
  }
  comuneVuoto(c) {
    if (!c) return;
    if (c.luogo) return this.luogo(c.luogo);
    this.mappa.voar({ x: c.x, z: c.z, dist: 14, az: 0.3 });
    const r = this.D.regPorCod.get(c.reg);
    this.abrir(`
      <h2>🪧 Lotto libero a ${esc(c.nome)}</h2>
      <div class="sub">${esc(r.nome)} · ${num(c.pop)} abitanti · ancora nessuna casa</div>
      <div class="carta meta"><b>Diventa il fondatore o la fondatrice di ${esc(c.nome)}!</b><small>Commenta <b>${esc(c.nome)}, ${esc(r.nome)}</b> nell’ultimo post di @${PERFIL}: la prima casa della città sarà tua, per sempre.</small></div>
      <p class="nota">Conosci qualcuno di ${esc(c.nome)}? Taggalo nei commenti: se entra, guadagni +${REGOLE.punti.recluta} punti.</p>`);
  }

  // ---------- lote livre, outdoor e comércios ----------
  convite(l) {
    const url = `${location.origin}${location.pathname}?luogo=${encodeURIComponent(l.nome)}&da=invito`;
    return `Vieni a vivere a ${l.nome}! 🏠 Commenta «${l.nome}, ${l.regione.nome}» nell’ultimo post di @${PERFIL} e ricevi la tua casa con il tuo @ sulla mappa 3D dell’Italia: ${url}`;
  }
  lotto(a) {
    const l = a.luogo;
    this.abrir(`
      <h2>🏡 Lotto libero a ${esc(l.nome)}</h2>
      <div class="sub">${esc(l.regione.nome)} · ${num(l.case)} ${l.case === 1 ? 'casa' : 'case'} · ${a.stato === 'lavori' ? 'lavori in corso' : 'in vendita'}</div>
      <div class="carta meta"><b>${a.ordem === 0 ? `Qui vivrà il prossimo vicino di ${esc(l.nome)}.` : 'Questo lotto aspetta il tuo amico.'}</b><small>Tagga un amico nei commenti dell’ultimo post di @${PERFIL}. Se commenta «${esc(l.nome)}, ${esc(l.regione.nome)}», la sua casa nasce qui e tu guadagni <b>+${REGOLE.punti.recluta} punti</b>.</small></div>
      <h3>Invito pronto da mandare</h3>
      <textarea class="convite" readonly rows="4">${esc(this.convite(l))}</textarea>
      <div class="bottoni"><button data-copia>📋 Copia l’invito</button><button class="sec" data-luogo="${l.id}">vedi ${esc(l.nome)}</button></div>
      ${this.cartaProva(l)}
      <p class="nota">I lotti liberi sono solo un disegno: non contano come case e non hanno un proprietario finché qualcuno non commenta.</p>`);
  }
  // convite "veja a sua loja aqui" (lote livre, outdoor livre, lista de atividades da cidade)
  cartaProva(l, prodotto = 'negozio') {
    const c = prodotto === 'cartellone';
    return `<div class="ms-card prova-card"><span class="ms-ic">${c ? '📣' : '🏪'}</span><div class="ms-tx"><b>Hai un’attività? <span class="ps-new">PROVA GRATIS</span></b><small>Guarda subito ${c ? 'il tuo cartellone' : 'il tuo negozio'} in 3D qui a ${esc(l.nome)}, con il tuo nome.</small></div><button data-prova="form:${l.id}:${prodotto}">👀 Prova</button></div>`;
  }
  copiarConvite(botao) {
    const ta = this.conteudo.querySelector('textarea.convite');
    if (!ta) return;
    const ok = () => { botao.textContent = '✅ Copiato! Incollalo in un commento o su WhatsApp'; };
    if (navigator.clipboard) navigator.clipboard.writeText(ta.value).then(ok, () => { ta.select(); });
    else { ta.select(); try { document.execCommand('copy'); ok(); } catch { /* seleção manual */ } }
  }
  pubblicita(l) {
    this.abrir(`
      <h2>📣 Spazio pubblicitario a ${esc(l.nome)}</h2>
      <div class="sub">${esc(l.regione.nome)} · ${num(l.case)} case · cartellone libero</div>
      <div class="carta meta"><b>Il tuo marchio qui, in 3D.</b><small>Questo cartellone lo vede chi cerca la sua casa a ${esc(l.nome)} e dintorni. Metti il tuo nome, un messaggio e il tuo logo: con un tocco i clienti ti scrivono su WhatsApp.</small></div>
      <div class="bottoni"><a class="botao" href="negozio.html?prodotto=cartellone&citta=${l.comune.istat}">Prenota il cartellone</a><a class="botao sec" href="negozio.html?citta=${l.comune.istat}">🏪 Un negozio in città</a></div>
      ${this.cartaProva(l, 'cartellone')}
      <p class="nota">Ogni attività viene controllata prima di andare sulla mappa.</p>`);
  }

  // ---------- «Prova il tuo negozio»: prévia só neste navegador (não vai ao servidor, não conta visita) ----------
  // a loja de mentira ocupa o 1º lote livre da cidade (como a próxima loja aprovada); os lotes livres andam uma casa
  provaForm(l, prodotto = 'negozio', pre = {}) {
    if (!l) return;
    const c = prodotto === 'cartellone', tipo0 = pre.tipo ?? 'pizzeria', cor0 = pre.colore ?? COLORI_PROVA[0];
    this.abrir(`
      <div class="tag-luogo" data-luogo="${l.id}">📍 ${esc(l.nome)} · ${esc(l.regione.nome)}</div>
      <h2>👀 ${c ? 'Il tuo cartellone' : 'Il tuo negozio'} a ${esc(l.nome)}</h2>
      <div class="sub">Anteprima gratis · la vedi solo tu</div>
      <form class="prova-form">
        <label>Nome dell’attività<input name="nome" maxlength="40" autocomplete="organization" value="${esc(pre.nome ?? '')}" placeholder="es. Pizzeria Da Mario"></label>
        ${c ? `<label>Messaggio sul cartellone<input name="testo" maxlength="60" value="${esc(pre.testo ?? '')}" placeholder="es. La pizza più buona della città"></label>` : ''}
        <label>Che attività è?<select name="tipo">${TIPI.map(([k, e, n]) => `<option value="${k}"${k === tipo0 ? ' selected' : ''}>${e} ${esc(n)}</option>`).join('')}</select></label>
        <div class="prova-colori">${COLORI_PROVA.map(x => `<label style="background:${x}"><input type="radio" name="colore" value="${x}"${x === cor0 ? ' checked' : ''}></label>`).join('')}</div>
        <span class="errore" data-e="nome"></span>
        <div class="bottoni"><button type="submit">👀 Mostramelo sulla mappa</button></div>
      </form>
      <p class="nota">Non serve nessun dato personale: l’anteprima resta su questo telefono.</p>`);
    const f = this.conteudo.querySelector('.prova-form');
    f.onsubmit = e => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f)), nome = (d.nome ?? '').trim();
      if (nome.length < 2) { f.querySelector('[data-e=nome]').textContent = 'Scrivi il nome della tua attività.'; f.nome.focus(); return; }
      this.prova({ luogo: l, prodotto, nome, tipo: d.tipo, colore: d.colore, testo: (d.testo ?? '').trim() });
    };
    if (!pre.nome) setTimeout(() => f.nome.focus({ preventScroll: true }), 50);
  }
  prova(p) {
    const l = p.luogo;
    this.tiraProva(false);
    const c = p.prodotto === 'cartellone' ? 'cartellone' : 'negozio';
    const cm = {
      id: 'prova', prova: true, prodotto: c, nome: String(p.nome).slice(0, 40), tipo: tipoDi(p.tipo)[0],
      colore: /^#[0-9a-f]{6}$/i.test(p.colore ?? '') ? p.colore.toUpperCase() : COLORI_PROVA[0],
      testo: c === 'cartellone' ? String(p.testo || 'Ti aspettiamo!').slice(0, 60) : '', logo: '', luogo: l, li: l.id, lote: l.lotti,
    };
    l.lotti++;
    (l.commerci ??= []).push(cm);
    this._prova = cm;
    this.rifaCitta(l);
    const q = this.citta.posCommercio(cm);
    // de frente para a fachada e bem no alto da tela (no celular o painel cobre a metade de baixo)
    this.focar(q.x, q.z, c === 'cartellone' ? 0.34 : 0.27, (cm.rot ?? 0) + 0.45, 0.12);
    this.provaPainel(cm);
  }
  tiraProva(redesenha = true) {
    const cm = this._prova;
    if (!cm) return;
    const l = cm.luogo;
    l.commerci = l.commerci.filter(x => x !== cm);
    l.lotti--;
    this._prova = null;
    if (redesenha) this.rifaCitta(l);
    else { delete l._raio; this.citta.cache.delete(l.id); }
  }
  rifaCitta(l) {
    delete l._raio;
    this.citta.cache.delete(l.id);
    this.citta.atualizar(true);
    this.mappa.sujo = true;
  }
  linkProva(cm, pagina = '') {
    const q = new URLSearchParams({ citta: cm.luogo.comune.istat, prodotto: cm.prodotto, nome: cm.nome, tipo: cm.tipo, colore: cm.colore });
    if (cm.testo) q.set('testo', cm.testo);
    if (pagina) { q.set('da', 'prova'); return `negozio.html?${q}`; }
    q.set('prova', '1');
    return `${location.origin}${location.pathname}?${q}`;
  }
  async provaPainel(cm) {
    const l = cm.luogo, c = cm.prodotto === 'cartellone', D = this.D;
    this.abrir(`
      <div class="tag-luogo" data-luogo="${l.id}">📍 ${esc(l.nome)} · ${esc(l.regione.nome)}</div>
      <h2>👀 Anteprima: «${esc(cm.nome)}»</h2>
      <div class="sub">La vedi solo tu · non è ancora sulla mappa</div>
      <div class="carta meta"><b>Ecco ${c ? 'il tuo cartellone' : 'il tuo negozio'} a ${esc(l.nome)}!</b><small>${num(l.case)} ${l.case === 1 ? 'casa' : 'case'} di giocatori veri in città${l.sett ? ` · ${punti(l.sett)} fatti questa settimana` : ''}. Chi cerca la sua casa a ${esc(l.nome)} ti passa davanti e con un tocco ti scrive su WhatsApp.</small></div>
      <div class="linha"><span>Prezzo</span><span id="prova-prezzo">…</span></div>
      <div class="bottoni"><a class="botao" href="${esc(this.linkProva(cm, 'negozio'))}">✅ Lo voglio sulla mappa</a><button class="sec" data-prova="cambia">✏️ Cambia</button></div>
      ${this.cartaPasseggia(`luogo:${l.id}`, `Passa a piedi davanti ${c ? 'al tuo cartellone' : 'al tuo negozio'}, come i giocatori`)}
      <div class="bottoni"><button class="sec" data-prova="link">🔗 Copia il link dell’anteprima</button><button class="sec" data-prova="togli">✕ Togli</button></div>
      <p class="nota">È solo un’anteprima: il posto in città è tuo quando paghi (il lotto può cambiare). Ogni attività viene controllata prima di andare sulla mappa.</p>`);
    try {
      this._cfgNeg ??= fetch('data/negozio.json', { cache: 'no-store' }).then(r => r.json());
      const cfg = await this._cfgNeg, p = pianoDi(cfg, l.comune.pop), pr = p.prezzo[cm.prodotto];
      const usati = D.commerci.filter(x => x.li === l.id && x.prodotto === cm.prodotto).length, resta = (p.posti?.[cm.prodotto] ?? 1) - usati;
      const el = this.conteudo.querySelector('#prova-prezzo');
      if (el && this._prova === cm) el.innerHTML = resta <= 0 ? `posti esauriti a ${esc(l.nome)}: scegli una città vicina`
        : `${pr.pieno > pr.lancio ? `<s>${euro(pr.pieno)}</s> ` : ''}<b>${euro(pr.lancio)}</b> + IVA · ${cfg.durata_giorni} giorni · ${resta === 1 ? 'resta 1 posto' : `restano ${resta} posti`}`;
    } catch { const el = this.conteudo.querySelector('#prova-prezzo'); if (el) el.textContent = 'vedi nella pagina successiva'; }
  }
  provaAzione(t) {
    const a = t.dataset.prova, cm = this._prova;
    if (a.startsWith('form:')) { const [, li, prod] = a.split(':'); return this.provaForm(this.D.luoghi[+li], prod); }
    if (a.startsWith('linkneg:')) {   // link direto de uma loja de verdade (o lojista manda para os clientes)
      const neg = this.D.commerci.find(x => x.id === a.slice(8));
      if (!neg) return;
      const url = `${location.origin}${location.pathname}?negozio=${encodeURIComponent(neg.id)}&da=negozio`;
      if (navigator.share && matchMedia('(pointer: coarse)').matches) navigator.share({ title: neg.nome, text: `Trovaci su Italia Casa per Casa: «${neg.nome}» a ${neg.luogo.nome} 👀`, url }).catch(() => {});
      else navigator.clipboard?.writeText(url).then(() => { t.textContent = '✅ Link copiato!'; }, () => prompt('Copia il link:', url));
      return;
    }
    if (!cm) return;
    if (a === 'cambia') this.provaForm(cm.luogo, cm.prodotto, cm);
    else if (a === 'togli') { const l = cm.luogo; this.tiraProva(); this.luogo(l); }
    else if (a === 'link') {
      const url = this.linkProva(cm), ok = () => { t.textContent = '✅ Link copiato!'; };
      if (navigator.share && matchMedia('(pointer: coarse)').matches) navigator.share({ title: cm.nome, text: `Guarda «${cm.nome}» a ${cm.luogo.nome} su Italia Casa per Casa 👀`, url }).catch(() => {});
      else navigator.clipboard?.writeText(url).then(ok, () => prompt('Copia il link:', url));
    }
  }
  // ?prova=1&citta=ISTAT&nome=…&tipo=…&colore=…&prodotto=…&testo=… (link mandado em DM / botão do negozio.html)
  provaDaUrl(qs) {
    const c = this.D.comunePorIstat.get(qs.get('citta') ?? ''), prodotto = qs.get('prodotto') === 'cartellone' ? 'cartellone' : 'negozio';
    if (!c) return;
    if (!c.luogo) { this.comuneVuoto(c); return this.aviso(`${c.nome} non ha ancora case: scegli una città vicina`); }
    const nome = (qs.get('nome') ?? '').trim();
    if (nome.length < 2) return this.provaForm(c.luogo, prodotto);
    this.prova({ luogo: c.luogo, prodotto, nome, tipo: qs.get('tipo'), colore: qs.get('colore'), testo: qs.get('testo') });
  }

  commercio(cm) {
    if (!cm) return;
    if (cm.prova) return this.provaPainel(cm);
    const l = cm.luogo, [, emoji, tipo] = tipoDi(cm.tipo);
    const wa = linkWhatsapp(cm.whatsapp, `Ciao! Vi ho trovato su Italia Casa per Casa 🏠`);
    const ig = cm.instagram ? `https://instagram.com/${encodeURIComponent(cm.instagram)}` : null;
    this.abrir(`
      <div class="tag-luogo" data-luogo="${l.id}">📍 ${esc(l.nome)} · ${esc(l.regione.nome)}</div>
      <h2>${emoji} ${esc(cm.nome)}</h2>
      <div class="sub">${esc(tipo)}${cm.prodotto === 'cartellone' ? ' · cartellone' : ''}</div>
      ${cm.logo ? `<img class="logo-commercio" src="${esc(cm.logo)}" alt="">` : ''}
      ${cm.descrizione ? `<p class="intro">${esc(cm.descrizione)}</p>` : ''}
      <div class="bottoni">
        ${wa ? `<a class="botao" data-traccia="wa" href="${esc(wa)}" target="_blank" rel="noopener">💬 Scrivi su WhatsApp</a>` : ''}
        ${ig ? `<a class="botao sec" data-traccia="ig" href="${esc(ig)}" target="_blank" rel="noopener">📸 @${esc(cm.instagram)}</a>` : ''}
      </div>
      ${cm.giocatore && this.D.porConta.get(cm.giocatore) ? `<div class="carta fond" data-casa="${esc(cm.giocatore)}">🏅 <b>Mecenate: @${esc(cm.giocatore)}</b><small>la casa di chi ha messo questa attività sulla mappa</small></div>` : ''}
      ${this.cartaCuore(cm)}
      <div class="bottoni"><button class="sec" data-condividi="negozio:${esc(cm.id)}">📲 Storia «siamo sulla mappa»</button><button class="sec" data-prova="linkneg:${esc(cm.id)}">🔗 Link</button></div>
      <p class="nota">Attività sulla mappa di ${esc(l.nome)}. <a href="negozio.html?citta=${l.comune.istat}">Vuoi anche tu la tua?</a></p>`);
    contaNegozio(cm.id, 'apri');
    document.querySelectorAll('[data-traccia]').forEach(a => a.addEventListener('click', () => contaNegozio(cm.id, a.dataset.traccia), { once: true }));
  }

  // aba Vetrina: cartelloni em destaque no topo + todos os comércios, com filtros, busca e "vicino a me" (pela casa marcada como minha)
  negozi(filtro = 'tutti', busca = '') {
    const D = this.D, minha = this.minha && D.porConta.get(this.minha), base = minha && D.luoghi[minha.luogo];
    const cartellone = cm => cm.prodotto === 'cartellone';
    // o plano acompanha o tamanho da cidade: metropoli antes de città antes de borgo
    let lista = [...D.commerci].sort((a, b) => b.luogo.comune.pop - a.luogo.comune.pop);
    if (filtro === 'cartelloni') lista = lista.filter(cartellone);
    if (filtro === 'negozi') lista = lista.filter(cm => !cartellone(cm));
    if (filtro === 'vicino' && base) lista.sort((a, b) => Math.hypot(a.luogo.x - base.x, a.luogo.z - base.z) - Math.hypot(b.luogo.x - base.x, b.luogo.z - base.z));
    const n = norm(busca);
    if (n) lista = lista.filter(cm => norm(`${cm.nome} ${cm.luogo.nome} ${tipoDi(cm.tipo)[2]}`).includes(n));
    const evidenza = filtro === 'tutti' && !n ? lista.filter(cartellone) : [];
    // Natale: "Mercatino di Natale" no topo (lojas com patrocínio de Natal; a do Avvento de hoje primeiro)
    const oggiRoma = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Rome' }), avvId = D.natale?.avvento?.[oggiRoma];
    const mercatino = filtro === 'tutti' && !n && nataleAttivo() ? lista.filter(cm => cm.natale && !cartellone(cm)).sort((a, b) => (b.id === avvId) - (a.id === avvId)) : [];
    const resto = lista.filter(cm => !evidenza.includes(cm) && !mercatino.includes(cm));
    const mini = (cm, e) => `<span class="mini">${cm.logo ? `<img src="${esc(cm.logo)}" alt="" loading="lazy">` : e}</span>`;
    const carta = cm => {
      const [, e, t] = tipoDi(cm.tipo);
      return `<div class="ev" data-commercio="${esc(cm.id)}">${mini(cm, e)}<span class="quem"><b>${esc(cm.nome)}</b>${cm.testo ? `<i>${esc(cm.testo)}</i>` : ''}<small>${esc(t)} · 📍 ${esc(cm.luogo.nome)}</small></span><span class="visita">vedi</span></div>`;
    };
    const riga = cm => {
      const [, e, t] = tipoDi(cm.tipo);
      const km = filtro === 'vicino' && base ? ` · ${num(Math.round(Math.hypot(cm.luogo.x - base.x, cm.luogo.z - base.z)))} km` : '';
      return `<li data-commercio="${esc(cm.id)}">${mini(cm, e)}<span class="quem"><b>${esc(cm.nome)}</b><small>${cartellone(cm) ? '📣 cartellone · ' : ''}${esc(t)} · ${esc(cm.luogo.nome)}${km}</small></span><span class="visita">visita</span></li>`;
    };
    const filtri = [['tutti', 'tutti'], ['cartelloni', '📣 cartelloni'], ['negozi', '🏪 negozi'], ['vicino', 'vicino a me']];
    this.abrir(`
      <h2>🛍️ La vetrina della mappa</h2>
      <div class="sub">${num(D.commerci.length)} ${D.commerci.length === 1 ? 'attività vera' : 'attività vere'} sulla mappa</div>
      <div class="filtri">${filtri.map(([k, r]) => `<button data-filtro="${k}" class="${filtro === k ? 'on' : ''}">${r}</button>`).join('')}</div>
      ${filtro === 'vicino' && !base ? '<p class="nota">Per vedere i negozi vicini, cerca la tua casa e tocca «è la mia casa».</p>' : ''}
      <input class="cerca-negozi" type="search" placeholder="cerca negozio, città o tipo" value="${esc(busca)}">
      ${mercatino.length ? `<h3 class="tit-evidenza">🎄 Mercatino di Natale</h3><ol class="ranking negozi natale">${mercatino.map(cm => riga(cm).replace('<span class="visita">', cm.id === avvId ? '<span class="avv">🎁 oggi</span><span class="visita">' : '<span class="visita">')).join('')}</ol>` : ''}
      ${evidenza.length ? `<h3 class="tit-evidenza">📣 In evidenza</h3><div class="evidenza">${evidenza.map(carta).join('')}<a class="botao tratteggiato" href="negozio.html?prodotto=cartellone">＋ il tuo cartellone qui</a></div>` : ''}
      ${resto.length ? `${evidenza.length ? '<h3 class="tit-evidenza">🏪 Negozi</h3>' : ''}<ol class="ranking negozi">${resto.map(riga).join('')}</ol>` : evidenza.length ? '' : `<p class="nota">${D.commerci.length ? (filtro === 'cartelloni' && !n ? 'Ancora nessun cartellone: il primo si vede di più!' : 'Nessuna attività con questo nome.') : 'Ancora nessun negozio: il primo si vede di più!'}</p>`}
      <a class="botao tratteggiato" href="negozio.html">＋ metti la tua attività sulla mappa</a>
      <p class="nota">Pubblicità. I negozi sulla mappa sono simbolici: non indicano l’indirizzo reale di ogni attività.</p>`, 'negozi');
    this.conteudo.querySelectorAll('[data-filtro]').forEach(b => { b.onclick = () => this.negozi(b.dataset.filtro, this.conteudo.querySelector('.cerca-negozi').value); });
    const inp = this.conteudo.querySelector('.cerca-negozi');
    inp.oninput = () => {
      const v = inp.value, pos = inp.selectionStart;
      this.negozi(filtro, v);
      const novo = this.conteudo.querySelector('.cerca-negozi');
      novo.focus(); novo.setSelectionRange(pos, pos);
    };
  }

  // ---------- região ----------
  regione(r) {
    if (!r) return;
    const D = this.D, k = r.carica ?? {}, guerra = D.snap.cariche.guerra, pos = guerra.findIndex(g => g.cod === r.cod) + 1;
    const luoghi = D.luoghi.filter(l => l.regione === r).sort((a, b) => b.case - a.case);
    const ext = luoghi.length ? luoghi.reduce((m, l) => Math.max(m, Math.hypot(l.x - r.lx, l.z - r.lz)), 0) : 60;
    this.mappa.voar({ x: r.lx, z: r.lz, dist: Math.min(900, Math.max(140, ext * 3.2)), az: 0 });
    this.abrir(`
      <h2>🗺 ${esc(r.nome)}</h2>
      <div class="sub">${num(r.case)} case in ${num(r.luoghi)} di ${num(r.comuni)} comuni · n. ${pos} nella guerra delle regioni</div>
      <h3>Governo della regione</h3>
      <div class="linha"><span>${NOMI_CARICHE.presidente_regione}</span><span>${k.presidente ? `<a data-casa="${esc(k.presidente.conta)}">@${esc(k.presidente.conta)}</a> · ${num(k.presidente.pts)} pt` : '—'}</span></div>
      <div class="linha col"><span>Senatori/Senatrici (${(k.senatori ?? []).length}/${REGOLE.posti.senatoriPerRegione})</span><span class="chips-mini">${(k.senatori ?? []).map(x => `<a data-casa="${esc(x.conta)}">@${esc(x.conta)}</a>`).join('') || '—'}</span></div>
      <div class="linha col"><span>Deputati/e (${(k.deputati ?? []).length})</span><span class="chips-mini">${(k.deputati ?? []).map(x => `<a data-casa="${esc(x.conta)}">@${esc(x.conta)}</a>`).join('') || '—'}</span></div>
      <h3>Le città con più case</h3>
      <ol class="ranking citta">${luoghi.slice(0, 10).map((l, i) => `<li data-luogo="${l.id}"><span class="pos">${i + 1}</span><span class="quem"><b>${esc(l.nome)}</b><small>fondata da @${esc(l.fondatore)}</small></span><span class="pts">${num(l.case)}</span></li>`).join('')}</ol>`);
  }

  // ---------- Palazzo ----------
  palazzo() {
    const D = this.D, k = D.snap.cariche, p = k.presidente, pc = p && D.porConta.get(p.conta);
    const max = k.guerra[0]?.pts || 1;
    this.abrir(`
      <h2>🏛 Palazzo Chigi</h2>
      <div class="sub">Mandato ${D.snap.mandato.n} · chiude ${this.fimMandato()} (ora di Roma)</div>
      <div class="conto"><span id="conto">${this.contagem()}</span><small>alla fine del mandato</small></div>
      <h3>${NOMI_CARICHE.presidente}</h3>
      ${pc ? `<div class="carta pres"><b class="grande">@${esc(pc.conta)}</b><small>${esc(D.luoghi[pc.luogo].nome)}, ${esc(D.luoghi[pc.luogo].regione.nome)} · eletto/a domenica (mandato ${p.eletto_nel_mandato}) con ${num(p.pts_elezione)} punti · ${num(pc.sett)} punti questa settimana</small><button data-casa="${esc(pc.conta)}">vedi casa</button></div>` : '<div class="carta meta"><b>Ancora nessun Presidente</b><small>Il primo Presidente del Consiglio sarà eletto domenica alle 21 con i punti di questa settimana.</small></div>'}
      <div class="elezione">🏁 Prossima elezione: ${k.leader ? `in testa <a data-casa="${esc(k.leader.conta)}">@${esc(k.leader.conta)}</a> con ${punti(k.leader.pts)}` : 'nessuno ha ancora punti'} · chiude ${this.fimMandato()}</div>
      <h3>Guerra delle regioni <small>(punti del mandato)</small></h3>
      <div class="guerra">${k.guerra.map((g, i) => `<div class="riga" data-regione="${g.cod}"><span>${i + 1}. ${esc(D.regPorCod.get(g.cod).nome)}</span><b>${num(g.pts)}</b><i style="width:${(100 * g.pts / max).toFixed(1)}%"></i></div>`).join('')}</div>
      <h3>Presidenti di Regione</h3>
      <ol class="ranking">${D.regioni.map((r, i) => r.carica?.presidente ? `<li data-casa="${esc(r.carica.presidente.conta)}"><span class="pos">🏛</span><span class="quem"><b>@${esc(r.carica.presidente.conta)}</b><small>${esc(r.nome)}</small></span><span class="pts">${num(r.carica.presidente.pts)}</span></li>` : '').join('')}</ol>
      <a class="botao segui" href="https://www.instagram.com/italiacasapercasa/" target="_blank" rel="noopener">📲 Segui @${PERFIL} per sapere chi vince domenica</a>
      <p class="nota">Gioco apartitico: le cariche sono di gioco.</p>`, 'palazzo');
  }

  // classificação com abas: cidade, região ou Itália inteira
  classifica(ambito = 'italia', id = null) {
    const D = this.D, mia = this.minha && D.porConta.get(this.minha);
    const top = [...D.luoghi].sort((a, b) => b.case - a.case);
    let lista = D.ranking, titolo = 'Italia', n = D.casas.length;
    if (ambito === 'citta') {
      const l = D.luoghi[id ?? (mia ? mia.luogo : top[0].id)];
      id = l.id; titolo = l.nome; n = l.case;
      lista = l.casas.map(i => D.casas[i]).sort((a, b) => b.sett - a.sett || a.ts - b.ts);
    } else if (ambito === 'regione') {
      const r = D.regPorCod.get(id ?? (mia ? D.luoghi[mia.luogo].regione.cod : D.regioni[0].cod));
      id = r.cod; titolo = r.nome; n = r.case;
      lista = D.ranking.filter(c => D.luoghi[c.luogo].regione === r);
    }
    const agora = Date.now() / 1000, fuoco = lista.filter(c => c.fiamme > agora).length;
    const scelta = ambito === 'citta'
      ? `<select class="scegli" data-ambito="citta">${(mia ? [D.luoghi[mia.luogo]] : []).concat(top.slice(0, 300)).filter((l, i, a) => a.indexOf(l) === i).map(l => `<option value="${l.id}"${l.id === id ? ' selected' : ''}>${esc(l.nome)} (${num(l.case)})</option>`).join('')}</select>`
      : ambito === 'regione' ? `<select class="scegli" data-ambito="regione">${D.regioni.map(r => `<option value="${r.cod}"${r.cod === id ? ' selected' : ''}>${esc(r.nome)}</option>`).join('')}</select>` : '';
    const posMia = mia ? lista.indexOf(mia) : -1;
    this.abrir(`
      <h2>🏆 Classifica</h2>
      <div class="sub">Mandato ${D.snap.mandato.n} · chiude ${this.fimMandato()} (ora di Roma)</div>
      <div class="ambiti">${[['citta', 'Città', 'scegli'], ['regione', 'Regione', 'scegli'], ['italia', 'Italia', 'tutto il paese']].map(([k, t, s]) => `<button data-ambito-tab="${k}" class="${k === ambito ? 'on' : ''}"><b>${t}</b><small>${s}</small></button>`).join('')}</div>
      ${scelta}
      <div class="rk-testa"><b>${esc(titolo)}</b> <small>${num(n)} case</small>${fuoco ? `<span class="rk-fuoco" data-ir="fiamme">🔥 ${num(fuoco)} in fiamme ora</span>` : ''}</div>
      <div class="rk-col"><span>posizione · @ · carica</span><span>punti del mandato</span></div>
      <ol class="ranking">${lista.slice(0, 100).map((c, i) => this.linhaRank(c, i)).join('') || '<p class="nota">Ancora nessuno ha punti qui.</p>'}</ol>
      <p class="nota">Punti del mandato ${D.snap.mandato.n} (da domenica alle 21 a domenica alle 21, ora di Roma). Parità: vince la casa più antica.</p>
      <div class="rk-piede">${mia ? (posMia >= 0 ? `<span data-casa="${esc(mia.conta)}">Tu: <b>n. ${num(posMia + 1)}</b> qui · ${punti(mia.sett)}</span>` : `<span data-casa="${esc(mia.conta)}">La tua casa non è in questa classifica</span>`) : 'E tu? <a data-ir="cerca">Cerca la tua casa</a> e tocca «è la mia casa» per vederti qui'}</div>`, 'classifica');
    this.conteudo.querySelectorAll('[data-ambito-tab]').forEach(b => { b.onclick = () => this.classifica(b.dataset.ambitoTab); });
    const sel = this.conteudo.querySelector('.scegli');
    if (sel) sel.onchange = () => this.classifica(sel.dataset.ambito, sel.dataset.ambito === 'citta' ? +sel.value : sel.value);
    const cerca = this.conteudo.querySelector('[data-ir="cerca"]');
    if (cerca) cerca.onclick = e => { e.stopPropagation(); this.fechar(); $('#q').focus(); };
  }

  tabellone() {
    const D = this.D, k = D.snap.contatori, top = [...D.luoghi].sort((a, b) => b.case - a.case).slice(0, 50);
    const popTot = D.comuni.reduce((s, c) => s + c.pop, 0), popCasa = D.luoghi.reduce((s, l) => s + l.comune.pop, 0);
    const regioniCasa = D.regioni.filter(r => r.case > 0).length, agora = Date.now() / 1000;
    const pct = v => `${(100 * v).toLocaleString('it-IT', { maximumFractionDigits: 1 })}%`;
    const conSindaco = Object.keys(D.snap.cariche.sindaci ?? {}).length;
    this.abrir(`
      <h2>📊 Tabellone</h2>
      <div class="sub">La mappa adesso · ${esc(D.snap.versao)}</div>
      <div class="segna"><b>${num(k.case)}</b><small>case sulla mappa</small></div>
      <div class="tessere">
        <div><b>${num(D.luoghi.length)}</b><small>città</small></div>
        <div><b>${regioniCasa}/${D.regioni.length}</b><small>regioni</small></div>
        <div><b>${pct(D.luoghi.length / D.comuni.length)}</b><small>dei comuni</small></div>
        <div><b>${pct(popCasa / popTot)}</b><small>della gente*</small></div>
      </div>
      <div class="bottoni"><button data-condividi="tabellone">📤 Condividi il tabellone</button></div>
      <div class="linha"><span>Commenti letti</span><span>${num(k.commenti)}</span></div>
      <div class="linha"><span>Account che hanno commentato</span><span>${num(k.contas)}</span></div>
      <div class="linha"><span>Fondatori e fondatrici</span><span>${num(D.luoghi.length)}</span></div>
      <div class="linha"><span>Follower</span><span>${num(k.follower)}</span></div>
      <div class="linha"><span>Case in fiamme ora 🔥</span><span>${num(D.casas.filter(c => c.fiamme > agora).length)}</span></div>
      <div class="linha"><span>Comuni con sindaco/a</span><span>${num(conSindaco)} di ${num(D.comuni.length)}</span></div>
      <h3>🏙 Le città con più case</h3>
      <ol class="ranking citta">${top.map((l, i) => `<li data-luogo="${l.id}"><span class="pos">${i + 1}</span><span class="quem"><b>${esc(l.nome)}</b><small>${esc(l.regione.nome)}</small></span><span class="pts">${num(l.case)}</span></li>`).join('')}</ol>
      <h3>📰 Ultime dalla mappa</h3>
      <div class="notizie">${this.notizie()}</div>
      <p class="nota">* vive in un comune che ha già almeno una casa (popolazione ISTAT). Una casa per account: ripetere il commento non conta.</p>`, 'tabellone');
  }

  notizie() {
    const D = this.D, nomeCom = ist => esc(D.comunePorIstat.get(ist)?.nome ?? '?'), quem = c => `<a data-casa="${esc(c)}">@${esc(c)}</a>`;
    const fa = ts => { const m = Math.round((Date.parse(D.snap.dati_fino) - Date.parse(ts)) / 60000); return m < 60 ? `${Math.max(1, m)} min fa` : m < 1440 ? `${Math.round(m / 60)} h fa` : `${Math.round(m / 1440)} g fa`; };
    const txt = e => ({
      citta_fondata: () => `🏁 ${quem(e.fondatore)} ha fondato <b>${nomeCom(e.luogo)}</b>`,
      disputa: () => `⚔️ Fondazione contesa a <b>${nomeCom(e.luogo)}</b>: ${quem(e.fondatore)} ha battuto ${quem(e.secondo)} per ${e.differenza_s} secondi`,
      livello: () => `🏗️ La casa di ${quem(e.conta)} è diventata: <b>${esc(REGOLE.livelli[e.livello].nome)}</b>`,
      presidente_eletto: () => `🏛 ${quem(e.conta)} è stato/a eletto/a ${NOMI_CARICHE.presidente} con ${punti(e.pts)}`,
    }[e.tipo]?.() ?? '');
    return (D.snap.eventi ?? []).slice(0, 20).map(e => `<div class="notizia"><span>${txt(e)}</span><small>${fa(e.ts)}</small></div>`).join('') || '<p class="nota">Ancora nessuna notizia.</p>';
  }

  derby() {
    const D = this.D, dz = D.snap.derby;
    if (!dz) return;
    const [a, b] = [D.comunePorIstat.get(dz.a), D.comunePorIstat.get(dz.b)];
    const tot = dz.pts_a + dz.pts_b || 1, pa = Math.round(100 * dz.pts_a / tot);
    const top = c => (c.luogo?.casas ?? []).map(i => D.casas[i]).sort((x, y) => y.sett - x.sett).slice(0, 5);
    const lado = c => `<h3>Chi spinge ${esc(c.nome)}</h3><ol class="ranking">${top(c).map((x, i) => this.linhaRank(x, i)).join('')}</ol>`;
    this.abrir(`
      <h2>⚔️ Derby della settimana</h2>
      <div class="sub">Mandato ${D.snap.mandato.n} · chiude ${this.fimMandato()} (ora di Roma)</div>
      <div class="derby">
        <div data-luogo="${a.luogo?.id}"><b>${esc(a.nome)}</b><span>${num(dz.pts_a)}</span></div>
        <em>VS</em>
        <div data-luogo="${b.luogo?.id}"><b>${esc(b.nome)}</b><span>${num(dz.pts_b)}</span></div>
      </div>
      <div class="barra-derby"><i style="width:${pa}%"></i></div>
      <div class="carta meta"><b>Sei di ${esc(a.nome)} o di ${esc(b.nome)}?</b><small>Commenta nell’ultimo post di @${PERFIL}: ogni punto che fai questa settimana va alla tua città.</small></div>
      ${lado(a)}${lado(b)}`);
  }

  meta() {
    const D = this.D, alvo = this.metaCase(), n = D.casas.length, pct = Math.round(100 * n / alvo);
    const com = D.luoghi.length, ital = 58_900_000;
    this.abrir(`
      <h2>🎯 Prossimo traguardo</h2>
      <div class="sub">Tutti insieme: ogni commento con città e regione è una casa in più</div>
      <div class="conto"><span>${num(n)} / ${num(alvo)}</span><small>case sulla mappa</small></div>
      <div class="progresso grande"><i style="width:${pct}%"></i></div>
      <p class="intro">Mancano <b>${num(alvo - n)}</b> case. Tagga un amico che non ha ancora casa: quando entra guadagni <b>+${REGOLE.punti.recluta} punti</b>.</p>
      <div class="linha"><span>Città con almeno una casa</span><span><b>${num(com)}</b> di ${num(D.comuni.length)}</span></div>
      <div class="linha"><span>Una casa per ogni italiano</span><span>siamo allo <b>${(100 * n / ital).toLocaleString('it-IT', { maximumFractionDigits: 2 })} %</b> 😅</span></div>
      <div class="bottoni"><button data-ir="senzapadrone">🏚 Vedi le città senza padrone</button></div>`);
  }

  // ---------- imagens para a story ----------
  async mostrarImagem(titulo, nome, gerar, texto) {
    this.abrir(`<h2>📸 ${esc(titulo)}</h2><div class="sub">Preparo l’immagine…</div><div class="anteprima vuota"><div class="palla"></div></div>`);
    let blob;
    try {
      await new Promise(ok => requestAnimationFrame(() => setTimeout(ok, 30)));
      const canvas = await gerar();
      blob = await new Promise(ok => canvas.toBlob(ok, 'image/png'));
    } catch (e) {
      console.error(e);
      this.abrir(`<h2>📸 ${esc(titulo)}</h2><div class="sub">Ops, non sono riuscito a creare l’immagine. Riprova.</div>`);
      return;
    }
    const url = URL.createObjectURL(blob), file = new File([blob], nome, { type: 'image/png' });
    const podeCompartilhar = !!navigator.canShare?.({ files: [file] });
    this.abrir(`
      <h2>📸 ${esc(titulo)}</h2>
      <div class="sub">Condividila nella tua storia e tagga <b>@${PERFIL}</b></div>
      <img class="anteprima" src="${url}" alt="${esc(titulo)}">
      <div class="bottoni">
        ${podeCompartilhar ? '<button id="img-condividi">📤 Condividi</button>' : ''}
        <a class="botao ${podeCompartilhar ? 'sec' : ''}" href="${url}" download="${esc(nome)}">⬇️ Scarica</a>
      </div>
      <p class="nota">Nella storia, aggiungi il link alla mappa e tagga @${PERFIL}: ti diamo i punti al prossimo aggiornamento.</p>`);
    $('#img-condividi')?.addEventListener('click', () => navigator.share({ files: [file], text: texto }).catch(() => {}));
  }
  storiaCasa(c) {
    if (!c) return;
    this.mostrarImagem('La tua casa nella storia', `casa-${c.conta}.png`, () => immagineCasa(this.fot, this.citta, this.D, c), `La mia casa su Italia Casa per Casa! @${PERFIL}`);
  }
  attoFondazione(l) {
    if (!l) return;
    this.mostrarImagem(`Atto di fondazione di ${l.nome}`, `fondazione-${l.nome}.png`, () => immagineFondazione(this.fot, this.citta, this.D, l), `${l.nome} è stata fondata da @${l.fondatore} su Italia Casa per Casa! @${PERFIL}`);
  }

  senzaPadrone() {
    const D = this.D, vuoti = D.comuni.filter(c => !c.luogo).sort((a, b) => b.pop - a.pop);
    this.abrir(`
      <h2>🏚 Città senza padrone</h2>
      <div class="sub"><b>${num(vuoti.length)}</b> comuni su ${num(D.comuni.length)} non hanno ancora nemmeno una casa</div>
      <div class="carta meta"><b>La prima casa di una città è del fondatore, per sempre.</b><small>Commenta la città e la regione nell’ultimo post di @${PERFIL}. Conosci qualcuno di lì? Taggalo: +${REGOLE.punti.recluta} punti se entra.</small></div>
      <h3>Le città più grandi ancora vuote</h3>
      <ol class="ranking citta">${vuoti.slice(0, 40).map((c, i) => `<li data-comune="${c.istat}"><span class="pos">${i + 1}</span><span class="quem"><b>${esc(c.nome)}</b><small>${esc(D.regPorCod.get(c.reg).nome)}</small></span><span class="pts">${num(c.pop)} ab.</span></li>`).join('')}</ol>`, 'senzapadrone');
  }

  fiamme() {
    this.abrir(`
      <h2>🔥 In fiamme ora</h2>
      <div class="sub">Case con una storia che tagga @${PERFIL} nelle ultime ${REGOLE.fiamme_h} ore</div>
      <ol class="ranking">${this.emFiamme.slice(0, 100).map((c, i) => this.linhaRank(c, i, ` · fino alle ${ora(c.fiamme * 1000)}`)).join('')}</ol>
      <p class="nota">Carica la tua casa nella storia e tagga @${PERFIL}: +${REGOLE.punti.storia} punti e la tua casa in fiamme per ${REGOLE.fiamme_h} ore.</p>`);
  }

  // regra do dia "porta un amico" (speciali com recluta): faixa fixa sob a busca com contagem regressiva
  // (até o início e depois até o fim); some sozinha quando acaba
  bannerEvento() {
    const agora = Date.now(), el = $('#evento');
    const s = this.eventoAmico = (this.D.snap.speciali ?? []).find(x => x.recluta && agora < Date.parse(x.a)) ?? null;
    clearInterval(this.cdEvento);
    el.hidden = !s;
    if (!s) return;
    const da = Date.parse(s.da), a = Date.parse(s.a);
    el.innerHTML = `<b>${esc(s.titolo ?? s.nome)}</b><span class="cd"></span><small>+${s.tag_nuovo} per ogni amico senza casa che tagghi · +${s.recluta} a te e +${s.benvenuto} a lui quando prende casa</small>`;
    el.onclick = () => this.evento();
    const hms = ms => [3600e3, 60e3, 1e3].map((u, i) => String(Math.floor(ms / u) % (i ? 60 : 100)).padStart(2, '0')).join(':');
    const tick = () => {
      const t = Date.now();
      if (t >= a) { el.hidden = true; clearInterval(this.cdEvento); return; }
      el.querySelector('.cd').textContent = t < da ? `si parte tra ⏳ ${hms(da - t)}` : `finisce tra ⏳ ${hms(a - t)}`;
    };
    tick();
    this.cdEvento = setInterval(tick, 1000);
  }
  evento() {
    const s = this.eventoAmico;
    if (!s) return;
    const iniziato = Date.now() >= Date.parse(s.da), cl = s.classifica ?? [];
    const fine = ora(Date.parse(s.a)) === '00:00' ? 'a mezzanotte' : `alle ${ora(Date.parse(s.a))} di ${new Date(s.a).toLocaleDateString('it-IT', { weekday: 'long', timeZone: 'Europe/Rome' })}`;
    this.abrir(`
      <h2>${esc(s.titolo ?? s.nome)}</h2>
      <div class="sub">${iniziato ? '' : `dalle ${ora(Date.parse(s.da))} `}fino ${fine} (ora di Roma)</div>
      <div class="carta meta"><b>Tagga nei commenti un amico che non ha ancora la casa: +${s.tag_nuovo} punti.</b><small>Se commenta la sua città e prende la casa: <b>+${s.recluta}</b> a te e <b>+${s.benvenuto}</b> a lui. Vale solo il primo che lo tagga, fino a ${s.tag_giorno_max} amici a testa; chi ha già la casa non conta. I punti contano anche per le elezioni di domenica.</small></div>
      ${s.premio ? `<p class="intro">🏆 ${esc(s.premio)}</p>` : ''}
      <h3>🤝 Chi ha portato più amici oggi${s.entrati ? ` · ${num(s.entrati)} entrati` : ''}</h3>
      ${cl.length ? `<ol class="ranking">${cl.map((x, i) => `<li data-casa="${esc(x.conta)}"><span class="pos">${i + 1}</span><span class="quem"><b>@${esc(x.conta)}</b><small>${num(x.n)} ${x.n === 1 ? 'amico entrato' : 'amici entrati'}</small></span></li>`).join('')}</ol>` : `<p class="nota">${iniziato ? 'Ancora nessuno: il primo amico che entra ti mette in cima!' : 'La classifica parte alle ' + ora(Date.parse(s.da)) + '.'}</p>`}
      <p class="nota">La classifica si aggiorna con la mappa, ogni pochi minuti.</p>`);
  }

  comeFunziona() {
    const P = REGOLE.punti;
    this.abrir(`
      <h2>Come funziona?</h2>
      <div class="sub">commenta la tua città e la regione in un post di @${PERFIL}: appare la tua casa con il tuo @</div>
      <h3>1. La tua casa cresce</h3>
      <p class="intro">Con i tuoi punti la tua casa cresce sulla mappa: da casetta a grattacielo. Ogni punto conta per sempre: la tua casa non si rimpicciolisce mai.</p>
      <div class="scala lista">${REGOLE.livelli.map((n, i) => `<div class="gradino">${iconaLivello(i)}<small>${esc(n.nome)}</small><b>${num(n.min)}+</b></div>`).join('')}</div>
      <h3>2. Le cariche</h3>
      <p class="intro">Le cariche si vincono ogni settimana con i punti del mandato (da domenica alle 21 a domenica alle 21, ora di Roma). Chi fa più punti governa, dall’alto verso il basso, una carica a persona. Il Presidente del Consiglio e i sindaci si eleggono la domenica alle 21 e governano tutta la settimana; le altre cariche si vincono in diretta.</p>
      <ol class="ranking cariche">${REGOLE.cariche.map(k => `<li><span class="quem"><b>${NOMI_CARICHE[k]}</b><small>${DESCR_CARICHE[k]}</small></span></li>`).join('')}</ol>
      <h3>3. Come guadagnare punti</h3>
      ${this.speciale?.recluta ? `<p class="intro">🤝 <b>${esc(this.speciale.nome)}</b>, fino alle ${ora(Date.parse(this.speciale.a))}: ogni amico senza casa che tagghi per primo vale <b>+${this.speciale.tag_nuovo}</b> (fino a ${this.speciale.tag_giorno_max}); se prende casa, <b>+${this.speciale.recluta}</b> a te e <b>+${this.speciale.benvenuto}</b> a lui.</p>` : ''}
      ${this.speciale && !this.speciale.recluta ? `<p class="intro">🎃 <b>${esc(this.speciale.nome ?? 'Regola di oggi')}</b>, fino alle ${ora(Date.parse(this.speciale.a))}: commenta quanto vuoi, ma ogni amico taggato conta una volta sola (un nome ripetuto non vale). Ogni amico diverso che non ha ancora casa vale <b>+${this.speciale.tag_nuovo}</b>.${this.doppio ? ' E oggi i punti sono doppi!' : ''} Condividi il post nella tua storia.</p>` : ''}
      <div class="azioni">${COME_GUADAGNARE(P).map(([k, nome, txt]) => `<div class="azione"><i style="background:${FONTI.find(f => f[0] === k)[2]}"></i><div><b>${nome}</b><small>${txt}</small></div></div>`).join('')}</div>
      <h3>4. La storia</h3>
      <p class="intro">Carica la tua casa nella storia e tagga @${PERFIL}: +${P.storia} punti (1 volta al giorno) e la tua casa in fiamme per 24 ore. Sulla mappa cerca il tuo @ e tocca «Carica la tua casa nella storia»: ti diamo l’immagine pronta.</p>
      <div class="bottoni">${this.minha ? `<button data-casa="${esc(this.minha)}">vai alla mia casa</button>` : '<button data-ir="cerca">cerca la mia casa</button>'}</div>
      <a class="botao segui" href="https://www.instagram.com/italiacasapercasa/" target="_blank" rel="noopener">📲 Segui @${PERFIL} per non perderti elezioni e novità</a>
      <p class="nota">Il fondatore o la fondatrice di una città lo è per sempre; la carica si vince ogni settimana. Nessuno può comprare cariche: i punti di chi mette un’attività sulla mappa fanno crescere la casa, ma non contano per le elezioni. Gioco apartitico: le cariche sono di gioco. <a href="privacy.html" target="_blank" rel="noopener">Regole e privacy</a>.</p>`);
    const b = this.conteudo.querySelector('[data-ir="cerca"]');
    if (b) b.onclick = () => { this.fechar(); $('#q').focus(); };
  }

  video() {
    this.abrir(`
      <h2>Vuoi fare video così? 🎬</h2>
      <div class="sub">Mappe 3D, case che crescono, città che si riempiono: stiamo preparando uno strumento per creare video come i nostri.</div>
      <form id="lista-attesa" class="modulo">
        <label>La tua email<input type="email" name="email" required placeholder="nome@esempio.it"></label>
        <label>Il tuo Instagram (facoltativo)<input name="conta" placeholder="@il_tuo_account"></label>
        <button type="submit">Avvisami per primo</button>
      </form>
      <p class="nota">Usiamo la tua email solo per avvisarti. <a href="privacy.html#lista" target="_blank" rel="noopener">Privacy</a></p>`);
    $('#lista-attesa').onsubmit = async e => {
      e.preventDefault();
      const f = new FormData(e.target), b = e.target.querySelector('button');
      b.disabled = true;
      try {
        const r = await fetch('api/lista.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: f.get('email'), conta: f.get('conta'), origem: 'video' }) });
        const j = await r.json().catch(() => ({}));
        if (!j.ok) throw new Error(j.erro || 'Non siamo riusciti a salvare. Riprova.');
        gravar('lista_attesa', f.get('email'));
        this.abrir('<h2>Fatto! Ti avvisiamo per primo. 🎉</h2><div class="sub">Intanto, cerca la tua casa sulla mappa.</div>');
      } catch (err) {
        b.disabled = false;
        this.aviso(err.message);
      }
    };
  }

  condividir(o) {
    if (o.startsWith('negozio:')) {
      const cm = this.D.commerci.find(x => x.id === o.slice(8));
      if (!cm) return;
      const url = `${location.origin}${location.pathname}?negozio=${encodeURIComponent(cm.id)}&da=storia-negozio`;
      return this.mostrarImagem('Siamo sulla mappa!', `negozio-${cm.nome}.png`, () => immagineNegozio(this.fot, this.citta, this.D, cm, tipoDi(cm.tipo)[2]), `Siamo sulla mappa 3D di ${cm.luogo.nome}! 🏪 Trovaci su @${PERFIL}: ${url}`);
    }
    if (o.startsWith('luogo:')) {
      const l = this.D.luoghi[+o.split(':')[1]];
      return this.mostrarImagem(`Condividi ${l.nome}`, `citta-${l.nome}.png`, () => immagineCitta(this.fot, this.citta, this.D, l), `Guarda ${l.nome} su Italia Casa per Casa! @${PERFIL} ${location.origin}${location.pathname}?da=citta`);
    }
    const url = location.origin + location.pathname;
    const txt = o === 'tabellone' ? `Le città con più case di Italia Casa per Casa. E la tua? ${url}?da=tabellone#tabellone` : `Guarda ${this.D.luoghi[+o.split(':')[1]].nome} su Italia Casa per Casa: ${url}?da=citta`;
    if (navigator.share) navigator.share({ text: txt }).catch(() => {});
    else navigator.clipboard?.writeText(txt).then(() => this.aviso('Link copiato!'), () => this.aviso(txt));
  }
}
