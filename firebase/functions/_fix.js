const fs = require('fs');
const path = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/functions/routes/labels.routes.js';
let content = fs.readFileSync(path, 'utf8');

const regex = /const consumedLabels = await db\.all\([\s\S]*?const createdLabels = await Promise\.all\(promises\);/;

const replacement = `const consumedLabels = await db.all(
            \`SELECT id FROM labels WHERE status = 'consumida' AND note_type = ? LIMIT \${qty}\`,
            [note_type]
        );
        const consumedIds = consumedLabels.map(l => l.id);
        const recycleCount = consumedIds.length;
        const newInsertCount = qty - recycleCount;
        
        const createdLabels = [];

        // 1. Reciclar etiquetas consumidas — SEQUENCIAL para evitar race condition
        for (let i = 0; i < recycleCount; i++) {
            let labelId = consumedIds[i];
            const seconds = pad(new Date().getSeconds());
            const timestamp = \`\${day}\${month}\${year}\${hours}\${minutes}\${seconds}\`;

            // Re-verificar que a etiqueta ainda esta consumida (protecao contra race condition)
            const check = await db.get('SELECT id, status FROM labels WHERE id = ? AND status = ?', [labelId, 'consumida']);
            if (!check) {
                // Ja foi reciclada por outra requisicao simultanea — pular e criar nova no lugar
                const sec2 = pad(new Date().getSeconds());
                const ts2 = \`\${day}\${month}\${year}\${hours}\${minutes}\${sec2}\`;
                const tempCode = \`TEMP-\${Date.now()}-\${Math.random()}\`;
                const result = await db.run(
                    \`INSERT INTO labels (created_by, note_type, generation_datetime, room_time, time_matches, barcode_data, code, print_count, event_name, source)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)\`,
                    [req.user.id, note_type, generation_datetime, room_time || null, time_matches, barcode_data || null, tempCode, 1, event_name || null, labelSource]
                );
                const newId = result.id || result.lastID;
                const newCode = \`\${newId}U\${userId}\${ts2}\`;
                await db.run('UPDATE labels SET code = ? WHERE id = ?', [newCode, newId]);
                await db.run(
                    'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                    [req.user.id, 'create', 'label', newId, JSON.stringify({ note_type, generation_datetime, time_matches, event_name: event_name || null, fallback_from_race: true })]
                );
                let createdLabel = await db.get(
                    \`SELECT l.*, u.username as created_by_username FROM labels l JOIN users u ON l.created_by = u.id WHERE l.id = ?\`,
                    [newId]
                );
                if (!createdLabel) createdLabel = { id: newId, created_by: req.user.id, created_by_username: req.user.username, note_type, generation_datetime, room_time: room_time || null, time_matches, code: newCode, print_count: 1, event_name: event_name || null, deleted_at: null, status: 'aguardando' };
                createdLabels.push(createdLabel);
                continue;
            }

            const finalCode = \`\${labelId}U\${userId}\${timestamp}\`;

            await db.run(
                \`UPDATE labels SET 
                    status = 'aguardando', 
                    generation_datetime = ?, 
                    room_time = ?, 
                    time_matches = ?, 
                    barcode_data = ?, 
                    code = ?, 
                    print_count = 1, 
                    event_name = ?, 
                    source = ?,
                    created_by = ?
                 WHERE id = ?\`,
                [generation_datetime, room_time || null, time_matches, barcode_data || null, finalCode, event_name || null, labelSource, req.user.id, labelId]
            );

            // Registrar log
            await db.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                [req.user.id, 'recreate', 'label', labelId, JSON.stringify({ reason: 'Reciclagem automatica de etiqueta consumida', note_type })]
            );

            let createdLabel = await db.get(
                \`SELECT l.*, u.username as created_by_username
                 FROM labels l
                 JOIN users u ON l.created_by = u.id
                 WHERE l.id = ?\`,
                [labelId]
            );

            if (!createdLabel) {
                createdLabel = {
                    id: labelId,
                    created_by: req.user.id,
                    created_by_username: req.user.username,
                    note_type,
                    generation_datetime,
                    room_time: room_time || null,
                    time_matches,
                    barcode_data: barcode_data || null,
                    code: finalCode,
                    print_count: 1,
                    event_name: event_name || null,
                    deleted_at: null,
                    status: 'aguardando'
                };
            }

            createdLabels.push(createdLabel);
        }

        // 2. Inserir novas etiquetas se a cota ainda nao foi atingida
        for (let i = 0; i < newInsertCount; i++) {
            const seconds = pad(new Date().getSeconds());
            const timestamp = \`\${day}\${month}\${year}\${hours}\${minutes}\${seconds}\`;
            const tempCode = \`TEMP-\${Date.now()}-\${Math.random()}\`;

            const result = await db.run(
                \`INSERT INTO labels (created_by, note_type, generation_datetime, room_time, time_matches, barcode_data, code, print_count, event_name, source)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)\`,
                [req.user.id, note_type, generation_datetime, room_time || null, time_matches, barcode_data || null, tempCode, 1, event_name || null, labelSource]
            );

            const labelId = result.id || result.lastID;
            const finalCode = \`\${labelId}U\${userId}\${timestamp}\`;

            await db.run('UPDATE labels SET code = ? WHERE id = ?', [finalCode, labelId]);

            // Registrar log
            await db.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                [req.user.id, 'create', 'label', labelId, JSON.stringify({ note_type, generation_datetime, time_matches, event_name: event_name || null, mass_creation: qty > 1 })]
            );

            let createdLabel = await db.get(
                \`SELECT l.*, u.username as created_by_username
                 FROM labels l
                 JOIN users u ON l.created_by = u.id
                 WHERE l.id = ?\`,
                [labelId]
            );

            if (!createdLabel) {
                createdLabel = {
                    id: labelId,
                    created_by: req.user.id,
                    created_by_username: req.user.username,
                    note_type,
                    generation_datetime,
                    room_time: room_time || null,
                    time_matches,
                    barcode_data: barcode_data || null,
                    code: finalCode,
                    print_count: 1,
                    event_name: event_name || null,
                    deleted_at: null,
                    status: 'aguardando'
                };
            }

            createdLabels.push(createdLabel);
        }`;

if (regex.test(content)) {
    fs.writeFileSync(path, content.replace(regex, replacement));
    console.log('SUCCESS: Content replaced');
} else {
    console.log('ERROR: Regex pattern not found in file');
}
