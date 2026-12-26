import { loadStudy, researchSummary } from "./study.js";
try {
  const { study, errors, warnings } = loadStudy(process.argv[2]);
  console.log(
    JSON.stringify(
      {
        status: errors.length ? "failed" : warnings.length ? "incomplete" : "passed",
        checks: ["schema", "dependencies", "goals", "evidence", "files"],
        research: study ? researchSummary(study) : undefined,
        errors,
        warnings,
      },
      null,
      2,
    ),
  );
  if (errors.length || warnings.length) process.exitCode = 1;
} catch (e) {
  console.log(JSON.stringify({ status: "error", errors: [{ code: "INPUT", message: String(e) }] }));
  process.exitCode = 2;
}
