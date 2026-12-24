// Confere a troca das promoções no site (só leitura) e avisa no celular do dono.
// Roda na nuvem junto com o monitor do site, a cada ~15 min, com o computador desligado.
// Quem troca a promoção é o próprio site (snippets 44 e 150); aqui só se confere:
//  26/12 Natal saiu · 02/01 Start 2027 entrou · 16/01 Start 2027 saiu.
// Cada data é conferida a partir de 00:20 (Brasília), por até 24 h. Certo = um aviso ✅ e
// para. Errado em 2 conferências seguidas = aviso ⚠️; se normalizar depois, avisa ✅.
// Fora dessas datas não faz nada. Depois de 17/01/2027 pode apagar.
//
// Teste sem aviso e sem gravar nada: node scripts/conferir-promo.js natal|fora|start
const AGENDA = [
  { id: 'natal-saiu', quando: '2026-12-26T00:20', fase: 'fora', certo: 'Natal saiu do site', corpo: 'Banner e botão saíram e os preços voltaram ao normal.', errado: 'O fim do Natal não saiu certo' },
  { id: 'start-entrou', quando: '2027-01-02T00:20', fase: 'start', certo: 'Start 2027 entrou no site', corpo: 'Banner, botão, página e preços certos. Vai até 15/01.', errado: 'O Start 2027 não entrou certo' },
  { id: 'start-saiu', quando: '2027-01-16T00:20', fase: 'fora', certo: 'Start 2027 saiu do site', corpo: 'Banner e botão saíram e os preços voltaram ao normal.', errado: 'O fim do Start 2027 não saiu certo' }
];
const JANELA = 24 * 36e5, FALHAS_PRA_AVISAR = 2;
const S = 'https://zyntraglobal.com.br', DATA_REPO = 'ZyntraGlobal/zyntra-app-data', STATE_FILE = 'conferir-promo-state.json';
const GH_DATA_TOKEN = process.env.GH_DATA_TOKEN;
// id do produto: [preço normal, preço promocional]
const P = {6505:[23371.99,17977.99],6503:[7162.99,5509.99],6501:[2601.99,2000.99],6499:[3226.99,2481.99],6497:[5147.99,3959.99],6495:[1492.99,1147.99],6493:[1492.99,1147.99],6491:[6584.99,5064.99],6489:[9079.99,6983.99],6487:[2503.99,1925.99],6485:[2503.99,1925.99],6483:[1194.99,918.99],6481:[1037.99,797.99],6479:[794.99,610.99],6477:[773.99,594.99],6475:[6698.99,5152.99],6473:[1736.99,1335.99],6471:[3054.99,2349.99],6469:[1795.99,1380.99],6467:[1384.99,1064.99],6465:[1545.99,1188.99],6462:[1158.99,890.99],6460:[1272.99,978.99],6458:[1318.99,1013.99],6456:[1454.99,1118.99],6454:[1686.99,1296.99],6452:[1771.99,1362.99],6450:[1999.99,1537.99],6448:[2078.99,1598.99],6446:[2203.99,1694.99],6444:[2930.99,2253.99],6442:[4939.99,3799.99],6416:[7856.99,6043.99],6415:[7841.99,6031.99],6414:[4344.99,3341.99],6411:[6251.99,4808.99],6352:[1164.99,895.99],6303:[2183.99,1679.99],6282:[4299.99,3699.99],5959:[4011.99,3526.21],5378:[2749.99,2420.95],5268:[2239.99,2157.79],5261:[5949.99,5757.79],5252:[3519.99,3294.63],5248:[1679.99,1315.68],5238:[1679.99,1231.47],5236:[3299.99,3189.37],5234:[1399.99,1094.63],5232:[2009.99,1936.74],5222:[974.99,768.32],5220:[1439.99,1126.21],5129:[392,315.68],5117:[2199.99,2105.16],5065:[2729.99,2084.11],4837:[274.99,210.42],4548:[659.99,526.21],4527:[285,210.42]};
// só estes voltam ao preço normal fora da promoção (os outros têm o preço promocional fixo)
const COM_DATA = new Set([5959,5378,5268,5261,5252,5248,5238,5236,5234,5232,5222,5220,5129,5117,5065,4837,4548,4527]);
const UA = { PC: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140 Safari/537.36', Celular: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' };
const get = (u, ua = 'PC') => fetch(u, { headers: { 'User-Agent': UA[ua] }, signal: AbortSignal.timeout(25000) });
async function pagina(u, ua) { const r = await get(u, ua); if (!r.ok) throw new Error('resposta ' + r.status); return { url: r.url, h: await r.text() }; }

