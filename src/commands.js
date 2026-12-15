// 디스코드에서 쓰는 명령어. 이름은 한국어 디스코드에서 한국어로, 나머지에서는 영어로 보인다.
import * as A from './alerts.js';
import { answer, send } from './discord.js';
import { source } from './data.js';
import { LANGS, LOCALES, TEXT, langOf, t } from './text.js';

const MAX_ROOMS = 30, MAX_KIDS = 3, MAX_BEARS = 5; // 무료 요금제로 맡을 수 있는 만큼
const SUB = 1, S = 3, I = 4, CH = 7, base = { contexts: [0], integration_types: [0] }, manager = { default_member_permissions: '32' };

const each = key => Object.fromEntries(Object.entries(LOCALES).map(([code, lang]) => [code, TEXT[lang][key]]));
const opt = (type, name, ko, key, more = {}) => ({ type, name, name_localizations: { ko }, description: t('en', key), description_localizations: each(key), ...more });
const cmd = (name, ko, key, more) => ({ ...base, ...opt(undefined, name, ko, key, more) });
const language = more => opt(S, 'language', '언어', 'd.language', { choices: Object.entries(LANGS).map(([value, name]) => ({ name, value })), ...more });
const state = opt(I, 'state', '왕국', 'd.state', { min_value: 1, max_value: 99999 });

export const COMMANDS = [
  cmd('alerts', '알림', 'd.alerts', { ...manager, options: [
    opt(SUB, 'on', '켜기', 'd.on', { options: [opt(S, 'states', '왕국', 'd.states', { required: true }), opt(CH, 'channel', '채널', 'd.channel', { channel_types: [0, 5] }), language()] }),
    opt(SUB, 'off', '끄기', 'd.off'),
    opt(SUB, 'status', '상태', 'd.status'),
    opt(SUB, 'language', '언어', 'd.setlang', { options: [language({ required: true })] })] }),
  cmd('bear', '곰사냥', 'd.bear', { ...manager, options: [
    opt(SUB, 'add', '추가', 'd.add', { options: [opt(S, 'alliance', '연맹', 'd.addAl', { required: true, autocomplete: true })] }),
    opt(SUB, 'remove', '빼기', 'd.remove', { options: [opt(S, 'alliance', '연맹', 'd.rmAl', { required: true, autocomplete: true })] })] }),
  cmd('ask', '질문', 'd.ask'),
  cmd('giftcode', '기프트코드', 'd.gift'),
  cmd('changes', '변화', 'd.changes', { options: [state] }),
  cmd('svs', 'svs', 'd.svs', { options: [state] }),
];
export const isPrivate = i => ['alerts', 'bear'].includes(i.data.name); // 설정 답은 입력한 사람에게만 보인다

const numbers = s => [...new Set(String(s || '').match(/\d+/g) || [])].map(Number).filter(n => n > 0 && n < 1e5);
const list = kids => kids.map(k => '#' + k).join(', ');
const say = content => ({ content });
const ON = { ko: '`/알림 켜기`' }, ADD = { ko: '`/곰사냥 추가`' };

function read(i) {
  const sub = i.data.options?.find(o => o.type === SUB), opts = sub ? sub.options : i.data.options;
  return { sub: sub?.name, o: Object.fromEntries((opts || []).map(o => [o.name, o.value])) };
}

// 연맹 목록 자동 완성
export async function suggest(env, store, i, now = Date.now() / 1000) {
  const { sub, o } = read(i), typed = String(o.alliance || '').trim().toLowerCase(), room = await store.get('room:' + i.guild_id), lang = langOf(i.locale);
  if (sub === 'remove') return (room?.bears || []).map(([kid, aid, tag]) => ({ name: `[${tag}] #${kid}`, value: `${kid}:${aid}` }));
  const time = at => new Date(at * 1000).toISOString().slice(5, 16).replace('-', '/').replace('T', ' ');
  return (await alliances(env, room?.kids || [], now))
    .filter(a => `${a.tag} ${a.name}`.toLowerCase().includes(typed)).slice(0, 25)
    .map(a => ({ name: `[${a.tag}] ${a.name ? a.name.trim().slice(0, 25) + ' ' : ''}· #${a.kid} · ${a.next.map(b => `${t(lang, 'trap', { n: b.trap })} ${time(b.at)}`).join(', ')} UTC`.slice(0, 100), value: `${a.kid}:${a.aid}` }));
}

async function alliances(env, kids, now) {
  const src = source(env), out = [];
  for (const kid of kids) {
    const by = Map.groupBy(A.bears(await src.terr(kid), now), b => b.aid);
    for (const [aid, next] of by) out.push({ kid, aid, tag: next[0].tag, name: next[0].name, next });
  }
  return out;
}

export async function svsBody(src, lang, kid) {
  const us = await src.kingdom(kid), m = A.match(us);
  if (!us) return say(t(lang, 'noData', { k: kid }));
  return m ? { embeds: [A.svsEmbed(lang, kid, m, us, m.bye ? null : await src.kingdom(m.them.kid).catch(() => null))] } : say(t(lang, 'noSvs', { k: kid }));
}

export async function changesBody(env, src, lang, kids, now) {
  const embeds = [], shown = Math.floor(15 / kids.length), since = A.day(now, 3); // 글 하나에 6,000자까지만 된다
  for (const kid of kids) {
    const track = await src.track(kid);
    if (!track) return say(t(lang, 'noData', { k: kid }));
    const m = A.moves(track, since), up = A.jumps(track, +env.JUMP || 2, since);
    if (m.in.length || m.out.length) embeds.push(A.movesEmbed(lang, kid, m, shown));
    if (up.length) embeds.push(A.jumpsEmbed(lang, kid, up, shown));
  }
  return embeds.length ? { embeds } : say(t(lang, 'noChange', { ks: list(kids) }));
}

