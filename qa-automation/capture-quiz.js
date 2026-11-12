import puppeteer from 'puppeteer-core';
import path from 'path';

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE_URL = 'http://localhost:5173';
const SCREENSHOT_DIR = path.resolve('screenshots');

async function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function capture() {
  const browser = await puppeteer.launch({
    executablePath: EDGE_PATH,
    headless: true,
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(BASE_URL);
  await delay(1000);

  // Login
  await page.evaluate(() => {
    Array.from(document.querySelectorAll('button'))
      .find((b) => b.textContent?.includes('Đăng nhập'))
      ?.click();
  });
  await delay(1000);
  await page.type('#email', 'instructor1@example.test');
  await page.type('#password', 'LearnFlow-Demo-Local-2026');
  await page.click('form.auth-card button.primary-button');
  await delay(1500);

  // Khóa học của tôi
  await page.evaluate(() => {
    Array.from(document.querySelectorAll('button'))
      .find((b) => b.textContent?.includes('Khóa học của tôi'))
      ?.click();
  });
  await delay(1500);

  // Mở khóa học có Quiz
  await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.course-card'));
    const target = cards.find((c) => c.textContent?.includes('Quiz'));
    if (target) {
      target.querySelector('button')?.click();
    } else {
      document.querySelector('.course-card button')?.click();
    }
  });
  await delay(1500);

  // Click Soạn Quiz
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Soạn Quiz:'),
    );
    btn?.click();
  });
  await delay(1500);

  const shot1 = path.join(SCREENSHOT_DIR, 'i4_01_quiz_editor.png');
  await page.screenshot({ path: shot1, fullPage: true });
  console.log('Saved screenshot:', shot1);

  await browser.close();
}

capture().catch(console.error);
