// Motor de regras: eventos brutos do Instagram -> snapshot do site.
// Recalcula tudo do zero a cada execução (determinístico: mesmos eventos = mesmo mapa).
//
// eventi = {
//   inizio: ms,                                   // início do jogo (1º post)
//   posts:   [{ id, ts }],
//   commenti:[{ post, conta, ts, luogo: istat|null, tags: [conta], voto: conta|null, stato: 'valido'|'pendente'|'rifiutato' }],
//   storie:  [{ conta, ts }],                     // story que marcou o perfil
//   bloccati:[conta],                             // escondidos do mapa (lote fica reservado)
//   doppi:   [{ da: ms, a: ms, tipi: ['storia'] | ['tutto'] }],
//   speciali:[{ da: ms, a: ms, nome, extra?: false, tag_max?: n, tag_unico?: true, tag_nuovo?: 20 }],
//            // regra de um dia: extra:false = comentários extra não somam; tag_max = amigos por post;
//            // tag_unico = cada amigo conta uma vez só na janela (nome repetido, mesmo em outro post, não vale);
//            // tag_nuovo = pontos do amigo ainda sem casa (em vez de punti.tag)
//            // tag_primo = os tag_nuovo só para o 1º que marcou esse amigo no jogo; tag_giorno_max = quantos tag_nuovo por pessoa na janela
//            // recluta = pontos de quem indicou quando o amigo ganha casa na janela (em vez de punti.recluta); benvenuto = pontos do amigo novo
//   commerci:[{ id, istat, ts, fino: ms|null, prodotto, nome, tipo, colore, whatsapp, instagram, descrizione, testo, logo }],
//            // aprovados: na hora "ts" reservam o próximo lote da cidade (as casas seguintes pulam esse lote);
//            // depois de "fino" somem do mapa, mas o lote continua reservado (nenhuma casa muda de lugar)
//   decori:  [{ conta, ts: ms|null, scade: ms }],  // casas decoradas pagas (data/decori.json): +decoro até "scade"
//   missioni:[{ gioco, conta, giorno: 'AAAA-MM-DD', ts, ok, p }],
//            // partidas dos giochi do site já confirmadas (celular vinculado; 1 por conta, jogo e dia — aggiorna.mjs filtra):
//            // ok = +missione (até tetto_mandato por dia no mandato); p = pontos do ranking da semana
// }
import { REGOLE, livelloDi } from '../sito/js/regole.js';
import { giornoRoma, limitiMandati, mandatoDi } from '../sito/js/tempo.js';

const F = { casa: 0, commento: 1, extra: 2, tag: 3, recluta: 4, voto: 5, storia: 6, post: 7, mecenate: 8, decoro: 9, missione: 10, missione_top: 11 };
const NOMES_F = Object.keys(F);
const dia = 86400e3;
const ontem = d => new Date(Date.parse(`${d}T12:00:00Z`) - dia).toISOString().slice(0, 10);

