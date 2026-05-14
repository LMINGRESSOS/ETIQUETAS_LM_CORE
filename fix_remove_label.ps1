$file = "firebase\public\js\components\montagem.js"
$content = Get-Content $file -Raw -Encoding UTF8

$oldStr = @"
    removeLabel(id) {
        const index = this.scannedLabels.findIndex(l => l.id === id);
        if (index > -1) {
            const label = this.scannedLabels[index];
            const valor = dashboard.getLabelValue(label.note_type);
"@

$newStr = @"
    removeLabel(id) {
        const index = this.scannedLabels.findIndex(l => l.id === id);
        if (index > -1) {
            const label = this.scannedLabels[index];
            if (label.box && label.box <= this.boxCount) {
                alert('Esta etiqueta pertence a uma caixa já fechada. Reabra a caixa para removê-la.');
                return;
            }
            const valor = dashboard.getLabelValue(label.note_type);
"@

$newContent = $content.Replace($oldStr, $newStr)
$newContent | Set-Content $file -NoNewline -Encoding UTF8
Write-Host "Done"
