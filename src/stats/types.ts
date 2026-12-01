/**
 * 效率统计的词汇表：计数键与快照形状。
 *
 * 这里只有类型与常量，没有任何状态，也没有任何宿主依赖——于是 UI、命令层、
 * 计数本体能引用同一份字段名，不会出现「面板叫 managedTurns、命令叫 turns」
 * 这种同一事实两种叫法的漂移。
 */
import type { RuntimeMode } from '../l0/mode.js';

/**
 * 一个计数键。
 *
 * 全部是「发生过多少次」，单位写在注释里而不是键名里。
 */
export type CounterKey =
  /** 经过一次 `agent/pre-step` 且决定 `enter`（= 一次受管轮次）。 */
  | 'managedTurns'
  /** 真正把 reminder 塞进本步消息批次。 */
  | 'injections'
  /** reminder 正文字节数累加（UTF-8）。 */
  | 'injectedBytes'
  /** `/ponytail` 与 `/ponytail-gain` 的调用次数。 */
  | 'commandCalls'
  /** 档位真的写入成功的次数。 */
  | 'modeSwitches';

/**
 * 一个项目的计数桶。
 *
 * 「项目」的唯一来源是会话头的 `cwd`（见 `projectKeyOf`）：插件在
 * `agent/pre-step` 里拿不到 cwd，但 `ctx.sessions.get(agent.id).header.cwd`
 * 有，且是会话创建时就定下的绝对路径。
 *
 * 为什么不带时间轴：宿主只保证「这次运行内」的数据（零垃圾承诺禁止写盘），
 * 加了按天分桶会让「今天 0 次」看起来像事实，其实只是重启过。
 */
export interface ProjectBucket {
  /** 分桶键：cwd 的最后一段目录名；没有 cwd 时为 {@link UNKNOWN_PROJECT_KEY}。 */
  readonly key: string;
  /** 完整 cwd，作为 `?` 里的佐证；没有 cwd 时为 null。 */
  readonly path: string | null;
  /** 该项目下的受管轮次。 */
  readonly managedTurns: number;
  /** 该项目下的注入次数。 */
  readonly injections: number;
  /** 该项目下的注入字节。 */
  readonly injectedBytes: number;
}

/** 没有 cwd 的会话归到这个桶；UI 负责把它翻成中文。 */
export const UNKNOWN_PROJECT_KEY = '(unknown)';

/**
 * 项目桶的硬上限。
 *
 * 不设上限就是内存随「开过多少目录」单调增长；设了上限又不能让新项目
 * 静默消失（那是在撒谎）。折中：超出后新项目并进 {@link OVERFLOW_PROJECT_KEY}，
 * 于是「还有别的项目」这件事仍然可见，只是不再细分。
 */
export const MAX_PROJECTS = 64;

/** 超出 {@link MAX_PROJECTS} 之后新项目并进的桶。 */
export const OVERFLOW_PROJECT_KEY = '(other)';

/**
 * 把 cwd 折成分桶键。
 *
 * 只取最后一段：`/Volumes/data/dsh-ponytail` → `dsh-ponytail`。这是用户
 * 认得的「项目名」，而完整路径放在 {@link ProjectBucket.path} 里备查。
 *
 * 纯函数、不抛：脏输入（null、空串、只有斜杠、根路径）一律回落到
 * {@link UNKNOWN_PROJECT_KEY}——统计丢一个桶可以接受，让 pre-step 抛错不行。
 * @param cwd - 会话头里的绝对工作目录。
 * @returns 分桶键。
 */
export function projectKeyOf(cwd: string | null | undefined): string {
  if (typeof cwd !== 'string') return UNKNOWN_PROJECT_KEY;
  // 去掉尾部分隔符：`/a/b/` 与 `/a/b` 是同一个项目。
  const trimmed = cwd.trim().replace(/[\\/]+$/, '');
  if (trimmed === '') return UNKNOWN_PROJECT_KEY;
  const segments = trimmed.split(/[\\/]/);
  const last = segments[segments.length - 1];
  return last === undefined || last === '' ? UNKNOWN_PROJECT_KEY : last;
}

/** 快照里的固定形状。所有字段都是整数，全部可 JSON 序列化。 */
export interface StatsSnapshot {
  /** 格式版本；将来换形状时靠它做迁移。2 起带 `projects`。 */
  readonly version: 2;
  /** 受管轮次：pre-step 决定 enter 的步数。 */
  readonly managedTurns: number;
  /** 注入次数：真正注入了 reminder 的步数（≤ managedTurns）。 */
  readonly injections: number;
  /** 注入字节：所有 reminder 正文的 UTF-8 字节和。 */
  readonly injectedBytes: number;
  /** 按档位拆分的受管轮次。四档恒在，缺省 0，方便 UI 直接遍历。 */
  readonly turnsByMode: Readonly<Record<RuntimeMode, number>>;
  /** 切档次数。 */
  readonly modeSwitches: number;
  /** `/ponytail*` 命令调用次数。 */
  readonly commandCalls: number;
  /**
   * 按项目分桶的计数，**按注入次数降序**（同次数按 key 升序）。
   *
   * 排序放在这里而不是 UI：面板与 `/ponytail-gain` 读的是同一份顺序，
   * 不会出现「面板第一是这个、命令第一是那个」。空数组表示还没有任何计数。
   */
  readonly projects: readonly ProjectBucket[];
  /** 第一次计数的时间戳（ms）；还没有任何计数时为 null。 */
  readonly firstAt: number | null;
  /** 最后一次计数的时间戳（ms）；还没有任何计数时为 null。 */
  readonly lastAt: number | null;
}

/** 带变更序号的快照：客户端据此判断「这份快照是不是新的」。 */
export interface StatsView extends StatsSnapshot {
  /** 单调递增的变更序号，清零时归零。 */
  readonly revision: number;
}

/**
 * 埋点回调。`prestep` 只认这两个函数，不认识 StatsStore 本体——
 * 于是 prompt 层不必 import stats 层，分层矩阵零改动。
 */
export interface StatsSink {
  /**
   * 记一次受管轮次（带上本步生效的档位）。
   * @param mode - 本步生效的档位。
   * @param project - 本步所属项目；缺省并进 {@link UNKNOWN_PROJECT_KEY}。
   */
  readonly onTurn: (mode: RuntimeMode, project?: ProjectRef) => void;
  /**
   * 记一次注入（带上 reminder 正文字符串，字节数由实现自己算）。
   * @param text - reminder 正文。
   * @param project - 本步所属项目；缺省并进 {@link UNKNOWN_PROJECT_KEY}。
   */
  readonly onInject: (text: string, project?: ProjectRef) => void;
}

/**
 * 一个项目的身份：分桶键 + 完整路径。
 *
 * 两段一起传而不是只传 key：`(unknown)` 与 `(other)` 这两种键没有对应路径，
 * 而 UI 要在 `?` 里显示真实 cwd。让 prompt 层负责拼 key 会把
 * 「最后一段目录名」这条规则泄漏到提示层，所以 key 也在这里算好。
 */
export interface ProjectRef {
  /** 分桶键，见 {@link projectKeyOf}。 */
  readonly key: string;
  /** 完整 cwd；没有 cwd 时为 null。 */
  readonly path: string | null;
}
