#!/usr/bin/env python3
"""LLM 调用、JSON 解析与进度输出的公共工具。

localize.py 与 generate_quizzes.py 共用，避免重复实现。
所有输出都立即 flush，重定向到文件时也能实时看到进度。
"""

from __future__ import annotations

import http.client
import json
import os
import re
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import NamedTuple

ROOT = Path(__file__).resolve().parents[1]

RETRYABLE_ERRORS = (
    urllib.error.URLError,
    TimeoutError,
    ConnectionError,
    http.client.HTTPException,
    OSError,
    ValueError,
)


class LLMError(RuntimeError):
    """重试耗尽后抛出，消息为最后一次异常。"""


def log(message: str = "") -> None:
    print(message, flush=True)


def format_duration(seconds: float) -> str:
    seconds = int(round(seconds))
    if seconds < 60:
        return f"{seconds}s"
    if seconds < 3600:
        return f"{seconds // 60}m{seconds % 60:02d}s"
    return f"{seconds // 3600}h{(seconds % 3600) // 60:02d}m"


def load_env() -> None:
    env_path = ROOT / ".env"
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip())


def call_llm(system_prompt: str, user_prompt: str, effort: str) -> tuple[str, dict]:
    api_key = os.environ.get("LLM_API_KEY")
    if not api_key:
        raise SystemExit("缺少 LLM_API_KEY。请复制 .env.example 为 .env 并填写，或直接设置环境变量。")
    base_url = os.environ.get("LLM_BASE_URL", "https://api.deepseek.com/v1").rstrip("/")
    model = os.environ.get("LLM_MODEL", "deepseek-flash")
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    if effort == "none":
        payload["thinking"] = {"type": "disabled"}
    else:
        payload["thinking"] = {"type": "enabled"}
        payload["reasoning_effort"] = effort
    request = urllib.request.Request(
        f"{base_url}/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=600) as response:
        data = json.loads(response.read().decode("utf-8"))
    message = data["choices"][0]["message"]
    return message.get("content") or "", data.get("usage", {})


def parse_json_array(text: str) -> list[dict]:
    text = text.strip()
    text = re.sub(r"^```(?:json)?\s*", "", text)
    text = re.sub(r"\s*```$", "", text)
    start = text.find("[")
    end = text.rfind("]")
    if start >= 0 and end > start:
        text = text[start : end + 1]
    data = json.loads(text)
    if not isinstance(data, list):
        raise ValueError("模型没有返回 JSON 数组")
    return data


def call_json(
    system_prompt: str,
    user_prompt: str,
    effort: str,
    attempts: int = 3,
    label: str = "",
) -> tuple[list[dict], dict, float]:
    """调用接口并解析 JSON 数组，返回 (结果, usage, 本次耗时秒数)。

    网络抖动或返回非法 JSON 时自动重试；重试耗尽抛 LLMError。
    label 用于并发时区分是哪个批次在重试。
    """
    last_error: Exception | None = None
    prefix = f"    [{label}] " if label else "    "
    for attempt in range(1, attempts + 1):
        try:
            started_at = time.perf_counter()
            content, usage = call_llm(system_prompt, user_prompt, effort)
            elapsed = time.perf_counter() - started_at
            return parse_json_array(content), usage, elapsed
        except RETRYABLE_ERRORS as error:
            last_error = error
            if attempt == attempts:
                break
            wait = 2 ** (attempt - 1)
            log(f"{prefix}第 {attempt}/{attempts} 次失败：{error}；{wait}s 后重试")
            time.sleep(wait)
    raise LLMError(str(last_error))


class BatchHandle(NamedTuple):
    index: int
    first: int
    count: int


class Progress:
    """打印批次进度与结束统计，支持多线程并发。"""

    def __init__(
        self,
        label: str,
        total_items: int,
        batch_size: int,
        *,
        skipped: int = 0,
        skipped_label: str = "已完成跳过",
        unit: str = "条",
        workers: int = 1,
    ) -> None:
        self.label = label
        self.total_items = total_items
        self.batch_size = batch_size
        self.total_batches = -(-total_items // batch_size) if total_items else 0
        self.skipped = skipped
        self.skipped_label = skipped_label
        self.unit = unit
        self.workers = workers
        self.accepted = 0
        self.completed = 0
        self.failed: list[tuple[int, int]] = []
        self.tokens = {"prompt": 0, "completion": 0, "reasoning": 0, "total": 0}
        self.started_at = time.perf_counter()
        self._assigned = 0
        self._lock = threading.Lock()

    def header(self, extra: str = "") -> None:
        parts = [f"{self.label} · 待处理 {self.total_items} {self.unit}"]
        if self.skipped:
            parts.append(f"{self.skipped_label} {self.skipped} {self.unit}")
        parts.append(f"每批 {self.batch_size} · 共 {self.total_batches} 批")
        if self.workers > 1:
            parts.append(f"并发 {self.workers}")
        if extra:
            parts.append(extra)
        log(" · ".join(parts))

    def batch_start(self, first: int, count: int) -> BatchHandle:
        """分配批次序号；提交任务时调用，不打印。"""
        with self._lock:
            self._assigned += 1
            return BatchHandle(self._assigned, first, count)

    def batch_begin(self, handle: BatchHandle) -> None:
        """工作线程真正开始处理时调用；并发时才打印，便于观察卡在哪一批。"""
        if self.workers <= 1:
            return
        with self._lock:
            log(f"[{handle.index:>3}/{self.total_batches}] 开始  第 {self._range(handle)}")

    def batch_done(self, handle: BatchHandle, accepted: int, usage: dict, elapsed: float) -> None:
        with self._lock:
            self.accepted += accepted
            self.completed += 1
            self._accumulate(usage)
            log(
                f"[{handle.index:>3}/{self.total_batches}] {self._percent():>3}%  "
                f"第 {self._range(handle)}  接受 {accepted}/{handle.count}  "
                f"本批 {elapsed:.1f}s  累计 {self.accepted}/{self.total_items} {self.unit}  "
                f"已用 {format_duration(self._elapsed())}  预计剩余 {self._eta()}  "
                f"token {self.tokens['total']:,}"
            )

    def batch_failed(self, handle: BatchHandle, error: Exception) -> None:
        with self._lock:
            self.completed += 1
            self.failed.append((handle.first, handle.first + handle.count - 1))
            log(
                f"[{handle.index:>3}/{self.total_batches}] {self._percent():>3}%  "
                f"第 {self._range(handle)}  失败：{error}（本批跳过，可重跑）  "
                f"已用 {format_duration(self._elapsed())}  预计剩余 {self._eta()}"
            )

    def finish(self, output: Path | None = None) -> None:
        parts = [f"完成：写入 {self.accepted}/{self.total_items} {self.unit}"]
        if self.failed:
            ranges = "、".join(f"第 {first}-{last}" for first, last in sorted(self.failed))
            parts.append(f"失败 {len(self.failed)} 批（{ranges}，可重跑）")
        parts.append(f"耗时 {format_duration(self._elapsed())}")
        parts.append(
            f"token 累计 {self.tokens['total']:,}"
            f"（输入 {self.tokens['prompt']:,} / 输出 {self.tokens['completion']:,}"
            f" / 思考 {self.tokens['reasoning']:,}）"
        )
        log(" · ".join(parts))
        if output:
            log(f"输出：{output}")

    def _range(self, handle: BatchHandle) -> str:
        return f"{handle.first}-{handle.first + handle.count - 1} {self.unit}"

    def _accumulate(self, usage: dict) -> None:
        self.tokens["prompt"] += usage.get("prompt_tokens", 0) or 0
        self.tokens["completion"] += usage.get("completion_tokens", 0) or 0
        self.tokens["total"] += usage.get("total_tokens", 0) or 0
        details = usage.get("completion_tokens_details") or {}
        self.tokens["reasoning"] += details.get("reasoning_tokens", 0) or 0

    def _elapsed(self) -> float:
        return time.perf_counter() - self.started_at

    def _percent(self) -> int:
        if not self.total_batches:
            return 100
        return round(self.completed * 100 / self.total_batches)

    def _eta(self) -> str:
        remaining = self.total_batches - self.completed
        if remaining <= 0 or self.completed == 0:
            return "-"
        return format_duration(self._elapsed() / self.completed * remaining)
