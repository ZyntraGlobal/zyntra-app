// Lembretes da Black Zyntra (28/11 a 04/12/2026) — roda via GitHub Actions a cada 15 min.
// Manda notificação no celular (mesmo sistema dos outros avisos do app Zyntra) na hora
// de cada post do calendário, e confere o site na troca (29/11) e no fim (04/12).
// Funciona com o computador desligado. Depois de 04/12 não faz mais nada.
//
// Cada lembrete sai uma vez só (estado em lembretes-black-state.json no repositório de dados).
// Se o GitHub atrasar, o lembrete ainda sai até 3 horas depois do horário; mais que isso, é pulado.
const webpush = require('web-push');

const VAPID_PUBLIC = process.env.VAPID_PUBLIC_KEY;
const VAPID_PRIVATE = process.env.VAPID_PRIVATE_KEY;
const GH_DATA_TOKEN = process.env.GH_DATA_TOKEN;
const VAPID_SUBJECT = 'https://zyntraglobal.com.br';
const DATA_REPO = 'ZyntraGlobal/zyntra-app-data';
const STATE_FILE = 'lembretes-black-state.json';
const ATRASO_MAX_MIN = 180;
const PASTA = 'Pasta PARA POSTAR - Black Zyntra +5 dias';

// Horários em Brasília (UTC-3). "tipo" = confere o site em vez de só lembrar.
const AGENDA = [
  { id: '2811-18', quando: '2026-11-28T18:00', titulo: '⏳ Post: Últimas horas', corpo: 'Feed + story "Últimas horas" e WhatsApp. A Black Friday acaba hoje 23h59.\n' + PASTA + ' › 1 - Sabado 28-11' },
  { id: '2911-site', quando: '2026-11-29T00:10', tipo: 'site-troca' },
  { id: '2911-09', quando: '2026-11-29T09:00', titulo: '🎮 Post: Perdeu a Black? Continue?', corpo: 'Story + feed + WhatsApp do lançamento Respawn (+5 dias).\n' + PASTA + ' › 2 - Domingo 29-11' },
  { id: '2911-10', quando: '2026-11-29T10:00', titulo: '📧 Enviar o e-mail da campanha', corpo: 'Assunto: Perdeu a Black? CONTINUE? 🎮 +5 dias. Imagem e HTML prontos.\n' + PASTA + ' › 2 - Domingo 29-11' },
  { id: '2911-15', quando: '2026-11-29T15:00', titulo: '🕹️ Post: PCs e notebook', corpo: 'Feed + story "Selecione seu personagem".\n' + PASTA + ' › 2 - Domingo 29-11' },
  { id: '2911-19', quando: '2026-11-29T19:00', titulo: '🧩 Post: Placas-mãe ASUS', corpo: 'Feed + story "Nova fase desbloqueada".\n' + PASTA + ' › 2 - Domingo 29-11' },
  { id: '3011-09', quando: '2026-11-30T09:00', titulo: '⏳ Story: Faltam 4 dias', corpo: PASTA + ' › 3 - Segunda 30-11' },
  { id: '3011-11', quando: '2026-11-30T11:00', titulo: '💥 Post: Cyber Monday', corpo: 'Feed + story "Bonus stage" e WhatsApp.\n' + PASTA + ' › 3 - Segunda 30-11' },
  { id: '0112-09', quando: '2026-12-01T09:00', titulo: '⏳ Story: Faltam 3 dias', corpo: PASTA + ' › 4 - Terca 01-12' },
  { id: '0112-11', quando: '2026-12-01T11:00', titulo: '⚡ Post: Processadores', corpo: 'Feed + story "Power-up desbloqueado".\n' + PASTA + ' › 4 - Terca 01-12' },
  { id: '0112-16', quando: '2026-12-01T16:00', titulo: '❄️ Post: Gabinete e refrigeração', corpo: 'Feed + story "Monte seu setup".\n' + PASTA + ' › 4 - Terca 01-12' },
  { id: '0212-09', quando: '2026-12-02T09:00', titulo: '⏳ Story: Faltam 2 dias', corpo: PASTA + ' › 5 - Quarta 02-12' },
  { id: '0212-11', quando: '2026-12-02T11:00', titulo: '💾 Post: SSD, memória e HD', corpo: 'Feed + story "Itens raros".\n' + PASTA + ' › 5 - Quarta 02-12' },
  { id: '0212-16', quando: '2026-12-02T16:00', titulo: '🎧 Post: Periféricos', corpo: 'Feed + story "Equipe seu player" e WhatsApp.\n' + PASTA + ' › 5 - Quarta 02-12' },
  { id: '0312-09', quando: '2026-12-03T09:00', titulo: '⚠️ Story: Resta 1 ficha', corpo: 'Hoje é o último dia da Black.\n' + PASTA + ' › 6 - Quinta 03-12' },
  { id: '0312-11', quando: '2026-12-03T11:00', titulo: '🔧 Post: Upgrade Respawn (combo)', corpo: 'Feed + story do combo e WhatsApp "Resta 1 ficha".\n' + PASTA + ' › 6 - Quinta 03-12' },
  { id: '0312-20', quando: '2026-12-03T20:00', titulo: '⏳ Últimas horas da Black', corpo: 'Acaba hoje às 23h59. Story de últimas horas: pasta Black Prorrogacao › 8 - Story ultimas horas 03-12.' },
  { id: '0412-site', quando: '2026-12-04T00:20', tipo: 'site-fim' },
  { id: '0412-10', quando: '2026-12-04T10:00', titulo: '🕹️ Post: Game over, obrigado player!', corpo: 'Feed + story de encerramento da Black.\n' + PASTA + ' › 7 - Sexta 04-12' },
];

