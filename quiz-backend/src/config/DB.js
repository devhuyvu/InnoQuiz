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

function schemaFromDatabaseUrl(connectionString) {
  if (!connectionString) {
    throw new Error("Thiếu DATABASE_URL. Thêm biến này vào môi trường chạy hoặc tệp quiz-backend/.env.");
  }
  try {
    return new URL(connectionString).searchParams.get("schema") || "public";
  } catch {
    throw new Error("DATABASE_URL không hợp lệ. Hãy kiểm tra lại chuỗi kết nối PostgreSQL trong cấu hình backend.");
  }
}

const connectionString = env.DATABASE_URL || process.env.DATABASE_URL;
export const databaseSchema = process.env.DATABASE_SCHEMA || schemaFromDatabaseUrl(connectionString);
if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(databaseSchema)) throw new Error('Invalid database schema configuration');

const pool = new InstrumentedPool({
  connectionString,
});
const adapter = new PrismaPg(pool, { schema: databaseSchema });

// Instantiate client with the driver adapter
export const prisma = new PrismaAll.PrismaClient({ adapter });

export async function disconnectDatabase() {
  await prisma.$disconnect();
  await pool.end();
}
