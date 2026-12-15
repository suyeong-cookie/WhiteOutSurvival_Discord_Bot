// 배포할 때 봇을 디스코드에 연결한다.
//   node scripts/setup.mjs app            서명 확인에 쓸 공개 키를 알아낸다
//   node scripts/setup.mjs connect <주소>  명령어와 봇 주소를 등록하고 초대 링크를 적는다
import { appendFileSync } from 'node:fs';
import { COMMANDS } from '../src/commands.js';
import { discord } from '../src/discord.js';

const env = { DISCORD_TOKEN: process.env.DISCORD_TOKEN?.trim(), DISCORD_API: process.env.DISCORD_API };
const write = (file, text) => file ? appendFileSync(file, text + '\n') : console.log(text);
const [mode, url] = process.argv.slice(2);

const app = await discord(env, 'GET', '/applications/@me').catch(e => {
  console.log(`::error::봇 토큰을 확인해 주세요 (DISCORD_TOKEN). ${e.message}`);
  process.exit(1);
});
if (mode === 'app') write(process.env.GITHUB_ENV, `PUBLIC_KEY=${app.verify_key}`);
else if (mode === 'connect') {
  await discord(env, 'PUT', `/applications/${app.id}/commands`, COMMANDS);
  console.log(`명령어 ${COMMANDS.length}개 등록`);
  for (let n = 1; ; n++) { // 디스코드가 이 주소를 바로 불러 확인한다. 새 주소는 열리는 데 시간이 걸릴 수 있다
    try { await discord(env, 'PATCH', '/applications/@me', { interactions_endpoint_url: url }); break; } catch (e) {
      if (n === 6) { console.log(`::error::봇 주소 등록 실패: ${e.message}`); process.exit(1); }
      await new Promise(r => setTimeout(r, 10e3));
    }
  }
  console.log('봇 주소 등록');
  const invite = `https://discord.com/oauth2/authorize?client_id=${app.id}&scope=bot+applications.commands&permissions=19456`;
  write(process.env.GITHUB_STEP_SUMMARY, `## 봇이 준비됐습니다\n\n[디스코드 서버에 봇 초대하기](${invite})\n\n초대한 뒤 알림을 받을 채널에서 \`/알림 켜기\`를 입력하고 왕국 번호를 적으세요.`);
} else process.exit(2);
