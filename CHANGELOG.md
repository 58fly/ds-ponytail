# 变更记录

本文件记录面向用户的变更。格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [Unreleased]

本次未发版。

## [0.5.7] - 2026-12-29

补丁版。兼容宿主 DSH 0.4.0 全系列（含 `0.4.0-alpha.1/2/3` 与 `0.4.0-rc.1`），并修掉两处
配置变更监听失效的遗留缺陷。四档体量、六技能正文、统计口径与零运行时依赖均不变。

### 新增

- **兼容 DSH 0.4.0 全系列**：`engines.dsh` 上界从 `<0.3.1-0` 抬到 `<0.4.1-0`（下界仍为
  `>=0.2.0-rc.1`）。CI 兼容矩阵从 28 格扩到 33 格（补入 `0.3.0-rc.5`、`0.4.0-alpha.1/2/3`、
  `0.4.0-rc.1`），`scripts/dsh-matrix.mjs` 的离线版本表同步更新，`check:matrix` 恢复全绿。
- **开发依赖与矩阵换代规则**：`devDependencies` 切到宿主 `0.4.0-rc.1`，
  `@deepseek-ai/cordis` 升到 `~4.3.0`、`@deepseek-ai/schemastery` 升到 `~3.21.0`。
  `scripts/set-dsh-version.mjs` 与 `scripts/check-install.mjs` 按宿主版本补齐 4 个代际分支：
  0.4.0-alpha.1（cordis 4.2.2-alpha.3 / schemastery 3.20.2-alpha.3，loader/include/group 1.2.2-alpha.3）、
  0.4.0-alpha.2（4.2.2-alpha.4 / 3.20.2-alpha.4，1.2.2-alpha.4）、0.4.0-rc.1 起（4.3.0 / 3.21.0，1.3.0），
  安装探针的 `HOST_PROVIDED` 与 cordis 内置 loader/include/group 版本同步按代际切换。

### 变更

- **`peerDependencies` 改为跨代际区间**：原先写死 `cordis ~4.1.0` / `schemastery ~3.19.0`，
  在 cordis 4.2/4.3、schemastery 3.20/3.21 的宿主上 `pnpm install` 会报 peer 不匹配。
  现改为 `>=4.1.0 <5.0.0 || ^4.2.0-alpha.1 || ^4.2.2-alpha.1` 与
  `>=3.19.0 <4.0.0 || ^3.20.0-alpha.1 || ^3.20.2-alpha.1`（多段并集覆盖预发布代际），
  仅作 npm/pnpm 侧声明，宿主版本闸仍由 `engines.dsh` 单独决定。

### 修复

- **按宿主规范迁移 `MessageSourceMap` 类型合并点**（升级指南
  `v0.4.0-alpha.3/llm-type-map-declarations`）：`src/prompt/notice.ts` 原先合并到
  `@deepseek-ai/dsh-llm` 包根，0.4.0-alpha.3 起宿主改在 `@deepseek-ai/dsh-llm/types` 合并，
  两处同时存在时 TypeScript 会静默丢弃其中一组。现已改到 `/types` 并加 `import type {}`，
  在 0.2.0-rc.1 到 0.4.0-rc.1 全区间类型检查通过。
- **设置面板与命令读不到外部改档**：`src/plugin.ts` 原先监听 `settings/updated`，但宿主
  `dsh-settings` 从 0.2.0 起只发 `settings/document-updated`，`settings/updated` 在整个宿主
  代码里零处发出——监听器从未触发过，面板只靠轮询兜底。现改为监听 `settings/document-updated`。
- **`loader/volatile-update` 监听挂错上下文**：宿主把这条事件限定派发给插件自己的 fiber，
  原先挂在 `ctx.inject(['settings'], …)` 子 fiber 上会被过滤掉。现移到插件主 `ctx` 上监听。
  `test/config-wiring.test.mjs` 改为按真实事件名与真实派发规则断言（修复前两条用例均失败，
  修复后全过）。测试总数 333 → 334。

## [0.5.6] - 2026-12-19

补丁版。把 CI 拉回全绿：补上宿主新发的三个 0.3.0 候选版本，并修掉最后一格
长期红的换代边界。产品行为与 0.5.5 完全一致。

### 修复

- **cordis 换代边界错一格**：`scripts/set-dsh-version.mjs` 原先把 cordis 从 4.1 升到 4.2
  的边界写在 `0.2.3-alpha.2`，但 `dsh-typert-protocol@0.2.3-alpha.1` 的源码已经依赖
  cordis 4.2 才有的 `Context.root` 符号（其 peer 错标成 ~4.1.0）。结果是矩阵里
  `0.2.3-alpha.1` 那一格的 7 条命令测试报 `cannot get property "undefined" without inject`
  长期红着。边界前移到 `0.2.3-alpha.1`，实测该格 330 条测试全绿。
- **兼容矩阵漏掉 0.3.0-rc.2 / rc.3 / rc.4**：宿主连发三个候选版本，都落在
  `engines.dsh` 的承诺区间内，但 `ci.yml` 矩阵还停在 rc.1，导致每日定时任务的
  `check:matrix` 报「矩阵漏了区间内的版本」而红。补三格，离线版本表同步更新，
  本机逐格真装真测（切版本 → install → typecheck → build → verify → test）全绿，
  并实测 rc.4 的真装配（装进去 → 六技能 → 切档 → 零垃圾）。

### 新增

- **换代边界回归测试**：`test/set-dsh-version.test.mjs` 用隔离沙箱跑真实切换脚本，
  断言 alpha.1 起 cordis 升 4.2、之前保持 4.1，且切换只动 devDependencies 不改
  peer 契约，防止边界再被改错。测试总数 330 → 333。

## [0.5.5] - 2026-12-14

