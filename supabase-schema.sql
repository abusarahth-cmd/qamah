-- ============================================================================
-- Al-Su'ood lil-Qimmah (الصعود للقمة) — School Private Cloud Schema (Supabase)
-- نظام التميز الطلابي والمدرسي مع عزل كامل وتفعيل RLS الإجباري ودعم حتى 3 أجهزة للمشرف
-- الصق هذا الملف مرة واحدة فقط في: Supabase Dashboard -> SQL Editor -> Run
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

-- 1. جدول المدارس / المجمعات (مع ربط حتى 3 أجهزة للمشرف العام ومزامنة حالة التفعيل)
create table if not exists public.qmh_centers (
  center_code text primary key,
  sync_secret text not null,
  sync_secret_hash text not null,
  center_meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. جدول الصفوف والفصول الدراسية
create table if not exists public.qmh_classes (
  center_code text not null references public.qmh_centers(center_code) on delete cascade,
  id text not null,
  name text not null,
  grade text not null default '',
  class_name text not null default '',
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (center_code, id)
);

-- 3. جدول منسوبي المدرسة (معلم، وكيل، موجه، رائد نشاط، مدير) + حسابات أولياء الأمور
create table if not exists public.qmh_staff (
  center_code text not null references public.qmh_centers(center_code) on delete cascade,
  id text not null,
  name text not null,
  phone text default '',
  job_title text not null default 'teacher',
  pin text not null,
  class_ids jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (center_code, id)
);

-- 4. جدول الطلاب (متوافق مع استيراد نظام نور)
create table if not exists public.qmh_students (
  center_code text not null references public.qmh_centers(center_code) on delete cascade,
  id text not null,
  name text not null,
  national_id text default '',
  grade text default '',
  class_name text default '',
  class_id text default '',
  guardian_phone text default '',
  notes text default '',
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (center_code, id)
);

-- 5. جدول حركات نقاط التميز (الإيجابية والسلبية)
create table if not exists public.qmh_point_logs (
  center_code text not null references public.qmh_centers(center_code) on delete cascade,
  id text not null,
  student_id text not null,
  class_id text default '',
  log_date text not null,
  criteria_id text default '',
  criteria_name text default '',
  rule_type text default 'positive',
  points integer not null default 0,
  note text default '',
  recorded_by text default '',
  recorded_by_role text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (center_code, id)
);

-- ============================================================================
-- الفهارس المركبة لتحقيق أقصى سرعة استعلام وتحديث لحظي لشاشة التميز
-- ============================================================================
create index if not exists idx_qmh_staff_pin on public.qmh_staff (center_code, pin);
create index if not exists idx_qmh_students_class on public.qmh_students (center_code, class_id);
create index if not exists idx_qmh_students_phone on public.qmh_students (center_code, guardian_phone);
create index if not exists idx_qmh_points_center_updated on public.qmh_point_logs (center_code, updated_at desc);
create index if not exists idx_qmh_points_center_student on public.qmh_point_logs (center_code, student_id);
create index if not exists idx_qmh_points_center_class on public.qmh_point_logs (center_code, class_id);

-- ============================================================================
-- تفعيل وإجبار Row Level Security (RLS) لمنع أي وصول مباشر غير مصرح به
-- ============================================================================
alter table public.qmh_centers enable row level security;
alter table public.qmh_centers force row level security;
alter table public.qmh_classes enable row level security;
alter table public.qmh_classes force row level security;
alter table public.qmh_staff enable row level security;
alter table public.qmh_staff force row level security;
alter table public.qmh_students enable row level security;
alter table public.qmh_students force row level security;
alter table public.qmh_point_logs enable row level security;
alter table public.qmh_point_logs force row level security;

-- ============================================================================
-- دالة مساعدة: تسجيل والتحقق من جهاز المشرف (بحد أقصى 3 أجهزة لكل رمز مدرسة)
-- ============================================================================
drop function if exists public.qmh_register_device_in_meta(jsonb, text, text);
create or replace function public.qmh_register_device_in_meta(
  p_meta jsonb,
  p_device_id text,
  p_device_name text default 'جهاز كمبيوتر',
  p_allow_new boolean default false,
  p_make_primary boolean default false
)
returns jsonb
language plpgsql
as $$
declare
  v_dev_id text := upper(trim(coalesce(p_device_id, '')));
  v_dev_name text := trim(coalesce(p_device_name, 'جهاز كمبيوتر'));
  v_devices jsonb := coalesce(p_meta->'authorizedDevices', '[]'::jsonb);
  v_primary_id text := upper(trim(coalesce(p_meta->>'primaryDeviceId', '')));
  v_now text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  v_found boolean := false;
  v_new_devices jsonb := '[]'::jsonb;
  v_elem jsonb;
  v_is_prim boolean;
  v_out_meta jsonb;
begin
  if v_dev_id = '' then
    return jsonb_build_object('ok', true, 'meta', p_meta);
  end if;

  if jsonb_typeof(v_devices) <> 'array' then
    v_devices := '[]'::jsonb;
  end if;

  -- ترقية تلقائية للمدارس القديمة: أول جهاز مسجل يصبح هو المشرف الأساسي
  if v_primary_id = '' and jsonb_array_length(v_devices) > 0 then
    v_primary_id := upper(trim(coalesce(v_devices->0->>'deviceId', '')));
  end if;

  for v_elem in select * from jsonb_array_elements(v_devices)
  loop
    v_is_prim := (upper(coalesce(v_elem->>'deviceId', '')) = v_primary_id);
    if upper(coalesce(v_elem->>'deviceId', '')) = v_dev_id then
      v_found := true;
      v_new_devices := v_new_devices || jsonb_build_array(
        jsonb_build_object(
          'deviceId', v_dev_id,
          'deviceName', case when v_dev_name <> '' then v_dev_name else coalesce(v_elem->>'deviceName', 'جهاز كمبيوتر') end,
          'isPrimary', v_is_prim,
          'role', case when v_is_prim then 'primary' else 'branch' end,
          'firstLinkedAt', coalesce(v_elem->>'firstLinkedAt', v_now),
          'lastSeenAt', v_now
        )
      );
    else
      v_new_devices := v_new_devices || jsonb_build_array(
        jsonb_build_object(
          'deviceId', upper(coalesce(v_elem->>'deviceId', '')),
          'deviceName', coalesce(v_elem->>'deviceName', 'جهاز كمبيوتر'),
          'isPrimary', v_is_prim,
          'role', case when v_is_prim then 'primary' else 'branch' end,
          'firstLinkedAt', coalesce(v_elem->>'firstLinkedAt', v_now),
          'lastSeenAt', coalesce(v_elem->>'lastSeenAt', v_now)
        )
      );
    end if;
  end loop;

  if not v_found then
    -- إذا لم يُسمح بإضافة جهاز جديد وهناك أجهزة مرتبطة بالفعل -> يعني تم فصل وإخراج هذا الجهاز من المشرف الأساسي
    if (not p_allow_new) and jsonb_array_length(v_new_devices) > 0 then
      return jsonb_build_object(
        'ok', false,
        'kicked', true,
        'error', 'DEVICE_REVOKED'
      );
    end if;

    if jsonb_array_length(v_new_devices) >= 3 then
      return jsonb_build_object(
        'ok', false,
        'error', 'تم الوصول للحد الأقصى المسموح به للأجهزة المرتبطة بالمدرسة (3 أجهزة: 1 مشرف أساسي + 2 مشرفين فرعيين). افصل جهازاً قديماً من جهاز المشرف الأساسي أولاً.'
      );
    end if;

    v_is_prim := (jsonb_array_length(v_new_devices) = 0) or p_make_primary;
    if v_is_prim or v_primary_id = '' then
      v_primary_id := v_dev_id;
      v_is_prim := true;
    end if;

    v_new_devices := v_new_devices || jsonb_build_array(
      jsonb_build_object(
        'deviceId', v_dev_id,
        'deviceName', v_dev_name,
        'isPrimary', v_is_prim,
        'role', case when v_is_prim then 'primary' else 'branch' end,
        'firstLinkedAt', v_now,
        'lastSeenAt', v_now
      )
    );
  end if;

  v_out_meta := jsonb_set(coalesce(p_meta, '{}'::jsonb), '{authorizedDevices}', v_new_devices, true);
  if v_primary_id <> '' then
    v_out_meta := jsonb_set(v_out_meta, '{primaryDeviceId}', to_jsonb(v_primary_id), true);
  end if;

  return jsonb_build_object(
    'ok', true,
    'meta', v_out_meta
  );
end;
$$;

-- ============================================================================
-- دالة 1: مزامنة المشرف العام (ثنائية الاتجاه + دعم حتى 3 أجهزة + تفعيل مرتبط برمز المدرسة)
-- ============================================================================
create or replace function public.qmh_supervisor_sync(
  p_center_code text,
  p_sync_secret text,
  p_device_id text,
  p_device_name text,
  p_center_meta jsonb,
  p_classes jsonb,
  p_staff jsonb,
  p_students jsonb,
  p_point_logs jsonb,
  p_push_master boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_code text := upper(trim(coalesce(p_center_code, '')));
  v_secret text := coalesce(p_sync_secret, '');
  v_secret_hash text := encode(digest(v_secret, 'sha256'), 'hex');
  v_existing record;
  v_now timestamptz := now();
  v_merged_meta jsonb;
  v_dev_res jsonb;
  v_existing_lic jsonb;
  v_incoming_lic jsonb;
  v_classes_out jsonb;
  v_staff_out jsonb;
  v_students_out jsonb;
  v_points_out jsonb;
begin
  if v_code = '' or length(v_secret) < 8 then
    return jsonb_build_object('ok', false, 'error', 'رمز المدرسة أو مفتاح الأمان غير صالح');
  end if;

  select * into v_existing from public.qmh_centers where center_code = v_code;

  if v_existing is null then
    v_merged_meta := coalesce(p_center_meta, '{}'::jsonb);
    v_dev_res := public.qmh_register_device_in_meta(v_merged_meta, p_device_id, p_device_name, true, true);
    if coalesce((v_dev_res->>'ok')::boolean, false) = false then
      return v_dev_res;
    end if;
    v_merged_meta := v_dev_res->'meta';

    insert into public.qmh_centers (center_code, sync_secret, sync_secret_hash, center_meta, updated_at)
    values (v_code, v_secret, v_secret_hash, v_merged_meta, v_now);
  else
    if v_existing.sync_secret_hash <> v_secret_hash then
      return jsonb_build_object('ok', false, 'error', 'مفتاح أمان المدرسة غير مطابق — الوصول مرفوض');
    end if;

    -- منع الأجهزة الفرعية على مستوى الخادم من مسح جميع بيانات المدرسة وتهيئة السحابة
    if p_push_master then
      declare
        v_prim_chk text := upper(trim(coalesce(v_existing.center_meta->>'primaryDeviceId', coalesce(v_existing.center_meta->'authorizedDevices'->0->>'deviceId', ''))));
        v_req_chk text := upper(trim(coalesce(p_device_id, '')));
      begin
        if v_prim_chk <> '' and v_req_chk <> '' and v_req_chk <> v_prim_chk
           and jsonb_array_length(coalesce(p_students, '[]'::jsonb)) = 0
           and jsonb_array_length(coalesce(p_classes, '[]'::jsonb)) = 0
           and coalesce(p_center_meta->'clearedAt'->>'all', '') <> ''
           and coalesce(p_center_meta->'clearedAt'->>'all', '') <> coalesce(v_existing.center_meta->'clearedAt'->>'all', '') then
          return jsonb_build_object('ok', false, 'error', 'مسح جميع البيانات وتهيئة البرنامج (محلياً وسحابياً) محصور في جهاز المشرف الأساسي فقط.');
        end if;
      end;
    end if;

    -- دمج قائمة الأجهزة وحالة التفعيل بحيث لا يُفقد التفعيل أو الأجهزة أو المشرف الأساسي أو أكواد الربط
    v_existing_lic := v_existing.center_meta->'license';
    v_incoming_lic := coalesce(p_center_meta, '{}'::jsonb)->'license';

    if p_push_master then
      v_merged_meta := coalesce(v_existing.center_meta, '{}'::jsonb) || coalesce(p_center_meta, '{}'::jsonb);
      -- الحفاظ على قائمة الأجهزة والمشرف الأساسي وأكواد الربط الموجودة على الخادم دائماً
      v_merged_meta := jsonb_set(v_merged_meta, '{authorizedDevices}', coalesce(v_existing.center_meta->'authorizedDevices', '[]'::jsonb), true);
      if coalesce(v_existing.center_meta->>'primaryDeviceId', '') <> '' then
        v_merged_meta := jsonb_set(v_merged_meta, '{primaryDeviceId}', to_jsonb(v_existing.center_meta->>'primaryDeviceId'), true);
      end if;
      if v_existing.center_meta ? 'pendingJoinCodes' then
        v_merged_meta := jsonb_set(v_merged_meta, '{pendingJoinCodes}', coalesce(v_existing.center_meta->'pendingJoinCodes', '[]'::jsonb), true);
      end if;
    else
      v_merged_meta := coalesce(v_existing.center_meta, '{}'::jsonb);
    end if;

    -- الحفاظ على التفعيل المفعّل سواء كان على الخادم أو قادماً من الجهاز
    if coalesce((v_incoming_lic->>'activated')::boolean, false) = true then
      v_merged_meta := jsonb_set(v_merged_meta, '{license}', v_incoming_lic, true);
    elsif coalesce((v_existing_lic->>'activated')::boolean, false) = true then
      v_merged_meta := jsonb_set(v_merged_meta, '{license}', v_existing_lic, true);
    end if;

    v_dev_res := public.qmh_register_device_in_meta(v_merged_meta, p_device_id, p_device_name, false, false);
    if coalesce((v_dev_res->>'ok')::boolean, false) = false then
      return v_dev_res;
    end if;
    v_merged_meta := v_dev_res->'meta';

    update public.qmh_centers
    set center_meta = v_merged_meta, updated_at = case when p_push_master then v_now else updated_at end
    where center_code = v_code;
  end if;

  if p_push_master or v_existing is null then
    -- تحديث الصفوف والفصول
    delete from public.qmh_classes where center_code = v_code;
    insert into public.qmh_classes (center_code, id, name, grade, class_name, active, updated_at)
    select v_code, x->>'id', coalesce(x->>'name',''), coalesce(x->>'grade',''), coalesce(x->>'className',''),
           coalesce((x->>'active')::boolean, true), v_now
    from jsonb_array_elements(coalesce(p_classes, '[]'::jsonb)) as x
    where coalesce(x->>'id','') <> '';

    -- تحديث المعلمين ومنسوبي المدرسة + أولياء الأمور
    delete from public.qmh_staff where center_code = v_code;
    insert into public.qmh_staff (center_code, id, name, phone, job_title, pin, class_ids, active, updated_at)
    select v_code, x->>'id', coalesce(x->>'name',''), coalesce(x->>'phone',''),
           coalesce(x->>'jobTitle','teacher'), coalesce(x->>'pin',''),
           coalesce(x->'classIds', x->'circleIds', '[]'::jsonb), coalesce((x->>'active')::boolean, true), v_now
    from jsonb_array_elements(coalesce(p_staff, '[]'::jsonb)) as x
    where coalesce(x->>'id','') <> '';

    -- تحديث الطلاب وحذف سجلات النقاط للطلاب المحذوفين
    delete from public.qmh_students where center_code = v_code;
    insert into public.qmh_students (center_code, id, name, national_id, grade, class_name, class_id, guardian_phone, notes, active, updated_at)
    select v_code, x->>'id', coalesce(x->>'name',''), coalesce(x->>'nationalId',''),
           coalesce(x->>'grade',''), coalesce(x->>'className',''), coalesce(x->>'classId', x->>'circleId', ''),
           coalesce(x->>'guardianPhone',''), coalesce(x->>'notes',''),
           coalesce((x->>'active')::boolean, true), v_now
    from jsonb_array_elements(coalesce(p_students, '[]'::jsonb)) as x
    where coalesce(x->>'id','') <> '';

    delete from public.qmh_point_logs
    where center_code = v_code
      and (
        student_id not in (select id from public.qmh_students where center_code = v_code)
        or (
          jsonb_array_length(coalesce(p_point_logs, '[]'::jsonb)) = 0
          and coalesce(v_merged_meta->'clearedAt'->>'all', '') <> ''
        )
      );

    -- تنظيف الحركات الملغاة (REV:) مع أصولها تلقائياً للحفاظ على مساحة السحابة المجانية (500MB)
    delete from public.qmh_point_logs p
    where p.center_code = v_code
      and (
        coalesce(p.note, '') like 'REV:%'
        or exists (
          select 1 from public.qmh_point_logs rv
          where rv.center_code = v_code and rv.note = 'REV:' || p.id
        )
      );
  end if;

  -- دمج سجلات نقاط التميز (الأحدث يفوز لدعم التعديل والحذف من المشرف العام)
  insert into public.qmh_point_logs (center_code, id, student_id, class_id, log_date, criteria_id, criteria_name, rule_type, points, note, recorded_by, recorded_by_role, created_at, updated_at)
  select v_code, x->>'id', coalesce(x->>'studentId',''), coalesce(x->>'classId', x->>'circleId', ''), coalesce(x->>'date',''),
         coalesce(x->>'criteriaId',''), coalesce(x->>'criteriaName',''),
         coalesce(x->>'ruleType', case when coalesce((x->>'points')::int, 0) < 0 then 'negative' else 'positive' end),
         coalesce((x->>'points')::int, 0),
         coalesce(x->>'note',''), coalesce(x->>'recordedBy',''), coalesce(x->>'recordedByRole',''),
         coalesce((x->>'createdAt')::timestamptz, v_now),
         coalesce((x->>'updatedAt')::timestamptz, (x->>'createdAt')::timestamptz, v_now)
  from jsonb_array_elements(coalesce(p_point_logs, '[]'::jsonb)) as x
  where coalesce(x->>'id','') <> ''
  on conflict (center_code, id) do update set
    log_date = excluded.log_date,
    criteria_id = excluded.criteria_id,
    criteria_name = excluded.criteria_name,
    rule_type = excluded.rule_type,
    points = excluded.points,
    note = excluded.note,
    recorded_by = excluded.recorded_by,
    recorded_by_role = excluded.recorded_by_role,
    updated_at = excluded.updated_at
  where excluded.updated_at >= public.qmh_point_logs.updated_at;

  -- إعادة كامل اللقطة المحدثة لمزامنة الأجهزة الثلاثة فوراً
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'name', name, 'grade', grade, 'className', class_name, 'active', active
  )), '[]'::jsonb) into v_classes_out
  from public.qmh_classes where center_code = v_code;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'name', name, 'phone', phone, 'jobTitle', job_title, 'pin', pin, 'classIds', class_ids, 'circleIds', class_ids, 'active', active
  )), '[]'::jsonb) into v_staff_out
  from public.qmh_staff where center_code = v_code and job_title <> 'parent' and id not like 'par_%';

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'name', name, 'nationalId', national_id, 'grade', grade, 'className', class_name,
    'classId', class_id, 'circleId', class_id, 'guardianPhone', guardian_phone, 'notes', notes, 'active', active
  )), '[]'::jsonb) into v_students_out
  from public.qmh_students where center_code = v_code;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'studentId', student_id, 'classId', class_id, 'circleId', class_id, 'date', log_date,
    'criteriaId', criteria_id, 'criteriaName', criteria_name, 'ruleType', rule_type,
    'points', points, 'note', note, 'recordedBy', recorded_by, 'recordedByRole', recorded_by_role,
    'createdAt', created_at, 'updatedAt', updated_at
  )), '[]'::jsonb) into v_points_out
  from public.qmh_point_logs where center_code = v_code;

  return jsonb_build_object(
    'ok', true,
    'serverTime', v_now,
    'centerMeta', (v_merged_meta - 'pendingJoinCodes'),
    'classes', v_classes_out,
    'staff', v_staff_out,
    'students', v_students_out,
    'pointLogs', v_points_out
  );
