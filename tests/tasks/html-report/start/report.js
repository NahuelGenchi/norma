const status = document.getElementById('status');
const output = document.getElementById('output');

function recordFor(data, branchId, month) {
  return data.records.find((record) => record.branch === branchId && record.month === month);
}

fetch('data.json')
  .then((response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  })
  .then((data) => {
    const lines = [];
    lines.push(`${data.network} (${data.year})`);
    lines.push(data.summary);
    lines.push('');
    lines.push('Opening hours');
    for (const branch of data.branches) {
      const hours = Object.entries(branch.openingHours).map(([days, time]) => `${days} ${time}`).join('; ');
      lines.push(`${branch.name}: ${hours}`);
      lines.push(`Note: ${branch.note}`);
    }
    lines.push('');
    lines.push('Loans and late returns by branch and month');
    for (const branch of data.branches) {
      lines.push(branch.name);
      for (const month of data.months) {
        const record = recordFor(data, branch.id, month);
        if (record) lines.push(`  ${month}: ${record.loans} loans, ${record.lateReturns} late returns`);
        else lines.push(`  ${month}: no record`);
      }
    }
    lines.push('');
    lines.push(`Raw records: ${data.records.length}`);
    output.textContent = lines.join('\n');
    status.hidden = true;
  })
  .catch((error) => {
    status.textContent = `Could not load data.json: ${error.message}`;
  });
