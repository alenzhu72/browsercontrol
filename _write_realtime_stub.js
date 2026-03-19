const fs = require('fs');
const path = require('path');

const content = `// TODO: upgraded realtime-hot publisher scaffold\n// Current step: replace mojibake script with clean UTF-8 baseline before adding live trend ingestion.\nconsole.log('realtime-hot publisher scaffold ready');\n`;
fs.writeFileSync(path.join('C:\\Users\\AlenZhu\\Documents\\trae_projects\\x-news', 'scheduled_xhs_realtime.js'), content, 'utf8');
console.log('ok');
