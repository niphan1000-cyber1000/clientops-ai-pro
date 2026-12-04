import dotenv from 'dotenv';
import { clientOpsStore } from '../core/store.ts';
import { userRegistry } from '../core/users.ts';
import type { UserRoleId } from '../../src/types/clientops.ts';

dotenv.config();

/**
 * Trusted server-side CLI provisioning script (R0.1)
 * Usage: npx tsx server/cli/provision.ts <email> <password> [roleId] [tenantId]
 */
function main() {
  const [, , email, password, roleArg, tenantArg] = process.argv;
  if (!email || !password) {
    console.error('Usage: npx tsx server/cli/provision.ts <email> <password> [roleId] [tenantId]');
    process.exit(1);
  }

  const roleId = (roleArg as UserRoleId) || 'sys_admin';
  const tenantId = tenantArg || 'tenant-acme-global';

  if (!clientOpsStore.getTenant(tenantId)) {
    console.error(`Unknown tenantId: ${tenantId}`);
    process.exit(1);
  }

  const user = userRegistry.createUser({
    email,
    password,
    roleId,
    tenantId,
  });

  console.log('Provisioned account:', {
    userId: user.userId,
    email: user.email,
    roleId: user.roleId,
    tenantId: user.tenantId,
  });
}

main();
