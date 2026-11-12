import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadRootEnvironment } from '../config/environment.js';
import { DatabaseService } from '../database/database.service.js';
import { AdminUsersController } from './admin-users.controller.js';
import { AuthService } from './auth.service.js';
import { PolicyService } from './policy.service.js';

const runId = crypto.randomUUID();
const email = (name: string) => `it-${runId}-${name}@example.test`;
const password = 'Integration-Password-2026';

describe('I1 auth integration T22-T24', () => {
  let database: DatabaseService;
  let auth: AuthService;
  let adminController: AdminUsersController;
  const userIds: string[] = [];
  let adminSession: Awaited<ReturnType<AuthService['register']>>;

  beforeAll(async () => {
    loadRootEnvironment();
    database = new DatabaseService();
    auth = new AuthService(database);
    adminController = new AdminUsersController(auth, database, new PolicyService());

    adminSession = await auth.register(email('admin'), password);
    userIds.push(adminSession.body.user.id);
    await database.client.user.update({
      where: { id: adminSession.body.user.id },
      data: { role: 'ADMIN' },
    });
  });

  afterAll(async () => {
    if (!database) return;
    await database.client.auditLog.deleteMany({ where: { resourceId: { in: userIds } } });
    await database.client.session.deleteMany({ where: { userId: { in: userIds } } });
    await database.client.user.deleteMany({ where: { id: { in: userIds } } });
    await database.onModuleDestroy();
  });

  it('T22 rejects public role escalation and permits audited Admin role changes', async () => {
    const target = await auth.register(email('target'), password);
    userIds.push(target.body.user.id);
    expect(target.body.user.role).toBe('STUDENT');

    const updated = await adminController.update(
      target.body.user.id,
      { role: 'INSTRUCTOR' },
      fakeRequest(adminSession.token),
      adminSession.body.csrfToken,
    );
    expect(updated.role).toBe('INSTRUCTOR');
    await expect(
      database.client.auditLog.count({
        where: { action: 'USER_UPDATED', resourceId: target.body.user.id },
      }),
    ).resolves.toBe(1);

    await expect(
      adminController.update(
        adminSession.body.user.id,
        { status: 'LOCKED' },
        fakeRequest(target.token),
        target.body.csrfToken,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('T23 rejects an existing session on the next request after the user is locked', async () => {
    const student = await auth.register(email('locked'), password);
    userIds.push(student.body.user.id);

    await adminController.update(
      student.body.user.id,
      { status: 'LOCKED' },
      fakeRequest(adminSession.token),
      adminSession.body.csrfToken,
    );
    await expect(auth.authenticate(student.token)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('T24 rotates CSRF, revokes logout sessions and rejects expired sessions', async () => {
    const student = await auth.register(email('session'), password);
    userIds.push(student.body.user.id);

    const refreshed = await auth.refreshSession(student.token);
    await expect(auth.logout(student.token, student.body.csrfToken)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await auth.logout(student.token, refreshed.csrfToken);
    await expect(auth.authenticate(student.token)).rejects.toBeInstanceOf(UnauthorizedException);

    const expired = await auth.register(email('expired'), password);
    userIds.push(expired.body.user.id);
    await database.client.session.updateMany({
      where: { userId: expired.body.user.id },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    await expect(auth.authenticate(expired.token)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

function fakeRequest(token: string): Request {
  return {
    headers: { cookie: `learnflow_session=${token}` },
    res: { locals: { requestId: `integration-${runId}` } },
  } as unknown as Request;
}
