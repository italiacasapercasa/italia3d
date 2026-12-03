// Conta do site + PASS (botão no topo à esquerda). 03/12/2026: os crediti saíram.
// O jogo é aberto: andar, personagem e roupas são grátis e sem conta (o boneco fica salvo no aparelho).
// O pass (pagamento único na Hotmart: 30/90 dias, data/crediti.json "pass") libera veículos, a casa por dentro e por fora,
// villa e castello. Só para pagar o pass é preciso entrar com e-mail + código (sem senha); o @ pode ir junto no pagamento.
// Servidor: api/conto.php (sessão por cookie httpOnly).
import { PERFIL } from './storie.js';
import { EditorPersonaggio } from './personaggio.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ler = k => { try { return localStorage.getItem(k); } catch { return null; } };
const gravar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sem storage */ } };
const euro = v => `${Number(v).toFixed(2).replace('.', ',')} €`;
const NOVITA = 'pass-v1';
const dataIt = iso => new Date(iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' });

export class Conto {
  constructor(D, ui) {
    this.D = D; this.ui = ui;
    this.p = null;              // perfil (null = fora)
    this.cfg = null;            // data/crediti.json (catálogo, móveis, roupas, pass)
    this.email = '';            // e-mail digitado (passo do código)
    this.passo = 'email';
    this.scelta = null;         // oferta do pass escolhida antes de entrar
    this.editor = new EditorPersonaggio(ui, this);
    this.bt = $('#mio-conto');
    this.bt.onclick = () => this.apri();
    this.bt.classList.toggle('novita', ler('conto_visto') !== NOVITA);
    this.desenharBotao();
    this.iniciar();
  }

  async iniciar() {
    const v = document.querySelector('meta[name="versione"]')?.content ?? '';
    fetch(`data/crediti.json?v=${v}`).then(r => r.json()).then(j => { this.cfg = j; }).catch(() => {});
    try { this.p = (await this.api('io')).profilo; } catch { this.p = null; }
    await this.depoisDeEntrar(location.hash === '#conto' || location.hash === '#pass');
  }

  async api(a, extra = {}) {
    let j = null;
    try {
      const r = await fetch('api/conto.php', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ a, ...extra }) });
      j = await r.json();
    } catch { throw new Error('Connessione assente. Riprova tra un attimo.'); }
    if (j?.uscito) { this.p = null; this.desenharBotao(); }
    if (!j?.ok) throw new Error(j?.erro || 'Qualcosa è andato storto. Riprova.');
    return j;
  }

  // ---------- personagem: grátis, sem conta (salvo no aparelho; com conta também no servidor) ----------
  get pg() {
    if (this.p?.pg) return this.p.pg;
    try { return JSON.parse(ler('pg') ?? 'null'); } catch { return null; }
  }
  async salvaPg(pg) {
    gravar('pg', JSON.stringify(pg));
    if (this.p) { try { this.p = (await this.api('personaggio', { pg })).profilo; } catch { /* fica no aparelho */ } }
  }
  // @ da casa de quem joga: a conta ligada, senão o @ que a pessoa procurou no mapa
  get miaConta() { return this.p?.conta ?? (this.D.porConta.has(this.ui.minha) ? this.ui.minha : null); }

  // ---------- pass ----------
  get offerte() { return this.cfg?.pass?.offerte ?? []; }
  get passAperto() { return !!this.cfg?.pass?.aperto && this.offerte.some(o => o.checkout); }
  passAttivo() { return !!this.p?.pass?.attivo; }
  giorniPass() { const f = this.p?.pass?.fino; return f ? Math.max(0, Math.ceil((new Date(f) - Date.now()) / 864e5)) : 0; }

  async depoisDeEntrar(abrir) {
    this.desenharBotao();
    if (this.p?.proprietario) { await this.ui.decori?.ricaricaProprieta(); if (abrir) this.apri(); return; }   // dono: sem @ automático nos jogos
    if (this.p?.conta && this.ui.missioni && !this.ui.missioni.conta && this.D.porConta.has(this.p.conta)) this.ui.missioni.conta = this.p.conta;
    if (abrir) this.apri();
  }

  desenharBotao() {
    const g = this.giorniPass();
    this.bt.innerHTML = this.passAttivo() ? `⭐ <b>${this.p.proprietario ? 'Pass' : `${g} ${g === 1 ? 'giorno' : 'giorni'}`}</b>` : '⭐ <b>Pass</b>';
    this.bt.setAttribute('aria-label', this.passAttivo() ? 'Il tuo pass' : 'Pass: casa e veicoli');
    this.bt.classList.toggle('dentro', this.passAttivo());
  }

  // ---------- telas ----------
  apri() {
    gravar('conto_visto', NOVITA); this.bt.classList.remove('novita');
    if (location.hash !== '#conto') history.replaceState(null, '', '#conto');
    const login = !this.p && this.scelta;   // escolheu uma oferta sem conta: entra para pagar
    this.ui.abrir(this.p ? this.htmlConta() : login ? this.htmlEntra() : this.htmlPass(), null);
    if (login) {
      const foco = $(this.passo === 'email' ? '#ct-email' : '#ct-cod');
      if (foco) setTimeout(() => foco.focus(), 50);
    }
    $('#ct-email')?.addEventListener('keydown', e => { if (e.key === 'Enter') this.azione({ dataset: { ct: 'codice' } }); });
    $('#ct-cod')?.addEventListener('input', e => { if (e.target.value.replace(/\D/g, '').length === 6) this.azione({ dataset: { ct: 'entra' } }); });
    $('#ct-conta')?.addEventListener('keydown', e => { if (e.key === 'Enter') this.azione({ dataset: { ct: 'collega' } }); });
    if (this.p && this.scelta) setTimeout(() => this.mostraPaga(), 80);
  }
  // abre na parte do pass (veículo, casa, villa… tocados sem pass); motivo = o que a pessoa queria
  apriPass(motivo = '', da = 'altro') {
    this._da = da; this._motivo = motivo; this.traccia('pass_apre', '', da);
    this.apri();
    setTimeout(() => $('#ct-pass')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
  }
  apriRicarica(msg = '', da = 'altro') { this.apriPass(msg, da); }   // nome antigo (chamadas velhas)

  vantaggi() {
    return `<div class="ct-vantaggi">
      <div>🆓 <b>Gratis per tutti:</b> passeggia, crea il tuo personaggio e cambia vestiti quando vuoi</div>
      <div>⭐ <b>Con il pass:</b></div>
      <div>🚲 Bici, 🛵 Vespa, 🚗 auto e 🏎️ sportiva: viaggi da una città all’altra</div>
      <div>🛋️ <b>La tua casa dentro:</b> 5 stanze e ${(this.cfg?.mobili ?? []).length || 70} mobili</div>
      <div>🎨 <b>La tua casa fuori:</b> d’oro, neon, colori della squadra</div>
      <div>🏡 Villa con piscina e 🏰 il castello della tua regione</div></div>`;
  }
  // os botões do pass (30/90 dias; Hotmart: mínimo 3,90 € sem IVA)
  htmlOfferte() {
    if (!this.passAperto) return `<div class="ct-prima">⭐ <b>Il pass arriva a breve!</b><small>Intanto passeggia e crea il tuo personaggio: è tutto gratis.</small></div>`;
    const bt = this.offerte.filter(o => o.checkout).map(o => `<button data-ct="offerta" data-off="${o.id}" class="${this.scelta === o.id ? 'scelto' : ''}">${o.etichetta ? `<i>${esc(o.etichetta)}</i>` : ''}<b>${o.giorni} giorni</b><span>${euro(o.prezzo)}</span><u>${euro(o.prezzo / o.giorni).replace(' €', '')} € al giorno</u></button>`).join('');
    return `<div class="ct-pacchi">${bt}</div>
      <div class="ct-fiducia">🔒 Pagamento sicuro con Hotmart · 💳 Carta, PayPal, Klarna, SEPA<br>⚡ Si attiva subito · 🧾 Ricevuta via email · 🔁 Nessun rinnovo automatico</div>
      <p class="ct-mini">Pagamento unico: finiti i giorni, la tua casa torna normale sulla mappa ma tutto quello che hai arredato resta salvato e torna quando rinnovi. Minorenne? Chiedi prima a un genitore. Il pass non dà punti, voti o cariche.</p>`;
  }
  htmlPass() {
    return `<h2>⭐ Pass · casa e veicoli</h2>
      <div class="sub">${this._motivo ? esc(this._motivo) : 'Il gioco è gratis. Il pass sblocca la tua casa e i veicoli.'}</div>
      ${this.vantaggi()}
      <div class="ms-card"><span class="ms-ic">🧍</span><div class="ms-tx"><b>Il tuo personaggio</b><small>Gratis, senza account</small></div><button data-ct="personaggio">${this.pg ? 'Modifica' : 'Crea'}</button></div>
      <h3 class="ct-h" id="ct-pass">⭐ Scegli il tuo pass</h3>
      ${this.htmlOfferte()}
      <p class="nota">Hai già il pass? <button class="ct-link" data-ct="login">Entra con la tua email</button> · <a href="termini.html" class="link">Regole del pass</a></p>`;
  }
  htmlEntra() {
    const o = this.offerte.find(x => x.id === this.scelta);
    const cosa = o ? `<div class="ct-prima">⭐ <b>Pass ${o.giorni} giorni · ${euro(o.prezzo)}</b><small>Entra con la tua email: è dove arriva la ricevuta e serve per arredare la tua casa.</small></div>` : '';
    if (this.passo === 'codice') return `<h2>📩 Controlla l’email</h2>
      <div class="sub">Abbiamo mandato un codice di 6 cifre a <b>${esc(this.email)}</b></div>
      <div class="ms-campo ct-cod"><input id="ct-cod" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123456" aria-label="Codice"></div>
      <div class="bottoni"><button data-ct="entra">✅ Entra</button><button class="sec" data-ct="indietro">✏️ Cambia email</button></div>
      <div class="ct-sicuro">⏳ Può arrivare dopo <b>1–2 minuti</b>. Guarda anche in <b>Spam</b> e <b>Promozioni</b>. Il codice vale 30 minuti: se ne arrivano due, funzionano tutti e due.</div>
      <p class="nota">Non arriva ancora? <button class="ct-link" data-ct="codice" id="ct-rimanda">Mandamelo di nuovo</button></p>`;
    return `<h2>👤 Entra con la tua email</h2>
      <div class="sub">Ti mandiamo un codice. Niente password da ricordare.</div>
      ${cosa}
      <div class="ms-campo"><input id="ct-email" type="email" autocomplete="email" inputmode="email" placeholder="la.tua@email.it" value="${esc(this.email)}" aria-label="Email"></div>
      <div class="bottoni"><button data-ct="codice">📩 Mandami il codice</button><button class="sec" data-ct="annulla">Indietro</button></div>
      <div class="ct-sicuro">🔒 <b>Accesso sicuro senza password:</b> nessuno può entrare senza il codice che arriva sulla tua email.</div>
      <p class="nota">Usiamo l’email solo per farti entrare e per le ricevute. <a href="privacy.html#account" class="link">Privacy</a> · <a href="termini.html" class="link">Regole del pass</a></p>`;
  }

  htmlConta() {
    const p = this.p, g = this.giorniPass();
    let stato;
    if (p.proprietario) stato = `<div class="ms-codice">🛠️ <b>Account del proprietario</b> (prova): pass sempre attivo, niente email.
        Villa, castello e casa con interni restano solo tuoi: non toccano la casa del giocatore.
        <br>Casa in prova: <b>${p.conta ? `@${esc(p.conta)}` : 'nessuna'}</b></div>`;
    else if (this.passAttivo()) stato = `<div class="ct-saldo"><b>⭐ ${g}</b><span>${g === 1 ? 'giorno' : 'giorni'} di pass · fino al ${dataIt(p.pass.fino)}</span></div>`;
    else stato = `<div class="ct-prima">⭐ <b>${p.pass?.fino ? `Il tuo pass è finito il ${dataIt(p.pass.fino)}` : 'Non hai ancora il pass'}</b><small>${p.pass?.fino ? 'La tua casa arredata è salvata: torna appena rinnovi.' : 'Sblocca la tua casa dentro e fuori e i veicoli.'}</small></div>`;
    let ig;
    if (p.proprietario) ig = `<div class="ms-chi"><label for="ct-conta">Prova con la casa di qualsiasi @ (il giocatore non perde niente)</label>
        <div class="ms-campo"><span>@</span><input id="ct-conta" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="nome_instagram" value=""></div>
        <div class="bottoni"><button data-ct="collega">Usa questa casa</button></div></div>`;
    else if (p.conta) ig = `<div class="ms-ok">📸 La tua casa: <b>@${esc(p.conta)}</b>${this.passAttivo() ? ' <button class="ct-link" data-ct="miacasa">🔑 Entra</button>' : ''}</div>`;
    else if (p.attesa) ig = `<div class="ms-codice">📸 Per collegare <b>@${esc(p.attesa.conta)}</b> commenta questo codice sotto un nostro post su Instagram:<br>
        <span class="cod">${esc(p.attesa.codice)}</span><br><small>Il robot legge i commenti a turni: di solito ci vuole <b>qualche ora</b>. Poi il tuo account si collega da solo.</small>
        <button data-ct="copia">📋 Copia il codice e apri Instagram</button></div>
        <div class="bottoni"><button class="sec" data-ct="io">🔄 Controlla</button><button class="sec" data-ct="scollega">✏️ Cambia @</button></div>`;
    else if (this.passAttivo()) ig = `<div class="ms-chi"><label for="ct-conta">📸 Collega il tuo Instagram per arredare la tua casa</label>
        <div class="ms-campo"><span>@</span><input id="ct-conta" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="il_tuo_nome" value="${esc(p.pass?.conta ?? this.ui.minha ?? '')}"></div>
        <div class="bottoni"><button data-ct="collega">Collega</button></div><small class="ct-mini">Serve una casa sulla mappa con quel nome.</small></div>`;
    else ig = '';
    const paga = `<div class="ct-paga" id="ct-paga" hidden><div class="ct-paga-tit"></div>
      ${p.conta || p.proprietario ? '' : `<div class="ms-chi"><label for="ct-pass-conta">🏠 La tua casa sulla mappa (il tuo @ Instagram)</label>
        <div class="ms-campo"><span>@</span><input id="ct-pass-conta" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="il_tuo_nome" value="${esc(p.attesa?.conta ?? p.pass?.conta ?? this.ui.minha ?? '')}"></div>
        <small class="ct-mini">Così la tua casa si sblocca appena paghi. Puoi lasciarlo vuoto e collegarlo dopo.</small></div>`}
      <label class="ct-subito"><input type="checkbox" id="ct-subito"> ⚡ Voglio il pass subito. So che, una volta attivato, perdo il diritto di recesso (in caso di rimborso il pass viene tolto).</label>
      <button data-ct="paga" class="ct-paga-btn"></button></div>`;
    return `<h2>⭐ Il tuo pass</h2><div class="sub">${esc(p.email)}</div>
      ${stato}${ig}
      <div class="ms-card"><span class="ms-ic">🧍</span><div class="ms-tx"><b>Il tuo personaggio</b><small>Vestiti e accessori: tutto gratis</small></div><button data-ct="personaggio">${this.pg ? 'Modifica' : 'Crea'}</button></div>
      ${p.proprietario ? '' : `<h3 class="ct-h" id="ct-pass">⭐ ${this.passAttivo() ? 'Aggiungi giorni' : 'Scegli il tuo pass'}</h3>
      ${this._motivo ? `<div class="ct-serve">${esc(this._motivo)}</div>` : ''}
      ${this.passAttivo() ? '' : this.vantaggi()}
      ${this.htmlOfferte()}${paga}`}
      <div class="bottoni"><button class="sec" data-ct="esci">Esci</button><button class="sec" data-ct="esci_tutti">🔒 Esci da tutti i dispositivi</button></div>
      <p class="nota"><a href="termini.html" class="link">Regole del pass</a></p>`;
  }
  // oferta escolhida (com conta): mostra o resumo, o @ e o quadradinho de consenso
  mostraPaga() {
    const o = this.offerte.find(x => x.id === this.scelta), box = $('#ct-paga');
    if (!o || !box) return;
    document.querySelectorAll('.ct-pacchi button').forEach(b => b.classList.toggle('scelto', b.dataset.off === o.id));
    box.querySelector('.ct-paga-tit').innerHTML = `⭐ <b>Pass ${o.giorni} giorni</b> · <b>${euro(o.prezzo)}</b>${this.passAttivo() ? `<small>si aggiunge ai tuoi ${this.giorniPass()} giorni</small>` : ''}`;
    box.querySelector('.ct-paga-btn').textContent = `🔒 Paga ${euro(o.prezzo)} con Hotmart`;
    box.classList.remove('avviso');
    box.hidden = false;
    setTimeout(() => box.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
  }

  // castelo da região da casa do @: { regione, chi } (chi = dono, se já for de outra pessoa)
  castelloMio() {
    const c = this.D.porConta.get(this.p?.conta); if (!c) return null;
    const r = this.D.luoghi[c.luogo].regione, x = this.ui.decori?.prop?.castelli?.[r.cod];
    return { regione: r.nome.split('/')[0], chi: x?.conta && x.conta !== this.p.conta ? x.conta : null };
  }
  // contador do funil (api/conto.php "traccia"): nunca atrapalha o jogo se falhar
  traccia(ev, pacco = '', da = '') {
    try { fetch('api/conto.php', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ a: 'traccia', ev, pacco, da }) }).catch(() => {}); } catch { /* sem rede */ }
  }
  // tudo o que era "compra" passa por aqui: sem pass → abre o pass; com pass → já é seu (villa/castello: escolhe). true = pode usar
  async compra(item, nome, _prezzo = 0, dopo = '') {
    if (!this.passAttivo()) { this.apriPass(`${nome[0].toUpperCase()}${nome.slice(1)}: incluso nel pass ⭐`, `p_${String(item).slice(0, 10)}`); return false; }
    if (item !== 'villa' && item !== 'castello') return true;
    if (!confirm(`Vuoi ${nome}?${dopo ? `\n${dopo}` : ''}\n\nÈ incluso nel tuo pass.`)) return false;
    try {
      this.p = (await this.api('compra', { item })).profilo;
      this.desenharBotao();
      this.ui.aviso(`🎉 ${nome}: è tuo!`);
      await this.ui.decori?.ricaricaProprieta();
      return true;
    } catch (e) { this.ui.aviso(e.message); return false; }
  }

  // ---------- ações (ui.js delega os cliques com data-ct) ----------
  async azione(t) {
    const a = t.dataset.ct;
    try {
      if (a === 'offerta') {
        this.scelta = t.dataset.off;
        this.traccia('pass_scelta', this.scelta, this._da ?? 'conto');
        if (!this.p) { this.passo = 'email'; this.apri(); return; }
        this.mostraPaga();
      } else if (a === 'login') { this.scelta = this.scelta ?? '-'; this.passo = 'email'; this.apri(); }
      else if (a === 'annulla') { this.scelta = null; this.passo = 'email'; this.apri(); }
      else if (a === 'codice') {
        const e = ($('#ct-email')?.value ?? this.email).trim();
        if (!e) return this.ui.aviso('Scrivi la tua email.');
        if (this.passo === 'codice' && this._attesa && Date.now() < this._attesa) return this.ui.aviso(`⏳ Aspetta ancora ${Math.ceil((this._attesa - Date.now()) / 1000)} secondi e guarda anche nello spam.`);
        this.email = e;
        const j = await this.api('codice', { email: e });
        this.passo = 'codice';
        this._attesa = Date.now() + 60000;
        this.apri();
        if (j.dev_codice) { $('#ct-cod').value = j.dev_codice; console.log('codice di prova', j.dev_codice); }
        else this.ui.aviso(j.gia ? '📩 Ti abbiamo appena mandato il codice: aspetta un minuto e guarda anche nello spam.' : '📩 Codice inviato! Guarda anche nello spam.');
        clearInterval(this._timer);
        this._timer = setInterval(() => {
          const b = $('#ct-rimanda'), s = Math.ceil((this._attesa - Date.now()) / 1000);
          if (!b) return clearInterval(this._timer);
          if (s > 0) { b.disabled = true; b.textContent = `Mandamelo di nuovo (${s})`; } else { b.disabled = false; b.textContent = 'Mandamelo di nuovo'; clearInterval(this._timer); }
        }, 1000);
      } else if (a === 'indietro') { this.passo = 'email'; this.apri(); }
      else if (a === 'entra') {
        const c = ($('#ct-cod')?.value ?? '').replace(/\D/g, '');
        if (c.length !== 6) return this.ui.aviso('Il codice ha 6 cifre.');
        if (this._entrando) return; this._entrando = true;
        try { const j = await this.api('entra', { email: this.email, codice: c }); this.p = j.profilo; this.passo = 'email'; } finally { this._entrando = false; }
        if (this.scelta === '-') this.scelta = null;
        // o personagem feito sem conta vai junto para a conta
        const local = (() => { try { return JSON.parse(ler('pg') ?? 'null'); } catch { return null; } })();
        if (!this.p.pg && local) this.salvaPg(local);
        this.ui.aviso(this.passAttivo() ? '⭐ Bentornato! Il tuo pass è attivo.' : 'Benvenuto! 🎉');
        await this.depoisDeEntrar(true);
      } else if (a === 'io') { this.p = (await this.api('io')).profilo; await this.depoisDeEntrar(true); if (!this.p?.conta) this.ui.aviso('Non ancora: il robot legge i commenti a turni, può volerci qualche ora.'); }
      else if (a === 'collega') {
        const c = ($('#ct-conta')?.value ?? '').trim().replace(/^@/, '').toLowerCase();
        if (!c) return this.ui.aviso('Scrivi il tuo nome Instagram.');
        this.p = (await this.api('collega', { conta: c })).profilo;
        await this.depoisDeEntrar(true);
      } else if (a === 'scollega') { this.p = (await this.api('scollega')).profilo; this.apri(); }
      else if (a === 'copia') {
        try { await navigator.clipboard.writeText(this.p.attesa.codice); this.ui.aviso('Codice copiato!'); } catch { this.ui.aviso(this.p.attesa.codice); }
        setTimeout(() => { location.href = `https://www.instagram.com/${PERFIL}/`; }, 900);
      } else if (a === 'personaggio') this.editor.apri();
      else if (a === 'accedi') this.apriPass();
      else if (a === 'prova' && this.p?.proprietario) {
        this.p = (await this.api('collega', { conta: t.dataset.v })).profilo;
        this.desenharBotao();
        await this.ui.decori?.ricaricaProprieta();
        const c = this.D.porConta.get(this.p.conta);
        if (c) this.ui.casa(c, false);
        this.ui.aviso(`🛠️ Ora provi la casa di @${this.p.conta}`);
      }
      else if (a === 'miacasa') { const c = this.D.porConta.get(this.p?.conta); if (c) this.ui.interni?.apri(c.conta); }
      else if (a === 'compra') {
        const id = t.dataset.item, x = (this.cfg?.catalogo ?? []).find(i => i.id === id);
        if (!x) return;
        const DOPO = { villa: 'La tua casa sulla mappa diventa una villa con piscina.', castello: 'La tua casa diventa il castello della tua regione. Solo 1 per regione!' };
        const nome = id === 'castello' && this.castelloMio() ? `il Castello della regione ${this.castelloMio().regione}` : x.nome;
        if (await this.compra(id, nome, 0, DOPO[id] ?? '')) {
          if (id === 'villa' || id === 'castello') { const c = this.D.porConta.get(this.p.conta); if (c) setTimeout(() => this.ui.casa(c), 600); }
        }
      }
      else if (a === 'paga') {
        // consenso all'esecuzione immediata (art. 59 Codice del Consumo): sem o quadradinho não abre o pagamento
        const o = this.scelta, da = this._da ?? 'conto', box = $('#ct-paga');
        if (!o) return;
        if (!$('#ct-subito')?.checked) {
          this.traccia('pass_senza', o, da);
          box?.classList.remove('avviso'); void box?.offsetWidth; box?.classList.add('avviso');
          return this.ui.aviso('☝️ Spunta la casella per avere il pass subito.');
        }
        const conta = ($('#ct-pass-conta')?.value ?? '').trim().replace(/^@/, '').toLowerCase();
        t.disabled = true;
        try { const j = await this.api('pass', { offerta: o, conta, da, subito: true }); location.href = j.url; } finally { t.disabled = false; }
      }
      else if (a === 'esci_tutti') {
        if (!confirm('Vuoi uscire dal tuo account su tutti i telefoni e computer? Per rientrare servirà un nuovo codice via email.')) return;
        await this.api('esci_tutti'); this.p = null; this.desenharBotao(); this.ui.fechar(); this.ui.aviso('🔒 Uscito da tutti i dispositivi.');
      } else if (a === 'esci') { await this.api('esci'); this.p = null; this.desenharBotao(); this.ui.fechar(); this.ui.aviso('Sei uscito dal tuo account.'); }
    } catch (e) { this.ui.aviso(e.message); }
  }
}
