ALTER TABLE "oauth_api_tokens"
ADD COLUMN "refreshExpiresAt" TIMESTAMP(3);

CREATE TABLE "oauth_authorization_states" (
    "stateHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "codeVerifier" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "oauth_authorization_states_pkey" PRIMARY KEY ("stateHash")
);

CREATE INDEX "oauth_authorization_states_expiresAt_idx"
ON "oauth_authorization_states"("expiresAt");

ALTER TABLE "oauth_authorization_states"
ADD CONSTRAINT "oauth_authorization_states_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "oauth_authorization_states"
ADD CONSTRAINT "oauth_authorization_states_serviceId_fkey"
FOREIGN KEY ("serviceId") REFERENCES "services"("id") ON DELETE CASCADE ON UPDATE CASCADE;
