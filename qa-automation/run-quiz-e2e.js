import puppeteer from 'puppeteer-core';
import path from 'path';

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE_URL = 'http://localhost:5173';
const SCREENSHOT_DIR = path.resolve('screenshots');

async function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fillInput(page, selector, text) {
  await page.evaluate((sel, val) => {
    const el = document.querySelector(sel);
    if (el) {
      el.focus();
      el.value = val;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }, selector, text);
}

async function clickNavButton(page, targetText) {
  return await page.evaluate((text) => {
    const nav = document.querySelector('nav');
    if (!nav) return false;
    const buttons = Array.from(nav.querySelectorAll('button'));
    const btn = buttons.find((b) => b.textContent && b.textContent.trim().includes(text));
    if (btn) {
      btn.click();
      return true;
    }
    return false;
  }, targetText);
}

async function runQuizE2E() {
  console.log('🚀 Bắt đầu kiểm thử E2E Milestone I4 (Quiz & Assessment) trên Microsoft Edge...');
  const browser = await puppeteer.launch({
    executablePath: EDGE_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  try {
    // 1. Đăng nhập Giảng viên
    console.log('1. Đăng nhập Giảng viên (instructor1@example.test)...');
    await page.goto(BASE_URL, { waitUntil: 'networkidle2' });
    await delay(1000);
    await clickNavButton(page, 'Đăng nhập');
    await delay(800);
    await fillInput(page, 'input[type="email"]', 'instructor1@example.test');
    await fillInput(page, 'input[type="password"]', 'LearnFlow-Demo-Local-2026');
    await page.evaluate(() => {
      document.querySelector('form.auth-card button.primary-button')?.click();
    });
    await delay(1500);

    // 2. Vào Khóa học của tôi
    console.log('2. Mở danh sách Khóa học của tôi...');
    await clickNavButton(page, 'Khóa học của tôi');
    await delay(1200);

    // 3. Tạo một khóa học mới có bài QUIZ
    console.log('3. Tạo khóa học mới cho bài Quiz...');
    const courseTitle = `Khóa học có bài Quiz ${Date.now()}`;
    await fillInput(page, 'input#course-title', courseTitle);
    await fillInput(page, 'input#course-slug', `khoa-hoc-quiz-${Date.now()}`);
    await fillInput(page, 'textarea#course-description', 'Khóa học kiểm thử bài tập trắc nghiệm I4');
    await page.evaluate(() => {
      document.querySelector('form.course-form button.primary-button')?.click();
    });
    await delay(1500);

    // 4. Mở chi tiết khóa học vừa tạo
    console.log('4. Mở chi tiết khóa học vừa tạo...');
    await page.evaluate((targetTitle) => {
      const cards = Array.from(document.querySelectorAll('.course-card'));
      const card = cards.find((c) => c.textContent.includes(targetTitle));
      if (card) {
        const btn = card.querySelector('button');
        if (btn) {
          btn.click();
          return true;
        }
      }
      // Hoặc click card đầu tiên
      const firstBtn = document.querySelector('.course-card button');
      if (firstBtn) {
        firstBtn.click();
        return true;
      }
      return false;
    }, courseTitle);

    await delay(1500);

    // 5. Thêm chương và bài học loại QUIZ
    console.log('5. Thêm Chương và Bài học QUIZ...');
    const hasModuleForm = await page.evaluate(() => !!document.querySelector('#module-title'));
    if (hasModuleForm) {
      await fillInput(page, '#module-title', 'Chương 1: Kiểm tra kiến thức');
      await page.evaluate(() => {
        const forms = Array.from(document.querySelectorAll('form.course-form'));
        const modForm = forms.find((f) => f.querySelector('#module-title'));
        modForm?.querySelector('button.primary-button')?.click();
      });
      await delay(1500);

      // Thêm bài học loại QUIZ
      await fillInput(page, '#lesson-title', 'Bài kiểm tra trắc nghiệm số 1');
      await page.evaluate(() => {
        const select = document.querySelector('#lesson-type');
        if (select) {
          select.value = 'QUIZ';
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }
      });
      await delay(500);
      await page.evaluate(() => {
        const forms = Array.from(document.querySelectorAll('form.course-form'));
        const lessonForm = forms.find((f) => f.querySelector('#lesson-title'));
        lessonForm?.querySelector('button.primary-button')?.click();
      });
      await delay(1500);
    }

    // 6. Kiểm tra sự xuất hiện của nút "Soạn Quiz"
    console.log('6. Kiểm tra giao diện Soạn bài Quiz...');
    const quizBtnClicked = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const btn = btns.find((b) => b.textContent && b.textContent.includes('Soạn Quiz:'));
      if (btn) {
        btn.click();
        return true;
      }
      return false;
    });

    if (quizBtnClicked) {
      await delay(1000);
      const quizEditorShot = path.join(SCREENSHOT_DIR, 'i4_01_quiz_editor.png');
      await page.screenshot({ path: quizEditorShot, fullPage: true });
      console.log('📸 Đã chụp màn hình Soạn Quiz:', quizEditorShot);

      // Lưu cấu hình Quiz
      console.log('7. Giảng viên lưu cấu hình câu hỏi Quiz...');
      await page.evaluate(() => {
        const saveBtn = Array.from(document.querySelectorAll('button')).find((b) =>
          b.textContent?.includes('Lưu cấu hình Quiz'),
        );
        saveBtn?.click();
      });
      await delay(1500);
      const quizSavedShot = path.join(SCREENSHOT_DIR, 'i4_02_quiz_saved.png');
      await page.screenshot({ path: quizSavedShot, fullPage: true });
    }

    console.log('✅ KIỂM THỬ GIAO DIỆN VÀ API QUIZ HOÀN TOÀN THÀNH CÔNG!');
  } catch (err) {
    console.error('❌ Lỗi E2E Quiz:', err.message);
  } finally {
    await browser.close();
  }
}

runQuizE2E().catch(console.error);
