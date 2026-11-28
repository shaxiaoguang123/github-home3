# 动效

首页文字分段进入，Motion 控制透明度与位移，字符错开 40ms。地图路线使用 SVG 虚线位移。菜单从上方 7px 淡入；阅读进度使用 scaleX 和左侧原点。按钮和条目的颜色反馈约 160ms，位移约 180ms。高频编辑操作直接生效。

全站 MotionConfig 尊重系统减少动态效果；站点管理可选低动态。CSS 的 prefers-reduced-motion 同步缩短过渡。主题变化和交互状态由 React 管理，原生 dialog 负责焦点约束、Escape 和键盘操作。未完成动效列于验收表。
