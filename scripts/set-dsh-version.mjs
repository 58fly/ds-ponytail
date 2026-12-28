#!/usr/bin/env node
/**
 * 把 package.json 里所有 @deepseek-ai/dsh-* 的 devDependency 统一改到指定版本。
 *
 * 为什么要有它：CI 要跑 dsh 版本矩阵（0.2.0-rc.1 / 0.2.1-rc.5 / 0.2.2-rc.1），
 * 而 devDependencies 里写死的是开发机上的那个版本。手改矩阵里的每个 job 既易漏
 * （dsh 包有 12 个，客户端包又有 7 个）又易错（漏掉一个就变成"一半新一半旧"的
 * 混合类型面，typecheck 结果不可信）。
 *
 * 只改 devDependencies，不动 peerDependencies —— peerDependencies 是我们对宿主的
 * **兼容范围声明**（cordis ~4.1.0 / schemastery ~3.19.0），它不是"装哪个版本"，
 * 改它等于改契约。
 *
 * 用法：node scripts/set-dsh-version.mjs 0.2.1-rc.5
 */

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = process.argv[2];

if (typeof target !== 'string' || target.trim() === '') {
  throw new Error('用法：node scripts/set-dsh-version.mjs <版本，例如 0.2.1-rc.5>');
}

/**
 * cordis / schemastery 与 dsh 同源，但版本序列独立：
 * - dsh 0.2.3-alpha.1 之前是 cordis ~4.1.0 / schemastery ~3.19.0；
 * - 从 0.2.3-alpha.1 起（含整个 0.3.x）是 cordis ~4.2.0 / schemastery ~3.20.0；
 * - 0.4.0-alpha.1 起宿主把 cordis 抬到 4.2.2-alpha.3 / schemastery 3.20.2-alpha.3；
 * - 0.4.0-alpha.2 起是 cordis ~4.2.2-alpha.4 / schemastery ~3.20.2-alpha.4；
 * - 0.4.0-rc.1 起是 cordis ~4.3.0 / schemastery ~3.21.0。
 * 矩阵切到新宿主时这两个 devDependency 必须跟着换代，否则会出现
 * "dsh 0.2.3-alpha.1 + cordis 4.1" 的混装：dsh-typert-protocol@0.2.3-alpha.1
 * 源码依赖 cordis 4.2 才有的 Context.root 符号，在 4.1 下构造 CommandRuntime
 * 就抛 cannot get property "undefined" without inject，整批命令测试假红。
 * 它的 peerDependencies 虽然写 ~4.1.0，但那是上游标错，以源码为准。
 * peerDependencies 不动 —— 那里写的是我们对外声明的兼容范围，不是"装哪个版本"。
 */
function compareSemver(a, b) {
  const parse = (v) => ({
    nums: v.split('-')[0].split('.').map(Number),
    pre: v.includes('-') ? v.slice(v.indexOf('-') + 1).split('.') : [],
  });
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i++) {
    if (pa.nums[i] !== pb.nums[i]) return pa.nums[i] - pb.nums[i];
  }
  if (pa.pre.length === 0 && pb.pre.length === 0) return 0;
  if (pa.pre.length === 0) return 1;
  if (pb.pre.length === 0) return -1;
  for (let i = 0; i < Math.max(pa.pre.length, pb.pre.length); i++) {
    const x = pa.pre[i];
    const y = pb.pre[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    return String(x) < String(y) ? -1 : 1;
  }
  return 0;
}

function generationOf(version) {
  if (compareSemver(version, '0.4.0-rc.1') >= 0) {
    return { cordis: '~4.3.0', schemastery: '~3.21.0' };
  }
  if (compareSemver(version, '0.4.0-alpha.2') >= 0) {
    return { cordis: '~4.2.2-alpha.4', schemastery: '~3.20.2-alpha.4' };
  }
  if (compareSemver(version, '0.4.0-alpha.1') >= 0) {
    return { cordis: '~4.2.2-alpha.3', schemastery: '~3.20.2-alpha.3' };
  }
  if (compareSemver(version, '0.2.3-alpha.1') >= 0) {
    return { cordis: '~4.2.0', schemastery: '~3.20.0' };
  }
  return { cordis: '~4.1.0', schemastery: '~3.19.0' };
}

const generation = generationOf(target);
const CORDIS_VERSION = generation.cordis;
const SCHEMASTERY_VERSION = generation.schemastery;

const manifestPath = join(root, 'package.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
const dev = manifest.devDependencies ?? {};

const changed = [];
for (const [name, current] of Object.entries(dev)) {
  let next = null;
  if (name.startsWith('@deepseek-ai/dsh-')) next = target;
  else if (name === '@deepseek-ai/cordis') next = CORDIS_VERSION;
  else if (name === '@deepseek-ai/schemastery') next = SCHEMASTERY_VERSION;
  if (next === null || current === next) continue;
  dev[name] = next;
  changed.push(name + ': ' + current + ' -> ' + next);
}

if (changed.length === 0) {
  console.log('所有 @deepseek-ai/dsh-* devDependency 已经是 ' + target + '，无需改动');
} else {
  manifest.devDependencies = dev;
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log('已把 ' + changed.length + ' 个 devDependency 改到 ' + target + '：');
  for (const line of changed) console.log('  ' + line);
}

// 把实际生效的版本面打出来，方便 CI 日志里一眼确认矩阵跑的是哪一层。
console.log('\n当前 devDependencies 里 dsh 包的版本分布：');
const versions = new Map();
for (const [name, version] of Object.entries(dev)) {
  if (!name.startsWith('@deepseek-ai/dsh-')) continue;
  versions.set(version, (versions.get(version) ?? 0) + 1);
}
for (const [version, count] of versions) console.log('  ' + version + ' × ' + count);
if (versions.size > 1) {
  throw new Error('dsh 包版本不一致：混装会让类型面自相矛盾，请先修 package.json');
}
