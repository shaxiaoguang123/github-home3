# 技术选型

| 能力 | 实现和比较 |
|---|---|
| 知识管理 | CodeMirror 6 提供文本编辑、查找替换与撤销栈。react-markdown 将原文渲染为 React 元素，GFM、KaTeX、Mermaid 分别处理结构化内容。保留 Markdown 原文与版本，便于导出。 |
| 复习 | Py-FSRS 6.3.3 的 Scheduler.review_card 返回新卡片和 ReviewLog。服务端在同一事务保存两者并推进会话。新卡和到期卡都能进入复习。 |
| OCR | 采用 RapidOCR ONNX CPU 包，模型随 wheel 提供。本环境实测中英混排图片、扫描 PDF 和模糊图片。pypdf 先读取每页文本，无可靠文字时才用 PDFium 渲染。未完成 PaddleOCR 同机速度与准确率对照。 |
| 存储 | SQLite WAL、外键和 BEGIN IMMEDIATE 适合本地单管理员。FTS5 trigram 索引随内容写入更新，少于三个字符走受控子串匹配。JSON 配置和文档扩展字段减少为不同笔记类型重复建表。 |
| 备份 | 受控表集合与附件字节序列化到带 SHA-256 清单的 ZIP，按白名单字段重建记录。恢复前自动快照，失败回滚。 |
| 测试 | FastAPI TestClient 检查 API，Vitest 检查拆题与 Markdown 组件。Playwright 启动临时 SQLite 数据库与真实 Uvicorn，不替换后端响应。 |
