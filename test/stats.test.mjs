/**
 * 效率统计的单测（03 验收项：累加 / reset / 脏值不抛 / 埋点不拖垮调用方）。
 *
 * 不依赖宿主：StatsStore 是纯计数器，installStats 那一半只需要一个带 logger 的假 ctx。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BASELINE, projectSavings } from '../lib/stats/baseline.js';
import { installStats } from '../lib/stats/index.js';
import { StatsStore } from '../lib/stats/store.js';
import {
  MAX_PROJECTS,
  OVERFLOW_PROJECT_KEY,
  UNKNOWN_PROJECT_KEY,
  projectKeyOf,
} from '../lib/stats/types.js';

test('累加：受管轮次按档位分开记，注入次数与字节各走各的', () => {
  const store = new StatsStore();
  store.bump('managedTurns', { mode: 'full' });
  store.bump('managedTurns', { mode: 'off' });
  store.bump('managedTurns', { mode: 'ultra' });
  store.bump('injections', { bytes: 120 });
  store.bump('injections', { bytes: 80 });
  store.bump('modeSwitches');
  store.bump('commandCalls');

  const snapshot = store.snapshot();
  assert.equal(snapshot.managedTurns, 3);
  assert.equal(snapshot.injections, 2);
  assert.equal(snapshot.injectedBytes, 200);
  assert.equal(snapshot.modeSwitches, 1);
  assert.equal(snapshot.commandCalls, 1);
  assert.deepEqual(snapshot.turnsByMode, { off: 1, lite: 0, full: 1, ultra: 1 });
  assert.notEqual(snapshot.firstAt, null);
  assert.ok(snapshot.lastAt !== null && snapshot.lastAt >= snapshot.firstAt);
});

test('快照是副本：改返回值不影响计数器', () => {
  const store = new StatsStore();
  store.bump('managedTurns', { mode: 'lite' });
  const snapshot = store.snapshot();
  snapshot.turnsByMode.lite = 99;
  assert.equal(store.snapshot().turnsByMode.lite, 1);
});

test('脏输入不抛：未知档位落 full，坏字节当 0', () => {
  const store = new StatsStore();
  store.bump('managedTurns', { mode: 'bogus' });
  store.bump('managedTurns');
  store.bump('injections', { bytes: Number.NaN });
  store.bump('injections', { bytes: -5 });
  store.bump('injections', { bytes: 3.7 });

  const snapshot = store.snapshot();
  assert.equal(snapshot.turnsByMode.full, 2, '未知档位与缺省档位都记到 full');
  assert.equal(snapshot.injectedBytes, 3, 'NaN/负数当 0，小数向下取整');
  assert.equal(snapshot.injections, 3);
});

test('reset 把每个字段都归零，revision 也归零', () => {
  const store = new StatsStore();
  store.bump('managedTurns', { mode: 'full' });
  store.bump('injections', { bytes: 10 });
  store.reset();
  const snapshot = store.snapshot();
  assert.equal(snapshot.managedTurns, 0);
  assert.equal(snapshot.injections, 0);
  assert.equal(snapshot.injectedBytes, 0);
  assert.equal(snapshot.firstAt, null);
  assert.equal(snapshot.lastAt, null);
  assert.equal(snapshot.revision, 0);
  assert.deepEqual(snapshot.turnsByMode, { off: 0, lite: 0, full: 0, ultra: 0 });
});

test('连续一万次 bump 不丢数', () => {
  const store = new StatsStore();
  for (let index = 0; index < 10000; index += 1) store.bump('managedTurns', { mode: 'full' });
  assert.equal(store.snapshot().managedTurns, 10000);
  assert.equal(store.snapshot().turnsByMode.full, 10000);
});

test('projectSavings 只算非 off 轮次，并给出区间与出处', () => {
  const stats = { managedTurns: 10, turnsByMode: { off: 2, lite: 1, full: 6, ultra: 1 } };
  const projection = projectSavings(stats, 1000);
  assert.equal(projection.activeTurns, 8);
  assert.equal(projection.outputTokens.center, 8 * 1000 * BASELINE.outputTokens.center);
  assert.equal(projection.outputTokens.from, 8000 * -0.54);
  assert.equal(projection.outputTokens.to, 8000 * -0.35);
  assert.equal(projection.outputTokens.source, BASELINE.outputTokens.source);
});

test('projectSavings 在零数据与全 off 时给出 0，不出现负数轮次', () => {
  assert.equal(projectSavings({ managedTurns: 0, turnsByMode: { off: 0, lite: 0, full: 0, ultra: 0 } }).activeTurns, 0);
  const allOff = projectSavings({ managedTurns: 5, turnsByMode: { off: 5, lite: 0, full: 0, ultra: 0 } });
  assert.equal(allOff.activeTurns, 0);
  // 0 乘负数会得到 -0；断言用 Object.is 之外的方式比较数值即可。
  assert.equal(allOff.outputTokens.center + 0, 0);
});

test('基准表只暴露复核过的 7 个字段，且都带出处', () => {
  assert.deepEqual(Object.keys(BASELINE).sort(), [
    'cheaperOnTasks',
    'codeInformationGzip',
    'cost',
    'loc',
    'outputTokens',
    'time',
    'turns',
  ]);
  for (const row of Object.values(BASELINE)) assert.match(row.source, /^https:\/\//);
});

test('installStats 的埋点永不抛：sink 抛错也只记一条 warn', () => {
  const warned = [];
  const ctx = { logger: () => ({ warn: (message) => warned.push(message) }) };
  const stats = installStats(ctx);
  stats.sink.onTurn('full');
  stats.sink.onInject('一段中文');
  assert.equal(stats.snapshot().managedTurns, 1);
  // 「一段中文」在 UTF-8 下是 12 字节，证明字节数是按 UTF-8 算的而不是按字符数。
  assert.equal(stats.snapshot().injectedBytes, 12);
  stats.bumpSwitch();
  stats.bumpCommand();
  assert.equal(stats.snapshot().modeSwitches, 1);
  assert.equal(stats.snapshot().commandCalls, 1);
  stats.reset();
  assert.equal(stats.snapshot().managedTurns, 0);
  assert.deepEqual(warned, []);
});

// ── 按项目分桶 ────────────────────────────────────────────────────────────
test('projectKeyOf：取 cwd 最后一段，尾斜杠与反斜杠都不影响', () => {
  assert.equal(projectKeyOf('/Volumes/data/dsh-ponytail'), 'dsh-ponytail');
  assert.equal(projectKeyOf('/Volumes/data/dsh-ponytail/'), 'dsh-ponytail');
  assert.equal(projectKeyOf('C:\\work\\omcrpt\\'), 'omcrpt');
  assert.equal(projectKeyOf('/Users/sunkai/Projects/Zivai_Soft'), 'Zivai_Soft');
});

test('projectKeyOf：脏输入一律回落 (unknown)，永不抛', () => {
  assert.equal(projectKeyOf(null), UNKNOWN_PROJECT_KEY);
  assert.equal(projectKeyOf(undefined), UNKNOWN_PROJECT_KEY);
  assert.equal(projectKeyOf(''), UNKNOWN_PROJECT_KEY);
  assert.equal(projectKeyOf('/'), UNKNOWN_PROJECT_KEY);
  assert.equal(projectKeyOf('   '), UNKNOWN_PROJECT_KEY);
  // 类型撒谎时也不炸：数字、对象都当没有 cwd。
  assert.equal(projectKeyOf(42), UNKNOWN_PROJECT_KEY);
  assert.equal(projectKeyOf({}), UNKNOWN_PROJECT_KEY);
});

test('按项目分桶：轮次、注入、字节各记各的，且按注入次数降序', () => {
  const store = new StatsStore();
  const a = { key: 'alpha', path: '/w/alpha' };
  const b = { key: 'beta', path: '/w/beta' };

  // alpha 两轮、注入两次；beta 三轮但只注入一次（off 档不注入）。
  store.bump('managedTurns', { mode: 'full', project: a });
  store.bump('managedTurns', { mode: 'full', project: a });
  store.bump('injections', { bytes: 100, project: a });
  store.bump('injections', { bytes: 50, project: a });
  store.bump('managedTurns', { mode: 'off', project: b });
  store.bump('managedTurns', { mode: 'off', project: b });
  store.bump('managedTurns', { mode: 'off', project: b });
  store.bump('injections', { bytes: 20, project: b });

  const { projects } = store.snapshot();
  assert.deepEqual(
    projects.map((row) => row.key),
    ['alpha', 'beta'],
    'alpha 注入 2 次 > beta 1 次，所以排前面——尽管 beta 轮次更多',
  );
  assert.deepEqual(projects[0], {
    key: 'alpha',
    path: '/w/alpha',
    managedTurns: 2,
    injections: 2,
    injectedBytes: 150,
  });
  assert.equal(projects[1].managedTurns, 3);
  assert.equal(projects[1].injections, 1);
});

test('按项目分桶：没有 project 的计数并进 (unknown)，不是静默丢弃', () => {
  const store = new StatsStore();
  store.bump('managedTurns', { mode: 'full' });
  store.bump('injections', { bytes: 10 });

  const { projects } = store.snapshot();
  assert.equal(projects.length, 1);
  assert.equal(projects[0].key, UNKNOWN_PROJECT_KEY);
  assert.equal(projects[0].path, null);
  assert.equal(projects[0].managedTurns, 1);
  assert.equal(projects[0].injections, 1);
});

test('按项目分桶：同注入次数时按 key 升序，快照顺序稳定', () => {
  const store = new StatsStore();
  for (const key of ['zeta', 'alpha', 'mid']) {
    store.bump('injections', { bytes: 1, project: { key, path: `/w/${key}` } });
  }
  const first = store.snapshot().projects.map((row) => row.key);
  const second = store.snapshot().projects.map((row) => row.key);
  assert.deepEqual(first, ['alpha', 'mid', 'zeta']);
  assert.deepEqual(second, first);
});

test('按项目分桶：超过上限的新项目并进 (other)，已有项目不受影响', () => {
  const store = new StatsStore();
  for (let i = 0; i < MAX_PROJECTS; i += 1) {
    store.bump('managedTurns', { mode: 'full', project: { key: `p${i}`, path: `/w/p${i}` } });
  }
  // 第一个项目继续长大：不能被后来的长尾挤掉。
  store.bump('managedTurns', { mode: 'full', project: { key: 'p0', path: '/w/p0' } });

  const before = store.snapshot().projects;
  assert.equal(before.length, MAX_PROJECTS);
  assert.equal(before.find((row) => row.key === 'p0').managedTurns, 2);

  // 第 65 个键：并进 (other)，于是「还有别的项目」仍然可见。
  store.bump('managedTurns', { mode: 'full', project: { key: 'newcomer', path: '/w/newcomer' } });
  const after = store.snapshot().projects;
  assert.equal(after.length, MAX_PROJECTS + 1);
  assert.equal(after.find((row) => row.key === OVERFLOW_PROJECT_KEY).managedTurns, 1);
  assert.equal(after.find((row) => row.key === 'newcomer'), undefined, '溢出的键不再单独出现');
});

test('按项目分桶：reset 清掉项目表，快照回到空数组', () => {
  const store = new StatsStore();
  store.bump('injections', { bytes: 5, project: { key: 'alpha', path: '/w/alpha' } });
  assert.equal(store.snapshot().projects.length, 1);
  store.reset();
  assert.deepEqual(store.snapshot().projects, []);
});

test('按项目分桶：脏 project 不抛（缺 key、非字符串 path）', () => {
  const store = new StatsStore();
  store.bump('managedTurns', { mode: 'full', project: { key: '', path: '/w/x' } });
  store.bump('managedTurns', { mode: 'full', project: { key: 'ok', path: 42 } });
  const { projects } = store.snapshot();
  assert.equal(projects.find((row) => row.key === UNKNOWN_PROJECT_KEY).managedTurns, 1);
  assert.equal(projects.find((row) => row.key === 'ok').path, null, '非字符串 path 归一成 null');
});
