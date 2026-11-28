import ReactMarkdown from "react-markdown";
import gfm from "remark-gfm";
import math from "remark-math";
import katex from "rehype-katex";
import "katex/dist/katex.min.css";
import { useState, useEffect, useId } from "react";
function Diagram({ code }: { code: string }) {
  const [svg, set] = useState(""),
    id = "d" + useId().replace(/[^a-z0-9]/gi, "");
  useEffect(() => {
    let live = true;
    import("mermaid")
      .then(async ({ default: m }) => {
        m.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          suppressErrorRendering: true,
        });
        const result = await m.render(id, code);
        if (live) set(result.svg);
      })
      .catch(() => {
        if (live) set("");
      });
    return () => {
      live = false;
    };
  }, [code, id]);
  return svg ? (
    <img
      alt="Mermaid 图表"
      src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)}
    />
  ) : (
    <code>{code}</code>
  );
}
export default function Reader({ body }: { body: string }) {
  return (
    <div className="prose">
      <ReactMarkdown
        remarkPlugins={[gfm, math]}
        rehypePlugins={[katex]}
        components={{
          img: ({ src, alt }) =>
            typeof src === "string" &&
            /^\/api\/admin\/files\/\d+$/.test(src) ? (
              <img src={src} alt={alt || "附件"} />
            ) : (
              <a
                href={typeof src === "string" ? src : undefined}
                rel="noreferrer"
                target="_blank"
              >
                {alt || "打开外部图片"}
              </a>
            ),
          code: ({ className, children }) =>
            className === "language-mermaid" ? (
              <Diagram code={String(children)} />
            ) : (
              <code className={className}>{children}</code>
            ),
          h2: ({ children }) => <h2 id={String(children)}>{children}</h2>,
        }}
      >
        {body}
      </ReactMarkdown>
    </div>
  );
}
