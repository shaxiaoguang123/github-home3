import base64
import csv
import hashlib
import io
import json
import sqlite3
import zipfile

from fastapi import APIRouter, HTTPException, Response, UploadFile

from .db import ROOT, database, now

routes = APIRouter()
TABLES = [
    "config",
    "category",
    "content",
    "versions",
    "practice",
    "reviews",
    "cards",
    "plans",
    "tasks",
    "timers",
    "uploads",
    "jobs",
    "audit",
]


def make(c):
    payload = {}
    for table in TABLES:
        rows = [dict(r) for r in c.execute("select * from " + table)]
        if table == "uploads":
            for r in rows:
                r["data"] = base64.b64encode(r["data"]).decode()
        payload[table] = rows
    raw = json.dumps(payload, ensure_ascii=False).encode()
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("data.json", raw)
        z.writestr(
            "manifest.json",
            json.dumps({"version": 2, "files": {"data.json": hashlib.sha256(raw).hexdigest()}}),
        )
    return buf.getvalue()


@routes.get("/backup")
def backup():
    with database() as c:
        return Response(
            make(c),
            media_type="application/zip",
            headers={"Content-Disposition": "attachment; filename=folio-backup.zip"},
        )


@routes.post("/restore")
async def restore(file: UploadFile, confirmed: bool = False):
    if not confirmed:
        raise HTTPException(409, "请确认替换本机数据")
    raw = await file.read(128 * 1024**2 + 1)
    if len(raw) > 128 * 1024**2:
        raise HTTPException(413)
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            if (
                sorted(z.namelist()) != ["data.json", "manifest.json"]
                or sum(x.file_size for x in z.infolist()) > 256 * 1024**2
            ):
                raise ValueError()
            manifest = json.loads(z.read("manifest.json"))
            payload = z.read("data.json")
            version = manifest.get("version") if isinstance(manifest, dict) else None
            if version not in (1, 2) or manifest != {
                "version": version,
                "files": {"data.json": hashlib.sha256(payload).hexdigest()},
            }:
                raise ValueError()
            data = json.loads(payload)
        if set(data) != set(TABLES):
            raise ValueError()
        with database(True) as c:
            saved = ROOT / "backups"
            saved.mkdir(exist_ok=True)
            (saved / (now().replace(":", "-") + ".zip")).write_bytes(make(c))
            c.execute("pragma defer_foreign_keys=on")
            for t in reversed(TABLES):
                c.execute("delete from " + t)
            for t in TABLES:
                cols = [r[1] for r in c.execute("pragma table_info(" + t + ")")]
                for row in data[t]:
                    if version == 1:
                        for key in {
                            "practice": ("mode", "started", "finished"),
                            "reviews": ("practice_id",),
                        }.get(t, ()):
                            row.setdefault(key, None)
                    if set(row) != set(cols):
                        raise ValueError()
                    if t == "uploads":
                        row["data"] = base64.b64decode(row["data"], validate=True)
                        if hashlib.sha256(row["data"]).hexdigest() != row["sha"]:
                            raise ValueError()
                    if t == "jobs" and row["status"] in ("running", "queued"):
                        row["status"] = "cancelled"
                    c.execute(
                        "insert into " + t + " values(" + ",".join("?" for _ in cols) + ")",
                        [row[k] for k in cols],
                    )
            if not c.execute("select 1 from config where key='password'").fetchone():
                raise ValueError()
            c.execute("delete from sessions")
    except (ValueError, KeyError, TypeError, zipfile.BadZipFile, sqlite3.Error):
        raise HTTPException(422, "备份格式、校验值或关联关系无效")
    return {"ok": True}


@routes.get("/export")
def export(fmt: str = "json", kind: str = "", category: int | None = None):
    with database() as c:
        if fmt == "csv":
            rows = c.execute("select item,rating,at from reviews order by id")
            out = io.StringIO()
            w = csv.writer(out)
            w.writerow(["item", "rating", "at"])
            w.writerows(rows)
            return Response(
                out.getvalue(),
                media_type="text/csv",
                headers={"Content-Disposition": "attachment; filename=reviews.csv"},
            )
        rows = [
            dict(r)
            for r in c.execute(
                "select * from content where (?='' or kind=?) and (? is null or category=?)",
                (kind, kind, category, category),
            )
        ]
    if fmt == "md":
        out = io.BytesIO()
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
            for r in rows:
                z.writestr(f"{r['kind']}/{r['id']}.md", "# " + r["title"] + "\n\n" + r["body"])
        return Response(
            out.getvalue(),
            media_type="application/zip",
            headers={"Content-Disposition": "attachment; filename=notes.zip"},
        )
    return Response(
        json.dumps(rows, ensure_ascii=False),
        media_type="application/json",
        headers={"Content-Disposition": "attachment; filename=content.json"},
    )
