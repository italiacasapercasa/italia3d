// Testes das regras do motor com eventos montados à mão.
// Uso: node strumenti/teste-motore.mjs
import { calcolare } from './motore.mjs';
import { daRoma } from '../sito/js/tempo.js';

const comuni = [['058091', 'Roma', 'RM', '12', 0, 0, 2800000], ['015146', 'Milano', 'MI', '03', -270, -380, 1400000]];
const regioni = [{ cod: '12', nome: 'Lazio', pop: 5700000 }, { cod: '03', nome: 'Lombardia', pop: 10000000 }];
const qui = daRoma(2026, 10, 15, 14), H = 3600e3;          // quinta 15/10, 14h Roma
const dom21 = daRoma(2026, 10, 18, 21);                     // fim do mandato 1
const c = (conta, ts, extra = {}) => ({ post: 'p1', conta, ts, luogo: null, tags: [], voto: null, stato: 'valido', ...extra });

const eventi = {
  inizio: qui,
  posts: [{ id: 'p1', ts: qui }, { id: 'p2', ts: dom21 + H }],
  commenti: [
    c('anna', qui + 1e3, { luogo: '058091' }),                        // casa 10 + commento 5, fundadora de Roma
    c('bruno', qui + 30e3, { luogo: '058091' }),                      // 30 s depois: disputa
    ...Array.from({ length: 12 }, (_, i) => c('anna', qui + 2e3 + i)), // extras: só 10 contam
    c('anna', qui + 5 * H, { tags: ['carla', 'carla', 'anna', 'dario'] }), // carla e dario: +3 cada (repetida e a própria não contam)
    c('carla', qui + 6 * H, { luogo: '015146' }),                     // carla entra: anna ganha +25
    c('dario', qui + 7 * H, { luogo: '015146' }),                     // dario entra: anna ganha +25
    c('bruno', qui + 8 * H, { voto: 'anna' }),                        // voto +5 para anna
    c('bruno', qui + 9 * H, { voto: 'anna' }),                        // segundo voto no mesmo post: não conta
    c('carla', qui + 9 * H, { voto: 'carla' }),                       // votar em si mesma: não conta
    c('eva', qui + 10 * H, { luogo: '058091' }),                      // bloqueada: lote reservado, casa escondida
    c('fabio', qui + 11 * H),                                         // sem cidade: não ganha casa
    c('gino', qui + 12 * H, { stato: 'rifiutato', luogo: '058091' }),
    { post: 'p2', conta: 'bruno', ts: dom21 + 2 * H, luogo: null, tags: [], voto: null, stato: 'valido' }, // mandato 2
  ],
  storie: [
    { conta: 'bruno', ts: qui + 13 * H }, { conta: 'bruno', ts: qui + 14 * H },  // mesmo dia: só +20 uma vez
    { conta: 'carla', ts: daRoma(2026, 10, 17, 12) },                           // dia em dobro: +40
    { conta: 'fabio', ts: qui + 15 * H },                                       // sem casa: ignorada
    { conta: 'dario', ts: dom21 + H },                                          // 2 h antes de "agora": em chamas
  ],
  bloccati: ['eva'],
  doppi: [{ da: daRoma(2026, 10, 17, 0), a: daRoma(2026, 10, 18, 0), tipi: ['storia'] }],
};

const agora = dom21 + 3 * H;
const s = calcolare({ eventi, comuni, regioni, agora });
const casa = conta => s.case.find(x => x[0] === conta);
let falhas = 0;
const ok = (cond, msg) => { console.log(`${cond ? '✔' : '✘'} ${msg}`); if (!cond) falhas++; };

