import { Controller, Get, Inject, Param, Req } from '@nestjs/common';
import type { CurriculumTreeResponse } from '@learnflow/contracts';
import type { Request } from 'express';
import { AuthService, sessionToken } from '../auth/auth.service.js';
import { CurriculumService } from './curriculum.service.js';

@Controller('curriculum')
export class CurriculumController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(CurriculumService) private readonly curriculum: CurriculumService,
  ) {}

  @Get(':programCode')
  async getProgramTree(
    @Param('programCode') programCode: string,
    @Req() request: Request,
  ): Promise<CurriculumTreeResponse> {
    let user = null;
    try {
      const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
      user = session.user;
    } catch {
      // Guest vẫn được xem khung chương trình đào tạo CN8
    }
    return this.curriculum.getCurriculumTree(user, programCode.toUpperCase());
  }
}
