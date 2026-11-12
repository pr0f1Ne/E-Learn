import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseService } from '../database/database.service';
import { AnnouncementsController } from './announcements.controller';
import { AnnouncementsService } from './announcements.service';

@Module({
  imports: [AuthModule],
  controllers: [AnnouncementsController],
  providers: [DatabaseService, AnnouncementsService],
  exports: [AnnouncementsService],
})
export class AnnouncementsModule {}

