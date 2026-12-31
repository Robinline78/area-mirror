// Au retour du navigateur (area://services?oauth=…), l'écran Services est déjà ouvert et attend :
// on y reste. Si Android a fermé l'app entre-temps (initial), le lien ouvre cet écran.
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  return !initial && /[?&]oauth=/.test(path) ? null : path;
}
