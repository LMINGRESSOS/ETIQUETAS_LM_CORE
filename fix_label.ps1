$file = "firebase\public\js\components\labelEditor.js"
$lines = Get-Content $file

# --- Fix 1: Move QR variables outside try block for reuse ---
# Replace lines 78-101 (index 77-100) with QR code that exposes qrY and qrSizePx outside

$qrBlock = @(
    '        // QR Code positioning (shared variables)',
    '        const qrSizePx = mmToPx(32);',
    '        const qrY = heightPx * 0.04;',
    '',
    '        // Generate QR Code',
    '        if (displayCode) {',
    '            try {',
    '                const qrDataUrl = await QRCode.toDataURL(displayCode, {',
    '                    width: qrSizePx,',
    '                    margin: 0,',
    '                    errorCorrectionLevel: ''L'',',
    '                    color: { dark: ''#000000'', light: ''#ffffff'' }',
    '                });',
    '                ',
    '                const qrImg = new Image();',
    '                qrImg.src = qrDataUrl;',
    '                await new Promise(resolve => qrImg.onload = resolve);',
    '                ',
    '                // Draw QR Code (shifted left to leave margin for vertical code)',
    '                const qrX = 35 + ((widthPx - 35 - 22) - qrSizePx) / 2;',
    '                ctx.drawImage(qrImg, qrX, qrY, qrSizePx, qrSizePx);',
    '            } catch (err) {',
    '                console.error("Error generating QR code", err);',
    '            }',
    '        }'
)

# --- Fix 2: Code vertical aligned to QR top, font 50% bigger (11 -> 17px) ---
$codeBlock = @(
    '',
    '        // Draw Code (Vertical on Right side, aligned to QR top)',
    '        if (displayCode) {',
    '            ctx.save();',
    '            ctx.translate(widthPx - 10, qrY);',
    '            ctx.rotate(Math.PI / 2);',
    '            ctx.font = ''bold 17px Arial'';',
    '            ctx.textAlign = ''left'';',
    '            ctx.textBaseline = ''middle'';',
    '            ctx.fillStyle = ''#333333'';',
    '            let shortCode = displayCode;',
    '            if (shortCode.length > 20) {',
    '                shortCode = shortCode.slice(0, 8) + ''...'' + shortCode.slice(-8);',
    '            }',
    '            ctx.fillText(shortCode, 0, 0);',
    '            ctx.restore();',
    '            ctx.fillStyle = ''#000000'';',
    '            ctx.textAlign = ''center'';',
    '        }'
)

# --- Fix 3: "Esse bloco contem" positioned 1cm below QR bottom ---
$valueBlock = @(
    '',
    '        let valueText = "";',
    '        const type = String(labelData.note_type).toLowerCase();',
    '',
    '        if (type === ''2'') {',
    '            valueText = "R$ 200,00";',
    '        } else if (type === ''5'' || type === ''10'') {',
    '            valueText = "R$ 300,00";',
    '        } else if (type === ''bloco'') {',
    '            valueText = "R$ 250,00";',
    '        } else if (type === ''moedas'') {',
    '            valueText = "R$ 50,00";',
    '        }',
    '',
    '        if (valueText) {',
    '            ctx.font = ''bold 12px Arial'';',
    '            const textX = 35 + ((widthPx - 35) / 2);',
    '            const valueY = qrY + qrSizePx + mmToPx(10); // 1cm below QR code',
    '            ctx.fillText(`Esse bloco cont\u00e9m ${valueText}`, textX, valueY);',
    '        }',
    '',
    '        dataUrls.push(canvas.toDataURL(''image/png''));'
)

# Combine: lines 0-76 (before QR block) + new QR + new code + new value + lines 141+ (after old value block)
$result = $lines[0..76] + $qrBlock + $codeBlock + $valueBlock + $lines[141..($lines.Count - 1)]

$result | Set-Content $file -Encoding UTF8
Write-Host "Done. Old lines: $($lines.Count), New lines: $($result.Count)"
