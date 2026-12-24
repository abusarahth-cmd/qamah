/**
 * ============================================================================
 * Qamah Mobile PWA v3 — تطبيق الصعود للقمة للمعلمين ومنسوبي المدرسة وأولياء الأمور
 * - للموظفين (معلم، وكيل، موجه، رائد نشاط، مدير):
 *   * يرى فقط الصفوف والفصول المسندة له
 *   * يتقيد باليوم الحالي فقط (لا يستطيع الرجوع ليوم سابق ولا يوم قادم)
 *   * تظهر له فقط قواعد التميز الإيجابية والسلبية المصرح بها لصفته الوظيفية
 *   * تحديث مباشر وفوري لمجموع نقاط الطالب ولشاشة التميز بالمدرسة كل 3 ثوانٍ
 * - لولي الأمر (اطلاع فقط):
 *   * يظهر له فقط المجموع الكلي لنقاط الطالب
 *   * إذا لديه أكثر من ابن بنفس رقم الجوال يظهر له جميع أبنائه تلقائياً
 * ============================================================================
 */
(function () {
  'use strict';

  const APP_VERSION_LABEL = 'الإصدار 3 (v3)';
  const SESSION_KEY = 'qamah_mobile_session_v1';
  const SAVED_CREDS_KEY = 'qamah_mobile_saved_creds_v1';
  const PENDING_KEY = 'qamah_mobile_pending_v1';
  const CLOUD_CFG_KEY = 'qamah_mobile_cloud_cfg_v1';

  const JOB_TITLE_LABELS = {
    teacher: 'معلم',
    deputy: 'وكيل',
    counselor: 'موجه',
    activity_leader: 'رائد نشاط',
    principal: 'مدير'
  };

  let session = null;
  let pending = { pointLogs: [] };
  let activeTab = 'evaluate';
  let isSyncing = false;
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
    toast._t = setTimeout(() => { el.style.display = 'none'; }, 3000);
  }

  function getSavedCloudCfg() {
    try {
      const saved = JSON.parse(localStorage.getItem(CLOUD_CFG_KEY) || '{}');
      return {
        url: (saved.url || '').trim().replace(/\/+$/, ''),
        key: (saved.key || '').trim()
      };
    } catch (e) {
      return { url: '', key: '' };
    }
  }

  function saveCloudCfg(url, key) {
    localStorage.setItem(CLOUD_CFG_KEY, JSON.stringify({
      url: String(url || '').trim().replace(/\/+$/, ''),
      key: String(key || '').trim()
    }));
  }

  function loadSavedCreds() {
    try { const raw = localStorage.getItem(SAVED_CREDS_KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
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
    const timeoutId = controller ? setTimeout(() => controller.abort(), 9000) : null;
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

  function parseQueryParams() {
    const q = new URLSearchParams(window.location.search);
    const c = q.get('c'), u = q.get('u'), k = q.get('k'), p = q.get('p');
    const pn = q.get('pn'), on = q.get('on'), roleHint = q.get('role');
    if (u && k) saveCloudCfg(u, k);
    if (c) document.getElementById('inp-center-code').value = c.toUpperCase();
    if (p) document.getElementById('inp-pin').value = p;

    const loginView = document.getElementById('login-view');
    const btnLogin = document.getElementById('btn-login');
    const subEl = document.getElementById('login-subtitle');
    if (roleHint === 'parent') {
      if (loginView) loginView.classList.add('login-parent-theme');
      if (subEl) subEl.textContent = on ? `${on} — بوابة ولي الأمر` : 'بوابة ولي الأمر — متابعة مجموع نقاط الأبناء';
      if (btnLogin) btnLogin.innerHTML = '<i class="fas fa-sign-in-alt"></i> دخول لعرض نقاط أبنائي';
    } else if (pn || on) {
      const titleEl = document.getElementById('login-program-title');
      if (titleEl && pn) { titleEl.textContent = pn; document.title = pn; }
      if (subEl && on) subEl.textContent = on;
    }

    applySavedCredsToLoginForm();
    const cfg = getSavedCloudCfg();
    document.getElementById('inp-cloud-url').value = cfg.url;
    document.getElementById('inp-cloud-key').value = cfg.key;
    if (!cfg.url || !cfg.key) {
      document.getElementById('cloud-advanced-box').classList.remove('hidden');
    }
  }

  function filterCriteriaForSession(allCriteria, role, jobTitle) {
    const list = Array.isArray(allCriteria) ? allCriteria : [];
    if (role === 'admin') return list;
    if (jobTitle === 'teacher') {
      return list.filter((c) => (c.visibility || 'all') === 'all');
    }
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

      const remCb = document.getElementById('chk-remember-mobile');
      if (!remCb || remCb.checked) {
        localStorage.setItem(SAVED_CREDS_KEY, JSON.stringify({
          centerCode, pin,
          userName: session.userName,
          programTitle: (session.centerMeta && session.centerMeta.name) || 'الصعود للقمة',
          schoolName: (session.centerMeta && session.centerMeta.organization) || '',
          logo: (session.centerMeta && session.centerMeta.logo) || ''
        }));
      } else {
        localStorage.removeItem(SAVED_CREDS_KEY);
      }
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
    document.body.classList.toggle('role-parent', isParent);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', isParent ? '#4c1d95' : '#1e3a8a');

    const progName = (session.centerMeta && session.centerMeta.name) || 'الصعود للقمة';
    const schoolName = (session.centerMeta && session.centerMeta.organization) || 'المدرسة';
    document.title = isParent ? `${progName} — بوابة ولي الأمر` : `${progName} — ${schoolName}`;
    document.getElementById('m-user-title').textContent = progName;
    document.getElementById('m-center-title').textContent = isParent ? `${schoolName} — بوابة ولي الأمر` : schoolName;
    if (session.centerMeta && session.centerMeta.logo) document.getElementById('m-logo').src = session.centerMeta.logo;

    const rolePill = document.getElementById('m-role-pill');
    if (rolePill) {
      if (isParent) {
        const cnt = (session.students || []).length;
        rolePill.innerHTML = `<i class="fas fa-user-friends"></i> ولي الأمر (${cnt === 1 ? 'ابن واحد' : cnt + ' أبناء'}) • اطلاع فقط`;
      } else if (session.role === 'admin') {
        rolePill.innerHTML = `<i class="fas fa-user-shield"></i> المشرف العام: ${esc(session.userName)}`;
      } else {
        const jtLabel = JOB_TITLE_LABELS[session.jobTitle] || 'معلم';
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
    const classes = session.classes || [];
    let html = '';
    if (classes.length > 1) html += '<option value="all">جميع الصفوف والفصول المسندة</option>';
    html += classes.map((c) => `<option value="${esc(c.id)}">${esc(c.grade)} — فصل ${esc(c.className)}</option>`).join('');
    if (!html) html = '<option value="">لا توجد فصول مسندة بعد</option>';
    sel.innerHTML = html;
    if (prev && Array.from(sel.options).some((o) => o.value === prev)) sel.value = prev;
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
    return getActivePointLogs().reduce((sum, p) => sum + (p.studentId === stId ? (Number(p.points) || 0) : 0), 0);
  }

  function getSelectedClassStudents() {
    const cId = document.getElementById('m-class-select').value;
    const q = ((document.getElementById('m-std-search') && document.getElementById('m-std-search').value) || '').trim().toLowerCase();
    return (session.students || []).filter((s) => {
      if (cId && cId !== 'all' && s.classId !== cId) return false;
      if (q && !`${s.name} ${s.grade || ''} ${s.className || ''}`.toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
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
    const sons = session.students || [];

    const notice = `
      <div style="background:#f5f3ff;border:1.5px solid #c4b5fd;border-radius:0.9rem;padding:0.7rem 0.9rem;margin-bottom:0.85rem;font-size:0.82rem;color:#4c1d95;font-weight:700;text-align:center;">
        <i class="fas fa-eye" style="color:#6d28d9;"></i>
        بوابة ولي الأمر (للاطلاع فقط) — يعرض المجموع الكلي لنقاط ${sons.length > 1 ? 'جميع أبنائكم' : 'ابنكم'} بتحديث مباشر
      </div>`;

    if (sons.length === 0) {
      wrap.innerHTML = notice + '<div class="student-card" style="text-align:center;color:var(--muted);padding:1.5rem;">لا يوجد طلاب مرتبطون برقم الجوال هذا حالياً.</div>';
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
  // 2. شاشة التقييم (المعلم، الوكيل، الموجه، رائد النشاط، المدير — اليوم الحالي فقط)
  // =========================================================================
  window.renderMobileEvaluate = function () {
    const date = getEffectiveMobileDate();
    const list = getSelectedClassStudents();
    const wrap = document.getElementById('m-evaluate-list');
    if (!wrap) return;

    const rules = session.criteria || [];
    const jtLabel = JOB_TITLE_LABELS[session.jobTitle] || 'معلم';

    const banner = `
      <div style="background:#eff6ff;border:1.5px solid #bfdbfe;border-radius:0.85rem;padding:0.65rem 0.85rem;margin-bottom:0.75rem;font-size:0.8rem;color:#1e3a8a;font-weight:700;">
        <i class="fas fa-star" style="color:#d97706;"></i>
        تقييم طلاب اليوم (<strong>${esc(formatHijriDate(date, true))}</strong>) — الصفة: <strong>${esc(jtLabel)}</strong>. تتعدل نقاط الطالب وشاشة التميز فوراً عند الإضافة أو الخصم.
      </div>`;

    if (list.length === 0) {
      wrap.innerHTML = banner + '<div class="student-card" style="text-align:center;color:var(--muted);padding:1.4rem;">لا يوجد طلاب في الفصول المسندة.</div>';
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
            const canDel = p.recordedBy === session.userName || isMobileAdmin();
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
            <select id="mrule-${esc(st.id)}" class="m-input" style="flex:1;">${ruleOpts}</select>
            <button type="button" onclick="mApplyRule('${esc(st.id)}')" style="padding:0.54rem 0.9rem;border-radius:0.65rem;border:none;background:linear-gradient(135deg,#1e3a8a,#1d4ed8);color:#fff;font-weight:800;font-size:0.84rem;cursor:pointer;white-space:nowrap;">اعتماد</button>
          </div>
        </div>`;
    }).join('');
  };

  window.mApplyRule = function (stId) {
    if (!session || session.role === 'parent') return;
    const date = getEffectiveMobileDate();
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

    session.pointLogs.push(entry);
    pending.pointLogs.push(entry);
    persistLocal();
    renderMobileEvaluate();
    toast(`✓ ${st.name}: ${pts >= 0 ? '+' + pts : pts} (${rule.name})`);
    syncMobileNow(false);
  };

  window.mRevokePoint = function (logId) {
    if (!session || session.role === 'parent') return;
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
      wrap.innerHTML = '<div class="student-card" style="text-align:center;color:var(--muted);">لا يوجد طلاب.</div>';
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
  // 4. المزامنة السحابية التلقائية الفورية كل 3 ثوانٍ
  // =========================================================================
  function updateSyncPill() {
    const btn = document.getElementById('m-sync-btn');
    const txt = document.getElementById('m-sync-text');
    if (!btn || !txt) return;
    const cnt = pending.pointLogs.length;
    btn.classList.remove('pending', 'offline');
    if (!navigator.onLine) { btn.classList.add('offline'); txt.textContent = cnt > 0 ? `أوفلاين (${cnt})` : 'أوفلاين'; }
    else if (isSyncing) { txt.textContent = 'مزامنة...'; }
    else if (cnt > 0) { btn.classList.add('pending'); txt.textContent = `معلق (${cnt})`; }
    else { txt.textContent = 'متزامن ✓'; }
  }

  function startMobileAutoSyncLoop() {
    if (mobileSyncInterval) clearInterval(mobileSyncInterval);
    mobileSyncInterval = setInterval(() => {
      if (session && navigator.onLine && !isSyncing) syncMobileNow(false);
    }, 3000);
  }

  function isMobileUserTyping() {
    const ae = document.activeElement;
    if (!ae) return false;
    const tag = (ae.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA';
  }

  window.syncMobileNow = async function (showMsg) {
    if (!session || isSyncing) return;
    if (!navigator.onLine) { if (showMsg) toast('لا يوجد إنترنت — محفوظ محلياً'); updateSyncPill(); return; }
    const cfg = getSavedCloudCfg();
    if (!cfg.url || !cfg.key) return;
    isSyncing = true;
    if (showMsg || pending.pointLogs.length > 0) updateSyncPill();

    const toSend = session.role === 'parent' ? [] : pending.pointLogs.slice();
    const hasOut = session.role !== 'parent' && toSend.length > 0;
    try {
      const res = hasOut
        ? await callRpc(cfg.url, cfg.key, 'qmh_mobile_sync', { p_center_code: session.centerCode, p_pin: session.pin, p_point_logs: toSend })
        : await callRpc(cfg.url, cfg.key, 'qmh_mobile_login', { p_center_code: session.centerCode, p_pin: session.pin });
      if (!res || res.ok === false) throw new Error((res && res.error) || 'فشل المزامنة');

      if (hasOut) {
        const sentIds = new Set(toSend.map((x) => x.id));
        pending.pointLogs = pending.pointLogs.filter((x) => !sentIds.has(x.id));
      }

      if (res.centerMeta) {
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

      if (!isMobileAdmin()) applyMobileDateRestriction();
      applyMobileHeaderBranding();
      populateMobileClassSelect();
      if (isMobileUserTyping() && !showMsg) pendingMobileRender = true;
      else renderMobileActiveView();

      if (showMsg) toast('تمت المزامنة وجلب أحدث النقاط ✓');
    } catch (err) {
      if (showMsg) toast('تعذر المزامنة: ' + err.message);
    } finally {
      isSyncing = false;
      updateSyncPill();
    }
  };

  function setupPwaSw() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
  }

  window.addEventListener('online', () => { updateSyncPill(); syncMobileNow(false); });
  window.addEventListener('offline', () => updateSyncPill());
  document.addEventListener('focusout', () => {
    setTimeout(() => {
      if (pendingMobileRender && !isMobileUserTyping()) {
        pendingMobileRender = false;
        renderMobileActiveView();
      }
    }, 150);
  });

  document.addEventListener('DOMContentLoaded', () => {
    setupPwaSw();
    const lv = document.getElementById('login-version-badge');
    if (lv) lv.innerHTML = `<i class="fas fa-code-branch"></i> ${APP_VERSION_LABEL}`;
    loadLocalSession();
    parseQueryParams();
    if (session && session.centerCode && session.pin) {
      enterAppView();
      if (navigator.onLine) syncMobileNow(false);
    }
  });
})();
