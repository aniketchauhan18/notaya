const commands = {
  init: { usage: "GUIDE", min: 1, max: 1 },
  validate: { usage: "GUIDE", min: 1, max: 1 },
  diagrams: { usage: "GUIDE|INPUT.yaml [OUTPUT]", min: 1, max: 2, flags: ["--latex"] },
  build: { usage: "GUIDE [OUTPUT]", min: 1, max: 2 },
  generate: { usage: "GUIDE [OUTPUT]", min: 1, max: 2, flags: ["--extras"] },
  verify: { usage: "BUILD", min: 1, max: 1 },
  export: { usage: "BUILD NEW_DEST", min: 2, max: 2, flags: ["--sources", "--extras"] },
  sheet: { usage: "INPUT.txt OUTPUT", min: 2, max: 2 },
  doctor: {
    usage: "[--require diagrams|compile|inspect|full]",
    min: 0,
    max: 0,
    flags: ["--smoke"],
  },
  review: {
    usage: "prepare|check|content|compare|approve BUILD FILE [VISUAL.json]",
    min: 3,
    max: 4,
  },
};
type Command = keyof typeof commands;
type Usage = { usage: string; min: number; max: number; flags?: string[] };
export function help(command?: string) {
  const entries = Object.entries<Usage>(commands).filter(([key]) => !command || key === command);
  if (!entries.length) throw Error("Unknown command " + command);
  return (
    entries
      .map(([name, spec]) =>
        ["notaya", name, spec.usage, ...(spec.flags ?? []).map((f) => "[" + f + "]")].join(" "),
      )
      .join("\n") + "\nOptions: --help, --version, --json"
  );
}
export function parseArgs(argv: string[]) {
  const [command, ...args] = argv.filter((a) => a !== "--json");
  if (!Object.hasOwn(commands, command)) throw Error("Unknown command. Use notaya --help");
  const cmd = command as Command;
  const spec: Usage = commands[cmd];
  const positional: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (!flag.startsWith("-")) positional.push(flag);
    else if (spec.flags?.includes(flag)) continue;
    else if (
      cmd === "doctor" &&
      flag === "--require" &&
      ["diagrams", "compile", "inspect", "full"].includes(args[++i])
    )
      continue;
    else throw Error("Unsupported option " + flag + " for " + cmd);
  }
  const [src, out] = positional;
  const count = positional.length;
  if (
    count < spec.min ||
    count > spec.max ||
    (cmd === "review" && count !== (src === "approve" ? 4 : 3)) ||
    (args.includes("--latex") && !/\.ya?ml$/i.test(src))
  )
    throw Error(help(cmd));
  return { cmd, args, src, out };
}
