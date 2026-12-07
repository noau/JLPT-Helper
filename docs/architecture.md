# 架构说明

## 目标与约束

JLPT Helper 是一个**离线优先、无后端**的 PWA：

- 学习数据是静态的，不需要账号或数据库服务。
- 进度保存在本机浏览器，支持导出/导入。
- 首次访问后尽量可离线使用。
- 数据结构跟随 OpenJLPT 的稳定 ID，便于上游更新。

## 技术栈

| 层 | 选型 |
|---|---|
| 构建 | Vite |
| UI | React + TypeScript + Tailwind CSS |
| 路由 | React Router（HashRouter） |
| 状态 | Zustand + persist（localStorage） |
| 检索 | MiniSearch（客户端索引） |
| 复习 | ts-fsrs |
| 离线 | vite-plugin-pwa（Workbox） |
| 数据处理 | Python（SudachiPy、LLM 调用） |

## 运行时数据流

```text
OpenJLPT JSON + data/zh overlay
        │
        │ scripts/build_data.py
        ▼
public/app-data/{vocab,kanji,grammar,reading,quiz}.{n5,n4,n3}.json
        │
        │ fetch（按级别懒加载，内存缓存）
        ▼
React 页面
  ├─ 今日（到期复习 + 进度）
  ├─ 语法（列表 + 详情）
  ├─ 练习（测验 / 写作 / 阅读）
  ├─ 词库（MiniSearch 检索 + 浏览）
  └─ 我的（Zustand + ts-fsrs）
```

`public/app-data/` 是构建产物，不提交到 git。首次运行或修改数据后执行 `npm run data`。

## 路由

| 路径 | 页面 |
|---|---|
| `/` | 今日（到期复习、进度、继续写作、去练习） |
| `/grammar` | 语法列表 |
| `/grammar/:id` | 语法详情（例句、讲解、AI 详解、接续；桌面端与列表组成主从双栏） |
| `/practice` | 练习中心 |
| `/practice/quiz` | 语法测验（可带 `?level=N5`） |
| `/practice/writing` | 写作练习（范围抽题 + 自评） |
| `/practice/reading` | 例句阅读（可带 `?level=N5`） |
| `/library` | 词库：检索与浏览（可带 `?q=`） |
| `/library/vocab/:id` | 词汇详情 |
| `/library/kanji/:char` | 汉字详情 |
| `/me` | 收藏、设置、进度备份与许可 |

旧路径 `/writing`、`/reading`、`/browse`、`/browse/vocab/:id`、`/browse/kanji/:char` 会带查询参数重定向到新路径，避免已收藏的链接失效。

使用 HashRouter 是为了让纯静态托管（GitHub Pages、Cloudflare Pages 等）不需要额外配置 SPA 回退。

## 设计系统与主题

完整规范见 [UI 与视觉规范](ui-and-visual.md)，这里是架构层面的要点：

- **语义 token**：`src/index.css` 用 `:root` / `.dark` 定义两套语义变量（`--canvas`、`--surface`、`--fg`、`--border`、`--accent` 等），再通过 `@theme inline` 映射为 Tailwind 工具类。页面只写语义 token，不直接写色值。
- **深色模式**：`@custom-variant dark (&:where(.dark, .dark *));` 让 `dark:` 变体由 `<html class="dark">` 驱动；深色用暖黑底并把强调色文字提亮到 6:1 对比度。
- **主题与字号**：`settings.theme`（浅色 / 深色 / 跟随系统）与 `settings.fontSize`（四档，改根字号）保存在 store；`index.html` 内联脚本在首屏前应用，避免闪烁，`src/lib/theme.ts` 负责运行时同步（含跟随系统主题实时切换）与 `meta theme-color` 更新。
- **UI 原语**：`src/components/ui/` 提供 Button、Chip/Segmented、Section/PageHeader/BackLink、ListRow、Toggle、RatingButtons、ProgressBar、ConfirmDialog、SearchField、States、LevelBadge；页面用分隔线和留白组织信息，不再堆叠圆角卡片。
- **布局常量**：`src/lib/ui.ts` 提供 `PAGE`、`READING_COLUMN`、`STICKY_SIDE` 与 `cx()`。

## 数据加载

`src/data/loader.ts` 按级别请求 JSON，并用 `Map<string, Promise>` 做内存缓存：

- 页面进入时只加载需要的级别。
- 阅读页会额外加载全部词汇，用于点击查词时按 ID 关联释义。
- 请求失败时抛出错误，页面显示重试按钮。

## 检索

`src/lib/search.ts` 使用 MiniSearch，在浏览器里构建索引：

