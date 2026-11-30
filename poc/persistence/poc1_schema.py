"""POC-1 : le modèle tient dans un schéma relationnel, et la base fait respecter ses règles.

Vérifie :
- des workflows de 1, 6 et 50 réactions s'enregistrent sans changer le schéma (pas de maximum à 4) ;
- les règles structurelles du sujet sont refusées par la base (deux déclencheurs, deux conditions,
  condition imbriquée, positions en double) ;
- l'enregistrement d'un workflow est atomique : un nœud invalide n'en laisse aucun morceau ;
- une identité OIDC ne peut appartenir qu'à un seul utilisateur ;
- supprimer un utilisateur supprime toutes ses données en une transaction (utile pour SEC-GDPR).
"""

import sys

import psycopg
from psycopg.types.json import Jsonb

from common import Report, pg, reset_user_data

rep = Report("poc1-schema", "POC-1 : modèle relationnel et règles structurelles")
conn = pg()
reset_user_data(conn)


def save_workflow(user_id, name, nodes):
    """Enregistre un workflow et tous ses nœuds dans une seule transaction (tout ou rien)."""
    with conn.transaction():
        wid = conn.execute(
            "INSERT INTO workflows(user_id, name) VALUES (%s, %s) RETURNING id", (user_id, name)
        ).fetchone()[0]
        for kind, typ, branch, pos, params in nodes:
            conn.execute(
                "INSERT INTO workflow_nodes(workflow_id, kind, type, branch, position, params)"
                " VALUES (%s, %s, %s, %s, %s, %s)",
                (wid, kind, typ, branch, pos, Jsonb(params)),
            )
    return wid


def count(table):
    return conn.execute(f"SELECT count(*) FROM {table}").fetchone()[0]


def expect_reject(label, fn):
    before = (count("workflows"), count("workflow_nodes"))
    try:
        fn()
    except psycopg.errors.IntegrityError as e:
        after = (count("workflows"), count("workflow_nodes"))
        rep.check(
            label,
            after == before,
            f"refusé par « {e.diag.constraint_name} », rien créé "
            f"(workflows/nœuds avant {before}, après {after})",
        )
        return
    rep.check(label, False, "accepté alors qu'il devait être refusé")


TRIGGER = ("trigger", "github.new_issue", "main", 0, {"repo": "acme/api", "labels": ["bug"]})


def reaction(branch, pos, i=0):
    return ("reaction", "discord.send_message", branch, pos,
            {"channel_id": "123", "content": f"Issue {{{{ trigger.title }}}} ({i})"})


CONDITION = ("condition", "core.condition", "main", 3,
             {"left": "{{ trigger.label }}", "op": "eq", "right": "critical"})

# --- Données de base -------------------------------------------------------------
alice = conn.execute("INSERT INTO users(email, password_hash) VALUES ('alice@example.test', 'x') RETURNING id").fetchone()[0]
bob = conn.execute("INSERT INTO users(email, password_hash) VALUES ('bob@example.test', 'x') RETURNING id").fetchone()[0]
conn.execute("INSERT INTO user_identities(user_id, provider, subject) VALUES (%s, 'google', 'sub-123')", (alice,))
sub = conn.execute("INSERT INTO service_subscriptions(user_id, service) VALUES (%s, 'github') RETURNING id", (alice,)).fetchone()[0]
conn.execute("INSERT INTO service_tokens(subscription_id, key_id, access_token_enc) VALUES (%s, 'k1', '\\x00')", (sub,))

rep("## Workflows valides (aucun maximum structurel)")
wa = save_workflow(alice, "AREA simple", [TRIGGER, reaction("main", 1)])
wb = save_workflow(alice, "Tri des issues", [
    TRIGGER, reaction("main", 1, 1), reaction("main", 2, 2), CONDITION,
    reaction("then", 0, 3), reaction("then", 1, 4), reaction("then", 2, 5),
    reaction("else", 0, 6),
])
wc = save_workflow(alice, "Longue chaîne", [TRIGGER] + [reaction("main", i, i) for i in range(1, 51)])

