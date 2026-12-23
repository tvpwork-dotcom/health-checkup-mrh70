# Dashboard กำกับติดตาม HEALTH CHECKUP 2570 อำเภอแม่สะเรียง

พัฒนาโดย กลุ่มงานดิจิทัล สสจ.แม่ฮ่องสอน และกลุ่มงานประกันสุขภาพยุทธศาสตร์ โรงพยาบาลแม่สะเรียง

เว็บ: https://health-checkup-mrh70.datamindsets.net

อำเภอแม่สะเรียงเป็นฐาน เทียบค่าเฉลี่ยจังหวัดแม่ฮ่องสอนและเขตสุขภาพที่ 1

## ข้อมูลมาจากไหน

ใช้ Google Sheets และ Apps Script ชุดเดียวกับ [Dashboard จังหวัด](https://github.com/tvpwork-dotcom/health-checkup-2570)
เมื่อผู้ดูแลกด "เผยแพร่" หน้านี้อ่าน `public-summary.json` ชุดใหม่เอง ไม่ต้องทำอะไรเพิ่มใน repo นี้

Doctor Assist → หน้าผู้ดูแล → Google Sheets → เผยแพร่ → `public-summary.json` → Dashboard จังหวัด และ Dashboard แม่สะเรียง

## หมวดหมู่ไฟล์

| โฟลเดอร์ | คืออะไร |
| --- | --- |
| `docs/` | หน้าเว็บ (GitHub Pages) |
| `shared/` | สูตรคำนวณ: `core.js` (สำเนาจาก repo จังหวัด) และ `district.js` (การเปรียบเทียบของแม่สะเรียง) |
| `tools/` | สคริปต์คัดลอกสูตรเข้าหน้าเว็บ |
| `tests/` | ชุดทดสอบและข้อมูลตัวอย่างจริงแบบยอดรวม (`fixtures/`) |
| `docs-th/` | คู่มือ |

## คู่มือ

1. [วิธีเปรียบเทียบและนิยาม](docs-th/01-วิธีเปรียบเทียบ.md)
2. [การเผยแพร่และโดเมน](docs-th/02-เผยแพร่และโดเมน.md)

## พัฒนาต่อ

```
npm install
npm test
npm run test:ui
```
