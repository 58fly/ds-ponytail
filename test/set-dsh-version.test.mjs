/**
 * set-dsh-version.mjs 换代边界的回归测试。
 *
 * 为什么要有它：cordis 4.2 才提供 Context.root 符号，dsh-typert-protocol@0.2.3-alpha.1
 * 的源码依赖这个符号，却把 peer 错标成 ~4.1.0。所以矩阵切到 0.2.3-alpha.1 时必须
 * 一并提升 cordis/schemastery，否则命令测试会整批假红。这个边界曾经被写成 alpha.2，
 * 让 alpha.1 那一格长期红着没人发现；这里把边界钉死在 alpha.1。
 *
 * 脚本是顶层执行、靠 import.meta.url 定位仓库根，直接 import 会改动真 package.json。
 * 所以复制到临时目录跑子进程，喂一份最小 package.json，读回结果断言。
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const scriptSrc = resolve(fileURLToPath(new URL('../scripts/set-dsh-version.mjs', import.meta.url)));

/** 造一份隔离的假仓库，返回其根目录与清理函数。 */
async function makeSandbox() {
  const root = await mkdtemp(join(tmpdir(), 'set-dsh-version-'));
  await mkdir(join(root, 'scripts'));
  await writeFile(join(root, 'scripts', 'set-dsh-version.mjs'), await readFile(scriptSrc));
  const reset = async () => {
    await writeFile(
      join(root, 'package.json'),
      JSON.stringify(
        {
          name: 'fake',
          devDependencies: {
            '@deepseek-ai/dsh-commands': '0.3.0-rc.1',
            '@deepseek-ai/dsh-system-prompt': '0.3.0-rc.1',
            '@deepseek-ai/cordis': '~4.2.0',
            '@deepseek-ai/schemastery': '~3.20.0',
          },
          peerDependencies: {
            '@deepseek-ai/cordis': '~4.2.0',
          },
        },
        null,
        2,
      ),
    );
  };
  await reset();
  return { root, reset, cleanup: () => rm(root, { recursive: true, force: true }) };
}

/** 在沙箱里跑一次切换，返回改后的 package.json。 */
async function runSwitch(root, target) {
  const result = spawnSync(process.execPath, [join(root, 'scripts', 'set-dsh-version.mjs'), target], {
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, `切换 ${target} 应成功，实得 stderr：${result.stderr}`);
  return JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
}

test('0.2.3-alpha.1 至 0.3.0 线 cordis 升 ~4.2.0、schemastery 升 ~3.20.0', async () => {
  const { root, reset, cleanup } = await makeSandbox();
  try {
    for (const target of ['0.2.3-alpha.1', '0.2.3-alpha.2', '0.3.0-rc.1', '0.3.0', '0.3.0-rc.5']) {
      await reset();
      const pkg = await runSwitch(root, target);
      assert.equal(pkg.devDependencies['@deepseek-ai/cordis'], '~4.2.0', `${target} 应切到 cordis 4.2`);
      assert.equal(pkg.devDependencies['@deepseek-ai/schemastery'], '~3.20.0', `${target} 应切到 schemastery 3.20`);
    }
  } finally {
    await cleanup();
  }
});

test('0.4.0 线按预发布代际切换 cordis/schemastery', async () => {
  const { root, reset, cleanup } = await makeSandbox();
  try {
    const expected = [
      ['0.4.0-alpha.1', '~4.2.2-alpha.3', '~3.20.2-alpha.3'],
      ['0.4.0-alpha.2', '~4.2.2-alpha.4', '~3.20.2-alpha.4'],
      ['0.4.0-alpha.3', '~4.2.2-alpha.4', '~3.20.2-alpha.4'],
      ['0.4.0-rc.1', '~4.3.0', '~3.21.0'],
    ];
    for (const [target, cordis, schemastery] of expected) {
      await reset();
      const pkg = await runSwitch(root, target);
      assert.equal(pkg.devDependencies['@deepseek-ai/cordis'], cordis, `${target} cordis 代际`);
      assert.equal(pkg.devDependencies['@deepseek-ai/schemastery'], schemastery, `${target} schemastery 代际`);
    }
  } finally {
    await cleanup();
  }
});

test('0.2.3-alpha.1 之前保持 cordis ~4.1.0、schemastery ~3.19.0', async () => {
  const { root, reset, cleanup } = await makeSandbox();
  try {
    for (const target of ['0.2.0-rc.1', '0.2.1-rc.5', '0.2.2-rc.5']) {
      await reset();
      const pkg = await runSwitch(root, target);
      assert.equal(pkg.devDependencies['@deepseek-ai/cordis'], '~4.1.0', `${target} 应保持 cordis 4.1`);
      assert.equal(pkg.devDependencies['@deepseek-ai/schemastery'], '~3.19.0', `${target} 应保持 schemastery 3.19`);
    }
  } finally {
    await cleanup();
  }
});

test('切换只动 devDependencies，peerDependencies 契约不变', async () => {
  const { root, cleanup } = await makeSandbox();
  try {
    const pkg = await runSwitch(root, '0.2.3-alpha.1');
    assert.equal(pkg.peerDependencies['@deepseek-ai/cordis'], '~4.2.0', 'peer 声明不能被切换脚本改写');
    assert.equal(pkg.devDependencies['@deepseek-ai/dsh-commands'], '0.2.3-alpha.1');
  } finally {
    await cleanup();
  }
});