ok(casa('anna')[4] === 10 + 5 + 10 + 6 + 50 + 5, `anna: casa+commento+10 extras+2 tags+2 recrute+1 voto = 86 (deu ${casa('anna')[4]})`);
ok(JSON.stringify(casa('anna')[7]) === JSON.stringify([10, 5, 10, 6, 50, 5, 0, 0, 0, 0, 0, 0]), `anna: fontes ${JSON.stringify(casa('anna')[7])}`);
ok(casa('bruno')[4] === 10 + 5 + 2 + 20 + 5, `bruno: casa+commento+2 extras (votos)+1 storia+commento no mandato 2 = 42 (deu ${casa('bruno')[4]})`);
ok(casa('bruno')[5] === 5, `bruno: pontos do mandato 2 = 5 (deu ${casa('bruno')[5]})`);
ok(casa('bruno')[6] === 0, 'bruno: chamas apagadas (story há mais de 24 h)');
ok(casa('dario')[6] > 0, 'dario: casa em chamas (story há 2 h)');
ok(casa('carla')[4] === 10 + 5 + 1 + 40, `carla: casa+commento+1 extra+storia em dia dobrado = 56 (deu ${casa('carla')[4]})`);
ok(!casa('eva') && !casa('fabio') && !casa('gino'), 'eva (bloqueada), fabio (sem cidade) e gino (rejeitado) sem casa visível');
const roma = s.luoghi.find(l => l[0] === 0);
ok(roma[1] === 2 && roma[4] === 3 && roma[2] === 'anna', `Roma: 2 casas visíveis, 3 lotes, fundadora anna (${JSON.stringify(roma)})`);
ok(s.eventi.some(e => e.tipo === 'disputa' && e.secondo === 'bruno' && e.differenza_s === 29), 'evento de disputa anna × bruno (29 s)');
ok(s.mandato.n === 2, `mandato atual = 2 (deu ${s.mandato.n})`);
ok(s.cariche.presidente?.conta === 'anna', `presidente eleito no domingo = anna (deu ${s.cariche.presidente?.conta})`);
ok(s.cariche.sindaci['015146']?.conta === 'carla', `sindaca de Milano = carla (deu ${s.cariche.sindaci['015146']?.conta})`);
ok(s.cariche.leader?.conta === 'dario', `líder do mandato 2 = dario, story +20 (deu ${s.cariche.leader?.conta})`);
ok(s.contatori.commenti_rifiutati === 1 && s.contatori.case_nascoste === 1, 'contadores: 1 rejeitado, 1 casa escondida');

// comércios: reservam o próximo lote na hora da aprovação; expirados somem mas o lote continua reservado
const s2 = calcolare({
  eventi: {
    ...eventi,
    commenti: [c('anna', qui + 1e3, { luogo: '058091' }), c('bruno', qui + 3 * H, { luogo: '058091' }), c('carla', qui + 5 * H, { luogo: '058091' })],
    storie: [], bloccati: [],
    commerci: [
      { id: 'n1', istat: '058091', ts: qui + 2 * H, prodotto: 'negozio', nome: 'Pizzeria' },               // entre anna e bruno: lote 1
      { id: 'n2', istat: '058091', ts: qui + 4 * H, fino: qui + 4.5 * H, prodotto: 'cartellone', nome: 'X' }, // expirado: lote 3 fica reservado
      { id: 'n3', istat: '015146', ts: qui + 4 * H, nome: 'Milano' },                                     // cidade sem casas: ignorado
    ],
  },
  comuni, regioni, agora,
});
const lote = conta => s2.case.find(x => x[0] === conta)[2];
ok(lote('anna') === 0 && lote('bruno') === 2 && lote('carla') === 4, `casas pulam os lotes dos comércios (anna 0, bruno 2, carla 4; deu ${lote('anna')}, ${lote('bruno')}, ${lote('carla')})`);
ok(s2.commerci.length === 1 && s2.commerci[0].id === 'n1' && s2.commerci[0].lote === 1 && s2.commerci[0].li === 0, `só o comércio ativo aparece, no lote 1 (${JSON.stringify(s2.commerci.map(n => [n.id, n.lote]))})`);
ok(s2.luoghi[0][4] === 5, `Roma: 5 lotes ocupados (3 casas + 2 comércios; deu ${s2.luoghi[0][4]})`);

