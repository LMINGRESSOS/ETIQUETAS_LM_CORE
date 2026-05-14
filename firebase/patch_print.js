const fs = require('fs');

let c = fs.readFileSync('public/js/components/labelEditor.js', 'utf8');

const oldStyle = `<style>
                        body { display: flex; flex-direction: column; justify-content: flex-start; align-items: center; margin: 0; background-color: #f0f0f0; }
                        img { border: 1px solid #ccc; max-width: 100%; box-shadow: 0 4px 6px rgba(0,0,0,0.1); margin-bottom: 10px; width: 57mm; height: 50mm; }
                        @media print { 
                            body { display: block; background: none; margin: 0; padding: 0; } 
                            img { border: none; box-shadow: none; margin: 0; padding: 0; max-width: none; display: block; width: 57mm; height: 50mm; }
                        }
                    </style>`;

const newStyle = `<style>
                        @page { margin: 0; size: 57mm 50mm; }
                        body { display: flex; flex-direction: column; justify-content: flex-start; align-items: center; margin: 0; padding: 0; background-color: #f0f0f0; }
                        img { border: 1px solid #ccc; box-shadow: 0 4px 6px rgba(0,0,0,0.1); margin: 0 0 10px 0; width: 57mm; height: 50mm; object-fit: contain; }
                        @media print { 
                            body { display: block; background: none; margin: 0; padding: 0; } 
                            img { border: none; box-shadow: none; margin: 0; padding: 0; width: 57mm; height: 50mm; display: block; page-break-after: always; page-break-inside: avoid; break-after: page; break-inside: avoid; }
                        }
                    </style>`;

if (c.includes(oldStyle)) {
    c = c.replace(oldStyle, newStyle);
    
    // Ensure we don't apply inline 'page-break-after: always;' on the LAST element if we are using strict @page CSS.
    // Actually, in the HTML string:
    const oldHtml = `const imagesHtml = dataUrls.map((url, idx) => \`
            <img src="\${url}" style="\${idx < dataUrls.length - 1 ? 'page-break-after: always;' : ''}" />
        \`).join('');`;
    
    const newHtml = `const imagesHtml = dataUrls.map((url, idx) => \`
            <img src="\${url}" style="\${idx < dataUrls.length - 1 ? 'page-break-after: always; break-after: page;' : 'page-break-after: auto; break-after: auto;'}" />
        \`).join('');`;

    c = c.replace(oldHtml, newHtml);

    fs.writeFileSync('public/js/components/labelEditor.js', c);
    console.log('Successfully patched print CSS.');
} else {
    console.log('Failed to find oldStyle in labelEditor.js');
}
