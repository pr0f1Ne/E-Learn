import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseService } from '../database/database.service';
import { QuizzesController } from './quizzes.controller';
import { QuizzesService } from './quizzes.service';

@Module({
  imports: [AuthModule],
  controllers: [QuizzesController],
  providers: [DatabaseService, QuizzesService],
  exports: [QuizzesService],
})
export class QuizzesModule {}
