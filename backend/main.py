import hashlib
import hmac
import json
import secrets
import sqlite3
import time
from contextlib import asynccontextmanager
from datetime import date
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fsrs import Card, Rating, Scheduler
from pydantic import BaseModel, Field

from .db import KINDS, database, initialize, insert, now, password, settings


@asynccontextmanager
async def lifespan(_):
    initialize()
    from .imports import start_worker, stop_worker

    worker = start_worker()
    yield
    stop_worker(worker)


app = FastAPI(title="山序", lifespan=lifespan)


@app.middleware("http")
async def origin_guard(request, call_next):
    if request.url.path.startswith("/api") and request.method not in ("HEAD", "GET", "OPTIONS"):
        origin = request.headers.get("origin")
        if request.headers.get("x-folio") != "1" or (
            origin and urlsplit(origin).netloc != request.headers.get("host")
        ):
            return JSONResponse({"detail": "请求来源无效"}, 403)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "same-origin"
    if request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(sqlite3.IntegrityError)
async def conflict(_, exc):
    return JSONResponse({"detail": "数据重复或关联记录已改变"}, 409)


def ensure(value, detail="记录不存在", code=404):
    if not value:
        raise HTTPException(code, detail)
    return value


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


def authorized(request: Request):
    with database() as c:
        return bool(
            c.execute(
                "select 1 from sessions where token=? and expires>?",
                (digest(request.cookies.get("folio", "")), time.time()),
            ).fetchone()
        )


def admin(request: Request):
    ensure(authorized(request), "请先登录", 401)


api = APIRouter(prefix="/api/admin", dependencies=[Depends(admin)])


class Credentials(BaseModel):
    password: str = Field(min_length=1, max_length=256)
    username: str = Field("admin", min_length=1, max_length=64)
    new_password: str = ""


@app.get("/api/auth")
def session(request: Request):
    with database() as c:
        return {
            "admin": authorized(request),
            "initialized": bool(c.execute("select 1 from config where key='password'").fetchone()),
        }


@app.post("/api/auth/{action}")
def auth(
    action: Literal["init", "login", "logout", "password"],
    v: Credentials,
    request: Request,
    response: Response,
):
    token = request.cookies.get("folio", "")
    if action == "logout":
        with database(True) as c:
            c.execute("delete from sessions where token=?", (digest(token),))
        response.delete_cookie("folio")
        return {"ok": True}
    with database(True) as c:
        old = c.execute("select value from config where key='password'").fetchone()
        username = c.execute("select value from config where key='username'").fetchone()
        if action == "init":
            ensure(not old, "管理员已经存在", 409)
            ensure(len(v.password) >= 10, "密码至少 10 个字符", 422)
            c.execute("insert into config values('username',?)", (v.username,))
            c.execute("insert into config values('password',?)", (password(v.password),))
        else:
            attempt_key = "auth_failures"
            stored = c.execute("select value from config where key=?", (attempt_key,)).fetchone()
            recent = [n for n in json.loads(stored[0]) if n > time.time() - 300] if stored else []
            ensure(len(recent) < 10, "尝试次数过多，五分钟后重试", 429)
            if (
                not old
                or not hmac.compare_digest(password(v.password, old[0].split(":")[0]), old[0])
                or (action == "login" and v.username != (username[0] if username else "admin"))
            ):
                recent.append(time.time())
                c.execute("insert or replace into config values(?,?)", (attempt_key, json.dumps(recent)))
                return JSONResponse({"detail": "用户名或密码不正确"}, 401)
            c.execute("delete from config where key=?", (attempt_key,))
            if action == "password":
                ensure(
                    c.execute(
                        "select 1 from sessions where token=? and expires>?", (digest(token), time.time())
                    ).fetchone(),
                    "请先登录",
                    401,
                )
                ensure(10 <= len(v.new_password) <= 256, "新密码需要 10 至 256 个字符", 422)
                c.execute("update config set value=? where key='password'", (password(v.new_password),))
                c.execute("delete from sessions")
        token = secrets.token_urlsafe(32)
        c.execute("delete from sessions where expires<=?", (time.time(),))
        c.execute("insert into sessions values(?,?)", (digest(token), time.time() + 604800))
    response.set_cookie(
        "folio", token, max_age=604800, httponly=True, samesite="strict", secure=request.url.scheme == "https"
    )
    return {"ok": True}


