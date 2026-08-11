const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox']
  });
  const page = await browser.newPage();
  
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  page.on('response', response => {
      const url = response.url();
      if (url.includes('/api/')) {
          console.log('API RESPONSE:', response.status(), url);
      }
  });

  await page.goto('https://etiqueta-lm-core.web.app', { waitUntil: 'networkidle2' });
  
  // Login
  await page.type('#username', 'admin');
  await page.type('#password', 'admin123');
  await page.click('button[type="submit"]');
  
  await page.waitForSelector('#dashboardView', { visible: true });
  await new Promise(r => setTimeout(r, 2000));
  
  console.log('Switching to montagem...');
  await page.evaluate(() => {
      app.switchTab('montagem');
  });
  await new Promise(r => setTimeout(r, 3000));
  
  await browser.close();
})();
