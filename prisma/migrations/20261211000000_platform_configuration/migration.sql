BEGIN;
-- CreateTable
CREATE TABLE "site_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "name" VARCHAR(50) NOT NULL DEFAULT 'JobHub',
    "support" VARCHAR(254) NOT NULL DEFAULT 'support@example.com',
    "registration" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "site_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_categories" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "nameKey" VARCHAR(120) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "job_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_events" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "action" VARCHAR(40) NOT NULL,
    "before" JSONB NOT NULL,
    "after" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "job_categories_name_key" ON "job_categories"("name");

-- CreateIndex
CREATE INDEX "job_categories_nameKey_idx" ON "job_categories"("nameKey");

-- CreateIndex
CREATE INDEX "platform_events_createdAt_id_idx" ON "platform_events"("createdAt", "id");


-- Keep every existing vacancy label and saved-search direction before adding the FK.
INSERT INTO site_settings (id,"updatedAt") VALUES (1,CURRENT_TIMESTAMP);
CREATE FUNCTION pg_temp.decode_query(value text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE output bytea := ''::bytea; position integer := 1; token text;
BEGIN
WHILE position <= length(value) LOOP
 token := substr(value,position,1);
 IF token='%' THEN output := output || decode(substr(value,position+1,2),'hex'); position := position+3;
 ELSE output := output || convert_to(CASE WHEN token='+' THEN ' ' ELSE token END,'UTF8'); position := position+1;
 END IF;
END LOOP;
RETURN convert_from(output,'UTF8');
END $$;
INSERT INTO job_categories (id,name,"nameKey","updatedAt")
SELECT md5('job-category:' || name)::uuid::text,name,lower(name),CURRENT_TIMESTAMP FROM (
 SELECT unnest(ARRAY['Разработка','Дизайн','Маркетинг','Аналитика','Менеджмент']) AS name
 UNION SELECT category FROM vacancies
 UNION SELECT pg_temp.decode_query(matches[1]) FROM saved_searches CROSS JOIN LATERAL regexp_matches(query,'(?:^|&)category=([^&]+)','g') AS matches
) AS existing WHERE length(name) BETWEEN 1 AND 120;

-- AddForeignKey
ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_category_fkey" FOREIGN KEY ("category") REFERENCES "job_categories"("name") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "platform_events" ADD CONSTRAINT "platform_events_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE site_settings ADD CONSTRAINT site_singleton_check CHECK (id=1), ADD CONSTRAINT site_version_check CHECK (version>0);
ALTER TABLE job_categories ADD CONSTRAINT category_version_check CHECK (version>0);
ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON site_settings FROM PUBLIC;
ALTER TABLE job_categories ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON job_categories FROM PUBLIC;
ALTER TABLE platform_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON platform_events FROM PUBLIC;
DO $$ BEGIN
IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON site_settings,job_categories,platform_events FROM anon; END IF;
IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON site_settings,job_categories,platform_events FROM authenticated; END IF;
END $$;

COMMIT;
