import { and, eq } from "drizzle-orm";
import { db, opsforgeSessionsTable } from "@workspace/db";
import {
  GetOpsforgeDemoStateResponse,
  type DemoState,
  type Environment,
} from "@workspace/api-zod";
import { createBaselineState } from "./opsforge-simulation";

async function ensureDemoState(
  sessionId: string,
  environment: Environment,
): Promise<void> {
  const where = and(
    eq(opsforgeSessionsTable.id, sessionId),
    eq(opsforgeSessionsTable.environment, environment),
  );
  const [current] = await db
    .select({ id: opsforgeSessionsTable.id })
    .from(opsforgeSessionsTable)
    .where(where)
    .limit(1);
  if (current) return;

  const initialState = createBaselineState(environment);
  await db
    .insert(opsforgeSessionsTable)
    .values({
      id: sessionId,
      environment,
      state: initialState as unknown as Record<string, unknown>,
    })
    .onConflictDoNothing();
}

export async function readDemoState(
  sessionId: string,
  environment: Environment,
): Promise<DemoState> {
  await ensureDemoState(sessionId, environment);
  const [row] = await db
    .select()
    .from(opsforgeSessionsTable)
    .where(
      and(
        eq(opsforgeSessionsTable.id, sessionId),
        eq(opsforgeSessionsTable.environment, environment),
      ),
    )
    .limit(1);

  if (!row) throw new Error("Unable to initialize the demo session.");
  return GetOpsforgeDemoStateResponse.parse(row.state);
}

export async function updateDemoState<Result>(
  sessionId: string,
  environment: Environment,
  update: (
    current: DemoState,
  ) => { state: DemoState; result: Result },
): Promise<Result> {
  await ensureDemoState(sessionId, environment);

  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(opsforgeSessionsTable)
      .where(
        and(
          eq(opsforgeSessionsTable.id, sessionId),
          eq(opsforgeSessionsTable.environment, environment),
        ),
      )
      .for("update")
      .limit(1);

    if (!row) throw new Error("Unable to load the demo session.");
    const current = GetOpsforgeDemoStateResponse.parse(row.state);
    const { state, result } = update(current);
    if (state === current) return result;
    const validated = GetOpsforgeDemoStateResponse.parse(state);

    await tx
      .update(opsforgeSessionsTable)
      .set({
        state: validated as unknown as Record<string, unknown>,
        revision: row.revision + 1,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(opsforgeSessionsTable.id, sessionId),
          eq(opsforgeSessionsTable.environment, environment),
        ),
      );

    return result;
  });
}
