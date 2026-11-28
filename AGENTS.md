# 维护山序

本项目服务个人长期学习。公开页面、学习工作台和内容管理使用同一套 FastAPI、SQLite 和 React 应用。核心状态保存在数据库；localStorage 仅用于主题偏好。

- 改动内容类型时同步检查 backend/db.py、API 的 Item、前端 lib.ts、Editor.tsx、公开筛选及备份格式。
- 修改数据库结构请添加新的 Alembic revision，并测试从旧版初始化数据升级。事务内维护索引、版本、级联与审计行为。
- 私有操作均挂载在带管理员依赖的路由；公开列表、详情及搜索使用统一的模块与内容过滤。不要将学习记录、口述答案、原件附件混入公开响应。
- 登录凭据、数据库、模型、真实文档和浏览器 trace 不进 Git。演示数据应清晰标为示例。
- Markdown 保存原文，渲染沿用 Reader。保持外部图片主动打开，Mermaid 使用严格模式。处理新附件类型时验证内容并限制尺寸。
- 视觉规则见 DESIGN.md，动效见 MOTION.md。新增页面检查桌面、390px、键盘操作、两种主题与减少动态效果。
- 使用 scripts/install.sh 和 scripts/start.sh 复现，使用 scripts/test.sh 跑静态检查、单元测试、真实浏览器测试。OCR 与性能复测入口见 README。
- 每个功能提交记录目的；修改公开过滤、复习调度、导入状态或恢复流程需加入相应回归验证。已知不足见 docs/testing/ACCEPTANCE.md。
