#!/usr/bin/env python3
"""Local HTTP server with JSON + Markdown dual persistence for Fangtang Evolution Notes."""

from __future__ import annotations

import argparse
import datetime
import json
import os
import threading
import urllib.parse
import uuid
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
JSON_PATH = DATA_DIR / "notes.json"
MD_PATH = DATA_DIR / "理念演化录.md"

DATA_LOCK = threading.Lock()

VALID_TYPES = {
    "insight": "新体悟",
    "experiment": "真实实验",
    "upgrade": "理念升级",
}

VALID_CHAPTERS = {
    "": "不限章节",
    "creed": "一、核心信仰",
    "layers": "二、六个层次",
    "theses": "三、核心观点",
    "brand": "四、个人品牌",
    "slogans": "五、品牌口号",
    "boundary": "六、创作边界",
    "manifesto": "浓缩自白",
}

SEED_NOTES: list[dict[str, Any]] = [
    {
        "id": "note-20261224-seed",
        "content": "V1.0 创作宪章正式确立。从今天起，所有在真实创作中对「简单」更深入的体悟、实验与修正都记录在这里，作为未来演化升级的活水。",
        "type": "upgrade",
        "chapter": "creed",
        "isMilestone": True,
        "date": "2026.12.24",
        "createdAt": "2026-12-24T00:00:00+08:00",
        "updatedAt": "2026-12-24T00:00:00+08:00",
    }
]


def _now_local() -> datetime.datetime:
    return datetime.datetime.now().astimezone()


def _atomic_write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_name(f".{path.name}.{uuid.uuid4().hex}.tmp")
    try:
        tmp_path.write_text(text, encoding="utf-8")
        os.replace(tmp_path, path)
    finally:
        if tmp_path.exists():
            try:
                tmp_path.unlink()
            except OSError:
                pass


def _normalize_note(raw: dict[str, Any]) -> dict[str, Any]:
    now = _now_local()
    note_type = str(raw.get("type", "insight"))
    if note_type not in VALID_TYPES:
        note_type = "insight"

    chapter = str(raw.get("chapter", ""))
    if chapter not in VALID_CHAPTERS:
        chapter = ""

    created_at = str(raw.get("createdAt") or now.isoformat(timespec="seconds"))
    updated_at = str(raw.get("updatedAt") or created_at)
    date_str = str(raw.get("date") or created_at[:10].replace("-", "."))

    return {
        "id": str(raw.get("id") or f"note-{now.strftime('%Y%m%d%H%M%S')}-{uuid.uuid4().hex[:6]}"),
        "content": str(raw.get("content", "")).strip(),
        "type": note_type,
        "chapter": chapter,
        "isMilestone": bool(raw.get("isMilestone", False)),
        "date": date_str,
        "createdAt": created_at,
        "updatedAt": updated_at,
    }


def render_markdown(notes: list[dict[str, Any]]) -> str:
    now_str = _now_local().strftime("%Y-%m-%d %H:%M:%S")
    sorted_asc = sorted(notes, key=lambda n: (n.get("createdAt", ""), n.get("id", "")))
    milestones = [n for n in sorted_asc if n.get("isMilestone")]

    lines: list[str] = [
        "# 方糖的理念演化录",
        "",
        "- 基准版本：方糖的核心创作哲学 V1.0",
        f"- 最后更新：{now_str}",
        f"- 累计记录：{len(sorted_asc)} 条（重要升级 {len(milestones)} 条）",
        "",
        "## 重要升级汇总（下一版宪章骨架）",
        "",
    ]

    if not milestones:
        lines.append("暂无标记为重要升级的记录。")
        lines.append("")
    else:
        for item in milestones:
            type_label = VALID_TYPES.get(item.get("type", "insight"), "新体悟")
            chapter_id = item.get("chapter", "")
            chapter_label = VALID_CHAPTERS.get(chapter_id, "不限章节")
            meta_parts = [f"**{item.get('date', '')}**", type_label]
            if chapter_id:
                meta_parts.append(f"关联章节：{chapter_label}")
            lines.append(f"- {' ｜ '.join(meta_parts)}")
            for para in item.get("content", "").splitlines():
                lines.append(f"  {para}" if para.strip() else "")
            lines.append("")

    lines.append("## 全部演化手记（按时间顺读）")
    lines.append("")

    if not sorted_asc:
        lines.append("暂无记录。")
        lines.append("")
    else:
        for item in sorted_asc:
            type_label = VALID_TYPES.get(item.get("type", "insight"), "新体悟")
            chapter_id = item.get("chapter", "")
            chapter_label = VALID_CHAPTERS.get(chapter_id, "不限章节")
            heading_parts = [item.get("date", ""), type_label]
            if chapter_id:
                heading_parts.append(f"关联章节：{chapter_label}")
            if item.get("isMilestone"):
                heading_parts.append("重要升级")
            lines.append(f"### {' ｜ '.join(heading_parts)}")
            lines.append("")
            lines.append(item.get("content", ""))
            lines.append("")

    return "\n".join(lines).rstrip() + "\n"


def _persist_locked(notes: list[dict[str, Any]]) -> None:
    json_payload = json.dumps(notes, ensure_ascii=False, indent=2) + "\n"
    _atomic_write_text(JSON_PATH, json_payload)
    _atomic_write_text(MD_PATH, render_markdown(notes))