补丁版。0.5.4 已经把对外兼容范围抬到 DSH 0.3.0 全系列，这一版把开发依赖与回归测试
也彻底切到 0.3.0，并修掉装配反向自检里一个会让假绿蒙混过关的缺陷。产品行为
（四档体量、六技能正文、统计口径、零依赖）没有变化。

### 变更

- **开发依赖换代到 DSH 0.3.0**：`devDependencies` 从 0.2.2-rc.5 抬到 0.3.0-rc.1，
  `cordis` 从 `~4.1.0` 抬到 `~4.2.0`、`schemastery` 从 `~3.19.0` 抬到 `~3.20.0`。
  `scripts/set-dsh-version.mjs` 现在按目标 DSH 版本自动切换 cordis/schemastery 的代际，
  避免矩阵里出现「dsh 0.3.0 + cordis 4.1」的混装假红。

### 修复

- **四个测试宿主缺 `sessionProjections` 服务桩**：0.3.0 的 `dsh-system-prompt` 新增静态注入
  `sessionProjections`，测试宿主没提供时 `systemPrompt` 静默不注册，27 条用例因此失败。
  新增统一服务桩 `test/support/session-projections-stub.mjs`，四个 `bootHost` 共用；
  0.2.x 上多提供一个服务无副作用，同一套测试代码两代通用。`composition` 的 section 断言
  同步接受 0.3.0 新增的 `order` 字段。修后 330 条测试全绿。
- **装配反向自检的 ELOOP 假绿**：`--mode assemble --selftest` 在 link 形态下把插件软链
  整树 `cp(dereference: true)` 成副本时，撞上仓库 node_modules 里的绝对自引用软链
  （`@types/node/node -> …`）无限递归报 ELOOP；而第一道自检的 `catch` 把任何错误都当成
  「空技能目录被成功拦截」，于是断言没跑却打印了绿字。改为只复制顶层非 node_modules
  条目（宿主依赖走 profile 自己的 node_modules，插件自带的用不上），并把 `catch` 收窄到
  只包装配探针。三破一复现在真实生效。

## [0.5.4] - 2026-12-13

这一版把兼容上界从 0.2.3 之前抬到 0.3.1 之前，覆盖整条 0.3.0 线，并顺手修掉设置面板里两个从未生效的 CSS token。产品行为（四档体量、六技能正文、统计口径）没有变化。

### 新增

- **兼容 DSH 0.2.3 / 0.3.0 全系列**。`engines.dsh` 从 `>=0.2.0-rc.1 <0.2.3-0` 抬到 `>=0.2.0-rc.1 <0.3.1-0`；CI 兼容矩阵按 registry 穷举，从 19 格扩到 25 格（新增 `0.2.3-alpha.2/3/4`、`0.3.0-alpha.1`、`0.3.0-rc.1`），逐格真装真测。0.3.1 起未验证，上界显式挡住。

### 修复

- **装配探针跟不上宿主依赖变化**，导致 0.3.0 上"装上但什么都不注册"。三处根因，缺一不可：
  1. 宿主在 `0.2.3-alpha.2` 把 `@deepseek-ai/cordis` 从 `~4.1.0` 抬到 `~4.2.0`、`schemastery` 从 `~3.19.0` 抬到 `~3.20.0`。探针原先固定装 4.1 线，与目标宿主版本不一致。现按目标版本切换依赖版本。
  2. 宿主从 `0.2.3-alpha.1` 起要求三个新 peer（`dsh-error`、`dsh-session`、`dsh-session-projection`）。探针原先不补，装配时 `skills` 服务因缺件静默不注册。现按版本补齐。
  3. 宿主从 `0.2.3-alpha.1` 起给 `dsh-system-prompt` 新增 `sessionProjections` 注入。缺该服务时 `systemPrompt` 静默不提供，装配拿不到值。现给无 session 的装配路径注入最小服务桩。
- **设置面板卡片背景一直是透明的**。`src/client/panel.tsx` 用的 `--dsw-alias-card-fill` 在 0.2.2 和 0.3.0 两版 primitives 里都不存在；改用宿主浮层标准写法 `--dsw-alias-bg-layer-1` + `--dsw-elevation-panel` 阴影。等宽字体同样从不存在的 `--dsw-font-mono` 改为两版都有的 `--dsw-font-markdown-code-font-family`。

### 不变

- 四档体量、六技能正文、诊断归因、统计口径、零依赖与 `link:` 安装方式均未改动。0.5.3 的 `sessions` 软接线修复继续保留。

## [0.5.3] - 2026-12-03

这一版修一个让设置面板效率统计**永远显示 0** 的 bug。统计埋点本身没坏，
坏的是取 cwd 的那一行读了一个没声明的服务。

### 修复

- **设置面板「效率统计」恒为 0，且切档后的档位提醒不注入**。
  根因在 `src/plugin.ts` 的 `cwdOf`：它直接写 `ctx.sessions.get(...)`，而插件
  的 `inject` 只声明了 `systemPrompt` 与 `skills`。Cordis 对未声明的服务一律抛
  `cannot get property "sessions" without inject`；这个抛错落在 `agent/pre-step`
  监听器的 `try` 块里，被吞成一条 `档位提醒注入失败` 的 warn，于是
  `stats.onTurn()` 一次都没执行——面板读到的永远是空快照。
  **连带损失比统计更大**：同一条链路负责切档后的 reminder 注入，它也跟着失效了。

  修法不是把 `sessions` 写进 `inject`。那样缺该服务的宿主上整个插件都不激活
  （测试宿主就没有），为一项统计赔上档位与 reminder 不划算。改成
  `ctx.inject(['sessions'], ...)` 软接线：服务在就绑定，不在就返回 `null`，
  统计按 `(unknown)` 归桶，插件其余部分照常工作。这与既有的 settings 通道
  是同一种写法。

### 新增

