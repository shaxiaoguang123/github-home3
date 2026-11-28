import hashlib
import io
import json
import multiprocessing as mp
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, HTTPException, Response, UploadFile
from PIL import Image, ImageOps
from pydantic import BaseModel, Field
from pypdf import PdfReader

from .db import database, insert

routes = APIRouter()
LIMIT = 16 * 1024 * 1024
_engine = None


def read_image(img):
    global _engine
    import numpy as np
    from rapidocr_onnxruntime import RapidOCR

    if _engine is None:
        _engine = RapidOCR(intra_op_num_threads=2, inter_op_num_threads=1)
    blocks, _ = _engine(np.array(img.convert("RGB")))
    blocks = [{"box": box, "text": s, "confidence": float(score)} for box, s, score in blocks or []]
    return {"method": "ocr", "text": "\n".join(b["text"] for b in blocks), "blocks": blocks}


def parse(data, mime):
    if mime == "text/plain":
        yield {"method": "text", "text": data.decode("utf-8-sig"), "blocks": []}
    elif mime == "application/pdf":
        import pypdfium2 as pdfium

        doc = PdfReader(io.BytesIO(data))
        if len(doc.pages) > 80:
            raise ValueError("最多支持 80 页")
        with pdfium.PdfDocument(data) as raster:
            for i, page in enumerate(doc.pages):
                txt = page.extract_text() or ""
                if len(txt.strip()) >= 5:
                    yield {"method": "text", "text": txt, "blocks": []}
                else:
                    p = raster[i]
                    scale = min(2.0, 2200 / max(p.get_size()))
                    yield read_image(p.render(scale=scale).to_pil())
                    p.close()
    else:
        with Image.open(io.BytesIO(data)) as im:
            if im.width * im.height > 20000000:
                raise ValueError("图片像素过大")
            im = ImageOps.exif_transpose(im)
            im.thumbnail((3000, 3000))
            yield read_image(im)


def work(stop):
    while not stop.is_set():
        with database(True) as c:
            j = c.execute(
                "select j.id,j.attempt,u.data,u.mime from jobs j join uploads u on j.file=u.id where status='queued' order by j.id limit 1"
            ).fetchone()
            if j:
                c.execute("update jobs set status='running' where id=?", (j["id"],))
        if not j:
            stop.wait(0.45)
            continue
        where = " where id=? and attempt=? and status='running'"
        key = (j["id"], j["attempt"])
        try:
            pages = []
            for index, page in enumerate(parse(j["data"], j["mime"])):
                pages.append(dict(page, page=index + 1))
                with database(True) as c:
                    if not c.execute(
                        "update jobs set pages=?" + where, (json.dumps(pages, ensure_ascii=False), *key)
                    ).rowcount:
                        break
            else:
                with database(True) as c:
                    c.execute(
                        "update jobs set status='ready',corrected=?" + where,
                        ("\n\n".join(p["text"] for p in pages), *key),
                    )
        except Exception as e:  # noqa: BLE001 -- retain worker after any decoder failure
            with database(True) as c:
                c.execute("update jobs set status='failed',error=?" + where, (str(e)[:400], *key))


def start_worker():
    with database(True) as c:
        c.execute("update jobs set status='queued' where status='running'")
    ctx = mp.get_context("spawn")
    stop = ctx.Event()
    proc = ctx.Process(target=work, args=(stop,), daemon=True)
    proc.start()
    return proc, stop


def stop_worker(worker):
    proc, stop = worker
    stop.set()
    proc.join(3)
    if proc.is_alive():
        proc.terminate()
        proc.join()


