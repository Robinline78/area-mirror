"""POC-6 : comparaison PostgreSQL / SQLite / MongoDB sur les besoins qui départagent les moteurs.

A. Déduplication sous concurrence (protocole de POC-2 A) : 10 processus × 100 événements identiques.
   Chaque moteur utilise son mécanisme natif :
     PostgreSQL : UNIQUE + INSERT ... ON CONFLICT DO NOTHING
     SQLite     : UNIQUE + INSERT OR IGNORE (mode WAL, timeout 5 s)
     MongoDB    : index unique + insert_one, DuplicateKeyError interceptée
B. Débit : 5000 événements livrés 2 fois, 10 processus.
C. Intégrité référentielle : un workflow qui référence un utilisateur inexistant est-il refusé ?
D. Transactions multi-documents MongoDB sur une instance seule (sans replica set).
"""

import multiprocessing as mp
import os
import random
import sqlite3
import sys
import time

import pymongo
from bson import ObjectId
from pymongo.errors import DuplicateKeyError, OperationFailure
from pymongo.write_concern import WriteConcern

from common import MONGO_URL, Report, pg

WORKERS = 10
ROUNDS = 100
EVENTS = 5000
SQLITE_PATH = "/tmp/poc6/area.sqlite"
ctx = mp.get_context("fork")


class Postgres:
    name = "PostgreSQL"

    def reset(self):
        c = pg()
        c.execute("DROP TABLE IF EXISTS cmp_events")
        c.execute("CREATE TABLE cmp_events (hook_id bigint NOT NULL, external_event_id text NOT NULL,"
                  " UNIQUE (hook_id, external_event_id))")

    def connect(self):
        return pg()

    def insert(self, conn, ev):
        return conn.execute("INSERT INTO cmp_events VALUES (1, %s) ON CONFLICT DO NOTHING RETURNING 1",
                            (ev,)).fetchone() is not None

    def count(self):
        return pg().execute("SELECT count(*) FROM cmp_events").fetchone()[0]


class SQLite:
    name = "SQLite"

    def reset(self):
        os.makedirs(os.path.dirname(SQLITE_PATH), exist_ok=True)
        for suffix in ("", "-wal", "-shm"):
            if os.path.exists(SQLITE_PATH + suffix):
                os.remove(SQLITE_PATH + suffix)
        c = sqlite3.connect(SQLITE_PATH)
        c.execute("PRAGMA journal_mode=WAL")
        c.execute("CREATE TABLE cmp_events (hook_id INTEGER NOT NULL, external_event_id TEXT NOT NULL,"
                  " UNIQUE (hook_id, external_event_id))")
        c.commit()
        c.close()

    def connect(self):
        return sqlite3.connect(SQLITE_PATH, timeout=5, isolation_level=None)

    def insert(self, conn, ev):
        return conn.execute("INSERT OR IGNORE INTO cmp_events VALUES (1, ?)", (ev,)).rowcount == 1

    def count(self):
        return sqlite3.connect(SQLITE_PATH).execute("SELECT count(*) FROM cmp_events").fetchone()[0]


class Mongo:
    name = "MongoDB"

    def reset(self):
        db = pymongo.MongoClient(MONGO_URL).area
        db.cmp_events.drop()
        db.cmp_events.create_index([("hook_id", 1), ("external_event_id", 1)], unique=True)

    def connect(self):
        return pymongo.MongoClient(MONGO_URL).area.cmp_events  # client créé dans le processus fils

    def insert(self, coll, ev):
        try:
            coll.insert_one({"hook_id": 1, "external_event_id": ev})
            return True
        except DuplicateKeyError:
            return False

    def count(self):
        return pymongo.MongoClient(MONGO_URL).area.cmp_events.count_documents({})


class MongoJournaled(Mongo):
    """Même chose, mais l'écriture n'est acquittée qu'une fois inscrite au journal sur disque,
    comme un COMMIT PostgreSQL (synchronous_commit = on). Comparaison à durabilité égale."""
    name = "MongoDB j:true"

    def connect(self):
        return super().connect().with_options(write_concern=WriteConcern(w=1, j=True))


def race_worker(engine, barrier, out):
    conn = engine.connect()
    wins, errors = [], []
    for r in range(ROUNDS):
        barrier.wait()
        try:
            wins.append(engine.insert(conn, f"evt-race-{r}"))
        except Exception as e:
            errors.append(f"{e.__class__.__name__}: {e}")
            wins.append(False)
    out.put((wins, errors))


def throughput_worker(engine, items, barrier, out):
    conn = engine.connect()
    errors = []
    barrier.wait()
    t0 = time.perf_counter()
    inserted = 0
    for ev in items:
        try:
            inserted += engine.insert(conn, ev)
        except Exception as e:
            errors.append(f"{e.__class__.__name__}: {e}")
    out.put((t0, time.perf_counter(), inserted, errors))


def spawn(target, args_per_proc):
    out = ctx.Queue()
    procs = [ctx.Process(target=target, args=(*a, out)) for a in args_per_proc]
    for p in procs:
        p.start()
    res = [out.get() for _ in procs]
    for p in procs:
        p.join()
    return res


rep = Report("poc6-compare", "POC-6 : PostgreSQL, SQLite et MongoDB sur le même protocole")
mongo_version = pymongo.MongoClient(MONGO_URL).server_info()["version"]
rep(f"SQLite : {sqlite3.sqlite_version} ; MongoDB : {mongo_version} (instance seule) ; pymongo {pymongo.__version__}")
rep("")