class Username(BaseModel):
    username: str = Field(min_length=1, max_length=64)


@api.put("/account")
def account(v: Username):
    with database(True) as c:
        c.execute("insert or replace into config values('username',?)", (v.username,))
    return {"ok": True}


class Site(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    timezone: Literal["Asia/Shanghai", "Asia/Tokyo", "UTC", "America/New_York", "Europe/London"] = (
        "Asia/Shanghai"
    )
    intro: str = ""
    about: str = ""
    avatar: int | None = None
    education: str = ""
    skills: str = ""
    contact: str = ""
    github: str = ""
    modules: list[str]
    accent: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    motion: Literal["standard", "enhanced", "low"] = "standard"
    theme: Literal["system", "light", "dark"] = "system"


@app.get("/api/public/site")
def site():
    with database() as c:
        return settings(c)


@app.get("/api/public/avatar/{file_id}")
def avatar(file_id: int):
    with database() as c:
        ensure(settings(c).get("avatar") == file_id)
        row = ensure(
            c.execute(
                "select data,mime from uploads where id=? and mime in ('image/png','image/jpeg','image/webp')",
                (file_id,),
            ).fetchone()
        )
        return Response(row[0], media_type=row[1])


@api.put("/settings")
def change_site(v: Site):
    ensure(all(k in KINDS for k in v.modules), "未知模块", 422)
    with database(True) as c:
        if v.avatar is not None:
            ensure(
                c.execute(
                    "select 1 from uploads where id=? and mime in ('image/png','image/jpeg','image/webp')",
                    (v.avatar,),
                ).fetchone(),
                "请选择图片头像",
                422,
            )
        if v.github:
            ensure(urlsplit(v.github).scheme in ("http", "https"), "GitHub 地址格式无效", 422)
        c.execute("update config set value=? where key='site'", (v.model_dump_json(),))
        audit(c, "修改站点设置")
    return v


def audit(c, msg):
    c.execute("insert into audit(action,at) values(?,?)", (msg, now()))


class Item(BaseModel):
    kind: Literal["note", "blog", "project", "question", "algorithm", "interview", "roadmap"]
    title: str = Field(min_length=1, max_length=300)
    body: str = Field(max_length=500000, default="")
    tags: str = ""
    category: int | None = None
    public: bool = False
    meta: dict = Field(default_factory=dict)


def decode(row, private):
    d = dict(row)
    m = json.loads(d["meta"])
    d["meta"] = m if private else {k: m[k] for k in ("demo", "pinned") if k in m}
    return d


def list_items(private, kind, q, item=None, offset=0, category=None):
    with database() as c:
        where = ["1"]
        args = []
        if not private:
            mods = settings(c)["modules"]
            where += ["public=1", "kind in (" + ",".join("?" for _ in mods) + ")"]
            args += mods
        for field, val in (("kind", kind), ("id", item), ("category", category)):
            if val is not None and val != "":
                where.append(field + "=?")
                args.append(val)
        if q:
            if len(q) >= 3:
                where.append("id in (select rowid from search where search match ?)")
                args.append('"' + q.replace('"', '""') + '"')
            else:
                where.append(
                    "(instr(lower(title),lower(?)) or instr(lower(tags),lower(?)) or instr(lower(body),lower(?)))"
                )
                args += [q] * 3
        rows = c.execute(
            "select * from content where "
            + " and ".join(where)
            + " order by json_extract(meta,'$.pinned') desc,updated desc,id desc limit 100 offset ?",
            [*args, max(offset, 0)],
        )
        return [decode(r, private) for r in rows]


@app.get("/api/public/items")
def public_items(kind: str = "", q: str = "", offset: int = 0):
    return list_items(False, kind, q, offset=offset)


@app.get("/api/public/items/{item}")
def public_detail(item: int):
    return ensure(list_items(False, "", "", item))[0]


@api.get("/items")
def items(kind: str = "", q: str = "", offset: int = 0, category: int | None = None):
    return list_items(True, kind, q, offset=offset, category=category)


@api.get("/items/{item}")
def detail(item: int):
    return ensure(list_items(True, "", "", item))[0]


@api.post("/items")
def create(v: Item):
    with database(True) as c:
        i = insert(c, **v.model_dump())
        audit(c, "新建 " + v.kind)
        return {"id": i}


@api.put("/items/{item}")
def update(item: int, v: Item):
    with database(True) as c:
        old = ensure(c.execute("select * from content where id=?", (item,)).fetchone())
        c.execute(
            "insert into versions(item,payload,at) values(?,?,?)",
            (item, json.dumps(decode(old, True)), now()),
        )
        c.execute(
            "update content set kind=?,title=?,body=?,tags=?,category=?,public=?,meta=?,updated=? where id=?",
            (v.kind, v.title, v.body, v.tags, v.category, v.public, json.dumps(v.meta), now(), item),
        )
        audit(c, "编辑 " + v.kind)
    return {"id": item}


@api.get("/items/{item}/versions")
def versions(item: int):
    with database() as c:
        return [dict(r) for r in c.execute("select * from versions where item=? order by id desc", (item,))]


@api.delete("/items/{item}")
def remove(item: int):
    with database(True) as c:
        ensure(c.execute("delete from content where id=?", (item,)).rowcount)
        # SQLite can reuse a deleted content ID. Keep the original queue slots for progress.
        for row in c.execute(
            "select id,queue from practice where exists (select 1 from json_each(queue) where value=?)",
            (item,),
        ).fetchall():
            queue = [None if value == item else value for value in json.loads(row["queue"])]
            c.execute("update practice set queue=? where id=?", (json.dumps(queue), row["id"]))
        audit(c, "删除文档")
    return {"ok": True}


class Category(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    parent: int | None = None


@api.get("/categories")
def categories():
    with database() as c:
        return [dict(r) for r in c.execute("select * from category order by name")]


@api.post("/categories")
def category(v: Category):
    with database(True) as c:
        return {
            "id": c.execute("insert into category(name,parent) values(?,?)", (v.name, v.parent)).lastrowid
        }


@api.put("/categories/{i}")
def move(i: int, v: Category):
    with database(True) as c:
        cycle = c.execute(
            "with recursive tree(id) as (select ? union select category.id from category join tree on category.parent=tree.id) select 1 from tree where id=?",
            (i, v.parent),
        ).fetchone()
        ensure(not cycle, "分类不能循环嵌套", 422)
        ensure(c.execute("update category set name=?,parent=? where id=?", (v.name, v.parent, i)).rowcount)
    return {"ok": True}


@api.delete("/categories/{i}")
def delete_category(i: int, merge: int | None = None):
    with database(True) as c:
        ensure(i != merge, "目标分类相同", 422)
        c.execute("update content set category=? where category=?", (merge, i))
        ensure(c.execute("delete from category where id=?", (i,)).rowcount)
    return {"ok": True}


class Batch(BaseModel):
    ids: list[int] = Field(max_length=1000)
    category: int | None = None


@api.post("/move")
def batch(v: Batch):
    with database(True) as c:
        c.executemany("update content set category=? where id=?", [(v.category, i) for i in v.ids])
    return {"ok": True}


class Practice(BaseModel):
    mode: Literal["random", "due", "wrong", "favorite", "ordered", "new", "exam"] = "random"
    category: int | None = None
    count: int = Field(20, ge=1, le=100)
    tag: str = ""
    difficulty: str = ""


def current(c):
    row = c.execute("select * from practice order by id desc limit 1").fetchone()
    if not row:
        return None
    ids = json.loads(row["queue"])
    p = row["pos"]
    while p < len(ids):
        item = c.execute("select * from content where id=? and kind='question'", (ids[p],)).fetchone()
        if item:
            return {"id": row["id"], "pos": p, "total": len(ids), "item": decode(item, True)}
        p += 1
    history = [
        dict(r)
        for r in c.execute(
            "select r.item,n.title,r.rating,r.answer,r.at from reviews r left join content n on n.id=r.item where r.practice_id=? order by r.id",
            (row["id"],),
        )
    ]
    return {
        "id": row["id"],
        "pos": p,
        "total": len(ids),
        "item": None,
        "mode": row["mode"],
        "started": row["started"],
        "finished": row["finished"],
        "history": history,
    }


@api.get("/practice")
def practice():
    with database() as c:
        return current(c)


@api.post("/practice")
def start(v: Practice):
    filters = {
        "random": "1",
        "ordered": "1",
        "exam": "1",
        "new": "cards.item is null",
        "due": "(cards.due is null or cards.due<=?)",
        "wrong": "(select rating from reviews where reviews.item=content.id order by id desc limit 1)<=2",
        "favorite": "json_extract(meta,'$.favorite')=1",
    }
    with database(True) as c:
        args = [now()] if v.mode == "due" else []
        ids = [
            r[0]
            for r in c.execute(
                "select content.id from content left join cards on cards.item=content.id where kind='question' and "
                + filters[v.mode]
                + " and (? is null or category=?) and (?='' or instr(lower(tags),lower(?))) and (?='' or json_extract(meta,'$.difficulty')=?) order by "
                + ("content.id" if v.mode == "ordered" else "random()")
                + " limit ?",
                [*args, v.category, v.category, v.tag, v.tag, v.difficulty, v.difficulty, v.count],
            )
        ]
        c.execute("insert into practice(queue,mode,started) values(?,?,?)", (json.dumps(ids), v.mode, now()))
        return current(c)


class Feedback(BaseModel):
    session: int
    pos: int
    rating: int = Field(ge=1, le=4)
    answer: str = ""


@api.post("/feedback")
def rate(v: Feedback):
    with database(True) as c:
        s = current(c)
        ensure(s and s["item"] and (s["id"], s["pos"]) == (v.session, v.pos), "会话已经更新", 409)
        i = s["item"]["id"]
        old = c.execute("select state from cards where item=?", (i,)).fetchone()
        scheduler = Scheduler(enable_fuzzing=False)
        card, log = scheduler.review_card(Card.from_json(old[0]) if old else Card(), Rating(v.rating))
        c.execute("insert or replace into cards values(?,?,?)", (i, card.to_json(), card.due.isoformat()))
        c.execute(
            "insert into reviews(item,rating,answer,at,log,practice_id) values(?,?,?,?,?,?)",
            (
                i,
                v.rating,
                v.answer,
                now(),
                json.dumps({"review": log.to_dict(), "scheduler": scheduler.to_dict()}),
                v.session,
            ),
        )
        c.execute("update practice set pos=? where id=?", (v.pos + 1, v.session))
        next_state = current(c)
        if next_state["item"] is None:
            next_state["finished"] = now()
            c.execute("update practice set finished=? where id=?", (next_state["finished"], v.session))
        return {"next": next_state, "due": card.due.isoformat()}


class Plan(BaseModel):
    title: str = Field(min_length=1)
    type: Literal["长期", "短期"]
    parent: int | None = None
    due: date
    body: str = ""


class Task(BaseModel):
    title: str = Field(min_length=1)
    plan: int | None = None
    due: date
    body: str = ""


@api.post("/plans")
def plan(v: Plan):
    with database(True) as c:
        return {
            "id": c.execute(
                "insert into plans(title,type,parent,due,body) values(?,?,?,?,?)",
                (v.title, v.type, v.parent, str(v.due), v.body),
            ).lastrowid
        }


@api.post("/tasks")
def task(v: Task):
    with database(True) as c:
        return {
            "id": c.execute(
                "insert into tasks(title,plan,due,body) values(?,?,?,?)",
                (v.title, v.plan, str(v.due), v.body),
            ).lastrowid
        }


@api.put("/tasks/{i}")
def toggle(i: int, done: bool):
    with database(True) as c:
        ensure(
            c.execute(
                "update tasks set done=?,completed=? where id=?", (done, now() if done else None, i)
            ).rowcount
        )
    return {"ok": True}


@api.post("/timer")
def timer():
    with database(True) as c:
        if not c.execute("update timers set stop=? where stop is null", (now(),)).rowcount:
            c.execute("insert into timers(start) values(?)", (now(),))
    return {"ok": True}


@api.get("/overview")
def overview():
    with database() as c:
        return {
            k: [dict(r) for r in c.execute("select * from " + k + " order by rowid desc")]
            for k in ("plans", "tasks", "reviews", "timers", "cards", "audit")
        }


from .backup import routes as backup


@api.get("/files")
def file_list():
    with database() as c:
        return [
            dict(r)
            for r in c.execute("select id,name,mime,length(data) as size from uploads order by id desc")
        ]


@api.delete("/files/{i}")
def delete_file(i: int):
    with database(True) as c:
        ensure(settings(c).get("avatar") != i, "请先更换站点头像", 409)
        ensure(
            not c.execute("select 1 from jobs where file=?", (i,)).fetchone(), "导入任务正在引用此文件", 409
        )
        ensure(
            not c.execute("select 1 from content where instr(body,?)", (f"/api/admin/files/{i}",)).fetchone(),
            "文档正在引用此文件",
            409,
        )
        ensure(c.execute("delete from uploads where id=?", (i,)).rowcount)
    return {"ok": True}


@api.put("/plans/{i}")
def edit_plan(i: int, v: Plan):
    with database(True) as c:
        cycle = c.execute(
            "with recursive tree(id) as (select ? union select plans.id from plans join tree on plans.parent=tree.id) select 1 from tree where id=?",
            (i, v.parent),
        ).fetchone()
        ensure(not cycle, "计划层级不能循环", 422)
        ensure(
            c.execute(
                "update plans set title=?,type=?,parent=?,due=?,body=? where id=?",
                (v.title, v.type, v.parent, str(v.due), v.body, i),
            ).rowcount
        )
    return {"ok": True}


@api.put("/task-details/{i}")
def edit_task(i: int, v: Task):
    with database(True) as c:
        ensure(
            c.execute(
                "update tasks set title=?,plan=?,due=?,body=? where id=?",
                (v.title, v.plan, str(v.due), v.body, i),
            ).rowcount
        )
    return {"ok": True}


@api.delete("/planning/{kind}/{i}")
def delete_plan_task(kind: Literal["plans", "tasks"], i: int):
    with database(True) as c:
        ensure(c.execute("delete from " + kind + " where id=?", (i,)).rowcount)
    return {"ok": True}


class Draft(BaseModel):
    document: Item


@api.get("/draft/{key}")
def get_draft(key: str):
    with database() as c:
        row = c.execute("select value from config where key=?", ("draft." + key,)).fetchone()
        return json.loads(row[0]) if row else None


@api.put("/draft/{key}")
def save_draft(key: str, v: Draft):
    with database(True) as c:
        c.execute("insert or replace into config values(?,?)", ("draft." + key, v.document.model_dump_json()))
    return {"ok": True}


@api.delete("/draft/{key}")
def clear_draft(key: str):
    with database(True) as c:
        c.execute("delete from config where key=?", ("draft." + key,))
    return {"ok": True}


from .analytics import routes as analytics

api.include_router(analytics)
from .imports import routes as imports

api.include_router(imports)
api.include_router(backup)
app.include_router(api)
dist = Path(__file__).resolve().parent.parent / "frontend/dist"
if (dist / "assets").exists():
    app.mount("/assets", StaticFiles(directory=dist / "assets"))


@app.get("/{path:path}")
def frontend(path: str):
    ensure(not path.startswith("api/") and (dist / "index.html").exists())
    return FileResponse(dist / "index.html")
