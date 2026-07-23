const fs = require('fs');
const content = fs.readFileSync('public/index.html', 'utf8');
const search = '<button class="nav-item hidden" data-view="users"';
console.log('Contains users:', content.includes(search));
console.log('Index of users:', content.indexOf(search));

// Also let's check what IS in the nav menu right now!
const navMatch = content.match(/<nav class="sidebar-nav">([\s\S]*?)<\/nav>/);
if (navMatch) console.log(navMatch[1].substring(0, 500));
