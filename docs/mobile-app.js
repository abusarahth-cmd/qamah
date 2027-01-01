/**
 * ============================================================================
 * Qamah Mobile PWA v5 — تطبيق الصعود للقمة للمعلمين ومنسوبي المدرسة وأولياء الأمور
 * - حفظ بيانات السحابة والدخول عند التثبيت على الشاشة الرئيسية للآيفون والأندرويد (Manifest + URL + Cache + Cookie)
 * - حماية كاملة لاختيار القاعدة الإيجابية والسلبية من الاختفاء أثناء المزامنة بالخلفية
 * - مزامنة فورية بدون تأخير (صف فوري عند وجود مزامنة جارية + تحديث كل 1.5 ثانية)
 * - للموظفين: تقيد باليوم الحالي فقط + قواعد الصفة الوظيفية فقط
 * - لولي الأمر: اطلاع فقط على المجموع الكلي لجميع أبنائه
 * ============================================================================
 */
(function () {
  'use strict';

  const APP_VERSION_LABEL = 'الإصدار 14 (v14)';
  const SESSION_KEY = 'qamah_mobile_session_v1';
  const SAVED_CREDS_KEY = 'qamah_mobile_saved_creds_v1';
  const PENDING_KEY = 'qamah_mobile_pending_v1';
  const CLOUD_CFG_KEY = 'qamah_mobile_cloud_cfg_v1';
  const PREFS_CACHE_NAME = 'qamah-pwa-prefs-v1';
  const PREFS_CACHE_URL = './__qamah_prefs.json';

  const JOB_TITLE_LABELS = {
    teacher: 'معلم',
    deputy: 'وكيل',
    counselor: 'موجه',
    activity_leader: 'رائد نشاط',
    principal: 'مدير'
  };

  const JOB_TITLE_LABELS_GIRLS = {
    teacher: 'معلمة',
    deputy: 'وكيلة',
    counselor: 'موجهة',
    activity_leader: 'رائدة نشاط',
    principal: 'مديرة'
  };

  function isGirlsMobile() {
    if (session && session.centerMeta && session.centerMeta.gender) {
      return session.centerMeta.gender === 'girls';
    }
    const qG = new URLSearchParams(window.location.search).get('g');
    if (qG) return qG === 'girls';
    const saved = loadSavedCreds();
    return Boolean(saved && saved.gender === 'girls');
  }

  function getMobileJobLabel(code) {
    const map = isGirlsMobile() ? JOB_TITLE_LABELS_GIRLS : JOB_TITLE_LABELS;
    return map[code] || map.teacher;
  }

  function toWesternDigits(str) {
    const ar = '٠١٢٣٤٥٦٧٨٩', fa = '۰۱۲۳۴۵۶۷۸۹';
    return String(str === undefined || str === null ? '' : str).replace(/[٠-٩۰-۹]/g, (ch) => {
      const i = ar.indexOf(ch);
      if (i >= 0) return String(i);
      const j = fa.indexOf(ch);
      return j >= 0 ? String(j) : ch;
    });
  }

  function getGradeSortOrder(grade) {
    const s = toWesternDigits(String(grade || '').trim()).replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
    let stageWeight = 400;
    if (s.includes('ابتدا')) stageWeight = 100;
    else if (s.includes('متوسط')) stageWeight = 200;
    else if (s.includes('ثانو')) stageWeight = 300;
    let ordWeight = 99;
    if (s.includes('الاول') || s.includes('اول') || /(^|\s)1(\s|$)/.test(s)) ordWeight = 1;
    else if (s.includes('الثاني') || s.includes('ثاني') || /(^|\s)2(\s|$)/.test(s)) ordWeight = 2;
    else if (s.includes('الثالث') || s.includes('ثالث') || /(^|\s)3(\s|$)/.test(s)) ordWeight = 3;
    else if (s.includes('الرابع') || s.includes('رابع') || /(^|\s)4(\s|$)/.test(s)) ordWeight = 4;
    else if (s.includes('الخامس') || s.includes('خامس') || /(^|\s)5(\s|$)/.test(s)) ordWeight = 5;
    else if (s.includes('السادس') || s.includes('سادس') || /(^|\s)6(\s|$)/.test(s)) ordWeight = 6;
    return stageWeight + ordWeight;
  }

  function getClassSortOrder(className) {
    const clean = toWesternDigits(String(className || '')).replace(/^فصل\s*/i, '').trim();
    const num = parseInt(clean, 10);
    if (!isNaN(num)) return { num, str: clean };
    return { num: 9999, str: clean };
  }

  function compareGradeAndClass(gA, cA, gB, cB) {
    const dG = getGradeSortOrder(gA) - getGradeSortOrder(gB);
    if (dG !== 0) return dG;
    const sG = String(gA || '').localeCompare(String(gB || ''), 'ar');
    if (sG !== 0) return sG;
    const oA = getClassSortOrder(cA);
    const oB = getClassSortOrder(cB);
    if (oA.num !== oB.num) return oA.num - oB.num;
    return oA.str.localeCompare(oB.str, 'ar', { numeric: true });
  }

  let session = null;
  let pending = { pointLogs: [] };
  let activeTab = 'evaluate';
  let isSyncing = false;
  let syncQueuedAfterCurrent = false;
  let pendingMobileRender = false;
  let mobileSyncInterval = null;

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatHijriDate(isoDateStr, includeWeekday) {
    if (!isoDateStr) return '---';
    const d = new Date(`${isoDateStr}T12:00:00`);
    if (isNaN(d.getTime())) return isoDateStr;
    const offset = Number((session && session.centerMeta && session.centerMeta.hijriOffset) || 0) || 0;
    const shifted = new Date(d.getTime() + offset * 86400000);
    const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    const weekday = days[d.getDay()] || '';
    let hStr = isoDateStr;
    try {
      const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(shifted);
      const get = (t) => (parts.find((p) => p.type === t) || {}).value;
      const hd = get('day'), hm = get('month'), hy = get('year');
      if (hd && hm && hy) hStr = `${hd} / ${hm} / ${hy}هـ`;
    } catch (e) {}
    return includeWeekday !== false ? `${weekday} ${hStr}` : hStr;
  }

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function toast(msg) {
    const el = document.getElementById('m-toast');
    if (!el) return;
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.style.display = 'none'; }, 2800);
  }

  // حفظ واسترجاع احتياطي متعدد القنوات (localStorage + Cookie + Cache API) لضمان بقاء الإعدادات عند التثبيت على الشاشة الرئيسية للآيفون
  function writeCookie(name, val) {
    try {
      document.cookie = `${name}=${encodeURIComponent(val)}; max-age=31536000; path=/; SameSite=Lax`;
    } catch (e) {}
  }

  function readCookie(name) {
    try {
      const m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
      return m ? decodeURIComponent(m[1]) : '';
    } catch (e) { return ''; }
  }

  async function savePrefsToCacheApi(obj) {
    try {
      if (typeof caches === 'undefined') return;
      const cache = await caches.open(PREFS_CACHE_NAME);
      await cache.put(PREFS_CACHE_URL, new Response(JSON.stringify(obj), {
        headers: { 'Content-Type': 'application/json' }
      }));
    } catch (e) {}
  }

  async function readPrefsFromCacheApi() {
    try {
      if (typeof caches === 'undefined') return null;
      const cache = await caches.open(PREFS_CACHE_NAME);
      const res = await cache.match(PREFS_CACHE_URL);
      if (!res) return null;
      return await res.json();
    } catch (e) { return null; }
  }

  function updateDynamicManifestWithCurrentPrefs(centerCode, url, key, pin, roleHint, pn, on, genderHint) {
    try {
      const base = new URL('./', window.location.href).href;
      const startParams = new URLSearchParams();
      if (centerCode) startParams.set('c', centerCode);
      if (url) startParams.set('u', url);
      if (key) startParams.set('k', key);
      if (pin) startParams.set('p', pin);
      if (roleHint) startParams.set('role', roleHint);
      if (pn) startParams.set('pn', pn);
      if (on) startParams.set('on', on);
      if (genderHint) startParams.set('g', genderHint);
      const fullStartUrl = startParams.toString() ? `${base}?${startParams.toString()}` : window.location.href;
      const icon512 = new URL('icon.png?v=14', base).href;
      const icon180 = new URL('apple-touch-icon.png?v=14', base).href;
      const title = (pn || 'الصعود للقمة').trim();
      const isParent = roleHint === 'parent';
      const manifestObj = {
        name: isParent ? `${title} — ولي الأمر` : title,
        short_name: title.slice(0, 18),
        start_url: fullStartUrl,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0d1b44',
        theme_color: isParent ? '#4c1d95' : '#1e3a8a',
        lang: 'ar',
        dir: 'rtl',
        icons: [
          { src: icon512, sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: icon512, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: icon180, sizes: '180x180', type: 'image/png', purpose: 'any' }
        ]
      };
      const link = document.getElementById('dynamic-manifest-link');
      if (link) {
        link.setAttribute('href', 'data:application/manifest+json;charset=utf-8,' + encodeURIComponent(JSON.stringify(manifestObj)));
      }
      // تحديث شريط العنوان الصامت بالرابط الكامل (ليحفظه Safari عند الضغط على «إضافة إلى الشاشة الرئيسية»)
      if (window.history && window.history.replaceState && startParams.toString()) {
        window.history.replaceState(null, '', `?${startParams.toString()}`);
      }
    } catch (e) {}
  }

  function getSavedCloudCfg() {
    try {
      const saved = JSON.parse(localStorage.getItem(CLOUD_CFG_KEY) || '{}');
      let url = (saved.url || '').trim().replace(/\/+$/, '');
      let key = (saved.key || '').trim();
      if (!url || !key) {
        const cRaw = readCookie('qmh_cfg');
        if (cRaw) {
          const parsed = JSON.parse(cRaw);
          if (!url && parsed.url) url = String(parsed.url).trim().replace(/\/+$/, '');
          if (!key && parsed.key) key = String(parsed.key).trim();
        }
      }
      return { url, key };
    } catch (e) {
      return { url: '', key: '' };
    }
  }

  function saveCloudCfg(url, key) {
    const clean = {
      url: String(url || '').trim().replace(/\/+$/, ''),
      key: String(key || '').trim()
    };
    localStorage.setItem(CLOUD_CFG_KEY, JSON.stringify(clean));
    if (clean.url && clean.key) writeCookie('qmh_cfg', JSON.stringify(clean));
  }

  function loadSavedCreds() {
    try {
      const raw = localStorage.getItem(SAVED_CREDS_KEY);
      if (raw) return JSON.parse(raw);
      const cRaw = readCookie('qmh_creds');
      if (cRaw) return JSON.parse(cRaw);
      return null;
    } catch (e) { return null; }
  }

  function saveCredsEverywhere(credsObj, cloudObj) {
    try { localStorage.setItem(SAVED_CREDS_KEY, JSON.stringify(credsObj)); } catch (e) {}
    try { writeCookie('qmh_creds', JSON.stringify({ centerCode: credsObj.centerCode, pin: credsObj.pin, role: credsObj.role || '' })); } catch (e) {}
    savePrefsToCacheApi({ creds: credsObj, cloud: cloudObj || getSavedCloudCfg() });
  }

  function loadLocalSession() {
    try { const s = localStorage.getItem(SESSION_KEY); if (s) session = JSON.parse(s); } catch (e) { session = null; }
    try { const p = localStorage.getItem(PENDING_KEY); if (p) pending = JSON.parse(p); } catch (e) { pending = { pointLogs: [] }; }
    if (!Array.isArray(pending.pointLogs)) pending.pointLogs = [];
  }

  function persistLocal() {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    localStorage.setItem(PENDING_KEY, JSON.stringify(pending));
    updateSyncPill();
  }

  async function callRpc(url, key, fnName, body) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 8000) : null;
    try {
      const res = await fetch(`${url}/rest/v1/rpc/${fnName}`, {
        method: 'POST',
        cache: 'no-store',
        signal: controller ? controller.signal : undefined,
        headers: { 'Content-Type': 'application/json', 'apikey': key, 'Authorization': `Bearer ${key}` },
        body: JSON.stringify(body || {})
      });
      const text = await res.text();
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch (e) {}
      if (!res.ok) throw new Error((json && (json.message || json.error)) || `HTTP ${res.status}`);
      return json;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  function applySavedCredsToLoginForm() {
    const saved = loadSavedCreds();
    const banner = document.getElementById('saved-creds-banner');
    const lbl = document.getElementById('saved-creds-label');
    const cInp = document.getElementById('inp-center-code');
    const pInp = document.getElementById('inp-pin');
    const titleEl = document.getElementById('login-program-title');
    const subEl = document.getElementById('login-subtitle');
    const logoEl = document.getElementById('login-logo-img');

    if (saved) {
      if (cInp && !cInp.value && saved.centerCode) cInp.value = saved.centerCode;
      if (pInp && !pInp.value && saved.pin) pInp.value = saved.pin;
      if (titleEl && saved.programTitle) { titleEl.textContent = saved.programTitle; document.title = saved.programTitle; }
      if (subEl && saved.schoolName) subEl.textContent = saved.schoolName;
      if (logoEl && saved.logo) logoEl.src = saved.logo;
    }
    if (saved && saved.centerCode && saved.pin) {
      if (lbl) lbl.textContent = saved.userName ? `✓ محفوظ: ${saved.userName} — اضغط دخول مباشرة` : '✓ بياناتك محفوظة — اضغط دخول مباشرة';
      if (banner) banner.classList.remove('hidden');
    } else if (banner) {
      banner.classList.add('hidden');
    }
  }

  window.clearSavedMobileCreds = function () {
    const saved = loadSavedCreds() || {};
    localStorage.setItem(SAVED_CREDS_KEY, JSON.stringify({ centerCode: saved.centerCode || '', pin: '' }));
    const pInp = document.getElementById('inp-pin');
    if (pInp) pInp.value = '';
    applySavedCredsToLoginForm();
    toast('تم مسح الرقم السري المحفوظ');
  };

  async function parseQueryParamsAndRecoverPrefs() {
    const q = new URLSearchParams(window.location.search);
    let c = q.get('c'), u = q.get('u'), k = q.get('k'), p = q.get('p');
    const pn = q.get('pn'), on = q.get('on'), roleHint = q.get('role'), gHint = q.get('g');

    // استرجاع احتياطي من Cache API إن فُتح التطبيق من الشاشة الرئيسية بدون معلمات في الرابط
    if (!u || !k || !c) {
      const cached = await readPrefsFromCacheApi();
      if (cached) {
        if (!u && cached.cloud && cached.cloud.url) u = cached.cloud.url;
        if (!k && cached.cloud && cached.cloud.key) k = cached.cloud.key;
        if (!c && cached.creds && cached.creds.centerCode) c = cached.creds.centerCode;
        if (!p && cached.creds && cached.creds.pin) p = cached.creds.pin;
      }
    }

    if (u && k) saveCloudCfg(u, k);
    if (c) document.getElementById('inp-center-code').value = c.toUpperCase();
    if (p) document.getElementById('inp-pin').value = p;

    const loginView = document.getElementById('login-view');
    const btnLogin = document.getElementById('btn-login');
    const subEl = document.getElementById('login-subtitle');
    const isGirls = gHint === 'girls' || (!gHint && isGirlsMobile());
    if (roleHint === 'parent') {
      if (loginView) loginView.classList.add('login-parent-theme');
      if (subEl) subEl.textContent = on ? `${on} — بوابة ولي الأمر` : (isGirls ? 'بوابة ولي الأمر — متابعة مجموع نقاط البنات' : 'بوابة ولي الأمر — متابعة مجموع نقاط الأبناء');
      if (btnLogin) btnLogin.innerHTML = isGirls ? '<i class="fas fa-sign-in-alt"></i> دخول لعرض نقاط بناتي' : '<i class="fas fa-sign-in-alt"></i> دخول لعرض نقاط أبنائي';
    } else if (pn || on) {
      const titleEl = document.getElementById('login-program-title');
      if (titleEl && pn) { titleEl.textContent = pn; document.title = pn; }
      if (subEl && on) subEl.textContent = on;
    } else if (isGirls && subEl) {
      subEl.textContent = 'تطبيق المعلمات ومنسوبات المدرسة وأولياء الأمور';
    }

    applySavedCredsToLoginForm();
    const cfg = getSavedCloudCfg();
    document.getElementById('inp-cloud-url').value = cfg.url;
    document.getElementById('inp-cloud-key').value = cfg.key;
    if (cfg.url && cfg.key) {
      document.getElementById('cloud-advanced-box').classList.add('hidden');
      savePrefsToCacheApi({
        cloud: cfg,
        creds: {
          centerCode: (c || document.getElementById('inp-center-code').value || '').toUpperCase(),
          pin: p || document.getElementById('inp-pin').value || '',
          role: roleHint || '',
          gender: gHint || (isGirls ? 'girls' : 'boys'),
          programTitle: pn || '',
          schoolName: on || ''
        }
      });
      updateDynamicManifestWithCurrentPrefs(
        (c || document.getElementById('inp-center-code').value || '').toUpperCase(),
        cfg.url, cfg.key,
        p || document.getElementById('inp-pin').value || '',
        roleHint || '', pn || '', on || '', gHint || (isGirls ? 'girls' : 'boys')
      );
    } else {
      document.getElementById('cloud-advanced-box').classList.remove('hidden');
    }

    return {
      hasCompleteAutoLogin: Boolean(cfg.url && cfg.key && (c || document.getElementById('inp-center-code').value) && (p || document.getElementById('inp-pin').value))
    };
  }

  function filterCriteriaForSession(allCriteria, role, jobTitle) {
    const list = Array.isArray(allCriteria) ? allCriteria : [];
    if (role === 'admin') return list;
    if (jobTitle === 'teacher') return list.filter((c) => (c.visibility || 'all') === 'all');
    return list;
  }

  window.handleMobileLogin = async function () {
    const errEl = document.getElementById('login-err');
    errEl.style.display = 'none';
    const centerCode = (document.getElementById('inp-center-code').value || '').trim().toUpperCase();
    const pin = (document.getElementById('inp-pin').value || '').trim();
    const urlInput = (document.getElementById('inp-cloud-url').value || '').trim();
    const keyInput = (document.getElementById('inp-cloud-key').value || '').trim();
    if (urlInput && keyInput) saveCloudCfg(urlInput, keyInput);
    const cfg = getSavedCloudCfg();

    if (!cfg.url || !cfg.key) {
      document.getElementById('cloud-advanced-box').classList.remove('hidden');
      errEl.textContent = 'يرجى الدخول من الرابط المرسل من المدرسة أو إدخال رابط ومفتاح سحابة المدرسة الخاصة.';
      errEl.style.display = 'block';
      return;
    }
    if (!centerCode || !pin) {
      errEl.textContent = 'يرجى إدخال رمز المدرسة والرقم السري';
      errEl.style.display = 'block';
      return;
    }

    const btn = document.getElementById('btn-login');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري التحقق...';
    try {
      const res = await callRpc(cfg.url, cfg.key, 'qmh_mobile_login', { p_center_code: centerCode, p_pin: pin });
      if (!res || res.ok === false) throw new Error((res && res.error) || 'رمز المدرسة أو الرقم السري غير صحيح');

      const role = res.role || 'staff';
      const jobTitle = res.jobTitle || 'teacher';
      session = {
        centerCode,
        pin,
        role,
        jobTitle,
        userName: res.userName || (role === 'parent' ? 'ولي الأمر' : 'الموظف'),
        centerMeta: res.centerMeta || {},
        classes: res.classes || [],
        students: res.students || [],
        criteria: role === 'parent' ? [] : filterCriteriaForSession((res.centerMeta && res.centerMeta.pointCriteria) || [], role, jobTitle),
        pointLogs: res.pointLogs || [],
        lastSyncAt: res.serverTime || new Date().toISOString()
      };
      if (role === 'parent') pending = { pointLogs: [] };
      persistLocal();

      const progTitle = (session.centerMeta && session.centerMeta.name) || 'الصعود للقمة';
      const schoolName = (session.centerMeta && session.centerMeta.organization) || '';
      const genderVal = (session.centerMeta && session.centerMeta.gender) || 'boys';
      const remCb = document.getElementById('chk-remember-mobile');
      if (!remCb || remCb.checked) {
        saveCredsEverywhere({
          centerCode, pin, role,
          gender: genderVal,
          userName: session.userName,
          programTitle: progTitle,
          schoolName: schoolName,
          logo: (session.centerMeta && session.centerMeta.logo) || ''
        }, cfg);
      } else {
        localStorage.removeItem(SAVED_CREDS_KEY);
      }
      // تثبيت الرابط والـ Manifest الديناميكي حتى عند إضافة التطبيق للشاشة الرئيسية بعد تسجيل الدخول
      updateDynamicManifestWithCurrentPrefs(centerCode, cfg.url, cfg.key, pin, role, progTitle, schoolName, genderVal);

      enterAppView();
      toast(`أهلاً بك ${session.userName}`);
    } catch (err) {
      errEl.textContent = err.message || 'تعذر الاتصال بسحابة المدرسة';
      errEl.style.display = 'block';
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-sign-in-alt"></i> دخول إلى التطبيق';
    }
  };

  function isMobileAdmin() {
    return Boolean(session && session.role === 'admin');
  }

  function isWeekendDay(isoDateStr) {
    const d = isoDateStr ? new Date(`${isoDateStr}T12:00:00`) : new Date();
    if (isNaN(d.getTime())) return false;
    const dow = d.getDay(); // 5 = الجمعة، 6 = السبت
    return dow === 5 || dow === 6;
  }

  function isStaffWeekendBlocked() {
    return Boolean(session && session.role !== 'admin' && session.role !== 'parent' && isWeekendDay(todayStr()));
  }

  function applyMobileDateRestriction() {
    const dateEl = document.getElementById('m-date-input');
    const prevBtn = document.getElementById('btn-m-date-prev');
    const nextBtn = document.getElementById('btn-m-date-next');
    const today = todayStr();
    const canChange = isMobileAdmin();
    if (prevBtn) prevBtn.style.display = canChange ? 'inline-flex' : 'none';
    if (nextBtn) nextBtn.style.display = canChange ? 'inline-flex' : 'none';
    if (dateEl) {
      if (!canChange) {
        dateEl.value = today; dateEl.min = today; dateEl.max = today;
        dateEl.disabled = true; dateEl.style.opacity = '0.92'; dateEl.style.cursor = 'not-allowed';
      } else {
        dateEl.removeAttribute('min'); dateEl.removeAttribute('max');
        dateEl.disabled = false; dateEl.style.opacity = '1'; dateEl.style.cursor = 'pointer';
        if (!dateEl.value) dateEl.value = today;
      }
    }
  }

  function getEffectiveMobileDate() {
    const today = todayStr();
    if (!isMobileAdmin()) {
      const dateEl = document.getElementById('m-date-input');
      if (dateEl && dateEl.value !== today) { dateEl.value = today; dateEl.min = today; dateEl.max = today; }
      return today;
    }
    const el = document.getElementById('m-date-input');
    return (el && el.value) || today;
  }

  window.onMobileDateChange = function () {
    if (!isMobileAdmin()) {
      applyMobileDateRestriction();
      toast('التقييم متاح لليوم الحالي فقط — لا يمكن الرجوع ليوم سابق أو قادم');
    }
    renderMobileActiveView();
  };

  window.shiftMobileDate = function (delta) {
    if (!isMobileAdmin()) {
      applyMobileDateRestriction();
      toast('التقييم متاح لليوم الحالي فقط');
      return;
    }
    const el = document.getElementById('m-date-input');
    const cur = el && el.value ? new Date(el.value + 'T12:00:00') : new Date();
    cur.setDate(cur.getDate() + delta);
    if (el) el.value = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
    renderMobileActiveView();
  };

  function applyMobileHeaderBranding() {
    if (!session) return;
    const isParent = session.role === 'parent';
    const girls = isGirlsMobile();
    document.body.classList.toggle('role-parent', isParent);
    document.body.classList.toggle('theme-girls', girls && !isParent);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', isParent ? '#4c1d95' : (girls ? '#581c87' : '#1e3a8a'));

    const progName = (session.centerMeta && session.centerMeta.name) || 'الصعود للقمة';
    const schoolName = (session.centerMeta && session.centerMeta.organization) || 'المدرسة';
    document.title = isParent ? `${progName} — بوابة ولي الأمر` : `${progName} — ${schoolName}`;
    document.getElementById('m-user-title').textContent = progName;
    document.getElementById('m-center-title').textContent = isParent ? `${schoolName} — بوابة ولي الأمر` : schoolName;
    if (session.centerMeta && session.centerMeta.logo) document.getElementById('m-logo').src = session.centerMeta.logo;

    const searchEl = document.getElementById('m-std-search');
    if (searchEl) searchEl.placeholder = girls ? 'بحث سريع باسم الطالبة...' : 'بحث سريع باسم الطالب...';
    const evalNavSpan = document.querySelector('#bnav-evaluate span');
    if (evalNavSpan) evalNavSpan.textContent = girls ? 'تقييم الطالبات' : 'تقييم الطلاب';

    const rolePill = document.getElementById('m-role-pill');
    if (rolePill) {
      if (isParent) {
        const cnt = (session.students || []).length;
        const cntLbl = girls ? (cnt === 1 ? 'ابنة واحدة' : cnt + ' بنات') : (cnt === 1 ? 'ابن واحد' : cnt + ' أبناء');
        rolePill.innerHTML = `<i class="fas fa-user-friends"></i> ولي الأمر (${cntLbl}) • اطلاع فقط`;
      } else if (session.role === 'admin') {
        rolePill.innerHTML = `<i class="fas fa-user-shield"></i> ${girls ? 'المشرفة العامة' : 'المشرف العام'}: ${esc(session.userName)}`;
      } else {
        const jtLabel = getMobileJobLabel(session.jobTitle);
        rolePill.innerHTML = `<i class="fas fa-id-badge"></i> ${esc(jtLabel)}: ${esc(session.userName)}`;
      }
    }
    const verPill = document.getElementById('m-version-pill');
    if (verPill) verPill.innerHTML = `<i class="fas fa-code-branch"></i> ${APP_VERSION_LABEL}`;
  }

  function populateMobileClassSelect() {
    const sel = document.getElementById('m-class-select');
    if (!sel || !session) return;
    const prev = sel.value;
    const classes = (session.classes || []).slice().sort((a, b) => compareGradeAndClass(a.grade, a.className, b.grade, b.className));
    let html = '';
    if (classes.length > 1) html += '<option value="all">جميع الصفوف والفصول المسندة</option>';
    html += classes.map((c) => `<option value="${esc(c.id)}">${esc(c.grade)} — فصل ${esc(c.className)}</option>`).join('');
    if (!html) html = '<option value="">لا توجد فصول مسندة بعد</option>';
    if (sel.innerHTML !== html) {
      sel.innerHTML = html;
      if (prev && Array.from(sel.options).some((o) => o.value === prev)) sel.value = prev;
    }
  }

  function enterAppView() {
    document.getElementById('login-view').classList.add('hidden');
    document.getElementById('app-view').classList.remove('hidden');

    applyMobileHeaderBranding();
    applyMobileDateRestriction();
    populateMobileClassSelect();

    const isParent = session.role === 'parent';
    document.getElementById('m-header-controls').style.display = isParent ? 'none' : 'grid';
    document.getElementById('m-bottom-nav').style.display = isParent ? 'none' : 'flex';

    activeTab = isParent ? 'parent_totals' : 'evaluate';
    switchMobileTab(activeTab);
    updateSyncPill();
    startMobileAutoSyncLoop();
  }

  window.logoutMobile = function () {
    const cnt = pending.pointLogs.length;
    if (!confirm((cnt > 0 ? `يوجد ${cnt} تقييم لم يُرفع بعد! ` : '') + 'هل تريد تسجيل الخروج؟')) return;
    if (mobileSyncInterval) { clearInterval(mobileSyncInterval); mobileSyncInterval = null; }
    localStorage.removeItem(SESSION_KEY);
    session = null;
    document.body.classList.remove('role-parent');
    document.getElementById('app-view').classList.add('hidden');
    document.getElementById('login-view').classList.remove('hidden');
    applySavedCredsToLoginForm();
  };

  window.switchMobileTab = function (tab) {
    activeTab = tab;
    ['evaluate', 'ranking', 'parent_totals'].forEach((t) => {
      const pEl = document.getElementById(`panel-${t}`);
      const nEl = document.getElementById(`bnav-${t}`);
      if (pEl) pEl.classList.toggle('active', t === tab);
      if (nEl) nEl.classList.toggle('active', t === tab);
    });
    renderMobileActiveView();
    if (session && navigator.onLine && !isSyncing) syncMobileNow(false);
  };

  function getActivePointLogs() {
    const all = (session && session.pointLogs) || [];
    const revoked = new Set();
    all.forEach((p) => {
      if (p && typeof p.note === 'string' && p.note.startsWith('REV:')) revoked.add(p.note.slice(4));
    });
    return all.filter((p) => p && p.id && !(typeof p.note === 'string' && p.note.startsWith('REV:')) && !revoked.has(p.id));
  }

  function getStudentNetPoints(stId) {
    const st = session && (session.students || []).find((s) => s && s.id === stId);
    // في وضع المزامنة الخفيفة (Delta / Server Totals): يُحسب المجموع الكلي على الخادم ويُضاف إليه فقط ما لم يُرفع بعد (pending)
    if (st && typeof st.totalPoints === 'number' && !isNaN(st.totalPoints)) {
      const pendingDelta = (pending.pointLogs || []).reduce((sum, p) => {
        if (!p || p.studentId !== stId) return sum;
        return sum + (Number(p.points) || 0);
      }, 0);
      return Number(st.totalPoints) + pendingDelta;
    }
    return getActivePointLogs().reduce((sum, p) => sum + (p.studentId === stId ? (Number(p.points) || 0) : 0), 0);
  }

  function getSelectedClassStudents() {
    const cId = document.getElementById('m-class-select').value;
    const q = ((document.getElementById('m-std-search') && document.getElementById('m-std-search').value) || '').trim().toLowerCase();
    return (session.students || []).filter((s) => {
      if (cId && cId !== 'all' && s.classId !== cId) return false;
      if (q && !`${s.name} ${s.grade || ''} ${s.className || ''}`.toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => compareGradeAndClass(a.grade, a.className, b.grade, b.className) || a.name.localeCompare(b.name, 'ar'));
  }

  window.renderMobileActiveView = function () {
    if (!session) return;
    const hEl = document.getElementById('m-hijri-date-text');
    if (hEl) hEl.textContent = formatHijriDate(getEffectiveMobileDate(), true);

    if (session.role === 'parent') {
      renderParentTotals();
    } else if (activeTab === 'ranking') {
      renderMobileRanking();
    } else {
      renderMobileEvaluate();
    }
  };

  // =========================================================================
  // 1. بوابة ولي الأمر — المجموع الكلي فقط لجميع أبنائه (اطلاع فقط)
  // =========================================================================
  function renderParentTotals() {
    const wrap = document.getElementById('m-parent-totals-list');
    if (!wrap) return;
    const sons = (session.students || []).slice().sort((a, b) => compareGradeAndClass(a.grade, a.className, b.grade, b.className) || a.name.localeCompare(b.name, 'ar'));
    const girls = isGirlsMobile();
    const childPhrase = girls
      ? (sons.length > 1 ? 'جميع بناتكم' : 'ابنتكم')
      : (sons.length > 1 ? 'جميع أبنائكم' : 'ابنكم');

    const notice = `
      <div style="background:#f5f3ff;border:1.5px solid #c4b5fd;border-radius:0.9rem;padding:0.7rem 0.9rem;margin-bottom:0.85rem;font-size:0.82rem;color:#4c1d95;font-weight:700;text-align:center;">
        <i class="fas fa-eye" style="color:#6d28d9;"></i>
        بوابة ولي الأمر (للاطلاع فقط) — يعرض المجموع الكلي لنقاط ${childPhrase} بتحديث مباشر
      </div>`;

    if (sons.length === 0) {
      wrap.innerHTML = notice + `<div class="student-card" style="text-align:center;color:var(--muted);padding:1.5rem;">${girls ? 'لا توجد طالبات مرتبطات برقم الجوال هذا حالياً.' : 'لا يوجد طلاب مرتبطون برقم الجوال هذا حالياً.'}</div>`;
      return;
    }

    wrap.innerHTML = notice + sons.map((st) => {
      const total = Number(st.totalPoints) || 0;
      return `
        <div class="parent-child-card">
          <div>
            <div style="font-size:1.08rem;font-weight:900;color:#4c1d95;margin-bottom:4px;">
              <i class="fas fa-user-graduate" style="color:#6d28d9;margin-left:5px;"></i>${esc(st.name)}
            </div>
            <div style="font-size:0.82rem;color:#64748b;font-weight:700;">
              ${esc(st.grade || '')}${st.className ? ` — فصل ${esc(st.className)}` : ''}
            </div>
          </div>
          <div class="parent-total-box">
            <strong>${total}</strong>
            <span>المجموع الكلي للنقاط</span>
          </div>
        </div>`;
    }).join('');
  }

  // =========================================================================
  // 2. شاشة التقييم (حماية اختيارات القوائم من الاختفاء عند التحديث التلقائي)
  // =========================================================================
  window.renderMobileEvaluate = function () {
    const date = getEffectiveMobileDate();
    const list = getSelectedClassStudents();
    const wrap = document.getElementById('m-evaluate-list');
    if (!wrap) return;

    // حفظ أي اختيار قائم داخل القوائم المنسدلة قبل إعادة الرسم حتى لا يختفي أبداً قبل الضغط على «اعتماد»
    const preservedSelections = new Map();
    wrap.querySelectorAll('select[id^="mrule-"]').forEach((sel) => {
      if (sel.value) preservedSelections.set(sel.id, sel.value);
    });

    const rules = session.criteria || [];
    const girls = isGirlsMobile();
    const jtLabel = getMobileJobLabel(session.jobTitle);
    const weekendLocked = isStaffWeekendBlocked();

    const banner = weekendLocked ? `
      <div style="background:#fef2f2;border:1.5px solid #fca5a5;border-radius:0.85rem;padding:0.75rem 0.9rem;margin-bottom:0.75rem;font-size:0.82rem;color:#991b1b;font-weight:800;line-height:1.65;">
        <i class="fas fa-calendar-times" style="color:#dc2626;"></i>
        <strong>إجازة نهاية الأسبوع (الجمعة / السبت):</strong> إدخال وتعديل النقاط متاح ${girls ? 'للمعلمات ومنسوبات المدرسة' : 'للمعلمين ومنسوبي المدرسة'} أيام العمل الرسمية (الأحد إلى الخميس) فقط. يمكنك الاطلاع على الترتيب الحالي حتى بداية دوام يوم الأحد.
      </div>` : `
      <div style="background:#eff6ff;border:1.5px solid #bfdbfe;border-radius:0.85rem;padding:0.65rem 0.85rem;margin-bottom:0.75rem;font-size:0.8rem;color:#1e3a8a;font-weight:700;">
        <i class="fas fa-star" style="color:#d97706;"></i>
        تقييم ${girls ? 'طالبات' : 'طلاب'} اليوم (<strong>${esc(formatHijriDate(date, true))}</strong>) — الصفة: <strong>${esc(jtLabel)}</strong>. تتعدل نقاط ${girls ? 'الطالبة' : 'الطالب'} وشاشة التميز فوراً عند الإضافة أو الخصم.
      </div>`;

    if (list.length === 0) {
      wrap.innerHTML = banner + `<div class="student-card" style="text-align:center;color:var(--muted);padding:1.4rem;">${girls ? 'لا توجد طالبات في الفصول المسندة.' : 'لا يوجد طلاب في الفصول المسندة.'}</div>`;
      return;
    }

    const posRules = rules.filter((r) => (r.type !== 'negative' && Number(r.points) >= 0));
    const negRules = rules.filter((r) => (r.type === 'negative' || Number(r.points) < 0));

    let ruleOpts = '<option value="">-- اختر قاعدة تميز (زيادة أو خصم) --</option>';
    if (posRules.length > 0) {
      ruleOpts += '<optgroup label="🟢 نقاط إيجابية (زيادة +)">' +
        posRules.map((r) => `<option value="${esc(r.id)}">+${Math.abs(Number(r.points) || 0)} | ${esc(r.name)}</option>`).join('') +
        '</optgroup>';
    }
    if (negRules.length > 0) {
      ruleOpts += '<optgroup label="🔴 نقاط سلبية (خصم -)">' +
        negRules.map((r) => `<option value="${esc(r.id)}">-${Math.abs(Number(r.points) || 0)} | ${esc(r.name)}</option>`).join('') +
        '</optgroup>';
    }

    const activeLogs = getActivePointLogs();

    wrap.innerHTML = banner + list.map((st) => {
      const total = getStudentNetPoints(st.id);
      const todayEntries = activeLogs.filter((p) => p.studentId === st.id && p.date === date);
      const todayHtml = todayEntries.length > 0 ? `
        <div style="margin-bottom:0.55rem;display:flex;flex-wrap:wrap;gap:4px;">
          ${todayEntries.map((p) => {
            const v = Number(p.points) || 0;
            const cls = v >= 0 ? 'pos' : 'neg';
            const canDel = !weekendLocked && (p.recordedBy === session.userName || isMobileAdmin());
            return `<span class="today-tag ${cls}">${esc(p.criteriaName)} (${v >= 0 ? '+' + v : v})${canDel ? ` <button type="button" onclick="mRevokePoint('${esc(p.id)}')" style="border:none;background:transparent;color:inherit;font-weight:900;cursor:pointer;margin-right:3px;">✕</button>` : ''}</span>`;
          }).join('')}
        </div>` : '';

      return `
        <div class="student-card">
          <div class="sc-head">
            <div>
              <div class="sc-name">${esc(st.name)}</div>
              <div style="font-size:0.75rem;color:var(--muted);font-weight:700;">${esc(st.grade || '')}${st.className ? ` — فصل ${esc(st.className)}` : ''}</div>
            </div>
            <span class="pts-badge"><i class="fas fa-trophy"></i> ${total}</span>
          </div>
          ${todayHtml}
          <div style="display:flex;gap:6px;align-items:center;">
            <select id="mrule-${esc(st.id)}" class="m-input" style="flex:1;${weekendLocked ? 'opacity:0.55;cursor:not-allowed;' : ''}" ${weekendLocked ? 'disabled' : ''}>${ruleOpts}</select>
            <button type="button" onclick="mApplyRule('${esc(st.id)}')" ${weekendLocked ? 'disabled' : ''} style="padding:0.54rem 0.9rem;border-radius:0.65rem;border:none;background:${weekendLocked ? '#94a3b8' : 'linear-gradient(135deg,#1e3a8a,#1d4ed8)'};color:#fff;font-weight:800;font-size:0.84rem;cursor:${weekendLocked ? 'not-allowed' : 'pointer'};white-space:nowrap;">${weekendLocked ? 'مغلق' : 'اعتماد'}</button>
          </div>
        </div>`;
    }).join('');

    // استعادة أي اختيارات كان الموظف يختارها قبل التحديث
    preservedSelections.forEach((val, id) => {
      const sel = document.getElementById(id);
      if (sel) sel.value = val;
    });
  };

  window.mApplyRule = function (stId) {
    if (!session || session.role === 'parent') return;
    if (isStaffWeekendBlocked()) {
      return toast('إدخال النقاط متاح أيام العمل (الأحد إلى الخميس) فقط — اليوم إجازة نهاية الأسبوع');
    }
    const date = getEffectiveMobileDate();
    if (!isMobileAdmin() && isWeekendDay(date)) {
      return toast('إدخال النقاط متاح أيام العمل (الأحد إلى الخميس) فقط');
    }
    const sel = document.getElementById(`mrule-${stId}`);
    const ruleId = sel ? sel.value : '';
    if (!ruleId) return toast('اختر قاعدة تميز (إيجابية أو سلبية) أولاً');

    const rule = (session.criteria || []).find((r) => r.id === ruleId);
    const st = (session.students || []).find((s) => s.id === stId);
    if (!rule || !st) return;

    const pts = Number(rule.points) || 0;
    const nowIso = new Date().toISOString();
    const entry = {
      id: `pt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      studentId: st.id,
      classId: st.classId || '',
      date,
      criteriaId: rule.id,
      criteriaName: rule.name,
      ruleType: pts < 0 ? 'negative' : 'positive',
      points: pts,
      note: '',
      recordedBy: session.userName,
      recordedByRole: session.jobTitle || 'teacher',
      createdAt: nowIso,
      updatedAt: nowIso
    };

    if (sel) sel.value = '';
    session.pointLogs.push(entry);
    pending.pointLogs.push(entry);
    persistLocal();
    renderMobileEvaluate();
    toast(`✓ ${st.name}: ${pts >= 0 ? '+' + pts : pts} (${rule.name})`);
    // رفع فوري للسحابة (مع وضعها في الصف إذا كانت هناك مزامنة جارية)
    syncMobileNow(false);
  };

  window.mRevokePoint = function (logId) {
    if (!session || session.role === 'parent') return;
    if (isStaffWeekendBlocked()) {
      toast('تعديل أو حذف النقاط متاح أيام العمل (الأحد إلى الخميس) فقط');
      return;
    }
    const orig = (session.pointLogs || []).find((p) => p.id === logId);
    if (!orig) return;
    if (!isMobileAdmin() && orig.date !== todayStr()) {
      toast('لا يمكن تعديل تقييم أيام سابقة');
      return;
    }
    if (!confirm(`حذف التقييم (${orig.criteriaName}: ${orig.points})؟`)) return;

    const pIdx = pending.pointLogs.findIndex((p) => p.id === orig.id);
    if (pIdx >= 0) {
      pending.pointLogs.splice(pIdx, 1);
      session.pointLogs = session.pointLogs.filter((p) => p.id !== orig.id);
    } else {
      const nowIso = new Date().toISOString();
      const rev = {
        id: `rev_${orig.id}`,
        studentId: orig.studentId,
        classId: orig.classId || '',
        date: orig.date || todayStr(),
        criteriaId: 'revoke',
        criteriaName: `إلغاء: ${orig.criteriaName || ''}`,
        ruleType: 'revoke',
        points: -(Number(orig.points) || 0),
        note: `REV:${orig.id}`,
        recordedBy: session.userName,
        recordedByRole: session.jobTitle || 'teacher',
        createdAt: nowIso,
        updatedAt: nowIso
      };
      session.pointLogs.push(rev);
      pending.pointLogs.push(rev);
    }
    persistLocal();
    renderMobileEvaluate();
    toast('تم حذف التقييم وتعديل نقاط الطالب ✓');
    syncMobileNow(false);
  };

  // =========================================================================
  // 3. شاشة الترتيب والأوائل (للمنسوبين)
  // =========================================================================
  function renderMobileRanking() {
    const list = getSelectedClassStudents()
      .map((s) => ({ student: s, total: getStudentNetPoints(s.id) }))
      .sort((a, b) => b.total - a.total || a.student.name.localeCompare(b.student.name, 'ar'));

    const wrap = document.getElementById('m-ranking-list');
    if (!wrap) return;
    if (list.length === 0) {
      wrap.innerHTML = `<div class="student-card" style="text-align:center;color:var(--muted);">${isGirlsMobile() ? 'لا توجد طالبات.' : 'لا يوجد طلاب.'}</div>`;
      return;
    }
    wrap.innerHTML = list.map((r, i) => {
      const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`;
      return `
        <div class="student-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div>
            <div class="sc-name">${medal} ${esc(r.student.name)}</div>
            <div style="font-size:0.76rem;color:var(--muted);font-weight:700;">${esc(r.student.grade || '')}${r.student.className ? ` — فصل ${esc(r.student.className)}` : ''}</div>
          </div>
          <span class="pts-badge">${r.total} نقطة</span>
        </div>`;
    }).join('');
  }

  // =========================================================================
  // 4. المزامنة السحابية الفورية (كل 1.5 ثانية + بصمة تغيّر لمنع مسح الاختيارات)
  // =========================================================================
  function updateSyncPill() {
    const btn = document.getElementById('m-sync-btn');
    const txt = document.getElementById('m-sync-text');
    if (!btn || !txt) return;
    const cnt = pending.pointLogs.length;
    btn.classList.remove('pending', 'offline');
    if (!navigator.onLine) { btn.classList.add('offline'); txt.textContent = cnt > 0 ? `أوفلاين (${cnt})` : 'أوفلاين'; }
    else if (isSyncing && cnt > 0) { txt.textContent = 'جاري الرفع...'; }
    else if (cnt > 0) { btn.classList.add('pending'); txt.textContent = `معلق (${cnt})`; }
    else { txt.textContent = 'متزامن ✓'; }
  }

  let mobileFpSupported = true;
  let lastMobileServerFp = '';

  async function checkMobileCloudChanged() {
    if (!session || !mobileFpSupported) return true;
    const cfg = getSavedCloudCfg();
    if (!cfg.url || !cfg.key) return false;
    try {
      const res = await callRpc(cfg.url, cfg.key, 'qmh_cloud_fingerprint', { p_center_code: session.centerCode });
      if (res && res.ok && res.fp) {
        if (res.fp === lastMobileServerFp) return false;
        lastMobileServerFp = String(res.fp);
        return true;
      }
      return true;
    } catch (err) {
      const msg = String((err && err.message) || err || '');
      if (/qmh_cloud_fingerprint|Could not find the function|404/i.test(msg)) {
        mobileFpSupported = false;
      }
      return true;
    }
  }

  function startMobileAutoSyncLoop() {
    if (mobileSyncInterval) clearInterval(mobileSyncInterval);
    mobileSyncInterval = setInterval(async () => {
      if (!session || !navigator.onLine || isSyncing || document.visibilityState === 'hidden') return;
      if (pending.pointLogs.length > 0) {
        syncMobileNow(false);
        return;
      }
      // توفير باقة 5GB في السحابة المجانية: لا سحب متكرر في الإجازة للموظف، وفحص بصمة خفيف (~110 بايت) قبل التحميل
      if (isStaffWeekendBlocked()) return;
      const changed = await checkMobileCloudChanged();
      if (changed) syncMobileNow(false);
    }, 15000);
  }

  function isMobileUserInteracting() {
    const ae = document.activeElement;
    if (ae) {
      const tag = (ae.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    }
    // إذا كان الموظف قد اختار قاعدة تميز ولم يضغط «اعتماد» بعد، نؤجل إعادة الرسم التلقائي
    const selects = document.querySelectorAll('select[id^="mrule-"]');
    for (let i = 0; i < selects.length; i++) {
      if (selects[i].value) return true;
    }
    return false;
  }

  function getMobileSessionFingerprint() {
    if (!session) return '';
    return JSON.stringify({
      n: (session.centerMeta && session.centerMeta.name) || '',
      o: (session.centerMeta && session.centerMeta.organization) || '',
      g: (session.centerMeta && session.centerMeta.gender) || 'boys',
      cr: (session.criteria || []).map((x) => `${x.id}:${x.name}:${x.points}:${x.visibility || 'all'}`),
      c: (session.classes || []).map((x) => `${x.id}:${x.grade}:${x.className}`),
      s: (session.students || []).map((x) => `${x.id}:${x.name}:${x.grade}:${x.className}:${x.totalPoints || 0}`),
      p: (session.pointLogs || []).map((x) => `${x.id}:${x.points}:${x.note || ''}:${x.updatedAt || ''}`)
    });
  }

  let mobileLogoParamSupported = true;

  async function callMobileRpcSmart(cfg, fnName, baseBody, includeLogo) {
    if (mobileLogoParamSupported) {
      try {
        return await callRpc(cfg.url, cfg.key, fnName, Object.assign({}, baseBody, { p_include_logo: Boolean(includeLogo) }));
      } catch (err) {
        const msg = String((err && err.message) || err || '');
        if (/Could not find the function|404/i.test(msg)) {
          mobileLogoParamSupported = false;
        } else {
          throw err;
        }
      }
    }
    return await callRpc(cfg.url, cfg.key, fnName, baseBody);
  }

  window.syncMobileNow = async function (showMsg) {
    if (!session) return;
    if (isSyncing) {
      if (pending.pointLogs.length > 0 || showMsg) syncQueuedAfterCurrent = true;
      return;
    }
    if (!navigator.onLine) { if (showMsg) toast('لا يوجد إنترنت — محفوظ محلياً'); updateSyncPill(); return; }
    const cfg = getSavedCloudCfg();
    if (!cfg.url || !cfg.key) return;
    isSyncing = true;
    const beforeFp = getMobileSessionFingerprint();
    if (showMsg || pending.pointLogs.length > 0) updateSyncPill();

    const toSend = session.role === 'parent' ? [] : pending.pointLogs.slice();
    const hasOut = session.role !== 'parent' && toSend.length > 0;
    const prevCachedLogo = (session.centerMeta && session.centerMeta.logo) || '';
    const needLogo = !prevCachedLogo;
    try {
      const res = hasOut
        ? await callMobileRpcSmart(cfg, 'qmh_mobile_sync', { p_center_code: session.centerCode, p_pin: session.pin, p_point_logs: toSend }, needLogo)
        : await callMobileRpcSmart(cfg, 'qmh_mobile_login', { p_center_code: session.centerCode, p_pin: session.pin }, needLogo);
      if (!res || res.ok === false) throw new Error((res && res.error) || 'فشل المزامنة');

      if (hasOut) {
        const sentIds = new Set(toSend.map((x) => x.id));
        pending.pointLogs = pending.pointLogs.filter((x) => !sentIds.has(x.id));
      }

      if (res.centerMeta) {
        // الحفاظ على الشعار المحفوظ محلياً عندما لا يُعاد إرساله من الخادم توفيراً لباقة 5GB
        if (!res.centerMeta.logo && prevCachedLogo) res.centerMeta.logo = prevCachedLogo;
        session.centerMeta = res.centerMeta;
        if (session.role !== 'parent') {
          session.criteria = filterCriteriaForSession(res.centerMeta.pointCriteria || [], session.role, session.jobTitle);
        }
      }
      if (Array.isArray(res.classes)) session.classes = res.classes;
      if (Array.isArray(res.students)) session.students = res.students;
      if (Array.isArray(res.pointLogs)) {
        const pMap = new Map(res.pointLogs.map((x) => [x.id, x]));
        pending.pointLogs.forEach((x) => pMap.set(x.id, x));
        session.pointLogs = Array.from(pMap.values());
      }
      session.lastSyncAt = res.serverTime || new Date().toISOString();
      persistLocal();

      const afterFp = getMobileSessionFingerprint();
      if (beforeFp !== afterFp || showMsg) {
        if (!isMobileAdmin()) applyMobileDateRestriction();
        applyMobileHeaderBranding();
        populateMobileClassSelect();
        if (isMobileUserInteracting() && !showMsg) pendingMobileRender = true;
        else renderMobileActiveView();
      }

      if (showMsg) toast('تمت المزامنة وجلب أحدث النقاط ✓');
    } catch (err) {
      if (showMsg) toast('تعذر المزامنة: ' + err.message);
    } finally {
      isSyncing = false;
      updateSyncPill();
      if (syncQueuedAfterCurrent) {
        syncQueuedAfterCurrent = false;
        setTimeout(() => syncMobileNow(false), 60);
      }
    }
  };

  function setupPwaSw() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
      reg.update().catch(() => {});
    }).catch(() => {});
  }

  window.addEventListener('online', () => { updateSyncPill(); syncMobileNow(false); });
  window.addEventListener('offline', () => updateSyncPill());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && session && navigator.onLine) syncMobileNow(false);
  });
  document.addEventListener('focusout', () => {
    setTimeout(() => {
      if (pendingMobileRender && !isMobileUserInteracting()) {
        pendingMobileRender = false;
        renderMobileActiveView();
      }
    }, 180);
  });

  document.addEventListener('DOMContentLoaded', async () => {
    setupPwaSw();
    const lv = document.getElementById('login-version-badge');
    if (lv) lv.innerHTML = `<i class="fas fa-code-branch"></i> ${APP_VERSION_LABEL}`;
    loadLocalSession();
    const initInfo = await parseQueryParamsAndRecoverPrefs();
    if (session && session.centerCode && session.pin) {
      const cfg = getSavedCloudCfg();
      updateDynamicManifestWithCurrentPrefs(
        session.centerCode, cfg.url, cfg.key, session.pin, session.role,
        (session.centerMeta && session.centerMeta.name) || 'الصعود للقمة',
        (session.centerMeta && session.centerMeta.organization) || '',
        (session.centerMeta && session.centerMeta.gender) || 'boys'
      );
      enterAppView();
      if (navigator.onLine) syncMobileNow(false);
    } else if (initInfo && initInfo.hasCompleteAutoLogin && navigator.onLine) {
      // دخول تلقائي فوري عند فتح الرابط أو أيقونة الشاشة الرئيسية لأول مرة ببيانات مكتملة
      handleMobileLogin();
    }
  });
})();
