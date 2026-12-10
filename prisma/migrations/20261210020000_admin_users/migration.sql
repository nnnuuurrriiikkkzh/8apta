-- AlterTable
ALTER TABLE "users" ADD COLUMN     "accessVersion" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "user_access_events" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "targetId" TEXT NOT NULL,
    "oldRole" TEXT NOT NULL,
    "newRole" TEXT NOT NULL,
    "oldBlocked" BOOLEAN NOT NULL,
    "newBlocked" BOOLEAN NOT NULL,
    "reason" VARCHAR(1000) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_access_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "user_access_events_createdAt_id_idx" ON "user_access_events"("createdAt", "id");

-- CreateIndex
CREATE INDEX "user_access_events_targetId_createdAt_idx" ON "user_access_events"("targetId", "createdAt");

-- AddForeignKey
ALTER TABLE "user_access_events" ADD CONSTRAINT "user_access_events_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_access_events" ADD CONSTRAINT "user_access_events_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE users ADD CONSTRAINT user_access_version_positive CHECK ("accessVersion" > 0);
ALTER TABLE user_access_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE user_access_events FROM PUBLIC;
DO $$
DECLARE role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE user_access_events FROM %I', role_name);
    END IF;
  END LOOP;
END $$;
