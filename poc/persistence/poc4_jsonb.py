"""POC-4 : une recherche dans les paramètres JSONB des nœuds reste rapide grâce à un index GIN.

Cas d'usage : un dépôt GitHub est renommé ou supprimé ; on cherche tous les nœuds configurés
sur ce dépôt pour prévenir leurs propriétaires ou désactiver les workflows concernés.

200 000 nœuds de 5 types différents, paramètres de formes différentes, générateur à graine fixe.
Requête : params @> '{"repo": "acme/repo-4242"}'
Mesure : EXPLAIN ANALYZE, médiane de 7 exécutions, sans puis avec index GIN (jsonb_path_ops).
"""

import json
import random
import sys
import time

from common import Report, median, pg

ROWS = 200_000
RUNS = 7
QUERY = "SELECT id, type FROM nodes_bench WHERE params @> %s"
TARGET = {"repo": "acme/repo-4242"}

rep = Report("poc4-jsonb", "POC-4 : requêtes sur paramètres JSONB, avec et sans index GIN")
conn = pg()
conn.execute("DROP TABLE IF EXISTS nodes_bench")
conn.execute("CREATE TABLE nodes_bench (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,"
             " type text NOT NULL, params jsonb NOT NULL)")

rnd = random.Random(42)
GENERATORS = {
    "github.new_issue": lambda: {"repo": f"acme/repo-{rnd.randrange(5000)}",
                                 "labels": rnd.sample(["bug", "critical", "ui", "docs", "infra"], 2)},
    "discord.send_message": lambda: {"channel_id": str(rnd.randrange(10**9)),
                                     "content": "Nouvelle issue : {{ trigger.title }}"},
    "gmail.new_mail": lambda: {"from": f"client{rnd.randrange(10000)}@example.test",
                               "subject_contains": rnd.choice(["facture", "urgent", "devis"])},
    "spotify.add_to_playlist": lambda: {"playlist_id": f"pl{rnd.randrange(50000)}",
                                        "track_uri": "{{ trigger.track }}"},
    "core.condition": lambda: {"left": "{{ trigger.label }}", "op": "eq",
                               "right": rnd.choice(["bug", "critical"])},
}
types = list(GENERATORS)

t0 = time.perf_counter()
with conn.cursor().copy("COPY nodes_bench(type, params) FROM STDIN") as cp:
    for _ in range(ROWS):
        t = rnd.choice(types)
        cp.write_row((t, json.dumps(GENERATORS[t]())))
conn.execute("ANALYZE nodes_bench")
size = conn.execute("SELECT pg_size_pretty(pg_total_relation_size('nodes_bench'))").fetchone()[0]
rep(f"Jeu de données : {ROWS} nœuds, {len(types)} types, table {size}, chargé en {time.perf_counter() - t0:.1f}s")
rep(f"Requête : {QUERY % repr(json.dumps(TARGET))}")
rep("")


def measure(label):
    plans = [conn.execute("EXPLAIN (ANALYZE, FORMAT JSON) " + QUERY, (json.dumps(TARGET),)).fetchone()[0][0]
             for _ in range(RUNS)]
    times = [p["Execution Time"] for p in plans]
    top = plans[-1]["Plan"]
    node = top["Node Type"] + (f" ({top['Plans'][0]['Node Type']})" if top.get("Plans") else "")
    found = len(conn.execute(QUERY, (json.dumps(TARGET),)).fetchall())
    text = conn.execute("EXPLAIN ANALYZE " + QUERY, (json.dumps(TARGET),)).fetchall()
    rep(f"## {label}")
    rep(f"   Plan : {node} ; lignes trouvées : {found} ; médiane {median(times):.3f} ms "
        f"(min {min(times):.3f}, max {max(times):.3f}) sur {RUNS} exécutions")
    for (line,) in text:
        rep("     " + line)
    rep("")
    return node, median(times), found


node_a, t_a, found_a = measure("Sans index")

t0 = time.perf_counter()
conn.execute("CREATE INDEX nodes_bench_params_gin ON nodes_bench USING GIN (params jsonb_path_ops)")
build = time.perf_counter() - t0
conn.execute("ANALYZE nodes_bench")
isize = conn.execute("SELECT pg_size_pretty(pg_relation_size('nodes_bench_params_gin'))").fetchone()[0]
rep(f"Index GIN (jsonb_path_ops) créé en {build:.2f}s, taille {isize}")
rep("")

node_b, t_b, found_b = measure("Avec index GIN")

rep.check("Sans index, la base parcourt toute la table", "Seq Scan" in node_a, node_a)
rep.check("Avec index, le plan utilise l'index GIN", "Bitmap" in node_b or "Index" in node_b, node_b)
rep.check("Mêmes résultats avec et sans index", found_a == found_b, f"{found_a} lignes")
rep(f"   Gain : × {t_a / t_b:.0f} ({t_a:.3f} ms → {t_b:.3f} ms)")

sys.exit(rep.save())
