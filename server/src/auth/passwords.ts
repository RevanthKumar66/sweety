import bcrypt from 'bcrypt';

const dummyHashes = new Map<number, Promise<string>>();

export async function hashPassword(password: string, cost: number): Promise<string> {
  return bcrypt.hash(password, cost);
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export async function getDummyPasswordHash(cost: number): Promise<string> {
  const existing = dummyHashes.get(cost);
  if (existing) {
    return existing;
  }

  const created = bcrypt.hash('sweety-dummy-password', cost);
  dummyHashes.set(cost, created);
  return created;
}
