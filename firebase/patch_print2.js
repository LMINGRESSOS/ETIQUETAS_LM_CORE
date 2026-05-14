const fs = require('fs');
let c = fs.readFileSync('public/js/components/labelEditor.js', 'utf8');

const styleRegex = /<style>[\s\S]*?<\/style>/;
const newStyle = `<style>
                        @page { margin: 0; size: 57mm 50mm; }
                        body { display: flex; flex-direction: column; justify-content: flex-start; align-items: center; margin: 0; padding: 0; background-color: #f0f0f0; }
                        img { border: 1px solid #ccc; box-shadow: 0 4px 6px rgba(0,0,0,0.1); margin: 0 0 10px 0; width: 57mm; height: 50mm; object-fit: contain; }
                        @media print { 
                            body { display: block; background: none; margin: 0; padding: 0; } 
                            img { border: none; box-shadow: none; margin: 0; padding: 0; width: 57mm; height: 50mm; display: block; page-break-after: always; page-break-inside: avoid; break-after: page; break-inside: avoid; }
                        }
                    </style>`;

c = c.replace(styleRegex, newStyle);

const oldHtml = `const imagesHtml = dataUrls.map((url, idx) => \`
            <img src="\${url}" style="\${idx < dataUrls.length - 1 ? 'page-break-after: always;' : ''}" />
        \`).join('');`;

const newHtml = `const imagesHtml = dataUrls.map((url, idx) => \`
            <img src="\${url}" style="\${idx < dataUrls.length - 1 ? 'page-break-after: always; break-after: page;' : 'page-break-after: auto; break-after: auto;'}" />
        \`).join('');`;

if (c.includes('page-break-after: always;\' : \'\'}')) {
    c = c.replace(oldHtml, newHtml);
}

fs.writeFileSync('public/js/components/labelEditor.js', c);
console.log('Successfully patched print CSS.');
