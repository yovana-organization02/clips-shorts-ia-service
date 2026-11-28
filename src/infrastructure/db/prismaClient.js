'use strict';

/**
 * Singleton perezoso de PrismaClient. Se carga solo cuando algún
 * repositorio lo necesite, para que la API arranque sin base de datos.
 */
let prisma;

function getPrismaClient() {
  if (!prisma) {
    const { PrismaClient } = require('@prisma/client');
    prisma = new PrismaClient();
  }
  return prisma;
}

async function disconnectPrisma() {
  if (prisma) {
    await prisma.$disconnect();
    prisma = undefined;
  }
}

module.exports = { getPrismaClient, disconnectPrisma };
