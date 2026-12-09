// Ponto de entrada: carrega dados, monta mapa, cidades, rótulos e interface.
import { carregar } from './dati.js';
import { Mappa } from './mappa.js';
import { Citta } from './citta.js';
import { AlberiItalia } from './alberi.js';
import { criarPunti, criarPuntiCase } from './punti.js';
import { Etichette } from './etichette.js';
import { UI } from './ui.js';
import { Festa } from './festa.js';
import { Onomastico, onomasticoAttivo } from './onomastico.js';
import { Decori } from './decori.js';
import { Missioni } from './missioni.js';
import { Conto } from './conto.js';
import { Passeggio } from './passeggio.js';
import { Interni } from './interni.js';
import { intro } from './intro.js';
import { osservaNegozi } from './statnegozi.js';
import { Passanti } from './passanti.js';

const VERSAO = document.querySelector('meta[name="versione"]')?.content ?? 'dev';
const DEMO = new URLSearchParams(location.search).has('demo');   // ?demo=1: mapa de demonstração

// recarrega sozinho quando sai um snapshot novo
async function checarVersao(atual) {
  try {
    const t = (await (await fetch(`data/versao.txt?t=${Date.now()}`, { cache: 'no-store' })).text()).trim();
    if (t && t !== atual && !sessionStorage.getItem(`v_${t}`)) { sessionStorage.setItem(`v_${t}`, '1'); location.reload(); }
  } catch { /* offline */ }
}

window.__fase = 'modulo';   // o script rodou (import map ok); o index.html relata a fase se travar

async function iniciar() {
  const D = await carregar(VERSAO, DEMO);
  window.__fase = 'dati';
  const mappa = new Mappa(document.getElementById('mappa'), D.geo, D.rilievo, D.imagem);
  window.__fase = 'mappa';
  const citta = new Citta(mappa, D);
  new AlberiItalia(mappa, D);   // Natal: árvores gigantes das cidades que mais comentaram na semana
  new Passanti(D, mappa, citta);   // gente andando nas calçadas da cidade vista de perto (na frente das lojas)
  if (!DEMO) osservaNegozi(mappa, D);   // contagem anônima por loja (retorno para o lojista)
  criarPuntiCase(mappa, D);
  mappa.punti = criarPunti(mappa, D);
  let ui = null;
  const abrirRotulo = k => {
    const [tipo, id] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)];
    if (tipo === 'c') ui.casa(D.porConta.get(id));
    else if (tipo === 'l' || tipo === 'f') ui.luogo(D.luoghi[+id]);
    else if (tipo === 'r') ui.regione(D.regPorCod.get(id));
    else if (k === 'pres') ui.palazzo();
  };
  const et = new Etichette(document.getElementById('etichette'), mappa, citta, D, abrirRotulo);
  const festa = new Festa(mappa, D);
  if (onomasticoAttivo()) new Onomastico(mappa, D, citta);
  const decori = new Decori(D, mappa, citta, festa);
  et.decori = decori;
  ui = new UI(D, mappa, citta, et, festa, decori);
  decori.ui = ui;
  decori.iniciar();
  ui.missioni = new Missioni(D, ui);
  if (location.hash === '#giochi') ui.missioni.home();   // link da bio / do "Sfida un amico"
  if (!DEMO) ui.conto = new Conto(D, ui);                // conta + pass (abre sozinha com #conto)
  if (!DEMO) ui.passeggio = new Passeggio(D, mappa, citta, ui);   // andar a pé pela cidade (grátis com conta)
  if (!DEMO) ui.interni = new Interni(D, ui);                     // casa con interni (loja de créditos)
  else document.getElementById('mio-conto').hidden = true;
  mappa.aoClique = (x, y) => {
    const rotulo = et.emPonto(x, y);   // toque em cima de um rótulo (@, cidade, região, presidente)
    if (rotulo) return abrirRotulo(rotulo);
    if (mappa.dist < 32) {
      const alvo = citta.escolher(mappa.raio(x, y));
      if (alvo?.tipo === 'casa') return ui.casa(alvo.casa, false);
      if (alvo?.tipo === 'luogo') return ui.luogo(alvo.luogo, false);
      if (alvo?.tipo === 'lotto') return ui.lotto(alvo);
      if (alvo?.tipo === 'pubblicita') return ui.pubblicita(alvo.luogo);
      if (alvo?.tipo === 'sponsor') return ui.sponsor(alvo.luogo);
      if (alvo?.tipo === 'commercio') return ui.commercio(alvo.commercio);
    } else {
      // clique perto de uma bolinha: abre a cidade
      let melhor = null, md = 18;
      for (const l of D.luoghi) {
        const p = mappa.projetar(l.x, mappa.altura(l.x, l.z), l.z);
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < md) { md = d; melhor = l; }
      }
      if (melhor) ui.luogo(melhor);
    }
  };
  // parâmetros de URL (testes e modo gravação): ?cam=x,z,dist,az  ?casa=conta  ?luogo=Nome
  const qs = new URLSearchParams(location.search);
  if (qs.get('cam')) { const [x, z, d, az] = qs.get('cam').split(',').map(Number); Object.assign(mappa.alvo, { x, z }); mappa.dist = d; mappa.az = az || 0; mappa.tocou = true; }
  mappa.atualizarCamera();
  if (qs.get('casa')) ui.casa(D.porConta.get(qs.get('casa')));
  if (qs.get('luogo')) { const c = D.comuni.find(c => c.nome === qs.get('luogo')); if (c) ui.comuneVuoto(c); }
  if (qs.get('storia')) ui.storiaCasa(D.porConta.get(qs.get('storia')));
  if (qs.get('prova') && !DEMO) ui.provaDaUrl(qs);
  if (qs.get('negozio')) {   // link da loja (botão 🔗 / story do lojista): voa até a fachada e abre o cartão
    const cm = D.commerci.find(x => x.id === qs.get('negozio'));
    if (cm) { const p = citta.posCommercio(cm); ui.focar(p.x, p.z, cm.prodotto === 'cartellone' ? 0.34 : 0.27, (cm.rot ?? 0) + 0.45, 0.12); ui.commercio(cm); }
  }   // «Prova il tuo negozio»: loja de mentira só neste navegador
  window.__italia = { D, mappa, citta, ui, festa, decori };
  if (qs.has('debug')) {
    const v = document.getElementById('versione');
    setInterval(() => { const i = mappa.renderer.info.render; v.textContent = `dist ${mappa.dist.toFixed(2)} · ${i.calls} draw · ${(i.triangles / 1000).toFixed(0)}k tri · ${citta.perto.length} città`; }, 500);
  }
  window.__fase = 'pronto';
  window.__conta?.('ok');
  if (window.__lento) window.__relata?.(`caricata dopo ${Math.round((Date.now() - window.__t0) / 1000)} s`);
  intro(D, mappa);   // tela de abertura: "Entra" liga a música e a câmera desce sobre a Itália
  if (!DEMO) checarVersao(D.snap.versao);
}

iniciar().catch(e => {
  console.error(e);
  window.__relata?.(`iniciar: ${e?.message ?? e}`);
  window.__intro?.fim();
  document.querySelector('#caricamento p').textContent = 'Ops! Qualcosa è andato storto. Ricarica la pagina.';
});
