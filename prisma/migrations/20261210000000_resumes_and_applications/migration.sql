-- CreateEnum
CREATE TYPE "ResumeVisibility" AS ENUM ('private', 'application');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('Submitted', 'Viewed', 'Interview', 'Accepted', 'Rejected', 'Withdrawn');

-- CreateTable
CREATE TABLE "seeker_profiles" (
    "userId" TEXT NOT NULL,
    "title" VARCHAR(120) NOT NULL DEFAULT '',
    "phone" VARCHAR(40) NOT NULL DEFAULT '',
    "city" VARCHAR(80) NOT NULL DEFAULT '',
    "bio" TEXT NOT NULL DEFAULT '',
    "avatarData" BYTEA,
    "avatarMime" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "seeker_profiles_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "resumes" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "phone" VARCHAR(40) NOT NULL DEFAULT '',
    "city" VARCHAR(80) NOT NULL,
    "summary" TEXT NOT NULL DEFAULT '',
    "skills" TEXT NOT NULL DEFAULT '',
    "experience" TEXT NOT NULL DEFAULT '',
    "education" TEXT NOT NULL DEFAULT '',
    "languages" TEXT NOT NULL DEFAULT '',
    "portfolio" VARCHAR(500) NOT NULL DEFAULT '',
    "visibility" "ResumeVisibility" NOT NULL DEFAULT 'private',
    "fileName" VARCHAR(180) NOT NULL DEFAULT '',
    "fileData" BYTEA,
    "legacyId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "resumes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_applications" (
    "id" TEXT NOT NULL,
    "applicantId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "resumeId" TEXT,
    "resumeSnapshot" JSONB NOT NULL,
    "fileData" BYTEA,
    "jobTitle" VARCHAR(120) NOT NULL,
    "companyName" VARCHAR(120) NOT NULL,
    "jobCity" VARCHAR(80) NOT NULL,
    "coverLetter" TEXT NOT NULL DEFAULT '',
    "status" "ApplicationStatus" NOT NULL DEFAULT 'Submitted',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "job_applications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "resumes_ownerId_updatedAt_idx" ON "resumes"("ownerId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "resumes_ownerId_legacyId_key" ON "resumes"("ownerId", "legacyId");

-- CreateIndex
CREATE INDEX "job_applications_applicantId_createdAt_idx" ON "job_applications"("applicantId", "createdAt");

-- CreateIndex
CREATE INDEX "job_applications_jobId_status_idx" ON "job_applications"("jobId", "status");

-- AddForeignKey
ALTER TABLE "seeker_profiles" ADD CONSTRAINT "seeker_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resumes" ADD CONSTRAINT "resumes_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_applications" ADD CONSTRAINT "job_applications_applicantId_fkey" FOREIGN KEY ("applicantId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_applications" ADD CONSTRAINT "job_applications_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "vacancies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_applications" ADD CONSTRAINT "job_applications_resumeId_fkey" FOREIGN KEY ("resumeId") REFERENCES "resumes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A withdrawn application permits a new submission; concurrent active duplicates do not.
CREATE UNIQUE INDEX "job_applications_one_active" ON "job_applications" ("applicantId", "jobId") WHERE "status" <> 'Withdrawn';
ALTER TABLE "seeker_profiles" ADD CONSTRAINT "profile_version_positive" CHECK (version > 0);
ALTER TABLE "resumes" ADD CONSTRAINT "resume_version_positive" CHECK (version > 0);
ALTER TABLE "resumes" ADD CONSTRAINT "resume_pdf_limit" CHECK (octet_length("fileData") <= 1048576);
ALTER TABLE "job_applications" ADD CONSTRAINT "application_version_positive" CHECK (version > 0);
ALTER TABLE "job_applications" ADD CONSTRAINT "application_snapshot_object" CHECK (jsonb_typeof("resumeSnapshot") = 'object');
ALTER TABLE "job_applications" ADD CONSTRAINT "application_pdf_limit" CHECK (octet_length("fileData") <= 1048576);

DO $$
DECLARE table_name text; role_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['seeker_profiles', 'resumes', 'job_applications'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC', table_name);
    FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
        EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM %I', table_name, role_name);
      END IF;
    END LOOP;
  END LOOP;
END $$;
