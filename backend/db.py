import hashlib
import json
import os
import secrets
import sqlite3
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy import create_engine, event

ROOT = Path(os.getenv("FOLIO_DATA", "data")).resolve()
ROOT.mkdir(parents=True, exist_ok=True)
DB = ROOT / "folio.sqlite"
engine = create_engine("sqlite:///" + str(DB), connect_args={"timeout": 15})


@event.listens_for(engine, "connect")
def configure(conn, _):
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    conn.execute("PRAGMA journal_mode=WAL")


@contextmanager
def database(write=False):
    conn = engine.raw_connection()
    try:
        conn.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        yield conn
        conn.commit()
    except BaseException:
        conn.rollback()
        raise
    finally:
        conn.close()


def now():
    return datetime.now(UTC).isoformat()


def password(value, salt=None):
    salt = salt or secrets.token_hex(16)
    return salt + ":" + hashlib.scrypt(value.encode(), salt=salt.encode(), n=2**14, r=8, p=1).hex()


KINDS = {
    "project": "项目",
    "blog": "博客",
    "note": "技术笔记",
    "question": "面试八股",
    "algorithm": "算法手记",
    "interview": "面试复盘",
    "roadmap": "学习路线",
}
DEFAULT = {
    "name": "山序",
    "intro": "个人知识与工程手记",
    "about": "",
    "modules": list(KINDS),
    "accent": "#29664e",
    "motion": "standard",
    "theme": "system",
}


def settings(c):
    return json.loads(c.execute("select value from config where key='site'").fetchone()[0])


def insert(c, kind, title, body="", tags="", category=None, public=0, meta=None):
    return c.execute(
        "insert into content(kind,title,body,tags,category,public,meta,updated) values(?,?,?,?,?,?,?,?)",
        (kind, title, body, tags, category, public, json.dumps(meta or {}, ensure_ascii=False), now()),
    ).lastrowid


def initialize():
    from alembic import command
    from alembic.config import Config

    command.upgrade(Config(str(Path(__file__).resolve().parent.parent / "alembic.ini")), "head")
    with database(True) as c:
        if c.execute("select 1 from config where key='site'").fetchone():
            return
        c.execute("insert into config values('site',?)", (json.dumps(DEFAULT),))
        taxonomy = json.loads((Path(__file__).parent / "taxonomy.json").read_text())
        for name, children in taxonomy.items():
            parent = c.execute("insert into category(name) values(?)", (name,)).lastrowid
            for child in children:
                c.execute("insert or ignore into category(name,parent) values(?,?)", (child, parent))
        for kind, title, body, tags in [
            (
                "note",
                "把知识整理成可复习的笔记",
                "## 从一个问题开始\n先写下想弄清的问题，再用自己的话记录答案。\n\n## 留下验证过程\n用一个小例子检查推理。把仍然说不清的地方留给下一次复习。",
                "知识管理,学习方法",
            ),
            (
                "project",
                "个人知识工作台",
                "## 项目目标\n将技术笔记、主动回忆和学习计划放进同一个本地工作空间。\n\n## 数据流\n资料导入 → 校对 → 整理成题 → 定期复习。",
                "Python,React",
            ),
            (
                "algorithm",
                "二分查找的边界笔记",
                "## 区间约定\n使用左闭右开区间。初始右端点为数组长度，每次迭代缩小搜索范围。\n\n## 复杂度\n时间 O(log n)，额外空间 O(1)。",
                "算法,二分查找",
            ),
            (
                "question",
                "进程与线程如何共享资源？",
                "同一进程的线程共享地址空间和打开的文件，每个线程保留独立的栈和执行上下文。",
                "操作系统",
            ),
            (
                "blog",
                "从一次回想到长期记忆",
                "## 写给下一次复习\n合上笔记，先试着复述一个概念。把遗漏的问题单独记下来，下一次从这个问题开始。",
                "主动回忆",
            ),
        ]:
            insert(c, kind, title, body, tags, public=1, meta={"demo": True})
