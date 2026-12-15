// 5분마다 실행: 새로 생긴 일을 골라 채널에 올린다.
//   room:<서버>  채널, 왕국, 언어, 곰 사냥 연맹 (명령어로만 바뀐다)
//   sent:<서버>  이미 보낸 알림           (여기서만 바뀐다)
//   terr:<왕국>  받아 둔 곰 사냥 시각     (1시간마다 새로 받는다)
//   gifts        읽은 적 있는 기프트 코드, 하루 안에 새로 나온 코드, 곳마다 마지막으로 읽은 시각
import * as A from './alerts.js';
import { send } from './discord.js';
import { GIFTS, source } from './data.js';

const HOUR = 3600, CALLS = 45, GIVE_UP = 72 * HOUR; // 사흘 동안 글을 못 올린 채널은 정리한다

export async function tick(env, store, now = Date.now() / 1000) {
  env = { ...env, budget: { left: CALLS } };
  const src = source(env), turn = Math.floor(now / 300), rooms = await store.list('room:'), from = turn % (rooms.length || 1);
  const fresh = rooms.length ? await gifts() : [];
  for (const [key, room] of [...rooms.slice(from), ...rooms.slice(0, from)]) { // 횟수가 모자랄 때 늘 같은 곳이 밀리지 않게 순서를 돌린다
    const id = key.slice(5), lang = room.lang || 'ko'; // 언어를 고를 수 없던 때에 켠 채널은 한국어
    let gone = false;
    const sent = await store.get('sent:' + id) || {}, before = JSON.stringify(sent);
    const run = async (name, job) => {
      try { await job(); } catch (e) {
        console.error(name, id, e.message);
        if (!e.lost) return;
        sent.err = { at: Math.floor(now), since: sent.err?.since ?? Math.floor(now), text: e.message };
        gone = now - sent.err.since > GIVE_UP;
      }
    };
    const post = async embed => { await send(env, room.channel, { embeds: [embed] }); delete sent.err; };
    for (const [kid, aid] of room.bears || []) await run('곰 사냥', () => bear(kid, aid));
    const codes = fresh.filter(c => !sent.gift?.includes(c));
    if (codes.length) await run('기프트 코드', async () => { await post(A.giftEmbed(lang, codes)); sent.gift = fresh; });
    for (const kid of room.kids) { // 왕국마다 차례를 나눠 변화는 15분, SvS 는 1시간에 한 번 본다
      if (turn % 3 === kid % 3) await run('변화', () => changes(kid));
      if (turn % 12 === kid % 12) await run('SvS', () => svs(kid));
    }
    if (gone) await store.drop([key, 'sent:' + id]);
    else if (JSON.stringify(sent) !== before) await store.put('sent:' + id, sent);

    async function bear(kid, aid) {
      const done = sent.bear ??= {};
      for (const k in done) if (done[k] < now - 12 * HOUR) delete done[k];
      for (const b of A.soon(A.bears(await hunts(kid), now).filter(b => b.aid === aid), now)) {
        if (Math.abs((done[b.key] ?? 0) - b.at) < HOUR) continue; // 시각이 몇 분 고쳐진 같은 사냥
        await post(A.bearEmbed(lang, kid, b));
        done[b.key] = b.at;
      }
    }

    async function hunts(kid) {
      const old = await store.get('terr:' + kid);
      if (old && now - old.at < HOUR) return old.terr;
      try {
        const t = await src.terr(kid), terr = t && { ts: t.ts, a: t.a, t: t.t };
        await store.put('terr:' + kid, { at: now, terr });
        return terr;
      } catch (e) { if (old) return old.terr; throw e; }
    }

    async function changes(kid) {
      const t = await src.track(kid);
      if (!t) return;
      const since = A.day(now, 2), m = A.moves(t, since), ups = A.jumps(t, +env.JUMP || 2, since), all = [...m.in, ...m.out, ...ups];
      const old = sent.seen?.[kid], fresh = r => !old.includes(r.key), save = keys => { (sent.seen ??= {})[kid] = keys; };
      if (!old) return save(all.map(r => r.key)); // 처음 켠 때에 이미 있던 일은 보내지 않는다
      const keep = old.filter(k => k.split(':')[1] >= A.day(now, 4)), add = rows => { keep.push(...rows.map(r => r.key)); save(keep); };
      const ins = m.in.filter(fresh), outs = m.out.filter(fresh), up = ups.filter(fresh);
      if (ins.length || outs.length) { await post(A.movesEmbed(lang, kid, { in: ins, out: outs })); add([...ins, ...outs]); }
      if (up.length) { await post(A.jumpsEmbed(lang, kid, up)); add(up); }
    }

    async function svs(kid) {
      const us = await src.kingdom(kid), m = A.match(us), old = sent.svs?.[kid];
      if (!m || m.key === old) return;
      if (old) await post(A.svsEmbed(lang, kid, m, us, m.bye ? null : await src.kingdom(m.them.kid).catch(() => null)));
      (sent.svs ??= {})[kid] = m.key;
    }
  }
  // 10분마다 두 곳을 읽고, 하루 안에 새로 나온 코드를 돌려준다. 어느 곳이든 처음 읽을 때 있던 코드는 이미 끝났을 수 있어서 기준으로만 삼는다
  async function gifts() {
    const g = await store.get('gifts') || { seen: [], read: {}, fresh: [] }, before = JSON.stringify(g);
    g.fresh = g.fresh.filter(([, at]) => now - at < 24 * HOUR);
    if (turn % 2 === 0) for (const name in GIFTS) {
      try {
        const list = await src.gifts(name) || [], first = !g.read[name];
        for (const c of list) {
          const id = c.toLowerCase();
          if (g.seen.includes(id)) continue;
          g.seen.push(id);
          if (!first) g.fresh.push([c, Math.floor(now)]);
        }
        g.read[name] = Math.floor(now);
      } catch (e) { console.error('기프트 코드', name, e.message); }
    }
    g.seen = g.seen.slice(-500);
    if (JSON.stringify(g) !== before) await store.put('gifts', g);
    return g.fresh.map(([c]) => c);
  }
}
