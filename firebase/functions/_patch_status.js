const fs = require('fs');
const path = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/functions/routes/labels.routes.js';
let content = fs.readFileSync(path, 'utf8');

// Patch 1: Add status to body
content = content.replace(
    'const { note_type, room_time, time_matches, barcode_data } = req.body;',
    'const { note_type, room_time, time_matches, barcode_data, status } = req.body;'
);

// Patch 2: Add status to UPDATE query
content = content.replace(
    `           barcode_data = COALESCE(?, barcode_data),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?\`,
            [note_type, room_time, time_matches, barcode_data, labelId]`,
    `           barcode_data = COALESCE(?, barcode_data),
           status = COALESCE(?, status),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?\`,
            [note_type, room_time, time_matches, barcode_data, status, labelId]`
);

// Patch 3: Log status change
content = content.replace(
    'if (time_matches !== undefined && time_matches !== originalLabel.time_matches) changes.time_matches = { from: originalLabel.time_matches, to: time_matches };',
    'if (time_matches !== undefined && time_matches !== originalLabel.time_matches) changes.time_matches = { from: originalLabel.time_matches, to: time_matches };\n        if (status && status !== originalLabel.status) changes.status = { from: originalLabel.status, to: status };'
);

fs.writeFileSync(path, content);
console.log('labels.routes.js patched successfully for status.');
