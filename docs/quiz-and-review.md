# 题库与复习

## 当前题库

| 级别 | 释义题 | 填空题 | 变体题 | 合计 | 练习覆盖语法点 |
|---|---:|---:|---:|---:|---:|
| N5 | 81 | 59（LLM） | 12（规则 11 + LLM 1） | 152 | 66 / 81 |
| N4 | 98 | 72（LLM 69 + 规则 3） | 19（规则 17 + LLM 2） | 189 | 82 / 98 |
| N3 | 101 | 74（LLM） | 17（规则） | 192 | 82 / 101 |

练习页每次从对应级别题库随机抽 10 题。所有语法点都有释义题；适合单空填空的语法点（N5 59、N4 69、N3 74）都有 LLM 填空题；并列句型里答案唯一的（N5 7、N4 11、N3 8）有变体填空题。

## 两种题型

### 1. 看释义选语法（meaning）

生成方式：`scripts/build_quizzes.py`

- 每个语法点 1 题。
- 题干：中文释义（缺失时英文）。
- 选项：正确句型 + 同级别随机 3 个句型。
- 答案：正确句型。
- 附带语法讲解、接续和第一条例句。

### 2. 句型填空（blank）

#### LLM 生成

脚本：`scripts/generate_quizzes.py`
中间数据：`data/zh/quizzes.{n5,n4,n3}.json`

流程：

1. 读取已中文化的 `public/app-data/grammar.{level}.json`（先跑 `localize.py` 再 `npm run data`）。
2. 为每个语法点提供：句型、中文释义、接续、例句、同级别干扰项候选。
3. LLM 输出：
   ```json
   {
     "grammar_id": "ni-time",
     "prompt": "毎朝7時____起きます。",
     "full_sentence": "毎朝7時に起きます。",
     "sentence_zh": "每天早上七点起床。",
     "answer": "〜に（time）",
     "options": ["〜に（time）", "〜で（place of action）", "〜ごろ", "〜か（or）"]
   }
   ```
4. `build_quizzes.py` 再次校验并合并进 `public/app-data/quiz.{level}.json`。

脚本共用 `scripts/llm.py` 的调用、重试与进度输出，支持 `--workers N` 并发；每批完成即落盘，失败批次可重跑补齐。

#### 单空题适用条件

`is_single_blank_pattern()` 只接受：

- 句型中恰好一个 `〜`
- 不包含 `/` 或 `／`（多形式并列）
- `〜` 前面没有固定文字（排除 `もう〜た`、`あまり〜ない` 这类前后两段式）

N5 有 22 个语法点不满足条件，因此没有单空填空题：

- 双句型：`〜の方が〜より`、`〜と〜とどちらが`、`〜たり〜たりする`
- 多形式并列：`〜ではありません / 〜じゃない`、`〜が好き / 〜が嫌い`
- 指示词系列：`これ / それ / あれ / どれ`、`この / その / あの / どの`
- 副词 + 否定/时态：`まだ〜ていない`、`もう〜た`、`あまり〜ない`、`全然〜ない`

N4 有 29 个、N3 有 27 个不满足条件，多为并列形式（`あげる / くれる / もらう`、`〜によって / 〜による`）和前后两段式（`〜ば〜ほど`、`まるで〜ようだ`）。其中并列形式改由变体填空题覆盖。

这些语法点仍有释义题覆盖。要支持它们，需要新增“多空题”或“变体选择题”题型。

#### 校验规则

`build_quizzes.py` 合并时会检查：

- `prompt` 恰好一个 `____`
- `answer` 与语法点 `pattern` 完全一致
- 选项 4 个、去重、包含正确答案
- 选项不能是双句型或带前缀的复合句型
- `prompt` 的空白前后不能残留目标语法
- `full_sentence` 必须以 `prompt` 的空白前文开头、后文结尾
- 不合格的 LLM 题会被丢弃，回退到规则题

