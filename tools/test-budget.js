// SPDX-License-Identifier: MIT
// 첫 화면(홈)에 필요한 파일의 압축 전송량이 예산을 넘지 않는지 검사한다. 측정 기준은 tools/perf.js 와 같다.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const root = path.join(__dirname, '..');
const BUDGET_KB = { gzip: 450, br: 350 };   // 2026-11 측정값 gzip 407KB, br 313KB에 약 10% 여유

test('첫 화면 필요 파일의 압축 전송량이 예산 이내다', () => {
  const latest = fs.readFileSync(path.join(root, 'sw.js'), 'utf8').match(/data\/(\d+\.\d+)\.fidx\.js\?v=/)[1];
  const files = ['index.html', 'app.css', 'sim.css', 'ui-kit.js', 'search.js', 'endpoints.js', 'core.js', 'views.js', 'palette.js', 'boot.js',
    'data/merged.js', 'data/legacy.js', `data/${latest}.js`, `data/${latest}.fidx.js`];
  const bytes = files.map(file => fs.readFileSync(path.join(root, file)));
  const gzip = bytes.reduce((sum, b) => sum + zlib.gzipSync(b, { level: 6 }).length, 0) / 1024;
  const br = bytes.reduce((sum, b) => sum + zlib.brotliCompressSync(b).length, 0) / 1024;
  assert.ok(gzip <= BUDGET_KB.gzip, `gzip ${gzip.toFixed(1)}KB > ${BUDGET_KB.gzip}KB`);
  assert.ok(br <= BUDGET_KB.br, `brotli ${br.toFixed(1)}KB > ${BUDGET_KB.br}KB`);
});
