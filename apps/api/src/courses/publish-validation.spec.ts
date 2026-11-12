import { describe, expect, it } from 'vitest';
import { validatePublish } from './publish-validation.js';

const course = { id: 'course', ownerId: 'owner', title: 'Tên', description: 'Mô tả' };
const lesson = {
  id: 'lesson',
  type: 'PDF' as const,
  required: true,
  activeVersion: {
    lessonId: 'lesson',
    mediaAsset: {
      status: 'READY' as const,
      kind: 'PDF' as const,
      courseId: 'course',
      ownerId: 'owner',
    },
  },
};

describe('publish validation', () => {
  it('requires metadata and a required lesson', () => {
    expect(validatePublish({ ...course, description: '' }, [])).toHaveLength(2);
  });
  it('accepts matching READY material only', () => {
    expect(validatePublish(course, [lesson])).toEqual([]);
    for (const status of ['QUARANTINED', 'PROCESSING', 'FAILED'] as const) {
      expect(
        validatePublish(course, [
          {
            ...lesson,
            activeVersion: {
              ...lesson.activeVersion,
              mediaAsset: { ...lesson.activeVersion.mediaAsset, status },
            },
          },
        ]),
      ).not.toEqual([]);
    }
    expect(
      validatePublish(course, [
        {
          ...lesson,
          activeVersion: {
            ...lesson.activeVersion,
            mediaAsset: { ...lesson.activeVersion.mediaAsset, courseId: 'other' },
          },
        },
      ]),
    ).not.toEqual([]);
    expect(
      validatePublish(course, [
        { ...lesson, activeVersion: { ...lesson.activeVersion, lessonId: 'other' } },
      ]),
    ).not.toEqual([]);
    expect(validatePublish(course, [{ ...lesson, activeVersion: null }])).not.toEqual([]);
  });
});
