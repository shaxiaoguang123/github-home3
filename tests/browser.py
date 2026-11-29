"""Run against an isolated real server with a temporary database."""

import os
import hashlib
import io
import json
import zipfile
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from secrets import token_urlsafe
from urllib.request import urlopen

from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont
from pypdf import PdfReader


def run():
    out = Path(os.getenv("FOLIO_EVIDENCE", "test-results"))
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as driver:
        sock = socket.socket()
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        sock.close()
        root = f"http://127.0.0.1:{port}"
        server = subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "backend.main:app", "--port", str(port)],
            env={**os.environ, "FOLIO_DATA": tmp},
            stdout=subprocess.DEVNULL,
        )
        try:
            for _ in range(150):
                try:
                    with urlopen(root + "/api/public/site"):
                        break
                except OSError:
                    time.sleep(0.12)
            browser = driver.chromium.launch(
                executable_path=os.getenv("CHROME_BIN") or None, args=["--no-sandbox"]
            )
            context = browser.new_context(viewport={"width": 1440, "height": 900}, locale="zh-CN")
            p = context.new_page()
            p.set_default_timeout(12000)
            errors = []
            p.on("pageerror", lambda e: errors.append(str(e)))
            context.tracing.start(screenshots=True, snapshots=True)

            def go(path):
                p.goto(root + path)
                p.wait_for_load_state("networkidle")

            def button(t):
                return p.get_by_role("button", name=t, exact=True)

            def snap(name):
                p.screenshot(path=str(out / (name + ".png")))

            go("/")
            for w, h in [(1920, 1080), (1440, 900), (1366, 768), (768, 1024), (390, 844)]:
                p.set_viewport_size({"width": w, "height": h})
                for theme in ["light", "dark"]:
                    if p.locator("html").get_attribute("data-theme") != theme:
                        button("切换主题").click()
                    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
                    snap(f"home-{w}-{theme}")
            p.set_viewport_size({"width": 1440, "height": 900})
            button("切换主题").click()
            button("搜索").click()
            p.get_by_placeholder("输入标题、标签或关键词…").fill("二分")
            p.get_by_role("button", name="二分查找的边界笔记").click()
            p.get_by_role("heading", name="区间约定").wait_for()
            go("/workspace")
            pw = token_urlsafe(22)
            p.locator("input[type=password]").fill(pw)
            button("创建并进入").click()
            p.get_by_role("heading", name="学习概览").wait_for()
            p.reload()
            p.get_by_role("heading", name="学习概览").wait_for()
            snap("dashboard")
            go("/workspace/library")
            p.get_by_role("button", name="＋ 新建内容").click()
            p.get_by_label("标题", exact=True).fill("浏览器验证笔记")
            cm = p.locator(".cm-content")
            cm.fill(
                "## 验证章节\n\n| A | B |\n|---|---|\n|1|2|\n\n$x^2$\n\n```python\nprint(1)\n```\n\n```mermaid\ngraph TD\n A-->B\n```"
            )
            p.get_by_label("公开标题与正文").check()
            snap("editor")
            button("保存内容").click()
            p.get_by_role("heading", name="浏览器验证笔记").wait_for()
            go("/collection/note")
            p.get_by_role("link", name="浏览器验证笔记", exact=False).click()
            p.get_by_role("heading", name="验证章节").wait_for()
            assert p.locator("table").count() == 1
            go("/workspace/practice")
            p.get_by_label("刷题模式").select_option("exam")
            button("开始新一轮").click()
            p.get_by_label("我的回答").fill("共享地址空间")
            button("专注刷题").click()
            p.keyboard.press("Space")
            snap("practice")
            button("回答困难").wait_for()
            p.keyboard.press("2")
            p.get_by_role("heading", name="自测总结").wait_for()
            p.keyboard.press("Escape")
            p.get_by_text("刚才这道题下次复习时间为", exact=False).wait_for()
            go("/workspace/plans")
            p.get_by_label("类型").select_option("长期")
            p.get_by_label("名称", exact=True).fill("长期学习")
            button("添加").click()
            p.get_by_role("heading", name="长期学习").wait_for()
            p.get_by_label("类型").select_option("任务")
            p.get_by_label("名称", exact=True).fill("学习任务")
            p.get_by_label("关联计划").select_option(label="长期学习")
            button("添加").click()
            box = p.get_by_role("checkbox", name="学习任务", exact=False)
            box.click()
            p.wait_for_function("document.querySelector('.task input:checked') !== null")
            go("/workspace/imports")
            file = Path(tmp) / "questions.png"
            im = Image.new("RGB", (1100, 230), "white")
            draw = ImageDraw.Draw(im)
            fontpath = subprocess.check_output(["fc-match", "-f", "%{file}", "Noto Sans CJK SC"]).decode()
            font = ImageFont.truetype(fontpath, 42)
            draw.text((25, 30), "1. 什么是 TCP 连接？", font=font, fill="black")
            draw.text((25, 115), "2. Explain Linux threads.", font=font, fill="black")
            im.save(file)
            p.get_by_label("上传资料").set_input_files(str(file))
            p.get_by_label("校对文本").wait_for(timeout=120000)
            raw = p.get_by_label("校对文本").input_value()
            assert "TCP" in raw and "Linux" in raw, raw
            snap("ocr")
            button("生成导入预览").click()
            button("确认入库").click()
            p.get_by_text("已导入", exact=False).first.wait_for()
            go("/workspace/settings")
            p.get_by_label("站点名称").fill("验收手记")
            button("保存站点设置").click()
            p.get_by_text("站点设置已保存").wait_for()
            anon = browser.new_context()
            a = anon.new_page()
            a.goto(root)
            a.get_by_role("link", name="验收手记", exact=False).first.wait_for()
            assert a.request.get(root + "/api/admin/jobs").status == 401
            go("/workspace")
            button("退出登录").click()
            p.get_by_label("管理员密码").fill(pw)
            button("登录").click()
            p.get_by_role("heading", name="学习概览").wait_for()
            go("/workspace/categories")
            p.get_by_label("分类名称").fill("浏览器分类")
            button("添加分类").click()
            button("浏览器分类").wait_for()
            go("/workspace/library")
            for kind, title in [
                ("面试八股", "线程调度验证"),
                ("算法手记", "二分边界验证"),
                ("面试复盘", "面试复盘验证"),
            ]:
                button(kind).click()
                button("＋ 新建内容").click()
                p.get_by_label("标题", exact=True).fill(title)
                p.get_by_label("分类", exact=True).select_option(label="浏览器分类")
                p.locator(".cm-content").fill("## 学习记录\n算法边界与学习感悟。")
                p.get_by_text("更多字段与排序").click()
                if kind == "面试八股":
                    p.get_by_label("口述版答案").fill("用自己的话介绍")
                    p.get_by_label("高频追问").fill("下一步如何验证？")
                if kind == "算法手记":
                    p.get_by_label("解法一").fill("线性扫描")
                    p.get_by_label("解法二").fill("二分查找")
                if kind == "面试复盘":
                    p.get_by_label("实际提问").fill("复盘转换的问题")
                button("保存内容").click()
                p.get_by_role("heading", name=title).wait_for()
            p.get_by_role("button", name="加入学习任务").first.click()
            p.get_by_role("button", name="转为八股题").first.click()
            button("保存内容").click()
            button("技术笔记").click()
            record = p.locator(".record").filter(has_text="浏览器验证笔记")
            record.get_by_role("button", name="编辑").click()
            p.locator(".cm-content").fill("修改后的内容")
            button("保存内容").click()
            record.get_by_role("button", name="编辑").click()
            p.get_by_text("版本历史", exact=False).click()
            p.get_by_role("button", name="恢复 ", exact=False).first.click()
            with p.expect_download():
                button("导出 Markdown").click()
            button("保存内容").click()
            record.get_by_role("button", name="编辑").wait_for()
            go("/workspace/settings")
            with p.expect_download() as saved:
                p.get_by_role("link", name="完整备份").click()
            backup = Path(tmp) / "real-backup.zip"
            saved.value.save_as(backup)
            p.once("dialog", lambda d: d.accept())
            p.get_by_label("从备份恢复").set_input_files(backup)
            p.get_by_label("管理员密码").fill(pw)
            button("登录").click()
            p.get_by_role("heading", name="站点管理").wait_for()
            go("/workspace/library")
            p.get_by_role("heading", name="浏览器验证笔记").wait_for()
            for w, h in [(1440, 900), (390, 844)]:
                p.set_viewport_size({"width": w, "height": h})
                for section in [
                    "workspace",
                    "workspace/library",
                    "workspace/practice",
                    "workspace/plans",
                    "workspace/imports",
                    "workspace/settings",
                    "workspace/categories",
                    "workspace/analytics",
                    "collection/project",
                    "collection/blog",
                    "about",
                ]:
                    go("/" + section)
                    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), (w, section)
                    snap(section.replace("/", "-") + "-" + str(w))
            # Optional local acceptance for a user-supplied book. Keep its pages out of traces.
            private_pdf = os.getenv("FOLIO_PRIVATE_PDF")
            context.tracing.stop(path=str(out / "workflow-trace.zip"))
            if not private_pdf:
                # CI exercises the same end-to-end path with an original multi-page fixture.
                sheet = context.new_page()
                sheet.set_content(
                    "<style>p{font:12pt sans-serif}h2{font:18pt sans-serif}</style>"
                    "<h2>1. Alpha fixture</h2><p>First answer</p>"
                    "<p style='break-before:page'>Continued answer</p><h2>2. Beta fixture</h2><p>Second answer</p>"
                )
                private_pdf = str(Path(tmp) / "fixture.pdf")
                sheet.pdf(path=private_pdf)
                sheet.close()
            go("/workspace/imports")
            p.get_by_label("上传资料").set_input_files(private_pdf)
            p.get_by_label("校对文本").wait_for(timeout=240000)
            button("生成导入预览").click()
            count = int(p.get_by_text("条候选", exact=False).inner_text().split()[0])
            assert count > 0
            if button("下一页").is_enabled():
                button("下一页").click()
                button("上一页").click()
            p.get_by_label("标签", exact=True).fill("isolated-import")
            with p.expect_response(
                lambda r: "/api/admin/import/" in r.url and r.request.method == "POST"
            ) as submitted:
                button("确认入库").click()
            ids = submitted.value.json()["ids"]
            assert len(ids) == len(set(ids)) == count
            req = context.request

            def snapshot():
                result = req.get(root + "/api/admin/backup")
                assert result.ok
                blob = result.body()
                with zipfile.ZipFile(io.BytesIO(blob)) as zip_file:
                    return blob, json.loads(zip_file.read("data.json"))

            _, dataset = snapshot()
            bank = [r for r in dataset["content"] if r["id"] in set(ids)]
            metadata = [json.loads(r["meta"]) for r in bank]
            assert len(metadata) == count
            pages = len(PdfReader(private_pdf).pages)
            if not os.getenv("FOLIO_PRIVATE_PDF"):
                assert [(m["page"], m["end_page"]) for m in metadata] == [(1, 2), (2, 2)]
            source = metadata[0]["source_file"]
            sha = hashlib.sha256(Path(private_pdf).read_bytes()).hexdigest()
            assert all(not r["public"] for r in bank)
            assert all(
                m["source_file"] == source and 1 <= m["page"] <= m["end_page"] <= pages for m in metadata
            )
            assert hashlib.sha256(req.get(root + f"/api/admin/files/{source}").body()).hexdigest() == sha
            assert a.request.get(root + f"/api/admin/files/{source}").status == 401
            assert a.request.get(root + f"/api/public/items/{ids[0]}").status == 404
            assert not a.request.get(root + "/api/public/items?q=isolated-import").json()
            go("/workspace/practice")
            p.get_by_label("刷题模式").select_option("exam")
            p.get_by_label("题量").fill("1")
            p.get_by_label("标签", exact=True).fill("isolated-import")
            button("开始新一轮").click()
            p.get_by_label("我的回答").fill("Private test response")
            button("查看答案").click()
            button("基本掌握").click()
            p.get_by_role("heading", name="自测总结").wait_for()
            blob, before = snapshot()
            assert any(r["item"] in ids and r["rating"] == 3 for r in before["reviews"])
            result = req.post(
                root + "/api/admin/restore?confirmed=true",
                headers={"X-Folio": "1"},
                multipart={"file": {"name": "isolated.zip", "mimeType": "application/zip", "buffer": blob}},
            )
            assert result.ok
            assert req.get(root + "/api/admin/items").status == 401
            go("/workspace/practice")
            p.get_by_label("管理员密码").fill(pw)
            button("登录").click()
            p.get_by_role("heading", name="自测总结").wait_for()
            assert snapshot()[1] == before
            print(
                f"Full import round-trip: {count} private cards, {sum(m['end_page'] > m['page'] for m in metadata)} cross-page; source digest, ratings, scheduling and all backed-up tables matched.",
                flush=True,
            )
            p.emulate_media(reduced_motion="reduce")
            go("/")
            p.keyboard.press("Control+k")
            assert p.locator("dialog").is_visible()
            p.keyboard.press("Escape")
            assert not errors, errors
            print("Chromium", browser.version, "passed; OCR:", raw)
            browser.close()
        finally:
            server.terminate()
            server.wait(timeout=20)


if __name__ == "__main__":
    run()
