# 动效源码笔记

Nim 的 app/page.tsx 定义 VARIANTS_CONTAINER 和 VARIANTS_SECTION，容器错开 0.15s，区块初态带 20px 位移与 blur(8px)。该页面还引入 Magnetic、Spotlight 和 MorphingDialog。本项目将首页动作限制在文字和路线，表单区域无模糊过渡。

Motion Primitives 的 components/core/text-effect.tsx 将词、字和行作为不同分段方式，以容器及子项 variants 管理速度和触发状态。中文首屏按字分段；高频题目和表单不逐字显示。该仓库 LICENCE.md 为 MIT。本项目直接使用 Motion 包并编写组件。

MotionConfig 控制系统低动态设置；原生浏览器对话框负责焦点和 Escape。滚动进度使用动态值驱动单轴缩放。调研参考与实现项分别见 DESIGN_RESEARCH.md 和根目录 MOTION.md。