#### 规则回退

如果某个语法点没有合格的 LLM 题：

- 从例句中找句型核心（去掉 `〜` 和括号）。
- 核心原样出现在例句中时，替换为 `____`。
- 从同级别语法点中选 3 个干扰项。
- 每个语法点最多 2 题。

规则回退不处理变形、省略或换说法，所以覆盖率较低，但不会产生低置信度题目。

### 3. 变体填空（variant）

针对并列句型（pattern 含 `/`）：挖掉例句里实际出现的那个形式，选项就是该语法点自己的并列形式。

```text
私は弟に古いゲームを____。   选项：あげる / くれる / もらう
この橋は、有名な建築家____設計された。   选项：によって / による
```

共用逻辑在 `scripts/variants.py`：

- `variants_of()`：去掉 `〜` 和括号注释后按 `/` 拆分，得到可填形式（`〜によって / 〜による` → `によって`、`による`）。
- `find_variant()`：用 SudachiPy 在例句里定位变体，优先表层匹配，其次辞书形匹配（`あげた` → `あげる`），取最短区间并向右吞并紧跟的助动词（`あげ + た` → `あげた`）。被更长变体覆盖的匹配会被丢弃（出现 `間に` 时不再算 `間`），只有恰好一个变体出现才出题。

生成顺序：

1. **规则**：`build_quizzes.py` 直接从例句挖空，每个变体最多 1 题。
2. **LLM 补缺口**：`generate_quizzes.py --variant` 只处理规则匹配不出的并列句型，要求句子让其余变体填进去语法错误或明显不自然；无法构造唯一答案时返回 `skip`。
3. **校验**：无论规则还是 LLM，都要求 `find_variant()` 在完整句里恰好命中答案变体，且空位区间与 `prompt` 完全一致；选项固定为该语法点的全部变体。

不出变体题的情况：

- **答案不唯一**：`AMBIGUOUS_VARIANTS` 列出语体差异（`〜じゃない / 〜ではありません`）、近义（`〜けど / 〜けれども`）、可互换（`〜くらい / 〜ぐらい`）和依赖远近语境的指示词（`これ / それ / あれ / どれ`）。这些变体填进去都成立，出了就是错题。
- **变体过短**：任一变体只有 1 个字（`〜の / 〜こと`、`〜間 / 〜間に`、`〜えて / 〜ろ`、`〜くて / 〜で`）。

目前仍有 50 个语法点只有释义题（N5 15、N4 16、N3 19）：答案不唯一的并列句型 24 个、变体过短 4 个、多个 `〜` 12 个、前缀型 8 个、无 `〜` 2 个（`尊敬語` / `謙譲語`）。

## 题目 JSON

`public/app-data/quiz.n5.json`：

```json
{
  "id": "g:ni-time:blank:llm:0",
  "grammar_id": "ni-time",
  "level": "N5",
  "type": "blank",
  "source": "llm",
  "prompt": "毎朝7時____起きます。",
  "options": ["〜に（time）", "〜で（place of action）", "〜ごろ", "〜か（or）"],
  "answer": "〜に（time）",
  "explanation": {
    "pattern": "〜に（time）",
    "meaning": "at; on; in (a specific point in time)",
    "meaning_zh": "在……（具体的时间点）",
    "notes": "Used with clock times...",
    "notes_zh": "用于钟点、日期、星期和月份...",
    "formation_zh": "名词 ＋ に"
  },
  "example": "毎朝7時に起きます。",
  "example_zh": "每天早上七点起床。"
}
```

字段说明：

- `source`：`llm` 或 `rule`，用于排查质量。
- `prompt`：页面会按 `____` 拆分并渲染空白下划线。
- `example`：完整句子，答题后展示。
- `example_zh`：完整句子的中文翻译。

## FSRS 复习

实现：`src/store/progress.ts` + `src/pages/GrammarPractice.tsx`（路由 `/practice/quiz`）

