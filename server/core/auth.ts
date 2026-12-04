import crypto from 'crypto';
import type express from 'express';
import type { AuthSessionUser, UserRoleId } from '../../src/types/clientops.ts';

export interface SignedTokenClaims {
  sub: string;
  email: string;
  displayName: string;
  roleId: UserRoleId;
  tenantId: string;
  authMode: 'Account Session (R0.1)';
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

const DEV_EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

export function validateRuntimeSecrets(): void {
  if (process.env.NODE_ENV === 'production') {
    const secret = process.env.SESSION_SECRET?.trim() ?? '';
    if (secret.length < 32) {
      throw new Error(
        'FATAL: SESSION_SECRET must be set (>= 32 characters) when NODE_ENV=production.'
      );
    }
  }
}

export function getSigningKey(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (process.env.NODE_ENV === 'production') {
    if (!configured || configured.length < 32) {
      throw new Error('SESSION_SECRET is missing or too short for production.');
    }
    return configured;
  }
  return configured && configured.length >= 16 ? configured : DEV_EPHEMERAL_SECRET;
}

const revokedTokens = new Set<string>();

export function verifyProvisioningSecret(providedSecret: unknown): boolean {
  const expected = process.env.CLIENTOPS_PROVISIONING_SECRET?.trim();
  if (!expected || expected.length < 12) {
    return false;
  }
  if (typeof providedSecret !== 'string' || providedSecret.length === 0) {
    return false;
  }
  const a = Buffer.from(providedSecret.trim());
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function isBootstrapAvailable(): boolean {
  const expected = process.env.CLIENTOPS_PROVISIONING_SECRET?.trim();
  return Boolean(expected && expected.length >= 12);
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function base64UrlDecode(input: string): string {
  const padded =
    input.replaceAll('-', '+').replaceAll('_', '/') +
    '==='.slice((input.length + 3) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signSessionToken(
  claims: Omit<SignedTokenClaims, 'iat' | 'exp' | 'jti'>,
  ttlSeconds = 3600 * 8
): {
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
    crypto
      .createHmac('sha256', getSigningKey())
      .update(`${headerPart}.${payloadPart}`)
      .digest()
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
    crypto
      .createHmac('sha256', getSigningKey())
      .update(`${headerPart}.${payloadPart}`)
      .digest()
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

export function resetAuthRevocationsForTests(): void {
  revokedTokens.clear();
}

export function createRequireAuthMiddleware(
  resolveRoleName: (roleId: UserRoleId) => string,
  resolveTenantName: (tenantId: string) => string | null
) {
  return (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ): void => {
    if (req.header('x-clientops-role') !== undefined) {
      res.status(400).json({
        error:
          'Client-supplied role headers (x-clientops-role) are rejected. Authenticate via signed Bearer session.',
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
