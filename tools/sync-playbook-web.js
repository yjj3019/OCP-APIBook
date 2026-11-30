// SPDX-License-Identifier: MIT
// 플레이북 JSON에서 웹 홈 화면용 시나리오 블록을 만들어 views.js에 반영한다. 검사만 하려면 --check.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const BEGIN = '/* PLAYBOOK:BEGIN (tools/sync-playbook-web.js 가 생성) */', END = '/* PLAYBOOK:END */';

function block() {
  const book = JSON.parse(fs.readFileSync(path.join(root, 'skills', 'ocp-api-book', 'references', 'recommendations.json'), 'utf8'));
  const rows = book.sections.map(s => [s.id, s.title, s.title_en, s.candidates.map(c => c.api)]);
  return BEGIN + '\n  const PLAYBOOK = ' + JSON.stringify(rows) + ';\n  ' + END;
}
function apply(source) {
  const start = source.indexOf(BEGIN), end = source.indexOf(END);
  if (start < 0 || end < start) throw new Error('views.js에 PLAYBOOK 블록 표식이 없습니다');
  return source.slice(0, start) + block() + source.slice(end + END.length);
}
module.exports = { block, apply };
if (require.main === module) {
  const file = path.join(root, 'views.js'), current = fs.readFileSync(file, 'utf8'), next = apply(current);
  if (process.argv.includes('--check')) { if (next !== current) { console.error('views.js의 PLAYBOOK 블록이 최신이 아닙니다: node tools/sync-playbook-web.js'); process.exitCode = 1; } }
  else fs.writeFileSync(file, next);
}
