import { describe, it, expect } from "vitest";
import { splitText } from "./lib";
describe("资料校对", () => {
  it("拆分中英文编号并保留答案中的换行", () => {
    expect(
      splitText("1. DNS?\n答：解析\n2、线程?\nA: 共享内存", "按编号"),
    ).toEqual([
      { title: "DNS?", body: "解析" },
      { title: "线程?", body: "共享内存" },
    ]);
  });
  it("保留整篇笔记", () => {
    expect(splitText("# Hello\n正文", "整篇笔记")[0].body).toBe(
      "# Hello\n正文",
    );
  });
  it("将标题下方的内容保留在同一题", () => {
    expect(splitText("## A\nx\n## B\ny", "按标题")).toHaveLength(2);
  });
});
