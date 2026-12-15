import { DurableObject } from 'cloudflare:workers';
import { signed } from './discord.js';
import { isPrivate, respond, suggest } from './commands.js';
import { tick } from './tick.js';

export class Store extends DurableObject {
  get(key) { return this.ctx.storage.get(key); }
  put(key, value) { return this.ctx.storage.put(key, value); }
  drop(keys) { return this.ctx.storage.delete(keys); }
  async list(prefix) { return [...await this.ctx.storage.list({ prefix })]; }
}
const open = env => env.STORE.get(env.STORE.idFromName('main'));

export default {
  async fetch(req, env, ctx) {
    if (req.method !== 'POST') return new Response('wos-discord-bot');
    const body = await req.text();
    if (!await signed(req, body, env.PUBLIC_KEY)) return new Response('bad signature', { status: 401 });
    const i = JSON.parse(body);
    if (i.type === 1) return Response.json({ type: 1 });
    if (i.type === 4) return Response.json({ type: 8, data: { choices: await suggest(env, open(env), i).catch(() => []) } });
    if (i.type !== 2) return new Response('unknown', { status: 400 });
    ctx.waitUntil(respond(env, open(env), i)); // 자료를 받는 동안 '생각 중'으로 보이고, 다 되면 답으로 바뀐다
    return Response.json({ type: 5, data: isPrivate(i) ? { flags: 64 } : {} });
  },
  async scheduled(event, env) { await tick(env, open(env), event.scheduledTime / 1000); },
};
