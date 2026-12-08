# dsh-redmark

> 在长对话里给关键轮次打书签、写备注，再从专用面板一键跳回。
> 这是一个 [the agent runtime (DSH)](https://github.com/deepseek-ai/deepseek-harness) 的 **Cordis Web 插件包（bundle）**，不是独立的 Python / Web 服务。

[English](README.md) · [中文](README.zh-CN.md)

[![CI](https://github.com/namei2001/dsh-redmark/actions/workflows/ci.yml/badge.svg)](https://github.com/namei2001/dsh-redmark/actions)
![Version](https://img.shields.io/badge/version-4.4.2-blue)
![Node](https://img.shields.io/badge/node-%3E%3D18-green)
![License](https://img.shields.io/badge/license-MIT-green)
![Platform](https://img.shields.io/badge/platform-DSH%20Web%20Bundle-orange)

## 目录

- [它解决什么问题](#它解决什么问题)
- [功能一览](#功能一览)
- [安装与启用](#安装与启用)
- [快速上手](#快速上手)
- [项目结构](#项目结构)
- [跳回与跟随守卫：优化历程](#跳回与跟随守卫优化历程)
- [卡片渲染与标签：优化历程](#卡片渲染与标签优化历程)
- [数据与隐私](#数据与隐私)
- [诊断与排障](#诊断与排障)
- [开发命令](#开发命令)
- [常见问题](#常见问题)
- [安全](#安全)
- [许可证](#许可证)

## 它解决什么问题

长对话滚动成百上千行后，想回到之前某一轮：手动翻找慢，而且容易丢失当前位置。dsh-redmark 提供三件事：

1. 给任意助手回复或选中文本打书签、写备注；
2. 从侧栏面板、右栏标签或会话头部按钮随时跳回那一轮；
3. 用 `Ctrl/Cmd+F` 在当前会话内查找，复用同一套定位机制跳转。

它同时修掉了一个长期存在的跟随问题：**流式回复时视图会悄悄停止跟随尾部，滑回自己上一条消息**。成因是 DSH 的滚动锚点与本插件注入的书签触发器之间存在布局耦合，见[跳回与跟随守卫](#跳回与跟随守卫优化历程)。

## 功能一览

| 功能 | 说明 |
| --- | --- |
| 轮次书签 | 在消息工具栏（`order: 40`）为助手回复打点，记录 `turn` / `seq` / 备注 |
| 文本区间书签 | 基于 CSS Custom Highlight API 高亮选区，保存 quote、偏移、前后文；落在引用段落而非整轮 |
| 会话与项目标签 | 「全部书签」每个分组显示对话实际名称（标题 → 工作目录末段 → 首条提问预览 → 短代号兜底）、所属项目与书签时间范围，均可被搜索；历史书签自动回填 |
| 结构保真采集 | 把转录的元素树还原成 Markdown 与平文本 quote 并存（`rich`），划选到的标题、列表、段落回到卡片时仍是标题、列表、段落 |
| 格式渲染 | 引用段落与备注按结构渲染——围栏代码、ASCII 流程图、标题、列表、引用块、表格、分隔线、行内代码/加粗/斜体/链接——而不是压成一段平文本 |
| 就地编辑 | 每张卡片有铅笔按钮；`Enter` 换行，`Cmd/Ctrl+Enter` 保存，`Escape` 取消；仅备注可写 |
| 专用书签面板 | `sidebar.panellist` + 主面板 + 右栏标签，多入口打开 |
| 精准跳回 | 查询按会话隔离（`[data-conversation-session]`）+ 复用 DSH 自身滚动锚点与 `TurnNavigator`，不写伪造滚动事件；支持超大 / 仍在加载的会话 |
| 会话内查找 | `Ctrl/Cmd+F` 捕获阶段快捷键，不抢占输入框，支持高亮与逐步导航 |
| 跟随守卫 | 窄条件修复「无意图掉跟随」，尊重读者主动滚动，带 200 次修复上限 |
| 尽力持久化 | `localStorage` 为主，Host `/dsh-redmark` 端点做可选 JSON 镜像 |
| 结构化诊断 | 跳转 / 守卫指标写入 `dsh-redmark-trace.log`，上限 1 MiB，超限覆盖 |

## 安装与启用

本仓库是 DSH 的本地 Cordis bundle，零 npm 依赖。`package.json` 关键字段：

```json
{
  "name": "@local/dsh-redmark",
  "version": "4.4.2",
  "type": "module",
  "dsh": {
    "bundle": { "patch": "./cordis.patch.yml" },
    "client": {
      "platform": "web",
      "immediately": true,
      "inject": ["@deepseek-ai/dsh-client-ui-conversation"]
    }
  }
}
```

- `cordis.patch.yml` 向 DSH 插入 `id: dsh-redmark` / `name: '@local/dsh-redmark'`。
- `immediately: true` 表示 Web 端随会话界面加载立即注入。
- `client.js` 通过 `window.__ModuleLoader__.load({ id, factory })` 装载；React / React-DOM 由宿主提供。
- 徽章上的 Node `>=18` 是建议值：`package.json` 没有 `engines` 字段，CI 实际使用 Node 20，本机开发环境验证于 Node v24.21.0。

**本地开发安装（目录联接 / junction）**：把仓库放在工作区后，在 profile 里建一个指向它的目录联接，DSH 重载即可生效，无需复制安装。结构形如：

```text
<dsh-profile-dir>\node_modules\@local\dsh-redmark
  → <repo-dir>
```

开发机示例值（请替换为你自己的实际路径）：

```text
C:\Users\<you>\.dsh\profiles\desktop\node_modules\@local\dsh-redmark
  → D:\code\dsh-redmark
```

重建联接（管理员权限 PowerShell）：

```powershell
$repo = "<repo-dir>"          # 例：D:\code\dsh-redmark
$link = "$env:USERPROFILE\.dsh\profiles\desktop\node_modules\@local\dsh-redmark"
New-Item -ItemType Directory -Force (Split-Path $link)
cmd /c mklink /J "$link" "$repo"
```

随后在 DSH 中重新加载该 bundle（或重启 DSH）。

## 快速上手

1. **打点**：悬停某条助手消息，点工具栏的书签按钮（或选中文本后用选区菜单），填备注并保存。备注上限 8000 字（`MAX_NOTE`）；单会话书签列表上限 500 条（`MAX_LIST`），超过时**读取端**截断为 500 条并记一行 `store: list truncated to MAX_LIST=500`，不是拒绝写入。采集的选区保留换行与缩进，上限 3000 字符（`MAX_QUOTE`）。
2. **编辑**：每张卡片在删除按钮左侧有一个铅笔按钮。`Enter` 换行，`Cmd/Ctrl+Enter` 保存，`Escape` 取消。只有备注可编辑——文本书签的引用段落是跳转用的定位锚点，编辑时只读展示。
3. **阅读**：引用段落与备注按结构渲染。全部内容长在卡片内部，没有子面板，也没有逐块按钮：代码随正文自动折行，流程图保留对齐、需要时横向滚动；超过 8 行或 420 字符（`FOLD_LINES` / `FOLD_CHARS`）折叠，点「展开」看全文。
4. **查看**：点会话头部书签按钮、侧栏面板列表中的书签项，或右栏 `dsh-redmark` 标签打开面板。
5. **跳回**：点任一条书签，引擎复用 DSH 的导航轨与滚动锚点，必要时自动翻页加载更早历史，再定位到目标轮次。
6. **查找**：聚焦对话后按 `Ctrl/Cmd+F` 打开查找栏，命中的轮次高亮，可逐步导航。
7. **导出 / 恢复**：主副本在浏览器 `localStorage`；若 Host 端点可用，还会镜像到 `<DSH_HOME>\dsh-redmark.json`（默认 `<用户目录>\.dsh\`）。

## 项目结构

本项目是 **JS ESM 的 DSH bundle**，因此 Python 专属条目按 DSH 生态做了等价适配（`pyproject.toml` → `package.json`，`src/your_package/` → 根目录 `index.js` / `client.js`）：

| 模板条目 | 本项目 | 说明 |
| --- | --- | --- |
| `.github/workflows/ci.yml` | ✅ `.github/workflows/ci.yml` | checkout@v4 + setup-node@v4（Node 20），跑结构检查与测试 |
| `docs/` | ✅ `docs/architecture.md`、`docs/usage.md` | 架构（含跳回机制）与使用 / 排障文档 |
| `scripts/` | ✅ `scripts/check-bundle.js` | 零依赖清单校验器：文件齐全、manifest 正确、JS 可解析 |
| `src/your_package/` | ✅ `index.js` + `client.js` | Host 半 / Web 半两个入口 |
| `tests/` | ✅ `test/bundle.test.js`、`test/README.md` | **20 个** `node:test` 用例，守护 bundle 结构契约 |
| `.env.example` | ✅ `.env.example` | 仅列 `DSH_HOME` 等目录变量，**无密钥** |
| `.gitignore` | ✅ `.gitignore` | 忽略运行时 JSON / 日志、`.env`、`client.js.bak*` |
| `CHANGELOG.md` | ✅ `CHANGELOG.md` | Keep a Changelog + SemVer，记录优化轮次 |
| `CONTRIBUTING.md` | ✅ `CONTRIBUTING.md` | 开发、守卫修改准则、提交卫生 |
| `LICENSE` | ✅ `LICENSE` | MIT |
| `README.md` | ✅ 英文入口；`README.zh-CN.md` 为中文版 | 项目门面 |
| `pyproject.toml` | ♻️ `package.json` | DSH bundle 清单（name/version/exports/files/dsh） |
| `Dockerfile` | ⭕ 不适用 | 插件运行于 DSH 桌面进程内，无独立容器 |

附加的 bundle 运行文件：`cordis.patch.yml`、`icon.svg`、`locale/en.json`、`locale/zh.json`。

与 Python 模板的唯一区别：本项目的「源码」不在 `src/` 子目录，而是按 Cordis 约定放在根目录（Host 与 Web 两个入口），并且没有 `Dockerfile`（插件不独立部署）。

## 跳回与跟随守卫：优化历程

诊断证据保存在 `<DSH_HOME>\dsh-redmark-trace.log`（默认 `%USERPROFILE%\.dsh\`）。日志上限 1 MiB（`TRACE_MAX_BYTES`），达到上限后旧内容被整体覆盖，**不保留历史分卷**；每次写入按 200 行 × 每行 400 字符封顶。需要长期对照时请自行另存。

<details>
<summary>问题一：视图悄悄停止跟随尾部（点击展开）</summary>

流式回复时 `scrollHeight` 增长，而书签触发器挂载引起的布局变化被 DSH 判定为「读者滚动」，于是 `followingTail` 被丢弃，视图滑回用户上一条消息。

- 实测：把触发器的盒子挂进滚动流会撑高对话，注释记录的实测值为每次挂载增加 32–96 px，超过 DSH 的 24 px 跟随容差。修复：把触发器放进工具栏**已预留的 28 px 行**，作为 flex item，不再撑高对话。
- `startFollowGuard()` 只在**窄条件全满足**时才重新固定：锚点曾开后关、700 ms 内无读者意图（`quiet`）、接近尾部（`gap < 600`）、冷却已过（每次修复后 `cooldownUntil = now + 220`）、且无跳转进行中（`jumpInFlight === 0`）。读者主动滚动（`intentless=false`）一律不修复。
- 刻意不做的：不按 gap 修复（空闲固定视图因输入区折叠本就有约 240 px gap）；不要求 streaming（掉跟随常在 arm 后 0.62 s 出现）；修复上限 200 次，超出后保持放行直至重载，第 201 次时打印 `guard: repair cap reached (200), staying pass-through until reload`。

</details>

<details>
<summary>问题二：跨轮跳转不准 / 抖动（点击展开）</summary>

- `railTurnOf` 改为读取导航轨项 `aria-label` 的**末尾数字**——本地化标签里可能含别的数字，整体匹配会让所有跨轮跳转失效。
- 通过 React fiber 找到 `TurnNavigator` 的 `onNavigate(item)` 直接调用，不点击也不滚动导航轨（两个写入源会导致抖动）；`jumpViaRail` 全程占用 `jumpInFlight`，避免并发 re-pin 取消 DSH 的待处理跳转。
- `jumpToTurn` 优先 DSH 自身滚动锚点（`save(null)` 回到底部、`save(position)` 固定），仅在无 rail 句柄时回退旧分页器；必要时分页最多 `JUMP_MAX_PAGES = 240` 页，再以 `JUMP_PROBES = 48` 探针二分滚动视口落位。所有查询按目标会话隔离（`[data-conversation-session="<id>"]`），跨会话跳转不再落到错误的会话。
- **文本书签落在段落而非整轮行。** 跳转仍翻页让该轮挂载，但跳过整轮居中；`revealQuotedNode` 再逐屏走到引用段落。存储节点的 kind+step 用于区分同样出现在推理节点中的短引用，走位前后会快照并恢复读者滚动锚点。
- **超大 / 仍在加载的会话。** 挂载等待为 30 秒墙钟期限（`scrollerDeadline = Date.now() + 30000`），并读取会话快照的 `openState`（`loading` 时 shell 不挂载 Chat flow）；到期限仍在加载则提示「该会话仍在加载中（超大会话加载较慢），请稍候再点一次。」段落走位按进度推进并带停滞检测，代替原先固定屏数上限。翻页与走位交替最多四轮，成功提示以段落走位结果为准。

</details>

**诊断样例**（摘自真实 trace，说明机制已生效）：

```text
guard: arm growth=0 bm=4 spots=4,-715 rows=431 pinned=true   ← 挂载不撑高
guard drop: gap=300 intentless=true nearTail=true ...        ← 无意图掉跟随
guard: re-pin after intentless drop (gap=300 restore#1)      ← 窄条件修复
reveal align ok=true turn=63 before=... after=...            ← 跳转对齐正确
```

完整机制与判据见 [docs/architecture.md](docs/architecture.md)。

## 卡片渲染与标签：优化历程

卡片本身与「全部书签」页也有各自的迭代轮次。判断链条是：截图或无头浏览器测量只负责把表象固定下来（卡片到底多宽、底纹合成成什么像素、图标在 16 px 下糊成什么样），根因则回到 DOM 结构与样式计算、`::highlight()` 与 `<img>` 的渲染规则、事件时序和 trace 字段上去确认。下面每一轮都写明当时据以判断的那项证据。

<details>
<summary>第 1 轮：备注看不清（4.1.0）</summary>

行内编辑器复用了 `.dsh-bm-edit-input`，而那套样式是给单行输入框写的：透明底、`border: none`、次要文字色、12 px。多行备注因此看起来像一段禁用状态的正文。

- 换成真正的输入区：12.5 px / 19 px 行高、可见的字段底色；引擎支持时用 `field-sizing: content`，否则用 `scrollHeight` 兜底并封顶 `min(45vh, 320px)`。不提供拖拽把手。
- `Enter` 改为换行，`Cmd/Ctrl+Enter` 保存——与更早那版行内编辑器相反，因为备注是散文，不是标题。
- `MAX_NOTE` 2000 → 8000，两半端同步，并加了断言防止两个常量各自漂移。
- 删除 `BookmarkView`（一个无任何 slot 引用的编辑器），而不是把它的怪癖继续往前搬。

</details>

<details>
<summary>第 2 轮：卡片长出一堆子面板（4.2.0 → 4.2.1）</summary>

第一版结构化渲染器给每个代码块、每个 ASCII 流程图都套上独立带边框的面板，各自配一个换行 / 横滚切换按钮。与参考设计并排一看，像在书签上焊了一块控制面板。

- 压回单一表面：块内联渲染，无子边框、无逐块控件；每张卡片只保留一个「展开 / 收起」。
- 代码随正文折行。流程图是唯一例外——保留 `white-space: pre` 横向滚动，因为把框线图折到窄栏宽会把图撕碎。
- 顺带修掉两个缺陷：`<blockquote>` 复用了画外层引用黄竖线的类名（出现双竖线）；备注被包在带 `overflow-wrap: anywhere` 的 `<span>` 里，会在词中间断开。
- `Range.toString()` 会把一张流程图按空行拆成多段，`parseBlocks` 现在会把流程图的后续段落吸收进同一块。

</details>

<details>
<summary>第 3 轮：标题和它的列表到卡片时成了一段（4.3.0）</summary>

用无头 Chrome 实测：`Range.toString()` 在块边界只给一个 `\n`，而列表符号存在于元素的语义里、不在任何文本节点中。这是采集层的问题，不是渲染层。

- `selectionRichText(range)` 遍历 `range.cloneContents()`，把元素树还原成 Markdown——标题、带 `start` 的嵌套列表、引用块、管道表格、围栏代码——写进与平文本 quote 并列的 `rich` 字段。
- `quote` 与保存的偏移量仍然是跳转锚点；围栏被截断时会补上闭合，避免它吞掉卡片后半段；本身只是纯文本的段落保持纯文本。

</details>

<details>
<summary>第 4 轮：每个会话都成了一串会话 ID（4.4.0）</summary>

分组标题显示 `session-2518`，因为标题是从「单会话快照」读的，而那个快照只携带转录状态、从来没有标题。

- 改读 sessions list 快照，名称按此顺序解析：shell 标题 → 工作目录末段 → 首条提问预览 → 行上存储的 `sessionTitle` → 短 ID。只有在完全没有名称时 ID 才当标题，这样两个未命名会话仍可区分；否则它降级为一个弱化标签。
- 书签记录 `sessionTitle` 与 `projectPath`，并在每次保存时刷新（会话常在第一条书签之后一两轮才拿到名字）。
- 分组头改为两行——名称在上，`项目 · 时间窗` 在下——搜索同时覆盖会话名与项目名，而不只是备注和引用。
- 在字段存在之前存下的行会在加载时回填一次，且只写缺失字段，避免写入反过来触发自身。

</details>

<details>
<summary>第 5 轮：卡片把一列宽度花在了自己的按钮上（4.4.1）</summary>

无头 Chrome 实测：卡片宽 `468px`，而正文内容盒只有 `372px`。编辑 / 删除两个按钮一直是 `.dsh-bm-line` 的弹性兄弟，于是在整张卡片高度上占住约 60 px——它只以症状的形式暴露出来：三列的表格把最后一列挤到换行。

- 卡片改成单列占满，按钮浮在元信息行右侧（`position: absolute; top: 7px; right: 11px`）。正文内容宽 `372px → 442px`，表格不再折行。
- 通栏只在元信息行上预留（`.dsh-bm-line > .dsh-bm-meta { padding-right: 60px }`），所以会话名过长时是省略号，而不是钻到按钮底下；编辑态卡片仍让按钮留在文档流里，因为备注输入区需要这段宽度。
- 同一轮修掉了暗夜模式下的标记。浅色主题用的 `.26` 红叠到深色卡片上会合成一块发闷的棕色，而加重底纹只会换一种坏法：不透明浅底像一张贴纸。暗夜规则因此改成**荧光绿底纹 + 淡绿下划线**，文字保持正文色：底色 `rgba(74, 222, 128, .38)`、下划线色 `rgba(134, 239, 172, .92)`、`color: inherit`。下划线只重述颜色——样式、`1px` 粗细与 `2px` 偏移沿用浅色规则，两条规则因此不会各自漂移。采样渲染像素实测：底纹合成 `(49, 105, 71)`，相对卡片 `2.42:1`（是染色而非替换底色）；文字未改色，在底纹上仍有 `5.99:1`；下划线在底纹上 `4.61:1`、相对卡片 `11.18:1`；行内代码框相对底纹保留 `1.48:1`，所以夹在摘录里的代码框依然看得出来。浅色底纹一个字节都没动（实测仍是 `(248, 210, 208)`、`11.37:1`），两个主题不再共用同一色相。
- 这条规则仍是字面量，因为 `::highlight()` 在这里不会对原始元素解析 `var()`，用变量会什么都不画。显式写 `color: inherit`，是为了让文字在将来共用规则若加入浅色文字色时也不会被改色——标记由底纹承担，文字必须和未标记的正文一样可读。底纹本身一条声明就能退掉：把 `background-color` 设为 `transparent` 后，下划线实测仍有 `11.18:1`，所以底色是可选项。

</details>

<details>
<summary>第 6 轮：图标在小尺寸下消失了（4.4.2）</summary>

原来的标记是用 `currentColor` 填充的 `1.6` 单位描边。Plugin Manager 通过 `<img>` 渲染插件图标，`currentColor` 在 `<img>` 里没有可继承的颜色，会退回黑色而不是主色；而 16 px 下，细线轮廓连书签尾部的缺口都糊掉了。

- 重画成实心珊瑚红书签（`#F43B30`），定位圆环用两段 `evenodd` 子路径做出：环带刻意填白，而正中心的圆心是真正的镂空——两种主题下透过圆心看到的是磁贴，而不是在红色页面上贴白圆片。
- 画布按规范用 `36×36`，且止于图形本身：没有背景矩形、没有圆角、没有阴影——图标外面的磁贴属于面板，在这里画一个只会变成「圆角磁贴里套一个方块」。
- `419` 字节，不含 `var()`、`<style>`、`<text>` 或动画，可独立解码；以不带 BOM 的 UTF-8 保存，首字节就是根元素的 `<`。

</details>

逐版本记录见 [CHANGELOG.md](CHANGELOG.md)，机制说明见 [docs/architecture.md](docs/architecture.md)。

## 数据与隐私

| 数据 | 位置 | 性质 |
| --- | --- | --- |
| 书签主副本 | 浏览器 `localStorage`：`dsh.dsh-redmark.<sessionId>` | 按会话隔离，权威数据 |
| 持久化镜像 | `<DSH_HOME>\dsh-redmark.json`（默认 `%USERPROFILE%\.dsh\`） | 尽力而为，16 MiB 上限；端点不可用也能用 |
| 诊断日志 | `<DSH_HOME>\dsh-redmark-trace.log` | 仅结构化指标，1 MiB 上限，超限覆盖 |
| 恢复备份 | `dsh-redmark.json.erased-<ts>`、`dsh-redmark.json.corrupt-<ts>` | 清空写前留存 / 解析失败改名，只针对 JSON 书签库 |

- 插件**不读取任何 API Key**，数据只发往同源的 `/dsh-redmark` 路由。
- 宿主端点严格 best-effort：`apply()` 时若 `webServer` 不可用，记录 `dsh-redmark: webServer unavailable, durability mirror disabled`，继续以 `localStorage` 工作。
- 写入采用临时文件 + `rename` 原子持久化；解析失败改名为 `.corrupt-<ts>`，不静默清空。
- 「清空某会话」写入前，若目标列表非空，会把旧内容另存为 `.erased-<ts>`。

## 诊断与排障

查看最近日志（可直接复制）：

```powershell
Get-Content "$env:USERPROFILE\.dsh\dsh-redmark-trace.log" -Tail 120
```

| 现象 | 看 trace 里的关键字段 | 处理 |
| --- | --- | --- |
| 跳转不准 | `reveal align ok=false` / `reason=no-landing` | 确认 rail 句柄存在、未切换会话 |
| 又出现滑动回退 | `guard drop` 中 `intentless=false` | 属读者主动滚动，守卫正确放行，无需处理 |
| 反复重固定 | `guard: repair cap reached (200)` | 已自动停止干预，重载 DSH 复位 |
| 「仍在加载」提示 | `jump: root gate openState=loading` | 超大会话尚未打开；等待加载完成后再点一次 |
| 「引用段落未加载」 | `jump: quote centred ok=false` | 走位已到边界；向该轮稍作滚动让段落绘制，或再点一次加载更多历史 |
| 镜像未生效 | 日志无 route / `durable=false` | 仅影响跨浏览器恢复，`localStorage` 仍可用 |
| 书签条数莫名变少 | `store: list truncated to MAX_LIST=500` | 该会话超过 500 条上限，读取端截断；删掉无用旧书签 |

详见 [docs/usage.md](docs/usage.md) 的「读取诊断日志」。

## 开发命令

本环境 Node 不一定在 `PATH`，使用内置 Node（本机实测 v24.21.0）。把 `<node-exe>` 与 `<repo-dir>` 替换为实际路径后可直接执行：

```powershell
$node = "<node-exe>"     # 例：C:\Users\<you>\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe
$proj = "<repo-dir>"     # 例：D:\code\dsh-redmark

& $node --check "$proj\client.js"
& $node --check "$proj\index.js"
& $node "$proj\scripts\check-bundle.js"
& $node --test --experimental-test-isolation=none "$proj\test\bundle.test.js"
```

预期输出（Node v24.21.0 实测）：

```text
Bundle check OK: @local/dsh-redmark@4.4.2
ℹ tests 20
ℹ suites 0
ℹ pass 20
ℹ fail 0
```

> `--experimental-test-isolation=none` 仅 DSH 沙箱需要：默认测试隔离的子进程 spawn 会被沙箱以 `Error: spawn EPERM` 拒绝。普通 CI（`node --test test/*.test.js`）不需要该参数。

CI（GitHub Actions，`ubuntu-latest`，Node 20）在推送到 `main` / `master` 或提交 PR 时执行 `scripts/check-bundle.js` 与 `node --test test/*.test.js`。

## 常见问题

<details>
<summary>为什么没有 pyproject.toml / src/ / Dockerfile？</summary>

这是 DSH Cordis **JS bundle**，不是 Python 服务。等价物是 `package.json` 与根目录 `index.js` / `client.js`；插件运行在 DSH 桌面进程内，不需要容器。

</details>

<details>
<summary>跳进超大会话时提示「仍在加载」/ 引用段落不显示？</summary>

shell 在会话加载完成（`openState === 'open'`）前不挂载 Chat flow。dsh-redmark 最多等待 30 秒；到期限仍在加载则给出专门提示，稍候再点一次。文本书签使用按进度推进的段落走位（外加最多四轮翻页），多数情况下一次点击即可到达超长轮次深处的段落；若提示引用段落未加载，向该轮稍作滚动让段落绘制后再点一次。

</details>

<details>
<summary>删了 trace 日志会丢书签吗？</summary>

不会。书签在 `localStorage`（+ 可选 JSON 镜像），日志只用于诊断。

</details>

<details>
<summary>换浏览器后书签还在吗？</summary>

`localStorage` 不跨浏览器；若 Host 端点可用，镜像 JSON 可辅助恢复。不要把 JSON 当作唯一副本。

</details>

## 安全

- `.env.example` 只含目录变量，禁止填入任何密钥。
- 路由做同源校验：`sec-fetch-site` 只允许 `same-origin` / `none`，并比对 `origin` 的 host。
- 服务端清洗记录，备注 / 文本 / 引用 / 结构化副本均有长度上限；请求体上限 4 MiB，镜像文件上限 16 MiB，会话 ID 需匹配 `^[A-Za-z0-9_.:@-]{1,160}$`。
- 诊断吞掉所有失败，绝不因日志中断功能；日志不含对话正文或密钥。
- 不要在仓库提交 `dsh-redmark.json`、trace 日志、`.env` 或 `client.js.bak*`（`.gitignore` 已覆盖）。

## 许可证

MIT — 见 [LICENSE](LICENSE)。
