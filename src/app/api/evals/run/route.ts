// POST /api/evals/run — run every scripted eval scenario and record
// the result. Runs in demo mode (deterministic), so a run is
// reproducible. Returns { total, passed, failed, results }.

import { adminGuard } from "@/lib/admin-auth";
import { runEvalScenarios } from "@/lib/evals";

// Admin-only: a run writes to the database, so visitors must not be
// able to start one.
export async function POST(request: Request) {
  const rejected = adminGuard(request);
  if (rejected) return rejected;

  try {
    return Response.json(await runEvalScenarios());
  } catch (error) {
    console.error("Could not run evals:", error);
    return Response.json(
      { error: "Evals could not run — the database isn't reachable." },
      { status: 503 },
    );
  }
}
