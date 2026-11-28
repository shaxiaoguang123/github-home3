import { lazy, Suspense, useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  useLocation,
  useParams,
  useNavigate,
} from "react-router-dom";
import {
  Search,
  Sun,
  Moon,
  ArrowUpRight,
  ArrowRight,
  BookOpen,
  Menu,
  X,
  Mountain,
  Layers,
  ChevronRight,
} from "lucide-react";
import { motion, MotionConfig, useScroll } from "motion/react";
import {
  api,
  useData,
  kinds,
  english,
  initial,
  notify,
  download,
  type Site,
  type Item,
} from "./lib";
import Atlas from "./Atlas";
import "./style.css";
const Reader = lazy(() => import("./Reader")),
  Workspace = lazy(() => import("./Workspace"));
export function Rows({ items }: { items: Item[] }) {
  return (
    <div className="rows">
      {items.map((i) => (
        <Link className="row" key={i.id} to={"/read/" + i.id}>
          <span className="date">
            {i.updated.slice(5, 10).replace("-", " / ")}
          </span>
          <div>
            <small>
              {kinds[i.kind]}
              {i.meta.demo ? " · 示例" : ""}
            </small>
            <h3>{i.title}</h3>
          </div>
          <ArrowUpRight size={19} />
        </Link>
      ))}
      {!items.length && <p className="empty">这里还没有公开内容。</p>}
    </div>
  );
}
function Home({ site }: { site: Site }) {
  const { value } = useData<Item[]>("public/items", []);
  return (
    <>
      <section className="hero">
        <div>
          <div className="eyebrow">
            <span className="line" /> PERSONAL FIELD NOTES
          </div>
          <h1>
            {Array.from("知识的").map((x, i) => (
              <motion.span
                key={i}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.04 * i }}
              >
                {x}
              </motion.span>
            ))}
            <br />
            <em>地形图。</em>
          </h1>
          <p>{site.intro}</p>
          <div className="actions">
            <a className="primary" href="#index">
              浏览手记 <ArrowRight size={17} />
            </a>
            <Link className="textlink" to="/about">
              关于我 <ArrowUpRight size={15} />
            </Link>
          </div>
        </div>
        <Atlas />
      </section>
      <section id="index" className="index">
        <div className="section-head">
          <div>
            <small>KNOWLEDGE INDEX</small>
            <h2>知识索引</h2>
          </div>
          <span>{String(site.modules.length).padStart(2, "0")} 个栏目</span>
        </div>
        <div className="shelves">
          {site.modules.map((k, i) => (
            <Link key={k} to={"/collection/" + k}>
              <span className="serial">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <h3>{kinds[k]}</h3>
                <small>{english[k]}</small>
              </div>
              <ArrowUpRight size={17} />
            </Link>
          ))}
        </div>
      </section>
      <section>
        <div className="section-head">
          <div>
            <small>RECENT ENTRIES</small>
            <h2>最近更新</h2>
          </div>
        </div>
        <Rows items={value.slice(0, 5)} />
      </section>
    </>
  );
}
function Collection({ site }: { site: Site }) {
  const { kind = "" } = useParams(),
    [q, set] = useState("");
  const { value, error } = useData<Item[]>(
    "public/items?kind=" + kind + "&q=" + encodeURIComponent(q),
    [],
  );
  if (!site.modules.includes(kind)) return <Missing />;
  return (
    <section className="page">
      <small>{english[kind]?.toUpperCase()}</small>
      <h1>{kinds[kind]}</h1>
      <input
        type="search"
        placeholder="筛选此栏目"
        aria-label="筛选此栏目"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      {error || <Rows items={value} />}
    </section>
  );
}
function Article() {
  const { id } = useParams(),
    { value: i, error } = useData<Item | null>("public/items/" + id, null);
  if (error) return <Missing />;
  if (!i) return <p>读取中…</p>;
  return (
    <article className="article page">
      <Link to={"/collection/" + i.kind}>← {kinds[i.kind]}</Link>
      <h1>{i.title}</h1>
      <small>
        {i.updated.slice(0, 10)}　·　约{" "}
        {Math.max(1, Math.ceil(i.body.length / 350))} 分钟　
        {i.meta.demo ? "原创示例" : ""}
      </small>
      <Reader body={i.body} />
      <button onClick={() => download(i.title, i.body)}>导出 Markdown</button>
    </article>
  );
}
function Missing() {
  return (
    <section className="page">
      <small>404</small>
      <h1>页面未开放</h1>
      <Link to="/">返回首页 →</Link>
    </section>
  );
}
function App() {
  const { value: site, reload } = useData<Site>("public/site", initial);
  const [dark, sd] = useState(
      document.documentElement.dataset.theme === "dark",
    ),
    [menu, sm] = useState(false),
    [open, so] = useState(false),
    [q, sq] = useState(""),
    [toast, st] = useState("");
  const loc = useLocation(),
    nav = useNavigate(),
    dialog = useRef<HTMLDialogElement>(null);
  const workspace = loc.pathname.startsWith("/workspace");
  const results = useData<Item[]>(
    "public/items?q=" + encodeURIComponent(q),
    [],
  );
  const { scrollYProgress } = useScroll();
  useEffect(() => {
    const t = localStorage.getItem("folio-theme") || site.theme;
    sd(
      t === "dark" ||
        (t === "system" && matchMedia("(prefers-color-scheme:dark)").matches),
    );
    document.documentElement.style.setProperty("--brand", site.accent);
    document.title = site.name + " · 个人知识手记";
  }, [site]);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function notice(e: Event) {
      st((e as CustomEvent).detail);
      clearTimeout(timer);
      timer = setTimeout(() => st(""), 3500);
    }
    function reject(e: PromiseRejectionEvent) {
      notify(e.reason?.message || "操作失败");
    }
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        so((x) => !x);
      }
    }
    window.addEventListener("notice", notice);
    window.addEventListener("unhandledrejection", reject);
    window.addEventListener("keydown", key);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("notice", notice);
      window.removeEventListener("unhandledrejection", reject);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    sm(false);
    so(false);
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);
  return (
    <MotionConfig reducedMotion={site.motion === "low" ? "always" : "user"}>
      <motion.div className="progress" style={{ scaleX: scrollYProgress }} />
      <header>
        <div className="bar">
          <Link className="brand" to="/">
            <Mountain size={29} />
            {site.name}
            <i>/ Field Notes</i>
          </Link>
          <nav>
            <Link to="/" className={loc.pathname === "/" ? "active" : ""}>
              首页
            </Link>
            <button onClick={() => sm(!menu)}>知识索引</button>
            <Link to="/about">关于</Link>
          </nav>
          <div className="bar-tools">
            <button title="搜索" aria-label="搜索" onClick={() => so(true)}>
              <Search size={19} />
            </button>
            <button
              aria-label="切换主题"
              onClick={() => {
                localStorage.setItem("folio-theme", dark ? "light" : "dark");
                sd(!dark);
              }}
            >
              {dark ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            <Link className="workspace-link" to="/workspace">
              <Layers size={15} /> 工作台
            </Link>
            <button
              className="mobile"
              aria-label="栏目菜单"
              onClick={() => sm(!menu)}
            >
              <Menu size={20} />
            </button>
          </div>
        </div>
        {menu && (
          <motion.div
            className="mega"
            initial={{ opacity: 0, y: -7 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {site.modules.map((k) => (
              <Link to={"/collection/" + k} key={k}>
                {kinds[k]} <ChevronRight size={14} />
              </Link>
            ))}
            <Link to="/about">关于我</Link>
          </motion.div>
        )}
      </header>
      <main className={workspace ? "wide" : ""}>
        <Suspense fallback={<p className="empty">正在读取…</p>}>
          <Routes>
            <Route path="/" element={<Home site={site} />} />
            <Route
              path="/about"
              element={
                <section className="page article">
                  <small>ABOUT</small>
                  <h1>关于{site.name}</h1>
                  <Reader body={site.about || site.intro} />
                </section>
              }
            />
            <Route
              path="/collection/:kind"
              element={<Collection site={site} />}
            />
            <Route path="/read/:id" element={<Article key={loc.pathname} />} />
            <Route
              path="/workspace/*"
              element={<Workspace site={site} refreshSite={reload} />}
            />
            <Route path="*" element={<Missing />} />
          </Routes>
        </Suspense>
      </main>
      <footer>
        <span>
          <Mountain size={17} /> {site.name} · Field Notes
        </span>
        <a href="#root">回到顶部 ↑</a>
      </footer>
      <dialog ref={dialog} onCancel={() => so(false)}>
        <div className="section-head">
          <h2>搜索公开内容</h2>
          <button aria-label="关闭" onClick={() => so(false)}>
            <X />
          </button>
        </div>
        <input
          autoFocus
          placeholder="输入标题、标签或关键词…"
          value={q}
          onChange={(e) => sq(e.target.value)}
        />
        {results.value.slice(0, 12).map((i) => (
          <button
            className="result"
            key={i.id}
            onClick={() => {
              so(false);
              nav("/read/" + i.id);
            }}
          >
            <BookOpen size={16} />
            {i.title}
          </button>
        ))}
        {!results.value.length && <p>没有匹配的内容</p>}
      </dialog>
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </MotionConfig>
  );
}
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
