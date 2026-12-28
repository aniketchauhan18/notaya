export function output(json: boolean) {
  const result: Record<string, unknown> = {};
  function log(value: unknown, key?: string) {
    if (!json) console.log(JSON.stringify(value, null, 2));
    else if (key) result[key] = value;
    else Object.assign(result, value);
  }
  function message(value: string) {
    if (!json) return console.log(value);
    try {
      log(JSON.parse(value));
    } catch {
      log({ message: value });
    }
  }
  function finish() {
    if (json) console.log(JSON.stringify({ ...result, exitCode: Number(process.exitCode ?? 0) }));
  }
  return { log, message, finish };
}