- 回归测试 `宿主没有 sessions 服务时，pre-step 不产生降级 warn 且原样放行`。
  用真实 Cordis、刻意不装 `SessionStore`、跑三次 pre-step 并断言没有降级 warn。
  桩对象测不出这条：bug 恰恰出在「未声明 inject 就读服务会抛错」这条真实规则上。
  已验证有效性——把实现回退成 `ctx.sessions.get(...)` 后该测试失败。

### 不变

- 统计口径、诊断归因、四档行为、六技能正文、`engines.dsh` 区间一律未动。

## [0.5.2] - 2026-12-01

这一版只做一件事：**改名**。`dsh-ponytail-58fly` → `ds-ponytail`，包名、仓库名、
配置目录名、设置面板命名空间、槽位 key、日志 scope、CSS 类名，全部一次改齐。

### 变更

- **npm 包名 `dsh-ponytail-58fly` → `ds-ponytail`**。
  `dsh-ponytail` 这个名字在 npm 上已被 `ccll <cailei@live.com>` 于 2026-08-15
  占用（也是 ponytail 的 DSH 移植，版本停在 0.2.0），我们无法使用。`ds-ponytail`
  当前无人占用。**注意它比 `dsh-ponytail` 少一个 `h`**，不是笔误。
- **GitHub 仓库 `58fly/dsh-ponytail-58fly` → `58fly/ds-ponytail`**。旧地址由 GitHub
  自动 301 重定向，已有 clone 不必重做，但 `git remote set-url` 之后推拉更快。
- **`PLUGIN_ID` 从 `ponytail-58fly` 改为 `ds-ponytail`**。这一个常量同时决定
  `$DSH_HOME/ds-ponytail/` 配置目录、`ctx.settings` 命名空间、`systemPrompt` 段名、
  技能 provider 名、客户端槽位 key。改它意味着**旧配置目录不再被读取**——0.5.1 及
  更早版本的用户如果自定义过 `skillDir` 或 `defaultMode`，需要在新目录下重设一次。
- **`cordis.patch.yml` 的条目 `id`/`name` 同步改为 `ds-ponytail`**。
- **`verify` 的命名守卫放宽**：原先断言 `package.json#name === 'dsh-' + PLUGIN_ID`，
  把 npm 生态的 `dsh-` 前缀当硬约束。现在改为断言 `package.json#name === PLUGIN_ID`，
  仍然拦住真正会出事的标识漂移，但不再强制前缀。

### 修复

- **README 里两个过时的 tarball 示例**：`ds-ponytail-0.3.2.tgz` → `ds-ponytail-0.5.2.tgz`。
  这两个示例从 0.3.2 之后就没跟上，读者照抄会找不到文件。

### 不变

- 六技能正文、统计口径、诊断归因、四档行为、`engines.dsh` 区间
  （`>=0.2.0-rc.1 <0.2.3-0`）一律未动。

### 已知边界

- `docs/history/` 与 `.scratch/` 下的历史存档**故意不改**：它们记录的是当时真实发生
  的包名与命令，改了就成了伪造记录。在这些文件里搜到 `dsh-ponytail-58fly` 是正常的。

## [0.5.1] - 2026-12-01

### 修复

- **`engines.dsh` 上界从 `<0.3.0-0` 收紧到 `<0.2.3-0`**。原来承诺「整个 0.2 线都能用」，
  但 `0.2.3-alpha.1` 起宿主把 `cordis` 提到 `4.2.0-alpha.2`，且 `dsh-system-prompt`
  新增 `sessionProjections` 注入。缺该服务时 `SystemPrompt` 静默不提供 `systemPrompt`，
  而本插件 `inject` 里缺一个就整个 `apply` 不执行——**装上但什么都不注册**，比装不上更糟：
  用户会以为插件失效了却查不出原因。承诺覆盖不到的地方就不要承诺。
- **compat 矩阵同步删掉 `0.2.3-alpha.1/2/3` 三格**（22 → 19 格）。这三格一直是红的，
  等于 CI 里常驻一条必然失败的检查。等 0.2.3 线转正、实测跑绿之后再抬上界。
- **`0.5.0` 的产地签名缺失**：那次是本地手工 `npm publish`，绕过了 CI 的
  `--provenance`（要求 OIDC 的 `id-token: write`，只在 GitHub Actions 上有）。
  `0.5.0` 已发且 latest 指向过它，签名补不回来，只能重发一个版本。这一版走 CI 发布。

## [0.5.0] - 2026-12-01

这一版改的是**统计口径与呈现**：面板第一次能说清「哪个项目在用它」，配色也从
「和页面同色所以看不见」变成真有两层。

### 新增

- **按项目分桶**：`StatsSnapshot` 升到 version 2，多一个 `projects` 数组。项目名取
  会话 `cwd` 的最后一段（`/Volumes/data/dsh-ponytail` → `dsh-ponytail`），不按语言或
  技术栈分类——路径是宿主已经有的东西，猜技术栈只会猜错。上限 64 个项目，溢出并进
  `(other)`，读不到 `cwd` 的并进 `(unknown)`。
- **面板里的项目排行**：五条横条 + 行尾「注入 N」。条长按第一名归一，不是按总和。
- **`/ponytail-gain` 的项目分布段**：前 5 名 + 「另有 N 个项目（合计 M 轮）」。

### 修复

- **「其他项目全是 0」看起来像插件没生效**：排行原来优先按 `injections` 排，但注入
  只在**档位变化**时发生（`announcedMode` 建档时等于 `baselineMode`，连首次都不注入），
  所以绝大多数项目永远是 0。现在恒按 `managedTurns` 排——那个数每轮都 +1，才反映
  「ponytail 有多少轮真的在管」。注入次数降级成行尾的附注。
- **主视觉画的是「注入率」**：同一个偏差，环常年接近 0。改成「在管轮次占比」
  （非 off 轮次 / 受管轮次）。