@routes.post("/files")
async def upload(file: UploadFile, extract: bool = True):
    data = await file.read(LIMIT + 1)
    if not 0 < len(data) <= LIMIT:
        raise HTTPException(413, "文件大小须在 1 B 至 16 MB 之间")
    name = Path(file.filename or "document").name
    try:
        if data.startswith(b"%PDF-"):
            mime = "application/pdf"
            if len(PdfReader(io.BytesIO(data)).pages) > 80:
                raise ValueError()
        elif name.lower().endswith((".txt", ".md")):
            data.decode("utf-8-sig")
            if b"\0" in data:
                raise ValueError()
            mime = "text/plain"
        else:
            with Image.open(io.BytesIO(data)) as im:
                mime = {"PNG": "image/png", "JPEG": "image/jpeg", "WEBP": "image/webp"}[im.format]
                if im.width * im.height > 20000000:
                    raise ValueError()
                im.verify()
    except Exception:  # noqa: BLE001 -- decoders expose format-specific exceptions
        raise HTTPException(422, "文件损坏、超限或格式不支持")
    sha = hashlib.sha256(data).hexdigest()
    with database(True) as c:
        c.execute(
            "insert or ignore into uploads(name,sha,mime,data) values(?,?,?,?)", (name, sha, mime, data)
        )
        f = c.execute("select id from uploads where sha=?", (sha,)).fetchone()[0]
        j = c.execute("select id from jobs where file=?", (f,)).fetchone()
        return {
            "file": f,
            "id": (
                j[0] if j else c.execute("insert into jobs(file,status) values(?,'queued')", (f,)).lastrowid
            )
            if extract
            else None,
            "duplicate": bool(j),
        }


@routes.get("/files/{i}")
def download(i: int):
    with database() as c:
        r = c.execute("select data,mime from uploads where id=?", (i,)).fetchone()
        if not r:
            raise HTTPException(404)
        return Response(r[0], media_type=r[1], headers={"Content-Security-Policy": "sandbox"})


@routes.get("/jobs")
def jobs():
    with database() as c:
        return [
            dict(r)
            for r in c.execute(
                "select j.*,u.name,u.mime from jobs j join uploads u on j.file=u.id order by j.id desc"
            )
        ]


class Correction(BaseModel):
    text: str = Field(max_length=700000)


@routes.put("/jobs/{i}")
def correct(i: int, v: Correction):
    with database(True) as c:
        if not c.execute("update jobs set corrected=? where id=? and status='ready'", (v.text, i)).rowcount:
            raise HTTPException(409, "当前状态不可编辑")
    return {"ok": True}


@routes.post("/jobs/{i}/{action}")
def control(i: int, action: Literal["cancel", "retry"]):
    with database(True) as c:
        if action == "cancel":
            sql = "update jobs set status='cancelled',attempt=attempt+1 where id=? and status in ('running','queued')"
        else:
            sql = "update jobs set status='queued',pages='[]',error='',attempt=attempt+1 where id=? and status in ('failed','cancelled')"
        if not c.execute(sql, (i,)).rowcount:
            raise HTTPException(409, "状态已改变")
    return {"ok": True}


class Entry(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    body: str = ""
    page: int | None = None


class Confirm(BaseModel):
    entries: list[Entry] = Field(min_length=1, max_length=1000)
    kind: Literal["question", "note"] = "question"
    tags: str = ""
    category: int | None = None
    corrected: str


@routes.post("/import/{i}")
def confirm(i: int, v: Confirm):
    with database(True) as c:
        job = c.execute("select * from jobs where id=?", (i,)).fetchone()
        if not job or job["status"] != "ready":
            raise HTTPException(409, "任务状态已改变")
        ids = []
        for e in v.entries:
            if not c.execute("select 1 from content where kind=? and title=?", (v.kind, e.title)).fetchone():
                ids.append(
                    insert(
                        c,
                        v.kind,
                        e.title,
                        e.body,
                        v.tags,
                        v.category,
                        meta={"source_file": job["file"], "page": e.page, "job": i},
                    )
                )
        c.execute("update jobs set status='imported',corrected=? where id=?", (v.corrected, i))
        return {"ids": ids}
