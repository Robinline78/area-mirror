"""POC-2 : la déduplication des événements de hooks est garantie par la base, même sous concurrence.

Partie A (protégée) : 10 processus insèrent en même temps le même événement, 100 fois.
    Mécanisme : UNIQUE (hook_id, external_event_id) + INSERT ... ON CONFLICT DO NOTHING.
    Attendu : exactement un gagnant et une ligne par événement.
Partie B (témoin) : même protocole avec l'approche naïve « SELECT puis INSERT » sans contrainte.
    Elle montre que le risque est réel et que la partie A ne passe pas par chance.
Partie C (débit) : 5000 événements livrés chacun deux fois (pollings qui se chevauchent),
    répartis sur 1, 5 puis 10 processus.
"""

import multiprocessing as mp
import random
import sys
import time

from common import Report, make_hook, pg, reset_user_data

WORKERS = 10
ROUNDS = 100
EVENTS = 5000
ctx = mp.get_context("fork")

rep = Report("poc2-dedup", "POC-2 : déduplication des événements sous concurrence")
admin = pg()
reset_user_data(admin)
HOOK = make_hook(admin)
admin.execute("DROP TABLE IF EXISTS hook_events_naive")
admin.execute("CREATE TABLE hook_events_naive (hook_id bigint, external_event_id text)")


def insert_protected(conn, ev):
    row = conn.execute(
        "INSERT INTO hook_events(hook_id, external_event_id) VALUES (%s, %s)"
        " ON CONFLICT (hook_id, external_event_id) DO NOTHING RETURNING id",
        (HOOK, ev),
    ).fetchone()
    return row is not None


def insert_naive(conn, ev):
    exists = conn.execute(
        "SELECT 1 FROM hook_events_naive WHERE hook_id = %s AND external_event_id = %s", (HOOK, ev)
    ).fetchone()
    if exists:
        return False
    conn.execute("INSERT INTO hook_events_naive VALUES (%s, %s)", (HOOK, ev))
    return True


def race_worker(mode, barrier, out):
    conn = pg()
    insert = insert_protected if mode == "protected" else insert_naive
    wins, errors = [], 0
    for r in range(ROUNDS):
        barrier.wait()  # tous les processus partent en même temps sur le même événement
        try:
            wins.append(insert(conn, f"evt-race-{r}"))
        except Exception:
            errors += 1
            wins.append(False)
    out.put((wins, errors))


def race(mode):
    barrier, out = ctx.Barrier(WORKERS), ctx.Queue()
    procs = [ctx.Process(target=race_worker, args=(mode, barrier, out)) for _ in range(WORKERS)]
    for p in procs:
        p.start()
    results = [out.get() for _ in procs]
    for p in procs:
        p.join()
    winners_per_round = [sum(res[0][r] for res in results) for r in range(ROUNDS)]
    errors = sum(res[1] for res in results)
    return winners_per_round, errors


rep(f"## A. Approche protégée : {WORKERS} processus × {ROUNDS} événements identiques")
winners, errors = race("protected")
rows = admin.execute("SELECT count(*) FROM hook_events WHERE external_event_id LIKE 'evt-race-%'").fetchone()[0]
rep(f"   Gagnants par événement : min {min(winners)}, max {max(winners)} ; lignes en base : {rows} ; erreurs : {errors}")
rep.check("Exactement un gagnant pour chacun des 100 événements", all(w == 1 for w in winners))
rep.check("Exactement 100 lignes en base", rows == ROUNDS)
rep.check("Aucune erreur non gérée", errors == 0)

rep("")
rep(f"## B. Témoin naïf (SELECT puis INSERT, sans contrainte) : même protocole")
winners, errors = race("naive")
rows = admin.execute("SELECT count(*) FROM hook_events_naive").fetchone()[0]
dup_rounds = sum(1 for w in winners if w > 1)
rep(f"   Événements traités plusieurs fois : {dup_rounds}/{ROUNDS} ; lignes en base : {rows} "
    f"(au lieu de {ROUNDS}) ; pire cas : {max(winners)} traitements du même événement")
rep("   Ce témoin n'est pas un contrôle : il montre ce que la contrainte empêche.")


def throughput_worker(items, barrier, out):
    conn = pg()
    barrier.wait()
    t0 = time.perf_counter()
    inserted = sum(insert_protected(conn, ev) for ev in items)
    out.put((t0, time.perf_counter(), inserted))


rep("")
rep(f"## C. Débit : {EVENTS} événements livrés 2 fois chacun ({2 * EVENTS} tentatives)")
rep(f"   {'processus':>9} | {'tentatives/s':>12} | {'lignes':>6} | {'insérés':>7}")
deliveries = [f"evt-{i}" for i in range(EVENTS)] * 2
random.Random(42).shuffle(deliveries)
for n in (1, 5, 10):
    admin.execute("TRUNCATE hook_events CASCADE")
    barrier, out = ctx.Barrier(n), ctx.Queue()
    procs = [ctx.Process(target=throughput_worker, args=(deliveries[i::n], barrier, out)) for i in range(n)]
    for p in procs:
        p.start()
    res = [out.get() for _ in procs]
    for p in procs:
        p.join()
    elapsed = max(r[1] for r in res) - min(r[0] for r in res)
    inserted = sum(r[2] for r in res)
    rows = admin.execute("SELECT count(*) FROM hook_events").fetchone()[0]
    rep(f"   {n:>9} | {len(deliveries) / elapsed:>12.0f} | {rows:>6} | {inserted:>7}")
    rep.check(f"{n} processus : {EVENTS} lignes, chaque événement inséré une seule fois",
              rows == EVENTS and inserted == EVENTS)

sys.exit(rep.save())
