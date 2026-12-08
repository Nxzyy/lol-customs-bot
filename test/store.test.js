// Sauvegarde dans Upstash, testée contre une fausse base locale (aucun accès réseau).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

const kv = new Map([['lol-customs:guilds', JSON.stringify({ g1: { roster: [{ name: 'Ruben', level: 7 }] } })]]);
const writes = [];
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', c => (body += c));
  req.on('end', () => {
    res.setHeader('Content-Type', 'application/json');
    if (req.headers.authorization !== 'Bearer secret') {
      res.statusCode = 401;
      return res.end(JSON.stringify({ error: 'Unauthorized' }));
    }
    const [cmd, key, value] = JSON.parse(body);
    if (cmd === 'GET') return res.end(JSON.stringify({ result: kv.get(key) ?? null }));
    if (cmd === 'SET') {
      kv.set(key, value);
      writes.push(value);
      return res.end(JSON.stringify({ result: 'OK' }));
    }
    res.end(JSON.stringify({ error: 'unknown command' }));
  });
});
await new Promise(r => server.listen(0, r));
process.env.UPSTASH_REDIS_REST_URL = `http://127.0.0.1:${server.address().port}/`;
process.env.UPSTASH_REDIS_REST_TOKEN = 'secret';
const store = await import('../src/store.js');

test.after(() => server.close());

test('les elos sont relus depuis la base au démarrage', () => {
  const g = store.getGuild('g1');
  assert.equal(g.roster[0].name, 'Ruben');
  assert.equal(g.roster[0].level, 7);
});

test('une modification est enregistrée dans la base', async () => {
  const g = store.getGuild('g2');
  store.upsertRoster(g, 'Alice', 4);
  await store.flush();
  const saved = JSON.parse(kv.get('lol-customs:guilds'));
  assert.equal(saved.g2.roster[0].name, 'Alice');
  assert.equal(saved.g1.roster[0].name, 'Ruben');
});

test('des sauvegardes rapprochées finissent avec la dernière version', async () => {
  const g = store.getGuild('g3');
  const before = writes.length;
  for (let k = 0; k < 5; k++) {
    store.upsertRoster(g, `J${k}`, k);
    store.flush();
  }
  await store.flush();
  const saved = JSON.parse(kv.get('lol-customs:guilds'));
  assert.equal(saved.g3.roster.length, 5);
  assert.ok(writes.length - before <= 3, `trop d'écritures : ${writes.length - before}`);
});
