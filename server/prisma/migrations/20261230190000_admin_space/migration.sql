-- Admin space: role, disabled accounts and append-only log of admin actions (ADR-0010).

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "AdminAction" AS ENUM ('USER_DISABLED', 'USER_ENABLED', 'SERVICE_DISABLED', 'SERVICE_ENABLED', 'ADMIN_GRANTED', 'ADMIN_REVOKED');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "disabledAt" TIMESTAMP(3),
ADD COLUMN     "role" "UserRole" NOT NULL DEFAULT 'USER';

-- CreateTable
CREATE TABLE "admin_log_entries" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "action" "AdminAction" NOT NULL,
    "targetId" TEXT NOT NULL,
    "targetLabel" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_log_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "admin_log_entries_createdAt_idx" ON "admin_log_entries"("createdAt");

-- CreateIndex
CREATE INDEX "admin_log_entries_targetId_createdAt_idx" ON "admin_log_entries"("targetId", "createdAt");

-- AddForeignKey
ALTER TABLE "admin_log_entries" ADD CONSTRAINT "admin_log_entries_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The log can only grow: no entry is ever changed or deleted, whatever code writes to the database.
CREATE FUNCTION "admin_log_entries_append_only"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'admin log entries cannot be modified or deleted'
    USING ERRCODE = 'integrity_constraint_violation';
END;
$$;

CREATE TRIGGER "admin_log_entries_append_only"
BEFORE UPDATE OR DELETE ON "admin_log_entries"
FOR EACH ROW EXECUTE FUNCTION "admin_log_entries_append_only"();
