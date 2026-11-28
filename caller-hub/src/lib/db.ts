import pg from "pg";
import { env } from "./env.js";

// Tables are owned by Prisma in caller-live; the hub uses plain SQL.
export const pool = new pg.Pool({ connectionString: env.databaseUrl });

// An idle client dropping its connection would otherwise crash the process.
pool.on("error", (error) => console.error("[db]", error.message));
