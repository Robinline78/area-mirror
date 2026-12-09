-- CreateEnum
CREATE TYPE "NodeKind" AS ENUM ('TRIGGER', 'REACTION', 'CONDITION');

-- CreateEnum
CREATE TYPE "Branch" AS ENUM ('MAIN', 'THEN', 'ELSE');

-- CreateTable
CREATE TABLE "workflows" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workflows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_nodes" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "kind" "NodeKind" NOT NULL,
    "type" TEXT NOT NULL,
    "branch" "Branch" NOT NULL DEFAULT 'MAIN',
    "position" INTEGER NOT NULL,
    "params" JSONB NOT NULL,

    CONSTRAINT "workflow_nodes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "workflows_userId_idx" ON "workflows"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "workflow_nodes_workflowId_branch_position_key" ON "workflow_nodes"("workflowId", "branch", "position");

-- CreateIndex
CREATE UNIQUE INDEX "workflow_nodes_workflowId_key_key" ON "workflow_nodes"("workflowId", "key");

-- AddForeignKey
ALTER TABLE "workflows" ADD CONSTRAINT "workflows_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_nodes" ADD CONSTRAINT "workflow_nodes_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "workflows"("id") ON DELETE CASCADE ON UPDATE CASCADE;
