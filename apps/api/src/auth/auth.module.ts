import { Module } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { AdminUsersController } from './admin-users.controller.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { LoginRateLimiter } from './login-rate-limiter.service.js';
import { PolicyService } from './policy.service.js';

@Module({
  controllers: [AuthController, AdminUsersController],
  providers: [AuthService, DatabaseService, LoginRateLimiter, PolicyService],
  exports: [AuthService, DatabaseService, PolicyService],
})
export class AuthModule {}
