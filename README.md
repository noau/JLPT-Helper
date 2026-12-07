# JLPT Helper

基于 [OpenJLPT](https://github.com/evanclan/OpenJLPT) 数据集的中文 JLPT 备考 PWA。目标是做语法、汉字、例句阅读和检索，而不是单词背诵。

当前状态：**N5 全量、N4/N3 语法已中文化并可直接使用；N4/N3 词汇与汉字待补。** 应用支持离线访问、振假名、点击查词、语法练习、写作自评和 FSRS 复习。

## 功能

- **今日**：到期复习队列（可直接评分）、学习进度、继续上次写作草稿和练习入口。
- **语法**：N5–N3 共 280 个语法点，支持级别/学习状态筛选、中文讲解、AI 详解、例句和收藏；桌面端为列表 + 详情主从布局。
- **练习**：练习中心汇总三种方式——语法测验（N5 152 题、N4 189 题、N3 192 题，含释义题、句型填空题和变体填空题）、写作、阅读；答题与自评都会更新 FSRS 复习进度。
- **写作**：选择训练范围（N5/N4/N3 可多选），随机抽 1 个单词和 5 个语法，写 80–200 字短文；提交后逐条自评，结果保存历史并更新 FSRS。
- **阅读**：6,400+ 条例句，支持振假名、中文/英文对照、点击查词和词汇详情跳转，支持键盘翻句。
- **词库**：词汇 2,963、汉字 640、语法 280；支持中文、日文、英文和罗马字搜索，顶栏提供全局搜索入口。
- **我的**：收藏、阅读设置（浅色/深色/跟随系统、字号四档、振假名与中文开关）、进度导出/导入、中文覆盖率。
- **PWA**：可安装到主屏幕；首次访问后离线可用；进度保存在本机浏览器。

## 当前数据状态

| 项目 | N5 | N4 | N3 |
|---|---:|---:|---:|
| 词汇 | 674 | 630 | 1,659 |
| 汉字 | 84 | 169 | 387 |
| 语法 | 81 | 98 | 101 |
| 中文覆盖 | 100% | 语法 100%（词汇/汉字待补） | 语法 100%（词汇/汉字待补） |
| 练习题 | 152（释义 81 + 填空 59 + 变体 12） | 189（释义 98 + 填空 72 + 变体 19） | 192（释义 101 + 填空 74 + 变体 17） |

N5 中文覆盖：

- 词汇释义 674/674，例句 1,320/1,320
- 汉字义项 84/84
- 语法释义/讲解 81/81，语法例句 242/242

N4 / N3 语法中文覆盖：释义、讲解、接续、AI 详解全部 100%，例句 292/292 与 303/303。

上游快照还保留了 N2/N1 的原始 JSON，当前构建只处理 N5–N3；后续扩级别时调整 `--levels` 即可。

## 技术栈

- Vite + React + TypeScript
- Tailwind CSS
- React Router（HashRouter）
- Zustand（进度持久化）
- MiniSearch（客户端检索）
- ts-fsrs（间隔复习）
- vite-plugin-pwa（离线缓存）
- Python 构建管线（SudachiPy 分词、LLM 中文化、题库生成）

## 快速开始

环境要求：Node.js 20+、Python 3.11+。

```bash
npm install

# Windows
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r scripts/requirements.txt

# 生成 public/app-data（首次运行和修改数据后都需要）
npm run data

npm run dev
```

macOS / Linux 把 `npm run data` 换成：

```bash
.venv/bin/python scripts/build_data.py && .venv/bin/python scripts/build_quizzes.py
```

`public/app-data/` 是生成产物，已在 `.gitignore` 中忽略。新克隆仓库后必须先运行一次数据构建，否则页面会显示数据加载失败。

构建与预览：

```bash
npm run build
npm run preview
```

## 数据与中文化

数据流：

```text
OpenJLPT JSON
    + data/zh/*.json（中文 overlay）
        ↓ scripts/build_data.py
public/app-data/*.json
        ↓ fetch
React PWA / 浏览器缓存
```

目录约定：

- `data/upstream/json/`：OpenJLPT 快照（vocab / kanji / grammar / pos / meta）。
- `data/zh/`：中文 overlay，按稳定 ID、汉字或日文原句存储。
- `public/app-data/`：构建产物，不提交。

中文化使用 OpenAI 兼容接口，默认模型 `deepseek-flash`。复制 `.env.example` 为 `.env` 并填写：

```dotenv
LLM_API_KEY=...
LLM_BASE_URL=https://api.deepseek.com/v1
LLM_MODEL=deepseek-flash
```

生成 N5 中文（脚本会跳过已完成条目）：

```bash
.venv\Scripts\python.exe scripts/localize.py grammar --level n5 --limit 81 --batch 6 --effort high
.venv\Scripts\python.exe scripts/localize.py vocab --level n5 --limit 674 --batch 20 --effort low
.venv\Scripts\python.exe scripts/localize.py kanji --level n5 --limit 84 --batch 20 --effort low
npm run data
```

N4/N3 语法加 `--detail` 生成接续中文与 AI 详解（用法、语气、易混对比、常见错误），`--workers` 控制并发批次数：

```bash
.venv\Scripts\python.exe scripts/localize.py grammar --level n4 --detail --limit 98 --effort high --workers 4
npm run data
```

生成 N5 填空题：

```bash
.venv\Scripts\python.exe scripts/generate_quizzes.py --level n5 --limit 81 --batch 3 --effort high
npm run data
```

两个 LLM 脚本都会实时打印批次进度（完成度、接受数、耗时、预计剩余、token 累计），每批落盘、可断点续跑，结束时给出总耗时统计。

详细说明见 [数据与中文化](docs/data-and-localization.md) 和 [题库与复习](docs/quiz-and-review.md)。

## 常用命令

| 命令 | 作用 |
|---|---|
| `npm run dev` | 启动开发服务器 |
| `npm run build` | 类型检查 + 生产构建 |
| `npm run preview` | 预览生产构建 |
| `npm run data` | 合并中文 overlay、分词、生成练习题 |
| `localize.py` | 调用 LLM 补充中文 |
| `generate_quizzes.py` | 调用 LLM 生成语法填空题 |

## 目录结构

```text
.
├─ src/
│  ├─ components/        # AppShell、阅读设置、ui/ 共享原语
│  ├─ data/loader.ts     # 运行时数据加载
│  ├─ lib/               # 振假名、词性、搜索、写作抽题、主题
│  ├─ pages/             # 今日、语法、练习、写作、阅读、词库、我的
│  ├─ store/progress.ts  # Zustand + ts-fsrs 进度与设置
│  ├─ index.css          # 语义 token 与深色模式
│  ├─ App.tsx
│  └─ main.tsx
├─ scripts/
│  ├─ build_data.py      # 合并 overlay + 分词
│  ├─ build_quizzes.py   # 合并题目 + 规则回退
│  ├─ localize.py        # LLM 中文化
│  ├─ generate_quizzes.py# LLM 填空题与变体题生成
│  ├─ variants.py        # 并列句型变体拆分与例句匹配
│  └─ llm.py             # 接口调用、重试、进度与并发
├─ data/
│  ├─ upstream/json/     # OpenJLPT 快照
│  └─ zh/                # 中文 overlay 与题库
├─ public/               # 图标；app-data 为生成产物
└─ docs/                 # 架构、数据、题库、路线图
```

## 文档

- [架构说明](docs/architecture.md)
- [UI 与视觉规范](docs/ui-and-visual.md)
- [数据与中文化](docs/data-and-localization.md)
- [题库与复习](docs/quiz-and-review.md)
- [路线图](docs/roadmap.md)

## 数据来源与许可

- 数据集：[OpenJLPT](https://github.com/evanclan/OpenJLPT)，CC BY-SA 4.0。
- 词典：JMdict / KANJIDIC2，© EDRDG。
- 等级列表：Jonathan Waller。
- 例句：Tatoeba，CC BY 2.0 FR。
- 中文 overlay 与本项目生成内容同样以 CC BY-SA 4.0 共享。

完整上游署名见 [data/upstream/NOTICE.md](data/upstream/NOTICE.md)。

## 已知限制

- N4/N3 词汇与汉字尚无中文 overlay，页面会回退显示英文。
- N5 有 22 个语法点不适合单空填空（双句型、并列形式、指示词系列、副词+否定等），其中并列形式改由变体填空题覆盖；仍有 50 个语法点（N5 15、N4 16、N3 19）只有释义题。
- 练习题干扰项来自同级别语法点，仍有优化空间。
- 暂无听力、笔顺动画和云同步；汉字笔顺后续可接 KanjiVG。
- 进度只保存在本机浏览器，iOS 长期不用可能清理站点数据，建议定期导出。
