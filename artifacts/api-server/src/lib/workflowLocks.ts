import { and, asc, eq, inArray } from "drizzle-orm";
import { casesTable, db, tasksTable } from "@workspace/db";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** All task writers lock cases in ID order before locking the task itself. */
export async function lockTaskContext(tx: Transaction, id: number, nextCaseId?: number | null) {
  const [snapshot] = await tx.select().from(tasksTable).where(eq(tasksTable.id, id));
  if (!snapshot) return { task: null, parents: [], conflict: false };
  const ids = [...new Set([snapshot.caseId, nextCaseId].filter((id): id is number => !!id))].sort((a, b) => a - b);
  const parents = ids.length ? await tx.select().from(casesTable).where(inArray(casesTable.id, ids)).orderBy(asc(casesTable.id)).for("update") : [];
  const [task] = await tx.select().from(tasksTable).where(eq(tasksTable.id, id)).for("update");
  return { task, parents, conflict: !!task && task.caseId !== snapshot.caseId };
}

export async function syncCaseProgress(tx: Transaction, ids: Array<number | null | undefined>) {
  for (const id of new Set(ids)) {
    if (!id) continue;
    const tasks = await tx.select({ status: tasksTable.status }).from(tasksTable).where(eq(tasksTable.caseId, id));
    const progress = tasks.length ? Math.floor(100 * tasks.filter(task => task.status === "completed").length / tasks.length) : 0;
    await tx.update(casesTable).set({ progress, updatedAt: new Date() }).where(and(eq(casesTable.id, id)));
  }
}
