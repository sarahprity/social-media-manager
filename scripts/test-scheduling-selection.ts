import assert from "node:assert/strict";

type Job = { id: string; status: "pending"|"scheduled"|"publishing"|"action_required"|"published"|"failed"; scheduledFor: Date|null; errorMessage?: string|null; completedAt?: Date|null };

function pickDue(now: Date, jobs: Job[]) {
  const due = jobs.filter(j => j.status === "scheduled" && j.scheduledFor && j.scheduledFor.getTime() <= now.getTime()).sort((a,b)=>a.scheduledFor!.getTime()-b.scheduledFor!.getTime())[0];
  if (!due || !due.scheduledFor) {
    const pending = jobs.find(j => j.status === "pending");
    return { action: pending ? "run" : "none", jobId: pending?.id ?? null };
  }
  const ageMs = now.getTime() - due.scheduledFor.getTime();
  if (ageMs > 10*60*1000) return { action: "missed", jobId: due.id };
  return { action: "claim", jobId: due.id };
}

const now = new Date("2026-05-20T03:30:00.000Z");
assert.deepEqual(pickDue(now, [{id:"a",status:"scheduled",scheduledFor:new Date("2026-05-20T03:30:00.000Z")}]), {action:"claim",jobId:"a"});
assert.deepEqual(pickDue(now, [{id:"a",status:"scheduled",scheduledFor:new Date("2026-05-20T03:20:00.000Z")}]), {action:"claim",jobId:"a"}); // exactly 10 min grace
assert.deepEqual(pickDue(now, [{id:"a",status:"scheduled",scheduledFor:new Date("2026-05-20T03:19:59.000Z")}]), {action:"missed",jobId:"a"});
assert.deepEqual(pickDue(now, [{id:"a",status:"scheduled",scheduledFor:new Date("2026-05-20T03:00:00.000Z")}]), {action:"missed",jobId:"a"});
assert.deepEqual(pickDue(now, [{id:"a",status:"scheduled",scheduledFor:new Date("2026-05-20T04:00:00.000Z")},{id:"b",status:"pending",scheduledFor:null}]), {action:"run",jobId:"b"});
assert.deepEqual(pickDue(now, []), {action:"none",jobId:null});

console.log("schedule selection tests passed");
