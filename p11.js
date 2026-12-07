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

        var coshemVisible = applicable && (immediate || coshemManuallyOpened);
        show('p11CoshemSection', coshemVisible);
        show('p11CoshemToggleWrap', applicable && !immediate && !coshemManuallyOpened && radio('p11Assessment') !== '');

        show('p11CauseSourceWrap', radio('p11CauseStatus') === 'มีข้อมูลเบื้องต้น');
        show('p11AreaReturnDetails', radio('p11AreaReturn') === 'คืนพื้นที่แล้ว');

        var cs = radio('p11CoshemStatus');
        show('p11CoshemDetails', cs === 'แจ้งแล้ว รอตอบรับ' || cs === 'COSHEM รับเรื่องแล้ว');
        show('p11CoshemNotYetWarn', coshemVisible && immediate && cs === 'ยังไม่ได้แจ้ง');
    }

    function warn(text, focusId) {
        if (window.Swal && typeof Swal.fire === 'function') {
            Swal.fire({ icon: 'warning', title: 'ข้อมูลไม่ครบ', text: text });
        } else {
            alert(text);
        }
        var el = focusId ? $(focusId) : null;
        if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return false;
    }

    function isValidTime(t) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(t); }

    function validateStep1() {
        if (!isApplicable()) return true;
        if (!radio('p11Assessment')) {
            return warn('กรุณาเลือกผลประเมินเบื้องต้นตาม OPPE-01-P-11 (เหตุทั่วไป / เข้าเกณฑ์แจ้งทันที / ยังไม่แน่ใจ)', 'p11AssessmentSection');
        }
        return true;
    }

    function validateStep7() {
        if (!isApplicable()) return true;
        if (!radio('p11Assessment')) {
            return warn('ยังไม่ได้เลือกผลประเมินเบื้องต้นในพาร์ท 1', 'p11AssessmentSection');
        }
        var cause = radio('p11CauseStatus');
        if (!cause) return warn('กรุณาเลือกสถานะข้อมูลสาเหตุ (ยังไม่ทราบ / มีข้อมูลเบื้องต้น)', 'p11CauseSection');
        if (cause === 'มีข้อมูลเบื้องต้น') {
            if (!val('incidentCause')) return warn('เลือก "มีข้อมูลเบื้องต้น" แล้ว กรุณาบันทึกข้อเท็จจริงในช่องสาเหตุของเหตุการณ์', 'incidentCause');
            if (!val('p11CauseSource')) return warn('กรุณาระบุว่าข้อมูลสาเหตุเบื้องต้นได้มาจากแหล่งใด', 'p11CauseSource');
        }
        if (!val('p11ActionTaken')) return warn('กรุณาบันทึกว่าได้ดำเนินการอะไรไปแล้ว', 'p11ActionTaken');

        var area = radio('p11AreaReturn');
        if (!area) return warn('กรุณาเลือกสถานะการคืนพื้นที่', 'p11ActionSection');
        if (area === 'คืนพื้นที่แล้ว') {
            if (!val('p11AreaConfirmer')) return warn('กรุณาระบุตำแหน่ง/หน่วยงานผู้ยืนยันความพร้อมของพื้นที่', 'p11AreaConfirmer');
            if (!val('p11AreaReturnDate')) return warn('กรุณาระบุวันที่คืนพื้นที่', 'p11AreaReturnDate');
            if (!isValidTime(val('p11AreaReturnTime'))) return warn('กรุณาระบุเวลาคืนพื้นที่ 4 หลัก (เช่น 1730)', 'p11AreaReturnTime');
            if (!val('p11AreaConditions')) return warn('กรุณาระบุเงื่อนไขที่ยืนยัน (ถ้าไม่มีให้พิมพ์ "ไม่มี")', 'p11AreaConditions');
        }

        var coshemVisible = $('p11CoshemSection') && $('p11CoshemSection').style.display !== 'none';
        if (coshemVisible) {
            var cs = radio('p11CoshemStatus');
            if (!cs) return warn('กรุณาเลือกสถานะการแจ้ง COSHEM ตามที่เกิดขึ้นจริง', 'p11CoshemSection');
            if (cs === 'แจ้งแล้ว รอตอบรับ' || cs === 'COSHEM รับเรื่องแล้ว') {
                if (!val('p11CoshemDate')) return warn('กรุณาระบุวันที่แจ้ง COSHEM', 'p11CoshemDate');
                if (!isValidTime(val('p11CoshemTime'))) return warn('กรุณาระบุเวลาที่แจ้ง COSHEM 4 หลัก (เช่น 1710)', 'p11CoshemTime');
                if (!val('p11CoshemChannel')) return warn('กรุณาระบุช่องทางที่แจ้ง COSHEM', 'p11CoshemChannel');
                if (cs === 'COSHEM รับเรื่องแล้ว' && !val('p11CoshemReceiver')) {
                    return warn('สถานะ "COSHEM รับเรื่องแล้ว" ต้องระบุหน่วยงาน/ตำแหน่งผู้รับเรื่อง', 'p11CoshemReceiver');
                }
            }
        }
        return true;
    }

    window.p11ValidateStep = function (stepId) {
        try {
            if (stepId === 'step-1') return validateStep1();
            return true;
        } catch (err) {
            console.error('P11 validate error', err);
            return true; // ไม่ขวางการรายงานเหตุเพราะส่วนเสริมผิดพลาด
        }
    };

    window.p11ValidateSubmit = function () {
        try {
            return validateStep1() && validateStep7();
        } catch (err) {
            console.error('P11 validate error', err);
            return true;
        }
    };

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
        out.coshemReceiver = coshemDetail ? val('p11CoshemReceiver') : '';
        out.coshemRef = coshemDetail ? val('p11CoshemRef') : '';
        return out;
    };

    // คืนค่า body สำหรับส่ง: data เดิมไม่ถูกแก้ไข ข้อมูลใหม่อยู่ใน p11
    window.p11BuildBody = function (formData) {
        try {
            return { data: formData, p11: window.p11CollectFields() };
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
