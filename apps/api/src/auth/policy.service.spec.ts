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

  it('does not let an admin silently bypass course ownership', () => {
    expect(() => policy.assertCourseOwner({ ...instructor, role: 'ADMIN' }, instructor.id)).toThrow(
      ForbiddenException,
    );
  });

  it('allows a student to access only their enrollment', () => {
    const student = { ...instructor, id: 'student-1', role: 'STUDENT' as const };
    expect(() => policy.assertEnrollmentOwner(student, student.id)).not.toThrow();
    expect(() => policy.assertEnrollmentOwner(student, 'student-2')).toThrow(ForbiddenException);
  });
});
