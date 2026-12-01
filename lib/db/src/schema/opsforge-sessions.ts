import {
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const opsforgeSessionsTable = pgTable(
  "opsforge_sessions",
  {
    id: text("id").notNull(),
    environment: text("environment").notNull(),
    state: jsonb("state").$type<Record<string, unknown>>().notNull(),
    revision: integer("revision").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    primaryKey({ columns: [table.id, table.environment] }),
    index("opsforge_sessions_updated_at_idx").on(table.updatedAt),
  ],
);

export type OpsforgeSession = typeof opsforgeSessionsTable.$inferSelect;