// mecenate (+100, +50 su misura) não conta no mandato; post no feed +20 uma vez por dia
const s3 = calcolare({
  eventi: {
    ...eventi,
    commenti: [c('anna', qui + 1e3, { luogo: '058091' }), c('bruno', qui + 2e3, { luogo: '058091' })],
    storie: [], bloccati: [], doppi: [],
    commerci: [{ id: 'n1', istat: '058091', ts: qui + H, nome: 'Pizzeria', giocatore: 'Anna', stile: { oggetto: 'pizza' } }],
    post: [{ conta: 'bruno', ts: qui + 2 * H }, { conta: 'bruno', ts: qui + 3 * H }, { conta: 'bruno', ts: qui + 30 * H }],
  },
  comuni, regioni, agora: qui + 40 * H,
});
const c3 = conta => s3.case.find(x => x[0] === conta);
ok(c3('anna')[4] === 10 + 5 + 150 && c3('anna')[5] === 15 && c3('anna')[7][8] === 150, `anna mecenate: total 165, mandato 15 (deu ${c3('anna')[4]} / ${c3('anna')[5]})`);
ok(c3('bruno')[7][7] === 40 && c3('bruno')[5] === 55, `bruno: 2 dias de post = +40 e contam no mandato (deu ${c3('bruno')[7][7]} / ${c3('bruno')[5]})`);

// recruta além do 10º tag: os +3 param no limite, mas o amigo que entra depois ainda dá +25
const muitos = Array.from({ length: 12 }, (_, i) => `amico${i}`);
const s4 = calcolare({
  eventi: {
    ...eventi,
    commenti: [c('anna', qui + 1e3, { luogo: '058091' }), c('anna', qui + 2e3, { tags: muitos }), c('amico11', qui + 3e3, { luogo: '058091' })],
    storie: [], bloccati: [], doppi: [], commerci: [], post: [],
  },
  comuni, regioni, agora: qui + 10 * H,
});
const a4 = s4.case.find(x => x[0] === 'anna');
ok(a4[7][3] === 30 && a4[7][4] === 25, `anna: tag limitado a 10 (+30) e recruta do 12º amigo (+25) (deu tag ${a4[7][3]}, recluta ${a4[7][4]})`);

// regra de um dia: na janela, extra não soma, só 1 amigo por post e o amigo sem casa vale +20 (×2 com doppi tutto);
// antes da janela tudo normal
const sp = { da: qui + 5 * H, a: qui + 10 * H, nome: 'Regola di oggi', extra: false, tag_max: 1, tag_nuovo: 20 };
const s5 = calcolare({
  eventi: {
    ...eventi,
    commenti: [
      c('anna', qui + 1e3, { luogo: '058091' }), c('bruno', qui + 2e3, { luogo: '058091' }),
      c('anna', qui + 3e3, { post: 'p2' }), c('anna', qui + 4e3, { post: 'p2' }),                            // antes: +5 e +1
      c('anna', qui + 6 * H, { post: 'p3', tags: ['novo1', 'novo2'] }), c('anna', qui + 6 * H + 1e3, { post: 'p3' }),   // novo1 +20, novo2 e extra 0
      c('anna', qui + 7 * H, { post: 'p4', tags: ['bruno'] }),                                           // bruno tem casa: +3
    ],
    storie: [], bloccati: [], doppi: [{ da: qui + 6.5 * H, a: qui + 10 * H, tipi: ['tutto'] }], commerci: [], post: [], speciali: [sp],
  },
  comuni, regioni, agora: qui + 12 * H,
});
const a5 = s5.case.find(x => x[0] === 'anna');
ok(a5[7][1] === 5 * 3 + 5 * 2 && a5[7][2] === 1 && a5[7][3] === 20 + 3 * 2, `anna regra do dia: commento ${a5[7][1]} (25), extra ${a5[7][2]} (1), tag ${a5[7][3]} (26)`);
ok(s5.speciali.length === 1 && s5.speciali[0].tag_nuovo === 20, 'snapshot leva a regra do dia');

