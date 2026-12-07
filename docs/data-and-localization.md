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
├─ grammar.n5.json
├─ vocab.n5.json
├─ kanji.n5.json
└─ quizzes.n5.json   # LLM 填空题，见题库文档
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
  }
]
```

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
- 语法接续 `formation_zh` 默认由受控词元映射生成，例如：
  - `Verb-te` → `动词て形`
  - `i-Adj` → `い形容词`
  - `Noun` → `名词`
- 词性标签使用 `src/lib/pos.ts` 的中文映射。

## LLM 中文化

脚本：`scripts/localize.py`。使用 OpenAI 兼容接口，默认：

```dotenv
LLM_BASE_URL=https://api.deepseek.com/v1
LLM_MODEL=deepseek-flash
```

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
- 输出每批耗时、输入/输出/思考 token。
- 对连接中断自动重试。
- 校验返回 JSON，并只接受与源数据匹配的例句。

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

### 命令

N5：

```bash
.venv\Scripts\python.exe scripts/localize.py grammar --level n5 --limit 81 --batch 6 --effort high
.venv\Scripts\python.exe scripts/localize.py vocab --level n5 --limit 674 --batch 20 --effort low
.venv\Scripts\python.exe scripts/localize.py kanji --level n5 --limit 84 --batch 20 --effort low
npm run data
```

N4 / N3：

```bash
# N4
.venv\Scripts\python.exe scripts/localize.py grammar --level n4 --limit 98 --batch 6 --effort high
.venv\Scripts\python.exe scripts/localize.py vocab --level n4 --limit 630 --batch 20 --effort low
.venv\Scripts\python.exe scripts/localize.py kanji --level n4 --limit 169 --batch 20 --effort low

# N3
.venv\Scripts\python.exe scripts/localize.py grammar --level n3 --limit 101 --batch 6 --effort high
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
