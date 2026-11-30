"""POC-5 : un dump de la base ne révèle pas les jetons OAuth.

Les jetons sont chiffrés côté application en AES-256-GCM (chiffrement authentifié).
- Clé : variable d'environnement POC_TOKEN_KEY, générée par run.sh, jamais en base ni dans le dépôt.
- Stockage : bytea = nonce (12 octets) || chiffré || tag (16 octets), avec un key_id pour la rotation.
- Données associées (AAD) : l'id de l'abonnement. Un chiffré copié sur une autre ligne est refusé.

Étape « setup » : insère un jeton témoin EN CLAIR (situation « avant chiffrement ») et un jeton chiffré.
run.sh fait ensuite un pg_dump complet.
Étape « verify » : cherche les deux jetons dans le dump, puis teste altération, échange et mauvaise clé.

Les jetons sont des chaînes factices ; aucune vraie donnée n'est utilisée.
"""

import base64
import os
import sys

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from common import Report, pg, reset_user_data

KEY_ID = "k1"
PLAIN_SENTINEL = "gho_POCPLAINSENTINEL0000000000000000000"    # témoin stocké en clair
SECRET_SENTINEL = "gho_POCSECRETSENTINEL000000000000000000"   # jeton protégé


def key():
    raw = os.environ.get("POC_TOKEN_KEY", "")
    if not raw:
        sys.exit("POC_TOKEN_KEY absente : lancer via ./run.sh 5")
    k = base64.b64decode(raw)
    assert len(k) == 32, "la clé doit faire 32 octets (AES-256)"
    return k


def aad(subscription_id):
    return f"service_tokens:{subscription_id}".encode()


def encrypt(k, plaintext, subscription_id):
    nonce = os.urandom(12)
    return nonce + AESGCM(k).encrypt(nonce, plaintext.encode(), aad(subscription_id))


def decrypt(k, blob, subscription_id):
    blob = bytes(blob)
    return AESGCM(k).decrypt(blob[:12], blob[12:], aad(subscription_id)).decode()


def setup():
    k = key()
    conn = pg()
    reset_user_data(conn)
    conn.execute("DROP TABLE IF EXISTS tokens_plaintext_baseline")
    conn.execute("CREATE TABLE tokens_plaintext_baseline (subscription_id bigint, access_token text)")
    uid = conn.execute("INSERT INTO users(email) VALUES ('alice@example.test') RETURNING id").fetchone()[0]
    s1, s2 = (conn.execute("INSERT INTO service_subscriptions(user_id, service) VALUES (%s, %s) RETURNING id",
                           (uid, svc)).fetchone()[0] for svc in ("github", "discord"))
    conn.execute("INSERT INTO tokens_plaintext_baseline VALUES (%s, %s)", (s1, PLAIN_SENTINEL))
    conn.execute("INSERT INTO service_tokens(subscription_id, key_id, access_token_enc) VALUES (%s, %s, %s)",
                 (s1, KEY_ID, encrypt(k, SECRET_SENTINEL, s1)))
    conn.execute("INSERT INTO service_tokens(subscription_id, key_id, access_token_enc) VALUES (%s, %s, %s)",
                 (s2, KEY_ID, encrypt(k, "gho_POCOTHERTOKEN", s2)))
    print(f"setup : abonnements {s1} (github) et {s2} (discord), jetons insérés")


def verify(dump_path):
    k = key()
    rep = Report("poc5-crypto", "POC-5 : jetons OAuth chiffrés au repos, vérifiés sur un dump")
    dump = open(dump_path, "rb").read()
    rep(f"Dump analysé : pg_dump complet de la base, {len(dump)} octets")
    rep("")

    def found(s):
        b = s.encode() if isinstance(s, str) else s
        return b in dump or b.hex().encode() in dump  # en clair ou encodé en hexadécimal (bytea)

    rep("## Ce que révèle le dump")
    rep.check("Témoin : le jeton stocké en clair est bien trouvé (la recherche fonctionne)",
              found(PLAIN_SENTINEL))
    rep.check("Le jeton chiffré n'apparaît ni en clair ni en hexadécimal", not found(SECRET_SENTINEL))
    rep.check("La clé n'apparaît pas dans le dump", not found(k) and not found(base64.b64encode(k).decode()))
    line = next((l for l in dump.decode(errors="replace").splitlines() if "\\x" in l and "\tk1\t" in l), "")
    rep(f"   Ce que voit un attaquant (ligne service_tokens) : {line[:110]}…")

    conn = pg()
    s1, s2 = (r[0] for r in conn.execute("SELECT subscription_id FROM service_tokens ORDER BY 1").fetchall())
    blob = conn.execute("SELECT access_token_enc FROM service_tokens WHERE subscription_id = %s", (s1,)).fetchone()[0]

    rep("")
    rep("## Lecture par l'application")
    rep.check("Avec la bonne clé, le jeton est relu à l'identique", decrypt(k, blob, s1) == SECRET_SENTINEL)

    def refused(label, fn):
        try:
            fn()
            rep.check(label, False, "accepté")
        except InvalidTag:
            rep.check(label, True, "refusé (InvalidTag : le tag d'authentification ne correspond pas)")

    conn.execute("UPDATE service_tokens SET access_token_enc = set_byte(access_token_enc, 20,"
                 " get_byte(access_token_enc, 20) # 1) WHERE subscription_id = %s", (s1,))
    tampered = conn.execute("SELECT access_token_enc FROM service_tokens WHERE subscription_id = %s", (s1,)).fetchone()[0]
    refused("Un bit modifié dans la base (UPDATE ... set_byte)", lambda: decrypt(k, tampered, s1))
    refused("Chiffré d'alice/github recopié sur l'abonnement discord", lambda: decrypt(k, blob, s2))
    refused("Mauvaise clé (rotation sans re-chiffrement)", lambda: decrypt(os.urandom(32), blob, s1))
    conn.execute("UPDATE service_tokens SET access_token_enc = %s WHERE subscription_id = %s", (blob, s1))

    sys.exit(rep.save())


if __name__ == "__main__":
    if len(sys.argv) >= 2 and sys.argv[1] == "setup":
        setup()
    elif len(sys.argv) >= 3 and sys.argv[1] == "verify":
        verify(sys.argv[2])
    else:
        sys.exit("usage : poc5_crypto.py setup | verify <dump.sql>")