// regra de Halloween: comentários livres (extra normal), cada amigo diferente conta uma vez só no dia
const sp2 = { da: qui + 5 * H, a: qui + 10 * H, nome: 'Regola di Halloween', tag_unico: true, tag_nuovo: 20 };
const s6 = calcolare({
  eventi: {
    ...eventi,
    commenti: [
      c('anna', qui + 1e3, { luogo: '058091' }), c('bruno', qui + 2e3, { luogo: '058091' }),
      c('anna', qui + 6 * H, { post: 'p2', tags: ['novo1'] }), c('anna', qui + 6 * H + 1e3, { post: 'p2', tags: ['novo1', 'novo2'] }),   // novo1 repetido: 0
      c('anna', qui + 6 * H + 2e3, { post: 'p3', tags: ['novo1', 'bruno'] }),                                                           // novo1 de novo: 0; bruno +3
    ],
    storie: [], bloccati: [], doppi: [], commerci: [], post: [], speciali: [sp2],
  },
  comuni, regioni, agora: qui + 12 * H,
});
const a6 = s6.case.find(x => x[0] === 'anna');
ok(a6[7][1] === 15 && a6[7][2] === 1 && a6[7][3] === 20 + 20 + 3, `anna Halloween: commento ${a6[7][1]} (15), extra ${a6[7][2]} (1), tag ${a6[7][3]} (43)`);

// "porta un amico": +20 só para o 1º que marca o amigo sem casa (até 2 por pessoa aqui), +50 a quem indicou e +50 ao amigo
// que ganha casa na janela; fora da janela, recruta normal (+25) e sem boas-vindas
const sp3 = { da: qui + 5 * H, a: qui + 10 * H, nome: 'Porta un amico', tag_unico: true, tag_primo: true, tag_nuovo: 20, tag_giorno_max: 2, recluta: 50, benvenuto: 50 };
const s8 = calcolare({
  eventi: {
    ...eventi,
    commenti: [
      c('anna', qui + 1e3, { luogo: '058091' }), c('bruno', qui + 2e3, { luogo: '058091' }),
      c('bruno', qui + 3e3, { post: 'p2', tags: ['velho'] }),                                                   // antes: bruno marca velho (+3)
      c('anna', qui + 6 * H, { post: 'p3', tags: ['novo1', 'novo2', 'novo3', 'velho', 'bruno'] }),              // novo1 +20, novo2 +20, novo3 +3 (limite), velho +3 (bruno marcou antes), bruno +3 (tem casa)
      c('bruno', qui + 6 * H + 1e3, { post: 'p3', tags: ['novo1'] }),                                           // novo1 já é da anna: +3
      c('novo1', qui + 7 * H, { luogo: '058091' }), c('velho', qui + 7 * H + 1e3, { luogo: '058091' }),       // entram na janela
      c('novo2', qui + 11 * H, { luogo: '058091' }),                                                            // entra depois: +25, sem boas-vindas
    ],
    storie: [], bloccati: [], doppi: [], commerci: [], post: [], speciali: [sp3],
  },
  comuni, regioni, agora: qui + 12 * H,
});
const f8 = conta => s8.case.find(x => x[0] === conta)[7];
ok(f8('anna')[3] === 20 + 20 + 3 + 3 + 3 && f8('anna')[4] === 50 + 25, `anna porta un amico: tag ${f8('anna')[3]} (49), recluta ${f8('anna')[4]} (75)`);
ok(f8('bruno')[3] === 3 + 3 && f8('bruno')[4] === 50, `bruno: tag ${f8('bruno')[3]} (6), recluta ${f8('bruno')[4]} (50 do velho)`);
ok(f8('novo1')[4] === 50 && f8('velho')[4] === 50 && f8('novo2')[4] === 0, `boas-vindas: novo1 ${f8('novo1')[4]}, velho ${f8('velho')[4]}, novo2 ${f8('novo2')[4]} (50/50/0)`);
const k8 = s8.speciali[0];
ok(k8.entrati === 2 && k8.classifica.length === 2 && k8.classifica.every(x => x.n === 1), `ranking do dia: ${JSON.stringify(k8.classifica)} · entrati ${k8.entrati}`);