// 지금 쓸 수 있는 코드: 끝난 코드를 빼 주는 RSS 의 목록과, 봇이 하루 안에 새로 찾은 코드
export async function giftBody(store, src, lang, now) {
  const live = await src.gifts('rss').catch(() => null) || [], fresh = ((await store.get('gifts'))?.fresh || []).filter(([, at]) => now - at < 86400).map(([c]) => c);
  const codes = [...new Map([...fresh, ...live].map(c => [c.toLowerCase(), c])).values()].sort((a, b) => live.includes(b) - live.includes(a));
  return codes.length ? { embeds: [A.giftEmbed(lang, codes)] } : say(t(lang, 'noGift'));
}

export async function reply(env, store, i, now = Date.now() / 1000) {
  const { sub, o } = read(i), key = 'room:' + i.guild_id, room = await store.get(key), src = source(env), name = i.data.name;
  if (room) room.lang ||= 'ko'; // 언어를 고를 수 없던 때에 켠 채널
  // 설정 답은 입력한 사람의 디스코드 언어로, 모두가 보는 답은 채널 언어로 쓴다
  const mine = langOf(i.locale), lang = isPrivate(i) ? mine : room?.lang || mine, T = (k, v) => t(lang, k, v);
  const on = ON[mine] || '`/alerts on`', add = ADD[mine] || '`/bear add`';

  if (name === 'giftcode') return giftBody(store, src, lang, now);
  if (name === 'svs') {
    const kid = o.state || room?.kids[0];
    return kid ? svsBody(src, lang, kid) : say(T('askOne', { cmd: on }));
  }
  if (name === 'changes') {
    const kids = o.state ? [o.state] : room?.kids;
    return kids ? changesBody(env, src, lang, kids, now) : say(T('askOne', { cmd: on }));
  }

  if (name === 'alerts' && sub === 'on') {
    const kids = numbers(o.states), channel = o.channel || i.channel_id, speak = o.language || room?.lang || mine;
    if (!kids.length || kids.length > MAX_KIDS) return say(T('ask', { n: MAX_KIDS }));
    if (!room && (await store.list('room:')).length >= MAX_ROOMS) return say(T('full'));
    for (const kid of kids) if (!await src.track(kid)) return say(T('noData', { k: kid }));
    try {
      await send(env, channel, say('🔔 ' + t(speak, 'hello', { ks: list(kids) })));
    } catch (e) {
      if (!e.lost) throw e;
      return say(T('noPerm', { ch: `<#${channel}>` }));
    }
    await store.put(key, { channel, kids, lang: speak, bears: room?.bears || [] });
    return say(T('on', { cmd: add }));
  }
  if (name === 'alerts' && sub === 'off') {
    await store.drop([key, 'sent:' + i.guild_id]);
    return say(T('off'));
  }
  if (!room) return say(T('needOn', { cmd: on }));
  if (name === 'alerts' && sub === 'language') {
    await store.put(key, { ...room, lang: o.language });
    return say(T('langSet', { name: LANGS[o.language] }));
  }
  if (name === 'alerts') {
    const sent = await store.get('sent:' + i.guild_id), lines = [];
    for (const [kid, aid, tag] of room.bears) {
      const next = A.bears(await src.terr(kid), now).filter(b => b.aid === aid);
      lines.push(`• [${tag}] #${kid}: ${next.length ? next.map(b => `${T('trap', { n: b.trap })} ${A.utc(lang, b.at)}${b.guess ? ` (${T('est')})` : ''}`).join(', ') : T('noTime')}`);
    }
    return say([`**${T('channel')}** <#${room.channel}>`, `**${T('states')}** ${list(room.kids)}`, `**${T('language')}** ${LANGS[room.lang]}`, `**${T('bears')}**`, ...(lines.length ? lines : [T('noBears')]),
      ...(sent?.err ? ['', '⚠️ ' + T('err', { t: A.utc(lang, sent.err.at) })] : [])].join('\n'));
  }
  const text = String(o.alliance).trim();
  if (sub === 'add') {
    const all = await alliances(env, room.kids, now), hit = all.filter(a => `${a.kid}:${a.aid}` === text), same = hit.length ? hit : all.filter(a => a.tag === text.replace(/^\[|\]$/g, ''));
    if (same.length !== 1) return say(T('pick')); // 없거나, 같은 태그의 연맹이 여럿이다
    const [a] = same, rest = room.bears.filter(b => b[1] !== a.aid);
    if (rest.length >= MAX_BEARS) return say(T('max', { n: MAX_BEARS }));
    await store.put(key, { ...room, bears: [...rest, [a.kid, a.aid, a.tag]] });
    return say(T('added', { tag: a.tag, list: a.next.map(b => `${T('trap', { n: b.trap })} ${A.utc(lang, b.at)}`).join(', ') }));
  }
  await store.put(key, { ...room, bears: room.bears.filter(([kid, aid, tag]) => `${kid}:${aid}` !== text && tag !== text) });
  return say(T('removed'));
}

export async function respond(env, store, i) {
  let body;
  try { body = await reply(env, store, i); } catch (e) {
    console.error('명령', i.data.name, e.message);
    body = say(t(langOf(i.locale), 'fail'));
  }
  await answer(env, i, body);
}
