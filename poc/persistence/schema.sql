-- Schéma minimal AREA pour les POC de persistance.
-- Il couvre la section 2 de doc/etude-persistance.md, pas le modèle final.

CREATE TABLE users (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email         text NOT NULL UNIQUE,
    password_hash text,                      -- NULL si compte uniquement OIDC
    confirmed_at  timestamptz,
    created_at    timestamptz NOT NULL DEFAULT now()
);

-- Identités externes (OIDC) : une identité (fournisseur, sub) appartient à un seul utilisateur.
CREATE TABLE user_identities (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id    bigint NOT NULL REFERENCES users ON DELETE CASCADE,
    provider   text NOT NULL,
    subject    text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (provider, subject)
);

CREATE TABLE service_subscriptions (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id    bigint NOT NULL REFERENCES users ON DELETE CASCADE,
    service    text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, service)
);

-- Jetons OAuth : uniquement du chiffré produit côté application (nonce || chiffré || tag).
-- key_id permet une rotation progressive de la clé.
CREATE TABLE service_tokens (
    subscription_id   bigint PRIMARY KEY REFERENCES service_subscriptions ON DELETE CASCADE,
    key_id            text NOT NULL,
    access_token_enc  bytea NOT NULL,
    refresh_token_enc bytea,
    expires_at        timestamptz
);

CREATE TABLE workflows (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id    bigint NOT NULL REFERENCES users ON DELETE CASCADE,
    name       text NOT NULL,
    enabled    boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TYPE node_kind AS ENUM ('trigger', 'reaction', 'condition');

-- Un nœud = une ligne. Aucun maximum structurel sur le nombre de réactions.
-- branch : 'main' pour la chaîne linéaire, 'then' / 'else' pour les deux successeurs de la condition.
CREATE TABLE workflow_nodes (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    workflow_id bigint NOT NULL REFERENCES workflows ON DELETE CASCADE,
    kind        node_kind NOT NULL,
    type        text NOT NULL,                     -- ex. 'github.new_issue'
    branch      text NOT NULL DEFAULT 'main' CHECK (branch IN ('main', 'then', 'else')),
    position    integer NOT NULL CHECK (position >= 0),
    params      jsonb NOT NULL DEFAULT '{}',       -- forme propre à chaque type de nœud
    UNIQUE (workflow_id, branch, position),
    -- Le déclencheur est exactement le premier nœud de la chaîne principale.
    CONSTRAINT node_trigger_at_start
        CHECK ((kind = 'trigger') = (branch = 'main' AND position = 0)),
    -- Une condition vit sur la chaîne principale : pas de condition imbriquée dans une branche.
    CONSTRAINT condition_on_main_branch
        CHECK (kind <> 'condition' OR branch = 'main')
);

-- Au plus une condition par workflow.
CREATE UNIQUE INDEX one_condition_per_workflow
    ON workflow_nodes (workflow_id) WHERE kind = 'condition';

CREATE TABLE hooks (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    workflow_id    bigint NOT NULL REFERENCES workflows ON DELETE CASCADE,
    cursor         jsonb,
    last_polled_at timestamptz
);

-- Déduplication des événements : la garantie est la contrainte UNIQUE, pas le code.
CREATE TABLE hook_events (
    id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    hook_id           bigint NOT NULL REFERENCES hooks ON DELETE CASCADE,
    external_event_id text NOT NULL,
    payload           jsonb,
    received_at       timestamptz NOT NULL DEFAULT now(),
    UNIQUE (hook_id, external_event_id)
);

CREATE TABLE workflow_runs (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    workflow_id bigint NOT NULL REFERENCES workflows ON DELETE CASCADE,
    event_id    bigint REFERENCES hook_events ON DELETE SET NULL,
    status      text NOT NULL CHECK (status IN ('running', 'succeeded', 'failed', 'rejected')),
    started_at  timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz
);

CREATE TABLE run_steps (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    run_id      bigint NOT NULL REFERENCES workflow_runs ON DELETE CASCADE,
    node_id     bigint,
    status      text NOT NULL,
    input       jsonb,
    output      jsonb,
    started_at  timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz
);

-- File de travaux en base (consommée avec SELECT ... FOR UPDATE SKIP LOCKED).
CREATE TABLE jobs (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kind       text NOT NULL,
    payload    jsonb NOT NULL DEFAULT '{}',
    status     text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'dead')),
    attempts   integer NOT NULL DEFAULT 0,
    run_after  timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX jobs_pending ON jobs (id) WHERE status = 'pending';
