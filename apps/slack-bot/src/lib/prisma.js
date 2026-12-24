import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import metrics from "../metrics.js";

const adapter = new PrismaPg({
  connectionString:
    process.env.PG_DATABASE_URL || "postgresql://localhost:5432/postgres",
});

let prisma = new PrismaClient({ adapter }).$extends({
  // extend prisma client
  // to send query metrics such as latency & failures
  query: {
    async $allOperations({ operation, model, args, query }) {
      const metricKey = `${operation}_${model}`;
      try {
        const start = performance.now();
        const queryResult = await query(args);
        const time = performance.now() - start;

        metrics.timing(metricKey, time);

        return queryResult;
      } catch {
        metrics.increment(`errors.${metricKey}`, 1);
      }
      return;
    },
  },
});

// the prisma wrapper above turns failed queries into undefined
export const must = (result) => {
  if (result === undefined) throw new Error("Database query failed");
  return result;
};

export default prisma;
