/**
 * ============================================================================
 * Qamah Engine v5 — المحرك الشامل لبرنامج الصعود للقمة للتميز الطلابي للمدارس
 * - استيراد طلاب متوافق مع نظام نور (الاسم، الهوية، الصف، الفصل، جوال ولي الأمر)
 * - إدارة المعلمين والمنسوبين (معلم، وكيل، موجه، رائد نشاط، مدير) وإسناد متعدد للصفوف والفصول
 * - قواعد التميز الإيجابية (+) والسلبية (-) مع صلاحية الظهور (الجميع / الإدارة والتوجيه)
 * - تبويب نقاط التميز الخاص بالمشرف العام (اطلاع وتعديل والرجوع لأيام سابقة وقادمة)
 * - شاشة التميز التفاعلية المباشرة (أوائل 20 طالب + عرض ملء الشاشة + تصغير للقوائم)
 * - إجبار السحابة الخاصة لكل مدرسة (Supabase) + تعدد أجهزة المشرف (حتى 3 أجهزة)
 * ============================================================================
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'qamah_app_data_v1';
  const TERMS_KEY = 'qamah_terms_accepted_v1';
  const SAVED_DESKTOP_PINS_KEY = 'qamah_desktop_saved_pins_v1';
  const MOBILE_PORTAL_URL = 'https://abusarahth-cmd.github.io/qamah/';

  const JOB_TITLES = {
    teacher: { label: 'معلم', labelGirls: 'معلمة', badge: 'badge-info', icon: 'fa-chalkboard-teacher' },
    deputy: { label: 'وكيل', labelGirls: 'وكيلة', badge: 'badge-purple', icon: 'fa-user-tie' },
    counselor: { label: 'موجه', labelGirls: 'موجهة', badge: 'badge-success', icon: 'fa-compass' },
    activity_leader: { label: 'رائد نشاط', labelGirls: 'رائدة نشاط', badge: 'badge-warning', icon: 'fa-running' },
    principal: { label: 'مدير', labelGirls: 'مديرة', badge: 'badge-gold', icon: 'fa-user-shield' }
  };

  let lastUpdaterState = null;
  const originalTextNodeMap = new WeakMap();
  const originalPlaceholderMap = new WeakMap();

  function isGirlsMode() {
    return Boolean(appData && appData.center && appData.center.gender === 'girls');
  }

  function getGenderTerms() {
    const g = isGirlsMode();
    return {
      isGirls: g,
      student: g ? 'طالبة' : 'طالب',
      studentAcc: g ? 'طالبةً' : 'طالباً',
      theStudent: g ? 'الطالبة' : 'الطالب',
      forStudent: g ? 'للطالبة' : 'للطالب',
      students: g ? 'طالبات' : 'طلاب',
      theStudents: g ? 'الطالبات' : 'الطلاب',
      teacher: g ? 'معلمة' : 'معلم',
      theTeacher: g ? 'المعلمة' : 'المعلم',
      teachers: g ? 'معلمات' : 'معلمون',
      theTeachers: g ? 'المعلمات' : 'المعلمون',
      theTeachersGen: g ? 'المعلمات' : 'المعلمين',
      staff: g ? 'موظفة' : 'موظف',
      theStaff: g ? 'الموظفة' : 'الموظف',
      theStaffPlural: g ? 'المنسوبات' : 'المنسوبون',
      theStaffPluralGen: g ? 'المنسوبات' : 'المنسوبين',
      supervisor: g ? 'المشرفة العامة' : 'المشرف العام',
      topLabel: g ? 'المتصدرة' : 'المتصدر',
      knights: g ? 'فارسات التميز' : 'فرسان التميز',
      champion: g ? 'فارسة القمة' : 'فارس القمة',
      son: g ? 'ابنة' : 'ابن',
      sons: g ? 'بنات' : 'أبناء',
      yourSon: g ? 'ابنتكم' : 'ابنكم',
      yourSons: g ? 'بناتكم' : 'أبنائكم',
      siblings: g ? 'الأخوات' : 'الإخوة',
      sectionLabel: g ? 'قسم البنات' : 'قسم البنين',
      allRolesList: g ? 'معلمة، وكيلة، موجهة، رائدة نشاط، مديرة' : 'معلم، وكيل، موجه، رائد نشاط، مدير',
      leadershipRolesList: g ? 'وكيلة، موجهة، رائدة نشاط، مديرة' : 'وكيل، موجه، رائد نشاط، مدير'
    };
  }

  const FEMINIZE_PHRASES = [
    ['نظام التميز السلوكي والطلابي التفاعلي للمدارس', 'نظام التميز السلوكي للطالبات التفاعلي للمدارس'],
    ['نظام التميز الطلابي والمدرسي', 'نظام التميز للطالبات والمدارس'],
    ['نظام التميز الطلابي للمدارس', 'نظام التميز للطالبات للمدارس'],
    ['المعلمون ومنسوبو المدرسة', 'المعلمات ومنسوبات المدرسة'],
    ['المعلمين ومنسوبي المدرسة', 'المعلمات ومنسوبات المدرسة'],
    ['المعلمون والمنسوبون', 'المعلمات والمنسوبات'],
    ['المعلمين والمنسوبين', 'المعلمات والمنسوبات'],
    ['معلم، وكيل، موجه، رائد نشاط، مدير', 'معلمة، وكيلة، موجهة، رائدة نشاط، مديرة'],
    ['معلم/وكيل/موجه/رائد نشاط/مدير', 'معلمة/وكيلة/موجهة/رائدة نشاط/مديرة'],
    ['وكيل، موجه، رائد نشاط، مدير', 'وكيلة، موجهة، رائدة نشاط، مديرة'],
    ['معلمون وإداريون', 'معلمات وإداريات'],
    ['المعلمون والإداريون', 'المعلمات والإداريات'],
    ['معلم أو إداري', 'معلمة أو إدارية'],
    ['موظف / معلم', 'موظفة / معلمة'],
    ['معلم / موظف', 'معلمة / موظفة'],
    ['الموظف / المعلم', 'الموظفة / المعلمة'],
    ['لأكثر من معلم', 'لأكثر من معلمة'],
    ['فرسان التميز', 'فارسات التميز'],
    ['فارس القمة', 'فارسة القمة'],
    ['جميع طلاب المدرسة', 'جميع طالبات المدرسة'],
    ['أول 30 طالب', 'أول 30 طالبة'],
    ['أوائل 20 طالباً', 'أوائل 20 طالبةً'],
    ['20 طالباً', '20 طالبةً'],
    ['20 طالب', '20 طالبة'],
    ['بيانات الطلاب', 'بيانات الطالبات'],
    ['إجمالي الطلاب', 'إجمالي الطالبات'],
    ['عدد الطلاب', 'عدد الطالبات'],
    ['جميع الطلاب', 'جميع الطالبات'],
    ['اسم الطالب', 'اسم الطالبة'],
    ['إضافة طالب', 'إضافة طالبة'],
    ['طالب محدد', 'طالبة محددة'],
    ['مدير المدرسة', 'مديرة المدرسة'],
    ['المشرف العام', 'المشرفة العامة'],
    ['للمشرف العام', 'للمشرفة العامة'],
    ['بالمشرف العام', 'بالمشرفة العامة'],
    ['للمشرف', 'للمشرفة'],
    ['المشرف', 'المشرفة'],
    ['رائد النشاط', 'رائدة النشاط'],
    ['رائد نشاط', 'رائدة نشاط'],
    ['أكثر من ابن', 'أكثر من ابنة'],
    ['دمج الإخوة', 'دمج الأخوات'],
    ['نقاط ابنه', 'نقاط ابنته'],
    ['نقاط أبنائه', 'نقاط بناته'],
    ['جميع أبنائه', 'جميع بناته'],
    ['أبنائه', 'بناته'],
    ['أبناءه', 'بناته'],
    ['ابنه', 'ابنته'],
    ['أبنائهم', 'بناتهم'],
    ['أبنائكم', 'بناتكم'],
    ['للطالب', 'للطالبة'],
    ['الطالب', 'الطالبة'],
    ['الطلاب', 'الطالبات'],
    ['طالباً', 'طالبةً'],
    ['طلاب', 'طالبات'],
    ['طالب', 'طالبة'],
    ['للمعلمين', 'للمعلمات'],
    ['المعلمون', 'المعلمات'],
    ['المعلمين', 'المعلمات'],
    ['للمعلم', 'للمعلمة'],
    ['المعلم', 'المعلمة'],
    ['معلمون', 'معلمات'],
    ['معلم', 'معلمة'],
    ['الموظفين', 'الموظفات'],
    ['الموظفون', 'الموظفات'],
    ['الموظف', 'الموظفة'],
    ['موظف', 'موظفة'],
    ['المنسوبون', 'المنسوبات'],
    ['المنسوبين', 'المنسوبات'],
    ['والإداريون', 'والإداريات'],
    ['وكيل', 'وكيلة'],
    ['موجه', 'موجهة'],
    ['مدير', 'مديرة'],
    ['المتصدر', 'المتصدرة'],
    ['مسجلون', 'مسجلات'],
    ['يقيّم', 'تقيّم'],
    ['يتقيد', 'تتقيد'],
    ['لا يستطيع', 'لا تستطيع'],
    ['تظهر له', 'تظهر لها'],
    ['لصفته', 'لصفتها'],
    ['لكل منهم', 'لكل منهن'],
    ['أسند لهم', 'أسند لهن'],
    ['أرسل التطبيق لهم', 'أرسل التطبيق لهن']
  ].sort((a, b) => b[0].length - a[0].length);

  const FEMINIZE_MAP = new Map(FEMINIZE_PHRASES);
  const FEMINIZE_REGEX = new RegExp(
    '(?<![\\u0621-\\u064A])(' +
    FEMINIZE_PHRASES.map((p) => p[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') +
    ')(?![\\u0621-\\u064A])',
    'g'
  );

  function feminizeArabicUiText(text) {
    if (!text) return text;
    return String(text).replace(FEMINIZE_REGEX, (m) => FEMINIZE_MAP.get(m) || m);
  }

  function applyGenderTerminologyToDom() {
    const girls = isGirlsMode();
    const skipIds = new Set([
      'set-gender', 'top-center-name', 'top-center-org', 'sidebar-program-name',
      'sidebar-school-name', 'sidebar-role-badge', 'exc-screen-school',
      'dash-leaderboard-tbody', 'dash-classes-summary-tbody', 'dash-recent-logs-tbody',
      'students-tbody', 'teachers-tbody', 'pts-students-tbody', 'pts-recent-logs-tbody',
      'excellence-rules-tbody', 'sr-movements-tbody', 'sr-summary-header',
      'linked-devices-list', 'archives-list-container', 'archive-viewer-content',
      'toast-container', 'cloud-schema-sql-box', 'pts-student-filter', 'cpts-student',
      'std-grade-pills', 'exc-podium-area', 'exc-rest-area', 'pts-student-history-box',
      'wa-preview-message', 'wa-preview-recipients-bar', 'access-qr-body'
    ]);

    function shouldSkipElement(el) {
      if (!el || el.nodeType !== 1) return true;
      const tag = el.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA' || tag === 'IFRAME' || tag === 'TBODY') return true;
      if (el.id && skipIds.has(el.id)) return true;
      if (el.hasAttribute && el.hasAttribute('data-no-gender-flip')) return true;
      return false;
    }

    function walk(node) {
      if (!node) return;
      if (node.nodeType === 3) {
        const val = node.nodeValue;
        if (!val || !val.trim()) return;
        if (!originalTextNodeMap.has(node)) {
          originalTextNodeMap.set(node, val);
        }
        const orig = originalTextNodeMap.get(node);
        const next = girls ? feminizeArabicUiText(orig) : orig;
        if (node.nodeValue !== next) node.nodeValue = next;
        return;
      }
      if (node.nodeType === 1) {
        if (shouldSkipElement(node)) return;
        if (node.tagName === 'INPUT' && node.placeholder) {
          if (!originalPlaceholderMap.has(node)) originalPlaceholderMap.set(node, node.placeholder);
          const origPh = originalPlaceholderMap.get(node);
          const nextPh = girls ? feminizeArabicUiText(origPh) : origPh;
          if (node.placeholder !== nextPh) node.placeholder = nextPh;
          return;
        }
        for (let ch = node.firstChild; ch; ch = ch.nextSibling) {
          walk(ch);
        }
      }
    }

    walk(document.body);
  }

  let currentPrintPreview = {
    title: 'تقرير الصعود للقمة',
    fileBase: 'تقرير_الصعود_للقمة',
    bodyHtml: '',
    landscape: false,
    isRawHtml: false,
    rawHtml: ''
  };

  let currentSession = {
    role: 'admin', // 'admin' | 'staff'
    userId: 'admin',
    userName: 'المشرف العام',
    jobTitle: 'principal',
    allowedClassIds: null
  };
  let selectedLoginRole = 'admin';
  let syncInProgress = false;
  let pendingSyncQueued = false;
  let pendingSyncMasterFlag = false;
  let syncAutoTimer = null;
  let cancelCertSending = false;
  let pendingUiRefresh = false;
  let activeWaPreviewJob = null;
  let activeDialogResolver = null;
  let lastScreenScores = new Map();
  let screenClockTimer = null;
  let activeArchiveId = null;
  let activeArchiveSubTab = 'dashboard';
  let waConnectedFlag = false;
  let cachedSchemaSql = '';

  // =========================================================================
  // 1. بنية البيانات والحفظ التلقائي
  // =========================================================================
  function randomHex(len) {
    const chars = 'abcdef0123456789';
    let out = '';
    for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  function generateCenterCode() {
    return `QMH-${Math.floor(1000 + Math.random() * 9000)}`;
  }

  function generateId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function defaultCriteria() {
    return [
      { id: 'r_pos_1', name: 'المشاركة الفاعلة والتميز الصفي', type: 'positive', points: 5, visibility: 'all', color: '#059669' },
      { id: 'r_pos_2', name: 'الانضباط والمثابرة', type: 'positive', points: 5, visibility: 'all', color: '#1d4ed8' },
      { id: 'r_pos_3', name: 'التعاون والأدب مع الزملاء والمعلمين', type: 'positive', points: 5, visibility: 'all', color: '#0284c7' },
      { id: 'r_pos_4', name: 'التميز في النشاط والمبادرات المدرسية', type: 'positive', points: 10, visibility: 'leadership', color: '#d97706' },
      { id: 'r_pos_5', name: 'القدوة الحسنة والانضباط العام', type: 'positive', points: 10, visibility: 'leadership', color: '#7c3aed' },
      { id: 'r_neg_1', name: 'عدم إحضار الأدوات أو الواجب', type: 'negative', points: -2, visibility: 'all', color: '#dc2626' },
      { id: 'r_neg_2', name: 'الإخلال بهدوء الحصة', type: 'negative', points: -3, visibility: 'all', color: '#dc2626' },
      { id: 'r_neg_3', name: 'مخالفة سلوكية (توجيه وإدارة)', type: 'negative', points: -5, visibility: 'leadership', color: '#991b1b' },
      { id: 'r_neg_4', name: 'التأخر الصباحي المتكرر', type: 'negative', points: -4, visibility: 'leadership', color: '#b91c1c' }
    ];
  }

  function createDefaultData() {
    return {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      center: {
        centerCode: generateCenterCode(),
        syncSecret: randomHex(32),
        name: 'الصعود للقمة',
        organization: 'مدرستي المتميزة',
        gender: 'boys',
        stage: 'elementary',
        generalSupervisor: 'المشرف العام',
        hijriOffset: 0,
        clearedAt: {},
        pin: '2129',
        logo: '',
        mobileUrl: MOBILE_PORTAL_URL,
        cloudUrl: '',
        cloudAnonKey: '',
        cloudVerified: false,
        authorizedDevices: [],
        cloudLicense: null,
        autoSync: true,
        lastSyncAt: null
      },
      circles: [], // الصفوف والفصول { id, grade, className, name }
      teachers: [], // المعلمون والمنسوبون { id, name, phone, jobTitle, pin, classIds, circleIds }
      students: [], // الطلاب { id, name, nationalId, grade, className, classId, circleId, guardianPhone, notes }
      pointCriteria: defaultCriteria(),
      guardianAccounts: {},
      archives: [],
      pointLogs: [],
      syncMeta: { lastServerPullAt: null, pendingCount: 0 }
    };
  }

  let appData = createDefaultData();

  function mergeDefaults(parsed) {
    const def = createDefaultData();
    const merged = Object.assign({}, def, parsed || {});
    merged.center = Object.assign({}, def.center, (parsed && parsed.center) || {});
    if (!merged.center.centerCode) merged.center.centerCode = generateCenterCode();
    if (!merged.center.syncSecret) merged.center.syncSecret = randomHex(32);
    if (!merged.center.pin) merged.center.pin = '2129';
    merged.center.mobileUrl = MOBILE_PORTAL_URL;
    if (!Array.isArray(merged.center.authorizedDevices)) merged.center.authorizedDevices = [];
    if (!Array.isArray(merged.circles)) merged.circles = [];
    if (!Array.isArray(merged.teachers)) merged.teachers = [];
    if (!Array.isArray(merged.students)) merged.students = [];
    if (!Array.isArray(merged.pointCriteria) || merged.pointCriteria.length === 0) {
      merged.pointCriteria = defaultCriteria();
    } else {
      merged.pointCriteria = merged.pointCriteria.map((c) => {
        const pts = Number(c.points) || 5;
        const type = c.type || (pts < 0 ? 'negative' : 'positive');
        return Object.assign({}, c, {
          type,
          points: type === 'negative' ? -Math.abs(pts) : Math.abs(pts),
          visibility: c.visibility === 'leadership' ? 'leadership' : 'all'
        });
      });
    }
    if (!Array.isArray(merged.pointLogs)) merged.pointLogs = [];
    if (!merged.guardianAccounts || typeof merged.guardianAccounts !== 'object' || Array.isArray(merged.guardianAccounts)) {
      merged.guardianAccounts = {};
    }
    if (!Array.isArray(merged.archives)) merged.archives = [];
    merged.syncMeta = Object.assign({}, def.syncMeta, (parsed && parsed.syncMeta) || {});
    return merged;
  }

  function loadArchivesVaultFromDisk() {
    let diskArchives = [];
    try {
      if (typeof require === 'function') {
        const { ipcRenderer } = require('electron');
        const res = ipcRenderer.sendSync('get-archives-vault-sync');
        if (res && res.success && Array.isArray(res.data)) diskArchives = res.data;
      }
    } catch (e) {}
    const mergedMap = new Map();
    diskArchives.forEach((a) => { if (a && a.id) mergedMap.set(a.id, a); });
    (appData.archives || []).forEach((a) => { if (a && a.id && !mergedMap.has(a.id)) mergedMap.set(a.id, a); });
    appData.archives = Array.from(mergedMap.values()).sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''));
  }

  function saveArchivesVaultToDisk() {
    const list = Array.isArray(appData.archives) ? appData.archives : [];
    try {
      if (window.electronAPI && window.electronAPI.saveArchivesVault) {
        window.electronAPI.saveArchivesVault(list);
        return;
      }
    } catch (e) {}
    try { localStorage.setItem('qamah_archives_vault_fallback_v1', JSON.stringify(list)); } catch (e) {}
  }

  function writeActiveDataToLocalStorage() {
    const lightCopy = Object.assign({}, appData, { archives: [] });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lightCopy));
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        appData = mergeDefaults(JSON.parse(raw));
        loadArchivesVaultFromDisk();
        syncGuardianAccountsFromStudents(true);
        return;
      }
    } catch (e) {}
    try {
      if (typeof require === 'function') {
        const { ipcRenderer } = require('electron');
        const res = ipcRenderer.sendSync('get-backup-json-sync');
        if (res && res.success && res.data && res.data.center) {
          appData = mergeDefaults(res.data);
          loadArchivesVaultFromDisk();
          syncGuardianAccountsFromStudents(true);
          writeActiveDataToLocalStorage();
          return;
        }
      }
    } catch (e) {}
    appData = createDefaultData();
    loadArchivesVaultFromDisk();
    saveData(true);
  }

  let bgSyncDebounce = null;
  function saveData(skipAutoSync) {
    appData.updatedAt = new Date().toISOString();
    try { writeActiveDataToLocalStorage(); } catch (e) {}
    try {
      if (window.electronAPI && window.electronAPI.saveBackupJson) {
        window.electronAPI.saveBackupJson(Object.assign({}, appData, { archives: [] }));
      }
    } catch (e) {}
    if (!skipAutoSync && appData.center.autoSync && window.QamahCloud && window.QamahCloud.isCloudReady(appData.center)) {
      if (bgSyncDebounce) clearTimeout(bgSyncDebounce);
      bgSyncDebounce = setTimeout(() => {
        if (navigator.onLine) triggerCloudSync(false, true);
      }, 650);
    }
  }
  window.saveQamahData = saveData;

  // =========================================================================
  // 2. أدوات مساعدة وحساب النقاط والتاريخ الهجري
  // =========================================================================
  function escapeHtml(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function showToast(msg, type) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast ${type || 'info'}`;
    const icon = type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-times-circle' : type === 'warning' ? 'fa-exclamation-triangle' : 'fa-info-circle';
    el.innerHTML = `<i class="fas ${icon}"></i><span>${escapeHtml(msg)}</span>`;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0'; el.style.transform = 'translateY(10px)'; el.style.transition = '0.25s';
      setTimeout(() => el.remove(), 260);
    }, 3400);
  }
  window.showToast = showToast;

  let modalStackZ = 9750;
  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    if (id !== 'modal-app-dialog') {
      const openModals = document.querySelectorAll('.modal-backdrop.open');
      if (openModals.length > 0) {
        modalStackZ = Math.min(11400, modalStackZ + 10);
        el.style.zIndex = String(modalStackZ);
      }
    }
    el.classList.add('open');
  }
  window.openModal = openModal;

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('open');
  }
  window.closeModal = closeModal;

  function appConfirm(message, title) {
    return new Promise((resolve) => {
      activeDialogResolver = resolve;
      document.getElementById('app-dialog-title').textContent = title || 'تأكيد';
      document.getElementById('app-dialog-message').textContent = message || '';
      const inp = document.getElementById('app-dialog-input');
      inp.style.display = 'none'; inp.value = '';
      document.getElementById('app-dialog-cancel').style.display = 'inline-flex';
      openModal('modal-app-dialog');
    });
  }

  window.resolveAppDialog = function (val) {
    closeModal('modal-app-dialog');
    if (typeof activeDialogResolver === 'function') {
      const fn = activeDialogResolver;
      activeDialogResolver = null;
      fn(Boolean(val));
    }
  };

  function toWesternDigits(str) {
    const ar = '٠١٢٣٤٥٦٧٨٩', fa = '۰۱۲۳۴۵۶۷۸۹';
    let out = '';
    const s = String(str === undefined || str === null ? '' : str);
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      const ai = ar.indexOf(ch); if (ai >= 0) { out += String(ai); continue; }
      const fi = fa.indexOf(ch); if (fi >= 0) { out += String(fi); continue; }
      out += ch;
    }
    return out;
  }

  function normalizeSaudiPhone(raw) {
    let d = toWesternDigits(raw).replace(/[^\d]/g, '');
    if (d.startsWith('00966')) d = '0' + d.slice(5);
    else if (d.startsWith('966')) d = '0' + d.slice(3);
    else if (d.length === 9 && d.startsWith('5')) d = '0' + d;
    return d.slice(0, 10);
  }

  function normalizePhoneKey(raw) {
    if (window.QamahCloud && window.QamahCloud.normalizePhoneKey) {
      return window.QamahCloud.normalizePhoneKey(raw);
    }
    const d = normalizeSaudiPhone(raw).replace(/[^\d]/g, '');
    return d.length >= 9 ? d.slice(-9) : d;
  }

  window.enforceDigitsOnly = function (inputEl, maxLen) {
    if (!inputEl) return;
    let d = toWesternDigits(inputEl.value).replace(/[^\d]/g, '');
    if (maxLen) d = d.slice(0, maxLen);
    inputEl.value = d;
  };

  function copyTextQuick(text, msg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(msg || 'تم النسخ ✓', 'success')).catch(() => {});
    } else {
      try {
        const ta = document.createElement('textarea'); ta.value = text;
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
        showToast(msg || 'تم النسخ ✓', 'success');
      } catch (e) {}
    }
  }
  window.copyTextQuick = copyTextQuick;

  function formatArabicWeekday(dateStr) {
    if (!dateStr) return '---';
    const d = new Date(`${dateStr}T12:00:00`);
    if (isNaN(d.getTime())) return '---';
    return ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'][d.getDay()] || '---';
  }

  function formatHijriDate(isoDateStr, includeWeekday) {
    if (!isoDateStr) return '---';
    const d = new Date(`${isoDateStr}T12:00:00`);
    if (isNaN(d.getTime())) return isoDateStr;
    const offset = Number((appData && appData.center && appData.center.hijriOffset) || 0) || 0;
    const shifted = new Date(d.getTime() + offset * 86400000);
    const weekday = formatArabicWeekday(isoDateStr);
    let hStr = isoDateStr;
    try {
      const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(shifted);
      const get = (t) => (parts.find((p) => p.type === t) || {}).value;
      const hd = get('day'), hm = get('month'), hy = get('year');
      if (hd && hm && hy) hStr = `${hd} / ${hm} / ${hy}هـ`;
    } catch (e) {}
    return includeWeekday !== false ? `${weekday} ${hStr}` : hStr;
  }

  window.generateUniquePin = function () {
    const used = new Set([String(appData.center.pin || '2129')]);
    (appData.teachers || []).forEach((t) => { if (t.pin) used.add(String(t.pin)); });
    Object.values(appData.guardianAccounts || {}).forEach((g) => { if (g && g.pin) used.add(String(g.pin)); });
    for (let i = 0; i < 400; i++) {
      const pin = String(Math.floor(1000 + Math.random() * 9000));
      if (!used.has(pin)) return pin;
    }
    return String(Math.floor(10000 + Math.random() * 89999));
  };

  function syncGuardianAccountsFromStudents(silent) {
    let changed = false;
    if (!appData.guardianAccounts || typeof appData.guardianAccounts !== 'object') appData.guardianAccounts = {};
    (appData.students || []).forEach((st) => {
      const key = normalizePhoneKey(st.guardianPhone);
      if (!key) return;
      if (!appData.guardianAccounts[key] || !appData.guardianAccounts[key].pin) {
        appData.guardianAccounts[key] = {
          phoneKey: key,
          phone: normalizeSaudiPhone(st.guardianPhone),
          pin: window.generateUniquePin(),
          createdAt: new Date().toISOString()
        };
        changed = true;
      } else if (st.guardianPhone) {
        appData.guardianAccounts[key].phone = normalizeSaudiPhone(st.guardianPhone);
      }
    });
    if (changed && !silent) saveData();
  }

  function ensureClassExists(grade, className) {
    const g = String(grade || '').trim() || 'عام';
    const c = toWesternDigits(String(className || '').trim()).replace(/^فصل\s*/i, '').trim() || '1';
    const fullName = `${g} - فصل ${c}`;
    let existing = (appData.circles || []).find((x) => x.grade === g && x.className === c);
    if (!existing) {
      existing = { id: generateId('cls'), grade: g, className: c, name: fullName, active: true };
      appData.circles.push(existing);
    }
    return existing;
  }

  function getClassById(id) {
    return (appData.circles || []).find((c) => c.id === id) || null;
  }

  function getStudentClassLabel(st) {
    if (!st) return '---';
    if (st.grade && st.className) return `${st.grade} / ${st.className}`;
    const cls = getClassById(st.classId || st.circleId);
    return cls ? `${cls.grade} / ${cls.className}` : (st.grade || 'غير محدد');
  }

  function getActivePointLogs() {
    const validStudentIds = new Set((appData.students || []).map((s) => s.id));
    const all = appData.pointLogs || [];
    const revoked = new Set();
    all.forEach((p) => {
      if (p && typeof p.note === 'string' && p.note.startsWith('REV:')) revoked.add(p.note.slice(4));
    });
    return all.filter((p) => {
      if (!p || !p.id) return false;
      if (typeof p.note === 'string' && p.note.startsWith('REV:')) return false;
      if (revoked.has(p.id)) return false;
      if (validStudentIds.size > 0 && !validStudentIds.has(p.studentId)) return false;
      return true;
    });
  }

  function getStudentPointStats(studentId, fromDate, toDate) {
    const active = getActivePointLogs();
    let positive = 0, negative = 0, count = 0;
    for (let i = 0; i < active.length; i++) {
      const p = active[i];
      if (p.studentId !== studentId) continue;
      if (fromDate && p.date && p.date < fromDate) continue;
      if (toDate && p.date && p.date > toDate) continue;
      const val = Number(p.points) || 0;
      if (val >= 0) positive += val;
      else negative += val;
      count++;
    }
    return { positive, negative, net: positive + negative, count };
  }

  function getJobTitleMeta(code) {
    const base = JOB_TITLES[code] || JOB_TITLES.teacher;
    return {
      label: isGirlsMode() ? base.labelGirls : base.label,
      badge: base.badge,
      icon: base.icon
    };
  }

  window.toggleRowSelection = function (selector, checked) {
    document.querySelectorAll(selector).forEach((cb) => { cb.checked = checked; });
  };

  // =========================================================================
  // 3. الاتفاقية وشاشة الدخول وتعدد أجهزة المشرف وإجبار السحابة الخاصة
  // =========================================================================
  function getSavedDesktopPins() {
    try { return JSON.parse(localStorage.getItem(SAVED_DESKTOP_PINS_KEY) || '{}') || {}; } catch (e) { return {}; }
  }

  function applySavedDesktopPinForRole(role) {
    const pins = getSavedDesktopPins();
    const inp = document.getElementById('unlock-pin-input');
    const clearBtn = document.getElementById('btn-clear-saved-pin');
    const saved = pins[role] || '';
    if (inp) inp.value = saved;
    if (clearBtn) clearBtn.style.display = saved ? 'inline-block' : 'none';
  }

  window.clearSavedDesktopPin = function () {
    const pins = getSavedDesktopPins();
    delete pins[selectedLoginRole];
    localStorage.setItem(SAVED_DESKTOP_PINS_KEY, JSON.stringify(pins));
    const inp = document.getElementById('unlock-pin-input');
    if (inp) { inp.value = ''; inp.focus(); }
    const clearBtn = document.getElementById('btn-clear-saved-pin');
    if (clearBtn) clearBtn.style.display = 'none';
    showToast('تم مسح الرقم السري المحفوظ', 'info');
  };

  function initTermsAndLock() {
    const accepted = localStorage.getItem(TERMS_KEY) === 'true';
    const termsEl = document.getElementById('terms-screen');
    const lockEl = document.getElementById('lock-screen');
    if (accepted) {
      document.documentElement.classList.add('terms-accepted');
      if (termsEl) termsEl.classList.add('hidden');
    } else {
      document.documentElement.classList.remove('terms-accepted');
      if (termsEl) termsEl.classList.remove('hidden');
    }
    if (lockEl) {
      lockEl.classList.remove('hidden');
      const sub = document.getElementById('lock-center-subtitle');
      if (sub) sub.textContent = appData.center.organization || appData.center.name || 'نظام التميز الطلابي للمدارس';
      const logoImg = document.getElementById('lock-logo-img');
      if (logoImg && appData.center.logo) logoImg.src = appData.center.logo;
      applySavedDesktopPinForRole('admin');
    }
  }

  window.acceptTermsAndProceed = function () {
    localStorage.setItem(TERMS_KEY, 'true');
    document.documentElement.classList.add('terms-accepted');
    const termsEl = document.getElementById('terms-screen');
    if (termsEl) termsEl.classList.add('hidden');
    const inp = document.getElementById('unlock-pin-input');
    if (inp) inp.focus();
  };

  window.selectLoginRole = function (role) {
    selectedLoginRole = role;
    ['admin', 'multidevice', 'staff'].forEach((r) => {
      const btn = document.getElementById(`role-btn-${r}`);
      if (btn) btn.classList.toggle('active', r === role);
    });
    const localPane = document.getElementById('login-panel-local');
    const mdPane = document.getElementById('login-panel-multidevice');
    if (localPane) localPane.style.display = role === 'multidevice' ? 'none' : 'block';
    if (mdPane) mdPane.style.display = role === 'multidevice' ? 'block' : 'none';

    const hint = document.getElementById('login-role-hint');
    if (hint) {
      hint.textContent = role === 'admin'
        ? 'أدخل الرقم السري للمشرف العام (الافتراضي لأول مرة: 2129)'
        : 'أدخل الرقم السري الخاص بالمعلم أو الموظف';
    }
    const err = document.getElementById('lock-error');
    if (err) err.style.display = 'none';
    if (role !== 'multidevice') {
      applySavedDesktopPinForRole(role);
      const inp = document.getElementById('unlock-pin-input');
      if (inp) inp.focus();
    } else {
      const codeEl = document.getElementById('md-join-code-input');
      if (codeEl) codeEl.focus();
    }
  };

  window.unlockApp = function () {
    const inp = document.getElementById('unlock-pin-input');
    const err = document.getElementById('lock-error');
    const entered = String((inp && inp.value) || '').trim();
    if (!entered) {
      if (err) { err.textContent = 'يرجى إدخال الرقم السري'; err.style.display = 'block'; }
      return;
    }

    if (selectedLoginRole === 'admin') {
      if (entered !== String(appData.center.pin || '2129')) {
        if (err) { err.textContent = 'الرقم السري للمشرف العام غير صحيح!'; err.style.display = 'block'; }
        return;
      }
      currentSession = {
        role: 'admin',
        userId: 'admin',
        userName: appData.center.generalSupervisor || 'المشرف العام',
        jobTitle: 'principal',
        allowedClassIds: null
      };
    } else {
      const staff = (appData.teachers || []).find((t) => String(t.pin).trim() === entered);
      if (!staff) {
        if (err) { err.textContent = 'الرقم السري غير صحيح!'; err.style.display = 'block'; }
        return;
      }
      const cIds = Array.isArray(staff.classIds) ? staff.classIds : (Array.isArray(staff.circleIds) ? staff.circleIds : []);
      currentSession = {
        role: 'staff',
        userId: staff.id,
        userName: `${getJobTitleMeta(staff.jobTitle).label}: ${staff.name}`,
        jobTitle: staff.jobTitle || 'teacher',
        allowedClassIds: cIds
      };
    }

    if (err) err.style.display = 'none';
    const remCb = document.getElementById('remember-desktop-pin-cb');
    const pins = getSavedDesktopPins();
    if (!remCb || remCb.checked) pins[selectedLoginRole] = entered;
    else delete pins[selectedLoginRole];
    localStorage.setItem(SAVED_DESKTOP_PINS_KEY, JSON.stringify(pins));

    if (inp) inp.value = '';
    document.getElementById('lock-screen').classList.add('hidden');

    finishEnterApp();
  };

  window.loginAdminFromAnotherDevice = async function () {
    const rawCode = (document.getElementById('md-join-code-input').value || '').trim();
    const customName = (document.getElementById('md-branch-device-name').value || '').trim();
    const err = document.getElementById('lock-error');
    const btn = document.getElementById('btn-md-login');
    err.style.display = 'none';

    if (!rawCode) {
      err.textContent = 'يرجى لصق كود الربط (QMH1-...) المُرسل من جهاز المشرف الأساسي.';
      err.style.display = 'block';
      return;
    }

    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري التحقق من الكود وربط الجهاز تلقائياً...';
    try {
      const res = await window.QamahCloud.joinWithBranchCode(rawCode, customName);
      if (!res || !res.success) {
        err.textContent = (res && res.message) || 'تعذر الربط بكود الدعوة — تأكد من صحة الكود أو اطلب كوداً جديداً من المشرف الأساسي.';
        err.style.display = 'block';
        return;
      }

      const d = res.data;
      const meta = d.centerMeta || {};
      appData.center.centerCode = d.centerCode || appData.center.centerCode;
      appData.center.syncSecret = d.syncSecret || appData.center.syncSecret;
      appData.center.cloudUrl = res.cloudUrl;
      appData.center.cloudAnonKey = res.cloudAnonKey;
      appData.center.cloudVerified = true;
      appData.center.deviceRole = 'branch';
      appData.center.pin = meta.pin || appData.center.pin || '2129';
      if (meta.primaryDeviceId) appData.center.primaryDeviceId = meta.primaryDeviceId;
      if (meta.name) appData.center.name = meta.name;
      if (meta.organization !== undefined) appData.center.organization = meta.organization;
      if (meta.generalSupervisor) appData.center.generalSupervisor = meta.generalSupervisor;
      if (meta.gender) appData.center.gender = meta.gender;
      if (meta.stage) appData.center.stage = meta.stage;
      if (meta.hijriOffset !== undefined) appData.center.hijriOffset = Number(meta.hijriOffset) || 0;
      if (meta.logo !== undefined) appData.center.logo = meta.logo;
      if (meta.clearedAt) appData.center.clearedAt = meta.clearedAt;
      if (Array.isArray(meta.authorizedDevices)) appData.center.authorizedDevices = meta.authorizedDevices;
      if (meta.license) appData.center.cloudLicense = meta.license;
      if (Array.isArray(meta.pointCriteria) && meta.pointCriteria.length > 0) appData.pointCriteria = meta.pointCriteria;
      if (meta.guardianAccounts && typeof meta.guardianAccounts === 'object') appData.guardianAccounts = meta.guardianAccounts;
      appData.circles = Array.isArray(d.classes) ? d.classes : [];
      appData.teachers = Array.isArray(d.staff) ? d.staff.map((t) => Object.assign({}, t, {
        classIds: Array.isArray(t.classIds) ? t.classIds : (Array.isArray(t.circleIds) ? t.circleIds : []),
        circleIds: Array.isArray(t.classIds) ? t.classIds : (Array.isArray(t.circleIds) ? t.circleIds : [])
      })) : [];
      appData.students = Array.isArray(d.students) ? d.students.map((s) => Object.assign({}, s, {
        classId: s.classId || s.circleId || '',
        circleId: s.classId || s.circleId || ''
      })) : [];
      appData.pointLogs = Array.isArray(d.pointLogs) ? d.pointLogs : [];
      appData.center.lastSyncAt = d.serverTime || new Date().toISOString();

      saveData(true);

      // تطبيق التفعيل المشترك تلقائياً إذا كانت المدرسة مفعلة على السحابة (ضمن حد 3 أجهزة)
      let autoActivated = false;
      if (meta.license && window.LicenseGuard && typeof window.LicenseGuard.applyCloudLicense === 'function') {
        autoActivated = window.LicenseGuard.applyCloudLicense(meta.license, appData.center.centerCode, appData.center.authorizedDevices || []);
      }

      currentSession = {
        role: 'admin',
        userId: 'admin',
        userName: customName || appData.center.generalSupervisor || 'مشرف فرعي',
        jobTitle: 'principal',
        allowedClassIds: null
      };

      const pins = getSavedDesktopPins();
      pins.admin = appData.center.pin;
      localStorage.setItem(SAVED_DESKTOP_PINS_KEY, JSON.stringify(pins));
      document.getElementById('md-join-code-input').value = '';
      document.getElementById('lock-screen').classList.add('hidden');
      finishEnterApp();
      showToast(autoActivated
        ? 'تم ربط جهاز المشرف الفرعي وجلب كافة البيانات وتفعيل النسخة تلقائياً ✓'
        : 'تم ربط جهاز المشرف الفرعي وجلب كافة بيانات المدرسة بنجاح بدون إعدادات ✓', 'success');
    } catch (e) {
      err.textContent = 'خطأ أثناء الربط: ' + (e.message || e);
      err.style.display = 'block';
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-bolt"></i> دخول وربط الجهاز تلقائياً بدون إعدادات';
    }
  };

  function handleDeviceRevokedByPrimary(message) {
    if (syncAutoTimer) { clearInterval(syncAutoTimer); syncAutoTimer = null; }
    // مسح ربط السحابة والبيانات المحلية على هذا الجهاز الفرعي المفصول
    appData.center.cloudUrl = '';
    appData.center.cloudAnonKey = '';
    appData.center.cloudVerified = false;
    appData.center.deviceRole = '';
    appData.center.syncSecret = randomHex(32);
    appData.center.authorizedDevices = [];
    appData.center.primaryDeviceId = '';
    appData.circles = [];
    appData.teachers = [];
    appData.students = [];
    appData.pointLogs = [];
    appData.guardianAccounts = {};
    saveData(true);
    try { localStorage.removeItem(SAVED_DESKTOP_PINS_KEY); } catch (e) {}

    const lockEl = document.getElementById('lock-screen');
    if (lockEl) lockEl.classList.remove('hidden');
    window.selectLoginRole('multidevice');
    const err = document.getElementById('lock-error');
    if (err) {
      err.textContent = message || 'تم فصل وإخراج هذا الجهاز من قبل المشرف الأساسي — للدخول مجدداً اطلب كود ربط جديد من جهاز المشرف الأساسي.';
      err.style.display = 'block';
    }
    showToast('تم فصل وإخراج هذا الجهاز من قبل المشرف الأساسي', 'error');
  }

  function finishEnterApp() {
    applyRoleVisibility();
    applyThemeAndHeader();
    refreshAllUI();
    switchTab('dashboard');

    if (window.LicenseGuard && typeof window.LicenseGuard.evaluate === 'function') {
      const st = window.LicenseGuard.evaluate();
      if (st && st.isLocked) window.LicenseGuard.openActivationModal(false);
    }

    // إجبار إنشاء/ربط السحابة الخاصة بالمدرسة إذا لم تُربط بعد
    checkMandatoryPrivateCloudGate('dashboard');
    startAutoSyncLoop();
  }

  function checkMandatoryPrivateCloudGate(targetTab) {
    const gate = document.getElementById('mandatory-cloud-gate');
    if (!gate) return false;
    const exemptTabs = ['settings', 'subscription', 'user-guide'];
    const ready = window.QamahCloud && window.QamahCloud.isCloudReady(appData.center);
    if (ready) {
      gate.classList.remove('open');
      return false;
    }
    if (exemptTabs.includes(targetTab)) {
      gate.classList.remove('open');
      return false;
    }
    const uEl = document.getElementById('gate-cloud-url');
    const kEl = document.getElementById('gate-cloud-key');
    if (uEl && !uEl.value && appData.center.cloudUrl) uEl.value = appData.center.cloudUrl;
    if (kEl && !kEl.value && appData.center.cloudAnonKey) kEl.value = appData.center.cloudAnonKey;
    gate.classList.add('open');
    return true;
  }

  window.openTabFromCloudGate = function (tabId) {
    const gate = document.getElementById('mandatory-cloud-gate');
    if (gate) gate.classList.remove('open');
    switchTab(tabId);
  };

  window.switchToMultiDeviceLoginFromGate = function () {
    const gate = document.getElementById('mandatory-cloud-gate');
    if (gate) gate.classList.remove('open');
    window.lockApp();
    window.selectLoginRole('multidevice');
  };

  window.saveMandatoryCloudFromGate = async function () {
    const url = (document.getElementById('gate-cloud-url').value || '').trim().replace(/\/+$/, '');
    const key = (document.getElementById('gate-cloud-key').value || '').trim();
    const fb = document.getElementById('gate-cloud-feedback');
    const btn = document.getElementById('btn-gate-save-cloud');
    fb.style.display = 'block';
    fb.style.background = '#eff6ff'; fb.style.color = '#1e40af'; fb.style.border = '1px solid #bfdbfe';
    fb.textContent = '⏳ جاري اختبار الاتصال بسحابة المدرسة والتحقق من جداول الصعود للقمة...';
    btn.disabled = true;

    try {
      const testRes = await window.QamahCloud.testCloudConnection(url, key);
      if (!testRes.ok) {
        fb.style.background = '#fef2f2'; fb.style.color = '#991b1b'; fb.style.border = '1px solid #fecaca';
        fb.textContent = '✗ ' + testRes.message;
        return;
      }
      appData.center.cloudUrl = url;
      appData.center.cloudAnonKey = key;
      appData.center.cloudVerified = true;
      if (!appData.center.deviceRole) appData.center.deviceRole = 'primary';
      const myDevGate = (window.LicenseGuard && window.LicenseGuard.getDeviceId()) || '';
      if (myDevGate && !appData.center.primaryDeviceId) appData.center.primaryDeviceId = myDevGate;
      saveData(true);

      const syncRes = await triggerCloudSync(false, true);
      if (syncRes && syncRes.success) {
        fb.style.background = '#ecfdf5'; fb.style.color = '#065f46'; fb.style.border = '1px solid #86efac';
        fb.textContent = '✓ تم ربط سحابة المدرسة الخاصة بنجاح! جاري فتح البرنامج...';
        setTimeout(() => {
          document.getElementById('mandatory-cloud-gate').classList.remove('open');
          refreshAllUI();
        }, 700);
      } else {
        fb.style.background = '#fef2f2'; fb.style.color = '#991b1b'; fb.style.border = '1px solid #fecaca';
        fb.textContent = '✗ ' + ((syncRes && syncRes.message) || 'تعذر المزامنة الأولى مع السحابة');
      }
    } finally {
      btn.disabled = false;
    }
  };

  window.lockApp = function () {
    exitExcellenceFullscreen();
    document.getElementById('lock-screen').classList.remove('hidden');
    applySavedDesktopPinForRole(selectedLoginRole === 'multidevice' ? 'admin' : selectedLoginRole);
  };

  window.exitApp = async function () {
    if (await appConfirm('هل ترغب في إغلاق برنامج الصعود للقمة؟ (جميع بياناتك محفوظة تلقائياً)', 'إغلاق البرنامج')) {
      saveData(true);
      if (window.electronAPI && window.electronAPI.quitApp) window.electronAPI.quitApp();
      else window.close();
    }
  };

  function applyRoleVisibility() {
    const badge = document.getElementById('sidebar-role-badge');
    if (badge) {
      const icon = currentSession.role === 'admin' ? 'fa-user-shield' : getJobTitleMeta(currentSession.jobTitle).icon;
      badge.innerHTML = `<i class="fas ${icon}"></i> <span>${escapeHtml(currentSession.userName)}</span>`;
    }
    document.querySelectorAll('.nav-item[data-roles]').forEach((item) => {
      const allowed = (item.getAttribute('data-roles') || '').split(',');
      item.classList.toggle('hidden-role', !allowed.includes(currentSession.role));
    });
    document.querySelectorAll('.btn-admin-wipe').forEach((btn) => {
      btn.style.display = currentSession.role === 'admin' ? 'inline-flex' : 'none';
    });
    const archBtn = document.getElementById('btn-header-archive');
    if (archBtn) archBtn.style.display = currentSession.role === 'admin' ? 'inline-flex' : 'none';
  }

  window.switchTab = function (tabId) {
    if (tabId !== 'excellence-screen') exitExcellenceFullscreen();

    document.querySelectorAll('.tab-section').forEach((sec) => sec.classList.remove('active'));
    const target = document.getElementById(`tab-${tabId}`);
    if (target) target.classList.add('active');

    document.querySelectorAll('.nav-item[data-tab]').forEach((item) => {
      item.classList.toggle('active', item.getAttribute('data-tab') === tabId);
    });

    if (checkMandatoryPrivateCloudGate(tabId)) return;

    if (tabId === 'dashboard') renderDashboard();
    else if (tabId === 'excellence-screen') renderExcellenceScreen();
    else if (tabId === 'students') renderStudentsTab();
    else if (tabId === 'teachers') renderTeachersTab();
    else if (tabId === 'points') renderPointsTab();
    else if (tabId === 'excellence-rules') renderExcellenceRulesTab();
    else if (tabId === 'archive') renderArchiveTab();
    else if (tabId === 'settings') renderSettingsTab();
    else if (tabId === 'subscription') updateSubscriptionUI();

    if (navigator.onLine && appData.center.autoSync && !syncInProgress && window.QamahCloud.isCloudReady(appData.center)) {
      if (!['settings', 'archive', 'user-guide', 'subscription'].includes(tabId)) {
        triggerCloudSync(false, false);
      }
    }
  };

  // =========================================================================
  // 4. الهوية والترويسة
  // =========================================================================
  function applyThemeAndHeader() {
    const g = appData.center.gender === 'girls' ? 'girls' : 'boys';
    document.documentElement.classList.toggle('theme-girls', g === 'girls');
    document.documentElement.classList.toggle('theme-boys', g !== 'girls');
    document.body.classList.toggle('theme-girls', g === 'girls');
    document.body.classList.toggle('theme-boys', g === 'boys');

    const progName = appData.center.name || 'الصعود للقمة';
    const schoolName = appData.center.organization || (g === 'girls' ? 'نظام التميز للطالبات للمدارس' : 'نظام التميز الطلابي للمدارس');
    const supName = appData.center.generalSupervisor || (g === 'girls' ? 'المشرفة العامة' : 'المشرف العام');
    const logoSrc = appData.center.logo || 'icon.png';

    document.title = `${progName} — ${schoolName}`;
    document.getElementById('top-center-name').textContent = progName;
    document.getElementById('top-center-org').textContent = `${schoolName} — ${g === 'girls' ? 'قسم البنات' : 'قسم البنين'}`;
    document.getElementById('top-center-code-badge').textContent = `رمز المدرسة: ${appData.center.centerCode}`;
    document.getElementById('top-center-logo').src = logoSrc;

    const sbLogo = document.getElementById('sidebar-brand-logo');
    const sbProg = document.getElementById('sidebar-program-name');
    const sbSch = document.getElementById('sidebar-school-name');
    if (sbLogo) sbLogo.src = logoSrc;
    if (sbProg) sbProg.textContent = progName;
    if (sbSch) sbSch.textContent = schoolName;

    if (currentSession.role === 'admin') {
      currentSession.userName = supName;
      const isPrim = !window.QamahCloud || window.QamahCloud.isPrimaryDevice(appData.center);
      const roleTag = isPrim
        ? (g === 'girls' ? 'المشرفة الأساسية' : 'المشرف الأساسي')
        : (g === 'girls' ? 'مشرفة فرعية' : 'مشرف فرعي');
      const roleBadge = document.getElementById('sidebar-role-badge');
      if (roleBadge) roleBadge.innerHTML = `<i class="fas ${isPrim ? 'fa-crown' : 'fa-user-shield'}"></i> <span>${escapeHtml(supName)} (${roleTag})</span>`;
      const dashWipeBtn = document.getElementById('btn-dash-wipe-all');
      if (dashWipeBtn) dashWipeBtn.style.display = isPrim ? '' : 'none';
      const resetCard = document.getElementById('settings-reset-program-card');
      if (resetCard) resetCard.style.display = isPrim ? '' : 'none';
    }

    const setLogo = document.getElementById('set-logo-preview');
    if (setLogo) setLogo.src = logoSrc;

    const topHijri = document.getElementById('top-hijri-date-badge');
    if (topHijri) topHijri.innerHTML = `<i class="fas fa-calendar-day"></i> ${escapeHtml(formatHijriDate(todayStr(), true))}`;
    const setHijriPrev = document.getElementById('set-hijri-preview');
    if (setHijriPrev) setHijriPrev.textContent = formatHijriDate(todayStr(), true);

    applyGenderTerminologyToDom();
    updateCloudStatusIndicators();
  }

  function getGradeSortOrder(grade) {
    const s = String(grade || '').trim().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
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

  function getUniqueGrades() {
    const set = new Set();
    (appData.circles || []).forEach((c) => { if (c.grade) set.add(c.grade); });
    (appData.students || []).forEach((s) => { if (s.grade) set.add(s.grade); });
    return Array.from(set).sort((a, b) => compareGradeAndClass(a, '', b, ''));
  }

  function getUniqueClassesForGrade(grade) {
    const set = new Set();
    (appData.circles || []).forEach((c) => {
      if (!grade || grade === 'all' || c.grade === grade) { if (c.className) set.add(c.className); }
    });
    (appData.students || []).forEach((s) => {
      if (!grade || grade === 'all' || s.grade === grade) { if (s.className) set.add(s.className); }
    });
    return Array.from(set).sort((a, b) => compareGradeAndClass('', a, '', b));
  }

  function refreshAllUI() {
    applyThemeAndHeader();
    const activeSec = document.querySelector('.tab-section.active');
    const activeId = activeSec ? activeSec.id.replace('tab-', '') : 'dashboard';
    if (activeId === 'dashboard') renderDashboard();
    else if (activeId === 'excellence-screen') renderExcellenceScreen();
    else if (activeId === 'students') renderStudentsTab();
    else if (activeId === 'teachers') renderTeachersTab();
    else if (activeId === 'points') renderPointsTab();
    else if (activeId === 'excellence-rules') renderExcellenceRulesTab();
    else if (activeId === 'archive') renderArchiveTab();
    else if (activeId === 'settings') renderSettingsTab();
    else if (activeId === 'subscription') updateSubscriptionUI();
  }

  // =========================================================================
  // 5. لوحة التحكم
  // =========================================================================
  window.renderDashboard = function () {
    const T = getGenderTerms();
    const sel = document.getElementById('dash-grade-filter');
    const prev = sel ? sel.value : 'all';
    const sortedCircles = (appData.circles || []).slice().sort((a, b) => compareGradeAndClass(a.grade, a.className, b.grade, b.className));
    if (sel) {
      let opts = '<option value="all">جميع الصفوف والفصول</option>';
      getUniqueGrades().forEach((g) => { opts += `<option value="grade:${escapeHtml(g)}">صف: ${escapeHtml(g)}</option>`; });
      sortedCircles.forEach((c) => { opts += `<option value="cls:${escapeHtml(c.id)}">${escapeHtml(c.grade)} - فصل ${escapeHtml(c.className)}</option>`; });
      sel.innerHTML = opts;
      if (Array.from(sel.options).some((o) => o.value === prev)) sel.value = prev;
    }

    const filterVal = sel ? sel.value : 'all';
    const filteredStudents = (appData.students || []).filter((s) => {
      if (filterVal === 'all') return true;
      if (filterVal.startsWith('grade:')) return s.grade === filterVal.slice(6);
      if (filterVal.startsWith('cls:')) return (s.classId || s.circleId) === filterVal.slice(4);
      return true;
    });

    let totalPos = 0, totalNeg = 0;
    const ranked = filteredStudents.map((s) => {
      const st = getStudentPointStats(s.id);
      totalPos += st.positive;
      totalNeg += st.negative;
      return { student: s, stats: st };
    }).sort((a, b) => b.stats.net - a.stats.net || a.student.name.localeCompare(b.student.name, 'ar'));

    document.getElementById('stat-students').textContent = filteredStudents.length;
    document.getElementById('stat-classes-sub').textContent = `الصفوف والفصول: ${(appData.circles || []).length}`;
    document.getElementById('stat-staff').textContent = (appData.teachers || []).length;
    const teachersOnly = (appData.teachers || []).filter((t) => (t.jobTitle || 'teacher') === 'teacher').length;
    const leadersCount = (appData.teachers || []).length - teachersOnly;
    document.getElementById('stat-staff-sub').textContent = `${T.teachers}: ${teachersOnly} | إدارة وتوجيه: ${leadersCount}`;
    document.getElementById('stat-pos-points').textContent = `+${totalPos}`;
    document.getElementById('stat-neg-points-sub').textContent = `النقاط السلبية: ${totalNeg}`;
    document.getElementById('stat-net-points').textContent = totalPos + totalNeg;
    document.getElementById('stat-top-student-sub').textContent = ranked.length > 0 ? `${T.topLabel}: ${ranked[0].student.name} (${ranked[0].stats.net})` : `${T.topLabel}: ---`;

    const lbBody = document.getElementById('dash-leaderboard-tbody');
    const top10 = ranked.slice(0, 10);
    lbBody.innerHTML = top10.length === 0
      ? `<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:1.4rem;">لا يوجد ${T.students} بعد — ابدأ باستيراد ${T.theStudents} من نظام نور.</td></tr>`
      : top10.map((r, i) => {
          const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`;
          return `
            <tr>
              <td><strong style="font-size:1rem;">${medal}</strong></td>
              <td><strong style="cursor:pointer;color:var(--primary-dark);text-decoration:underline;" onclick="openStudentFullReport('${r.student.id}')" title="انقر لعرض التقرير الكامل لنقاط ${T.theStudent}">${escapeHtml(r.student.name)}</strong></td>
              <td>${escapeHtml(r.student.grade || '---')}</td>
              <td>${escapeHtml(r.student.className || '---')}</td>
              <td><span class="badge badge-success">+${r.stats.positive}</span></td>
              <td><span class="badge badge-danger">${r.stats.negative}</span></td>
              <td><span class="badge badge-gold" style="font-size:0.86rem;">${r.stats.net} نقطة</span></td>
              <td style="text-align:center;">
                <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center;">
                  <button type="button" class="btn btn-sm btn-outline" onclick="openStudentFullReport('${r.student.id}')" title="عرض التقرير الكامل وتعديل النقاط"><i class="fas fa-file-invoice"></i> التقرير</button>
                  <button type="button" class="btn btn-sm btn-success" onclick="sendSingleCongratsWhatsApp('${r.student.id}', ${i + 1})"><i class="fab fa-whatsapp"></i> تهنئة</button>
                </div>
              </td>
            </tr>`;
        }).join('');

    // ترتيب الفصول
    const classStats = (appData.circles || []).map((c) => {
      const cStds = (appData.students || []).filter((s) => (s.classId || s.circleId) === c.id);
      const sum = cStds.reduce((acc, s) => acc + getStudentPointStats(s.id).net, 0);
      const avg = cStds.length > 0 ? Math.round((sum / cStds.length) * 10) / 10 : 0;
      return { cls: c, count: cStds.length, sum, avg };
    }).sort((a, b) => b.sum - a.sum);

    const clsBody = document.getElementById('dash-classes-summary-tbody');
    clsBody.innerHTML = classStats.length === 0
      ? '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:1rem;">لا توجد فصول بعد.</td></tr>'
      : classStats.map((x, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td><strong>${escapeHtml(x.cls.grade)} - فصل ${escapeHtml(x.cls.className)}</strong></td>
            <td>${x.count}</td>
            <td><span class="badge badge-gold">${x.sum}</span></td>
            <td>${x.avg}</td>
          </tr>`).join('');

    // أحدث الحركات
    const recent = getActivePointLogs()
      .slice()
      .sort((a, b) => (b.createdAt || b.date || '').localeCompare(a.createdAt || a.date || ''))
      .slice(0, 15);
    const recBody = document.getElementById('dash-recent-logs-tbody');
    recBody.innerHTML = recent.length === 0
      ? '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:1rem;">لا توجد حركات تقييم مسجلة بعد.</td></tr>'
      : recent.map((p) => {
          const st = (appData.students || []).find((s) => s.id === p.studentId);
          const val = Number(p.points) || 0;
          return `
            <tr>
              <td><strong>${escapeHtml(st ? st.name : 'طالب')}</strong></td>
              <td>${escapeHtml(p.criteriaName || p.note || 'تقييم')}</td>
              <td><span class="badge ${val >= 0 ? 'badge-success' : 'badge-danger'}">${val >= 0 ? '+' + val : val}</span></td>
              <td style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(p.recordedBy || '---')}</td>
            </tr>`;
        }).join('');
  };

  // =========================================================================
  // 6. شاشة التميز التفاعلية المباشرة (أوائل 20 طالب + ملء الشاشة + تصغير)
  // =========================================================================
  function startScreenClock() {
    if (screenClockTimer) clearInterval(screenClockTimer);
    const updateClock = () => {
      const el = document.getElementById('exc-screen-clock');
      if (el) {
        const now = new Date();
        el.textContent = now.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      }
    };
    updateClock();
    screenClockTimer = setInterval(updateClock, 1000);
  }

  window.renderExcellenceScreen = function () {
    const T = getGenderTerms();
    const logo = document.getElementById('exc-screen-logo');
    if (logo) logo.src = appData.center.logo || 'icon.png';
    const titleEl = document.getElementById('exc-screen-title');
    if (titleEl) titleEl.textContent = `${appData.center.name || 'الصعود للقمة'} — لوحة ${T.knights}`;
    const schEl = document.getElementById('exc-screen-school');
    if (schEl) schEl.textContent = appData.center.organization || 'المدرسة';
    const hijriEl = document.getElementById('exc-screen-hijri');
    if (hijriEl) hijriEl.textContent = formatHijriDate(todayStr(), true);

    const gSel = document.getElementById('exc-screen-grade-filter');
    const sortedCircles = (appData.circles || []).slice().sort((a, b) => compareGradeAndClass(a.grade, a.className, b.grade, b.className));
    if (gSel) {
      const prev = gSel.value || 'all';
      let opts = `<option value="all">جميع ${T.students} المدرسة</option>`;
      getUniqueGrades().forEach((g) => { opts += `<option value="grade:${escapeHtml(g)}">صف: ${escapeHtml(g)}</option>`; });
      sortedCircles.forEach((c) => { opts += `<option value="cls:${escapeHtml(c.id)}">${escapeHtml(c.grade)} - فصل ${escapeHtml(c.className)}</option>`; });
      gSel.innerHTML = opts;
      if (Array.from(gSel.options).some((o) => o.value === prev)) gSel.value = prev;
    }

    // الأوائل الثلاثة على المنصة + 5 أعمدة × 8 طلاب = 40 طالباً بالأسفل (الإجمالي 43)
    const filterVal = gSel ? gSel.value : 'all';
    const list = (appData.students || []).filter((s) => {
      if (filterVal === 'all') return true;
      if (filterVal.startsWith('grade:')) return s.grade === filterVal.slice(6);
      if (filterVal.startsWith('cls:')) return (s.classId || s.circleId) === filterVal.slice(4);
      return true;
    }).map((s) => ({
      student: s,
      stats: getStudentPointStats(s.id)
    })).sort((a, b) => b.stats.net - a.stats.net || a.student.name.localeCompare(b.student.name, 'ar')).slice(0, 43);

    const podiumArea = document.getElementById('exc-podium-area');
    const restArea = document.getElementById('exc-rest-area');
    const emptyArea = document.getElementById('exc-empty-area');

    if (list.length === 0) {
      podiumArea.innerHTML = '';
      restArea.innerHTML = '';
      emptyArea.style.display = 'block';
      return;
    }
    emptyArea.style.display = 'none';

    const getDeltaBadge = (stId, net) => {
      if (!lastScreenScores.has(stId)) return { cls: '', html: '' };
      const diff = net - lastScreenScores.get(stId);
      if (diff > 0) return { cls: 'delta-up', html: `<span style="background:#10b981;color:#fff;padding:1px 5px;border-radius:999px;font-size:0.68rem;font-weight:900;margin-right:3px;">▲ +${diff}</span>` };
      if (diff < 0) return { cls: 'delta-down', html: `<span style="background:#ef4444;color:#fff;padding:1px 5px;border-radius:999px;font-size:0.68rem;font-weight:900;margin-right:3px;">▼ ${diff}</span>` };
      return { cls: '', html: '' };
    };

    const top3 = list.slice(0, 3);
    // ترتيب المنصة: الثاني (يمين) - الأول (منتصف مرتفع) - الثالث (يسار)
    const podiumOrder = [
      top3[1] ? { item: top3[1], rank: 2, crown: '🥈', label: 'المركز الثاني', tagBg: '#cbd5e1', tagCol: '#0f172a' } : null,
      top3[0] ? { item: top3[0], rank: 1, crown: '👑', label: `${T.champion} — المركز الأول`, tagBg: '#fbbf24', tagCol: '#0f172a' } : null,
      top3[2] ? { item: top3[2], rank: 3, crown: '🥉', label: 'المركز الثالث', tagBg: '#d97706', tagCol: '#fff' } : null
    ];

    podiumArea.innerHTML = podiumOrder.map((p) => {
      if (!p) return '<div></div>';
      const st = p.item.student;
      const d = getDeltaBadge(st.id, p.item.stats.net);
      return `
        <div class="podium-card rank-${p.rank} ${d.cls}">
          <div class="podium-crown">${p.crown}</div>
          <span class="podium-rank-tag" style="background:${p.tagBg};color:${p.tagCol};">${p.label}</span>
          <div class="podium-name" title="${escapeHtml(st.name)}">${escapeHtml(st.name)} ${d.html}</div>
          <div class="podium-class">${escapeHtml(getStudentClassLabel(st))}</div>
          <div class="podium-score"><i class="fas fa-star" style="color:#fbbf24;font-size:0.95rem;"></i> ${p.item.stats.net} <span style="font-size:0.74rem;font-weight:700;color:#fef3c7;">نقطة</span></div>
        </div>`;
    }).join('');

    // توزيع البقية (من المركز 4 إلى 43) على 5 أعمدة، كل عمود فيه 8 طلاب فقط
    const rest = list.slice(3, 43);
    const colHtmlArr = [];
    for (let colIdx = 0; colIdx < 5; colIdx++) {
      const startOffset = colIdx * 8;
      const colItems = rest.slice(startOffset, startOffset + 8);
      if (colItems.length === 0) continue;
      const rankFrom = startOffset + 4;
      const rankTo = startOffset + 3 + colItems.length;
      const rowsHtml = colItems.map((item, rIdx) => {
        const rank = rankFrom + rIdx;
        const st = item.student;
        const d = getDeltaBadge(st.id, item.stats.net);
        return `
          <div class="exc-row-card ${d.cls}" title="${escapeHtml(st.name)} — ${escapeHtml(getStudentClassLabel(st))}">
            <div style="display:flex;align-items:center;gap:0.42rem;min-width:0;flex:1;">
              <div class="exc-row-rank">${rank}</div>
              <div class="exc-row-info">
                <div class="exc-row-name">${escapeHtml(st.name)} ${d.html}</div>
                <div class="exc-row-sub">${escapeHtml(getStudentClassLabel(st))}</div>
              </div>
            </div>
            <div class="exc-row-pts">${item.stats.net}</div>
          </div>`;
      }).join('');
      colHtmlArr.push(`
        <div class="exc-col-panel">
          <div class="exc-col-header">
            <i class="fas fa-award" style="color:#fbbf24;"></i>
            <span>المراكز ${rankFrom} – ${rankTo}</span>
          </div>
          ${rowsHtml}
        </div>`);
    }
    restArea.innerHTML = colHtmlArr.join('');

    // تحديث ذاكرة النقاط للمقارنة اللحظية القادمة
    const nextScores = new Map();
    list.forEach((x) => nextScores.set(x.student.id, x.stats.net));
    lastScreenScores = nextScores;
  };

  window.toggleExcellenceFullscreen = function () {
    const shell = document.getElementById('excellence-screen-container');
    if (!shell) return;
    shell.classList.add('is-fullscreen');
    const btnFull = document.getElementById('btn-exc-fullscreen');
    const btnMin = document.getElementById('btn-exc-minimize');
    if (btnFull) btnFull.style.display = 'none';
    if (btnMin) btnMin.style.display = 'inline-flex';
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    } catch (e) {}
  };

  window.exitExcellenceFullscreen = function () {
    const shell = document.getElementById('excellence-screen-container');
    if (shell) shell.classList.remove('is-fullscreen');
    const btnFull = document.getElementById('btn-exc-fullscreen');
    const btnMin = document.getElementById('btn-exc-minimize');
    if (btnFull) btnFull.style.display = 'inline-flex';
    if (btnMin) btnMin.style.display = 'none';
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch (e) {}
  };

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const shell = document.getElementById('excellence-screen-container');
      if (shell && shell.classList.contains('is-fullscreen')) {
        exitExcellenceFullscreen();
      }
    }
  });

  // =========================================================================
  // 7. بيانات الطلاب واستيراد نور وبوابة ولي الأمر
  // =========================================================================
  window.onStudentGradeFilterChange = function () {
    const grade = document.getElementById('std-grade-filter').value;
    const cSel = document.getElementById('std-class-filter');
    let html = '<option value="all">جميع الفصول</option>';
    getUniqueClassesForGrade(grade).forEach((cl) => { html += `<option value="${escapeHtml(cl)}">فصل ${escapeHtml(cl)}</option>`; });
    cSel.innerHTML = html;
    renderStudentsTab();
  };

  window.renderStudentsTab = function () {
    syncGuardianAccountsFromStudents(true);
    const gSel = document.getElementById('std-grade-filter');
    const prevG = gSel.value || 'all';
    const grades = getUniqueGrades();
    gSel.innerHTML = '<option value="all">جميع الصفوف</option>' + grades.map((g) => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`).join('');
    if (Array.from(gSel.options).some((o) => o.value === prevG)) gSel.value = prevG;

    const pills = document.getElementById('std-grade-pills');
    if (pills) {
      pills.innerHTML = `<button type="button" class="circle-pill ${gSel.value === 'all' ? 'active' : ''}" onclick="document.getElementById('std-grade-filter').value='all';onStudentGradeFilterChange()">الكل (${appData.students.length})</button>` +
        grades.map((g) => {
          const cnt = appData.students.filter((s) => s.grade === g).length;
          return `<button type="button" class="circle-pill ${gSel.value === g ? 'active' : ''}" onclick="document.getElementById('std-grade-filter').value='${escapeHtml(g)}';onStudentGradeFilterChange()">${escapeHtml(g)} (${cnt})</button>`;
        }).join('');
    }

    const q = (document.getElementById('std-search-input').value || '').trim().toLowerCase();
    const gFilter = gSel.value || 'all';
    const cFilter = document.getElementById('std-class-filter').value || 'all';
    const sortBy = document.getElementById('std-sort-select').value || 'grade';

    let list = (appData.students || []).filter((s) => {
      if (gFilter !== 'all' && s.grade !== gFilter) return false;
      if (cFilter !== 'all' && s.className !== cFilter) return false;
      if (q) {
        const hay = `${s.name} ${s.nationalId || ''} ${s.grade || ''} ${s.className || ''} ${s.guardianPhone || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'points') list.sort((a, b) => getStudentPointStats(b.id).net - getStudentPointStats(a.id).net);
    else if (sortBy === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    else list.sort((a, b) => compareGradeAndClass(a.grade, a.className, b.grade, b.className) || a.name.localeCompare(b.name, 'ar'));

    const T = getGenderTerms();
    document.getElementById('std-count-badge').textContent = `${list.length} ${T.student}`;

    // عدّ الإخوة/الأخوات لنفس رقم الجوال
    const sibCount = new Map();
    (appData.students || []).forEach((s) => {
      const pk = normalizePhoneKey(s.guardianPhone);
      if (pk) sibCount.set(pk, (sibCount.get(pk) || 0) + 1);
    });

    const tbody = document.getElementById('students-tbody');
    tbody.innerHTML = list.length === 0
      ? `<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:1.5rem;">لا يوجد ${T.students} مطابقون. يمكنك استيراد ملف إكسل من نظام نور أو إضافة ${T.student} يدوياً.</td></tr>`
      : list.map((s, idx) => {
          const st = getStudentPointStats(s.id);
          const pk = normalizePhoneKey(s.guardianPhone);
          const acc = pk ? appData.guardianAccounts[pk] : null;
          const sibs = pk ? (sibCount.get(pk) || 1) : 1;
          return `
            <tr>
              <td>${idx + 1}</td>
              <td><strong style="cursor:pointer;color:var(--primary-dark);text-decoration:underline;" onclick="openStudentFullReport('${s.id}')" title="انقر لعرض التقرير الكامل لنقاط ${T.theStudent}">${escapeHtml(s.name)}</strong></td>
              <td dir="ltr" style="font-family:monospace;">${escapeHtml(s.nationalId || '---')}</td>
              <td>${escapeHtml(s.grade || '---')}</td>
              <td><span class="badge badge-info">فصل ${escapeHtml(s.className || '1')}</span></td>
              <td>
                <div dir="ltr" style="font-family:monospace;font-weight:700;">${escapeHtml(s.guardianPhone || '---')}</div>
                ${acc ? `<span class="badge badge-purple" style="margin-top:2px;font-size:0.7rem;">رمز ولي الأمر: ${escapeHtml(acc.pin)}${sibs > 1 ? ` (${sibs} ${T.sons})` : ''}</span>` : ''}
              </td>
              <td><span class="badge badge-gold" style="font-size:0.86rem;cursor:pointer;" onclick="openStudentFullReport('${s.id}')" title="عرض تفاصيل النقاط">${st.net} نقطة</span></td>
              <td style="text-align:center;">
                <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center;">
                  <button type="button" class="btn btn-sm btn-primary" onclick="openStudentFullReport('${s.id}')" title="التقرير الكامل لنقاط ${T.theStudent} وتعديلها"><i class="fas fa-file-invoice"></i> تقرير</button>
                  ${pk ? `<button type="button" class="btn btn-sm btn-success" style="background:#6d28d9;" onclick="sendGuardianLoginWhatsApp('${pk}')" title="إرسال تطبيق ولي الأمر عبر واتساب"><i class="fab fa-whatsapp"></i> ولي الأمر</button>
                  <button type="button" class="btn btn-sm btn-outline" onclick="openGuardianQrModal('${pk}')" title="باركود ولي الأمر"><i class="fas fa-qrcode"></i></button>` : ''}
                  <button type="button" class="btn btn-sm btn-outline" onclick="openStudentModal('${s.id}')" title="تعديل بيانات ${T.theStudent}"><i class="fas fa-edit"></i></button>
                  <button type="button" class="btn btn-sm btn-danger" onclick="deleteStudent('${s.id}')" title="حذف"><i class="fas fa-trash"></i></button>
                </div>
              </td>
            </tr>`;
        }).join('');
  };

  window.openStudentModal = function (id) {
    const T = getGenderTerms();
    const s = id ? appData.students.find((x) => x.id === id) : null;
    document.getElementById('modal-student-title').textContent = s ? `تعديل بيانات ${T.theStudent}` : `إضافة ${T.student} ${T.isGirls ? 'جديدة' : 'جديد'}`;
    document.getElementById('std-id').value = s ? s.id : '';
    document.getElementById('std-name').value = s ? s.name : '';
    document.getElementById('std-nid').value = s ? (s.nationalId || '') : '';
    document.getElementById('std-grade').value = s ? (s.grade || '') : '';
    document.getElementById('std-class-name').value = s ? (s.className || '1') : '1';
    document.getElementById('std-phone').value = s ? (s.guardianPhone || '') : '';
    document.getElementById('std-notes').value = s ? (s.notes || '') : '';
    document.getElementById('std-send-parent-wa').checked = false;
    openModal('modal-student');
  };

  window.saveStudent = function () {
    const id = document.getElementById('std-id').value;
    const name = (document.getElementById('std-name').value || '').trim();
    const nid = toWesternDigits(document.getElementById('std-nid').value || '').replace(/[^\d]/g, '');
    const grade = (document.getElementById('std-grade').value || '').trim();
    const className = toWesternDigits(document.getElementById('std-class-name').value || '1').replace(/^فصل\s*/i, '').trim() || '1';
    const phone = normalizeSaudiPhone(document.getElementById('std-phone').value || '');
    const notes = (document.getElementById('std-notes').value || '').trim();
    const sendWa = document.getElementById('std-send-parent-wa').checked;

    if (!name) return showToast('يرجى إدخال اسم الطالب', 'warning');
    if (!grade) return showToast('يرجى إدخال الصف الدراسي', 'warning');
    if (nid && nid.length !== 10) return showToast('رقم الهوية الوطنية يجب أن يكون 10 أرقام (أو اتركه فارغاً)', 'warning');
    if (!phone || phone.length !== 10) return showToast('جوال ولي الأمر يجب أن يكون 10 أرقام (يبدأ بـ 05)', 'warning');

    const cls = ensureClassExists(grade, className);
    if (id) {
      const ex = appData.students.find((x) => x.id === id);
      if (ex) Object.assign(ex, { name, nationalId: nid, grade: cls.grade, className: cls.className, classId: cls.id, circleId: cls.id, guardianPhone: phone, notes });
    } else {
      appData.students.push({
        id: generateId('std'),
        name, nationalId: nid, grade: cls.grade, className: cls.className,
        classId: cls.id, circleId: cls.id, guardianPhone: phone, notes, active: true
      });
    }
    syncGuardianAccountsFromStudents(true);
    saveData();
    closeModal('modal-student');
    renderStudentsTab();
    showToast('تم حفظ بيانات الطالب بنجاح ✓', 'success');

    if (sendWa) {
      const pk = normalizePhoneKey(phone);
      if (pk) setTimeout(() => sendGuardianLoginWhatsApp(pk), 250);
    }
  };

  window.deleteStudent = async function (id) {
    const s = appData.students.find((x) => x.id === id);
    if (!s) return;
    if (!(await appConfirm(`هل تريد حذف الطالب (${s.name}) نهائياً؟`, 'حذف طالب'))) return;
    appData.students = appData.students.filter((x) => x.id !== id);
    appData.pointLogs = appData.pointLogs.filter((p) => p.studentId !== id);
    saveData();
    renderStudentsTab();
    showToast('تم حذف الطالب بنجاح', 'info');
  };

  // محرك استيراد إكسل نظام نور الذكي (يدعم عدة أوراق عمل وترويسات نور)
  function normalizeHeaderText(val) {
    return String(val || '').trim().replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/\s+/g, '');
  }

  function resolveExactGradeName(rawText, stage) {
    const s = String(rawText || '').trim();
    if (!s) return '';
    const norm = s.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
    const stageSuffix = stage === 'intermediate' ? 'المتوسط' : stage === 'secondary' ? 'الثانوي' : 'الابتدائي';
    const ordinals = [
      { keys: ['الاول', 'اول', '1'], name: 'الأول' },
      { keys: ['الثاني', 'ثاني', '2'], name: 'الثاني' },
      { keys: ['الثالث', 'ثالث', '3'], name: 'الثالث' },
      { keys: ['الرابع', 'رابع', '4'], name: 'الرابع' },
      { keys: ['الخامس', 'خامس', '5'], name: 'الخامس' },
      { keys: ['السادس', 'سادس', '6'], name: 'السادس' }
    ];
    let detectedStage = '';
    if (norm.includes('ابتدا')) detectedStage = 'الابتدائي';
    else if (norm.includes('متوسط')) detectedStage = 'المتوسط';
    else if (norm.includes('ثانو')) detectedStage = 'الثانوي';

    for (const o of ordinals) {
      for (const k of o.keys) {
        if (norm.includes(k)) {
          return `${o.name} ${detectedStage || stageSuffix}`;
        }
      }
    }
    if (s.length <= 35 && !norm.includes('اسم') && !norm.includes('هويه') && !norm.includes('جوال') && !norm.includes('المرحله')) {
      return s;
    }
    return '';
  }

  function detectNoorStructure(rawRows, activeStage) {
    let bestRowIdx = -1, bestScore = -1;
    let bestCols = { name: -1, id: -1, phone: -1, grade: -1, className: -1 };
    let metaGrade = '', metaClass = '';

    for (let r = 0; r < rawRows.length; r++) {
      const row = rawRows[r] || [];
      const rowText = row.join(' ');

      if (!metaGrade && r < 15) {
        for (let c = 0; c < row.length; c++) {
          const val = String(row[c] || '').trim();
          if (val && /(الصف|الأول|الثاني|الثالث|الرابع|الخامس|السادس|الابتدائي|المتوسط|الثانوي)/.test(val) && !val.includes('الطالب')) {
            const g = resolveExactGradeName(val, activeStage);
            if (g) { metaGrade = g; break; }
          }
        }
      }
      if (!metaClass && r < 15) {
        const cm = rowText.match(/(?:الفصل|الشعبة|شعبة)[\s:/-]+([0-9٠-٩a-zA-Z\u0621-\u064A]+)/);
        if (cm) metaClass = toWesternDigits(cm[1]).trim();
      }

      let score = 0;
      const cols = { name: -1, id: -1, phone: -1, grade: -1, className: -1 };
      for (let c = 0; c < row.length; c++) {
        const norm = normalizeHeaderText(row[c]);
        if (!norm) continue;
        if (cols.name === -1 && (norm.includes('اسمالطالب') || norm.includes('اسمالطالبه') || norm === 'الاسم' || norm === 'الاسمالكامل' || norm === 'الطالب' || norm === 'الطالبه')) {
          cols.name = c; score += 30;
        } else if (cols.id === -1 && (norm.includes('السجلالمدني') || norm.includes('رقمالسجل') || norm.includes('الهويه') || norm.includes('هويه') || norm.includes('الاقامه') || norm.includes('رقمالطالب'))) {
          cols.id = c; score += 15;
        } else if (cols.grade === -1 && (norm === 'الصف' || norm.includes('الصفالدراسي') || norm === 'صف')) {
          cols.grade = c; score += 15;
        } else if (cols.className === -1 && (norm === 'الفصل' || norm === 'فصل' || norm === 'الشعبه' || norm === 'شعبه' || norm.includes('اسمالفصل'))) {
          cols.className = c; score += 15;
        } else if (cols.phone === -1 && (norm.includes('جوال') || norm.includes('هاتف') || norm.includes('موبايل') || norm.includes('واتساب') || norm.includes('التواصل'))) {
          cols.phone = c; score += 15;
        }
      }
      if (cols.name !== -1 && score > bestScore) {
        bestScore = score; bestRowIdx = r; bestCols = cols;
      }
    }
    return { headerRowIndex: bestRowIdx, cols: bestCols, metaGrade, metaClass };
  }

  function normalizeStudentNameKey(name) {
    return String(name || '')
      .trim()
      .replace(/[\u064B-\u065F\u0640]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/\s+/g, ' ')
      .toLowerCase();
  }

  window.importNoorStudentsExcel = function (ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    if (typeof XLSX === 'undefined') return showToast('مكتبة قراءة الإكسل غير محملة!', 'error');

    const reader = new FileReader();
    reader.onload = function (e) {
      try {
        const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
        const stage = appData.center.stage || 'elementary';
        const fallbackStageGrade = stage === 'intermediate' ? 'الأول المتوسط' : stage === 'secondary' ? 'الأول الثانوي' : 'الأول الابتدائي';
        const incomingRows = [];

        // 1) قراءة جميع الطلاب من ملف الإكسل الجديد أولاً قبل أي تعديل على بيانات البرنامج
        wb.SheetNames.forEach((sheetName) => {
          const sheet = wb.Sheets[sheetName];
          if (!sheet) return;
          const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
          if (!rows || rows.length === 0) return;

          const detected = detectNoorStructure(rows, stage);
          if (detected.headerRowIndex === -1 || detected.cols.name === -1) return;

          const cols = detected.cols;
          const sheetGrade = detected.metaGrade || resolveExactGradeName(sheetName, stage) || fallbackStageGrade;
          const sheetClass = detected.metaClass || '1';

          for (let r = detected.headerRowIndex + 1; r < rows.length; r++) {
            const row = rows[r] || [];
            const name = String(row[cols.name] || '').trim().replace(/\s+/g, ' ');
            if (!name || name.length < 3 || normalizeHeaderText(name).includes('اسمالطالب') || name.includes('المجموع') || name.includes('الإجمالي')) continue;

            const nid = cols.id !== -1 ? toWesternDigits(row[cols.id] || '').replace(/[^\d]/g, '').slice(0, 10) : '';
            const phone = cols.phone !== -1 ? normalizeSaudiPhone(row[cols.phone] || '') : '';
            const rawGrade = cols.grade !== -1 ? String(row[cols.grade] || '').trim() : '';
            const grade = resolveExactGradeName(rawGrade, stage) || rawGrade || sheetGrade;
            let rawCls = cols.className !== -1 ? String(row[cols.className] || '').trim() : '';
            rawCls = toWesternDigits(rawCls).replace(/^فصل\s*/i, '').trim() || sheetClass;

            incomingRows.push({
              name,
              nameKey: normalizeStudentNameKey(name),
              nid,
              phone,
              grade,
              className: rawCls
            });
          }
        });

        if (incomingRows.length === 0) {
          showToast('لم يتم العثور على صفوف طلاب صالحة في ملف الإكسل — لم يتم تعديل أو حذف أي طالب.', 'warning');
          return;
        }

        // 2) مطابقة الطلاب:
        // - أي طالب موجود في الملف الجديد: تبقى كامل بياناته ونقاطه كما هي دون أي تأثر بتاتاً
        // - أي طالب جديد في الملف: يُضاف للبرنامج
        // - أي طالب غير موجود في الملف الجديد: تُحذف بياناته ونقاطه من البرنامج
        const existingStudents = Array.isArray(appData.students) ? appData.students : [];
        const matchedExistingIds = new Set();
        const seenIncomingKeys = new Set();
        const nextStudents = [];
        let kept = 0, added = 0;

        incomingRows.forEach((inc) => {
          const dedupKey = (inc.nid && inc.nid.length >= 9) ? `nid:${inc.nid}` : `name:${inc.nameKey}`;
          if (seenIncomingKeys.has(dedupKey)) return;
          seenIncomingKeys.add(dedupKey);

          let existing = null;
          if (inc.nid && inc.nid.length >= 9) {
            existing = existingStudents.find((s) => !matchedExistingIds.has(s.id) && s.nationalId && s.nationalId === inc.nid);
          }
          if (!existing) {
            existing = existingStudents.find((s) => !matchedExistingIds.has(s.id) && normalizeStudentNameKey(s.name) === inc.nameKey);
          }

          if (existing) {
            // الإبقاء على بيانات الطالب الموجودة كما هي تماماً بدون أي تعديل
            matchedExistingIds.add(existing.id);
            nextStudents.push(existing);
            kept++;
          } else {
            const cls = ensureClassExists(inc.grade, inc.className);
            nextStudents.push({
              id: generateId('std'),
              name: inc.name,
              nationalId: inc.nid,
              grade: cls.grade,
              className: cls.className,
              classId: cls.id,
              circleId: cls.id,
              guardianPhone: inc.phone,
              notes: '',
              active: true
            });
            added++;
          }
        });

        const removedIds = new Set();
        existingStudents.forEach((s) => {
          if (!matchedExistingIds.has(s.id)) removedIds.add(s.id);
        });
        const removed = removedIds.size;

        appData.students = nextStudents;

        // حذف نقاط وحسابات أولياء الأمور الخاصة بالطلاب المحذوفين فقط
        if (removed > 0) {
          appData.pointLogs = (appData.pointLogs || []).filter((p) => !removedIds.has(p.studentId));
          const activePhoneKeys = new Set(nextStudents.map((s) => normalizePhoneKey(s.guardianPhone)).filter(Boolean));
          Object.keys(appData.guardianAccounts || {}).forEach((pk) => {
            if (!activePhoneKeys.has(pk)) delete appData.guardianAccounts[pk];
          });
        }

        syncGuardianAccountsFromStudents(true);
        saveData();
        renderStudentsTab();
        showToast(`تم تحديث الطلاب من الإكسل بنجاح: بقي ${kept} طالب دون تأثر بياناتهم • أُضيف ${added} طالب • حُذف ${removed} طالب غير موجودين بالملف ✓`, 'success');
      } catch (err) {
        showToast('تعذر قراءة ملف الإكسل: ' + err.message, 'error');
      } finally {
        ev.target.value = '';
      }
    };
    reader.readAsArrayBuffer(file);
  };

  window.downloadStudentsTemplate = function () {
    const ws = XLSX.utils.aoa_to_sheet([
      ['اسم الطالب', 'الهوية الوطنية', 'الصف', 'الفصل', 'جوال ولي الأمر'],
      ['أحمد محمد العتيبي', '1102345678', 'الأول المتوسط', '1', '0551234567'],
      ['خالد سعد القحطاني', '1109876543', 'الثاني المتوسط', '2', '0559876543']
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'الطلاب');
    XLSX.writeFile(wb, 'قالب_استيراد_طلاب_نور_الصعود_للقمة.xlsx');
  };

  // =========================================================================
  // 8. المعلمون ومنسوبو المدرسة وإسناد الصفوف والفصول
  // =========================================================================
  window.renderTeachersTab = function () {
    const q = (document.getElementById('tch-search-input').value || '').trim().toLowerCase();
    const roleFilter = document.getElementById('tch-role-filter').value || 'all';
    const list = (appData.teachers || []).filter((t) => {
      if (roleFilter !== 'all' && (t.jobTitle || 'teacher') !== roleFilter) return false;
      if (q && !`${t.name} ${t.phone || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const T = getGenderTerms();
    document.getElementById('tch-count-badge').textContent = `${list.length} ${T.staff}`;
    const tbody = document.getElementById('teachers-tbody');
    tbody.innerHTML = list.length === 0
      ? `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:1.4rem;">لا يوجد ${T.teachers} أو ${T.theStaffPlural} مضافون بعد.</td></tr>`
      : list.map((t, idx) => {
          const jt = getJobTitleMeta(t.jobTitle);
          const cIds = Array.isArray(t.classIds) ? t.classIds : (Array.isArray(t.circleIds) ? t.circleIds : []);
          const cNames = cIds.map((cid) => {
            const c = getClassById(cid);
            return c ? `${c.grade} (${c.className})` : '';
          }).filter(Boolean);
          const classesBadges = cNames.length === 0
            ? '<span class="badge badge-danger">لم تُسند فصول بعد</span>'
            : (cNames.length === (appData.circles || []).length && cNames.length > 3)
              ? `<span class="badge badge-success">جميع فصول المدرسة (${cNames.length})</span>`
              : cNames.slice(0, 4).map((n) => `<span class="badge badge-info" style="margin:2px;">${escapeHtml(n)}</span>`).join('') + (cNames.length > 4 ? `<span class="badge badge-gold">+${cNames.length - 4} فصول</span>` : '');

          return `
            <tr>
              <td>${idx + 1}</td>
              <td><strong>${escapeHtml(t.name)}</strong></td>
              <td><span class="badge ${jt.badge}"><i class="fas ${jt.icon}"></i> ${jt.label}</span></td>
              <td dir="ltr" style="font-family:monospace;">${escapeHtml(t.phone || '---')}</td>
              <td>${classesBadges}</td>
              <td><strong style="font-family:monospace;font-size:0.95rem;color:var(--primary);">${escapeHtml(t.pin || '---')}</strong></td>
              <td style="text-align:center;">
                <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center;">
                  <button type="button" class="btn btn-sm btn-success" onclick="sendTeacherLoginWhatsApp('${t.id}')" title="إرسال التطبيق عبر واتساب"><i class="fab fa-whatsapp"></i> إرسال</button>
                  <button type="button" class="btn btn-sm btn-outline" onclick="openTeacherQrModal('${t.id}')" title="باركود الدخول"><i class="fas fa-qrcode"></i></button>
                  <button type="button" class="btn btn-sm btn-outline" onclick="openTeacherModal('${t.id}')" title="تعديل وإسناد الفصول"><i class="fas fa-edit"></i></button>
                  <button type="button" class="btn btn-sm btn-danger" onclick="deleteTeacher('${t.id}')" title="حذف"><i class="fas fa-trash"></i></button>
                </div>
              </td>
            </tr>`;
        }).join('');
  };

  window.openTeacherModal = function (id) {
    const T = getGenderTerms();
    const t = id ? appData.teachers.find((x) => x.id === id) : null;
    document.getElementById('modal-teacher-title').textContent = t ? `تعديل بيانات ${T.theStaff} وإسناد الفصول` : `إضافة ${T.teacher} / ${T.staff}`;
    document.getElementById('tch-id').value = t ? t.id : '';
    document.getElementById('tch-name').value = t ? t.name : '';
    document.getElementById('tch-job-title').value = t ? (t.jobTitle || 'teacher') : 'teacher';
    document.getElementById('tch-phone').value = t ? (t.phone || '') : '';
    document.getElementById('tch-pin').value = t ? (t.pin || window.generateUniquePin()) : window.generateUniquePin();

    const assigned = new Set(t ? (Array.isArray(t.classIds) ? t.classIds : (t.circleIds || [])) : []);
    const box = document.getElementById('tch-classes-checkboxes');
    const classes = (appData.circles || []).slice().sort((a, b) => compareGradeAndClass(a.grade, a.className, b.grade, b.className));
    if (classes.length === 0) {
      box.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:var(--text-muted);font-size:0.83rem;padding:0.8rem;">لا توجد صفوف وفصول بعد — استورد الطلاب من نظام نور أو أضف الفصول من «إدارة الصفوف والفصول».</div>';
    } else {
      box.innerHTML = classes.map((c) => `
        <label style="display:flex;align-items:center;gap:7px;background:#fff;padding:0.45rem 0.65rem;border-radius:0.55rem;border:1px solid var(--border);cursor:pointer;font-size:0.82rem;font-weight:700;">
          <input type="checkbox" class="tch-class-cb" value="${escapeHtml(c.id)}" ${assigned.has(c.id) ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--primary);">
          <span>${escapeHtml(c.grade)} — فصل ${escapeHtml(c.className)}</span>
        </label>`).join('');
    }
    openModal('modal-teacher');
  };

  window.toggleAllTeacherClasses = function (checked) {
    document.querySelectorAll('.tch-class-cb').forEach((cb) => { cb.checked = checked; });
  };

  window.saveTeacher = function () {
    const id = document.getElementById('tch-id').value;
    const name = (document.getElementById('tch-name').value || '').trim();
    const jobTitle = document.getElementById('tch-job-title').value || 'teacher';
    const phone = normalizeSaudiPhone(document.getElementById('tch-phone').value || '');
    const pin = (document.getElementById('tch-pin').value || '').trim() || window.generateUniquePin();
    const classIds = Array.from(document.querySelectorAll('.tch-class-cb:checked')).map((cb) => cb.value);

    if (!name) return showToast('يرجى إدخال اسم الموظف أو المعلم', 'warning');
    if (!phone || phone.length !== 10) return showToast('رقم الجوال يجب أن يكون 10 أرقام (يبدأ بـ 05)', 'warning');

    if (id) {
      const ex = appData.teachers.find((x) => x.id === id);
      if (ex) Object.assign(ex, { name, jobTitle, phone, pin, classIds, circleIds: classIds });
    } else {
      appData.teachers.push({
        id: generateId('tch'),
        name, jobTitle, phone, pin, classIds, circleIds: classIds, active: true
      });
    }
    saveData();
    closeModal('modal-teacher');
    renderTeachersTab();
    showToast('تم حفظ بيانات الموظف وإسناد الفصول بنجاح ✓', 'success');
  };

  window.deleteTeacher = async function (id) {
    const t = appData.teachers.find((x) => x.id === id);
    if (!t) return;
    if (!(await appConfirm(`هل تريد حذف (${t.name})؟`, 'حذف موظف'))) return;
    appData.teachers = appData.teachers.filter((x) => x.id !== id);
    saveData();
    renderTeachersTab();
    showToast('تم الحذف بنجاح', 'info');
  };

  function parseJobTitleArabic(raw) {
    const s = normalizeHeaderText(raw);
    if (s.includes('مدير') || s.includes('قائد')) return 'principal';
    if (s.includes('وكيل')) return 'deputy';
    if (s.includes('موجه') || s.includes('مرشد')) return 'counselor';
    if (s.includes('نشاط') || s.includes('رائد')) return 'activity_leader';
    return 'teacher';
  }

  window.downloadTeachersTemplate = function () {
    const ws = XLSX.utils.aoa_to_sheet([
      ['اسم الموظف', 'الصفة الوظيفية', 'رقم الجوال', 'الصفوف والفصول (اختياري)'],
      ['عبدالله صالح الحربي', 'معلم', '0551112222', 'الأول المتوسط - 1، الأول المتوسط - 2'],
      ['سعد ناصر الدوسري', 'وكيل', '0553334444', 'الكل'],
      ['فهد محمد الزهراني', 'موجه', '0554445555', 'الكل'],
      ['خالد علي الشهري', 'رائد نشاط', '0556667777', 'الكل'],
      ['محمد إبراهيم السبيعي', 'مدير', '0558889999', 'الكل']
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'المعلمون');
    XLSX.writeFile(wb, 'قالب_المعلمين_والمنسوبين_الصعود_للقمة.xlsx');
  };

  window.importTeachersExcel = function (ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
      try {
        const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
        let headerRow = 0;
        let colName = 0, colRole = 1, colPhone = 2, colClasses = 3;

        for (let r = 0; r < Math.min(10, rows.length); r++) {
          const row = rows[r] || [];
          const joined = row.map(normalizeHeaderText).join(' ');
          if (joined.includes('الاسم') || joined.includes('المعلم') || joined.includes('الموظف')) {
            headerRow = r;
            colName = -1; colRole = -1; colPhone = -1; colClasses = -1;
            row.forEach((cell, ci) => {
              const n = normalizeHeaderText(cell);
              if (colName === -1 && (n.includes('اسم') || n.includes('معلم') || n.includes('موظف'))) colName = ci;
              else if (colRole === -1 && (n.includes('صفه') || n.includes('وظيف') || n.includes('مسمي') || n.includes('عمل'))) colRole = ci;
              else if (colPhone === -1 && (n.includes('جوال') || n.includes('هاتف'))) colPhone = ci;
              else if (colClasses === -1 && (n.includes('صفوف') || n.includes('فصول') || n.includes('فصل'))) colClasses = ci;
            });
            break;
          }
        }
        if (colName === -1) colName = 0;

        let added = 0;
        for (let r = headerRow + 1; r < rows.length; r++) {
          const row = rows[r] || [];
          const name = String(row[colName] || '').trim();
          if (!name || name.length < 2) continue;
          const jobTitle = colRole !== -1 ? parseJobTitleArabic(row[colRole]) : 'teacher';
          const phone = colPhone !== -1 ? normalizeSaudiPhone(row[colPhone]) : '';
          const rawCls = colClasses !== -1 ? String(row[colClasses] || '').trim() : '';

          let classIds = [];
          if (rawCls === 'الكل' || rawCls === 'جميع الفصول' || ['principal', 'deputy', 'counselor', 'activity_leader'].includes(jobTitle) && !rawCls) {
            classIds = (appData.circles || []).map((c) => c.id);
          } else if (rawCls) {
            const parts = rawCls.split(/[،,;]+/).map((x) => x.trim()).filter(Boolean);
            parts.forEach((p) => {
              const matched = (appData.circles || []).find((c) => p.includes(c.grade) && p.includes(c.className));
              if (matched) classIds.push(matched.id);
            });
          }

          const ex = appData.teachers.find((t) => (phone && t.phone === phone) || t.name === name);
          if (ex) {
            ex.jobTitle = jobTitle;
            if (phone) ex.phone = phone;
            if (classIds.length > 0) { ex.classIds = classIds; ex.circleIds = classIds; }
          } else {
            appData.teachers.push({
              id: generateId('tch'),
              name, jobTitle, phone,
              pin: window.generateUniquePin(),
              classIds, circleIds: classIds, active: true
            });
            added++;
          }
        }
        saveData();
        renderTeachersTab();
        showToast(`تم استيراد ${added} موظف/معلم بنجاح ✓`, 'success');
      } catch (err) {
        showToast('تعذر قراءة ملف الإكسل: ' + err.message, 'error');
      } finally {
        ev.target.value = '';
      }
    };
    reader.readAsArrayBuffer(file);
  };

  // إدارة الصفوف والفصول يدوياً
  window.openManageClassesModal = function () {
    renderClassesManageList();
    openModal('modal-classes');
  };

  function renderClassesManageList() {
    const el = document.getElementById('classes-manage-list');
    const classes = (appData.circles || []).slice().sort((a, b) => compareGradeAndClass(a.grade, a.className, b.grade, b.className));
    el.innerHTML = classes.length === 0
      ? '<p style="text-align:center;color:var(--text-muted);padding:1rem;">لا توجد فصول مضافة بعد.</p>'
      : classes.map((c) => {
          const cnt = appData.students.filter((s) => (s.classId || s.circleId) === c.id).length;
          return `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:0.5rem 0.75rem;border:1px solid var(--border);border-radius:0.65rem;margin-bottom:0.45rem;background:#f8fafc;">
              <div><strong>${escapeHtml(c.grade)} — فصل ${escapeHtml(c.className)}</strong> <span class="badge badge-info">${cnt} طالب</span></div>
              <button type="button" class="btn btn-sm btn-danger" onclick="deleteClassManual('${c.id}')"><i class="fas fa-trash"></i></button>
            </div>`;
        }).join('');
  }

  window.addClassManual = function () {
    const g = (document.getElementById('cls-new-grade').value || '').trim();
    const c = (document.getElementById('cls-new-name').value || '').trim();
    if (!g || !c) return showToast('أدخل الصف والفصل أولاً', 'warning');
    ensureClassExists(g, c);
    saveData();
    document.getElementById('cls-new-name').value = '';
    renderClassesManageList();
    showToast('تمت إضافة الفصل ✓', 'success');
  };

  window.deleteClassManual = async function (id) {
    if (!(await appConfirm('حذف هذا الفصل من القائمة؟', 'حذف فصل'))) return;
    appData.circles = appData.circles.filter((c) => c.id !== id);
    appData.teachers.forEach((t) => {
      t.classIds = (t.classIds || []).filter((cid) => cid !== id);
      t.circleIds = t.classIds;
    });
    saveData();
    renderClassesManageList();
    renderTeachersTab();
  };

  // =========================================================================
  // 9. تبويب نقاط التميز (خاص بالمشرف العام — جميع الطلاب والأيام السابقة والقادمة)
  // =========================================================================
  window.shiftAdminPointsDate = function (delta) {
    const el = document.getElementById('pts-admin-date');
    const cur = el && el.value ? new Date(el.value + 'T12:00:00') : new Date();
    cur.setDate(cur.getDate() + delta);
    const next = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
    if (el) el.value = next;
    renderPointsTab();
  };

  window.onPointsGradeFilterChange = function () {
    const grade = document.getElementById('pts-grade-filter').value;
    const cSel = document.getElementById('pts-class-filter');
    cSel.innerHTML = '<option value="all">جميع الفصول</option>' +
      getUniqueClassesForGrade(grade).map((cl) => `<option value="${escapeHtml(cl)}">فصل ${escapeHtml(cl)}</option>`).join('');
    renderPointsTab();
  };

  window.clearPointsHistoryFilter = function () {
    document.getElementById('pts-student-filter').value = 'all';
    document.getElementById('pts-from-date').value = '';
    document.getElementById('pts-to-date').value = '';
    renderPointsTab();
  };

  window.renderPointsTab = function () {
    const dateEl = document.getElementById('pts-admin-date');
    if (dateEl && !dateEl.value) dateEl.value = todayStr();
    const activeDate = (dateEl && dateEl.value) || todayStr();

    const hijriBadge = document.getElementById('pts-active-hijri-badge');
    if (hijriBadge) hijriBadge.innerHTML = `<i class="fas fa-calendar-day"></i> تاريخ الرصد المحدد: ${escapeHtml(formatHijriDate(activeDate, true))} (${activeDate})`;

    const gSel = document.getElementById('pts-grade-filter');
    const prevG = gSel.value || 'all';
    gSel.innerHTML = '<option value="all">جميع الصفوف</option>' + getUniqueGrades().map((g) => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`).join('');
    if (Array.from(gSel.options).some((o) => o.value === prevG)) gSel.value = prevG;

    const T = getGenderTerms();
    const sSel = document.getElementById('pts-student-filter');
    const prevS = sSel.value || 'all';
    sSel.innerHTML = `<option value="all">جميع ${T.theStudents}</option>` + (appData.students || []).map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join('');
    if (Array.from(sSel.options).some((o) => o.value === prevS)) sSel.value = prevS;

    const q = (document.getElementById('pts-search-input').value || '').trim().toLowerCase();
    const gFilter = gSel.value || 'all';
    const cFilter = document.getElementById('pts-class-filter').value || 'all';
    const fromDate = document.getElementById('pts-from-date').value || '';
    const toDate = document.getElementById('pts-to-date').value || '';
    const singleStudentId = sSel.value || 'all';

    // سجل طالب محدد إن اختير
    const histBox = document.getElementById('pts-student-history-box');
    if (singleStudentId !== 'all') {
      const stObj = appData.students.find((x) => x.id === singleStudentId);
      if (stObj) {
        const logs = getActivePointLogs()
          .filter((p) => p.studentId === stObj.id && (!fromDate || p.date >= fromDate) && (!toDate || p.date <= toDate))
          .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
        const totals = getStudentPointStats(stObj.id, fromDate, toDate);
        histBox.style.display = 'block';
        histBox.innerHTML = `
          <div style="background:#eff6ff;border:1.5px solid #93c5fd;border-radius:0.85rem;padding:0.9rem 1rem;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.65rem;">
              <div>
                <strong style="font-size:1rem;color:#1e3a8a;">سجل نقاط ${T.theStudent}: ${escapeHtml(stObj.name)} (${escapeHtml(getStudentClassLabel(stObj))})</strong>
                <div style="margin-top:4px;display:flex;gap:0.45rem;flex-wrap:wrap;">
                  <span class="badge badge-success">إيجابي: +${totals.positive}</span>
                  <span class="badge badge-danger">سلبي: ${totals.negative}</span>
                  <span class="badge badge-gold">الصافي: ${totals.net} نقطة</span>
                </div>
              </div>
              <button type="button" class="btn btn-sm btn-outline" onclick="clearPointsHistoryFilter()">العودة لجميع ${T.theStudents}</button>
            </div>
            <div class="table-responsive">
              <table>
                <thead><tr><th>التاريخ</th><th>القاعدة / السبب</th><th>النقاط</th><th>بواسطة</th><th>إجراءات</th></tr></thead>
                <tbody>
                  ${logs.length === 0 ? '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);">لا توجد حركات مسجلة.</td></tr>' :
                    logs.map((p) => `
                      <tr>
                        <td>${escapeHtml(formatHijriDate(p.date, true))}</td>
                        <td>${escapeHtml(p.criteriaName || p.note || 'تقييم')}</td>
                        <td><span class="badge ${Number(p.points) >= 0 ? 'badge-success' : 'badge-danger'}">${Number(p.points) >= 0 ? '+' + p.points : p.points}</span></td>
                        <td>${escapeHtml(p.recordedBy || '---')}</td>
                        <td>
                          <button type="button" class="btn btn-sm btn-outline" onclick="openCustomPointsModal('${stObj.id}', '${p.id}')"><i class="fas fa-edit"></i></button>
                          <button type="button" class="btn btn-sm btn-danger" onclick="deletePointLog('${p.id}')"><i class="fas fa-trash"></i></button>
                        </td>
                      </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>`;
      }
    } else {
      histBox.style.display = 'none';
    }

    const students = (appData.students || []).filter((s) => {
      if (gFilter !== 'all' && s.grade !== gFilter) return false;
      if (cFilter !== 'all' && s.className !== cFilter) return false;
      if (q && !`${s.name} ${s.nationalId || ''}`.toLowerCase().includes(q)) return false;
      return true;
    }).map((s) => ({
      student: s,
      stats: getStudentPointStats(s.id, fromDate, toDate)
    })).sort((a, b) => b.stats.net - a.stats.net || a.student.name.localeCompare(b.student.name, 'ar'));

    const grandNet = students.reduce((a, x) => a + x.stats.net, 0);
    document.getElementById('pts-total-summary-badge').textContent = `الصافي: ${grandNet} نقطة`;

    const rules = appData.pointCriteria || [];
    const ruleOptsHtml = '<option value="">-- اختر قاعدة (إيجابي / سلبي) --</option>' +
      rules.map((r) => {
        const val = Number(r.points) || 0;
        const sign = val >= 0 ? `+${val}` : `${val}`;
        const tag = val >= 0 ? '🟢' : '🔴';
        return `<option value="${escapeHtml(r.id)}">${tag} ${escapeHtml(r.name)} (${sign})</option>`;
      }).join('');

    const tbody = document.getElementById('pts-students-tbody');
    tbody.innerHTML = students.length === 0
      ? `<tr><td colspan="9" style="text-align:center;color:var(--text-muted);padding:1.4rem;">لا يوجد ${T.students}.</td></tr>`
      : students.map((item, idx) => {
          const s = item.student;
          const rankIcon = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
          return `
            <tr>
              <td><input type="checkbox" class="pts-cb" value="${escapeHtml(s.id)}" data-rank="${idx + 1}"></td>
              <td><strong>${rankIcon}</strong></td>
              <td><strong style="cursor:pointer;color:var(--primary-dark);text-decoration:underline;" onclick="openStudentFullReport('${s.id}')" title="عرض التقرير الكامل لنقاط ${T.theStudent} وتعديلها">${escapeHtml(s.name)}</strong></td>
              <td>${escapeHtml(getStudentClassLabel(s))}</td>
              <td><span class="badge badge-success">+${item.stats.positive}</span></td>
              <td><span class="badge badge-danger">${item.stats.negative}</span></td>
              <td><span class="badge badge-gold" style="font-size:0.88rem;">${item.stats.net}</span></td>
              <td>
                <div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;">
                  <select id="admin-rule-sel-${escapeHtml(s.id)}" class="form-control" style="padding:0.28rem 0.45rem;font-size:0.78rem;min-width:135px;max-width:185px;flex:1;">${ruleOptsHtml}</select>
                  <button type="button" class="btn btn-sm btn-primary" onclick="applyAdminRuleToStudent('${s.id}')">تطبيق</button>
                </div>
              </td>
              <td style="text-align:center;">
                <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center;">
                  <button type="button" class="btn btn-sm btn-primary" onclick="openStudentFullReport('${s.id}')" title="التقرير الكامل ${T.forStudent} (الإيجابية والسلبية والمُقيِّم) وتعديل الأيام"><i class="fas fa-file-invoice"></i> تقرير</button>
                  <button type="button" class="btn btn-sm btn-success" onclick="sendSingleCongratsWhatsApp('${s.id}', ${idx + 1})" title="إرسال رسالة تهنئة لولي الأمر عبر واتساب"><i class="fab fa-whatsapp"></i> تهنئة</button>
                </div>
              </td>
            </tr>`;
        }).join('');

    // أحدث الحركات في الجدول السفلي مع تعديل وحذف
    const recentLogs = getActivePointLogs()
      .filter((p) => (!fromDate || p.date >= fromDate) && (!toDate || p.date <= toDate))
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 80);

    document.getElementById('pts-logs-count-badge').textContent = `${recentLogs.length} حركة`;
    const logsBody = document.getElementById('pts-recent-logs-tbody');
    logsBody.innerHTML = recentLogs.length === 0
      ? '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:1rem;">لا توجد حركات تقييم مسجلة.</td></tr>'
      : recentLogs.map((p) => {
          const st = appData.students.find((x) => x.id === p.studentId);
          const val = Number(p.points) || 0;
          return `
            <tr>
              <td>${escapeHtml(formatHijriDate(p.date, true))}</td>
              <td><strong>${escapeHtml(st ? st.name : 'طالب')}</strong></td>
              <td>${escapeHtml(st ? getStudentClassLabel(st) : '---')}</td>
              <td>${escapeHtml(p.criteriaName || p.note || 'تقييم')}</td>
              <td><span class="badge ${val >= 0 ? 'badge-success' : 'badge-danger'}">${val >= 0 ? 'إيجابي' : 'سلبي'}</span></td>
              <td><strong style="color:${val >= 0 ? '#059669' : '#dc2626'};">${val >= 0 ? '+' + val : val}</strong></td>
              <td>${escapeHtml(p.recordedBy || '---')}</td>
              <td style="text-align:center;white-space:nowrap;">
                <button type="button" class="btn btn-sm btn-outline" onclick="openCustomPointsModal('${p.studentId}', '${p.id}')" title="تعديل الحركة"><i class="fas fa-edit"></i></button>
                <button type="button" class="btn btn-sm btn-danger" onclick="deletePointLog('${p.id}')" title="حذف الحركة"><i class="fas fa-trash"></i></button>
              </td>
            </tr>`;
        }).join('');
  };

  window.applyAdminRuleToStudent = function (studentId) {
    const sel = document.getElementById(`admin-rule-sel-${studentId}`);
    const ruleId = sel ? sel.value : '';
    if (!ruleId) return showToast('اختر قاعدة تميز (إيجابية أو سلبية) أولاً', 'warning');
    const rule = (appData.pointCriteria || []).find((r) => r.id === ruleId);
    const st = (appData.students || []).find((s) => s.id === studentId);
    if (!rule || !st) return;

    const activeDate = (document.getElementById('pts-admin-date').value || todayStr());
    const nowIso = new Date().toISOString();
    appData.pointLogs.push({
      id: generateId('pt'),
      studentId: st.id,
      classId: st.classId || st.circleId || '',
      circleId: st.classId || st.circleId || '',
      date: activeDate,
      criteriaId: rule.id,
      criteriaName: rule.name,
      ruleType: rule.type || (Number(rule.points) < 0 ? 'negative' : 'positive'),
      points: Number(rule.points) || 0,
      note: '',
      recordedBy: currentSession.userName,
      recordedByRole: currentSession.jobTitle || 'principal',
      createdAt: nowIso,
      updatedAt: nowIso
    });
    saveData(true);
    renderPointsTab();
    if (window.QamahCloud && window.QamahCloud.isCloudReady(appData.center)) triggerCloudSync(false, true);
    const sign = Number(rule.points) >= 0 ? `+${rule.points}` : `${rule.points}`;
    showToast(`تم تسجيل (${sign}) نقطة لـ ${st.name} بتاريخ ${activeDate} ✓`, 'success');
  };

  window.savePointsAndSync = function () {
    saveData(true);
    triggerCloudSync(true, true);
  };

  window.openCustomPointsModal = function (preStudentId, editLogId) {
    const sSel = document.getElementById('cpts-student');
    sSel.innerHTML = (appData.students || []).map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} — ${escapeHtml(getStudentClassLabel(s))}</option>`).join('');

    const editLog = editLogId ? appData.pointLogs.find((p) => p.id === editLogId) : null;
    document.getElementById('modal-cpts-title').textContent = editLog ? 'تعديل حركة نقاط تميز' : 'منح أو خصم نقاط مخصصة';
    document.getElementById('cpts-edit-log-id').value = editLog ? editLog.id : '';
    if (editLog) {
      sSel.value = editLog.studentId;
      document.getElementById('cpts-date').value = editLog.date || todayStr();
      const val = Number(editLog.points) || 0;
      document.getElementById('cpts-type').value = val < 0 ? 'negative' : 'positive';
      document.getElementById('cpts-value').value = Math.abs(val) || 1;
      document.getElementById('cpts-reason').value = editLog.criteriaName || editLog.note || '';
    } else {
      if (preStudentId) sSel.value = preStudentId;
      document.getElementById('cpts-date').value = (document.getElementById('pts-admin-date') && document.getElementById('pts-admin-date').value) || todayStr();
      document.getElementById('cpts-type').value = 'positive';
      document.getElementById('cpts-value').value = 5;
      document.getElementById('cpts-reason').value = '';
    }
    openModal('modal-custom-points');
  };

  window.submitCustomPoints = function () {
    const editId = document.getElementById('cpts-edit-log-id').value;
    const studentId = document.getElementById('cpts-student').value;
    const date = document.getElementById('cpts-date').value || todayStr();
    const type = document.getElementById('cpts-type').value || 'positive';
    const mag = Math.max(1, Math.abs(parseInt(document.getElementById('cpts-value').value, 10) || 1));
    const points = type === 'negative' ? -mag : mag;
    const reason = (document.getElementById('cpts-reason').value || '').trim() || (type === 'negative' ? 'خصم سلوكي' : 'تميز مخصص');

    const st = appData.students.find((s) => s.id === studentId);
    if (!st) return showToast('اختر طالباً أولاً', 'warning');

    const nowIso = new Date().toISOString();
    if (editId) {
      const log = appData.pointLogs.find((p) => p.id === editId);
      if (log) {
        Object.assign(log, {
          studentId: st.id,
          classId: st.classId || st.circleId || '',
          circleId: st.classId || st.circleId || '',
          date,
          criteriaName: reason,
          ruleType: type,
          points,
          updatedAt: nowIso
        });
      }
    } else {
      appData.pointLogs.push({
        id: generateId('pt'),
        studentId: st.id,
        classId: st.classId || st.circleId || '',
        circleId: st.classId || st.circleId || '',
        date,
        criteriaId: 'custom',
        criteriaName: reason,
        ruleType: type,
        points,
        note: '',
        recordedBy: currentSession.userName,
        recordedByRole: currentSession.jobTitle || 'principal',
        createdAt: nowIso,
        updatedAt: nowIso
      });
    }
    saveData(true);
    closeModal('modal-custom-points');
    refreshAllUI();
    refreshOpenStudentReportIfActive();
    if (window.QamahCloud && window.QamahCloud.isCloudReady(appData.center)) triggerCloudSync(false, true);
    showToast(editId ? 'تم تعديل حركة النقاط بنجاح ✓' : 'تم اعتماد النقاط بنجاح ✓', 'success');
  };

  // =========================================================================
  // 9.5. نافذة التقرير الكامل للطالب (النقاط الإيجابية والسلبية والمُقيِّم وتعديل الأيام)
  // =========================================================================
  function formatEvaluatorWithRole(log) {
    const T = getGenderTerms();
    const name = (log && log.recordedBy) || T.supervisor;
    const roleCode = (log && log.recordedByRole) || '';
    const roleLabel = JOB_TITLES[roleCode] ? getJobTitleMeta(roleCode).label : '';
    if (!roleLabel || name.includes(roleLabel) || name === 'المشرف العام' || name === 'المشرفة العامة') return name;
    return `${name} (${roleLabel})`;
  }

  function refreshOpenStudentReportIfActive() {
    const modal = document.getElementById('modal-student-report');
    if (modal && modal.classList.contains('open')) {
      renderStudentFullReportBody();
    }
  }

  window.openStudentFullReport = function (studentId) {
    const T = getGenderTerms();
    const st = (appData.students || []).find((s) => s.id === studentId);
    if (!st) return;
    document.getElementById('sr-student-id').value = st.id;
    document.getElementById('sr-from-date').value = '';
    document.getElementById('sr-to-date').value = '';
    document.getElementById('sr-type-filter').value = 'all';
    document.getElementById('sr-modal-title').innerHTML = `<i class="fas fa-file-invoice" style="color:#fbbf24;"></i> التقرير الكامل ${T.forStudent}: ${escapeHtml(st.name)}`;
    renderStudentFullReportBody();
    openModal('modal-student-report');
  };

  window.renderStudentFullReportBody = function () {
    const studentId = document.getElementById('sr-student-id').value;
    const st = (appData.students || []).find((s) => s.id === studentId);
    if (!st) return;
    const fromD = document.getElementById('sr-from-date').value || '';
    const toD = document.getElementById('sr-to-date').value || '';
    const typeF = document.getElementById('sr-type-filter').value || 'all';

    const stats = getStudentPointStats(st.id, fromD, toD);
    const logs = getActivePointLogs()
      .filter((p) => {
        if (p.studentId !== st.id) return false;
        if (fromD && p.date && p.date < fromD) return false;
        if (toD && p.date && p.date > toD) return false;
        const val = Number(p.points) || 0;
        if (typeF === 'positive' && val < 0) return false;
        if (typeF === 'negative' && val >= 0) return false;
        return true;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));

    const summaryEl = document.getElementById('sr-summary-header');
    if (summaryEl) {
      summaryEl.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.75rem;">
          <div>
            <h3 style="font-size:1.15rem;font-weight:900;color:var(--secondary);margin-bottom:3px;">${escapeHtml(st.name)}</h3>
            <div style="font-size:0.84rem;color:var(--text-muted);font-weight:700;">
              الصف والفصل: <strong style="color:var(--primary);">${escapeHtml(getStudentClassLabel(st))}</strong>
              ${st.nationalId ? ` • الهوية: <span dir="ltr" style="font-family:monospace;">${escapeHtml(st.nationalId)}</span>` : ''}
              ${st.guardianPhone ? ` • جوال ولي الأمر: <span dir="ltr" style="font-family:monospace;">${escapeHtml(st.guardianPhone)}</span>` : ''}
            </div>
          </div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center;">
            <span class="badge badge-success" style="font-size:0.86rem;padding:0.35rem 0.8rem;">الإيجابي: +${stats.positive}</span>
            <span class="badge badge-danger" style="font-size:0.86rem;padding:0.35rem 0.8rem;">السلبي: ${stats.negative}</span>
            <span class="badge badge-gold" style="font-size:0.95rem;padding:0.38rem 0.9rem;">المجموع الصافي: ${stats.net} نقطة</span>
            <span class="badge badge-info" style="font-size:0.82rem;">عدد الحركات: ${logs.length}</span>
          </div>
        </div>`;
    }

    const tbody = document.getElementById('sr-movements-tbody');
    if (!tbody) return;
    const isAdmin = currentSession.role === 'admin';
    tbody.innerHTML = logs.length === 0
      ? '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:1.5rem;">لا توجد نقاط إيجابية أو سلبية مسجلة لهذا الطالب في الفترة المحددة.</td></tr>'
      : logs.map((p, idx) => {
          const val = Number(p.points) || 0;
          const isPos = val >= 0;
          const evaluator = formatEvaluatorWithRole(p);
          return `
            <tr>
              <td>${idx + 1}</td>
              <td><strong>${escapeHtml(formatHijriDate(p.date, true))}</strong></td>
              <td dir="ltr" style="font-family:monospace;font-size:0.82rem;color:var(--text-muted);">${escapeHtml(p.date || '---')}</td>
              <td><span class="badge ${isPos ? 'badge-success' : 'badge-danger'}">${isPos ? 'إيجابي (+)' : 'سلبي (-)'}</span></td>
              <td><strong>${escapeHtml(p.criteriaName || p.note || 'تقييم')}</strong></td>
              <td><strong style="font-size:0.95rem;color:${isPos ? '#059669' : '#dc2626'};">${isPos ? '+' + val : val}</strong></td>
              <td><span class="badge badge-info"><i class="fas fa-user-check"></i> ${escapeHtml(evaluator)}</span></td>
              <td style="text-align:center;white-space:nowrap;">
                ${isAdmin ? `
                  <button type="button" class="btn btn-sm btn-outline" onclick="openCustomPointsModal('${st.id}', '${p.id}')" title="تعديل النقطة أو التاريخ"><i class="fas fa-edit"></i> تعديل</button>
                  <button type="button" class="btn btn-sm btn-danger" onclick="deletePointLog('${p.id}')" title="حذف الحركة"><i class="fas fa-trash"></i></button>
                ` : '<span style="color:var(--text-muted);font-size:0.78rem;">اطلاع فقط</span>'}
              </td>
            </tr>`;
        }).join('');
  };

  window.addPointFromStudentReport = function () {
    const stId = document.getElementById('sr-student-id').value;
    if (stId) openCustomPointsModal(stId, '');
  };

  window.printStudentFullReport = function () {
    const studentId = document.getElementById('sr-student-id').value;
    const st = (appData.students || []).find((s) => s.id === studentId);
    if (!st) return;
    const fromD = document.getElementById('sr-from-date').value || '';
    const toD = document.getElementById('sr-to-date').value || '';
    const typeF = document.getElementById('sr-type-filter').value || 'all';
    const stats = getStudentPointStats(st.id, fromD, toD);
    const logs = getActivePointLogs()
      .filter((p) => {
        if (p.studentId !== st.id) return false;
        if (fromD && p.date && p.date < fromD) return false;
        if (toD && p.date && p.date > toD) return false;
        const val = Number(p.points) || 0;
        if (typeF === 'positive' && val < 0) return false;
        if (typeF === 'negative' && val >= 0) return false;
        return true;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));

    const periodLbl = (fromD || toD) ? `الفترة: من ${fromD || 'البداية'} إلى ${toD || 'اليوم'}` : 'جميع التواريخ المسجلة';
    const rowsHtml = logs.length === 0
      ? '<tr><td colspan="7" style="text-align:center;">لا توجد حركات مسجلة.</td></tr>'
      : logs.map((p, i) => {
          const val = Number(p.points) || 0;
          return `<tr><td>${i + 1}</td><td>${escapeHtml(formatHijriDate(p.date, true))}</td><td>${escapeHtml(p.date || '')}</td><td>${val >= 0 ? 'إيجابي (+)' : 'سلبي (-)'}</td><td>${escapeHtml(p.criteriaName || p.note || '')}</td><td><strong>${val >= 0 ? '+' + val : val}</strong></td><td>${escapeHtml(formatEvaluatorWithRole(p))}</td></tr>`;
        }).join('');

    const T = getGenderTerms();
    const html = `
      <div style="background:#f8fafc;border:1.5px solid #cbd5e1;border-radius:10px;padding:12px 15px;margin-bottom:12px;line-height:1.9;font-size:14px;">
        <strong>${T.theStudent}:</strong> ${escapeHtml(st.name)} &nbsp;|&nbsp;
        <strong>الصف والفصل:</strong> ${escapeHtml(getStudentClassLabel(st))} &nbsp;|&nbsp;
        <strong>الهوية الوطنية:</strong> ${escapeHtml(st.nationalId || '---')} &nbsp;|&nbsp;
        <strong>جوال ولي الأمر:</strong> ${escapeHtml(st.guardianPhone || '---')}<br>
        <strong>النقاط الإيجابية:</strong> +${stats.positive} &nbsp;|&nbsp;
        <strong>النقاط السلبية:</strong> ${stats.negative} &nbsp;|&nbsp;
        <strong>المجموع الصافي:</strong> ${stats.net} نقطة &nbsp;|&nbsp;
        <strong>النطاق:</strong> ${escapeHtml(periodLbl)}
      </div>
      <table>
        <thead><tr><th>#</th><th>التاريخ الهجري</th><th>الميلادي</th><th>النوع</th><th>القاعدة / السبب</th><th>النقاط</th><th>المُقيِّم</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>`;
    showPrintPreview(`التقرير الكامل ${T.forStudent} — ${st.name}`, html, `تقرير_${T.theStudent}_${st.name}`, true);
  };

  window.deletePointLog = async function (logId) {
    const log = appData.pointLogs.find((p) => p.id === logId);
    if (!log) return;
    if (!(await appConfirm(`حذف حركة (${log.criteriaName} : ${log.points})؟`, 'حذف حركة نقاط'))) return;
    const nowIso = new Date().toISOString();
    appData.pointLogs.push({
      id: `rev_${log.id}`,
      studentId: log.studentId,
      classId: log.classId || '',
      circleId: log.circleId || '',
      date: log.date || todayStr(),
      criteriaId: 'revoke',
      criteriaName: `إلغاء: ${log.criteriaName || ''}`,
      ruleType: 'revoke',
      points: -(Number(log.points) || 0),
      note: `REV:${log.id}`,
      recordedBy: currentSession.userName,
      recordedByRole: 'principal',
      createdAt: nowIso,
      updatedAt: nowIso
    });
    saveData(true);
    refreshAllUI();
    refreshOpenStudentReportIfActive();
    if (window.QamahCloud && window.QamahCloud.isCloudReady(appData.center)) triggerCloudSync(false, true);
    showToast('تم حذف الحركة وتحديث رصيد الطالب ✓', 'info');
  };

  window.selectTopPointsStudents = function (n) {
    const T = getGenderTerms();
    const cbs = Array.from(document.querySelectorAll('.pts-cb'));
    cbs.forEach((cb, i) => { cb.checked = i < n; });
    showToast(`تم تحديد الأوائل (${Math.min(n, cbs.length)} ${T.student})`, 'info');
  };

  // =========================================================================
  // 10. تبويب قواعد التميز (إيجابية وسلبية + صلاحية الظهور)
  // =========================================================================
  window.onRuleTypeSelectChange = function () {
    const type = document.getElementById('rule-new-type').value;
    const lbl = document.getElementById('rule-points-label');
    if (lbl) lbl.textContent = type === 'negative' ? 'قيمة الخصم (تُخصم تلقائياً بالسالب -):' : 'قيمة النقاط (تُضاف تلقائياً بالموجب +):';
  };

  window.renderExcellenceRulesTab = function () {
    const T = getGenderTerms();
    const rules = appData.pointCriteria || [];
    document.getElementById('exc-rules-count-badge').textContent = `${rules.length} قاعدة تميز`;
    const tbody = document.getElementById('excellence-rules-tbody');
    tbody.innerHTML = rules.length === 0
      ? '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:1.2rem;">لا توجد قواعد بعد.</td></tr>'
      : rules.map((r, i) => {
          const isNeg = r.type === 'negative' || Number(r.points) < 0;
          const val = Number(r.points) || 0;
          const visBadge = r.visibility === 'leadership'
            ? `<span class="badge badge-purple"><i class="fas fa-user-shield"></i> ${T.leadershipRolesList}</span>`
            : `<span class="badge badge-info"><i class="fas fa-users"></i> الجميع (${T.allRolesList})</span>`;
          return `
            <tr>
              <td>${i + 1}</td>
              <td><strong>${escapeHtml(r.name)}</strong></td>
              <td><span class="badge ${isNeg ? 'badge-danger' : 'badge-success'}">${isNeg ? `سلبي (${val})` : `إيجابي (+${Math.abs(val)})`}</span></td>
              <td>${visBadge}</td>
              <td style="text-align:center;white-space:nowrap;">
                <button type="button" class="btn btn-sm btn-outline" onclick="editExcellenceRule('${r.id}')"><i class="fas fa-edit"></i></button>
                <button type="button" class="btn btn-sm btn-danger" onclick="deleteExcellenceRule('${r.id}')"><i class="fas fa-trash"></i></button>
              </td>
            </tr>`;
        }).join('');
  };

  window.saveExcellenceRuleFromTab = function () {
    const editId = document.getElementById('rule-edit-id').value;
    const type = document.getElementById('rule-new-type').value || 'positive';
    const name = (document.getElementById('rule-new-name').value || '').trim();
    const mag = Math.max(1, Math.abs(parseInt(document.getElementById('rule-new-points').value, 10) || 5));
    const points = type === 'negative' ? -mag : mag;
    const visibility = document.getElementById('rule-new-visibility').value === 'leadership' ? 'leadership' : 'all';

    if (!name) return showToast('يرجى كتابة مسمى القاعدة', 'warning');

    if (editId) {
      const ex = appData.pointCriteria.find((r) => r.id === editId);
      if (ex) Object.assign(ex, { name, type, points, visibility, color: type === 'negative' ? '#dc2626' : '#059669' });
    } else {
      appData.pointCriteria.push({
        id: generateId('rule'),
        name, type, points, visibility,
        color: type === 'negative' ? '#dc2626' : '#059669'
      });
    }
    cancelEditRule();
    saveData();
    renderExcellenceRulesTab();
    showToast('تم حفظ قاعدة التميز ومزامنتها للتطبيق بنجاح ✓', 'success');
  };

  window.editExcellenceRule = function (id) {
    const r = appData.pointCriteria.find((x) => x.id === id);
    if (!r) return;
    document.getElementById('rule-edit-id').value = r.id;
    document.getElementById('rule-new-type').value = r.type === 'negative' || Number(r.points) < 0 ? 'negative' : 'positive';
    onRuleTypeSelectChange();
    document.getElementById('rule-new-name').value = r.name;
    document.getElementById('rule-new-points').value = Math.abs(Number(r.points) || 5);
    document.getElementById('rule-new-visibility').value = r.visibility === 'leadership' ? 'leadership' : 'all';
    document.getElementById('rule-form-title').innerHTML = '<i class="fas fa-edit" style="color:var(--primary);"></i> تعديل قاعدة التميز';
    document.getElementById('rule-save-btn-text').textContent = 'حفظ التعديل ومزامنته';
    document.getElementById('rule-cancel-edit-btn').style.display = 'inline-flex';
  };

  window.cancelEditRule = function () {
    document.getElementById('rule-edit-id').value = '';
    document.getElementById('rule-new-name').value = '';
    document.getElementById('rule-new-points').value = '5';
    document.getElementById('rule-new-type').value = 'positive';
    document.getElementById('rule-new-visibility').value = 'all';
    onRuleTypeSelectChange();
    document.getElementById('rule-form-title').innerHTML = '<i class="fas fa-plus-circle" style="color:var(--gold-bright);"></i> إضافة قاعدة تميز (إيجابية أو سلبية)';
    document.getElementById('rule-save-btn-text').textContent = 'حفظ القاعدة ومزامنتها للتطبيق';
    document.getElementById('rule-cancel-edit-btn').style.display = 'none';
  };

  window.deleteExcellenceRule = async function (id) {
    if (!(await appConfirm('حذف هذه القاعدة من قواعد التميز؟', 'حذف قاعدة'))) return;
    appData.pointCriteria = appData.pointCriteria.filter((r) => r.id !== id);
    saveData();
    renderExcellenceRulesTab();
    showToast('تم حذف القاعدة', 'info');
  };

  window.resetDefaultExcellenceRules = async function () {
    if (!(await appConfirm('استعادة قواعد التميز الافتراضية (إيجابية وسلبية)؟', 'استعادة القواعد'))) return;
    appData.pointCriteria = defaultCriteria();
    saveData();
    renderExcellenceRulesTab();
    showToast('تمت استعادة القواعد الافتراضية ✓', 'success');
  };

  // =========================================================================
  // 11. إرسال تطبيق الجوال للمعلمين وأولياء الأمور والباركود ورسائل التهنئة التربوية
  // =========================================================================
  function buildMobilePortalUrl(extraParams) {
    const base = MOBILE_PORTAL_URL;
    const params = new URLSearchParams();
    params.set('c', appData.center.centerCode);
    if (appData.center.cloudUrl) params.set('u', appData.center.cloudUrl);
    if (appData.center.cloudAnonKey) params.set('k', appData.center.cloudAnonKey);
    if (appData.center.name) params.set('pn', appData.center.name);
    if (appData.center.organization) params.set('on', appData.center.organization);
    params.set('g', appData.center.gender === 'girls' ? 'girls' : 'boys');
    if (extraParams) {
      Object.keys(extraParams).forEach((k) => { if (extraParams[k]) params.set(k, extraParams[k]); });
    }
    return `${base}?${params.toString()}`;
  }

  function buildTeacherPortalMessage(t) {
    const T = getGenderTerms();
    const jt = getJobTitleMeta(t.jobTitle);
    const url = buildMobilePortalUrl({ role: 'staff', p: t.pin });
    const greet = T.isGirls ? `أهلاً بكِ أ. ${t.name}` : `أهلاً بك أ. ${t.name}`;
    const pinLbl = T.isGirls ? 'الرقم السري الخاص بكِ' : 'الرقم السري الخاص بك';
    return `السلام عليكم ورحمة الله وبركاته\n${greet} (${jt.label})\nفي برنامج *${appData.center.name}* — ${appData.center.organization}\n\n🔗 رابط تطبيق تقييم ${T.theStudents}:\n${url}\n\n🏫 رمز المدرسة: ${appData.center.centerCode}\n🔐 ${pinLbl}: ${t.pin}\n\n📱 لتثبيته كتطبيق على الشاشة الرئيسية:\n• الآيفون (Safari): اضغط زر المشاركة (⬆️) ← إضافة إلى الشاشة الرئيسية.\n• الجالاكسي والأندرويد (Chrome): اضغط القائمة (⋮) ← إضافة إلى الشاشة الرئيسية.`;
  }

  function buildGuardianPortalMessage(phoneKey) {
    const T = getGenderTerms();
    const acc = appData.guardianAccounts[phoneKey];
    const sons = appData.students.filter((s) => normalizePhoneKey(s.guardianPhone) === phoneKey);
    const sonsNames = sons.map((s) => `• ${s.name} (${s.grade} - فصل ${s.className})`).join('\n');
    const url = buildMobilePortalUrl({ role: 'parent', p: acc ? acc.pin : '' });
    const guardianAddress = T.isGirls
      ? (sons.length > 1 ? 'ولي أمر الطالبات الفاضل' : 'ولي أمر الطالبة الفاضل')
      : (sons.length > 1 ? 'ولي أمر الطلاب الفاضل' : 'ولي أمر الطالب الفاضل');
    const childrenPhrase = T.isGirls
      ? (sons.length > 1 ? 'بناتكم' : 'ابنتكم')
      : (sons.length > 1 ? 'أبنائكم' : 'ابنكم');
    return `السلام عليكم ورحمة الله وبركاته\n${guardianAddress}، يسعدنا في *${appData.center.organization}* إتاحة تطبيق *${appData.center.name}* لمتابعة المجموع الكلي لنقاط تميز ${childrenPhrase} مباشرة (للاطلاع فقط):\n\n${sonsNames}\n\n🔗 رابط بوابة ولي الأمر:\n${url}\n\n🏫 رمز المدرسة: ${appData.center.centerCode}\n🔐 الرقم السري الخاص بك: ${acc ? acc.pin : ''}\n\n📱 لتثبيته كتطبيق على جوالك:\n• الآيفون (Safari): اضغط زر المشاركة (⬆️) ← إضافة إلى الشاشة الرئيسية.\n• الأندرويد (Chrome): اضغط (⋮) ← إضافة إلى الشاشة الرئيسية.`;
  }

  async function sendWhatsAppSafe(phone, message, attachment) {
    const cleanPhone = normalizeSaudiPhone(phone);
    if (!cleanPhone || cleanPhone.length < 9) return { success: false, error: 'رقم جوال غير صالح' };
    if (window.electronAPI && window.electronAPI.sendWhatsAppMessage && waConnectedFlag) {
      return await window.electronAPI.sendWhatsAppMessage({ phone: cleanPhone, message, attachment });
    }
    const intl = cleanPhone.startsWith('0') ? '966' + cleanPhone.slice(1) : cleanPhone;
    const waUrl = `https://wa.me/${intl}?text=${encodeURIComponent(message || '')}`;
    if (window.electronAPI && window.electronAPI.openExternal) await window.electronAPI.openExternal(waUrl);
    else window.open(waUrl, '_blank');
    return { success: true, viaBrowser: true };
  }

  function openWhatsAppPreviewModal(job) {
    activeWaPreviewJob = job;
    document.getElementById('wa-preview-title').innerHTML = `<i class="fab fa-whatsapp"></i> ${escapeHtml(job.title || 'معاينة رسالة الواتساب')}`;
    document.getElementById('wa-preview-recipients-bar').innerHTML = job.recipientsSummary || '';
    document.getElementById('wa-preview-message').value = job.sampleMessage || '';
    openModal('modal-wa-preview');
  }

  window.confirmWaPreviewSend = async function () {
    if (!activeWaPreviewJob) return;
    const editedMsg = document.getElementById('wa-preview-message').value;
    const job = activeWaPreviewJob;
    closeModal('modal-wa-preview');

    if (job.type === 'single_text') {
      const res = await sendWhatsAppSafe(job.phone, editedMsg);
      if (res && res.success) showToast('تم الإرسال عبر الواتساب بنجاح ✓', 'success');
      else showToast('تعذر الإرسال: ' + ((res && res.error) || 'تأكد من ربط الواتساب في الإعدادات'), 'error');
      return;
    }

    if (job.type === 'bulk_text') {
      if (!waConnectedFlag) {
        showToast('يرجى ربط واتساب المدرسة من تبويب «الإعدادات والسحابة» أولاً للإرسال الجماعي التلقائي.', 'warning');
        return;
      }
      cancelCertSending = false;
      openModal('modal-cert-progress');
      const logEl = document.getElementById('cert-progress-log');
      logEl.innerHTML = '';
      let sent = 0;
      for (let i = 0; i < job.items.length; i++) {
        if (cancelCertSending) break;
        const item = job.items[i];
        document.getElementById('cert-progress-summary').textContent = `جاري الإرسال (${i + 1} / ${job.items.length}): ${item.label}`;
        document.getElementById('cert-progress-bar').style.width = `${Math.round(((i + 1) / job.items.length) * 100)}%`;
        const res = await sendWhatsAppSafe(item.phone, item.message);
        if (res && res.success) { sent++; logEl.innerHTML += `<div style="color:#059669;">✓ ${escapeHtml(item.label)}</div>`; }
        else { logEl.innerHTML += `<div style="color:#dc2626;">✗ ${escapeHtml(item.label)}: ${escapeHtml((res && res.error) || 'فشل')}</div>`; }
        await new Promise((r) => setTimeout(r, 900));
      }
      document.getElementById('cert-progress-summary').textContent = `اكتمل الإرسال: تم إرسال ${sent} من ${job.items.length}`;
      return;
    }
  };

  window.cancelBulkCertSend = function () { cancelCertSending = true; };

  window.sendTeacherLoginWhatsApp = function (id) {
    const t = appData.teachers.find((x) => x.id === id);
    if (!t || !t.phone) return showToast('لا يوجد رقم جوال مسجل لهذا الموظف', 'warning');
    openWhatsAppPreviewModal({
      type: 'single_text',
      title: `إرسال تطبيق التقييم إلى: ${t.name}`,
      phone: t.phone,
      recipientsSummary: `المستلم: <strong>${escapeHtml(t.name)}</strong> (${getJobTitleMeta(t.jobTitle).label}) — جوال: <span dir="ltr">${escapeHtml(t.phone)}</span>`,
      sampleMessage: buildTeacherPortalMessage(t)
    });
  };

  window.sendAllTeachersLoginWhatsApp = function () {
    const T = getGenderTerms();
    const valid = (appData.teachers || []).filter((t) => t.phone && t.phone.length >= 9);
    if (valid.length === 0) return showToast(`لا يوجد ${T.teachers} بأرقام جوالات صالحة`, 'warning');
    openWhatsAppPreviewModal({
      type: 'bulk_text',
      title: `إرسال التطبيق لجميع ${T.theTeachersGen} و${T.theStaffPluralGen}`,
      recipientsSummary: `سيتم إرسال رابط التطبيق والرقم السري إلى <strong>${valid.length} ${T.staff}/${T.teacher}</strong>.`,
      sampleMessage: buildTeacherPortalMessage(valid[0]),
      items: valid.map((t) => ({ label: `${t.name} (${getJobTitleMeta(t.jobTitle).label})`, phone: t.phone, message: buildTeacherPortalMessage(t) }))
    });
  };

  window.sendGuardianLoginWhatsApp = function (phoneKey) {
    syncGuardianAccountsFromStudents(true);
    const acc = appData.guardianAccounts[phoneKey];
    if (!acc || !acc.phone) return showToast('رقم جوال ولي الأمر غير صالح', 'warning');
    const sons = appData.students.filter((s) => normalizePhoneKey(s.guardianPhone) === phoneKey);
    openWhatsAppPreviewModal({
      type: 'single_text',
      title: 'إرسال تطبيق ولي الأمر عبر الواتساب',
      phone: acc.phone,
      recipientsSummary: `ولي أمر: <strong>${escapeHtml(sons.map((s) => s.name).join('، '))}</strong> — جوال: <span dir="ltr">${escapeHtml(acc.phone)}</span>`,
      sampleMessage: buildGuardianPortalMessage(phoneKey)
    });
  };

  window.sendAllGuardiansLoginWhatsApp = function () {
    syncGuardianAccountsFromStudents(true);
    const keys = Object.keys(appData.guardianAccounts || {}).filter((k) => appData.guardianAccounts[k].phone && appData.students.some((s) => normalizePhoneKey(s.guardianPhone) === k));
    if (keys.length === 0) return showToast('لا توجد أرقام جوالات أولياء أمور صالحة', 'warning');
    openWhatsAppPreviewModal({
      type: 'bulk_text',
      title: 'إرسال تطبيق بوابة ولي الأمر لجميع أولياء الأمور',
      recipientsSummary: `سيتم إرسال رابط التطبيق والرقم السري إلى <strong>${keys.length} ولي أمر</strong> (مع دمج الإخوة تلقائياً).`,
      sampleMessage: buildGuardianPortalMessage(keys[0]),
      items: keys.map((k) => {
        const sons = appData.students.filter((s) => normalizePhoneKey(s.guardianPhone) === k);
        return { label: `ولي أمر: ${sons.map((s) => s.name).join('، ')}`, phone: appData.guardianAccounts[k].phone, message: buildGuardianPortalMessage(k) };
      })
    });
  };

  window.openTeacherQrModal = async function (id) {
    const t = appData.teachers.find((x) => x.id === id);
    if (!t) return;
    const url = buildMobilePortalUrl({ role: 'staff', p: t.pin });
    const qrRes = window.electronAPI && window.electronAPI.generateQR ? await window.electronAPI.generateQR(url) : null;
    document.getElementById('access-qr-title').textContent = `باركود دخول: ${t.name} (${getJobTitleMeta(t.jobTitle).label})`;
    document.getElementById('access-qr-body').innerHTML = `
      ${qrRes && qrRes.success ? `<img src="${qrRes.dataUrl}" style="width:210px;height:210px;border:2px solid #bfdbfe;border-radius:12px;padding:6px;margin-bottom:0.75rem;">` : ''}
      <div style="background:#f8fafc;border:1px solid var(--border);border-radius:0.8rem;padding:0.75rem;margin-bottom:0.75rem;">
        <div>رمز المدرسة: <strong dir="ltr">${escapeHtml(appData.center.centerCode)}</strong></div>
        <div>الرقم السري: <strong style="font-size:1.2rem;color:var(--primary);">${escapeHtml(t.pin)}</strong></div>
      </div>
      <button type="button" class="btn btn-sm btn-outline" onclick="copyTextQuick('${escapeHtml(url)}', 'تم نسخ رابط الدخول')">نسخ رابط الدخول</button>`;
    openModal('modal-access-qr');
  };

  window.openGuardianQrModal = async function (phoneKey) {
    const T = getGenderTerms();
    const acc = appData.guardianAccounts[phoneKey];
    if (!acc) return;
    const url = buildMobilePortalUrl({ role: 'parent', p: acc.pin });
    const qrRes = window.electronAPI && window.electronAPI.generateQR ? await window.electronAPI.generateQR(url) : null;
    const sons = appData.students.filter((s) => normalizePhoneKey(s.guardianPhone) === phoneKey);
    document.getElementById('access-qr-title').textContent = `باركود بوابة ولي الأمر (${sons.length} ${sons.length > 1 ? T.sons : T.son})`;
    document.getElementById('access-qr-body').innerHTML = `
      ${qrRes && qrRes.success ? `<img src="${qrRes.dataUrl}" style="width:210px;height:210px;border:2px solid #c4b5fd;border-radius:12px;padding:6px;margin-bottom:0.75rem;">` : ''}
      <div style="background:#f5f3ff;border:1px solid #c4b5fd;border-radius:0.8rem;padding:0.75rem;margin-bottom:0.75rem;">
        <div style="font-weight:800;color:#4c1d95;margin-bottom:4px;">${escapeHtml(sons.map((s) => s.name).join(' • '))}</div>
        <div>رمز المدرسة: <strong dir="ltr">${escapeHtml(appData.center.centerCode)}</strong> | الرقم السري: <strong style="color:#6d28d9;">${escapeHtml(acc.pin)}</strong></div>
      </div>
      <button type="button" class="btn btn-sm btn-outline" onclick="copyTextQuick('${escapeHtml(url)}', 'تم نسخ رابط ولي الأمر')">نسخ رابط ولي الأمر</button>`;
    openModal('modal-access-qr');
  };

  // رسالة تهنئة تربوية وتشجيعية راقية لولي الأمر بدون شهادات (لأول 30 طالب/طالبة)
  function buildCongratsWhatsAppMessage(student, rank, totalPoints) {
    const T = getGenderTerms();
    const school = appData.center.organization || 'إدارة المدرسة';
    const prog = appData.center.name || 'الصعود للقمة';
    const clsLabel = getStudentClassLabel(student);
    const sup = appData.center.generalSupervisor || 'إدارة المدرسة';
    if (T.isGirls) {
      return `السلام عليكم ورحمة الله وبركاته 🌿\nولي أمر الطالبة الفاضل،\n\nتتقدم *${school}* بأسمى آيات التهنئة والتقدير لكم ولأسرتكم الكريمة، بمناسبة تميّز وتفوّق ابنتكم النجيبة:\n🌟 *${student.name}* (${clsLabel})\n\nوحصولها على *المركز (${rank})* ضمن نخبة الأوائل في برنامج *${prog}* برصيد مشرّف بلغ *(${totalPoints} نقطة)*، وذلك نظير انضباطها الراقي، وخلقها الرفيع، وتفاعلها الإيجابي الذي يبعث على الفخر والاعتزاز.\n\nإن هذا التميز هو ثمرة مباركة لغرسكم الطيب ومتابعتكم الواعية، ونسأل الله العلي القدير أن يبارك فيها، ويزيدها رفعةً وتوفيقاً، وأن يقرّ أعينكم بصلاحها ونجاحها دائماً في طريق القمة.\n\nمع خالص التقدير والامتنان 💐\n*${school}*\n_${sup}_`;
    }
    return `السلام عليكم ورحمة الله وبركاته 🌿\nولي أمر الطالب الفاضل،\n\nتتقدم *${school}* بأسمى آيات التهنئة والتقدير لكم ولأسرتكم الكريمة، بمناسبة تميّز وتفوّق ابنكم النجيب:\n🌟 *${student.name}* (${clsLabel})\n\nوحصوله على *المركز (${rank})* ضمن نخبة الأوائل في برنامج *${prog}* برصيد مشرّف بلغ *(${totalPoints} نقطة)*، وذلك نظير انضباطه الراقي، وخلقه الرفيع، وتفاعله الإيجابي الذي يبعث على الفخر والاعتزاز.\n\nإن هذا التميز هو ثمرة مباركة لغرسكم الطيب ومتابعتكم الواعية، ونسأل الله العلي القدير أن يبارك فيه، ويزيده رفعةً وتوفيقاً، وأن يقرّ أعينكم بصلاحه ونجاحه دائماً في طريق القمة.\n\nمع خالص التقدير والامتنان 💐\n*${school}*\n_${sup}_`;
  }

  window.sendSingleCongratsWhatsApp = function (studentId, rank) {
    const T = getGenderTerms();
    const st = appData.students.find((s) => s.id === studentId);
    if (!st) return;
    if (!st.guardianPhone || normalizeSaudiPhone(st.guardianPhone).length < 9) {
      return showToast(`لا يوجد رقم جوال صالح لولي أمر ${T.isGirls ? 'هذه الطالبة' : 'هذا الطالب'}`, 'warning');
    }
    const stats = getStudentPointStats(st.id);
    const msg = buildCongratsWhatsAppMessage(st, rank || 1, stats.net);
    openWhatsAppPreviewModal({
      type: 'single_text',
      title: `رسالة تهنئة تربوية لولي أمر: ${st.name}`,
      phone: st.guardianPhone,
      recipientsSummary: `${T.theStudent} ${T.isGirls ? 'المتميزة' : 'المتميز'}: <strong>${escapeHtml(st.name)}</strong> (المركز ${rank || 1} — ${stats.net} نقطة) • جوال ولي الأمر: <span dir="ltr">${escapeHtml(st.guardianPhone)}</span>`,
      sampleMessage: msg
    });
  };

  window.sendTop30CongratsWhatsApp = function () {
    const T = getGenderTerms();
    const ranked = (appData.students || [])
      .map((s) => ({ student: s, stats: getStudentPointStats(s.id) }))
      .sort((a, b) => b.stats.net - a.stats.net || a.student.name.localeCompare(b.student.name, 'ar'))
      .slice(0, 30);

    const valid = ranked
      .map((r, i) => ({ student: r.student, stats: r.stats, rank: i + 1 }))
      .filter((x) => x.student.guardianPhone && normalizeSaudiPhone(x.student.guardianPhone).length >= 9);

    if (valid.length === 0) {
      return showToast(`لا يوجد ${T.students} ضمن أول 30 ${T.student} لديهم أرقام جوالات صالحة لأولياء الأمور`, 'warning');
    }

    const items = valid.map((x) => ({
      label: `#${x.rank} ${x.student.name} (${x.stats.net} نقطة)`,
      phone: x.student.guardianPhone,
      message: buildCongratsWhatsAppMessage(x.student, x.rank, x.stats.net)
    }));

    openWhatsAppPreviewModal({
      type: 'bulk_text',
      title: `إرسال رسالة تهنئة تربوية لأولياء أمور أول ${items.length} ${T.studentAcc}`,
      recipientsSummary: `سيتم إرسال رسالة تهنئة تربوية تشجيعية (نصية بدون شهادات) عبر الواتساب لأولياء أمور <strong>أول ${items.length} ${T.studentAcc}</strong> (بحد أقصى 30 ${T.studentAcc}).`,
      sampleMessage: items[0].message,
      items
    });
  };

  window.sendSelectedCongratsWhatsApp = function () {
    const T = getGenderTerms();
    const checked = Array.from(document.querySelectorAll('.pts-cb:checked')).slice(0, 30);
    if (checked.length === 0) return showToast(`حدد ${T.studentAcc} على الأقل أولاً (أو اضغط إرسال تهنئة لأول 30 ${T.student})`, 'warning');

    const items = checked.map((cb, idx) => {
      const st = appData.students.find((s) => s.id === cb.value);
      if (!st || !st.guardianPhone || normalizeSaudiPhone(st.guardianPhone).length < 9) return null;
      const rank = parseInt(cb.getAttribute('data-rank'), 10) || (idx + 1);
      const stats = getStudentPointStats(st.id);
      return {
        label: `#${rank} ${st.name} (${stats.net} نقطة)`,
        phone: st.guardianPhone,
        message: buildCongratsWhatsAppMessage(st, rank, stats.net)
      };
    }).filter(Boolean);

    if (items.length === 0) return showToast(`لا توجد أرقام جوالات صالحة لـ ${T.theStudents} المحددين`, 'warning');

    openWhatsAppPreviewModal({
      type: items.length === 1 ? 'single_text' : 'bulk_text',
      phone: items.length === 1 ? items[0].phone : undefined,
      title: `إرسال رسالة تهنئة تربوية لولي الأمر (${items.length} ${T.student})`,
      recipientsSummary: `سيتم إرسال رسالة تهنئة تربوية تشجيعية (بدون شهادات) إلى <strong>${items.length} ولي أمر</strong> (بحد أقصى 30 ${T.studentAcc}).`,
      sampleMessage: items[0].message,
      items
    });
  };

  // =========================================================================
  // 12. معاينة الطباعة و PDF و Word
  // =========================================================================

  function buildPrintableHtml(title, bodyHtml, landscape) {
    const logo = appData.center.logo || 'icon.png';
    return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">
      <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@500;700;800;900&display=swap" rel="stylesheet">
      <style>
        @page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 12mm; }
        body { font-family:'Tajawal',Tahoma,sans-serif; color:#0f172a; margin:0; padding:12px; }
        .rep-head { display:flex; align-items:center; justify-content:space-between; border-bottom:3px solid #1e3a8a; padding-bottom:10px; margin-bottom:14px; }
        .rep-head img { width:58px; height:58px; object-fit:contain; border-radius:10px; border:1.5px solid #f59e0b; }
        h2 { color:#1e3a8a; margin:0; font-size:20px; }
        table { width:100%; border-collapse:collapse; margin-top:10px; font-size:13px; }
        th { background:#1e3a8a; color:#fff; padding:7px 8px; border:1px solid #cbd5e1; text-align:right; }
        td { padding:6px 8px; border:1px solid #cbd5e1; }
        tr:nth-child(even) td { background:#f8fafc; }
      </style></head><body>
      <div class="rep-head">
        <div><strong>${escapeHtml(appData.center.organization || 'المدرسة')}</strong><div style="font-size:13px;color:#64748b;">برنامج ${escapeHtml(appData.center.name || 'الصعود للقمة')}</div></div>
        <div style="text-align:center;"><h2>${escapeHtml(title)}</h2><div style="font-size:12px;color:#64748b;">${escapeHtml(formatHijriDate(todayStr(), true))}</div></div>
        <img src="${logo}">
      </div>
      ${bodyHtml}
      </body></html>`;
  }

  function showPrintPreview(title, bodyHtml, fileBase, landscape, rawHtml) {
    currentPrintPreview = { title, bodyHtml, fileBase: fileBase || title, landscape: Boolean(landscape), isRawHtml: Boolean(rawHtml), rawHtml: rawHtml || '' };
    document.getElementById('print-preview-title').innerHTML = `<i class="fas fa-print"></i> ${escapeHtml(title)}`;
    document.getElementById('print-orientation-lbl').textContent = currentPrintPreview.landscape ? 'اتجاه: أفقي' : 'اتجاه: عمودي';
    document.getElementById('print-preview-iframe').srcdoc = currentPrintPreview.isRawHtml ? currentPrintPreview.rawHtml : buildPrintableHtml(title, bodyHtml, currentPrintPreview.landscape);
    openModal('modal-print-preview');
  }

  window.togglePrintPreviewOrientation = function () {
    currentPrintPreview.landscape = !currentPrintPreview.landscape;
    document.getElementById('print-orientation-lbl').textContent = currentPrintPreview.landscape ? 'اتجاه: أفقي' : 'اتجاه: عمودي';
    if (!currentPrintPreview.isRawHtml) {
      document.getElementById('print-preview-iframe').srcdoc = buildPrintableHtml(currentPrintPreview.title, currentPrintPreview.bodyHtml, currentPrintPreview.landscape);
    }
  };

  window.printPreviewIframeNow = function () {
    const f = document.getElementById('print-preview-iframe');
    if (f && f.contentWindow) f.contentWindow.print();
  };

  window.savePrintPreviewAsPDF = async function () {
    const html = currentPrintPreview.isRawHtml ? currentPrintPreview.rawHtml : buildPrintableHtml(currentPrintPreview.title, currentPrintPreview.bodyHtml, currentPrintPreview.landscape);
    if (window.electronAPI && window.electronAPI.savePDF) {
      const res = await window.electronAPI.savePDF({ defaultName: `${currentPrintPreview.fileBase}.pdf`, htmlContent: html, landscape: currentPrintPreview.landscape });
      if (res && res.success) showToast('تم حفظ ملف PDF بنجاح ✓', 'success');
    }
  };

  window.savePrintPreviewAsWord = async function () {
    const html = currentPrintPreview.isRawHtml ? currentPrintPreview.rawHtml : buildPrintableHtml(currentPrintPreview.title, currentPrintPreview.bodyHtml, currentPrintPreview.landscape);
    if (window.electronAPI && window.electronAPI.saveWord) {
      const res = await window.electronAPI.saveWord({ defaultName: `${currentPrintPreview.fileBase}.doc`, htmlContent: html });
      if (res && res.success) showToast('تم حفظ ملف Word بنجاح ✓', 'success');
    }
  };

  window.openTabPrintPreview = function (tabKey) {
    const T = getGenderTerms();
    if (tabKey === 'students') {
      const rows = (appData.students || []).map((s, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(s.name)}</td><td>${escapeHtml(s.nationalId || '---')}</td><td>${escapeHtml(s.grade || '')}</td><td>${escapeHtml(s.className || '')}</td><td>${escapeHtml(s.guardianPhone || '')}</td><td>${getStudentPointStats(s.id).net}</td></tr>`).join('');
      showPrintPreview(`كشف بيانات ${T.theStudents} والنقاط`, `<table><thead><tr><th>#</th><th>اسم ${T.theStudent}</th><th>الهوية</th><th>الصف</th><th>الفصل</th><th>جوال ولي الأمر</th><th>النقاط</th></tr></thead><tbody>${rows}</tbody></table>`, `كشف_${T.theStudents}`);
    } else if (tabKey === 'teachers') {
      const rows = (appData.teachers || []).map((t, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(t.name)}</td><td>${getJobTitleMeta(t.jobTitle).label}</td><td>${escapeHtml(t.phone || '')}</td><td>${escapeHtml(t.pin || '')}</td></tr>`).join('');
      showPrintPreview(`كشف ${T.theTeachersGen} و${T.theStaffPluralGen}`, `<table><thead><tr><th>#</th><th>الاسم</th><th>الصفة الوظيفية</th><th>الجوال</th><th>رمز الدخول</th></tr></thead><tbody>${rows}</tbody></table>`, `كشف_${T.theTeachersGen}`);
    } else {
      window.exportReport('ranking', 'preview');
    }
  };

  window.exportReport = function (type, format) {
    const fromD = (document.getElementById('pts-from-date') && document.getElementById('pts-from-date').value) || '';
    const toD = (document.getElementById('pts-to-date') && document.getElementById('pts-to-date').value) || '';
    const stds = (appData.students || []).slice();

    if (type === 'ranking') {
      const ranked = stds.map((s) => ({ student: s, stats: getStudentPointStats(s.id, fromD, toD) }))
        .sort((a, b) => b.stats.net - a.stats.net);
      if (format === 'excel') {
        const aoa = [['المركز', 'اسم الطالب', 'الصف', 'الفصل', 'الإيجابي (+)', 'السلبي (-)', 'المجموع الصافي']];
        ranked.forEach((r, i) => aoa.push([i + 1, r.student.name, r.student.grade, r.student.className, r.stats.positive, r.stats.negative, r.stats.net]));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'التميز');
        XLSX.writeFile(wb, 'كشف_التميز_الصعود_للقمة.xlsx');
        return;
      }
      const rows = ranked.map((r, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(r.student.name)}</td><td>${escapeHtml(r.student.grade)}</td><td>${escapeHtml(r.student.className)}</td><td>+${r.stats.positive}</td><td>${r.stats.negative}</td><td><strong>${r.stats.net}</strong></td></tr>`).join('');
      const html = `<table><thead><tr><th>المركز</th><th>اسم الطالب</th><th>الصف</th><th>الفصل</th><th>الإيجابي (+)</th><th>السلبي (-)</th><th>الصافي</th></tr></thead><tbody>${rows}</tbody></table>`;
      if (format === 'word') {
        window.electronAPI && window.electronAPI.saveWord({ defaultName: 'كشف_التميز.doc', htmlContent: buildPrintableHtml('كشف التميز والترتيب', html, false) });
      } else {
        showPrintPreview('كشف التميز والترتيب', html, 'كشف_التميز', false);
      }
    } else if (type === 'movements') {
      const stdIds = new Set(stds.map((s) => s.id));
      const logs = getActivePointLogs().filter((p) => stdIds.has(p.studentId) && (!fromD || p.date >= fromD) && (!toD || p.date <= toD))
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      if (format === 'excel') {
        const aoa = [['التاريخ', 'الطالب', 'الصف والفصل', 'القاعدة', 'النقاط', 'بواسطة']];
        logs.forEach((p) => {
          const st = appData.students.find((s) => s.id === p.studentId);
          aoa.push([p.date, st ? st.name : '', st ? getStudentClassLabel(st) : '', p.criteriaName || '', p.points, p.recordedBy || '']);
        });
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'الحركات');
        XLSX.writeFile(wb, 'سجل_حركات_التقييم_الصعود_للقمة.xlsx');
        return;
      }
      const rows = logs.map((p, i) => {
        const st = appData.students.find((s) => s.id === p.studentId);
        return `<tr><td>${i + 1}</td><td>${escapeHtml(formatHijriDate(p.date, true))}</td><td>${escapeHtml(st ? st.name : '')}</td><td>${escapeHtml(p.criteriaName || '')}</td><td>${p.points}</td><td>${escapeHtml(p.recordedBy || '')}</td></tr>`;
      }).join('');
      showPrintPreview('سجل حركات التقييم التفصيلي', `<table><thead><tr><th>#</th><th>التاريخ</th><th>الطالب</th><th>القاعدة</th><th>النقاط</th><th>بواسطة</th></tr></thead><tbody>${rows}</tbody></table>`, 'سجل_الحركات', true);
    }
  };

  window.printUserGuide = function () {
    const el = document.getElementById('user-guide-printable-content');
    if (el) showPrintPreview('دليل استخدام برنامج الصعود للقمة', el.innerHTML, 'دليل_الصعود_للقمة', false);
  };

  // =========================================================================
  // 13. الأرشيف السنوي
  // =========================================================================
  window.openCreateArchiveModal = function () {
    const t = todayStr();
    const firstOfYear = t.slice(0, 4) + '-01-01';
    document.getElementById('arch-title-input').value = '';
    document.getElementById('arch-from-date').value = firstOfYear;
    document.getElementById('arch-to-date').value = t;
    document.getElementById('arch-clear-range-cb').checked = false;
    updateArchiveCreatePreview();
    openModal('modal-archive-create');
  };

  window.updateArchiveCreatePreview = function () {
    const fromD = document.getElementById('arch-from-date').value;
    const toD = document.getElementById('arch-to-date').value;
    const pts = getActivePointLogs().filter((p) => (!fromD || p.date >= fromD) && (!toD || p.date <= toD));
    document.getElementById('arch-create-preview').innerHTML = `سيتم حفظ: <strong>${appData.students.length}</strong> طالب • <strong>${appData.teachers.length}</strong> موظف • <strong>${pts.length}</strong> حركة نقاط تميز في الفترة المحددة.`;
  };

  window.confirmSaveToArchive = function () {
    const fromD = document.getElementById('arch-from-date').value;
    const toD = document.getElementById('arch-to-date').value;
    if (!fromD || !toD) return showToast('حدد تاريخ البداية والنهاية', 'warning');
    const title = (document.getElementById('arch-title-input').value || '').trim() || `أرشيف (${fromD} إلى ${toD})`;
    const clearRange = document.getElementById('arch-clear-range-cb').checked;
    const ptsInRange = appData.pointLogs.filter((p) => p.date >= fromD && p.date <= toD);

    appData.archives.unshift({
      id: generateId('arch'),
      title, fromDate: fromD, toDate: toD,
      savedAt: new Date().toISOString(),
      snapshot: {
        circles: JSON.parse(JSON.stringify(appData.circles)),
        teachers: JSON.parse(JSON.stringify(appData.teachers)),
        students: JSON.parse(JSON.stringify(appData.students)),
        pointLogs: JSON.parse(JSON.stringify(ptsInRange))
      }
    });
    saveArchivesVaultToDisk();

    if (clearRange) {
      appData.pointLogs = appData.pointLogs.filter((p) => p.date < fromD || p.date > toD);
      saveData();
    }
    closeModal('modal-archive-create');
    renderArchiveTab();
    showToast('تم الحفظ في الأرشيف السنوي بنجاح ✓', 'success');
  };

  window.renderArchiveTab = function () {
    const list = appData.archives || [];
    document.getElementById('archives-count-badge').textContent = `${list.length} أرشيف`;
    const box = document.getElementById('archives-list-container');
    box.innerHTML = list.length === 0
      ? '<p style="text-align:center;color:var(--text-muted);padding:1.4rem;">لا توجد فترات مؤرشفة بعد.</p>'
      : list.map((a) => `
          <div class="archive-card-item ${activeArchiveId === a.id ? 'selected' : ''}">
            <div>
              <strong style="font-size:1rem;color:var(--secondary);">${escapeHtml(a.title)}</strong>
              <div style="font-size:0.8rem;color:var(--text-muted);margin-top:3px;">الفترة: ${escapeHtml(a.fromDate)} إلى ${escapeHtml(a.toDate)} • الطلاب: ${(a.snapshot && a.snapshot.students ? a.snapshot.students.length : 0)} • حركات النقاط: ${(a.snapshot && a.snapshot.pointLogs ? a.snapshot.pointLogs.length : 0)}</div>
            </div>
            <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
              <button type="button" class="btn btn-sm btn-primary" onclick="openArchiveViewer('${a.id}')"><i class="fas fa-eye"></i> استعراض</button>
              <button type="button" class="btn btn-sm btn-outline" onclick="exportArchiveJson('${a.id}')"><i class="fas fa-download"></i> تصدير JSON</button>
              <button type="button" class="btn btn-sm btn-danger" onclick="deleteArchive('${a.id}')"><i class="fas fa-trash"></i></button>
            </div>
          </div>`).join('');
  };

  window.openArchiveViewer = function (id) {
    activeArchiveId = id;
    activeArchiveSubTab = 'dashboard';
    document.getElementById('archive-viewer-card').style.display = 'block';
    renderArchiveTab();
    renderArchiveViewer();
  };

  window.closeArchiveViewer = function () {
    activeArchiveId = null;
    document.getElementById('archive-viewer-card').style.display = 'none';
    renderArchiveTab();
  };

  window.switchArchiveSubTab = function (sub) {
    activeArchiveSubTab = sub;
    document.querySelectorAll('.archive-subtab-btn').forEach((b) => b.classList.toggle('active', b.getAttribute('data-arch-tab') === sub));
    renderArchiveViewer();
  };

  function renderArchiveViewer() {
    const arch = (appData.archives || []).find((a) => a.id === activeArchiveId);
    if (!arch) return;
    document.getElementById('arch-view-title').textContent = arch.title;
    document.getElementById('arch-view-subtitle').textContent = `الفترة: ${arch.fromDate} إلى ${arch.toDate}`;
    const snap = arch.snapshot || {};
    const wrap = document.getElementById('archive-viewer-content');
    if (activeArchiveSubTab === 'students') {
      wrap.innerHTML = `<div class="table-responsive"><table><thead><tr><th>#</th><th>الطالب</th><th>الصف</th><th>الفصل</th><th>الجوال</th></tr></thead><tbody>${(snap.students || []).map((s, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(s.name)}</td><td>${escapeHtml(s.grade || '')}</td><td>${escapeHtml(s.className || '')}</td><td>${escapeHtml(s.guardianPhone || '')}</td></tr>`).join('')}</tbody></table></div>`;
    } else if (activeArchiveSubTab === 'teachers') {
      wrap.innerHTML = `<div class="table-responsive"><table><thead><tr><th>#</th><th>الاسم</th><th>الصفة</th><th>الجوال</th></tr></thead><tbody>${(snap.teachers || []).map((t, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(t.name)}</td><td>${getJobTitleMeta(t.jobTitle).label}</td><td>${escapeHtml(t.phone || '')}</td></tr>`).join('')}</tbody></table></div>`;
    } else if (activeArchiveSubTab === 'points') {
      wrap.innerHTML = `<div class="table-responsive"><table><thead><tr><th>التاريخ</th><th>القاعدة</th><th>النقاط</th><th>بواسطة</th></tr></thead><tbody>${(snap.pointLogs || []).map((p) => `<tr><td>${escapeHtml(p.date)}</td><td>${escapeHtml(p.criteriaName || '')}</td><td>${p.points}</td><td>${escapeHtml(p.recordedBy || '')}</td></tr>`).join('')}</tbody></table></div>`;
    } else {
      wrap.innerHTML = `<div style="padding:1rem;background:#f8fafc;border-radius:0.8rem;font-weight:700;line-height:2;">إجمالي الطلاب: ${(snap.students || []).length} • إجمالي الموظفين: ${(snap.teachers || []).length} • إجمالي حركات التقييم: ${(snap.pointLogs || []).length}</div>`;
    }
  }

  window.printActiveArchiveView = function () {
    const el = document.getElementById('archive-viewer-content');
    if (el) showPrintPreview(document.getElementById('arch-view-title').textContent, el.innerHTML, 'أرشيف_الصعود_للقمة', false);
  };

  window.restoreActiveArchive = async function () {
    const arch = (appData.archives || []).find((a) => a.id === activeArchiveId);
    if (!arch || !arch.snapshot) return;
    if (!(await appConfirm('إعادة سجلات نقاط هذه الفترة من الأرشيف إلى البرنامج النشط؟', 'إعادة من الأرشيف'))) return;
    appData.pointLogs = window.QamahCloud.mergeByIdWithTimestamp(appData.pointLogs, arch.snapshot.pointLogs || [], 'id');
    saveData();
    showToast('تمت إعادة بيانات الأرشيف للبرنامج بنجاح ✓', 'success');
  };

  window.deleteArchive = async function (id) {
    if (!(await appConfirm('حذف هذا الأرشيف نهائياً؟', 'حذف أرشيف'))) return;
    appData.archives = appData.archives.filter((a) => a.id !== id);
    saveArchivesVaultToDisk();
    if (activeArchiveId === id) closeArchiveViewer();
    renderArchiveTab();
  };

  window.exportArchiveJson = function (id) {
    const arch = appData.archives.find((a) => a.id === id);
    if (!arch) return;
    const blob = new Blob([JSON.stringify(arch, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${arch.title}.json`;
    a.click();
  };

  window.importBackupIntoArchive = function (ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        const snap = parsed.snapshot ? parsed.snapshot : parsed;
        appData.archives.unshift({
          id: generateId('arch'),
          title: parsed.title || file.name.replace(/\.json$/i, ''),
          fromDate: parsed.fromDate || '---',
          toDate: parsed.toDate || todayStr(),
          savedAt: new Date().toISOString(),
          snapshot: { circles: snap.circles || [], teachers: snap.teachers || [], students: snap.students || [], pointLogs: snap.pointLogs || [] }
        });
        saveArchivesVaultToDisk();
        renderArchiveTab();
        showToast('تم استيراد الأرشيف بنجاح ✓', 'success');
      } catch (err) { showToast('ملف JSON غير صالح', 'error'); }
      ev.target.value = '';
    };
    reader.readAsText(file);
  };

  // =========================================================================
  // 14. الإعدادات والسحابة الخاصة والأجهزة الـ 3 والواتساب والتحديث التلقائي
  // =========================================================================
  window.renderSettingsTab = async function () {
    document.getElementById('set-center-name').value = appData.center.name || 'الصعود للقمة';
    document.getElementById('set-org-name').value = appData.center.organization || '';
    document.getElementById('set-general-supervisor').value = appData.center.generalSupervisor || '';
    document.getElementById('set-gender').value = appData.center.gender || 'boys';
    document.getElementById('set-stage').value = appData.center.stage || 'elementary';
    document.getElementById('set-hijri-offset').value = String(appData.center.hijriOffset || 0);
    document.getElementById('set-center-code-display').textContent = appData.center.centerCode;
    document.getElementById('set-mobile-url').value = MOBILE_PORTAL_URL;
    document.getElementById('set-cloud-url').value = appData.center.cloudUrl || '';
    document.getElementById('set-cloud-key').value = appData.center.cloudAnonKey || '';
    document.getElementById('settings-last-sync-text').textContent = appData.center.lastSyncAt ? `آخر مزامنة: ${new Date(appData.center.lastSyncAt).toLocaleString('ar-SA')}` : 'لم تتم المزامنة بعد';

    updateCloudStatusIndicators();
    renderLinkedDevicesList();

    const qrImg = document.getElementById('mobile-portal-qr');
    if (qrImg && window.electronAPI && window.electronAPI.generateQR) {
      const qr = await window.electronAPI.generateQR(buildMobilePortalUrl());
      if (qr && qr.success) qrImg.src = qr.dataUrl;
    }
  };

  let lastGeneratedBranchCode = null;

  function renderLinkedDevicesList() {
    const devs = Array.isArray(appData.center.authorizedDevices) ? appData.center.authorizedDevices : [];
    const myDevId = (window.LicenseGuard && window.LicenseGuard.getDeviceId()) || '';
    const isPrimMe = !window.QamahCloud || window.QamahCloud.isPrimaryDevice(appData.center);
    const primId = String(appData.center.primaryDeviceId || (devs[0] && devs[0].deviceId) || myDevId).toUpperCase();
    const T = getGenderTerms();

    const countBadge = document.getElementById('linked-devices-count-badge');
    if (countBadge) {
      countBadge.textContent = `${devs.length} / 3`;
      countBadge.style.display = isPrimMe ? 'inline-flex' : 'none';
    }

    const roleStatusEl = document.getElementById('device-role-status-badge');
    if (roleStatusEl) {
      roleStatusEl.innerHTML = isPrimMe
        ? `<span class="badge badge-gold" style="font-size:0.78rem;"><i class="fas fa-crown"></i> هذا الجهاز: ${T.isGirls ? 'المشرفة الأساسية (الجهاز الرئيسي)' : 'المشرف الأساسي (الجهاز الرئيسي)'}</span>`
        : `<span class="badge badge-info" style="font-size:0.78rem;"><i class="fas fa-laptop"></i> هذا الجهاز: ${T.isGirls ? 'مشرفة فرعية (جهاز إضافي)' : 'مشرف فرعي (جهاز إضافي)'}</span>`;
    }

    const primWrap = document.getElementById('linked-devices-primary-only-wrap');
    const primBox = document.getElementById('primary-join-code-box');
    const branchNotice = document.getElementById('branch-device-notice');
    if (primWrap) primWrap.style.display = isPrimMe ? 'block' : 'none';
    if (primBox) primBox.style.display = isPrimMe ? 'block' : 'none';
    if (branchNotice) branchNotice.style.display = isPrimMe ? 'none' : 'block';

    // قفل تعديل إعدادات السحابة أو مسح جميع البيانات وتهيئة البرنامج على الأجهزة الفرعية
    const cloudUrlInp = document.getElementById('set-cloud-url');
    const cloudKeyInp = document.getElementById('set-cloud-key');
    const saveCloudBtn = document.getElementById('btn-save-cloud-settings');
    const resetTermBtn = document.getElementById('btn-reset-term-all');
    const resetCard = document.getElementById('settings-reset-program-card');
    const dashWipeBtn = document.getElementById('btn-dash-wipe-all');
    if (cloudUrlInp) cloudUrlInp.readOnly = !isPrimMe;
    if (cloudKeyInp) cloudKeyInp.readOnly = !isPrimMe;
    if (saveCloudBtn) saveCloudBtn.style.display = isPrimMe ? 'inline-flex' : 'none';
    if (resetTermBtn) resetTermBtn.style.display = isPrimMe ? 'inline-flex' : 'none';
    if (resetCard) resetCard.style.display = isPrimMe ? '' : 'none';
    if (dashWipeBtn) dashWipeBtn.style.display = isPrimMe ? '' : 'none';

    const listEl = document.getElementById('linked-devices-list');
    if (!listEl) return;
    if (!isPrimMe) {
      listEl.innerHTML = '';
      return;
    }
    if (devs.length === 0) {
      listEl.innerHTML = '<div style="color:var(--text-muted);text-align:center;padding:0.4rem;">لم تُسجل أجهزة بعد — قم بالمزامنة لاعتماد هذا الجهاز كمشرف أساسي.</div>';
      return;
    }
    listEl.innerHTML = devs.map((d, idx) => {
      const devIdUp = String(d.deviceId || '').toUpperCase();
      const isMe = devIdUp === String(myDevId).toUpperCase();
      const isRowPrimary = d.isPrimary === true || devIdUp === primId;
      const roleTagHtml = isRowPrimary
        ? `<span class="badge badge-gold" style="font-size:0.68rem;"><i class="fas fa-crown"></i> ${T.isGirls ? 'المشرفة الأساسية' : 'المشرف الأساسي'}</span>`
        : `<span class="badge badge-info" style="font-size:0.68rem;">${T.isGirls ? 'مشرفة فرعية' : 'مشرف فرعي'}</span>`;
      const lastSeenTxt = d.lastSeenAt ? ` • آخر نشاط: ${new Date(d.lastSeenAt).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })}` : '';
      return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:0.45rem 0.6rem;background:${isRowPrimary ? '#fffbeb' : '#fff'};border:1px solid ${isRowPrimary ? '#fbbf24' : 'var(--border)'};border-radius:0.6rem;margin-bottom:0.38rem;">
          <div>
            <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
              <strong>${idx + 1}. ${escapeHtml(d.deviceName || 'جهاز كمبيوتر')}</strong>
              ${roleTagHtml}
              ${isMe ? '<span class="badge badge-success" style="font-size:0.66rem;">هذا الجهاز</span>' : ''}
            </div>
            <div style="font-size:0.71rem;color:var(--text-muted);margin-top:2px;"><span dir="ltr" style="font-family:monospace;">${escapeHtml(d.deviceId)}</span>${escapeHtml(lastSeenTxt)}</div>
          </div>
          ${(isPrimMe && !isRowPrimary && !isMe) ? `<button type="button" class="btn btn-sm btn-danger" onclick="removeLinkedDeviceUi('${escapeHtml(d.deviceId)}')" title="تسجيل خروج وفصل هذا الجهاز الفرعي فوراً"><i class="fas fa-sign-out-alt"></i> تسجيل خروج وفصل</button>` : ''}
        </div>`;
    }).join('');
  }

  window.removeLinkedDeviceUi = async function (targetId) {
    if (window.QamahCloud && !window.QamahCloud.isPrimaryDevice(appData.center)) {
      return showToast('فقط جهاز المشرف الأساسي يملك صلاحية تسجيل خروج وفصل الأجهزة الفرعية.', 'warning');
    }
    if (!(await appConfirm(`هل تريد تسجيل خروج وفصل الجهاز الفرعي (${targetId}) نهائياً؟ سيتم تسجيل خروجه تلقائياً ومسح الربط لديه ولن يتمكن من الدخول مجدداً إلا بكود ربط جديد من جهازك.`, 'تسجيل خروج وفصل جهاز فرعي'))) return;
    const res = await window.QamahCloud.removeLinkedDevice(appData.center, targetId);
    if (res && res.success) {
      appData.center.authorizedDevices = res.authorizedDevices || [];
      if (res.primaryDeviceId) appData.center.primaryDeviceId = res.primaryDeviceId;
      saveData(true);
      renderLinkedDevicesList();
      showToast('تم تسجيل خروج وفصل الجهاز الفرعي بنجاح ✓', 'success');
    } else {
      showToast((res && res.message) || 'تعذر تسجيل خروج الجهاز', 'error');
    }
  };

  window.generateBranchJoinCodeUi = async function () {
    if (!window.QamahCloud || !window.QamahCloud.isCloudReady(appData.center)) {
      return showToast('يرجى ربط السحابة الخاصة بالمدرسة أولاً قبل إنشاء كود ربط.', 'warning');
    }
    if (!window.QamahCloud.isPrimaryDevice(appData.center)) {
      return showToast('فقط جهاز المشرف الأساسي يملك صلاحية إنشاء أكواد ربط للأجهزة الفرعية.', 'warning');
    }
    const labelInp = document.getElementById('new-branch-label');
    const branchLabel = (labelInp && labelInp.value || '').trim() || (isGirlsMode() ? 'جهاز مشرفة فرعية' : 'جهاز مشرف فرعي');
    const btn = document.getElementById('btn-create-branch-code');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري الإنشاء...'; }
    try {
      const res = await window.QamahCloud.createBranchJoinCode(appData.center, branchLabel);
      if (!res || !res.success) {
        showToast((res && res.message) || 'تعذر إنشاء كود الربط', 'error');
        return;
      }
      if (res.primaryDeviceId) appData.center.primaryDeviceId = res.primaryDeviceId;
      lastGeneratedBranchCode = res;
      if (labelInp) labelInp.value = '';
      document.getElementById('branch-code-label-display').textContent = res.label || branchLabel;
      document.getElementById('generated-branch-code-box').value = res.joinCode;
      document.getElementById('branch-code-wa-phone').value = '';
      openModal('modal-branch-join-code');
      showToast('تم إنشاء كود الربط السريع بنجاح ✓', 'success');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-paper-plane"></i> إنشاء وإرسال كود ربط'; }
    }
  };

  function buildBranchJoinWhatsAppMessage() {
    if (!lastGeneratedBranchCode) return '';
    const prog = appData.center.name || 'الصعود للقمة';
    const sch = appData.center.organization || 'المدرسة';
    return `السلام عليكم ورحمة الله وبركاته\nكود الربط السريع للدخول كمشرف فرعي في برنامج *${prog}* — ${sch} (بدون أي إعدادات):\n\n${lastGeneratedBranchCode.joinCode}\n\n📌 خطوات الدخول على الجهاز الآخر:\n1. افتح برنامج الصعود للقمة واختر تبويب «مشرف فرعي (كود ربط)».\n2. الصق هذه الرسالة أو الكود في الخانة واضغط «دخول وربط الجهاز تلقائياً».\n(الكود صالح لمرة واحدة لمدة 48 ساعة).`;
  }

  window.copyGeneratedBranchCodeOnly = function () {
    const val = (document.getElementById('generated-branch-code-box') && document.getElementById('generated-branch-code-box').value) || '';
    if (val) copyTextQuick(val, 'تم نسخ كود الربط ✓');
  };

  window.copyGeneratedBranchMessage = function () {
    const msg = buildBranchJoinWhatsAppMessage();
    if (msg) copyTextQuick(msg, 'تم نسخ رسالة الربط مع الكود ✓');
  };

  window.sendGeneratedBranchCodeWhatsApp = async function () {
    const phone = normalizeSaudiPhone((document.getElementById('branch-code-wa-phone') && document.getElementById('branch-code-wa-phone').value) || '');
    if (!phone || phone.length < 9) return showToast('يرجى إدخال رقم جوال صحيح يبدأ بـ 05', 'warning');
    const msg = buildBranchJoinWhatsAppMessage();
    if (!msg) return;
    const res = await sendWhatsAppSafe(phone, msg);
    if (res && res.success) showToast('تم إرسال كود الربط عبر الواتساب بنجاح ✓', 'success');
    else showToast('تعذر الإرسال: ' + ((res && res.error) || 'تأكد من ربط الواتساب'), 'error');
  };

  window.copyMultiDeviceCredentials = function () {
    window.generateBranchJoinCodeUi();
  };

  window.updateSectionGenderLive = function (val) {
    const nextGender = val === 'girls' ? 'girls' : 'boys';
    appData.center.gender = nextGender;
    if (nextGender === 'girls' && appData.center.generalSupervisor === 'المشرف العام') {
      appData.center.generalSupervisor = 'المشرفة العامة';
      const supInp = document.getElementById('set-general-supervisor');
      if (supInp) supInp.value = appData.center.generalSupervisor;
    } else if (nextGender === 'boys' && appData.center.generalSupervisor === 'المشرفة العامة') {
      appData.center.generalSupervisor = 'المشرف العام';
      const supInp = document.getElementById('set-general-supervisor');
      if (supInp) supInp.value = appData.center.generalSupervisor;
    }
    saveData();
    refreshAllUI();
    showToast(nextGender === 'girls' ? 'تم التحويل إلى قسم البنات (صيغة المؤنث) بنجاح ✓' : 'تم التحويل إلى قسم البنين بنجاح ✓', 'success');
  };

  window.saveCenterSettings = function () {
    appData.center.name = (document.getElementById('set-center-name').value || '').trim() || 'الصعود للقمة';
    appData.center.organization = (document.getElementById('set-org-name').value || '').trim();
    appData.center.gender = document.getElementById('set-gender').value || 'boys';
    appData.center.generalSupervisor = (document.getElementById('set-general-supervisor').value || '').trim() || (appData.center.gender === 'girls' ? 'المشرفة العامة' : 'المشرف العام');
    appData.center.stage = document.getElementById('set-stage').value || 'elementary';
    saveData();
    refreshAllUI();
    showToast('تم حفظ بيانات المدرسة والقسم بنجاح ✓', 'success');
  };

  window.updateHijriOffsetLive = function (val) {
    appData.center.hijriOffset = Math.max(-2, Math.min(2, parseInt(val, 10) || 0));
    saveData();
    applyThemeAndHeader();
    showToast(`تم ضبط التاريخ الهجري: ${formatHijriDate(todayStr(), true)}`, 'success');
  };

  function compressLogoDataUrl(dataUrl, maxDim, callback) {
    try {
      const img = new Image();
      img.onload = function () {
        try {
          const w = img.width || maxDim;
          const h = img.height || maxDim;
          const scale = Math.min(1, maxDim / Math.max(w, h));
          const cw = Math.max(32, Math.round(w * scale));
          const ch = Math.max(32, Math.round(h * scale));
          const canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(img, 0, 0, cw, ch);
          const compressed = canvas.toDataURL('image/jpeg', 0.8);
          callback(compressed && compressed.length < dataUrl.length ? compressed : dataUrl);
        } catch (e) { callback(dataUrl); }
      };
      img.onerror = function () { callback(dataUrl); };
      img.src = dataUrl;
    } catch (e) { callback(dataUrl); }
  }

  window.handleCenterLogoUpload = function (ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      compressLogoDataUrl(e.target.result, 180, (compactLogo) => {
        appData.center.logo = compactLogo;
        saveData();
        applyThemeAndHeader();
        renderCloudHealthPanel();
        showToast('تم تحديث وضغط شعار المدرسة لحماية مساحة السحابة ✓', 'success');
      });
    };
    reader.readAsDataURL(file);
  };

  window.toggleCloudKeyVisibility = function () {
    const inp = document.getElementById('set-cloud-key');
    const ic = document.getElementById('cloud-key-eye-icon');
    if (inp.type === 'password') { inp.type = 'text'; ic.className = 'fas fa-eye-slash'; }
    else { inp.type = 'password'; ic.className = 'fas fa-eye'; }
  };

  window.toggleGateCloudKeyVisibility = function () {
    const inp = document.getElementById('gate-cloud-key');
    const ic = document.getElementById('gate-cloud-key-eye');
    if (!inp || !ic) return;
    if (inp.type === 'password') { inp.type = 'text'; ic.className = 'fas fa-eye-slash'; }
    else { inp.type = 'password'; ic.className = 'fas fa-eye'; }
  };

  function compactLocalPointLogs() {
    const all = Array.isArray(appData.pointLogs) ? appData.pointLogs : [];
    const revokedIds = new Set();
    all.forEach((p) => {
      if (p && typeof p.note === 'string' && p.note.startsWith('REV:')) {
        revokedIds.add(p.note.slice(4));
      }
    });
    const before = all.length;
    const cleaned = all.filter((p) => {
      if (!p || !p.id) return false;
      if (typeof p.note === 'string' && p.note.startsWith('REV:')) return false;
      if (revokedIds.has(p.id)) return false;
      return true;
    });
    appData.pointLogs = cleaned;
    return before - cleaned.length;
  }

  function renderCloudHealthPanel() {
    const el = document.getElementById('cloud-health-stats-text');
    if (!el || !appData) return;
    try {
      const payloadBytes = new Blob([JSON.stringify({
        c: appData.circles || [],
        t: appData.teachers || [],
        s: appData.students || [],
        p: appData.pointLogs || [],
        l: (appData.center && appData.center.logo) || ''
      })]).size;
      const kb = Math.max(1, Math.round(payloadBytes / 1024));
      const sizeStr = kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${kb} KB`;
      const logoKb = Math.round(((appData.center && appData.center.logo) || '').length / 1024);
      const totalLogs = (appData.pointLogs || []).length;
      const deadLogs = (appData.pointLogs || []).filter((p) => p && typeof p.note === 'string' && p.note.startsWith('REV:')).length;
      const lastPing = localStorage.getItem('qamah_cloud_last_keepalive_v1');
      const pingTxt = lastPing ? ` • آخر تنشيط: ${new Date(lastPing).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })}` : '';
      el.textContent = `الحجم التقديري على السحابة: ${sizeStr} من 500MB (${totalLogs} حركة نقاط${deadLogs > 0 ? `، منها ${deadLogs} ملغاة قابلة للتنظيف` : ''} • الشعار: ${logoKb}KB)${pingTxt} — المزامنة التراكمية الخفيفة (Delta Sync) مفعّلة ✓`;
    } catch (e) {}
  }

  window.optimizeAndCompactCloudData = async function () {
    const removed = compactLocalPointLogs();
    const finishOptimize = async () => {
      saveData(true);
      renderCloudHealthPanel();
      if (window.QamahCloud && window.QamahCloud.isCloudReady(appData.center) && navigator.onLine) {
        await triggerCloudSync(false, true);
        await runCloudKeepAlivePing(true);
      }
      renderCloudHealthPanel();
      showToast(`تم ضغط وتنظيف بيانات السحابة بنجاح ✓${removed > 0 ? ` (تمت إزالة ${removed} سجل ملغى)` : ''}`, 'success');
    };
    if (appData.center && appData.center.logo && appData.center.logo.length > 35000) {
      compressLogoDataUrl(appData.center.logo, 180, (compactLogo) => {
        appData.center.logo = compactLogo;
        finishOptimize();
      });
    } else {
      await finishOptimize();
    }
  };

  window.testAndSaveCloudSettings = async function () {
    const url = (document.getElementById('set-cloud-url').value || '').trim().replace(/\/+$/, '');
    const key = (document.getElementById('set-cloud-key').value || '').trim();
    const fb = document.getElementById('cloud-test-feedback');
    fb.style.display = 'block';
    fb.style.background = '#eff6ff'; fb.style.color = '#1e40af';
    fb.textContent = '⏳ جاري اختبار الاتصال بسحابة المدرسة الخاصة...';

    const res = await window.QamahCloud.testCloudConnection(url, key);
    if (!res.ok) {
      fb.style.background = '#fef2f2'; fb.style.color = '#991b1b';
      fb.textContent = '✗ ' + res.message;
      return;
    }
    appData.center.cloudUrl = url;
    appData.center.cloudAnonKey = key;
    appData.center.cloudVerified = true;
    saveData(true);
    fb.style.background = '#ecfdf5'; fb.style.color = '#065f46';
    fb.textContent = '✓ ' + res.message;
    await triggerCloudSync(true, true);
    renderSettingsTab();
  };

  window.copyMobilePortalLink = function () {
    copyTextQuick(buildMobilePortalUrl(), 'تم نسخ رابط تطبيق الجوال (يتضمن إعدادات سحابة المدرسة) ✓');
  };

  function getSchemaSqlContent() {
    if (cachedSchemaSql) return cachedSchemaSql;
    try {
      const fs = require('fs');
      const path = require('path');
      const p = path.join(__dirname, 'supabase-schema.sql');
      if (fs.existsSync(p)) {
        cachedSchemaSql = fs.readFileSync(p, 'utf8');
        return cachedSchemaSql;
      }
    } catch (e) {}
    return '-- افتح ملف supabase-schema.sql المرفق مع البرنامج';
  }

  window.openCloudSetupGuideModal = function () {
    const box = document.getElementById('cloud-schema-sql-box');
    if (box) box.value = getSchemaSqlContent();
    openModal('modal-cloud-guide');
  };

  window.copyCloudSchemaSql = function () {
    copyTextQuick(getSchemaSqlContent(), 'تم نسخ كود التأسيس (SQL) بالكامل ✓ الصقه في Supabase SQL Editor');
  };

  window.downloadCloudSchemaSql = function () {
    const blob = new Blob([getSchemaSqlContent()], { type: 'text/sql;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'qamah-supabase-schema.sql';
    a.click();
  };

  window.printCloudSetupGuide = function () {
    const el = document.getElementById('cloud-guide-printable-content');
    if (el) showPrintPreview('دليل إنشاء السحابة الخاصة لمدرستك (Supabase)', el.innerHTML, 'دليل_السحابة_الخاصة_الصعود_للقمة', false);
  };

  function updateCloudStatusIndicators(customText, badgeClass) {
    const ready = window.QamahCloud && window.QamahCloud.isCloudReady(appData.center);
    const topBtn = document.getElementById('btn-top-cloud-sync');
    const topTxt = document.getElementById('top-cloud-status-text');
    const setBadge = document.getElementById('settings-cloud-badge');

    if (topTxt) topTxt.textContent = customText || (ready ? 'سحابة خاصة متصلة ✓' : 'يلزم ربط سحابة خاصة');
    if (topBtn) topBtn.className = `badge ${badgeClass || (ready ? 'badge-success' : 'badge-danger')}`;
    if (setBadge) {
      setBadge.textContent = ready ? 'سحابة خاصة مستقلة ✓' : 'غير مربوطة بعد';
      setBadge.className = `badge ${ready ? 'badge-success' : 'badge-danger'}`;
    }
    renderCloudHealthPanel();
  }

  function isUserTypingNow() {
    const ae = document.activeElement;
    if (!ae) return false;
    const tag = (ae.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA';
  }

  window.triggerCloudSync = async function (showToastMsg, pushMaster) {
    if (syncInProgress) {
      if (pushMaster !== false || showToastMsg) {
        pendingSyncQueued = true;
        if (pushMaster !== false) pendingSyncMasterFlag = true;
      }
      return null;
    }
    if (!window.QamahCloud || !window.QamahCloud.getConfig(appData.center).configured) {
      if (showToastMsg) showToast('يجب ربط السحابة الخاصة بالمدرسة أولاً من الإعدادات', 'warning');
      return { success: false, message: 'السحابة غير مهيأة' };
    }
    syncInProgress = true;
    if (showToastMsg) updateCloudStatusIndicators('جاري المزامنة...', 'badge-warning');
    try {
      const beforeFp = JSON.stringify({
        s: appData.students.length, t: appData.teachers.length,
        p: appData.pointLogs.map((x) => `${x.id}:${x.points}:${x.note || ''}:${x.updatedAt || ''}`)
      });
      const useDelta = (pushMaster === false && !showToastMsg && typeof window.QamahCloud.syncSupervisorDelta === 'function');
      const res = useDelta
        ? await window.QamahCloud.syncSupervisorDelta(appData)
        : await window.QamahCloud.syncSupervisor(appData, { pushMaster: pushMaster !== false });
      if (res && res.success) {
        saveData(true);
        updateCloudStatusIndicators('متزامن سحابياً ✓', 'badge-success');
        const afterFp = JSON.stringify({
          s: appData.students.length, t: appData.teachers.length,
          p: appData.pointLogs.map((x) => `${x.id}:${x.points}:${x.note || ''}:${x.updatedAt || ''}`)
        });
        if (beforeFp !== afterFp || showToastMsg) {
          if (isUserTypingNow() && !showToastMsg) pendingUiRefresh = true;
          else {
            refreshAllUI();
            refreshOpenStudentReportIfActive();
          }
        }
        if (showToastMsg) showToast('تمت المزامنة السحابية بنجاح ✓', 'success');
      } else if (res && (res.code === 'DEVICE_REVOKED' || res.kicked === true)) {
        handleDeviceRevokedByPrimary(res.message);
        return res;
      } else {
        updateCloudStatusIndicators('تعذر المزامنة', 'badge-danger');
        if (showToastMsg) showToast((res && res.message) || 'فشل المزامنة', 'error');
      }
      return res;
    } catch (err) {
      updateCloudStatusIndicators('خطأ اتصال', 'badge-danger');
      if (showToastMsg) showToast('خطأ في المزامنة: ' + err.message, 'error');
      return { success: false, message: err.message };
    } finally {
      syncInProgress = false;
      if (pendingSyncQueued) {
        const doPush = pendingSyncMasterFlag;
        pendingSyncQueued = false;
        pendingSyncMasterFlag = false;
        setTimeout(() => triggerCloudSync(false, doPush), 50);
      }
    }
  };

  let lastServerCloudFp = '';
  let lastAutoPullMs = 0;

  async function runCloudKeepAlivePing(force) {
    if (!navigator.onLine || !window.QamahCloud || !window.QamahCloud.isCloudReady(appData.center)) return;
    try {
      const last = localStorage.getItem('qamah_cloud_last_keepalive_v1');
      const lastMs = last ? Date.parse(last) : 0;
      if (!force && lastMs && (Date.now() - lastMs) < 6 * 60 * 60 * 1000) return;
      const res = await window.QamahCloud.sendKeepAlivePing(appData.center);
      if (res && res.ok) {
        localStorage.setItem('qamah_cloud_last_keepalive_v1', res.serverTime || new Date().toISOString());
        renderCloudHealthPanel();
      }
    } catch (e) {}
  }

  function startAutoSyncLoop() {
    if (syncAutoTimer) clearInterval(syncAutoTimer);
    runCloudKeepAlivePing(false);
    syncAutoTimer = setInterval(async () => {
      if (!navigator.onLine || !appData.center.autoSync || syncInProgress) return;
      if (!window.QamahCloud || !window.QamahCloud.isCloudReady(appData.center)) return;

      // نبضة تنشيط خفيفة كل 6 ساعات حتى مع بقاء شاشة القفل لإبقاء السحابة نشطة ومنع توقف الـ 7 أيام
      runCloudKeepAlivePing(false);

      // إيقاف الاستعلام عند إخفاء أو تصغير النافذة للحفاظ على باقة 5GB الشهرية
      if (document.visibilityState === 'hidden') return;
      const lockEl = document.getElementById('lock-screen');
      if (lockEl && !lockEl.classList.contains('hidden')) return;

      const isLiveScreen = Boolean(document.getElementById('tab-excellence-screen') && document.getElementById('tab-excellence-screen').classList.contains('active'));
      const minGapMs = isLiveScreen ? 4000 : 15000;
      if (Date.now() - lastAutoPullMs < minGapMs) return;
      lastAutoPullMs = Date.now();

      // فحص بصمة التغيّر الخفيفة (~110 بايت فقط) — لا يتم تحميل البيانات إلا إذا حدث تغيير فعلي في السحابة!
      if (typeof window.QamahCloud.checkCloudFingerprint === 'function') {
        const fpRes = await window.QamahCloud.checkCloudFingerprint(appData.center);
        if (fpRes && fpRes.supported) {
          if (fpRes.error) return;
          if (fpRes.fp && fpRes.fp === lastServerCloudFp) return;
          lastServerCloudFp = fpRes.fp || '';
          triggerCloudSync(false, false);
          return;
        }
      }
      // وضع احتياطي متوافق مع النسخ الأقدم من SQL (فاصل موفّر للباقة)
      triggerCloudSync(false, false);
    }, 3000);
  }

  // النسخ الاحتياطي وتغيير PIN ومسح البيانات
  window.exportFullBackup = function () {
    const blob = new Blob([JSON.stringify(Object.assign({}, appData, { archives: [] }), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `نسخة_احتياطية_الصعود_للقمة_${todayStr()}.json`;
    a.click();
    showToast('تم تصدير النسخة الاحتياطية ✓', 'success');
  };

  window.importFullBackup = function (ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (!parsed || !parsed.center) throw new Error('ملف غير صالح');
        if (!(await appConfirm('استعادة النسخة الاحتياطية واستبدال البيانات الحالية؟', 'استعادة نسخة احتياطية'))) return;
        const keepArchives = appData.archives || [];
        appData = mergeDefaults(parsed);
        appData.archives = keepArchives;
        saveData();
        refreshAllUI();
        showToast('تمت استعادة النسخة الاحتياطية بنجاح ✓', 'success');
      } catch (err) { showToast('فشل قراءة ملف النسخة الاحتياطية', 'error'); }
      ev.target.value = '';
    };
    reader.readAsText(file);
  };

  window.changeAdminPin = function () {
    const cur = (document.getElementById('change-current-pin').value || '').trim();
    const nw = (document.getElementById('change-new-pin').value || '').trim();
    if (cur !== String(appData.center.pin || '2129')) return showToast('الرقم السري الحالي غير صحيح!', 'error');
    if (nw.length < 4) return showToast('الرقم السري الجديد يجب أن يكون 4 أرقام أو أحرف على الأقل', 'warning');
    appData.center.pin = nw;
    saveData();
    document.getElementById('change-current-pin').value = '';
    document.getElementById('change-new-pin').value = '';
    showToast('تم تحديث الرقم السري للمشرف العام ومزامنته ✓', 'success');
  };

  window.toggleSidebarCollapse = function () {
    document.body.classList.toggle('sidebar-collapsed');
    try {
      localStorage.setItem('qamah_sidebar_collapsed', document.body.classList.contains('sidebar-collapsed') ? '1' : '0');
    } catch (e) {}
  };

  window.resetProgramForNewTerm = async function () {
    if (window.QamahCloud && !window.QamahCloud.isPrimaryDevice(appData.center)) {
      return showToast('صلاحية مسح جميع البيانات وتهيئة البرنامج (محلياً وسحابياً) محصورة في جهاز المشرف الأساسي فقط.', 'warning');
    }
    const ok1 = await appConfirm(
      'تنبيه مهم جداً: سيتم مسح جميع بيانات الطلاب، المعلمين والمنسوبين، الصفوف والفصول، حركات نقاط التميز، وحسابات أولياء الأمور نهائياً من هذا الجهاز ومن السحابة الخاصة بالمدرسة لبدء عام أو فصل دراسي جديد.\n\n(ستبقى سليمة: إعدادات المدرسة، السحابة، التفعيل، قواعد التميز، والأرشيف).\n\nهل حفظت نسخة في الأرشيف وترغب في المتابعة؟',
      'تهيئة البرنامج لعام / فصل دراسي جديد'
    );
    if (!ok1) return;

    const ok2 = await appConfirm(
      'تأكيد أخير: هل أنت متأكد تماماً من مسح جميع البيانات من البرنامج ومن السحابة الآن؟ لا يمكن التراجع عن هذه العملية إلا من الأرشيف.',
      'تأكيد نهائي للمسح والتهيئة'
    );
    if (!ok2) return;

    const nowIso = new Date().toISOString();
    appData.circles = [];
    appData.teachers = [];
    appData.students = [];
    appData.pointLogs = [];
    appData.guardianAccounts = {};
    appData.center.clearedAt = { all: nowIso, pointLogs: nowIso };
    saveData(true);

    let cloudMsg = '';
    if (window.QamahCloud && window.QamahCloud.isCloudReady(appData.center)) {
      const res = await triggerCloudSync(false, true);
      cloudMsg = (res && res.success)
        ? ' وتم تنظيف السحابة الخاصة بالمدرسة بالكامل ✓'
        : ' (تعذر الاتصال بالسحابة حالياً — ستتنظف تلقائياً عند أول مزامنة)';
    }
    refreshAllUI();
    showToast(`تم مسح جميع البيانات وتهيئة البرنامج بنجاح لبدء فصل/عام دراسي جديد${cloudMsg}`, 'success');
  };

  window.wipeTabData = async function (scope) {
    if (scope === 'all' && window.QamahCloud && !window.QamahCloud.isPrimaryDevice(appData.center)) {
      return showToast('صلاحية مسح جميع البيانات وتهيئة البرنامج محصورة في جهاز المشرف الأساسي فقط.', 'warning');
    }
    const labelMap = { all: 'جميع بيانات المدرسة (الطلاب، المعلمين، الفصول، والنقاط)', students: 'جميع الطلاب', teachers: 'جميع المعلمين والمنسوبين', points: 'جميع حركات نقاط التميز' };
    if (!(await appConfirm(`تحذير: هل أنت متأكد من مسح ${labelMap[scope] || 'البيانات'} نهائياً؟ (الأرشيف المحفوظ لا يتأثر)`, 'تأكيد المسح'))) return;
    const nowIso = new Date().toISOString();
    appData.center.clearedAt = appData.center.clearedAt || {};
    if (scope === 'all') {
      appData.circles = []; appData.teachers = []; appData.students = []; appData.pointLogs = []; appData.guardianAccounts = {};
      appData.center.clearedAt.all = nowIso;
    } else if (scope === 'students') {
      appData.students = []; appData.guardianAccounts = {};
    } else if (scope === 'teachers') {
      appData.teachers = [];
    } else if (scope === 'points') {
      appData.pointLogs = [];
      appData.center.clearedAt.pointLogs = nowIso;
    }
    saveData(true);
    if (window.QamahCloud.isCloudReady(appData.center)) triggerCloudSync(false, true);
    refreshAllUI();
    showToast('تم مسح البيانات بنجاح ✓', 'info');
  };

  // =========================================================================
  // 15. تبويب الاشتراك والتفعيل (300 ريال + مصرف الراجحي + أونلاين/كود)
  // =========================================================================
  window.updateSubscriptionUI = function () {
    if (!window.LicenseGuard) return;
    const st = window.LicenseGuard.getState() || window.LicenseGuard.evaluate();
    const devId = window.LicenseGuard.getDeviceId();
    const devEl = document.getElementById('sub-device-id-display');
    if (devEl) devEl.textContent = devId;
    const ccEl = document.getElementById('sub-center-code-display');
    if (ccEl) ccEl.textContent = appData.center.centerCode || 'QMH-0000';

    const badge = document.getElementById('sub-status-badge');
    const txt = document.getElementById('sub-license-status');
    const daysEl = document.getElementById('sub-remaining-days');
    if (st.isActivated) {
      if (badge) { badge.className = 'badge badge-success'; badge.textContent = '✅ نسخة مفعلة مدى الحياة'; }
      if (txt) txt.textContent = 'البرنامج مفعل بشكل دائم ومرتبط برمز المدرسة (حتى 3 أجهزة للمشرف العام).';
      if (daysEl) daysEl.textContent = 'غير محدود (مدى الحياة)';
    } else if (st.isLocked) {
      if (badge) { badge.className = 'badge badge-danger'; badge.textContent = '🔒 انتهت الفترة التجريبية'; }
      if (txt) txt.textContent = 'انتهت الفترة التجريبية — يرجى التفعيل للاستمرار.';
      if (daysEl) daysEl.textContent = '0 أيام';
    } else {
      if (badge) { badge.className = 'badge badge-warning'; badge.textContent = `⏳ فترة تجريبية (${st.daysRemaining} أيام)`; }
      if (txt) txt.textContent = 'فترة تجريبية مجانية لكافة مميزات البرنامج.';
      if (daysEl) daysEl.textContent = `${st.daysRemaining} أيام`;
    }
  };

  window.submitTabActivation = function () {
    const inp = document.getElementById('tab-license-key-input');
    const fb = document.getElementById('tab-license-feedback');
    const code = (inp ? inp.value : '').trim().toUpperCase();
    if (!code) {
      fb.style.display = 'block'; fb.style.background = '#fef2f2'; fb.style.color = '#991b1b';
      fb.textContent = 'يرجى إدخال كود التفعيل أو التمديد أولاً.';
      return;
    }
    const res = window.LicenseGuard.activate(code);
    fb.style.display = 'block';
    fb.style.background = res.success ? '#ecfdf5' : '#fef2f2';
    fb.style.color = res.success ? '#065f46' : '#991b1b';
    fb.textContent = res.message;
    if (res.success && inp) inp.value = '';
    updateSubscriptionUI();
  };

  window.copySubscriptionRequestMessage = function (btn) {
    const devId = window.LicenseGuard ? window.LicenseGuard.getDeviceId() : '';
    const msg = `السلام عليكم، أرغب في تفعيل برنامج الصعود للقمة (qamah)، رمز جهازي هو: ${devId} — رمز المدرسة: ${appData.center.centerCode}`;
    copyTextQuick(msg, 'تم نسخ رسالة طلب التفعيل ✓');
  };

  window.openDeveloperWhatsApp = function (msg) {
    if (window.LicenseGuard && window.LicenseGuard.openWhatsAppContact) window.LicenseGuard.openWhatsAppContact(msg);
  };

  // =========================================================================
  // 16. الواتساب والتحديث التلقائي (بدون شارة الواتساب في الهيدر)
  // =========================================================================
  function updateWhatsAppSettingsUI(connected) {
    waConnectedFlag = Boolean(connected);
    const ind = document.getElementById('wa-connection-indicator');
    const qrBox = document.getElementById('wa-qr-container');
    const connBox = document.getElementById('wa-connected-container');
    if (ind) {
      ind.className = `badge ${connected ? 'badge-success' : 'badge-danger'}`;
      ind.textContent = connected ? 'متصل وجاهز ✓' : 'غير متصل';
    }
    if (qrBox) qrBox.style.display = connected ? 'none' : 'flex';
    if (connBox) connBox.style.display = connected ? 'flex' : 'none';
  }

  window.triggerRefreshWhatsAppQR = function () {
    if (window.whatsappAPI) window.whatsappAPI.refreshQR();
  };
  window.triggerShowWhatsAppWindow = function () {
    if (window.whatsappAPI) window.whatsappAPI.showWindow();
  };
  window.triggerLogoutWhatsApp = async function () {
    if (await appConfirm('إلغاء ربط جلسة واتساب المدرسة؟', 'إلغاء ربط الواتساب')) {
      if (window.whatsappAPI) await window.whatsappAPI.logout();
      updateWhatsAppSettingsUI(false);
    }
  };

  function initWhatsAppBridge() {
    if (!window.whatsappAPI) return;
    window.whatsappAPI.getStatus().then((st) => {
      if (!st) return;
      updateWhatsAppSettingsUI(st.connected);
      if (st.qrImage) {
        const img = document.getElementById('wa-qr-img');
        const sp = document.getElementById('wa-qr-spinner');
        if (img) { img.src = st.qrImage; img.style.display = 'block'; }
        if (sp) sp.style.display = 'none';
      }
    }).catch(() => {});

    window.whatsappAPI.onQR((data) => {
      if (data && data.qrImage) {
        const img = document.getElementById('wa-qr-img');
        const sp = document.getElementById('wa-qr-spinner');
        if (img) { img.src = data.qrImage; img.style.display = 'block'; }
        if (sp) sp.style.display = 'none';
      }
    });
    window.whatsappAPI.onStatus((data) => {
      if (data) updateWhatsAppSettingsUI(Boolean(data.connected));
    });
  }

  function renderUpdaterState(st) {
    if (!st) return;
    lastUpdaterState = st;
    const verLabel = (st.currentVersion && `${st.currentVersion.arabic} (${st.currentVersion.short})`) || 'الإصدار 14 (v14)';
    const sbVer = document.getElementById('sidebar-app-version');
    const sbBtn = document.getElementById('btn-sidebar-version');
    const sbSpin = document.getElementById('sidebar-update-spin-icon');
    const sbUpdLbl = document.getElementById('sidebar-update-btn-label');
    const setVer = document.getElementById('settings-app-version-badge');
    const setStatus = document.getElementById('updater-settings-status');
    const setProgWrap = document.getElementById('updater-settings-progress-wrap');
    const setProgBar = document.getElementById('updater-settings-progress-bar');
    const setProgPct = document.getElementById('updater-settings-progress-percent');
    const setProgLbl = document.getElementById('updater-settings-progress-label');

    if (sbVer) sbVer.textContent = st.status === 'downloaded' ? 'تحديث جاهز ✓' : verLabel;
    if (sbBtn) sbBtn.classList.toggle('update-ready', st.status === 'downloaded');
    if (sbSpin) sbSpin.classList.toggle('fa-spin', st.status === 'checking' || st.status === 'downloading');
    if (sbUpdLbl) {
      sbUpdLbl.textContent = st.status === 'downloaded' ? 'تثبيت'
        : st.status === 'downloading' ? `${st.percent || 0}%`
        : st.status === 'checking' ? 'فحص...'
        : 'تحديث';
    }
    if (setVer) setVer.textContent = verLabel;
    if (setStatus && st.message) setStatus.textContent = st.message;

    const banner = document.getElementById('live-updater-banner');
    const bIcon = document.getElementById('live-updater-icon');
    const bProgBox = document.getElementById('live-updater-progress-box');
    const bar = document.getElementById('live-updater-bar');
    const pct = document.getElementById('live-updater-pct');
    const bTxt = document.getElementById('live-updater-text');
    const bInst = document.getElementById('btn-banner-install-now');
    const setInst = document.getElementById('btn-install-update');

    if (st.status === 'checking' && !st.silent) {
      if (banner) banner.style.display = 'flex';
      if (bIcon) bIcon.className = 'fas fa-sync-alt fa-spin';
      if (bTxt) bTxt.textContent = st.message || 'جاري التحقق من وجود تحديثات جديدة...';
      if (bProgBox) bProgBox.style.display = 'none';
      if (bInst) bInst.style.display = 'none';
    } else if (st.status === 'downloading') {
      if (banner) banner.style.display = 'flex';
      if (bIcon) bIcon.className = 'fas fa-cloud-download-alt fa-spin';
      if (bTxt) bTxt.textContent = st.message || 'جاري تحميل التحديث...';
      if (bProgBox) bProgBox.style.display = 'flex';
      if (bar) bar.style.width = `${st.percent || 0}%`;
      if (pct) pct.textContent = `${st.percent || 0}%`;
      if (bInst) bInst.style.display = 'none';
      if (setProgWrap) setProgWrap.style.display = 'block';
      if (setProgBar) setProgBar.style.width = `${st.percent || 0}%`;
      if (setProgPct) setProgPct.textContent = `${st.percent || 0}%`;
      if (setProgLbl) setProgLbl.textContent = st.message || 'جاري التحميل...';
    } else if (st.status === 'downloaded') {
      if (banner) banner.style.display = 'flex';
      if (bIcon) bIcon.className = 'fas fa-check-circle';
      if (bTxt) bTxt.textContent = st.message || 'التحديث جاهز للتثبيت — اضغط «تحديث وإعادة التشغيل»';
      if (bProgBox) bProgBox.style.display = 'flex';
      if (bar) bar.style.width = '100%';
      if (pct) pct.textContent = '100%';
      if (bInst) bInst.style.display = 'inline-flex';
      if (setInst) setInst.style.display = 'inline-flex';
      if (setProgWrap) setProgWrap.style.display = 'block';
      if (setProgBar) setProgBar.style.width = '100%';
      if (setProgPct) setProgPct.textContent = '100%';
      if (setProgLbl) setProgLbl.textContent = 'اكتمل التحميل — جاهز للتثبيت';
      if (!st.silent) showToast(st.message || 'تم تحميل التحديث الجديد وهو جاهز للتثبيت ✓', 'success');
    } else {
      if (banner) banner.style.display = 'none';
      if (setProgWrap) setProgWrap.style.display = 'none';
      if (!st.silent && st.message) {
        if (st.status === 'not-available') showToast(st.message, 'success');
        else if (st.status === 'error') showToast(st.message, 'warning');
      }
    }
  }

  window.handleSidebarVersionClick = function () {
    if (lastUpdaterState && lastUpdaterState.status === 'downloaded') {
      window.installAppUpdate();
      return;
    }
    window.checkForAppUpdates(true);
  };

  window.checkForAppUpdates = function (manual) {
    if (!window.updaterAPI) {
      if (manual) showToast('التحديث التلقائي متاح في النسخة المثبّتة من البرنامج فقط.', 'info');
      return;
    }
    if (manual) {
      const sbSpin = document.getElementById('sidebar-update-spin-icon');
      if (sbSpin) sbSpin.classList.add('fa-spin');
      showToast('جاري التحقق من وجود تحديثات جديدة...', 'info');
    }
    window.updaterAPI.checkForUpdates({ silent: !manual }).catch(() => {
      if (manual) showToast('تعذر الاتصال بخادم التحديثات حالياً.', 'warning');
    });
  };
  window.downloadAppUpdate = function () {
    if (window.updaterAPI) window.updaterAPI.downloadUpdate();
  };
  window.installAppUpdate = function () {
    if (window.updaterAPI) window.updaterAPI.installUpdate();
  };

  // =========================================================================
  // 17. التهيئة عند التشغيل
  // =========================================================================
  document.addEventListener('focusout', () => {
    setTimeout(() => {
      if (pendingUiRefresh && !isUserTypingNow()) {
        pendingUiRefresh = false;
        refreshAllUI();
      }
    }, 150);
  });

  document.addEventListener('DOMContentLoaded', () => {
    try {
      if (localStorage.getItem('qamah_sidebar_collapsed') === '1') {
        document.body.classList.add('sidebar-collapsed');
      }
    } catch (e) {}
    loadData();
    applyThemeAndHeader();
    initTermsAndLock();
    initWhatsAppBridge();
    startScreenClock();
    if (window.updaterAPI) {
      window.updaterAPI.getState().then(renderUpdaterState).catch(() => {});
      window.updaterAPI.onStatus(renderUpdaterState);
    }
  });
})();
