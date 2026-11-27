export interface CurriculumSubjectSpec {
  subjectCode: string;
  title: string;
  prerequisiteCodes: string[];
}

export interface MissingPrerequisite {
  subjectCode: string;
  title: string;
}

/**
 * Tách mã môn học gốc từ mã lớp học phần (VD: "INT3306_1" -> "INT3306", "int3405_2" -> "INT3405")
 */
export function extractBaseSubjectCode(courseCode: string): string {
  const cleaned = courseCode.trim().toUpperCase();
  const underscoreIdx = cleaned.indexOf('_');
  if (underscoreIdx > 0) {
    return cleaned.slice(0, underscoreIdx);
  }
  const dashIdx = cleaned.indexOf('-');
  if (dashIdx > 0) {
    return cleaned.slice(0, dashIdx);
  }
  return cleaned;
}

/**
 * Kiểm tra danh sách môn học tiên quyết còn thiếu cho một môn học trong CTĐT
 */
export function evaluatePrerequisites(
  targetCourseCode: string,
  curriculumByCode: Map<string, CurriculumSubjectSpec>,
  passedSubjectCodes: Set<string>,
): MissingPrerequisite[] {
  const baseCode = extractBaseSubjectCode(targetCourseCode);
  const spec = curriculumByCode.get(baseCode);
  if (!spec || spec.prerequisiteCodes.length === 0) {
    return [];
  }

  const missing: MissingPrerequisite[] = [];
  for (const prereqCode of spec.prerequisiteCodes) {
    const normalized = prereqCode.trim().toUpperCase();
    if (!passedSubjectCodes.has(normalized)) {
      const prereqSpec = curriculumByCode.get(normalized);
      missing.push({
        subjectCode: normalized,
        title: prereqSpec?.title ?? normalized,
      });
    }
  }
  return missing;
}

/**
 * Định dạng thông báo lỗi chuẩn UET khi sinh viên chưa đạt học phần tiên quyết
 */
export function formatPrerequisiteViolation(
  targetCourseCode: string,
  missing: MissingPrerequisite[],
): string | null {
  if (missing.length === 0) return null;
  const list = missing.map((m) => `${m.subjectCode} (${m.title})`).join(', ');
  return `Chưa đạt học phần tiên quyết để đăng ký ${targetCourseCode}: cần hoàn thành (điểm >= D) các môn ${list}.`;
}