export function calcolare({ eventi, comuni, regioni, agora, versao = 'snap', demo = false, follower = 0 }) {
  const R = REGOLE, P = R.punti;
  const comIdx = new Map(comuni.map((c, i) => [c[0], i]));
  const bloccati = new Set((eventi.bloccati ?? []).map(s => s.toLowerCase()));
  const doppi = eventi.doppi ?? [];
  const lim = limitiMandati(eventi.inizio, agora);
  const kc = mandatoDi(lim, agora);
  // os bônus de compra (mecenate, decoro) nunca dobram: é o valor prometido, aprovado em qualquer hora;
  // missioni também não (o teto do dia nas eleições é fixo)
  const fator = (f, ts) => (f !== F.mecenate && f !== F.decoro && f < F.missione && doppi.some(d => ts >= d.da && ts < d.a && (d.tipi.includes('tutto') || d.tipi.includes(NOMES_F[f]))) ? 2 : 1);
  const speciali = eventi.speciali ?? [];
  const specialeDi = ts => speciali.find(s => ts >= s.da && ts < s.a) ?? null;
  const reclute = new Map();   // regra do dia → Map(conta → amigos que entraram na janela), para o ranking do site
  // "Regalo sotto l'albero" (REGOLE.regali): amigo marcado → Set de quem deixou o presente (só visual, não mexe em pontos)
  const RG = R.regali, rgDa = RG ? Date.parse(RG.da) : Infinity, rgA = RG ? Date.parse(RG.a) : -Infinity, regali = new Map();
  // "Negozio del Cuore" (REGOLE.cuore): conta IG da loja → { tutti: Set(quem votou), sett: Map(mandato → Set), ts } (sem pontos)
  const CU = R.cuore, cuDa = CU ? Date.parse(CU.da) : Infinity, cuA = CU ? Date.parse(CU.a) : -Infinity, cuore = new Map();

  const contas = new Map(), luoghi = new Map(), postEst = new Map(), votos = new Set(), eventos = [];
  const cont = { commenti: 0, validi: 0, pendenti: 0, rifiutati: 0, storie: 0 };
  const conta = nome => {
    const k = nome.toLowerCase();
    let a = contas.get(k);
    if (!a) contas.set(k, a = { conta: k, casa: null, tot: 0, fonti: NOMES_F.map(() => 0), perM: [], giorni: new Set(), giorniStoria: new Set(), giorniPost: new Set(), fiamme: 0, taggatoDa: null, recrutado: false, bloc: bloccati.has(k) });
    return a;
  };
  // mandato=false: os pontos fazem a casa crescer mas não contam na semana (eleições), ex.: compra de negócio
  const add = (a, f, pts, ts, mandato = true) => {
    if (a.bloc) return;
    pts *= fator(f, ts);
    const antes = livelloDi(a.tot);
    a.tot += pts;
    a.fonti[f] += pts;
    const k = mandatoDi(lim, ts);
    if (mandato) a.perM[k] = (a.perM[k] ?? 0) + pts;
    const depois = livelloDi(a.tot);
    if (depois > antes && depois >= 10) eventos.push({ tipo: 'livello', conta: a.conta, livello: depois, ts });
  };
  const criarCasa = (a, ci, ts) => {
    let l = luoghi.get(ci);
    if (!l) {
      luoghi.set(ci, l = { ci, visiveis: [], lotti: 0, ts });
      if (!a.bloc) eventos.push({ tipo: 'citta_fondata', luogo: comuni[ci][0], fondatore: a.conta, ts });
    } else if (l.visiveis.length === 1 && !a.bloc && ts - l.visiveis[0].casa.ts < R.disputa_s * 1000) {
      eventos.push({ tipo: 'disputa', luogo: comuni[ci][0], fondatore: l.visiveis[0].conta, secondo: a.conta, differenza_s: Math.round((ts - l.visiveis[0].casa.ts) / 1000), ts });
    }
    a.casa = { ci, ts, lote: l.lotti++ };
    if (!a.bloc) l.visiveis.push(a);
    add(a, F.casa, P.casa, ts);
    if (a.taggatoDa && !a.recrutado) {
      a.recrutado = true;
      const quem = contas.get(a.taggatoDa), sp = specialeDi(ts);
      if (quem?.casa) {
        add(quem, F.recluta, sp?.recluta ?? P.recluta, ts);
        if (sp?.benvenuto) add(a, F.recluta, sp.benvenuto, ts);
        if (sp?.recluta && !quem.bloc && !a.bloc) { const m = reclute.get(sp) ?? reclute.set(sp, new Map()).get(sp); m.set(quem.conta, (m.get(quem.conta) ?? 0) + 1); }
      }
    }
  };

  // ---------- linha do tempo ----------
  const linha = [
    ...eventi.commenti.map(c => ({ t: 'c', ts: c.ts, c })),
    ...eventi.storie.map(s => ({ t: 's', ts: s.ts, s })),
    ...(eventi.commerci ?? []).map(n => ({ t: 'n', ts: n.ts, n })),
    ...(eventi.post ?? []).map(p => ({ t: 'p', ts: p.ts, p })),
  ].filter(e => e.ts <= agora).sort((a, b) => a.ts - b.ts);
  const commerci = [];

  for (const e of linha) {
    if (e.t === 'n') {
      const ci = comIdx.get(e.n.istat), l = ci == null ? null : luoghi.get(ci);
      if (l) commerci.push({ ...e.n, ci, lote: l.lotti++ });   // só cidades que já têm casas
    } else if (e.t === 'p') {
      // post no feed que marca o perfil: +post, 1 por dia (como a story, mas sem chamas)
      const a = contas.get(e.p.conta.toLowerCase());
      if (!a?.casa || a.bloc) continue;
      const d = giornoRoma(e.ts);
      if (!a.giorniPost.has(d)) { a.giorniPost.add(d); add(a, F.post, P.post, e.ts); }
      a.giorni.add(d);
    } else if (e.t === 'c') {
      const c = e.c;
      cont.commenti++;
      if (c.stato === 'pendente') { cont.pendenti++; continue; }
      if (c.stato !== 'valido') { cont.rifiutati++; continue; }
      cont.validi++;
      const a = conta(c.conta);
      if (!a.casa && c.luogo != null && comIdx.has(c.luogo)) criarCasa(a, comIdx.get(c.luogo), c.ts);
      if (!a.casa) continue;                       // ainda sem cidade: "casa riservata"
      const ch = `${c.post}|${a.conta}`;
      let s = postEst.get(ch);
      if (!s) postEst.set(ch, s = { n: 0, tags: new Set(), tagsSp: 0 });
      s.n++;
      const sp = specialeDi(c.ts);
      if (s.n === 1) add(a, F.commento, P.commento, c.ts);
      else if (R.extra_attivo && sp?.extra !== false && s.n - 1 <= R.limiti.extra) add(a, F.extra, P.extra, c.ts);
      for (const t0 of c.tags ?? []) {
        const t = t0.toLowerCase();
        if (t === a.conta) continue;
        if (c.ts >= rgDa && c.ts < rgA && !a.bloc) { const s2 = regali.get(t) ?? regali.set(t, new Set()).get(t); s2.delete(a.conta); s2.add(a.conta); }
        // o limite vale só para os +3 do tag: o amigo que entra depois conta como recruta mesmo além do 10º tag
        const alvo = conta(t);
        const semCasa = !alvo.casa;
        if (!alvo.casa && !alvo.taggatoDa) alvo.taggatoDa = a.conta;
        if (s.tags.has(t) || s.tags.size >= R.limiti.tag) continue;
        if (sp && s.tagsSp >= (sp.tag_max ?? R.limiti.tag)) continue;
        if (sp?.tag_unico && (a.tagsSp ??= new Set()).has(t)) continue;
        s.tags.add(t);
        if (sp) { s.tagsSp++; if (sp.tag_unico) a.tagsSp.add(t); }
        // amigo novo: só o 1º que o marcou no jogo (tag_primo) e até tag_giorno_max amigos por pessoa na janela
        const nuovo = sp?.tag_nuovo && semCasa && (!sp.tag_primo || alvo.taggatoDa === a.conta)
          && (a.nuoviSp?.get(sp) ?? 0) < (sp.tag_giorno_max ?? Infinity);
        if (nuovo) (a.nuoviSp ??= new Map()).set(sp, (a.nuoviSp.get(sp) ?? 0) + 1);
        add(a, F.tag, nuovo ? sp.tag_nuovo : P.tag, c.ts);
      }
      if (c.cuore && c.ts >= cuDa && c.ts < cuA && !a.bloc && c.cuore !== a.conta) {
        const v = cuore.get(c.cuore) ?? cuore.set(c.cuore, { tutti: new Set(), sett: new Map(), ts: c.ts }).get(c.cuore);
        v.tutti.add(a.conta);
        const k = mandatoDi(lim, c.ts);
        (v.sett.get(k) ?? v.sett.set(k, new Set()).get(k)).add(a.conta);
      }
      if (c.voto) {
        const v = c.voto.toLowerCase(), alvo = contas.get(v);
        if (v !== a.conta && alvo?.casa && !votos.has(ch)) { votos.add(ch); add(alvo, F.voto, P.voto, c.ts); }
      }
      a.giorni.add(giornoRoma(c.ts));
    } else {
      const a = contas.get(e.s.conta.toLowerCase());
      if (!a?.casa || a.bloc) continue;
      cont.storie++;
      const d = giornoRoma(e.ts);
      if (!a.giorniStoria.has(d)) { a.giorniStoria.add(d); add(a, F.storia, P.storia, e.ts); }
      a.fiamme = Math.max(a.fiamme, e.ts + R.fiamme_h * 3600e3);
      a.giorni.add(d);
    }
  }

  // ---------- mecenati: quem comprou um negócio ou outdoor (campo "giocatore" do pedido) ----------
  for (const n of eventi.commerci ?? []) {
    const a = n.giocatore && contas.get(n.giocatore.toLowerCase());
    if (!a?.casa || n.ts > agora) continue;
    add(a, F.mecenate, P.mecenate + (n.stile ? P.misura : 0), Math.max(n.ts, a.casa.ts), false);
  }

  // ---------- casas decoradas (data/decori.json): +decoro enquanto a decoração estiver ativa, uma vez por casa ----------
  // vence = os pontos saem e a casa volta ao tamanho de antes (incentivo para renovar); não contam nas eleições
  const decorate = new Set();
  for (const d of eventi.decori ?? []) {
    const a = d.conta && contas.get(d.conta.toLowerCase());
    if (!a?.casa || decorate.has(a.conta) || !(d.scade > agora) || (d.ts ?? 0) > agora) continue;
    decorate.add(a.conta);
    add(a, F.decoro, P.decoro, Math.max(d.ts ?? 0, a.casa.ts), false);
  }

  // ---------- missioni (giochi do site) ----------
  // acertou: +missione; no mandato só até tetto_mandato por dia (o resto só faz a casa crescer)
  // ranking da semana = soma dos "p" no mandato; fechou o mandato: top 3 ganham premi (só casa) e o 1º é o Campione
  const MS = R.missioni ?? { tetto_mandato: 0, premi: [], serie: [] };
  const rankMs = new Map();   // mandato -> Map(conta -> { p, n, ts })
  for (const g of [...(eventi.missioni ?? [])].sort((x, y) => x.ts - y.ts)) {
    const a = g.conta && contas.get(g.conta.toLowerCase());
    if (!a?.casa || a.bloc || g.ts > agora || g.ts < a.casa.ts) continue;
    (a.giorniMs ??= new Set()).add(g.giorno);
    const k = mandatoDi(lim, g.ts);
    const m = rankMs.get(k) ?? rankMs.set(k, new Map()).get(k);
    const r = m.get(a.conta) ?? { p: 0, n: 0, ts: 0 };
    r.p += g.p ?? 0; r.n++; r.ts = g.ts;
    m.set(a.conta, r);
    if (!g.ok) continue;
    const usado = (a.msDia ??= new Map()).get(g.giorno) ?? 0, dentro = Math.max(0, Math.min(P.missione, MS.tetto_mandato - usado));
    a.msDia.set(g.giorno, usado + P.missione);
    if (dentro) add(a, F.missione, dentro, g.ts, true);
    if (P.missione > dentro) add(a, F.missione, P.missione - dentro, g.ts, false);
  }
  const ordemMs = m => [...m].filter(([, r]) => r.p > 0).sort((x, y) => y[1].p - x[1].p || x[1].ts - y[1].ts);
  let campioneMs = null;
  for (let k = 1; k < kc; k++) {
    const top = ordemMs(rankMs.get(k) ?? new Map()).slice(0, MS.premi.length);
    top.forEach(([c, r], i) => add(contas.get(c), F.missione_top, MS.premi[i], lim[k], false));
    if (top[0]) {
      campioneMs = { conta: top[0][0], punti: top[0][1].p, mandato: k };
      eventos.push({ tipo: 'campione_giochi', conta: top[0][0], pts: top[0][1].p, ts: lim[k] });
    } else campioneMs = null;   // semana sem jogadores: ninguém fica com o título
  }

  // ---------- casas visíveis ----------
  const casas = [...contas.values()].filter(a => a.casa && !a.bloc);
  const sett = a => a.perM[kc] ?? 0;
  const regDe = a => comuni[a.casa.ci][3];
  const istatDe = a => comuni[a.casa.ci][0];
  const ordem = (k) => (x, y) => (y.perM[k] ?? 0) - (x.perM[k] ?? 0) || x.casa.ts - y.casa.ts;

  // ---------- eleições de domingo (presidente e sindaci) ----------
  let presidente = null, sindaci = {};
  for (let k = 1; k < kc; k++) {
    sindaci = {};   // cada eleição substitui os sindaci da semana anterior
    const fim = lim[k], eleg = casas.filter(a => a.casa.ts < fim && (a.perM[k] ?? 0) > 0).sort(ordem(k));
    if (eleg[0]) {
      presidente = { conta: eleg[0].conta, pts_elezione: eleg[0].perM[k], eletto_nel_mandato: k };
      eventos.push({ tipo: 'presidente_eletto', conta: eleg[0].conta, pts: eleg[0].perM[k], ts: fim });
    }
    const vistos = new Set();
    for (const a of eleg) {
      const ist = istatDe(a);
      if (vistos.has(ist) || a.conta === presidente?.conta) continue;
      vistos.add(ist);
      sindaci[ist] = { conta: a.conta, eletto_nel_mandato: k };
    }
  }

  // ---------- cargos ao vivo (um por pessoa, de cima para baixo) ----------
  const usados = new Set([presidente?.conta, ...Object.values(sindaci).map(s => s.conta)].filter(Boolean));
  const ativos = casas.filter(a => sett(a) > 0).sort(ordem(kc));
  const livres = filtro => ativos.filter(a => !usados.has(a.conta) && filtro(a));
  const marcar = a => { usados.add(a.conta); return { conta: a.conta, pts: sett(a) }; };
  const cariche = { presidente: null, leader: null, regioni: {}, sindaci: {}, consiglieri: {} };
  if (presidente) { const p = contas.get(presidente.conta); cariche.presidente = { ...presidente, pts: sett(p) }; }
  if (ativos[0]) cariche.leader = { conta: ativos[0].conta, pts: sett(ativos[0]) };
  for (const r of regioni) cariche.regioni[r.cod] = { senatori: [], presidente: null, deputati: [] };
  for (const r of regioni) cariche.regioni[r.cod].senatori = livres(a => regDe(a) === r.cod).slice(0, R.posti.senatoriPerRegione).map(marcar);
  for (const r of regioni) { const a = livres(x => regDe(x) === r.cod)[0]; cariche.regioni[r.cod].presidente = a ? marcar(a) : null; }
  const popTot = regioni.reduce((s, r) => s + r.pop, 0);
  for (const r of regioni) {
    const vagas = Math.max(R.posti.deputatiMinimo, Math.round(R.posti.deputati * r.pop / popTot));
    cariche.regioni[r.cod].deputati = livres(a => regDe(a) === r.cod).slice(0, vagas).map(marcar);
  }
  for (const [ist, s] of Object.entries(sindaci)) cariche.sindaci[ist] = { ...s, pts: sett(contas.get(s.conta)) };
  const porComune = new Map();
  for (const a of livres(() => true)) { const ist = istatDe(a); if (!porComune.has(ist)) porComune.set(ist, []); porComune.get(ist).push(a); }
  for (const [ist, lista] of porComune) cariche.consiglieri[ist] = lista.slice(0, R.posti.consiglieri).map(marcar);

  // guerra delle regioni
  const ptsReg = new Map(regioni.map(r => [r.cod, 0]));
  for (const a of casas) ptsReg.set(regDe(a), ptsReg.get(regDe(a)) + sett(a));
  cariche.guerra = [...ptsReg].map(([cod, pts]) => ({ cod, pts })).sort((a, b) => b.pts - a.pts);

  // ---------- luoghi e casas na saída ----------
  const lugares = [...luoghi.values()].filter(l => l.visiveis.length).sort((a, b) => a.ts - b.ts);
  const liDe = new Map(lugares.map((l, i) => [l.ci, i]));
  const hoje = giornoRoma(agora);
  const serie = a => {
    let d = a.giorni.has(hoje) ? hoje : ontem(hoje), n = 0;
    while (a.giorni.has(d)) { n++; d = ontem(d); }
    return n;
  };
  // série dos giochi: dias seguidos com partida (hoje ainda não jogou = conta até ontem)
  const serieMs = {};
  for (const a of casas) {
    if (!a.giorniMs) continue;
    let d = a.giorniMs.has(hoje) ? hoje : ontem(hoje), n = 0;
    while (a.giorniMs.has(d)) { n++; d = ontem(d); }
    if (n) serieMs[a.conta] = n;
  }
  const missioni = {
    classifica: ordemMs(rankMs.get(kc) ?? new Map()).slice(0, 20).map(([conta, r]) => ({ conta, p: r.p, n: r.n })),
    giocatori: (rankMs.get(kc) ?? new Map()).size,
    campione: campioneMs && contas.get(campioneMs.conta)?.casa && !contas.get(campioneMs.conta).bloc ? campioneMs : null,
    serie: serieMs,
  };
  const saidaCasas = casas.sort((a, b) => a.casa.ts - b.casa.ts).map(a => [
    a.conta, liDe.get(a.casa.ci), a.casa.lote, Math.round(a.casa.ts / 1000), a.tot, sett(a),
    a.fiamme > agora ? Math.round(a.fiamme / 1000) : 0, a.fonti, serie(a),
  ]);

  // ---------- Negozio del Cuore ----------
  // votos só de quem ainda está visível; loja = comércio com essa conta no campo instagram
  const igNorm = s => String(s ?? '').toLowerCase().trim().replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/^@/, '').split(/[/?#\s]/)[0].replace(/\.$/, '');
  const visivel = q => { const x = contas.get(q); return x?.casa && !x.bloc; };
  const igDe = new Map();   // conta IG → comércio (o mais recente)
  for (const n of commerci) if (igNorm(n.instagram)) igDe.set(igNorm(n.instagram), n);
  const noMapa = n => liDe.has(n.ci) && !(n.fino && n.fino <= agora);
  const contaVoti = s => [...(s ?? [])].filter(visivel).length;
  let cuoreOut = null, cuoreLeads = [];
  if (CU && agora >= cuDa) {
    const rank = f => [...cuore].map(([h, v]) => [igDe.get(h), f(v)]).filter(([n, x]) => n && noMapa(n) && x > 0)
      .sort((x, y) => y[1] - x[1] || x[0].lote - y[0].lote).slice(0, CU.top).map(([n, x]) => [n.id, x]);
    const vincitori = [];
    for (let k = mandatoDi(lim, cuDa); k < kc; k++) {
      const top = [...cuore].map(([h, v]) => [igDe.get(h), contaVoti(v.sett.get(k))]).filter(([n, x]) => n && x > 0).sort((x, y) => y[1] - x[1])[0];
      if (top) { vincitori.push({ mandato: k, id: top[0].id, nome: top[0].nome, voti: top[1] }); eventos.push({ tipo: 'cuore_vincitore', id: top[0].id, nome: top[0].nome, voti: top[1], ts: lim[k] }); }
    }
    const fora = [...cuore].filter(([h]) => !igDe.has(h));
    cuoreOut = {
      da: CU.da, a: CU.a,
      settimana: rank(v => contaVoti(v.sett.get(kc))),
      totale: rank(v => contaVoti(v.tutti)),
      voti: [...cuore.values()].reduce((s, v) => s + contaVoti(v.tutti), 0),
      candidati: fora.filter(([, v]) => contaVoti(v.tutti) > 0).length,   // lojas indicadas que ainda não estão no mapa
      vincitori,
    };
    // contatos para os vendedores: NUNCA no snapshot (público); gerarSnapshot grava à parte
    cuoreLeads = fora.map(([h, v]) => {
      const quem = [...v.tutti].filter(visivel), cid = new Map();
      for (const q of quem) { const ist = istatDe(contas.get(q)); cid.set(ist, (cid.get(ist) ?? 0) + 1); }
      return { ig: h, voti: quem.length, settimana: contaVoti(v.sett.get(kc)), citta: [...cid].sort((x, y) => y[1] - x[1]).slice(0, 3), chi: quem.slice(0, 5), primo: new Date(v.ts).toISOString() };
    }).filter(l => l.voti > 0).sort((x, y) => y.voti - x.voti);
  }

  // derby: primeiro par do rodízio com casas nas duas cidades
  let derby = null;
  for (let i = 0; i < R.derby.length && !derby; i++) {
    const [a, b] = R.derby[(kc - 1 + i) % R.derby.length];
    const la = lugares.find(l => comuni[l.ci][0] === a), lb = lugares.find(l => comuni[l.ci][0] === b);
    if (la && lb) derby = { a, b, pts_a: la.visiveis.reduce((s, x) => s + sett(x), 0), pts_b: lb.visiveis.reduce((s, x) => s + sett(x), 0) };
  }

  const snap = {
    formato: 'italia-casa-per-casa/snapshot@1',
    versao, demo, regola: R.versao,
    gerado_em: new Date().toISOString(),
    dati_fino: new Date(agora).toISOString(),
    mandato: { n: kc, inizio: new Date(lim[kc - 1]).toISOString(), fine: new Date(lim[kc]).toISOString() },
    contatori: {
      commenti: cont.commenti, commenti_validi: cont.validi, commenti_pendenti: cont.pendenti, commenti_rifiutati: cont.rifiutati,
      contas: contas.size, case: casas.length, case_nascoste: [...contas.values()].filter(a => a.casa && a.bloc).length,
      luoghi: lugares.length, regioni: regioni.length, comuni: comuni.length, storie: cont.storie, follower,
    },
    doppi: doppi.filter(d => d.a > agora - dia && d.da < agora + dia).map(d => ({ da: new Date(d.da).toISOString(), a: new Date(d.a).toISOString(), tipi: d.tipi })),
    speciali: speciali.filter(s => s.a > agora - dia && s.da < agora + dia).map(s => {
      const m = reclute.get(s), classifica = m ? [...m].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).slice(0, 10).map(([conta, n]) => ({ conta, n })) : [];
      return { ...s, da: new Date(s.da).toISOString(), a: new Date(s.a).toISOString(), ...(s.recluta ? { classifica, entrati: m ? [...m.values()].reduce((x, y) => x + y, 0) : 0 } : {}) };
    }),
    luoghi: lugares.map(l => [l.ci, l.visiveis.length, l.visiveis[0].conta, Math.round(l.visiveis[0].casa.ts / 1000), l.lotti]),
    // [conta, luogo, lote, ts, punti_totali, punti_settimana, fiamme_fino, [fonti], serie_giorni]
    case: saidaCasas,
    commerci: commerci.filter(n => liDe.has(n.ci) && !(n.fino && n.fino <= agora)).map(n => ({
      li: liDe.get(n.ci), lote: n.lote, id: n.id, prodotto: n.prodotto ?? 'negozio', nome: n.nome, tipo: n.tipo ?? 'altro', colore: n.colore ?? '#E0473C',
      whatsapp: n.whatsapp ?? '', instagram: n.instagram ?? '', descrizione: n.descrizione ?? '', testo: n.testo ?? '', logo: n.logo ?? '',
      ...(n.giocatore ? { giocatore: n.giocatore.toLowerCase() } : {}),
      ...(n.stile ? { stile: n.stile } : {}),   // loja "su misura" (editor)
    })),
    cariche,
    derby,
    // { conta: [quantos, [últimos que deixaram presente]] } só de casas visíveis
    regali: Object.fromEntries([...regali].filter(([k]) => { const x = contas.get(k); return x?.casa && !x.bloc; })
      .map(([k, s]) => { const quem = [...s].filter(q => !contas.get(q)?.bloc); return [k, [quem.length, quem.slice(-RG.max).reverse()]]; }).filter(([, v]) => v[0] > 0)),
    missioni,
    ...(cuoreOut ? { cuore: cuoreOut } : {}),
    eventi: eventos.filter(e => e.ts <= agora).sort((a, b) => b.ts - a.ts).slice(0, 40).map(e => ({ ...e, ts: new Date(e.ts).toISOString() })),
  };
  // não enumerável: fica fora do JSON público e do hash da versão
  Object.defineProperty(snap, 'cuoreLeads', { value: cuoreLeads, enumerable: false });
  return snap;
}
