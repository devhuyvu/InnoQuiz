import { env } from "./environment.js";
import pg from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import * as PrismaAll from "@prisma/client";
import { observePoolAcquire } from "../utils/catalogTelemetry.js";

class InstrumentedPool extends pg.Pool {
  connect(callback) {
    const observe = observePoolAcquire(this.waitingCount);
    if (!observe) return super.connect(callback);
    // pg supports callback acquisition internally and promises in the adapter.
    if (callback) {
      return super.connect((...args) => {
        observe();
        callback(...args);
      });
    }
    return super.connect().finally(observe);
  }
}

// Establish connection pool using node-postgres
const pool = new InstrumentedPool({
  connectionString: env.DATABASE_URL || process.env.DATABASE_URL,
});
export const databaseSchema = process.env.DATABASE_SCHEMA || new URL(env.DATABASE_URL || process.env.DATABASE_URL).searchParams.get('schema') || 'public';
if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(databaseSchema)) throw new Error('Invalid database schema configuration');
const adapter = new PrismaPg(pool, { schema: databaseSchema });

// Instantiate client with the driver adapter
export const prisma = new PrismaAll.PrismaClient({ adapter });

export async function disconnectDatabase() {
  await prisma.$disconnect();
  await pool.end();
}
