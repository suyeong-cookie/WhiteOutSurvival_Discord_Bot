// 디스코드와 주고받는 부분
const AGENT = 'DiscordBot (https://github.com/suyeong-cookie/WhiteOutSurvival_Discord_Bot, 1.0)';
const hex = s => Uint8Array.from(s.match(/../g) || [], b => parseInt(b, 16));

// 무료 요금제는 한 번 실행할 때 바깥 주소를 50번까지만 부를 수 있다. 다 쓰면 멈추고 다음 실행에서 이어 간다
export function spend(env) {
  if (env.budget && --env.budget.left < 0) throw new Error('이번 실행에서 부를 수 있는 횟수를 다 썼습니다');
}

// 디스코드가 보낸 요청이 맞는지 서명으로 확인한다
export async function signed(req, body, publicKey) {
  const sig = req.headers.get('X-Signature-Ed25519') || '', at = req.headers.get('X-Signature-Timestamp') || '';
  if (!/^[0-9a-f]{128}$/i.test(sig) || !at) return false;
  const key = await crypto.subtle.importKey('raw', hex(publicKey), { name: 'Ed25519' }, false, ['verify']);
  return crypto.subtle.verify({ name: 'Ed25519' }, key, hex(sig), new TextEncoder().encode(at + body));
}

export class DiscordError extends Error {
  constructor(status, code, text) { super(`디스코드 ${status} ${code ?? ''} ${text ?? ''}`.trim()); this.status = status; this.code = code; }
  get lost() { return this.status === 403 || this.status === 404; } // 채널이 없어졌거나 쓸 권한이 없다
}

export async function discord(env, method, path, body, tries = 3) {
  spend(env);
  const res = await fetch((env.DISCORD_API || 'https://discord.com/api/v10') + path, {
    method, headers: { Authorization: 'Bot ' + env.DISCORD_TOKEN, 'Content-Type': 'application/json', 'User-Agent': AGENT },
    body: body && JSON.stringify(body),
  });
  if (res.ok) return res.status === 204 ? null : res.json();
  const err = await res.json().catch(() => ({}));
  if (tries > 1 && (res.status === 429 || res.status >= 500) && !(err.retry_after > 10)) {
    await new Promise(r => setTimeout(r, (err.retry_after ?? 1) * 1000));
    return discord(env, method, path, body, tries - 1);
  }
  throw new DiscordError(res.status, err.code, err.message);
}

const quiet = body => ({ ...body, allowed_mentions: { parse: [] } }); // 닉네임에 @everyone 이 있어도 부르지 않는다
export const send = (env, channel, body) => discord(env, 'POST', `/channels/${channel}/messages`, quiet(body));
export const answer = (env, i, body) => discord(env, 'PATCH', `/webhooks/${i.application_id}/${i.token}/messages/@original`, quiet(body));