end;
$$;

-- ============================================================================
-- دالة 2: دخول المشرف العام من جهاز كمبيوتر إضافي (برمز المدرسة + الرقم السري، حتى 3 أجهزة)
-- ============================================================================
create or replace function public.qmh_admin_device_login(
  p_center_code text,
  p_pin text,
  p_device_id text,
  p_device_name text default 'جهاز كمبيوتر'
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_code text := upper(trim(coalesce(p_center_code, '')));
  v_pin text := trim(coalesce(p_pin, ''));
  v_center record;
  v_dev_res jsonb;
  v_updated_meta jsonb;
  v_now timestamptz := now();
begin
  select * into v_center from public.qmh_centers where center_code = v_code;
  if v_center is null then
    return jsonb_build_object('ok', false, 'error', 'رمز المدرسة غير موجود في هذه السحابة — تأكد من رمز المدرسة ورابط السحابة.');
  end if;

  if v_pin = '' or v_pin <> coalesce(v_center.center_meta->>'pin', '') then
    return jsonb_build_object('ok', false, 'error', 'الرقم السري للمشرف العام غير صحيح.');
  end if;

  -- يسمح بإعادة الدخول للأجهزة المرتبطة مسبقاً فقط؛ وأي جهاز فرعي جديد يلزمه كود ربط من جهاز المشرف الأساسي
  v_dev_res := public.qmh_register_device_in_meta(v_center.center_meta, p_device_id, p_device_name, false, false);
  if coalesce((v_dev_res->>'ok')::boolean, false) = false then
    if coalesce((v_dev_res->>'kicked')::boolean, false) = true then
      return jsonb_build_object('ok', false, 'error', 'لربط جهاز مشرف فرعي جديد، يرجى الدخول باستخدام «كود الربط السريع» المُرسل من جهاز المشرف الأساسي.');
    end if;
    return v_dev_res;
  end if;

  v_updated_meta := v_dev_res->'meta';
  update public.qmh_centers set center_meta = v_updated_meta, updated_at = v_now where center_code = v_code;

  return jsonb_build_object(
    'ok', true,
    'centerCode', v_code,
    'syncSecret', v_center.sync_secret,
    'serverTime', v_now,
    'centerMeta', v_updated_meta,
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'grade', grade, 'className', class_name, 'active', active))
      from public.qmh_classes where center_code = v_code
    ), '[]'::jsonb),
    'staff', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'phone', phone, 'jobTitle', job_title, 'pin', pin, 'classIds', class_ids, 'circleIds', class_ids, 'active', active))
      from public.qmh_staff where center_code = v_code and job_title <> 'parent' and id not like 'par_%'
    ), '[]'::jsonb),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'nationalId', national_id, 'grade', grade, 'className', class_name, 'classId', class_id, 'circleId', class_id, 'guardianPhone', guardian_phone, 'notes', notes, 'active', active))
      from public.qmh_students where center_code = v_code
    ), '[]'::jsonb),
    'pointLogs', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'studentId', student_id, 'classId', class_id, 'circleId', class_id, 'date', log_date, 'criteriaId', criteria_id, 'criteriaName', criteria_name, 'ruleType', rule_type, 'points', points, 'note', note, 'recordedBy', recorded_by, 'recordedByRole', recorded_by_role, 'createdAt', created_at, 'updatedAt', updated_at))
      from public.qmh_point_logs where center_code = v_code
    ), '[]'::jsonb)
  );
