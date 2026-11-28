import { useState, lazy, Suspense, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Library,
  NotebookPen,
  CalendarDays,
  ScanLine,
  SlidersHorizontal,
  LayoutDashboard,
  LogOut,
  FolderTree,
} from "lucide-react";
import {
  api,
  useData,
  kinds,
  notify,
  today,
  type Site,
  type Item,
  type Cat,
} from "./lib";
import { Dashboard, Planning, Practice } from "./Study";
import Import from "./Import";
import Analytics from "./Analytics";
const Editor = lazy(() => import("./Editor"));
const menu = [
  ["", "学习概览", LayoutDashboard],
  ["library", "内容与题库", Library],
  ["categories", "知识分类", FolderTree],
  ["practice", "主动回忆", NotebookPen],
  ["plans", "计划与任务", CalendarDays],
  ["imports", "资料导入", ScanLine],
  ["analytics", "学习统计", LayoutDashboard],
  ["settings", "站点管理", SlidersHorizontal],
] as const;
function Login({ init, done }: { init: boolean; done: () => void }) {
  const [account, setAccount] = useState("admin"),
    [pw, sp] = useState(""),
    [err, se] = useState("");
  return (
    <form
      className="login sheet"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api("auth/" + (init ? "login" : "init"), "POST", {
            password: pw,
            username: account,
          });
          done();
        } catch (e) {
          se(String(e));
        }
      }}
    >
      <small>PRIVATE WORKSPACE</small>
      <h1>{init ? "登录工作台" : "创建管理员"}</h1>
      <label>
        用户名
        <input
          required
          autoComplete="username"
          value={account}
          onChange={(e) => setAccount(e.target.value)}
        />
      </label>
      <label>
        {init ? "管理员密码" : "设置密码（至少 10 个字符）"}
        <input
          required
          minLength={init ? 1 : 10}
          type="password"
          autoComplete={init ? "current-password" : "new-password"}
          value={pw}
          onChange={(e) => sp(e.target.value)}
        />
      </label>
      {err && <p role="alert">{err}</p>}
      <button className="primary">{init ? "登录" : "创建并进入"}</button>
    </form>
  );
}
function Categories({ cats, reload }: { cats: Cat[]; reload: () => void }) {
  const [id, si] = useState(0),
    [name, sn] = useState(""),
    [parent, sp] = useState(""),
    [merge, sm] = useState("");
  return (
    <>
      <h1>知识分类</h1>
      <div className="sheet">
        <label>
          分类名称
          <input value={name} onChange={(e) => sn(e.target.value)} />
        </label>
        <label>
          上级分类
          <select value={parent} onChange={(e) => sp(e.target.value)}>
            <option value="">顶级分类</option>
            {cats
              .filter((c) => c.id !== id)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </label>
        <button
          disabled={!name.trim()}
          onClick={async () => {
            await api(
              "admin/categories" + (id ? "/" + id : ""),
              id ? "PUT" : "POST",
              { name, parent: Number(parent) || null },
            );
            si(0);
            sn("");
            sp("");
            reload();
          }}
        >
          {id ? "保存修改" : "添加分类"}
        </button>
        {id > 0 && (
          <>
            <button
              onClick={() => {
                si(0);
                sn("");
                sp("");
              }}
            >
              取消编辑
            </button>
            <label>
              删除时将内容移至
              <select value={merge} onChange={(e) => sm(e.target.value)}>
                <option value="">未分类</option>
                {cats
                  .filter((c) => c.id !== id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
            <button
              onClick={async () => {
                if (confirm("删除此分类并保留其内容？")) {
                  await api(
                    "admin/categories/" + id + (merge ? "?merge=" + merge : ""),
                    "DELETE",
                  );
                  si(0);
                  sn("");
                  sp("");
                  reload();
                }
              }}
            >
              合并或删除
            </button>
          </>
        )}
      </div>
      {cats.map((c) => (
        <button
          className="result"
          key={c.id}
          onClick={() => {
            si(c.id);
            sn(c.name);
            sp(String(c.parent || ""));
          }}
        >
          {c.parent ? cats.find((x) => x.id === c.parent)?.name + " / " : ""}
          {c.name}
        </button>
      ))}
    </>
  );
}
function LibraryView({ cats }: { cats: Cat[] }) {
  const [kind, sk] = useState("note"),
    [q, sq] = useState(""),
    [cat, sc] = useState(""),
    [offset, so] = useState(0),
    [cur, set] = useState<Item | null>(null),
    [ids, si] = useState<number[]>([]),
    [target, st] = useState("");
  const items = useData<Item[]>(
    "admin/items?kind=" +
      kind +
      "&q=" +
      encodeURIComponent(q) +
      "&offset=" +
      offset +
      (cat ? "&category=" + cat : ""),
    [],
  );
  useEffect(() => {
    so(0);
    si([]);
  }, [kind, q, cat]);
  if (cur)
    return (
      <Suspense fallback="正在打开编辑器…">
        <Editor
          key={cur.id}
          item={cur}
          cats={cats}
          close={() => {
            set(null);
            items.reload();
          }}
        />
      </Suspense>
    );
  return (
    <>
      <small>CONTENT LIBRARY</small>
      <div className="section-head">
        <h1>内容与题库</h1>
        <button
          className="primary"
          onClick={() =>
            set({
              id: 0,
              kind,
              title: "",
              body: "",
              tags: "",
              public: false,
              category: null,
              meta: {},
              updated: "",
            })
          }
        >
          ＋ 新建内容
        </button>
      </div>
      <div className="tabs">
        {Object.entries(kinds).map(([k, v]) => (
          <button
            className={kind === k ? "selected" : ""}
            key={k}
            onClick={() => sk(k)}
          >
            {v}
          </button>
        ))}
      </div>
      <div className="formrow">
        <input
          type="search"
          aria-label="搜索内容"
          placeholder="搜索标题、标签与正文"
          value={q}
          onChange={(e) => sq(e.target.value)}
        />
        <select
          aria-label="筛选分类"
          value={cat}
          onChange={(e) => sc(e.target.value)}
        >
          <option value="">全部分类</option>
          {cats.map((c) => (
            <option value={c.id} key={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      {ids.length > 0 && (
        <div className="toolbar">
          <select value={target} onChange={(e) => st(e.target.value)}>
            <option value="">未分类</option>
            {cats.map((c) => (
              <option value={c.id} key={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button
            onClick={async () => {
              await api("admin/move", "POST", {
                ids,
                category: Number(target) || null,
              });
              si([]);
              items.reload();
            }}
          >
            移动 {ids.length} 篇
          </button>
        </div>
      )}
      {items.value
        .filter((x) => !cat || String(x.category) === cat)
        .map((i) => (
          <div className="record" key={i.id}>
            <div className="toolbar">
              <input
                aria-label={"选择 " + i.title}
                type="checkbox"
                checked={ids.includes(i.id)}
                onChange={() =>
                  si(
                    ids.includes(i.id)
                      ? ids.filter((x) => x !== i.id)
                      : [...ids, i.id],
                  )
                }
              />
              <small>
                {i.public ? "公开" : "私有"} · {i.updated.slice(0, 10)}{" "}
                {i.meta.demo ? " · 示例" : ""}
              </small>
            </div>
            <h3>{i.title}</h3>
            <small>{i.tags}</small>
            <div className="toolbar">
              <button onClick={() => set(i)}>编辑</button>
              {i.kind === "interview" && (
                <>
                  <button
                    onClick={() =>
                      set({
                        ...i,
                        id: 0,
                        kind: "question",
                        title: i.meta["实际提问"] || i.title,
                        body: "",
                        public: false,
                        meta: { interview: i.id },
                      })
                    }
                  >
                    转为八股题
                  </button>
                  <button
                    onClick={async () => {
                      await api("admin/tasks", "POST", {
                        title: i.meta["技术薄弱点"] || i.title,
                        due: today(),
                        body: "来源：面试复盘 #" + i.id,
                      });
                      notify("已加入任务");
                    }}
                  >
                    加入学习任务
                  </button>
                </>
              )}
              <button
                onClick={async () => {
                  if (confirm("删除《" + i.title + "》及其文档版本？")) {
                    await api("admin/items/" + i.id, "DELETE");
                    items.reload();
                  }
                }}
              >
                删除
              </button>
            </div>
          </div>
        ))}
      {!items.value.length && <p className="empty">暂无匹配的内容。</p>}
      <div className="toolbar">
        {offset > 0 && <button onClick={() => so(offset - 100)}>上一页</button>}
        {items.value.length === 100 && (
          <button onClick={() => so(offset + 100)}>下一页</button>
        )}
      </div>
    </>
  );
}
function Settings({ site, refresh }: { site: Site; refresh: () => void }) {
  const [v, set] = useState(site),
    [old, sp] = useState(""),
    [pw, sn] = useState("");
  const [account, setAccount] = useState("");
  const files = useData<
    { id: number; name: string; size: number; mime: string }[]
  >("admin/files", []);
  return (
    <>
      <h1>站点管理</h1>
      <form
        className="sheet"
        onSubmit={async (e) => {
          e.preventDefault();
          await api("admin/settings", "PUT", v);
          refresh();
          notify("站点设置已保存");
        }}
      >
        <label>
          站点名称
          <input
            required
            value={v.name}
            onChange={(e) => set({ ...v, name: e.target.value })}
          />
        </label>
        <details>
          <summary>头像与个人资料</summary>
          <label>
            上传公开头像
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const d = new FormData();
                d.append("file", f);
                const r = await api("admin/files?extract=false", "POST", d);
                set({ ...v, avatar: r.file });
                files.reload();
              }}
            />
          </label>
          {v.avatar && (
            <button type="button" onClick={() => set({ ...v, avatar: null })}>
              移除头像
            </button>
          )}
          {(
            [
              ["education", "教育经历"],
              ["skills", "技能与方向"],
              ["contact", "联系方式"],
              ["github", "GitHub 链接"],
            ] as const
          ).map(([k, label]) => (
            <label key={k}>
              {label}
              <input
                value={v[k] || ""}
                onChange={(e) => set({ ...v, [k]: e.target.value })}
              />
            </label>
          ))}
        </details>
        <label>
          首页简介
          <input
            value={v.intro}
            onChange={(e) => set({ ...v, intro: e.target.value })}
          />
        </label>
        <label>
          关于我 · Markdown
          <textarea
            value={v.about}
            onChange={(e) => set({ ...v, about: e.target.value })}
          />
        </label>
        <div className="formrow">
          <label>
            强调色
            <input
              type="color"
              value={v.accent}
              onChange={(e) => set({ ...v, accent: e.target.value })}
            />
          </label>
          <label>
            统计时区
            <select
              value={v.timezone || "Asia/Shanghai"}
              onChange={(e) => set({ ...v, timezone: e.target.value })}
            >
              {[
                "Asia/Shanghai",
                "Asia/Tokyo",
                "UTC",
                "America/New_York",
                "Europe/London",
              ].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            默认主题
            <select
              value={v.theme}
              onChange={(e) => set({ ...v, theme: e.target.value })}
            >
              {["system", "light", "dark"].map((x, i) => (
                <option value={x} key={x}>
                  {["跟随系统", "浅色", "深色"][i]}
                </option>
              ))}
            </select>
          </label>
          <label>
            动效
            <select
              value={v.motion}
              onChange={(e) => set({ ...v, motion: e.target.value })}
            >
              {["standard", "enhanced", "low"].map((x, i) => (
                <option key={x} value={x}>
                  {["标准", "增强", "低动态"][i]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <h3>公开模块与顺序</h3>
        {[
          ...v.modules,
          ...Object.keys(kinds).filter((k) => !v.modules.includes(k)),
        ].map((k, i) => (
          <div className="task" key={k}>
            <label className="check">
              <input
                type="checkbox"
                checked={v.modules.includes(k)}
                onChange={() =>
                  set({
                    ...v,
                    modules: v.modules.includes(k)
                      ? v.modules.filter((x) => x !== k)
                      : [...v.modules, k],
                  })
                }
              />
              {kinds[k]}
            </label>
            {v.modules.includes(k) && i > 0 && (
              <button
                type="button"
                onClick={() => {
                  const a = [...v.modules];
                  [a[i - 1], a[i]] = [a[i], a[i - 1]];
                  set({ ...v, modules: a });
                }}
              >
                上移
              </button>
            )}
          </div>
        ))}
        <button className="primary">保存站点设置</button>
      </form>
      <details>
        <summary>文件与附件（{files.value.length}）</summary>
        {files.value.map((f) => (
          <div className="task" key={f.id}>
            <a
              href={"/api/admin/files/" + f.id}
              target="_blank"
              rel="noreferrer"
            >
              {f.name}
            </a>
            <small>{Math.ceil(f.size / 1024)} KB</small>
            <button
              onClick={async () => {
                if (confirm("删除这份未使用的附件？")) {
                  await api("admin/files/" + f.id, "DELETE");
                  files.reload();
                }
              }}
            >
              删除
            </button>
          </div>
        ))}
      </details>
      <h2>数据管理</h2>
      <div className="toolbar">
        {[
          ["backup", "完整备份"],
          ["export?fmt=md", "Markdown 合集"],
          ["export?fmt=json", "JSON 导出"],
          ["export?fmt=csv", "复习记录 CSV"],
        ].map(([url, t]) => (
          <a key={url} className="button" href={"/api/admin/" + url}>
            {t}
          </a>
        ))}
      </div>
      <label>
        从备份恢复
        <input
          type="file"
          accept=".zip"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (
              file &&
              confirm("用此备份替换本机数据？当前内容将先自动备份。")
            ) {
              const f = new FormData();
              f.append("file", file);
              await api("admin/restore?confirmed=true", "POST", f);
              location.reload();
            }
          }}
        />
      </label>
      <details>
        <summary>账号与密码</summary>
        <label>
          新用户名
          <input value={account} onChange={(e) => setAccount(e.target.value)} />
        </label>
        <button
          disabled={!account.trim()}
          onClick={async () => {
            await api("admin/account", "PUT", { username: account });
            notify("用户名已保存");
          }}
        >
          修改用户名
        </button>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await api("auth/password", "POST", {
              password: old,
              new_password: pw,
            });
            sp("");
            sn("");
            notify("密码已修改");
          }}
        >
          <label>
            当前密码
            <input
              type="password"
              required
              value={old}
              onChange={(e) => sp(e.target.value)}
            />
          </label>
          <label>
            新密码
            <input
              type="password"
              minLength={10}
              required
              value={pw}
              onChange={(e) => sn(e.target.value)}
            />
          </label>
          <button>修改密码</button>
        </form>
      </details>
    </>
  );
}
const blank = {
  plans: [],
  tasks: [],
  reviews: [],
  timers: [],
  cards: [],
  audit: [],
};
function Desk({
  site,
  refreshSite,
  logout,
}: {
  site: Site;
  refreshSite: () => void;
  logout: () => void;
}) {
  const page = useLocation().pathname.split("/")[2] || "",
    data = useData<any>("admin/overview", blank),
    cats = useData<Cat[]>("admin/categories", []);
  useEffect(() => {
    data.reload();
  }, [page]);
  return (
    <div className="desk">
      <aside>
        <small>WORKSPACE</small>
        {menu.map(([k, label, Icon]) => (
          <Link
            key={k}
            to={"/workspace" + (k ? "/" + k : "")}
            className={k === page ? "selected" : ""}
          >
            <Icon size={17} />
            {label}
          </Link>
        ))}
        <button onClick={logout}>
          <LogOut size={16} />
          退出登录
        </button>
      </aside>
      <section className="panel">
        {data.error ||
          cats.error ||
          {
            library: <LibraryView cats={cats.value} />,
            categories: <Categories cats={cats.value} reload={cats.reload} />,
            practice: <Practice cats={cats.value} />,
            plans: <Planning data={data.value} reload={data.reload} />,
            imports: <Import cats={cats.value} />,
            analytics: <Analytics cats={cats.value} />,
            settings: <Settings site={site} refresh={refreshSite} />,
            "": <Dashboard data={data.value} reload={data.reload} />,
          }[page] || <p>找不到该页面</p>}
      </section>
    </div>
  );
}
export default function Workspace({
  site,
  refreshSite,
}: {
  site: Site;
  refreshSite: () => void;
}) {
  const state = useData<any>("auth", null),
    nav = useNavigate();
  if (!state.value) return <p>{state.error || "正在读取工作台…"}</p>;
  if (!state.value.admin)
    return <Login init={state.value.initialized} done={state.reload} />;
  return (
    <Desk
      site={site}
      refreshSite={refreshSite}
      logout={async () => {
        await api("auth/logout", "POST", { password: "logout" });
        state.reload();
        nav("/workspace");
      }}
    />
  );
}