- **行尾的 `detail` 算出来从没渲染**：现在会显示「注入 N」。
- **`--dsw-alias-state-danger-primary` 这个 token 在宿主任何主题里都不存在**：非法值
  文字与诊断管道断口一直拿不到颜色。改成 `state-error-primary`。
- **卡片底色与页面同色**：`bg-layer-2` 在浅色主题下就是 `#fff`，卡片只剩一圈 0.5px
  边框等于隐形。改用 `card-fill` + `border-l2`；所有凹槽（四档堆叠条、项目条）原来用
  `bg-layer-3` 同样不可见，改用 `interactive-bg-hover`。

### 变更

- **诊断卡默认收起**：常态只有一行「`full` 来自 配置文件」，点开才是三层管道。三层
  管道回答的是「为什么不是我以为的那个」，是排查问题，不是日常问题。
- **页头的自我定位句删掉**：它占掉首屏最贵的一行却什么都没说，三张卡的标题已经各自
  交代了内容。
- **配色收成两层蓝**：四档堆叠条 off 灰 / lite 34% / full 62% / ultra 100%；项目排行
  第一名满色、其余 32%；区间条 30% + 蓝色中心刻度。跨深浅两套主题都稳——不再用
  `state-business-tertiary`（浅 `rgb(228,237,253)`、深 `rgb(52,65,91)`，两套都太淡）。
- **间距归到 4px 栅格**（`2/6/10` → `4/8/12`）、**主数字补单位「轮」**、**诊断卡命中值
  从 22/19px 降到 14/13px**（不再和 30px 主数字抢焦点）。
- **compat 矩阵补 6 个宿主版本**：`0.2.2-rc.3`、`rc.4`、`rc.5`、`0.2.3-alpha.1`、`alpha.2`、
  `alpha.3`。宿主 devDependencies 同步到 `0.2.2-rc.5`（= `dsh` dist-tags 的 latest）。

### 不变

- 统计仍只活在本次宿主运行期里，重启清零；零垃圾承诺照旧（`src/**` 不写盘）。
- 不新增依赖（`dependencies` 仍为空），不写死颜色，不写「你省了」，不出现「实时」。
- 上游技能正文零改动：`DietrichGebert/ponytail` HEAD 的 `skills/` 树与冻结 tree 逐字节相同。

### 已知边界

- **`0.2.3-alpha.*` 不兼容，是主动放弃的**：它把 `cordis` 提到 `4.2.0-alpha.2`，且
  `dsh-system-prompt` 新增 `static inject = ["sessionProjections"]`。缺该服务时
  `SystemPrompt` 静默不提供 `systemPrompt`，而本插件 `inject` 声明里缺一个就整个
  `apply` 不执行——命令、提示段、技能全不注册。等它进 `latest` 再跟。
- **窄屏分段控件没有做 2×2 重排**：`compact` 已改用英文档名，320px 下四段放得下；
  自建按钮组只是重复宿主组件。

## [0.4.1] - 2026-11-12

这一版只改**统计面板什么时候读数据**，数字的口径一个字没动。

### 修复

- **面板开着时，效率统计会自己重读**：以前只在面板挂载那一刻拉一次统计，
  之后除非点「刷新」，屏幕上永远是打开那一刻的数字——看起来像「计次没生效」。
  现在订阅期间每 2 秒重读一次，面板卸载即停（没人看就不打宿主端点）。
  宿主的事件转发白名单是硬编码且每进程只允许一个源，没有合法的推送，
  所以这是面板自己拉的轮询，不是宿主推过来的。
- **`statsStore` 的快照改成引用稳定**：原实现每次 `getSnapshot()` 都新建对象字面量，
  `useSyncExternalStoreWithSelector` 默认用 `Object.is` 比前后两次返回值，
  等于宣告「快照一直在变」。加了定时器之后这会变成每 2 秒一次无谓重渲染
  （还会报 `getSnapshot should be cached`）。现在只有版本真变了才换引用。

### 不变

- 统计口径、`projectSavings` 同源、零轮次不画三行、限定语必印、快照不落盘——全部照旧。
- 计数仍只活在本次宿主运行期里，重启清零。
- 不新增依赖，不写死颜色，不写「你省了」。卡面文案仍不出现「实时」——
  轮询只让数字动，不改变「数据截至 HH:MM」这个说法，也不假装有推送。

## [0.4.0] - 2026-11-11

这一版只改**呈现方式**，数据口径一条没动：面板从「表格 + 说明文字」换成「图形 + `?`」。

### 变更

- **诊断链从四列表格改成一截管道**：三层竖排（环境变量 → 配置文件 → 内置默认值），
  命中处就是答案——实心圆停在哪层，哪层生效；虚线空心圆是「写了没赢」；值非法处管道断开；
  读不到的那层画虚线加 `?`。原来的规则句、五态图例、状态/来源/取值/备注四列全部离开卡面。
- **效率卡从三列五行表格改成四块图形**：受管轮次主数字 + 注入率环、四档堆叠条 + 一行 mono 图例、
  杂项三个量并成一行、输出/成本/耗时三行共轴区间条（`−60% … 0`）。
- **层名换成人话**：`Profile 补丁` → `配置文件`，`内置兜底` → `内置默认值`。诊断报告与面板同步改。
- **清零挪进卡头 `⋯` 菜单**：仍然二次确认，单击不生效。
- **说明文字全部住进 `?`**：卡面上不再有解释性句子，七个 `?` 各自承接原来的一句话，一句不丢。
  来源、推算基数、五态含义、以及「浏览器里看不到环境变量」那条诚实说明都在里面。

### 修复

- 堆叠条最初把百分比写在 `width` 上——段是 flex 子项，宽度不生效，画出来是一条穿过图例的横线。
  改用 `flex: 0 0 X%`，并把轨道底色调到 `bg-layer-3`，`off` 灰段才分得出来。

