import crypto from 'crypto';
import type { UserRoleId } from '../../src/types/clientops.ts';

export interface UserAccountRecord {
  userId: string;
  email: string;
  displayName: string;
  roleId: UserRoleId;
  tenantId: string;
  passwordSalt: string;
  passwordHashHex: string;
  active: boolean;
  createdAt: string;
}

export interface PublicUserAccount {
  userId: string;
  email: string;
  displayName: string;
  roleId: UserRoleId;
  tenantId: string;
  active: boolean;
  createdAt: string;
}

class TrustedUserRegistry {
  private users = new Map<string, UserAccountRecord>();

  private hashPassword(password: string, salt: string): string {
    return crypto.scryptSync(password, salt, 64).toString('hex');
  }

  private verifyPasswordHash(password: string, salt: string, expectedHex: string): boolean {
    const computed = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (computed.length !== expected.length) return false;
    return crypto.timingSafeEqual(computed, expected);
  }

  public hasAnyUsers(): boolean {
    return this.users.size > 0;
  }

  public createUser(input: {
    email: string;
    displayName?: string;
    password: string;
    roleId: UserRoleId;
    tenantId: string;
  }): PublicUserAccount {
    const normalizedEmail = input.email.trim().toLowerCase();
    if (this.users.has(normalizedEmail)) {
      throw new Error('An account with this email already exists.');
    }
    if (input.password.length < 8 || input.password.length > 128) {
      throw new Error('Password must be between 8 and 128 characters.');
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const record: UserAccountRecord = {
      userId: `usr-${crypto.randomUUID().slice(0, 8)}`,
      email: normalizedEmail,
      displayName: (input.displayName || normalizedEmail.split('@')[0]).trim(),
      roleId: input.roleId,
      tenantId: input.tenantId,
      passwordSalt: salt,
      passwordHashHex: this.hashPassword(input.password, salt),
      active: true,
      createdAt: new Date().toISOString(),
    };

    this.users.set(normalizedEmail, record);
    return this.toPublic(record);
  }

  public authenticate(email: string, password: string): PublicUserAccount | null {
    const normalizedEmail = email.trim().toLowerCase();
    const record = this.users.get(normalizedEmail);
    if (!record || !record.active) {
      return null;
    }
    const ok = this.verifyPasswordHash(password, record.passwordSalt, record.passwordHashHex);
    if (!ok) return null;
    return this.toPublic(record);
  }

  public listUsersForTenant(tenantId: string): PublicUserAccount[] {
    return Array.from(this.users.values())
      .filter((u) => u.tenantId === tenantId)
      .map((u) => this.toPublic(u));
  }

  public provisionFromEnv(): void {
    const email = process.env.CLIENTOPS_ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.CLIENTOPS_ADMIN_PASSWORD;
    if (!email || !password || password.length < 8) return;
    if (this.users.has(email)) return;

    this.createUser({
      email,
      displayName: email.split('@')[0],
      password,
      roleId: 'sys_admin',
      tenantId: 'tenant-acme-global',
    });
  }

  public resetForTests(): void {
    this.users.clear();
  }

  private toPublic(record: UserAccountRecord): PublicUserAccount {
    return {
      userId: record.userId,
      email: record.email,
      displayName: record.displayName,
      roleId: record.roleId,
      tenantId: record.tenantId,
      active: record.active,
      createdAt: record.createdAt,
    };
  }
}

export const userRegistry = new TrustedUserRegistry();