end;
$$;

-- ============================================================================
-- دالة 2.5: إنشاء كود ربط سريع لجهاز مشرف فرعي (من جهاز المشرف الأساسي فقط!)
-- ============================================================================
create or replace function public.qmh_create_join_code(
  p_center_code text,
  p_sync_secret text,
  p_requester_device_id text,
  p_branch_label text default 'مشرف فرعي'
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_code text := upper(trim(coalesce(p_center_code, '')));
  v_secret_hash text := encode(digest(coalesce(p_sync_secret, ''), 'sha256'), 'hex');
  v_req_id text := upper(trim(coalesce(p_requester_device_id, '')));
  v_center record;
  v_devices jsonb;
  v_primary_id text;
  v_codes jsonb;
  v_clean_codes jsonb := '[]'::jsonb;
  v_elem jsonb;
  v_ticket text;
  v_now timestamptz := now();
  v_exp timestamptz := now() + interval '48 hours';
  v_updated_meta jsonb;
begin
  select * into v_center from public.qmh_centers where center_code = v_code;
  if v_center is null or v_center.sync_secret_hash <> v_secret_hash then
    return jsonb_build_object('ok', false, 'error', 'غير مصرح بإنشاء كود ربط لهذه المدرسة');
  end if;

  v_devices := coalesce(v_center.center_meta->'authorizedDevices', '[]'::jsonb);
  v_primary_id := upper(trim(coalesce(v_center.center_meta->>'primaryDeviceId', '')));
  if v_primary_id = '' and jsonb_array_length(v_devices) > 0 then
    v_primary_id := upper(trim(coalesce(v_devices->0->>'deviceId', '')));
  end if;

  if v_primary_id <> '' and v_req_id <> '' and v_primary_id <> v_req_id then
    return jsonb_build_object('ok', false, 'error', 'فقط جهاز المشرف الأساسي يملك صلاحية إنشاء أكواد ربط للأجهزة الفرعية.');
  end if;

  if jsonb_array_length(v_devices) >= 3 then
    return jsonb_build_object('ok', false, 'error', 'تم الوصول للحد الأقصى (3 أجهزة). افصل أحد الأجهزة الفرعية أولاً لربط جهاز جديد.');
  end if;

  v_codes := coalesce(v_center.center_meta->'pendingJoinCodes', '[]'::jsonb);
  if jsonb_typeof(v_codes) = 'array' then
    for v_elem in select * from jsonb_array_elements(v_codes)
    loop
      if coalesce((v_elem->>'expiresAt')::timestamptz, v_now - interval '1 second') > v_now then
        v_clean_codes := v_clean_codes || jsonb_build_array(v_elem);
      end if;
    end loop;
  end if;

  v_ticket := upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8));
  v_clean_codes := v_clean_codes || jsonb_build_array(
    jsonb_build_object(
      'ticket', v_ticket,
      'label', coalesce(nullif(trim(p_branch_label), ''), 'مشرف فرعي'),
      'createdAt', v_now,
      'expiresAt', v_exp
    )
  );

  v_updated_meta := jsonb_set(coalesce(v_center.center_meta, '{}'::jsonb), '{pendingJoinCodes}', v_clean_codes, true);
  if v_primary_id <> '' then
    v_updated_meta := jsonb_set(v_updated_meta, '{primaryDeviceId}', to_jsonb(v_primary_id), true);
  end if;

  update public.qmh_centers set center_meta = v_updated_meta, updated_at = v_now where center_code = v_code;

  return jsonb_build_object(
    'ok', true,
    'ticket', v_ticket,
    'label', coalesce(nullif(trim(p_branch_label), ''), 'مشرف فرعي'),
    'expiresAt', v_exp,
    'primaryDeviceId', v_primary_id
  );
