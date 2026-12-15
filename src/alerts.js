// 사이트가 모아 둔 데이터에서 알릴 내용을 골라 디스코드 글로 만든다. 네트워크는 쓰지 않는다.
import { ltr, people, power, t } from './text.js';

export const PAGE = 'https://suyeong-cookie.github.io/WhiteOutSurvival_User_Status/';
const DAY = 86400, CYCLE = 2 * DAY; // 곰 사냥은 이틀에 한 번
const LEAD = 30 * 60;               // 곰 사냥 30분 전에 알린다
const TOP = 30, SHOWN = 15;         // 전투력은 상위 30명, 이름은 한 번에 15명까지
const TRAP = { 4: 1, 19: 2 };       // 데이터의 함정 번호 → 게임의 사냥 함정 1, 2
const ICE = 0x4aa3df, UP = 0x3fa06a, BEAR = 0xe8a23a, WAR = 0xd9363c, GIFT = 0x9b59d0;

export const day = (now, ago = 0) => new Date((now - ago * DAY) * 1000).toISOString().slice(0, 10);
// 닉네임에 든 기호가 굵은 글씨나 링크로 바뀌지 않게 하고, 아랍어 이름이 줄 순서를 뒤집지 않게 감싼다
export const safe = s => '⁨' + String(s ?? '').replace(/\s+/g, ' ').trim().replace(/[\\*_~`|<>[\]()#@:-]/g, '\\$&') + '⁩';
// 시각은 게임처럼 UTC 로 적고, 남은 시간은 디스코드가 채워 준다
export const utc = (lang, at) => ltr(lang, new Date(at * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC');
const when = (lang, at) => `${utc(lang, at)} (<t:${at}:R>)`;

// ── 들어온 유저, 나간 유저 ──
// 기록 한 줄: [날짜, 영주 ID, 이름, 전투력, 상대 왕국]
export function moves(track, since) {
  const pick = (rows, dir) => (rows || []).filter(r => r[0] >= since)
    .map(([d, id, name, p, kid]) => ({ key: `${dir}:${d}:${id}:${kid ?? ''}`, id, name, p, kid }))
    .sort((a, b) => (b.p || 0) - (a.p || 0));
  return { in: pick(track.in, 'in'), out: pick(track.out, 'out') };
}

export function movesEmbed(lang, kid, m, shown = SHOWN) {
  const who = r => `• **${r.name ? safe(r.name) : 'ID ' + r.id}** · ${ltr(lang, power(lang, r.p))} · `;
  const part = (key, rows, where) => rows.length ? [`**${t(lang, key, { n: rows.length })}**`,
    ...rows.slice(0, shown).map(r => who(r) + where(r)), ...(rows.length > shown ? [t(lang, 'more', { n: rows.length - shown })] : [])].join('\n') : '';
  return {
    title: '🚚 ' + t(lang, 'moves', { k: kid }), url: `${PAGE}#/k/${kid}/changes`, color: ICE,
    description: [part('in', m.in, r => r.kid ? ltr(lang, `#${r.kid} → #${kid}`) : t(lang, 'from')),
      part('out', m.out, r => r.kid ? ltr(lang, `#${kid} → #${r.kid}`) : t(lang, 'to'))].filter(Boolean).join('\n\n'),
  };
}

// ── 상위 30명의 전투력 급상승 ──
// track.p: 영주 ID → 날짜별 전투력(천 단위). 가장 최근 값을 바로 앞 날짜의 값과 비교한다
export function jumps(track, pct, since) {
  const last = (track.days || []).length - 1;
  if (last < 1 || track.days[last] < since) return [];
  return Object.entries(track.p || {}).filter(([, v]) => v[last])
    .sort((a, b) => b[1][last] - a[1][last]).slice(0, TOP)
    .map(([id, v], i) => {
      const before = v.slice(0, last).findLast(x => x), [name, tag] = track.n?.[id] || [];
      return { key: `up:${track.days[last]}:${id}`, id, name, tag, rank: i + 1, p: v[last] * 1e3, up: (v[last] - before) * 1e3, pct: (v[last] / before - 1) * 100 };
    })
    .filter(r => r.pct >= pct) // 앞 날짜 기록이 없으면 NaN 이라 빠진다
    .sort((a, b) => b.pct - a.pct);
}

