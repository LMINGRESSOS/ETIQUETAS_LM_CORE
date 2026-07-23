const puppeteer = require('puppeteer');
(async () => {
    const browser = await puppeteer.launch({ headless: 'new' });
    const page = await browser.newPage();
    page.on('console', msg => console.log('PAGE LOG:', msg.text()));
    page.on('pageerror', err => console.log('PAGE ERROR:', err.message));
    try {
        await page.goto('http://localhost:8080');
        await new Promise(r => setTimeout(r, 2000));
        console.log('DOM Content Loaded');
        // Let's call app.switchTab('dashboard')
        await page.evaluate(() => {
            if (typeof app !== 'undefined') {
                app.token = 'dummy_token'; // fake auth
                app.switchTab('dashboard');
            }
        });
        await new Promise(r => setTimeout(r, 2000));
    } catch (e) {
        console.log('CATCH:', e);
    }
    await browser.close();
})();