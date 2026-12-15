// 사이트가 모아 둔 데이터에서 알릴 내용을 골라 디스코드 글로 만든다. 네트워크는 쓰지 않는다.
export const PAGE = 'https://suyeong-cookie.github.io/WhiteOutSurvival_User_Status/';
const DAY = 86400, CYCLE = 2 * DAY; // 곰 사냥은 이틀에 한 번
const LEAD = 30 * 60;               // 곰 사냥 30분 전에 알린다
const TOP = 30, SHOWN = 15;         // 전투력은 상위 30명, 이름은 한 번에 15명까지
const TRAP = { 4: 1, 19: 2 };       // 데이터의 함정 번호 → 게임의 사냥 함정 1, 2
const ICE = 0x4aa3df, UP = 0x3fa06a, BEAR = 0xe8a23a, WAR = 0xd9363c;

export const day = (now, ago = 0) => new Date((now - ago * DAY) * 1000).toISOString().slice(0, 10);
// 닉네임에 든 기호가 굵은 글씨나 링크로 바뀌지 않게 하고, 아랍어 이름이 줄 순서를 뒤집지 않게 감싼다
export const safe = s => '⁨' + String(s ?? '').replace(/\s+/g, ' ').trim().replace(/[\\*_~`|<>[\]()#@:-]/g, '\\$&') + '⁩';
const comma = n => Math.round(n).toLocaleString('en-US');
export const power = n => {
  const man = Math.round((n || 0) / 1e4), eok = Math.floor(man / 1e4);
  return eok ? `${comma(eok)}억${man % 1e4 ? ` ${comma(man % 1e4)}만` : ''}` : man ? `${comma(man)}만` : comma(n || 0);
};
const short = n => n >= 1e8 ? `${(n / 1e8).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}억` : power(n);
const when = t => `<t:${t}:F> (<t:${t}:R>)`; // 보는 사람의 시간대로 바뀌어 보인다

// ── 들어온 유저, 나간 유저 ──
// 기록 한 줄: [날짜, 영주 ID, 이름, 전투력, 상대 왕국]
export function moves(track, since) {
  const pick = (rows, dir) => (rows || []).filter(r => r[0] >= since)
    .map(([d, id, name, p, kid]) => ({ key: `${dir}:${d}:${id}:${kid ?? ''}`, id, name, p, kid }))
    .sort((a, b) => (b.p || 0) - (a.p || 0));
  return { in: pick(track.in, 'in'), out: pick(track.out, 'out') };
}

export function movesEmbed(kid, m, shown = SHOWN) {
  const who = r => `• **${r.name ? safe(r.name) : 'ID ' + r.id}** · ${power(r.p)} · `;
  const part = (title, rows, where) => rows.length ? [`**${title} ${rows.length}명**`,
    ...rows.slice(0, shown).map(r => who(r) + where(r)), ...(rows.length > shown ? [`외 ${rows.length - shown}명`] : [])].join('\n') : '';
  return {
    title: `🚚 왕국 #${kid} 들어온 유저·나간 유저`, url: `${PAGE}#/k/${kid}/changes`, color: ICE,
    description: [part('들어온 유저', m.in, r => r.kid ? `#${r.kid} → #${kid}` : '원래 왕국 확인 중'),
      part('나간 유저', m.out, r => r.kid ? `#${kid} → #${r.kid}` : '옮긴 왕국 확인 중')].filter(Boolean).join('\n\n'),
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

export const jumpsEmbed = (kid, rows, shown = SHOWN) => ({
  title: `📈 왕국 #${kid} 전투력 급상승`, url: `${PAGE}#/k/${kid}/changes`, color: UP,
  description: rows.slice(0, shown).map(r => `• **${r.tag ? `\\[${safe(r.tag)}\\] ` : ''}${r.name ? safe(r.name) : 'ID ' + r.id}** · 왕국 ${r.rank}위 · ${power(r.p)} (+${power(r.up)}, +${r.pct.toFixed(1)}%)`).join('\n'),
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

export const bearEmbed = (kid, b) => ({
  title: `🐻 [${b.tag}] 사냥 함정 ${b.trap} 곰 사냥이 곧 시작됩니다`, color: BEAR,
  description: `시작 ${when(b.at)}\n왕국 #${kid}${b.guess ? '\n지난 시각에 이틀을 더해 계산한 예상 시각입니다.' : ''}`,
});

// ── SvS 상대 비교 ──
const ROWS = [['located', '활동 유저', n => `${comma(n)}명`], ['gov_power', '영주 전투력'], ['alliance_power', '연맹 전투력'], ['troop_power', '부대 전투력'], ['hero_total', '영웅 총 전투력'], ['kills', '처치']];
export function match(page) {
  const kv = page?.kvk_matchup;
  if (!kv?.season) return null;
  if (kv.bye) return { key: `${kv.season}:bye`, season: kv.season, start: kv.war_start, bye: true };
  return kv.us && kv.opponent?.kid ? { key: `${kv.season}:${kv.opponent.kid}`, season: kv.season, start: kv.war_start, us: kv.us, them: kv.opponent } : null;
}

export function svsEmbed(kid, m, usPage, themPage) {
  const title = `⚔️ SvS 시즌 ${m.season}: 왕국 #${kid} 대 `, start = m.start ? [`${m.start} 시작`] : [];
  if (m.bye) return { title: title + '부전승', color: WAR, description: start.join('\n') || undefined };
  const rec = p => { const k = p?.throne?.kvk; return k?.won != null && k.lost != null ? `점령한 성 ${k.won}, 잃은 성 ${k.lost}` : '기록 없음'; };
  const rows = ROWS.filter(([f]) => m.us[f] && m.them[f]).map(([f, label, show = short]) => {
    const a = m.us[f], b = m.them[f];
    return `${a === b ? '⬜' : a > b ? '🟦' : '🟥'} **${label}** ${show(a)} 대 ${show(b)}`;
  });
  return {
    title: title + `#${m.them.kid}`, url: `${PAGE}#/vs/${kid}/${m.them.kid}`, color: WAR,
    description: [...start, '', ...rows, '', '**지난 왕성 전투**', `#${kid}: ${rec(usPage)}`, `#${m.them.kid}: ${rec(themPage)}`].join('\n').trim(),
    footer: { text: `🟦 #${kid} 우세  🟥 #${m.them.kid} 우세` },
  };
}
