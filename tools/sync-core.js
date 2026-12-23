// คัดลอก shared/*.js ไป docs/assets/js (ห้ามแก้ไฟล์ปลายทางโดยตรง)
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
for (const name of ['core.js', 'district.js']) {
  const banner = `// สร้างอัตโนมัติจาก shared/${name} ด้วย tools/sync-core.js — ห้ามแก้ไขโดยตรง\n`;
  fs.writeFileSync(path.join(root, 'docs/assets/js', name), banner + fs.readFileSync(path.join(root, 'shared', name), 'utf8'));
  console.log('synced docs/assets/js/' + name);
}