end;
$$;

-- ============================================================================
-- دالة 2.6: دخول مشرف فرعي (جهاز إضافي) بكود الربط السريع بدون أي إعدادات
-- ============================================================================
create or replace function public.qmh_join_with_code(
  p_center_code text,
  p_join_ticket text,
  p_device_id text,
  p_device_name text default 'جهاز مشرف فرعي'
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_code text := upper(trim(coalesce(p_center_code, '')));
  v_ticket text := upper(trim(coalesce(p_join_ticket, '')));
  v_center record;
  v_codes jsonb;
  v_remaining jsonb := '[]'::jsonb;
  v_elem jsonb;
  v_matched jsonb := null;
  v_now timestamptz := now();
  v_final_name text;
  v_meta_clean jsonb;
  v_dev_res jsonb;
  v_updated_meta jsonb;
begin
  select * into v_center from public.qmh_centers where center_code = v_code;
  if v_center is null then
    return jsonb_build_object('ok', false, 'error', 'كود الربط غير صالح أو المدرسة غير موجودة في السحابة.');
  end if;

  v_codes := coalesce(v_center.center_meta->'pendingJoinCodes', '[]'::jsonb);
  if jsonb_typeof(v_codes) = 'array' then
    for v_elem in select * from jsonb_array_elements(v_codes)
    loop
      if upper(coalesce(v_elem->>'ticket', '')) = v_ticket
         and coalesce((v_elem->>'expiresAt')::timestamptz, v_now - interval '1 second') > v_now
         and v_matched is null then
        v_matched := v_elem;
      elsif coalesce((v_elem->>'expiresAt')::timestamptz, v_now - interval '1 second') > v_now then
        v_remaining := v_remaining || jsonb_build_array(v_elem);
      end if;
    end loop;
  end if;

  if v_matched is null then
    return jsonb_build_object('ok', false, 'error', 'كود الربط منتهي الصلاحية أو استُخدم مسبقاً — اطلب كود ربط جديد من جهاز المشرف الأساسي.');
  end if;

  v_final_name := coalesce(nullif(trim(p_device_name), ''), nullif(trim(coalesce(v_matched->>'label', '')), ''), 'جهاز مشرف فرعي');
  v_meta_clean := jsonb_set(coalesce(v_center.center_meta, '{}'::jsonb), '{pendingJoinCodes}', v_remaining, true);

  v_dev_res := public.qmh_register_device_in_meta(v_meta_clean, p_device_id, v_final_name, true, false);
  if coalesce((v_dev_res->>'ok')::boolean, false) = false then
    return v_dev_res;
  end if;

  v_updated_meta := v_dev_res->'meta';
  update public.qmh_centers set center_meta = v_updated_meta, updated_at = v_now where center_code = v_code;

  return jsonb_build_object(
    'ok', true,
    'centerCode', v_code,
    'syncSecret', v_center.sync_secret,
    'deviceRole', 'branch',
    'serverTime', v_now,
    'centerMeta', (v_updated_meta - 'pendingJoinCodes'),
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'grade', grade, 'className', class_name, 'active', active))
      from public.qmh_classes where center_code = v_code
    ), '[]'::jsonb),
    'staff', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'phone', phone, 'jobTitle', job_title, 'pin', pin, 'classIds', class_ids, 'circleIds', class_ids, 'active', active))
      from public.qmh_staff where center_code = v_code and job_title <> 'parent' and id not like 'par_%'
    ), '[]'::jsonb),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'nationalId', national_id, 'grade', grade, 'className', class_name, 'classId', class_id, 'circleId', class_id, 'guardianPhone', guardian_phone, 'notes', notes, 'active', active))
      from public.qmh_students where center_code = v_code
    ), '[]'::jsonb),
    'pointLogs', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'studentId', student_id, 'classId', class_id, 'circleId', class_id, 'date', log_date, 'criteriaId', criteria_id, 'criteriaName', criteria_name, 'ruleType', rule_type, 'points', points, 'note', note, 'recordedBy', recorded_by, 'recordedByRole', recorded_by_role, 'createdAt', created_at, 'updatedAt', updated_at))
      from public.qmh_point_logs where center_code = v_code
    ), '[]'::jsonb)
  );
