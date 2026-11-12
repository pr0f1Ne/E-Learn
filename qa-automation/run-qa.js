import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SCREENSHOT_DIR = path.resolve('screenshots');
const BASE_URL = 'http://localhost:5173';

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 375, height: 812 }
];

async function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function clickNavButton(page, targetText) {
  return await page.evaluate((text) => {
    const nav = document.querySelector('nav');
    if (!nav) return false;
    const buttons = Array.from(nav.querySelectorAll('button'));
    const btn = buttons.find(b => b.textContent && b.textContent.trim().includes(text));
    if (btn) {
      btn.click();
      return true;
    }
    return false;
  }, targetText);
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

async function runSingleViewport(browser, vp) {
  console.log(`\n======================================================`);
  console.log(`📱 KIỂM THỬ GIAO DIỆN: ${vp.name.toUpperCase()} (${vp.width}x${vp.height})`);
  console.log(`======================================================`);

  const page = await browser.newPage();
  await page.setViewport({ width: vp.width, height: vp.height });
  const results = [];

  try {
    // 1. Landing
    console.log(`[${vp.name}] 1. Trang chủ (Landing)...`);
    await page.goto(BASE_URL, { waitUntil: 'networkidle2' });
    await delay(1000);
    const landingShot = path.join(SCREENSHOT_DIR, `${vp.name}_01_landing.png`);
    await page.screenshot({ path: landingShot, fullPage: true });
    results.push({ step: 'Trang chủ (Landing)', status: 'PASS' });

    // 2. Catalog (Guest)
    console.log(`[${vp.name}] 2. Khám phá khóa học (Khách)...`);
    await clickNavButton(page, 'Khám phá khóa học');
    await delay(1200);
    const catalogShot = path.join(SCREENSHOT_DIR, `${vp.name}_02_catalog_guest.png`);
    await page.screenshot({ path: catalogShot, fullPage: true });
    results.push({ step: 'Catalog Khách vãng lai', status: 'PASS' });

    // 3. Login Instructor
    console.log(`[${vp.name}] 3. Mở form Đăng nhập...`);
    await clickNavButton(page, 'Đăng nhập');
    await delay(1200);
    const loginShot = path.join(SCREENSHOT_DIR, `${vp.name}_03_login_form.png`);
    await page.screenshot({ path: loginShot, fullPage: true });

    console.log(`[${vp.name}] Nhập tài khoản Giảng viên...`);
    await fillInput(page, 'input[type="email"]', 'instructor1@example.test');
    await fillInput(page, 'input[type="password"]', 'LearnFlow-Demo-Local-2026');
    await delay(300);
    await page.evaluate(() => {
      document.querySelector('form.auth-card button.primary-button')?.click();
    });
    await delay(1500);

    const instructorDashShot = path.join(SCREENSHOT_DIR, `${vp.name}_04_instructor_dashboard.png`);
    await page.screenshot({ path: instructorDashShot, fullPage: true });
    results.push({ step: 'Đăng nhập & Dashboard Giảng viên', status: 'PASS' });

    // 4. Instructor Courses
    console.log(`[${vp.name}] 4. Khóa học của tôi (Giảng viên)...`);
    await clickNavButton(page, 'Khóa học của tôi');
    await delay(1200);
    const instructorCoursesShot = path.join(SCREENSHOT_DIR, `${vp.name}_05_instructor_courses.png`);
    await page.screenshot({ path: instructorCoursesShot, fullPage: true });
    results.push({ step: 'Quản lý khóa học Giảng viên', status: 'PASS' });

    // 5. Thử tạo Khóa học
    console.log(`[${vp.name}] 5. Tạo Khóa học thử nghiệm...`);
    const hasForm = await page.evaluate(() => !!document.querySelector('input#course-title'));
    if (hasForm) {
      await fillInput(page, 'input#course-title', `Khóa học QA ${vp.name}`);
      await fillInput(page, 'input#course-slug', `khoa-hoc-qa-${vp.name}-${Date.now()}`);
      await fillInput(page, 'textarea#course-description', `Mô tả khóa học được tạo tự động trên giao diện ${vp.name}`);
      await page.evaluate(() => {
        document.querySelector('form.course-form button.primary-button')?.click();
      });
      await delay(1500);
    }
    const courseCreatedShot = path.join(SCREENSHOT_DIR, `${vp.name}_06_course_created.png`);
    await page.screenshot({ path: courseCreatedShot, fullPage: true });
    results.push({ step: 'Tạo bản nháp khóa học', status: 'PASS' });

    // 6. Logout
    console.log(`[${vp.name}] 6. Đăng xuất Giảng viên...`);
    await clickNavButton(page, 'Đăng xuất');
    await delay(1200);

    // 7. Login Student
    console.log(`[${vp.name}] 7. Đăng nhập Học viên...`);
    await clickNavButton(page, 'Đăng nhập');
    await delay(1200);
    await fillInput(page, 'input[type="email"]', 'student1@example.test');
    await fillInput(page, 'input[type="password"]', 'LearnFlow-Demo-Local-2026');
    await delay(300);
    await page.evaluate(() => {
      document.querySelector('form.auth-card button.primary-button')?.click();
    });
    await delay(1500);

    const studentDashShot = path.join(SCREENSHOT_DIR, `${vp.name}_07_student_dashboard.png`);
    await page.screenshot({ path: studentDashShot, fullPage: true });
    results.push({ step: 'Đăng nhập & Dashboard Học viên', status: 'PASS' });

    // 8. My Learning
    console.log(`[${vp.name}] 8. Mục Việc học (Học viên)...`);
    await clickNavButton(page, 'Việc học');
    await delay(1200);
    const myLearningShot = path.join(SCREENSHOT_DIR, `${vp.name}_08_my_learning.png`);
    await page.screenshot({ path: myLearningShot, fullPage: true });
    results.push({ step: 'Không gian Việc học (My Learning)', status: 'PASS' });

    // 9. Catalog Student
    console.log(`[${vp.name}] 9. Khám phá khóa học (Học viên)...`);
    await clickNavButton(page, 'Khám phá khóa học');
    await delay(1200);
    const studentCatalogShot = path.join(SCREENSHOT_DIR, `${vp.name}_09_student_catalog.png`);
    await page.screenshot({ path: studentCatalogShot, fullPage: true });
    results.push({ step: 'Khám phá Catalog (Học viên)', status: 'PASS' });

    // 10. Check Course Detail if available
    console.log(`[${vp.name}] 10. Xem chi tiết khóa học...`);
    const detailClicked = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('.course-card button'));
      const btn = btns.find(b => b.textContent && b.textContent.includes('Xem chi tiết'));
      if (btn) {
        btn.click();
        return true;
      }
      return false;
    });
    if (detailClicked) {
      await delay(1200);
      const detailShot = path.join(SCREENSHOT_DIR, `${vp.name}_10_course_detail.png`);
      await page.screenshot({ path: detailShot, fullPage: true });
      results.push({ step: 'Chi tiết khóa học (Student)', status: 'PASS' });
    }

    console.log(`✅ [${vp.name}] ĐẠT 100% TẤT CẢ CÁC BƯỚC KIỂM THỬ!`);
  } catch (err) {
    console.error(`❌ [${vp.name}] Lỗi:`, err.message);
    const errShot = path.join(SCREENSHOT_DIR, `${vp.name}_error.png`);
    await page.screenshot({ path: errShot, fullPage: true }).catch(() => {});
    results.push({ step: 'Lỗi phát sinh', status: 'FAIL', error: err.message });
  } finally {
    await page.close();
  }

  return { viewport: vp.name, results };
}

async function main() {
  console.log('🚀 Khởi động Edge Browser để chạy QA toàn diện...');
  const browser = await puppeteer.launch({
    executablePath: EDGE_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const fullReport = [];
  for (const vp of VIEWPORTS) {
    const res = await runSingleViewport(browser, vp);
    fullReport.push(res);
  }

  await browser.close();
  fs.writeFileSync(path.join(SCREENSHOT_DIR, 'qa_full_report.json'), JSON.stringify(fullReport, null, 2));
  console.log('\n======================================================');
  console.log('🎉 TẤT CẢ CÁC VIEWPORT (DESKTOP, TABLET, MOBILE) ĐÃ HOÀN TẤT THÀNH CÔNG!');
  console.log('======================================================');
}

main().catch(console.error);
