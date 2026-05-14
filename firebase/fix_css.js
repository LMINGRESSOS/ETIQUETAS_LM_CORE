const fs = require('fs');
let css = fs.readFileSync('public/styles/main.css', 'utf8');

const target = '.nav-item.active {\\r?\\n\\s*background: transparent;\\r?\\n\\s*color: white;\\r?\\n\\s*font-weight: 600;\\r?\\n}';
const regex = new RegExp(target, 'g');

const replacement = `.nav-item.active {
  background: rgba(99, 102, 241, 0.15);
  color: var(--primary-light);
  font-weight: 600;
  border-left: 4px solid var(--primary);
  border-radius: 0 8px 8px 0;
}`;

css = css.replace(regex, replacement);
fs.writeFileSync('public/styles/main.css', css);
console.log('Replaced active css successfully');