### 不变

- 统计口径、`projectSavings` 同源、零轮次不画三行、限定语必印、快照不落盘——全部照旧。
- 不新增依赖，不写死颜色，不承诺「实时」，不写「你省了」。

## [0.3.2] - 2026-11-10

这一版只修「面板说的话和真相不一致」的地方，以及一处诊断判据的误报。界面骨架不动，卡片、分段单选、五态图例、指标表格都是 0.3.1 的样子。

### 修复

- **状态行不再一律说「无覆盖」**：补丁层命中且值来自 profile 组合层时，改说「来自 Profile 组合层」。
  以前它和「用户手写了值、正好等于生效值」长得一模一样，读者分不出这一档是人定的还是组合层带的。
  状态行分隔符同时统一成全角竖线（`档位｜revision｜覆盖关系`），不再混用中点。
- **诊断卡底部的覆盖说明改由补丁层自身状态决定**：`被覆盖` 说「你写的补丁层正被…盖住」，
  `值非法` 说「你写的「x」不是合法档位，已被忽略」，其余情况不补这句话。
  以前它只看「生效值归谁」，于是「用户层压根没写过值、环境变量顶掉兜底」也会说成
  「你改的补丁层被盖住」——那是假话。
- **`overriddenBy` 的误报**：补丁层没写过值时，即使环境变量顶掉了兜底，也不再报"被覆盖"。
  诊断哨兵随之从 14 条变 15 条（新增「组合层写了值但被环境变量顶掉」一条）。

### 变更

- **基线块与 `/ponytail-gain` 同源**：面板过去直接拿上游常量当本机比例，零轮次时会印出「约 -45%」这种
  无中生有的数字；现在它和命令层读同一份 `projectSavings`，并按同一判据处理零轮次——
  **没有非 off 档位的轮次时不画那三行**，只印「还没有非 off 档位的轮次，所以没有可推算的量。」
- **推算基数变成可见的一行**：三行之下补「推算基数：N 个非 off 轮次 × 每轮假定 800 输出 token。」，
  命令层一直印的这句，面板此前漏了——读者只看得见百分比，看不见分母。
- **基线限定语只印一次**：块首那句「这是上游基准，不是本机测量」不再在块尾重复一遍。
- **帮助手册补 `off` 档一行**：`skills/ponytail-help/SKILL.md` 的档位表此前只有 lite/full/ultra 三行，
  面板 `?` 里第四档的说明没有同源依据；现在四档都能对回手册。

### 文档

- `docs/design/ponytail-settings-ui.md` 补记状态行三种覆盖写法、覆盖说明的三分支判据、
  基线块的三条纪律（限定语只印一次、推算基数必须可见、零轮次不画三行）。
- 新增「打开配置文件」入口（诊断卡头，仅当宿主提供右侧边栏时出现；没有会话或补丁文件未生成时给出人话回执）。

## [0.3.1] - 2026-11-09

这一版只动设置页的呈现层：把一块没有结构的调试信息墙拆成三张卡片，让「我在用哪档、这档怎么被选中、它管了我多少轮」三个问题各自站住位置。诊断数据、统计口径、写操作面一行未改。

### 新增

- **设置页面板重做成三张独立卡片**：档位配置、优先级诊断链、效率统计各占一张卡——二级底色、
  0.5px 三级边框、中等圆角、统一 12px 内边距，卡片头左侧小标题、右侧最多一个动作位。
  页面标题只叫 `Ponytail`（`ds-ponytail` 是槽位注册键与配置命名空间，代码标识一律不动）。
- **四档改成真正的分段单选**：四段各带一句悬停短说明（性格一句话），完整对照收进 `?` 帮助的悬浮卡；
  `?` 是可 Tab 聚焦的按钮、带无障碍名，不靠鼠标也能拿到同样内容。
- **一行状态行**：`生效 full · revision 12 · 被环境变量覆盖`（无覆盖写「无覆盖」）。覆盖关系只有
  「被环境变量覆盖」「被 Profile 补丁覆盖」两种——兜底生效时它就是生效层本身，没有「被兜底覆盖」这种状态。
- **诊断链改成从上至下的三层步骤表格**：标题行下方先讲规则「取值顺序 环境变量 → Profile 补丁 → 内置兜底，
  先命中的赢」，紧跟五个状态标签当图例；正表格列固定为「状态｜来源｜取值｜备注」，路径用可单行显示、
  可悬停看全文的路径标签，窄栏只把备注移到行下方——一行诊断信息都没删。
- **效率改成指标表格**：五行指标各带说明，注入率那行数值列写 `注入次数 / 受管轮次` 的比值、旁边配环形，
  按档位分布配四条横向条；刷新按钮移到卡片右上并注明「数据截至 HH:MM」。
- **基线免责说明升级成提示块**：卡片内二级底色 + 左侧 2px 警告色竖条，首行
  「这是上游基准，不是本机测量」，下一行才是出处与方法论链接。以前它是 11px 灰字脚注，读起来像随口一提。
- **清零统计移到卡片底部左侧**，仍是次要按钮，内联二次确认原样保留。
- **紧凑宽度不再看视口**：面板用 `ResizeObserver` 量自身宽度，`< 480px` 自动进紧凑布局
  （设置页会被塞进侧栏和分栏里，视口宽度不代表面板宽度）。

### 变更

- **`/ponytail-gain` 末行指向改齐**：`面板里有图形版：设置 → Ponytail → 效率统计。`，与卡片标题逐字一致
  （卡片标题同时从「效率」正式定名「效率统计」）。