end;
$$;

-- ============================================================================
-- دالة 3: فصل وإخراج جهاز فرعي (بصلاحية المشرف الأساسي فقط!)
-- ============================================================================
drop function if exists public.qmh_remove_device(text, text, text);
create or replace function public.qmh_remove_device(
  p_center_code text,
  p_sync_secret text,
  p_target_device_id text,
  p_requester_device_id text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_code text := upper(trim(coalesce(p_center_code, '')));
  v_secret_hash text := encode(digest(coalesce(p_sync_secret, ''), 'sha256'), 'hex');
  v_target text := upper(trim(coalesce(p_target_device_id, '')));
  v_req text := upper(trim(coalesce(p_requester_device_id, '')));
  v_center record;
  v_devices jsonb;
  v_primary_id text;
  v_filtered jsonb;
  v_updated_meta jsonb;
begin
  select * into v_center from public.qmh_centers where center_code = v_code;
  if v_center is null or v_center.sync_secret_hash <> v_secret_hash then
    return jsonb_build_object('ok', false, 'error', 'غير مصرح بتنفيذ هذه العملية');
  end if;

  v_devices := coalesce(v_center.center_meta->'authorizedDevices', '[]'::jsonb);
  v_primary_id := upper(trim(coalesce(v_center.center_meta->>'primaryDeviceId', '')));
  if v_primary_id = '' and jsonb_array_length(v_devices) > 0 then
    v_primary_id := upper(trim(coalesce(v_devices->0->>'deviceId', '')));
  end if;

  if v_primary_id <> '' and v_req <> '' and v_req <> v_primary_id then
    return jsonb_build_object('ok', false, 'error', 'فقط جهاز المشرف الأساسي يملك صلاحية فصل وإخراج الأجهزة الفرعية.');
  end if;

  if v_target = v_primary_id then
    return jsonb_build_object('ok', false, 'error', 'لا يمكن حذف أو فصل جهاز المشرف الأساسي.');
  end if;

  select coalesce(jsonb_agg(x), '[]'::jsonb) into v_filtered
  from jsonb_array_elements(v_devices) as x
  where upper(coalesce(x->>'deviceId', '')) <> v_target;

  v_updated_meta := jsonb_set(coalesce(v_center.center_meta, '{}'::jsonb), '{authorizedDevices}', v_filtered, true);
  update public.qmh_centers set center_meta = v_updated_meta, updated_at = now() where center_code = v_code;

  return jsonb_build_object('ok', true, 'authorizedDevices', v_filtered, 'primaryDeviceId', v_primary_id);
end;
$$;

-- فهارس عالية الأداء للمزامنة التراكمية الخفيفة (Delta Sync) وتجميع النقاط لمدارس الـ 1000+ طالب
create index if not exists idx_qmh_points_center_updated on public.qmh_point_logs(center_code, updated_at);
create index if not exists idx_qmh_points_center_date on public.qmh_point_logs(center_code, log_date);
create index if not exists idx_qmh_points_center_rev_note on public.qmh_point_logs(center_code, note) where note like 'REV:%';

-- ============================================================================
-- دالة 1.5: المزامنة التراكمية الخفيفة للمشرف العام وشاشة التميز (Delta Pull)
-- تجلب الحركات الجديدة/المعدلة فقط منذ آخر مزامنة (~300 بايت بدلاً من عدة ميجابايت!)
-- ============================================================================
create or replace function public.qmh_supervisor_delta_pull(
  p_center_code text,
  p_sync_secret text,
  p_device_id text,
  p_device_name text default 'جهاز كمبيوتر',
  p_since timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_code text := upper(trim(coalesce(p_center_code, '')));
  v_secret text := coalesce(p_sync_secret, '');
  v_secret_hash text := encode(digest(v_secret, 'sha256'), 'hex');
  v_center record;
  v_dev_res jsonb;
  v_now timestamptz := now();
  v_cutoff timestamptz;
  v_needs_full boolean := false;
  v_points_out jsonb;
begin
  if v_code = '' or length(v_secret) < 8 then
    return jsonb_build_object('ok', false, 'error', 'رمز المدرسة أو مفتاح الأمان غير صالح');
  end if;

  select * into v_center from public.qmh_centers where center_code = v_code;
  if v_center is null or v_center.sync_secret_hash <> v_secret_hash then
    return jsonb_build_object('ok', false, 'error', 'مفتاح أمان المدرسة غير مطابق — الوصول مرفوض');
  end if;

  -- التحقق الفوري من أن الجهاز لا يزال مصرحاً له (لضمان التنفيذ الفوري لقرار تسجيل الخروج من المشرف الأساسي)
  v_dev_res := public.qmh_register_device_in_meta(v_center.center_meta, p_device_id, p_device_name, false, false);
  if coalesce((v_dev_res->>'ok')::boolean, false) = false then
    return v_dev_res;
  end if;

  if p_since is null then
    v_needs_full := true;
    v_points_out := '[]'::jsonb;
  else
    v_cutoff := p_since - interval '5 seconds';
    -- إذا تغيرت البيانات الأساسية (طلاب/معلمون/فصول/إعدادات/مسح شامل) على جهاز آخر، يُطلب سحب كامل لمرة واحدة
    if v_center.updated_at > p_since then
      v_needs_full := true;
    end if;

    select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'studentId', student_id, 'classId', class_id, 'circleId', class_id, 'date', log_date,
      'criteriaId', criteria_id, 'criteriaName', criteria_name, 'ruleType', rule_type,
      'points', points, 'note', note, 'recordedBy', recorded_by, 'recordedByRole', recorded_by_role,
      'createdAt', created_at, 'updatedAt', updated_at
    )), '[]'::jsonb) into v_points_out
    from public.qmh_point_logs
    where center_code = v_code and updated_at > v_cutoff;
  end if;

  return jsonb_build_object(
    'ok', true,
    'delta', true,
    'needsFullMasterSync', v_needs_full,
    'serverTime', v_now,
    'masterUpdatedAt', v_center.updated_at,
    'clearedAt', coalesce(v_center.center_meta->'clearedAt', '{}'::jsonb),
    'authorizedDevices', coalesce(v_center.center_meta->'authorizedDevices', '[]'::jsonb),
    'primaryDeviceId', coalesce(v_center.center_meta->>'primaryDeviceId', ''),
    'license', v_center.center_meta->'license',
    'pointLogs', v_points_out
  );
