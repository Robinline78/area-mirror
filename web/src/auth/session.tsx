import { createContext, useContext, useState, type ReactNode } from 'react';

// jeton session opaque renvoye par POST /auth/login sessionStorage efface a la fermeture de l onglet
const KEY = 'area.session';

type Session = { token: string; email: string };

function readSession(): Session | null {
  const saved = sessionStorage.getItem(KEY);
  return saved ? (JSON.parse(saved) as Session) : null;
}

export function getSessionToken() {
  return readSession()?.token;
}

type SessionValue = {
  session: Session | null;
  signIn: (session: Session) => void;
  signOut: () => void;
};

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(readSession);

  function signIn(next: Session) {
    sessionStorage.setItem(KEY, JSON.stringify(next));
    setSession(next);
  }
  function signOut() {
    sessionStorage.removeItem(KEY);
    setSession(null);
  }
  return <SessionContext value={{ session, signIn, signOut }}>{children}</SessionContext>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) 
    throw new Error('useSession must be used in SessionProvider');
  return value;
}