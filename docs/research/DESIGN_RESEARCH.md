# 视觉调研与采用理由

| 参考 | 实际阅读 | 实现观察与取舍 |
|---|---|---|
| [EXIST-D](https://github.com/EXIST-D/exist-d.github.io) | DESIGN.md、src/styles/global.css | CSS 将 paper、text、line、accent、shadow 拆成语义变量，设计文档描述按宽度切换文章侧栏。山序采用纸色与统一变量，用自己绘制的地形图替代个人头像主视觉。 |
| [Shiro](https://github.com/Innei/Shiro) | apps/web/src/app/[locale]/(home)/page.tsx、LICENSE | Next 首页从聚合配置读取站点与用户资料并构建 Blog/ItemList 结构化信息；同时注册推送 worker。山序沿用配置驱动的个人介绍，省去订阅与推送服务。许可证为 AGPL 并附额外条款，未复制实现。 |
| [Nim](https://github.com/ibelick/nim) | app/page.tsx、package.json | 主页把项目、文章、工作经历数据与展示分离，使用动画容器分批展示各节。本站管理员可编辑内容，配置与文章存放在数据库。 |
| [Linear](https://linear.app) | 公开首页 | Workspace、Favorites、活动和状态的布局给出明确层级。私有页面使用窄侧栏和行列表，保留键盘搜索入口。 |
| [antfu.me](https://github.com/antfu/antfu.me) | src/main.ts | ViteSSG、路由滚动管理、Pinia 和 Markdown 主题用于内容站。本站有本地工作台与会话，使用 SPA 加同源 API。 |

访问结果、页面标题及不可访问页面见 VISITS.md。图形、中文文案、示例与界面代码均为独立编写。