// mecenate aprovado dentro de "doppi tutto" continua +100 (não dobra)
const s7 = calcolare({
  eventi: {
    ...eventi,
    commenti: [c('anna', qui + 1e3, { luogo: '058091' })],
    storie: [], bloccati: [], post: [], doppi: [{ da: qui, a: qui + 10 * H, tipi: ['tutto'] }],
    commerci: [{ id: 'n1', istat: '058091', ts: qui + H, nome: 'Libreria', giocatore: 'anna' }],
  },
  comuni, regioni, agora: qui + 12 * H,
});
ok(s7.case.find(x => x[0] === 'anna')[7][8] === 100, 'mecenate não dobra em doppi tutto');

// casa decorada: +50 enquanto ativa (não dobra, não conta no mandato, 1 vez por casa); vencida = sem pontos
const s9 = calcolare({
  eventi: {
    ...eventi,
    commenti: [c('anna', qui + 1e3, { luogo: '058091' }), c('bruno', qui + 2e3, { luogo: '058091' })],
    storie: [], bloccati: [], post: [], commerci: [], doppi: [{ da: qui, a: qui + 10 * H, tipi: ['tutto'] }],
    decori: [{ conta: 'Anna', ts: qui + H, scade: qui + 30 * H }, { conta: 'anna', ts: qui + 2 * H, scade: qui + 40 * H }, { conta: 'bruno', ts: qui + H, scade: qui + 5 * H }],
  },
  comuni, regioni, agora: qui + 12 * H,
});
const c9 = conta => s9.case.find(x => x[0] === conta);
ok(c9('anna')[7][9] === 50 && c9('anna')[5] === 10 * 2 + 5 * 2, `anna decorata: decoro ${c9('anna')[7][9]} (50), mandato ${c9('anna')[5]} (30, sem os 50)`);
ok(c9('bruno')[7][9] === 0, `bruno decoração vencida: decoro ${c9('bruno')[7][9]} (0)`);
// missioni: +5 por acerto, só 15/dia no mandato; ranking da semana: top 3 ganham 50/30/15 (só casa) e o 1º vira Campione; série de dias
const g = (conta, gioco, dia, h, ok, p) => ({ gioco, conta, giorno: `2026-10-${dia}`, ts: daRoma(2026, 10, dia, h), ok, p });
const s10 = calcolare({
  eventi: {
    ...eventi,
    commenti: [c('anna', qui + 1e3, { luogo: '058091' }), c('bruno', qui + 2e3, { luogo: '058091' })],
    storie: [], bloccati: [], post: [], commerci: [], doppi: [{ da: qui, a: dom21, tipi: ['tutto'] }],
    missioni: [
      ...['a', 'b', 'c', 'd'].map(x => g('anna', x, 16, 10, true, 100)),   // 4 acertos no mesmo dia: 20, só 15 no mandato
      g('anna', 'a', 17, 10, true, 300), g('anna', 'a', 18, 20, true, 200),
      g('bruno', 'a', 16, 11, true, 100), g('bruno', 'a', 17, 11, false, 0),
      g('fabio', 'a', 17, 11, true, 400),                                   // sem casa: ignorado
    ],
  },
  comuni, regioni, agora,
});
const c10 = conta => s10.case.find(x => x[0] === conta);
ok(c10('anna')[7][10] === 30 && c10('anna')[7][11] === 50, `anna missioni: ${c10('anna')[7][10]} (30) + prêmio ${c10('anna')[7][11]} (50)`);
ok(c10('bruno')[7][10] === 5 && c10('bruno')[7][11] === 30, `bruno missioni: ${c10('bruno')[7][10]} (5) + prêmio ${c10('bruno')[7][11]} (30)`);
ok(s10.cariche.presidente?.conta === 'anna' && s10.cariche.presidente.pts_elezione === 30 + 25, `mandato 1 de anna: ${s10.cariche.presidente?.pts_elezione} (55 = casa+commento em dobro + missioni 15+5+5 sem dobro, sem prêmio)`);
ok(s10.missioni.campione?.conta === 'anna' && s10.missioni.campione.punti === 900, `campione dos jogos: ${JSON.stringify(s10.missioni.campione)}`);
ok(s10.missioni.serie.anna === 3 && s10.missioni.serie.bruno === undefined, `série: anna ${s10.missioni.serie.anna} (3), bruno ${s10.missioni.serie.bruno} (parou)`);
ok(s10.missioni.classifica.length === 0 && s10.eventi.some(e => e.tipo === 'campione_giochi'), 'semana nova: classifica vazia, evento campione_giochi');
// Negozio del Cuore (REGOLE.cuore, dezembro): 1 voto por jogador e loja por semana, sem pontos; ranking só de lojas no mapa;
// vencedor da semana fechada; lojas fora do mapa vão para cuoreLeads (fora do JSON público)
const q2 = daRoma(2026, 12, 10, 14), dom2 = daRoma(2026, 12, 13, 21);
const s11 = calcolare({
  eventi: {
    ...eventi,
    commenti: [
      c('anna', q2, { luogo: '058091' }), c('bruno', q2 + 1e3, { luogo: '058091' }), c('carla', q2 + 2e3, { luogo: '015146' }),
      c('anna', q2 + 2 * H, { cuore: 'bar.uno' }), c('anna', q2 + 3 * H, { cuore: 'bar.uno' }),   // repetido na semana: 1 voto
      c('bruno', q2 + 4 * H, { cuore: 'bar.uno' }),
      c('carla', q2 + 5 * H, { cuore: 'pizzeria_x' }), c('carla', q2 + 6 * H, { cuore: 'pizzeria_x' }),
      c('bruno', q2 + 7 * H, { cuore: 'bruno' }),                                               // em si mesmo: não vale
      c('eva', q2 + 8 * H, { luogo: '058091' }), c('eva', q2 + 9 * H, { cuore: 'pizzeria_x' }),   // bloqueada: não vale
      c('bruno', dom2 + 2 * H, { post: 'p2', cuore: 'bar.uno' }),                                 // semana nova
    ],
    storie: [], post: [], doppi: [], decori: [], missioni: [],
    commerci: [{ id: 'n1', istat: '058091', ts: q2 + H, fino: null, prodotto: 'negozio', nome: 'Bar Uno', instagram: '@Bar.Uno' }],
  },
  comuni, regioni, agora: dom2 + 3 * H,
});
const cu = s11.cuore;
ok(cu && JSON.stringify(cu.vincitori.map(v => [v.id, v.voti])) === '[["n1",2]]', `cuore: vencedor da semana fechada n1 com 2 votos (${JSON.stringify(cu?.vincitori)})`);
ok(JSON.stringify(cu?.settimana) === '[["n1",1]]' && JSON.stringify(cu?.totale) === '[["n1",2]]', `cuore: semana ${JSON.stringify(cu?.settimana)} (n1 1) · total ${JSON.stringify(cu?.totale)} (n1 2)`);
ok(cu?.candidati === 1 && cu?.voti === 3, `cuore: 1 loja fora do mapa, 3 votos únicos (deu ${cu?.candidati}, ${cu?.voti})`);
ok(s11.cuoreLeads.length === 1 && s11.cuoreLeads[0].ig === 'pizzeria_x' && s11.cuoreLeads[0].voti === 1 && s11.cuoreLeads[0].citta[0][0] === '015146', `cuore leads: ${JSON.stringify(s11.cuoreLeads)}`);
ok(!JSON.stringify(s11).includes('pizzeria_x') && !Object.keys(s11).includes('cuoreLeads'), 'cuore: contatos fora do snapshot público');
ok(s11.case.find(x => x[0] === 'carla')[7].every((p, i) => i < 2 || p === 0 || i === 2), 'cuore: votar não dá pontos de tag/recruta/voto');
console.log(falhas ? `\n${falhas} falha(s)` : '\ntodos os testes passaram');
process.exit(falhas ? 1 : 0);