- **按钮权重收成一套**：卡片内一律次要按钮（`outline` + `sm`），无值时的「清除用户层覆盖」置灰。
- **文档**：`docs/design/ponytail-efficiency-ui.md` 里被本次推翻的两处（「效率区不套卡片」「清零按钮的位置与样式」）
  就地标注「已被新规范取代」并指向新的 `docs/design/ponytail-settings-ui.md`；原句保留，不删历史。

### 未变

- 诊断纯函数、图表契约、统计口径、基线系数、清零语义、三态文案、槽位注册键全部零改动；
  14 条诊断哨兵（三层恒定顺序 / 五态判定 / 四个字面量）一行未改继续全绿。


### 新增

- **效率面板**：设置 → Ponytail 底部多一块「效率」，把本机运行期真发生过的事摆出来——
  受管轮次、注入次数、切档次数、命令调用次数、注入字节，配一个注入率环和一张四档分布条。
  图形是手写 SVG（一个环、四根 div 条），不引图表库，客户端体积 16.3 KB → 39.3 KB。
  颜色全部走 `--dsw-alias-*` 主题变量，明暗两套主题都不会失明。
- **`/ponytail-gain` 改成读本机统计**：原来是印上游基准记分牌，现在先印本机事实，再印一段
  「比没用 ponytail 的情况（基准推算）」，三行区间各自带出处链接与限定语。
  面板与命令共用同一份 `src/stats/baseline.ts`，系数只此一处。
- **`src/stats` 计数层**：`StatsStore` 只存整数、只放内存、宿主重启即清零——插件的「零垃圾承诺」
  是源码层不许出现任何写盘 API（`verify` 第 11 组守），统计也就跟着不落盘。
- **`verify` 新增第 10b 组「效率面板的诚实卡口」**：UI 里出现写死颜色、出现「实时」这类会自己刷新的承诺、
  或全仓出现「你省了 / 实际节省」的断言，`pnpm verify` 直接红；`--selftest` 里补了一条脏输入用例，
  保证这条卡口不是装饰。

### 变更

- **客户端取数走页面全局 `fetch`，不再依赖 `connection` 服务**：宿主 `ctx.provide('connection', …)`
  的句柄上没有 `fetch` 成员，早先假设的 `connection.rpc.handle` 通道在桌面宿主里落到静态 fallback（405）。
  服务端改为在 `/api` 上注册 Fetch 精确路由 `POST /api/ponytail-stats/snapshot`（body 字面量 `null` 读、
  `"reset"` 清零），客户端用同域 `fetch` 打过去，cookie 自动带。
- **`ponytail-gain` 技能正文同步改口径**：先讲本机能数出来的事实，再讲上游基准；原来那句
  「永远不要打印某个仓库的省钱数字」保留，并把终点指向面板的图形版。

### 文档

- 新增 `docs/design/ponytail-efficiency-ui.md`：版式、字号、间距、三种状态（空 / 有数 / 读不到）、
  窄栏折行规则、清零二次确认、以及三条验收 grep 的出处。
- 新增 `docs/research/upstream-efficiency-metrics.md`：上游基准的逐项复核（7 个系数、区间来源、
  哪些量归因不到本机轮次）。
- README 中英两版命令表同步 `/ponytail-gain` 的新口径。

## [0.3.0] - 2026-11-08

这一版不改运行时行为，只做三件对外可见的事：**宿主版本区间打开**、**README 重写成中英双语**、
**品牌叙事统一为原创口径**。前两件是使用者能感知的契约变化，所以按 minor 走，不是 patch。

### 新增

- **README 结构门禁 `pnpm run check:readme`**：行数上限 180、禁止「加粗独占一行当小标题」、
  禁止 `####`、必留七节齐全、中英双语骨架逐节一致。判据全部抽成纯函数（`checkStructure` /
  `compareHeadings` / `findLanguageLinks`），薄壳只读文件，挂进 `prepublishOnly` 与 CI `quality` job。
  为什么要机器守：上一版 266 行里有约 130 行是过程叙事，人肉守不住，加一条规则进去才会真的不反弹。
- **英文版 `docs/README.en.md`**：与中文版同一套骨架，正文按语义压缩，不逐字对照。
  顶部一行与中文版互链，两边的 HTML 分节标题对得上——门禁会比对，对不上直接红。
- **`assets/` 目录**：留给 README 截图的固定位置，附使用说明。本版不出图，先把格子画好。

### 变更

- **`engines.dsh` 上界从 `<0.2.3-0` 打开到 `<0.3.0-0`**：0.2 线内的 patch 与 minor 属同一条契约，
  每发一个 patch 就要跟着改一次区间没有意义；0.3 是宿主自己标明的破例点，等实测过再抬。
  `engines.dsh` 仍是唯一的版本闸门——宿主的 `unmetRequirements` 看到它就 `return`，不再看 peerDependencies。
- **compat 矩阵的失败提示分成两种**：矩阵里漏了区间内的版本，与矩阵里预填了还没发布的版本，
  以前共用一句「矩阵里有区间外的版本」，开上界之后这两种情况的处置完全不同，现在分开报。
  「区间内但尚未发布」那句会明确告诉人「宿主还没发这个版本，先别预填格」。
- **`verify` 的区间断言改成从 `package.json` 派生**：不再写死 `<0.2.3-0`，改为断言下界仍是
  `>=0.2.0-rc.1`（不许放宽）、上界显式存在、且上界首段是有限数（挡住 `<1.0.0-0` 这类通配）。
  写死字符串的代价是每次抬上界都要改脚本，改一次错一次。
- **README 与包元数据按原创插件口径重写**：删掉历史来源叙事，`package.json` 的 `description`
  同步改写。许可证归属不变。历史记录归档到 `docs/history/`，不面向使用者，不随发布对外提供。
- **品牌叙事统一**：README 中英两版都只说「规则思想参考 DietrichGebert/ponytail（MIT），代码与六个
  中文技能正文为本仓原创」，接管/重构一类的措辞全部删除。

