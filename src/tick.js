// 5분마다 실행: 새로 생긴 일을 골라 채널에 올린다.
//   room:<서버>  채널, 왕국, 곰 사냥 연맹 (명령어로만 바뀐다)
//   sent:<서버>  이미 보낸 알림           (여기서만 바뀐다)
import * as A from './alerts.js';
import { send } from './discord.js';
import { source } from './data.js';

const HOUR = 3600;

export async function tick(env, store, now = Date.now() / 1000) {
  const src = source(env), min = Math.floor(now / 60) % 60, slot = min - min % 5;
  for (const [key, room] of await store.list('room:')) {
    const id = key.slice(5), sent = await store.get('sent:' + id) || {}, before = JSON.stringify(sent);
    const run = async (name, job) => {
      try { await job(); } catch (e) {
        console.error(name, id, e.message);
        if (e.lost) sent.err = { at: Math.floor(now), text: e.message };
      }
    };
    const post = async embed => { await send(env, room.channel, { embeds: [embed] }); delete sent.err; };
    for (const [kid, aid] of room.bears || []) await run('곰 사냥', () => bear(kid, aid));
    for (const kid of room.kids) {
      if (slot % 15 === 0) await run('변화', () => changes(kid));
      if (slot === 5) await run('SvS', () => svs(kid));
    }
    if (JSON.stringify(sent) !== before) await store.put('sent:' + id, sent);

    async function bear(kid, aid) {
      const done = sent.bear ??= {};
      for (const k in done) if (done[k] < now - 12 * HOUR) delete done[k];
      for (const b of A.soon(A.bears(await src.terr(kid), now).filter(b => b.aid === aid), now)) {
        if (Math.abs((done[b.key] ?? 0) - b.at) < HOUR) continue; // 시각이 몇 분 고쳐진 같은 사냥
        await post(A.bearEmbed(kid, b));
        done[b.key] = b.at;
      }
    }

    async function changes(kid) {
      const t = await src.track(kid);
      if (!t) return;
      const since = A.day(now, 2), m = A.moves(t, since), ups = A.jumps(t, +env.JUMP || 2, since), all = [...m.in, ...m.out, ...ups];
      const old = sent.seen?.[kid], fresh = r => !old.includes(r.key), save = keys => { (sent.seen ??= {})[kid] = keys; };
      if (!old) return save(all.map(r => r.key)); // 처음 켠 때에 이미 있던 일은 보내지 않는다
      const keep = old.filter(k => k.split(':')[1] >= A.day(now, 4)), add = rows => { keep.push(...rows.map(r => r.key)); save(keep); };
      const ins = m.in.filter(fresh), outs = m.out.filter(fresh), up = ups.filter(fresh);
      if (ins.length || outs.length) { await post(A.movesEmbed(kid, { in: ins, out: outs })); add([...ins, ...outs]); }
      if (up.length) { await post(A.jumpsEmbed(kid, up)); add(up); }
    }

    async function svs(kid) {
      const us = await src.kingdom(kid), m = A.match(us), old = sent.svs?.[kid];
      if (!m || m.key === old) return;
      if (old) await post(A.svsEmbed(kid, m, us, m.bye ? null : await src.kingdom(m.them.kid).catch(() => null)));
      (sent.svs ??= {})[kid] = m.key;
    }
  }
}
