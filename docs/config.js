/* ค่าตั้งของหน้าเว็บ (ห้ามใส่ค่าลับ เพราะทุกคนอ่านได้)
 * ใช้ข้อมูลชุดเดียวกับ Dashboard จังหวัด: เมื่อผู้ดูแลกด "เผยแพร่" หน้านี้อัปเดตตามเอง
 */
window.DASHBOARD_CONFIG = {
  dataUrls: [
    'https://health-checkup-mhs70.datamindsets.net/data/public-summary.json',
    'https://raw.githubusercontent.com/tvpwork-dotcom/health-checkup-2570/main/docs/data/public-summary.json' // สำรอง
  ],
  adminUrl: 'https://script.google.com/macros/s/AKfycbwOtec7AlnYhO0QiipjzglMyPR_TsHF84-BT_3LhyKTRmnC1w6-LIP74cikquN4aN1O/exec',
  provinceUrl: 'https://health-checkup-mhs70.datamindsets.net'
};
