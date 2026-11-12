import { createHash, randomBytes } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { AuthSessionResponse, AuthUser, UserRole } from '@learnflow/contracts';
import { Prisma } from '@learnflow/db';
import { DatabaseService } from '../database/database.service.js';
import { hashPassword, verifyPassword } from './password.js';

const SESSION_DURATION_MS = 7 * 24 * 60 * 60_000;

@Injectable()
export class AuthService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async register(
    email: string,
    password: string,
  ): Promise<{ token: string; body: AuthSessionResponse }> {
    try {
      const user = await this.database.client.user.create({
        data: { email: normalizeEmail(email), passwordHash: await hashPassword(password) },
      });
      return this.createSession(toAuthUser(user));
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Email đã được sử dụng.');
      }
      throw error;
    }
  }

  async login(
    email: string,
    password: string,
  ): Promise<{ token: string; body: AuthSessionResponse }> {
    const user = await this.database.client.user.findUnique({
      where: { email: normalizeEmail(email) },
    });
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng.');
    }
    if (user.status === 'LOCKED') throw new ForbiddenException('Tài khoản đã bị khóa.');
    return this.createSession(toAuthUser(user));
  }

  async authenticate(
    token: string | undefined,
  ): Promise<{ user: AuthUser; csrfHash: string; idHash: string }> {
    if (!token) throw new UnauthorizedException('Chưa đăng nhập.');
    const idHash = digest(token);
    const session = await this.database.client.session.findUnique({
      where: { idHash },
      include: { user: true },
    });
    if (!session || session.revokedAt || session.expiresAt <= new Date()) {
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
    }
    if (session.user.status === 'LOCKED') throw new ForbiddenException('Tài khoản đã bị khóa.');
    return { user: toAuthUser(session.user), csrfHash: session.csrfHash, idHash };
  }

  async requireRole(token: string | undefined, roles: UserRole[]): Promise<AuthUser> {
    const { user } = await this.authenticate(token);
    if (!roles.includes(user.role))
      throw new ForbiddenException('Bạn không có quyền thực hiện thao tác này.');
    return user;
  }

  assertCsrf(expectedHash: string, supplied: string | undefined): void {
    if (!supplied || digest(supplied) !== expectedHash) {
      throw new ForbiddenException('CSRF token không hợp lệ.');
    }
  }

  async logout(token: string | undefined, csrfToken: string | undefined): Promise<void> {
    const session = await this.authenticate(token);
    this.assertCsrf(session.csrfHash, csrfToken);
    await this.database.client.session.update({
      where: { idHash: session.idHash },
      data: { revokedAt: new Date() },
    });
  }

  async refreshSession(token: string | undefined): Promise<AuthSessionResponse> {
    const session = await this.authenticate(token);
    const csrfToken = randomBytes(24).toString('base64url');
    await this.database.client.session.update({
      where: { idHash: session.idHash },
      data: { csrfHash: digest(csrfToken) },
    });
    return { user: session.user, csrfToken };
  }

  private async createSession(
    user: AuthUser,
  ): Promise<{ token: string; body: AuthSessionResponse }> {
    const token = randomBytes(32).toString('base64url');
    const csrfToken = randomBytes(24).toString('base64url');
    await this.database.client.session.create({
      data: {
        idHash: digest(token),
        csrfHash: digest(csrfToken),
        userId: user.id,
        expiresAt: new Date(Date.now() + SESSION_DURATION_MS),
      },
    });
    return { token, body: { user, csrfToken } };
  }
}

export function sessionToken(cookieHeader: string | undefined): string | undefined {
  return cookieHeader
    ?.split(';')
    .map((part) => part.trim().split('='))
    .find(([name]) => name === 'learnflow_session')?.[1];
}

function digest(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function toAuthUser(user: {
  id: string;
  email: string;
  role: UserRole;
  status: 'ACTIVE' | 'LOCKED';
}): AuthUser {
  return { id: user.id, email: user.email, role: user.role, status: user.status };
}
