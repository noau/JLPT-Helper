# 数据与中文化

## 上游数据

数据来自 [OpenJLPT](https://github.com/evanclan/OpenJLPT)，快照保存在 `data/upstream/json/`：

```text
data/upstream/json/
├─ vocab/n5..n1.json
├─ kanji/n5..n1.json
├─ grammar/n5..n1.json
├─ pos.json
└─ meta.json
```

当前导入 N5–N3：

| 项目 | N5 | N4 | N3 | 合计 |
|---|---:|---:|---:|---:|
| 词汇 | 674 | 630 | 1,659 | 2,963 |
| 汉字 | 84 | 169 | 387 | 640 |
| 语法 | 81 | 98 | 101 | 280 |

OpenJLPT 的特点：

- 每条词汇、语法、汉字都有稳定 ID（汉字用字符本身）。
- 词汇关联 JMdict；汉字来自 KANJIDIC2。
- 例句来自 Tatoeba，多数带振假名 `{漢字|かんじ}`。
- 上游每月重建；等级来自社区列表，是近似值，不是官方列表。

## 原始字段

### 词汇

```json
{
  "id": "86f67e2dc3",
  "word": "食べる",
  "reading": "たべる",
  "romaji": "taberu",
  "meanings": ["to eat"],
  "level": "N5",
  "pos": ["v1", "vt"],
  "jmdict_id": 1358280,
  "examples": [
    {
      "ja": "ちょうど食べたかったものでした。",
      "furigana": "ちょうど{食|た}べたかったものでした。",
      "en": "That hit the spot.",
      "tatoeba_id": 202896
    }
  ]
}
```

### 汉字

```json
{
  "character": "日",
  "level": "N5",
  "strokes": 4,
  "radical": "日",
  "onyomi": ["ニチ", "ジツ"],
  "kunyomi": ["ひ", "-び", "-か"],
  "meanings": ["day", "sun", "Japan", "counter for days"],
  "words": ["明日", "一日", "五日"]
}
```

### 语法

```json
{
  "id": "te-mo-ii",
  "pattern": "〜てもいい",
  "reading": "〜てもいい",
  "romaji": "te mo ii",
  "level": "N5",
  "meaning": "may; it's okay to",
  "formation": "Verb-te + もいい",
  "examples": [
    { "ja": "この辞書を使ってもいいですか。", "en": "May I use this dictionary?" }
  ],
  "tags": ["permission"],
  "notes": "Add ですか to ask for permission."
}
```

## 中文 overlay

中文不直接写进上游 JSON，而是放在 `data/zh/`，构建时合并：

```text
data/zh/
├─ grammar.{n5,n4,n3}.json
├─ vocab.n5.json
├─ kanji.n5.json
└─ quizzes.{n5,n4,n3}.json   # LLM 填空题，见题库文档
```

### 语法 overlay

```json
[
  {
    "id": "wa",
    "meaning_zh": "至于……；提示句子的主题",
    "notes_zh": "写作「は」，读作「wa」。它提出句子要谈论的对象，关键信息放在后面。",
    "examples": [
      { "ja": "私は学生です。", "zh": "我是学生。" }
    ]
  },
  {
    "id": "te-ageru",
    "meaning_zh": "为别人做某事（作为一种帮助）",
    "notes_zh": "表示说话人或己方为他人做事，受益者多用 に 标记……",
    "formation_zh": "动词て形＋あげる",
    "detail_zh": {
      "usage": "用于说话人主动为他人做事……也常以“〜てあげようか”主动提议帮忙。",
      "nuance": "口语色彩强，带有“我帮了你”的施惠语气……",
      "contrast": "与 〜てくれる 方向相反；与 〜てもらう 视角不同。",
      "pitfall": "不要对自己受益的事用 あげる；也不要对上级说“〜てあげます”。"
    },
    "examples": [
      { "ja": "妹の宿題を手伝ってあげました。", "zh": "我帮妹妹做了作业。" }
    ]
  }
]
```

`detail_zh` 是给 N4/N3 这类复杂语法准备的 AI 详解，四个字段都可以为空：

| 字段 | 含义 |
|---|---|
| `usage` | 接续前提、在句中的位置、典型使用场景 |
| `nuance` | 语气、正式度、书面或口语、是否带主观色彩 |
| `contrast` | 与同级别易混语法的区别 |
| `pitfall` | 常见误用或记忆提示 |

### 词汇 overlay

```json
[
  {
    "id": "86f67e2dc3",
    "meanings_zh": ["吃"],
    "examples": [
      { "ja": "ちょうど食べたかったものでした。", "zh": "正好想吃这个。" }
    ]
  }
]
```

### 汉字 overlay

```json
[
  {
    "character": "日",
    "meanings_zh": ["日；太阳；日本；天（量词）"],
    "note_zh": "作为日语汉字，常表示日期、太阳或日本。"
  }
]
```

### 合并规则

- 语法/词汇按 `id` 匹配，汉字按 `character` 匹配。
- 例句按日文原句 `ja` 精确匹配；上游改句后译文不会误配，会回退英文。
- 缺失译文时，App 自动显示英文原文。
- 语法接续 `formation_zh` 优先取 overlay 中的值；缺失时由受控词元映射生成，例如：
  - `Verb-te` → `动词て形`
  - `i-Adj` → `い形容词`
  - `Noun` → `名词`
- `detail_zh` 原样透传到 `grammar.{level}.json`，语法详情页渲染为「详解」区块。
- 词性标签使用 `src/lib/pos.ts` 的中文映射。

## LLM 中文化

脚本：`scripts/localize.py`。使用 OpenAI 兼容接口，默认：

```dotenv
LLM_BASE_URL=https://api.deepseek.com/v1
LLM_MODEL=deepseek-flash
```

接口调用、JSON 解析、自动重试和进度输出集中在 `scripts/llm.py`，`localize.py` 与 `generate_quizzes.py` 共用。

### 思考档位

对同 2 条 N5 语法做过对比：

| 档位 | 耗时 | 总 tokens | 思考 tokens | 结论 |
|---|---:|---:|---:|---|
| `none` | 2.0s | 1,027 | 0 | 可用，讲解略薄 |
| `low` | 2.6s | 1,247 | 222 | 性价比高 |
| `high` | 3.3s | 1,297 | 273 | 讲解更完整，成本接近 low |

采用策略：

- **语法**：`--effort high`，数量少、质量敏感。
- **词汇/汉字/例句**：`--effort low`，批量任务足够。
- `none` 只在明确追求最低成本时使用。
- `max` 未使用，翻译任务收益有限。

脚本会：

- 跳过已有译文的条目（可重复运行，断点续跑）。
- 每批完成后立即落盘，中断后重跑只补缺口。
- 输出每批耗时、输入/输出/思考 token。
- 对连接中断自动重试（最多 3 次，指数退避）。
- 校验返回 JSON，并只接受与源数据匹配的例句。
- 已有中文默认不覆盖，只有 `--force` 才重写。

### AI 详解（`--detail`）

N4 起语法明显变复杂，上游 `notes` 只有一两句英文，翻译后仍然偏简略。`--detail` 会在同一次请求里额外生成：

- `formation_zh`：把接续完整译成中文，包括括号里的说明（上游有 `Question word`、`Group 1: final u → e` 这类英文注释，词元映射覆盖不到）。
- `detail_zh`：用法、语气、易混对比、常见错误四段说明。

带 `--detail` 时每批默认 4 条（输出更长），未带时仍为 6 条。N5 的 overlay 没有 `detail_zh`，需要时用 `--detail` 重跑即可补齐。

### 进度与并发

进度每批一行并立即 flush，重定向到文件也能实时查看：

```text
grammar N4 · 待处理 95 条 · 已完成跳过 3 条 · 每批 4 · 共 24 批 · effort=high · 含 detail_zh
[  1/24]   4%  第 1-4 条  接受 4/4  本批 14.5s  累计 4/95 条  已用 15s  预计剩余 5m35s  token 4,770
完成：写入 95/95 条 · 耗时 6m44s · token 累计 104,391（输入 33,989 / 输出 70,402 / 思考 35,528）
```

`--workers N` 让 N 个批次并发请求（默认 1，即串行）：

- 批次序号按提交顺序分配，并发时会额外打印「开始」行，方便定位卡住的批次。
- 合并与写盘在锁内完成，每批完成即落盘，失败批次会跳过并在结束时列出范围，重跑即可补齐。
- overlay 按上游顺序写出，填空题每批用独立随机源，结果不随并发数变化。
- 重试日志会带上批次标签，例如 `[第 49-51 个语法点] 第 1/3 次失败：…`。

### N5 结果

| 内容 | 覆盖 |
|---|---:|
| 词汇释义 | 674 / 674 |
| 词汇例句 | 1,320 / 1,320 |
| 汉字义项 | 84 / 84 |
| 语法释义 | 81 / 81 |
| 语法讲解 | 81 / 81 |
| 语法例句 | 242 / 242 |
| 阅读条目（含中文） | 1,497 / 1,497 |

N5 中文化约消耗 **25.9 万 tokens**（含推理 token）：

- 语法 high：约 3.8 万
- 词汇 low：约 20.3 万
- 汉字 low：约 1.7 万

### N4 / N3 结果

语法已全量完成（`--detail --effort high`）：

| 内容 | N4 | N3 |
|---|---:|---:|
| 语法释义 | 98 / 98 | 101 / 101 |
| 语法讲解 | 98 / 98 | 101 / 101 |
| 语法接续 `formation_zh` | 98 / 98 | 101 / 101 |
| 语法详解 `detail_zh` | 98 / 98 | 101 / 101 |
| 语法例句 | 292 / 292 | 303 / 303 |

`detail_zh` 四个字段在两个级别都齐全。消耗：

| 级别 | 耗时 | tokens | 说明 |
|---|---:|---:|---|
| N4 | 6m44s | 10.4 万 | 串行 |
| N3 | 1m51s | 12.2 万 | `--workers 4` |

N4 / N3 的词汇、汉字尚未中文化，页面仍回退英文。

### 命令

N5：

```bash
.venv\Scripts\python.exe scripts/localize.py grammar --level n5 --limit 81 --batch 6 --effort high
.venv\Scripts\python.exe scripts/localize.py vocab --level n5 --limit 674 --batch 20 --effort low
.venv\Scripts\python.exe scripts/localize.py kanji --level n5 --limit 84 --batch 20 --effort low
npm run data
```

N4 / N3（语法带 `--detail`，并可用 `--workers` 并发）：

```bash
# N4
.venv\Scripts\python.exe scripts/localize.py grammar --level n4 --detail --limit 98 --effort high --workers 4
.venv\Scripts\python.exe scripts/localize.py vocab --level n4 --limit 630 --batch 20 --effort low
.venv\Scripts\python.exe scripts/localize.py kanji --level n4 --limit 169 --batch 20 --effort low

# N3
.venv\Scripts\python.exe scripts/localize.py grammar --level n3 --detail --limit 101 --effort high --workers 4
.venv\Scripts\python.exe scripts/localize.py vocab --level n3 --limit 1659 --batch 20 --effort low
.venv\Scripts\python.exe scripts/localize.py kanji --level n3 --limit 387 --batch 20 --effort low

npm run data
```

## 更新上游数据

1. 用新的 OpenJLPT 快照替换 `data/upstream/json/`。
2. 运行 `npm run data`，观察是否有加载或合并错误。
3. 检查 `public/app-data/manifest.json` 的中文覆盖率。
4. 如果上游改动例句原文，旧译文会回退英文；重新运行 `localize.py` 补齐。
5. 稳定 ID 不变，学习进度不会因为数据更新丢失。

## 许可

- OpenJLPT 数据：CC BY-SA 4.0。
- JMdict / KANJIDIC2：© EDRDG。
- Jonathan Waller 等级列表。
- Tatoeba：CC BY 2.0 FR。
- 中文 overlay 属于衍生数据，同样以 CC BY-SA 4.0 共享。

完整署名见 `data/upstream/NOTICE.md`。
