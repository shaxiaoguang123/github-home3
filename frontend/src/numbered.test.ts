import { expect, it } from "vitest";
import { layoutQuestions } from "./numbered";
it("keeps answer numbering and crosses page breaks; recovers an isolated unstyled title", () => {
  const rows = layoutQuestions(
    "## 1.2 语法\n### 3、构造\n1、步骤一\n\n下一页的答案。\n4、析构\n正文\n### 5、继承\n正文\n## 1.3 网络\n### 1、端口\n回答",
  );
  expect(rows.map((x) => [x.section, x.number])).toEqual([
    ["1.2 语法", 3],
    ["1.2 语法", 4],
    ["1.2 语法", 5],
    ["1.3 网络", 1],
  ]);
  expect(rows[0].body).toContain("1、步骤一\n\n下一页的答案。");
});

import { locateEntries } from "./numbered";
it("records cross-page answers and repeated titles in reading order", () => {
  const pages = [
    { page: 1, text: "### 1、题目\n前半" },
    { page: 2, text: "后半\n### 2、题目\n答案" },
  ];
  const entries = layoutQuestions(pages.map((p) => p.text).join("\n\n"));
  expect(
    locateEntries(entries, pages, 1).map((e) => [e.page, e.end_page]),
  ).toEqual([
    [1, 2],
    [2, 2],
  ]);
});
