import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AcademicProfileView,
  AuthUser,
  CreateSemesterInput,
  SemesterView,
  UpdateProfileInput,
  UpdateSemesterInput,
} from '@learnflow/contracts';
import { Prisma } from '@learnflow/db';
import { DatabaseService } from '../database/database.service.js';

@Injectable()
export class AcademicService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async getMyProfile(user: AuthUser): Promise<AcademicProfileView> {
    const record = await this.database.client.user.findUnique({
      where: { id: user.id },
    });
    if (!record) {
      throw new NotFoundException('Không tìm thấy hồ sơ người dùng.');
    }
    return toProfileView(record);
  }

  async updateMyProfile(user: AuthUser, input: UpdateProfileInput): Promise<AcademicProfileView> {
    if (input.studentCode !== undefined && user.role !== 'ADMIN') {
      throw new ForbiddenException(
        'Chỉ Phòng Đào tạo (Admin) mới được cấp hoặc thay đổi Mã số Sinh viên/Giảng viên.',
      );
    }

    try {
      const updated = await this.database.client.user.update({
        where: { id: user.id },
        data: {
          ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
          ...(input.cohort !== undefined ? { cohort: input.cohort } : {}),
          ...(input.department !== undefined ? { department: input.department } : {}),
          ...(input.studentCode !== undefined ? { studentCode: input.studentCode } : {}),
        },
      });
      return toProfileView(updated);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Mã số sinh viên / giảng viên đã được sử dụng.');
      }
      throw error;
    }
  }

  async listSemesters(): Promise<SemesterView[]> {
    const semesters = await this.database.client.semester.findMany({
      orderBy: [{ isCurrent: 'desc' }, { code: 'desc' }],
      include: {
        _count: { select: { courses: true } },
      },
    });
    return semesters.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      isCurrent: s.isCurrent,
      registrationOpen: s.registrationOpen,
      startDate: s.startDate ? s.startDate.toISOString() : null,
      endDate: s.endDate ? s.endDate.toISOString() : null,
      coursesCount: s._count.courses,
    }));
  }

  async createSemester(
    user: AuthUser,
    input: CreateSemesterInput,
    requestId = 'portal',
  ): Promise<SemesterView> {
    if (user.role !== 'ADMIN') {
      throw new ForbiddenException('Chỉ Quản trị viên (Phòng Đào tạo) được tạo học kỳ mới.');
    }

    try {
      const created = await this.database.client.$transaction(async (tx) => {
        if (input.isCurrent) {
          await tx.semester.updateMany({
            where: { isCurrent: true },
            data: { isCurrent: false },
          });
        }

        const semester = await tx.semester.create({
          data: {
            code: input.code,
            name: input.name,
            isCurrent: input.isCurrent,
            registrationOpen: input.registrationOpen,
            startDate: input.startDate ? new Date(input.startDate) : null,
            endDate: input.endDate ? new Date(input.endDate) : null,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: user.id,
            action: 'SEMESTER_CREATED',
            resourceType: 'Semester',
            resourceId: semester.id,
            requestId,
            metadata: { code: semester.code, name: semester.name },
          },
        });

        return semester;
      });

      return {
        id: created.id,
        code: created.code,
        name: created.name,
        isCurrent: created.isCurrent,
        registrationOpen: created.registrationOpen,
        startDate: created.startDate ? created.startDate.toISOString() : null,
        endDate: created.endDate ? created.endDate.toISOString() : null,
        coursesCount: 0,
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Mã học kỳ đã tồn tại.');
      }
      throw error;
    }
  }

  async updateSemester(
    user: AuthUser,
    id: string,
    input: UpdateSemesterInput,
    requestId = 'portal',
  ): Promise<SemesterView> {
    if (user.role !== 'ADMIN') {
      throw new ForbiddenException('Chỉ Quản trị viên (Phòng Đào tạo) được cập nhật học kỳ.');
    }

    const existing = await this.database.client.semester.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy học kỳ.');
    }

    const updated = await this.database.client.$transaction(async (tx) => {
      if (input.isCurrent === true) {
        await tx.semester.updateMany({
          where: { isCurrent: true, id: { not: id } },
          data: { isCurrent: false },
        });
      }

      const semester = await tx.semester.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.isCurrent !== undefined ? { isCurrent: input.isCurrent } : {}),
          ...(input.registrationOpen !== undefined
            ? { registrationOpen: input.registrationOpen }
            : {}),
          ...(input.startDate !== undefined
            ? { startDate: input.startDate ? new Date(input.startDate) : null }
            : {}),
          ...(input.endDate !== undefined
            ? { endDate: input.endDate ? new Date(input.endDate) : null }
            : {}),
        },
        include: {
          _count: { select: { courses: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'SEMESTER_UPDATED',
          resourceType: 'Semester',
          resourceId: semester.id,
          requestId,
          metadata: {
            code: semester.code,
            isCurrent: semester.isCurrent,
            registrationOpen: semester.registrationOpen,
          },
        },
      });

      return semester;
    });

    return {
      id: updated.id,
      code: updated.code,
      name: updated.name,
      isCurrent: updated.isCurrent,
      registrationOpen: updated.registrationOpen,
      startDate: updated.startDate ? updated.startDate.toISOString() : null,
      endDate: updated.endDate ? updated.endDate.toISOString() : null,
      coursesCount: updated._count.courses,
    };
  }
}

function toProfileView(user: {
  id: string;
  email: string;
  role: AuthUser['role'];
  status: AuthUser['status'];
  studentCode: string | null;
  fullName: string;
  cohort: string | null;
  department: string | null;
  createdAt: Date;
}): AcademicProfileView {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    status: user.status,
    studentCode: user.studentCode,
    fullName: user.fullName,
    cohort: user.cohort,
    department: user.department,
    createdAt: user.createdAt.toISOString(),
  };
}