规则：

- 练习答错 → `Rating.Again`
  - 状态标记为 `learning`
  - 复习卡安排近期再次出现
- 练习答对 → `Rating.Good`
  - 更新复习卡
  - 第一次答对仍是 `learning`；累计两次正确后变 `known`
- 同一语法点在一组 10 题中只更新一次，避免重复刷进度
- 语法详情页也可以手动选择：忘记 / 模糊 / 记住 / 简单
- 测验支持键盘操作：数字键 1–4 选择选项，Enter / 空格进入下一题

存储：

- Zustand persist，localStorage 键名 `jlpt-helper-progress`，当前 `version: 2`
- 保存 `status`、FSRS `card`、`lastReviewed`
- persist 会把日期序列化为字符串，复习前用 `reviveCard()` 恢复
- 「今日」页展示到期队列并可直接评分；「我的」页可以导出/导入进度 JSON

## 写作练习与自评

页面：`/practice/writing`，实现：`src/pages/Writing.tsx`、`src/lib/writing.ts`。

流程：

1. 选择训练范围：N5 / N4 / N3 可多选，至少一个。
2. 从范围内随机抽 1 个**内容词**（名词、动词、形容词、副词、表达等；排除助词、助动词、量词等）和 5 个互不重复的语法点。
3. 语法不要求和单词同级别，只要在所选范围内；每张语法卡显示自己的级别。
4. 单词可单独重抽；每条语法可单独重抽；也可全部重抽。已有正文时会先确认并清空。
5. 写作区建议 80–200 字；草稿 600ms 防抖保存到 localStorage。
6. 提交后逐条自评：
   - 正确使用 → `Rating.Good`
   - 使用有误 / 未使用 → `Rating.Again`
   - 不确定 → 不更新
7. 全部语法自评后才能保存；保存后写入历史（最多 100 条）。

历史记录保存：

- 日期、训练范围、单词、5 个语法、短文、自评结果
- 每一条使用快照，上游数据更新不会影响历史内容
- 导出/导入进度会包含写作草稿和历史

数据模型在 `src/types.ts`：

- `WritingWordPrompt` / `WritingGrammarPrompt`
- `WritingDraft`
- `WritingSession`
- `WritingAssessment`

## 扩展题库

### 重跑或补齐题目

```bash
.venv\Scripts\python.exe scripts/generate_quizzes.py --level n4 --limit 98 --batch 3 --effort low --workers 4
.venv\Scripts\python.exe scripts/generate_quizzes.py --level n3 --limit 101 --batch 3 --effort low --workers 4
# 变体填空题：只补规则覆盖不到的并列句型
.venv\Scripts\python.exe scripts/generate_quizzes.py --level n4 --variant --effort high
npm run data
```

脚本会跳过已有题目的语法点，可重复运行补齐缺口；结束时打印覆盖统计。N4 / N3 已按此跑完（各 69 / 74 个语法点）。

### 新增题型

建议的数据模型：

- `type: "multi-blank"`：`prompt` 含多个 `____`，`answer` 为数组，页面逐个选择。
- `type: "variant"`：选项是同一语法点的不同变体（例如 `これ / それ / あれ / どれ`），`grammar_id` 仍指向语法点。
- `type: "conjugation"`：问接续或活用形式，选项为活用后的形式。

新增题型需要同步更新：

- `scripts/build_quizzes.py` 的生成/合并逻辑
- `src/types.ts` 的 `QuizItem`
- `src/pages/GrammarPractice.tsx` 的渲染与判分

### 干扰项优化

当前干扰项来自同级别单空语法点，已经过滤多句型，但仍可能偏简单。后续可以：

- 按 `tags` 相似度选择干扰项，例如 `particle` 对 `particle`。
- 按句型长度/活用类型匹配。
- 用 LLM 生成“看似合理但语境错误”的干扰项，并做人工抽查。
