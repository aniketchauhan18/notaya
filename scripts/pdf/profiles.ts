import { defaults } from "../core/paths.js";
import type { Study } from "../research/study.js";
export type Profile = NonNullable<Study["profile"]>;
const standard = defaults.document;
export const profiles = {
  book: standard,
  textbook: { ...standard },
  compact: { ...standard, left: 34, right: 34, size: 11 },
  mobile: {
    ...standard,
    width: 148,
    height: 210,
    left: 13,
    right: 13,
    top: 16,
    bottom: 18,
    size: 11,
  },
  print: { ...standard, left: 24, right: 18, bottom: 27 },
  "one-page": {
    ...standard,
    width: 297,
    height: 210,
    left: 16,
    right: 16,
    top: 14,
    bottom: 14,
    size: 10,
  },
};

// Profiles adjust the shared style by pattern, not by exact string, so a
// harmless edit to a token value cannot silently disable a profile. Every
// substitution is checked: if a pattern stops matching, the build fails
// loudly instead of producing the wrong page geometry.
function swap(style: string, pattern: RegExp, replacement: string, what: string) {
  if (!pattern.test(style)) throw Error("Profile cannot adjust " + what + " in notaya.sty");
  return style.replace(pattern, replacement);
}

export function profileStyle(style: string, name: Profile) {
  if (name === "book") return style;
  const p = profiles[name];
  const header =
    "paperwidth=" +
    p.width +
    "mm,paperheight=" +
    p.height +
    "mm,left=" +
    p.left +
    "mm,right=" +
    p.right +
    "mm,top=" +
    p.top +
    "mm,bottom=" +
    p.bottom +
    "mm";
  let result = swap(
    style,
    /\\RequirePackage\[[^\]]*\]\{geometry\}/,
    "\\RequirePackage[" + header + ",headheight=15pt,headsep=6mm,footskip=11mm]{geometry}",
    "page geometry",
  );
  result = swap(result, /fontsize=[\d.]+pt/, "fontsize=" + p.size + "pt", "body size");
  result = swap(
    result,
    /\\f@size pt=[\d.]+pt/,
    "\\f@size pt=" + p.size + "pt",
    "paragraph marker size",
  );
  if (name === "compact" || name === "one-page") {
    result = swap(result, /\\linespread\{[\d.]+\}/, "\\linespread{1.02}", "line spread");
    result = swap(
      result,
      /\\setlength\{\\parskip\}\{[^}]*\}/,
      "\\setlength{\\parskip}{3pt plus 1pt}",
      "paragraph gap",
    );
  }
  if (name === "print")
    result +=
      "\n\\hypersetup{linkcolor=black,urlcolor=black,citecolor=black}\n" +
      "\\lstset{keywordstyle=\\bfseries,commentstyle=\\itshape,stringstyle=\\normalfont,numberstyle=\\scriptsize,backgroundcolor=\\color{white},postbreak={}}\n";
  if (name === "textbook")
    result += "\n\\AddToHook{cmd/lesson/before}{\\clearpage}\n\\numberwithin{equation}{section}\n";
  if (name === "mobile") {
    result = swap(result, /\\fontsize\{27\}\{32\}/, "\\fontsize{22}{25}", "title size");
    result = swap(result, /\\fontsize\{18\}\{22\}/g, "\\fontsize{15}{18}", "heading size");
    result = swap(result, /\\fontsize\{9\}\{11\}/, "\\fontsize{8}{10}", "running head size");
  }
  return result;
}
