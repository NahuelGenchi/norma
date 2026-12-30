const status = document.getElementById('status');
const output = document.getElementById('output');

fetch('data.json')
  .then((response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  })
  .then((data) => {
    const lines = [];
    lines.push(`${data.coop} (${data.year})`);
    lines.push(data.summary.en);
    lines.push('');
    lines.push(`Buildings: ${data.buildings.map((building) => building.name).join(', ')}`);
    lines.push(`Heating note: ${data.notes.heating.building} ${data.notes.heating.month}`);
    for (const missing of data.notes.missing) {
      lines.push(`Missing: ${missing.building} ${missing.months.join(', ')} - ${missing.reason.en}`);
    }
    lines.push('');
    lines.push('Records');
    for (const record of data.records) {
      const gas = data.buildings.map((building) => {
        const value = record.gas[building.id];
        return `${building.name}: ${value === null ? 'missing' : value}`;
      }).join(', ');
      lines.push(`${record.month} | cost ${record.cost} EUR | gas ${gas}`);
      const electricity = data.buildings.map((building) => `${building.name}: ${record.electricity[building.id]}`).join(', ');
      lines.push(`  electricity ${electricity}`);
    }
    output.textContent = lines.join('\n');
    status.hidden = true;
  })
  .catch((error) => {
    status.textContent = `Could not load data.json: ${error.message}`;
  });
