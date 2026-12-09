// Roda no GitHub Actions a cada 10 minutos: monta as configurações a partir dos Secrets,
// pega no servidor o token renovado e as configurações do jogo, atualiza o mapa e publica.
// Secrets: IG_TOKEN, STORIE_URL, FTP_HOST, FTP_USER, FTP_PASSWORD
import fs from 'node:fs';
import path from 'node:path';
import { conectar, pubblicare, CONFIG_GIOCO } from './pubblica.mjs';

const RAIZ = path.resolve(import.meta.dirname, '..');
const arq = (...p) => path.join(RAIZ, ...p);
const env = k => { const v = process.env[k]?.trim(); if (!v) throw new Error(`falta o Secret ${k} no GitHub`); return v; };
const lerJson = (f, padrao) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return padrao; } };

try {
  fs.mkdirSync(arq('dati-grezzi', 'instagram'), { recursive: true });
  fs.writeFileSync(arq('config', 'hostinger.json'), JSON.stringify({ host: env('FTP_HOST'), utente: env('FTP_USER'), password: env('FTP_PASSWORD') }));
  const ftp = conectar();

  // token: o renovado pelo robô (guardado no servidor) vale mais que o do Secret
  let token = env('IG_TOKEN');
  const doServidor = ftp.baixar(`${ftp.priv}ig-token.json`, arq('dati-grezzi', 'ig-token.json')) ? lerJson(arq('dati-grezzi', 'ig-token.json'), {}) : {};
  if (doServidor.token) token = doServidor.token;
  if (doServidor.em) {   // evita renovar de novo se o cache do GitHub foi apagado
    const st = lerJson(arq('dati-grezzi', 'instagram', 'stato.json'), {});
    st.token_em = Math.max(st.token_em ?? 0, doServidor.em);
    fs.writeFileSync(arq('dati-grezzi', 'instagram', 'stato.json'), JSON.stringify(st));
  }
  const gioco = lerJson(arq('config', 'gioco.json'), {});
  fs.writeFileSync(arq('config', 'instagram.json'), JSON.stringify({ token, inizio: gioco.inizio, versione: gioco.versione ?? 'v25.0', webhook_storie: env('STORIE_URL') }));

  // correções, moderação, pontos em dobro e stories manuais feitas no PC (amministra.mjs envia para o servidor)
  const baixadas = CONFIG_GIOCO.filter(n => ftp.baixar(`${ftp.priv}config-gioco/${n}`, arq('config', n)));
  console.log(`configurações do jogo do servidor: ${baixadas.join(', ') || 'nenhuma (usando as do repositório)'}`);
  // casas decoradas (escrito no servidor pelo webhook da Hotmart): +pontos enquanto ativas. Falhou = fica a cópia anterior
  console.log(`casas decoradas: ${ftp.baixar(`${ftp.web}data/decori.json`, arq('dati-grezzi', 'decori.json')) ? 'ok' : 'não baixou (usando a cópia anterior)'}`);

  // missioni (giochi do site): partidas e códigos de vínculo gravados pelo api/missioni.php
  const ms = ['giocate.jsonl', 'codici.json'].filter(n => ftp.baixar(`${ftp.priv}dati/missioni/${n}`, arq('dati-grezzi', 'missioni', n)));
  console.log(`missioni: ${ms.join(', ') || 'nada no servidor ainda'}`);

  const { aggiornare } = await import('./aggiorna.mjs');
  await aggiornare({ completo: process.argv.includes('--completo') });
  pubblicare();
  // celulares vinculados (o código foi comentado): de volta ao servidor, que mostra "telefono collegato"
  try {
    if (fs.existsSync(arq('dati-grezzi', 'missioni', 'vincolati.json'))) ftp.enviar([{ local: arq('dati-grezzi', 'missioni', 'vincolati.json'), remoto: `${ftp.priv}dati/missioni/vincolati.json` }]);
  } catch (e) { console.log(`missioni: envio dos vinculados falhou: ${e.message}`); }
  // Negozio del Cuore: contatos das lojas indicadas (privado; o repositório é público, nunca commitar)
  try {
    if (fs.existsSync(arq('dati-grezzi', 'cuore-leads.json'))) ftp.enviar([{ local: arq('dati-grezzi', 'cuore-leads.json'), remoto: `${ftp.priv}dati/cuore-leads.json` }]);
  } catch (e) { console.log(`cuore: envio dos contatos falhou: ${e.message}`); }

  // recuperação de carrinho: o servidor manda o e-mail (1 vez por pedido) para quem abandonou o pagamento; a chave é a mesma do STORIE_URL
  try {
    const u = new URL(env('STORIE_URL'));
    const r = await fetch(`${u.origin}/api/recupero.php?chiave=${encodeURIComponent(u.searchParams.get('chiave') ?? '')}`);
    const j = await r.json();
    console.log(`recuperação de carrinho: ${j.inviati} e-mail(s) enviado(s) (${j.ora_roma}h em Roma)`);
  } catch (e) { console.log(`recuperação de carrinho falhou: ${e.message}`); }

  // token renovado nesta execução: guarda no servidor para as próximas
  const novo = lerJson(arq('config', 'instagram.json'), {}).token;
  if (novo && novo !== token) {
    fs.writeFileSync(arq('dati-grezzi', 'ig-token.json'), JSON.stringify({ token: novo, em: Date.now() }));
    ftp.enviar([{ local: arq('dati-grezzi', 'ig-token.json'), remoto: `${ftp.priv}ig-token.json` }]);
    console.log('token renovado guardado no servidor');
  }
} catch (e) {
  console.error(`ERRO: ${e.message}`);
  process.exit(1);
}
