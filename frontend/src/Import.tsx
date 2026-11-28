import { layoutQuestions, locateEntries } from "./numbered";
import { useEffect, useState } from "react";
import { api, useData, notify, splitText, type Cat } from "./lib";
const names: Record<string, string> = {
  queued: "等待处理",
  running: "识别中",
  ready: "等待校对",
  imported: "已入库",
  cancelled: "已取消",
  failed: "识别失败",
};
export default function Import({ cats }: { cats: Cat[] }) {
  const jobs = useData<any[]>("admin/jobs", []),
    [id, si] = useState(0),
    [text, st] = useState(""),
    [mode, sm] = useState("按编号"),
    [entries, se] = useState<
      {
        title: string;
        body: string;
        page?: number;
        end_page?: number;
        section?: string;
        number?: number;
      }[]
    >([]),
    [tags, sg] = useState(""),
    [category, sc] = useState(""),
    [separator, setSeparator] = useState("---"),
    [selection, setSelection] = useState(""),
    [sourcePage, setPage] = useState(1),
    [zoom, setZoom] = useState(false),
    [busy, sb] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(0);
  const job = jobs.value.find((j) => j.id === id);
  useEffect(() => {
    if (!jobs.value.some((j) => ["running", "queued"].includes(j.status)))
      return;
    const t = setTimeout(jobs.reload, 800);
    return () => clearTimeout(t);
  }, [jobs.value]);
  useEffect(() => {
    st(job?.corrected || "");
    if (job?.corrected)
      sm(/^### /m.test(job.corrected) ? "按题目版式" : "按编号");
    setPage(1);
    se([]);
    setPreviewIndex(0);
  }, [id, job?.status]);
  async function upload(file: File) {
    sb(true);
    try {
      const f = new FormData();
      f.append("file", file);
      const r = await api("admin/files", "POST", f);
      si(r.id);
      jobs.reload();
      notify(r.duplicate ? "已打开已有导入记录" : "已加入识别队列");
    } finally {
      sb(false);
    }
  }
  return (
    <>
      <small>IMPORT STUDIO</small>
      <h1>资料导入</h1>
      <label
        className="drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files[0]) void upload(e.dataTransfer.files[0]);
        }}
      >
        <strong>{busy ? "正在上传…" : "选择或拖入资料"}</strong>
        <span>
          PDF、PNG、JPEG、WebP、TXT、Markdown · 最大 16 MB，PDF 最多 320 页
        </span>
        <input
          type="file"
          aria-label="上传资料"
          accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md"
          disabled={busy}
          onChange={(e) => {
            if (e.target.files?.[0]) void upload(e.target.files[0]);
            e.target.value = "";
          }}
        />
      </label>
      {jobs.value.map((j) => (
        <button className="result" key={j.id} onClick={() => si(j.id)}>
          {j.name}
          <small>
            {names[j.status]} · {JSON.parse(j.pages).length} 页
          </small>
        </button>
      ))}
      {job && (
        <section className="sheet">
          <h2>{job.name}</h2>
          <p>
            {names[job.status]} {job.error}
          </p>
          {["running", "queued", "failed", "cancelled"].includes(
            job.status,
          ) && (
            <button
              onClick={async () => {
                await api(
                  "admin/jobs/" +
                    id +
                    "/" +
                    (["failed", "cancelled"].includes(job.status)
                      ? "retry"
                      : "cancel"),
                  "POST",
                );
                jobs.reload();
              }}
            >
              {["failed", "cancelled"].includes(job.status)
                ? "重新识别"
                : "取消任务"}
            </button>
          )}
          {["ready", "imported"].includes(job.status) && (
            <>
              <a
                target="_blank"
                rel="noreferrer"
                href={"/api/admin/files/" + job.file}
              >
                打开原文件 ↗
              </a>
              {job.mime === "application/pdf" && (
                <button
                  onClick={async () => {
                    const r = await api(
                      "admin/recognize/" + id + "/" + sourcePage,
                      "POST",
                    );
                    si(r.id);
                    jobs.reload();
                    notify("已新建识别任务，原校对记录已保留");
                  }}
                >
                  重新 OCR 第 {sourcePage} 页
                </button>
              )}
              <details>
                <summary>原始识别结果</summary>
                {JSON.parse(job.pages).map((p: any) => (
                  <div key={p.page}>
                    <small>
                      第 {p.page} 页 · {p.method}
                    </small>
                    <pre>{p.text}</pre>
                    {p.blocks.map((b: any, i: number) => (
                      <small key={i}>
                        {b.text} · {Math.round(b.confidence * 100)}%　
                      </small>
                    ))}
                  </div>
                ))}
              </details>
              <div className="proof">
                <div>
                  {job.mime.startsWith("image/") ? (
                    <button
                      className="proof-image"
                      onClick={() => setZoom(!zoom)}
                    >
                      <img
                        style={{
                          width: zoom ? "160%" : "100%",
                          maxWidth: zoom ? "none" : "100%",
                        }}
                        src={"/api/admin/files/" + job.file}
                        alt="原始图片，点击缩放"
                      />
                    </button>
                  ) : job.mime === "application/pdf" ? (
                    <iframe
                      title="PDF 原页"
                      src={
                        "/api/admin/files/" + job.file + "#page=" + sourcePage
                      }
                    />
                  ) : (
                    <pre>{JSON.parse(job.pages)[sourcePage - 1]?.text}</pre>
                  )}
                  <label>
                    来源页
                    <select
                      value={sourcePage}
                      onChange={(e) => setPage(Number(e.target.value))}
                    >
                      {JSON.parse(job.pages).map((x: any) => (
                        <option key={x.page}>{x.page}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  校对文本
                  <textarea
                    onSelect={(e) => {
                      const el = e.currentTarget;
                      setSelection(
                        el.value.slice(el.selectionStart, el.selectionEnd),
                      );
                    }}
                    rows={9}
                    value={text}
                    readOnly={job.status !== "ready"}
                    onChange={(e) => st(e.target.value)}
                  />
                </label>
              </div>
              {job.status === "ready" && (
                <>
                  <div className="toolbar">
                    <button
                      onClick={async () => {
                        await api("admin/jobs/" + id, "PUT", { text });
                        notify("校对版本已保存");
                      }}
                    >
                      保存校对
                    </button>
                    <select value={mode} onChange={(e) => sm(e.target.value)}>
                      {[
                        "按题目版式",
                        "按编号",
                        "按标题",
                        "按问答",
                        "整篇笔记",
                        "自定义分隔符",
                        "使用选区",
                      ].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                    {mode === "自定义分隔符" && (
                      <input
                        aria-label="自定义分隔符"
                        value={separator}
                        onChange={(e) => setSeparator(e.target.value)}
                      />
                    )}
                    <button
                      onClick={() => {
                        const parts =
                          mode === "按题目版式"
                            ? layoutQuestions(text)
                            : mode === "自定义分隔符" && separator
                              ? text
                                  .split(separator)
                                  .flatMap((x) => splitText(x, "按标题"))
                              : splitText(
                                  mode === "使用选区" ? selection : text,
                                  mode,
                                );
                        setPreviewIndex(0);
                        se(
                          locateEntries(
                            parts,
                            JSON.parse(job.pages),
                            sourcePage,
                          ),
                        );
                      }}
                    >
                      生成导入预览
                    </button>
                  </div>
                  {entries.length > 0 && (
                    <>
                      <h3>导入预览</h3>
                      <div className="toolbar">
                        <small>
                          {entries.length} 条候选 · 第{" "}
                          {Math.min(
                            previewIndex,
                            Math.floor((entries.length - 1) / 10),
                          ) + 1}{" "}
                          / {Math.ceil(entries.length / 10)} 页
                        </small>
                        <button
                          disabled={previewIndex <= 0}
                          onClick={() =>
                            setPreviewIndex(
                              Math.max(
                                0,
                                Math.min(
                                  previewIndex,
                                  Math.floor((entries.length - 1) / 10),
                                ) - 1,
                              ),
                            )
                          }
                        >
                          上一页
                        </button>
                        <button
                          disabled={(previewIndex + 1) * 10 >= entries.length}
                          onClick={() => setPreviewIndex(previewIndex + 1)}
                        >
                          下一页
                        </button>
                      </div>
                      {entries.map(
                        (v, i) =>
                          Math.floor(i / 10) ===
                            Math.min(
                              previewIndex,
                              Math.floor((entries.length - 1) / 10),
                            ) && (
                            <div key={i}>
                              {v.section && (
                                <small>
                                  {v.section} · 原题 {v.number} · 第 {v.page}–
                                  {v.end_page ?? v.page} 页
                                </small>
                              )}
                              <label>
                                标题
                                <input
                                  value={v.title}
                                  onChange={(e) =>
                                    se(
                                      entries.map((x, n) =>
                                        i === n
                                          ? { ...x, title: e.target.value }
                                          : x,
                                      ),
                                    )
                                  }
                                />
                              </label>
                              <label>
                                来源页码
                                <input
                                  type="number"
                                  min={1}
                                  value={v.page || 1}
                                  onChange={(e) =>
                                    se(
                                      entries.map((x, n) =>
                                        i === n
                                          ? {
                                              ...x,
                                              page: Number(e.target.value),
                                            }
                                          : x,
                                      ),
                                    )
                                  }
                                />
                              </label>
                              {i > 0 && (
                                <div className="toolbar">
                                  <button
                                    onClick={() => {
                                      const a = [...entries];
                                      [a[i - 1], a[i]] = [a[i], a[i - 1]];
                                      se(a);
                                    }}
                                  >
                                    上移
                                  </button>
                                  <button
                                    onClick={() =>
                                      se(
                                        entries.flatMap((x, n) =>
                                          n === i
                                            ? []
                                            : n === i - 1
                                              ? [
                                                  {
                                                    ...x,
                                                    body:
                                                      x.body +
                                                      "\n" +
                                                      v.title +
                                                      "\n" +
                                                      v.body,
                                                  },
                                                ]
                                              : [x],
                                        ),
                                      )
                                    }
                                  >
                                    并入上一条
                                  </button>
                                </div>
                              )}
                              <label>
                                正文
                                <textarea
                                  value={v.body}
                                  onChange={(e) =>
                                    se(
                                      entries.map((x, n) =>
                                        i === n
                                          ? { ...x, body: e.target.value }
                                          : x,
                                      ),
                                    )
                                  }
                                />
                              </label>
                              <button
                                onClick={() =>
                                  se(entries.filter((_, n) => n !== i))
                                }
                              >
                                移除此条
                              </button>
                            </div>
                          ),
                      )}
                      <label>
                        标签
                        <input
                          value={tags}
                          onChange={(e) => sg(e.target.value)}
                        />
                      </label>
                      <label>
                        分类
                        <select
                          value={category}
                          onChange={(e) => sc(e.target.value)}
                        >
                          <option value="">未分类</option>
                          {cats.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        className="primary"
                        onClick={async () => {
                          const r = await api("admin/import/" + id, "POST", {
                            entries,
                            kind: mode === "整篇笔记" ? "note" : "question",
                            tags,
                            category: Number(category) || null,
                            corrected: text,
                          });
                          notify(
                            "已导入 " + r.ids.length + " 条，重复标题自动跳过",
                          );
                          jobs.reload();
                        }}
                      >
                        确认入库
                      </button>
                    </>
                  )}
                </>
              )}
            </>
          )}
        </section>
      )}
    </>
  );
}