function paraMs(quandoBRT) { return Date.parse(quandoBRT + ':00-03:00'); }

async function ghGetJSON(caminho) {
  const r = await fetch('https://api.github.com/repos/' + DATA_REPO + '/contents/' + caminho, {
    headers: { 'Authorization': 'Bearer ' + GH_DATA_TOKEN, 'Accept': 'application/vnd.github+json' }
  });
  if (r.status === 404) return { json: null, sha: null };
  if (!r.ok) throw new Error('Falha ao ler ' + caminho + ' (' + r.status + ')');
  const info = await r.json();
  return { json: JSON.parse(Buffer.from(info.content, 'base64').toString('utf8')), sha: info.sha };
}

async function ghPutJSON(caminho, obj, sha, mensagem) {
  const body = { message: mensagem, content: Buffer.from(JSON.stringify(obj, null, 2) + '\n').toString('base64') };
  if (sha) body.sha = sha;
  const r = await fetch('https://api.github.com/repos/' + DATA_REPO + '/contents/' + caminho, {
    method: 'PUT',
    headers: { 'Authorization': 'Bearer ' + GH_DATA_TOKEN, 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!r.ok) throw new Error('Falha ao gravar ' + caminho + ' (' + r.status + ')');
}

async function baixar(url) {
  const r = await fetch(url + (url.includes('?') ? '&' : '?') + 'nc=' + Date.now(), { headers: { 'User-Agent': 'ZyntraLembretes/1.0' } });
  return { status: r.status, html: await r.text() };
}

// Confere o site na troca (29/11) e no fim (04/12) e devolve título/corpo do aviso.
async function conferirSite(tipo) {
  const inicio = await baixar('https://zyntraglobal.com.br/');
  if (tipo === 'site-troca') {
    const novo = inicio.html.includes('black-respawn-desktop') && inicio.html.includes('black-respawn-mobile');
    const antigo = inicio.html.includes('black-friday-2026-desktop');
    if (inicio.status === 200 && novo && !antigo) return { titulo: '✅ Site trocou para a Black Respawn', corpo: 'Banner Respawn no ar no computador e no celular. Prorrogação até 03/12 23h59.' };
    return { titulo: '⚠️ Site NÃO trocou para a Black Respawn', corpo: 'Banner novo: ' + (novo ? 'sim' : 'não') + ' · antigo ainda aparece: ' + (antigo ? 'sim' : 'não') + ' · página ' + inicio.status + '. Peça para o Claude ver (snippet 43).' };
  }
  // 04/12: a Black vira Natal Zyntra (snippet 108), com os mesmos produtos e promoções.
  const natal = inicio.html.includes('natal-zyntra-desktop') && inicio.html.includes('natal-zyntra-mobile') && inicio.html.includes('id="zy-natal"');
  const sobrou = ['black-respawn', 'black-friday-2026', 'Black Zyntra', '>Black Friday<'].filter(t => inicio.html.includes(t));
  const cat = await baixar('https://zyntraglobal.com.br/categoria-produto/black-zyntra/').catch(() => ({ status: 0, html: '' }));
  const catNatal = cat.status === 200 && cat.html.includes('Natal Zyntra');
  if (inicio.status === 200 && natal && sobrou.length === 0 && catNatal) return { titulo: '🎁 Site trocou para o Natal Zyntra', corpo: 'Banner, botão vermelho, selo e faixa de Natal no ar. Mesmos produtos e promoções, até 25/12.' };
  return { titulo: '⚠️ O Natal não entrou certo no site', corpo: 'Banner do Natal: ' + (natal ? 'sim' : 'não') + ' · ainda aparece: ' + (sobrou.join(', ') || '—') + ' · página do Natal: ' + (catNatal ? 'ok' : 'resposta ' + cat.status) + '. Peça para o Claude ver (snippet 108).' };
}

async function main() {
  if (!VAPID_PUBLIC || !VAPID_PRIVATE || !GH_DATA_TOKEN) { console.log('Secrets ausentes — abortando.'); return; }
  const agora = Date.now();
  const teste = process.env.GITHUB_EVENT_NAME === 'workflow_dispatch' && process.env.LEMBRETE_TESTE === 'sim';

  const { json: est, sha } = await ghGetJSON(STATE_FILE);
  const estado = est || { enviados: [], pulados: [] };
  estado.enviados = estado.enviados || []; estado.pulados = estado.pulados || [];
  const puladosAntes = estado.pulados.length;

  let fila = [];
  if (teste) {
    fila = [{ id: 'teste-' + agora, titulo: '🔔 Teste dos lembretes da Black', corpo: 'Se chegou, os avisos de cada post vão aparecer aqui, de 28/11 a 04/12.' }];
  } else {
    for (const item of AGENDA) {
      if (estado.enviados.includes(item.id) || estado.pulados.includes(item.id)) continue;
      const hora = paraMs(item.quando);
      if (agora < hora) continue;
      if (agora - hora > ATRASO_MAX_MIN * 60000) { estado.pulados.push(item.id); console.log('Pulado (passou do prazo):', item.id); continue; }
      fila.push(item);
    }
  }
  if (!fila.length) {
    console.log('Nenhum lembrete na hora agora.');
    if (estado.pulados.length !== puladosAntes) await ghPutJSON(STATE_FILE, estado, sha, 'Lembretes Black: pulados');
    return;
  }

  const { json: subRaw } = await ghGetJSON('push-sub.json');
  const todos = Array.isArray(subRaw) ? subRaw : (subRaw && subRaw.endpoint ? [subRaw] : []);
  const subs = todos.filter(s => s.role === 'dono' || !s.role);
  if (!subs.length) { console.log('Nenhum aparelho inscrito.'); process.exitCode = 1; return; }
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);

  for (const item of fila) {
    let titulo = item.titulo, corpo = item.corpo;
    if (item.tipo) {
      try { ({ titulo, corpo } = await conferirSite(item.tipo)); }
      catch (e) { titulo = '⚠️ Não consegui conferir o site'; corpo = 'Erro: ' + e.message + '. Peça para o Claude ver.'; }
    }
    const payload = JSON.stringify({ title: titulo, body: corpo, icon: '/zyntra-app/icon-192.png', badge: '/zyntra-app/icon-192.png', tag: 'zyntra-black-' + item.id });
    let ok = 0;
    for (const s of subs) {
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, payload); ok++; }
      catch (err) { console.log('Erro push [' + (s.deviceId || '?') + ']:', err.statusCode); }
    }
    console.log('Lembrete', item.id, '→', ok + '/' + subs.length, 'aparelhos:', titulo);
    if (ok > 0 && !teste) estado.enviados.push(item.id);
  }
  if (!teste) await ghPutJSON(STATE_FILE, estado, sha, 'Lembretes Black: enviados');
}

main().catch(e => { console.log('Falhou:', e.message); process.exitCode = 1; });
