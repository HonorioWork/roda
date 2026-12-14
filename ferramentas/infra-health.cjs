const fs = require('node:fs/promises');
const https = require('node:https');
const dgram = require('node:dgram');
const crypto = require('node:crypto');
const dns = require('node:dns/promises');

const PAUSE = /project[_ ](?:is[_ ])?(?:paused|inactive)|paused[_ ]project/i;
const TIMEOUT = 6_000;
const COOKIE = 0x2112a442;

function endpoint(value, allowedProtocol = 'https:') {
  const url = new URL(value);
  if (url.protocol !== allowedProtocol || url.username || url.password || url.search || url.hash) {
    throw new Error('Informe um endereço seguro sem credenciais ou parâmetros.');
  }
  return url;
}

async function http(url, headers = {}, method = 'GET') {
  const result = await fetch(url, { headers, method, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT) });
  if (result.ok) {
    await result.body?.cancel();
    return { ok: true, status: result.status };
  }
  // Only classify explicit provider hints. Response bodies never reach console or artifacts.
  const reader = result.body?.getReader();
  const head = await reader?.read();
  await reader?.cancel();
  const paused = PAUSE.test(Buffer.from(head?.value || []).subarray(0, 512).toString());
  return { ok: false, status: result.status, paused };
}

function signaling(base) {
  const target = new URL('rtc/v1', base);
  target.protocol = 'https:';
  return new Promise((resolve, reject) => {
    const request = https.request(target, {
      signal: AbortSignal.timeout(TIMEOUT),
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': crypto.randomBytes(16).toString('base64')
      }
    }, response => {
      response.resume();
      const status = response.statusCode;
      // A refusal for the missing room token confirms the signaling endpoint is reachable.
      resolve({ ok: [400, 401, 403].includes(status), status, limited: true });
    });
    request.on('upgrade', (response, socket) => {
      socket.destroy();
      resolve({ ok: true, status: response.statusCode, limited: true });
    });
    request.on('error', reject);
    request.end();
  });
}

async function stun(value) {
  const url = endpoint('https://' + value);
  if (url.pathname !== '/' || !url.port) throw new Error('Informe host e porta STUN.');
  const { address } = await dns.lookup(url.hostname, { family: 4 });
  const port = Number(url.port);
  const request = Buffer.alloc(20);
  request.writeUInt16BE(0x0001, 0);
  request.writeUInt32BE(COOKIE, 4);
  crypto.randomFillSync(request, 8, 12);
  const socket = dgram.createSocket('udp4');
  return new Promise(resolve => {
    const finish = ok => { clearTimeout(timer); socket.close(); resolve({ ok }); };
    const timer = setTimeout(() => finish(false), TIMEOUT);
    socket.once('error', () => finish(false));
    socket.on('message', (reply, peer) => {
      if (peer.address !== address || peer.port !== port || reply.length < 20 ||
          reply.readUInt32BE(4) !== COOKIE || !reply.subarray(8, 20).equals(request.subarray(8))) return;
      finish(reply.readUInt16BE(0) === 0x0101);
    });
    socket.send(request, port, address);
  });
}

async function measure(label, check) {
  const started = performance.now();
  let result;
  try {
    result = await check();
  } catch {
    result = { ok: false };
  }
  return { ...result, label, ms: Math.round(performance.now() - started) };
}

async function run(env = process.env, probes = { http, signaling, stun }) {
  const site = endpoint(env.DISCORDIA_WEB_URL);
  const supabase = endpoint(env.DISCORDIA_SUPABASE_URL);
  const livekit = endpoint(env.DISCORDIA_LIVEKIT_URL, 'wss:');
  const key = env.DISCORDIA_SUPABASE_KEY || '';
  let anon = false;
  try { anon = JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role === 'anon'; } catch {}
  if (!/^sb_publishable_[\w-]+$/.test(key) && !anon) throw new Error('Use uma chave pública Supabase.');
  const headers = { apikey: key };
  const tls = new URL(livekit);
  tls.protocol = 'https:';
  const checks = [
    ['Hospedagem HTTPS', () => probes.http(site)],
    ['Supabase API (HEAD)', () => probes.http(new URL('/rest/v1/servers?select=id&limit=0', supabase), headers, 'HEAD')],
    ['Supabase banco (SELECT sem registros)', () => probes.http(new URL('/rest/v1/servers?select=id&limit=0', supabase), headers)],
    ['Supabase Auth (configuração pública)', () => probes.http(new URL('/auth/v1/settings', supabase), headers)],
    ['LiveKit HTTPS', () => probes.http(tls)],
    ['LiveKit WSS (sem entrar em sala)', () => probes.signaling(livekit)]
  ];
  if (env.DISCORDIA_STUN) checks.push(['STUN (Binding)', () => probes.stun(env.DISCORDIA_STUN)]);
  return Promise.all(checks.map(([label, check]) => measure(label, check)));
}

async function main() {
  let reports;
  try { reports = await run(); }
  catch {
    console.error('Configuração do monitor incompleta ou inválida. Confira as variáveis e os segredos documentados.');
    process.exitCode = 1;
    return;
  }
  const lines = reports.map(r => {
    const state = r.paused ? 'pausa sinalizada pelo provedor' : r.ok ? (r.limited ? 'alcançável, sem credencial de sala' : 'OK') : 'falha';
    return '- ' + r.label + ' · ' + state + (r.status ? ' · HTTP ' + r.status : '') + ' · ' + r.ms + ' ms';
  });
  const footer = '\n\nToken de sala, TURN, sessão real, quotas e backups exigem os painéis e o roteiro de chamadas. Se STUN não aparece, ele não foi configurado.\n';
  const summary = '# Disponibilidade DISCÓRDIA\n\n' + lines.join('\n') + footer;
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
  const failures = reports.filter(report => !report.ok);
  if (failures.length) {
    if (process.env.GITHUB_ACTIONS === 'true') {
      for (const report of failures) {
        const status = report.paused ? 'pausa informada pelo provedor' : 'indisponível';
        console.error('::error title=Disponibilidade DISCÓRDIA::' + report.label + ' · ' + status);
      }
    }
    process.exitCode = 1;
  }
}

if (require.main === module) main().catch(() => { process.exitCode = 1; });
module.exports = { run };
