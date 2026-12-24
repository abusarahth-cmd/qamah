/**
 * ============================================================================
 * License Guard System (Qamah System - نظام الترخيص والتفعيل لبرنامج الصعود للقمة)
 * - المفتاح السري المستقل لبرنامج الصعود للقمة: ALTHAWWAB_QAMAH_2026_PRO
 * - متوافق بالكامل مع نظام التفعيل الشامل (أونلاين عبر GitHub أو إدخال كود التفعيل/التمديد)
 * - قيمة الاشتراك: 300 ريال سعودي (مصرف الراجحي)
 * - يدعم ربط التفعيل برمز المدرسة (المجمع) ليعمل تلقائياً حتى 3 أجهزة للمشرف العام
 * ============================================================================
 */
(function () {
  'use strict';

  const PROGRAM_NAME = 'qamah';
  const PROGRAM_SALT = 'ALTHAWWAB_QAMAH_2026_PRO';
  const SECRET_SALT = PROGRAM_SALT;
  const PRICE_SAR = 300;
  const MAX_DEVICES = 3;
  const TRIAL_DURATION_MS = 5 * 24 * 60 * 60 * 1000;
  const EXTENSION_DURATION_MS = 5 * 24 * 60 * 60 * 1000;
  const LICENSE_FILE_NAME = '.qamah_license.dat';
  const WHATSAPP_PHONE = '0538783381';
  const BANK_ACCOUNT = '372000010006080092153';
  const BANK_IBAN = 'SA8580000372608010092153';
  const ONLINE_LICENSE_URL = 'https://raw.githubusercontent.com/abusarahth-cmd/qamah/main/licenses.json';
  const ONLINE_EXT_STORAGE_KEY = 'qamah_online_ext_ids';
  const ONLINE_CHECK_TIMEOUT_MS = 8000;

  function getNodeModule(moduleName) {
    try {
      if (typeof require !== 'undefined') return require(moduleName);
      if (typeof window !== 'undefined' && window.require) return window.require(moduleName);
    } catch (e) {}
    return null;
  }

  const os = getNodeModule('os');
  const crypto = getNodeModule('crypto');
  const fs = getNodeModule('fs');
  const path = getNodeModule('path');
  const electron = getNodeModule('electron');

  function sha256Hex(str) {
    if (crypto && crypto.createHash) {
      return crypto.createHash('sha256').update(str, 'utf8').digest('hex').toUpperCase();
    }
    return fallbackSha256(str).toUpperCase();
  }

  function fallbackSha256(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    const mathPow = Math.pow;
    const maxWord = mathPow(2, 32);
    const lengthProperty = 'length';
    let i, j, result = '';
    const words = [];
    const asciiBitLength = ascii[lengthProperty] * 8;
    let hash = [];
    const k = [];
    let primeCounter = 0;
    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (i = 0; i < 300; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    ascii += '\x80';
    while ((ascii[lengthProperty] % 64) - 56) ascii += '\x00';
    for (i = 0; i < ascii[lengthProperty]; i++) {
      j = ascii.charCodeAt(i);
      if (j >> 8) return '';
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words[lengthProperty]] = (asciiBitLength / maxWord) | 0;
    words[words[lengthProperty]] = asciiBitLength;
    for (j = 0; j < words[lengthProperty];) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash;
      hash = hash.slice(0, 8);
      for (i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const temp1 =
          hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          (w[i] = i < 16 ? w[i] : (w[i - 16] + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) | 0);
        const temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
      }
      for (i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    for (i = 0; i < 8; i++) {
      for (j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? '0' : '') + b.toString(16);
      }
    }
    return result;
  }

  function extractRawHardwareFingerprint() {
    try {
      if (!os) {
        let fallbackId = localStorage.getItem('qamah_dev_id');
        if (!fallbackId) {
          fallbackId = 'SCH-' + Math.random().toString(36).substring(2, 6).toUpperCase() + '-' + Math.random().toString(36).substring(2, 6).toUpperCase();
          localStorage.setItem('qamah_dev_id', fallbackId);
        }
        return fallbackId;
      }
      const hostname = (os.hostname() || 'HOSTNAME').trim();
      const cpus = os.cpus();
      const cpuModel = (cpus && cpus.length > 0 && cpus[0].model ? cpus[0].model : 'GENERIC_CPU').trim();
      let mac = '';
      const networkInterfaces = os.networkInterfaces() || {};
      for (const name of Object.keys(networkInterfaces)) {
        const ifaces = networkInterfaces[name];
        if (Array.isArray(ifaces)) {
          for (const iface of ifaces) {
            if (!iface.internal && iface.mac && iface.mac !== '00:00:00:00:00:00') {
              mac = iface.mac.toLowerCase();
              break;
            }
          }
        }
        if (mac) break;
      }
      if (!mac) mac = '00:11:22:33:44:55';
      const hash = sha256Hex(`${hostname}#${cpuModel}#${mac}`);
      return `SCH-${hash.substring(0, 4)}-${hash.substring(4, 8)}`;
    } catch (err) {
      return 'SCH-7712-90QA';
    }
  }

  let currentDeviceId = localStorage.getItem('qamah_dev_id') || extractRawHardwareFingerprint();
  if (currentDeviceId) localStorage.setItem('qamah_dev_id', currentDeviceId);

  function getActiveCenterCode() {
    try {
      const raw = localStorage.getItem('qamah_app_data_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.center && parsed.center.centerCode) {
          return String(parsed.center.centerCode).trim().toUpperCase();
        }
      }
    } catch (e) {}
    return '';
  }

  function calculateCorrectCode(idValue) {
    try {
      const cleanId = String(idValue || '').trim().toUpperCase();
      if (!cleanId) return '';
      return sha256Hex(cleanId + PROGRAM_SALT).substring(0, 10).toUpperCase();
    } catch (e) {
      return '';
    }
  }

  function isValidKeyFor(idValue, code) {
    if (!idValue || !code || typeof code !== 'string') return false;
    return code.trim().toUpperCase() === calculateCorrectCode(idValue);
  }

  function findMatchingIdForActivationCode(code, extraCenterCode) {
    if (!code || typeof code !== 'string') return '';
    const clean = code.trim().toUpperCase();
    if (clean === calculateCorrectCode(currentDeviceId)) return currentDeviceId;
    const cCode = (extraCenterCode || getActiveCenterCode() || '').trim().toUpperCase();
    if (cCode && clean === calculateCorrectCode(cCode)) return cCode;
    return '';
  }

  function isValidStoredLicense(obj) {
    if (!obj || obj.qamah_activated !== true || !obj.qamah_license_key) return false;
    const key = String(obj.qamah_license_key).trim().toUpperCase();
    if (isValidKeyFor(currentDeviceId, key)) return true;
    const cCode = getActiveCenterCode();
    if (cCode && isValidKeyFor(cCode, key)) return true;
    // التحقق من التفعيل المشترك المرتبط برمز المدرسة (حتى 3 أجهزة)
    if (obj.qamah_licensed_by_id && obj.qamah_bound_center) {
      const boundCenter = String(obj.qamah_bound_center).trim().toUpperCase();
      if ((!cCode || boundCenter === cCode) && isValidKeyFor(obj.qamah_licensed_by_id, key)) {
        return true;
      }
    }
    return false;
  }

  function calculateExtensionCode(idValue) {
    try {
      const cleanId = String(idValue || currentDeviceId || '').trim().toUpperCase();
      return 'EXT5-' + sha256Hex(cleanId + PROGRAM_SALT + '_EXT5').substring(0, 8).toUpperCase();
    } catch (e) {
      return '';
    }
  }

  function getUsedExtCodes() {
    try {
      const raw = localStorage.getItem('qamah_used_ext_codes');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }

  function saveUsedExtCode(code) {
    try {
      const list = getUsedExtCodes();
      if (!list.includes(code)) {
        list.push(code);
        localStorage.setItem('qamah_used_ext_codes', JSON.stringify(list));
      }
      const disk = readDiskState() || {};
      disk.used_ext_codes = list;
      writeDiskState(disk);
      saveToIndexedDB({ used_ext_codes: list });
    } catch (e) {}
  }

  function getUserDataDirectory() {
    try {
      if (electron && electron.ipcRenderer) {
        const syncPath = electron.ipcRenderer.sendSync('license-get-user-data-sync');
        if (syncPath && typeof syncPath === 'string') return syncPath;
      }
    } catch (e) {}
    try {
      if (path && fs) {
        const appDir = path.join(process.cwd(), 'Qamah_Data');
        if (fs.existsSync(appDir)) return appDir;
      }
    } catch (e) {}
    try {
      if (process.env.APPDATA) return path.join(process.env.APPDATA, 'Qamah_Data');
      if (os && os.homedir) return path.join(os.homedir(), '.qamah');
    } catch (e) {}
    return '';
  }

  function getLicenseFilePath() {
    const dir = getUserDataDirectory();
    return (dir && path) ? path.join(dir, LICENSE_FILE_NAME) : '';
  }

  function readDiskState() {
    try {
      if (!fs) return null;
      const fp = getLicenseFilePath();
      if (fp && fs.existsSync(fp)) return JSON.parse(fs.readFileSync(fp, 'utf8'));
    } catch (e) {}
    return null;
  }

  function writeDiskState(state) {
    try {
      if (!fs || !path) return;
      const fp = getLicenseFilePath();
      if (!fp) return;
      const dir = path.dirname(fp);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(fp, JSON.stringify(state, null, 2), 'utf8');
      if (process.platform === 'win32') {
        try {
          const cp = getNodeModule('child_process');
          if (cp) cp.exec(`attrib +h "${fp}"`, () => {});
        } catch (e) {}
      }
    } catch (e) {}
  }

  function readLocalStorageState() {
    try {
      const firstRun = localStorage.getItem('qamah_first_run');
      const lastSeen = localStorage.getItem('qamah_last_seen');
      const trialEnd = localStorage.getItem('qamah_trial_end');
      const activated = localStorage.getItem('qamah_activated') === 'true';
      const key = localStorage.getItem('qamah_license_key') || '';
      const licensedById = localStorage.getItem('qamah_licensed_by_id') || '';
      const boundCenter = localStorage.getItem('qamah_bound_center') || '';
      return {
        qamah_first_run: firstRun ? parseInt(firstRun, 10) : null,
        qamah_last_seen: lastSeen ? parseInt(lastSeen, 10) : null,
        qamah_trial_end: trialEnd ? parseInt(trialEnd, 10) : null,
        qamah_activated: activated,
        qamah_license_key: key,
        qamah_licensed_by_id: licensedById,
        qamah_bound_center: boundCenter
      };
    } catch (e) { return null; }
  }

  function writeLocalStorageState(state) {
    try {
      if (state.qamah_first_run) localStorage.setItem('qamah_first_run', String(state.qamah_first_run));
      if (state.qamah_last_seen) localStorage.setItem('qamah_last_seen', String(state.qamah_last_seen));
      if (state.qamah_trial_end) localStorage.setItem('qamah_trial_end', String(state.qamah_trial_end));
      localStorage.setItem('qamah_activated', state.qamah_activated ? 'true' : 'false');
      if (state.qamah_license_key) localStorage.setItem('qamah_license_key', state.qamah_license_key);
      if (state.qamah_licensed_by_id) localStorage.setItem('qamah_licensed_by_id', state.qamah_licensed_by_id);
      if (state.qamah_bound_center) localStorage.setItem('qamah_bound_center', state.qamah_bound_center);
    } catch (e) {}
  }

  let cachedIdbState = null;

  function initIDB() {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !window.indexedDB) return resolve(null);
      const req = window.indexedDB.open('QamahDB', 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('systemStore')) db.createObjectStore('systemStore');
      };
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = () => resolve(null);
    });
  }

  async function getFromIndexedDB() {
    try {
      const db = await initIDB();
      if (!db) return null;
      return new Promise((resolve) => {
        const tx = db.transaction('systemStore', 'readonly');
        const req = tx.objectStore('systemStore').get('qamahLicenseState');
        req.onsuccess = () => {
          cachedIdbState = req.result || null;
          if (cachedIdbState && cachedIdbState.deviceId) {
            currentDeviceId = cachedIdbState.deviceId;
            localStorage.setItem('qamah_dev_id', currentDeviceId);
          }
          resolve(cachedIdbState);
        };
        req.onerror = () => resolve(null);
      });
    } catch (e) { return null; }
  }

  async function saveToIndexedDB(data) {
    try {
      const db = await initIDB();
      if (!db) return;
      const existing = cachedIdbState || {};
      const merged = Object.assign({}, existing, data, { deviceId: currentDeviceId });
      cachedIdbState = merged;
      return new Promise((resolve) => {
        const tx = db.transaction('systemStore', 'readwrite');
        const req = tx.objectStore('systemStore').put(merged, 'qamahLicenseState');
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
      });
    } catch (e) {}
  }

  function resolveCurrentExpiry(disk, local, idb, now) {
    disk = disk || {}; local = local || {}; idb = idb || {};
    const savedEnd = Math.max(disk.qamah_trial_end || 0, local.qamah_trial_end || 0, idb.qamah_trial_end || 0);
    if (savedEnd && !isNaN(savedEnd) && savedEnd > 0) return savedEnd;
    const runs = [disk.qamah_first_run, local.qamah_first_run, idb.qamah_first_run].filter((x) => x && !isNaN(x) && x > 0);
    const firstRun = runs.length > 0 ? Math.min(...runs) : now;
    return firstRun + TRIAL_DURATION_MS;
  }

  function persistActivation(validKey, licensedById, boundCenter, source) {
    const now = Date.now();
    const disk = readDiskState() || {};
    const cCode = (boundCenter || getActiveCenterCode() || '').trim().toUpperCase();
    const state = Object.assign({}, disk, {
      program: PROGRAM_NAME,
      deviceId: currentDeviceId,
      qamah_first_run: disk.qamah_first_run || now,
      qamah_trial_end: now + 3153600000000,
      qamah_last_seen: now,
      qamah_activated: true,
      qamah_license_key: validKey,
      qamah_licensed_by_id: licensedById || currentDeviceId,
      qamah_bound_center: cCode,
      activationSource: source || 'code'
    });
    writeDiskState(state);
    writeLocalStorageState(state);
    saveToIndexedDB(state);
    cachedIdbState = Object.assign({}, cachedIdbState, state);
    return state;
  }

  function getCloudLicensePayload(centerCode) {
    const st = evaluateLicenseState();
    if (!st || !st.isActivated) return null;
    const disk = readDiskState() || {};
    const local = readLocalStorageState() || {};
    const idb = cachedIdbState || {};
    const key = disk.qamah_license_key || local.qamah_license_key || idb.qamah_license_key || '';
    const licensedById = disk.qamah_licensed_by_id || local.qamah_licensed_by_id || idb.qamah_licensed_by_id || currentDeviceId;
    const cCode = String(centerCode || getActiveCenterCode() || '').trim().toUpperCase();
    if (!key || !cCode) return null;
    return {
      activated: true,
      program: PROGRAM_NAME,
      centerCode: cCode,
      licenseKey: key,
      licensedById: licensedById,
      maxDevices: MAX_DEVICES,
      activatedAt: new Date().toISOString()
    };
  }

  function applyCloudLicense(cloudLic, centerCode, authorizedDevices) {
    if (!cloudLic || cloudLic.activated !== true || !cloudLic.licenseKey || !cloudLic.licensedById) {
      return false;
    }
    const cCode = String(centerCode || getActiveCenterCode() || '').trim().toUpperCase();
    const licCenter = String(cloudLic.centerCode || '').trim().toUpperCase();
    if (!cCode || licCenter !== cCode) return false;
    if (!isValidKeyFor(cloudLic.licensedById, cloudLic.licenseKey)) return false;

    const devs = Array.isArray(authorizedDevices) ? authorizedDevices : [];
    const normalizedMe = String(currentDeviceId || '').trim().toUpperCase();
    const isListed = devs.some((d) => String((d && d.deviceId) || '').trim().toUpperCase() === normalizedMe);
    if (devs.length >= MAX_DEVICES && !isListed) {
      return false;
    }

    persistActivation(cloudLic.licenseKey, cloudLic.licensedById, cCode, 'cloud_center_binding');
    updateUI();
    return true;
  }

  function evaluateLicenseState() {
    const disk = readDiskState() || {};
    const local = readLocalStorageState() || {};
    const idb = cachedIdbState || {};

    const validObj = isValidStoredLicense(disk) ? disk : (isValidStoredLicense(local) ? local : (isValidStoredLicense(idb) ? idb : null));
    if (validObj) {
      const cCode = validObj.qamah_bound_center || getActiveCenterCode();
      const synced = Object.assign({}, disk, {
        program: PROGRAM_NAME,
        deviceId: currentDeviceId,
        qamah_first_run: disk.qamah_first_run || local.qamah_first_run || idb.qamah_first_run || Date.now(),
        qamah_trial_end: disk.qamah_trial_end || local.qamah_trial_end || idb.qamah_trial_end || (Date.now() + 3153600000000),
        qamah_last_seen: Date.now(),
        qamah_activated: true,
        qamah_license_key: validObj.qamah_license_key,
        qamah_licensed_by_id: validObj.qamah_licensed_by_id || currentDeviceId,
        qamah_bound_center: cCode
      });
      writeDiskState(synced);
      writeLocalStorageState(synced);
      saveToIndexedDB(synced);
      return {
        status: 'ACTIVATED',
        isActivated: true,
        isLocked: false,
        daysRemaining: 0,
        deviceId: currentDeviceId,
        boundCenter: cCode
      };
    }

    const now = Date.now();
    const runs = [disk.qamah_first_run, local.qamah_first_run, idb.qamah_first_run].filter((x) => x && !isNaN(x) && x > 0);
    const firstRun = runs.length > 0 ? Math.min(...runs) : now;
    const seens = [disk.qamah_last_seen, local.qamah_last_seen, idb.qamah_last_seen].filter((x) => x && !isNaN(x) && x > 0);
    const lastSeen = seens.length > 0 ? Math.max(...seens) : now;
    const trialEnd = resolveCurrentExpiry(disk, local, idb, now);

    if (now < lastSeen - 1000) {
      return { status: 'TAMPERED', isActivated: false, isLocked: true, reason: 'clock_tamper', daysRemaining: 0, deviceId: currentDeviceId };
    }
    if (now >= trialEnd) {
      return { status: 'EXPIRED', isActivated: false, isLocked: true, reason: 'trial_expired', daysRemaining: 0, deviceId: currentDeviceId };
    }

    const updated = Object.assign({}, disk, {
      program: PROGRAM_NAME,
      deviceId: currentDeviceId,
      qamah_first_run: firstRun,
      qamah_trial_end: trialEnd,
      qamah_last_seen: now,
      qamah_activated: false,
      qamah_license_key: ''
    });
    writeDiskState(updated);
    writeLocalStorageState(updated);
    saveToIndexedDB(updated);

    const daysRemaining = Math.max(1, Math.ceil((trialEnd - now) / (24 * 60 * 60 * 1000)));
    return { status: 'TRIAL', isActivated: false, isLocked: false, daysRemaining, deviceId: currentDeviceId };
  }

  function activateSoftware(enteredCode) {
    if (!enteredCode) return { success: false, message: 'يرجى إدخال كود التفعيل أو كود التمديد.' };
    const clean = enteredCode.trim().toUpperCase();
    const cCode = getActiveCenterCode();

    if (clean.startsWith('EXT5-')) {
      const validDevExt = clean === calculateExtensionCode(currentDeviceId);
      const validCenterExt = cCode && clean === calculateExtensionCode(cCode);
      if (!validDevExt && !validCenterExt) {
        return { success: false, message: 'كود التمديد غير صحيح! يرجى التحقق من أنه مخصص لبرنامج الصعود للقمة والتواصل مع المطور.' };
      }
      const used = getUsedExtCodes();
      if (used.includes(clean)) {
        return { success: false, message: 'تم استخدام كود التمديد هذا مسبقاً على هذا الجهاز!' };
      }
      saveUsedExtCode(clean);

      const now = Date.now();
      const disk = readDiskState() || {};
      const local = readLocalStorageState() || {};
      const idb = cachedIdbState || {};
      const curExp = resolveCurrentExpiry(disk, local, idb, now);
      const newExp = Math.max(now, curExp) + EXTENSION_DURATION_MS;
      const state = Object.assign({}, disk, {
        program: PROGRAM_NAME,
        deviceId: currentDeviceId,
        qamah_first_run: newExp - TRIAL_DURATION_MS,
        qamah_trial_end: newExp,
        qamah_last_seen: now,
        qamah_activated: false,
        qamah_license_key: ''
      });
      writeDiskState(state);
      writeLocalStorageState(state);
      saveToIndexedDB(state);
      cachedIdbState = Object.assign({}, cachedIdbState, state);
      updateUI();
      closeOverlay();
      return { success: true, message: 'تم تمديد الفترة التجريبية لبرنامج الصعود للقمة بنجاح لمدة 5 أيام إضافية!' };
    }

    const matchedId = findMatchingIdForActivationCode(clean, cCode);
    if (!matchedId) {
      return { success: false, message: `كود التفعيل غير صحيح! تأكد من أنه مخصص لبرنامج الصعود للقمة وتواصل مع المطور عبر واتساب (${WHATSAPP_PHONE}).` };
    }

    persistActivation(clean, matchedId, cCode, 'code');
    updateUI();
    closeOverlay();
    if (typeof window.triggerCloudSync === 'function') {
      try { window.triggerCloudSync(false); } catch (e) {}
    }
    return { success: true, message: 'تم تفعيل النسخة الدائمة لبرنامج الصعود للقمة بنجاح مدى الحياة (يشمل حتى 3 أجهزة برمز المدرسة)!' };
  }

  let isCheckingOnline = false;

  function getAppliedOnlineExtensions() {
    const merged = new Set();
    try {
      const raw = localStorage.getItem(ONLINE_EXT_STORAGE_KEY);
      if (raw) JSON.parse(raw).forEach((x) => { if (x) merged.add(String(x)); });
    } catch (e) {}
    try {
      const disk = readDiskState() || {};
      if (Array.isArray(disk.online_extensions)) disk.online_extensions.forEach((x) => { if (x) merged.add(String(x)); });
    } catch (e) {}
    return Array.from(merged);
  }

  function saveAppliedOnlineExtension(extendId) {
    const list = getAppliedOnlineExtensions();
    if (!list.includes(extendId)) list.push(extendId);
    try { localStorage.setItem(ONLINE_EXT_STORAGE_KEY, JSON.stringify(list)); } catch (e) {}
    try {
      const disk = readDiskState() || {};
      disk.online_extensions = list;
      writeDiskState(disk);
    } catch (e) {}
    saveToIndexedDB({ online_extensions: list });
    return list;
  }

  function setOnlineFeedback(type, message) {
    const targets = [document.getElementById('licenseFeedbackMsg'), document.getElementById('tab-license-feedback')].filter(Boolean);
    targets.forEach((el) => {
      el.style.display = 'block';
      if (type === 'success') { el.style.background = '#ecfdf5'; el.style.color = '#065f46'; el.style.border = '1px solid #a7f3d0'; }
      else if (type === 'info') { el.style.background = '#eff6ff'; el.style.color = '#1e40af'; el.style.border = '1px solid #bfdbfe'; }
      else if (type === 'warn') { el.style.background = '#fffbeb'; el.style.color = '#92400e'; el.style.border = '1px solid #fde68a'; }
      else { el.style.background = '#fef2f2'; el.style.color = '#991b1b'; el.style.border = '1px solid #fecaca'; }
      el.innerText = message;
    });
  }

  async function checkOnlineActivation(options) {
    const silent = !!(options && options.silent);
    const curState = globalLicenseState || evaluateLicenseState();
    if (curState && curState.isActivated) {
      if (!silent) setOnlineFeedback('success', '✅ النسخة مفعّلة بالفعل مدى الحياة.');
      return { success: true, status: 'already_activated', deviceId: currentDeviceId };
    }
    if (isCheckingOnline) return { success: false, status: 'busy', deviceId: currentDeviceId };
    if (typeof fetch !== 'function') {
      if (!silent) setOnlineFeedback('error', '⚠️ التحقق أونلاين غير مدعوم في هذه البيئة.');
      return { success: false, status: 'offline', deviceId: currentDeviceId };
    }

    isCheckingOnline = true;
    const btn = document.getElementById('btnCheckOnlineLicense');
    const origHtml = btn ? btn.innerHTML : '';
    if (!silent) {
      if (btn) { btn.disabled = true; btn.style.opacity = '0.7'; btn.innerHTML = '<span>⏳ جاري التحقق من التفعيل أونلاين...</span>'; }
      setOnlineFeedback('info', '⏳ جاري التحقق من التفعيل أونلاين...');
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => { try { controller.abort(); } catch (e) {} }, ONLINE_CHECK_TIMEOUT_MS) : null;

    try {
      const res = await fetch(`${ONLINE_LICENSE_URL}?t=${Date.now()}`, {
        cache: 'no-store',
        signal: controller ? controller.signal : undefined
      });
      if (res.status === 404) {
        if (!silent) setOnlineFeedback('warn', 'ℹ️ جهازك أو رمز مدرستك غير مُدرج في التفعيل أونلاين بعد. تواصل مع المطور ثم أعد المحاولة.');
        return { success: false, status: 'not_found', deviceId: currentDeviceId };
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data || typeof data !== 'object') {
        if (!silent) setOnlineFeedback('warn', 'ℹ️ جهازك غير مُدرج في قائمة التفعيل أونلاين بعد.');
        return { success: false, status: 'not_listed', deviceId: currentDeviceId };
      }

      const normDev = String(currentDeviceId || '').trim().toUpperCase();
      const normCenter = getActiveCenterCode();
      const idsToCheck = [normDev, normCenter].filter(Boolean);
      const activatedList = Array.isArray(data.activated) ? data.activated.map((x) => String(x || '').trim().toUpperCase()) : [];
      const devicesMap = (data.devices && typeof data.devices === 'object') ? data.devices : {};

      let matchedId = '';
      let entry = null;
      for (const candidate of idsToCheck) {
        if (activatedList.includes(candidate)) { matchedId = candidate; break; }
        for (const k of Object.keys(devicesMap)) {
          if (String(k || '').trim().toUpperCase() === candidate) {
            matchedId = candidate;
            entry = devicesMap[k];
            break;
          }
        }
        if (matchedId) break;
      }

      const entryStatus = entry && entry.status ? String(entry.status).trim().toLowerCase() : '';
      if ((matchedId && activatedList.includes(matchedId)) || entryStatus === 'active') {
        const useId = matchedId || normDev;
        const validKey = calculateCorrectCode(useId);
        persistActivation(validKey, useId, normCenter, 'online');
        updateUI();
        if (typeof window.triggerCloudSync === 'function') {
          try { window.triggerCloudSync(false); } catch (e) {}
        }
        if (silent) closeOverlay();
        else {
          setOnlineFeedback('success', '✅ تم تفعيل النسخة الدائمة لبرنامج الصعود للقمة أونلاين بنجاح مدى الحياة (يشمل حتى 3 أجهزة برمز المدرسة)!');
          setTimeout(() => closeOverlay(), 1500);
        }
        return { success: true, status: 'activated', deviceId: currentDeviceId };
      }

      if (entryStatus === 'extend') {
        const days = Math.max(1, Number(entry.days) || 5);
        const extendId = String(entry.extendId || `ext_${days}`).trim();
        const applied = getAppliedOnlineExtensions();
        if (applied.includes(extendId)) {
          if (!silent) setOnlineFeedback('warn', 'ℹ️ تم تطبيق هذا التمديد أونلاين مسبقاً على هذا الجهاز.');
          return { success: true, status: 'already_extended', extendId, deviceId: currentDeviceId };
        }
        const updatedApplied = saveAppliedOnlineExtension(extendId);
        const now = Date.now();
        const disk = readDiskState() || {};
        const local = readLocalStorageState() || {};
        const idb = cachedIdbState || {};
        const curExp = resolveCurrentExpiry(disk, local, idb, now);
        const newExp = Math.max(now, curExp) + days * 24 * 60 * 60 * 1000;
        const state = Object.assign({}, disk, {
          program: PROGRAM_NAME,
          deviceId: currentDeviceId,
          qamah_first_run: newExp - TRIAL_DURATION_MS,
          qamah_trial_end: newExp,
          qamah_last_seen: now,
          qamah_activated: false,
          qamah_license_key: '',
          online_extensions: updatedApplied
        });
        writeDiskState(state);
        writeLocalStorageState(state);
        saveToIndexedDB(state);
        cachedIdbState = Object.assign({}, cachedIdbState, state);
        updateUI();
        if (silent) closeOverlay();
        else {
          setOnlineFeedback('success', `🎉 تم تمديد الفترة التجريبية لبرنامج الصعود للقمة بنجاح لمدة ${days} أيام إضافية!`);
          setTimeout(() => closeOverlay(), 1500);
        }
        return { success: true, status: 'extended', days, extendId, deviceId: currentDeviceId };
      }

      if (!silent) setOnlineFeedback('warn', 'ℹ️ جهازك أو رمز مدرستك غير مُدرج في قائمة التفعيل أونلاين بعد. تواصل مع المطور ثم أعد المحاولة.');
      return { success: true, status: 'not_listed', deviceId: currentDeviceId };
    } catch (err) {
      if (!silent) setOnlineFeedback('error', '⚠️ تعذر الاتصال بخادم التفعيل أونلاين. تأكد من اتصال الإنترنت وحاول مرة أخرى.');
      return { success: false, status: 'offline', error: err && err.message ? err.message : 'network_error', deviceId: currentDeviceId };
    } finally {
      if (timer) clearTimeout(timer);
      isCheckingOnline = false;
      if (!silent && btn) { btn.disabled = false; btn.style.opacity = '1'; btn.innerHTML = origHtml; }
    }
  }

  function renderHeaderBadge(licenseState) {
    const container = document.getElementById('licenseHeaderBadgeContainer');
    if (!container) return;
    container.style.display = 'inline-flex';
    if (licenseState.isActivated) {
      container.innerHTML = `
        <div id="licenseBadgeBtn" onclick="window.LicenseGuard.openActivationModal(true)"
             style="cursor:pointer;display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:9999px;font-size:11.5px;font-weight:800;background:linear-gradient(135deg,#ecfdf5,#d1fae5);color:#047857;border:1.5px solid #10b981;box-shadow:0 2px 6px rgba(16,185,129,0.2);user-select:none;"
             title="البرنامج مفعل مدى الحياة — انقر لعرض التفاصيل">
          <span>✅</span><span>نسخة مفعلة مدى الحياة</span>
        </div>`;
    } else if (licenseState.isLocked) {
      container.innerHTML = `
        <div id="licenseBadgeBtn" onclick="window.LicenseGuard.openActivationModal(false)"
             style="cursor:pointer;display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:9999px;font-size:11.5px;font-weight:800;background:linear-gradient(135deg,#fef2f2,#fee2e2);color:#b91c1c;border:1.5px solid #ef4444;box-shadow:0 2px 6px rgba(239,68,68,0.2);user-select:none;"
             title="انتهت الفترة التجريبية — انقر للتفعيل أو التمديد">
          <span>🔒</span><span>انتهت الفترة التجريبية</span>
        </div>`;
    } else {
      container.innerHTML = `
        <div id="licenseBadgeBtn" onclick="window.LicenseGuard.openActivationModal(true)"
             style="cursor:pointer;display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:9999px;font-size:11.5px;font-weight:800;background:linear-gradient(135deg,#fffbeb,#fef3c7);color:#b45309;border:1.5px solid #f59e0b;box-shadow:0 2px 6px rgba(245,158,11,0.2);user-select:none;"
             title="انقر لتفعيل النسخة الدائمة أو التمديد">
          <span>⏳</span><span>فترة تجريبية: متبقي ${licenseState.daysRemaining} أيام</span>
        </div>`;
    }
  }

  const OVERLAY_ID = 'qamah-license-guard-overlay';

  function buildOverlayHTML(isEarlyActivation, deviceId) {
    const isLockedMode = !isEarlyActivation;
    const cCode = getActiveCenterCode() || 'QMH-0000';
    const closeBtn = !isLockedMode ? `
      <button type="button" onclick="window.LicenseGuard.closeActivationModal()"
              style="flex-shrink:0;height:34px;padding:0 12px;border-radius:999px;border:1.5px solid rgba(255,255,255,0.45);background:rgba(255,255,255,0.16);color:#fff;display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:800;cursor:pointer;">
        <span>✕</span><span>إغلاق</span>
      </button>` : '';

    const reqMsg = `السلام عليكم، أرغب في تفعيل برنامج الصعود للقمة (qamah)، رمز جهازي هو: ${deviceId} — رمز المدرسة: ${cCode}`;
    const intro = isLockedMode
      ? 'انتهت الفترة التجريبية المجانية (5 أيام). للاستمرار في استخدام برنامج الصعود للقمة للمدارس (ويشمل التفعيل حتى 3 أجهزة برمز المدرسة)، تواصل مع المطور عبر واتساب وزوده برمز الجهاز أو رمز المدرسة:'
      : 'يمكنك تفعيل النسخة الدائمة لبرنامج الصعود للقمة (يشمل العمل على 3 أجهزة مرتبطة برمز المدرسة) أو إدخال كود التمديد (5 أيام) في أي وقت، أو إغلاق النافذة والعودة للبرنامج.';

    return `
      <div id="${OVERLAY_ID}" data-id="app-lock-screen"
           onclick="if(event.target === this) window.LicenseGuard.closeActivationModal()"
           style="position:fixed;inset:0;z-index:999999!important;background:rgba(15,23,42,0.86);backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;padding:14px;font-family:'Tajawal',Tahoma,sans-serif;direction:rtl;box-sizing:border-box;">
        <div style="background:#fff;width:100%;max-width:580px;max-height:92vh;border-radius:18px;box-shadow:0 25px 50px -12px rgba(0,0,0,0.45);border:1px solid #e2e8f0;overflow:hidden;display:flex;flex-direction:column;">
          <div style="flex-shrink:0;background:linear-gradient(135deg,#0f172a,#1e3a8a);padding:14px 18px;color:#fff;display:flex;align-items:center;justify-content:space-between;gap:12px;">
            <div style="display:flex;align-items:center;gap:11px;text-align:right;">
              <div style="width:44px;height:44px;flex-shrink:0;background:rgba(251,191,36,0.18);border:1.5px solid rgba(251,191,36,0.55);border-radius:13px;display:flex;align-items:center;justify-content:center;font-size:21px;">
                ${isLockedMode ? '🔒' : '🏆'}
              </div>
              <div>
                <h3 style="font-size:17px;font-weight:800;margin:0 0 2px;color:#fff;">
                  ${isLockedMode ? 'انتهاء الفترة التجريبية للبرنامج' : 'تفعيل النسخة الدائمة أو التمديد التجريبي'}
                </h3>
                <span style="font-size:11.5px;color:#fde68a;font-weight:700;">برنامج الصعود للقمة للمدارس (qamah) — حتى 3 أجهزة برمز المدرسة</span>
              </div>
            </div>
            ${closeBtn}
          </div>

          <div style="flex-shrink:0;background:linear-gradient(135deg,#b45309 0%,#d97706 50%,#f59e0b 100%);color:#fff;padding:7px 14px;text-align:center;font-weight:800;font-size:13px;display:flex;align-items:center;justify-content:center;gap:7px;">
            <i class="fas fa-crown" style="color:#fef08a;"></i>
            <span>قيمة الاشتراك ${PRICE_SAR} ريالاً سعودياً (تفعيل شامل لرمز المدرسة حتى 3 أجهزة)</span>
          </div>

          <div style="flex:1;min-height:0;padding:14px 18px;display:flex;flex-direction:column;gap:11px;overflow-y:auto;">
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-right:4px solid #1e3a8a;border-radius:10px;padding:10px 14px;font-size:12.5px;line-height:1.7;color:#334155;">
              ${intro}
            </div>

            <div style="background:rgba(16,185,129,0.1);border:1.5px solid #10b981;border-radius:10px;padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;text-align:right;">
              <div style="display:flex;align-items:flex-start;gap:8px;color:#065f46;font-size:12px;line-height:1.6;font-weight:600;flex:1;min-width:220px;">
                <i class="fab fa-whatsapp" style="color:#10b981;font-size:19px;flex-shrink:0;margin-top:2px;"></i>
                <div><strong style="color:#047857;">سداد الرسوم والتفعيل الفوري:</strong> بعد التحويل أرسل رسالة واتساب على <strong>${WHATSAPP_PHONE}</strong> مع رمز الجهاز أو رمز المدرسة.</div>
              </div>
              <button type="button" onclick="window.LicenseGuard.openWhatsAppContact()"
                      style="padding:6px 12px;font-size:11.5px;font-weight:800;background:#25d366;color:#fff;border:none;border-radius:8px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;">
                <i class="fab fa-whatsapp"></i> واتساب المطور
              </button>
            </div>

            <div style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);color:#fff;border-radius:12px;padding:12px 14px;border:1px solid #334155;text-align:right;">
              <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid rgba(255,255,255,0.15);padding-bottom:6px;margin-bottom:8px;">
                <div style="display:flex;align-items:center;gap:6px;font-weight:800;font-size:12px;color:#38bdf8;">
                  <i class="fas fa-university"></i><span>بيانات التحويل البنكي - مصرف الراجحي (Al Rajhi Bank)</span>
                </div>
                <span style="font-size:10px;background:rgba(56,189,248,0.2);color:#7dd3fc;padding:2px 8px;border-radius:6px;font-weight:700;">حساب معتمد</span>
              </div>
              <div style="margin-bottom:6px;background:rgba(255,255,255,0.06);padding:7px 10px;border-radius:8px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
                <div>
                  <div style="font-size:10px;color:#94a3b8;">رقم الحساب (Account Number):</div>
                  <div style="font-family:monospace;font-size:13.5px;font-weight:800;letter-spacing:1px;color:#fff;">${BANK_ACCOUNT}</div>
                </div>
                <button type="button" onclick="window.LicenseGuard.copyBankValue('${BANK_ACCOUNT}', this)"
                        style="background:rgba(255,255,255,0.12);color:#fff;border:1px solid rgba(255,255,255,0.25);font-size:11px;font-weight:700;padding:4px 10px;border-radius:6px;cursor:pointer;">📋 نسخ الحساب</button>
              </div>
              <div style="background:rgba(255,255,255,0.06);padding:7px 10px;border-radius:8px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
                <div>
                  <div style="font-size:10px;color:#94a3b8;">رقم الآيبان الدولي (IBAN):</div>
                  <div style="font-family:monospace;font-size:12.5px;font-weight:800;letter-spacing:1px;color:#34d399;">${BANK_IBAN}</div>
                </div>
                <button type="button" onclick="window.LicenseGuard.copyBankValue('${BANK_IBAN}', this)"
                        style="background:rgba(255,255,255,0.12);color:#fff;border:1px solid rgba(255,255,255,0.25);font-size:11px;font-weight:700;padding:4px 10px;border-radius:6px;cursor:pointer;">📋 نسخ الآيبان</button>
              </div>
            </div>

            <div style="background:#f1f5f9;border:1.5px dashed #cbd5e1;border-radius:12px;padding:11px 12px;text-align:center;">
              <div style="font-size:11px;font-weight:700;color:#64748b;margin-bottom:3px;">رمز جهازك الفريد (Device ID) | رمز المدرسة: <strong style="color:#1e3a8a;">${cCode}</strong></div>
              <div id="licenseDeviceIdDisplay" style="font-family:monospace;font-size:20px;font-weight:900;letter-spacing:2px;color:#0f172a;margin-bottom:9px;">${deviceId}</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <button type="button" onclick="window.LicenseGuard.copyDeviceId('${deviceId}', this)"
                        style="padding:8px 10px;border-radius:9px;background:#fff;border:1.5px solid #cbd5e1;color:#1e293b;font-size:12px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;">
                  <span>📋</span><span id="txtCopyDev">نسخ رمز الجهاز</span>
                </button>
                <button type="button" onclick="window.LicenseGuard.copyRequestMessage(\`${reqMsg}\`, this)"
                        style="padding:8px 10px;border-radius:9px;background:#fff;border:1.5px solid #cbd5e1;color:#1e293b;font-size:12px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;">
                  <span>💬</span><span id="txtCopyMsg">نسخ رسالة طلب التفعيل</span>
                </button>
              </div>
            </div>

            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:11px 12px;">
              <label for="licenseKeyInput" style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:6px;">
                <i class="fas fa-shield-alt" style="color:#1e3a8a;"></i> أدخل كود التفعيل الدائم أو كود التمديد (EXT5-...):
              </label>
              <div style="display:flex;gap:8px;">
                <input type="text" id="licenseKeyInput" maxlength="25" placeholder="مثال: XXXXXXXXXX أو EXT5-XXXXXXXX"
                       style="flex:1;padding:10px 12px;border-radius:9px;border:1.5px solid #cbd5e1;font-family:monospace;font-size:13.5px;font-weight:800;text-align:center;text-transform:uppercase;color:#0f172a;outline:none;"
                       onkeypress="if(event.key==='Enter') window.LicenseGuard.submitActivation()" />
                <button type="button" onclick="window.LicenseGuard.submitActivation()"
                        style="padding:10px 16px;border-radius:9px;background:linear-gradient(135deg,#1e3a8a,#2563eb);color:#fff;border:none;font-size:13px;font-weight:800;cursor:pointer;white-space:nowrap;">تأكيد وتفعيل</button>
              </div>
              <button type="button" id="btnCheckOnlineLicense" onclick="window.LicenseGuard.checkOnlineActivation()"
                      style="margin-top:9px;width:100%;padding:9px 14px;border-radius:9px;background:linear-gradient(135deg,#0284c7,#0369a1);color:#fff;border:none;font-size:12.5px;font-weight:800;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;">
                <span>☁️ تحقق من التفعيل أونلاين</span>
              </button>
            </div>

            <div id="licenseFeedbackMsg" style="display:none;font-size:12px;font-weight:700;padding:8px 12px;border-radius:8px;text-align:center;"></div>
          </div>

          <div style="flex-shrink:0;background:#f8fafc;border-top:1px solid #e2e8f0;padding:10px 18px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <span style="font-size:11px;color:#64748b;font-weight:600;">الاشتراك ${PRICE_SAR} ريالاً (حتى 3 أجهزة للمدرسة) — واتساب: ${WHATSAPP_PHONE}</span>
            ${!isLockedMode ? `<button type="button" onclick="window.LicenseGuard.closeActivationModal()" style="padding:7px 16px;border-radius:8px;background:#e2e8f0;border:1px solid #cbd5e1;color:#0f172a;font-size:12px;font-weight:800;cursor:pointer;">إغلاق والعودة للبرنامج</button>` : ''}
          </div>
        </div>
      </div>`;
  }

  function handleOverlayEscKey(ev) {
    if (ev.key === 'Escape' && window.LicenseGuard) window.LicenseGuard.closeActivationModal();
  }

  function showOverlay(isEarly) {
    const ex = document.getElementById(OVERLAY_ID);
    if (ex) ex.remove();
    const wrap = document.createElement('div');
    wrap.innerHTML = buildOverlayHTML(isEarly, currentDeviceId).trim();
    document.body.appendChild(wrap.firstChild);
    document.addEventListener('keydown', handleOverlayEscKey);
    setTimeout(() => { const inp = document.getElementById('licenseKeyInput'); if (inp) inp.focus(); }, 100);
  }

  function closeOverlay() {
    document.removeEventListener('keydown', handleOverlayEscKey);
    const ex = document.getElementById(OVERLAY_ID);
    if (ex) ex.remove();
  }

  function fallbackCopy(text, onSuccess) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      if (typeof onSuccess === 'function') onSuccess();
    } catch (e) {}
  }

  function copyTextToClipboard(text, btnElement, feedbackSpanId) {
    const indicate = () => {
      const span = feedbackSpanId ? document.getElementById(feedbackSpanId) : null;
      const orig = span ? span.innerText : '';
      if (span) span.innerText = 'تم النسخ! ✓';
      if (btnElement) { btnElement.style.background = '#ecfdf5'; btnElement.style.borderColor = '#10b981'; }
      setTimeout(() => {
        if (span) span.innerText = orig;
        if (btnElement) { btnElement.style.background = ''; btnElement.style.borderColor = ''; }
      }, 2000);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(indicate).catch(() => fallbackCopy(text, indicate));
    } else fallbackCopy(text, indicate);
  }

  let globalLicenseState = null;

  function updateUI() {
    globalLicenseState = evaluateLicenseState();
    renderHeaderBadge(globalLicenseState);
    if (typeof window.updateSubscriptionUI === 'function') {
      try { window.updateSubscriptionUI(); } catch (e) {}
    }
    const lockScreen = document.getElementById('lock-screen');
    const termsScreen = document.getElementById('terms-screen');
    const isTermsOpen = termsScreen && !termsScreen.classList.contains('hidden');
    const isLockOpen = lockScreen && !lockScreen.classList.contains('hidden');
    if (globalLicenseState.isLocked && !isTermsOpen && !isLockOpen) {
      showOverlay(false);
    }
  }

  window.LicenseGuard = {
    getProgramName: () => PROGRAM_NAME,
    getDeviceId: () => currentDeviceId,
    getProgramSalt: () => PROGRAM_SALT,
    getPriceSar: () => PRICE_SAR,
    getMaxDevices: () => MAX_DEVICES,
    getBankAccount: () => BANK_ACCOUNT,
    getBankIban: () => BANK_IBAN,
    getWhatsAppPhone: () => WHATSAPP_PHONE,
    getState: () => globalLicenseState || evaluateLicenseState(),
    evaluate: evaluateLicenseState,
    activate: activateSoftware,
    checkOnlineActivation: checkOnlineActivation,
    calculateExtensionCode: () => calculateExtensionCode(currentDeviceId),
    getUsedExtCodes: getUsedExtCodes,
    getCloudLicensePayload: getCloudLicensePayload,
    applyCloudLicense: applyCloudLicense,
    openActivationModal: (isEarly) => showOverlay(isEarly),
    closeActivationModal: () => {
      if (globalLicenseState && globalLicenseState.isLocked) return;
      closeOverlay();
    },
    copyDeviceId: (deviceId, btn) => copyTextToClipboard(deviceId || currentDeviceId, btn, 'txtCopyDev'),
    copyRequestMessage: (msg, btn) => copyTextToClipboard(msg, btn, 'txtCopyMsg'),
    copyBankValue: (text, btnElement) => {
      const indicate = () => {
        if (!btnElement) return;
        const orig = btnElement.innerHTML;
        btnElement.innerHTML = '✓ تم النسخ!';
        btnElement.style.background = '#ecfdf5';
        btnElement.style.color = '#047857';
        setTimeout(() => { btnElement.innerHTML = orig; btnElement.style.background = ''; btnElement.style.color = ''; }, 2000);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(indicate).catch(() => fallbackCopy(text, indicate));
      } else fallbackCopy(text, indicate);
    },
    openWhatsAppContact: (customMsg) => {
      const cCode = getActiveCenterCode();
      const msg = customMsg || `السلام عليكم، أرغب في تفعيل برنامج الصعود للقمة للمدارس (qamah)، رمز جهازي هو: ${currentDeviceId}${cCode ? ' — رمز المدرسة: ' + cCode : ''}`;
      const url = `https://wa.me/966${WHATSAPP_PHONE.replace(/^0/, '')}?text=${encodeURIComponent(msg)}`;
      try {
        if (electron && electron.shell && electron.shell.openExternal) {
          electron.shell.openExternal(url);
          return;
        }
      } catch (e) {}
      window.open(url, '_blank');
    },
    submitActivation: (codeToSubmit) => {
      const permInput = document.getElementById('licenseKeyInput');
      const code = (codeToSubmit || (permInput ? permInput.value : '')).trim().toUpperCase();
      if (!code) { setOnlineFeedback('error', 'يرجى إدخال الكود أولاً!'); return { success: false }; }
      const res = activateSoftware(code);
      setOnlineFeedback(res.success ? 'success' : 'error', res.message);
      if (res.success) {
        setTimeout(() => closeOverlay(), 1500);
      }
      return res;
    }
  };

  async function onReady() {
    await getFromIndexedDB();
    updateUI();
    if (!globalLicenseState || !globalLicenseState.isActivated) {
      checkOnlineActivation({ silent: true }).catch(() => {});
    }
    setInterval(() => updateUI(), 60000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onReady);
  else onReady();
})();
