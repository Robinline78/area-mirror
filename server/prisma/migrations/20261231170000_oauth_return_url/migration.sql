-- Adresse de l'app mobile vers laquelle revenir après l'autorisation. NULL : le client web.
ALTER TABLE "oauth_authorization_states" ADD COLUMN "returnUrl" TEXT;