end;
$$;

-- ============================================================================
-- دالة 4: دخول المعلم / الموظف / ولي الأمر / المشرف من تطبيق الجوال (وضع خفيف موفّر للباقة)
-- - للمعلم/الموظف: يُرجع المجموع الكلي الجاهز لكل طالب + حركات اليوم الحالي فقط (توفير >95% من 5GB!)
-- - لولي الأمر: المجموع الكلي لأبنائه فقط مع إمكانية عدم إعادة إرسال الشعار في التحديثات الدورية
-- ============================================================================
drop function if exists public.qmh_mobile_login(text, text);
create or replace function public.qmh_mobile_login(
  p_center_code text,
  p_pin text,
  p_include_logo boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_center_code, '')));
  v_pin text := trim(coalesce(p_pin, ''));
  v_center record;
  v_staff record;
  v_role text;
  v_job_title text := 'teacher';
  v_user_name text;
  v_allowed_classes text[];
  v_parent_key text := '';
  v_allowed_students text[];
  v_all_criteria jsonb;
  v_filtered_criteria jsonb;
  v_riyadh_today text := to_char(now() at time zone 'Asia/Riyadh', 'YYYY-MM-DD');
  v_meta_out jsonb;
begin
  select * into v_center from public.qmh_centers where center_code = v_code;
  if v_center is null then
    return jsonb_build_object('ok', false, 'error', 'رمز المدرسة غير موجود في السحابة');
  end if;

  v_all_criteria := coalesce(v_center.center_meta->'pointCriteria', '[]'::jsonb);

  -- 1) فحص دخول المشرف العام
  if v_pin = coalesce(v_center.center_meta->>'pin', '') then
    v_role := 'admin';
    v_job_title := 'principal';
    v_user_name := coalesce(v_center.center_meta->>'generalSupervisor', 'المشرف العام');
    select array_agg(id) into v_allowed_classes from public.qmh_classes where center_code = v_code;
    v_filtered_criteria := v_all_criteria;
  else
    -- 2) فحص دخول منسوبي المدرسة أو ولي الأمر
    select * into v_staff from public.qmh_staff where center_code = v_code and pin = v_pin limit 1;
    if v_staff is null then
      return jsonb_build_object('ok', false, 'error', 'الرقم السري غير صحيح');
    end if;

    -- بوابة ولي الأمر: اطلاع فقط + المجموع الكلي لنقاط كل ابن مرتبط بنفس رقم الجوال
    if v_staff.job_title = 'parent' or v_staff.id like 'par_%' or v_staff.name like 'PARENT_PORTAL|%' then
      v_parent_key := case
        when v_staff.name like 'PARENT_PORTAL|%' then split_part(v_staff.name, '|', 2)
        else substring(v_staff.id from 5)
      end;

      select array_agg(s.id) into v_allowed_students
      from public.qmh_students s
      where s.center_code = v_code
        and right(regexp_replace(translate(coalesce(s.guardian_phone, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[^0-9]', '', 'g'), 9) = v_parent_key;
      v_allowed_students := coalesce(v_allowed_students, array[]::text[]);

      v_meta_out := jsonb_build_object(
        'name', coalesce(v_center.center_meta->>'name', 'الصعود للقمة'),
        'organization', coalesce(v_center.center_meta->>'organization', ''),
        'gender', coalesce(v_center.center_meta->>'gender', 'boys'),
        'hijriOffset', coalesce((v_center.center_meta->>'hijriOffset')::int, 0)
      );
      if p_include_logo then
        v_meta_out := v_meta_out || jsonb_build_object('logo', coalesce(v_center.center_meta->>'logo', ''));
      end if;

      return jsonb_build_object(
        'ok', true,
        'role', 'parent',
        'parentPhoneKey', v_parent_key,
        'userName', 'ولي الأمر',
        'serverTime', now(),
        'centerMeta', v_meta_out,
        'students', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', s.id,
            'name', s.name,
            'grade', s.grade,
            'className', s.class_name,
            'classId', s.class_id,
            'totalPoints', coalesce((
              select sum(pl.points)
              from public.qmh_point_logs pl
              where pl.center_code = v_code
                and pl.student_id = s.id
                and coalesce(pl.note, '') not like 'REV:%'
                and not exists (
                  select 1 from public.qmh_point_logs rv
                  where rv.center_code = v_code and rv.note = 'REV:' || pl.id
                )
            ), 0)
          ))
          from public.qmh_students s
          where s.center_code = v_code and s.id = any(v_allowed_students)
        ), '[]'::jsonb)
      );
    end if;

    -- منسوب المدرسة (معلم، وكيل، موجه، رائد نشاط، مدير)
    v_role := 'staff';
    v_job_title := coalesce(v_staff.job_title, 'teacher');
    v_user_name := v_staff.name;
    select array_agg(val) into v_allowed_classes from jsonb_array_elements_text(coalesce(v_staff.class_ids, '[]'::jsonb)) as val;

    -- تصفية قواعد التميز حسب الصفة الوظيفية
    if v_job_title = 'teacher' then
      select coalesce(jsonb_agg(c), '[]'::jsonb) into v_filtered_criteria
      from jsonb_array_elements(v_all_criteria) as c
      where coalesce(c->>'visibility', 'all') = 'all';
    else
      -- وكيل / موجه / رائد نشاط / مدير: تظهر لهم قواعد الجميع وقواعد الإدارة والتوجيه
      v_filtered_criteria := v_all_criteria;
    end if;
  end if;

  v_allowed_classes := coalesce(v_allowed_classes, array[]::text[]);

  -- بناء ترويسة خفيفة جداً بدون حسابات أولياء الأمور أو الأكواد أو الشعار المكرر
  v_meta_out := (v_center.center_meta - 'pin' - 'authorizedDevices' - 'license' - 'pendingJoinCodes' - 'guardianAccounts' - 'parentsMeta')
                || jsonb_build_object('pointCriteria', v_filtered_criteria);
  if not p_include_logo then
    v_meta_out := v_meta_out - 'logo';
  end if;

  return jsonb_build_object(
    'ok', true,
    'role', v_role,
    'jobTitle', v_job_title,
    'userName', v_user_name,
    'serverTime', now(),
    'totalsMode', 'server_ready',
    'centerMeta', v_meta_out,
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'grade', grade, 'className', class_name))
      from public.qmh_classes
      where center_code = v_code and id = any(v_allowed_classes)
    ), '[]'::jsonb),
    'students', coalesce((
      with active_totals as (
        select pl.student_id, coalesce(sum(pl.points), 0)::int as total_pts
        from public.qmh_point_logs pl
        where pl.center_code = v_code
          and coalesce(pl.note, '') not like 'REV:%'
          and not exists (
            select 1 from public.qmh_point_logs rv
            where rv.center_code = v_code and rv.note = 'REV:' || pl.id
          )
        group by pl.student_id
      )
      select jsonb_agg(jsonb_build_object(
        'id', s.id,
        'name', s.name,
        'grade', s.grade,
        'className', s.class_name,
        'classId', s.class_id,
        'totalPoints', coalesce(at.total_pts, 0)
      ))
      from public.qmh_students s
      left join active_totals at on at.student_id = s.id
      where s.center_code = v_code and s.class_id = any(v_allowed_classes)
    ), '[]'::jsonb),
    -- للمعلم والموظف: حركات اليوم الحالي فقط (أما المشرف فآخر 7 أيام) لأن المجموع الكلي محسوب وجاهز لكل طالب!
    'pointLogs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'studentId', student_id, 'classId', class_id, 'date', log_date,
        'criteriaId', criteria_id, 'criteriaName', criteria_name, 'ruleType', rule_type,
        'points', points, 'note', note, 'recordedBy', recorded_by, 'recordedByRole', recorded_by_role,
        'createdAt', created_at, 'updatedAt', updated_at
      ))
      from public.qmh_point_logs
      where center_code = v_code
        and (
          (v_role <> 'admin' and log_date = v_riyadh_today)
          or (v_role = 'admin' and log_date >= to_char((now() at time zone 'Asia/Riyadh') - interval '7 days', 'YYYY-MM-DD'))
        )
        and (
          class_id = any(v_allowed_classes)
          or student_id in (select id from public.qmh_students where center_code = v_code and class_id = any(v_allowed_classes))
        )
    ), '[]'::jsonb)
  );
