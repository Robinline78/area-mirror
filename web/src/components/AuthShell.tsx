import type { ReactNode } from 'react';

type Props = {
  hero: string;
  lead: string;
  children: ReactNode;
};

// auth pages welcome text + glass card
export function AuthShell({ hero, lead, children }: Props) {
  return (
    <div className="auth">
      <div className="auth-side">
        <p className="auth-hero">{hero}</p>
        <p className="auth-lead">{lead}</p>
      </div>
      <div className="auth-card glass">{children}</div>
    </div>
  );
}