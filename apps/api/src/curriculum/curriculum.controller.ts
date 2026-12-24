import { Controller, Get, Inject, Optional, Param, Req, Res } from '@nestjs/common';
import type { CurriculumTreeResponse } from '@learnflow/contracts';
import type { Request, Response } from 'express';
import { AuthService, sessionToken } from '../auth/auth.service.js';
import { RedisService } from '../common/redis.service.js';
import { CurriculumService } from './curriculum.service.js';

@Controller('curriculum')
export class CurriculumController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(CurriculumService) private readonly curriculum: CurriculumService,
    @Optional() @Inject(RedisService) private readonly redis?: RedisService,
  ) {}

  @Get(':programCode')
  async getProgramTree(
    @Param('programCode') programCode: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response?: Response,
  ): Promise<CurriculumTreeResponse> {
    let user = null;
    try {
      const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
      user = session.user;
    } catch {
      // Guest vẫn được xem khung chương trình đào tạo CN8
    }

    const normalizedCode = programCode.toUpperCase();
    const cacheKey = `cache:curriculum:${normalizedCode}:${user ? user.id : 'guest'}`;
    const cached = await this.redis?.getJson<CurriculumTreeResponse>(cacheKey);
    if (cached) {
      response?.setHeader('X-Cache', 'HIT');
      return cached;
    }

    const tree = await this.curriculum.getCurriculumTree(user, normalizedCode);
    await this.redis?.setJson(cacheKey, tree, user ? 60 : 300);
    response?.setHeader('X-Cache', 'MISS');
    return tree;
  }
}
