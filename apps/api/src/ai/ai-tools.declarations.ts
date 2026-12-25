import type { UserRole } from '@learnflow/contracts';

export interface GeminiFunctionDeclaration {
  name: string;
  description: string;
  parameters?: {
    type: 'OBJECT';
    properties: Record<
      string,
      {
        type: 'STRING' | 'NUMBER' | 'BOOLEAN';
        description: string;
        enum?: string[];
      }
    >;
    required?: string[];
  };
}

const COMMON_NAV_TOOLS: GeminiFunctionDeclaration[] = [
  {
    name: 'navigate_portal_section',
    description:
      'Chuyển người dùng tới một trang chức năng chính trong Cổng đào tạo LearnFlow (như Tổng quan, Bảng tin, Quản lý/Danh mục lớp học phần, Đăng ký học phần, Thời khóa biểu, Lớp học của tôi, Bảng điểm, Cây CTĐT CN8, Học phí VietQR, Hồ sơ).',
    parameters: {
      type: 'OBJECT',
      properties: {
        section: {
          type: 'STRING',
          description: 'Mã trang cần mở.',
          enum: [
            'dashboard',
            'announcements',
            'courses',
            'registration',
            'timetable',
            'my-learning',
            'transcript',
            'curriculum',
            'tuition',
            'profile',
          ],
        },
      },
      required: ['section'],
    },
  },
  {
    name: 'open_course_workspace',
    description:
      'Mở không gian lớp học phần chuẩn UET Courses của một môn học theo tên hoặc mã lớp học phần (ví dụ: Web, INT3306, CSDL, AI), có thể nhảy thẳng vào một tab cụ thể trên Left Panel.',
    parameters: {
      type: 'OBJECT',
      properties: {
        courseQuery: {
          type: 'STRING',
          description: 'Từ khóa tên môn học hoặc mã lớp học phần (VD: "Web", "INT3306", "INT2211").',
        },
        tab: {
          type: 'STRING',
          description: 'Tab trên Left Panel cần mở (mặc định là "home").',
          enum: [
            'home',
            'announcements',
            'attendance',
            'assignments',
            'discussions',
            'grades',
            'people',
            'files',
            'syllabus',
            'outcomes',
            'quizzes',
            'modules',
            'collaborations',
            'notebook',
            'settings',
          ],
        },
      },
      required: ['courseQuery'],
    },
  },
  {
    name: 'open_course_lesson',
    description:
      'Mở trực tiếp một bài học cụ thể (bài thi QUIZ, bài tập ASSIGNMENT, tài liệu PDF hoặc VIDEO) bên trong một lớp học phần để người dùng vào học hoặc làm bài ngay.',
    parameters: {
      type: 'OBJECT',
      properties: {
        courseQuery: {
          type: 'STRING',
          description: 'Từ khóa tên môn học hoặc mã lớp học phần (VD: "Web", "INT3306").',
        },
        lessonType: {
          type: 'STRING',
          description: 'Loại bài học muốn mở.',
          enum: ['QUIZ', 'ASSIGNMENT', 'PDF', 'VIDEO'],
        },
        lessonQuery: {
          type: 'STRING',
          description: 'Từ khóa tên bài học nếu có (tùy chọn).',
        },
      },
      required: ['courseQuery', 'lessonType'],
    },
  },
  {
    name: 'search_course_materials',
    description:
      'Tìm kiếm nội dung, khái niệm, định nghĩa hoặc kiến thức trong giáo trình PDF và đề cương (Syllabus) của một lớp học phần để giải đáp cho người học kèm trích dẫn số trang.',
    parameters: {
      type: 'OBJECT',
      properties: {
        courseQuery: {
          type: 'STRING',
          description: 'Tên hoặc mã lớp học phần (để trống nếu đang mở sẵn lớp học phần).',
        },
        question: {
          type: 'STRING',
          description: 'Câu hỏi hoặc từ khóa kiến thức cần tra cứu trong giáo trình PDF.',
        },
      },
      required: ['question'],
    },
  },
];

