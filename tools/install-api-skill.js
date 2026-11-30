// SPDX-License-Identifier: MIT
// Register the same skill from any checkout, without copying the catalog.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

/* 마켓플레이스 플러그인으로도 설치돼 있으면 같은 스킬이 두 번 보이고 버전이 다를 수 있다. */
function pluginInstalled(claude) {
  const dir = path.join(claude, 'plugins');
  const subdirs = parent => { try { return fs.readdirSync(parent, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name); } catch { return []; } };
  try {
    const registry = path.join(dir, 'installed_plugins.json');
    if (fs.existsSync(registry) && fs.readFileSync(registry, 'utf8').includes('ocp-api-book')) return true;
  } catch { /* 레지스트리를 읽지 못하면 폴더 검사로 넘어간다 */ }
  const synced = path.join(dir, 'synced');
  return subdirs(synced).some(entry => subdirs(path.join(synced, entry)).some(child => child.startsWith('ocp-api-book')));
}

function install() {
  const name = 'ocp-api-book';
  const source = fs.realpathSync(path.join(__dirname, '..', 'skills', name));
  const home = os.homedir();
  const claude = process.env.CLAUDE_CONFIG_DIR || path.join(home, '.claude');
  // Grok Build also discovers user skills in ~/.agents/skills.
  const targets = [path.join(home, '.agents', 'skills', name), path.join(claude, 'skills', name)];
  function alreadyLinked(target) {
    if (!fs.lstatSync(target, { throwIfNoEntry: false })) return false;
    if (fs.realpathSync(target) === source) return true;
    throw new Error('다른 스킬이 이미 설치되어 있습니다: ' + target);
  }
  const pending = targets.filter(target => !alreadyLinked(target));
  for (const target of pending) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    try {
      fs.symlinkSync(source, target, process.platform === 'win32' ? 'junction' : 'dir');
    } catch (error) {
      if (error.code !== 'EEXIST' || !alreadyLinked(target)) throw error;
    }
  }
  console.log('OpenShift API Book 등록 완료');
  if (pluginInstalled(claude)) console.warn('주의: 같은 스킬이 Claude Code 플러그인으로도 설치되어 있습니다. 스킬이 두 개로 보이고 버전이 다를 수 있으니 한 방식만 쓰는 것을 권합니다.');
}

if (require.main !== module) module.exports = { pluginInstalled };
else try { install(); }
catch (error) { console.error(error.message); process.exitCode = 1; }
