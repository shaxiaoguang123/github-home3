import { useState, useRef, useEffect } from "react";
import { api, useData, notify, today, type Cat } from "./lib";
import Reader from "./Reader";
export function Practice({ cats }: { cats: Cat[] }) {
  const session = useData<any>("admin/practice", null),
    [mode, sm] = useState("random"),
    [count, sn] = useState(20),
    [tag, st] = useState(""),
    [difficulty, sf] = useState(""),
    [category, sc] = useState(""),
    [show, ss] = useState(false),
    [answer, sa] = useState(""),
    [due, sd] = useState(""),
    [busy, sb] = useState(false);
  const s = session.value;
  const [focus, setFocus] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const labels = ["完全忘记", "回答困难", "基本掌握", "熟练掌握"];
  useEffect(() => {
    if (focus) {
      dialog.current?.showModal();
      dialog.current?.focus();
    } else if (dialog.current?.open) {
      dialog.current.close();
      trigger.current?.focus();
    }
  }, [focus]);
  function hotkey(e: React.KeyboardEvent) {
    if (
      e.repeat ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      !s?.item ||
      busy ||
      (e.target as HTMLElement).closest(
        "input,textarea,select,[contenteditable=true]",
      )
    )
      return;
    if (
      e.key === " " &&
      !show &&
      !(e.target as HTMLElement).closest("button")
    ) {
      e.preventDefault();
      ss(true);
    }
    if (show && /^[1-4]$/.test(e.key)) {
      e.preventDefault();
      void rate(Number(e.key));
    }
  }
  async function start() {
    session.set(
      await api("admin/practice", "POST", {
        mode,
        count,
        tag,
        difficulty,
        category: Number(category) || null,
      }),
    );
    ss(false);
    sa("");
  }
  async function rate(rating: number) {
    if (busy) return;
    sb(true);
    try {
      const r = await api("admin/feedback", "POST", {
        session: s.id,
        pos: s.pos,
        rating,
        answer,
      });
      session.set(r.next);
      sd(new Date(r.due).toLocaleString());
      ss(false);
      sa("");
    } finally {
      sb(false);
    }
  }
  const card = s?.item ? (
    <div className="sheet" key={s.pos}>
      <small>
        主动回忆　{s.pos + 1} / {s.total}
      </small>
      <h2>{s.item.title}</h2>
      <Reader body={s.item.meta["题目正文"] || ""} />
      <label>
        我的回答
        <textarea value={answer} onChange={(e) => sa(e.target.value)} />
      </label>
      {show ? (
        <>
          <Reader body={s.item.body || "尚未录入标准答案"} />
          <div className="toolbar">
            {["完全忘记", "回答困难", "基本掌握", "熟练掌握"].map((x, i) => (
              <button disabled={busy} key={x} onClick={() => rate(i + 1)}>
                {x}
              </button>
            ))}
          </div>
        </>
      ) : (
        <button className="primary" onClick={() => ss(true)}>
          查看答案
        </button>
      )}
    </div>
  ) : (
    <div className="empty">
      {s ? "本轮已结束，或当前条件下没有题目。" : "选择分类，开始一轮复习。"}
      {s?.history?.length > 0 && (
        <section>
          <h2>{s.mode === "exam" ? "自测总结" : "本轮复盘"}</h2>
          <p>
            已评 {s.history.length} 题，其中{" "}
            {s.history.filter((r: any) => r.rating >= 3).length}{" "}
            题达到基本掌握。
          </p>
          {s.history.map((r: any, i: number) => (
            <details key={i}>
              <summary>
                {r.title || "已删除的题目"} · {labels[r.rating - 1]}
              </summary>
              <Reader body={r.answer || "未填写口述回答"} />
            </details>
          ))}
        </section>
      )}
    </div>
  );
  return (
    <>
      <h1>主动回忆</h1>
      <div className="formrow">
        <select
          aria-label="刷题模式"
          value={mode}
          onChange={(e) => sm(e.target.value)}
        >
          {Object.entries({
            random: "随机刷题",
            ordered: "顺序刷题",
            exam: "面试自测",
            new: "未学题目",
            due: "到期复习",
            wrong: "错题本",
            favorite: "收藏题目",
          }).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          aria-label="知识分类"
          value={category}
          onChange={(e) => sc(e.target.value)}
        >
          <option value="">全部分类</option>
          {cats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <label>
          题量
          <input
            type="number"
            min={1}
            max={100}
            value={count}
            onChange={(e) => sn(Number(e.target.value))}
          />
        </label>
        <label>
          标签
          <input value={tag} onChange={(e) => st(e.target.value)} />
        </label>
        <label>
          难度
          <select value={difficulty} onChange={(e) => sf(e.target.value)}>
            <option value="">全部</option>
            {["基础", "进阶", "困难"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <button onClick={start}>开始新一轮</button>
      </div>
      <button ref={trigger} disabled={!s?.item} onClick={() => setFocus(true)}>
        专注刷题
      </button>
      {!focus && (
        <section tabIndex={0} onKeyDown={hotkey} aria-label="刷题卡片">
          {card}
        </section>
      )}
      <dialog
        ref={dialog}
        className="focus-practice"
        tabIndex={-1}
        aria-label="专注刷题"
        onCancel={() => setFocus(false)}
        onKeyDown={hotkey}
      >
        <button onClick={() => setFocus(false)}>退出专注</button>
        <small>空格查看答案，数字 1–4 评分，Esc 退出</small>
        {focus && card}
      </dialog>
      {due && <p>刚才这道题下次复习时间为 {due}</p>}
    </>
  );
}
export function Planning({ data, reload }: { data: any; reload: () => void }) {
  const [type, st] = useState("任务"),
    [title, sn] = useState(""),
    [date, sd] = useState(today()),
    [pid, sp] = useState(""),
    [body, sb] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  function edit(row: any, kind: string) {
    setEditing(row.id);
    st(kind);
    sn(row.title);
    sd(row.due);
    sp(String((kind === "任务" ? row.plan : row.parent) || ""));
    sb(row.body);
    window.scrollTo(0, 0);
  }
  async function erase(id: number, kind: string) {
    if (confirm("删除这条记录？")) {
      await api("admin/planning/" + kind + "/" + id, "DELETE");
      reload();
    }
  }
  async function add() {
    await api(
      "admin/" +
        (type === "任务" ? (editing ? "task-details" : "tasks") : "plans") +
        (editing ? "/" + editing : ""),
      editing ? "PUT" : "POST",
      {
        type,
        title,
        due: date,
        parent: Number(pid) || null,
        plan: Number(pid) || null,
        body,
      },
    );
    sn("");
    sb("");
    reload();
    setEditing(null);
    notify(editing ? "已修改" : "已添加");
  }
  return (
    <>
      <h1>计划与任务</h1>
      <form
        className="sheet"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <div className="formrow">
          <label>
            类型
            <select
              disabled={!!editing}
              value={type}
              onChange={(e) => st(e.target.value)}
            >
              {["任务", "长期", "短期"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            名称
            <input
              required
              value={title}
              onChange={(e) => sn(e.target.value)}
            />
          </label>
          <label>
            截止日期
            <input
              type="date"
              required
              value={date}
              onChange={(e) => sd(e.target.value)}
            />
          </label>
        </div>
        <label>
          关联计划
          <select value={pid} onChange={(e) => sp(e.target.value)}>
            <option value="">无</option>
            {data.plans.map((p: any) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          计划说明 / 任务备注
          <textarea value={body} onChange={(e) => sb(e.target.value)} />
        </label>
        <button className="primary">{editing ? "保存修改" : "添加"}</button>
        {editing && (
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              sn("");
              sb("");
            }}
          >
            取消
          </button>
        )}
      </form>
      <h2>学习计划</h2>
      {data.plans.map((p: any) => {
        const tasks = data.tasks.filter((t: any) => t.plan === p.id);
        return (
          <div className="record" key={p.id}>
            <small>
              {p.type} · {p.due}
            </small>
            <h3>{p.title}</h3>
            <Reader body={p.body} />
            <div className="toolbar">
              <button onClick={() => edit(p, p.type)}>编辑计划</button>
              <button onClick={() => erase(p.id, "plans")}>删除计划</button>
            </div>
            <span>
              {tasks.filter((t: any) => t.done).length} / {tasks.length} 项任务
            </span>
          </div>
        );
      })}
      <h2>任务清单</h2>
      {data.tasks.map((t: any) => (
        <div className="task" key={t.id}>
          <label className="check">
            <input
              type="checkbox"
              checked={!!t.done}
              onChange={async () => {
                await api("admin/tasks/" + t.id + "?done=" + !t.done, "PUT");
                reload();
              }}
            />
            <span>{t.title}</span>
          </label>
          <small>{t.due}</small>
          <button onClick={() => edit(t, "任务")}>编辑任务</button>
          <button onClick={() => erase(t.id, "tasks")}>删除任务</button>
        </div>
      ))}
    </>
  );
}
export function Dashboard({ data, reload }: { data: any; reload: () => void }) {
  const d = today(),
    active = data.timers.find((t: any) => !t.stop),
    events: Record<string, number> = {};
  for (const s of [
    ...data.reviews.map((r: any) => r.at),
    ...data.tasks.map((t: any) => t.completed),
    ...data.timers.map((t: any) => t.stop),
  ].filter(Boolean)) {
    const date = new Date(s).toLocaleDateString("sv-SE");
    events[date] = (events[date] || 0) + 1;
  }
  const days = Array.from({ length: 140 }, (_, i) => {
    const day = new Date();
    day.setDate(day.getDate() - 139 + i);
    return day.toLocaleDateString("sv-SE");
  });
  const duration = data.timers.reduce(
    (sum: number, t: any) =>
      sum +
      (new Date(t.stop || Date.now()).getTime() - new Date(t.start).getTime()),
    0,
  );
  return (
    <>
      <small>STUDY DESK</small>
      <h1>学习概览</h1>
      <div className="metrics">
        {[
          [
            "今日待办",
            data.tasks.filter((t: any) => !t.done && t.due <= d).length,
          ],
          ["累计复习", data.reviews.length],
          ["学习分钟", Math.floor(duration / 60000)],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div className="section-head">
        <h2>学习足迹</h2>
        <button
          onClick={async () => {
            await api("admin/timer", "POST");
            reload();
          }}
        >
          {active ? "结束计时" : "开始计时"}
        </button>
      </div>
      <div className="heat">
        {days.map((x) => (
          <span
            key={x}
            title={x + " · " + (events[x] || 0) + " 次"}
            data-level={Math.min(events[x] || 0, 3)}
          />
        ))}
      </div>
      <small>最近 20 周 · 复习、完成任务与专注记录</small>
      <h2>今日任务</h2>
      {data.tasks
        .filter((t: any) => !t.done && t.due <= d)
        .map((t: any) => (
          <label className="task" key={t.id}>
            <input
              type="checkbox"
              onChange={async () => {
                await api("admin/tasks/" + t.id + "?done=true", "PUT");
                reload();
              }}
            />
            {t.title}
          </label>
        ))}
      {!data.tasks.some((t: any) => !t.done && t.due <= d) && (
        <p className="empty">今天没有待办任务。</p>
      )}
      <h2>学习日历</h2>
      {Object.keys(events)
        .sort()
        .reverse()
        .slice(0, 30)
        .map((k) => (
          <div className="record" key={k}>
            {k}　{events[k]} 次活动
          </div>
        ))}
    </>
  );
}