export const jumpsEmbed = (lang, kid, rows, shown = SHOWN) => ({
  title: '📈 ' + t(lang, 'jump', { k: kid }), url: `${PAGE}#/k/${kid}/changes`, color: UP,
  description: rows.slice(0, shown).map(r => `• **${r.tag ? `\\[${safe(r.tag)}\\] ` : ''}${r.name ? safe(r.name) : 'ID ' + r.id}** · ${t(lang, 'rank', { r: r.rank })} · ${ltr(lang, `${power(lang, r.p)} (+${power(lang, r.up)}, +${r.pct.toFixed(1)}%)`)}`).join('\n'),
});

// ── 곰 사냥 ──
// terr.a: [연맹 ID, 태그, 이름, 깃발], terr.t: [x, y, 연맹 순번, 함정 종류, 지난 사냥, 다음 사냥]
export function bears(terr, now) {
  const best = new Map();
  for (const [, , i, type, , next] of terr?.t || []) {
    const al = terr.a[i];
    // 자료를 받은 때에 이미 지나간 시각이면 사냥을 쉬는 연맹이고, 자료가 나흘 넘게 묵었으면 믿지 않는다
    if (!al || !TRAP[type] || !(next > terr.ts) || now - terr.ts > 4 * DAY) continue;
    let at = next;
    while (at <= now) at += CYCLE;
    const key = `${al[0]}:${type}`;
    if (!best.has(key) || at < best.get(key).at) best.set(key, { key, aid: al[0], tag: al[1], name: al[2], trap: TRAP[type], at, guess: at !== next });
  }
  return [...best.values()].sort((a, b) => a.at - b.at);
}
export const soon = (list, now) => list.filter(b => b.at - now > 0 && b.at - now <= LEAD);

export const bearEmbed = (lang, kid, b) => ({
  title: '🐻 ' + t(lang, 'bear', { tag: b.tag, n: b.trap }), color: BEAR,
  description: [t(lang, 'start', { t: when(lang, b.at) }), `#${kid}`, ...(b.guess ? [t(lang, 'guess')] : [])].join('\n'),
});

// ── 새 기프트 코드 ──
const REDEEM = 'https://wos-giftcode.centurygame.com/'; // 게임 공식 교환소
export const giftEmbed = (lang, codes) => ({
  title: '🎁 ' + t(lang, 'gift'), url: REDEEM, color: GIFT,
  description: [...codes.map(c => '```\n' + c + '\n```'), t(lang, 'giftUse', { url: REDEEM })].join('\n'),
});

// ── SvS 상대 비교 ──
const ROWS = [['located', 'located', people], ['gov_power', 'gov'], ['alliance_power', 'ally'], ['troop_power', 'troop'], ['hero_total', 'hero'], ['kills', 'kills']];
export function match(page) {
  const kv = page?.kvk_matchup;
  if (!kv?.season) return null;
  if (kv.bye) return { key: `${kv.season}:bye`, season: kv.season, start: kv.war_start, bye: true };
  return kv.us && kv.opponent?.kid ? { key: `${kv.season}:${kv.opponent.kid}`, season: kv.season, start: kv.war_start, us: kv.us, them: kv.opponent } : null;
}