def ensure_storage_initialized() -> list[dict[str, Any]]:
    with DATA_LOCK:
        if not JSON_PATH.exists():
            notes = [_normalize_note(item) for item in SEED_NOTES]
            _persist_locked(notes)
            return notes

        try:
            raw = json.loads(JSON_PATH.read_text(encoding="utf-8"))
            if not isinstance(raw, list):
                raw = []
        except (OSError, json.JSONDecodeError):
            raw = []

        notes = [_normalize_note(item) for item in raw if isinstance(item, dict) and str(item.get("content", "")).strip()]
        if not MD_PATH.exists():
            _atomic_write_text(MD_PATH, render_markdown(notes))
        return notes


def _load_locked() -> list[dict[str, Any]]:
    if not JSON_PATH.exists():
        notes = [_normalize_note(item) for item in SEED_NOTES]
        _persist_locked(notes)
        return notes

    raw = json.loads(JSON_PATH.read_text(encoding="utf-8"))
    if not isinstance(raw, list):
        return []
    return [_normalize_note(item) for item in raw if isinstance(item, dict)]


class EvolutionHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def log_message(self, format: str, *args: Any) -> None:
        return

    def _send_json(self, status: HTTPStatus, payload: dict[str, Any]) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> dict[str, Any] | None:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return None
        if length <= 0 or length > 1_000_000:
            return None
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return None
        return data if isinstance(data, dict) else None

    def _extract_note_id(self, path: str) -> str | None:
        prefix = "/api/notes/"
        if not path.startswith(prefix):
            return None
        rest = path[len(prefix):]
        if not rest or "/" in rest:
            return None
        return urllib.parse.unquote(rest)

    def do_GET(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path == "/api/notes":
            with DATA_LOCK:
                notes = _load_locked()
            self._send_json(HTTPStatus.OK, {"notes": notes})
            return

        if parsed.path == "/server.py" or parsed.path.startswith("/."):
            self.send_error(HTTPStatus.NOT_FOUND, "Not found")
            return

        super().do_GET()

    def do_POST(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path != "/api/notes":
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "Endpoint not found"})
            return

        payload = self._read_json_body()
        if payload is None:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid JSON body"})
            return

        content = str(payload.get("content", "")).strip()
        if not content:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "留言内容不能为空"})
            return

        note_type = str(payload.get("type", "insight"))
        if note_type not in VALID_TYPES:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "无效的演化类型"})
            return

        chapter = str(payload.get("chapter", ""))
        if chapter not in VALID_CHAPTERS:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "无效的关联章节"})
            return

        now = _now_local()
        new_note = {
            "id": f"note-{now.strftime('%Y%m%d%H%M%S')}-{uuid.uuid4().hex[:6]}",
            "content": content,
            "type": note_type,
            "chapter": chapter,
            "isMilestone": bool(payload.get("isMilestone", False)),
            "date": now.strftime("%Y.%m.%d"),
            "createdAt": now.isoformat(timespec="seconds"),
            "updatedAt": now.isoformat(timespec="seconds"),
        }

        with DATA_LOCK:
            notes = _load_locked()
            notes.insert(0, new_note)
            _persist_locked(notes)

        self._send_json(HTTPStatus.CREATED, {"note": new_note, "notes": notes})

    def do_PUT(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        note_id = self._extract_note_id(parsed.path)
        if not note_id:
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "Endpoint not found"})
            return

        payload = self._read_json_body()
        if payload is None:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid JSON body"})
            return

        with DATA_LOCK:
            notes = _load_locked()
            target = next((item for item in notes if item["id"] == note_id), None)
            if target is None:
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "未找到对应记录"})
                return

            if "content" in payload:
                content = str(payload["content"]).strip()
                if not content:
                    self._send_json(HTTPStatus.BAD_REQUEST, {"error": "留言内容不能为空"})
                    return
                target["content"] = content

            if "type" in payload:
                note_type = str(payload["type"])
                if note_type not in VALID_TYPES:
                    self._send_json(HTTPStatus.BAD_REQUEST, {"error": "无效的演化类型"})
                    return
                target["type"] = note_type

            if "chapter" in payload:
                chapter = str(payload["chapter"])
                if chapter not in VALID_CHAPTERS:
                    self._send_json(HTTPStatus.BAD_REQUEST, {"error": "无效的关联章节"})
                    return
                target["chapter"] = chapter

            if "isMilestone" in payload:
                target["isMilestone"] = bool(payload["isMilestone"])

            target["updatedAt"] = _now_local().isoformat(timespec="seconds")
            _persist_locked(notes)

        self._send_json(HTTPStatus.OK, {"note": target, "notes": notes})

    def do_DELETE(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        note_id = self._extract_note_id(parsed.path)
        if not note_id:
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "Endpoint not found"})
            return

        with DATA_LOCK:
            notes = _load_locked()
            remaining = [item for item in notes if item["id"] != note_id]
            if len(remaining) == len(notes):
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "未找到对应记录"})
                return
            _persist_locked(remaining)

        self._send_json(HTTPStatus.OK, {"deleted": note_id, "notes": remaining})


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True


def main() -> None:
    parser = argparse.ArgumentParser(description="方糖理念演化留言板本地服务")
    parser.add_argument("--host", default=os.environ.get("HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", "8791")))
    args = parser.parse_args()

    ensure_storage_initialized()
    server = ReusableThreadingHTTPServer((args.host, args.port), EvolutionHandler)
    print(f"Fangtang Evolution Server running at http://{args.host}:{args.port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
