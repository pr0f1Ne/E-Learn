export interface PublishLesson {
  type: 'VIDEO' | 'PDF' | 'QUIZ' | 'ASSIGNMENT';
  required: boolean;
  activeVersion: {
    lessonId: string;
    mediaAsset: {
      status: 'QUARANTINED' | 'PROCESSING' | 'READY' | 'FAILED';
      kind: 'VIDEO' | 'PDF';
      courseId: string;
      ownerId: string;
    } | null;
  } | null;
  id: string;
}

export function validatePublish(
  course: { id: string; ownerId: string; title: string; description: string },
  lessons: PublishLesson[],
): string[] {
  const problems: string[] = [];
  if (!course.title.trim() || !course.description.trim())
    problems.push('Khóa học cần có tên và mô tả.');
  const required = lessons.filter((lesson) => lesson.required);
  if (!required.length) problems.push('Khóa học cần ít nhất một bài học bắt buộc.');
  for (const lesson of required) {
    const version = lesson.activeVersion;
    const asset = version?.mediaAsset;
    if (
      (lesson.type !== 'VIDEO' && lesson.type !== 'PDF') ||
      !version ||
      version.lessonId !== lesson.id ||
      !asset ||
      asset.status !== 'READY' ||
      asset.kind !== lesson.type ||
      asset.courseId !== course.id ||
      asset.ownerId !== course.ownerId
    ) {
      problems.push(`Bài học ${lesson.id} chưa có học liệu hợp lệ và READY.`);
    }
  }
  return problems;
}
