import { ForbiddenException, Injectable } from '@nestjs/common';
import type { AuthUser } from '@learnflow/contracts';

@Injectable()
export class PolicyService {
  assertCourseOwner(user: AuthUser, ownerId: string): void {
    if (user.role === 'ADMIN') return;
    if (user.role !== 'INSTRUCTOR' || user.id !== ownerId) {
      throw new ForbiddenException(
        'Chỉ Quản trị viên hoặc Giảng viên sở hữu khóa học được thực hiện thao tác này.',
      );
    }
  }

  assertEnrollmentOwner(user: AuthUser, enrollmentUserId: string): void {
    if (user.role !== 'STUDENT' || user.id !== enrollmentUserId) {
      throw new ForbiddenException('Bạn không có quyền truy cập enrollment này.');
    }
  }

  assertAdmin(user: AuthUser): void {
    if (user.role !== 'ADMIN') {
      throw new ForbiddenException('Chỉ quản trị viên được thực hiện thao tác này.');
    }
  }
}
