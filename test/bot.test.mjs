import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../src/alerts.js';
import { signed } from '../src/discord.js';
import { COMMANDS, reply, suggest } from '../src/commands.js';
import { tick } from '../src/tick.js';

const T = s => Date.parse(s) / 1000, NOW = T('2026-12-15T04:00:10Z'), clone = structuredClone;
const track = () => ({
  days: ['2026-12-13', '2026-12-14'],
  p: { 1: [452000, 472000], 2: [700000, 701000], 3: [null, 430000], 4: [400000, null] },
  n: { 1: ['Beng_ük*rty', 'TEM'], 2: ['LeftOx', 'TEM'], 3: ['새 사람', null], 4: ['x', 'y'] },
  new: [0, 1], gone: [0, 0],
  in: [['2026-11-20', 9, '옛날', 1e8, 1], ['2026-12-14', 10, '@everyone', 413889260, 3545]],
  out: [['2026-12-14', 11, null, 155482568, null]],
});
const terr = () => ({
  ts: T('2026-12-14T05:00:00Z'),
  a: [[501, 'EVL', 'EVIL'], [502, 'era', 'Stormfang'], [503, 'OLD', '']],
  t: [[1, 1, 0, 4, T('2026-12-13T04:30:00Z'), T('2026-12-15T04:30:00Z')], [1, 1, 0, 19, T('2026-12-12T12:00:00Z'), T('2026-12-14T12:00:00Z')],
    [1, 1, 1, 4, 0, 0], [1, 1, 2, 4, T('2026-11-14T12:00:00Z'), T('2026-11-14T12:00:00Z')]],
});
const page = (season, opp) => ({ kvk_matchup: { season, bye: false, war_start: '2026-12-28', us: { located: 931, gov_power: 39859120483 }, opponent: { kid: opp, located: 682, gov_power: 42300781524 } }, throne: { kvk: { won: 3, lost: 7 } } });

// 디스코드와 사이트를 흉내 낸다
function world({ post } = {}) {
  const w = { data: { 'track/3741': track(), 'track/3730': { ...track(), in: [], out: [], p: {} }, 'terr/3741': terr(), 'terr/3730': null, 'kingdoms/3741': page(47, 3729), 'kingdoms/3730': null, 'kingdoms/3729': page(47, 3741), 'kingdoms/3800': page(48, 3741) }, sent: [], map: new Map() };
  w.store = { get: async k => clone(w.map.get(k)), put: async (k, v) => void w.map.set(k, clone(v)), drop: async ks => ks.forEach(k => w.map.delete(k)), list: async p => clone([...w.map].filter(([k]) => k.startsWith(p))) };
  w.env = { JUMP: '2', DISCORD_TOKEN: 't', DISCORD_API: 'http://d', SITE_DATA: 'http://s/', STATS_API: 'http://s/' };
  globalThis.fetch = async (url, o = {}) => {
    if (url.startsWith('http://d')) { const r = post?.(w); if (r) return r; w.sent.push({ path: url.slice(8), ...JSON.parse(o.body) }); return Response.json({ id: '1' }); }
    const v = w.data[url.slice(9).replace('.json', '')];
    return v === 'down' ? new Response('', { status: 503 }) : v ? Response.json(v) : new Response('', { status: 404 });
  };
  return w;
}
const cmd = (name, sub, opts = {}) => ({ guild_id: 'g', channel_id: 'c', data: { name, options: sub ? [{ type: 1, name: sub, options: Object.entries(opts).map(([name, value]) => ({ name, value })) }] : Object.entries(opts).map(([name, value]) => ({ name, value })) } });
const on = async (w, room = {}) => { await w.store.put('room:g', { channel: 'c', kids: [3741, 3730], bears: [], ...room }); };
const texts = w => w.sent.map(s => s.embeds?.[0].title ?? s.content);

test('전투력은 억과 만으로 적는다', () => {
  assert.equal(A.power(413889260), '4억 1,389만');
  assert.equal(A.power(99999999), '1억');
  assert.equal(A.power(57208580), '5,721만');
  assert.equal(A.power(0), '0');
});

test('급상승은 상위 30명 중 앞 날짜 기록이 있는 사람만 고른다', () => {
  const r = A.jumps(track(), 2, '2026-12-13');
  assert.deepEqual(r.map(x => [x.id, x.rank, x.up]), [['1', 2, 20000000]]);
  assert.deepEqual(A.jumps(track(), 2, '2026-12-15'), [], '오래된 자료는 쓰지 않는다');
  const many = { days: ['a', 'b'], p: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [i, [100, 200 - i]])), n: {} };
  assert.equal(A.jumps(many, 2, 'a').length, 30);
});

