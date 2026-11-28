import { PrismaClient } from '@prisma/client';
import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaPg } from '@prisma/adapter-pg';
let client: PrismaClient | undefined;

function currentClient() {
  if (!client) {
    const connectionString = process.env.DATABASE_URL;
    const adapter = connectionString && new URL(connectionString).hostname.endsWith('.neon.tech')
      ? new PrismaNeon({ connectionString })
      : new PrismaPg({ connectionString });
    client = new PrismaClient({ adapter });
  }
  return client;
}

// Lazily create one client per Node.js runtime; builds need no database connection.
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, key) {
    const client = currentClient();
    const value = Reflect.get(client, key);
    return typeof value === 'function' ? value.bind(client) : value;
  },
});
