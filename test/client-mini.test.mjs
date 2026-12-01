/** 效率卡三处换算的单测（票 02）：堆叠条比例、`−60%…0` 轴投影、区间条两端排序。 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BAND_MAX, BAND_MIN, axisPercent, bandRow, modeSlices, projectRanking } from '../lib/client/mini.js';

test('堆叠条按真实比例分段，总和为 100', () => {
  const slices = modeSlices({ off: 12, lite: 38, full: 71, ultra: 7 });
  assert.deepEqual(
    slices.map((slice) => slice.mode),
    ['off', 'lite', 'full', 'ultra'],
  );
  const sum = slices.reduce((acc, slice) => acc + slice.share, 0);
  assert.ok(Math.abs(sum - 100) < 1e-9, `总和应为 100，实得 ${String(sum)}`);
  assert.ok(Math.abs(slices[2].share - (71 / 128) * 100) < 1e-9);
});

test('堆叠条顺序不随数值大小变：off 永远在第一位', () => {
  const slices = modeSlices({ off: 1, lite: 0, full: 99, ultra: 0 });
  assert.deepEqual(
    slices.map((slice) => slice.mode),
    ['off', 'lite', 'full', 'ultra'],
  );
});

test('四档总和为 0 时返回空数组，不留零宽段', () => {
  assert.deepEqual(modeSlices({ off: 0, lite: 0, full: 0, ultra: 0 }), []);
});

test('负数脏值按 0 计，不让某一段画出负宽度', () => {
  const slices = modeSlices({ off: -5, lite: 10, full: 0, ultra: 0 });
  assert.equal(slices[0].share, 0);
  assert.equal(slices[1].share, 100);
});

test('轴投影：−60% 落在 0，0 落在 100，−30% 落在正中', () => {
  assert.equal(BAND_MIN, -60);
  assert.equal(BAND_MAX, 0);
  assert.equal(axisPercent(-0.6), 0);
  assert.equal(axisPercent(0), 100);
  assert.equal(axisPercent(-0.3), 50);
});

test('轴投影夹住越界值，条不会画到格子外', () => {
  assert.equal(axisPercent(-5), 0);
  assert.equal(axisPercent(0.4), 100);
});

test('区间条把两端排成 [小, 大]，宽度不会是负数', () => {
  const row = bandRow('成本', -0.26, [-0.36, -0.16]);
  assert.deepEqual(row.band, [axisPercent(-0.36), axisPercent(-0.16)]);
  assert.equal(row.center, axisPercent(-0.26));
  assert.ok(row.band[0] < row.band[1]);
});

test('两端颠倒时仍然排好序', () => {
  const row = bandRow('耗时', -0.41, [-0.32, -0.49]);
  assert.deepEqual(row.band, [axisPercent(-0.49), axisPercent(-0.32)]);
});

test('没有区间时只留中点', () => {
  const row = bandRow('轮次', -0.22, null);
  assert.equal(row.band, null);
  assert.equal(row.center, axisPercent(-0.22));
});

// ── 项目排行 ──────────────────────────────────────────────────────────────
const bucket = (key, managedTurns, injections, path = '/w/' + key) => ({
  key, path, managedTurns, injections, injectedBytes: 0,
});

test('项目排行：恒按受管轮次降序，条长按第一名归一', () => {
  const ranking = projectRanking([
    bucket('b', 30, 20),
    bucket('a', 71, 68),
    bucket('c', 5, 0),
  ]);
  assert.deepEqual(ranking.rows.map((row) => row.key), ['a', 'b', 'c']);
  assert.equal(ranking.rows[0].count, 71, '排的是轮次，不是注入');
  assert.equal(ranking.rows[0].share, 100, '第一名条长满格');
  assert.ok(Math.abs(ranking.rows[1].share - (30 / 71) * 100) < 1e-9);
});

test('项目排行：注入次数退成行尾补充，为 0 时是空串', () => {
  const ranking = projectRanking([bucket('a', 30, 7), bucket('b', 20, 0)]);
  assert.equal(ranking.rows[0].detail, '注入 7');
  assert.equal(ranking.rows[1].detail, '', '没切过档就不占位');
});

test('项目排行：轮次相同则按注入多的在前', () => {
  // 曾经这里是「按注入排」，那会让 300 轮 0 注入的项目掉到最后，看着像没生效。
  const ranking = projectRanking([bucket('a', 300, 0), bucket('b', 3, 2)]);
  assert.deepEqual(ranking.rows.map((row) => row.key), ['a', 'b']);
  assert.equal(ranking.rows[0].share, 100);
});

test('项目排行：limit 之外折成 rest 与 restSum，口径是轮次', () => {
  const projects = [10, 9, 8, 7, 6, 5, 4].map((n) => bucket('p' + String(n), n, n));
  const ranking = projectRanking(projects, 5);
  assert.equal(ranking.rows.length, 5);
  assert.equal(ranking.rest, 2);
  assert.equal(ranking.restSum, 5 + 4, '剩下两个的轮次合计');
});

test('项目排行：空表给空行，不抛', () => {
  const ranking = projectRanking([]);
  assert.deepEqual(ranking.rows, []);
  assert.equal(ranking.rest, 0);
  assert.equal(ranking.restSum, 0);
});

test('项目排行：同数时按 key 升序，顺序稳定', () => {
  const ranking = projectRanking([bucket('zeta', 5, 5), bucket('alpha', 5, 5)]);
  assert.deepEqual(ranking.rows.map((row) => row.key), ['alpha', 'zeta']);
});

test('项目排行：不修改入参数组', () => {
  const projects = [bucket('b', 1, 1), bucket('a', 9, 9)];
  const before = projects.map((row) => row.key);
  projectRanking(projects);
  assert.deepEqual(projects.map((row) => row.key), before);
});
