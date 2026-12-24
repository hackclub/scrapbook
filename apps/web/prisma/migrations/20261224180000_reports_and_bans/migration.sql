ALTER TABLE "Accounts"
    ADD COLUMN "admin" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "bannedAt" TIMESTAMP(3),
    ADD COLUMN "banReason" TEXT;

CREATE TABLE "PostReport" (
    "id" TEXT NOT NULL,
    "updateId" TEXT NOT NULL,
    "authorId" TEXT,
    "reporterId" TEXT,
    "reason" TEXT NOT NULL,
    "postText" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,
    "resolution" TEXT,

    CONSTRAINT "PostReport_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PostReport_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "Accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PostReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "Accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PostReport_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "Accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "PostReport_updateId_reporterId_key" ON "PostReport"("updateId", "reporterId");
CREATE INDEX "PostReport_resolvedAt_createdAt_idx" ON "PostReport"("resolvedAt", "createdAt");
CREATE INDEX "PostReport_reporterId_createdAt_idx" ON "PostReport"("reporterId", "createdAt");