summary = []
deliveries = [f"evt-{i}" for i in range(EVENTS)] * 2
random.Random(42).shuffle(deliveries)

for engine in (Postgres(), SQLite(), Mongo(), MongoJournaled()):
    rep(f"## {engine.name}")
    engine.reset()
    barrier = ctx.Barrier(WORKERS)
    res = spawn(race_worker, [(engine, barrier)] * WORKERS)
    winners = [sum(r[0][i] for r in res) for i in range(ROUNDS)]
    race_errors = [e for r in res for e in r[1]]
    rows = engine.count()
    ok_race = all(w == 1 for w in winners) and rows == ROUNDS and not race_errors
    rep.check(f"A. {WORKERS} × {ROUNDS} événements identiques : un seul gagnant, {ROUNDS} lignes", ok_race,
              f"gagnants min {min(winners)} max {max(winners)}, lignes {rows}, erreurs {len(race_errors)}")

    engine.reset()
    barrier = ctx.Barrier(WORKERS)
    res = spawn(throughput_worker, [(engine, deliveries[i::WORKERS], barrier) for i in range(WORKERS)])
    elapsed = max(r[1] for r in res) - min(r[0] for r in res)
    inserted = sum(r[2] for r in res)
    tp_errors = [e for r in res for e in r[3]]
    rows = engine.count()
    rate = len(deliveries) / elapsed
    rep.check(f"B. Débit avec {WORKERS} processus : {rate:.0f} tentatives/s", rows == EVENTS and not tp_errors,
              f"lignes {rows}/{EVENTS}, insérés {inserted}, erreurs {len(tp_errors)}")
    for e in sorted(set(race_errors + tp_errors))[:3]:
        rep(f"     erreur rencontrée : {e}")
    summary.append((engine.name, ok_race, rate, len(race_errors) + len(tp_errors)))
    rep("")

rep("## C. Intégrité référentielle : workflow d'un utilisateur inexistant")
c = pg()
try:
    c.execute("INSERT INTO workflows(user_id, name) VALUES (999999, 'orphelin')")
    pg_fk = "accepté"
except Exception as e:
    pg_fk = f"refusé ({e.__class__.__name__})"

s = sqlite3.connect(":memory:", isolation_level=None)  # autocommit, voir note plus bas
s.execute("CREATE TABLE users (id INTEGER PRIMARY KEY)")
s.execute("CREATE TABLE workflows (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id))")
try:
    s.execute("INSERT INTO workflows(user_id) VALUES (999999)")
    sqlite_default = "accepté"
except sqlite3.IntegrityError:
    sqlite_default = "refusé"
s.execute("PRAGMA foreign_keys = ON")
try:
    s.execute("INSERT INTO workflows(user_id) VALUES (999998)")
    sqlite_on = "accepté"
except sqlite3.IntegrityError as e:
    sqlite_on = f"refusé ({e})"

mdb = pymongo.MongoClient(MONGO_URL).area
mdb.workflows.drop()
mdb.users.drop()
res = mdb.workflows.insert_one({"user_id": ObjectId(), "name": "orphelin"})
mongo_fk = "accepté" if res.acknowledged else "refusé"

rep(f"   PostgreSQL (REFERENCES users)                : {pg_fk}")
rep(f"   SQLite, réglage par défaut                    : {sqlite_default}")
rep(f"   SQLite, PRAGMA foreign_keys = ON (par connexion) : {sqlite_on}")
rep(f"   MongoDB (pas de notion de clé étrangère)      : {mongo_fk}")
rep("   Note SQLite : un PRAGMA foreign_keys exécuté dans une transaction ouverte est ignoré sans erreur.")
rep("   La première version de ce POC est tombée dans ce piège (module sqlite3 en mode transactionnel")
rep("   par défaut) : l'orphelin était accepté malgré le PRAGMA.")
rep.check("PostgreSQL refuse l'orphelin sans configuration particulière", pg_fk.startswith("refusé"))
rep.check("SQLite le refuse seulement avec PRAGMA foreign_keys = ON", sqlite_default == "accepté" and sqlite_on.startswith("refusé"))
rep.check("MongoDB l'accepte : l'intégrité est à la charge du code", mongo_fk == "accepté")

rep("")
rep("## D. Transaction multi-documents MongoDB sur une instance seule")
client = pymongo.MongoClient(MONGO_URL)
try:
    with client.start_session() as session:
        with session.start_transaction():
            client.area.workflows.insert_one({"name": "wf"}, session=session)
            client.area.workflow_nodes.insert_one({"kind": "trigger"}, session=session)
    rep("   Transaction acceptée")
except OperationFailure as e:
    rep(f"   Refusée : {e.details.get('errmsg', e)} (code {e.code})")
    rep("   Il faut lancer MongoDB en replica set, même pour un seul nœud, pour enregistrer")
    rep("   un workflow et ses nœuds de façon atomique.")

rep("")
rep("## Synthèse")
rep(f"   {'moteur':<14} | {'dédup. correcte':>15} | {'tentatives/s (10 proc.)':>23} | erreurs")
for name, ok, rate, err in summary:
    rep(f"   {name:<14} | {'oui' if ok else 'NON':>15} | {rate:>23.0f} | {err}")
rep("   MongoDB sans j:true acquitte avant l'écriture du journal (jusqu'à ~100 ms de données perdues")
rep("   en cas d'arrêt brutal) ; PostgreSQL et SQLite synchronisent à chaque commit.")

sys.exit(rep.save())
