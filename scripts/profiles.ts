import type { Study } from "./study.js";
export type Profile = NonNullable<Study["profile"]>;
const standard = { width: 210, height: 297, left: 20, right: 20, top: 21, bottom: 23, size: 13 };
export const profiles = {
  book: standard,
  textbook: { ...standard },
  compact: { ...standard, left: 23, right: 23, size: 12 },
  mobile: { ...standard, width: 148, height: 210, left: 13, right: 13, size: 12 },
  print: { ...standard, left: 24, right: 18, bottom: 27 },
  "one-page": { ...standard, width: 297, height: 210, left: 16, right: 16, size: 10 },
};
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
  let result = style
    .replace("inner=20mm,outer=20mm,top=21mm,bottom=23mm", header)
    .replace("fontsize=13pt", "fontsize=" + p.size + "pt")
    .replace("\\f@size pt=13pt", "\\f@size pt=" + p.size + "pt");
  if (name === "compact" || name === "one-page")
    result = result
      .replace("\\linespread{1.07}", "\\linespread{1}")
      .replace("\\parskip}{4pt", "\\parskip}{2pt");
  if (name === "print")
    result +=
      "\n\\lstset{keywordstyle=\\bfseries,commentstyle=\\itshape,stringstyle=\\normalfont,numberstyle=\\scriptsize,postbreak={}}\n";
  if (name === "textbook")
    result += "\n\\AddToHook{cmd/lesson/before}{\\clearpage}\n\\numberwithin{equation}{section}\n";
  if (name === "mobile")
    result = result
      .replace("\\fontsize{28}{32}", "\\fontsize{22}{25}")
      .replace("\\fontsize{20}{23}", "\\fontsize{17}{20}")
      .replace("\\fontsize{9}{11}", "\\fontsize{7}{9}");
  return result;
}
