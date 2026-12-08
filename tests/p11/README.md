# ชุดทดสอบ OPPE-01-P-11

ใช้ข้อมูลสมมติทั้งหมด ไม่เรียก Apps Script, Vision API หรือชีตจริง (คำขอออกนอกเครื่องถูกตัดทิ้งทุกตัว)
ไฟล์ในโฟลเดอร์นี้ไม่ถูกเรียกใช้โดยหน้าเว็บ

```
# ต้องมี Node 18+, Playwright และไลบรารีที่หน้าเว็บโหลดจาก CDN (sweetalert2, flatpickr, leaflet)
node --test tests/p11/gas-phase1.test.js
SITE_DIR=. TESTENV=<โฟลเดอร์ที่มี node_modules> node --test tests/p11/form.test.js
# เทียบกับโค้ดเดิม: SITE_DIR=<สำเนา main> EXPECT_P11=0 node --test tests/p11/form.test.js
```

`legacy-standin.gs.js` เป็นตัวแทน doPost เดิมเพื่อทดสอบเท่านั้น ไม่ใช่โค้ดจริง
