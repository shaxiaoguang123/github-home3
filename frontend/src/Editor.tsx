import { useState, useEffect } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { markdown } from "@codemirror/lang-markdown";
import Reader from "./Reader";
import {
  api,
  useData,
  notify,
  download,
  kinds,
  type Item,
  type Cat,
} from "./lib";
const fields: Record<string, string[]> = {
  question: [
    "题目正文",
    "口述版答案",
    "原理解释",
    "高频追问",
    "代码示例",
    "易错点",
    "学习笔记",
    "面试频率",
    "熟练度",
  ],
  algorithm: [
    "题目链接",
    "题号",
    "解法一",
    "解法二",
    "时间复杂度",
    "空间复杂度",
    "边界条件",
    "常见错误",
    "学习感悟",
  ],
  interview: [
    "公司",
    "岗位",
    "日期",
    "轮次",
    "结果",
    "实际提问",
    "我的回答",
    "技术薄弱点",
    "后续计划",
  ],
  project: ["GitHub", "在线体验", "项目状态"],
  blog: [],
  note: [],
  roadmap: [],
};
export default function Editor({
  item,
  cats,
  close,
}: {
  item: Item;
  cats: Cat[];
  close: () => void;
}) {
  const [v, set] = useState(item),
    [mode, sm] = useState("分栏"),
    [full, sf] = useState(false),
    [dirty, sd] = useState(false),
    [busy, sb] = useState(false);
  const draftPath = "admin/draft/" + (item.id || "new-" + item.kind);
  const [draft, setDraft] = useState<Item | null>(null);
  useEffect(() => {
    let live = true;
    api(draftPath).then((x) => {
      if (live) setDraft(x);
    });
    return () => {
      live = false;
    };
  }, [draftPath]);
  useEffect(() => {
    if (!dirty || !v.title.trim()) return;
    const t = setTimeout(() => {
      void api(draftPath, "PUT", { document: v });
    }, 900);
    return () => clearTimeout(t);
  }, [dirty, v, draftPath]);
  const history = useData<any[]>("admin/items/" + item.id + "/versions", []);
  function patch(p: Partial<Item>) {
    set((x) => ({ ...x, ...p }));
    sd(true);
  }
  function meta(k: string, s: any) {
    patch({ meta: { ...v.meta, [k]: s } });
  }
  useEffect(() => {
    function leave(e: BeforeUnloadEvent) {
      if (dirty) e.preventDefault();
    }
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [dirty]);
  async function save() {
    if (busy || !v.title.trim()) return;
    sb(true);
    try {
      await api(
        "admin/items" + (v.id ? "/" + v.id : ""),
        v.id ? "PUT" : "POST",
        v,
      );
      await api(draftPath, "DELETE");
      sd(false);
      notify("已保存");
      close();
    } finally {
      sb(false);
    }
  }
  async function attach(file: File) {
    const f = new FormData();
    f.append("file", file);
    const r = await api("admin/files?extract=false", "POST", f);
    patch({
      body:
        v.body +
        "\n\n" +
        (file.type.startsWith("image/") ? "!" : "") +
        "[" +
        file.name +
        "](/api/admin/files/" +
        r.file +
        ")",
    });
  }
  return (
    <div
      className={"editor " + (full ? "fullscreen" : "")}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "s") {
          e.preventDefault();
          void save();
        }
      }}
    >
      <div className="section-head">
        <h2>
          {v.id ? "编辑" : "新建"}
          {kinds[v.kind]}
        </h2>
        <button
          onClick={() => {
            if (!dirty || confirm("放弃本次修改？")) close();
          }}
        >
          关闭
        </button>
      </div>
      {draft && (
        <button
          onClick={() => {
            patch({ ...draft, id: item.id });
            setDraft(null);
          }}
        >
          恢复自动保存的草稿
        </button>
      )}
      <label>
        标题
        <input
          value={v.title}
          onChange={(e) => patch({ title: e.target.value })}
        />
      </label>
      <div className="formrow">
        <label>
          标签
          <input
            placeholder="用逗号分隔"
            value={v.tags}
            onChange={(e) => patch({ tags: e.target.value })}
          />
        </label>
        <label>
          分类
          <select
            aria-label="分类"
            value={v.category ?? ""}
            onChange={(e) =>
              patch({ category: Number(e.target.value) || null })
            }
          >
            <option value="">未分类</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          难度
          <select
            value={v.meta.difficulty || "未设置"}
            onChange={(e) => meta("difficulty", e.target.value)}
          >
            {["未设置", "基础", "进阶", "困难"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="toolbar">
        {["编辑", "分栏", "预览"].map((x) => (
          <button
            key={x}
            className={mode === x ? "selected" : ""}
            onClick={() => sm(x)}
          >
            {x}
          </button>
        ))}
        <button onClick={() => sf(!full)}>{full ? "退出全屏" : "全屏"}</button>
        <label className="button">
          插入附件
          <input
            hidden
            type="file"
            onChange={(e) =>
              e.target.files?.[0] && void attach(e.target.files[0])
            }
          />
        </label>
      </div>
      <small>
        {v.kind === "question" ? "标准答案 · Markdown" : "正文 · Markdown"}
      </small>
      <div
        className={"panes " + (mode === "分栏" ? "split" : "")}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          if (e.dataTransfer.files[0]) {
            e.preventDefault();
            void attach(e.dataTransfer.files[0]);
          }
        }}
        onPaste={(e) => {
          if (e.clipboardData.files[0]) {
            e.preventDefault();
            void attach(e.clipboardData.files[0]);
          }
        }}
      >
        {mode !== "预览" && (
          <CodeMirror
            value={v.body}
            extensions={[markdown()]}
            minHeight="240px"
            theme={
              document.documentElement.dataset.theme === "dark"
                ? "dark"
                : "light"
            }
            onChange={(body) => patch({ body })}
          />
        )}{" "}
        {mode !== "编辑" && <Reader body={v.body} />}
      </div>
      <details>
        <summary>更多字段与排序</summary>
        {(fields[v.kind] || []).map((k) => (
          <label key={k}>
            {k}
            <textarea
              value={v.meta[k] || ""}
              onChange={(e) => meta(k, e.target.value)}
            />
          </label>
        ))}
        <label className="check">
          <input
            type="checkbox"
            checked={!!v.meta.pinned}
            onChange={(e) => meta("pinned", e.target.checked)}
          />
          置顶
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={!!v.meta.favorite}
            onChange={(e) => meta("favorite", e.target.checked)}
          />
          收藏
        </label>
      </details>
      <label className="check">
        <input
          type="checkbox"
          checked={!!v.public}
          onChange={(e) => patch({ public: e.target.checked })}
        />
        公开标题与正文
      </label>
      <div className="actions">
        <button
          className="primary"
          disabled={busy || !v.title.trim()}
          onClick={save}
        >
          保存内容
        </button>
        <button onClick={() => download(v.title, v.body)}>导出 Markdown</button>
      </div>
      {history.value.length > 0 && (
        <details>
          <summary>版本历史（{history.value.length}）</summary>
          {history.value.map((h) => (
            <button key={h.id} onClick={() => patch(JSON.parse(h.payload))}>
              恢复 {new Date(h.at).toLocaleString()}
            </button>
          ))}
        </details>
      )}
    </div>
  );
}