async function conferir(fase) {
  const ruins = [], diz = (ok, t) => { if (!ok) ruins.push(t); console.log((ok ? 'OK    ' : 'FALHA ') + t); };
  const etapa = async (nome, fn) => { try { await fn(); } catch (e) { diz(false, nome + ': não deu para conferir (' + e.message + ')'); } };
  for (const ua of ['PC', 'Celular']) await etapa('página inicial no ' + ua, async () => {
    const { h } = await pagina(S + '/', ua);
    const tem = {
      Natal: [/natal-zyntra-(desktop|mobile)-\d/.test(h), /class="[^"]*zx-black/.test(h), fase === 'natal'],
      'Start 2027': [/start-2027-(desktop|mobile)-\d/.test(h), /class="[^"]*zx-start/.test(h), fase === 'start']
    };
    for (const n in tem) { const [ban, bot, quer] = tem[n]; diz(ban === quer, `${ua}: banner ${n} ${ban ? 'aparece' : 'não aparece'}`); diz(bot === quer, `${ua}: botão ${n} ${bot ? 'aparece' : 'não aparece'}`); }
    diz(/intel-core-zyntra/.test(h) && /asus-placas-mae/.test(h) && /class="zxf"/.test(h), ua + ': outros banners no lugar');
  });
  const ends = { natal: [['natal-zyntra', 'categoria-produto/natal-zyntra/']], fora: [['natal-zyntra', 'produtos/'], ['start-2027', 'produtos/']], start: [['start-2027', 'categoria-produto/start-2027/'], ['natal-zyntra', 'categoria-produto/start-2027/']] }[fase];
  for (const [de, para] of ends) await etapa('página ' + de, async () => {
    const { url } = await pagina(`${S}/categoria-produto/${de}/`);
    diz(url.startsWith(S + '/' + para), `página ${de} abre em ${url.replace(S, '')}`);
  });
  await etapa('preços', async () => {
    const r = await get(`${S}/wp-json/wc/store/v1/products?per_page=100&include=${Object.keys(P).join(',')}&zc=${Date.now()}`);
    if (!r.ok) throw new Error('resposta ' + r.status);
    const j = await r.json(), errados = [];
    for (const p of j) {
      const v = p.prices.price / 100, [normal, promo] = P[p.id], quer = fase === 'fora' && COM_DATA.has(p.id) ? normal : promo;
      if (Math.abs(v - quer) > .009) { errados.push(p.id); console.log(`      ${p.id} ${p.name.slice(0, 50)}: R$ ${v}, esperado R$ ${quer}`); }
    }
    diz(!errados.length, errados.length ? `${errados.length} preço(s) diferente(s) do esperado` : `${j.length} preços certos`);
    const sumidos = Object.keys(P).length - j.length; // esgotado some da lista; poucos é normal
    diz(sumidos <= 5, `${sumidos} produto(s) fora da lista da loja`);
  });
  return ruins;
}

async function gh(caminho, corpo) {
  const r = await fetch('https://api.github.com/repos/' + DATA_REPO + '/contents/' + caminho, {
    method: corpo ? 'PUT' : 'GET', body: corpo && JSON.stringify(corpo),
    headers: { Authorization: 'Bearer ' + GH_DATA_TOKEN, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' }
  });
  if (!corpo && r.status === 404) return { json: null };
  if (!r.ok) throw new Error('GitHub ' + caminho + ': ' + r.status);
  const i = await r.json();
  return corpo ? i : { json: JSON.parse(Buffer.from(i.content, 'base64').toString('utf8')), sha: i.sha };
}

async function avisar(titulo, corpo) {
  const { json } = await gh('push-sub.json');
  const subs = (Array.isArray(json) ? json : json && json.endpoint ? [json] : []).filter(s => s.role === 'dono' || !s.role);
  const webpush = require('web-push');
  webpush.setVapidDetails('https://zyntraglobal.github.io/zyntra-app/', process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
  const msg = JSON.stringify({ title: titulo, body: corpo, icon: '/zyntra-app/icon-192.png', badge: '/zyntra-app/icon-192.png', tag: 'zyntra-promo-' + Date.now() });
  let ok = 0;
  for (const s of subs) try { await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, msg); ok++; } catch (e) { console.log('Erro push:', e.statusCode); }
  console.log(`Aviso "${titulo}": ${ok}/${subs.length} aparelhos`);
  return ok > 0;
}

// Decide o que fazer com o resultado; devolve o novo estado e o aviso (se houver).
function decidir(item, st, ruins) {
  if (!ruins.length) return { st: { ...st, falhas: 0, pronto: true }, aviso: ['✅ ' + item.certo, (st.alertado ? 'Normalizou. ' : '') + item.corpo] };
  const falhas = (st.falhas || 0) + 1;
  if (falhas < FALHAS_PRA_AVISAR || st.alertado) return { st: { ...st, falhas }, aviso: null };
  return { st: { ...st, falhas, alertado: true }, aviso: ['⚠️ ' + item.errado, ruins.slice(0, 3).join(' · ') + (ruins.length > 3 ? ` · e mais ${ruins.length - 3}` : '') + '. Peça para o Claude ver.'] };
}
const naHora = agora => AGENDA.find(a => { const t = Date.parse(a.quando + ':00-03:00'); return agora >= t && agora < t + JANELA; });

async function main() {
  const teste = process.argv[2] || process.env.PROMO_TESTE;
  if (teste) {
    if (!['natal', 'fora', 'start'].includes(teste)) throw new Error('fase inválida');
    const r = await conferir(teste); console.log(r.length ? `RESULTADO: ${r.length} problema(s)` : 'RESULTADO: tudo certo'); return;
  }
  const item = naHora(Date.now());
  if (!item) { console.log('Nenhuma troca de promoção para conferir agora.'); return; }
  const { json, sha } = await gh(STATE_FILE), estado = json || {}, antes = estado[item.id] || {};
  if (antes.pronto) { console.log('Já conferido: ' + item.certo); return; }
  const { st, aviso } = decidir(item, antes, await conferir(item.fase));
  if (aviso && !await avisar(...aviso)) throw new Error('aviso não chegou a nenhum aparelho; tenta de novo na próxima'); // sem gravar
  if (JSON.stringify(st) === JSON.stringify(antes)) return;
  estado[item.id] = st;
  await gh(STATE_FILE, { message: 'Conferência de promoção: ' + item.id, content: Buffer.from(JSON.stringify(estado, null, 2) + '\n').toString('base64'), ...(sha && { sha }) });
}
if (require.main === module) main().catch(e => { console.log('Erro:', e.message); process.exitCode = 1; });
module.exports = { decidir, naHora, AGENDA };
