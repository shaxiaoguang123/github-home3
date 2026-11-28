import io, time, zipfile
from fastapi.testclient import TestClient
from backend.main import app


def create(c, **args):
    r = c.post("/api/admin/items", json={"kind": "note", "title": "记录", "body": "内容", **args})
    assert r.is_success, r.text
    return r.json()["id"]


def test_private_and_origin(admin):
    anon = TestClient(app)
    i = create(admin, title="个人材料", tags="隐藏")
    assert anon.get("/api/admin/items").status_code == 401
    assert anon.get(f"/api/public/items/{i}").status_code == 404
    assert not anon.get("/api/public/items?q=隐藏").json()
    assert anon.post("/api/auth/logout", json={"password": "x"}).status_code == 403
    assert admin.post("/api/auth/init", json={"password": "test-password"}).status_code == 409


def test_modules_and_search(admin):
    i = create(
        admin, title="C++ 内存管理", body="线程 RAII", tags="语言", public=True, meta={"personal": "private"}
    )
    for q in ["内", "内存", "C++", "线程 RAII", "语言", "c++"]:
        assert any(r["id"] == i for r in admin.get("/api/public/items", params={"q": q}).json())
    site = admin.get("/api/public/site").json()
    admin.put("/api/admin/settings", json={**site, "modules": []}).raise_for_status()
    assert admin.get(f"/api/public/items/{i}").status_code == 404
    assert not admin.get("/api/public/items?q=C%2B%2B").json()
    admin.put("/api/admin/settings", json=site).raise_for_status()
    assert "personal" not in admin.get(f"/api/public/items/{i}").json()["meta"]


def test_categories_and_history(admin):
    a = admin.post("/api/admin/categories", json={"name": "test-parent"}).json()["id"]
    b = admin.post("/api/admin/categories", json={"name": "test-child", "parent": a}).json()["id"]
    assert admin.put(f"/api/admin/categories/{a}", json={"name": "cycle", "parent": b}).status_code == 422
    i = create(admin, category=a)
    admin.post("/api/admin/move", json={"ids": [i], "category": b}).raise_for_status()
    admin.delete(f"/api/admin/categories/{b}?merge={a}").raise_for_status()
    item = admin.get(f"/api/admin/items/{i}").json()
    assert item["category"] == a
    admin.put(f"/api/admin/items/{i}", json={**item, "body": "## Updated"}).raise_for_status()
    assert len(admin.get(f"/api/admin/items/{i}/versions").json()) == 1


def test_practice_and_task(admin):
    create(admin, kind="question", title="事务如何回滚？")
    s = admin.post("/api/admin/practice", json={"mode": "random"}).json()
    v = {"session": s["id"], "pos": s["pos"], "rating": 1, "answer": "回答"}
    r = admin.post("/api/admin/feedback", json=v)
    assert r.json()["due"]
    assert admin.post("/api/admin/feedback", json=v).status_code == 409
    s = admin.post("/api/admin/practice", json={"mode": "wrong"}).json()
    assert s["total"] > 0
    p = admin.post(
        "/api/admin/plans", json={"type": "长期", "title": "准备面试", "due": "2027-01-01"}
    ).json()["id"]
    i = admin.post("/api/admin/tasks", json={"title": "复习", "due": "2027-01-01", "plan": p}).json()["id"]
    admin.put(f"/api/admin/tasks/{i}?done=true").raise_for_status()
    assert any(t["done"] and t["plan"] == p for t in admin.get("/api/admin/overview").json()["tasks"])


def test_import_and_restore(admin):
    data = "1. 第一题\n回答\n2. 第二题".encode()

    def upload():
        return admin.post("/api/admin/files", files={"file": ("题目.txt", data)})

    j = upload().json()["id"]
    assert upload().json()["duplicate"]
    for _ in range(120):
        row = next(t for t in admin.get("/api/admin/jobs").json() if t["id"] == j)
        if row["status"] == "ready":
            break
        time.sleep(0.1)
    assert row["corrected"] == data.decode()
    v = {"entries": [{"title": "导入测试", "body": "答案"}], "corrected": "校对"}
    assert len(admin.post(f"/api/admin/import/{j}", json=v).json()["ids"]) == 1
    assert admin.post(f"/api/admin/import/{j}", json=v).status_code == 409
    assert admin.post("/api/admin/files", files={"file": ("bad.png", b"garbage")}).status_code == 422
    b = admin.get("/api/admin/backup").content
    with zipfile.ZipFile(io.BytesIO(b)) as z:
        assert set(z.namelist()) == {"data.json", "manifest.json"}
    assert (
        admin.post("/api/admin/restore?confirmed=true", files={"file": ("bad.zip", b"broken")}).status_code
        == 422
    )
    assert (
        admin.post("/api/admin/restore?confirmed=true", files={"file": ("backup.zip", b)}).status_code == 200
    )
    assert admin.get("/api/admin/items").status_code == 401
