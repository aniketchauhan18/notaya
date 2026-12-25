import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const tpl = readFileSync("assets/notes-template.tex", "utf8");

test("template has no paragraph indent, uses paragraph gap", () => {
  assert.match(tpl, /\\setlength\{\\parindent\}\{0pt\}/);
  assert.match(tpl, /\\setlength\{\\parskip\}\{6pt/);
});

test("template code blocks use Plan D palette and filename header", () => {
  assert.match(tpl, /lstdefinelanguage\{TypeScript\}/);
  assert.match(tpl, /codeheader/);
  assert.doesNotMatch(tpl, /\\usepackage{minted}/);
});

test("template margins and heading hierarchy stay locked", () => {
  assert.match(tpl, /left=2\.2cm,right=2\.2cm/);
  assert.match(tpl, /\\titleformat\{\\section\}/);
});
