// dist/ 를 HTML 파일 하나로 합친다. 더블클릭만으로 실행할 수 있다.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const dir = new URL('./dist/', import.meta.url), assets = new URL('assets/', dir);
const file = (ext) => readFileSync(new URL(readdirSync(assets).find((f) => f.endsWith(ext)), assets), 'utf8');
const css = file('.css')
  .replace(/,\s*url\([^)]*\.woff\)\s*format\(["']?woff["']?\)/g, '')
  .replace(/url\(["']?(?:\.\/)?([^)"']+\.woff2)["']?\)/g, (_, f) => `url(data:font/woff2;base64,${readFileSync(new URL(f, assets)).toString('base64')})`);
const js = file('.js').replace(/<\/script/gi, '<\\/script');
const html = readFileSync(new URL('index.html', dir), 'utf8')
  .replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`)
  .replace(/<script type="module"[^>]*><\/script>/, () => `<script type="module">${js}</script>`);
if (/(?:src|href)="\.\/assets|url\((?!data:)/.test(html.replace(js, ''))) throw new Error('합쳐지지 않은 파일이 남아 있습니다');
writeFileSync(new URL('manys-dune.html', dir), html);
console.log(`dist/manys-dune.html ${(html.length / 1e6).toFixed(1)}MB`);
