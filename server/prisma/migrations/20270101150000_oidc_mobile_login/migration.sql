ALTER TABLE "oidc_authorization_states" ADD COLUMN "returnUrl" TEXT;
ALTER TABLE "oidc_authorization_states" ADD COLUMN "appChallenge" TEXT;
ALTER TABLE "oidc_login_codes" ADD COLUMN "appChallenge" TEXT;
