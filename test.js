const puppeteer = require('puppeteer');
(async () => {
    const browser = await puppeteer.launch();
    const page = await browser.newPage();
    
    page.on('console', msg => console.log('PAGE LOG:', msg.text()));

    // Go to login page
    await page.goto('http://localhost:3000/login.html');
    
    // Fill credentials
    await page.type('#email', 'admin@shopmind.ai');
    await page.type('#password', 'admin123');
    await page.click('.auth-btn');

    // Wait for redirect to admin.html
    await page.waitForNavigation();
    
    await page.waitForTimeout(1000); // Wait a bit to ensure init() is fully done
    
    const isPanelOpen = await page.evaluate(() => {
        const p = document.getElementById('chatPanel');
        return p ? p.className : 'null';
    });
    console.log('Final class for chatPanel:', isPanelOpen);

    await browser.close();
    process.exit(0);
})();
