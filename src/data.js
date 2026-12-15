// 왕국 자료를 받아 온다. 한 번 실행하는 동안 같은 자료는 다시 받지 않는다.
import { PAGE } from './alerts.js';
import { spend } from './discord.js';

async function json(env, url, ttl) {
  spend(env);
  const res = await fetch(url, { headers: { 'User-Agent': 'wos-server-compare/1.0', Accept: 'application/json' }, cf: { cacheTtl: ttl, cacheEverything: true } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

export function source(env) {
  const saved = new Map(), once = (url, ttl) => saved.get(url) || saved.set(url, json(env, url, ttl)).get(url);
  const site = env.SITE_DATA || PAGE + 'data/', stats = env.STATS_API || 'https://whiteoutstats.com/api/';
  return {
    track: kid => once(`${site}track/${kid}.json`, 300),
    terr: kid => once(`${site}terr/${kid}.json`, 300),
    kingdom: kid => once(`${stats}kingdoms/${kid}`, 900), // SvS 상대와 왕국 전력 (호출 한도 없는 공개 주소)
  };
}
