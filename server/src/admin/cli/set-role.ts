import type { PrismaService } from '../../prisma/prisma.service.js';

export const USAGE = 'Usage: npm run admin -- <grant|revoke> <email>';

/** Donne ou retire le rôle administrateur ; renvoie la phrase à afficher. */
export async function setRole(
  prisma: PrismaService,
  args: readonly string[],
): Promise<string> {
  const [command, rawEmail, ...rest] = args;
  if (
    (command !== 'grant' && command !== 'revoke') ||
    !rawEmail ||
    rest.length > 0
  ) {
    throw new Error(USAGE);
  }
  const email = rawEmail.trim().toLowerCase();
  const role = command === 'grant' ? 'ADMIN' : 'USER';

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, confirmedAt: true },
  });
  if (!user) throw new Error(`No account for ${email}`);
  // Sans confirmation, rien ne prouve que le compte appartient au titulaire de l'adresse.
  if (role === 'ADMIN' && !user.confirmedAt) {
    throw new Error(`${email} has not confirmed this account yet`);
  }

  const changed = await prisma.$transaction(async (transaction) => {
    const { count } = await transaction.user.updateMany({
      where: { id: user.id, role: { not: role } },
      data: { role },
    });
    if (count === 0) return false;
    await transaction.adminLogEntry.create({
      data: {
        action: role === 'ADMIN' ? 'ADMIN_GRANTED' : 'ADMIN_REVOKED',
        targetId: user.id,
        targetLabel: email,
      },
    });
    return true;
  });

  const state = role === 'ADMIN' ? 'an administrator' : 'a regular user';
  return `${email} is ${changed ? 'now' : 'already'} ${state}`;
}
