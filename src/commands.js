// 디스코드에서 쓰는 명령어
import * as A from './alerts.js';
import { answer, send } from './discord.js';
import { source } from './data.js';

const MAX_ROOMS = 3, MAX_KIDS = 3, MAX_BEARS = 5; // 무료 요금제에서 한 번에 부를 수 있는 횟수(50회) 안에 들게
const S = 3, I = 4, CH = 7, SUB = 1, MANAGER = '32', base = { contexts: [0], integration_types: [0] };

export const COMMANDS = [
  { ...base, name: '알림', description: '왕국 알림 설정', default_member_permissions: MANAGER, options: [
    { type: SUB, name: '켜기', description: '이 채널에 알림을 올립니다', options: [
      { type: S, name: '왕국', description: '왕국 번호를 입력하세요. 최대 3개 (예: 3741 3730)', required: true },
      { type: CH, name: '채널', description: '적지 않으면 지금 채널', channel_types: [0, 5] }] },
    { type: SUB, name: '끄기', description: '알림을 끄고 설정을 지웁니다' },
    { type: SUB, name: '상태', description: '지금 설정과 다음 곰 사냥 시각을 봅니다' }] },
  { ...base, name: '곰사냥', description: '곰 사냥 30분 전 알림을 받을 연맹', default_member_permissions: MANAGER, options: [
    { type: SUB, name: '추가', description: '연맹을 추가합니다', options: [{ type: S, name: '연맹', description: '태그를 입력하고 목록에서 고르세요', required: true, autocomplete: true }] },
    { type: SUB, name: '빼기', description: '연맹을 뺍니다', options: [{ type: S, name: '연맹', description: '뺄 연맹', required: true, autocomplete: true }] }] },
  { ...base, name: '변화', description: '최근 3일 동안 들어온 유저, 나간 유저, 전투력 급상승', options: [{ type: I, name: '왕국', description: '왕국 번호', min_value: 1, max_value: 99999 }] },
  { ...base, name: 'svs', description: 'SvS 상대 왕국과 비교', options: [{ type: I, name: '왕국', description: '왕국 번호', min_value: 1, max_value: 99999 }] },
];
export const isPrivate = i => ['알림', '곰사냥'].includes(i.data.name); // 설정 답은 입력한 사람에게만 보인다

const numbers = s => [...new Set(String(s || '').match(/\d+/g) || [])].map(Number).filter(n => n > 0 && n < 1e5);
const kst = t => new Date((t + 9 * 3600) * 1000).toISOString().slice(5, 16).replace('-', '/').replace('T', ' ');
const say = content => ({ content }), ASK = `왕국 번호를 입력하세요. 최대 ${MAX_KIDS}개까지 됩니다. 예: 3741 3730`;
const ASK_ONE = '왕국 번호를 입력하세요. `/알림 켜기`로 왕국을 정해 두면 다음부터는 적지 않아도 됩니다.';

function read(i) {
  const sub = i.data.options?.find(o => o.type === SUB), opts = sub ? sub.options : i.data.options;
  return { sub: sub?.name, opt: Object.fromEntries((opts || []).map(o => [o.name, o.value])) };
}

// 연맹 목록 자동 완성
export async function suggest(env, store, i, now = Date.now() / 1000) {
  const { sub, opt } = read(i), typed = String(opt['연맹'] || '').trim().toLowerCase(), room = await store.get('room:' + i.guild_id);
  if (sub === '빼기') return (room?.bears || []).map(([kid, aid, tag]) => ({ name: `[${tag}] 왕국 #${kid}`, value: `${kid}:${aid}` }));
  return (await alliances(env, room?.kids || [], now))
    .filter(a => `${a.tag} ${a.name}`.toLowerCase().includes(typed)).slice(0, 25)
    .map(a => ({ name: `[${a.tag}] ${a.name ? a.name.trim().slice(0, 40) + ' ' : ''}· #${a.kid} · 다음 ${a.next.map(b => `함정 ${b.trap} ${kst(b.at)}`).join(', ')}`.slice(0, 100), value: `${a.kid}:${a.aid}` }));
}

async function alliances(env, kids, now) {
  const src = source(env), out = [];
  for (const kid of kids) {
    const by = Map.groupBy(A.bears(await src.terr(kid), now), b => b.aid);
    for (const [aid, next] of by) out.push({ kid, aid, tag: next[0].tag, name: next[0].name, next });
  }
  return out;
}

