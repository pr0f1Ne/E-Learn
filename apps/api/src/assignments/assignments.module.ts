import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseService } from '../database/database.service';
import { AssignmentsController } from './assignments.controller';
import { AssignmentsService } from './assignments.service';

@Module({
  imports: [AuthModule],
  controllers: [AssignmentsController],
  providers: [DatabaseService, AssignmentsService],
  exports: [AssignmentsService],
})
export class AssignmentsModule {}
