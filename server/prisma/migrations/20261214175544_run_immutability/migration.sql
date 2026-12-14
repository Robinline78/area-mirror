-- Runs outlive their workflow, and a finished run is never rewritten (ADR-0008).

-- DropForeignKey
ALTER TABLE "workflow_runs" DROP CONSTRAINT "workflow_runs_workflowId_fkey";

-- AlterTable: copy the owner and the workflow name into each run, filled from the workflow for existing runs
ALTER TABLE "workflow_runs" ADD COLUMN     "userId" TEXT,
ADD COLUMN     "workflowName" TEXT,
ALTER COLUMN "workflowId" DROP NOT NULL;

UPDATE "workflow_runs" AS r
SET "userId" = w."userId", "workflowName" = w."name"
FROM "workflows" AS w
WHERE w."id" = r."workflowId";

ALTER TABLE "workflow_runs" ALTER COLUMN "userId" SET NOT NULL,
ALTER COLUMN "workflowName" SET NOT NULL;

-- CreateIndex
CREATE INDEX "workflow_runs_userId_startedAt_idx" ON "workflow_runs"("userId", "startedAt");

-- AddForeignKey
ALTER TABLE "workflow_runs" ADD CONSTRAINT "workflow_runs_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "workflows"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_runs" ADD CONSTRAINT "workflow_runs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A run is finished exactly when finishedAt is set: RUNNING and SUSPENDED have none, every final status has one.
ALTER TABLE "workflow_runs" ADD CONSTRAINT "workflow_runs_finished_check"
CHECK (("finishedAt" IS NULL) = ("status" IN ('RUNNING', 'SUSPENDED')));

-- A finished run is frozen. The only change allowed is losing a link to a deleted
-- workflow or hook event (ON DELETE SET NULL); every other column, including columns
-- added later, must stay identical. A finished run can never be deleted.
CREATE FUNCTION "workflow_runs_freeze_finished"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."finishedAt" IS NULL THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
    AND (NEW."workflowId" IS NULL OR NEW."workflowId" = OLD."workflowId")
    AND (NEW."eventId" IS NULL OR NEW."eventId" IS NOT DISTINCT FROM OLD."eventId")
    AND to_jsonb(NEW) - 'workflowId' - 'eventId' = to_jsonb(OLD) - 'workflowId' - 'eventId'
  THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'workflow run % is finished and cannot be modified', OLD."id"
    USING ERRCODE = 'integrity_constraint_violation';
END;
$$;

CREATE TRIGGER "workflow_runs_freeze_finished"
BEFORE UPDATE OR DELETE ON "workflow_runs"
FOR EACH ROW EXECUTE FUNCTION "workflow_runs_freeze_finished"();

-- The node details of a finished run cannot be added or changed. Deleting them stays
-- allowed: the retention job removes them after RUN_RETENTION_DAYS (ADR-0007).
CREATE FUNCTION "run_steps_freeze_finished_run"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "workflow_runs"
    WHERE "finishedAt" IS NOT NULL
      AND ("id" = NEW."runId" OR (TG_OP = 'UPDATE' AND "id" = OLD."runId"))
  ) THEN
    RAISE EXCEPTION 'workflow run % is finished and its steps cannot be modified', NEW."runId"
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "run_steps_freeze_finished_run"
BEFORE INSERT OR UPDATE ON "run_steps"
FOR EACH ROW EXECUTE FUNCTION "run_steps_freeze_finished_run"();
