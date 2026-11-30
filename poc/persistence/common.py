"""Outils partagés par les POC : connexions, rapport horodaté, petites statistiques."""

import datetime
import os
import platform
import statistics

import psycopg

PG_DSN = os.environ.get("PG_DSN", "postgresql://area:area-poc-only@postgres:5432/area")
MONGO_URL = os.environ.get("MONGO_URL", "mongodb://mongo:27017")
RESULTS_DIR = os.environ.get("RESULTS_DIR", "/results")


def pg():
    """Connexion PostgreSQL en autocommit ; les transactions sont ouvertes explicitement."""
    return psycopg.connect(PG_DSN, autocommit=True)


def reset_user_data(conn):
    """Vide toutes les tables métier (la cascade part de users)."""
    conn.execute("TRUNCATE users, jobs RESTART IDENTITY CASCADE")


def make_hook(conn, email="poc@example.test"):
    """Crée un utilisateur, un workflow et un hook ; renvoie l'id du hook."""
    uid = conn.execute(
        "INSERT INTO users(email) VALUES (%s) RETURNING id", (email,)
    ).fetchone()[0]
    wid = conn.execute(
        "INSERT INTO workflows(user_id, name) VALUES (%s, 'poc') RETURNING id", (uid,)
    ).fetchone()[0]
    return conn.execute(
        "INSERT INTO hooks(workflow_id) VALUES (%s) RETURNING id", (wid,)
    ).fetchone()[0]


def pct(values, p):
    """Percentile simple (p entre 0 et 100)."""
    if not values:
        return float("nan")
    s = sorted(values)
    k = min(len(s) - 1, max(0, round(p / 100 * (len(s) - 1))))
    return s[k]


def ms(seconds):
    return f"{seconds * 1000:.2f} ms"


class Report:
    """Affiche et enregistre le résultat d'un POC dans results/<name>.txt."""

    def __init__(self, name, title):
        self.name = name
        self.lines = []
        self.failures = 0
        self(f"# {title}")
        self(f"Date (UTC)     : {datetime.datetime.now(datetime.UTC):%Y-%m-%d %H:%M:%S}")
        self(f"Machine        : {platform.platform()}, {os.cpu_count()} CPU, {_mem_gb()} Go RAM")
        self(f"Python         : {platform.python_version()}, psycopg {psycopg.__version__}")
        try:
            with pg() as c:
                v = c.execute("SHOW server_version").fetchone()[0]
            self(f"PostgreSQL     : {v}")
        except Exception as e:  # le POC peut ne pas avoir besoin de PostgreSQL
            self(f"PostgreSQL     : indisponible ({e.__class__.__name__})")
        self("")

    def __call__(self, *parts):
        line = " ".join(str(p) for p in parts)
        print(line, flush=True)
        self.lines.append(line)

    def check(self, label, ok, detail=""):
        if not ok:
            self.failures += 1
        self(f"[{'OK' if ok else 'ÉCHEC'}] {label}" + (f" : {detail}" if detail else ""))

    def save(self):
        self("")
        self(f"Bilan : {'tous les contrôles passent' if self.failures == 0 else f'{self.failures} contrôle(s) en échec'}")
        os.makedirs(RESULTS_DIR, exist_ok=True)
        path = os.path.join(RESULTS_DIR, f"{self.name}.txt")
        with open(path, "w", encoding="utf-8") as f:
            f.write("\n".join(self.lines) + "\n")
        print(f"(rapport écrit dans {path})")
        return 0 if self.failures == 0 else 1


def _mem_gb():
    try:
        with open("/proc/meminfo") as f:
            kb = int(f.readline().split()[1])
        return round(kb / 1024 / 1024)
    except OSError:
        return "?"


def median(values):
    return statistics.median(values) if values else float("nan")
