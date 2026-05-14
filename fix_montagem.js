const fs = require('fs');
let c = fs.readFileSync('firebase/public/js/components/montagem.js', 'utf8');

let origStart = `    start() {
        this.editingId = null;
        this.boxCount = 0;
        document.getElementById('montagemEventInput').value = '';
        document.getElementById('montagemEventError').classList.add('hidden');`;

let newStart = `    start() {
        this.editingId = null;
        this.editingClientId = null;
        this.editingClientName = null;
        this.editingEventParameters = null;
        this.boxCount = 0;
        document.getElementById('montagemEventInput').value = '';
        document.getElementById('montagemEventError').classList.add('hidden');`;

// strip spaces and check
let testOrigStart = origStart.replace(/\s+/g, '');
let testC = c.replace(/\s+/g, '');
if (testC.includes(testOrigStart)) {
    // manual index replacement
    let index = testC.indexOf(testOrigStart);
    // simpler replace
    c = c.replace(/start\(\)\s*\{\s*this\.editingId\s*=\s*null;\s*this\.boxCount\s*=\s*0;\s*document\.getElementById\('montagemEventInput'\)\.value\s*=\s*'';/, 
        `start() {\n        this.editingId = null;\n        this.editingClientId = null;\n        this.editingClientName = null;\n        this.editingEventParameters = null;\n        this.boxCount = 0;\n        document.getElementById('montagemEventInput').value = '';`);
}

let origSave = `            if (this.editingId) {
                payload.client_id = this.editingClientId;
                payload.client_name = this.editingClientName;
                if (this.editingEventParameters) {
                    try {
                        payload.event_parameters = JSON.parse(this.editingEventParameters);
                    } catch(e) {}
                }
            }`;

let newSave = `            if (this.editingClientId) payload.client_id = this.editingClientId;
            if (this.editingClientName) payload.client_name = this.editingClientName;
            if (this.editingEventParameters) {
                try {
                    payload.event_parameters = JSON.parse(this.editingEventParameters);
                } catch(e) {}
            }`;

c = c.replace(/if\s*\(this\.editingId\)\s*\{\s*payload\.client_id\s*=\s*this\.editingClientId;\s*payload\.client_name\s*=\s*this\.editingClientName;\s*if\s*\(this\.editingEventParameters\)\s*\{\s*try\s*\{\s*payload\.event_parameters\s*=\s*JSON\.parse\(this\.editingEventParameters\);\s*\}\s*catch\(e\)\s*\{\}\s*\}\s*\}/, newSave);

fs.writeFileSync('firebase/public/js/components/montagem.js', c);
console.log("Patched montagem.js");
