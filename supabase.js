/* =====================================================================
   supabase.js  —  CLOUD DATABASE CONFIGURATION (ShifaCare Community Clinic)
   ---------------------------------------------------------------------
   WHAT THIS FILE DOES
   • The app works 100% OFFLINE using the browser's localStorage (see
     script.js → "DATA LAYER"). This file is the OPTIONAL bridge to a real
     cloud database: Supabase (a free, hosted PostgreSQL database).
   • When you paste your Supabase URL + anon key below, every record the
     app saves locally is ALSO sent ("synced") to the cloud over HTTPS.

   NETWORKING CONCEPTS (for the project evaluation)
   • Client–Server model: the browser (client) sends HTTPS requests to the
     Supabase server, which stores data in PostgreSQL tables.
   • HTTPS = HTTP + TLS encryption, so patient data travelling over the
     internet cannot be read by anyone in between (confidentiality).
   • REST API: Supabase automatically exposes every table as a URL, e.g.
     POST https://<project>.supabase.co/rest/v1/patients
   • Offline-first: if there is no internet, the app keeps working on
     localStorage and simply skips the cloud sync.

   INFORMATION SECURITY CONCEPTS
   • The "anon" key is PUBLIC by design — real protection comes from
     ROW LEVEL SECURITY (RLS) policies defined in the SQL below.
   • NEVER put the "service_role" key in front-end code: it bypasses RLS.

   HOW TO CONNECT (step by step)
   1. Create a free project at https://supabase.com
   2. Open "SQL Editor" → paste everything inside SUPABASE_SQL (below) → Run.
   3. Project Settings → API → copy "Project URL" and "anon public" key.
   4. Paste them into SUPABASE_CONFIG below and set enabled: true.
   5. Push the folder to GitHub, then import the repo on https://vercel.com
      (Framework preset: "Other" — it is a static site, no build step).
   ===================================================================== */

const SUPABASE_CONFIG = {
  enabled: false,                                   // ← set to true after filling the two values
  url: "https://YOUR-PROJECT-ID.supabase.co",       // ← Project URL
  anonKey: "YOUR-ANON-PUBLIC-KEY"                   // ← anon public key (safe to expose; RLS protects data)
};

/* ---------------------------------------------------------------------
   EXACT SQL TABLE CREATION COMMANDS
   Copy the text between the back-ticks into Supabase → SQL Editor → Run.
   Data organization: each table = one "entity"; tables are linked with
   FOREIGN KEYS (e.g. appointments.patient_id → patients.id). This is
   called a RELATIONAL database design and avoids duplicate data.
   --------------------------------------------------------------------- */
