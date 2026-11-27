import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { AuthUser } from '@learnflow/contracts';
import { PolicyService } from './policy.service.js';

const instructor: AuthUser = {
  id: 'instructor-1',
  email: 'i1@example.test',
  role: 'INSTRUCTOR',
  status: 'ACTIVE',
};

describe('PolicyService ownership', () => {
  const policy = new PolicyService();

  it('allows an instructor to manage only their own course', () => {
    expect(() => policy.assertCourseOwner(instructor, instructor.id)).not.toThrow();
    expect(() => policy.assertCourseOwner(instructor, 'instructor-2')).toThrow(ForbiddenException);
  });

  it('allows an admin superset permissions across all courses (ADMIN > INSTRUCTOR)', () => {
    expect(() => policy.assertCourseOwner({ ...instructor, id: 'admin-1', role: 'ADMIN' }, 'instructor-1')).not.toThrow();
    expect(() => policy.assertCourseOwner({ ...instructor, id: 'admin-1', role: 'ADMIN' }, 'instructor-2')).not.toThrow();
  });

  it('allows a student to access only their enrollment', () => {
    const student = { ...instructor, id: 'student-1', role: 'STUDENT' as const };
    expect(() => policy.assertEnrollmentOwner(student, student.id)).not.toThrow();
    expect(() => policy.assertEnrollmentOwner(student, 'student-2')).toThrow(ForbiddenException);
  });
});
