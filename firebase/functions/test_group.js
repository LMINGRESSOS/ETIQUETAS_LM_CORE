
const desmontagensRaw = [
    { event_name: 'TOMATE AGRO', event_id: null, total_value: 4390 },
    { event_name: 'TOMATE AGRO', event_id: '123', total_value: 4390 }
];

const getGroupKey = (record) => record.event_id || \
ame:\\;

const desmontagensGrouped = {};
for(const d of desmontagensRaw) {
    const key = getGroupKey(d);
    if(!desmontagensGrouped[key]) {
        desmontagensGrouped[key] = { event_name: d.event_name, event_id: d.event_id || null, total_desmontado: 0 };
    }
    desmontagensGrouped[key].total_desmontado += parseFloat(d.total_value || 0);
}

const montagensGrouped = {};
const fluxoMap = {};

for (const [key, d] of Object.entries(desmontagensGrouped)) {
    let mKey = Object.keys(montagensGrouped).find(k => 
        k === key || 
        (d.event_id && montagensGrouped[k].event_id === d.event_id) ||
        (d.event_name && montagensGrouped[k].event_name === d.event_name)
    );
    
    const targetKey = mKey || key;
    
    if (!fluxoMap[targetKey]) {
        fluxoMap[targetKey] = { total_desmontado: d.total_desmontado };
    } else {
        fluxoMap[targetKey].total_desmontado += d.total_desmontado;
    }
}
console.log(fluxoMap);

