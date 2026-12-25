import {
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  Param,
  Patch,
  Query,
  Req,
  UnprocessableEntityException,
} from '@nestjs/common';
import { adminUpdateUserSchema, userRoleSchema } from '@learnflow/contracts';
import type { AuthUser } from '@learnflow/contracts';
import type { Request } from 'express';
import { DatabaseService } from '../database/database.service.js';
import { AuthService, sessionToken } from './auth.service.js';
import { PolicyService } from './policy.service.js';

@Controller('admin/users')
export class AdminUsersController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PolicyService) private readonly policy: PolicyService,
  ) {}

  @Get()
  async list(
    @Req() request: Request,
    @Query('role') role?: string,
  ): Promise<Array<AuthUser & { fullName: string; studentCode: string | null }>> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.policy.assertAdmin(session.user);
    const parsedRole = role ? userRoleSchema.safeParse(role) : null;
    if (parsedRole && !parsedRole.success) {
      throw new UnprocessableEntityException('Vai trò lọc không hợp lệ.');
    }
    const users = await this.database.client.user.findMany({
      ...(parsedRole?.success ? { where: { role: parsedRole.data, status: 'ACTIVE' } } : {}),
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        fullName: true,
        studentCode: true,
      },
      orderBy: [{ fullName: 'asc' }, { email: 'asc' }],
      take: 100,
    });
    return users;
  }

  @Patch(':userId')
  async update(
    @Param('userId') userId: string,
    @Body() input: unknown,
    @Req() request: Request,
    @Headers('x-csrf-token') csrfToken: string | undefined,
  ): Promise<AuthUser> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.policy.assertAdmin(session.user);
    this.auth.assertCsrf(session.csrfHash, csrfToken);
    const parsed = adminUpdateUserSchema.safeParse(input);
    if (!parsed.success) throw new UnprocessableEntityException('Dữ liệu cập nhật không hợp lệ.');

    const update = {
      ...(parsed.data.role ? { role: parsed.data.role } : {}),
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
    };
    const updated = await this.database.client.$transaction(async (transaction) => {
      const user = await transaction.user.update({ where: { id: userId }, data: update });
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: 'USER_UPDATED',
          resourceType: 'User',
          resourceId: userId,
          requestId: String(request.res?.locals.requestId ?? 'unknown'),
          metadata: { role: parsed.data.role ?? null, status: parsed.data.status ?? null },
        },
      });
      return user;
    });
    return { id: updated.id, email: updated.email, role: updated.role, status: updated.status };
  }
}