### 文档

- `README.md` 从 266 行压到 139 行：七节（安装 / 它做了什么 / 六个技能 / 配置 / 兼容 / 排障 / 来源与许可）
  全部表格化，命令进代码块且首行带注释，排障压成「现象 → 成因 → 处置」一行一条。
- 删掉「发布卡口」表与「仓库结构」树：前者是维护者视角，后者对使用者没有信息量。
- 补上「六道问」阶梯表与四档强度表——此前这两样只在散文里描述，使用者读不出全貌。

## [0.2.2] - 2026-11-08

这一版的目的只有一个：**让发布带上产地签名**（npm provenance / SLSA）。
0.2.0 与 0.2.1 都是「谁都能改」的普通发布——registry 上只有摘要，没有「这份字节出自哪条流水线、
哪个 commit」的凭据。从这一版起，`npm publish` 会同时向 Sigstore 申请短期证书并签一条 attestation，
把构建来源固化进 registry。运行时代码一行未改。

### 新增

- **发布流水线带 `--provenance`**：`publish.yml` 的发布步骤改成 `npm publish --provenance`。
  该 job 同时补上 `permissions: { contents: read, id-token: write }`——产地里那枚 OIDC 令牌就靠它，
  缺了 npm 会在发布前抛 `EUSAGE: Provenance generation in GitHub Actions requires "write" access to the "id-token" permission`。
  两处是一对，删一个另一个立刻失效。
- **`scripts/provenance.mjs`**：产地签名的判据，纯函数零 I/O。`readAttestationPointer` 读 `dist.attestations`，
  并把三种「没有」分开报（键不存在 / 显式 `null` / 形态不对），`judgeProvenanceBundle` 只认 SLSA provenance 那条，
  `judgeProvenanceCoverage` 判「当前版本必须有、历史版本按豁免表放行」。抽出来的理由是：发布前与发布后两个脚本
  都要问同一件事，判据只能有一份。

### 变更

- **`verify:release` 新增产地签名硬门**：当前版本没有 SLSA provenance 直接红；更早的版本按 `NO_PROVENANCE_VERSIONS`
  豁免并在 notes 里标成「历史遗留」（0.2.0 / 0.2.1 是开关上线前发的，不是漏签）。
- **`verify:published` 打印产地签名状态**：只记录不影响退出码——它问的是「字节可不可装可用」，签名是另一问，
  由 `verify:release` 把硬门。端点偶尔 5xx 不该让一次可用的复验失败。
- **`verify:published` 读 registry 一律带 `--prefer-online`**（发布后补的一处修复，`scripts/` 不进包，
  所以 0.2.2 的 tarball 与发布那一刻逐字一致）。成因是实测撞上的：`npm view` 走 stale-while-revalidate
  能拿到刚发布的新版本，`npm pack` 却仍按本地旧元数据解析，报 `ETARGET: No matching version found`，
  把一次**成功**的发布报成「这个版本不存在」。同时把 `ETARGET` 单独归类——它与 `E404` 含义不同，
  前者是「有这个包、没有这个版本」，后者是「registry 上没有这个东西」，两者都只给一句结论，不再抛错误对象。

### 文档

- `docs/发布清单.md` 增「产地签名」一节：三件前置（`id-token: write` / 托管 runner / repository 公开且大小写一致）、
  验证命令、以及「补签只能重发一个版本，不能给已发布版本追加」。
- README 的发布卡口表把产地签名并入「发布后复验」那行的说明。
- 安装示例与迁移文档的版本号随 0.2.2 同步。

### 已知限制

已经发出去的 0.2.0 与 0.2.1 拿不到产地签名——attestation 是发布时随包一起提交的，事后无法补。
要覆盖这两个版本只可能重发同内容的新版本号，而那会让已经锁在别人 `package.json` 里的两个版本永远缺签；
所以选择向前修，不重发。
## [0.2.1] - 2026-11-08

这一版不改运行时行为，只把 0.2.0 打 tag 之后漏在 tag 外面的两处**进包**改动归进来，
让 `verify-release` 的「tag 之后进包内容不得变化」重新成立。
0.2.0 的字节与它的 tag 一致，历史没有缺口；缺的是这两处改动没有版本号承载。

### 新增

- **`scripts/verify-published.mjs`（`pnpm run verify:published`）**：问「**别人从 registry 装到的**那份字节能不能用」。
  它自己按包名去 registry 拉包、核对 `shasum` / `integrity`，再拿这份字节跑装配断言与宿主发现断言；
  不读仓根任何本地 `.tgz`，也不接受本地文件输入——为的是不给「拿本地包自证」的假绿。
  这个脚本 0.2.0 就已随 tarball 发出，但当时的 `package.json` 没有对应的包脚本，等于没有入口。

### 文档

- **README 的「启动」段补两条发布后命令**：`pnpm run verify:release`（三方对齐）与 `pnpm run verify:published`（拉真字节复验），
  并写明它们**刻意不进** `prepublishOnly`——发布前那个版本必然不在 registry 上，放进钩子只会假红。
- **「发布卡口」表格补第四行**：把「别人装到的那份字节」这一面明确成一道卡口，并指出它的反向用例住在
  `test/verify-published.test.mjs`（未发布版本 / 端口已关的假 registry / 摘要对不上，各自红在正确结论上）。
- 安装示例里的 tarball 文件名随版本号同步，不再停在 `0.2.0`。

### 已知限制

`0.2.0` 那次发布没带 `publishConfig` 之外的任何发布期开关，这次也一样：
发布入口仍然只有 `npm publish`，仍然必吃 `prepublishOnly` 的七道门。

## [0.2.0] - 2026-11-08

