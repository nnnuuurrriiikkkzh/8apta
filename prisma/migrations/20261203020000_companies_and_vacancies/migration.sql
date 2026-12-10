-- CreateEnum
CREATE TYPE "VacancyStatus" AS ENUM ('Draft', 'Pending', 'Published', 'Rejected', 'Closed', 'Archived');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "activeCompanyId" TEXT;

-- CreateTable
CREATE TABLE "companies" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "name" VARCHAR(120) NOT NULL,
    "nameKey" TEXT NOT NULL,
    "city" VARCHAR(80) NOT NULL,
    "industry" VARCHAR(120) NOT NULL,
    "size" VARCHAR(80) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "website" VARCHAR(500) NOT NULL DEFAULT '',
    "description" TEXT NOT NULL,
    "logoData" BYTEA,
    "logoMime" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "blocked" BOOLEAN NOT NULL DEFAULT false,
    "moderationReason" TEXT NOT NULL DEFAULT '',
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "legacyId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_branches" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "city" VARCHAR(80) NOT NULL,
    "address" VARCHAR(250) NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "company_branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vacancies" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "title" VARCHAR(120) NOT NULL,
    "category" VARCHAR(120) NOT NULL,
    "format" VARCHAR(40) NOT NULL,
    "employment" VARCHAR(60) NOT NULL,
    "experience" VARCHAR(40) NOT NULL,
    "min" INTEGER NOT NULL,
    "max" INTEGER NOT NULL,
    "tags" TEXT[],
    "description" TEXT NOT NULL,
    "tasks" TEXT[],
    "requirements" TEXT[],
    "conditions" TEXT NOT NULL,
    "status" "VacancyStatus" NOT NULL DEFAULT 'Draft',
    "reason" TEXT NOT NULL DEFAULT '',
    "moderationLocked" BOOLEAN NOT NULL DEFAULT false,
    "color" TEXT NOT NULL DEFAULT '#e9e1fa',
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "legacyId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "publishedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "vacancies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog_events" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "catalog_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "companies_nameKey_key" ON "companies"("nameKey");

-- CreateIndex
CREATE INDEX "companies_ownerId_idx" ON "companies"("ownerId");

-- CreateIndex
CREATE INDEX "companies_blocked_city_idx" ON "companies"("blocked", "city");

-- CreateIndex
CREATE UNIQUE INDEX "companies_ownerId_legacyId_key" ON "companies"("ownerId", "legacyId");

-- CreateIndex
CREATE INDEX "company_branches_companyId_idx" ON "company_branches"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "company_branches_id_companyId_key" ON "company_branches"("id", "companyId");

-- CreateIndex
CREATE INDEX "vacancies_companyId_status_idx" ON "vacancies"("companyId", "status");

-- CreateIndex
CREATE INDEX "vacancies_status_publishedAt_idx" ON "vacancies"("status", "publishedAt");

-- CreateIndex
CREATE INDEX "vacancies_branchId_companyId_idx" ON "vacancies"("branchId", "companyId");

-- CreateIndex
CREATE UNIQUE INDEX "vacancies_companyId_legacyId_key" ON "vacancies"("companyId", "legacyId");

-- CreateIndex
CREATE INDEX "catalog_events_companyId_createdAt_idx" ON "catalog_events"("companyId", "createdAt");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_activeCompanyId_fkey" FOREIGN KEY ("activeCompanyId") REFERENCES "companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "companies" ADD CONSTRAINT "companies_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_branches" ADD CONSTRAINT "company_branches_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "company_branches"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalog_events" ADD CONSTRAINT "catalog_events_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalog_events" ADD CONSTRAINT "catalog_events_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Keep salary and revision invariants even for maintenance scripts.
ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_salary_check" CHECK ("min" >= 0 AND "max" >= "min" AND "max" <= 100000000);
ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_version_check" CHECK ("version" > 0);
ALTER TABLE "companies" ADD CONSTRAINT "companies_version_check" CHECK ("version" > 0);

