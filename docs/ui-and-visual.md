# UI 与视觉规范

本文档描述前端的设计语言、token 体系、组件原语、布局与交互约定。新增页面或调整视觉时以此为准；架构与路由见 [架构说明](architecture.md)。

## 设计原则

1. **语义 token 优先**：页面只写 `bg-surface` / `text-fg` / `border-border` 这类语义工具类，色值只出现在 `src/index.css` 的 `:root` 与 `.dark` 两块里。
2. **分隔线代替卡片**：区块之间用 `divide-y divide-border` + `Section` 的固定内边距组织，不堆叠圆角卡片；只有真正「浮起」的层（顶栏、底栏、对话框）才有边框 + 阴影。
3. **层级靠排版**：用字号、字重和留白表达主次，不靠嵌套背景。`--canvas`（页面底）与 `--surface-sunken`（内嵌/悬停底）必须是两个不同值。
4. **深色是独立配色**：暖黑底、降对比正文、提亮后的强调色文字，不是简单反色。
5. **移动优先，桌面做宽屏适配**：移动端单列；`lg` 起启用双栏与独立滚动区。

## 设计 token

### 语义 token（浅 / 深）

| token | 浅 | 深 | 用途 |
|---|---|---|---|
| `--canvas` | `#f6f3ec` | `#161311` | 页面底 |
| `--surface` | `#fffdf8` | `#1e1a17` | 行、面板底 |
| `--surface-sunken` | `#f2eee6` | `#26211d` | 内嵌底、悬停底（深色下是提亮） |
| `--surface-raised` | `#fffdf8` | `#221d19` | 顶栏、底栏、对话框 |
| `--border` / `--border-strong` | `#e4ded2` / `#d3cbbb` | `#332d27` / `#4a4138` | 发丝线 / 悬停与聚焦边框 |
| `--fg` / `--fg-secondary` | `#1f1b16` / `#4a443b` | `#e6dfd2` / `#c9c1b3` | 正文 / 次级正文 |
| `--fg-muted` / `--fg-faint` | `#6b6459` / `#7b7365` | `#a89f91` / `#8f867a` | 元信息 / 禁用与装饰 |
| `--accent`（文字·描边） | `#b23a2e` | `#e07a66` | 链接、描边、选中文字 |
| `--accent-solid`（填充） | `#b23a2e` | `#b23a2e` | 主按钮、选中 chip |
| `--accent-strong` / `--accent-contrast` / `--accent-soft` | `#8f2b22` / `#fffdf8` / `#f6e3de` | `#c7473a` / `#fff8f2` / `#3a2320` | 填充悬停 / 填充上文字 / 强调浅底 |
| `--success` / `--success-soft` | `#3f6b4f` / `#e6efe7` | `#7fb08c` / `#1f2c22` | 正确、已掌握 |
| `--warning` / `--warning-soft` | `#8a5a1f` / `#f3e8d2` | `#d9a55a` / `#33291a` | 提醒、EN 回退标记 |
| `--level-n5/n4/n3-fg/-soft` | success / warning / accent 三对 | 同结构的深色值 | 等级徽章 |
| `--level-n2/n1-fg/-soft` | `#5a4b8a`/`#eae7f5`、`#4b4b52`/`#e8e8ea` | `#a99be0`/`#2a2638`、`#b5b5bd`/`#2b2b2f` | 未启用级别的徽章 |
| `--selection-bg/-fg`、`--focus-ring`、`--overlay` | `#e9c9c1`/`#1f1b16`、`#b23a2e`、`rgb(31 27 22 / .45)` | `#5a2a24`/`#f6f3ec`、`#e07a66`、`rgb(8 7 6 / .6)` | 选区、焦点环、对话框遮罩 |

关键约束：

