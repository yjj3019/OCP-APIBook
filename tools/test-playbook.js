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
  const ids = playbook.sections.flatMap(s => s.candidates).map(c => c.api);
  assert.equal(new Set(ids).size, ids.length, '중복 후보');
  for (const c of playbook.sections.flatMap(s => s.candidates)) {
    const kind = c.api.split('/').pop();
    assert.ok(markdown.includes(kind), `recommendations.md에 ${kind}가 없다`);
  }
});

for (const version of releases) test('플레이북 후보가 카탈로그와 일치 ' + version, () => {
  for (const c of playbook.sections.flatMap(s => s.candidates)) {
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

test('validate_manifest가 필드 단위 폐지를 사용한 경로에만 안내하고 문장을 정리한다', () => {
  const validate = TOOLS.find(tool => tool.name === 'validate_manifest').run;
  const used = 'apiVersion: monitoring.coreos.com/v1\nkind: Alertmanager\nmetadata: {name: am}\nspec:\n  baseImage: quay.io/x\n  volumes:\n  - name: v\n    cinder: {volumeID: abc}\n';
  const unused = 'apiVersion: monitoring.coreos.com/v1\nkind: Alertmanager\nmetadata: {name: am}\nspec: {replicas: 1}\n';
  const notices = validate({ manifest: used, version: '5.0' }).documents[0].notices.filter(n => n.code === 'deprecated');
  assert.deepEqual(notices.map(n => n.path).sort(), ['spec.baseImage', 'spec.volumes[].cinder']);
  assert.ok(notices.every(n => /^Deprecated/.test(n.msg)), '문장은 Deprecated 문장으로 시작');
  assert.equal(validate({ manifest: unused, version: '5.0' }).documents[0].notices.filter(n => n.code === 'deprecated').length, 0);
  const endpoints = validate({ manifest: 'apiVersion: v1\nkind: Endpoints\nmetadata: {name: a}\n', version: '5.0' }).documents[0].notices;
  assert.ok(endpoints.every(n => !/resulting set/.test(n.msg)), '앞 문장이 섞이지 않는다');
});

test('suggest_apis가 시나리오·키워드로 후보를 찾고 카탈로그 근거와 설계 판단을 구분한다', () => {
  const suggest = TOOLS.find(tool => tool.name === 'suggest_apis').run;
  assert.equal(suggest({}).scenarios.length, playbook.sections.length);
  const image = suggest({ scenario: 'mirror', version: '5.0' }).matched[0];
  assert.equal(image.id, 'image');
  const icsp = image.candidates.find(c => c.api.endsWith('/ImageContentSourcePolicy'));
  assert.equal(icsp.tier, 4);
  assert.equal(icsp.stability, 'low');
  assert.deepEqual(icsp.evidence, { existence: 'catalog', tier: 'catalog', selection: 'design' });
  assert.equal(suggest({ scenario: '외부 노출', version: '4.20' }).matched[0].id, 'expose');
  assert.ok(suggest({ scenario: 'expose', version: '5.0' }).matched[0].candidates.every(c => c.available && c.docUrl));
  assert.throws(() => suggest({ scenario: 'zzzz-없는-시나리오' }), /일치하는 시나리오가 없습니다/);
  assert.throws(() => suggest({ scenario: 'expose', version: '9.9' }), /지원하지 않는 버전/);
});

test('모든 플레이북 시나리오가 키워드로 자기 자신을 찾는다', () => {
  const suggest = TOOLS.find(tool => tool.name === 'suggest_apis').run;
  for (const section of playbook.sections) {
    assert.ok(suggest({ scenario: section.id }).matched.some(m => m.id === section.id), section.id);
    for (const keyword of section.keywords) assert.ok(suggest({ scenario: keyword }).matched.some(m => m.id === section.id), `${section.id}: ${keyword}`);
  }
});

test('recommendations.md의 "`... Kind`(tier N)" 표기가 JSON·카탈로그 tier와 같다', () => {
  const byKind = new Map(playbook.sections.flatMap(s => s.candidates).map(c => [c.api.split('/').pop(), c.tier]));
  const found = [...markdown.matchAll(/`[^`]*?(\w+)`\(tier (\d)[,)]/g)];
  assert.ok(found.length >= 8, '검사할 tier 표기가 너무 적다');
  for (const [, kind, tier] of found) assert.equal(byKind.get(kind), Number(tier), `${kind} tier`);
});

const evals = JSON.parse(fs.readFileSync(path.join(root, 'skills', 'ocp-api-book', 'evals', 'evals.json'), 'utf8'));
const skillText = fs.readFileSync(path.join(root, 'skills', 'ocp-api-book', 'SKILL.md'), 'utf8');

test('평가 케이스가 실제 도구·시나리오·후보와 맞다', () => {
  const toolNames = new Set(TOOLS.map(tool => tool.name));
  const suggest = TOOLS.find(tool => tool.name === 'suggest_apis').run;
  const ids = evals.cases.map(c => c.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(evals.cases.some(c => c.trigger) && evals.cases.some(c => !c.trigger), '발동·비발동 케이스가 모두 있어야 한다');
  for (const c of evals.cases) {
    assert.ok(c.prompt && typeof c.trigger === 'boolean', c.id);
    for (const name of c.tools || []) assert.ok(toolNames.has(name), `${c.id}: 없는 도구 ${name}`);
    if (c.scenario) {
      const apis = suggest({ scenario: c.scenario, version: c.version }).matched.flatMap(m => m.candidates).map(x => x.api);
      for (const expected of c.expectCandidates || []) assert.ok(apis.includes(expected), `${c.id}: ${expected} 후보가 ${c.scenario} 시나리오에 없다`);
    }
  }
});

test('스킬 description이 제안형 질문과 스키마 질문의 발동 어휘를 모두 포함한다', () => {
  const description = skillText.match(/^description: (.*)$/m)[1];
  for (const word of ['필수 필드', 'apiVersion', '제약', '설계', '선택 제안', '어떤 API']) assert.ok(description.includes(word), word);
  for (const c of evals.cases.filter(x => !x.trigger)) assert.ok(!/docker-compose|CVE|Pod와 컨테이너/.test(description), c.id);
});

test('설치기가 플러그인 중복 설치를 감지한다', t => {
  const { pluginInstalled } = require('./install-api-skill.js');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'plugin-dup-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.equal(pluginInstalled(dir), false);
  fs.mkdirSync(path.join(dir, 'plugins', 'synced', 'bucket', 'ocp-api-book~g2'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'plugins', 'synced', '.bucket-file'), 'x');
  assert.equal(pluginInstalled(dir), true);
  fs.rmSync(path.join(dir, 'plugins', 'synced'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'plugins', 'installed_plugins.json'), '{"ocp-api-book@x":[]}');
  assert.equal(pluginInstalled(dir), true);
});

test('웹 홈의 시나리오 블록(views.js)이 플레이북 JSON과 동기화돼 있다', () => {
  const sync = require('./sync-playbook-web.js');
  const current = fs.readFileSync(path.join(root, 'views.js'), 'utf8');
  assert.equal(sync.apply(current), current, 'node tools/sync-playbook-web.js 를 실행하세요');
  for (const s of playbook.sections) assert.ok(s.title_en, `${s.id}: title_en 누락`);
});
