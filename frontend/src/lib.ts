import { useEffect, useState } from "react";
export const kinds: Record<string, string> = {
  project: "项目展示",
  blog: "博客",
  note: "技术笔记",
  question: "面试八股",
  algorithm: "算法手记",
  interview: "面试复盘",
  roadmap: "学习路线",
};
export const english: Record<string, string> = {
  project: "Projects",
  blog: "Journal",
  note: "Field notes",
  question: "Interview bank",
  algorithm: "Algorithms",
  interview: "Retrospectives",
  roadmap: "Roadmaps",
};
export interface Item {
  id: number;
  kind: string;
  title: string;
  body: string;
  tags: string;
  public: boolean;
  category: number | null;
  meta: Record<string, any>;
  updated: string;
}
export interface Site {
  timezone?: string;
  name: string;
  intro: string;
  about: string;
  avatar?: number | null;
  education?: string;
  skills?: string;
  contact?: string;
  github?: string;
  modules: string[];
  accent: string;
  motion: string;
  theme: string;
}
export interface Cat {
  id: number;
  name: string;
  parent: number | null;
}
export const initial: Site = {
  name: "山序",
  intro: "个人知识与工程手记",
  about: "",
  modules: Object.keys(kinds),
  accent: "#29664e",
  motion: "standard",
  theme: "system",
};
export async function api<T = any>(
  path: string,
  method = "GET",
  data?: unknown,
): Promise<T> {
  const form = data instanceof FormData;
  const response = await fetch("/api/" + path, {
    method,
    headers: {
      "X-Folio": "1",
      ...(!form && data !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
    },
    body: data === undefined ? undefined : form ? data : JSON.stringify(data),
  });
  if (!response.ok) {
    const e = await response.json().catch(() => ({}));
    throw Error(
      typeof e.detail === "string"
        ? e.detail
        : "操作失败 (" + response.status + ")",
    );
  }
  return response.json();
}
export function useData<T>(path: string, init: T) {
  const [value, set] = useState<T>(init),
    [version, bump] = useState(0),
    [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    setError("");
    api<T>(path)
      .then((x) => {
        if (live) set(x);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [path, version]);
  return { value, set, reload: () => bump((v) => v + 1), error };
}
export function notify(message: string) {
  window.dispatchEvent(new CustomEvent("notice", { detail: message }));
}
export const today = () => new Date().toLocaleDateString("sv-SE");
export function download(title: string, body: string) {
  const url = URL.createObjectURL(new Blob([body], { type: "text/markdown" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = title + ".md";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export function splitText(text: string, mode: string) {
  if (mode === "整篇笔记")
    return [
      {
        title: text.trim().split("\n")[0].slice(0, 120) || "导入笔记",
        body: text,
      },
    ];
  return text
    .trim()
    .split(
      mode === "按标题"
        ? /\n(?=#{1,4}\s)/
        : mode === "按问答"
          ? /\n(?=(?:问[:：]|Q[:：]))/
          : /\n(?=\s*\d+[.、．)）]\s*)/,
    )
    .filter(Boolean)
    .map((s) => {
      let [title, ...rest] = s.trim().split("\n");
      return {
        title: title
          .replace(/^(?:#+\s*|\d+[.、．)）]\s*|问[:：]\s*)/, "")
          .slice(0, 300),
        body: rest.join("\n").replace(/^(?:答|A)[:：]\s*/, ""),
      };
    });
}
