/**
 * 计数本体：纯加法、零 I/O、永不抛。
 *
 * ## 为什么 `bump` 绝不抛
 *
 * 埋点在 `src/prompt/prestep.ts` 的 try 块里：那里任何异常都会被 catch 成
 * 「档位提醒注入失败，本步按原样继续」，于是统计若抛错，用户会看到一条与统计
 * 毫无关系的警告，**且本步的注入逻辑被跳过**。所以 bump 只做数值运算与边界钳制，
 * 不碰 I/O、不碰宿主服务，物理上没有抛出的机会。
 *
 * ## 为什么不落盘
 *
 * `scripts/verify.mjs` 第 11 组「零垃圾承诺」禁止 `src/**` 出现任何写盘 API；
 * 宿主 settings 文档承载统计又会被 volatile 字段的 strip() 抹掉（见票 04）。
 * 于是计数只在本次宿主运行期内累计，重启清零——这是诚实的边界，不是缺陷。
 */
import { RUNTIME_MODES, type RuntimeMode } from '../l0/mode.js';
import {
  MAX_PROJECTS,
  OVERFLOW_PROJECT_KEY,
  UNKNOWN_PROJECT_KEY,
  type CounterKey,
  type ProjectBucket,
  type ProjectRef,
  type StatsView,
} from './types.js';

/** 计数入口的参数。`bytes` 只对注入类键有意义。 */
export interface BumpOptions {
  /** 本步计入哪个档位；不认识的值落到 'full'（丢一轮比记错档更糟）。 */
  readonly mode?: RuntimeMode;
  /** 注入正文的 UTF-8 字节数。 */
  readonly bytes?: number;
  /** 本步所属项目；缺省并进 `(unknown)`。 */
  readonly project?: ProjectRef;
}

/** 可变的项目桶（对外只暴露只读的 {@link ProjectBucket}）。 */
interface MutableBucket {
  key: string;
  path: string | null;
  managedTurns: number;
  injections: number;
  injectedBytes: number;
}

/** 计数器。不认识「档位从哪来」「命令叫什么」，于是可以零宿主依赖地单测。 */
export class StatsStore {
  #managedTurns = 0;
  #injections = 0;
  #injectedBytes = 0;
  #turnsByMode: Record<RuntimeMode, number> = { off: 0, lite: 0, full: 0, ultra: 0 };
  #modeSwitches = 0;
  #commandCalls = 0;
  #projects = new Map<string, MutableBucket>();
  #firstAt: number | null = null;
  #lastAt: number | null = null;
  #revision = 0;

  /**
   * 计一次数。永不抛。
   * @param key - 计数键。
   * @param options - 档位、字节数与项目。
   */
  bump(key: CounterKey, options: BumpOptions = {}): void {
    switch (key) {
      case 'managedTurns':
        this.#managedTurns += 1;
        this.#turnsByMode[sanitizeMode(options.mode)] += 1;
        this.#bucketOf(options.project).managedTurns += 1;
        break;
      case 'injections': {
        const bytes = sanitizeBytes(options.bytes);
        this.#injections += 1;
        this.#injectedBytes += bytes;
        const bucket = this.#bucketOf(options.project);
        bucket.injections += 1;
        bucket.injectedBytes += bytes;
        break;
      }
      case 'injectedBytes':
        this.#injectedBytes += sanitizeBytes(options.bytes);
        break;
      case 'modeSwitches':
        this.#modeSwitches += 1;
        break;
      case 'commandCalls':
        this.#commandCalls += 1;
        break;
    }
    const now = Date.now();
    this.#firstAt ??= now;
    this.#lastAt = now;
    this.#revision += 1;
  }

  /** 当前快照。新对象，调用方可随意序列化。 */
  snapshot(): StatsView {
    return {
      version: 2,
      managedTurns: this.#managedTurns,
      injections: this.#injections,
      injectedBytes: this.#injectedBytes,
      turnsByMode: { ...this.#turnsByMode },
      modeSwitches: this.#modeSwitches,
      commandCalls: this.#commandCalls,
      projects: this.#projectRows(),
      firstAt: this.#firstAt,
      lastAt: this.#lastAt,
      revision: this.#revision,
    };
  }

  /** 清零。`revision` 也归零——它描述的是这份数据本身。 */
  reset(): void {
    this.#managedTurns = 0;
    this.#injections = 0;
    this.#injectedBytes = 0;
    this.#turnsByMode = { off: 0, lite: 0, full: 0, ultra: 0 };
    this.#modeSwitches = 0;
    this.#commandCalls = 0;
    this.#projects.clear();
    this.#firstAt = null;
    this.#lastAt = null;
    this.#revision = 0;
  }

  /**
   * 取（必要时新建）一个项目桶。永不抛。
   *
   * 上限是 {@link MAX_PROJECTS}：超出后新键并进 `(other)`，于是「还有别的
   * 项目」这件事仍然可见。已存在的键不受上限影响——先出现的项目有权继续长大，
   * 否则一个高频项目会被后来的长尾挤掉，那是更难解释的失真。
   * @param project - 项目身份；缺省并进 `(unknown)`。
   * @returns 可变的桶。
   */
  #bucketOf(project: ProjectRef | undefined): MutableBucket {
    const key = typeof project?.key === 'string' && project.key !== '' ? project.key : UNKNOWN_PROJECT_KEY;
    const existing = this.#projects.get(key);
    if (existing !== undefined) return existing;
    const path = typeof project?.path === 'string' ? project.path : null;
    if (this.#projects.size >= MAX_PROJECTS && key !== UNKNOWN_PROJECT_KEY && key !== OVERFLOW_PROJECT_KEY) {
      return this.#bucketOf({ key: OVERFLOW_PROJECT_KEY, path: null });
    }
    const created: MutableBucket = { key, path, managedTurns: 0, injections: 0, injectedBytes: 0 };
    this.#projects.set(key, created);
    return created;
  }

  /**
   * 把内部桶折成只读行并按注入次数降序。
   *
   * 排序键是 `injections` 而不是 `managedTurns`：用户要看的是「ponytail 在
   * 哪个项目里真的开口了」，而 off 档位下的轮次不注入任何东西。
   * 同次数按 key 升序，保证两次快照的顺序稳定（否则 UI 会莫名跳动）。
   * @returns 只读行数组，空计数器时为 `[]`。
   */
  #projectRows(): readonly ProjectBucket[] {
    return [...this.#projects.values()]
      .sort((a, b) => b.injections - a.injections || a.key.localeCompare(b.key))
      .map((bucket) => ({
        key: bucket.key,
        path: bucket.path,
        managedTurns: bucket.managedTurns,
        injections: bucket.injections,
        injectedBytes: bucket.injectedBytes,
      }));
  }
}

/**
 * 把任意档位夹到取值域内。不抛、不返回 null。
 * @param mode - 调用方给的档位。
 * @returns 合法档位；不认识时回落 'full'。
 */
function sanitizeMode(mode: RuntimeMode | undefined): RuntimeMode {
  return mode !== undefined && RUNTIME_MODES.includes(mode) ? mode : 'full';
}

/**
 * 字节数清洗：负数、NaN、Infinity、非整数一律当 0。
 * @param bytes - 调用方给的字节数。
 * @returns 非负整数。
 */
function sanitizeBytes(bytes: number | undefined): number {
  if (bytes === undefined || !Number.isFinite(bytes) || bytes <= 0) return 0;
  return Math.floor(bytes);
}
