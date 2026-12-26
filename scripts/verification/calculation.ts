import { Decimal } from "decimal.js";
import { z } from "zod";
import type { Diagnostic } from "../research/study.js";
const num = z
  .string()
  .regex(/^-?\d+(?:\.\d+)?$/)
  .max(80);
const unit = z.enum(["ms", "s", "min", "h", "mm", "cm", "m", "km", "g", "kg"]);
const units = {
  ms: ["time", 1],
  s: ["time", 1000],
  min: ["time", 60000],
  h: ["time", 3600000],
  mm: ["length", 1],
  cm: ["length", 10],
  m: ["length", 1000],
  km: ["length", 1000000],
  g: ["mass", 1],
  kg: ["mass", 1000],
} as const;
export const calculation = z
  .object({
    id: z.string().regex(/^[a-zA-Z][\w-]*$/),
    section: z.string().min(1),
    expression: z.string().min(1).max(512),
    inputs: z.record(z.string().regex(/^[a-zA-Z]+$/), num).optional(),
    expected: num,
    unit: unit.optional(),
    from: unit.optional(),
    places: z.number().int().min(0).max(12).optional(),
    answer: z.string().optional(),
  })
  .strict();
export type Calculation = z.infer<typeof calculation>;
const D = Decimal.clone({ precision: 96 });
export function evaluateMath(raw: string, inputs: Record<string, string> = {}) {
  if (raw.length > 512) throw Error("Expression too long");
  const tokens = raw.match(/\d+(?:\.\d+)?|[A-Za-z]+|[^\s]/g) ?? [];
  let i = 0;
  function take(s: string) {
    if (tokens[i] !== s) return false;
    i++;
    return true;
  }
  function factor(): Decimal {
    if (take("-")) return factor().neg();
    if (take("+")) return factor();
    let x: Decimal;
    if (take("(")) {
      x = sum();
      if (!take(")")) throw Error("Missing parenthesis");
    } else {
      const token = tokens[i++];
      if (!token) throw Error("Expected a value");
      if (/^\d/.test(token)) x = new D(token);
      else if (Object.hasOwn(inputs, token)) x = new D(inputs[token]);
      else throw Error("Unsupported term " + token);
    }
    if (take("%")) x = x.div(100);
    if (take("^")) {
      const exp = factor();
      if (!exp.isInteger() || exp.abs().gt(100)) throw Error("Unsupported exponent");
      x = x.pow(exp);
    }
    return x;
  }
  function product() {
    let x = factor();
    while (true) {
      if (take("*") || tokens[i] === "(") x = x.mul(factor());
      else if (take("/")) x = x.div(factor());
      else return x;
    }
  }
  function sum() {
    let x = product();
    while (true) {
      if (take("+")) x = x.plus(product());
      else if (take("-")) x = x.minus(product());
      else return x;
    }
  }
  const result = sum();
  if (i !== tokens.length || !result.isFinite() || Math.abs(result.e) > 1000)
    throw Error("Invalid or unsupported calculation");
  return result;
}
export function compute(c: Calculation) {
  let result = evaluateMath(c.expression, c.inputs);
  if (c.from) {
    if (!c.unit || units[c.from][0] !== units[c.unit][0]) throw Error("Incompatible conversion");
    result = result.mul(units[c.from][1]).div(units[c.unit][1]);
  }
  return c.places === undefined ? result : result.toDecimalPlaces(c.places, D.ROUND_HALF_UP);
}
export function checkCalculations(records: Calculation[], errors: Diagnostic[]) {
  const ids = new Set<string>();
  for (const c of records) {
    try {
      if (ids.has(c.id)) throw Error("Duplicate calculation");
      ids.add(c.id);
      const x = compute(c);
      if (!x.eq(c.expected))
        throw Error(c.expression + " gives " + x + " instead of " + c.expected);
    } catch (e) {
      errors.push({ code: "CALCULATION", path: c.id, message: String(e) });
    }
  }
}
export function checkEquations(
  tex: string,
  pdf: string,
  records: Calculation[],
  errors: Diagnostic[],
  positions: string[] = [],
) {
  const checked: string[] = [],
    review: string[] = [];
  for (const c of records) {
    const visible = c.expected + (c.unit ?? "");
    const at = tex.indexOf("\\studyvalue{" + c.id + "}");
    const prefix = tex.slice(0, at);
    const owners = c.answer
      ? ["\\task{" + c.answer + "}", "\\nyanswer{" + c.answer + "}"]
      : ["\\lesson{" + c.section + "}"];
    const pos = Math.max(
      ...owners.map((owner) => prefix.lastIndexOf(owner.slice(0, owner.indexOf("{") + 1))),
    );
    const page = positions.find((r) => r.includes("|value|" + c.id + "|"))?.split("|")[0];
    const printed = (page ? (pdf.split("\f")[Number(page) - 1] ?? "") : positions.length ? "" : pdf)
      .replace(/−/g, "-")
      .split(/\s+/);
    const present = printed.some((s, i) =>
      [s, s + printed[i + 1]].some((t) => t.replace(/[.,;:]$/, "") === visible),
    );
    if (at < 0 || pos < 0 || !owners.some((owner) => prefix.startsWith(owner, pos)) || !present)
      errors.push({
        code: "PRINTED_VALUE",
        path: c.id,
        message: "Insert the verified result in its declared passage using studyvalue",
      });
    else checked.push(c.id);
  }
  for (const match of tex.matchAll(/(?<!\\)\$([^$]+)\$|\\\[([\s\S]*?)\\\]|\\\(([\s\S]*?)\\\)/g)) {
    const raw = (match[1] ?? match[2] ?? match[3]).trim();
    const eq = raw
      .replace(/\\(?:times|cdot)/g, "*")
      .replace(/\\%/g, "%")
      .replace(/\\leq?/g, "<=")
      .replace(/\\geq?/g, ">=")
      .replace(/\\frac\{(\d+)\}\{(\d+)\}/g, "($1/$2)")
      .replace(/[.,]$/, "");
    if (!/[=<>]/.test(eq)) continue;
    const parts = eq.split(/(<=|>=|=|<|>)/);
    try {
      const nums = parts.filter((_, i) => i % 2 === 0).map((v) => evaluateMath(v));
      for (let i = 1; i < nums.length; i++) {
        const a = nums[i - 1],
          b = nums[i],
          op = parts[i * 2 - 1];
        const valid =
          op === "="
            ? a.eq(b)
            : op === "<"
              ? a.lt(b)
              : op === ">"
                ? a.gt(b)
                : op === "<="
                  ? a.lte(b)
                  : a.gte(b);
        if (!valid)
          errors.push({
            code: "ARITHMETIC",
            path: "main.tex:" + tex.slice(0, match.index).split("\n").length,
            message: raw + " compares " + a + " " + op + " " + b + ". Recompute the answer.",
          });
      }
      if (!errors.some((e) => e.code === "ARITHMETIC" && e.message.startsWith(raw + " ")))
        checked.push(raw);
    } catch {
      review.push(raw);
    }
  }
  return { checked, review };
}
