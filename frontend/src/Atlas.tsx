import { useId } from "react";
/* Contours of an analytic elevation field, sampled with marching squares. */
function elevation(x: number, y: number) {
  return (
    1.2 * Math.exp(-(((x - 354) / 154) ** 2 + ((y - 145) / 87) ** 2)) +
    0.87 * Math.exp(-(((x - 203) / 125) ** 2 + ((y - 230) / 77) ** 2)) +
    0.33 * Math.exp(-(((x - 424) / 106) ** 2 + ((y - 266) / 59) ** 2)) +
    0.1 * Math.sin(x / 45 + y / 61) +
    0.07 * Math.sin(y / 22 + x / 67) +
    0.04 * Math.cos(x / 20 - y / 30)
  );
}
const contours = Array.from({ length: 38 }, (_, k) => {
  const level = (k - 7) * 0.037;
  let d = "";
  for (let y = 0; y < 340; y += 6)
    for (let x = 0; x < 600; x += 6) {
      const p = [
          [x, y],
          [x + 6, y],
          [x + 6, y + 6],
          [x, y + 6],
        ],
        h = p.map(([a, b]) => elevation(a, b)),
        hits = [];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        if (h[i] > level !== h[j] > level) {
          const f = (level - h[i]) / (h[j] - h[i]);
          hits.push(
            [
              (p[i][0] + f * (p[j][0] - p[i][0])).toFixed(1),
              (p[i][1] + f * (p[j][1] - p[i][1])).toFixed(1),
            ].join(" "),
          );
        }
      }
      if (hits.length >= 2) d += "M" + hits[0] + "L" + hits[1];
      if (hits.length === 4) d += "M" + hits[2] + "L" + hits[3];
    }
  return d;
});
export default function Atlas() {
  const id = useId();
  return (
    <figure className="atlas">
      <svg
        viewBox="0 0 600 340"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label="以等高线绘制的知识地形图"
      >
        <defs>
          <pattern id={id} width="40" height="40" patternUnits="userSpaceOnUse">
            <path
              d="M40 0H0V40"
              fill="none"
              stroke="currentColor"
              opacity=".15"
            />
          </pattern>
        </defs>
        <rect width="600" height="340" fill={"url(#" + id + ")"} />
        <g fill="none" stroke="currentColor">
          {contours.map((d, i) => (
            <path
              key={i}
              d={d}
              opacity={i % 5 === 0 ? 0.83 : 0.53}
              strokeWidth={i % 5 === 0 ? 1.4 : 0.84}
            />
          ))}
        </g>
        <g fill="none" stroke="#bc723b">
          <path
            className="trail"
            d="M79 238 Q153 255 193 200 T305 176 T415 113"
            strokeWidth="2.8"
            strokeDasharray="5 5"
          />
          {[
            [79, 238],
            [305, 176],
            [415, 113],
          ].map(([x, y]) => (
            <circle
              key={x}
              cx={x}
              cy={y}
              r="5"
              fill="#fff4ce"
              strokeWidth="2"
            />
          ))}
        </g>
        <g fontFamily="monospace" fontSize="11" fill="currentColor">
          <text x="25" y="28">
            FIELD ATLAS / 01
          </text>
          <text x="430" y="108">
            SUMMIT
          </text>
          <text x="67" y="261">
            ORIGIN
          </text>
          <text x="545" y="40">
            N
          </text>
          <path d="M548 48l-5 16 5-3 5 3z" fill="currentColor" />
        </g>
      </svg>
      <figcaption>
        <span>FIG. 01</span> 知识地形图 <i>Topographic study</i>
      </figcaption>
    </figure>
  );
}
