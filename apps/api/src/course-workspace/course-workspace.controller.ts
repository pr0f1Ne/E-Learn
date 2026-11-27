import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Inject,
  Param,
  Post,
  Put,
  Req,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  addCourseStudentSchema,
  createAttendanceSessionSchema,
  createCourseAnnouncementSchema,
  createDiscussionSchema,
  createModuleLinkSchema,
  createTextReplySchema,
  saveAttendanceRecordsSchema,
  saveNotebookSchema,
} from '@learnflow/contracts';
import type { Request } from 'express';
import { AuthService, sessionToken } from '../auth/auth.service.js';
import { CourseWorkspaceService } from './course-workspace.service.js';

@Controller('courses/:courseId')
export class CourseWorkspaceController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(CourseWorkspaceService) private readonly workspace: CourseWorkspaceService,
  ) {}

  @Get('workspace')
  async getWorkspace(@Param('courseId') courseId: string, @Req() request: Request) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    return this.workspace.getWorkspace(courseId, session.user);
  }

  @Get('course-announcements')
  async listAnnouncements(@Param('courseId') courseId: string, @Req() request: Request) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    return this.workspace.listAnnouncements(courseId, session.user);
  }

  @Post('course-announcements')
  async createAnnouncement(
    @Param('courseId') courseId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
  ) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    const parsed = createCourseAnnouncementSchema.safeParse(body);
    if (!parsed.success) throw new UnprocessableEntityException('Thông báo lớp học phần không hợp lệ.');
    return this.workspace.createAnnouncement(courseId, session.user, parsed.data);
  }

  @Post('course-announcements/:announcementId/replies')
  async replyAnnouncement(
    @Param('courseId') courseId: string,
    @Param('announcementId') announcementId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
  ) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    const parsed = createTextReplySchema.safeParse(body);
    if (!parsed.success) throw new UnprocessableEntityException('Nội dung phản hồi không hợp lệ.');
    return this.workspace.replyAnnouncement(courseId, announcementId, session.user, parsed.data);
  }

  @Get('discussions')
  async listDiscussions(@Param('courseId') courseId: string, @Req() request: Request) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    return this.workspace.listDiscussions(courseId, session.user);
  }

  @Post('discussions')
  async createDiscussion(
    @Param('courseId') courseId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
  ) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    const parsed = createDiscussionSchema.safeParse(body);
    if (!parsed.success) throw new UnprocessableEntityException('Nội dung thảo luận không hợp lệ.');
    return this.workspace.createDiscussion(courseId, session.user, parsed.data);
  }

  @Post('discussions/:discussionId/posts')
  async replyDiscussion(
    @Param('courseId') courseId: string,
    @Param('discussionId') discussionId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
  ) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    const parsed = createTextReplySchema.safeParse(body);
    if (!parsed.success) throw new UnprocessableEntityException('Nội dung bình luận không hợp lệ.');
    return this.workspace.replyDiscussion(courseId, discussionId, session.user, parsed.data);
  }

  @Get('people')
  async listPeople(@Param('courseId') courseId: string, @Req() request: Request) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    return this.workspace.listPeople(courseId, session.user);
  }

  @Post('people')
  async addPerson(
    @Param('courseId') courseId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
  ) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    const parsed = addCourseStudentSchema.safeParse(body);
    if (!parsed.success) {
      throw new UnprocessableEntityException('Địa chỉ Email/Gmail sinh viên không hợp lệ.');
    }
    const reqId = request.headers['x-request-id']?.toString() ?? 'people-add';
    return this.workspace.addStudentByEmail(courseId, session.user, parsed.data, reqId);
  }

  @Delete('people/:studentId')
  async removePerson(
    @Param('courseId') courseId: string,
    @Param('studentId') studentId: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
  ) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    const reqId = request.headers['x-request-id']?.toString() ?? 'people-remove';
    return this.workspace.removeStudentFromCourse(courseId, studentId, session.user, reqId);
  }

  @Get('attendance')
  async getAttendance(@Param('courseId') courseId: string, @Req() request: Request) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    return this.workspace.getAttendance(courseId, session.user);
  }

  @Post('attendance/sessions')
  async createAttendanceSession(
    @Param('courseId') courseId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
  ) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    const parsed = createAttendanceSessionSchema.safeParse(body);
    if (!parsed.success) {
      throw new UnprocessableEntityException('Thông tin buổi điểm danh không hợp lệ.');
    }
    return this.workspace.createAttendanceSession(courseId, session.user, parsed.data);
  }

  @Put('attendance/sessions/:sessionId')
  async saveAttendanceRecords(
    @Param('courseId') courseId: string,
    @Param('sessionId') sessionId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
  ) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    const parsed = saveAttendanceRecordsSchema.safeParse(body);
    if (!parsed.success) {
      throw new UnprocessableEntityException('Dữ liệu điểm danh không hợp lệ.');
    }
    return this.workspace.saveAttendanceRecords(courseId, sessionId, session.user, parsed.data);
  }

  @Delete('attendance/sessions/:sessionId')
  async deleteAttendanceSession(
    @Param('courseId') courseId: string,
    @Param('sessionId') sessionId: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
  ) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    return this.workspace.deleteAttendanceSession(courseId, sessionId, session.user);
  }

  @Get('files')
  async listFiles(@Param('courseId') courseId: string, @Req() request: Request) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    return this.workspace.listFiles(courseId, session.user);
  }

  @Post('modules/:moduleId/links')
  async addModuleLink(
    @Param('courseId') courseId: string,
    @Param('moduleId') moduleId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
  ) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    const parsed = createModuleLinkSchema.safeParse(body);
    if (!parsed.success) throw new UnprocessableEntityException('Liên kết tài liệu không hợp lệ.');
    return this.workspace.addModuleLink(courseId, moduleId, session.user, parsed.data);
  }

  @Get('notebook')
  async getNotebook(@Param('courseId') courseId: string, @Req() request: Request) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    return this.workspace.getNotebook(courseId, session.user);
  }

  @Put('notebook')
  async saveNotebook(
    @Param('courseId') courseId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
  ) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    const parsed = saveNotebookSchema.safeParse(body);
    if (!parsed.success) throw new UnprocessableEntityException('Nội dung sổ tay không hợp lệ.');
    return this.workspace.saveNotebook(courseId, session.user, parsed.data);
  }
}