const SUPABASE_SQL = `
-- ============ 1. DOCTORS ============
create table if not exists doctors (
  id              text primary key,              -- e.g. 'DR-01'
  name            text not null,
  specialty       text not null,                 -- General Physician, Cardiologist ...
  qualifications  text not null,                 -- 'MBBS (KEMU), FCPS (Cardiology), MRCP (UK)'
  intl_tag        text,                          -- e.g. 'UK Trained • MRCP' (empty = trained in Pakistan only)
  intl_note       text,                          -- e.g. 'Ex-Registrar in Cardiology, NHS London'
  experience      int  not null check (experience >= 0),
  rating          numeric(2,1) default 0 check (rating between 0 and 5),
  reviews         int  default 0,
  fee             int  not null,                 -- consultation fee in PKR
  status          text default 'Available' check (status in ('Available','Busy','On Leave')),
  email           text unique,
  timings         text,
  bio             text,
  pmdc            text,                          -- Pakistan Medical & Dental Council reg. no.
  created_at      timestamptz default now()
);

-- ============ 2. PATIENTS ============
create table if not exists patients (
  id              text primary key,              -- auto-generated e.g. 'SC-P-1001'
  name            text not null,
  cnic            text unique,                   -- 13-digit national ID  (sensitive PII)
  phone           text not null,
  email           text,
  age             int check (age between 0 and 130),
  gender          text,
  blood_group     text check (blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  allergies       text default 'None',
  address         text,
  registered_on   date default current_date,
  chronic_conditions text,                       -- e.g. 'Type 2 diabetes, Hypertension'
  family_history  text,
  height_cm       int                            -- used to calculate BMI
);

-- ============ 3. APPOINTMENTS ============
create table if not exists appointments (
  id              text primary key,              -- 'APT-0001'
  patient_id      text references patients(id) on delete cascade,
  doctor_id       text references doctors(id)  on delete set null,
  date            date not null,
  time            text not null,                 -- '10:30'
  reason          text,
  status          text default 'Scheduled'
                  check (status in ('Scheduled','Waiting','In Consultation','Completed','Cancelled')),
  rated           boolean default false,
  follow_up       boolean default false,         -- returning to same doctor within 7 days (50% fee)
  priority        text default 'Routine' check (priority in ('Routine','Urgent')),
  vitals          jsonb,                         -- {bpSys,bpDia,temp,spo2,pulse}
  created_at      timestamptz default now(),
  unique (doctor_id, date, time)                 -- prevents double-booking a slot
);

-- ============ 4. PRESCRIPTIONS ============
create table if not exists prescriptions (
  id              text primary key,              -- 'RX-0001'
  appointment_id  text references appointments(id) on delete cascade,
  patient_id      text references patients(id) on delete cascade,
  doctor_id       text references doctors(id),
  date            date default current_date,
  diagnosis       text not null,
  notes           text,
  items           jsonb default '[]'::jsonb,     -- [{medicineId,name,dosage,days,qty}]
  labs            jsonb default '[]'::jsonb      -- [{test,price}]
);

-- ============ 5. INVENTORY (medicines) ============
create table if not exists inventory (
  id              text primary key,              -- 'MED-01'
  name            text not null,
  category        text,
  stock           int not null default 0 check (stock >= 0),
  unit            text default 'tablet',
  price           int not null,                  -- price per unit in PKR
  reorder_level   int default 20,                -- below this → "Low Stock" warning
  expiry          date
);

-- ============ 6. BILLS ============
create table if not exists bills (
  id              text primary key,              -- 'INV-0001'
  patient_id      text references patients(id) on delete cascade,
  appointment_id  text references appointments(id),
  date            date default current_date,
  items           jsonb default '[]'::jsonb,     -- [{desc,qty,price,type}] type: consultation|lab|medicine|bed|service|discount
  total           int not null,
  status          text default 'Paid' check (status in ('Paid','Unpaid')),
  method          text default 'Cash'
);

-- ============ 7. AUDIT LOGS (security) ============
create table if not exists audit_logs (
  id              bigserial primary key,
  time            timestamptz default now(),
  user_email      text,
  role            text,
  action          text not null,                 -- LOGIN, VIEW_EHR, UPDATE_INVENTORY ...
  details         text,
  level           text default 'info' check (level in ('info','warn','danger'))
);

-- ============ 8. BEDS (wards) ============
create table if not exists beds (
  id              text primary key,              -- 'G-01', 'P-02', 'ICU-01'
  ward            text not null check (ward in ('General','Private','ICU')),
  status          text default 'Available'
                  check (status in ('Available','Occupied','Needs Sanitization'))
);

-- ============ 9. ADMISSIONS (IPD) ============
create table if not exists admissions (
  id              text primary key,              -- 'ADM-0001'
  patient_id      text references patients(id) on delete cascade,
  bed_id          text references beds(id),
  ward            text,
  doctor_id       text references doctors(id),
  reason          text,
  admitted_on     date default current_date,
  discharged_on   date,
  status          text default 'Admitted' check (status in ('Admitted','Discharged')),
  bill_id         text references bills(id)
);
-- One active admission per bed (a bed cannot be double-assigned)
create unique index if not exists one_patient_per_bed on admissions (bed_id) where status = 'Admitted';

-- ============ 10. REORDER LIST (pharmacy) ============
create table if not exists reorder_list (
  id                  text primary key,          -- 'PO-0001'
  medicine_id         text references inventory(id),
  name                text,
  stock_when_flagged  int,
  suggested_qty       int,
  added_on            date default current_date,
  ordered_on          date,
  received_on         date,
  status              text default 'Pending' check (status in ('Pending','Ordered','Received'))
);

-- ============ 11. RULE LOGS (smart business rules) ============
create table if not exists rule_logs (
  id              text primary key,              -- 'RULE-0001'
  time            timestamptz default now(),
  category        text,                          -- Appointments, Billing, Beds, Clinical Safety, Data Quality, Pharmacy
  rule            text,
  detail          text,
  outcome         text check (outcome in ('blocked','flagged','applied','override')),
  "user"          text
);

-- ============ 12. CLINICAL MODULES ============
-- Each clinical record links back to a patient (and usually a doctor).
create table if not exists vitals_log (
  id text primary key,                           -- 'VIT-0001'
  patient_id text references patients(id),
  time timestamptz default now(),
  bp_sys int, bp_dia int, pulse int, temp numeric(4,1), spo2 int,
  weight numeric(5,1), height int, bmi numeric(4,1),
  source text, recorded_by text
);
create table if not exists lab_orders (
  id text primary key,                           -- 'LAB-0001'
  patient_id text references patients(id), doctor_id text references doctors(id), appointment_id text,
  panel text check (panel in ('CBC','LIPID','HBA1C','LFT','FBS')),
  priority text default 'Routine', ordered_on date default current_date,
  status text default 'Ordered' check (status in ('Ordered','Sample Collected','Completed')),
  results jsonb,                                 -- { "hb": 13.2, "wbc": 7.1, ... }
  comments text, completed_on date, price int, bill_id text
);
create table if not exists radiology (
  id text primary key,                           -- 'RAD-0001'
  patient_id text references patients(id), doctor_id text references doctors(id), appointment_id text,
  modality text check (modality in ('X-Ray','Ultrasound','CT Scan','MRI')), part text, indication text,
  ordered_on date default current_date, scheduled_for text,
  status text default 'Ordered' check (status in ('Ordered','Scheduled','Reported')),
  findings text, impression text, radiologist text, reported_on date, price int, bill_id text
);
create table if not exists surgeries (
  id text primary key,                           -- 'SUR-0001'
  patient_id text references patients(id), surgeon_id text references doctors(id),
  procedure text, type text, theatre text, date date, time text, anaesthesia text,
  status text check (status in ('Scheduled','Pre-op','In Theatre','Recovery','Completed','Cancelled')),
  checklist jsonb,                               -- { "consent": true, "fasting": false, ... }
  pre_op_notes text, recovery_notes text
);
create table if not exists vaccinations (
  id text primary key,                           -- 'VAC-0001'
  patient_id text references patients(id), vaccine text, dose_no int, date date,
  batch text, site text, given_by text, next_due date, price int, bill_id text
);
create table if not exists referrals (
  id text primary key,                           -- 'REF-0001'
  patient_id text references patients(id), from_doctor_id text references doctors(id),
  to_doctor_id text, to_hospital text, department text,
  urgency text check (urgency in ('Routine','Urgent','Emergency')),
  reason text, summary text, date date,
  status text check (status in ('Sent','Appointment booked','Completed')), appointment_id text
);
create table if not exists certificates (
  id text primary key,                           -- 'CERT-0001'
  patient_id text references patients(id), doctor_id text references doctors(id), issued_on date,
  type text check (type in ('Sick Leave','Physical Fitness')),
  diagnosis text, "from" date, "to" date, days int, purpose text, verdict text, remarks text
);
create table if not exists diet_plans (
  id text primary key,                           -- 'DIET-0001'
  patient_id text references patients(id), doctor_id text references doctors(id),
  template text, kcal int, start_date date, review_date date, notes text,
  status text check (status in ('Active','Superseded'))
);

-- ============ 13. EMERGENCY & AMBULANCES ============
create table if not exists emergencies (
  id text primary key,                           -- 'ER-0001'
  patient_id text references patients(id),       -- null for unregistered patients
  name text not null, age int, gender text, complaint text,
  arrival text check (arrival in ('Walk-in','Ambulance')),
  triage text check (triage in ('Red','Yellow','Green')),
  vitals jsonb, doctor_id text references doctors(id),
  arrived_at timestamptz default now(), started_at timestamptz, closed_at timestamptz,
  status text check (status in ('Waiting','In Treatment','Admitted','Referred','Discharged'))
);
create table if not exists ambulances (
  id text primary key,                           -- 'AMB-01'
  reg text, crew text, base text,
  status text check (status in ('Available','Dispatched','Returning')),
  dispatch_id text
);
create table if not exists dispatches (
  id text primary key,                           -- 'CALL-0001'
  ambulance_id text references ambulances(id), time timestamptz default now(),
  caller text, phone text, address text, reason text, triage text,
  status text, returning_at timestamptz, arrived_at timestamptz, with_patient boolean
);

-- ============ ROW LEVEL SECURITY (RLS) ============
-- RLS = the database itself checks WHO is asking before returning a row.
-- Turn it on for every table:
alter table doctors       enable row level security;
alter table patients      enable row level security;
alter table appointments  enable row level security;
alter table prescriptions enable row level security;
alter table inventory     enable row level security;
alter table bills         enable row level security;
alter table audit_logs    enable row level security;
alter table beds          enable row level security;
alter table admissions    enable row level security;
alter table reorder_list  enable row level security;
alter table rule_logs     enable row level security;
alter table vitals_log    enable row level security;
alter table lab_orders    enable row level security;
alter table radiology     enable row level security;
alter table surgeries     enable row level security;
alter table vaccinations  enable row level security;
alter table referrals     enable row level security;
alter table certificates  enable row level security;
alter table diet_plans    enable row level security;
alter table emergencies   enable row level security;
alter table ambulances    enable row level security;
alter table dispatches    enable row level security;

-- Public visitors may READ the doctors directory (landing page).
create policy "public can read doctors" on doctors for select using (true);

-- DEMO policies: allow the anon key to read/insert/update so the
-- class demo works. For a REAL clinic, replace these with policies
-- based on auth.uid() and a staff "role" column (Supabase Auth).
create policy "demo all patients"      on patients      for all using (true) with check (true);
create policy "demo all appointments"  on appointments  for all using (true) with check (true);
create policy "demo all prescriptions" on prescriptions for all using (true) with check (true);
create policy "demo all inventory"     on inventory     for all using (true) with check (true);
create policy "demo all bills"         on bills         for all using (true) with check (true);
create policy "demo write doctors"     on doctors       for all using (true) with check (true);
create policy "demo all beds"          on beds          for all using (true) with check (true);
create policy "demo all admissions"    on admissions    for all using (true) with check (true);
create policy "demo all reorder"       on reorder_list  for all using (true) with check (true);
create policy "demo all rule logs"     on rule_logs     for all using (true) with check (true);
create policy "demo all vitals"        on vitals_log    for all using (true) with check (true);
create policy "demo all lab orders"    on lab_orders    for all using (true) with check (true);
create policy "demo all radiology"     on radiology     for all using (true) with check (true);
create policy "demo all surgeries"     on surgeries     for all using (true) with check (true);
create policy "demo all vaccinations"  on vaccinations  for all using (true) with check (true);
create policy "demo all referrals"     on referrals     for all using (true) with check (true);
create policy "demo all certificates"  on certificates  for all using (true) with check (true);
create policy "demo all diet plans"    on diet_plans    for all using (true) with check (true);
create policy "demo all emergencies"   on emergencies   for all using (true) with check (true);
create policy "demo all ambulances"    on ambulances    for all using (true) with check (true);
create policy "demo all dispatches"    on dispatches    for all using (true) with check (true);
-- Audit logs are APPEND-ONLY: anyone can insert, nobody can edit/delete.
create policy "append audit"           on audit_logs    for insert with check (true);
create policy "read audit"             on audit_logs    for select using (true);
`;

