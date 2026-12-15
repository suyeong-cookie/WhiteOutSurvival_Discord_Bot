// 왕국 자료를 받아 온다. 한 번 실행하는 동안 같은 자료는 다시 받지 않는다.
import { PAGE } from './alerts.js';
import { spend } from './discord.js';

async function json(env, url, ttl, parse = res => res.json()) {
  spend(env);
  const res = await fetch(url, { headers: { 'User-Agent': 'wos-server-compare/1.0', Accept: 'application/json' }, cf: { cacheTtl: ttl, cacheEverything: true } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return parse(res);
}

// 연맹 상세는 연맹원까지 1.5MB 라서 앞부분의 연맹 정보만 읽고 끊는다
async function head(res) {
  const body = res.body.getReader(), dec = new TextDecoder();
  let s = '', end = -1;
  while (end < 0 && s.length < 1e5) {
    const { done, value } = await body.read();
    if (done) break;
    s += dec.decode(value, { stream: true });
    end = s.search(/,\s*"members":\s*\[/);
  }
  body.cancel().catch(() => {});
  return JSON.parse(end < 0 ? s : s.slice(0, end) + '}').alliance;
}

// 원본 지도 자료에서 연맹과 사냥 함정만 남긴다. a: [연맹 ID, 태그, 이름], t: [x, y, 연맹 순번, 함정 종류, 지난 사냥, 다음 사냥]
const layer = j => j?.ts && j.t ? { ts: j.ts, a: j.a.map(a => [a[0], a[1], a[4]]), t: j.t.map(r => [r[0], r[1], r[2], r[3], r[5], r[8]]) } : null;

// 새 기프트 코드를 읽는 곳 두 군데. 한쪽이 멈추거나 늦어도 다른 쪽에서 찾는다
const CODE = /^[\w+.-]{3,30}$/, pick = (html, re) => [...html.matchAll(re)].map(m => m[1].trim()).filter(c => CODE.test(c));
export const GIFTS = {
  wiki: ['https://whiteoutsurvival.wiki/article/en/giftcodes-2', s => pick(s.match(/<ul class="gift-code-list">.*?<\/ul>/s)?.[0] || '', /class="article-copyable">([^<]*)</g)],
  rss: ['https://wosgiftcodes.com/rss.php', s => pick(s, /<item>\s*<title>([^<]*)</g)],
};

export function source(env) {
  const saved = new Map(), once = (url, ttl, parse) => saved.get(url) || saved.set(url, json(env, url, ttl, parse)).get(url);
  const site = env.SITE_DATA || PAGE + 'data/', stats = env.STATS_API || 'https://whiteoutstats.com/api/';
  return {
    track: kid => once(`${site}track/${kid}.json`, 300),
    // 곰 사냥 시각. 사이트에는 일부 왕국만 있어서 원본을 먼저 읽고, 원본이 안 되면 사이트 것을 쓴다
    terr: kid => once(`${stats}map/alliance-layer?kid=${kid}`, 1800).then(layer, () => null).then(t => t || once(`${site}terr/${kid}.json`, 300)),
    // 왕국의 연맹 200개(전투력 순서)와 지도에 있는 유저. 왕국이 없으면 null
    alliances: kid => once(`${stats}kingdoms/${kid}?players=1&alliances=200`, 900).then(j => j && (j.alliances || []).map(a => ({ aid: a.aid, tag: a.abbr, name: a.name, power: a.power, rank: a.rank, count: a.member_count, max: a.member_max, leader: a.leader_name }))),
    cities: kid => once(`${stats}map?kid=${kid}&layers=cities&limit=50000`, 1800).then(j => j && { at: j.stats?.location_updated_at, rows: j.cities || [] }),
    // 연맹의 날짜별 전투력과 인원(사이트가 날마다 쌓는 기록), 모집 정보. 없으면 빼고 보여 준다
    daily: kid => once(`${site}ally/${kid}.json`, 300).catch(() => null),
    recruit: aid => once(`${stats}alliances/${aid}`, 3600, head).catch(() => null),
    gifts: name => once(env['GIFT_' + name.toUpperCase()] || GIFTS[name][0], 600, async res => GIFTS[name][1](await res.text())),
    kingdom: kid => once(`${stats}kingdoms/${kid}`, 900), // SvS 상대와 왕국 전력 (호출 한도 없는 공개 주소)
  };
}
