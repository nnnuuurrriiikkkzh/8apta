-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "staffScope" TEXT;

-- CreateTable
CREATE TABLE "support_tickets" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "subject" VARCHAR(120) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Open',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_messages" (
    "id" TEXT NOT NULL,
    "sequence" SERIAL NOT NULL,
    "ticketId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'message',
    "text" VARCHAR(4000) NOT NULL,
    "oldStatus" TEXT,
    "newStatus" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reports" (
    "id" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "jobId" TEXT,
    "targetId" TEXT NOT NULL,
    "target" VARCHAR(120) NOT NULL,
    "reason" VARCHAR(80) NOT NULL,
    "description" VARCHAR(2000) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Open',
    "decision" VARCHAR(2000) NOT NULL DEFAULT '',
    "escalated" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_events" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "actorId" TEXT,
    "oldStatus" TEXT NOT NULL,
    "newStatus" TEXT NOT NULL,
    "decision" VARCHAR(2000) NOT NULL,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "warned" BOOLEAN NOT NULL DEFAULT false,
    "escalated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "support_tickets_ownerId_updatedAt_idx" ON "support_tickets"("ownerId", "updatedAt");

-- CreateIndex
CREATE INDEX "support_tickets_status_updatedAt_idx" ON "support_tickets"("status", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "support_tickets_ownerId_clientId_key" ON "support_tickets"("ownerId", "clientId");

-- CreateIndex
CREATE UNIQUE INDEX "support_messages_sequence_key" ON "support_messages"("sequence");

-- CreateIndex
CREATE INDEX "support_messages_ticketId_sequence_idx" ON "support_messages"("ticketId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "support_messages_senderId_clientId_key" ON "support_messages"("senderId", "clientId");

-- CreateIndex
CREATE INDEX "reports_reporterId_createdAt_idx" ON "reports"("reporterId", "createdAt");

-- CreateIndex
CREATE INDEX "reports_status_escalated_updatedAt_idx" ON "reports"("status", "escalated", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "reports_reporterId_clientId_key" ON "reports"("reporterId", "clientId");

-- CreateIndex
CREATE INDEX "report_events_reportId_createdAt_idx" ON "report_events"("reportId", "createdAt");

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "vacancies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_events" ADD CONSTRAINT "report_events_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_events" ADD CONSTRAINT "report_events_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE support_tickets ADD CONSTRAINT support_status_check CHECK (status IN ('Open','InProgress','Waiting','Resolved')), ADD CONSTRAINT support_version_check CHECK (version > 0);
ALTER TABLE support_messages ADD CONSTRAINT support_side_check CHECK (side IN ('user','support')), ADD CONSTRAINT support_kind_check CHECK (kind IN ('message','status')), ADD CONSTRAINT support_text_check CHECK (length(trim(text)) > 0);
ALTER TABLE reports ADD CONSTRAINT report_status_check CHECK (status IN ('Open','InReview','Resolved','Rejected')), ADD CONSTRAINT report_version_check CHECK (version > 0), ADD CONSTRAINT report_target_check CHECK ((type = 'job' AND "jobId" IS NOT NULL AND "targetId" = "jobId") OR (type = 'company' AND "jobId" IS NULL AND "targetId" = "companyId"));
CREATE UNIQUE INDEX reports_active_target_key ON reports ("reporterId",type,"targetId") WHERE status IN ('Open','InReview');
ALTER TABLE notifications ADD CONSTRAINT notification_staff_scope_check CHECK ("staffScope" IS NULL OR "staffScope" IN ('support','reports'));
ALTER TABLE "support_tickets" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "support_tickets" FROM PUBLIC;
ALTER TABLE "support_messages" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "support_messages" FROM PUBLIC;
ALTER TABLE "reports" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "reports" FROM PUBLIC;
ALTER TABLE "report_events" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "report_events" FROM PUBLIC;
DO $$ BEGIN
IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON support_tickets,support_messages,reports,report_events FROM anon; END IF;
IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON support_tickets,support_messages,reports,report_events FROM authenticated; END IF;
END $$;
