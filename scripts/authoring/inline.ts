// Common Unicode that pdfLaTeX cannot print directly, mapped to LaTeX.
// Anything else outside Latin scripts is an error naming the character and
// field, never silently dropped.
const unicode: Record<string, string> = {
  "→": "$\\rightarrow$",
  "←": "$\\leftarrow$",
  "⇒": "$\\Rightarrow$",
  "≤": "$\\leq$",
  "≥": "$\\geq$",
  "≠": "$\\neq$",
  "≈": "$\\approx$",
  "×": "$\\times$",
  "÷": "$\\div$",
  "±": "$\\pm$",
  "−": "$-$",
  "–": "--",
  "—": "--",
  "…": "\\dots{}",
  "•": "\\textbullet{}",
  "‘": "`",
  "’": "'",
  "“": "``",
  "”": "''",
  " ": "~",
};
export function checkUnicode(s: string, field: string) {
  for (const ch of s) {
    const code = ch.codePointAt(0)!;
    if (code < 128 || (code >= 0xc0 && code <= 0x24f) || ch in unicode) continue;
    throw Error(
      "Unsupported character " +
        JSON.stringify(ch) +
        " (U+" +
        code.toString(16).toUpperCase() +
        ") in field " +
        field +
        "; replace it or use maths markup",
    );
  }
}
export function escapeTex(s: string, field = "text") {
  checkUnicode(s, field);
  const parts = [...s].map((ch) => unicode[ch] ?? null);
  let out = "";
  [...s].forEach((ch, i) => {
    if (parts[i] !== null) out += "\u0001" + i + "\u0002";
    else out += ch;
  });
  out = out.replace(
    /[\\{}%$&#_^~]/g,
    (c) =>
      ({ "\\": "\\textbackslash{}", "^": "\\textasciicircum{}", "~": "\\textasciitilde{}" })[c] ??
      "\\" + c,
  );
  // Typographic quotes outside code and maths.
  out = out.replace(/\u0001(\d+)\u0002/g, (_, i) => parts[Number(i)]!);
  out = out
    .replace(/"([^"\n]*)"/g, "``$1''")
    .replace(/(^|[\s(])'(?=[A-Za-z0-9])/g, "$1`")
    .replace(/'/g, "'");
  return out;
}
export function escapeCode(s: string, field: string) {
  checkUnicode(s, field);
  const escaped = s.replace(
    /[\\{}%$&#_^~]/g,
    (c) =>
      ({ "\\": "\\textbackslash{}", "^": "\\textasciicircum{}", "~": "\\textasciitilde{}" })[c] ??
      "\\" + c,
  );
  if (/^ +$/.test(escaped)) return "\\hspace*{" + escaped.length + "\\fontdimen2\\font}";
  return escaped
    .replace(/^ +/, (m) => "\\hspace*{" + m.length + "\\fontdimen2\\font}")
    .replace(/ +$/, (m) => "\\hspace*{" + m.length + "\\fontdimen2\\font}")
    .replace(/ {2,}/g, (m) => " \\hspace*{" + (m.length - 1) + "\\fontdimen2\\font}");
}

const mathsCommands = new Set(
  (
    "frac sqrt sum prod int lim alpha beta gamma delta epsilon zeta eta theta iota kappa " +
    "lambda mu nu xi pi rho sigma tau upsilon phi chi psi omega Gamma Delta Theta Lambda " +
    "Xi Pi Sigma Phi Psi Omega times div pm mp cdot ast circ oplus otimes neq leq geq " +
    "approx equiv sim propto in notin subset subseteq supset cup cap forall exists neg " +
    "land lor implies iff Rightarrow Leftarrow Leftrightarrow rightarrow leftarrow " +
    "uparrow downarrow mapsto longrightarrow hookrightarrow langle rangle lfloor rfloor " +
    "lceil rceil left right big Big bigg Bigg sin cos tan log ln exp max min sup inf det " +
    "gcd hat bar vec dot ddot tilde overline underline overbrace underbrace mathbb " +
    "mathcal mathbf mathrm text infty partial nabla emptyset quad qquad"
  ).split(" "),
);
function maths(s: string, field: string) {
  checkUnicode(s, field);
  for (const m of s.matchAll(/\\([A-Za-z]+)/g))
    if (!mathsCommands.has(m[1]))
      throw Error("Maths command \\" + m[1] + " is not allowed in field " + field);
  if (/[^A-Za-z0-9\\{}^_()[\]+-=<>.,;:!|' ]/.test(s))
    throw Error("Unsupported character in maths in field " + field + ": " + s);
  return "$" + s.trim() + "$";
}

export type InlineToken =
  | { kind: "text"; value: string }
  | { kind: "escape"; value: string }
  | { kind: "value"; id: string }
  | { kind: "url"; value: string }
  | { kind: "code"; value: string }
  | { kind: "bold"; tokens: InlineToken[] }
  | { kind: "italic"; tokens: InlineToken[] }
  | { kind: "math"; value: string };

export function parseInline(s: string, field = "text"): InlineToken[] {
  const tokens: InlineToken[] = [];
  let i = 0;
  while (i < s.length) {
    const rest = s.slice(i);
    if (/^\\[$`*]/.test(rest)) {
      tokens.push({ kind: "escape", value: rest[1] });
      i += 2;
      continue;
    }
    const value = /^@value\(([a-zA-Z][a-zA-Z0-9-]*)\)/.exec(rest);
    if (value) {
      tokens.push({ kind: "value", id: value[1] });
      i += value[0].length;
      continue;
    }
    const url = /^https?:\/\/[^\s)]+/.exec(rest);
    if (url) {
      const clean = url[0].replace(/[.,;:]$/, "");
      tokens.push({ kind: "url", value: clean });
      i += clean.length;
      continue;
    }
    const code = /^`([^`\n]+)`/.exec(rest);
    if (code) {
      tokens.push({ kind: "code", value: code[1] });
      i += code[0].length;
      continue;
    }
    const bold = /^\*\*([^*\n]+)\*\*/.exec(rest);
    if (bold) {
      tokens.push({ kind: "bold", tokens: parseInline(bold[1], field) });
      i += bold[0].length;
      continue;
    }
    const italic = /^\*([^*\n]+)\*/.exec(rest);
    if (italic) {
      tokens.push({ kind: "italic", tokens: parseInline(italic[1], field) });
      i += italic[0].length;
      continue;
    }
    const math = /^\$([^$\n]+)\$/.exec(rest);
    if (math) {
      tokens.push({ kind: "math", value: math[1] });
      i += math[0].length;
      continue;
    }
    if (rest[0] === "`" || rest[0] === "$" || rest.startsWith("**"))
      throw Error("Unbalanced markup in field " + field + " near: " + rest.slice(0, 40));
    let j = i + 1;
    while (
      j < s.length &&
      !"`*$".includes(s[j]) &&
      !s.startsWith("@value(", j) &&
      !/^https?:\/\//.test(s.slice(j)) &&
      !(s[j] === "\\" && "$`*".includes(s[j + 1] ?? ""))
    )
      j++;
    tokens.push({ kind: "text", value: s.slice(i, j) });
    i = j;
  }
  return tokens;
}

// Safe rich text: `code`, **bold**, *italic*, $maths$ and @value(id).
// Raw TeX in the source is escaped, so \input{...} prints as text.
export function richText(s: string, field = "text", codeMarkId?: string): string {
  const render = (tokens: InlineToken[]): string =>
    tokens
      .map((tok) => {
        switch (tok.kind) {
          case "escape":
            return escapeTex(tok.value, field);
          case "value":
            return "\\studyvalue{" + tok.id + "}";
          case "url":
            return "\\url{" + tok.value.replace(/([%#])/g, "\\$1") + "}";
          case "code":
            return codeMarkId
              ? "\\notayamark{code-start}{" +
                  codeMarkId +
                  "}\\texttt{\\notayacodespace{" +
                  codeMarkId +
                  "}" +
                  escapeCode(tok.value, field) +
                  "}\\notayamark{code-end}{" +
                  codeMarkId +
                  "}"
              : "\\texttt{" + escapeCode(tok.value, field) + "}";
          case "bold":
            return "\\textbf{" + render(tok.tokens) + "}";
          case "italic":
            return "\\emph{" + render(tok.tokens) + "}";
          case "math":
            return maths(tok.value, field);
          case "text":
            return escapeTex(tok.value, field);
        }
      })
      .join("");
  return render(parseInline(s, field));
}
