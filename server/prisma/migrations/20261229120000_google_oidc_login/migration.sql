CREATE TABLE "oidc_authorization_states" (
    "stateHash" TEXT NOT NULL,
    "nonce" TEXT NOT NULL,
    "codeVerifier" TEXT NOT NULL,
    "linkUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "oidc_authorization_states_pkey" PRIMARY KEY ("stateHash")
);

CREATE INDEX "oidc_authorization_states_expiresAt_idx"
ON "oidc_authorization_states"("expiresAt");

ALTER TABLE "oidc_authorization_states"
ADD CONSTRAINT "oidc_authorization_states_linkUserId_fkey"
FOREIGN KEY ("linkUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "oidc_login_codes" (
    "codeHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "oidc_login_codes_pkey" PRIMARY KEY ("codeHash")
);

CREATE INDEX "oidc_login_codes_expiresAt_idx"
ON "oidc_login_codes"("expiresAt");

ALTER TABLE "oidc_login_codes"
ADD CONSTRAINT "oidc_login_codes_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