export function svsEmbed(lang, kid, m, usPage, themPage) {
  const start = m.start ? [t(lang, 'begin', { d: ltr(lang, m.start) })] : [];
  if (m.bye) return { title: '⚔️ ' + t(lang, 'svs', { s: m.season, a: kid, b: '' }).replace(/#$/, '') + t(lang, 'bye'), color: WAR, description: start.join('\n') || undefined };
  const rec = p => { const k = p?.throne?.kvk; return k?.won != null && k.lost != null ? t(lang, 'castles', { w: k.won, l: k.lost }) : t(lang, 'none'); };
  const rows = ROWS.filter(([f]) => m.us[f] && m.them[f]).map(([f, key, show = (l, n) => power(l, n, true)]) => {
    const a = m.us[f], b = m.them[f];
    return `${a === b ? '⬜' : a > b ? '🟦' : '🟥'} **${t(lang, key)}** ${t(lang, 'vs', { a: ltr(lang, show(lang, a)), b: ltr(lang, show(lang, b)) })}`;
  });
  return {
    title: '⚔️ ' + t(lang, 'svs', { s: m.season, a: kid, b: m.them.kid }), url: `${PAGE}#/vs/${kid}/${m.them.kid}`, color: WAR,
    description: [...start, '', ...rows, '', `**${t(lang, 'castle')}**`, `#${kid}: ${rec(usPage)}`, `#${m.them.kid}: ${rec(themPage)}`].join('\n').trim(),
    footer: { text: `🟦 ${t(lang, 'ahead', { k: kid })}  🟥 ${t(lang, 'ahead', { k: m.them.kid })}` },
  };
}

// ── 질문 창의 답 ──
export const bearTimes = (lang, al, list) => ({
  title: `🐻 [${al.tag}] ${t(lang, 'q.bear')}`, color: BEAR,
  description: list.length ? list.map(b => `**${t(lang, 'trap', { n: b.trap })}** ${when(lang, b.at)}${b.guess ? ` (${t(lang, 'est')})` : ''}`).join('\n') : t(lang, 'noBear'),
});

export function topEmbed(lang, al, { at, rows }) {
  const best = rows.filter(r => r.aid === al.aid && r.power).sort((a, b) => b.power - a.power).slice(0, 10);
  return {
    title: `💪 [${al.tag}] ${t(lang, 'q.top')}`, color: UP,
    description: [...(best.length ? best.map((r, i) => `${i + 1}\\. **${safe(r.nick_name)}** · ${ltr(lang, power(lang, r.power))}`) : [t(lang, 'none')]), ...(at ? ['', t(lang, 'asOf', { t: `<t:${Math.floor(at)}:R>` })] : [])].join('\n'),
  };
}

// daily.a[연맹 ID]: [태그, 이름, 깃발, [날짜별 전투력(백만)], [날짜별 인원]]
function changes(lang, daily, aid) {
  const [, , , p, m] = daily?.a?.[aid] || [], last = (p?.length || 0) - 1;
  if (!(p?.[last] > 0)) return [];
  const day = i => Date.parse(daily.days[i]) / 864e5, sign = (v, f) => ltr(lang, (v < 0 ? '-' : '+') + f(Math.abs(v)));
  return [1, 7, 30].flatMap(n => {
    const i = p.findLastIndex((v, i) => v != null && day(i) <= day(last) - n), d = day(last) - day(i);
    return i < 0 || d >= n + 2 ? [] : `**${t(lang, 'chg', { n: d })}** ${t(lang, 'pw')} ${sign((p[last] - p[i]) * 1e6, v => power(lang, v))} · ${t(lang, 'members')} ${sign(m[last] - m[i], String)}`;
  });
}
const CODES = ['en', 'ko', 'ja', 'zh-Hans', 'zh-Hant', 'de', 'fr', 'es', 'pt', 'ru', 'tr', 'it', 'pl', 'th', 'id', 'ar', 'vi', 'nl', 'uk', 'ms'];
const names = lang => new Intl.DisplayNames(lang, { type: 'language' });
function recruiting(lang, r) {
  if (!r?.public_label) return [];
  const lv = r.condition_level, code = CODES.find(c => names('en').of(c) === r.language_label), line = (key, v) => `${t(lang, key)}: ${v}`;
  return [`**${t(lang, 'recruit')}**`, line('join', { Open: t(lang, 'open'), 'Apply Only': t(lang, 'apply') }[r.public_label] || safe(r.public_label)),
    [lv && line('minF', lv >= 35 ? `FC${Math.floor((lv - 30) / 5)}` : lv), r.condition_power && line('minP', ltr(lang, power(lang, r.condition_power)))].filter(Boolean).join(' · '),
    r.language_label && line('language', r.language_label === 'All languages' ? t(lang, 'anyLang') : code ? names(lang).of(code) : safe(r.language_label))].filter(Boolean);
}
export const infoEmbed = (lang, kid, al, daily, recruit) => ({
  title: `📋 [${al.tag}] ${al.name || ''}`.trim(), url: `${PAGE}#/k/${kid}/a/${al.aid}`, color: ICE,
  description: [[`#${kid} · ${t(lang, 'rank', { r: al.rank })}`, `**${t(lang, 'ally')}** ${ltr(lang, power(lang, al.power))}`,
    `**${t(lang, 'members')}** ${ltr(lang, `${al.count ?? '?'} / ${al.max ?? 100}`)}`, ...(al.leader ? [`**${t(lang, 'leader')}** ${safe(al.leader)}`] : [])],
  changes(lang, daily, al.aid), recruiting(lang, recruit)].filter(b => b.length).map(b => b.join('\n')).join('\n\n'),
});