end;
$$;

-- ============================================================================
-- دالة 5: مزامنة الجوال (رفع تقييمات الموظف/المعلم + سحب التحديثات الخفيفة بدون الشعار)
-- ============================================================================
drop function if exists public.qmh_mobile_sync(text, text, jsonb);
create or replace function public.qmh_mobile_sync(
  p_center_code text,
  p_pin text,
  p_point_logs jsonb,
  p_include_logo boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_login jsonb;
  v_code text := upper(trim(coalesce(p_center_code, '')));
  v_allowed_classes text[];
  v_now timestamptz := now();
  v_riyadh_dow int := extract(dow from (now() at time zone 'Asia/Riyadh'))::int;
  v_role text;
begin
  v_login := public.qmh_mobile_login(p_center_code, p_pin, false);
  if coalesce((v_login->>'ok')::boolean, false) = false then
    return v_login;
  end if;

  v_role := coalesce(v_login->>'role', '');

  -- ولي الأمر للاطلاع فقط — لا يُسمح بأي كتابة
  if v_role = 'parent' then
    return v_login;
  end if;

  -- قيد أيام العمل الرسمية (الأحد إلى الخميس) للمعلمين ومنسوبي المدرسة — يُمنع الإدخال يوم الجمعة (5) والسبت (6)
  if v_role <> 'admin' and v_riyadh_dow in (5, 6) then
    return jsonb_build_object(
      'ok', false,
      'error', 'إدخال وتعديل النقاط متاح للمعلمين ومنسوبي المدرسة أيام العمل الرسمية (الأحد إلى الخميس) فقط — اليوم إجازة نهاية الأسبوع (الجمعة / السبت).'
    );
  end if;

  select array_agg(c->>'id') into v_allowed_classes
  from jsonb_array_elements(coalesce(v_login->'classes', '[]'::jsonb)) as c;
  v_allowed_classes := coalesce(v_allowed_classes, array[]::text[]);

  -- إدراج/تحديث نقاط التميز للطلاب ضمن الصفوف والفصول المسندة للموظف فقط (وفي أيام العمل فقط لغير المشرف العام)
  insert into public.qmh_point_logs (center_code, id, student_id, class_id, log_date, criteria_id, criteria_name, rule_type, points, note, recorded_by, recorded_by_role, created_at, updated_at)
  select v_code, x->>'id', x->>'studentId', s.class_id, coalesce(x->>'date',''),
         coalesce(x->>'criteriaId',''), coalesce(x->>'criteriaName',''),
         coalesce(x->>'ruleType', case when coalesce((x->>'points')::int, 0) < 0 then 'negative' else 'positive' end),
         coalesce((x->>'points')::int, 0),
         coalesce(x->>'note',''), coalesce(x->>'recordedBy',''), coalesce(x->>'recordedByRole', coalesce(v_login->>'jobTitle', 'teacher')),
         coalesce((x->>'createdAt')::timestamptz, v_now),
         coalesce((x->>'updatedAt')::timestamptz, (x->>'createdAt')::timestamptz, v_now)
  from jsonb_array_elements(coalesce(p_point_logs, '[]'::jsonb)) as x
  join public.qmh_students s on s.center_code = v_code and s.id = (x->>'studentId')
  where s.class_id = any(v_allowed_classes)
    and coalesce(x->>'id','') <> ''
    and (
      v_role = 'admin'
      or coalesce(x->>'date', '') !~ '^\d{4}-\d{2}-\d{2}$'
      or extract(dow from (x->>'date')::date)::int not in (5, 6)
    )
  on conflict (center_code, id) do update set
    criteria_id = excluded.criteria_id,
    criteria_name = excluded.criteria_name,
    rule_type = excluded.rule_type,
    points = excluded.points,
    note = excluded.note,
    updated_at = excluded.updated_at
  where excluded.updated_at >= public.qmh_point_logs.updated_at;

  return public.qmh_mobile_login(p_center_code, p_pin, p_include_logo);
end;
$$;

-- ============================================================================
-- دالة 6: فحص بصمة التغيّر الخفيفة (~110 بايت فقط لتوفير أكثر من 95% من باقة 5GB)
-- ============================================================================
create or replace function public.qmh_cloud_fingerprint(
  p_center_code text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_center_code, '')));
  v_center_upd timestamptz;
  v_logs_cnt int := 0;
  v_logs_upd timestamptz;
  v_std_cnt int := 0;
