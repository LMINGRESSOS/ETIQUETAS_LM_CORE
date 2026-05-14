$file = "firebase\public\js\components\labelEditor.js"
$lines = Get-Content $file -Encoding UTF8

# Change QR margin to 38 to fit larger text
$lines[96] = '                const qrX = 35 + ((widthPx - 35 - 38) - qrSizePx) / 2;'

$newBlock = @(
    '        // Draw Info (Vertical on Right side in two lines)',
    '        ctx.save();',
    '        ctx.textAlign = ''left'';',
    '        ctx.textBaseline = ''middle'';',
    '        ctx.fillStyle = ''#333333'';',
    '        ',
    '        // Line 1: ID + User ID (closer to QR)',
    '        ctx.save();',
    '        ctx.translate(widthPx - 24, qrY);',
    '        ctx.rotate(Math.PI / 2);',
    '        ctx.font = ''bold 20px Arial'';',
    '        let userId = labelData.created_by || (app.user ? app.user.id : ''?'');',
    '        let line1 = `#${labelData.id || ''''}+U#${userId}`;',
    '        ctx.fillText(line1, 0, 0);',
    '        ctx.restore();',
    '',
    '        // Line 2: Date + Time + Seconds (near right edge)',
    '        ctx.save();',
    '        ctx.translate(widthPx - 8, qrY);',
    '        ctx.rotate(Math.PI / 2);',
    '        ctx.font = ''bold 15px Arial'';',
    '        const secs = String(timeObj.getSeconds()).padStart(2, ''0'');',
    '        let line2 = `${day}${month}${year}${hours}${minutes}${secs}`;',
    '        ctx.fillText(line2, 0, 0);',
    '        ctx.restore();',
    '        ',
    '        ctx.restore();',
    '        ctx.fillStyle = ''#000000'';',
    '        ctx.textAlign = ''center'';'
)

# Replacing lines 104 to 134 inclusive (31 lines)
$result = $lines[0..103] + $newBlock + $lines[135..($lines.Count - 1)]

$result | Set-Content $file -Encoding UTF8
Write-Host "Done. Old lines: $($lines.Count), New lines: $($result.Count)"
