import { z } from "zod";
import type { DiagramSpec } from "./types.js";
const text = z.string().regex(/\S/);
const color = z
  .string()
  .regex(
    /^(?:#(?:[a-f\d]{3,4}|[a-f\d]{6}|[a-f\d]{8})|transparent|none|black|white|red|green|blue|gr[ae]y|orange|purple|yellow)$/i,
  );
const point = z.object({ x: z.number(), y: z.number() });
const size = z.number().positive();
const rectangle = point.extend({ w: size, h: size, fill: color, label: text });
const schema = z
  .object({
    title: text,
    alt: text.optional(),
    footer: z.string().optional(),
    direction: z.enum(["horizontal", "vertical"]).optional(),
    width: size.optional(),
    height: size.optional(),
    boxes: z
      .array(
        rectangle.extend({
          id: text,
          shape: z
            .enum([
              "rect",
              "ellipse",
              "diamond",
              "cylinder",
              "hexagon",
              "parallelogram",
              "cloud",
              "person",
              "document",
              "cube",
              "stacked",
              "stadium",
              "uml",
            ])
            .optional(),
        }),
      )
      .min(1),
    containers: z.array(rectangle.extend({ border: color })).optional(),
    connectors: z.array(
      z.object({
        from: text,
        to: text,
        points: z.array(point).min(2),
        color: color.optional(),
        label: z.string().optional(),
        dashed: z.boolean().optional(),
        noArrow: z.boolean().optional(),
        ring: z.boolean().optional(),
      }),
    ),
  })
  .superRefine((spec, ctx) => {
    const ids = new Set<string>();
    spec.boxes.forEach(({ id }, i) => {
      if (ids.has(id))
        ctx.addIssue({ code: "custom", path: ["boxes", i, "id"], message: "Duplicate box " + id });
      ids.add(id);
    });
    spec.connectors.forEach((edge, i) => {
      for (const end of ["from", "to"] as const)
        if (!ids.has(edge[end]))
          ctx.addIssue({
            code: "custom",
            path: ["connectors", i, end],
            message: "Unknown box " + edge[end],
          });
    });
  });
export function validateSpec(raw: unknown): DiagramSpec {
  const result = schema.safeParse(raw);
  if (!result.success)
    throw Error(result.error.issues.map((i) => i.path.join(".") + ": " + i.message).join("\n"));
  return result.data;
}