/* ---------------------------------------------------------------------
   CLIENT + SYNC HELPERS
   script.js calls cloudSync(table, record) after every local save.
   --------------------------------------------------------------------- */
let supabaseClient = null;

// Map the app's local collection names → cloud table names
const CLOUD_TABLES = {
  doctors: "doctors", patients: "patients", appointments: "appointments",
  prescriptions: "prescriptions", inventory: "inventory", bills: "bills",
  auditLogs: "audit_logs", beds: "beds", admissions: "admissions",
  reorderList: "reorder_list", ruleLogs: "rule_logs",
  vitalsLog: "vitals_log", labOrders: "lab_orders", radiology: "radiology", surgeries: "surgeries",
  vaccinations: "vaccinations", referrals: "referrals", certificates: "certificates", dietPlans: "diet_plans",
  emergencies: "emergencies", ambulances: "ambulances", dispatches: "dispatches"
};
// Live sync status, shown on the Admin "System Architecture & Security" panel
const cloudStatus = { connected: false, lastSync: null, synced: 0, failed: 0, lastError: "" };

/** Creates the Supabase client only if config is filled AND the library loaded. */
function initSupabase() {
  if (!SUPABASE_CONFIG.enabled) {
    console.info("[Supabase] Offline mode — using localStorage only.");
    return false;
  }
  if (!window.supabase) {
    console.warn("[Supabase] Library not loaded (no internet?). Staying offline.");
    return false;
  }
  supabaseClient = window.supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey);
  cloudStatus.connected = true;
  console.info("[Supabase] Connected to cloud database.");
  return true;
}

/** Converts camelCase keys (JavaScript style) → snake_case (SQL style). */
function toSnakeCase(obj) {
  const out = {};
  for (const key in obj) {
    out[key.replace(/[A-Z]/g, c => "_" + c.toLowerCase())] = obj[key];
  }
  return out;
}

/**
 * Sends one record to the cloud (insert-or-update = "upsert").
 * Runs in the background: failure never breaks the offline app.
 */
async function cloudSync(collection, record) {
  if (!supabaseClient || !CLOUD_TABLES[collection]) return;
  try {
    let row = toSnakeCase(record);
    if (collection === "auditLogs") {               // audit log uses its own column names
      row = { time: record.time, user_email: record.user, role: record.role,
              action: record.action, details: record.details, level: record.level };
      await supabaseClient.from("audit_logs").insert(row);
    } else {
      const { error } = await supabaseClient.from(CLOUD_TABLES[collection]).upsert(row);
      if (error) throw error;
    }
    cloudStatus.synced++; cloudStatus.lastSync = new Date().toISOString();
  } catch (err) {
    cloudStatus.failed++; cloudStatus.lastError = err.message;
    console.warn("[Supabase] Sync failed, data kept locally:", err.message);
  }
}
