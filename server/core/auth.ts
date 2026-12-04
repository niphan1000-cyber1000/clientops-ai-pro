import crypto from 'crypto';
import type express from 'express';
import type { AuthSessionUser, UserRoleId } from '../../src/types/clientops.ts';

export interface SignedTokenClaims {
  sub: string;
  email: string;
  displayName: string;
  roleId: UserRoleId;
  tenantId: string;
  authMode: 'Passcode Session (R0)' | 'Env Passcode Session (R0)';
  iat: number;
  exp: number;
  jti: string;
}

declare global {
  namespace Express {
    interface Request {
      authContext?: AuthSessionUser;
    }
  }
}

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');
function getSigningKey(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_SECRET;
}

interface StoredPasscodeHash {
  salt: string;
  hashHex: string;
}

let claimedPasscodeHash: StoredPasscodeHash | null = null;
const revokedTokens = new Set<string>();

function hashPasscode(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString('hex');
}

function verifyHash(passcode: string, stored: StoredPasscodeHash): boolean {
  const computed = crypto.scryptSync(passcode, stored.salt, 64);
  const expected = Buffer.from(stored.hashHex, 'hex');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

export function isEnvPasscodeConfigured(): boolean {
  return Boolean(process.env.CLIENTOPS_ADMIN_PASSCODE && process.env.CLIENTOPS_ADMIN_PASSCODE.trim().length > 0);
}

export function hasConfiguredPasscode(): boolean {
  return isEnvPasscodeConfigured() || claimedPasscodeHash !== null;
}

export function claimInitialPasscode(passcode: string): boolean {
  if (hasConfiguredPasscode()) {
    return false;
  }
  const salt = crypto.randomBytes(16).toString('hex');
  claimedPasscodeHash = {
    salt,
    hashHex: hashPasscode(passcode, salt),
  };
  return true;
}

export function verifyWorkspacePasscode(passcode: string): boolean {
  const envPass = process.env.CLIENTOPS_ADMIN_PASSCODE;
  if (envPass && envPass.trim().length > 0) {
    const a = Buffer.from(passcode);
    const b = Buffer.from(envPass.trim());
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  if (!claimedPasscodeHash) {
    return false;
  }
  return verifyHash(passcode, claimedPasscodeHash);
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function base64UrlDecode(input: string): string {
  const padded = input.replaceAll('-', '+').replaceAll('_', '/') + '==='.slice((input.length + 3) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signSessionToken(claims: Omit<SignedTokenClaims, 'iat' | 'exp' | 'jti'>, ttlSeconds = 3600 * 8): {
  token: string;
  claims: SignedTokenClaims;
} {
  const nowSec = Math.floor(Date.now() / 1000);
  const fullClaims: SignedTokenClaims = {
    ...claims,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
    jti: crypto.randomUUID(),
  };

  const headerPart = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadPart = base64UrlEncode(JSON.stringify(fullClaims));
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', getSigningKey()).update(`${headerPart}.${payloadPart}`).digest()
  );

  return {
    token: `${headerPart}.${payloadPart}.${signature}`,
    claims: fullClaims,
  };
}

export function verifySessionToken(token: string): SignedTokenClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerPart, payloadPart, sigPart] = parts;

  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', getSigningKey()).update(`${headerPart}.${payloadPart}`).digest()
  );

  const a = Buffer.from(sigPart);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(payloadPart)) as SignedTokenClaims;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!parsed.exp || parsed.exp < nowSec) return null;
    if (!parsed.jti || revokedTokens.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string): void {
  const claims = verifySessionToken(token);
  if (claims?.jti) {
    revokedTokens.add(claims.jti);
  }
}

export function resetAuthForTests(): void {
  claimedPasscodeHash = null;
  revokedTokens.clear();
}

export function createRequireAuthMiddleware(
  resolveRoleName: (roleId: UserRoleId) => string,
  resolveTenantName: (tenantId: string) => string | null
) {
  return (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    // Reject any attempt to spoof roles via untrusted HTTP headers
    if (req.header('x-clientops-role') !== undefined) {
      res.status(400).json({
        error: 'Client-supplied role headers (x-clientops-role) are rejected. Authenticate via signed Bearer session.',
      });
      return;
    }

    const authHeader = req.header('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        error: 'Authentication required. Missing Bearer session token.',
      });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const claims = verifySessionToken(token);
    if (!claims) {
      res.status(401).json({
        error: 'Invalid or expired session token.',
      });
      return;
    }

    const tenantName = resolveTenantName(claims.tenantId);
    if (!tenantName) {
      res.status(403).json({
        error: 'Tenant scope in token is invalid or revoked.',
      });
      return;
    }

    req.authContext = {
      userId: claims.sub,
      email: claims.email,
      displayName: claims.displayName,
      roleId: claims.roleId,
      roleName: resolveRoleName(claims.roleId),
      tenantId: claims.tenantId,
      tenantName,
      authMode: claims.authMode,
      expiresAt: new Date(claims.exp * 1000).toISOString(),
    };
    next();
  };
}
