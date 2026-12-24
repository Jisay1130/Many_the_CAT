// src/music/cues.ts 의 악보를 연주해 src/music/baked/*.m4a 로 굽는다. 곡을 고친 뒤에만 실행하면 된다.
// 사용법: npm run music            모든 곡
//         npm run music -- ride    고른 곡만
//         npm run music -- info    굽지 않고 되풀이할 자리(tunes.json)만
// Chrome과 macOS의 afconvert가 필요하다.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const ALL = ['theme', 'hush', 'desert', 'siege', 'flight', 'duel', 'ride', 'arena', 'lullaby', 'legend', 'dream', 'arrival', 'summon', 'crown'], names = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
const out = new URL('./src/music/baked/', import.meta.url), tmp = new URL('./.shots/wav/', import.meta.url), RATE = 48000, /** 긴장한 층의 크기 (dB) */ TENSE = -16.5; mkdirSync(out, { recursive: true }); mkdirSync(tmp, { recursive: true });
const server = await createServer({ root: new URL('.', import.meta.url).pathname, server: { port: 5297, hmr: false, watch: null }, logLevel: 'error' }); await server.listen();
const base = server.resolvedUrls.local[0], b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });

/** 크게 들리는 곳의 크기를 맞추고, 튀는 봉우리는 앞을 내다보며 부드럽게 누른다 */
function master(ch, target) {
  const N = ch[0].length, W = RATE * 0.4, loud = [], a = Math.exp((-2 * Math.PI * 70) / RATE);
  { const y = ch.map(() => [0, 0]); let e = 0; for (let i = 0; i < N; i++) { for (let k = 0; k < ch.length; k++) { const h = a * (y[k][0] + ch[k][i] - y[k][1]); y[k][0] = h; y[k][1] = ch[k][i]; e += h * h; } if (i % W === W - 1) { loud.push(Math.sqrt(e / W / 2)); e = 0; } } }
  loud.sort((p, q) => p - q); const g = 10 ** (target / 20) / loud[Math.floor(loud.length * 0.9)], CEIL = 0.89, L = Math.round(RATE * 0.004), rel = Math.exp(-1 / (RATE * 0.16)); let env = 1, held = 0;
  const need = new Float32Array(N); for (let i = 0; i < N; i++) { let m = 1e-9; for (const d of ch) { const v = Math.abs(d[i]); if (v > m) m = v; } need[i] = Math.min(1, CEIL / (m * g)); }
  // 앞으로 L 샘플 안의 가장 낮은 값을 따라 내려간다
  const q = []; let head = 0, most = 1; for (let i = 0; i < N; i++) { const j = Math.min(N - 1, i + L); while (q.length > head && need[q[q.length - 1]] >= need[j]) q.pop(); q.push(j); while (q[head] < i) head++; const m = need[q[head]]; env = m < env ? Math.max(m, env - (1 - m) / L * 1.6) : 1 - (1 - env) * rel; if (m > env) env = Math.min(env, m); if (env < 0.999) held++; most = Math.min(most, env); for (const d of ch) d[i] = Math.max(-0.97, Math.min(0.97, d[i] * g * env)); }
  return { gain: g, held: held / N, most };
}
function wav(ch) {
  const N = ch[0].length, b = Buffer.alloc(44 + N * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + N * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) for (let k = 0; k < 2; k++) b.writeInt16LE(Math.round(ch[k][i] * 32767), 44 + i * 4 + k * 2); return b;
}
async function bake(n) {
  const p = await b.newPage(); p.on('pageerror', (e) => console.error(n, e.message)); await p.goto(`${base}package.json`).catch(() => {}); const t0 = Date.now();
  const r = await p.evaluate(async (n) => {
    const [C, R] = await Promise.all([import('/src/music/cues.ts'), import('/src/music/render.ts')]), q = C.cueOf(n), f = C.cueOf(n === 'theme' ? 'finale' : n), t = performance.now(), buf = await R.render(q, 48000), ms = performance.now() - t;
    const url = await new Promise((o) => { const x = new FileReader(); x.onload = () => o(x.result); x.readAsDataURL(new Blob(buf)); });
    return { ms, len: q.len, from: q.from, start: f.start, level: q.level, count: buf.length, data: url.slice(url.indexOf(',') + 1) };
  }, n); await p.close();
  const raw = Buffer.from(r.data, 'base64'), all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)), N = all.length / r.count, ch = Array.from({ length: r.count }, (_, k) => all.slice(k * N, (k + 1) * N)), m = master(ch.slice(0, 2), r.level); if (r.count > 2) master(ch.slice(2), TENSE);
  for (let k = 0; k < r.count; k += 2) { const name = n + (k ? '-tense' : ''), w = new URL(`${name}.wav`, tmp).pathname, a = new URL(`${name}.m4a`, out).pathname; writeFileSync(w, wav(ch.slice(k, k + 2))); if (existsSync(a)) rmSync(a); execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '112000', '-q', '127', '-s', '2', w, a]); }
  console.log(`${n}  ${r.len.toFixed(1)}초  연주 ${(r.ms / 1000).toFixed(0)}초, 모두 ${((Date.now() - t0) / 1000).toFixed(0)}초  크기 ×${m.gain.toFixed(2)}  누름 ${(m.held * 100).toFixed(0)}% (가장 크게 ${(20 * Math.log10(m.most)).toFixed(1)}dB)`);
}
for (const n of names) if (ALL.includes(n)) await bake(n);
// 게임이 되풀이할 자리를 악보에서 옮겨 적는다
const p = await b.newPage(); await p.goto(`${base}package.json`).catch(() => {});
const info = await p.evaluate(async (all) => { const { cueOf } = await import('/src/music/cues.ts'); return Object.fromEntries(all.map((m) => { const { len, from, start } = cueOf(m); return [m, { len, from, start }]; })); }, [...ALL, 'finale', 'triumph']);
writeFileSync(new URL('./src/music/tunes.json', import.meta.url), JSON.stringify(info, null, 2) + '\n');
await b.close(); await server.close();
