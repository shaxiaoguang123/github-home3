import os, tempfile, time, statistics
from pathlib import Path

tmp = tempfile.TemporaryDirectory()
os.environ["FOLIO_DATA"] = str(Path(tmp.name) / "bench")
from backend.db import initialize, database, insert
from backend.main import list_items, overview

initialize()
with database(True) as c:
    for n in range(1000):
        i = insert(c, "question", f"C++ 线程同步问题 {n}", "线程同步与条件变量" * 20, "并发,线程")
        if n % 3 == 0:
            c.execute("insert into reviews(item,rating,at,log) values(?,3,'2026-11-01','{}')", (i,))
    for n in range(50):
        insert(c, "note", f"学习记录 {n}", "学习笔记")
for label, f in [
    ("list", lambda: list_items(True, "question", "")),
    ("FTS C++", lambda: list_items(True, "", "C++")),
    ("short 线程", lambda: list_items(True, "", "线程")),
    ("overview", overview),
]:
    runs = []
    for _ in range(30):
        t = time.perf_counter()
        f()
        runs.append((time.perf_counter() - t) * 1000)
    print(f"{label}: median={statistics.median(runs):.2f} ms, p95={sorted(runs)[28]:.2f} ms")