- **`--accent` 与 `--accent-solid` 必须分开**。深色下品牌朱红作文字只有 3:1，提亮到 `#e07a66` 才有 6:1；填充仍保留品牌朱红。
- **token 必须是完整颜色值**（不能写成 `255 253 248` 通道三元组），否则 `bg-surface/80` 这类透明度修饰符会失效；能用语义 token 就不要用 alpha 写法。
- `:root` 设 `color-scheme: light`、`.dark` 设 `color-scheme: dark`，否则滚动条和原生控件在深色下仍是浅色。
- 语义变量通过 `@theme inline` 映射成 `--color-*`，因此 `.dark` 里改值即可全局生效。

### 静态量（与主题无关）

| 类别 | 取值 |
|---|---|
| 字号 | `--text-xs` 0.75rem → `--text-3xl` 1.875rem，共七档；禁止 `text-[Npx]` |
| 行高 | `--leading-tight` 1.35、`snug` 1.5、`body` 1.75、`reading` 2.2（带振假名的日语） |
| 圆角 | `--radius-sm` 6px、`md` 10px、`lg` 14px、`pill`；**禁用 `rounded-2xl` / `rounded-xl`** |
| 阴影 | `--shadow-sm`、`--shadow-md`，只给浮层 |
| 容器 | `--container-app` 80rem（整体宽度）、`--container-reading` 44rem（测验/阅读正文列） |
| 字体 | `--font-sans`（中文 UI）、`--font-jp`（日语，`.jp` 类） |

### 字号档位

`html[data-font-size="sm|md|lg|xl"]` 对应根字号 `93.75% / 100% / 106.25% / 112.5%`。Tailwind 全部基于 rem，改根字号即可整体缩放，同时保留浏览器自身的基础字号设置。

## 主题与阅读设置

- 状态：`src/store/progress.ts` 的 `settings` 保存 `theme`（`light` / `dark` / `system`）、`fontSize`（四档）、`showFurigana`、`showZh`；persist `version: 2`，`migrate` 把 v1 数据补齐，`sanitizeSettings()` 在迁移、导入、重置和读取处兜底。
- 无闪烁：`index.html` 的内联脚本在首屏前读取 `localStorage['jlpt-helper-progress']` 的 `.state.settings`，给 `<html>` 加 `.dark`、写 `data-font-size`、更新 `meta theme-color`。改 persist 键名时必须同步改这段脚本。
- 运行时：`src/lib/theme.ts` 的 `applyTheme()` 在 `main.tsx` 渲染前调用一次；`useThemeSync()` 订阅 store 并在 `system` 模式下监听系统主题变化。
- 入口：顶栏「T」按钮弹出阅读设置面板，`我的` 页内嵌同一组件（单一数据源，同一组件渲染两处）。

## 组件原语

`src/components/ui/` 只放至少两处复用的原语，不做投机组件。

| 组件 | 用途 | 关键 props |
|---|---|---|
| `Button` / `buttonClass` | 按钮与链接按钮 | `variant: primary / secondary / ghost / danger`，`size: sm / md`，`icon`，`fullWidth` |
| `Chip` / `Segmented` | 多选 / 单选筛选 | `Chip: active, count, disabled`；`Segmented: options, value, onChange`（`value` 可为 `null` 表示无选中） |
| `Section` / `PageHeader` / `BackLink` | 页面骨架 | `Section: title, action`；`PageHeader: title, description, actions`；`BackLink: to, label` |
| `ListRow` | 列表行（可点击或链接） | `to / onClick, leading, title, subtitle, meta, trailing, active` |
| `SearchField` | 搜索输入 | `value, onChange, placeholder, ariaLabel, inputRef` |
| `Toggle` | 开关 | `checked, onChange, label, description` |
| `RatingButtons` | FSRS 四档评分 | `onRate(grade), size, className` |
| `ProgressBar` | 进度与覆盖率 | `value, max, tone, label` |
| `ConfirmDialog` | 确认弹窗（原生 `<dialog>`） | `open, title, description, confirmLabel, tone, onConfirm, onCancel` |
| `Loading` / `ErrorState` / `EmptyState` / `Notice` | 状态与提示 | `Notice: tone = info / accent / success / warning` |
| `LevelBadge` | 等级徽章 | `level, size` |

