import { useState } from "react";
import { useData, type Cat } from "./lib";
export default function Analytics({ cats }: { cats: Cat[] }) {
  const [days, setDays] = useState(30),
    [cat, sc] = useState(""),
    [unit, su] = useState("日"),
    [metric, sm] = useState("reviews");
  const { value: r, error } = useData<any>(
    "admin/analytics?days=" + days + (cat ? "&category=" + cat : ""),
    null,
  );
  if (!r) return <p>{error || "读取统计…"}</p>;
  const series: Record<string, number> = {};
  for (const [date, entry] of Object.entries(r.trend)) {
    let k = date;
    if (unit === "周") {
      const d = new Date(date + "T12:00:00Z");
      d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
      k = d.toISOString().slice(0, 10);
    }
    if (unit === "月") k = date.slice(0, 7);
    series[k] = (series[k] || 0) + (entry as any)[metric];
  }
  const max = Math.max(1, ...Object.values(series)),
    sum = Object.values(series).reduce((a, b) => a + b, 0);
  return (
    <>
      <small>LEARNING STATISTICS</small>
      <h1>学习统计</h1>
      <div className="formrow">
        <label>
          时间范围
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          >
            {[7, 30, 90, 365].map((n) => (
              <option value={n} key={n}>
                最近 {n} 天
              </option>
            ))}
          </select>
        </label>
        <label>
          知识分类
          <select value={cat} onChange={(e) => sc(e.target.value)}>
            <option value="">全部分类</option>
            {cats.map((x) => (
              <option value={x.id} key={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="metrics">
        {[
          ["独立学习题目", r.unique],
          ["收藏题目", r.favorite],
          ["算法笔记", r.totals.algorithm || 0],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <h2>学习趋势</h2>
      <div className="toolbar">
        <select
          aria-label="趋势指标"
          value={metric}
          onChange={(e) => sm(e.target.value)}
        >
          <option value="reviews">复习次数</option>
          <option value="wrong">困难与遗忘次数</option>
          <option value="minutes">全站专注分钟</option>
        </select>
        {["日", "周", "月"].map((k) => (
          <button
            key={k}
            className={unit === k ? "selected" : ""}
            onClick={() => su(k)}
          >
            {k}
          </button>
        ))}
      </div>
      <div className="trend" aria-label="学习趋势柱状图">
        {Object.entries(series).map(([k, v]) => (
          <span
            title={k + " · " + v.toFixed(1)}
            key={k}
            style={{ height: Math.max(1, (v / max) * 100) + "%" }}
          />
        ))}
      </div>
      <small>
        {Object.keys(series)[0]} — {Object.keys(series).at(-1)}　·　合计{" "}
        {Number(sum.toFixed(1))} {metric === "minutes" ? "分钟" : "次"}
      </small>
      <h2>复习反馈分布</h2>
      {["完全忘记", "回答困难", "基本掌握", "熟练掌握"].map((k, i) => (
        <div className="task" key={k}>
          <span>{k}</span>
          <strong>{r.ratings[i + 1] || 0} 次</strong>
        </div>
      ))}
      <h2>分类掌握情况</h2>
      {Object.entries(r.categories).map(([k, c]: any) => (
        <div className="record" key={k}>
          {k}　{c.good} / {c.studied} 题最近一次评价达到基本掌握
        </div>
      ))}
      {!Object.keys(r.categories).length && (
        <p className="empty">所选范围暂无评分记录。</p>
      )}
      <p>
        全部任务已完成 {r.tasks[1]} / {r.tasks[0]} 项。日期按 {r.timezone}{" "}
        统计。
      </p>
    </>
  );
}
