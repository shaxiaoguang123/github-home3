# 源码来源与复用范围

- EXIST-D 与 Nim 在本次检出根目录未发现明确的常规 LICENSE，作为排版和交互研究对象；项目中未拷贝头像、文章、组件或样式文件。
- Shiro 的 LICENSE 指向 ADDITIONAL_TERMS.md；仅阅读首页与许可。
- Motion Primitives 的 LICENCE.md 为 MIT；本项目未引入其组件源码。
- react-markdown 的 index.js 导出默认 Markdown、异步渲染和 defaultUrlTransform。本站使用 npm 包及组件覆写处理图片。pypdfium2 的 src/pypdfium2/raw.py 将底层绑定与辅助 API 分开；本站仅调用公开接口。
- shadcn-ui/ui 的 packages/shadcn/src/index.ts 是命令入口，负责注册 add、build、diff 等命令。当前表单组件为本项目编写。
- 题库仅含原创演示题，未导入外站原题及个人履历。参考站访问记录见 VISITS.md。
