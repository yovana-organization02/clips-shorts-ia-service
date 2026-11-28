import type { PrismaClient } from '@prisma/client';

/**
 * Singleton perezoso de PrismaClient. Se carga solo cuando algún
 * repositorio lo necesite, para que la API arranque sin base de datos.
 */
let prisma: PrismaClient | undefined;

export function getPrismaClient(): PrismaClient {
  if (!prisma) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { PrismaClient: Client } = require('@prisma/client') as typeof import('@prisma/client');
    prisma = new Client();
  }
  return prisma;
}

export async function disconnectPrisma(): Promise<void> {
  if (prisma) {
    await prisma.$disconnect();
    prisma = undefined;
  }
}
