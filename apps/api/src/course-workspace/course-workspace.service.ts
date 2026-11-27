import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type {
  AddCourseStudentInput,
  AttendanceSessionView,
  AttendanceStatus,
  AuthUser,
  CourseAnnouncementReplyView,
  CourseAnnouncementView,
  CourseAttendanceResponse,
  CourseDiscussionPostView,
  CourseDiscussionView,
  CourseFileItem,
  CourseModuleLinkView,
  CourseOutcomeItem,
  CoursePersonItem,
  CourseWorkspaceResponse,
  CreateAttendanceSessionInput,
  CreateCourseAnnouncementInput,
  CreateDiscussionInput,
  CreateModuleLinkInput,
  CreateTextReplyInput,
  SaveAttendanceRecordsInput,
  SaveNotebookInput,
  StudentAttendanceSummary,
  StudentCourseNoteView,
} from '@learnflow/contracts';
import { hashPassword } from '../auth/password.js';
import { DatabaseService } from '../database/database.service.js';
import { RealtimeService } from '../notifications/realtime.service.js';
import { computeRollCallScore10 } from './attendance-rules.js';

@Injectable()
export class CourseWorkspaceService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Optional() @Inject(RealtimeService) private readonly realtime?: RealtimeService,
  ) {}

  private async assertCourseMember(courseId: string, user: AuthUser) {
    const course = await this.database.client.course.findUnique({
      where: { id: courseId },
      include: {
        owner: {
          select: {
            id: true,
            fullName: true,
            email: true,
            studentCode: true,
            cohort: true,
            department: true,
            role: true,
          },
        },
        semester: { select: { code: true, name: true } },
        _count: { select: { enrollments: { where: { status: 'ACTIVE' } } } },
      },
    });
    if (!course) {
      throw new NotFoundException('Không tìm thấy lớp học phần.');
    }

    if (user.role === 'ADMIN' || (user.role === 'INSTRUCTOR' && course.ownerId === user.id)) {
      return course;
    }

    if (user.role === 'STUDENT') {
      const enrollment = await this.database.client.enrollment.findUnique({
        where: { userId_courseId: { userId: user.id, courseId } },
      });
      if (enrollment && enrollment.status === 'ACTIVE') {
        return course;
      }
    }

    throw new ForbiddenException('Bạn không thuộc danh sách lớp học phần này.');
  }

  async getWorkspace(courseId: string, user: AuthUser): Promise<CourseWorkspaceResponse> {
    const course = await this.assertCourseMember(courseId, user);

    const [announcements, modules] = await Promise.all([
      this.database.client.courseAnnouncement.findMany({
        where: { courseId },
        include: {
          author: { select: { id: true, fullName: true, email: true, role: true } },
          replies: {
            include: {
              author: { select: { id: true, fullName: true, email: true, role: true } },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      this.database.client.courseModule.findMany({
        where: { courseId },
        orderBy: { position: 'asc' },
        include: {
          lessons: {
            orderBy: { position: 'asc' },
            include: {
              activeVersion: {
                include: { mediaAsset: { select: { id: true, status: true } } },
              },
            },
          },
          links: {
            orderBy: { position: 'asc' },
          },
        },
      }),
    ]);

    const instructorName =
      course.owner.fullName.trim() || course.owner.email.split('@')[0] || 'Giảng viên';

    const outcomes: CourseOutcomeItem[] = Array.isArray(course.outcomes)
      ? (course.outcomes as unknown as CourseOutcomeItem[])
      : [];

    return {
      course: {
        id: course.id,
        slug: course.slug,
        title: course.title,
        description: course.description,
        status: course.status,
        courseCode: course.courseCode,
        credits: course.credits,
        maxStudents: course.maxStudents,
        enrolledCount: course._count.enrollments,
        dayOfWeek: course.dayOfWeek,
        startPeriod: course.startPeriod,
        endPeriod: course.endPeriod,
        room: course.room,
        semesterId: course.semesterId,
        semesterCode: course.semester?.code ?? null,
        semesterName: course.semester?.name ?? null,
        instructorName,
      },
      outcomes,
      recentAnnouncements: announcements.map(mapAnnouncement),
      modules: modules.map((m) => ({
        id: m.id,
        title: m.title,
        position: m.position,
        lessons: m.lessons.map((l) => ({
          id: l.id,
          title: l.title,
          type: l.type,
          required: l.required,
          position: l.position,
          hasMedia: Boolean(l.activeVersion?.mediaAsset),
          mediaStatus: l.activeVersion?.mediaAsset?.status ?? null,
        })),
        links: m.links.map((lk) => ({
          id: lk.id,
          moduleId: lk.moduleId,
          title: lk.title,
          url: lk.url,
          category: lk.category === 'COLLABORATION' ? 'COLLABORATION' : 'EXTERNAL_LINK',
          position: lk.position,
        })),
      })),
    };
  }

  async listAnnouncements(courseId: string, user: AuthUser): Promise<CourseAnnouncementView[]> {
    await this.assertCourseMember(courseId, user);
    const items = await this.database.client.courseAnnouncement.findMany({
      where: { courseId },
      include: {
        author: { select: { id: true, fullName: true, email: true, role: true } },
        replies: {
          include: { author: { select: { id: true, fullName: true, email: true, role: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return items.map(mapAnnouncement);
  }

  async createAnnouncement(
    courseId: string,
    user: AuthUser,
    input: CreateCourseAnnouncementInput,
  ): Promise<CourseAnnouncementView> {
    const course = await this.assertCourseMember(courseId, user);
    if (user.role !== 'ADMIN' && course.ownerId !== user.id) {
      throw new ForbiddenException('Chỉ giảng viên phụ trách mới được đăng thông báo lớp học phần.');
    }

    const created = await this.database.client.courseAnnouncement.create({
      data: {
        courseId,
        authorId: user.id,
        title: input.title,
        content: input.content,
      },
      include: {
        author: { select: { id: true, fullName: true, email: true, role: true } },
        replies: {
          include: { author: { select: { id: true, fullName: true, email: true, role: true } } },
        },
      },
    });

    // Đẩy thông báo thời gian thực (SSE) cho toàn bộ sinh viên đang học trong lớp
    const enrollments = await this.database.client.enrollment.findMany({
      where: { courseId, status: 'ACTIVE' },
      select: { userId: true },
    });
    for (const enr of enrollments) {
      await this.database.client.notification.create({
        data: {
          userId: enr.userId,
          title: `[${course.courseCode}] ${input.title}`,
          content: input.content.slice(0, 180),
          type: 'COURSE_ANNOUNCEMENT',
          link: `/courses/${courseId}`,
        },
      });
      void this.realtime?.emitToUser(enr.userId, 'NOTIFICATION_NEW', {
        title: `[${course.courseCode}] ${input.title}`,
        content: input.content.slice(0, 180),
      });
    }

    return mapAnnouncement(created);
  }

  async replyAnnouncement(
    courseId: string,
    announcementId: string,
    user: AuthUser,
    input: CreateTextReplyInput,
  ): Promise<CourseAnnouncementReplyView> {
    await this.assertCourseMember(courseId, user);
    const exists = await this.database.client.courseAnnouncement.findFirst({
      where: { id: announcementId, courseId },
    });
    if (!exists) {
      throw new NotFoundException('Không tìm thấy thông báo môn học.');
    }

    const reply = await this.database.client.courseAnnouncementReply.create({
      data: {
        announcementId,
        authorId: user.id,
        content: input.content,
      },
      include: {
        author: { select: { id: true, fullName: true, email: true, role: true } },
      },
    });

    return {
      id: reply.id,
      authorId: reply.authorId,
      authorName: formatAuthorName(reply.author),
      authorRole: reply.author.role,
      content: reply.content,
      createdAt: reply.createdAt.toISOString(),
    };
  }

  async listDiscussions(courseId: string, user: AuthUser): Promise<CourseDiscussionView[]> {
    await this.assertCourseMember(courseId, user);
    const items = await this.database.client.courseDiscussion.findMany({
      where: { courseId },
      include: {
        author: { select: { id: true, fullName: true, email: true, role: true } },
        posts: {
          include: { author: { select: { id: true, fullName: true, email: true, role: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: [{ pinned: 'desc' }, { createdAt: 'desc' }],
    });
    return items.map(mapDiscussion);
  }

  async createDiscussion(
    courseId: string,
    user: AuthUser,
    input: CreateDiscussionInput,
  ): Promise<CourseDiscussionView> {
    const course = await this.assertCourseMember(courseId, user);
    const canPin = user.role === 'ADMIN' || course.ownerId === user.id;

    const created = await this.database.client.courseDiscussion.create({
      data: {
        courseId,
        authorId: user.id,
        title: input.title,
        content: input.content,
        pinned: canPin ? input.pinned : false,
      },
      include: {
        author: { select: { id: true, fullName: true, email: true, role: true } },
        posts: {
          include: { author: { select: { id: true, fullName: true, email: true, role: true } } },
        },
      },
    });
    return mapDiscussion(created);
  }

  async replyDiscussion(
    courseId: string,
    discussionId: string,
    user: AuthUser,
    input: CreateTextReplyInput,
  ): Promise<CourseDiscussionPostView> {
    await this.assertCourseMember(courseId, user);
    const discussion = await this.database.client.courseDiscussion.findFirst({
      where: { id: discussionId, courseId },
    });
    if (!discussion) {
      throw new NotFoundException('Không tìm thấy chủ đề thảo luận.');
    }

    const post = await this.database.client.courseDiscussionPost.create({
      data: {
        discussionId,
        authorId: user.id,
        content: input.content,
      },
      include: {
        author: { select: { id: true, fullName: true, email: true, role: true } },
      },
    });

    return {
      id: post.id,
      authorId: post.authorId,
      authorName: formatAuthorName(post.author),
      authorRole: post.author.role,
      content: post.content,
      createdAt: post.createdAt.toISOString(),
    };
  }

  async listPeople(courseId: string, user: AuthUser): Promise<CoursePersonItem[]> {
    const course = await this.assertCourseMember(courseId, user);
    const enrollments = await this.database.client.enrollment.findMany({
      where: { courseId, status: 'ACTIVE' },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            studentCode: true,
            cohort: true,
            department: true,
            role: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const people: CoursePersonItem[] = [
      {
        id: course.owner.id,
        fullName: formatAuthorName(course.owner),
        email: course.owner.email,
        studentCode: course.owner.studentCode,
        cohort: course.owner.cohort,
        department: course.owner.department,
        role: course.owner.role,
        enrolledAt: null,
      },
    ];

    for (const enr of enrollments) {
      if (enr.user.id === course.owner.id) continue;
      people.push({
        id: enr.user.id,
        fullName: formatAuthorName(enr.user),
        email: enr.user.email,
        studentCode: enr.user.studentCode,
        cohort: enr.user.cohort,
        department: enr.user.department,
        role: enr.user.role,
        enrolledAt: enr.createdAt.toISOString(),
      });
    }

    return people;
  }

  async listFiles(courseId: string, user: AuthUser): Promise<CourseFileItem[]> {
    await this.assertCourseMember(courseId, user);
    const assets = await this.database.client.mediaAsset.findMany({
      where: { courseId, status: 'READY' },
      include: {
        versions: {
          include: { lesson: { select: { id: true, title: true } } },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return assets.map((asset) => {
      const lesson = asset.versions[0]?.lesson;
      return {
        assetId: asset.id,
        lessonId: lesson?.id ?? null,
        lessonTitle: lesson?.title ?? null,
        kind: asset.kind,
        mimeType: asset.mimeType,
        sizeBytes: Number(asset.sizeBytes),
        status: asset.status,
        createdAt: asset.createdAt.toISOString(),
      };
    });
  }

  async addModuleLink(
    courseId: string,
    moduleId: string,
    user: AuthUser,
    input: CreateModuleLinkInput,
  ): Promise<CourseModuleLinkView> {
    const course = await this.assertCourseMember(courseId, user);
    if (user.role !== 'ADMIN' && course.ownerId !== user.id) {
      throw new ForbiddenException('Chỉ giảng viên phụ trách mới được thêm liên kết vào chương.');
    }

    const mod = await this.database.client.courseModule.findFirst({
      where: { id: moduleId, courseId },
    });
    if (!mod) {
      throw new NotFoundException('Không tìm thấy chương học.');
    }

    const last = await this.database.client.courseModuleLink.aggregate({
      where: { moduleId },
      _max: { position: true },
    });

    const created = await this.database.client.courseModuleLink.create({
      data: {
        moduleId,
        title: input.title,
        url: input.url,
        category: input.category,
        position: (last._max.position ?? 0) + 1,
      },
    });

    return {
      id: created.id,
      moduleId: created.moduleId,
      title: created.title,
      url: created.url,
      category: created.category === 'COLLABORATION' ? 'COLLABORATION' : 'EXTERNAL_LINK',
      position: created.position,
    };
  }

  async getNotebook(courseId: string, user: AuthUser): Promise<StudentCourseNoteView> {
    await this.assertCourseMember(courseId, user);
    const note = await this.database.client.studentCourseNote.findUnique({
      where: { userId_courseId: { userId: user.id, courseId } },
    });
    return {
      courseId,
      content: note?.content ?? '',
      updatedAt: note ? note.updatedAt.toISOString() : null,
    };
  }

  async saveNotebook(
    courseId: string,
    user: AuthUser,
    input: SaveNotebookInput,
  ): Promise<StudentCourseNoteView> {
    await this.assertCourseMember(courseId, user);
    const note = await this.database.client.studentCourseNote.upsert({
      where: { userId_courseId: { userId: user.id, courseId } },
      create: {
        userId: user.id,
        courseId,
        content: input.content,
      },
      update: {
        content: input.content,
      },
    });
    return {
      courseId,
      content: note.content,
      updatedAt: note.updatedAt.toISOString(),
    };
  }

  private assertCanManageCourse(
    course: { ownerId: string },
    user: AuthUser,
  ): void {
    if (user.role === 'ADMIN') return;
    if (user.role === 'INSTRUCTOR' && course.ownerId === user.id) return;
    throw new ForbiddenException(
      'Chỉ Quản trị viên hoặc Giảng viên phụ trách lớp học phần mới có quyền thực hiện thao tác này.',
    );
  }

  /**
   * Giảng viên phụ trách hoặc Admin thêm sinh viên vào lớp bằng Email / Gmail
   */
  async addStudentByEmail(
    courseId: string,
    user: AuthUser,
    input: AddCourseStudentInput,
    requestId = 'people-add',
  ): Promise<CoursePersonItem> {
    const course = await this.assertCourseMember(courseId, user);
    this.assertCanManageCourse(course, user);

    const normalizedEmail = input.email.trim().toLowerCase();
    let targetUser = await this.database.client.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!targetUser) {
      const defaultPass = process.env.SEED_DEMO_PASSWORD ?? 'LearnFlow-Demo-Local-2026';
      const passwordHash = await hashPassword(defaultPass);
      const displayName =
        input.fullName?.trim() || normalizedEmail.split('@')[0] || 'Sinh viên';
      targetUser = await this.database.client.user.create({
        data: {
          email: normalizedEmail,
          passwordHash,
          role: 'STUDENT',
          status: 'ACTIVE',
          fullName: displayName,
          department: 'Khoa Công nghệ Thông tin',
        },
      });
    } else if (targetUser.role !== 'STUDENT') {
      throw new ConflictException(
        `Tài khoản ${normalizedEmail} có vai trò ${targetUser.role}, chỉ có thể thêm tài khoản Sinh viên vào danh sách lớp.`,
      );
    } else if (input.fullName?.trim() && !targetUser.fullName.trim()) {
      targetUser = await this.database.client.user.update({
        where: { id: targetUser.id },
        data: { fullName: input.fullName.trim() },
      });
    }

    const requiredLessons = await this.database.client.lesson.findMany({
      where: { module: { courseId }, required: true },
      select: { id: true },
    });

    const enrollment = await this.database.client.enrollment.upsert({
      where: { userId_courseId: { userId: targetUser.id, courseId } },
      create: {
        userId: targetUser.id,
        courseId,
        status: 'ACTIVE',
        structureVersion: course.structureVersion,
        requiredLessonIds: requiredLessons.map((l) => l.id),
      },
      update: {
        status: 'ACTIVE',
      },
    });

    await this.database.client.auditLog.create({
      data: {
        actorId: user.id,
        action: 'COURSE_STUDENT_ADDED',
        resourceType: 'Enrollment',
        resourceId: enrollment.id,
        requestId,
        metadata: { courseId, studentEmail: normalizedEmail },
      },
    });

    await this.database.client.notification.create({
      data: {
        userId: targetUser.id,
        title: `Bạn đã được thêm vào lớp ${course.courseCode}`,
        content: `Giảng viên / Phòng Đào tạo vừa thêm bạn vào lớp học phần "${course.title}" (${course.courseCode}).`,
        type: 'COURSE_ENROLLED',
        link: `/courses/${courseId}`,
      },
    });
    void this.realtime?.emitToUser(targetUser.id, 'NOTIFICATION_NEW', {
      title: `Bạn đã được thêm vào lớp ${course.courseCode}`,
    });

    return {
      id: targetUser.id,
      fullName: formatAuthorName(targetUser),
      email: targetUser.email,
      studentCode: targetUser.studentCode,
      cohort: targetUser.cohort,
      department: targetUser.department,
      role: targetUser.role,
      enrolledAt: enrollment.createdAt.toISOString(),
    };
  }

  /**
   * Giảng viên phụ trách hoặc Admin xóa sinh viên khỏi lớp học phần
   */
  async removeStudentFromCourse(
    courseId: string,
    studentId: string,
    user: AuthUser,
    requestId = 'people-remove',
  ): Promise<{ removed: boolean }> {
    const course = await this.assertCourseMember(courseId, user);
    this.assertCanManageCourse(course, user);

    const existing = await this.database.client.enrollment.findUnique({
      where: { userId_courseId: { userId: studentId, courseId } },
    });
    if (!existing) {
      throw new NotFoundException('Sinh viên không nằm trong danh sách lớp học phần này.');
    }

    await this.database.client.$transaction(async (tx) => {
      await tx.enrollment.delete({ where: { id: existing.id } });
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'COURSE_STUDENT_REMOVED',
          resourceType: 'Enrollment',
          resourceId: existing.id,
          requestId,
          metadata: { courseId, studentId },
        },
      });
    });

    return { removed: true };
  }

  /**
   * Hệ thống Điểm danh Lớp học phần (Roll Call Attendance)
   */
  async getAttendance(courseId: string, user: AuthUser): Promise<CourseAttendanceResponse> {
    const course = await this.assertCourseMember(courseId, user);
    const canManage =
      user.role === 'ADMIN' || (user.role === 'INSTRUCTOR' && course.ownerId === user.id);

    const [enrollments, sessions] = await Promise.all([
      this.database.client.enrollment.findMany({
        where: {
          courseId,
          status: 'ACTIVE',
          ...(canManage ? {} : { userId: user.id }),
        },
        include: {
          user: {
            select: { id: true, fullName: true, email: true, studentCode: true },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.database.client.attendanceSession.findMany({
        where: { courseId },
        include: {
          records: true,
        },
        orderBy: { sessionDate: 'desc' },
      }),
    ]);

    const students = enrollments.map((e) => e.user);

    const sessionViews: AttendanceSessionView[] = sessions.map((sess) => {
      const recordMap = new Map(sess.records.map((r) => [r.studentId, r]));
      const records = students.map((st) => {
        const rec = recordMap.get(st.id);
        return {
          studentId: st.id,
          studentName: formatAuthorName(st),
          studentCode: st.studentCode,
          studentEmail: st.email,
          status: (rec?.status ?? 'PRESENT') as AttendanceStatus,
          note: rec?.note ?? '',
        };
      });

      return {
        id: sess.id,
        courseId: sess.courseId,
        title: sess.title,
        sessionDate: sess.sessionDate.toISOString(),
        presentCount: records.filter((r) => r.status === 'PRESENT').length,
        lateCount: records.filter((r) => r.status === 'LATE').length,
        excusedCount: records.filter((r) => r.status === 'EXCUSED').length,
        absentCount: records.filter((r) => r.status === 'ABSENT').length,
        records,
      };
    });

    const summaries: StudentAttendanceSummary[] = students.map((st) => {
      const statuses: AttendanceStatus[] = sessions.map((sess) => {
        const found = sess.records.find((r) => r.studentId === st.id);
        return (found?.status ?? 'PRESENT') as AttendanceStatus;
      });
      return {
        studentId: st.id,
        studentName: formatAuthorName(st),
        studentCode: st.studentCode,
        studentEmail: st.email,
        totalSessions: sessions.length,
        presentCount: statuses.filter((s) => s === 'PRESENT').length,
        lateCount: statuses.filter((s) => s === 'LATE').length,
        excusedCount: statuses.filter((s) => s === 'EXCUSED').length,
        absentCount: statuses.filter((s) => s === 'ABSENT').length,
        attendanceScore10: computeRollCallScore10(statuses),
      };
    });

    return {
      courseId,
      canManage,
      sessions: sessionViews,
      summaries,
    };
  }

  async createAttendanceSession(
    courseId: string,
    user: AuthUser,
    input: CreateAttendanceSessionInput,
  ): Promise<CourseAttendanceResponse> {
    const course = await this.assertCourseMember(courseId, user);
    this.assertCanManageCourse(course, user);

    const activeEnrollments = await this.database.client.enrollment.findMany({
      where: { courseId, status: 'ACTIVE' },
      select: { userId: true },
    });

    await this.database.client.$transaction(async (tx) => {
      const createdSession = await tx.attendanceSession.create({
        data: {
          courseId,
          title: input.title,
          sessionDate: input.sessionDate ? new Date(input.sessionDate) : new Date(),
          createdById: user.id,
        },
      });

      if (activeEnrollments.length > 0) {
        await tx.attendanceRecord.createMany({
          data: activeEnrollments.map((e) => ({
            sessionId: createdSession.id,
            studentId: e.userId,
            status: 'PRESENT',
            note: '',
          })),
        });
      }
    });

    return this.getAttendance(courseId, user);
  }

  async saveAttendanceRecords(
    courseId: string,
    sessionId: string,
    user: AuthUser,
    input: SaveAttendanceRecordsInput,
  ): Promise<CourseAttendanceResponse> {
    const course = await this.assertCourseMember(courseId, user);
    this.assertCanManageCourse(course, user);

    const session = await this.database.client.attendanceSession.findFirst({
      where: { id: sessionId, courseId },
    });
    if (!session) {
      throw new NotFoundException('Không tìm thấy buổi điểm danh.');
    }

    await this.database.client.$transaction(async (tx) => {
      for (const rec of input.records) {
        await tx.attendanceRecord.upsert({
          where: { sessionId_studentId: { sessionId, studentId: rec.studentId } },
          create: {
            sessionId,
            studentId: rec.studentId,
            status: rec.status,
            note: rec.note,
          },
          update: {
            status: rec.status,
            note: rec.note,
          },
        });
      }
    });

    return this.getAttendance(courseId, user);
  }

  async deleteAttendanceSession(
    courseId: string,
    sessionId: string,
    user: AuthUser,
  ): Promise<{ deleted: boolean }> {
    const course = await this.assertCourseMember(courseId, user);
    this.assertCanManageCourse(course, user);

    const session = await this.database.client.attendanceSession.findFirst({
      where: { id: sessionId, courseId },
    });
    if (!session) {
      throw new NotFoundException('Không tìm thấy buổi điểm danh.');
    }

    await this.database.client.attendanceSession.delete({ where: { id: sessionId } });
    return { deleted: true };
  }
}

function formatAuthorName(author: { fullName: string; email: string }): string {
  return author.fullName.trim() || author.email.split('@')[0] || author.email;
}

function mapAnnouncement(a: {
  id: string;
  courseId: string;
  authorId: string;
  title: string;
  content: string;
  createdAt: Date;
  author: { fullName: string; email: string; role: AuthUser['role'] };
  replies: Array<{
    id: string;
    authorId: string;
    content: string;
    createdAt: Date;
    author: { fullName: string; email: string; role: AuthUser['role'] };
  }>;
}): CourseAnnouncementView {
  return {
    id: a.id,
    courseId: a.courseId,
    authorId: a.authorId,
    authorName: formatAuthorName(a.author),
    authorRole: a.author.role,
    title: a.title,
    content: a.content,
    createdAt: a.createdAt.toISOString(),
    replies: a.replies.map((r) => ({
      id: r.id,
      authorId: r.authorId,
      authorName: formatAuthorName(r.author),
      authorRole: r.author.role,
      content: r.content,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

function mapDiscussion(d: {
  id: string;
  courseId: string;
  authorId: string;
  title: string;
  content: string;
  pinned: boolean;
  createdAt: Date;
  author: { fullName: string; email: string; role: AuthUser['role'] };
  posts: Array<{
    id: string;
    authorId: string;
    content: string;
    createdAt: Date;
    author: { fullName: string; email: string; role: AuthUser['role'] };
  }>;
}): CourseDiscussionView {
  return {
    id: d.id,
    courseId: d.courseId,
    authorId: d.authorId,
    authorName: formatAuthorName(d.author),
    authorRole: d.author.role,
    title: d.title,
    content: d.content,
    pinned: d.pinned,
    createdAt: d.createdAt.toISOString(),
    posts: d.posts.map((p) => ({
      id: p.id,
      authorId: p.authorId,
      authorName: formatAuthorName(p.author),
      authorRole: p.author.role,
      content: p.content,
      createdAt: p.createdAt.toISOString(),
    })),
  };
}