相对 v0.1 的唯一方向性变化是**把客户端半边真的接上**：
v0.1 是纯宿主侧发布（`dsh.client` 不声明、`lib/client.js` 不注册槽位），
到了 v0.2，同一个 `lib/client.js` 里那份真注册终于有了入口声明。
版本号从 0.1.0 抬到 0.2.0 而不是复用 0.1.0：装上去能看到的东西变了（设置页多一栏），
按 semver 这是 minor；而 0.1.0 的「纯宿主侧」是真实历史，不该被后来的面板覆盖掉。

### 新增

- **设置页面板**（挂 `settings.section`，不是插件详情页的 `plugins.bundle.config`）：
  四档单选、清除用户层覆盖、三层诊断链（env / patch / fallback 谁在生效、被谁顶掉）。
  数据走宿主的 `configForms` 表单通道（`getSnapshot` / `set` / `unset`），
  切档后重新拉快照再渲染，不做本地先改后写。
- **`package.json#dsh.client`**：`{platform: "web", inject: ["@deepseek-ai/dsh-client-ui-settings", "@deepseek-ai/dsh-client-ui-renderer"]}`。
  这两项是**包全名**而非服务名——宿主 `parseDshClient` 只校验字符串数组，
  真正按包名查模块图的是 `dsh-client-modules`，写服务名会被静默跳过。
- **`scripts/verify.mjs` 的 dsh.client 联动检查**：声明与源码必须互相印证。
  「有注册无声明」和「有声明无注册」两个方向都判红（前者真机不装载，后者装出一张空卡片），
  两个方向都进了 `--selftest`。
- **`test/manifest.test.mjs`**：把宿主 `parseDshClient` / `clientExportOf` 的判据
  抄成断言，让「装不起来」在 CI 里就红，而不是等用户装完发现面板不出现。

### 降级

客户端缺席是**预期形态**，不是故障：`dsh.client.inject` 里取不到的包会被模块图静默跳过
（不白屏），面板整块不出现；宿主侧的四档、六个技能、`/ponytail` 命令全部照常。
面板不是唯一入口——改档位也可以走 `/ponytail <档位>` 或 profile 的 `cordis.patch.yml`。

## [0.1.0] - 2026-11-07

首个发布版本。**纯宿主侧**：v0.1 不向宿主客户端注册任何界面（`dsh.client` 不声明、`lib/client.js` 不注册槽位），插件管理器里不会多出入口，设置只能改 patch 或环境变量。——这是 v0.1 的历史形态，v0.2 已接上面板（见 Unreleased）。

### 新增

- **四档提示词阶梯**：`off` / `lite` / `full` / `ultra`，作为一段系统提示在
  `SECTION_ORDER 50` 处插入。`off` 渲染空串，被宿主的 `filter(text => text.length > 0)` 自然丢弃。
- **六个技能**：`ponytail`、`ponytail-review`、`ponytail-audit`、`ponytail-debt`、
  `ponytail-gain`、`ponytail-help`。正文源自上游 DietrichGebert/ponytail v5.3.3，
  以 `skills/UPSTREAM.json` 记录冻结点，CI 每日比对并在漂移时报警（只报警，不自动同步）。
- **会话级档位状态**：`/ponytail` 命令切档，按 agent 维度隔离，dispose 时清空，不落盘。
- **设置面板通道**：`defaultMode` / `skillDir` / `locale` 三个字段走 `ctx.settings`，
  宿主负责持久化；插件自身零写盘。
- **环境变量覆盖**：`PONYTAIL_DEFAULT_MODE` 优先于配置与缺省值。

### 兼容

- `engines.dsh`: `>=0.2.0-rc.1 <0.2.3-0`。区间内 **15 个已发布版本逐格**在 CI 中
  跑过 `typecheck → build → verify → test → 打包 → 真装配`。
- `peerDependencies`: 只声明 `@deepseek-ai/cordis ~4.1.0` 与
  `@deepseek-ai/schemastery ~3.19.0`；运行时零 `dependencies`。
- 注意：`engines.dsh` 只在 dsh-app-boot `>= 0.2.1-rc.1` 上被读取。在
  `0.2.0-rc.x` / `0.2.1-alpha.x` 上宿主只校验 `peerDependencies`，所以
  `engines.dsh` 与两个 peer 必须保持一致——这是功能性要求，不是文档要求。
- 产物里不出现 `new Function` / `eval(`，运行时不值导入宿主包子路径（子路径是私有布局），
  这两条由 `verify.mjs` 在仓库层、CI `pack` job 在**发布出去的字节**上各查一遍。

### 已知限制

- **`skillDir` 缺省值是用户目录，不是包内目录**。`$DSH_HOME/ds-ponytail/skills` 是给用户
  放自定义技能的地方，安装包不会往里写（零写盘承诺）。发布物自带的 `cordis.patch.yml`
  已把 `skillDir` 声明成 `${package}/skills`，所以正常安装**装完即用**；只有当用户
  自己覆盖成空目录时才会降级为`（阶梯正文不可用，按最小可用改动执行。）`。
- **v0.1 零客户端 UI**（历史陈述，v0.2 已接）。v0.1 的 `src/client/` 只是骨架
  （构建仍产出 `lib/client.js`，但 `package.json` 不声明 `dsh.client`，产物也不注册槽位），
  所以装完在插件管理器里看不到任何 Ponytail 入口。v0.2 起声明 `dsh.client` 并把面板挂到
  设置页的 `settings.section`，见本文件 Unreleased 一节。
  面板里做的三件事：切四档、清除用户层覆盖、看三层诊断链；**没有技能开关**——
  宿主 `dsh-skill` 的 Config 没有 `enabled` 字段，技能级开关在宿主侧不存在，
  面板只标注「这条技能属于哪个 provider、是否被 disable」，不做假开关。

### 品牌叙事统一

README 与包元数据按原创插件口径重写，删除历史来源叙事，许可证归属不变。历史记录归档于 `docs/history/`。