- 文档来自词汇、汉字、语法。
- 中文/日文按单字 + 双字切分，英文按单词切分。
- 标题和读音权重更高，支持前缀和轻量模糊匹配。

数据量在 N5–N3 约 3,900 条，客户端构建索引的开销很小。后续扩到 N2/N1 时如果索引变大，可以考虑构建期生成索引或放入 Web Worker。

## 阅读与查词

`scripts/build_data.py` 在构建期用 SudachiPy 对例句分词，输出：

```json
{
  "s": "会わ",
  "r": "あわ",
  "d": "会う",
  "p": "动词",
  "v": "ada066edfd",
  "lv": "N5"
}
```

- `s`：表层形式
- `r`：读音（片假名转平假名）
- `d`：辞书形
- `p`：中文词性
- `v`：匹配到的 JLPT 词汇 ID
- `lv`：词汇级别

助词、助动词、符号、前后缀不会关联词汇，避免「に」「た」这类误匹配。

振假名使用 OpenJLPT 的 `{漢字|かんじ}` 标记，由 `src/lib/furigana.tsx` 解析为 `<ruby>`。

## 进度与复习

`src/store/progress.ts`：

- Zustand 持久化到 localStorage，键名 `jlpt-helper-progress`，`version: 2`。
- 语法进度记录 `status`（new / learning / known）、FSRS `card` 和最后复习时间。
- 练习答错使用 `Rating.Again`，答对使用 `Rating.Good`；同一语法点在一组练习中只更新一次。
- 写作练习的草稿（`writingDraft`）和历史（`writingHistory`）也在同一个 store 中持久化，导出/导入进度时会一起包含。
- `settings` 保存主题、字号、振假名和中文开关；`migrate` 会把 v1 数据补齐为默认设置，`sanitizeSettings()` 在迁移、导入、重置和读取处兜底。
- persist 会把 `Date` 序列化成字符串，复习前通过 `reviveCard()` 恢复。
- 支持导出/导入 JSON，应对 iOS 站点数据被清理的情况。

## PWA 与离线

`vite.config.ts`：

- 应用壳（JS/CSS/HTML/图标）预缓存。
- `/app-data/*.json` 使用 `StaleWhileRevalidate` 运行时缓存。
- 安装图标：192/512 PNG + SVG。

注意：

- iOS 需要用 Safari「添加到主屏幕」，且系统可能在长期不用时清理站点数据。
- 静态文件必须通过 HTTPS 或 localhost 访问，Service Worker 才能生效。

## 关键取舍

### PWA 而不是原生 App

- 优点：无需上架、迭代快、Web 原生支持 `<ruby>`、一套代码跨平台。
- 代价：iOS 安装和存储限制；没有原生推送/后台能力。
- 如果后续需要上架、稳定本地存储或原生能力，可以迁移到 Expo/React Native；数据层可以复用同一套 JSON/SQLite。

### 构建期中文化，而不是运行时翻译

- 优点：离线可用、结果稳定、可人工校对、无运行时 API 成本。
- 代价：新增或更新内容时需要重新跑脚本。
- overlay 按稳定 ID / 原句存储，避免上游更新覆盖译文。

### 语法优先，而不是单词背诵

- 语法点数量少、结构完整，适合做讲解和练习。
- 词汇数据主要用于阅读查词、汉字词例和检索，不做单词 SRS。

## 目录结构

```text
src/
├─ components/
│  ├─ AppShell.tsx        顶栏、侧栏、底栏、全局搜索、阅读设置
│  ├─ settings/           阅读设置面板
│  └─ ui/                 共享 UI 原语与状态组件
├─ data/loader.ts   数据请求与缓存
├─ lib/             振假名、词性、搜索、写作抽题、主题、布局常量
├─ pages/           今日、语法、练习、写作、阅读、词库、我的
├─ store/progress.ts进度与 FSRS
├─ index.css        语义 token、深色模式、字号档位
├─ App.tsx          路由
└─ main.tsx         入口

scripts/
├─ build_data.py    合并 overlay、接续本地化、分词
├─ build_quizzes.py 合并 LLM/规则题目
├─ localize.py      LLM 中文化
├─ generate_quizzes.py LLM 填空题与变体题
├─ variants.py      并列句型变体拆分与例句匹配
└─ llm.py           接口调用、重试、JSON 解析、进度与并发（两个 LLM 脚本共用）

data/
├─ upstream/json/   OpenJLPT 快照
└─ zh/              中文 overlay 与题库
```

## 已知限制

- N4 / N3 语法已中文化（含 AI 详解），词汇与汉字尚未中文化，页面会回退英文。
- 部分语法点不适合单空填空，只有释义题。
- 检索索引在客户端构建，扩到 N1 后可能需要优化。
- 没有听力、笔顺和云同步。
