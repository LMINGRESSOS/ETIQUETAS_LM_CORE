const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox']
  });
  const page = await browser.newPage();
  
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  page.on('pageerror', error => {
      console.log('PAGE ERROR:', error.message);
  });
  page.on('requestfailed', request => {
      console.log('REQUEST FAILED:', request.url(), request.failure()?.errorText);
  });

  // Expose function to catch unhandled rejections
  await page.exposeFunction('logUnhandledRejection', (reason) => {
      console.log('UNHANDLED REJECTION:', reason);
  });

  await page.evaluateOnNewDocument(() => {
      window.addEventListener('unhandledrejection', event => {
          window.logUnhandledRejection(event.reason ? event.reason.stack || event.reason.message || event.reason : 'Unknown reason');
      });
  });

  await page.goto('https://etiqueta-lm-core.web.app', { waitUntil: 'networkidle2' });
  
  await page.type('#username', 'admin');
  await page.type('#password', 'admin123');
  await page.click('button[type="submit"]');
  
  await page.waitForSelector('#dashboardView', { visible: true });
  await new Promise(r => setTimeout(r, 2000));
  
  console.log('Switching to montagem...');
  await page.evaluate(() => {
      app.switchTab('montagem');
  });
  await new Promise(r => setTimeout(r, 4000));
  
  const montagemHtml = await page.evaluate(() => {
      return document.getElementById('montagemHistoryTableBody').innerHTML;
  });
  console.log('MONTAGEM TABLE HTML:', montagemHtml);

  await browser.close();
})();
