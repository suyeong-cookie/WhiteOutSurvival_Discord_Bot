import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../src/alerts.js';
import { signed } from '../src/discord.js';
import { COMMANDS, reply, suggest } from '../src/commands.js';
import { LANGS, TEXT, power } from '../src/text.js';
import { tick } from '../src/tick.js';
import { form, open, panel } from '../src/ask.js';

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
// 같은 자료의 원본 모양
const raw = d => d?.t ? { v: 1, ts: d.ts, a: d.a.map(([id, tag, name]) => [id, tag, 4, 4, name, '']), t: d.t.map(([x, y, i, type, last, next]) => [x, y, i, type, 0, last, 0, 0, next]) } : d;
const page = (season, opp) => ({ kvk_matchup: { season, bye: false, war_start: '2026-12-28', us: { located: 931, gov_power: 39859120483 }, opponent: { kid: opp, located: 682, gov_power: 42300781524 } }, throne: { kvk: { won: 3, lost: 7 } } });

// 디스코드와 사이트를 흉내 낸다
function world({ post } = {}) {
  const w = { calls: 0, data: { 'track/3741': track(), 'track/3730': { ...track(), in: [], out: [], p: {} }, 'terr/3741': terr(), 'terr/3730': null, 'kingdoms/3741': page(47, 3729), 'kingdoms/3730': null, 'kingdoms/3729': page(47, 3741), 'kingdoms/3800': page(48, 3741) }, sent: [], map: new Map() };
  w.store = { get: async k => clone(w.map.get(k)), put: async (k, v) => void w.map.set(k, clone(v)), drop: async ks => ks.forEach(k => w.map.delete(k)), list: async p => clone([...w.map].filter(([k]) => k.startsWith(p))) };
  w.env = { JUMP: '2', DISCORD_TOKEN: 't', DISCORD_API: 'http://d', SITE_DATA: 'http://s/', STATS_API: 'http://s/', GIFT_WIKI: 'http://wiki', GIFT_RSS: 'http://rss' };
  globalThis.fetch = async (url, o = {}) => {
    w.calls++;
    if (url.startsWith('http://d')) { const r = post?.(w); if (r) return r; w.sent.push({ path: url.slice(8), ...JSON.parse(o.body) }); return Response.json({ id: '1' }); }
    const q = url.match(/(?:kingdoms\/(\d+)\?|map\?kid=(\d+))/); // 질문 창이 쓰는 연맹 목록과 지도
    if (q) { const d = w.data[q[1] ? 'list/' + q[1] : 'cities/' + q[2]]; return d === 'down' ? new Response('', { status: 503 }) : d ? Response.json(d) : new Response('', { status: 404 }); }
    const al = url.match(/\/alliances\/(\d+)$/)?.[1]; // 연맹 상세는 연맹원까지 1.5MB 라서 앞부분만 읽어야 한다
    if (al) { const d = w.data['detail/' + al]; return d ? new Response(`{"ok": true, "alliance": ${JSON.stringify(d)}, "members": [${'{"a":1},'.repeat(5e5)} 끊긴 자료`) : new Response('', { status: 404 }); }
    if (url.startsWith('http://wiki') || url.startsWith('http://rss')) { // 기프트 코드. 시험에서 정하지 않으면 코드가 없는 날
      const c = w[url.slice(7)] ?? [];
      if (c === 'down') return new Response('', { status: 503 });
      return new Response(url.startsWith('http://wiki') ? `<b class="article-copyable">본문</b><ul class="gift-code-list">${c.map(x => `<li><span class="article-copyable">${x}</span><button>Copy</button></li>`).join('')}</ul><span class="article-copyable">12345</span>`
        : `<rss><channel><title>Whiteout Survival Gift Codes</title>${c.map(x => `<item>\n <title>${x}</title><link>https://x</link><guid isPermaLink="false">${x}</guid></item>`).join('')}</channel></rss>`);
    }
    const kid = url.match(/alliance-layer\?kid=(\d+)/)?.[1], v = kid ? raw(w.data['terr/' + kid]) : w.data[url.slice(9).replace('.json', '')];
    return v === 'down' ? new Response('', { status: 503 }) : v ? Response.json(v) : new Response('', { status: 404 });
  };
  return w;
}
const cmd = (name, sub, opts = {}, locale = 'ko') => ({ guild_id: 'g', channel_id: 'c', locale, data: { name, options: sub ? [{ type: 1, name: sub, options: Object.entries(opts).map(([name, value]) => ({ name, value })) }] : Object.entries(opts).map(([name, value]) => ({ name, value })) } });
const on = async (w, room = {}) => { await w.store.put('room:g', { channel: 'c', kids: [3741, 3730], lang: 'ko', bears: [], ...room }); };
const texts = w => w.sent.map(s => s.embeds?.[0].title ?? s.content);

test('전투력은 억과 만으로 적는다', () => {
  assert.equal(power('ko', 413889260), '4억 1,389만');
  assert.equal(power('ko', 99999999), '1억');
  assert.equal(power('ko', 57208580), '5,721만');
  assert.equal(power('ko', 0), '0');
  assert.deepEqual([39859120483, 413889260, 18900000, 5400].map(n => power('en', n)), ['39.86B', '413.9M', '18.90M', '5.40K']);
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
  const d = A.movesEmbed('ko', 3741, A.moves(track(), '2026-12-13')).description;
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
  w.data['terr/3741'].t[0][5] += 300; w.map.delete('terr:3741');
  for (let m = 5; m < 40; m += 5) await tick(w.env, w.store, T('2026-12-15T04:00:05Z') + m * 60);
  assert.equal(w.sent.length, 1);
});

test('SvS 상대가 바뀌면 비교를 올린다', async () => {
  const w = world(); await on(w);
  await tick(w.env, w.store, NOW + 2700); assert.equal(w.sent.length, 0);
  w.data['kingdoms/3741'] = page(48, 3800);
  await tick(w.env, w.store, NOW + 6300); await tick(w.env, w.store, NOW + 9900);
  assert.deepEqual(texts(w), ['⚔️ SvS 시즌 48: 왕국 #3741 대 #3800']);
  assert.match(w.sent[0].embeds[0].description, /🟦 \*\*활동 유저\*\* 931명 대 682명\n🟥 \*\*영주 전투력\*\* 398\.6억 대 423\.0억/);
  w.data['kingdoms/3741'] = { kvk_matchup: { season: 49, bye: true } };
  await tick(w.env, w.store, NOW + 13500); assert.equal(texts(w)[1], '⚔️ SvS 시즌 49: 왕국 #3741 대 부전승');
});

test('보내기에 실패하면 다음에 다시 보내고, 한 가지가 막혀도 나머지는 보낸다', async () => {
  let fail = false;
  const w = world({ post: () => fail && new Response('{"message":"Missing Permissions","code":50013}', { status: 403 }) });
  await on(w, { bears: [[3741, 501, 'EVL']] }); fail = true;
  await tick(w.env, w.store, NOW); assert.equal(w.map.get('sent:g').err.text, '디스코드 403 50013 Missing Permissions');
  fail = false; w.data['track/3741'] = 'down';
  await tick(w.env, w.store, NOW + 300); assert.equal(w.sent.length, 1); assert.equal(w.map.get('sent:g').err, undefined);
});

test('디스코드 서버가 많아도 한 번에 부를 수 있는 횟수를 넘지 않고, 밀린 알림은 다음 실행에서 보낸다', async () => {
  const w = world(), n = 30, start = T('2026-12-15T04:00:05Z');
  for (let i = 0; i < n; i++) { w.data['terr/' + (4000 + i)] = terr(); w.data['track/' + (4000 + i)] = track(); await w.store.put('room:' + i, { channel: 'c' + i, kids: [4000 + i], bears: [[4000 + i, 501, 'EVL']] }); }
  for (let k = 0; k < 5; k++) { w.calls = 0; await tick(w.env, w.store, start + k * 300); assert.ok(w.calls <= 48, `${w.calls}회`); }
  assert.equal(new Set(w.sent.map(s => s.path)).size, n); assert.equal(w.sent.length, n, '한 곳에 한 번씩');
});

test('곰 사냥 자료는 1시간에 한 번만 받고, 사이트가 멈춰도 받아 둔 자료로 알린다', async () => {
  const w = world(); await on(w, { kids: [3741], bears: [[3741, 501, 'EVL']] });
  await tick(w.env, w.store, T('2026-12-15T02:50:05Z')); w.data['terr/3741'] = 'down';
  w.calls = 0; await tick(w.env, w.store, T('2026-12-15T02:55:05Z')); assert.equal(w.calls, 0);
  await tick(w.env, w.store, T('2026-12-15T04:00:05Z')); assert.equal(w.sent.length, 1);
});

test('사흘 동안 글을 쓸 수 없는 채널은 정리한다', async () => {
  const w = world({ post: () => new Response('{"message":"Unknown Channel","code":10003}', { status: 404 }) });
  await on(w, { kids: [3741], bears: [[3741, 501, 'EVL']] });
  const go = async t => { w.map.delete('terr:3741'); const d = terr(); d.ts = t - 3600; d.t[0][5] = Math.floor(t) + 1200; w.data['terr/3741'] = d; await tick(w.env, w.store, t); };
  await go(NOW); await go(NOW + 2 * 86400); assert.ok(w.map.has('room:g'));
  await go(NOW + 3 * 86400 + 600); assert.ok(!w.map.has('room:g')); assert.ok(!w.map.has('sent:g'));
});

test('명령어로 켜고, 연맹을 고르고, 끈다', async () => {
  const w = world(), run = async (...a) => (await reply(w.env, w.store, cmd(...a), NOW)).content;
  assert.match(await run('bear', 'add', { alliance: 'EVL' }), /먼저/);
  assert.match(await run('alerts', 'on', { states: '3741 9999' }), /#9999 자료를 찾지 못했습니다/);
  assert.match(await run('alerts', 'on'), /왕국 번호를 입력하세요/); assert.equal(w.map.size, 0);
  assert.match(await run('alerts', 'on', { states: '우리 왕국' }), /왕국 번호를 입력하세요/);
  assert.match(await run('alerts', 'on', { states: '3741 3730' }), /알림을 켰습니다/);
  assert.equal(w.sent[0].path, '/channels/c/messages');
  const list = await suggest(w.env, w.store, cmd('bear', 'add', { alliance: 'ev' }), NOW);
  assert.deepEqual(list.map(x => x.value), ['3741:501']); assert.match(list[0].name, /함정 1 12\/15 04:30/);
  assert.match(await run('bear', 'add', { alliance: '3741:501' }), /30분 전에 알립니다/);
  await run('bear', 'add', { alliance: 'EVL' }); assert.equal(w.map.get('room:g').bears.length, 1, '같은 연맹은 한 번만');
  assert.match(await run('bear', 'add', { alliance: '없는연맹' }), /목록에서 연맹을 골라/);
  assert.match(await run('alerts', 'status'), /\[EVL\] #3741: 함정 1 .*함정 2 .*\(예상\)/);
  await run('alerts', 'on', { states: '3741' });
  assert.equal(w.map.get('room:g').bears.length, 1, '왕국을 바꿔도 고른 연맹은 남는다');
  assert.match(await run('bear', 'remove', { alliance: '3741:501' }), /뺐습니다/);
  assert.match(await run('alerts', 'off'), /껐습니다/); assert.equal(w.map.size, 0);
});

test('변화와 svs 는 왕국을 적거나 알림을 켜 두면 답하고, 아니면 왕국을 묻는다', async () => {
  const w = world();
  for (const name of ['changes', 'svs']) assert.match((await reply(w.env, w.store, cmd(name, null), NOW)).content, /왕국 번호를 입력하세요/);
  assert.equal((await reply(w.env, w.store, cmd('changes', null, { state: 3741 }), NOW)).embeds.length, 2);
  await on(w); assert.equal((await reply(w.env, w.store, cmd('changes', null), NOW)).embeds.length, 2);
  assert.match((await reply(w.env, w.store, cmd('svs', null), NOW)).embeds[0].title, /#3741/);
  assert.match((await reply(w.env, w.store, cmd('svs', null, { state: 3741 }), NOW)).embeds[0].title, /#3741 대 #3729/);
  assert.match((await reply(w.env, w.store, cmd('svs', null, { state: 5 }), NOW)).content, /찾지 못했습니다/);
});

test('글이 디스코드 길이 제한을 넘지 않는다', async () => {
  const w = world(), t = track(), name = '*_'.repeat(8);
  t.in = Array.from({ length: 800 }, (_, i) => ['2026-12-15', 1e8 + i, name, 4e8 + i, 3545]); t.out = t.in; t.n[1] = [name, 'TEM'];
  for (const k of [3741, 3730, 3722]) w.data['track/' + k] = t;
  await on(w, { kids: [3741, 3730, 3722] });
  const { embeds } = await reply(w.env, w.store, cmd('changes', null), NOW);
  assert.ok(embeds.reduce((s, e) => s + e.title.length + e.description.length, 0) <= 6000);
  assert.ok(A.movesEmbed('ko', 3741, A.moves(t, '2026-12-14')).description.length <= 4096);
});

test('명령어 모양이 디스코드 규칙에 맞는다', () => {
  const names = o => [o.name, ...Object.values(o.name_localizations || {})], texts = o => [o.description, ...Object.values(o.description_localizations || {})];
  const walk = o => { names(o).forEach(n => assert.match(n, /^[-_\p{Ll}\p{Lo}\p{N}]{1,32}$/u)); texts(o).forEach(d => assert.ok(d.length >= 1 && d.length <= 100, d)); assert.ok((o.choices || []).length <= 25); o.options?.forEach(walk); };
  COMMANDS.forEach(walk);
  const start = COMMANDS[0].options[0].options; assert.deepEqual(start.map(o => [o.name, !!o.required]), [['states', true], ['channel', false], ['language', false]], '꼭 적는 칸이 앞에 와야 한다');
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

test('모든 언어에 같은 문장이 빠짐없이 있다', () => {
  assert.deepEqual(Object.keys(TEXT), Object.keys(LANGS)); assert.equal(Object.keys(LANGS).length, 16);
  const blanks = s => (s.match(/\{\w+\}/g) || []).sort();
  for (const [lang, words] of Object.entries(TEXT)) {
    assert.deepEqual(Object.keys(words), Object.keys(TEXT.ko), lang);
    for (const k in words) { assert.deepEqual(blanks(words[k]), blanks(TEXT.ko[k]), `${lang} ${k}`); if (lang !== 'ko') assert.doesNotMatch(words[k], /[가-힣]/, `${lang} ${k}`); }
  }
});

test('알림은 채널 언어로, 설정 답은 입력한 사람의 언어로 나온다', async () => {
  const w = world(), run = async (name, sub, o, locale) => reply(w.env, w.store, cmd(name, sub, o, locale), NOW);
  assert.match((await run('alerts', 'on', { states: '3741', language: 'ja' }, 'ko')).content, /알림을 켰습니다/);
  assert.match(w.sent[0].content, /このチャンネルに王国 #3741/);
  await run('bear', 'add', { alliance: 'EVL' }, 'ko'); await tick(w.env, w.store, NOW);
  assert.match(w.sent[1].embeds[0].title, /まもなく熊狩り/);
  assert.match((await run('alerts', 'language', { language: 'ar' }, 'en-US')).content, /posted in العربية/);
  assert.match((await run('changes', null, {}, 'ko')).embeds[0].title, /المملكة #3741/);
  assert.match((await run('alerts', 'status', {}, 'de')).content, /\*\*Sprache\*\* العربية/);
  assert.equal(w.map.get('room:g').bears.length, 1, '언어를 바꿔도 나머지 설정은 남는다');
  await run('alerts', 'on', { states: '3741' }, 'ko'); assert.equal(w.map.get('room:g').lang, 'ar', '다시 켤 때 언어를 안 적으면 쓰던 언어');
});

test('어느 언어에서도 글과 자동 완성이 길이 제한 안에 든다', async () => {
  const w = world(), tr = track(), name = '*_'.repeat(8); tr.n[1] = [name, 'TEM'];
  tr.in = tr.out = Array.from({ length: 800 }, (_, i) => ['2026-12-15', 1e8 + i, name, 4e8 + i, i % 2 ? 3545 : null]);
  for (const k of [3741, 3730, 3722]) w.data['track/' + k] = tr;
  for (const lang in LANGS) {
    await on(w, { kids: [3741, 3730, 3722], lang });
    const { embeds } = await reply(w.env, w.store, cmd('changes', null), NOW), size = e => e.title.length + e.description.length + (e.footer?.text.length || 0);
    assert.ok(embeds.reduce((s, e) => s + size(e), 0) <= 6000, lang);
    for (const e of [A.movesEmbed(lang, 3741, A.moves(tr, '2026-12-14')), A.svsEmbed(lang, 3741, A.match(page(48, 3800)), page(48, 3800), page(48, 3741)), A.bearEmbed(lang, 3741, { tag: 'EVL', trap: 1, at: 1, guess: true })]) { assert.ok(e.description.length <= 4096 && e.title.length <= 256, lang); assert.doesNotMatch(JSON.stringify(e), /undefined|\{\w+\}/, lang); }
    if (lang !== 'ar') for (const c of await suggest(w.env, w.store, cmd('bear', 'add', { alliance: '' }, { en: 'en-US', es: 'es-ES', pt: 'pt-BR' }[lang] || lang), NOW)) assert.ok(c.name.length <= 100);
  }
});

test('언어를 고를 수 없던 때에 켠 채널은 한국어로 이어진다', async () => {
  const w = world(); await on(w, { lang: undefined, bears: [[3741, 501, 'EVL']] });
  await tick(w.env, w.store, NOW);
  assert.match(w.sent.find(s => /EVL/.test(s.embeds[0].title)).embeds[0].title, /곰 사냥이 곧/);
  assert.match((await reply(w.env, w.store, cmd('alerts', 'status', {}, 'en-US'), NOW)).content, /\*\*Language\*\* 한국어/);
});

test('곰 사냥 시각은 원본에서 읽고, 원본이 안 되면 사이트 자료를 쓴다', async () => {
  const w = world(), plain = globalThis.fetch, urls = []; await on(w, { kids: [3741] });
  const names = async () => (await suggest(w.env, w.store, cmd('bear', 'add', { alliance: 'ev' }), NOW)).map(c => c.value);
  globalThis.fetch = (u, o) => { urls.push(u); return plain(u, o); };
  assert.deepEqual(await names(), ['3741:501']); assert.deepEqual(urls, ['http://s/map/alliance-layer?kid=3741']);
  globalThis.fetch = (u, o) => u.includes('alliance-layer') ? Promise.resolve(new Response('', { status: 503 })) : plain(u, o);
  assert.deepEqual(await names(), ['3741:501']);
  globalThis.fetch = (u, o) => u.includes('alliance-layer') ? Promise.resolve(Response.json({ ok: false })) : plain(u, o);
  assert.deepEqual(await names(), ['3741:501']);
});

const people10 = Array.from({ length: 14 }, (_, i) => ({ nick_name: `*유저${i}`, power: 1e8 + i * 1e6, aid: i < 12 ? 501 : 502 }));
const asked = () => { const w = world(); w.data['list/3741'] = { alliances: [[501, 'EVL', 'EVIL'], [502, 'era', 'Stormfang'], [503, 'ERA', 'NewEra']].map(([aid, abbr, name], i) => ({ aid, abbr, name, power: 3e10 / (i + 1), rank: i + 1, member_count: 90, member_max: 100, leader_name: 'Aylal_ala' })) }; w.data['cities/3741'] = { stats: { location_updated_at: NOW - 600.5 }, cities: people10 }; return w; };
const submit = (state, tag, topic, lang = 'ko') => ({ type: 5, guild_id: 'g', data: { custom_id: 'ask|' + lang, components: [['state', state], ['tag', tag]].map(([custom_id, value]) => ({ type: 18, component: { type: 4, custom_id, value } })).concat({ type: 18, component: { type: 3, custom_id: 'topic', values: [topic] } }) } });
const press = (custom_id, values) => ({ type: 3, guild_id: 'g', message: {}, data: { custom_id, values } });
const ids = b => b.components.map(r => r.components.map(c => c.custom_id));

test('질문 창: 왕국, 연맹, 궁금한 것을 답하면 바로 알려 주고 버튼으로 다른 것도 본다', async () => {
  const w = asked(), go = i => panel(w.env, i, NOW);
  let b = await go(submit(' #3741 ', '[evl]', 'bear'));
  assert.equal(b.embeds[0].title, '🐻 [EVL] 곰 사냥 시각'); assert.match(b.embeds[0].description, /\*\*함정 1\*\* 2026-12-15 04:30 UTC/);
  assert.deepEqual(ids(b), [['bear', 'top', 'info', 'moves', 'svs'].map(k => `ask|ko|3741|501|${k}`), ['ask|ko|3741||again']]);
  b = await go(press('ask|ko|3741|501|top')); const lines = b.embeds[0].description.split('\n');
  assert.equal(lines.length, 12); assert.match(lines[0], /^1\\\. \*\*\u2068\\\*유저11\u2069\*\* · 1억 1,100만$/); assert.match(lines[11], /<t:\d+:R> 자료/);
  assert.match((await go(press('ask|ko|3741|501|info'))).embeds[0].description, /왕국 1위\n\*\*연맹 전투력\*\* 300억\n\*\*인원\*\* 90 \/ 100\n\*\*맹주\*\*/);
  assert.match((await go(press('ask|ko|3741|501|moves'))).embeds[0].title, /왕국 #3741 들어온 유저/);
  assert.match((await go(press('ask|ko|3741|501|svs'))).embeds[0].title, /#3741 대 #3729/);
  assert.equal((await go(submit('3741', 'era', 'bear'))).embeds[0].description, '다음 곰 사냥 시각이 아직 등록되지 않았습니다.', '대소문자까지 같은 연맹이 먼저다');
});

test('질문 창: 연맹을 비우거나 틀리면 목록에서 고르고, 없는 왕국이면 다시 묻는다', async () => {
  const w = asked(), go = i => panel(w.env, i, NOW), values = b => b.components[0].components[0].options?.map(o => o.value);
  let b = await go(submit('3741', '', 'top')); assert.equal(b.content, '왕국 #3741의 연맹을 골라 주세요.'); assert.deepEqual(values(b), ['501', '502', '503']);
  assert.equal((await go(press(b.components[0].components[0].custom_id, ['502']))).embeds[0].title, '💪 [era] 전투력 상위 10명');
  b = await go(submit('3741', 'Era', 'top')); assert.deepEqual(values(b), ['502', '503'], '대소문자만 다른 연맹이 둘이면 고르게 한다');
  b = await go(submit('3741', 'zz@everyone', 'top')); assert.match(b.content, /\\@everyone.*찾지 못했습니다/); assert.equal(values(b).length, 3);
  for (const bad of ['99999', '왕국', '', '0']) { b = await go(submit(bad, 'EVL', 'top')); assert.match(b.content, /찾지 못했습니다/); assert.deepEqual(b.embeds, []); assert.equal(b.components.length, 1); }
  w.data['list/3741'] = 'down'; await assert.rejects(go(submit('3741', 'EVL', 'top')));
});

test('연맹 정보에 날짜별 변화와 모집 정보를 붙인다', async () => {
  const w = asked(), info = async (lang = 'ko') => (await panel(w.env, press(`ask|${lang}|3741|501|info`), NOW)).embeds[0];
  w.data['ally/3741'] = { days: ['2026-12-08', '2026-12-13', '2026-12-14', '2026-12-15'], a: { 501: ['EVL', 'EVIL', '005', [28000, null, 30500, 30000], [80, null, 91, 90]], 502: ['era', '', '', [1, 1, 1, null], [3, 3, 3, null]] } };
  w.data['detail/501'] = { public_label: 'Apply Only', condition_level: 45, condition_power: 160000000, language_label: 'Korean', manifesto: '"members": [' };
  const e = await info(); assert.equal(e.url.split('#')[1], '/k/3741/a/501');
  assert.equal(e.description.split('\n\n')[1], '**1일 변화** 전투력 -5억 · 인원 -1\n**7일 변화** 전투력 +20억 · 인원 +10');
  assert.equal(e.description.split('\n\n')[2], '**모집 정보**\n가입 방식: 승인 필요\n최소 용광로: FC3 · 최소 전투력: 1억 6,000만\n언어: 한국어');
  w.data['detail/501'] = { public_label: 'Open', condition_level: 1, condition_power: 0, language_label: 'All languages' };
  assert.match((await info()).description, /가입 방식: 바로 가입\n최소 용광로: 1\n언어: 모든 언어$/);
  for (const lang in LANGS) assert.doesNotMatch(JSON.stringify(await info(lang)), /undefined|null|\{\w+\}/, lang);
  delete w.data['ally/3741']; delete w.data['detail/501']; assert.equal((await info()).description.split('\n\n').length, 1, '없는 자료는 빼고 보여 준다');
});

test('질문 창은 채널 언어로 뜨고, 어느 언어에서도 길이 제한 안에 든다', async () => {
  const w = asked(); await on(w, { lang: 'ja' });
  assert.equal((await open(w.store, { type: 2, guild_id: 'g', locale: 'ko', data: { name: 'ask' } })).data.title, TEXT.ja.askTitle);
  assert.equal((await open(w.store, { type: 2, guild_id: 'x', locale: 'ko', data: { name: 'ask' } })).data.title, TEXT.ko.askTitle);
  const again = await open(w.store, press('ask|de|3741||again')); assert.equal(again.data.title, TEXT.de.askTitle); assert.equal(again.data.components[0].component.value, '3741');
  for (const lang in LANGS) {
    const { data } = form(lang); assert.ok(data.title.length <= 45, lang);
    for (const c of data.components) { assert.ok(c.label.length <= 45 && (c.description || '').length <= 100, lang); for (const o of c.component.options || []) assert.ok(o.label.length <= 100); }
    for (const k of ['bear', 'top', 'info', 'moves', 'svs']) {
      const b = await panel(w.env, submit('3741', 'EVL', k, lang), NOW); assert.doesNotMatch(JSON.stringify(b), /undefined|\{\w+\}/, lang + k);
      for (const r of b.components) for (const c of r.components) assert.ok(c.label.length <= 80 && c.custom_id.length <= 100, lang);
    }
  }
});

test('기프트 코드: 따로 설정하지 않아도 새 코드가 나오면 모든 채널에 한 번만 올린다', async () => {
  const w = world(), T10 = 600, gifts = () => w.sent.filter(s => s.embeds?.[0].title.startsWith('🎁')); let now = NOW - NOW % 600;
  await on(w); await w.store.put('room:h', { channel: 'h', kids: [3730], lang: 'en', bears: [] });
  const next = async (n = 1) => { while (n--) await tick(w.env, w.store, now += T10); };
  w.wiki = ['OldCode1']; await next();
  assert.equal(gifts().length, 0, '처음에 이미 있던 코드는 끝났을 수 있어서 보내지 않는다');
  w.wiki = ['NinjaDay', 'OldCode1']; await next(3);
  assert.deepEqual(gifts().map(s => s.path).sort(), ['/channels/c/messages', '/channels/h/messages']);
  const ko = gifts().find(s => s.path.includes('/c/')).embeds[0];
  assert.equal(ko.title, '🎁 새 기프트 코드'); assert.match(ko.description, /```\nNinjaDay\n```/); assert.doesNotMatch(ko.description, /OldCode1/);
  assert.match(gifts().find(s => s.path.includes('/h/')).embeds[0].title, /gift code/i);
  w.rss = ['ninjaday', 'Xmas2026']; await next(3); // 다른 곳에 같은 코드가 늦게 올라와도 다시 보내지 않는다
  assert.equal(gifts().length, 4); assert.doesNotMatch(gifts()[2].embeds[0].description, /ninjaday/i);
  w.wiki = []; w.rss = []; await next(); w.wiki = ['NinjaDay']; await next(2);
  assert.equal(gifts().length, 4, '목록에서 빠졌다가 다시 나와도 보내지 않는다');
});

test('기프트 코드: 한 곳이 멈춰도 다른 곳으로 알리고, 처음 읽은 곳의 코드는 기준만 잡는다', async () => {
  const w = world(), gifts = () => w.sent.filter(s => s.embeds?.[0].title.startsWith('🎁')); let now = NOW - NOW % 600;
  await on(w); const next = () => tick(w.env, w.store, now += 600);
  w.wiki = 'down'; await next(); w.rss = ['FromRss1']; await next();
  assert.match(gifts()[0].embeds[0].description, /FromRss1/);
  w.wiki = ['Expired9', 'FromRss1']; await next();
  assert.equal(gifts().length, 1, '멈췄다 돌아온 위키에 전부터 있던 코드');
  w.wiki = ['Expired9', 'New-2027+', '<b>@everyone</b>', '```x', '가나다라']; await next();
  assert.deepEqual(gifts()[1].embeds[0].description.match(/```\n.*\n```/g), ['```\nNew-2027+\n```'], '코드처럼 생긴 것만 올린다');
});

test('기프트 코드: 못 보낸 채널에는 다시 보내고, 하루 안에 나온 코드는 늦게 켠 채널에도 올린다', async () => {
  let down = false; const w = world({ post: () => down && new Response('{}', { status: 400 }) }), gifts = () => w.sent.filter(s => s.embeds?.[0].title.startsWith('🎁')); let now = NOW - NOW % 600;
  await on(w); const next = () => tick(w.env, w.store, now += 600);
  await next(); w.wiki = ['Retry2026']; down = true; await next(); down = false; await next(); await next();
  assert.equal(gifts().length, 1);
  await w.store.put('room:late', { channel: 'late', kids: [3730], lang: 'ja', bears: [] }); await next();
  assert.equal(gifts()[1].path, '/channels/late/messages'); assert.equal(w.map.get('gifts').read.rss, now, '마지막으로 읽은 시각');
  now += 86400; await w.store.put('room:later', { channel: 'later', kids: [3730], lang: 'ja', bears: [] }); await next();
  assert.equal(gifts().length, 2);
});

test('기프트 코드 글은 어느 언어에서도 교환소 주소와 코드가 들어간다', () => {
  for (const lang of Object.keys(LANGS)) {
    const e = A.giftEmbed(lang, ['NinjaDay', 'Xmas2026']);
    assert.match(e.description, /```\nNinjaDay\n```\n?```\nXmas2026\n```/, lang); assert.match(e.description, /\[[^\]]+\]\(https:\/\/wos-giftcode\.centurygame\.com\/\)/, lang); assert.doesNotMatch(e.title + e.description, /[{}]/, lang);
  }
});

test('곰 사냥 시각은 어디서나 게임과 같은 UTC 로 적는다', async () => {
  const w = world(), run = async (...a) => (await reply(w.env, w.store, cmd(...a), NOW)).content, b = A.bears(terr(), NOW);
  await on(w, { kids: [3741] });
  for (const text of [await run('bear', 'add', { alliance: 'EVL' }), await run('alerts', 'status')]) { assert.match(text, /함정 1 2026-12-15 04:30 UTC/); assert.doesNotMatch(text, /<t:\d+:[fF]>/); }
  for (const lang of Object.keys(LANGS)) for (const e of [A.bearEmbed(lang, 3741, b[0]), A.bearTimes(lang, { tag: 'EVL' }, b)]) {
    assert.match(e.description, /2026-12-15 04:30 UTC.* \(<t:\d+:R>\)/, lang); assert.doesNotMatch(e.description, /<t:\d+:[fF]>/, lang); assert.equal(e.footer, undefined);
  }
  for (const locale of ['ko', 'de']) assert.match((await suggest(w.env, w.store, cmd('bear', 'add', { alliance: 'ev' }, locale), NOW))[0].name, / 1 12\/15 04:30, .* UTC$/, locale);
});

test('/기프트코드: 지금 쓸 수 있는 코드를 보여 주고, 없으면 나올 때 알린다고 답한다', async () => {
  const w = world(), run = locale => reply(w.env, w.store, cmd('giftcode', null, {}, locale), NOW);
  w.wiki = ['OldCode1']; // 위키에는 끝난 코드도 남아 있어서, 하루 안에 새로 나온 것만 믿는다
  assert.match((await run('ko')).content, /지금 확인된 기프트 코드가 없습니다.*자동으로/);
  w.rss = ['Xmas2026']; await w.store.put('gifts', { seen: [], read: {}, fresh: [['NinjaDay', NOW - 3600], ['xmas2026', NOW - 60], ['Ended123', NOW - 90000]] });
  const e = (await run('en')).embeds[0]; assert.deepEqual(e.description.match(/```\n(.+)\n```/g), ['```\nXmas2026\n```', '```\nNinjaDay\n```']);
  w.rss = 'down'; assert.match((await run('ko')).embeds[0].description, /NinjaDay/, '한 곳이 멈춰도 답한다');
});
