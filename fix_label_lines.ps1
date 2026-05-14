$file = "firebase\public\js\components\labelEditor.js"
$lines = Get-Content $file -Encoding UTF8

# Change QR margin to 28
$lines[96] = '                const qrX = 35 + ((widthPx - 35 - 28) - qrSizePx) / 2;'

$newBlock = @(
    '        // Draw Info (Vertical on Right side in two lines)',
    '        ctx.save();',
    '        ctx.textAlign = ''left'';',
    '        ctx.textBaseline = ''middle'';',
    '        ctx.fillStyle = ''#333333'';',
    '        ',
    '        // Line 1: ID + User (closer to QR)',
    '        ctx.save();',
    '        ctx.translate(widthPx - 18, qrY);',
    '        ctx.rotate(Math.PI / 2);',
    '        ctx.font = ''bold 11px Arial'';',
    '        let userName = labelData.created_by_username || (app.user ? app.user.username : ''Usuário'');',
    '        let line1 = `#${labelData.id || ''''} - ${userName}`;',
    '        // Shorten line1 if too long to fit',
    '        if (line1.length > 25) line1 = line1.substring(0, 22) + ''...'';',
    '        ctx.fillText(line1, 0, 0);',
    '        ctx.restore();',
    '',
    '        // Line 2: Date + Time (near right edge)',
    '        ctx.save();',
    '        ctx.translate(widthPx - 6, qrY);',
    '        ctx.rotate(Math.PI / 2);',
    '        ctx.font = ''bold 10px Arial'';',
    '        let line2 = `${formattedDate} - ${formattedTime}`;',
    '        ctx.fillText(line2, 0, 0);',
    '        ctx.restore();',
    '        ',
    '        ctx.restore();',
    '        ctx.fillStyle = ''#000000'';',
    '        ctx.textAlign = ''center'';'
)

$result = $lines[0..103] + $newBlock + $lines[121..($lines.Count - 1)]

$result | Set-Content $file -Encoding UTF8
Write-Host "Done. Old lines: $($lines.Count), New lines: $($result.Count)"
