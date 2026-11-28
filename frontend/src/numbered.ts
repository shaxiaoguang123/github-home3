/** Reviewable candidates. Only formatted titles and isolated numbering gaps open cards. */
export function layoutQuestions(text: string) {
  const lines = text.split(/\r?\n/);
  const pattern = /^\s*(?:>{1,3}\s*)?(\d{1,4})\s*[、．.)）]\s*(\S.*)/;
  const marks = lines.map((line) =>
    line.startsWith("### ") ? pattern.exec(line.slice(4)) : null,
  );
  let last = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith("## ")) last = -1;
    if (!marks[i]) continue;
    if (last >= 0 && Number(marks[i]![1]) === Number(marks[last]![1]) + 2) {
      const between = lines
        .slice(last + 1, i)
        .map((line, k) => ({ m: pattern.exec(line), k: last + 1 + k }))
        .filter((x) => x.m && Number(x.m[1]) === Number(marks[i]![1]) - 1);
      if (between.length === 1) marks[between[0].k] = between[0].m;
    }
    last = i;
  }
  const entries: {
    title: string;
    body: string;
    section: string;
    number: number;
  }[] = [];
  let section = "",
    current: (typeof entries)[number] | null = null;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith("## ")) {
      section = lines[i].slice(3).trim();
      current = null;
      continue;
    }
    if (marks[i]) {
      current = {
        number: Number(marks[i]![1]),
        title: marks[i]![2],
        section,
        body: "",
      };
      entries.push(current);
    } else if (current) current.body += lines[i] + "\n";
  }
  return entries.map((r) => ({ ...r, body: r.body.trimEnd() }));
}

type Candidate = {
  title: string;
  body: string;
  section?: string;
  number?: number;
};
export function locateEntries(
  entries: Candidate[],
  pages: { page: number; text: string }[],
  fallback: number,
) {
  const source = pages.map((p) => p.text).join("\n\n");
  let boundary = 0,
    cursor = 0;
  const ends = pages.map((p) => {
    boundary += p.text.length + 2;
    return boundary;
  });
  const pageAt = (index: number) =>
    pages[ends.findIndex((end) => index < end)]?.page ?? fallback;
  return entries.map((entry) => {
    const start = source.indexOf(entry.title, cursor);
    if (start < 0) return { ...entry, page: fallback, end_page: fallback };
    cursor = start + entry.title.length;
    const answer = entry.body.trimEnd();
    const following = source.slice(cursor, cursor + answer.length + 4);
    const answerOffset = answer ? following.indexOf(answer) : -1;
    if (answerOffset >= 0) cursor += answerOffset + answer.length;
    return {
      ...entry,
      page: pageAt(start),
      end_page: pageAt(Math.max(start, cursor - 1)),
    };
  });
}
