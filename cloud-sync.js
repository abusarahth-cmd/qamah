/**
 * ============================================================================
 * Qamah Private Cloud Sync Engine (محرك المزامنة السحابية الخاصة لبرنامج الصعود للقمة)
 * - إجبار كل مدرسة على إنشاء وربط سحابة Supabase خاصة بها (بدون سحابة مشتركة)
 * - دعم دخول المشرف العام من عدة أجهزة (بحد أقصى 3 أجهزة) مرتبطة برمز المدرسة
 * - مزامنة التفعيل تلقائياً بين الأجهزة الـ 3 المرتبطة بنفس رمز المدرسة
 * ============================================================================
 */
(function (global) {
  'use strict';

  function getDeviceMeta() {
    let deviceId = '';
    let deviceName = 'جهاز كمبيوتر';
    try {
      if (global.LicenseGuard && typeof global.LicenseGuard.getDeviceId === 'function') {
        deviceId = global.LicenseGuard.getDeviceId() || '';
      }
    } catch (e) {}
    try {
      const osMod = (typeof require === 'function' ? require('os') : (global.require ? global.require('os') : null));
      if (osMod && typeof osMod.hostname === 'function') {
        deviceName = osMod.hostname() || deviceName;
      }
    } catch (e) {}
    return { deviceId, deviceName };
  }

  function normalizeBaseUrl(url) {
    return String(url || '').trim().replace(/\/+$/, '');
  }

  function getConfig(center) {
    const url = normalizeBaseUrl(center && center.cloudUrl);
    const anonKey = String((center && center.cloudAnonKey) || '').trim();
    const valid = Boolean(url && anonKey && /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}/i.test(url) && anonKey.length > 20);
    return {
      url,
      anonKey,
      configured: valid
    };
  }

  function isCloudReady(center) {
    const cfg = getConfig(center);
    return Boolean(cfg.configured && center && center.cloudVerified);
  }

  async function callRpc(cfg, fnName, params) {
    const endpoint = `${cfg.url}/rest/v1/rpc/${fnName}`;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 12000) : null;
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        cache: 'no-store',
        signal: controller ? controller.signal : undefined,
        headers: {
          'Content-Type': 'application/json',
          'apikey': cfg.anonKey,
          'Authorization': `Bearer ${cfg.anonKey}`,
          'Prefer': 'return=representation'
        },
        body: JSON.stringify(params || {})
      });

      const text = await res.text();
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch (e) { json = { raw: text }; }

      if (!res.ok) {
        const msg = (json && (json.message || json.error || json.hint)) || `HTTP ${res.status}`;
        throw new Error(msg);
      }
      return json;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  function mergeByIdWithTimestamp(localArr, remoteArr, idField) {
    idField = idField || 'id';
    const map = new Map();
    (localArr || []).forEach((item) => {
      if (item && item[idField]) map.set(String(item[idField]), item);
    });
    (remoteArr || []).forEach((rItem) => {
      if (!rItem || !rItem[idField]) return;
      const key = String(rItem[idField]);
      const existing = map.get(key);
      if (!existing) {
        map.set(key, rItem);
      } else {
        const lTime = Date.parse(existing.updatedAt || existing.createdAt || 0) || 0;
        const rTime = Date.parse(rItem.updatedAt || rItem.createdAt || 0) || 0;
        if (rTime >= lTime) {
          map.set(key, Object.assign({}, existing, rItem));
        }
      }
    });
    return Array.from(map.values());
  }

  function isBeforeClearCutoff(ts, cutoffA, cutoffB) {
    const t = Date.parse(ts || 0) || 0;
    const c1 = cutoffA ? (Date.parse(cutoffA) || 0) : 0;
    const c2 = cutoffB ? (Date.parse(cutoffB) || 0) : 0;
    const maxC = Math.max(c1, c2);
    return maxC > 0 && t <= maxC;
  }

  function normalizePhoneKey(raw) {
    if (!raw) return '';
    const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
    const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
    const s = String(raw).trim();
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      const ai = arabicDigits.indexOf(ch);
      if (ai >= 0) { out += String(ai); continue; }
      const pi = persianDigits.indexOf(ch);
      if (pi >= 0) { out += String(pi); continue; }
      if (ch >= '0' && ch <= '9') out += ch;
    }
    if (out.startsWith('00')) out = out.slice(2);
    if (out.length >= 9) return out.slice(-9);
    return out;
  }

  async function testCloudConnection(url, anonKey) {
    const cfg = getConfig({ cloudUrl: url, cloudAnonKey: anonKey });
    if (!cfg.configured) {
      return { ok: false, message: 'الرجاء إدخال رابط السحابة الخاصة (يبدأ بـ https://) ومفتاح Anon Public Key بشكل صحيح.' };
    }
    try {
      const res = await callRpc(cfg, 'qmh_mobile_login', { p_center_code: '__PING_TEST__', p_pin: '0000' });
      if (res && typeof res === 'object' && ('ok' in res)) {
        return { ok: true, message: 'تم الاتصال بسحابة المدرسة الخاصة بنجاح والتحقق من جاهزية جداول ودوال الصعود للقمة ✓' };
      }
      return { ok: true, message: 'تم الاتصال بسحابة المدرسة الخاصة بنجاح ✓' };
    } catch (err) {
      const msg = String((err && err.message) || err || '');
      if (/qmh_mobile_login|Could not find the function|404/i.test(msg)) {
        return { ok: false, message: 'الاتصال بالمشروع ناجح، لكن لم يتم تنفيذ كود تأسيس قاعدة البيانات (SQL) بعد! افتح دليل إعداد السحابة وانسخ كود SQL وشغّله في SQL Editor داخل Supabase.' };
      }
      if (/Invalid API key|JWT|401|403/i.test(msg)) {
        return { ok: false, message: 'مفتاح السحابة (Anon Public Key) غير صحيح. تأكد من نسخه من Project Settings → API.' };
      }
      return { ok: false, message: 'تعذر الاتصال بالسحابة الخاصة: ' + msg };
    }
  }

  function buildParentCloudRecords(state) {
    const students = (state && state.students) || [];
    const accounts = (state && state.guardianAccounts) || {};
    const byPhone = new Map();
    students.forEach((st) => {
      if (!st || !st.id) return;
      const key = normalizePhoneKey(st.guardianPhone);
      if (!key) return;
      if (!byPhone.has(key)) {
        byPhone.set(key, { phoneKey: key, phone: st.guardianPhone || '', studentIds: [], classIds: new Set() });
      }
      const g = byPhone.get(key);
      g.studentIds.push(st.id);
      if (st.classId || st.circleId) g.classIds.add(st.classId || st.circleId);
    });

    const parentStaff = [];
    const parentsMeta = [];
    byPhone.forEach((g) => {
      const acc = accounts[g.phoneKey];
      const pin = acc && acc.pin ? String(acc.pin).trim() : '';
      parentsMeta.push({ phoneKey: g.phoneKey, studentIds: g.studentIds });
      if (pin) {
        parentStaff.push({
          id: `par_${g.phoneKey}`,
          name: `PARENT_PORTAL|${g.phoneKey}`,
          phone: g.phone,
          jobTitle: 'parent',
          pin,
          classIds: Array.from(g.classIds),
          active: true
        });
      }
    });
    return { parentStaff, parentsMeta };
  }

  // دخول المشرف العام من جهاز كمبيوتر إضافي (برمز المدرسة + الرقم السري، بحد أقصى 3 أجهزة)
  async function adminDeviceLogin(url, anonKey, centerCode, pin) {
    const cfg = getConfig({ cloudUrl: url, cloudAnonKey: anonKey });
    if (!cfg.configured) {
      return { success: false, message: 'الرجاء إدخال رابط ومفتاح السحابة الخاصة بالمدرسة.' };
    }
    const dev = getDeviceMeta();
    try {
      const res = await callRpc(cfg, 'qmh_admin_device_login', {
        p_center_code: String(centerCode || '').trim().toUpperCase(),
        p_pin: String(pin || '').trim(),
        p_device_id: dev.deviceId,
        p_device_name: dev.deviceName
      });
      if (!res || res.ok === false) {
        return { success: false, message: (res && res.error) || 'تعذر التحقق من رمز المدرسة أو الرقم السري.' };
      }
      return { success: true, data: res };
    } catch (err) {
      return { success: false, message: 'تعذر الاتصال بسحابة المدرسة: ' + (err.message || err) };
    }
  }

  async function removeLinkedDevice(center, targetDeviceId) {
    const cfg = getConfig(center);
    if (!cfg.configured) return { success: false, message: 'السحابة غير مهيأة.' };
    try {
      const res = await callRpc(cfg, 'qmh_remove_device', {
        p_center_code: center.centerCode,
        p_sync_secret: center.syncSecret,
        p_target_device_id: targetDeviceId
      });
      if (!res || res.ok === false) {
        return { success: false, message: (res && res.error) || 'تعذر إزالة الجهاز.' };
      }
      return { success: true, authorizedDevices: res.authorizedDevices || [] };
    } catch (err) {
      return { success: false, message: err.message || 'خطأ في الاتصال' };
    }
  }

  async function syncSupervisor(state, opts) {
    opts = opts || {};
    const cfg = getConfig(state && state.center);
    if (!cfg.configured) {
      return { success: false, code: 'NOT_CONFIGURED', message: 'يجب إعداد وربط السحابة الخاصة بالمدرسة أولاً.' };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { success: false, code: 'OFFLINE', message: 'لا يوجد اتصال بالإنترنت — محفوظ محلياً وسيُرفع عند عودة الاتصال.' };
    }

    const center = state.center;
    const clearedAt = (center && center.clearedAt) || {};
    const parentRecords = buildParentCloudRecords(state);
    const dev = getDeviceMeta();

    // تجهيز بيانات الترخيص السحابي للمدرسة إذا كان هذا الجهاز مفعّلاً
    let cloudLicensePayload = null;
    try {
      if (global.LicenseGuard && typeof global.LicenseGuard.getCloudLicensePayload === 'function') {
        cloudLicensePayload = global.LicenseGuard.getCloudLicensePayload(center.centerCode);
      }
    } catch (e) {}

    const pushMaster = opts.pushMaster !== false;
    const staffPayload = pushMaster ? (state.teachers || []).map((t) => Object.assign({}, t, {
      jobTitle: t.jobTitle || 'teacher',
      classIds: Array.isArray(t.classIds) ? t.classIds : (Array.isArray(t.circleIds) ? t.circleIds : [])
    })).concat(parentRecords.parentStaff) : [];

    const studentsPayload = pushMaster ? (state.students || []).map((s) => Object.assign({}, s, {
      classId: s.classId || s.circleId || ''
    })) : [];

    // عند السحب الدوري الخفيف (pushMaster === false) لا نعيد رفع جميع السجلات والصور توفيراً لباقة 5GB الشهرية
    const pointLogsPayload = pushMaster ? (state.pointLogs || []).map((p) => Object.assign({}, p, {
      classId: p.classId || p.circleId || '',
      updatedAt: p.updatedAt || p.createdAt || new Date().toISOString()
    })) : [];

    const centerMetaPayload = pushMaster ? {
      name: center.name || 'الصعود للقمة',
      organization: center.organization || '',
      gender: center.gender || 'boys',
      stage: center.stage || 'elementary',
      generalSupervisor: center.generalSupervisor || 'مدير المدرسة',
      hijriOffset: Number(center.hijriOffset) || 0,
      clearedAt: clearedAt,
      pin: center.pin || '2129',
      logo: (center.logo && center.logo.length < 60000) ? center.logo : '',
      pointCriteria: state.pointCriteria || [],
      parentsMeta: parentRecords.parentsMeta,
      guardianAccounts: state.guardianAccounts || {},
      license: cloudLicensePayload || center.cloudLicense || null
    } : {
      license: cloudLicensePayload || null
    };

    const payload = {
      p_center_code: center.centerCode,
      p_sync_secret: center.syncSecret,
      p_device_id: dev.deviceId,
      p_device_name: dev.deviceName,
      p_center_meta: centerMetaPayload,
      p_classes: pushMaster ? (state.circles || []) : [],
      p_staff: staffPayload,
      p_students: studentsPayload,
      p_point_logs: pointLogsPayload,
      p_push_master: pushMaster
    };

    const result = await callRpc(cfg, 'qmh_supervisor_sync', payload);
    if (!result || result.ok === false) {
      return { success: false, code: 'RPC_ERROR', message: (result && result.error) || 'فشل المزامنة السحابية' };
    }

    // تحديث قائمة الأجهزة المرتبطة وحالة التفعيل من السحابة (مشاركة التفعيل حتى 3 أجهزة)
    if (result.centerMeta && typeof result.centerMeta === 'object') {
      if (Array.isArray(result.centerMeta.authorizedDevices)) {
        state.center.authorizedDevices = result.centerMeta.authorizedDevices;
      }
      if (result.centerMeta.license) {
        state.center.cloudLicense = result.centerMeta.license;
        try {
          if (global.LicenseGuard && typeof global.LicenseGuard.applyCloudLicense === 'function') {
            global.LicenseGuard.applyCloudLicense(result.centerMeta.license, state.center.centerCode, state.center.authorizedDevices || []);
          }
        } catch (e) {}
      }
      // عند السحب من جهاز آخر (pushMaster === false) نحدّث البيانات الأساسية الأحدث
      if (!pushMaster) {
        if (result.centerMeta.name) state.center.name = result.centerMeta.name;
        if (result.centerMeta.organization !== undefined) state.center.organization = result.centerMeta.organization;
        if (result.centerMeta.generalSupervisor) state.center.generalSupervisor = result.centerMeta.generalSupervisor;
        if (result.centerMeta.gender) state.center.gender = result.centerMeta.gender;
        if (result.centerMeta.stage) state.center.stage = result.centerMeta.stage;
        if (result.centerMeta.hijriOffset !== undefined) state.center.hijriOffset = Number(result.centerMeta.hijriOffset) || 0;
        if (result.centerMeta.clearedAt) state.center.clearedAt = result.centerMeta.clearedAt;
        if (Array.isArray(result.centerMeta.pointCriteria) && result.centerMeta.pointCriteria.length > 0) {
          state.pointCriteria = result.centerMeta.pointCriteria;
        }
        if (result.centerMeta.guardianAccounts && typeof result.centerMeta.guardianAccounts === 'object') {
          state.guardianAccounts = Object.assign({}, result.centerMeta.guardianAccounts);
        }
        if (Array.isArray(result.classes)) state.circles = result.classes;
        if (Array.isArray(result.staff)) {
          state.teachers = result.staff.map((t) => Object.assign({}, t, {
            circleIds: Array.isArray(t.classIds) ? t.classIds : (Array.isArray(t.circleIds) ? t.circleIds : []),
            classIds: Array.isArray(t.classIds) ? t.classIds : (Array.isArray(t.circleIds) ? t.circleIds : [])
          }));
        }
        if (Array.isArray(result.students)) {
          state.students = result.students.map((s) => Object.assign({}, s, {
            circleId: s.classId || s.circleId || '',
            classId: s.classId || s.circleId || ''
          }));
        }
      }
    }

    if (Array.isArray(result.pointLogs)) {
      const effectiveCleared = (result.centerMeta && result.centerMeta.clearedAt) || clearedAt;
      const filteredLocalPts = (state.pointLogs || []).filter((p) => !isBeforeClearCutoff(p && (p.updatedAt || p.createdAt), effectiveCleared.all, effectiveCleared.pointLogs));
      const filteredRemotePts = result.pointLogs.filter((p) => !isBeforeClearCutoff(p && (p.updatedAt || p.createdAt), effectiveCleared.all, effectiveCleared.pointLogs));
      state.pointLogs = mergeByIdWithTimestamp(filteredLocalPts, filteredRemotePts, 'id');
    }

    const nowIso = result.serverTime || new Date().toISOString();
    state.center.cloudVerified = true;
    state.center.lastSyncAt = nowIso;
    state.syncMeta = state.syncMeta || {};
    state.syncMeta.lastServerPullAt = nowIso;
    state.syncMeta.pendingCount = 0;

    return {
      success: true,
      serverTime: nowIso,
      pulledPoints: (result.pointLogs || []).length,
      authorizedDevices: state.center.authorizedDevices || [],
      message: 'تمت المزامنة السحابية بنجاح'
    };
  }

  let fingerprintRpcAvailable = true;
  let keepAliveRpcAvailable = true;

  async function checkCloudFingerprint(center) {
    const cfg = getConfig(center);
    if (!cfg.configured || !center || !center.centerCode) return { supported: false };
    if (!fingerprintRpcAvailable) return { supported: false };
    try {
      const res = await callRpc(cfg, 'qmh_cloud_fingerprint', { p_center_code: center.centerCode });
      if (res && res.ok && res.fp) {
        return { supported: true, fp: String(res.fp), serverTime: res.serverTime || new Date().toISOString() };
      }
      return { supported: true, fp: '' };
    } catch (err) {
      const msg = String((err && err.message) || err || '');
      if (/qmh_cloud_fingerprint|Could not find the function|404/i.test(msg)) {
        fingerprintRpcAvailable = false;
        return { supported: false };
      }
      return { supported: true, error: msg };
    }
  }

  async function sendKeepAlivePing(center) {
    const cfg = getConfig(center);
    if (!cfg.configured || !center || !center.centerCode) return { ok: false };
    try {
      if (keepAliveRpcAvailable) {
        const res = await callRpc(cfg, 'qmh_cloud_keepalive', { p_center_code: center.centerCode });
        return { ok: Boolean(res && res.ok), serverTime: (res && res.serverTime) || new Date().toISOString() };
      }
    } catch (err) {
      const msg = String((err && err.message) || err || '');
      if (/qmh_cloud_keepalive|Could not find the function|404/i.test(msg)) {
        keepAliveRpcAvailable = false;
      } else {
        return { ok: false, error: msg };
      }
    }
    // بديل خفيف جداً في حال لم يُحدَّث كود SQL بعد (لا يجلب أي بيانات)
    try {
      await callRpc(cfg, 'qmh_mobile_login', { p_center_code: '__KEEPALIVE__', p_pin: '0000' });
      return { ok: true, serverTime: new Date().toISOString() };
    } catch (e) {
      return { ok: false };
    }
  }

  global.QamahCloud = {
    getConfig,
    isCloudReady,
    normalizePhoneKey,
    testCloudConnection,
    adminDeviceLogin,
    removeLinkedDevice,
    mergeByIdWithTimestamp,
    syncSupervisor,
    checkCloudFingerprint,
    sendKeepAlivePing
  };
})(typeof window !== 'undefined' ? window : globalThis);
