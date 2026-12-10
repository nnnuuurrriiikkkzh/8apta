import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { databasePoolConfig } from "@/lib/database-config";

const globalDb = globalThis as unknown as { prisma?: PrismaClient };
export const db = globalDb.prisma ?? new PrismaClient({
  adapter: new PrismaPg(databasePoolConfig(process.env)),
});

if (process.env.NODE_ENV !== "production") globalDb.prisma = db;