`src/lib/ui.ts` 提供 `cx()`、`PAGE`、`READING_COLUMN`、`STICKY_SIDE` 与 `isTypingTarget()`。

## 页面结构与布局

页面统一骨架：

```text
<PageHeader />
<div className="divide-y divide-border">   ← 提供区块之间的分隔线
  <Section title="…" action={…}>…</Section>
  <Section>…</Section>
</div>
```

宽屏（`lg`）布局：

| 页面 | 布局 |
|---|---|
| 今日 | 左：待复习 + 继续写作；右：进度 + 去练习 |
| 语法 | 主从：左侧列表独立滚动，右侧详情随页面滚动；未选中时右侧显示空状态 |
| 语法测验 | 单列 `READING_COLUMN` 居中 |
| 写作 | 左：训练范围 + 单词 + 语法（独立滚动，竖向发丝线分隔）；右：输入框 / 自评 |
| 阅读 | 左：例句；右：粘性查词面板 |
| 词库 | 结果两列网格 |
| 我的 | 左：收藏 + 中文覆盖；右：设置 + 备份 + 许可 |

独立滚动区的写法：`lg:sticky lg:top-14 lg:max-h-[calc(100dvh-3.5rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain`。移动端必须退回普通文档流，不做嵌套滚动。

## 交互约定

- **选中态只有一种语言**：单选/多选筛选统一用 `--accent-solid` 填充 + `--accent-contrast` 文字。
- **焦点**：全局 `:focus-visible` 描边（`--focus-ring`），不要写裸 `outline-none`。
- **键盘**：
  - 测验：`1`–`4` 选选项，`Enter` / 空格进入下一题。
  - 阅读：`←` / `→` 翻句，`r` 随机。
  - 全局：`⌘K` / `Ctrl+K` 聚焦顶栏搜索。
  - 所有快捷键都要用 `isTypingTarget()` 守卫输入焦点，并忽略带 `meta` / `ctrl` / `alt` 的组合。
- **确认**：破坏性操作（清空进度、换题清空短文）用 `ConfirmDialog`，不要用 `window.confirm`。
- **反馈**：成功用 `success`、提醒用 `warning`、错误用 `accent`，都通过 `Notice` 或内联文字表达，不引入 Toast。
- **滚动条**：全局细滚动条（`scrollbar-width: thin`，滑块取 `--border-strong`，轨道透明），嵌套滚动区与页面主滚动条观感一致。

## 无障碍

- 深色对比度：`--accent` 6:1、`--fg-muted` 6.4:1；振假名 `rt` 用 `--fg-muted`，不要用 `--fg-faint`。
- `Loading` 带 `role="status"`；筛选按钮用 `aria-pressed`；纯色点状态要补 `sr-only` 文案；图标按钮必须有 `aria-label`。
- 触控目标不小于 `h-9`（36px）。

## 改动时的检查清单

- [ ] 没有新增色值：`src/` 内 `#hex` 只应出现在 `index.css`
- [ ] 没有 `rounded-2xl` / `rounded-xl` / `text-[Npx]` / `/85` `/80` / `black/`
- [ ] 浅色、深色、跟随系统三种主题都看过；390 / 768 / 1440 三个宽度都看过
- [ ] 新组件确实被两处以上复用，再放进 `components/ui/`
- [ ] `npm run build` 通过，浏览器控制台无错误

## 相关文件

- `src/index.css`：token、深色变体、字号档位、基础层与滚动条
- `src/lib/theme.ts`、`src/lib/ui.ts`
- `src/components/AppShell.tsx`、`src/components/settings/ReadingSettingsPanel.tsx`、`src/components/ui/*`
- `src/store/progress.ts`：设置、迁移与导出/导入
