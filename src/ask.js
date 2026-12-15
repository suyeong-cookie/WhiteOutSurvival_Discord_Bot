// 질문 창: 왕국 번호, 연맹 태그, 궁금한 것을 물어보고 답 아래에 버튼을 남긴다.
// 버튼 이름에 '언어|왕국|연맹|궁금한 것'을 적어 두므로 따로 저장하지 않는다. 채널의 누구나 누를 수 있다.
import * as A from './alerts.js';
import { changesBody, svsBody } from './commands.js';
import { answer } from './discord.js';
import { source } from './data.js';
import { langOf, power, t } from './text.js';

const TOPICS = { bear: '🐻', top: '💪', info: '📋', moves: '🚚', svs: '⚔️' };
const id = (...parts) => ['ask', ...parts].join('|');
const row = (...components) => ({ type: 1, components });
const button = (custom_id, label, emoji, more) => ({ type: 2, style: 2, custom_id, label, emoji: { name: emoji }, ...more });

// 질문 창. 다시 물어볼 때는 쓰던 왕국 번호를 채워 둔다
export function form(lang, kid) {
  const text = (custom_id, more) => ({ type: 4, style: 1, custom_id, ...more }), ask = (label, component, hint) => ({ type: 18, label: t(lang, label), ...(hint && { description: t(lang, hint) }), component });
  return { type: 9, data: { custom_id: id(lang), title: t(lang, 'askTitle'), components: [
    ask('d.state', text('state', { max_length: 6, placeholder: '3730', ...(kid && { value: String(kid) }) })),
    ask('tag', text('tag', { max_length: 12, placeholder: 'APX', required: false }), 'tagHint'),
    ask('topic', { type: 3, custom_id: 'topic', options: Object.entries(TOPICS).map(([value, name], i) => ({ value, label: t(lang, 'q.' + value), emoji: { name }, default: !i })) }),
  ] } };
}

// 명령어와 '다시 질문하기' 단추는 질문 창을 바로 띄운다 (늦으면 디스코드가 받지 않는다)
export const opens = i => i.type === 2 ? i.data.name === 'ask' : i.type === 3 && i.data.custom_id.endsWith('|again');
export async function open(store, i) {
  const [, old, kid] = i.data.custom_id?.split('|') || [];
  return form(old || (await store.get('room:' + i.guild_id))?.lang || langOf(i.locale), kid);
}

function read(i) {
  const [, lang, kid, aid, topic] = i.data.custom_id.split('|');
  if (i.type === 3) return { lang, kid: +kid, aid: +(i.data.values?.[0] ?? aid), topic };
  const o = Object.fromEntries(i.data.components.map(c => c.component).map(c => [c.custom_id, c.value ?? c.values?.[0]]));
  return { lang, kid: o.state.replace(/[#\s]/g, ''), tag: (o.tag || '').replace(/^[\s[]+|[\s\]]+$/g, ''), topic: o.topic };
}

export async function panel(env, i, now = Date.now() / 1000) {
  const { lang, kid, aid, tag, topic } = read(i), src = source(env), again = button(id(lang, +kid || '', '', 'again'), t(lang, 'again'), '🔎');
  const all = /^\d{1,5}$/.test(kid) ? await src.alliances(+kid) : null;
  if (!all?.length) return { content: t(lang, 'noData', { k: A.safe(kid) }), embeds: [], components: [row(again)] };
  const exact = all.filter(a => aid ? a.aid === aid : a.tag === tag), hits = exact.length || !tag ? exact : all.filter(a => a.tag.toLowerCase() === tag.toLowerCase()), [al] = hits;
  if (hits.length !== 1) {
    const options = (hits.length ? hits : all).slice(0, 25).map(a => ({ value: String(a.aid), label: `[${a.tag}] ${a.name || ''}`.trim().slice(0, 100), description: power(lang, a.power) }));
    return { content: t(lang, tag && !hits.length ? 'noAl' : 'pickAl', { k: +kid, tag: A.safe(tag) }), embeds: [], components: [row({ type: 3, custom_id: id(lang, +kid, '', topic), placeholder: t(lang, 'tag'), options }), row(again)] };
  }
  const body = {
    bear: async () => ({ embeds: [A.bearTimes(lang, al, A.bears(await src.terr(+kid), now).filter(b => b.aid === al.aid))] }),
    top: async () => ({ embeds: [A.topEmbed(lang, al, await src.cities(+kid) || { rows: [] })] }),
    info: async () => ({ embeds: [A.infoEmbed(lang, +kid, al, ...await Promise.all([src.daily(+kid), src.recruit(al.aid)]))] }),
    moves: () => changesBody(env, src, lang, [+kid], now),
    svs: () => svsBody(src, lang, +kid),
  }[topic];
  return { content: '', embeds: [], ...await body(), components: [
    row(...Object.entries(TOPICS).map(([key, emoji]) => button(id(lang, +kid, al.aid, key), t(lang, 'q.' + key), emoji, key === topic && { style: 1 }))), row(again)] };
}

export async function show(env, i) {
  let body;
  try { body = await panel(env, i); } catch (e) {
    console.error('질문', i.data.custom_id, e.message);
    body = { content: t(i.data.custom_id.split('|')[1], 'fail') }; // 있던 답과 버튼은 그대로 둔다
  }
  await answer(env, i, body);
}