const STUDENT_TOOLS: GeminiFunctionDeclaration[] = [
  {
    name: 'get_my_courses_and_schedule',
    description:
      'Lấy danh sách các lớp học phần sinh viên đang theo học kèm lịch học theo thứ/tiết và phòng học.',
  },
  {
    name: 'get_my_transcript',
    description: 'Tra cứu bảng điểm cá nhân, điểm hệ 10, điểm chữ, GPA/CPA và xếp loại học lực của sinh viên.',
  },
  {
    name: 'check_cn8_prerequisites',
    description:
      'Kiểm tra sinh viên đã đủ điều kiện môn tiên quyết theo khung chương trình đào tạo CN8 - UET cho một mã môn học hay chưa.',
    parameters: {
      type: 'OBJECT',
      properties: {
        subjectCode: {
          type: 'STRING',
          description: 'Mã học phần cần kiểm tra (VD: INT3405, INT3306, INT2211).',
        },
      },
      required: ['subjectCode'],
    },
  },
  {
    name: 'get_my_tuition_invoice',
    description: 'Tra cứu tổng học phí tín chỉ, số tiền đã đóng, còn nợ và trạng thái thanh toán VietQR của sinh viên.',
  },
  {
    name: 'save_course_note',
    description: 'Lưu ghi chú nhanh vào sổ tay Class Notebook của sinh viên trong một môn học.',
    parameters: {
      type: 'OBJECT',
      properties: {
        courseQuery: {
          type: 'STRING',
          description: 'Tên hoặc mã môn học cần ghi chú.',
        },
        noteText: {
          type: 'STRING',
          description: 'Nội dung ghi chú cần lưu thêm.',
        },
      },
      required: ['courseQuery', 'noteText'],
    },
  },
  {
    name: 'recommend_cn8_study_plan',
    description:
      'Phân tích khung chương trình đào tạo CN8 và lịch học để gợi ý lộ trình đăng ký học phần toàn diện: bao gồm cả các môn ĐỦ điều kiện đăng ký ngay VÀ lộ trình các môn tiếp theo CHƯA đủ điều kiện tiên quyết (kèm rõ môn tiên quyết cần hoàn thành trước). Luôn trình bày rõ cả 2 nhóm cho sinh viên.',
    parameters: {
      type: 'OBJECT',
      properties: {
        targetCredits: {
          type: 'NUMBER',
          description: 'Số tín chỉ mục tiêu muốn đăng ký thêm (mặc định 15, tối đa 24).',
        },
      },
    },
  },
];

