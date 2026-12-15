// 봇이 쓰는 문장. 언어마다 lang/<언어>.json 하나이고, {이름} 자리에 값이 들어간다.
import ko from './lang/ko.json' with { type: 'json' };
import en from './lang/en.json' with { type: 'json' };
import es from './lang/es.json' with { type: 'json' };
import pt from './lang/pt.json' with { type: 'json' };
import fr from './lang/fr.json' with { type: 'json' };
import de from './lang/de.json' with { type: 'json' };
import ru from './lang/ru.json' with { type: 'json' };
import tr from './lang/tr.json' with { type: 'json' };
import cn from './lang/zh-CN.json' with { type: 'json' };
import tw from './lang/zh-TW.json' with { type: 'json' };
import ja from './lang/ja.json' with { type: 'json' };
import it from './lang/it.json' with { type: 'json' };
import pl from './lang/pl.json' with { type: 'json' };
import th from './lang/th.json' with { type: 'json' };
import id from './lang/id.json' with { type: 'json' };
import ar from './lang/ar.json' with { type: 'json' };

export const TEXT = { ko, en, es, pt, fr, de, ru, tr, 'zh-CN': cn, 'zh-TW': tw, ja, it, pl, th, id, ar };
export const LANGS = { ko: '한국어', en: 'English', es: 'Español', pt: 'Português', fr: 'Français', de: 'Deutsch', ru: 'Русский', tr: 'Türkçe', 'zh-CN': '简体中文', 'zh-TW': '繁體中文', ja: '日本語', it: 'Italiano', pl: 'Polski', th: 'ไทย', id: 'Indonesia', ar: 'العربية' };
// 디스코드 앱의 언어 이름 → 우리 언어 이름 (아랍어는 디스코드 앱에 없다)
export const LOCALES = { ko: 'ko', 'en-US': 'en', 'en-GB': 'en', 'es-ES': 'es', 'es-419': 'es', 'pt-BR': 'pt', fr: 'fr', de: 'de', ru: 'ru', tr: 'tr', 'zh-CN': 'zh-CN', 'zh-TW': 'zh-TW', ja: 'ja', it: 'it', pl: 'pl', th: 'th', id: 'id' };
export const langOf = locale => LOCALES[locale] || 'en';

export const t = (lang, key, v = {}) => (TEXT[lang] || en)[key].replace(/\{(\w+)\}/g, (_, k) => v[k]);
// 아랍어 글에서 숫자와 화살표 순서가 뒤집히지 않게 묶는다
export const ltr = (lang, s) => lang === 'ar' ? `⁦${s}⁩` : s;

const comma = n => Math.round(n).toLocaleString('en-US');
// 한국어는 억과 만, 나머지는 게임처럼 K, M, B
export function power(lang, n, brief) {
  n ||= 0;
  if (lang !== 'ko') {
    for (const [u, s] of [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) if (n >= u * .9995) { const x = n / u; return x.toFixed(x >= 100 ? 1 : 2) + s; }
    return comma(n);
  }
  if (brief && n >= 1e8) return (n / 1e8).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '억';
  const man = Math.round(n / 1e4), eok = Math.floor(man / 1e4);
  return eok ? `${comma(eok)}억${man % 1e4 ? ` ${comma(man % 1e4)}만` : ''}` : man ? `${comma(man)}만` : comma(n);
}
export const people = (lang, n) => comma(n) + (lang === 'ko' ? '명' : '');
