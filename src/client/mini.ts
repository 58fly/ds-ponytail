/**
 * 效率卡用到的三处几何与数轴换算（票 02）。纯函数，无 DOM、无依赖。
 *
 * 单独成文件是为了能被 `node --test` 直接测：`panel.tsx` 依赖宿主 primitives，
 * 在 Node 里 import 不到（见 `scripts/build-client.mjs` 的 `PURE_MODULES`）。
 *
 * @module
 */
import { RUNTIME_MODES, type RuntimeMode } from '../l0/mode.js';
import type { ProjectBucket } from '../stats/types.js';

/** 堆叠条的一段。 */
export interface ModeSlice {
  /** 哪一档。 */
  readonly mode: RuntimeMode;
  /** 本档占的百分比，0–100。 */
  readonly share: number;
}

/**
 * 把四档轮次折成堆叠条的分段。
 *
 * 顺序固定按 `RUNTIME_MODES`（off 在最前），不按大小排——段的位置必须跨快照稳定，
 * 否则每次刷新颜色都换位置。
 *
 * 总和为 0 时返回空数组：调用方据此画一条空槽，而不是四段零宽（零宽段既看不见
 * 又会留下无意义的 border-radius 接缝）。
 * @param turns - 每档的受管轮次。
 * @returns 百分比分段；总和为 0 时为空。
 */
export function modeSlices(turns: Readonly<Record<RuntimeMode, number>>): readonly ModeSlice[] {
  const total = RUNTIME_MODES.reduce((sum, mode) => sum + Math.max(0, turns[mode]), 0);
  if (total <= 0) return [];
  return RUNTIME_MODES.map((mode) => ({ mode, share: (Math.max(0, turns[mode]) / total) * 100 }));
}

/** 区间条上的一行。 */
export interface BandRow {
  /** 行名（极短，卡面上只留这几个字）。 */
  readonly label: string;
  /** 中心值占轴的百分比；缺区间时用它画一个点。 */
  readonly center: number;
  /** 区间起止占轴的百分比；`null` 表示这一行没有区间。 */
  readonly band: readonly [number, number] | null;
}

/** 区间条横轴的定点：`−60% … 0`。 */
export const BAND_MIN = -60;
export const BAND_MAX = 0;

/**
 * 把比例值投到 `−60% … 0` 这条轴上。
 *
 * 轴的两端写死（规格 §渲染契约）：三行必须共用一条轴才可比，轴若跟着数据缩放，
 * 「成本 −26%」和「耗时 −41%」会画成一样长。超出轴范围的值的夹到端点，
 * 不然条会画到格子外面。
 * @param ratio - 比例，`-0.45` 表示 −45%。
 * @returns 0–100 的轴坐标。
 */
export function axisPercent(ratio: number): number {
  const clamped = Math.min(BAND_MAX, Math.max(BAND_MIN, ratio * 100));
  return ((clamped - BAND_MIN) / (BAND_MAX - BAND_MIN)) * 100;
}

/**
 * 把一行估算折成区间条。
 *
 * 区间两端可能大小颠倒（`from` 是变化更小的一侧、`to` 是更大的一侧，两者都是负数），
 * 这里统一成 `[小, 大]`，否则宽度会算出负数。
 * @param label - 行名。
 * @param center - 中心比例。
 * @param range - 两端比例；缺省时这一行只画中点。
 * @returns 可直接画的一行。
 */
export function bandRow(label: string, center: number, range: readonly [number, number] | null): BandRow {
  const mid = axisPercent(center);
  if (range === null) return { label, center: mid, band: null };
  const left = axisPercent(Math.min(range[0], range[1]));
  const right = axisPercent(Math.max(range[0], range[1]));
  return { label, center: mid, band: [left, right] };
}

/** 项目排行的一行。 */
export interface ProjectRow {
  /** 项目名（cwd 最后一段）。 */
  readonly key: string;
  /** 完整路径，悬停/读屏用；未知项目为 null。 */
  readonly path: string | null;
  /** 受管轮次：这个项目里 ponytail 参与过的轮数。 */
  readonly count: number;
  /** 条长占最大值多少，0–100。最大值那行是 100。 */
  readonly share: number;
  /** 切档次数；为 0 时是空串。 */
  readonly detail: string;
}

/** 项目排行的结果：前几行 + 剩下多少个。 */
export interface ProjectRanking {
  /** 要画的行，最多 `limit` 条。 */
  readonly rows: readonly ProjectRow[];
  /** 没画出来的项目数。 */
  readonly rest: number;
  /** 没画出来的那些行的合计（受管轮次）。 */
  readonly restSum: number;
}

/**
 * 把项目分桶折成可画的排行。
 *
 * **排序键是受管轮次，不是注入次数**。这里踩过一次坑：早期按 `injections`
 * 排，但注入只在**档位变化**时发生（`prestep.ts` 里 `current !== announcedMode`
 * 才发通知），正常用起来一个项目可能跑几百轮也不切档，于是排行榜上除当前项目
 * 外全是 0，看着像插件没生效。真正每轮都发生的是受管轮次——ponytail 的
 * system prompt 段每轮都在上下文里，那才是「起了多少次作用」。
 * 注入次数降级为 `detail`，说明「其中有多少轮是切换档位触发的重述」。
 *
 * **条长按最大值归一，不按总和**：排行要回答「谁最多」，按总和归一会让
 * 第二名只有第一名的零头时整条几乎看不见。
 * @param projects - 快照里的项目表。
 * @param limit - 最多画几行。
 * @returns 排行；空表时 `rows` 为空。
 */
export function projectRanking(
  projects: readonly ProjectBucket[],
  limit = 5,
): ProjectRanking {
  const sorted = [...projects].sort(
    (a, b) => b.managedTurns - a.managedTurns || a.key.localeCompare(b.key),
  );

  const head = sorted.slice(0, limit);
  const max = head.length === 0 ? 0 : Math.max(...head.map((row) => row.managedTurns));
  const rows = head.map((row) => ({
    key: row.key,
    path: row.path,
    count: row.managedTurns,
    share: max <= 0 ? 0 : (row.managedTurns / max) * 100,
    // count 已经是轮次，这里只补轮次之外的增量信息：切档重述了几次。
    detail: row.injections === 0 ? '' : '注入 ' + String(row.injections),
  }));

  const tail = sorted.slice(limit);
  return {
    rows,
    rest: tail.length,
    restSum: tail.reduce((sum, row) => sum + row.managedTurns, 0),
  };
}
