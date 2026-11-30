// SPDX-License-Identifier: MIT
// 플레이북(references/recommendations.*)과 카탈로그, 플러그인 릴리스 메타데이터의 일치를 검사한다.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { TOOLS } = require('../mcp/server');

const root = path.join(__dirname, '..');
const refs = path.join(root, 'skills', 'ocp-api-book', 'references');
const playbook = JSON.parse(fs.readFileSync(path.join(refs, 'recommendations.json'), 'utf8'));
const markdown = fs.readFileSync(path.join(refs, 'recommendations.md'), 'utf8');
const getApi = TOOLS.find(tool => tool.name === 'get_api').run;
const status = TOOLS.find(tool => tool.name === 'get_catalog_status').run;
const releases = status({}).releases.map(r => r.version);

test('플레이북 후보가 JSON과 문서에 모두 있고 중복이 없다', () => {
  const ids = playbook.candidates.map(c => c.api);
  assert.equal(new Set(ids).size, ids.length, '중복 후보');
  for (const c of playbook.candidates) {
    const kind = c.api.split('/').pop();
    assert.ok(markdown.includes(kind), `recommendations.md에 ${kind}가 없다`);
  }
});

for (const version of releases) test('플레이북 후보가 카탈로그와 일치 ' + version, () => {
  for (const c of playbook.candidates) {
    let api;
    try { api = getApi({ api: c.api, version }); } catch (e) { assert.fail(`${version} ${c.api}: ${e.message}`); }
    assert.equal(api.apiVersion, c.apiVersion, `${version} ${c.api} apiVersion`);
    assert.equal(api.tier ? api.tier[version] ?? null : null, c.tier, `${version} ${c.api} tier`);
  }
});

test('플러그인 버전이 semver이고 CHANGELOG에 항목이 있다', () => {
  const plugin = JSON.parse(fs.readFileSync(path.join(root, '.claude-plugin', 'plugin.json'), 'utf8'));
  assert.match(plugin.version, /^\d+\.\d+\.\d+$/);
  const log = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  assert.ok(log.includes(`## ${plugin.version}`), `CHANGELOG.md에 ## ${plugin.version} 항목이 없다`);
});

test('validate_manifest가 폐지·알파·다른 API 후보를 notices로 안내하되 valid 판정은 바꾸지 않는다', () => {
  const validate = TOOLS.find(tool => tool.name === 'validate_manifest').run;
  const manifest = [
    'apiVersion: v1\nkind: Endpoints\nmetadata: {name: a}\n',
    'apiVersion: policy.networking.k8s.io/v1alpha1\nkind: AdminNetworkPolicy\nmetadata: {name: b}\nspec: {priority: 1, subject: {namespaces: {}}}\n',
    'apiVersion: extensions/v1beta1\nkind: Deployment\nmetadata: {name: c}\n',
    'apiVersion: operator.openshift.io/v1alpha1\nkind: ImageContentSourcePolicy\nmetadata: {name: d}\nspec: {}\n',
  ].join('---\n');
  const docs = validate({ manifest, version: '5.0' }).documents;
  const codes = i => docs[i].notices.map(n => n.code);
  assert.ok(codes(0).includes('deprecated'));
  assert.ok(codes(1).includes('stability'));
  assert.deepEqual(codes(2), ['api-mismatch']);
  assert.equal(docs[2].valid, false);
  assert.equal(docs[2].notices[0].candidates[0].apiVersion, 'apps/v1');
  assert.ok(docs[3].notices.some(n => /호환성 레벨 4/.test(n.msg)));
  assert.equal(docs[0].valid, true);
  const upgrade = validate({ manifest, from: '4.22', to: '5.0' }).documents;
  assert.ok(upgrade.every(d => d.notices === undefined), '업그레이드 비교 응답은 변경하지 않는다');
});
