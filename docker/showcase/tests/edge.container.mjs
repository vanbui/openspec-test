#!/usr/bin/env node
// Sends requests through the committed Demo edge file in a real Caddy container, with stub consoles behind it.
// Needs Docker and nothing else; a .localhost domain makes Caddy use its internal certificates.
//
//   node docker/showcase/tests/edge.container.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { request } from 'node:https';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { CADDY_IMAGE } from '../../../infra/demo/lib.mjs';

const CADDYFILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../Caddyfile.demo');
const DOMAIN = 'edge.localhost';
const PASSWORD = randomBytes(12).toString('hex');
const id = `idambox-edge-test-${randomBytes(4).toString('hex')}`;
const docker = (args, input) => execFileSync('docker', args, { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'inherit'] }).trim();

// Every upstream is one stub that reads the body, then says which headers reached it.
const STUB = `:1337, :8080, :3000, :3001, :8025 {
	request_body {
		max_size 600MiB
	}
	respond "reached auth=[{http.request.header.Authorization}] {http.request.body}" 200
}`;

function send(host, target, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const call = request({ host: '127.0.0.1', port, servername: `${host}.${DOMAIN}`, path: target, method, rejectUnauthorized: false,
      headers: { host: `${host}.${DOMAIN}`, ...(body ? { 'content-length': body.length } : {}), ...headers } }, response => {
      let text = '';
      response.on('data', chunk => { if (text.length < 200) text += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, text }));
    });
    call.on('error', reject);
    call.end(body);
  });
}

const gate = { authorization: `Basic ${Buffer.from(`presenter:${PASSWORD}`).toString('base64')}` };
const bearer = { authorization: 'Bearer x' };
let port;

async function status(host, target, expected, options) {
  const answer = await send(host, target, options);
  assert.equal(answer.status, expected, `${options?.method ?? 'GET'} ${host} ${target} ${Object.values(options?.headers ?? {})[0]?.split(' ')[0] ?? 'no header'}`);
  return answer;
}

try {
  const hash = docker(['run', '--rm', '-i', CADDY_IMAGE, 'caddy', 'hash-password'], `${PASSWORD}\n`);
  docker(['network', 'create', id]);
  docker(['run', '-d', '--name', `${id}-stub`, '--network', id, ...['idambox-backend', 'keycloak', 'idambox-csrm', 'idambox-lms', 'mailpit', 'midpoint_server']
    .flatMap(alias => ['--network-alias', alias]), '-e', `STUB=${STUB}`, CADDY_IMAGE, 'sh', '-c', 'echo "$STUB" > /tmp/Caddyfile && caddy run --config /tmp/Caddyfile']);
  docker(['run', '-d', '--name', `${id}-edge`, '--network', id, '-p', '127.0.0.1::443', '-v', `${CADDYFILE}:/etc/caddy/Caddyfile:ro`,
    '-e', `IDAMBOX_DOMAIN=${DOMAIN}`, '-e', 'CONSOLE_GATE_USER=presenter', '-e', `CONSOLE_GATE_HASH=${hash}`, CADDY_IMAGE]);
  port = Number(docker(['port', `${id}-edge`, '443/tcp']).split(':').at(-1));
  for (let attempt = 0; ; attempt += 1) {
    try { await send('csrm', '/'); break; } catch (error) { if (attempt > 40) throw error; await delay(500); }
  }

  // Nobody registers the first administrator or reaches SCIM, whatever they send.
  for (const target of ['/admin/register-admin', '/admin/register-admin/', '/ADMIN/Register-Admin', '/admin/register-admin?x=1', '/admin/%72egister-admin',
    '//admin/register-admin', '/admin//register-admin', '/admin/./register-admin', '/admin/x/../register-admin', '/scim', '/scim/v2/Users', '/SCIM/v2/Users', '/%73cim/v2/Users']) {
    for (const headers of [{}, bearer, gate]) await status('api', target, 404, { method: 'POST', headers });
  }
  // A console's sign-in needs the gate; a Bearer header does not open it.
  for (const target of ['/admin', '/admin/login', '/admin/login/', '/Admin/LOGIN', '/admin/register', '/admin/forgot-password', '/admin/reset-password', '/admin/registration-info?registrationToken=x']) {
    await status('api', target, 401);
    assert.match((await status('api', target, 200, { headers: gate })).text, /reached auth=\[\]/);
  }
  for (const target of ['/admin/login', '/admin/login/', '/admin/%6Cogin', '/admin//login', '/admin/register', '/admin/forgot-password', '/admin/reset-password']) {
    await status('api', target, 401, { method: 'POST', headers: bearer });
  }
  for (const target of ['/realms/master', '/realms/master/protocol/openid-connect/token', '/realms/MASTER/protocol/openid-connect/token', '/realms/%6Daster/account', '//realms/master/x', '/realms/idambox/../master/account']) {
    await status('auth', target, 401, { method: 'POST' });
    await status('auth', target, 401, { method: 'POST', headers: bearer });
    await status('auth', target, 200, { method: 'POST', headers: gate });
  }
  await status('auth', '/admin/', 401);
  for (const host of ['midpoint', 'mail']) { await status(host, '/midpoint/', 401); await status(host, '/midpoint/', 401, { headers: bearer }); }
  // What has to stay open does: the product, its sign-in, and the consoles' own token calls.
  await status('csrm', '/', 200);
  await status('lms', '/', 200);
  await status('api', '/api/v1/lms/enrolments', 200, { method: 'POST' });
  await status('auth', '/realms/idambox/protocol/openid-connect/auth', 200);
  for (const [host, target] of [['api', '/admin/users/me'], ['api', '/upload/files'], ['auth', '/admin/realms/idambox'], ['auth', '/admin/master/console/whoami']]) {
    assert.match((await status(host, target, 200, { headers: bearer })).text, /reached auth=\[Bearer x\]/);
  }
  // Body limits.
  const mib = count => Buffer.alloc(count * 1024 * 1024, 97);
  for (const [host, target, allowed, refused] of [['csrm', '/app/requests/new', 26, 28], ['csrm', '/app/requests/a1/edit', 26, 28], ['csrm', '/app/review/requests/a1', 26, 28],
    ['csrm', '/app/requests', 5, 7], ['csrm', '/app/requests/a1/other', 5, 7], ['lms', '/app', 3, 5], ['api', '/api/v1/x', 5, 7], ['api', '/lms/offline-exams/recognize', 50, 52]]) {
    await status(host, target, 200, { method: 'POST', body: mib(allowed) });
    await status(host, target, 413, { method: 'POST', body: mib(refused) });
  }
  await status('auth', '/realms/idambox/x', 413, { method: 'POST', body: mib(2) });
  await status('api', '/upload', 200, { method: 'POST', body: mib(60), headers: bearer });
  console.log('edge: every check passed');
} finally {
  for (const name of [`${id}-edge`, `${id}-stub`]) { try { docker(['rm', '-f', '-v', name]); } catch { /* never started */ } }
  try { docker(['network', 'rm', id]); } catch { /* never created */ }
}
