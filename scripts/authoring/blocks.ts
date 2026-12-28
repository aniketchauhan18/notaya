import { checkUnicode, escapeCode, escapeTex, richText } from "./inline.js";
const languages: Record<string, string> = {
  riscv: "riscv",
  typescript: "TypeScript",
  ts: "TypeScript",
  javascript: "JavaScript",
  js: "JavaScript",
  python: "Python",
  c: "C",
  cpp: "C++",
  java: "Java",
  bash: "bash",
  sh: "bash",
};
export function codeBlock(
  lang: string,
  source: string,
  field: string,
  caption?: string,
  filename?: string,
) {
  if (/\\end\{lstlisting\}/.test(source))
    throw Error(
      "Code in field " + field + " contains \\end{lstlisting} and cannot be typeset safely",
    );
  checkUnicode(source, field);
  const lines = source.replace(/\n$/, "").split("\n").length;
  const options = ["style=notaya"];
  const known = languages[lang.toLowerCase()];
  if (known) options.push("language=" + known);
  if (caption) options.push("caption={" + escapeTex(caption, field) + "}");
  const head = filename ? ["\\codeheader{" + escapeCode(filename, field) + "}"] : [];
  // Short blocks stay intact: reserve their height so a listing never
  // splits with a single orphan line on the next page.
  const keep = lines <= 15 ? ["\\par\\Needspace{" + (lines + 4) + "\\baselineskip}"] : [];
  return [
    ...keep,
    ...head,
    "\\begin{lstlisting}[" + options.join(",") + "]",
    source.replace(/\n$/, ""),
    "\\end{lstlisting}",
  ].join("\n");
}

export function tableBlock(caption: string, head: string[], rows: string[][], field: string) {
  for (const row of rows)
    if (row.length !== head.length)
      throw Error(
        "Table row in field " + field + " has " + row.length + " cells, expected " + head.length,
      );
  const numeric = (v: string) => /^-?[\d.,]+$/.test(v.trim());
  const spec =
    head
      .map((_, col) =>
        col === 0
          ? "@{}l"
          : rows.every((r) => numeric(r[col]))
            ? "r"
            : ">{\\raggedright\\arraybackslash}X",
      )
      .join("") + "@{}";
  const changedCells = rows.reduce(
    (n, row, r) => n + (r > 0 ? row.filter((v, c) => c > 0 && v !== rows[r - 1][c]).length : 0),
    0,
  );
  const changed =
    changedCells > 0 && changedCells <= ((rows.length - 1) * (head.length - 1) * 17) / 20;
  const note =
    changed && rows.length > 1
      ? (/[.!?]$/.test(caption.trim()) ? " " : ". ") + "Bold cells changed from the row above."
      : "";
  const cellTex = (v: string, r: number, c: number) => {
    const body = richText(v, field);
    return changed && r > 0 && c > 0 && v !== rows[r - 1][c] ? "\\textbf{" + body + "}" : body;
  };
  return [
    "\\begin{table}[!ht]",
    "\\centering",
    "\\caption{" + richText(caption, field) + note + "}",
    "\\begin{tabularx}{\\linewidth}{" + spec + "}",
    "\\toprule",
    head.map((h) => "\\textbf{" + richText(h, field) + "}").join(" & ") + " \\\\",
    "\\midrule",
    ...rows.map((row, r) => row.map((v, c) => cellTex(v, r, c)).join(" & ") + " \\\\"),
    "\\bottomrule",
    "\\end{tabularx}",
    "\\end{table}",
  ].join("\n");
}

// Block-level rich text for lesson bodies: fenced code, lists and
// blank-line paragraphs on top of the inline markup.
export function richBlocks(s: string, field = "body"): string[] {
  const out: string[] = [];
  const lines = s.split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const fence = /^```(\S*)\s*$/.exec(line.trim());
    if (fence) {
      const start = i;
      i++;
      const buf: string[] = [];
      while (i < lines.length && lines[i].trim() !== "```") buf.push(lines[i++]);
      if (i >= lines.length)
        throw Error("Unclosed code fence in field " + field + " at line " + (start + 1));
      i++;
      out.push(codeBlock(fence[1] || "text", buf.join("\n"), field));
      continue;
    }
    if (/^\s*-\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      const ordered = /^\s*\d+\.\s+/.test(line);
      const items: string[] = [];
      while (i < lines.length && (ordered ? /^\s*\d+\.\s+/ : /^\s*-\s+/).test(lines[i]))
        items.push(lines[i++].replace(/^\s*(?:-|\d+\.)\s+/, ""));
      out.push(
        "\\begin{" +
          (ordered ? "enumerate" : "itemize") +
          "}\n" +
          items.map((item) => "\\item " + richText(item, field)).join("\n") +
          "\n\\end{" +
          (ordered ? "enumerate" : "itemize") +
          "}",
      );
      continue;
    }
    const buf = [line.trim()];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^```/.test(lines[i].trim()) &&
      !/^\s*-\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    )
      buf.push(lines[i++].trim());
    out.push(richText(buf.join(" "), field));
  }
  return out;
}

// Running heads end on a whole word and drop trailing filler words, so a
// long title never prints cut in half.
