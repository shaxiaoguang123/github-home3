import hashlib
import io
import json
import secrets
import zipfile
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event

from backend import backup, db
from backend.main import app


@pytest.fixture
def local(tmp_path, monkeypatch):
    engine = create_engine("sqlite:///" + str(tmp_path / "test.sqlite"), connect_args={"timeout": 15})
    event.listen(engine, "connect", db.configure)
    monkeypatch.setattr(db, "engine", engine)
    monkeypatch.setattr(backup, "ROOT", tmp_path)
    db.initialize()
    client = TestClient(app, headers={"X-Folio": "1"})
    pw = secrets.token_urlsafe(22)
    client.post("/api/auth/init", json={"password": pw}).raise_for_status()
    yield client, pw
    client.close()
    engine.dispose()


def payload(client):
    with zipfile.ZipFile(io.BytesIO(client.get("/api/admin/backup").content)) as archive:
        return json.loads(archive.read("data.json"))


def archive(data, version):
    raw = json.dumps(data).encode()
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        z.writestr("data.json", raw)
        z.writestr(
            "manifest.json",
            json.dumps({"version": version, "files": {"data.json": hashlib.sha256(raw).hexdigest()}}),
        )
    return out.getvalue()


def restore(client, b):
    return client.post("/api/admin/restore?confirmed=true", files={"file": ("backup.zip", b)})


def race(post):
    barrier = Barrier(6)

    def submit(_):
        barrier.wait(timeout=10)
        return post().status_code

    with ThreadPoolExecutor(max_workers=6) as pool:
        return sorted(pool.map(submit, range(6)))


def test_parallel_import_and_scoring(local):
    client, _ = local
    with db.database(True) as c:
        raw = b"original fixture"
        f = c.execute(
            "insert into uploads(name,sha,mime,data) values(?,?,?,?)",
            ("q.txt", hashlib.sha256(raw).hexdigest(), "text/plain", raw),
        ).lastrowid
        j = c.execute("insert into jobs(file,status) values(?,'ready')", (f,)).lastrowid
    form = {
        "corrected": "fixture",
        "tags": "race",
        "entries": [
            {"title": "fixture question", "body": "answer", "section": "unit", "number": 1, "page": 1}
        ],
    }
    assert race(lambda: client.post(f"/api/admin/import/{j}", json=form)) == [200] + [409] * 5
    s = client.post("/api/admin/practice", json={"mode": "exam", "tag": "race"}).json()
    form = {"session": s["id"], "pos": s["pos"], "rating": 3, "answer": "recalled"}
    assert race(lambda: client.post("/api/admin/feedback", json=form)) == [200] + [409] * 5
    after = client.get("/api/admin/practice").json()
    assert len(after["history"]) == 1 and after["history"][0]["answer"] == "recalled"
    assert after["finished"] >= after["started"]
    data = payload(client)
    assert len(data["cards"]) == len(data["reviews"]) == 1
    assert json.loads(data["reviews"][0]["log"])["scheduler"]["parameters"]


def test_deleted_queued_item_cannot_be_replaced_by_reused_id(local):
    client, _ = local
    form = {"kind": "question", "title": "queued", "tags": "reuse"}
    original = client.post("/api/admin/items", json=form).json()["id"]
    assert (
        client.post("/api/admin/practice", json={"mode": "ordered", "tag": "reuse"}).json()["item"]["id"]
        == original
    )
    client.delete(f"/api/admin/items/{original}").raise_for_status()
    new = client.post("/api/admin/items", json={**form, "title": "replacement"}).json()["id"]
    assert new == original
    assert client.get("/api/admin/practice").json()["item"] is None


def test_invalid_reference_rolls_back_existing_data_and_auth(local):
    client, _ = local
    before = payload(client)
    invalid = json.loads(json.dumps(before))
    invalid["content"][0]["category"] = 999999
    assert restore(client, archive(invalid, 2)).status_code == 422
    assert payload(client) == before
    assert client.get("/api/auth").json()["admin"]


def test_v1_backup_restores_old_sessions_without_inventing_history(local):
    client, pw = local
    s = client.post("/api/admin/practice", json={"mode": "exam", "count": 1}).json()
    client.post("/api/admin/feedback", json={"session": s["id"], "pos": 0, "rating": 2}).raise_for_status()
    data = payload(client)
    for row in data["practice"]:
        for key in ("mode", "started", "finished"):
            row.pop(key)
    for row in data["reviews"]:
        row.pop("practice_id")
    assert restore(client, archive(data, 1)).status_code == 200
    assert client.get("/api/admin/practice").status_code == 401
    client.post("/api/auth/login", json={"password": pw}).raise_for_status()
    assert client.get("/api/admin/practice").json()["history"] == []
    assert len(client.get("/api/admin/overview").json()["reviews"]) == 1


def test_credentials_rotate_and_revoke_other_sessions(local):
    client, pw = local
    other = TestClient(app, headers={"X-Folio": "1"})
    other.post("/api/auth/login", json={"password": pw}).raise_for_status()
    client.put("/api/admin/account", json={"username": "owner"}).raise_for_status()
    new = secrets.token_urlsafe(22)
    client.post("/api/auth/password", json={"password": pw, "new_password": new}).raise_for_status()
    assert other.get("/api/admin/items").status_code == 401
    assert other.post("/api/auth/login", json={"password": new}).status_code == 401
    assert other.post("/api/auth/login", json={"username": "owner", "password": new}).is_success
    other.close()


def test_upgrade_existing_v1_database(tmp_path, monkeypatch):
    from pathlib import Path

    from alembic import command
    from alembic.config import Config

    engine = create_engine("sqlite:///" + str(tmp_path / "legacy.sqlite"))
    event.listen(engine, "connect", db.configure)
    monkeypatch.setattr(db, "engine", engine)
    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    try:
        command.upgrade(config, "0001")
        with db.database(True) as c:
            item = db.insert(c, "question", "Legacy fixture")
            queue = json.dumps([item])
            c.execute("insert into practice(queue,pos) values(?,1)", (queue,))
            c.execute("insert into reviews(item,rating,at,log) values(?,3,'legacy','{}')", (item,))
        for _ in range(2):
            command.upgrade(config, "head")
        with db.database() as c:
            assert tuple(c.execute("select queue,pos,mode from practice").fetchone()) == (queue, 1, None)
            assert tuple(c.execute("select item,rating,practice_id from reviews").fetchone()) == (
                item,
                3,
                None,
            )
            assert c.execute("select rowid from search where search match 'Legacy'").fetchone()[0] == item
            assert c.execute("pragma foreign_key_check").fetchall() == []
            assert c.execute("select version_num from alembic_version").fetchone()[0] == "0002"
    finally:
        engine.dispose()
