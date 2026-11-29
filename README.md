# 山序 · Field Notes

本地运行的个人主页、Markdown 知识库与面试学习工作台。公开区域展示已发布的文章、项目和手记，私有工作台用于维护题库、练习回忆、OCR 校对、学习计划与统计。首次启动附带可编辑的原创示例，个人资料由管理员填写。

## Windows 11 + WSL2 启动

在 WSL2 的 Linux 文件系统内克隆仓库。准备 Python 3.12（含 venv）、Node.js 24、npm、Git。推荐安装 Noto CJK 字体，机器无需 GPU。首次安装需要联网下载软件包和随 RapidOCR wheel 分发的模型。核心页面、公式、Mermaid、OCR 和复习均在本机运行。

```bash
git clone https://github.com/shaxiaoguang123/github-home3.git
cd github-home3
bash scripts/install.sh
bash scripts/start.sh
```

打开 **http://127.0.0.1:8000**，进入「工作台」，设置至少 10 字符的管理员密码。初始化后仍可从首页匿名阅读。在终端按 Ctrl+C 停止。生产模式单进程运行；指定端口可执行 `PORT=8090 bash scripts/start.sh`。运行数据默认在仓库下的 `data/`，可通过 `FOLIO_DATA` 指定绝对目录。WSL2 和 macOS 的独立机器兼容性尚需实机验证，本次测试使用 Linux x86_64。

## 日常操作

| 操作 | 入口与结果 |
|---|---|
| 维护首页 | 工作台 → 站点管理。设置名称、简介、头像、关于我、联系方式、主题与公开模块，保存后用匿名窗口核对。 |
| 写文章、项目或笔记 | 内容与题库 → 选择栏目 → 新建内容。CodeMirror 支持编辑、分栏、预览和全屏。Ctrl/Cmd+S 保存，有标题的修改自动暂存为私有草稿。已有文档可从版本历史恢复后另存。 |
| 整理面试题 | 在「知识分类」维护目录，在「面试八股」填写题目标题、标准答案、口述答案及追问。勾选多条记录可批量移动。 |
| 从资料录题 | 资料导入 → 上传 PDF、图片或 UTF-8 文本 → 等待后台处理 → 对照原件校对 → 拆题预览 → 修改标题、正文及来源页 → 确认入库。同名记录跳过，原始文件与识别结果保留。默认私有。 |
| 刷八股 | 主动回忆 → 选择模式、分类及题量 → 作答 → 查看答案 → 评分。刷新后恢复当前题，FSRS 更新下一次到期时间。 |
| 安排学习 | 建立长期计划、短期子计划和关联任务，完成后在学习概览查看今日待办与活动热力图。专注计时跨刷新保留。 |
| 复盘面试 | 面试复盘 → 新建内容 → 更多字段。已保存的复盘可转为八股题或生成学习任务。 |
| 备份及迁移 | 站点管理 → 完整备份。当前备份格式为 v2，可恢复 v1 备份。ZIP 含文档、附件、配置、密码哈希和学习历史，请私下保存。恢复时选择 ZIP 并明确确认，原数据会先备份至运行目录下的 backups；成功后重新登录。 |
| 导出 | 单篇编辑页可导出 Markdown；站点管理支持 Markdown 合集、JSON、复习记录 CSV。 |

## 开发与复验

```bash
source .venv/bin/activate
bash scripts/dev.sh
# 生产构建
(cd frontend && npm run build)
# 浏览器测试所需环境；Linux 安装 fontconfig 和 fonts-noto-cjk
python -m playwright install --with-deps chromium
bash scripts/test.sh
# 可选：验证扫描 PDF、低清图片、混排 OCR 和 1000 题查询
python -m pip install reportlab
PYTHONPATH=. python tests/media_check.py
PYTHONPATH=. python tests/benchmark.py
# 离线备份到尚不存在的文件
python -m scripts.backup /tmp/my-folio-backup.zip
```

开发前端默认 5173，后端默认 8000。已有兼容 Chromium 可设置 `CHROME_BIN`。浏览器测试会在临时目录创建独立数据库，以真实页面完成操作，截图和 trace 默认保存在忽略提交的 `test-results/`。Trace 可能包含测试会话和表单，勿公开上传。后端 API 文档位于运行地址的 `/docs`。

## 实现与验收

前端为 React、TypeScript、Vite、React Router、Tailwind CSS、Motion、CodeMirror、react-markdown、KaTeX 和 Mermaid。后端通过 FastAPI 提供同源 API，用 SQLAlchemy 管理 SQLite 连接，Alembic 执行迁移。FTS5 trigram 搜索配合短词回退。OCR 在独立 CPU 进程运行，模型随 RapidOCR-ONNXRuntime 软件包安装。

[开发约定](AGENTS.md) · [任务状态](TASKS.md) · [功能验收](docs/testing/ACCEPTANCE.md) · [浏览器验证](docs/testing/BROWSER_TEST_REPORT.md) · [视觉审查](docs/testing/VISUAL_REVIEW.md)

较长的文字型题库支持至 320 页。导入器根据样本页的正文字号识别章节和编号题目，校对时可选择「按题目版式」。候选题以每页 10 条展示，核对后再确认入库。PDF 页码可以调整。若某页文字层错误，可在校对页指定来源页并重新 OCR；系统为这次操作创建独立任务，保留原始校对结果。

忘记管理员密码时，在本机虚拟环境运行 `python -m scripts.reset_admin`。在「学习统计」可以按知识分类和日期范围查看复习次数、独立题数、遗忘与困难次数和专注分钟。

专注刷题时，按空格揭示答案，按 1 至 4 评分，按 Esc 退出专注视图。在回答框中仍可正常输入空格和数字。面试自测结束后，可逐题展开查看自己的回答与评级。
