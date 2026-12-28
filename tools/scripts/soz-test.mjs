#!/usr/bin/env node
/**
 * The words of the game in Chinese and Japanese:  node tools/scripts/soz-test.mjs
 * Every t('...') in the sources has an entry in src/ui/text.ts and every entry is used; places to fill in ({name}) and the way of writing are right; the first
 * script in index.html has all its words and picks the right language.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
const root = path.resolve(import.meta.dirname, '../..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0, n = 0; const check = (ok, what) => { n++; if (!ok) { bad++; console.log('FAIL ', what); } };
const plain = (s) => vm.runInNewContext(s), STRING = String.raw`'(?:[^'\\\n]|\\.)*'`;

// The table, read as text: importing it would keep a key that stands there twice from being seen.
const table = new Map(), text = read('src/ui/text.ts'), from = text.indexOf('const WORDS'), rows = text.slice(from, text.indexOf('\n};', from));
for (const m of rows.matchAll(new RegExp(String.raw`^  (${STRING}): \[(${STRING}), (${STRING})\],$`, 'gm'))) { const [en, zh, ja] = m.slice(1).map(plain); check(!table.has(en), `twice in the table: ${en}`); table.set(en, { zh, ja }); }
check(table.size > 100 && table.size === rows.split('\n').filter((l) => l.startsWith("  '")).length, `lines of the table that could not be read (${table.size} read)`);

const used = new Set(), files = fs.readdirSync(path.join(root, 'src'), { recursive: true }).map((f) => 'src/' + String(f).replace(/\\/g, '/')).filter((f) => f.endsWith('.ts') && f !== 'src/ui/text.ts' && !f.includes('/checks/'));
for (const f of files) {
  const code = read(f); if (!/from '[./]+(ui\/)?text'/.test(code)) continue;
  for (const m of code.matchAll(/(?<![\w.$])t\(/g)) {
    const key = new RegExp(`^${STRING}`).exec(code.slice(m.index + 2))?.[0];
    check(!!key, `${f}: t() wants a whole sentence, written out: ${code.slice(m.index, m.index + 60)}`); if (key) used.add(plain(key));
  }
}
for (const k of used) check(table.has(k), `not in the table: ${k}`);
for (const k of table.keys()) check(used.has(k), `nobody says this any more: ${k}`);

const holes = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join(), NEVER = /神|上帝|[<>"']|[ａ-ｚＡ-Ｚ０-９]|\u3000/;
const fits = (en, said, lang) => {
  check(!!said && said !== en, `${lang}: nothing said for ${en}`); check(holes(en) === holes(said), `${lang}: places to fill in differ: ${en} / ${said}`); check(!NEVER.test(said), `${lang}: a sign or word that must not be there: ${said}`);
  if (lang === 'zh') check(!/[\u3040-\u30ff]/.test(said), `zh: Japanese letters: ${said}`);
};
for (const [en, w] of table) for (const lang of ['zh', 'ja']) fits(en, w[lang], lang);

// index.html
const html = read('index.html'), head = /<script>([\s\S]*?)<\/script>/.exec(html)[1];
const visit = (languages, search = '') => { const documentElement = { lang: 'en', classList: { add() {} } }, w = { location: { search }, navigator: { languages }, document: { documentElement }, addEventListener() {} }; vm.runInNewContext(head, w); return { lang: documentElement.lang, words: w.WORDS }; };
const zh = visit(['zh-CN']).words, ja = visit(['ja']).words, keys = ['gl', 'load', 'oops', 'tag', 'view'];
for (const [lang, w] of [['zh', zh], ['ja', ja]]) { check(Object.keys(w).sort().join() === keys.join(), `index.html, ${lang}: ${Object.keys(w)}`); for (const k of keys) fits('', w[k], lang); }
for (const [languages, search, want] of [
  [['zh-CN', 'zh', 'en'], '', 'zh-Hans'], [['zh'], '', 'zh-Hans'], [['zh-SG'], '', 'zh-Hans'], [['zh-Hans-HK'], '', 'zh-Hans'], [['ja-JP', 'ja', 'en-US'], '', 'ja'], [['ja'], '', 'ja'], [['de-DE', 'de', 'ja'], '', 'ja'],
  [['zh-TW', 'zh', 'en-US', 'en'], '', 'en'], [['zh-HK', 'zh'], '', 'en'], [['zh-MO'], '', 'en'], [['zh-Hant-TW', 'zh-Hant'], '', 'en'], [['zh-TW', 'zh', 'ja'], '', 'ja'], [['zh-TW', 'zh-CN'], '', 'zh-Hans'],
  [['en-US', 'zh-CN'], '', 'en'], [['tr-TR', 'tr', 'ja'], '', 'en'], [['es-ES', 'zh-CN'], '', 'en'], [['fr-FR'], '', 'en'], [[], '', 'en'],
  [['en-US'], '?lang=zh', 'zh-Hans'], [['en-US'], '?play&lang=ja', 'ja'], [['ja'], '?lang=en', 'en'], [['ja'], '?lang=tr', 'en'], [['zh-CN'], '?lang=zh-TW', 'en'], [['zh-CN'], '?lang=es', 'en'], [['ja'], '?lang=', 'ja'],
]) { const got = visit(languages, search).lang; check(got === want, `${languages} ${search}: ${got}, not ${want}`); }
console.log(bad ? `${bad} of ${n} wrong` : `PASS  ${table.size} sentences in two languages, ${n} checks`); process.exit(bad ? 1 : 0);
