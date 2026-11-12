import {
  Body,
  Controller,
  Headers,
  Inject,
  Param,
  Patch,
  Req,
  UnprocessableEntityException,
} from '@nestjs/common';
import { adminUpdateUserSchema } from '@learnflow/contracts';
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