export async function reply(env, store, i, now = Date.now() / 1000) {
  const { sub, opt } = read(i), key = 'room:' + i.guild_id, room = await store.get(key), src = source(env);
  const cmd = i.data.name;
  if (cmd === 'svs') {
    const kid = opt['왕국'] || room?.kids[0];
    if (!kid) return say(ASK_ONE);
    const us = await src.kingdom(kid), m = A.match(us);
    if (!us) return say(`왕국 #${kid} 자료를 찾지 못했습니다.`);
    return m ? { embeds: [A.svsEmbed(kid, m, us, m.bye ? null : await src.kingdom(m.them.kid).catch(() => null))] } : say(`왕국 #${kid}의 SvS 상대가 아직 정해지지 않았습니다.`);
  }
  if (cmd === '변화') {
    const embeds = [], kids = opt['왕국'] ? [opt['왕국']] : room?.kids, shown = Math.floor(15 / (kids?.length || 1)); // 글 하나에 6,000자까지만 된다
    if (!kids) return say(ASK_ONE);
    for (const kid of kids) {
      const t = await src.track(kid);
      if (!t) return say(`왕국 #${kid} 자료를 찾지 못했습니다.`);
      const since = A.day(now, 3), m = A.moves(t, since), up = A.jumps(t, +env.JUMP || 2, since);
      if (m.in.length || m.out.length) embeds.push(A.movesEmbed(kid, m, shown));
      if (up.length) embeds.push(A.jumpsEmbed(kid, up, shown));
    }
    return embeds.length ? { embeds } : say(`최근 3일 동안 왕국 ${kids.map(k => '#' + k).join(', ')}에 알릴 변화가 없습니다.`);
  }
  if (cmd === '알림' && sub === '켜기') {
    const kids = numbers(opt['왕국']), channel = opt['채널'] || i.channel_id;
    if (!kids.length || kids.length > MAX_KIDS) return say(ASK);
    if (!room && (await store.list('room:')).length >= MAX_ROOMS) return say('이 봇이 맡을 수 있는 디스코드 서버 수를 넘었습니다.');
    for (const kid of kids) if (!await src.track(kid)) return say(`왕국 #${kid} 자료를 찾지 못했습니다. 번호를 확인해 주세요.`);
    try {
      await send(env, channel, say(`🔔 이 채널에 왕국 ${kids.map(k => '#' + k).join(', ')} 알림을 올립니다.`));
    } catch (e) {
      if (!e.lost) throw e;
      return say(`<#${channel}>에 글을 쓸 수 없습니다. 채널 권한에서 봇에게 '채널 보기', '메시지 보내기', '링크 첨부'를 허용한 뒤 다시 입력해 주세요.`);
    }
    await store.put(key, { channel, kids, bears: room?.bears || [] });
    return say(`알림을 켰습니다. 곰 사냥 알림은 \`/곰사냥 추가\`에서 연맹을 고르면 시작합니다.`);
  }
  if (cmd === '알림' && sub === '끄기') {
    await store.drop([key, 'sent:' + i.guild_id]);
    return say(room ? '알림을 껐습니다.' : '켜져 있는 알림이 없습니다.');
  }
  if (!room) return say('먼저 `/알림 켜기`로 알림을 올릴 채널을 정해 주세요.');
  if (cmd === '알림') {
    const sent = await store.get('sent:' + i.guild_id), lines = [];
    for (const [kid, aid, tag] of room.bears) {
      const next = A.bears(await src.terr(kid), now).filter(b => b.aid === aid);
      lines.push(`• [${tag}] #${kid}: ${next.length ? next.map(b => `함정 ${b.trap} <t:${b.at}:f>${b.guess ? ' (예상)' : ''}`).join(', ') : '다음 시각을 알 수 없음'}`);
    }
    return say([`**채널** <#${room.channel}>`, `**왕국** ${room.kids.map(k => '#' + k).join(', ')}`, '**곰 사냥**', ...(lines.length ? lines : ['고른 연맹 없음']),
      ...(sent?.err ? ['', `⚠️ <t:${sent.err.at}:f>에 글을 올리지 못했습니다. 봇의 채널 권한을 확인해 주세요.`] : [])].join('\n'));
  }
  if (sub === '추가') {
    const text = String(opt['연맹']).trim(), all = await alliances(env, room.kids, now);
    const hit = all.filter(a => `${a.kid}:${a.aid}` === text), same = hit.length ? hit : all.filter(a => a.tag === text.replace(/^\[|\]$/g, ''));
    if (same.length !== 1) return say(same.length ? '같은 태그의 연맹이 여럿입니다. 입력하면서 뜨는 목록에서 골라 주세요.' : '다음 곰 사냥 시각이 등록된 연맹 중에 없습니다. 입력하면서 뜨는 목록에서 골라 주세요.');
    const [a] = same;
    if (room.bears.some(b => b[1] === a.aid)) return say(`이미 추가한 연맹입니다: [${a.tag}]`);
    if (room.bears.length >= MAX_BEARS) return say(`연맹은 ${MAX_BEARS}개까지 넣을 수 있습니다.`);
    await store.put(key, { ...room, bears: [...room.bears, [a.kid, a.aid, a.tag]] });
    return say(`[${a.tag}] 곰 사냥 30분 전에 알립니다. 다음 시각: ${a.next.map(b => `함정 ${b.trap} <t:${b.at}:f>`).join(', ')}`);
  }
  const left = room.bears.filter(([kid, aid, tag]) => `${kid}:${aid}` !== opt['연맹'] && tag !== opt['연맹']);
  if (left.length === room.bears.length) return say('추가한 연맹 중에 없습니다.');
  await store.put(key, { ...room, bears: left });
  return say('곰 사냥 알림에서 뺐습니다.');
}

export async function respond(env, store, i) {
  let body;
  try { body = await reply(env, store, i); } catch (e) {
    console.error('명령', i.data.name, e.message);
    body = say('자료를 불러오지 못했습니다. 잠시 뒤에 다시 입력해 주세요.');
  }
  await answer(env, i, body);
}
