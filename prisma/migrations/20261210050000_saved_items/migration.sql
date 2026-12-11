-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "jobId" TEXT;

-- CreateTable
CREATE TABLE "favorites" (
    "userId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "favorites_pkey" PRIMARY KEY ("userId","jobId")
);

-- CreateTable
CREATE TABLE "saved_searches" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "query" VARCHAR(16000) NOT NULL,
    "queryKey" VARCHAR(64) NOT NULL,
    "alerts" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "saved_searches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "favorites_jobId_idx" ON "favorites"("jobId");

-- CreateIndex
CREATE INDEX "saved_searches_alerts_id_idx" ON "saved_searches"("alerts", "id");

-- CreateIndex
CREATE UNIQUE INDEX "saved_searches_userId_queryKey_key" ON "saved_searches"("userId", "queryKey");

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "vacancies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "vacancies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_searches" ADD CONSTRAINT "saved_searches_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE saved_searches ADD CONSTRAINT saved_search_version_check CHECK (version > 0);
ALTER TABLE favorites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON favorites FROM PUBLIC;
ALTER TABLE saved_searches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON saved_searches FROM PUBLIC;
DO $$ BEGIN
IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON favorites,saved_searches FROM anon; END IF;
IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON favorites,saved_searches FROM authenticated; END IF;
END $$;
