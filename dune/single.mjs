// dist/ 를 HTML 파일 하나로 합친다. 더블클릭만으로 실행할 수 있다.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const dir = new URL('./dist/', import.meta.url), assets = new URL('assets/', dir);
const file = (ext) => readFileSync(new URL(readdirSync(assets).find((f) => f.endsWith(ext)), assets), 'utf8');
const css = file('.css')
  .replace(/,\s*url\([^)]*\.woff\)\s*format\(["']?woff["']?\)/g, '')
  .replace(/url\(["']?(?:\.\/)?([^)"']+\.woff2)["']?\)/g, (_, f) => `url(data:font/woff2;base64,${readFileSync(new URL(f, assets)).toString('base64')})`);
// 음악 파일도 안에 넣는다. 파일로 열면 옆의 파일을 읽을 수 없기 때문이다
const tunes = readdirSync(assets).filter((f) => f.endsWith('.m4a')); let code = file('.js');
for (const f of tunes) { const name = f.replace(/[.]/g, '\\.'), at = new RegExp(`new URL\\((["'\`])(?:\\./)?${name}\\1,\\s*import\\.meta\\.url\\)\\.href|(["'\`])[^"'\`]*${name}\\2`), before = code; code = code.replace(at, () => `"data:audio/mp4;base64,${readFileSync(new URL(f, assets)).toString('base64')}"`); if (code === before || code.includes(f)) throw new Error(`${f}를 넣지 못했습니다`); }
const js = code.replace(/<\/script/gi, '<\\/script');
const html = readFileSync(new URL('index.html', dir), 'utf8')
  .replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`)
  .replace(/<script type="module"[^>]*><\/script>/, () => `<script type="module">${js}</script>`);
if (/(?:src|href)="\.\/assets|url\((?!data:)/.test(html.replace(js, ''))) throw new Error('합쳐지지 않은 파일이 남아 있습니다');
writeFileSync(new URL('manys-dune.html', dir), html);
console.log(`dist/manys-dune.html ${(html.length / 1e6).toFixed(1)}MB`);
