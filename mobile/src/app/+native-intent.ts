// Au retour du navigateur (area://services?oauth=…, area://login?oidc=… ou ?oidc_code=…), l'écran
// qui l'a ouvert attend déjà : on y reste. Si Android a fermé l'app entre-temps (initial), le lien
// ouvre cet écran.
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  return !initial && /[?&](oauth|oidc|oidc_code)=/.test(path) ? null : path;
}
