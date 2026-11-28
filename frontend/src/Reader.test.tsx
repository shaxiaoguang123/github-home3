// @vitest-environment jsdom
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import Reader from "./Reader";
afterEach(cleanup);
it("renders a heading, a table and inline math", () => {
  render(<Reader body={"## 线程\n\n|A|B|\n|-|-|\n|1|2|\n\n$x^2$"} />);
  expect(screen.getByRole("heading").id).toBe("线程");
  expect(screen.getByRole("table")).toBeTruthy();
  expect(document.querySelector(".katex")).toBeTruthy();
});
it("keeps remote images user-initiated", () => {
  render(<Reader body={"![外部图](https://example.org/a.png)"} />);
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.getByRole("link").textContent).toBe("外部图");
});
