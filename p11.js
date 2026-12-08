/* =====================================================================
 * p11.js — ส่วนเพิ่มตาม OPPE-01-P-11 (ระยะที่ 1)
 * - ไม่แก้ข้อมูล data เดิมที่ส่งให้ Apps Script / AI
 * - ข้อมูลใหม่ส่งแยกเป็นคีย์ p11 คู่กับ data
 * - ไม่ตั้งค่าเริ่มต้นให้ตัวเลือกใด เจ้าหน้าที่ต้องเลือกเอง
 * ===================================================================== */
(function () {
    'use strict';

    var P11_FORM_VERSION = 'p11-phase1-2026-12';

    // ประเภทที่ไม่ใช้ส่วน P-11 (งานบังคับใช้/ปรับ ไม่ใช่อุบัติการณ์)
    var P11_EXCLUDED_TYPES = ['บังคับล้อ', 'ปรับ รปภ.'];

    function $(id) { return document.getElementById(id); }
    function val(id) { var el = $(id); return el ? String(el.value || '').trim() : ''; }
    function radio(name) {
        var el = document.querySelector('input[name="' + name + '"]:checked');
        return el ? el.value : '';
    }
    function show(id, on) { var el = $(id); if (el) el.style.display = on ? 'block' : 'none'; }

    function isApplicable() {
        var t = val('incidentType');
        if (!t) return false;
        return P11_EXCLUDED_TYPES.indexOf(t) === -1;
    }
    function needsImmediate() {
        var a = radio('p11Assessment');
        return a === 'เข้าเกณฑ์แจ้งทันที' || a === 'ยังไม่แน่ใจ';
    }

    var coshemManuallyOpened = false;

    function refresh() {
        var applicable = isApplicable();
        show('p11AssessmentSection', applicable);
        show('p11CauseSection', applicable);
        show('p11ActionSection', applicable);

        var immediate = applicable && needsImmediate();
        show('p11ImmediateBanner', immediate);
        show('p11CoshemBanner', immediate);

        var hasCoshemRecord = radio('p11CoshemStatus') !== '';
        var coshemVisible = applicable && (immediate || coshemManuallyOpened || hasCoshemRecord);
        show('p11CoshemSection', coshemVisible);
        show('p11CoshemToggleWrap', applicable && !coshemVisible);

        show('p11CauseSourceWrap', radio('p11CauseStatus') === 'มีข้อมูลเบื้องต้น');
        show('p11AreaReturnDetails', radio('p11AreaReturn') === 'คืนพื้นที่แล้ว');

        var cs = radio('p11CoshemStatus');
        show('p11CoshemDetails', cs === 'แจ้งแล้ว รอตอบรับ' || cs === 'COSHEM รับเรื่องแล้ว');
        show('p11CoshemNotYetWarn', coshemVisible && immediate && cs === 'ยังไม่ได้แจ้ง');
    }

    window.p11CollectFields = function () {
        var applicable = isApplicable();
        var out = { formVersion: P11_FORM_VERSION, applicable: applicable };
        if (!applicable) return out;

        var coshemVisible = $('p11CoshemSection') && $('p11CoshemSection').style.display !== 'none';
        var area = radio('p11AreaReturn');
        var cause = radio('p11CauseStatus');
        var cs = coshemVisible ? radio('p11CoshemStatus') : '';
        var coshemDetail = cs === 'แจ้งแล้ว รอตอบรับ' || cs === 'COSHEM รับเรื่องแล้ว';

        out.assessment = radio('p11Assessment');
        var statsCategory = val('p11StatsCategory');
        if (statsCategory) out.statsCategory = statsCategory;
        out.causeStatus = cause;
        out.causeSource = cause === 'มีข้อมูลเบื้องต้น' ? val('p11CauseSource') : '';
        out.actionTaken = val('p11ActionTaken');
        out.coordinated = val('p11Coordinated');
        out.constraints = val('p11Constraints');
        out.areaReturnStatus = area;
        out.areaConfirmer = area === 'คืนพื้นที่แล้ว' ? val('p11AreaConfirmer') : '';
        out.areaReturnDate = area === 'คืนพื้นที่แล้ว' ? val('p11AreaReturnDate') : '';
        out.areaReturnTime = area === 'คืนพื้นที่แล้ว' ? val('p11AreaReturnTime') : '';
        out.areaConditions = area === 'คืนพื้นที่แล้ว' ? val('p11AreaConditions') : '';
        out.coshemStatus = cs;
        out.coshemDate = coshemDetail ? val('p11CoshemDate') : '';
        out.coshemTime = coshemDetail ? val('p11CoshemTime') : '';
        out.coshemChannel = coshemDetail ? val('p11CoshemChannel') : '';
        return out;
    };

    // คืนค่า body สำหรับส่ง: data เดิมไม่ถูกแก้ไข ข้อมูลใหม่อยู่ใน p11
    window.p11BuildBody = function (formData) {
        try {
            var fields = window.p11CollectFields();
            if (fields.applicable && Object.keys(fields).some(function (key) {
                return key !== 'formVersion' && key !== 'applicable' && fields[key] !== '';
            })) return { data: formData, p11: fields };
            return { data: formData };
        } catch (err) {
            console.error('P11 collect error', err);
            return { data: formData };
        }
    };

    function bind() {
        var typeSel = $('incidentType');
        if (typeSel) typeSel.addEventListener('change', refresh);
        ['p11Assessment', 'p11CauseStatus', 'p11AreaReturn', 'p11CoshemStatus'].forEach(function (name) {
            document.querySelectorAll('input[name="' + name + '"]').forEach(function (r) {
                r.addEventListener('change', refresh);
            });
        });
        var toggle = $('p11CoshemToggle');
        if (toggle) toggle.addEventListener('click', function () {
            coshemManuallyOpened = true;
            refresh();
        });
        refresh();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bind);
    } else {
        bind();
    }
})();