for wid, expected, label in [(wa, 1, "1 réaction"), (wb, 6, "6 réactions + 1 condition"), (wc, 50, "50 réactions")]:
    n = conn.execute(
        "SELECT count(*) FROM workflow_nodes WHERE workflow_id = %s AND kind = 'reaction'", (wid,)
    ).fetchone()[0]
    rep.check(f"Workflow « {label} » enregistré", n == expected, f"{n} réactions relues")

order = conn.execute(
    "SELECT branch, position, kind FROM workflow_nodes WHERE workflow_id = %s"
    " ORDER BY CASE branch WHEN 'main' THEN 0 WHEN 'then' THEN 1 ELSE 2 END, position", (wb,)
).fetchall()
rep("   Ordre de parcours relu pour « Tri des issues » :",
    " → ".join(f"{b}[{p}]:{k}" for b, p, k in order))

rep("")
rep("## Règles structurelles refusées par la base")
expect_reject("Deux déclencheurs", lambda: save_workflow(alice, "x", [
    TRIGGER, ("trigger", "github.new_issue", "main", 1, {})]))
expect_reject("Une réaction à la place du déclencheur", lambda: save_workflow(alice, "x", [
    reaction("main", 0)]))
expect_reject("Deux conditions", lambda: save_workflow(alice, "x", [
    TRIGGER, reaction("main", 1), ("condition", "core.condition", "main", 2, {}),
    ("condition", "core.condition", "main", 3, {})]))
expect_reject("Condition imbriquée dans une branche", lambda: save_workflow(alice, "x", [
    TRIGGER, CONDITION, ("condition", "core.condition", "then", 0, {})]))
expect_reject("Deux nœuds à la même position", lambda: save_workflow(alice, "x", [
    TRIGGER, reaction("main", 1), reaction("main", 1)]))
expect_reject("Atomicité : nœuds valides puis un nœud invalide", lambda: save_workflow(alice, "x", [
    TRIGGER, reaction("main", 1), reaction("main", 2), reaction("main", 3), reaction("main", 0)]))
expect_reject("Nœud rattaché à un workflow inexistant", lambda: conn.execute(
    "INSERT INTO workflow_nodes(workflow_id, kind, type, position) VALUES (999999, 'reaction', 'x', 1)"))

try:
    conn.execute("INSERT INTO user_identities(user_id, provider, subject) VALUES (%s, 'google', 'sub-123')", (bob,))
    rep.check("Identité OIDC déjà liée, réutilisée par un autre utilisateur", False, "acceptée")
except psycopg.errors.UniqueViolation as e:
    rep.check("Identité OIDC déjà liée, réutilisée par un autre utilisateur", True,
              f"refusée par « {e.diag.constraint_name} »")

rep("")
rep("## Suppression d'un utilisateur (cascade)")
hook = conn.execute("INSERT INTO hooks(workflow_id) VALUES (%s) RETURNING id", (wa,)).fetchone()[0]
ev = conn.execute("INSERT INTO hook_events(hook_id, external_event_id) VALUES (%s, 'evt-1') RETURNING id", (hook,)).fetchone()[0]
run = conn.execute("INSERT INTO workflow_runs(workflow_id, event_id, status) VALUES (%s, %s, 'succeeded') RETURNING id", (wa, ev)).fetchone()[0]
conn.execute("INSERT INTO run_steps(run_id, status, output) VALUES (%s, 'succeeded', '{\"message_id\": \"42\"}')", (run,))

tables = ["users", "user_identities", "service_subscriptions", "service_tokens", "workflows",
          "workflow_nodes", "hooks", "hook_events", "workflow_runs", "run_steps"]
before = {t: count(t) for t in tables}
conn.execute("DELETE FROM users WHERE id = %s", (alice,))
after = {t: count(t) for t in tables}
rep("   Lignes par table avant → après DELETE FROM users WHERE id = alice :")
for t in tables:
    rep(f"     {t:<22} {before[t]:>4} → {after[t]}")
rep.check("Seul l'utilisateur bob subsiste, aucune donnée d'alice ne reste",
          after["users"] == 1 and all(after[t] == 0 for t in tables if t != "users"))

sys.exit(rep.save())
