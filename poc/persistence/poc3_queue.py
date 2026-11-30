"""POC-3 : une file de travaux en base, sans broker, ne perd rien et ne double rien.

Mécanisme : chaque worker prend un travail avec
    SELECT ... FOR UPDATE SKIP LOCKED LIMIT 1
dans une transaction, exécute l'effet, puis marque le travail 'done' et valide.
Un travail verrouillé par un worker est invisible pour les autres.

Partie A : 2000 travaux, 1, 4 puis 8 workers. Chaque effet est journalisé hors transaction
    (connexion séparée en autocommit), comme le serait un appel à un service tiers.
    Attendu : chaque travail fait, chaque effet exécuté exactement une fois.
Partie B : un worker est tué (os._exit) après l'effet et avant la validation.
    Attendu : le verrou est libéré, le travail est repris par un autre worker.
    L'effet est alors rejoué : la file garantit « au moins une fois », pas « exactement une fois ».
"""

import multiprocessing as mp
import os
import sys
import time

from common import Report, median, ms, pct, pg, reset_user_data

JOBS = 2000
WORK_SECONDS = 0.002  # durée simulée de l'effet
ctx = mp.get_context("fork")

rep = Report("poc3-queue", "POC-3 : file de travaux avec SKIP LOCKED")
admin = pg()
admin.execute("CREATE TABLE IF NOT EXISTS effect_log (job_id bigint NOT NULL, worker text NOT NULL,"
              " at timestamptz NOT NULL DEFAULT clock_timestamp())")


def reset(n):
    reset_user_data(admin)
    admin.execute("TRUNCATE effect_log")
    admin.execute("INSERT INTO jobs(kind, payload) SELECT 'poc', jsonb_build_object('n', g)"
                  " FROM generate_series(1, %s) g", (n,))


def worker(name, out, crash=False, started=None):
    conn, effects = pg(), pg()
    latencies, done = [], 0
    while True:
        with conn.transaction():
            t0 = time.perf_counter()
            row = conn.execute(
                "SELECT id FROM jobs WHERE status = 'pending' ORDER BY id"
                " LIMIT 1 FOR UPDATE SKIP LOCKED"
            ).fetchone()
            latencies.append(time.perf_counter() - t0)
            if row is not None:
                job_id = row[0]
                # Effet de bord visible à l'extérieur de la transaction (appel à un service tiers).
                effects.execute("INSERT INTO effect_log(job_id, worker) VALUES (%s, %s)", (job_id, name))
                time.sleep(WORK_SECONDS)
                if crash:
                    started.send(job_id)  # Pipe : envoi synchrone, contrairement à Queue
                    os._exit(1)  # arrêt brutal : ni commit, ni rollback, ni fermeture propre
                conn.execute("UPDATE jobs SET status = 'done', attempts = attempts + 1,"
                             " updated_at = now() WHERE id = %s", (job_id,))
                done += 1
        if row is None:
            # Plus rien de libre : soit la file est vide, soit des travaux sont encore verrouillés.
            left = conn.execute("SELECT count(*) FROM jobs WHERE status = 'pending'").fetchone()[0]
            if left == 0:
                break
            time.sleep(0.05)
    out.put((name, done, latencies))


def run_workers(n, out):
    procs = [ctx.Process(target=worker, args=(f"w{i}", out)) for i in range(n)]
    t0 = time.perf_counter()
    for p in procs:
        p.start()
    res = [out.get() for _ in procs]
    for p in procs:
        p.join()
    return time.perf_counter() - t0, res


def audit():
    dup = admin.execute("SELECT count(*) FROM (SELECT job_id FROM effect_log GROUP BY job_id"
                        " HAVING count(*) > 1) d").fetchone()[0]
    distinct = admin.execute("SELECT count(DISTINCT job_id) FROM effect_log").fetchone()[0]
    pending = admin.execute("SELECT count(*) FROM jobs WHERE status <> 'done'").fetchone()[0]
    return dup, distinct, pending


rep(f"## A. {JOBS} travaux, effet simulé de {WORK_SECONDS * 1000:.0f} ms")
rep(f"   {'workers':>7} | {'durée':>8} | {'travaux/s':>9} | {'prise méd.':>10} | {'prise p95':>10} | répartition")
for n in (1, 4, 8):
    reset(JOBS)
    elapsed, res = run_workers(n, ctx.Queue())
    lat = [x for r in res for x in r[2]]
    split = "/".join(str(r[1]) for r in sorted(res))
    rep(f"   {n:>7} | {elapsed:>7.2f}s | {JOBS / elapsed:>9.0f} | {ms(median(lat)):>10} | {ms(pct(lat, 95)):>10} | {split}")
    dup, distinct, pending = audit()
    rep.check(f"{n} worker(s) : aucun effet en double, aucun travail perdu",
              dup == 0 and distinct == JOBS and pending == 0,
              f"doublons {dup}, effets distincts {distinct}/{JOBS}, non terminés {pending}")

rep("")
rep("## B. Worker tué en plein traitement")
reset(200)
out = ctx.Queue()
started_recv, started_send = ctx.Pipe(duplex=False)
crasher = ctx.Process(target=worker, args=("crasher", out, True, started_send))
crasher.start()
crashed_job = started_recv.recv()
crasher.join()
t_crash = time.perf_counter()
# Combien de temps avant que PostgreSQL libère le verrou du processus mort ?
while True:
    try:
        with admin.transaction():
            admin.execute("SELECT id FROM jobs WHERE id = %s FOR UPDATE NOWAIT", (crashed_job,))
        break
    except Exception:
        time.sleep(0.005)
release = time.perf_counter() - t_crash
rep(f"   Le worker « crasher » a pris le travail {crashed_job}, exécuté l'effet, puis s'est arrêté "
    f"(code de sortie {crasher.exitcode}).")
rep(f"   Verrou libéré par PostgreSQL {ms(release)} après la mort du processus.")

elapsed, res = run_workers(4, out)
status, attempts = admin.execute("SELECT status, attempts FROM jobs WHERE id = %s", (crashed_job,)).fetchone()
by_worker = admin.execute("SELECT worker FROM effect_log WHERE job_id = %s ORDER BY at", (crashed_job,)).fetchall()
dup, distinct, pending = audit()
rep(f"   Travail {crashed_job} : statut final « {status} », tentatives validées {attempts}, "
    f"effets journalisés par {', '.join(w for (w,) in by_worker)}")
rep.check("Le travail interrompu est repris et terminé", status == "done")
rep.check("Aucun travail perdu (200/200 terminés)", pending == 0 and distinct == 200)
rep.check("Seul le travail interrompu a un effet rejoué", dup == 1 and len(by_worker) == 2,
          f"{dup} travail(s) avec effet en double")
rep("   Conséquence : la file assure « au moins une fois ». Une réaction à effet de bord doit donc")
rep("   être idempotente (clé d'idempotence), ce qui est précisément l'objet d'ENG-RETRY.")

sys.exit(rep.save())