begin
  select updated_at into v_center_upd from public.qmh_centers where center_code = v_code;
  if v_center_upd is null then
    return jsonb_build_object('ok', false);
  end if;

  select count(*), max(updated_at) into v_logs_cnt, v_logs_upd
  from public.qmh_point_logs where center_code = v_code;

  select count(*) into v_std_cnt
  from public.qmh_students where center_code = v_code;

  return jsonb_build_object(
    'ok', true,
    'fp', coalesce(v_center_upd::text, '') || '|' || v_std_cnt::text || '|' || v_logs_cnt::text || '|' || coalesce(v_logs_upd::text, ''),
    'serverTime', now()
  );
end;
$$;

-- ============================================================================
-- دالة 7: نبضة تنشيط خفيفة للحفاظ على السحابة من التوقف المؤقت (7 أيام خمول)
-- ============================================================================
create or replace function public.qmh_cloud_keepalive(
  p_center_code text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_center_code, '')));
  v_exists boolean;
begin
  select exists(select 1 from public.qmh_centers where center_code = v_code) into v_exists;
  return jsonb_build_object('ok', true, 'alive', true, 'found', v_exists, 'serverTime', now());
end;
$$;

-- منح صلاحية استدعاء الدوال الآمنة فقط لدور anon
grant execute on function public.qmh_supervisor_sync(text, text, text, text, jsonb, jsonb, jsonb, jsonb, jsonb, boolean) to anon, authenticated;
grant execute on function public.qmh_supervisor_delta_pull(text, text, text, text, timestamptz) to anon, authenticated;
grant execute on function public.qmh_admin_device_login(text, text, text, text) to anon, authenticated;
grant execute on function public.qmh_create_join_code(text, text, text, text) to anon, authenticated;
grant execute on function public.qmh_join_with_code(text, text, text, text) to anon, authenticated;
grant execute on function public.qmh_remove_device(text, text, text, text) to anon, authenticated;
grant execute on function public.qmh_mobile_login(text, text, boolean) to anon, authenticated;
grant execute on function public.qmh_mobile_sync(text, text, jsonb, boolean) to anon, authenticated;
grant execute on function public.qmh_cloud_fingerprint(text) to anon, authenticated;
grant execute on function public.qmh_cloud_keepalive(text) to anon, authenticated;