test('곰 사냥: 지난 시각은 이틀을 더하고, 쉬는 연맹과 묵은 자료는 뺀다', () => {
  const b = A.bears(terr(), NOW);
  assert.deepEqual(b.map(x => [x.tag, x.trap, x.at, x.guess]), [['EVL', 1, T('2026-12-15T04:30:00Z'), false], ['EVL', 2, T('2026-12-16T12:00:00Z'), true]]);
  assert.deepEqual(A.bears(terr(), NOW + 5 * 86400), []);
  assert.deepEqual(A.bears(null, NOW), []);
});

test('닉네임이 글 모양을 바꾸거나 사람을 부르지 못한다', async () => {
  const d = A.movesEmbed(3741, A.moves(track(), '2026-12-13')).description;
  assert.match(d, /\\@everyone/);
  assert.match(d, /#3545 → #3741/);
  assert.match(d, /ID 11.*옮긴 왕국 확인 중/);
  assert.doesNotMatch(d, /옛날/);
  const w = world(); await on(w, { bears: [[3741, 501, 'EVL']] }); await tick(w.env, w.store, NOW);
  assert.deepEqual(w.sent[0].allowed_mentions, { parse: [] });
});

test('처음에는 기준만 잡고, 그 뒤 새로 생긴 일만 한 번 보낸다', async () => {
  const w = world(); await on(w);
  await tick(w.env, w.store, NOW); assert.deepEqual(w.sent, []);
  w.data['track/3741'].out.push(['2026-12-15', 12, 'Dr Sumuw', 413152229, 3755]);
  w.data['track/3741'].days.push('2026-12-15'); for (const k in w.data['track/3741'].p) w.data['track/3741'].p[k].push(k === '2' ? 750000 : w.data['track/3741'].p[k][1]);
  await tick(w.env, w.store, NOW + 300); assert.deepEqual(w.sent, [], '변화는 15분마다 본다');
  await tick(w.env, w.store, NOW + 900);
  assert.deepEqual(texts(w), ['🚚 왕국 #3741 들어온 유저·나간 유저', '📈 왕국 #3741 전투력 급상승']);
  assert.doesNotMatch(w.sent[0].embeds[0].description, /everyone/);
  await tick(w.env, w.store, NOW + 1800); assert.equal(w.sent.length, 2);
});

test('곰 사냥 30분 전에 한 번만 알리고, 몇 분 고쳐져도 다시 알리지 않는다', async () => {
  const w = world(); await on(w, { bears: [[3741, 501, 'EVL']] });
  await tick(w.env, w.store, T('2026-12-15T03:55:05Z')); assert.equal(w.sent.length, 0);
  await tick(w.env, w.store, T('2026-12-15T04:00:05Z')); assert.deepEqual(texts(w), ['🐻 [EVL] 사냥 함정 1 곰 사냥이 곧 시작됩니다']);
  w.data['terr/3741'].t[0][5] += 300;
  for (let m = 5; m < 40; m += 5) await tick(w.env, w.store, T('2026-12-15T04:00:05Z') + m * 60);
  assert.equal(w.sent.length, 1);
});

test('SvS 상대가 바뀌면 비교를 올린다', async () => {
  const w = world(); await on(w);
  await tick(w.env, w.store, NOW + 300); assert.equal(w.sent.length, 0);
  w.data['kingdoms/3741'] = page(48, 3800);
  await tick(w.env, w.store, NOW + 3900); await tick(w.env, w.store, NOW + 7500);
  assert.deepEqual(texts(w), ['⚔️ SvS 시즌 48: 왕국 #3741 대 #3800']);
  assert.match(w.sent[0].embeds[0].description, /🟦 \*\*활동 유저\*\* 931명 대 682명\n🟥 \*\*영주 전투력\*\* 398\.6억 대 423\.0억/);
  w.data['kingdoms/3741'] = { kvk_matchup: { season: 49, bye: true } };
  await tick(w.env, w.store, NOW + 11100); assert.equal(texts(w)[1], '⚔️ SvS 시즌 49: 왕국 #3741 대 부전승');
});

test('보내기에 실패하면 다음에 다시 보내고, 한 가지가 막혀도 나머지는 보낸다', async () => {
  let fail = false;
  const w = world({ post: () => fail && new Response('{"message":"Missing Permissions","code":50013}', { status: 403 }) });
  await on(w, { bears: [[3741, 501, 'EVL']] }); fail = true;
  await tick(w.env, w.store, NOW); assert.equal(w.map.get('sent:g').err.text, '디스코드 403 50013 Missing Permissions');
  fail = false; w.data['track/3741'] = 'down';
  await tick(w.env, w.store, NOW + 300); assert.equal(w.sent.length, 1); assert.equal(w.map.get('sent:g').err, undefined);
});

test('명령어로 켜고, 연맹을 고르고, 끈다', async () => {
  const w = world(), run = async (...a) => (await reply(w.env, w.store, cmd(...a), NOW)).content;
  assert.match(await run('곰사냥', '추가', { 연맹: 'EVL' }), /먼저/);
  assert.match(await run('알림', '켜기', { 왕국: '3741 9999' }), /#9999 자료를 찾지 못했습니다/);
  assert.match(await run('알림', '켜기'), /왕국 번호를 입력하세요/); assert.equal(w.map.size, 0);
  assert.match(await run('알림', '켜기', { 왕국: '우리 왕국' }), /왕국 번호를 입력하세요/);
  assert.match(await run('알림', '켜기', { 왕국: '3741 3730' }), /알림을 켰습니다/);
  assert.equal(w.sent[0].path, '/channels/c/messages');
  const list = await suggest(w.env, w.store, cmd('곰사냥', '추가', { 연맹: 'ev' }), NOW);
  assert.deepEqual(list.map(x => x.value), ['3741:501']); assert.match(list[0].name, /함정 1 12\/15 13:30/);
  assert.match(await run('곰사냥', '추가', { 연맹: '3741:501' }), /30분 전에 알립니다/);
  assert.match(await run('곰사냥', '추가', { 연맹: 'EVL' }), /이미 추가한/);
  assert.match(await run('알림', '상태'), /\[EVL\] #3741: 함정 1 .*함정 2 .*\(예상\)/);
  await run('알림', '켜기', { 왕국: '3741' });
  assert.equal(w.map.get('room:g').bears.length, 1, '왕국을 바꿔도 고른 연맹은 남는다');
  assert.match(await run('곰사냥', '빼기', { 연맹: '3741:501' }), /뺐습니다/);
  assert.match(await run('알림', '끄기'), /껐습니다/); assert.equal(w.map.size, 0);
});

test('변화와 svs 는 왕국을 적거나 알림을 켜 두면 답하고, 아니면 왕국을 묻는다', async () => {
  const w = world();
  for (const name of ['변화', 'svs']) assert.match((await reply(w.env, w.store, cmd(name, null), NOW)).content, /왕국 번호를 입력하세요/);
  assert.equal((await reply(w.env, w.store, cmd('변화', null, { 왕국: 3741 }), NOW)).embeds.length, 2);
  await on(w); assert.equal((await reply(w.env, w.store, cmd('변화', null), NOW)).embeds.length, 2);
  assert.match((await reply(w.env, w.store, cmd('svs', null), NOW)).embeds[0].title, /#3741/);
  assert.match((await reply(w.env, w.store, cmd('svs', null, { 왕국: 3741 }), NOW)).embeds[0].title, /#3741 대 #3729/);
  assert.match((await reply(w.env, w.store, cmd('svs', null, { 왕국: 5 }), NOW)).content, /찾지 못했습니다/);
});

test('글이 디스코드 길이 제한을 넘지 않는다', async () => {
  const w = world(), t = track(), name = '*_'.repeat(8);
  t.in = Array.from({ length: 800 }, (_, i) => ['2026-12-15', 1e8 + i, name, 4e8 + i, 3545]); t.out = t.in; t.n[1] = [name, 'TEM'];
  for (const k of [3741, 3730, 3722]) w.data['track/' + k] = t;
  await on(w, { kids: [3741, 3730, 3722] });
  const { embeds } = await reply(w.env, w.store, cmd('변화', null), NOW);
  assert.ok(embeds.reduce((s, e) => s + e.title.length + e.description.length, 0) <= 6000);
  assert.ok(A.movesEmbed(3741, A.moves(t, '2026-12-14')).description.length <= 4096);
});

test('명령어 모양이 디스코드 규칙에 맞는다', () => {
  const walk = o => { assert.match(o.name, /^[-_\p{L}\p{N}]{1,32}$/u); assert.ok(o.description.length <= 100); o.options?.forEach(walk); };
  COMMANDS.forEach(walk);
  const start = COMMANDS[0].options[0].options; assert.deepEqual(start.map(o => [o.name, !!o.required]), [['왕국', true], ['채널', false]], '꼭 적는 칸이 앞에 와야 한다');
});

test('서명이 맞지 않는 요청은 받지 않는다', async () => {
  const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const hex = b => Buffer.from(b).toString('hex'), pub = hex(await crypto.subtle.exportKey('raw', publicKey));
  const sig = hex(await crypto.subtle.sign('Ed25519', privateKey, Buffer.from('1{}')));
  const req = h => new Request('http://x', { method: 'POST', headers: h });
  assert.equal(await signed(req({ 'X-Signature-Ed25519': sig, 'X-Signature-Timestamp': '1' }), '{}', pub), true);
  assert.equal(await signed(req({ 'X-Signature-Ed25519': sig, 'X-Signature-Timestamp': '2' }), '{}', pub), false);
  assert.equal(await signed(req({}), '{}', pub), false);
});