const STAFF_TOOLS: GeminiFunctionDeclaration[] = [
  {
    name: 'list_managed_courses',
    description:
      'Liệt kê các lớp học phần mà Giảng viên phụ trách (hoặc toàn bộ lớp trong hệ thống nếu là Admin), kèm sĩ số và trạng thái.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: {
          type: 'STRING',
          description: 'Từ khóa lọc tên môn hoặc mã lớp (tùy chọn).',
        },
      },
    },
  },
  {
    name: 'list_course_students',
    description: 'Xem danh sách sinh viên đang ghi danh trong một lớp học phần cụ thể.',
    parameters: {
      type: 'OBJECT',
      properties: {
        courseQuery: {
          type: 'STRING',
          description: 'Tên hoặc mã lớp học phần (VD: INT3306, Web).',
        },
      },
      required: ['courseQuery'],
    },
  },
  {
    name: 'add_student_to_course_by_email',
    description:
      'Thêm một sinh viên vào lớp học phần bằng địa chỉ Email hoặc Gmail (tự tạo tài khoản STUDENT nếu Gmail chưa có trong hệ thống).',
    parameters: {
      type: 'OBJECT',
      properties: {
        courseQuery: {
          type: 'STRING',
          description: 'Tên hoặc mã lớp học phần (VD: INT3306, Web).',
        },
        email: {
          type: 'STRING',
          description: 'Địa chỉ Email / Gmail của sinh viên.',
        },
        fullName: {
          type: 'STRING',
          description: 'Họ và tên sinh viên (tùy chọn).',
        },
      },
      required: ['courseQuery', 'email'],
    },
  },
  {
    name: 'create_attendance_session',
    description: 'Khởi tạo một buổi điểm danh (Roll Call Attendance) mới cho lớp học phần.',
    parameters: {
      type: 'OBJECT',
      properties: {
        courseQuery: {
          type: 'STRING',
          description: 'Tên hoặc mã lớp học phần.',
        },
        title: {
          type: 'STRING',
          description: 'Tên buổi điểm danh (VD: "Buổi 2 - Thực hành REST API").',
        },
      },
      required: ['courseQuery', 'title'],
    },
  },
  {
    name: 'post_course_announcement',
    description: 'Đăng một thông báo mới vào lớp học phần và gửi thông báo realtime cho toàn bộ sinh viên trong lớp.',
    parameters: {
      type: 'OBJECT',
      properties: {
        courseQuery: {
          type: 'STRING',
          description: 'Tên hoặc mã lớp học phần.',
        },
        title: {
          type: 'STRING',
          description: 'Tiêu đề thông báo.',
        },
        content: {
          type: 'STRING',
          description: 'Nội dung chi tiết thông báo.',
        },
      },
      required: ['courseQuery', 'title', 'content'],
    },
  },
  {
    name: 'create_course_quiz',
    description:
      'Dùng AI tạo mới một bài kiểm tra trắc nghiệm (Quiz) hoàn chỉnh gồm câu hỏi & đáp án đúng dựa trên tài liệu/giáo trình của lớp học phần và lưu trực tiếp vào lớp để sinh viên vào làm bài. Chỉ dành cho Giảng viên phụ trách lớp hoặc Admin; yêu cầu xác nhận trước khi lưu.',
    parameters: {
      type: 'OBJECT',
      properties: {
        courseQuery: {
          type: 'STRING',
          description:
            'Tên hoặc mã lớp học phần cần tạo Quiz (VD: "INT3306", "Web", "CSDL"; có thể để trống nếu đang mở sẵn lớp học phần).',
        },
        topic: {
          type: 'STRING',
          description:
            'Chủ đề trọng tâm muốn ra đề (VD: "Bảo mật CSRF và Session Cookie"; để trống để AI tự tổng hợp từ tài liệu môn học).',
        },
        questionCount: {
          type: 'NUMBER',
          description: 'Số lượng câu hỏi trắc nghiệm cần sinh (1 đến 15, mặc định 5).',
        },
        difficulty: {
          type: 'STRING',
          description: 'Mức độ khó của đề thi (EASY: Cơ bản, MEDIUM: Trung bình, HARD: Nâng cao).',
          enum: ['EASY', 'MEDIUM', 'HARD'],
        },
        durationMinutes: {
          type: 'NUMBER',
          description: 'Thời lượng làm bài tính bằng phút (mặc định 15).',
        },
        title: {
          type: 'STRING',
          description: 'Tên bài Quiz tùy chọn (nếu không nhập AI sẽ tự đặt tiêu đề phù hợp).',
        },
      },
    },
  },
  {
    name: 'reset_student_quiz_attempts',
    description:
      'Reset lượt làm bài Quiz của một sinh viên (theo email hoặc MSSV) hoặc cả lớp trong một lớp học phần. Thao tác này yêu cầu xác nhận trước khi xóa lượt cũ.',
    parameters: {
      type: 'OBJECT',
      properties: {
        courseQuery: {
          type: 'STRING',
          description: 'Tên hoặc mã lớp học phần có bài Quiz.',
        },
        studentIdentifier: {
          type: 'STRING',
          description:
            'Email, MSSV hoặc tên sinh viên cần reset (để trống hoặc truyền "ALL" nếu muốn reset cả lớp).',
        },
      },
      required: ['courseQuery'],
    },
  },
];

export function getToolsForRole(role: UserRole): GeminiFunctionDeclaration[] {
  if (role === 'STUDENT') {
    return [...COMMON_NAV_TOOLS, ...STUDENT_TOOLS];
  }
  return [...COMMON_NAV_TOOLS, ...STAFF_TOOLS];
}
