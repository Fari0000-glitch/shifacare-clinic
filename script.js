/* =====================================================================
   script.js — ShifaCare Community Clinic (main application logic)
   ---------------------------------------------------------------------
   HOW THIS FILE IS ORGANISED (read top → bottom)
     1.  Utilities ............ small helper functions (dates, money, safety)
     2.  Data layer ........... how data is stored (localStorage "database")
     3.  Sample data (seed) ... realistic Pakistani clinic demo data
     4.  Security ............. password hashing, RBAC, sessions, audit log
     5.  Public website ....... landing page + doctors directory
     6.  Login / logout ....... 4 roles + one-click demo login
     7.  Router ............... which dashboard tabs each role may open
     8.  Shared components .... cards, badges, modals, documents, booking
     9.  Admin dashboard
     10. Doctor dashboard
     11. Receptionist dashboard
     12. Patient portal
     13. Start-up (init)
   ===================================================================== */
"use strict";

/* =====================================================================
   1. UTILITIES
   ===================================================================== */

/** Short-cut for document.getElementById */
const $ = (id) => document.getElementById(id);
const CLINIC_EMERGENCY = "9112";     // 24/7 helpline (also written in index.html)

/**
 * SECURITY — escapes text before it is placed inside HTML.
 * Without this, a patient named  <script>alert(1)</script>  would run
 * code in the receptionist's browser (an attack called XSS:
 * Cross-Site Scripting). Every user-typed value passes through esc().
 */
function esc(value) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value ?? "").replace(/[&<>"']/g, (c) => map[c]);
}

/** Date as "YYYY-MM-DD" in local time. offset = days from today (+/-). */
function todayStr(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
/** Number of days from today to a date (negative = in the past). */
function daysUntil(dateStr) {
  return Math.round((new Date(dateStr + "T00:00:00") - new Date(todayStr() + "T00:00:00")) / 86400000);
}
function fmtDate(s) {
  return new Date(s + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
function fmtTime(t) {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
function fmtDateTime(iso) {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
/** Pakistani Rupees, e.g. 2500 → "Rs 2,500" */
function pkr(n) { n = Number(n || 0); return (n < 0 ? "-Rs " : "Rs ") + Math.abs(n).toLocaleString("en-US"); }
/** "Dr. Ayesha Siddiqui" → "AS" (used for avatar circles) */
function initials(name) {
  return String(name).replace(/^Dr\.?\s*/i, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}
/** 4.6 → five star icons (filled / half / empty) as HTML */
function starsText(rating) {
  let html = "";
  for (let i = 1; i <= 5; i++) {
    const cls = rating >= i - 0.25 ? "ph-fill ph-star" : rating >= i - 0.75 ? "ph-fill ph-star-half" : "ph ph-star";
    html += `<i class="${cls}"></i>`;
  }
  return `<span class="stars" title="${rating} out of 5">${html}</span>`;
}

/* ---------------------------------------------------------------------
   DOCTOR PORTRAITS — drawn as SVG vector illustrations in code.
   Why SVG instead of photos? It works offline, loads instantly, never
   uses a real person's face for a fictional doctor, and scales crisply.
   Each doctor has a "look" (skin tone, hair or hijab, glasses, beard).
   --------------------------------------------------------------------- */
const DOCTOR_LOOKS = {
  "DR-01": { style: "hijab", cover: "#1e3a5f", skin: "#e7b896", shade: "#cf9c78", scrub: "#0f766e", bg: "#e4edf3" },
  "DR-02": { style: "short", hair: "#1f1a17", beard: true, glasses: true, skin: "#c98f6b", shade: "#ad7654", scrub: "#1e3a5f", bg: "#e7ecf3" },
  "DR-03": { style: "long", hair: "#3b2a20", skin: "#eec3a1", shade: "#d6a582", scrub: "#0f766e", bg: "#e5f0ed" },
  "DR-04": { style: "short", hair: "#2a211c", skin: "#d9a07c", shade: "#bf8762", scrub: "#334155", bg: "#eceff4" },
  "DR-05": { style: "short", hair: "#141414", beard: true, skin: "#b97e5a", shade: "#9d6645", scrub: "#0f766e", bg: "#e3eeec" },
  "DR-06": { style: "hijab", cover: "#5b4453", glasses: true, skin: "#e3b08c", shade: "#c99471", scrub: "#1e3a5f", bg: "#efeaee" },
  "DR-07": { style: "short", hair: "#2b2420", glasses: true, skin: "#d3a07f", shade: "#b8856a", scrub: "#334155", bg: "#e8edf2" },
  "DR-08": { style: "long", hair: "#1c1714", glasses: true, skin: "#d9a98a", shade: "#c08f70", scrub: "#1e3a5f", bg: "#ebeef3" }
};
/** New doctors (added by Admin) get a look picked from their ID, so it stays the same every time. */
function lookFor(doctorId) {
  if (DOCTOR_LOOKS[doctorId]) return DOCTOR_LOOKS[doctorId];
  const presets = Object.values(DOCTOR_LOOKS);
  const n = [...doctorId].reduce((s, c) => s + c.charCodeAt(0), 0);
  return presets[n % presets.length];
}
function doctorAvatarSVG(doctorId) {
  const L = lookFor(doctorId);
  const hijab = L.style === "hijab", long = L.style === "long";
  return `<svg viewBox="0 0 100 100" aria-hidden="true">
    <rect width="100" height="100" fill="${L.bg}"/>
    ${long ? `<path d="M31 44 C29 64 31 76 38 79 L62 79 C69 76 71 64 69 44 Z" fill="${L.hair}"/>` : ""}
    <rect x="44" y="56" width="12" height="18" rx="5" fill="${L.shade}"/>
    <path d="M12 100 C14 81 30 72 50 72 C70 72 86 81 88 100 Z" fill="#ffffff" stroke="#d5dde6" stroke-width="1"/>
    <path d="M42 72.5 L50 88 L58 72.5 Z" fill="${L.scrub}"/>
    <path d="M41 73 L47 100 M59 73 L53 100" stroke="#d5dde6" stroke-width="1.2" fill="none"/>
    ${hijab ? `<path d="M29 47 C29 25 39 18 50 18 C61 18 71 25 71 47 L73 75 C64 82 36 82 27 75 Z" fill="${L.cover}"/>` : ""}
    ${hijab ? "" : `<ellipse cx="34" cy="46" rx="2.6" ry="4.2" fill="${L.shade}"/><ellipse cx="66" cy="46" rx="2.6" ry="4.2" fill="${L.shade}"/>`}
    <ellipse cx="50" cy="45" rx="${hijab ? 14 : 16}" ry="${hijab ? 17.5 : 19}" fill="${L.skin}"/>
    ${L.style === "short" ? `<path d="M34 43 C32 26 42 21 50 21 C59 21 68 26 66 43 C64 34 58 30 50 30 C42 30 36 34 34 43 Z" fill="${L.hair}"/>` : ""}
    ${long ? `<path d="M33 47 C31 26 42 20 50 20 C60 20 69 27 67 47 C65 35 58 29 49 30 C42 31 36 36 33 47 Z" fill="${L.hair}"/>` : ""}
    ${L.beard ? `<path d="M35 47 C36 62 43 66.5 50 66.5 C57 66.5 64 62 65 47 C63 56 57 58.5 50 58.5 C43 58.5 37 56 35 47 Z" fill="${L.hair}" opacity=".88"/>
      <path d="M44.5 54 Q50 51.5 55.5 54 Q50 55.6 44.5 54 Z" fill="${L.hair}"/>` : ""}
    <path d="M40.5 40.6 Q44 38.9 47.2 40.4 M52.8 40.4 Q56 38.9 59.5 40.6" stroke="${L.hair || "#3b2a20"}" stroke-width="1.5" stroke-linecap="round" fill="none"/>
    <circle cx="44" cy="45" r="1.7" fill="#1f2937"/><circle cx="56" cy="45" r="1.7" fill="#1f2937"/>
    <path d="M50 46.5 Q48.4 51 50.6 51.6" stroke="${L.shade}" stroke-width="1.3" fill="none" stroke-linecap="round"/>
    <path d="M45.8 55.6 Q50 58.2 54.2 55.6" stroke="#9a5a49" stroke-width="1.4" fill="none" stroke-linecap="round"/>
    ${L.glasses ? `<rect x="38.8" y="41.4" width="9.6" height="7.4" rx="2.6" fill="none" stroke="#334155" stroke-width="1.2"/>
      <rect x="51.6" y="41.4" width="9.6" height="7.4" rx="2.6" fill="none" stroke="#334155" stroke-width="1.2"/>
      <path d="M48.4 44.4 L51.6 44.4" stroke="#334155" stroke-width="1.2"/>` : ""}
    <path d="M40.5 74 C37 84 39.5 90.5 45.5 92 M59.5 74 C62.5 82 62.5 88 58.5 90.5" stroke="#334155" stroke-width="1.7" fill="none" stroke-linecap="round"/>
    <circle cx="46" cy="92.5" r="3" fill="#94a3b8" stroke="#334155" stroke-width="1.3"/>
    <rect x="62" y="84" width="11" height="4" rx="1" fill="${L.scrub}" opacity=".55"/>
  </svg>`;
}
/* Doctor photos: stock portraits from Unsplash (the people are models, not real ShifaCare staff).
   "fit=facearea" asks the image server to crop around the face. */
const DOCTOR_PHOTOS = {
  "DR-01": "1614608682850-e0d6ed316d47", "DR-02": "1622253692010-333f2da6031d", "DR-03": "1594824476967-48c8b964273f",
  "DR-04": "1612349317150-e413f6a5b16d", "DR-05": "1645066928295-2506defde470", "DR-06": "1559839734-2b71ea197ec2",
  "DR-07": "1637059824899-a441006a6875", "DR-08": "1659353888906-adb3e0041693"
};
function doctorPhotoHTML(id) {
  return DOCTOR_PHOTOS[id] ? `<img src="https://images.unsplash.com/photo-${DOCTOR_PHOTOS[id]}?auto=format&amp;fit=facearea&amp;facepad=3&amp;w=240&amp;h=240&amp;q=80" alt="" loading="lazy" onerror="this.remove()">` : "";
}
/** Doctor portrait in pixels. The photo sits on top of the drawn SVG, so the SVG shows when offline or for new doctors. */
function portrait(doctorOrId, size = 56, verified = false) {
  const id = typeof doctorOrId === "string" ? doctorOrId : doctorOrId.id;
  return `<span class="portrait" style="width:${size}px;height:${size}px">${doctorAvatarSVG(id)}${doctorPhotoHTML(id)}${verified
    ? `<span class="verified" title="Verified specialist"><i class="ph-fill ph-seal-check"></i></span>` : ""}</span>`;
}
/** Patients keep a neutral initials badge (no photo = more privacy). */
function patientAvatar(p, cls = "") {
  return `<span class="pt-avatar ${cls}">${initials(p.name)}</span>`;
}
/** Pops a small notification in the corner. type: "", "error", "warn" */
function toast(message, type = "") {
  const el = document.createElement("div");
  el.className = "toast " + type;
  el.textContent = message;               // textContent = safe (never runs HTML)
  $("toastArea").appendChild(el);
  setTimeout(() => el.classList.add("leaving"), 3500);
  setTimeout(() => el.remove(), 3800);
}
/** Creates a file in the browser and downloads it (used for CSV / prescriptions). */
function downloadFile(filename, content, mime = "text/plain") {
  const blob = new Blob([content], { type: mime + ";charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}
/** Makes a value safe for a CSV cell (quotes + escapes commas/quotes). */
function csvCell(v) { return '"' + String(v ?? "").replace(/"/g, '""') + '"'; }

/* =====================================================================
   2. DATA LAYER  (DATA ORGANIZATION)
   ---------------------------------------------------------------------
   All data lives in ONE JavaScript object called `db`, which has one
   ARRAY per "table" — exactly like the 7 SQL tables in supabase.js:

     db.doctors, db.patients, db.appointments, db.prescriptions,
     db.inventory, db.bills, db.auditLogs
   plus helper tables: db.users (logins), db.reviews, db.messages,
   and the in-patient (IPD) + smart-rules tables:
     db.beds, db.admissions, db.reorderList, db.ruleLogs

   Records link to each other with IDs (like foreign keys), e.g.
     appointment.patientId = "SC-P-1001"  →  the patient with that id.

   localStorage = a small database built into every browser. It only
   stores text, so we convert the object to JSON text (JSON.stringify)
   when saving and back to an object (JSON.parse) when loading.
   ===================================================================== */
const DB_KEY = "shifacare_db";
const DB_VERSION = 7;          // bump this to force fresh sample data
let db = null;

function loadDB() {
  try { db = JSON.parse(localStorage.getItem(DB_KEY)); } catch { db = null; }
}
function saveDB() {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}
/** Generates the next unique ID for a table, e.g. nextId("appointments","APT-") → "APT-0021" */
function nextId(table, prefix, start = 0) {
  db.counters[table] = (db.counters[table] || start) + 1;
  return prefix + String(db.counters[table]).padStart(4, "0");
}
/** CREATE: adds a record, saves locally, then syncs to the cloud (if connected). */
function insertRecord(table, record) {
  db[table].push(record);
  saveDB();
  cloudSync(table, record);          // defined in supabase.js
  return record;
}
/** UPDATE: changes some fields of one record. */
function updateRecord(table, id, changes) {
  const record = db[table].find((r) => r.id === id);
  if (!record) return null;
  Object.assign(record, changes);
  saveDB();
  cloudSync(table, record);
  return record;
}
/** READ: finds one record by its id. */
const findById = (table, id) => db[table].find((r) => r.id === id);
const getPatient = (id) => findById("patients", id);
const getDoctor = (id) => findById("doctors", id);

/* =====================================================================
   3. SAMPLE DATA (SEED) — loaded the first time the app opens,
      so every screen is interactive immediately (works offline).
   ===================================================================== */

// Half-hour appointment slots shared by all doctors
const TIME_SLOTS = ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30",
                    "14:00", "14:30", "15:00", "15:30", "16:00", "16:30"];

/** Sample records for the 11 clinical modules (vitals, labs, imaging, surgery, vaccines, referrals, certificates, diet). */
function seedClinical(T) {
  const pad = (n) => String(n).padStart(4, "0");
  const at = (day, hm) => new Date(`${T(day)}T${hm}:00`).toISOString();
  const vitalsLog = [
    ["SC-P-1001", -40, "15:05", 122, 80, 76, 98.4, 99, 82], ["SC-P-1001", -14, "10:05", 124, 82, 92, 100.8, 98, 81], ["SC-P-1001", -1, "17:20", 118, 78, 72, 98.2, 99, 80],
    ["SC-P-1003", -60, "09:10", 138, 88, 84, 98.4, 97, 86], ["SC-P-1003", -30, "09:15", 144, 90, 88, 98.6, 97, 87], ["SC-P-1003", -5, "09:05", 150, 94, 96, 98.6, 96, 88],
    ["SC-P-1003", -3, "10:35", 148, 92, 90, 98.4, 97, 88], ["SC-P-1003", 0, "09:20", 158, 96, 102, 98.6, 96, 88],
    ["SC-P-1004", -5, "09:35", 136, 86, 88, 99.8, 96, 68], ["SC-P-1004", 0, "08:55", 132, 84, 94, 101.2, 97, 67],
    ["SC-P-1005", -4, "12:05", 142, 92, 98, 101.6, 97, 84], ["SC-P-1005", 0, "08:55", 146, 94, 80, 98.4, 98, 83],
    ["SC-P-1007", -6, "10:35", 98, 62, 110, 100.6, 98, 20], ["SC-P-1007", 0, "11:25", 100, 65, 118, 101.8, 93, 20],
    ["SC-P-1008", -2, "11:35", 118, 76, 112, 98.4, 99, 61], ["SC-P-1006", -1, "15:35", 112, 72, 74, 98.2, 99, 54]
  ].map(([patientId, d, hm, bpSys, bpDia, pulse, temp, spo2, weight], i) => {
    const height = { "SC-P-1001": 172, "SC-P-1003": 170, "SC-P-1004": 155, "SC-P-1005": 175, "SC-P-1006": 163, "SC-P-1007": 116, "SC-P-1008": 158 }[patientId];
    return { id: "VIT-" + pad(i + 1), patientId, time: at(d, hm), bpSys, bpDia, pulse, temp, spo2, weight, height,
             bmi: bmiOf(weight, height), source: d === 0 ? "Triage" : "Consultation", recordedBy: "Nurse station" };
  });

  const lab = (patientId, doctorId, panel, orderedOn, status, results, comments = "", billId = "seed", priority = "Routine") =>
    ({ patientId, doctorId, appointmentId: null, panel, priority, orderedOn: T(orderedOn), status, results, comments,
       completedOn: status === "Completed" ? T(orderedOn + 1) : null, price: LAB_PANELS[panel].price, billId });
  const labOrders = [
    lab("SC-P-1001", "DR-02", "CBC", -14, "Completed", { hb: 14.6, wbc: 12.8, plt: 265 }, "Neutrophilic leucocytosis — consistent with bacterial infection."),
    lab("SC-P-1003", "DR-02", "HBA1C", -4, "Completed", { a1c: 7.4 }, "Sub-optimal glycaemic control."),
    lab("SC-P-1003", "DR-01", "LIPID", -5, "Completed", { tc: 236, ldl: 158, hdl: 36, tg: 212 }, "Mixed dyslipidaemia."),
    lab("SC-P-1003", "DR-01", "FBS", 0, "Sample Collected", null, "", null, "Urgent"),
    lab("SC-P-1004", "DR-02", "LFT", 0, "Ordered", null, "", null),
    lab("SC-P-1010", "DR-02", "CBC", -3, "Completed", { hb: 11.2, wbc: 3.4, plt: 62 }, "Thrombocytopenia — repeat daily (dengue).", "seed", "Urgent"),
    lab("SC-P-1005", "DR-01", "LIPID", -30, "Completed", { tc: 188, ldl: 112, hdl: 44, tg: 140 })
  ].map((o, i) => ({ id: "LAB-" + pad(i + 1), ...o }));

  const radiology = [
    { patientId: "SC-P-1001", doctorId: "DR-02", modality: "X-Ray", part: "Chest (PA view)", indication: "Fever with cough — exclude pneumonia", orderedOn: T(-14), scheduledFor: `${T(-14)}T12:00`, status: "Reported",
      findings: "Lung fields are clear. No consolidation or effusion. Cardiac silhouette normal. Bony thorax intact.", impression: "Normal chest radiograph.", radiologist: RADIOLOGIST, reportedOn: T(-14), billId: "seed" },
    { patientId: "SC-P-1004", doctorId: "DR-02", modality: "X-Ray", part: "Chest (PA view)", indication: "Productive cough, 62 years", orderedOn: T(-5), scheduledFor: `${T(-5)}T11:00`, status: "Reported",
      findings: "Bilateral peribronchial thickening. No focal consolidation. Costophrenic angles clear.", impression: "Features in keeping with acute bronchitis. No pneumonia.", radiologist: RADIOLOGIST, reportedOn: T(-5), billId: "seed" },
    { patientId: "SC-P-1003", doctorId: "DR-01", modality: "Ultrasound", part: "Abdomen & pelvis", indication: "Fatty liver screening (diabetic, dyslipidaemia)", orderedOn: T(-3), scheduledFor: `${T(2)}T10:30`, status: "Scheduled",
      findings: "", impression: "", radiologist: "", reportedOn: null, billId: null },
    { patientId: "SC-P-1008", doctorId: "DR-04", modality: "Ultrasound", part: "Thyroid (neck)", indication: "Palpitations, family history of thyroid disease", orderedOn: T(-2), scheduledFor: null, status: "Ordered",
      findings: "", impression: "", radiologist: "", reportedOn: null, billId: null }
  ].map((r, i) => ({ id: "RAD-" + pad(i + 1), appointmentId: null, price: MODALITY_PRICE[r.modality], ...r }));

  const all = (v) => ({ consent: v, fasting: v, labs: v, anaesthesia: v });
  const surgeries = [
    { patientId: "SC-P-1009", surgeonId: "DR-01", procedure: "Coronary angiography", theatre: "Cath Lab", date: T(-1), time: "10:00", anaesthesia: "Local", status: "Recovery",
      checklist: all(true), preOpNotes: "Post-thrombolysis. Right radial access planned.", recoveryNotes: "Radial site dry, no haematoma. Single-vessel disease (LAD) — medical management. Monitor in ICU 24 h." },
    { patientId: "SC-P-1003", surgeonId: "DR-01", procedure: "Coronary angiography", theatre: "Cath Lab", date: T(3), time: "09:00", anaesthesia: "Local", status: "Scheduled",
      checklist: { consent: true, fasting: false, labs: false, anaesthesia: false }, preOpNotes: "Exertional angina, rising BP. Hold metformin 48 h before contrast.", recoveryNotes: "" },
    { patientId: "SC-P-1006", surgeonId: "DR-07", procedure: "Excision of lipoma", theatre: "Minor OT", date: T(0), time: "15:00", anaesthesia: "Local", status: "Pre-op",
      checklist: { consent: true, fasting: true, labs: true, anaesthesia: false }, preOpNotes: "3 cm lipoma, left forearm.", recoveryNotes: "" },
    { patientId: "SC-P-1002", surgeonId: "DR-07", procedure: "Laparoscopic cholecystectomy", theatre: "OT-1 (Main)", date: T(-20), time: "14:00", anaesthesia: "General", status: "Completed",
      checklist: all(true), preOpNotes: "Symptomatic gallstones.", recoveryNotes: "Uneventful recovery. Discharged on day 1. Port sites healed at 10-day review." }
  ].map((x, i) => ({ id: "SUR-" + pad(i + 1), type: PROCEDURES.find(([n]) => n === x.procedure)[1], ...x }));

  const vax = (patientId, vaccine, doseNo, d, batch, givenBy = "DR-03") => ({ patientId, vaccine, doseNo, date: T(d), batch, site: vaccine.includes("Polio") ? "Oral" : "Left deltoid",
    givenBy, nextDue: nextDueFor(vaccine, Math.min(doseNo, VACCINES[vaccine].doses), T(d)), price: VACCINES[vaccine].price, billId: "seed" });
  const vaccinations = [
    vax("SC-P-1007", "BCG", 1, -2150, "BCG-2008A"), vax("SC-P-1007", "Pentavalent (DTP-HepB-Hib)", 1, -2110, "PV-1931"),
    vax("SC-P-1007", "Pentavalent (DTP-HepB-Hib)", 2, -2080, "PV-1931"), vax("SC-P-1007", "Pentavalent (DTP-HepB-Hib)", 3, -2050, "PV-2044"),
    vax("SC-P-1007", "Polio (OPV)", 1, -2110, "OPV-552"), vax("SC-P-1007", "Polio (OPV)", 2, -2080, "OPV-552"), vax("SC-P-1007", "Polio (OPV)", 3, -2050, "OPV-561"),
    vax("SC-P-1007", "Measles-Rubella (MR)", 1, -1880, "MR-7710"), vax("SC-P-1007", "Measles-Rubella (MR)", 2, -1700, "MR-7802"),
    vax("SC-P-1007", "Typhoid conjugate (TCV)", 1, -1120, "TCV-0391"),
    vax("SC-P-1001", "Hepatitis B", 1, -60, "HBV-24117", "DR-02"), vax("SC-P-1001", "Hepatitis B", 2, -30, "HBV-24117", "DR-02"),
    vax("SC-P-1001", "Tetanus (Td)", 1, -200, "TD-8812", "DR-02"), vax("SC-P-1001", "Influenza", 1, -70, "FLU-25N3", "DR-02"),
    vax("SC-P-1004", "Influenza", 1, -380, "FLU-24S1", "DR-02"),
    vax("SC-P-1006", "COVID-19", 1, -388, "CV-PF2201", "DR-05"), vax("SC-P-1006", "COVID-19", 2, -360, "CV-PF2240", "DR-05"),
    vax("SC-P-1005", "Influenza", 1, -40, "FLU-25N3", "DR-02")
  ].map((v, i) => ({ id: "VAC-" + pad(i + 1), ...v }));

  const referrals = [
    { patientId: "SC-P-1001", fromDoctorId: "DR-02", toDoctorId: null, toHospital: "Services Hospital, Lahore", department: "ENT", urgency: "Routine", date: T(-14), status: "Sent",
      reason: "Recurrent tonsillitis (4 episodes this year) — opinion on tonsillectomy", summary: "34M, penicillin allergy. Treated with azithromycin. CBC: WBC 12.8. Chest X-ray normal." },
    { patientId: "SC-P-1008", fromDoctorId: "DR-04", toDoctorId: "DR-01", toHospital: "ShifaCare", department: "Cardiologist", urgency: "Urgent", date: T(-4), status: "Completed",
      reason: "Palpitations during skin-allergy visit", summary: "39F, ibuprofen allergy. Pulse 112. Seen by cardiology — sinus tachycardia." },
    { patientId: "SC-P-1003", fromDoctorId: "DR-02", toDoctorId: "DR-01", toHospital: "ShifaCare", department: "Cardiologist", urgency: "Urgent", date: T(-3), status: "Appointment booked",
      reason: "Exertional chest pain with poorly controlled diabetes", summary: "51M, sulfa allergy. HbA1c 7.4%, LDL 158. BP 148/92." },
    { patientId: "SC-P-1004", fromDoctorId: "DR-02", toDoctorId: null, toHospital: "Mayo Hospital, Lahore", department: "Orthopaedics", urgency: "Routine", date: T(-5), status: "Sent",
      reason: "Bilateral knee osteoarthritis — assessment for intra-articular injection", summary: "62F, aspirin allergy. Pain limiting walking > 200 m." }
  ].map((r, i) => ({ id: "REF-" + pad(i + 1), ...r }));

  const certificates = [
    { patientId: "SC-P-1001", doctorId: "DR-02", issuedOn: T(-14), type: "Sick Leave", diagnosis: "Upper respiratory tract infection", from: T(-14), to: T(-12), days: 3, remarks: "Fit to resume duty from " + fmtDate(T(-11)) + "." },
    { patientId: "SC-P-1005", doctorId: "DR-02", issuedOn: T(-4), type: "Sick Leave", diagnosis: "Viral fever", from: T(-4), to: T(-1), days: 4, remarks: "" },
    { patientId: "SC-P-1006", doctorId: "DR-05", issuedOn: T(-1), type: "Physical Fitness", purpose: "University admission", verdict: "Physically fit", remarks: "Vision and hearing normal." }
  ].map((c, i) => ({ id: "CERT-" + pad(i + 1), ...c }));

  const dietPlans = [
    { patientId: "SC-P-1003", doctorId: "DR-02", template: "diabetic", kcal: 1700, startDate: T(-3), reviewDate: T(53), notes: "Walk 30 minutes after dinner. Check fasting sugar twice a week.", status: "Active" },
    { patientId: "SC-P-1005", doctorId: "DR-01", template: "cardiac", kcal: 1900, startDate: T(0), reviewDate: T(56), notes: "Salt under 5 g a day. No pickles or papad.", status: "Active" },
    { patientId: "SC-P-1001", doctorId: "DR-02", template: "weight", kcal: 1600, startDate: T(-30), reviewDate: T(26), notes: "Target: lose 4 kg in 3 months.", status: "Active" }
  ].map((d, i) => ({ id: "DIET-" + pad(i + 1), ...d }));

  // ---- Emergency department & ambulances ----
  const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
  const emergencies = [
    { name: "Unknown male (about 45)", patientId: null, age: 45, gender: "Male", complaint: "Road accident, head injury, drowsy", arrival: "Ambulance", triage: "Red",
      vitals: { bpSys: 92, bpDia: 58, pulse: 128, temp: 98.2, spo2: 89 }, doctorId: "DR-07", arrivedAt: ago(6), status: "In Treatment", startedAt: ago(4), closedAt: null },
    { name: "Hassan Ali Khan", patientId: "SC-P-1005", age: 45, gender: "Male", complaint: "Severe headache, BP very high", arrival: "Walk-in", triage: "Yellow",
      vitals: { bpSys: 176, bpDia: 108, pulse: 96, temp: 98.6, spo2: 97 }, doctorId: "DR-01", arrivedAt: ago(41), status: "Waiting", startedAt: null, closedAt: null },
    { name: "Areeba Khalid", patientId: null, age: 9, gender: "Female", complaint: "Fall from swing, swollen wrist", arrival: "Walk-in", triage: "Green",
      vitals: { bpSys: 104, bpDia: 66, pulse: 104, temp: 98.4, spo2: 99 }, doctorId: null, arrivedAt: ago(25), status: "Waiting", startedAt: null, closedAt: null },
    { name: "Kulsoom Akhtar", patientId: "SC-P-1010", age: 58, gender: "Female", complaint: "Dengue fever, bleeding gums", arrival: "Walk-in", triage: "Red",
      vitals: { bpSys: 96, bpDia: 60, pulse: 118, temp: 102.6, spo2: 95 }, doctorId: "DR-02", arrivedAt: ago(4 * 1440 + 60), status: "Admitted", startedAt: ago(4 * 1440 + 58), closedAt: ago(4 * 1440 + 20) },
    { name: "Bilal Saeed", patientId: null, age: 31, gender: "Male", complaint: "Deep cut on left palm", arrival: "Walk-in", triage: "Green",
      vitals: null, doctorId: "DR-05", arrivedAt: ago(200), status: "Discharged", startedAt: ago(150), closedAt: ago(120) }
  ].map((e, i) => ({ id: "ER-" + pad(i + 1), ...e }));
  const ambulances = [
    { id: "AMB-01", reg: "LEA-2231", crew: "Nadeem Akhtar (driver) · Sobia Rani (paramedic)", base: "ShifaCare main gate", status: "Dispatched", dispatchId: "CALL-0003" },
    { id: "AMB-02", reg: "LEB-7718", crew: "Javed Iqbal (driver) · Usman Ghani (paramedic)", base: "ShifaCare main gate", status: "Available", dispatchId: null },
    { id: "AMB-03", reg: "LEC-0459", crew: "Rizwan Ali (driver) · Hina Batool (paramedic)", base: "ShifaCare main gate", status: "Returning", dispatchId: "CALL-0004" }
  ];
  const dispatches = [
    { ambulanceId: "AMB-02", time: ago(260), caller: "Shahid Mehmood", phone: "0301-5566112", address: "Block E, Johar Town", reason: "Elderly woman fainted", triage: "Yellow",
      status: "Patient delivered", returningAt: ago(232), arrivedAt: ago(215), withPatient: true },
    { ambulanceId: "AMB-03", time: ago(25), caller: "Traffic warden", phone: "0333-4411002", address: "Canal Road near Thokar", reason: "Motorbike accident", triage: "Red",
      status: "Patient delivered", returningAt: ago(14), arrivedAt: ago(6), withPatient: true },
    { ambulanceId: "AMB-01", time: ago(12), caller: "Farhan Aziz", phone: "0321-9081726", address: "House 45, Township Sector B2", reason: "Chest pain, sweating", triage: "Red",
      status: "Dispatched", returningAt: null, arrivedAt: null, withPatient: false },
    { ambulanceId: "AMB-03", time: ago(5), caller: "Saima Parveen", phone: "0300-6677889", address: "Wapda Town Phase 1", reason: "Child with high fever and fits", triage: "Yellow",
      status: "Returning", returningAt: ago(2), arrivedAt: null, withPatient: true }
  ].map((d, i) => ({ id: "CALL-" + pad(i + 1), ...d }));

  return { vitalsLog, labOrders, radiology, surgeries, vaccinations, referrals, certificates, dietPlans, emergencies, ambulances, dispatches };
}

async function seedDatabase() {
  const T = todayStr;   // T(-2) = two days ago, T(3) = three days from now

  const doctors = [
    { id: "DR-01", pmdc: "18432-P", name: "Dr. Ayesha Siddiqui", specialty: "Cardiologist", qualifications: "MBBS (King Edward Medical University, Lahore), FCPS (Cardiology), MRCP (UK)", intlTag: "UK Trained • MRCP", intlNote: "Ex-Registrar in Cardiology, NHS London (4 years)", experience: 16, rating: 4.9, reviews: 412, fee: 3000, status: "Available", email: "ayesha.siddiqui@shifacare.pk", timings: "Mon–Sat · 9 AM – 1 PM", bio: "Interventional cardiologist. Former Senior Registrar at Punjab Institute of Cardiology after four years in the NHS." },
    { id: "DR-02", pmdc: "25611-S", name: "Dr. Usman Gillani", specialty: "General Physician", qualifications: "MBBS (Aga Khan University, Karachi), MD, Diplomate American Board of Internal Medicine", intlTag: "USA Board Certified", intlNote: "Former Fellow, Johns Hopkins Hospital, Baltimore (USA)", experience: 12, rating: 4.8, reviews: 538, fee: 1500, status: "Available", email: "usman.gillani@shifacare.pk", timings: "Mon–Sat · 9 AM – 5 PM", bio: "Internal medicine, diabetes and hypertension management." },
    { id: "DR-03", pmdc: "21098-P", name: "Dr. Zainab Farooq", specialty: "Pediatrician", qualifications: "MBBS (Fatima Jinnah Medical University, Lahore), FCPS (Paediatrics), MRCPCH (UK)", intlTag: "UK Trained • MRCPCH", intlNote: "Former Clinical Fellow, Birmingham Children's Hospital (NHS)", experience: 14, rating: 4.9, reviews: 367, fee: 2000, status: "Busy", email: "zainab.farooq@shifacare.pk", timings: "Mon–Sat · 10 AM – 4 PM", bio: "Child health, vaccination and neonatal care." },
    { id: "DR-04", pmdc: "40327-P", name: "Dr. Tariq Mahmood", specialty: "Dermatologist", qualifications: "MBBS (Allama Iqbal Medical College, Lahore), FCPS (Dermatology)", experience: 9, rating: 4.7, reviews: 289, fee: 2500, status: "Available", email: "tariq.mahmood@shifacare.pk", timings: "Tue–Sat · 2 PM – 5 PM", bio: "Skin allergies, acne, eczema and psoriasis." },
    { id: "DR-05", pmdc: "52814-P", name: "Dr. Bilal Ahmed", specialty: "General Physician", qualifications: "MBBS (Services Institute of Medical Sciences, Lahore), MCPS (Family Medicine)", experience: 8, rating: 4.6, reviews: 196, fee: 1200, status: "Available", email: "bilal.ahmed@shifacare.pk", timings: "Mon–Sat · 2 PM – 5 PM", bio: "Primary care, infections and preventive health check-ups." },
    { id: "DR-06", pmdc: "33970-P", name: "Dr. Sana Javed", specialty: "Cardiologist", qualifications: "MBBS (Nishtar Medical University, Multan), FCPS (Cardiology)", experience: 11, rating: 4.7, reviews: 221, fee: 2800, status: "On Leave", email: "sana.javed@shifacare.pk", timings: "Mon–Thu · 10 AM – 2 PM", bio: "Echocardiography and preventive cardiology." },
    { id: "DR-07", pmdc: "29745-P", name: "Dr. Kamran Qureshi", specialty: "General & Laparoscopic Surgeon", qualifications: "MBBS (Rawalpindi Medical University), FCPS (General Surgery), FRCS (Edinburgh)", intlTag: "UK Trained • FRCS", intlNote: "8 years surgical experience in the UK (Surgical Registrar, NHS Scotland)", experience: 15, rating: 4.8, reviews: 176, fee: 2500, status: "Available", email: "kamran.qureshi@shifacare.pk", timings: "Mon–Sat · 2 PM – 6 PM", bio: "Laparoscopic gallbladder and hernia surgery, day-case minor procedures." },
    { id: "DR-08", pmdc: "36214-S", name: "Dr. Hina Rizvi", specialty: "Gynaecologist & Obstetrician", qualifications: "MBBS (Dow Medical College, Karachi), FCPS (Obstetrics & Gynaecology), MRCOG (UK)", intlTag: "UK Trained • MRCOG", intlNote: "Trained at St Thomas' Hospital, London", experience: 13, rating: 4.8, reviews: 254, fee: 3000, status: "Available", email: "hina.rizvi@shifacare.pk", timings: "Mon–Sat · 10 AM – 2 PM", bio: "Antenatal care, high-risk pregnancy and gynaecological laparoscopy." }
  ];

  const patients = [
    { id: "SC-P-1001", name: "Ali Raza", cnic: "35202-4567891-3", phone: "0300-4567123", email: "ali.raza@example.com", age: 34, gender: "Male", bloodGroup: "O+", allergies: "Penicillin", address: "House 12, Block C, Johar Town, Lahore", registeredOn: T(-120), chronicConditions: "None", familyHistory: "Father: Type 2 diabetes", heightCm: 172 },
    { id: "SC-P-1002", name: "Sadia Noor", cnic: "35201-9876543-2", phone: "0321-7654321", email: "sadia.noor@example.com", age: 28, gender: "Female", bloodGroup: "B+", allergies: "None", address: "Model Town, Lahore", registeredOn: T(-90), chronicConditions: "Gastritis (recurrent)", familyHistory: "Mother: Hypothyroidism", heightCm: 160 },
    { id: "SC-P-1003", name: "Muhammad Imran", cnic: "35202-1122334-5", phone: "0333-1122334", email: "m.imran@example.com", age: 51, gender: "Male", bloodGroup: "A+", allergies: "Sulfa drugs", address: "Township, Lahore", registeredOn: T(-200), chronicConditions: "Type 2 diabetes, Stable angina", familyHistory: "Father: Myocardial infarction at 55; Brother: Diabetes", heightCm: 170 },
    { id: "SC-P-1004", name: "Zainab Bibi", cnic: "35200-5566778-0", phone: "0345-5566778", email: "zainab.bibi@example.com", age: 62, gender: "Female", bloodGroup: "AB+", allergies: "Aspirin", address: "Wapda Town, Lahore", registeredOn: T(-60), chronicConditions: "Hypertension, Osteoarthritis (knees)", familyHistory: "Sister: Hypertension", heightCm: 155 },
    { id: "SC-P-1005", name: "Hassan Ali Khan", cnic: "35202-9988776-1", phone: "0301-9988776", email: "hassan.khan@example.com", age: 45, gender: "Male", bloodGroup: "B-", allergies: "None", address: "Gulberg III, Lahore", registeredOn: T(-30), chronicConditions: "Essential hypertension", familyHistory: "Father: Stroke at 62", heightCm: 175 },
    { id: "SC-P-1006", name: "Maryam Shah", cnic: "35201-3344556-8", phone: "0322-3344556", email: "maryam.shah@example.com", age: 23, gender: "Female", bloodGroup: "O-", allergies: "Dust, Pollen", address: "Faisal Town, Lahore", registeredOn: T(-15), chronicConditions: "Allergic rhinitis", familyHistory: "None significant", heightCm: 163 },
    { id: "SC-P-1007", name: "Abdullah Farooq", cnic: "35202-7788990-7", phone: "0300-7788990", email: "farooq.family@example.com", age: 6, gender: "Male", bloodGroup: "A-", allergies: "Peanuts", address: "Iqbal Town, Lahore", registeredOn: T(-45), chronicConditions: "None", familyHistory: "Mother: Asthma", heightCm: 116 },
    { id: "SC-P-1008", name: "Nadia Hussain", cnic: "35201-2233445-6", phone: "0312-2233445", email: "nadia.hussain@example.com", age: 39, gender: "Female", bloodGroup: "O+", allergies: "Ibuprofen", address: "DHA Phase 5, Lahore", registeredOn: T(-75), chronicConditions: "Sinus tachycardia", familyHistory: "Mother: Thyroid disease", heightCm: 158 },
    // In-patients (admitted to the wards)
    { id: "SC-P-1009", name: "Rashid Mehmood", cnic: "35202-6655443-9", phone: "0300-6655443", email: "", age: 67, gender: "Male", bloodGroup: "A+", allergies: "None", address: "Garden Town, Lahore", registeredOn: T(-2), chronicConditions: "Hypertension, Smoker (20 pack-years)", familyHistory: "Father: Heart disease", heightCm: 168 },
    { id: "SC-P-1010", name: "Kulsoom Akhtar", cnic: "35201-4433221-4", phone: "0321-4433221", email: "", age: 58, gender: "Female", bloodGroup: "B+", allergies: "Sulfa drugs", address: "Allama Iqbal Town, Lahore", registeredOn: T(-4), chronicConditions: "Type 2 diabetes", familyHistory: "None significant", heightCm: 157 },
    { id: "SC-P-1011", name: "Tariq Jamil", cnic: "35202-8877665-5", phone: "0333-8877665", email: "", age: 72, gender: "Male", bloodGroup: "O+", allergies: "None", address: "Cantt, Lahore", registeredOn: T(-1), chronicConditions: "COPD, Benign prostatic hyperplasia", familyHistory: "None significant", heightCm: 166 }
  ];

  // category contains the active ingredient → used for automatic allergy checks
  const inventory = [
    { id: "MED-01", name: "Panadol 500mg", category: "Analgesic (Paracetamol)", stock: 480, unit: "tablet", price: 3, reorderLevel: 100, expiry: T(400) },
    { id: "MED-02", name: "Augmentin 625mg", category: "Antibiotic (Penicillin)", stock: 18, unit: "tablet", price: 45, reorderLevel: 30, expiry: T(250) },
    { id: "MED-03", name: "Brufen 400mg", category: "NSAID (Ibuprofen)", stock: 300, unit: "tablet", price: 5, reorderLevel: 80, expiry: T(300) },
    { id: "MED-04", name: "Risek 20mg", category: "Antacid (Omeprazole)", stock: 150, unit: "capsule", price: 18, reorderLevel: 40, expiry: T(500) },
    { id: "MED-05", name: "Concor 5mg", category: "Cardiac (Bisoprolol)", stock: 12, unit: "tablet", price: 22, reorderLevel: 30, expiry: T(365) },
    { id: "MED-06", name: "Glucophage 500mg", category: "Antidiabetic (Metformin)", stock: 220, unit: "tablet", price: 8, reorderLevel: 60, expiry: T(420) },
    { id: "MED-07", name: "Calpol Syrup 120ml", category: "Pediatric Analgesic (Paracetamol)", stock: 25, unit: "bottle", price: 160, reorderLevel: 10, expiry: T(200) },
    { id: "MED-08", name: "Softin 10mg", category: "Antihistamine (Loratadine)", stock: 90, unit: "tablet", price: 15, reorderLevel: 30, expiry: T(20) },
    { id: "MED-09", name: "ORS Sachet", category: "Rehydration Salts", stock: 8, unit: "sachet", price: 30, reorderLevel: 25, expiry: T(600) },
    { id: "MED-10", name: "Ventolin Inhaler", category: "Bronchodilator (Salbutamol)", stock: 14, unit: "inhaler", price: 450, reorderLevel: 5, expiry: T(310) },
    { id: "MED-11", name: "Azomax 500mg", category: "Antibiotic (Azithromycin)", stock: 60, unit: "tablet", price: 60, reorderLevel: 20, expiry: T(330) },
    { id: "MED-12", name: "Flagyl 400mg", category: "Antibiotic (Metronidazole)", stock: 40, unit: "tablet", price: 6, reorderLevel: 20, expiry: T(-5) }
  ];

  const appointments = [], prescriptions = [], bills = [];
  const methods = ["Cash", "JazzCash", "EasyPaisa", "Card"];
  const pad = (n) => String(n).padStart(4, "0");

  /** Helper that creates one visit (appointment + optional prescription + bill). */
  function addVisit(patientId, doctorId, dayOffset, time, reason, status, rx, rated = false, vitals = null) {
    const doc = doctors.find((d) => d.id === doctorId);
    // The sample data follows the same rules as live bookings: past/future visits move off the doctor's off-duty days
    while (dayOffset !== 0 && !workingDays(doc).includes(dayOf(T(dayOffset)))) dayOffset += dayOffset > 0 ? 1 : -1;
    const date = T(dayOffset);
    const followUp = appointments.some((a) => a.patientId === patientId && a.doctorId === doctorId && a.status === "Completed" &&
                                              a.date <= date && daysBetween(a.date, date) <= RULES.FOLLOW_UP_DAYS);
    const apt = { id: "APT-" + pad(appointments.length + 1), patientId, doctorId, date, time, reason, status, rated,
                  followUp, vitals, priority: vitals && vitalsFlags(vitals).length ? "Urgent" : "Routine" };
    appointments.push(apt);
    if (status !== "Completed" || !rx) return;
    const items = rx.items.map(([medId, dosage, days, qty]) => {
      const m = inventory.find((x) => x.id === medId);
      return { medicineId: medId, name: m.name, dosage, days, qty };
    });
    prescriptions.push({ id: "RX-" + pad(prescriptions.length + 1), appointmentId: apt.id, patientId, doctorId, date: apt.date, diagnosis: rx.diagnosis, notes: rx.notes || "", items, labs: [] });
    const billItems = [{ desc: "Consultation — " + doc.name, qty: 1, price: doc.fee, type: "consultation" },
      ...(followUp ? [{ desc: "Follow-up visit discount (50%, returning within 7 days)", qty: 1, price: -doc.fee * RULES.FOLLOW_UP_DISCOUNT, type: "discount" }] : []),
      ...items.map((i) => ({ desc: i.name, qty: i.qty, price: inventory.find((m) => m.id === i.medicineId).price, type: "medicine" }))];
    const senior = seniorDiscountLine(patients.find((p) => p.id === patientId), billItems);
    if (senior) billItems.push(senior);
    bills.push({ id: "INV-" + pad(bills.length + 1), patientId, appointmentId: apt.id, date: apt.date, items: billItems,
      total: billItems.reduce((s, x) => s + x.qty * x.price, 0), status: "Paid", method: methods[bills.length % 4] });
  }

  // ---- Past visits (give history, prescriptions and 7-day revenue) ----
  addVisit("SC-P-1001", "DR-04", -40, "15:00", "Itchy rash on arms", "Completed", { diagnosis: "Atopic eczema", notes: "Use moisturiser twice daily. Avoid hot showers.", items: [["MED-08", "0+0+1", 10, 10]] }, true);
  addVisit("SC-P-1001", "DR-02", -14, "10:00", "Sore throat & fever", "Completed", { diagnosis: "Upper respiratory tract infection", notes: "Penicillin allergy noted — Azithromycin prescribed. Warm fluids, rest.", items: [["MED-11", "1+0+0", 3, 3], ["MED-01", "1+0+1", 5, 10]] });
  addVisit("SC-P-1002", "DR-02", -6, "11:00", "Stomach pain", "Completed", { diagnosis: "Acute gastritis", notes: "Avoid spicy food.", items: [["MED-04", "1+0+0", 14, 14]] });
  addVisit("SC-P-1007", "DR-03", -6, "10:30", "Fever", "Completed", { diagnosis: "Viral fever", items: [["MED-07", "SOS", 5, 1]] });
  addVisit("SC-P-1004", "DR-02", -5, "09:30", "Cough with phlegm", "Completed", { diagnosis: "Acute bronchitis", items: [["MED-02", "1+0+1", 5, 10], ["MED-01", "1+0+1", 5, 10]] });
  addVisit("SC-P-1003", "DR-01", -5, "09:00", "Chest discomfort", "Completed", { diagnosis: "Stable angina — ECG normal", notes: "Exercise tolerance test advised.", items: [["MED-04", "1+0+0", 10, 10]] }, true);
  addVisit("SC-P-1008", "DR-04", -4, "14:30", "Skin allergy", "Completed", { diagnosis: "Allergic urticaria", items: [["MED-08", "0+0+1", 7, 7]] });
  addVisit("SC-P-1005", "DR-02", -4, "12:00", "Body aches & fever", "Completed", { diagnosis: "Viral fever", items: [["MED-01", "1+1+1", 3, 9], ["MED-03", "1+0+1", 3, 6]] });
  addVisit("SC-P-1003", "DR-02", -3, "10:30", "Diabetes follow-up", "Completed", { diagnosis: "Type 2 diabetes mellitus", notes: "HbA1c 7.4%. Diet control.", items: [["MED-06", "1+0+1", 30, 60]] });
  addVisit("SC-P-1008", "DR-01", -2, "11:30", "Palpitations", "Completed", { diagnosis: "Sinus tachycardia", items: [["MED-05", "1+0+0", 30, 30]] });
  addVisit("SC-P-1007", "DR-03", -2, "11:00", "Loose motions", "Completed", { diagnosis: "Acute gastroenteritis", notes: "ORS after every loose stool.", items: [["MED-09", "1+1+1", 3, 9]] });
  addVisit("SC-P-1006", "DR-04", -1, "15:30", "Acne", "Completed", { diagnosis: "Acne vulgaris (mild)", items: [["MED-08", "0+0+1", 5, 5]] });
  addVisit("SC-P-1002", "DR-05", -1, "14:00", "Headache", "Completed", { diagnosis: "Tension headache", items: [["MED-01", "SOS", 5, 10]] });

  // ---- TODAY (fills the doctor's queue during the demo) ----
  addVisit("SC-P-1005", "DR-01", 0, "09:00", "BP check-up", "Completed", { diagnosis: "Essential hypertension (Stage 1)", notes: "Low-salt diet, 30 min walk daily.", items: [["MED-05", "1+0+0", 30, 30]] });
  addVisit("SC-P-1003", "DR-01", 0, "09:30", "Chest pain on exertion", "Waiting", null, false,
    { bpSys: 158, bpDia: 96, temp: 98.6, spo2: 96, pulse: 102 });     // abnormal BP → auto-flagged Urgent
  addVisit("SC-P-1002", "DR-01", 0, "10:00", "Palpitations follow-up", "Scheduled");
  addVisit("SC-P-1001", "DR-01", 0, "11:00", "Routine heart check-up", "Scheduled");
  addVisit("SC-P-1008", "DR-01", 0, "12:00", "ECG report review", "Scheduled");
  addVisit("SC-P-1004", "DR-02", 0, "09:00", "Fever", "Completed", { diagnosis: "Viral fever", items: [["MED-01", "1+1+1", 3, 9]] });
  addVisit("SC-P-1006", "DR-02", 0, "10:30", "Seasonal allergy", "Scheduled");
  addVisit("SC-P-1007", "DR-03", 0, "11:30", "Fever & cough", "Waiting", null, false,
    { bpSys: 100, bpDia: 65, temp: 101.8, spo2: 93, pulse: 118 });    // fever + low SpO2 → Urgent

  // ---- Upcoming ----
  addVisit("SC-P-1006", "DR-05", 1, "14:00", "General check-up", "Scheduled");
  addVisit("SC-P-1004", "DR-05", 1, "15:00", "Joint pain", "Cancelled");
  addVisit("SC-P-1002", "DR-02", 1, "11:00", "Gastritis follow-up", "Scheduled");
  addVisit("SC-P-1001", "DR-04", 3, "14:30", "Eczema follow-up", "Scheduled");

  // Zainab's visit today is not billed yet → appears as "pending billing" for the receptionist
  bills.splice(bills.findIndex((b) => b.date === T(0) && b.patientId === "SC-P-1004"), 1);

  const reviews = [
    { id: "REV-0001", doctorId: "DR-04", patientId: "SC-P-1001", appointmentId: "APT-0001", stars: 5, text: "Very patient and explained everything clearly.", date: T(-39) },
    { id: "REV-0002", doctorId: "DR-01", patientId: "SC-P-1003", appointmentId: "APT-0006", stars: 5, text: "Excellent cardiologist, very thorough.", date: T(-4) }
  ];

  const messages = [
    { id: "MSG-0001", time: new Date(Date.now() - 86400000).toISOString(), patientId: "SC-P-1001", to: "0300-4567123", channel: "WhatsApp", text: "Assalam-o-Alaikum Ali Raza, reminder: appointment with Dr. Ayesha Siddiqui today at 11:00 AM. Token APT-0017.", status: "Delivered" },
    { id: "MSG-0002", time: new Date(Date.now() - 3600000).toISOString(), patientId: "SC-P-1002", to: "0321-7654321", channel: "SMS", text: "ShifaCare: Dear Sadia Noor, your appointment with Dr. Ayesha Siddiqui is today at 10:00 AM.", status: "Delivered" }
  ];

  // ---- User accounts (passwords are stored HASHED, never as plain text) ----
  const accounts = [
    { email: "admin@shifacare.pk", password: "admin123", role: "admin", name: "Sara Ahmed (Admin)", linkedId: null },
    { email: "reception@shifacare.pk", password: "reception123", role: "receptionist", name: "Kashif Mehmood", linkedId: null },
    ...doctors.map((d) => ({ email: d.email, password: "doctor123", role: "doctor", name: d.name, linkedId: d.id })),
    ...patients.map((p) => ({ email: p.email, password: "patient123", role: "patient", name: p.name, linkedId: p.id }))
  ];
  const users = [];
  for (const acc of accounts) users.push(await createUserObject(acc));

  // ---- Wards & beds (IPD). Bed status: Available | Occupied | Needs Sanitization ----
  const beds = [];
  const addBeds = (ward, prefix, n) => { for (let i = 1; i <= n; i++) beds.push({ id: `${prefix}-${String(i).padStart(2, "0")}`, ward, status: "Available" }); };
  addBeds("General", "G", 8);
  addBeds("Private", "P", 4);
  addBeds("ICU", "ICU", 3);

  const admissions = [
    { id: "ADM-0001", patientId: "SC-P-1009", bedId: "ICU-01", ward: "ICU", doctorId: "DR-01", reason: "Acute MI — post-thrombolysis monitoring", admittedOn: T(-2), status: "Admitted", dischargedOn: null, billId: null },
    { id: "ADM-0002", patientId: "SC-P-1010", bedId: "P-02", ward: "Private", doctorId: "DR-02", reason: "Dengue fever — platelet monitoring", admittedOn: T(-4), status: "Admitted", dischargedOn: null, billId: null },
    { id: "ADM-0003", patientId: "SC-P-1011", bedId: "G-03", ward: "General", doctorId: "DR-05", reason: "Dehydration — IV fluids", admittedOn: T(-1), status: "Admitted", dischargedOn: null, billId: null },
    { id: "ADM-0004", patientId: "SC-P-1005", bedId: "G-05", ward: "General", doctorId: "DR-02", reason: "Viral fever — observation", admittedOn: T(-4), status: "Discharged", dischargedOn: T(-1), billId: "IPD" }
  ];
  // Hassan's completed stay was billed and paid before discharge (3 days × General ward rate)
  bills.push({ id: "INV-IPD", patientId: "SC-P-1005", appointmentId: null, date: T(-1), status: "Paid", method: "Card",
    items: [{ desc: "General ward bed G-05 — 3 day(s)", qty: 3, price: 2500, type: "bed" }], total: 7500 });
  admissions.filter((a) => a.status === "Admitted").forEach((a) => (beds.find((b) => b.id === a.bedId).status = "Occupied"));
  beds.find((b) => b.id === "G-05").status = "Needs Sanitization";   // just discharged, awaiting cleaning
  beds.find((b) => b.id === "P-04").status = "Needs Sanitization";

  const clinical = seedClinical(T);
  db = {
    version: DB_VERSION,
    doctors, patients, appointments, prescriptions, inventory, bills,
    auditLogs: [], users, reviews, messages, lockouts: {},
    beds, admissions, reorderList: [], ruleLogs: [],
    ...clinical,
    counters: { patients: 1011, appointments: appointments.length, prescriptions: prescriptions.length,
                bills: 30, reviews: reviews.length, messages: messages.length, doctors: doctors.length, inventory: inventory.length,
                admissions: admissions.length, reorderList: 0, ruleLogs: 0,
                ...Object.fromEntries(Object.entries(clinical).map(([k, v]) => [k, v.length])) }
  };
  // Renumber remaining (past) bills so invoice numbers have no gaps
  db.bills.forEach((b, i) => {
    if (b.id === "INV-IPD") admissions.find((a) => a.billId === "IPD").billId = "INV-" + pad(i + 1);
    b.id = "INV-" + pad(i + 1);
  });
  db.counters.bills = db.bills.length;

  // A few starter audit entries so the security log is not empty
  const seedLog = (minsAgo, user, role, action, details, level = "info") =>
    db.auditLogs.push({ id: db.auditLogs.length + 1, time: new Date(Date.now() - minsAgo * 60000).toISOString(), user, role, action, details, level });
  seedLog(300, "system", "system", "DATABASE_INIT", "Sample clinic database created");
  seedLog(180, "unknown@test.com", "-", "LOGIN_FAILED", "Wrong password (attempt 1)", "warn");
  seedLog(120, "reception@shifacare.pk", "receptionist", "LOGIN", "Successful login");
  seedLog(95, "ayesha.siddiqui@shifacare.pk", "doctor", "VIEW_EHR", "Opened health record of SC-P-1005");
  seedLog(90, "ayesha.siddiqui@shifacare.pk", "doctor", "PRESCRIPTION_CREATE", "Prescription for SC-P-1005 · stock deducted");
  seedLog(60, "ali.raza@example.com", "patient", "ACCESS_DENIED", "Patient attempted to open Inventory module", "danger");

  // A few earlier smart-rule events, so the Admin log shows every category
  const seedRule = (minsAgo, category, rule, detail, outcome, user) => {
    const e = logRule(category, rule, detail, outcome);
    e.time = new Date(Date.now() - minsAgo * 60000).toISOString();
    e.user = user;
  };
  seedRule(240, "Clinical Safety", "Abnormal vitals flagged Urgent", "Muhammad Imran (SC-P-1003): BP 158/96 mmHg (> 140/90)", "flagged", "reception@shifacare.pk");
  seedRule(200, "Clinical Safety", "Abnormal vitals flagged Urgent", "Abdullah Farooq (SC-P-1007): Temp 101.8 °F (> 100.4), SpO2 93% (< 94)", "flagged", "reception@shifacare.pk");
  seedRule(150, "Appointments", "Follow-up visit detected", "Nadia Hussain with Dr. Ayesha Siddiqui — returning within 7 days, 50% consultation discount", "applied", "reception@shifacare.pk");
  seedRule(110, "Beds", "Bed set to Needs Sanitization", "G-05 released after discharge of Hassan Ali Khan (SC-P-1005)", "applied", "reception@shifacare.pk");
  db.ruleLogs.sort((a, b) => a.time.localeCompare(b.time));
  syncReorderList();          // ORS (8 left) goes straight onto the reorder list
  saveDB();
}

/* =====================================================================
   4. SECURITY  (CYBERSECURITY & DATA PRIVACY)
   ---------------------------------------------------------------------
   a) Password HASHING with a random SALT (SHA-256)
   b) RBAC  — Role-Based Access Control (permission list per role)
   c) Sessions with automatic timeout after inactivity
   d) Brute-force protection (account locked after 5 wrong passwords)
   e) Audit log — who did what, and when
   f) Data masking — CNIC hidden except last digit
   ===================================================================== */

/**
 * (a) HASHING: a one-way function. "admin123" → "9f2c…" (64 hex chars).
 * We store only the hash, so even if someone steals the database they
 * cannot read the passwords. A random SALT makes equal passwords have
 * different hashes (protects against "rainbow table" attacks).
 */
async function hashPassword(password, salt) {
  const data = new TextEncoder().encode(salt + password);
  if (window.crypto && crypto.subtle) {
    const buffer = await crypto.subtle.digest("SHA-256", data);
    return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  // Fallback for very old browsers (NOT cryptographically strong)
  let h = 5381;
  for (const byte of data) h = ((h << 5) + h + byte) >>> 0;
  return "weak-" + h.toString(16);
}
function makeSalt() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function createUserObject({ email, password, role, name, linkedId }) {
  const salt = makeSalt();
  return { email: email.toLowerCase(), role, name, linkedId, salt, passwordHash: await hashPassword(password, salt) };
}

/**
 * (b) RBAC — each role gets ONLY the permissions it needs
 * ("Principle of Least Privilege"). Note: Admin cannot read clinical
 * records (EHR) — only doctors can. This protects patient privacy.
 */
const PERMISSIONS = {
  admin:        ["view_analytics", "manage_doctors", "manage_inventory", "view_audit", "export_reports", "manage_beds", "view_clinical", "system_backup"],
  doctor:       ["view_queue", "view_ehr", "write_prescription", "update_consultation", "clinical_orders", "emergency_triage", "dispatch_ambulance"],
  receptionist: ["register_patient", "schedule_appointment", "manage_billing", "send_reminders", "manage_beds", "record_vitals", "track_clinical", "view_clinical", "emergency_triage", "dispatch_ambulance"],
  patient:      ["book_appointment", "view_own_records", "rate_doctor"]
};
const PERMISSION_LABELS = {
  view_analytics: "Clinic analytics", manage_doctors: "Manage doctors", manage_inventory: "Medicine inventory",
  view_audit: "Security audit logs", export_reports: "Export reports", view_queue: "Patient queue",
  view_ehr: "Electronic Health Records", write_prescription: "Write prescriptions", update_consultation: "Update consultation status",
  register_patient: "Register patients", schedule_appointment: "Schedule appointments", manage_billing: "Billing & invoices",
  send_reminders: "SMS/WhatsApp reminders", manage_beds: "Ward & bed management", record_vitals: "Triage vital signs",
  clinical_orders: "Order tests, record vitals, issue certificates", track_clinical: "Schedule & track clinical services", view_clinical: "Clinical services overview", emergency_triage: "Emergency triage", dispatch_ambulance: "Ambulance dispatch", system_backup: "Full system backup", book_appointment: "Book online", view_own_records: "Own records only", rate_doctor: "Rate doctors"
};

let session = null;                            // the logged-in user (or null)
const SESSION_KEY = "shifacare_session";
const SESSION_TIMEOUT_MIN = 15;                // auto-logout after 15 min idle
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 60;

/** Does the current user have this permission? */
function can(permission) {
  return !!session && (PERMISSIONS[session.role] || []).includes(permission);
}
/** Checks a permission; if missing, logs a security alert and returns false. */
function guard(permission, what = permission) {
  if (can(permission)) return true;
  logAudit("ACCESS_DENIED", `Role "${session ? session.role : "guest"}" blocked from: ${what}`, "danger");
  toast("Access denied: your role cannot perform this action.", "error");
  return false;
}

/** (e) AUDIT LOG — append-only record of security-relevant actions. */
function logAudit(action, details, level = "info") {
  const entry = {
    id: (db.auditLogs.at(-1)?.id || 0) + 1,
    time: new Date().toISOString(),
    user: session ? session.email : "guest",
    role: session ? session.role : "-",
    action, details, level
  };
  db.auditLogs.push(entry);
  saveDB();
  cloudSync("auditLogs", entry);
}

/** (f) DATA MASKING: "35202-4567891-3" → "35202-•••••••-3" */
function maskCNIC(cnic) {
  return String(cnic || "").replace(/^(\d{5})-\d{7}-(\d)$/, "$1-•••••••-$2");
}

/** (c) SESSIONS — saved in sessionStorage (cleared when the tab is closed). */
function saveSession() { sessionStorage.setItem(SESSION_KEY, JSON.stringify(session)); }
function touchSession() {
  if (session) { session.lastActive = Date.now(); saveSession(); }
}
function checkSessionTimeout() {
  if (session && Date.now() - session.lastActive > SESSION_TIMEOUT_MIN * 60000) {
    logAudit("SESSION_TIMEOUT", "Auto-logout after inactivity", "warn");
    toast("Session expired after inactivity. Please log in again.", "warn");
    logout(true);
  }
}

/* =====================================================================
   5. PUBLIC WEBSITE
   ===================================================================== */
let publicFilter = "All";

/** Doctors sorted by rating, then number of reviews = "ranking" */
function rankedDoctors() {
  return [...db.doctors].sort((a, b) => b.rating - a.rating || b.reviews - a.reviews);
}
function rankOf(doctorId) { return rankedDoctors().findIndex((d) => d.id === doctorId) + 1; }
function specialties() { return ["All", ...new Set(db.doctors.map((d) => d.specialty))]; }

/* ----- Doctor search & filters (used by the public page AND the patient portal) -----
   INTL is a special filter value: "doctors with a foreign qualification or international experience".
   A doctor counts as foreign qualified when the profile has an intlTag (e.g. "UK Trained • MRCP"). */
const INTL = "International";
const INTL_LABEL = "Foreign qualified / International experience";
function isForeignQualified(d) { return Boolean(d.intlTag); }
function filterOptions() { return [...specialties(), INTL]; }
function filterLabel(f) { return f === INTL ? INTL_LABEL : f === "All" ? "All" : f; }

/** Short names patients often type for Pakistani medical universities. */
const UNIVERSITY_SHORT = {
  "King Edward Medical University": "KEMU", "Aga Khan University": "AKU", "Fatima Jinnah Medical University": "FJMU",
  "Allama Iqbal Medical College": "AIMC", "Services Institute of Medical Sciences": "SIMS", "Nishtar Medical University": "NMU",
  "Rawalpindi Medical University": "RMU", "Dow Medical College": "DMC"
};
/** All the words a doctor can be found by: name, specialty, degrees, training and bio. */
function doctorSearchText(d) {
  let text = [d.name, d.specialty, d.qualifications, d.intlTag, d.intlNote, d.bio].join(" ");
  if (isForeignQualified(d)) text += " foreign abroad international overseas";
  for (const [full, short] of Object.entries(UNIVERSITY_SHORT)) if (text.includes(full)) text += " " + short;
  if (/\bUK\b|NHS|London|Edinburgh|Birmingham/i.test(text)) text += " united kingdom britain england";
  if (/USA|American|Johns Hopkins/i.test(text)) text += " usa us united states america";
  return text.toLowerCase();
}
/** Every word typed must be the START of a word in the profile,
    so "UK" finds "MRCP (UK)" but does not match inside another word. */
function matchesSearch(d, query) {
  const words = doctorSearchText(d).split(/[^a-z0-9&']+/);
  return query.toLowerCase().split(/\s+/).filter(Boolean)
    .every((q) => words.some((w) => w.startsWith(q.replace(/^dr\.?$/, "dr"))));
}
function matchesFilter(d, filter) {
  return filter === "All" || (filter === INTL ? isForeignQualified(d) : d.specialty === filter);
}
function findDoctors(filter, query) {
  return rankedDoctors().filter((d) => matchesFilter(d, filter) && (!query || matchesSearch(d, query)));
}

/* ----- Symptom & department finder -----
   Each symptom points to one or more specialties. Choosing one filters the
   doctors list below it and puts foreign-qualified doctors first.
   This only helps visitors find a department. It does not diagnose. */
const SYMPTOMS = [
  { id: "chest", icon: "heartbeat", label: "Chest Pain", dept: "Cardiology", place: "First floor, Block A", specialties: ["Cardiologist"], urgent: true,
    note: `If the pain is severe, spreads to the arm or jaw, or comes with sweating or breathlessness, do not book. Come to Emergency or call ${CLINIC_EMERGENCY} now.` },
  { id: "skin", icon: "hand", label: "Skin Rash", dept: "Dermatology", place: "First floor, Block B", specialties: ["Dermatologist"],
    note: "Bring any creams or tablets you are already using. A rash with swelling of the face or trouble breathing needs Emergency." },
  { id: "child", icon: "baby", label: "Child Fever", dept: "Paediatrics", place: "Ground floor, Block B", specialties: ["Pediatrician"],
    note: "Bring the vaccination card. A baby under 3 months with fever should be seen in Emergency the same day." },
  { id: "joint", icon: "bone", label: "Joint Pain", dept: "General Medicine", place: "Ground floor, Block A", specialties: ["General Physician"],
    note: "A physician examines the joint first, then orders blood tests or an X-ray if needed." },
  { id: "fever", icon: "thermometer", label: "Fever and Cough", dept: "General Medicine", place: "Ground floor, Block A", specialties: ["General Physician"],
    note: "Wear a mask in the waiting area. Breathing difficulty needs Emergency." },
  { id: "bp", icon: "pulse", label: "High Blood Pressure", dept: "Cardiology or General Medicine", place: "Block A", specialties: ["Cardiologist", "General Physician"],
    note: "Bring your home readings and the medicines you take now." },
  { id: "stomach", icon: "bowl-food", label: "Stomach Pain", dept: "General Medicine or General Surgery", place: "Ground floor, Block A", specialties: ["General Physician", "General & Laparoscopic Surgeon"],
    note: "Start with a physician unless you already have a surgical referral. Sudden severe pain needs Emergency." },
  { id: "pregnancy", icon: "baby-carriage", label: "Pregnancy Care", dept: "Obstetrics & Gynaecology", place: "Second floor, Block B", specialties: ["Gynaecologist & Obstetrician"],
    note: "Bring earlier ultrasound reports. Bleeding or severe pain needs Emergency." }
];
let publicSymptom = null;      // id of the chosen symptom, or null
function symptomDoctors(id) {
  const s = SYMPTOMS.find((x) => x.id === id);
  return rankedDoctors().filter((d) => s.specialties.includes(d.specialty))
    .sort((a, b) => isForeignQualified(b) - isForeignQualified(a));       // keeps the rating order inside each group
}
function chooseSymptom(id) {
  publicSymptom = publicSymptom === id ? null : id;      // clicking the active symptom again clears it
  publicFilter = "All"; publicQuery = ""; $("pubSearch").value = "";
  renderPublic();
}
function renderSymptoms() {
  $("symptomGrid").innerHTML = SYMPTOMS.map((s) => `<button class="symptom ${s.id === publicSymptom ? "active" : ""}" aria-pressed="${s.id === publicSymptom}"
    onclick="chooseSymptom('${s.id}')"><i class="ph ph-${s.icon}"></i>${s.label}</button>`).join("");
  const s = SYMPTOMS.find((x) => x.id === publicSymptom);
  $("symptomResult").innerHTML = s ? `<div class="symptom-result ${s.urgent ? "urgent" : ""}">
      <div><small>Recommended department</small><strong>${esc(s.dept)}</strong><span class="tiny muted">${esc(s.place)}</span></div>
      <p>${esc(s.note)}</p>
      <button class="btn btn-light btn-sm" onclick="chooseSymptom('${s.id}')"><i class="ph ph-x"></i>Clear</button></div>` : "";
}
/** Department cards: show one specialty in the doctors list. */
function showSpecialty(specialty) {
  publicQuery = ""; $("pubSearch").value = "";
  setPublicFilter(specialty);
  document.querySelector(".doctors-head").scrollIntoView({ behavior: "smooth" });
}

let publicQuery = "";
function renderPublic() {
  renderSymptoms();
  $("pubSpecialty").innerHTML = filterOptions().map((sp) => `<option value="${esc(sp)}" ${sp === publicFilter ? "selected" : ""}>${sp === "All" ? "All specialties" : sp === INTL ? "Foreign qualified" : esc(sp)}</option>`).join("");
  $("publicFilters").innerHTML = filterOptions().map((sp) =>
    `<button role="tab" aria-selected="${sp === publicFilter}" class="${sp === publicFilter ? "active" : ""} ${sp === INTL ? "tab-intl" : ""}" onclick="setPublicFilter('${esc(sp)}')">${sp === INTL ? `<i class="ph ph-globe-simple"></i>` : ""}${esc(filterLabel(sp))}</button>`).join("");
  const list = publicSymptom ? symptomDoctors(publicSymptom) : findDoctors(publicFilter, publicQuery);
  const where = publicSymptom ? ` for ${SYMPTOMS.find((x) => x.id === publicSymptom).label.toLowerCase()}` : publicFilter === "All" ? "" : publicFilter === INTL ? " with foreign qualifications or international experience" : " in " + publicFilter;
  $("publicCount").textContent = `${list.length} ${list.length === 1 ? "doctor" : "doctors"}${where}${publicQuery ? ` matching "${publicQuery}"` : ""}`;
  $("publicDoctors").innerHTML = list.map((d) => doctorRowHTML(d)).join("") || `<p class="empty">No doctor matches your search.</p>`;
  revealOnScroll(".doctor-row");
  moveInk("filters");
}
/** Search bar on the public page: specialty + name, specialty, degree or training keyword. */
function searchDoctors() {
  publicSymptom = null;
  publicFilter = $("pubSpecialty").value;
  publicQuery = $("pubSearch").value.trim();
  renderPublic();
  document.querySelector(".doctors-head").scrollIntoView({ behavior: "smooth" });
}
function setPublicFilter(s) { publicSymptom = null; publicFilter = s; renderPublic(); }
function toggleMobileNav() { $("navLinks").classList.toggle("open"); }

/* ---------------------------------------------------------------------
   LIVE OPD DISPLAY — token numbers being called in each room.
   Tokens are stored in localStorage (OPD_KEY), so a waiting-room screen
   open in a second browser tab updates when a doctor clicks "Call In".
   Demo feed: while the board is on screen, opdTick() also calls tokens
   by itself so the display moves. Only token numbers are shown, never names.
   --------------------------------------------------------------------- */
const OPD_KEY = "shifacare_opd";
const OPD_ROOMS = ["DR-04", "DR-01", "DR-02", "DR-03", "DR-05", "DR-07", "DR-08", "DR-06"];   // Room 01, Room 02, ...
const OPD_START = { "DR-04": [14, 21], "DR-01": [9, 16], "DR-02": [22, 31], "DR-03": [17, 23],       // [now serving, last token issued]
                    "DR-05": [6, 10], "DR-07": [4, 9], "DR-08": [11, 18] };
const OPD_MINUTES = 10;        // average consultation time used for the waiting estimate
let opd = null;

function loadOpd() {
  try { opd = JSON.parse(localStorage.getItem(OPD_KEY)); } catch { opd = null; }
  if (!opd || opd.date !== todayStr()) opd = { date: todayStr(), rooms: {}, last: null };     // tokens restart every day
  db.doctors.forEach((d) => {
    if (opd.rooms[d.id]) return;
    const [now, issued] = OPD_START[d.id] || [1, 5];
    opd.rooms[d.id] = { now, issued };
  });
}
function saveOpd() { localStorage.setItem(OPD_KEY, JSON.stringify(opd)); }
/** Rooms in display order. Doctors added later by the Admin get the next room number. */
function opdRooms() {
  const ids = [...OPD_ROOMS.filter(getDoctor), ...db.doctors.map((d) => d.id).filter((id) => !OPD_ROOMS.includes(id))];
  const closed = !db.doctors.some((d) => d.status !== "On Leave" && worksOn(d, todayStr()));    // e.g. Sunday: show a sample session
  return ids.map((id, i) => {
    const doctor = getDoctor(id);
    const state = doctor.status === "On Leave" ? "On leave" : !closed && !worksOn(doctor, todayStr()) ? "Not in clinic today" : "";
    return { id, doctor, room: String(i + 1).padStart(2, "0"), state, closed, ...opd.rooms[id] };
  });
}
/** Calls the next token for one doctor and returns it (null when nobody is waiting). */
function opdCallNext(doctorId) {
  loadOpd();
  const r = opd.rooms[doctorId];
  if (r.now >= r.issued) return null;
  r.now++;
  opd.last = { id: doctorId, token: r.now };
  saveOpd(); renderOpd();
  return r.now;
}
function opdBoardHTML() {
  const rooms = opdRooms();
  const last = opd.last && rooms.find((r) => r.id === opd.last.id);
  return `<div class="opd-board">
    <div class="opd-head"><span class="opd-live">Now calling</span>
      <strong>${last ? `Token #${opd.last.token}, Room ${last.room}` : "Please wait for your token"}</strong>
      <span class="opd-clock num">${new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</span></div>
    ${rooms.map((r) => `<div class="opd-row ${r.state ? "off" : ""} ${last && last.id === r.id && !r.state ? "called" : ""}">
      <span class="opd-room">Room <b class="num">${r.room}</b></span>
      <span class="opd-doc">${portrait(r.doctor, 36)}<span><b>${esc(r.doctor.name)}</b><small>${esc(r.doctor.specialty)}</small></span></span>
      ${r.state ? `<span class="opd-state">${r.state}</span>` : `
      <span class="opd-now"><small>Now serving</small><b class="num">Token #${r.now}</b></span>
      <span class="opd-next"><small>Next</small><b class="num">${r.now < r.issued ? "#" + (r.now + 1) : "—"}</b></span>
      <span class="opd-wait"><small>Waiting</small><b class="num">${r.issued - r.now}</b></span>`}</div>`).join("")}
    <p class="opd-foot">${rooms[0]?.closed ? "OPD is closed today. This is a sample session. " : ""}Demonstration feed: tokens move automatically, and also when a doctor calls a patient in.</p>
  </div>`;
}
function opdVisible(el) { return el.getClientRects().length > 0 && !el.closest(".modal-backdrop:not(.open)"); }
function renderOpd() {
  document.querySelectorAll("[data-opd]").forEach((el) => { if (opdVisible(el)) el.innerHTML = opdBoardHTML(); });
  if ($("opdToken").value) trackToken();
}
/** Demo feed: runs every few seconds, only while a board is on screen. */
function opdTick() {
  if (document.hidden || ![...document.querySelectorAll("[data-opd]")].some(opdVisible)) return;
  loadOpd();
  const active = opdRooms().filter((r) => !r.state);
  if (!active.length) return;
  const anyOf = (list) => list[Math.floor(Math.random() * list.length)].id;
  if (Math.random() < 0.6) { opd.rooms[anyOf(active)].issued++; saveOpd(); }        // a new patient takes a token
  const ready = active.filter((r) => opd.rooms[r.id].now < opd.rooms[r.id].issued);
  if (ready.length) opdCallNext(anyOf(ready)); else renderOpd();
}
function openOpdBoard() {
  loadOpd();
  openModal(`<h2>Waiting room display</h2><div data-opd class="opd-large"></div>`, 1040);
  renderOpd();
}
/** "Check your turn": how many patients are ahead and the approximate wait. */
function trackToken(doctorChanged = false) {
  const token = +$("opdToken").value, r = opdRooms().find((x) => x.id === $("opdDoctor").value);
  if (!r || !token) { $("opdAnswer").textContent = doctorChanged ? "" : "Enter the token number printed on your slip."; return; }
  const ahead = token - r.now - 1;
  $("opdAnswer").textContent = r.state ? `${r.doctor.name}: ${r.state.toLowerCase()}.`
    : token === r.now ? `It is your turn. Please go to Room ${r.room}.`
    : token < r.now ? `Token #${token} has already been called. Please speak to reception.`
    : token > r.issued ? `Token #${token} has not been issued yet for ${r.doctor.name}.`
    : ahead === 0 ? `You are next for Room ${r.room}. Please stay close.`
    : `${ahead} ${ahead === 1 ? "patient" : "patients"} ahead of you for Room ${r.room}. About ${(ahead + 1) * OPD_MINUTES} minutes.`;
}
function initOpd() {
  loadOpd();
  $("opdDoctor").innerHTML = opdRooms().map((r) => `<option value="${r.id}">Room ${r.room}, ${esc(r.doctor.name)}</option>`).join("");
  renderOpd();
  setInterval(opdTick, 7000);
}

/* ---------------------------------------------------------------------
   MOTION — scroll entrances, sliding tab marker, page fades.
   People who ask their device for reduced motion get none of it.
   --------------------------------------------------------------------- */
const CALM = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const REVEAL_ITEMS = ".section-head, .symptom, .tabs-line, .doctor-row, .opd-layout, .dept-card, .dept-table, .visit-grid > div";
const revealObserver = CALM || !("IntersectionObserver" in window) ? null : new IntersectionObserver((entries) => {
  entries.filter((e) => e.isIntersecting).forEach((e, i) => {
    revealObserver.unobserve(e.target);
    e.target.style.setProperty("--delay", Math.min(i * 0.05, 0.4) + "s");      // items that appear together follow each other
    e.target.classList.add("in");
    e.target.addEventListener("animationend", (ev) => { if (ev.target === e.target) e.target.classList.remove("reveal", "in"); });   // hover effects take over
  });
}, { rootMargin: "0px 0px -40px 0px" });
/** Hides the website's blocks and lets each one glide in when it is scrolled into view. */
function revealOnScroll(items = REVEAL_ITEMS) {
  if (!revealObserver) return;
  document.querySelectorAll("#publicSite :is(" + items + ")").forEach((el) => { el.classList.add("reveal"); revealObserver.observe(el); });
}
/** Restarts a CSS entrance class on an element. */
function playMotion(el, name) {
  el.classList.remove("enter", "swap", "fade-in");
  void el.offsetWidth;                                   // the browser must notice the removal to play it again
  el.classList.add(name);
  clearTimeout(el.motionTimer);
  el.motionTimer = setTimeout(() => el.classList.remove(name), 1000);
}

/* Sliding marker under the active tab. Lists are redrawn on every click, so the
   last position is remembered by name and the marker starts from there. */
const INK_LISTS = { filters: "#publicFilters", patientFilters: "#view .tabs-line", sections: "#view .subtabs", roles: "#roleSwitch", login: "#roleTabs", side: "#sideNav" };
const inkAt = {};
function moveInk(name, slide = true) {
  const list = document.querySelector(INK_LISTS[name]), active = list && list.querySelector("button.active");
  if (!active || !active.offsetWidth) return;
  let ink = list.querySelector(".tab-ink");
  if (!ink) { ink = document.createElement("span"); ink.className = "tab-ink"; ink.setAttribute("aria-hidden", "true"); list.appendChild(ink); list.classList.add("has-ink"); }
  const place = (b) => { ink.style.transform = `translate(${b.x}px, ${b.y}px)`; ink.style.width = b.w + "px"; ink.style.height = b.h + "px"; };
  const next = { x: active.offsetLeft, y: active.offsetTop, w: active.offsetWidth, h: active.offsetHeight };
  ink.classList.add("still");
  place(slide && inkAt[name] ? inkAt[name] : next);      // start from the old tab without moving
  void ink.offsetWidth;
  ink.classList.remove("still");
  place(next);                                           // then slide to the new one
  inkAt[name] = next;
}
function placeInks() { Object.keys(INK_LISTS).forEach((name) => moveInk(name, false)); }

/* ---------------------------------------------------------------------
   LIGHT / DARK THEME
   The colours live in CSS variables (style.css, :root and [data-theme="dark"]).
   Switching theme only changes ONE attribute on <html>; CSS does the rest.
   The choice is saved in localStorage so it is remembered next visit.
   (A tiny script in index.html <head> applies it before the page paints.)
   --------------------------------------------------------------------- */
const THEME_KEY = "shifacare_theme";

// Lucide-style outline icons, 1.5px stroke, drawn with SVG (no emoji, no image file)
const SUN_SVG = `<svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`;
const MOON_SVG = `<svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`;

function currentTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  // Update every toggle button's tooltip / screen-reader label
  document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
    const next = theme === "dark" ? "light" : "dark";
    btn.setAttribute("aria-label", `Switch to ${next} theme`);
    btn.title = `Switch to ${next} theme`;
  });
}

function toggleTheme() {
  const next = currentTheme() === "dark" ? "light" : "dark";
  // Brief class that turns on colour transitions, so the switch fades smoothly
  document.documentElement.classList.add("theme-switching");
  applyTheme(next);
  try { localStorage.setItem(THEME_KEY, next); } catch { /* storage blocked: still works this visit */ }
  setTimeout(() => document.documentElement.classList.remove("theme-switching"), 350);
}

function initTheme() {
  document.querySelectorAll("[data-theme-toggle]").forEach((btn) => { btn.innerHTML = SUN_SVG + MOON_SVG; });
  applyTheme(currentTheme());
}

/**
 * "Book Appointment" on a doctor card.
 * Patient → booking form with this doctor pre-selected.
 * Receptionist → scheduling screen with this doctor pre-selected.
 * Everyone else → the booking drawer. Visitors sign in when they confirm.
 */
let pendingBooking = null;      // choices made before signing in: { doctorId, date, time, reason }
function bookWithDoctor(doctorId) {
  if (session && session.role === "receptionist") enterApp("appointments", { doctorId });
  else openBookingDrawer(doctorId);
}

/* =====================================================================
   6. LOGIN / LOGOUT
   ===================================================================== */
let loginRole = "admin";
const DEMO_ACCOUNTS = {
  admin:        ["admin@shifacare.pk", "admin123"],
  doctor:       ["ayesha.siddiqui@shifacare.pk", "doctor123"],
  receptionist: ["reception@shifacare.pk", "reception123"],
  patient:      ["ali.raza@example.com", "patient123"]
};

function openLogin(role, hint) {
  if (session && !role) { enterApp(); return; }         // already logged in → go to dashboard
  selectLoginRole(role || loginRole);
  $("loginHint").textContent = hint || "Choose your role and sign in.";
  $("loginError").textContent = "";
  $("loginModal").classList.add("open");
  $("navLinks").classList.remove("open");
}
function closeLogin() { $("loginModal").classList.remove("open"); pendingBooking = null; }
function selectLoginRole(role) {
  loginRole = role;
  document.querySelectorAll("#roleTabs button").forEach((b) => b.classList.toggle("active", b.dataset.role === role));
  moveInk("login");
  $("loginEmail").value = DEMO_ACCOUNTS[role][0];       // pre-fill demo email for convenience
  $("loginPassword").value = "";
}

/**
 * Core login check — used by both the form and the demo buttons.
 * Steps: 1) lockout check  2) find user  3) compare password hashes
 *        4) role must match  5) create session + audit log
 */
async function loginUser(email, password, role) {
  email = email.trim().toLowerCase();
  const lock = db.lockouts[email];
  if (lock && lock.until > Date.now()) {
    const secs = Math.ceil((lock.until - Date.now()) / 1000);
    return { ok: false, error: `Account temporarily locked. Try again in ${secs}s.` };
  }
  const user = db.users.find((u) => u.email === email);
  const hash = user ? await hashPassword(password, user.salt) : null;
  if (!user || hash !== user.passwordHash) {
    const rec = db.lockouts[email] || { count: 0, until: 0 };
    rec.count++;
    if (rec.count >= MAX_LOGIN_ATTEMPTS) {
      rec.until = Date.now() + LOCKOUT_SECONDS * 1000; rec.count = 0;
      logAudit("ACCOUNT_LOCKED", `${email} locked for ${LOCKOUT_SECONDS}s (brute-force protection)`, "danger");
    } else {
      logAudit("LOGIN_FAILED", `${email} · wrong credentials (attempt ${rec.count}/${MAX_LOGIN_ATTEMPTS})`, "warn");
    }
    db.lockouts[email] = rec; saveDB();
    // Same message for "no such user" and "wrong password" → attackers cannot guess valid emails
    return { ok: false, error: "Invalid email or password." };
  }
  if (user.role !== role) {
    logAudit("LOGIN_ROLE_MISMATCH", `${email} tried to sign in as ${role}`, "warn");
    return { ok: false, error: `This account is not registered as ${role}. Select the "${user.role}" tab.` };
  }
  delete db.lockouts[email];
  session = { email: user.email, role: user.role, name: user.name, linkedId: user.linkedId, loginAt: Date.now(), lastActive: Date.now() };
  saveSession();
  logAudit("LOGIN", `Successful ${role} login`);
  return { ok: true };
}

async function handleLogin(event) {
  event.preventDefault();
  const result = await loginUser($("loginEmail").value, $("loginPassword").value, loginRole);
  if (!result.ok) { $("loginError").textContent = result.error; return; }
  afterLogin();
}
async function demoLogin(role) {
  if (session) logAudit("LOGOUT", "Switched role via demo button");
  const [email, password] = DEMO_ACCOUNTS[role];
  const result = await loginUser(email, password, role);
  if (!result.ok) { toast(result.error, "error"); return; }
  afterLogin();
}
function afterLogin() {
  const pending = pendingBooking;                       // closeLogin() clears it
  closeLogin();
  closeDrawer();
  toast(`Welcome, ${session.name}!`);
  // Continue a booking that was started on the public page
  if (pending && session.role === "patient") {
    enterApp("findDoctors"); openBookingDrawer(pending.doctorId, pending);
  } else if (pending && session.role === "receptionist") {
    enterApp("appointments", { doctorId: pending.doctorId });
  } else {
    enterApp();
  }
}
function logout(silent = false) {
  if (session && !silent) logAudit("LOGOUT", "User signed out");
  session = null;
  sessionStorage.removeItem(SESSION_KEY);
  goPublic();
  if (!silent) toast("You have been logged out securely.");
}
function goPublic() {
  $("appShell").classList.add("hidden");
  $("publicSite").classList.remove("hidden");
  playMotion($("publicSite"), "fade-in");
  closeModal(); closeDrawer();
  renderPublic(); renderOpd();
  window.scrollTo({ top: 0, behavior: "instant" });
}
async function resetDemoData() {
  if (!(await askConfirm("Reset all data to the original demo sample? Your changes will be lost.", "Reset data"))) return;
  localStorage.removeItem(DB_KEY); localStorage.removeItem(OPD_KEY);
  await seedDatabase();
  loadOpd(); renderOpd();
  if (session) { logAudit("DATA_RESET", "Demo database restored to sample data", "warn"); navigate(currentTab); }
  toast("Demo data restored.");
}

/* =====================================================================
   7. ROUTER  — RBAC applied to navigation
   Each tab lists the permission it needs. The sidebar only shows tabs
   the role may open, AND navigate() checks again (defence in depth:
   even if someone calls navigate('inventory') from the console as a
   patient, it is blocked and logged).
   ===================================================================== */
const ROLE_TABS = {
  admin: [
    { id: "overview",  icon: "chart-line-up", label: "Analytics Overview",   perm: "view_analytics",   render: () => renderAdminOverview() },
    { id: "doctors",   icon: "user-list", label: "Doctor Directory",     perm: "manage_doctors",   render: () => renderAdminDoctors() },
    { id: "inventory", icon: "pill", label: "Medicine Inventory",   perm: "manage_inventory", render: () => renderAdminInventory() },
    { id: "beds",      icon: "bed", label: "Ward & Bed Management", perm: "manage_beds",      render: () => renderBeds() },
    { id: "clinical",  icon: "heartbeat", label: "Clinical Services", perm: "view_clinical",    render: () => renderClinicalTracking() },
    { id: "audit",     icon: "shield-check", label: "Security & Audit Logs", perm: "view_audit",       render: () => renderAdminAudit() },
    { id: "reports",   icon: "file-text", label: "Daily Reports",        perm: "export_reports",   render: () => renderAdminReports() }
  ],
  doctor: [
    { id: "queue",   icon: "list-checks", label: "Today's Queue",          perm: "view_queue",         render: () => renderDoctorQueue() },
    { id: "consult", icon: "stethoscope", label: "Consultation & Rx",      perm: "write_prescription", render: () => renderDoctorConsult() },
    { id: "records", icon: "folder-user", label: "Patient Chart (EHR)",    perm: "view_ehr",           render: () => renderDoctorRecords() },
    { id: "worklist", icon: "test-tube", label: "Lab & Imaging",           perm: "clinical_orders",    render: () => renderWorklist() },
    { id: "surgeries", icon: "first-aid-kit", label: "Surgery & OT",       perm: "clinical_orders",    render: () => renderSurgeries() },
    { id: "emergency", icon: "siren", label: "Emergency Triage",           perm: "emergency_triage",   render: () => renderEmergency() }
  ],
  receptionist: [
    { id: "register",     icon: "user-plus", label: "Register Patient",       perm: "register_patient",     render: () => renderReceptionRegister() },
    { id: "appointments", icon: "calendar-plus", label: "Appointments",           perm: "schedule_appointment", render: () => renderReceptionAppointments() },
    { id: "billing",      icon: "receipt", label: "Billing & Invoices",     perm: "manage_billing",       render: () => renderReceptionBilling() },
    { id: "beds",         icon: "bed", label: "Ward & Bed Management",  perm: "manage_beds",          render: () => renderBeds() },
    { id: "clinical",     icon: "clipboard-text", label: "Clinical Tracking", perm: "track_clinical",   render: () => renderClinicalTracking() },
    { id: "emergency",    icon: "siren", label: "Emergency Triage",        perm: "emergency_triage",     render: () => renderEmergency() },
    { id: "comms",        icon: "chat-circle-text", label: "Communication Hub",      perm: "send_reminders",       render: () => renderReceptionComms() }
  ],
  patient: [
    { id: "myAppointments", icon: "house-line", label: "My Appointments",          perm: "view_own_records", render: () => renderPatientAppointments() },
    { id: "findDoctors",    icon: "magnifying-glass", label: "Find a Doctor",      perm: "book_appointment", render: () => renderPatientDoctors() },
    { id: "myRecords",      icon: "folder-user", label: "My Health Record",          perm: "view_own_records", render: () => renderPatientRecords() },
    { id: "myBills",        icon: "receipt", label: "My Bills",                 perm: "view_own_records", render: () => renderPatientBills() }
  ]
};
let currentTab = null;
let viewParams = {};          // extra info for a tab, e.g. { doctorId: "DR-01" }

function enterApp(tabId, params) {
  playMotion($("appShell"), "fade-in");
  $("publicSite").classList.add("hidden");
  $("appShell").classList.remove("hidden");
  $("userName").textContent = session.name;
  $("userRole").textContent = session.role;
  $("roleLabel").textContent = session.role + " portal";
  $("userAvatar").innerHTML = session.role === "doctor" ? portrait(session.linkedId, 36, false) : initials(session.name);
  $("userAvatar").classList.toggle("has-portrait", session.role === "doctor");
  document.querySelectorAll("#roleSwitch button").forEach((b) => b.classList.toggle("active", b.dataset.role === session.role));
  moveInk("roles");
  delete inkAt.side;                                    // the sidebar is different for each role
  currentTab = null;                                    // so the first tab of the dashboard animates in
  const tabs = ROLE_TABS[session.role];
  $("sideNav").innerHTML = `<div class="nav-label">Workspace</div>` + tabs.map((t) =>
    `<button data-tab="${t.id}" onclick="navigate('${t.id}')"><i class="ph ph-${t.icon}"></i><span>${t.label}</span></button>`).join("");
  navigate(tabId || tabs[0].id, params);
}

function navigate(tabId, params = {}) {
  if (!session) return goPublic();
  const tab = ROLE_TABS[session.role].find((t) => t.id === tabId);
  if (!tab || !can(tab.perm)) {
    logAudit("ACCESS_DENIED", `Role "${session.role}" tried to open "${tabId}"`, "danger");
    $("view").innerHTML = `<div class="card access-denied"><div class="state-icon danger"><i class="ph ph-prohibit"></i></div><h2>Access Denied</h2>
      <p class="muted">Your role (${esc(session.role)}) is not permitted to open this page. This attempt was recorded in the security audit log.</p></div>`;
    return;
  }
  const tabChanged = currentTab !== tabId, sectionChanged = params.section !== viewParams.section,
    patientChanged = params.patientId !== viewParams.patientId;
  currentTab = tabId;
  viewParams = params;
  document.querySelectorAll("#sideNav button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabId));
  $("pageTitle").textContent = tab.label;
  $("sidebar").classList.remove("open");
  $("view").innerHTML = tab.render();
  renderQRCodes($("view"));
  if (tab.afterRender) tab.afterRender();
  afterRenderHooks.splice(0).forEach((fn) => fn());   // run any setup the view requested
  if (tabChanged) {
    showSkeleton();
    playMotion($("view"), "enter");
    playMotion($("pageTitle"), "fade-in");
    delete inkAt.sections; delete inkAt.patientFilters;                // a new page starts with its own tabs
  } else if (sectionChanged) playMotion($("view"), "swap");
  ["side", "sections", "patientFilters"].forEach((name) => moveInk(name));
  if (tabChanged || patientChanged) window.scrollTo({ top: 0, behavior: "instant" });
}
const afterRenderHooks = [];   // views push functions here that must run after HTML is on screen
function toggleSidebar() { $("sidebar").classList.toggle("open"); }

/* =====================================================================
   8. SHARED COMPONENTS
   ===================================================================== */
function statusBadge(status) {
  const map = { Scheduled: "info", Waiting: "warning", "In Consultation": "teal pulse", Completed: "success", Cancelled: "muted",
                Available: "success", Busy: "warning", "On Leave": "muted", Paid: "success", Unpaid: "danger",
                Sent: "info", Delivered: "success", Urgent: "danger pulse", Occupied: "info", "Needs Sanitization": "warning",
                Admitted: "info", Discharged: "muted", Pending: "warning", Ordered: "info", Received: "success",
                "Sample Collected": "warning", Reported: "success", "Pre-op": "warning", "In Theatre": "teal pulse", Recovery: "info",
                Routine: "muted", Emergency: "danger pulse", "Appointment booked": "teal", Active: "success", Superseded: "muted",
                Overdue: "danger", "Due soon": "warning", "Up to date": "success", "Course complete": "success",
                Dispatched: "danger pulse", Returning: "warning", "In Treatment": "teal pulse", Referred: "info", "Patient delivered": "success" };
  return `<span class="badge badge-${map[status] || "muted"}">${esc(status)}</span>`;
}

/** One doctor as a directory row (used on the public page AND in the patient portal). */
function doctorRowHTML(d) {
  const onLeave = d.status === "On Leave", next = nextFreeSlot(d);
  return `
  <article class="doctor-row">
    ${portrait(d, 84)}
    <div class="dr-main">
      <div class="dr-name"><h3>${esc(d.name)}</h3>${d.intlTag ? `<span class="dr-tag"><i class="ph ph-globe-simple"></i>${esc(d.intlTag)}</span>` : ""}</div>
      <div class="dr-spec">${esc(d.specialty)}</div>
      <div class="dr-cred">${esc(d.qualifications)}</div>
      ${d.intlNote ? `<div class="dr-intl">${esc(d.intlNote)}</div>` : ""}
      <div class="dr-meta"><span>PMDC Reg. No. <span class="num">${esc(d.pmdc || "—")}</span></span><span>${d.experience} years in practice</span>
        <span><i class="ph-fill ph-star star"></i> <span class="num">${Number(d.rating).toFixed(1)}</span> (${d.reviews} patient reviews)</span></div>
    </div>
    <dl class="dr-facts">
      <div><dt>Clinic timings</dt><dd>${esc(d.timings.replace(" · ", ", "))}</dd></div>
      <div><dt>Consultation fee</dt><dd class="num">${pkr(d.fee)}</dd></div>
      ${next ? `<div><dt>Next available</dt><dd class="num">${next.date === todayStr() ? "Today" : next.date === todayStr(1) ? "Tomorrow" : fmtDate(next.date)}, ${fmtTime(next.time)}</dd></div>` : ""}
    </dl>
    <div class="dr-action">
      ${onLeave ? `<span class="badge badge-muted">On leave</span>` : `<button class="btn btn-primary btn-sm" onclick="bookWithDoctor('${d.id}')">Book appointment</button>`}
    </div>
  </article>`;
}

/* ---------- Generic modal ---------- */
function openModal(html, maxWidth = 640) {
  $("modalContent").innerHTML = html;
  renderQRCodes($("modalContent"));                  // draws any QR codes in the window
  $("genericModalBox").style.maxWidth = maxWidth + "px";
  $("genericModal").classList.add("open");
}
function closeModal() { $("genericModal").classList.remove("open"); }

/* ---------- Slide-over drawer ---------- */
let drawerReturnFocus = null;
function openDrawer(html) {
  if (!$("drawer").classList.contains("open")) drawerReturnFocus = document.activeElement;
  $("drawerContent").innerHTML = html;
  $("drawer").classList.add("open");
  document.body.classList.add("drawer-open");            // stops the page behind from scrolling
  $("drawer").querySelector(".drawer").focus({ preventScroll: true });
}
function closeDrawer() {
  if (!$("drawer").classList.contains("open")) return;
  $("drawer").classList.remove("open");
  document.body.classList.remove("drawer-open");
  if (drawerReturnFocus && drawerReturnFocus.isConnected) drawerReturnFocus.focus({ preventScroll: true });
}
/** Keeps the Tab key inside the drawer while it is open. */
function trapDrawerFocus(e) {
  if (e.key !== "Tab" || !$("drawer").classList.contains("open") || document.querySelector(".modal-backdrop.open")) return;
  const items = [...$("drawerContent").querySelectorAll("button:not(:disabled), input:not([type=hidden])")];
  const first = items[0], last = items.at(-1), now = document.activeElement;
  if (!$("drawerContent").contains(now)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && now === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && now === last) { e.preventDefault(); first.focus(); }
}

/** Styled replacement for the browser's confirm(). Usage: if (!(await askConfirm("..."))) return; */
function askConfirm(message, yes = "Yes, continue") {
  return new Promise((resolve) => {
    const box = document.createElement("div");
    box.className = "modal-backdrop confirm-backdrop";
    box.innerHTML = `<div class="modal" role="alertdialog" aria-modal="true" aria-label="Please confirm"><p>${esc(message)}</p>
      <div class="row confirm-actions"><button class="btn btn-light" data-no>Go back</button><button class="btn btn-primary" data-yes>${esc(yes)}</button></div></div>`;
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); done(false); } };
    const done = (answer) => { document.removeEventListener("keydown", onKey, true); box.remove(); resolve(answer); };
    box.onclick = (e) => {
      if (e.target === box || e.target.closest("[data-no]")) done(false);
      else if (e.target.closest("[data-yes]")) done(true);
    };
    document.addEventListener("keydown", onKey, true);
    document.body.appendChild(box);
    void box.offsetWidth;                                 // the browser draws the closed state first, so opening can animate
    box.classList.add("open");
    box.querySelector("[data-no]").focus();
  });
}

/** Grey placeholder blocks shown for a moment while a new tab settles in. */
function showSkeleton() {
  document.querySelectorAll(".skeleton-layer").forEach((el) => el.remove());
  const layer = document.createElement("div");
  layer.className = "skeleton-layer";
  layer.setAttribute("aria-hidden", "true");
  layer.innerHTML = `<div class="sk-row">${`<div class="sk sk-tile"></div>`.repeat(4)}</div><div class="sk sk-title"></div>${`<div class="sk sk-line"></div>`.repeat(6)}`;
  $("viewWrap").appendChild(layer);
  setTimeout(() => layer.classList.add("done"), 260);
  setTimeout(() => layer.remove(), 560);
}

/* ---------- Printable documents (prescription, receipt, report) ---------- */
let currentDoc = null;    // { filename, text } for the Download button
function showDocument(innerHTML, filename, text, verifyPayload = "") {
  currentDoc = { filename, text, verifyPayload };
  openModal(`
    <div id="printArea">${innerHTML}</div>
    <div class="row mt no-print">
      <button class="btn btn-primary" onclick="window.print()"><i class="ph ph-printer"></i>Print / Save as PDF</button>
      <button class="btn btn-light" onclick="downloadFile(currentDoc.filename, currentDoc.text)"><i class="ph ph-download-simple"></i>Download (.txt)</button>
      ${verifyPayload ? `<button class="btn btn-light" onclick="openVerifyModal(currentDoc.verifyPayload)"><i class="ph ph-seal-check"></i>Verify QR</button>` : ""}
    </div>`, 720);
}
function docHeader(title, rightHTML) {
  return `<div class="doc-header">
    <div><div class="brand"><span class="brand-logo"><i class="ph-fill ph-first-aid"></i></span><span>ShifaCare<small>Community Clinic · Johar Town, Lahore · 042-3555-0100</small></span></div></div>
    <div style="text-align:right"><strong>${title}</strong><br><span class="tiny">${rightHTML}</span></div></div>`;
}

function openPrescription(rxId) {
  const rx = findById("prescriptions", rxId);
  if (!rx) return;
  // DATA PRIVACY: a patient may open only their OWN prescription
  if (session.role === "patient" && rx.patientId !== session.linkedId) return guard("other_patient_record", "another patient's prescription");
  const p = getPatient(rx.patientId), d = getDoctor(rx.doctorId);
  logAudit("VIEW_PRESCRIPTION", `${rx.id} of ${p.id}`);
  const html = `<div class="doc-paper">
    ${docHeader("PRESCRIPTION", `${rx.id} · ${fmtDate(rx.date)}`)}
    <div class="row space-between"><div><strong>${esc(p.name)}</strong> (${p.id})<br><span class="tiny">${p.age} yrs · ${esc(p.gender)} · Blood ${esc(p.bloodGroup)} · Allergies: ${esc(p.allergies)}</span></div>
      <div style="text-align:right"><strong>${esc(d.name)}</strong><br><span class="tiny">${esc(d.qualifications)}</span></div></div>
    <p class="mt"><strong>Diagnosis:</strong> ${esc(rx.diagnosis)}</p>
    <table class="mt"><thead><tr><th>#</th><th>Medicine</th><th>Dose</th><th>Frequency</th><th>Duration</th><th>Qty</th></tr></thead><tbody>
      ${rx.items.map((i, n) => `<tr><td>${n + 1}</td><td>${esc(i.name)}</td><td>${esc(i.dose || "1 tab")}</td><td>${esc(i.dosage)}</td><td>${i.days} days</td><td>${i.qty}</td></tr>`).join("") || `<tr><td colspan="6" class="empty">No medicines prescribed</td></tr>`}
    </tbody></table>
    ${rx.labs && rx.labs.length ? `<p class="mt"><strong>Investigations ordered:</strong> ${rx.labs.map((l) => esc(l.test)).join(", ")}</p>` : ""}
    ${rx.notes ? `<p class="mt"><strong>Advice:</strong> ${esc(rx.notes)}</p>` : ""}
    <div class="doc-verify mt"><p class="tiny muted">Dosage key: 1+0+1 = morning + night · SOS = only when needed. Digitally generated by ShifaCare EHR.
      Pharmacies can scan the QR code to confirm this prescription is genuine.</p>${qrBlock("RX", rx)}</div>
  </div>`;
  showDocument(html, `${rx.id}_${p.name.replace(/\s+/g, "_")}.txt`, prescriptionText(rx), qrPayload("RX", rx));
}
function prescriptionText(rx) {
  const p = getPatient(rx.patientId), d = getDoctor(rx.doctorId);
  return [`SHIFACARE COMMUNITY CLINIC — DIGITAL PRESCRIPTION`, `Prescription: ${rx.id}    Date: ${fmtDate(rx.date)}`,
    `Patient: ${p.name} (${p.id}), ${p.age} yrs, ${p.gender}, Blood ${p.bloodGroup}`, `Allergies: ${p.allergies}`,
    `Doctor: ${d.name} — ${d.qualifications}`, ``, `Diagnosis: ${rx.diagnosis}`, ``, `Medicines:`,
    ...rx.items.map((i, n) => `  ${n + 1}. ${i.name} — ${i.dose || "1 tab"}, ${i.dosage}, for ${i.days} days (qty ${i.qty})`),
    ``, `Lab tests: ${(rx.labs || []).map((l) => l.test).join(", ") || "-"}`, `Advice: ${rx.notes || "-"}`, ``, `Verification (QR): ${qrPayload("RX", rx)}`].join("\n");
}

function openReceipt(billId) {
  const b = findById("bills", billId);
  if (!b) return;
  if (session.role === "patient" && b.patientId !== session.linkedId) return guard("other_patient_record", "another patient's bill");
  const p = getPatient(b.patientId);
  logAudit("VIEW_BILL", `${b.id} of ${p.id}`);
  const html = `<div class="doc-paper">
    ${docHeader("INVOICE / RECEIPT", `${b.id} · ${fmtDate(b.date)}`)}
    <p><strong>Billed to:</strong> ${esc(p.name)} (${p.id}) · ${esc(p.phone)}</p>
    <table class="mt"><thead><tr><th>Item</th><th>Qty</th><th>Unit Price</th><th>Amount</th></tr></thead><tbody>
      ${b.items.map((i) => `<tr><td>${esc(i.desc)}</td><td>${i.qty}</td><td>${pkr(i.price)}</td><td>${pkr(i.qty * i.price)}</td></tr>`).join("")}
      <tr class="total-row"><td colspan="3">TOTAL</td><td>${pkr(b.total)}</td></tr>
    </tbody></table>
    ${breakdownHTML(b.items)}
    <p class="mt">Status: ${statusBadge(b.status)} · Payment method: <strong>${esc(b.method)}</strong></p>
    <p class="tiny muted mt">Thank you for choosing ShifaCare. This is a computer-generated receipt.</p>
  </div>`;
  const text = [`SHIFACARE COMMUNITY CLINIC — RECEIPT ${b.id}`, `Date: ${fmtDate(b.date)}`, `Patient: ${p.name} (${p.id})`, ``,
    ...b.items.map((i) => `${i.desc}  x${i.qty}  @ ${pkr(i.price)}  = ${pkr(i.qty * i.price)}`), ``,
    `TOTAL: ${pkr(b.total)}  [${b.status} · ${b.method}]`].join("\n");
  showDocument(html, `${b.id}.txt`, text);
}

/* ---------- Electronic Health Record (EHR) view ---------- */
function ehrHTML(patientId) {
  const p = getPatient(patientId);
  const history = db.prescriptions.filter((r) => r.patientId === patientId).sort((a, b) => b.date.localeCompare(a.date));
  const visits = db.appointments.filter((a) => a.patientId === patientId && a.status === "Completed").length;
  const hasAllergy = p.allergies && p.allergies.toLowerCase() !== "none";
  const lv = latestVitals(patientId);
  const pendingLabs = db.labOrders.filter((o) => o.patientId === patientId && o.status !== "Completed").length;
  const abnormal = db.labOrders.filter((o) => o.patientId === patientId && labAbnormal(o).length).sort((a, b) => b.completedOn.localeCompare(a.completedOn))[0];
  return `
    <div class="ehr-head">${patientAvatar(p, "lg")}
      <div><h3 style="margin:0">${esc(p.name)}</h3><span class="muted tiny">${p.id} · CNIC ${maskCNIC(p.cnic)} · ${esc(p.phone)}</span></div></div>
    ${hasAllergy ? `<div class="allergy-alert"><i class="ph ph-warning"></i>ALLERGIES: ${esc(p.allergies)}</div>` : ""}
    <div class="ehr-grid">
      <div><strong>${esc(p.bloodGroup)}</strong>Blood group</div>
      <div><strong>${p.age} yrs</strong>${esc(p.gender)}</div>
      <div><strong>${visits}</strong>Completed visits</div>
      <div><strong>${lv?.bmi ?? "—"}</strong>BMI ${lv?.bmi ? `(${bmiCategory(lv.bmi)})` : ""}</div>
    </div>
    <div class="facts compact">
      <div class="fact"><i class="ph ph-heartbeat"></i><div><small>Chronic conditions</small><strong>${esc(p.chronicConditions || "None recorded")}</strong></div></div>
      <div class="fact"><i class="ph ph-users-three"></i><div><small>Family history</small><strong>${esc(p.familyHistory || "Not recorded")}</strong></div></div>
    </div>
    ${abnormal ? `<div class="rule-note"><i class="ph ph-test-tube"></i><span>Last abnormal lab: ${esc(LAB_PANELS[abnormal.panel].name)} (${fmtDate(abnormal.completedOn)}) — ${labAbnormal(abnormal).map((pr) => `${esc(pr.name)} ${abnormal.results[pr.key]} ${esc(pr.unit)}`).join(", ")}</span></div>` : ""}
    ${pendingLabs ? `<p class="tiny muted">${pendingLabs} lab test(s) awaiting results.</p>` : ""}
    <h4 style="margin:.8rem 0 .6rem">Vital signs over recent visits</h4>
    ${trendChartHTML(p.id, "bp", true)}
    <h4 style="margin:.4rem 0 .6rem">Past visits & prescriptions</h4>
    <div class="timeline">
      ${history.slice(0, 3).map((r) => `<div><strong>${fmtDate(r.date)}</strong> · ${esc(getDoctor(r.doctorId)?.name || "")}<br>
        ${esc(r.diagnosis)}<br><span class="muted tiny">${r.items.map((i) => esc(i.name) + " (" + esc(i.dosage) + ")").join(", ") || "No medicines"}</span>
        <br><button class="btn btn-light btn-sm" style="margin-top:.3rem" onclick="openPrescription('${r.id}')"><i class="ph ph-prescription"></i>View Rx</button></div>`).join("")
        || `<div class="muted">No previous visits recorded.</div>`}
    </div>
    ${can("view_ehr") ? `<button class="btn btn-outline btn-sm mt" onclick="openChart('${p.id}')"><i class="ph ph-folder-open"></i>Open full chart (labs, imaging, vaccines…)</button>` : ""}`;
}

/* ---------- Time-slot picker (shared by patient booking + receptionist) ---------- */
/** Slots inside the doctor's clinic hours, e.g. "2 PM – 5 PM" → 14:00 to 16:30. */
function clinicSlots(doc) {
  const m = String(doc.timings || "").match(/(\d{1,2})(?::(\d\d))?\s*(AM|PM)\s*[–-]\s*(\d{1,2})(?::(\d\d))?\s*(AM|PM)/i);
  if (!m) return TIME_SLOTS;
  const minutes = (h, min, ap) => ((+h % 12) + (ap.toUpperCase() === "PM" ? 12 : 0)) * 60 + +(min || 0);
  const from = minutes(m[1], m[2], m[3]), to = minutes(m[4], m[5], m[6]);
  const list = TIME_SLOTS.filter((t) => { const [h, min] = t.split(":").map(Number); return h * 60 + min >= from && h * 60 + min < to; });
  return list.length ? list : TIME_SLOTS;
}
function isPast(date, time) { return new Date(`${date}T${time}:00`) <= new Date(); }
/** First free slot in the next 14 days, or null (on leave / fully booked). */
function nextFreeSlot(doc) {
  if (doc.status === "On Leave") return null;
  for (let i = 0; i < 14; i++) {
    const date = todayStr(i);
    if (!worksOn(doc, date)) continue;
    const time = clinicSlots(doc).find((t) => !isPast(date, t) && !db.appointments.some((a) => a.doctorId === doc.id && a.date === date && a.time === t && a.status !== "Cancelled"));
    if (time) return { date, time };
  }
  return null;
}
function slotsHTML(prefix, doctorId, date) {
  if (!doctorId || !date) return `<p class="tiny muted">Select a doctor and date to see free slots.</p>`;
  const doc = getDoctor(doctorId);
  // RULE: no bookings while on leave or on the doctor's off-duty days
  if (doc.status === "On Leave") return `<div class="rule-note"><i class="ph ph-calendar-x"></i><span>${esc(doc.name)} is on leave. Bookings are blocked.</span></div>`;
  if (!worksOn(doc, date)) return `<div class="rule-note"><i class="ph ph-calendar-x"></i><span>${esc(offDutyMessage(doc, date))} Please choose another date.</span></div>`;
  const booked = db.appointments.filter((a) => a.doctorId === doctorId && a.date === date && a.status !== "Cancelled").map((a) => a.time);
  const slotButton = (t) => {
    // Booked slots stay clickable so the double-booking rule can be demonstrated (it blocks and logs the attempt)
    if (booked.includes(t)) return `<button type="button" class="slot taken" title="Already booked" onclick="slotTaken('${doctorId}','${date}','${t}')">${fmtTime(t)}</button>`;
    const past = isPast(date, t);
    return `<button type="button" class="slot" data-time="${t}" ${past ? "disabled" : ""} title="${past ? "Time passed" : "Available"}"
      onclick="pickSlot('${prefix}','${t}',this)">${fmtTime(t)}</button>`;
  };
  const group = (label, list) => (list.length ? `<p class="slot-label">${label}</p><div class="slot-grid">${list.map(slotButton).join("")}</div>` : "");
  const all = clinicSlots(doc);
  return `<div class="slot-groups">${group("Morning", all.filter((t) => t < "12:00"))}${group("Afternoon", all.filter((t) => t >= "12:00"))}</div>`;
}
/** userAction = true when the user changed doctor/date (then off-duty days are logged as a blocked rule). */
function refreshSlots(prefix, userAction = false) {
  $(prefix + "Time").value = "";
  const doctorId = $(prefix + "Doctor").value, date = $(prefix + "Date").value;
  $(prefix + "Slots").innerHTML = slotsHTML(prefix, doctorId, date);
  const doc = getDoctor(doctorId);
  if (userAction && doc && date && doc.status !== "On Leave" && !worksOn(doc, date)) {
    logRule("Appointments", "Off-duty day booking blocked", offDutyMessage(doc, date), "blocked");
  }
  if (prefix === "bk") updateBookingSummary();
}
/** RULE: one patient per doctor per time slot. */
function slotTaken(doctorId, date, time) {
  const doc = getDoctor(doctorId);
  const existing = db.appointments.find((a) => a.doctorId === doctorId && a.date === date && a.time === time && a.status !== "Cancelled");
  logRule("Appointments", "Double booking blocked", `${doc.name} already has ${existing ? existing.id : "a patient"} on ${fmtDate(date)} at ${fmtTime(time)}`, "blocked");
  toast(`Double booking blocked: ${doc.name} is already booked at ${fmtTime(time)}.`, "error");
}
function pickSlot(prefix, time, btn) {
  $(prefix + "Time").value = time;
  btn.closest(".slot-groups").querySelectorAll(".slot").forEach((s) => s.classList.remove("active"));
  btn.classList.add("active");
  if (prefix === "bk") updateBookingSummary();
}

/**
 * Creates an appointment after validating it (shared by patient + receptionist).
 * Also sends an automatic (simulated) SMS confirmation.
 */
function createAppointment(patientId, doctorId, date, time, reason) {
  const doc = getDoctor(doctorId);
  if (!patientId || !doc || !date || !time) { toast("Please choose patient, doctor, date and time slot.", "error"); return null; }
  if (date < todayStr()) { toast("Cannot book a date in the past.", "error"); return null; }
  if (doc.status === "On Leave") {
    logRule("Appointments", "Booking blocked — doctor on leave", `${doc.name} on ${fmtDate(date)}`, "blocked");
    toast(`${doc.name} is on leave.`, "error"); return null;
  }
  if (!worksOn(doc, date)) {
    logRule("Appointments", "Off-duty day booking blocked", offDutyMessage(doc, date), "blocked");
    toast(offDutyMessage(doc, date), "error"); return null;
  }
  const clash = db.appointments.some((a) => a.doctorId === doctorId && a.date === date && a.time === time && a.status !== "Cancelled");
  if (clash) { slotTaken(doctorId, date, time); return null; }
  const p = getPatient(patientId);
  // RULE: returning to the same doctor within 7 days → discounted follow-up
  const source = followUpSource(patientId, doctorId, date);
  const apt = insertRecord("appointments", { id: nextId("appointments", "APT-"), patientId, doctorId, date, time, reason: reason || "Consultation",
    status: "Scheduled", rated: false, followUp: !!source, vitals: null, priority: "Routine" });
  logAudit("APPOINTMENT_CREATE", `${apt.id}: ${patientId} with ${doctorId} on ${date} ${time}`);
  if (source) {
    logRule("Appointments", "Follow-up visit detected", `${p.name} with ${doc.name}: last visit ${source.id} on ${fmtDate(source.date)} — 50% consultation discount`, "applied");
    toast(`Returning within ${RULES.FOLLOW_UP_DAYS} days: booked as a follow-up (50% consultation discount).`, "warn");
  }
  insertRecord("messages", { id: nextId("messages", "MSG-"), time: new Date().toISOString(), patientId, to: p.phone, channel: "SMS",
    text: `ShifaCare: Dear ${p.name}, your appointment with ${doc.name} is confirmed for ${fmtDate(date)} at ${fmtTime(time)}. Token ${apt.id}.`, status: "Delivered" });
  return apt;
}

/* ---------- Single-series bar chart with horizontal gridlines (CSS only) ----------
   The y-axis uses a "nice" step (1, 2, 2.5 or 5 × a power of ten) so the
   gridline labels are round numbers like Rs 0 / 2k / 4k / 6k / 8k. */
function barChartHTML(points) {    // points = [{label, value}]
  const raw = Math.max(...points.map((p) => p.value), 1) / 4;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw);
  const max = step * 4;
  const short = (v) => (v >= 1000 ? (v / 1000).toLocaleString("en-US", { maximumFractionDigits: 1 }) + "k" : String(v));
  return `<div class="chart" role="img" aria-label="Revenue for the last 7 days">
      <div class="chart-plot">
        ${[0, 1, 2, 3, 4].map((i) => `<div class="gridline" style="bottom:${i * 25}%"><span class="num">${short(step * i)}</span></div>`).join("")}
        <div class="bars">${points.map((p) => `<div class="bar-col"><span class="tip num">${esc(p.label)} · ${pkr(p.value)}</span>
          <div class="bar" style="height:${Math.max(0.6, (p.value / max) * 100)}%"></div></div>`).join("")}</div>
      </div>
      <div class="bar-labels">${points.map((p) => `<span>${esc(p.label)}</span>`).join("")}</div>
    </div>`;
}

/** KPI tile. icon = Phosphor icon name. tone is kept for callers; only "danger" changes the look (red value). */
function statTile(icon, label, value, tone = "teal") {
  return `<div class="stat stat-${tone}"><small><i class="ph ph-${icon}"></i>${label}</small><strong class="num">${value}</strong></div>`;
}
function emptyRow(cols, text) { return `<tr><td colspan="${cols}" class="empty">${text}</td></tr>`; }

/* =====================================================================
   8b. SMART HOSPITAL BUSINESS RULES
   ---------------------------------------------------------------------
   Every automatic check lives here, in one place, so it is easy to explain:
     Appointments    — no double-booking, no off-duty days, 7-day follow-up discount
     Billing         — auto charges, 20% senior discount, no discharge with unpaid bills
     Beds            — only clean, free beds can be assigned; daily bed charges
     Clinical Safety — drug-allergy block, abnormal vitals flagged Urgent
     Data Quality    — valid CNIC format, no duplicate CNIC
     Pharmacy        — no expired medicine, no over-stock prescribing, reorder list
   Each time a rule fires, logRule() records it. The Admin dashboard shows
   these entries live in the "Smart Rules Triggered Log".
   ===================================================================== */
const RULES = {
  FOLLOW_UP_DAYS: 7,          // returning to the same doctor within 7 days = follow-up
  FOLLOW_UP_DISCOUNT: 0.5,    // follow-up visits pay 50% of the consultation fee
  SENIOR_AGE: 60,             // senior citizen: age 60 or above
  SENIOR_DISCOUNT: 0.2,       // 20% off the whole invoice
  REORDER_BELOW: 10,          // fewer than 10 units → auto-added to the reorder list
  BP_SYS: 140, BP_DIA: 90,    // blood pressure above 140/90 mmHg is abnormal
  TEMP_F: 100.4,              // temperature above 100.4 °F is fever
  SPO2: 94                    // oxygen saturation below 94% is low
};
const WARDS = {               // daily bed charge per ward type (PKR)
  General: { rate: 2500,  icon: "bed" },
  Private: { rate: 8000,  icon: "door" },
  ICU:     { rate: 25000, icon: "heartbeat" }
};
/* ---------- Clinical catalogues (used by the clinical modules in section 11c) ---------- */
// Pathology panels: each parameter has a reference range (low / high). Results outside it are flagged.
const LAB_PANELS = {
  CBC:   { name: "CBC (complete blood count)", price: 800, params: [
           { key: "hb",  name: "Haemoglobin",      unit: "g/dL",    low: 12,  high: 17 },
           { key: "wbc", name: "White cell count", unit: "×10⁹/L",  low: 4,   high: 11 },
           { key: "plt", name: "Platelets",        unit: "×10⁹/L",  low: 150, high: 450 }] },
  LIPID: { name: "Lipid profile", price: 1500, params: [
           { key: "tc",  name: "Total cholesterol", unit: "mg/dL", high: 200 },
           { key: "ldl", name: "LDL cholesterol",   unit: "mg/dL", high: 100 },
           { key: "hdl", name: "HDL cholesterol",   unit: "mg/dL", low: 40 },
           { key: "tg",  name: "Triglycerides",     unit: "mg/dL", high: 150 }] },
  HBA1C: { name: "HbA1c (3-month sugar control)", price: 1800, params: [
           { key: "a1c", name: "HbA1c", unit: "%", low: 4, high: 5.6 }] },
  LFT:   { name: "Liver function tests (LFT)", price: 1600, params: [
           { key: "alt", name: "ALT (SGPT)",      unit: "U/L",   low: 7,   high: 56 },
           { key: "ast", name: "AST (SGOT)",      unit: "U/L",   low: 10,  high: 40 },
           { key: "bil", name: "Total bilirubin", unit: "mg/dL", low: 0.1, high: 1.2 },
           { key: "alb", name: "Albumin",         unit: "g/dL",  low: 3.5, high: 5 }] },
  FBS:   { name: "Blood sugar (fasting)", price: 300, params: [
           { key: "fbs", name: "Fasting glucose", unit: "mg/dL", low: 70, high: 99 }] }
};
const LAB_TESTS = Object.values(LAB_PANELS).map((p) => [p.name, p.price]);     // [name, price] for billing quick-add
// Radiology: price per modality + common studies offered as one-click orders in the consultation
const MODALITY_PRICE = { "X-Ray": 1800, "Ultrasound": 2500, "CT Scan": 9000, "MRI": 15000 };
const IMAGING_STUDIES = [["X-Ray", "Chest (PA view)"], ["Ultrasound", "Abdomen & pelvis"], ["CT Scan", "Brain (plain)"], ["MRI", "Lumbar spine"]];
const RADIOLOGIST = "Dr. Nida Rehman, FCPS (Radiology)";
// Immunisation schedule: doses in the course, days between doses (gaps) and booster interval
const VACCINES = {
  "Hepatitis B":                { group: "Adult",     doses: 3, gaps: [30, 150], booster: null, price: 600 },
  "Tetanus (Td)":               { group: "Adult",     doses: 1, gaps: [],        booster: 3650, price: 300 },
  "Influenza":                  { group: "Adult",     doses: 1, gaps: [],        booster: 365,  price: 1800 },
  "COVID-19":                   { group: "Adult",     doses: 2, gaps: [28],      booster: 365,  price: 0 },
  "BCG":                        { group: "Pediatric", doses: 1, gaps: [],        booster: null, price: 0 },
  "Pentavalent (DTP-HepB-Hib)": { group: "Pediatric", doses: 3, gaps: [28, 28],  booster: null, price: 0 },
  "Polio (OPV)":                { group: "Pediatric", doses: 3, gaps: [28, 28],  booster: null, price: 0 },
  "Measles-Rubella (MR)":       { group: "Pediatric", doses: 2, gaps: [180],     booster: null, price: 0 },
  "Typhoid conjugate (TCV)":    { group: "Pediatric", doses: 1, gaps: [],        booster: 1095, price: 1200 }
};
// Surgical procedures [name, type] and operation theatres
const PROCEDURES = [["Appendectomy", "Major"], ["Laparoscopic cholecystectomy", "Major"], ["Inguinal hernia repair", "Major"],
  ["Coronary angiography", "Day-case"], ["Cataract extraction", "Day-case"], ["Excision of lipoma", "Minor"], ["Incision & drainage of abscess", "Minor"]];
const THEATRES = ["OT-1 (Main)", "OT-2 (Main)", "Cath Lab", "Minor OT"];
const SURGERY_FLOW = ["Scheduled", "Pre-op", "In Theatre", "Recovery", "Completed"];
const PREOP_CHECKS = { consent: "Informed consent signed", fasting: "Nil by mouth (6 hours)", labs: "Pre-op labs reviewed", anaesthesia: "Anaesthesia assessment done" };
// Clinical nutrition templates (Pakistani meal examples). kcal = default daily calorie target.
const DIET_TEMPLATES = {
  diabetic: { name: "Diabetic (carbohydrate-controlled)", kcal: 1600, macros: "Carbohydrate 45% · Protein 20% · Fat 35% · No added sugar",
    include: ["Whole-wheat or multigrain roti", "Daal, chana, lobia (high fibre)", "Leafy vegetables and salads", "Guava, apple, pear (1 small fruit per serving)"],
    limit: ["White rice (half cup per meal)", "Potatoes and other starchy vegetables", "Full-cream milk"],
    avoid: ["Sugar, mithai, sweetened tea", "Soft drinks and packaged juices", "Paratha, puri and fried snacks"],
    meals: [["Breakfast", "1 multigrain roti, 1 boiled egg, cucumber; tea without sugar"], ["Mid-morning", "1 small guava or apple"],
      ["Lunch", "1 chapati, daal or chicken salan (1 tsp oil), large salad"], ["Evening", "Roasted chana (small handful)"],
      ["Dinner", "Grilled fish or chicken, mixed sabzi, half cup brown rice"]] },
  cardiac: { name: "Cardiac / Low-sodium (DASH)", kcal: 1800, macros: "Sodium under 2 g/day · Saturated fat under 7% · Fibre 25–30 g",
    include: ["Fresh fruit and vegetables (5 servings a day)", "Oats, daal, brown rice", "Fish twice a week, skinless chicken", "Low-fat yoghurt"],
    limit: ["Salt while cooking (no extra salt at the table)", "Red meat (once a week)", "Eggs (3 yolks a week)"],
    avoid: ["Pickles (achar), papad, salted snacks", "Ghee, butter, desi ghee halwa", "Processed meats, nimko, fast food"],
    meals: [["Breakfast", "Oats porridge with skimmed milk, 1 banana"], ["Mid-morning", "Unsalted nuts (6–8 almonds)"],
      ["Lunch", "1 chapati, lauki or tinda sabzi, raita (low-fat)"], ["Evening", "Fruit chaat without chaat masala"],
      ["Dinner", "Baked fish, steamed vegetables, half cup brown rice"]] },
  weight: { name: "Weight management", kcal: 1500, macros: "500 kcal daily deficit · Protein 25% · Target loss 0.5 kg/week",
    include: ["High-protein breakfast (eggs, yoghurt)", "Vegetables filling half of every plate", "8–10 glasses of water", "30 minutes of brisk walking daily"],
    limit: ["Rice and roti portions (1 serving per meal)", "Fruit juices (eat whole fruit instead)", "Cooking oil (3 tsp a day)"],
    avoid: ["Fried food, samosa, pakora", "Bakery items and sweets", "Late-night snacking"],
    meals: [["Breakfast", "2 egg-white omelette with vegetables, 1 small roti"], ["Mid-morning", "1 apple"],
      ["Lunch", "Grilled chicken salad with chickpeas"], ["Evening", "Green tea, roasted makhana"],
      ["Dinner", "Daal soup, sabzi, 1 small chapati"]] },
  protein: { name: "High-protein recovery (post-operative)", kcal: 2200, macros: "Protein 1.5 g/kg/day · Small frequent meals",
    include: ["Eggs, chicken, fish, daal at every meal", "Milk and yoghurt", "Vitamin-C rich fruit (orange, guava) for wound healing"],
    limit: ["Spicy and oily food in the first week", "Caffeine"],
    avoid: ["Alcohol and smoking", "Raw or undercooked meat"],
    meals: [["Breakfast", "Milk dalia, 2 boiled eggs"], ["Mid-morning", "Banana milkshake (no sugar)"],
      ["Lunch", "Chicken soup, khichdi with daal, yoghurt"], ["Evening", "Fruit and a handful of nuts"],
      ["Dinner", "Fish or chicken, soft-cooked vegetables, 1 chapati"]] }
};
const RULE_CATEGORIES = {
  "Appointments": "calendar-check", "Billing": "receipt", "Beds": "bed",
  "Clinical Safety": "first-aid", "Data Quality": "identification-card", "Pharmacy": "pill", "Surgery": "first-aid-kit",
  "Emergency": "siren", "Security": "shield-warning"
};

/** Records that a rule fired. outcome = blocked | flagged | applied | override */
function logRule(category, rule, detail, outcome) {
  const entry = { id: nextId("ruleLogs", "RULE-"), time: new Date().toISOString(), category, rule, detail, outcome,
                  user: session ? session.email : "system" };
  db.ruleLogs.push(entry);
  if (db.ruleLogs.length > 300) db.ruleLogs.shift();      // keep the log a sensible size
  saveDB();
  cloudSync("ruleLogs", entry);
  if (currentTab === "overview" && session && session.role === "admin") refreshRuleLog();
  return entry;
}

/* ---------- Dates ---------- */
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function dayOf(dateStr) { return new Date(dateStr + "T00:00:00").getDay(); }
function daysBetween(from, to) { return Math.round((new Date(to + "T00:00:00") - new Date(from + "T00:00:00")) / 86400000); }

/* ---------- Appointment rules ---------- */
/** Reads a doctor's working days from the schedule text, e.g. "Tue–Sat · 2 PM – 5 PM" → [2,3,4,5,6]. */
function workingDays(doc) {
  const m = String(doc.timings || "").match(/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)\s*[–-]\s*(Sun|Mon|Tue|Wed|Thu|Fri|Sat)/);
  if (!m) return [1, 2, 3, 4, 5, 6];                       // default: Monday to Saturday
  const days = [];
  for (let d = DAY_NAMES.indexOf(m[1]); ; d = (d + 1) % 7) { days.push(d); if (d === DAY_NAMES.indexOf(m[2])) break; }
  return days;
}
function worksOn(doc, date) { return workingDays(doc).includes(dayOf(date)); }
function offDutyMessage(doc, date) {
  const dayName = new Date(date + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long" });
  return `${doc.name} is off duty on ${dayName} (schedule: ${String(doc.timings).split("·")[0].trim()}).`;
}
/** The earlier completed visit that makes this a follow-up (same patient + same doctor, within 7 days), or undefined. */
function followUpSource(patientId, doctorId, date, excludeId) {
  return db.appointments
    .filter((a) => a.id !== excludeId && a.patientId === patientId && a.doctorId === doctorId && a.status === "Completed" &&
                   a.date <= date && daysBetween(a.date, date) <= RULES.FOLLOW_UP_DAYS)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
}

/* ---------- Clinical safety: vital signs ---------- */
/** Returns a list of abnormal readings (empty list = all normal). */
function vitalsFlags(v) {
  if (!v) return [];
  const flags = [];
  if (v.bpSys > RULES.BP_SYS || v.bpDia > RULES.BP_DIA) flags.push(`BP ${v.bpSys}/${v.bpDia} mmHg (> ${RULES.BP_SYS}/${RULES.BP_DIA})`);
  if (v.temp > RULES.TEMP_F) flags.push(`Temp ${v.temp} °F (> ${RULES.TEMP_F})`);
  if (v.spo2 > 0 && v.spo2 < RULES.SPO2) flags.push(`SpO2 ${v.spo2}% (< ${RULES.SPO2})`);
  return flags;
}
/** Vital-sign inputs (used at reception check-in and in the doctor's consultation). */
function vitalsInputsHTML(prefix, v = {}) {
  const val = (k) => (v && v[k] != null ? v[k] : "");
  return `<div class="vitals-grid">
    <label>BP systolic<input id="${prefix}BpSys" type="number" min="50" max="260" placeholder="120" value="${val("bpSys")}" oninput="checkVitals('${prefix}')"></label>
    <label>BP diastolic<input id="${prefix}BpDia" type="number" min="30" max="160" placeholder="80" value="${val("bpDia")}" oninput="checkVitals('${prefix}')"></label>
    <label>Temp (°F)<input id="${prefix}Temp" type="number" step="0.1" min="90" max="110" placeholder="98.6" value="${val("temp")}" oninput="checkVitals('${prefix}')"></label>
    <label>SpO2 (%)<input id="${prefix}Spo2" type="number" min="50" max="100" placeholder="98" value="${val("spo2")}" oninput="checkVitals('${prefix}')"></label>
    <label>Pulse (bpm)<input id="${prefix}Pulse" type="number" min="20" max="250" placeholder="76" value="${val("pulse")}" oninput="checkVitals('${prefix}')"></label>
    <label>Weight (kg)<input id="${prefix}Weight" type="number" step="0.1" min="1" max="300" placeholder="70" value="${val("weight")}" oninput="checkVitals('${prefix}')"></label>
    <label>Height (cm)<input id="${prefix}Height" type="number" min="40" max="230" placeholder="170" value="${val("height")}" oninput="checkVitals('${prefix}')"></label>
    <label>BMI<input id="${prefix}Bmi" readonly tabindex="-1" placeholder="auto" value="${bmiOf(v && v.weight, v && v.height) ?? ""}"></label>
  </div><div id="${prefix}VitalsFlag"></div>`;
}
function readVitals(prefix) {
  const num = (id) => { const x = parseFloat($(prefix + id)?.value); return isNaN(x) ? null : x; };
  const v = { bpSys: num("BpSys"), bpDia: num("BpDia"), temp: num("Temp"), spo2: num("Spo2"), pulse: num("Pulse"), weight: num("Weight"), height: num("Height") };
  // null = nothing measured (height alone is carried over from the record, so it does not count)
  return ["bpSys", "bpDia", "temp", "spo2", "pulse", "weight"].some((k) => v[k] !== null) ? v : null;
}
/** Live check while typing: shows an URGENT banner as soon as a reading is abnormal. */
function checkVitals(prefix) {
  const v = readVitals(prefix);
  if ($(prefix + "Bmi")) { const b = bmiOf(v?.weight, v?.height ?? parseFloat($(prefix + "Height")?.value)); $(prefix + "Bmi").value = b ? `${b} (${bmiCategory(b)})` : ""; }
  const flags = vitalsFlags(v);
  const box = $(prefix + "VitalsFlag");
  if (box) box.innerHTML = flags.length
    ? `<div class="allergy-alert"><i class="ph ph-siren"></i><span>URGENT — abnormal vitals: ${flags.map(esc).join(" · ")}</span></div>` : "";
  return flags;
}
/** Read-only vitals strip; abnormal values are highlighted. */
function vitalsStripHTML(v) {
  if (!v) return `<p class="tiny muted">No vital signs recorded yet.</p>`;
  const bad = { bp: v.bpSys > RULES.BP_SYS || v.bpDia > RULES.BP_DIA, temp: v.temp > RULES.TEMP_F, spo2: v.spo2 > 0 && v.spo2 < RULES.SPO2 };
  const cell = (label, value, isBad) => `<div class="${isBad ? "abnormal" : ""}"><strong class="num">${value ?? "—"}</strong>${label}</div>`;
  return `<div class="ehr-grid vitals-strip">
    ${cell("BP (mmHg)", v.bpSys != null ? `${v.bpSys}/${v.bpDia ?? "—"}` : null, bad.bp)}
    ${cell("Temp (°F)", v.temp, bad.temp)}${cell("SpO2 (%)", v.spo2, bad.spo2)}${cell("Pulse (bpm)", v.pulse, false)}</div>`;
}

/* ---------- Pharmacy: automatic reorder list ---------- */
/** Any medicine with fewer than 10 units is added to the Admin reorder list (once). Restocked items are closed. */
function syncReorderList() {
  db.inventory.forEach((m) => {
    const open = db.reorderList.find((r) => r.medicineId === m.id && r.status !== "Received");
    if (m.stock < RULES.REORDER_BELOW && !open) {
      insertRecord("reorderList", { id: nextId("reorderList", "PO-"), medicineId: m.id, name: m.name, stockWhenFlagged: m.stock,
        suggestedQty: Math.max(m.reorderLevel * 3, 50), addedOn: todayStr(), status: "Pending" });
      logRule("Pharmacy", "Auto-added to reorder list", `${m.name}: only ${m.stock} ${m.unit}(s) left (below ${RULES.REORDER_BELOW})`, "applied");
    } else if (m.stock >= RULES.REORDER_BELOW && open) {
      updateRecord("reorderList", open.id, { status: "Received", receivedOn: todayStr() });
    }
  });
}

/* ---------- Billing helpers ---------- */
/** 20% senior-citizen discount line (age 60+), or null. Calculated on the invoice subtotal. */
function seniorDiscountLine(patient, items) {
  const subtotal = items.reduce((s, i) => s + i.qty * i.price, 0);
  if (!patient || patient.age < RULES.SENIOR_AGE || subtotal <= 0) return null;
  return { desc: `Senior citizen discount (20%, age ${patient.age})`, qty: 1, price: -Math.round(subtotal * RULES.SENIOR_DISCOUNT), type: "discount" };
}
function itemType(i) { return i.type || (/^Consultation/.test(i.desc) ? "consultation" : "medicine"); }
const ITEM_TYPES = { consultation: "Consultation", lab: "Lab tests", radiology: "Imaging", vaccine: "Vaccines", medicine: "Medicines", bed: "Bed charges", service: "Services", discount: "Discounts" };
/** Totals per charge type, e.g. { consultation: 3000, lab: 800, discount: -760 } */
function billBreakdown(items) {
  const out = {};
  items.forEach((i) => { const t = itemType(i); out[t] = (out[t] || 0) + i.qty * i.price; });
  return out;
}
function breakdownHTML(items) {
  const b = billBreakdown(items);
  return `<div class="breakdown">${Object.keys(ITEM_TYPES).filter((t) => b[t]).map((t) =>
    `<div class="${t === "discount" ? "is-discount" : ""}"><span>${ITEM_TYPES[t]}</span><strong class="num">${pkr(b[t])}</strong></div>`).join("")}</div>`;
}

/* ---------- Beds ---------- */
function bedDays(adm, until = todayStr()) { return Math.max(1, daysBetween(adm.admittedOn, until)); }   // minimum 1 day
function bedCharge(adm, until) { return bedDays(adm, until) * WARDS[adm.ward].rate; }
function activeAdmission(patientId) { return db.admissions.find((a) => a.patientId === patientId && a.status === "Admitted"); }

/* =====================================================================
   9. ADMIN DASHBOARD
   ===================================================================== */
function revenueOn(date) {
  return db.bills.filter((b) => b.date === date && b.status === "Paid").reduce((s, b) => s + b.total, 0);
}
function lowStockItems() { return db.inventory.filter((m) => m.stock <= m.reorderLevel); }
function expiryBadge(m) {
  const d = daysUntil(m.expiry);
  if (d < 0) return `<span class="badge badge-danger">Expired</span>`;
  if (d <= 30) return `<span class="badge badge-warning">Expires in ${d}d</span>`;
  return `<span class="badge badge-success">Valid</span>`;
}

function renderAdminOverview() {
  const today = todayStr();
  const todayApts = db.appointments.filter((a) => a.date === today && a.status !== "Cancelled");
  const week = [...Array(7)].map((_, i) => {
    const date = todayStr(i - 6);
    return { label: i === 6 ? "Today" : new Date(date + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short" }), value: revenueOn(date) };
  });
  const weekTotal = week.reduce((s, p) => s + p.value, 0);
  const expiring = db.inventory.filter((m) => daysUntil(m.expiry) <= 30).length;
  return `
    <div class="stats">
      ${statTile("users-three", "Total patients", db.patients.length)}
      ${statTile("calendar-check", "Today's appointments", todayApts.length, "navy")}
      ${statTile("money", "Today's revenue", pkr(revenueOn(today)), "success")}
      ${statTile("warning", "Low-stock medicines", lowStockItems().length, "danger")}
      ${statTile("hourglass-medium", "Expiring / expired", expiring, "warning")}
      ${statTile("bed", "Bed occupancy", `${db.beds.filter((b) => b.status === "Occupied").length} / ${db.beds.length}`, "navy")}
    </div>
    <div class="card rules-card">
      <div class="card-head">
        <h3><i class="ph ph-lightning"></i>Smart Rules Triggered Log <span class="live-dot" title="Updates automatically">Live</span></h3>
        <button class="btn btn-light btn-sm" onclick="exportRulesCSV()"><i class="ph ph-download-simple"></i>Export CSV</button>
      </div>
      <div id="ruleLogBody">${ruleLogHTML()}</div>
    </div>
    <div class="grid-3-1">
      <div class="card">
        <div class="card-head"><h3><i class="ph ph-chart-line"></i>Revenue — last 7 days</h3><span class="muted tiny">Total ${pkr(weekTotal)} · hover a bar</span></div>
        ${barChartHTML(week)}
      </div>
      <div class="card">
        <h3><i class="ph ph-star"></i>Doctors by patient rating</h3>
        <div class="list">${rankedDoctors().slice(0, 5).map((d, i) => `
          <div class="list-item"><div class="row">${portrait(d, 40, false)}
            <div><div class="title"><span class="muted num">#${i + 1}</span> ${esc(d.name)}</div><span class="tiny muted">${esc(d.specialty)}</span></div></div>
            <span><i class="ph-fill ph-star star"></i> <strong>${d.rating.toFixed(1)}</strong> <span class="tiny muted">(${d.reviews})</span></span></div>`).join("")}
        </div>
      </div>
    </div>
    <div class="grid-2">
      <div class="card"><h3><i class="ph ph-calendar-blank"></i>Today's appointments by status</h3>
        <div class="list">${["Scheduled", "Waiting", "In Consultation", "Completed"].map((s) =>
          `<div class="list-item"><span>${statusBadge(s)}</span><strong>${todayApts.filter((a) => a.status === s).length}</strong></div>`).join("")}</div>
      </div>
      <div class="card"><div class="card-head"><h3><i class="ph ph-shield-check"></i>Recent security events</h3><button class="btn btn-light btn-sm" onclick="navigate('audit')">View all</button></div>
        <div class="list">${db.auditLogs.slice(-5).reverse().map((l) => `
          <div class="list-item"><div><div class="title tiny">${esc(l.action)}</div><span class="tiny muted">${esc(l.user)} · ${fmtDateTime(l.time)}</span></div>
          ${levelBadge(l.level)}</div>`).join("")}</div>
      </div>
    </div>
    ${securityPanelHTML()}`;
}

/* ----- Smart Rules Triggered Log (admin overview) ----- */
let ruleFilter = "All";
const OUTCOMES = {
  blocked:  { label: "Blocked",      cls: "danger",  icon: "prohibit" },
  flagged:  { label: "Flagged",      cls: "warning", icon: "flag" },
  applied:  { label: "Auto-applied", cls: "success", icon: "check-circle" },
  override: { label: "Overridden",   cls: "info",    icon: "user-switch" }
};
function ruleLogHTML() {
  const logs = db.ruleLogs.slice().reverse();
  const shown = logs.filter((l) => ruleFilter === "All" || l.category === ruleFilter).slice(0, 12);
  const count = (o) => db.ruleLogs.filter((l) => l.outcome === o).length;
  return `
    <div class="rule-summary">
      ${Object.entries(OUTCOMES).map(([k, o]) => `<div class="rule-count tone-${o.cls}"><i class="ph ph-${o.icon}"></i><strong class="num">${count(k)}</strong><span>${o.label}</span></div>`).join("")}
    </div>
    <div class="filter-chips" style="margin:.9rem 0">${["All", ...Object.keys(RULE_CATEGORIES)].map((c) =>
      `<button class="chip ${c === ruleFilter ? "active" : ""}" onclick="ruleFilter='${c}';refreshRuleLog()">${c === "All" ? "" : `<i class="ph ph-${RULE_CATEGORIES[c]}"></i> `}${c}
        <span class="num muted">${c === "All" ? db.ruleLogs.length : db.ruleLogs.filter((l) => l.category === c).length}</span></button>`).join("")}</div>
    <div class="table-wrap"><table class="rule-table">
      <thead><tr><th>Time</th><th>Category</th><th>Rule</th><th>Details</th><th>By</th><th>Outcome</th></tr></thead>
      <tbody>${shown.map((l) => `<tr class="${l === logs[0] ? "rule-new" : ""}">
        <td class="tiny">${fmtDateTime(l.time)}</td>
        <td><span class="cat-tag"><i class="ph ph-${RULE_CATEGORIES[l.category] || "gear"}"></i>${esc(l.category)}</span></td>
        <td><strong>${esc(l.rule)}</strong></td>
        <td class="tiny">${esc(l.detail)}</td>
        <td class="tiny muted">${esc(String(l.user).split("@")[0])}</td>
        <td><span class="badge badge-${OUTCOMES[l.outcome]?.cls || "muted"}">${OUTCOMES[l.outcome]?.label || esc(l.outcome)}</span></td></tr>`).join("")
        || emptyRow(6, "No rules triggered yet. Try booking a taken slot or prescribing an expired medicine.")}</tbody>
    </table></div>`;
}
function refreshRuleLog() { const box = $("ruleLogBody"); if (box) box.innerHTML = ruleLogHTML(); }
function exportRulesCSV() {
  if (!guard("view_analytics")) return;
  const rows = [["Time", "Category", "Rule", "Details", "User", "Outcome"],
    ...db.ruleLogs.map((l) => [l.time, l.category, l.rule, l.detail, l.user, l.outcome])];
  downloadFile(`smart_rules_log_${todayStr()}.csv`, rows.map((r) => r.map(csvCell).join(",")).join("\n"), "text/csv");
  logAudit("EXPORT_RULES", `${db.ruleLogs.length} smart-rule events exported`);
}

/* ----- Doctor Directory Management ----- */
function renderAdminDoctors() {
  return `<div class="card">
    <div class="card-head"><h3><i class="ph ph-user-list"></i>Doctor Directory (ranked by rating)</h3>
      <button class="btn btn-primary" onclick="openDoctorForm()"><i class="ph ph-plus"></i>Add Doctor</button></div>
    <div class="table-wrap"><table>
      <thead><tr><th>Rank</th><th>Doctor</th><th>Qualifications</th><th>Exp.</th><th>Rating</th><th>Fee</th><th>Status</th><th></th></tr></thead>
      <tbody>${rankedDoctors().map((d, i) => `<tr>
        <td><strong>#${i + 1}</strong></td>
        <td><div class="person">${portrait(d, 36, false)}<div><strong>${esc(d.name)}</strong><br><span class="tiny muted">${esc(d.specialty)} · <span class="num">${d.id}</span></span></div></div></td>
        <td class="tiny">${esc(d.qualifications)}</td>
        <td>${d.experience} yrs</td>
        <td><i class="ph-fill ph-star star"></i> ${d.rating.toFixed(1)} <span class="tiny muted">(${d.reviews})</span></td>
        <td>${pkr(d.fee)}</td>
        <td><select onchange="setDoctorStatus('${d.id}', this.value)" style="margin:0;padding:.3rem">
          ${["Available", "Busy", "On Leave"].map((s) => `<option ${s === d.status ? "selected" : ""}>${s}</option>`).join("")}</select></td>
        <td><button class="btn btn-light btn-sm" onclick="openDoctorForm('${d.id}')">Edit</button></td></tr>`).join("")}
      </tbody></table></div>
    <p class="tiny muted mt">New doctors get a login automatically: their email + default password <strong>doctor123</strong> (stored hashed).</p>
  </div>`;
}
function openDoctorForm(id) {
  const d = id ? getDoctor(id) : { name: "Dr. ", specialty: "General Physician", qualifications: "MBBS, FCPS", experience: 5, rating: 4.5, reviews: 0, fee: 1500, status: "Available", email: "", timings: "Mon–Sat · 9 AM – 1 PM", bio: "" };
  openModal(`<h2>${id ? "Edit" : "Add"} Doctor</h2>
    <form onsubmit="saveDoctor(event, '${id || ""}')" class="form-grid">
      <label class="full">Full name<input id="dfName" required value="${esc(d.name)}"></label>
      <label>Specialty<input id="dfSpec" required list="specList" value="${esc(d.specialty)}">
        <datalist id="specList">${["General Physician", "Cardiologist", "Pediatrician", "Dermatologist", "Gynaecologist & Obstetrician", "ENT Specialist"].map((s) => `<option value="${s}">`).join("")}</datalist></label>
      <label>Qualifications<input id="dfQual" required value="${esc(d.qualifications)}" placeholder="MBBS (KEMU), FCPS (Medicine)"></label>
      <label>Experience (years)<input id="dfExp" type="number" min="0" max="60" required value="${d.experience}"></label>
      <label>Consultation fee (PKR)<input id="dfFee" type="number" min="0" step="100" required value="${d.fee}"></label>
      <label>Rating (0–5)<input id="dfRating" type="number" min="0" max="5" step="0.1" required value="${d.rating}"></label>
      <label>Review count<input id="dfReviews" type="number" min="0" required value="${d.reviews}"></label>
      <label>Email (login)<input id="dfEmail" type="email" required value="${esc(d.email)}" ${id ? "readonly" : ""}></label>
      <label>Status<select id="dfStatus">${["Available", "Busy", "On Leave"].map((s) => `<option ${s === d.status ? "selected" : ""}>${s}</option>`).join("")}</select></label>
      <label class="full">Timings<input id="dfTimings" value="${esc(d.timings)}"></label>
      <label>International tag (optional)<input id="dfIntlTag" value="${esc(d.intlTag || "")}" placeholder="UK Trained • MRCP"></label>
      <label>International experience (optional)<input id="dfIntlNote" value="${esc(d.intlNote || "")}" placeholder="Ex-Registrar, NHS London"></label>
      <label class="full">Short bio<textarea id="dfBio" rows="2">${esc(d.bio)}</textarea></label>
      <div class="full"><button class="btn btn-primary btn-block"><i class="ph ph-floppy-disk"></i>Save Doctor</button></div>
    </form>`);
}
async function saveDoctor(event, id) {
  event.preventDefault();
  if (!guard("manage_doctors")) return;
  const data = {
    name: $("dfName").value.trim(), specialty: $("dfSpec").value.trim(), qualifications: $("dfQual").value.trim(),
    experience: +$("dfExp").value, fee: +$("dfFee").value, rating: Math.min(5, Math.max(0, +$("dfRating").value)),
    reviews: +$("dfReviews").value, status: $("dfStatus").value, timings: $("dfTimings").value.trim(), bio: $("dfBio").value.trim(),
    intlTag: $("dfIntlTag").value.trim(), intlNote: $("dfIntlNote").value.trim()
  };
  if (id) {
    updateRecord("doctors", id, data);
    logAudit("DOCTOR_UPDATE", `${id} profile updated (${data.name})`);
  } else {
    const email = $("dfEmail").value.trim().toLowerCase();
    if (db.users.some((u) => u.email === email)) { toast("That email is already in use.", "error"); return; }
    const doc = insertRecord("doctors", { id: nextId("doctors", "DR-").replace(/DR-00/, "DR-"), ...data, email });
    db.users.push(await createUserObject({ email, password: "doctor123", role: "doctor", name: doc.name, linkedId: doc.id }));
    saveDB();
    logAudit("DOCTOR_CREATE", `${doc.id} ${doc.name} added with login account`);
  }
  closeModal(); toast("Doctor directory updated."); navigate("doctors");
}
function setDoctorStatus(id, status) {
  if (!guard("manage_doctors")) return;
  updateRecord("doctors", id, { status });
  logAudit("DOCTOR_STATUS", `${id} → ${status}`);
  toast(`Status changed to ${status}.`);
}

/* ----- Medicine Inventory ----- */
function renderAdminInventory() {
  const q = (viewParams.q || "").toLowerCase();
  const list = db.inventory.filter((m) => !q || (m.name + m.category).toLowerCase().includes(q))
    .sort((a, b) => (a.stock <= a.reorderLevel ? 0 : 1) - (b.stock <= b.reorderLevel ? 0 : 1) || a.name.localeCompare(b.name));
  const value = db.inventory.reduce((s, m) => s + m.stock * m.price, 0);
  return `
    <div class="stats">
      ${statTile("pill", "Medicines listed", db.inventory.length)}
      ${statTile("trend-down", "Low stock", lowStockItems().length, "danger")}
      ${statTile("hourglass-medium", "Expiring ≤ 30 days", db.inventory.filter((m) => { const d = daysUntil(m.expiry); return d >= 0 && d <= 30; }).length, "warning")}
      ${statTile("money", "Stock value", pkr(value), "success")}
    </div>
    ${reorderCardHTML()}
    <div class="card">
      <div class="card-head"><h3><i class="ph ph-pill"></i>Medicine Inventory</h3>
        <div class="row"><input placeholder="Search medicine…" value="${esc(viewParams.q || "")}" style="margin:0;width:220px"
          onchange="navigate('inventory',{q:this.value})">
          <button class="btn btn-primary" onclick="openMedicineForm()"><i class="ph ph-plus"></i>Add Medicine</button></div></div>
      <div class="table-wrap"><table>
        <thead><tr><th>ID</th><th>Medicine</th><th>Category</th><th>Stock</th><th>Reorder at</th><th>Unit price</th><th>Expiry</th><th></th></tr></thead>
        <tbody>${list.map((m) => {
          const low = m.stock <= m.reorderLevel;
          return `<tr class="${low ? "low-stock" : ""}">
            <td class="tiny">${m.id}</td><td><strong>${esc(m.name)}</strong></td><td class="tiny">${esc(m.category)}</td>
            <td><strong>${m.stock}</strong> <span class="tiny muted">${esc(m.unit)}s</span> ${m.stock < RULES.REORDER_BELOW ? `<span class="badge badge-danger">Reorder</span>` : low ? `<span class="badge badge-warning">Low stock</span>` : ""}</td>
            <td>${m.reorderLevel}</td><td>${pkr(m.price)}</td>
            <td>${fmtDate(m.expiry)}<br>${expiryBadge(m)}</td>
            <td><div class="row"><button class="btn btn-secondary btn-sm" onclick="openRestock('${m.id}')">Restock</button>
              <button class="btn btn-light btn-sm" onclick="openMedicineForm('${m.id}')">Edit</button></div></td></tr>`;
        }).join("") || emptyRow(8, "No medicines found")}</tbody>
      </table></div>
    </div>`;
}
function openMedicineForm(id) {
  const m = id ? findById("inventory", id) : { name: "", category: "", stock: 100, unit: "tablet", price: 10, reorderLevel: 20, expiry: todayStr(365) };
  openModal(`<h2>${id ? "Edit" : "Add"} Medicine</h2>
    <form class="form-grid" onsubmit="saveMedicine(event,'${id || ""}')">
      <label class="full">Brand name & strength<input id="mfName" required value="${esc(m.name)}" placeholder="Panadol 500mg"></label>
      <label class="full">Category (include active ingredient — used for allergy checks)<input id="mfCat" required value="${esc(m.category)}" placeholder="Analgesic (Paracetamol)"></label>
      <label>Stock quantity<input id="mfStock" type="number" min="0" required value="${m.stock}"></label>
      <label>Unit<select id="mfUnit">${["tablet", "capsule", "bottle", "sachet", "inhaler", "injection", "tube"].map((u) => `<option ${u === m.unit ? "selected" : ""}>${u}</option>`).join("")}</select></label>
      <label>Price per unit (PKR)<input id="mfPrice" type="number" min="0" required value="${m.price}"></label>
      <label>Reorder level<input id="mfReorder" type="number" min="0" required value="${m.reorderLevel}"></label>
      <label class="full">Expiry date<input id="mfExpiry" type="date" required value="${m.expiry}"></label>
      <div class="full"><button class="btn btn-primary btn-block"><i class="ph ph-floppy-disk"></i>Save Medicine</button></div>
    </form>`, 560);
}
function saveMedicine(event, id) {
  event.preventDefault();
  if (!guard("manage_inventory")) return;
  const data = { name: $("mfName").value.trim(), category: $("mfCat").value.trim(), stock: +$("mfStock").value, unit: $("mfUnit").value,
                 price: +$("mfPrice").value, reorderLevel: +$("mfReorder").value, expiry: $("mfExpiry").value };
  if (id) { updateRecord("inventory", id, data); logAudit("INVENTORY_UPDATE", `${id} ${data.name} edited`); }
  else { const m = insertRecord("inventory", { id: nextId("inventory", "MED-").replace(/MED-00/, "MED-"), ...data }); logAudit("INVENTORY_ADD", `${m.id} ${m.name} added (${m.stock})`); }
  syncReorderList();
  closeModal(); toast("Inventory saved."); navigate("inventory", viewParams);
}
function openRestock(id) {
  const m = findById("inventory", id);
  openModal(`<h2>Restock ${esc(m.name)}</h2>
    <p class="muted">Current stock: <strong>${m.stock}</strong> ${esc(m.unit)}s · reorder level ${m.reorderLevel}</p>
    <form class="mt" onsubmit="restockMedicine(event,'${id}')">
      <label>Quantity received<input id="rsQty" type="number" min="1" required value="${Math.max(m.reorderLevel * 3, 50)}"></label>
      <label>New batch expiry date<input id="rsExpiry" type="date" required value="${m.expiry < todayStr(30) ? todayStr(365) : m.expiry}"></label>
      <button class="btn btn-primary btn-block"><i class="ph ph-package"></i>Add to Stock</button>
    </form>`, 440);
}
function restockMedicine(event, id) {
  event.preventDefault();
  if (!guard("manage_inventory")) return;
  const m = findById("inventory", id), qty = +$("rsQty").value;
  updateRecord("inventory", id, { stock: m.stock + qty, expiry: $("rsExpiry").value });
  logAudit("INVENTORY_RESTOCK", `${id} ${m.name} +${qty} (now ${m.stock})`);
  syncReorderList();                 // restocked items leave the reorder list
  closeModal(); toast(`${m.name} restocked (+${qty}).`); navigate("inventory", viewParams);
}

/** RULE: items with fewer than 10 units are put on this list automatically. */
function reorderCardHTML() {
  const open = db.reorderList.filter((r) => r.status !== "Received");
  return `<div class="card">
    <div class="card-head"><h3><i class="ph ph-clipboard-text"></i>Reorder List <span class="badge badge-${open.length ? "danger" : "success"}">${open.length} open</span></h3>
      <span class="tiny muted">Medicines with fewer than ${RULES.REORDER_BELOW} units are added automatically</span></div>
    ${open.length ? `<div class="table-wrap"><table>
      <thead><tr><th>Order</th><th>Medicine</th><th>Stock now</th><th>Suggested qty</th><th>Added</th><th>Status</th><th></th></tr></thead>
      <tbody>${open.map((r) => { const m = findById("inventory", r.medicineId);
        return `<tr><td class="tiny">${r.id}</td><td><strong>${esc(r.name)}</strong></td><td><strong class="text-danger">${m ? m.stock : "—"}</strong></td>
          <td>${r.suggestedQty}</td><td>${fmtDate(r.addedOn)}</td><td>${statusBadge(r.status)}</td>
          <td><div class="row">${r.status === "Pending" ? `<button class="btn btn-light btn-sm" onclick="markOrdered('${r.id}')"><i class="ph ph-truck"></i>Mark ordered</button>` : ""}
            <button class="btn btn-secondary btn-sm" onclick="openRestock('${r.medicineId}')">Receive stock</button></div></td></tr>`; }).join("")}</tbody>
    </table></div>` : `<p class="empty">All medicines have at least ${RULES.REORDER_BELOW} units in stock.</p>`}
  </div>`;
}
function markOrdered(poId) {
  if (!guard("manage_inventory")) return;
  const r = updateRecord("reorderList", poId, { status: "Ordered", orderedOn: todayStr() });
  logAudit("PURCHASE_ORDER", `${poId}: ${r.name} × ${r.suggestedQty} ordered from supplier`);
  toast(`${r.name} marked as ordered.`);
  navigate("inventory", viewParams);
}

/* ----- Security & Audit Logs ----- */
function levelBadge(level) {
  return { info: `<span class="badge badge-info">INFO</span>`, warn: `<span class="badge badge-warning">WARNING</span>`,
           danger: `<span class="badge badge-danger">ALERT</span>` }[level] || "";
}
function renderAdminAudit() {
  const level = viewParams.level || "all", q = (viewParams.q || "").toLowerCase();
  const logs = db.auditLogs.filter((l) => (level === "all" || l.level === level) &&
    (!q || (l.user + l.action + l.details).toLowerCase().includes(q))).slice().reverse();
  const count = (lv) => db.auditLogs.filter((l) => l.level === lv).length;
  const roles = Object.keys(PERMISSIONS), allPerms = Object.keys(PERMISSION_LABELS);
  return `
    <div class="stats">
      ${statTile("scroll", "Total events", db.auditLogs.length)}
      ${statTile("warning", "Warnings", count("warn"), "warning")}
      ${statTile("siren", "Security alerts", count("danger"), "danger")}
      ${statTile("lock-key", "Active session", esc(session.role), "navy")}
    </div>
    <div class="card">
      <div class="card-head"><h3><i class="ph ph-shield-check"></i>Security Audit Log</h3>
        <div class="row">
          <select style="margin:0;width:auto" onchange="navigate('audit',{...viewParams, level:this.value})">
            ${[["all", "All levels"], ["info", "Info"], ["warn", "Warnings"], ["danger", "Alerts"]].map(([v, t]) => `<option value="${v}" ${v === level ? "selected" : ""}>${t}</option>`).join("")}</select>
          <input placeholder="Search user/action…" style="margin:0;width:200px" value="${esc(viewParams.q || "")}" onchange="navigate('audit',{...viewParams, q:this.value})">
          <button class="btn btn-light btn-sm" onclick="exportAuditCSV()"><i class="ph ph-download-simple"></i>CSV</button>
        </div></div>
      <div class="table-wrap" style="max-height:420px;overflow-y:auto"><table>
        <thead><tr><th>#</th><th>Time</th><th>User</th><th>Role</th><th>Action</th><th>Details</th><th>Level</th></tr></thead>
        <tbody>${logs.map((l) => `<tr><td class="tiny">${l.id}</td><td class="tiny">${fmtDateTime(l.time)}</td><td class="tiny">${esc(l.user)}</td>
          <td class="tiny">${esc(l.role)}</td><td><strong class="tiny">${esc(l.action)}</strong></td><td class="tiny">${esc(l.details)}</td><td>${levelBadge(l.level)}</td></tr>`).join("") || emptyRow(7, "No events match.")}</tbody>
      </table></div>
      <p class="tiny muted mt">The audit log is append-only: the app has no feature to edit or delete entries (in Supabase this is enforced by RLS).</p>
    </div>
    <div class="grid-2">
      <div class="card"><h3><i class="ph ph-key"></i>RBAC Permission Matrix</h3>
        <div class="table-wrap"><table><thead><tr><th>Permission</th>${roles.map((r) => `<th>${r}</th>`).join("")}</tr></thead>
        <tbody>${allPerms.map((p) => `<tr><td class="tiny">${PERMISSION_LABELS[p]}</td>${roles.map((r) =>
          `<td>${PERMISSIONS[r].includes(p) ? `<span class="badge badge-success"><i class="ph ph-check"></i>Allowed</span>` : `<span class="tiny muted">—</span>`}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      </div>
      <div class="card"><h3><i class="ph ph-lock-key"></i>Security Controls in this System</h3>
        <ul style="padding-left:1.1rem;display:grid;gap:.45rem;font-size:.9rem">
          <li><strong>Password hashing:</strong> SHA-256 with a unique random salt per user.</li>
          <li><strong>Brute-force protection:</strong> account locked ${LOCKOUT_SECONDS}s after ${MAX_LOGIN_ATTEMPTS} wrong passwords.</li>
          <li><strong>Session timeout:</strong> auto-logout after ${SESSION_TIMEOUT_MIN} min of inactivity.</li>
          <li><strong>Least privilege:</strong> Admin cannot open clinical records; patients see only their own data.</li>
          <li><strong>Data masking:</strong> CNIC shown as 35202-•••••••-3.</li>
          <li><strong>XSS protection:</strong> all typed text is escaped before display.</li>
          <li><strong>Encryption in transit:</strong> HTTPS/TLS to Supabase; security headers in vercel.json.</li>
        </ul>
        <button class="btn btn-danger btn-sm mt" onclick="simulateUnauthorized()">Simulate: patient tries to open Inventory</button>
      </div>
    </div>`;
}
/** Demo for the presentation: shows how RBAC reacts to a forbidden request. */
function simulateUnauthorized() {
  const allowed = PERMISSIONS.patient.includes("manage_inventory");
  logAudit("ACCESS_DENIED", `SIMULATION: role "patient" requested "manage_inventory" → ${allowed ? "allowed" : "BLOCKED"}`, "danger");
  toast("Blocked by RBAC. The event was written to the audit log.", "error");
  navigate("audit", viewParams);
}
function exportAuditCSV() {
  if (!guard("view_audit")) return;
  const rows = [["ID", "Time", "User", "Role", "Action", "Details", "Level"],
    ...db.auditLogs.map((l) => [l.id, l.time, l.user, l.role, l.action, l.details, l.level])];
  downloadFile(`shifacare_audit_${todayStr()}.csv`, rows.map((r) => r.map(csvCell).join(",")).join("\n"), "text/csv");
  logAudit("EXPORT_AUDIT", "Audit log exported to CSV", "warn");
}

/* ----- Daily Report ----- */
function reportData(date) {
  const apts = db.appointments.filter((a) => a.date === date).sort((a, b) => a.time.localeCompare(b.time));
  const bills = db.bills.filter((b) => b.date === date);
  const rxs = db.prescriptions.filter((r) => r.date === date);
  const dispensed = rxs.reduce((s, r) => s + r.items.reduce((t, i) => t + i.qty, 0), 0);
  return {
    apts, bills,
    summary: [
      ["Total appointments", apts.filter((a) => a.status !== "Cancelled").length],
      ["Completed consultations", apts.filter((a) => a.status === "Completed").length],
      ["Cancelled", apts.filter((a) => a.status === "Cancelled").length],
      ["New patients registered", db.patients.filter((p) => p.registeredOn === date).length],
      ["Prescriptions written", rxs.length],
      ["Medicine units dispensed", dispensed],
      ["Invoices issued", bills.length],
      ["Revenue collected (Paid)", pkr(bills.filter((b) => b.status === "Paid").reduce((s, b) => s + b.total, 0))],
      ["Outstanding (Unpaid)", pkr(bills.filter((b) => b.status === "Unpaid").reduce((s, b) => s + b.total, 0))],
      ["Low-stock medicines", lowStockItems().length]
    ]
  };
}
function renderAdminReports() {
  const date = viewParams.date || todayStr();
  const r = reportData(date);
  const cloud = supabaseClient ? `<span class="badge badge-success">Connected</span>` : `<span class="badge badge-muted">Offline (localStorage)</span>`;
  return `
    <div class="card">
      <div class="card-head"><h3><i class="ph ph-file-text"></i>Daily Report Generator</h3>
        <div class="row"><input type="date" value="${date}" max="${todayStr(30)}" style="margin:0;width:auto" onchange="navigate('reports',{date:this.value})">
          <button class="btn btn-primary" onclick="exportReportCSV('${date}')"><i class="ph ph-download-simple"></i>Export CSV</button>
          <button class="btn btn-secondary" onclick="printReport('${date}')"><i class="ph ph-printer"></i>Print</button></div></div>
      <div class="grid-2">
        <div><table><tbody>${r.summary.map(([k, v]) => `<tr><td>${k}</td><td><strong>${v}</strong></td></tr>`).join("")}</tbody></table></div>
        <div><h4 style="margin-bottom:.5rem">Invoices</h4><div class="table-wrap"><table>
          <thead><tr><th>Invoice</th><th>Patient</th><th>Total</th><th>Status</th></tr></thead>
          <tbody>${r.bills.map((b) => `<tr><td>${b.id}</td><td>${esc(getPatient(b.patientId).name)}</td><td>${pkr(b.total)}</td><td>${statusBadge(b.status)}</td></tr>`).join("") || emptyRow(4, "No invoices on this date")}</tbody></table></div></div>
      </div>
    </div>
    <div class="card"><h3><i class="ph ph-calendar-blank"></i>Appointments on ${fmtDate(date)}</h3><div class="table-wrap"><table>
      <thead><tr><th>ID</th><th>Time</th><th>Patient</th><th>Doctor</th><th>Status</th></tr></thead>
      <tbody>${r.apts.map((a) => `<tr><td>${a.id}</td><td>${fmtTime(a.time)}</td><td>${esc(getPatient(a.patientId).name)}</td><td>${esc(getDoctor(a.doctorId).name)}</td><td>${statusBadge(a.status)}</td></tr>`).join("") || emptyRow(5, "No appointments")}</tbody></table></div></div>
    <div class="card"><div class="card-head"><h3><i class="ph ph-cloud-check"></i>Cloud Database (Supabase)</h3>${cloud}</div>
      <p class="muted tiny">Data is saved in the browser first (works offline), then synced to the Supabase PostgreSQL cloud over HTTPS when configured in <strong>supabase.js</strong>.</p>
      <button class="btn btn-light btn-sm mt" onclick="pushAllToCloud()" ${supabaseClient ? "" : "disabled"}>Upload all local data to cloud</button>
    </div>`;
}
function exportReportCSV(date) {
  if (!guard("export_reports")) return;
  const r = reportData(date);
  const lines = [["ShifaCare Community Clinic — Daily Report", fmtDate(date)], [], ["Metric", "Value"], ...r.summary, [],
    ["Appointment", "Time", "Patient ID", "Patient", "Doctor", "Status"],
    ...r.apts.map((a) => [a.id, a.time, a.patientId, getPatient(a.patientId).name, getDoctor(a.doctorId).name, a.status]), [],
    ["Invoice", "Patient", "Total (PKR)", "Status", "Method"],
    ...r.bills.map((b) => [b.id, getPatient(b.patientId).name, b.total, b.status, b.method]), [],
    ["Low-stock medicine", "Stock", "Reorder level"], ...lowStockItems().map((m) => [m.name, m.stock, m.reorderLevel])];
  downloadFile(`shifacare_report_${date}.csv`, lines.map((l) => l.map(csvCell).join(",")).join("\n"), "text/csv");
  logAudit("EXPORT_REPORT", `Daily report ${date} exported (CSV)`);
  toast("Report downloaded.");
}
function printReport(date) {
  if (!guard("export_reports")) return;
  const r = reportData(date);
  logAudit("EXPORT_REPORT", `Daily report ${date} printed`);
  showDocument(`<div class="doc-paper">${docHeader("DAILY REPORT", fmtDate(date))}
    <table><tbody>${r.summary.map(([k, v]) => `<tr><td>${k}</td><td><strong>${v}</strong></td></tr>`).join("")}</tbody></table>
    <h4 class="mt">Appointments</h4><table><thead><tr><th>Time</th><th>Patient</th><th>Doctor</th><th>Status</th></tr></thead>
    <tbody>${r.apts.map((a) => `<tr><td>${fmtTime(a.time)}</td><td>${esc(getPatient(a.patientId).name)}</td><td>${esc(getDoctor(a.doctorId).name)}</td><td>${a.status}</td></tr>`).join("")}</tbody></table></div>`,
    `report_${date}.txt`, r.summary.map(([k, v]) => `${k}: ${v}`).join("\n"));
}
async function pushAllToCloud() {
  if (!supabaseClient) return;
  toast("Uploading to Supabase…");
  // Order matters: parents (doctors, patients) before children (appointments …) because of foreign keys
  for (const table of ["doctors", "patients", "inventory", "appointments", "prescriptions", "bills"]) {
    for (const rec of db[table]) await cloudSync(table, rec);
  }
  logAudit("CLOUD_SYNC", "Full data upload to Supabase");
  toast("Cloud sync complete.");
}

/* =====================================================================
   10. DOCTOR DASHBOARD
   ===================================================================== */
function myDoctor() { return getDoctor(session.linkedId); }

function renderDoctorQueue() {
  const doc = myDoctor();
  // RULE: patients flagged Urgent (abnormal vitals) move to the top of the queue until seen
  const urgentFirst = (a) => (a.priority === "Urgent" && a.status !== "Completed" ? 0 : 1);
  const queue = db.appointments.filter((a) => a.doctorId === doc.id && a.date === todayStr() && a.status !== "Cancelled")
    .sort((a, b) => urgentFirst(a) - urgentFirst(b) || a.time.localeCompare(b.time));
  const count = (s) => queue.filter((a) => a.status === s).length;
  const reds = db.emergencies.filter((e) => e.triage === "Red" && e.status === "Waiting");
  return `
    ${reds.length ? `<div class="rule-note danger er-alert"><i class="ph ph-siren"></i><span><strong>${reds.length} Red emergency case(s) waiting:</strong> ${reds.map((e) => esc(e.name + " — " + e.complaint)).join("; ")}</span>
      <button class="btn btn-primary btn-sm" onclick="navigate('emergency')">Open triage board</button></div>` : ""}
    <div class="card">
      <div class="card-head">
        <div class="row">${portrait(doc, 56)}
          <div><h3 style="margin:0">${esc(doc.name)}</h3><span class="muted tiny">${esc(doc.specialty)} · ${esc(doc.qualifications)} · <i class="ph-fill ph-star star"></i> ${doc.rating.toFixed(1)}</span></div></div>
        <label style="margin:0">My availability
          <select onchange="setMyStatus(this.value)" style="width:auto">${["Available", "Busy", "On Leave"].map((s) => `<option ${s === doc.status ? "selected" : ""}>${s}</option>`).join("")}</select></label>
      </div>
    </div>
    <div class="stats">
      ${statTile("users-three", "Patients today", queue.length)}
      ${statTile("siren", "Urgent (abnormal vitals)", queue.filter((a) => a.priority === "Urgent" && a.status !== "Completed").length, "danger")}
      ${statTile("hourglass-medium", "Waiting", count("Waiting"), "warning")}
      ${statTile("stethoscope", "In consultation", count("In Consultation"), "navy")}
      ${statTile("check-circle", "Completed", count("Completed"), "success")}
    </div>
    <div class="card"><h3><i class="ph ph-receipt"></i>Today's Patient Queue — ${fmtDate(todayStr())}</h3>
      <div class="list">${queue.map((a) => {
        const p = getPatient(a.patientId);
        const rx = db.prescriptions.find((r) => r.appointmentId === a.id);
        let action = "";
        if (a.status === "Scheduled" || a.status === "Waiting") action = `<button class="btn btn-primary btn-sm" onclick="callInPatient('${a.id}')">Call In<i class="ph ph-arrow-right"></i></button>`;
        if (a.status === "In Consultation") action = `<button class="btn btn-secondary btn-sm" onclick="navigate('consult',{appointmentId:'${a.id}'})">Continue Consultation</button>`;
        if (a.status === "Completed" && rx) action = `<button class="btn btn-light btn-sm" onclick="openPrescription('${rx.id}')"><i class="ph ph-prescription"></i>View Rx</button>`;
        const urgent = a.priority === "Urgent" && a.status !== "Completed";
        return `<div class="list-item ${urgent ? "is-urgent" : ""}">
          <div class="row"><span class="time-slot num">${fmtTime(a.time)}</span>${patientAvatar(p)}
            <div><div class="title">${esc(p.name)} <span class="tiny muted">${p.id} · ${p.age}y · ${esc(p.bloodGroup)}</span></div>
            <span class="tiny muted">${esc(a.reason)}${p.allergies !== "None" ? ` · <span class="allergy-inline"><i class="ph ph-warning"></i>${esc(p.allergies)}</span>` : ""}</span>
            ${urgent ? `<div class="tiny allergy-inline"><i class="ph ph-siren"></i>${vitalsFlags(a.vitals).map(esc).join(" · ")}</div>` : ""}</div></div>
          <div class="row">${urgent ? statusBadge("Urgent") : ""}${a.followUp ? `<span class="badge badge-teal">Follow-up</span>` : ""}${statusBadge(a.status)} ${action}</div></div>`;
      }).join("") || `<p class="empty">No patients booked for today.</p>`}</div>
    </div>`;
}
function setMyStatus(status) {
  if (!guard("update_consultation")) return;
  updateRecord("doctors", session.linkedId, { status });
  logAudit("DOCTOR_STATUS", `Self-updated availability → ${status}`);
  toast(`Your status is now "${status}".`);
}
/** Consultation status update: Scheduled/Waiting → In Consultation */
function callInPatient(aptId) {
  if (!guard("update_consultation")) return;
  const a = findById("appointments", aptId);
  if (a.doctorId !== session.linkedId) return guard("other_doctor_patient", "another doctor's patient");
  updateRecord("appointments", aptId, { status: "In Consultation" });
  logAudit("CONSULTATION_STATUS", `${aptId} → In Consultation`);
  const token = opdCallNext(session.linkedId);           // moves the waiting-room screen
  if (token) toast(`Token #${token} called on the OPD display.`);
  navigate("consult", { appointmentId: aptId });
}

let consultPatient = null;      // patient being treated (used by allergy checks)
function renderDoctorConsult() {
  const doc = myDoctor();
  let apt = viewParams.appointmentId ? findById("appointments", viewParams.appointmentId) : null;
  if (!apt) apt = db.appointments.find((a) => a.doctorId === doc.id && a.status === "In Consultation");
  if (!apt || apt.doctorId !== doc.id) {
    const waiting = db.appointments.filter((a) => a.doctorId === doc.id && a.date === todayStr() && ["Scheduled", "Waiting"].includes(a.status));
    return `<div class="card center"><h3 style="justify-content:center">No active consultation</h3>
      <p class="muted">Call a patient in from your queue to start writing a prescription.</p>
      <div class="list mt" style="max-width:520px;margin-inline:auto">${waiting.map((a) => `<div class="list-item"><span>${fmtTime(a.time)} · ${esc(getPatient(a.patientId).name)}</span>
        <button class="btn btn-primary btn-sm" onclick="callInPatient('${a.id}')">Call In</button></div>`).join("") || `<p class="muted">Queue is clear.</p>`}</div></div>`;
  }
  if (apt.status === "Completed") {
    const rx = db.prescriptions.find((r) => r.appointmentId === apt.id);
    return `<div class="card center"><h3 style="justify-content:center"><i class="ph ph-check-circle"></i>Consultation already completed</h3>
      ${rx ? `<button class="btn btn-primary" onclick="openPrescription('${rx.id}')">View Prescription</button>` : ""}</div>`;
  }
  const p = getPatient(apt.patientId);
  consultPatient = p;
  rxOverride = false;
  logAudit("VIEW_EHR", `Opened health record of ${p.id} during ${apt.id}`);
  afterRenderHooks.push(() => { addRxRow(); checkVitals("cv"); });   // one empty medicine row + show triage flags
  return `
    <div class="grid-2">
      <div class="card"><div class="card-head"><h3><i class="ph ph-folder-user"></i>Electronic Health Record</h3>${statusBadge(apt.status)}</div>
        <p class="tiny muted" style="margin-bottom:.8rem">Visit ${apt.id} · ${fmtTime(apt.time)} · Reason: <strong>${esc(apt.reason)}</strong>
          ${apt.followUp ? ` · <span class="badge badge-teal">Follow-up (50% fee)</span>` : ""}</p>
        ${ehrHTML(p.id)}
      </div>
      <div class="card"><h3><i class="ph ph-note-pencil"></i>Digital Prescription & Diagnosis</h3>
        <form onsubmit="savePrescription(event,'${apt.id}')">
          <label>Diagnosis<input id="rxDiagnosis" required placeholder="e.g. Essential hypertension" list="dxList">
            <datalist id="dxList">${["Viral fever", "Upper respiratory tract infection", "Essential hypertension", "Type 2 diabetes mellitus", "Acute gastritis", "Allergic rhinitis", "Stable angina"].map((d) => `<option value="${d}">`).join("")}</datalist></label>
          <div class="form-section"><i class="ph ph-heartbeat"></i>Vital signs <span class="tiny muted">(triage values pre-filled; abnormal readings flag the visit Urgent)</span></div>
          ${vitalsInputsHTML("cv", { ...(apt.vitals || {}), height: apt.vitals?.height ?? latestVitals(p.id)?.height ?? p.heightCm })}
          <div class="form-section"><i class="ph ph-test-tube"></i>Order lab tests <span class="tiny muted">(appear in the lab worklist; billed automatically)</span></div>
          <div class="check-chips">${Object.entries(LAB_PANELS).map(([k, t]) => `<label class="check-chip"><input type="checkbox" class="rx-lab" value="${k}"><span>${esc(t.name)} <small class="num">${pkr(t.price)}</small></span></label>`).join("")}</div>
          <div class="form-section"><i class="ph ph-scan"></i>Order imaging</div>
          <div class="check-chips">${IMAGING_STUDIES.map(([m, part], i) => `<label class="check-chip"><input type="checkbox" class="rx-img" value="${i}"><span>${m} · ${esc(part)} <small class="num">${pkr(MODALITY_PRICE[m])}</small></span></label>`).join("")}</div>
          <div class="form-section"><i class="ph ph-pill"></i>Medicines <span class="tiny muted">(quantity = dosage × days; stock is deducted on save)</span></div>
          <div id="rxRows"></div>
          <button type="button" class="btn btn-light btn-sm" onclick="addRxRow()"><i class="ph ph-plus"></i>Add medicine</button>
          <div id="rxWarnings" class="mt"></div>
          <label class="mt">Advice / notes<textarea id="rxNotes" rows="3" placeholder="Diet, follow-up, tests…"></textarea></label>
          <div class="row"><button class="btn btn-primary"><i class="ph ph-floppy-disk"></i>Save Prescription & Complete</button>
            <button type="button" class="btn btn-outline" onclick="navigate('queue')">Back to queue</button></div>
        </form>
      </div>
    </div>`;
}
/** Adds one medicine line to the prescription writer. Expired medicines are not offered. */
function addRxRow() {
  const options = db.inventory
    .map((m) => `<option value="${m.id}">${esc(m.name)} — ${daysUntil(m.expiry) < 0 ? "EXPIRED" : m.stock + " left"}</option>`).join("");
  const row = document.createElement("div");
  row.className = "rx-row";
  row.innerHTML = `
    <label style="margin:0">Medicine<select class="rx-med" onchange="medicineChosen(this)"><option value="">Select…</option>${options}</select></label>
    <label style="margin:0">Dose<input class="rx-amount" value="1 tab" maxlength="12"></label>
    <label style="margin:0">Frequency<select class="rx-dose" onchange="calcRxQty(this)">
      <option value="1+0+1">1+0+1 (twice)</option><option value="1+1+1">1+1+1 (thrice)</option>
      <option value="1+0+0">1+0+0 (morning)</option><option value="0+0+1">0+0+1 (night)</option><option value="SOS">SOS (if needed)</option></select></label>
    <label style="margin:0">Days<input class="rx-days" type="number" min="1" value="5" oninput="calcRxQty(this)"></label>
    <label style="margin:0">Qty<input class="rx-qty" type="number" min="1" value="10" oninput="checkRxWarnings()"></label>
    <button type="button" class="icon-btn" title="Remove" onclick="this.closest('.rx-row').remove(); checkRxWarnings()"><i class="ph ph-x"></i></button>`;
  $("rxRows").appendChild(row);
}
/** RULE: expired medicines can be seen but never prescribed (blocked and logged). */
function medicineChosen(select) {
  const med = findById("inventory", select.value);
  if (med && daysUntil(med.expiry) < 0) {
    logRule("Pharmacy", "Expired medicine blocked", `${med.name} expired on ${fmtDate(med.expiry)} — not dispensed to ${consultPatient.name}`, "blocked");
    toast(`${med.name} expired on ${fmtDate(med.expiry)} and cannot be prescribed.`, "error");
  }
  const DOSE_BY_UNIT = { tablet: "1 tab", capsule: "1 cap", bottle: "5 ml", sachet: "1 sachet", inhaler: "2 puffs" };
  if (med) select.closest(".rx-row").querySelector(".rx-amount").value = DOSE_BY_UNIT[med.unit] || "1 unit";
  calcRxQty(select);
}
/** qty = tablets per day × days  (bottles / inhalers count as 1) */
function calcRxQty(el) {
  const row = el.closest(".rx-row");
  const med = findById("inventory", row.querySelector(".rx-med").value);
  const dose = row.querySelector(".rx-dose").value, days = +row.querySelector(".rx-days").value || 1;
  const perDay = dose === "SOS" ? 1 : dose.split("+").reduce((s, n) => s + +n, 0);
  const countable = med && ["tablet", "capsule", "sachet"].includes(med.unit);
  row.querySelector(".rx-qty").value = countable ? perDay * days : 1;
  checkRxWarnings();
}
/** Returns true if a medicine matches any of the patient's allergies. */
function allergyConflict(patient, med) {
  const allergies = patient.allergies.toLowerCase().split(/[,;]/).map((a) => a.trim()).filter((a) => a && a !== "none");
  const text = (med.name + " " + med.category).toLowerCase();
  return allergies.find((a) => text.includes(a.replace(/s$/, "")));
}
/** Reads all rows, shows allergy + stock warnings. Returns { items, errors, allergyHits }. */
let rxOverride = false;          // doctor ticked "override allergy" for this consultation
function checkRxWarnings() {
  const items = [], errors = [], allergyHits = [], notes = [], expired = [];
  document.querySelectorAll("#rxRows .rx-row").forEach((row) => {
    const med = findById("inventory", row.querySelector(".rx-med").value);
    if (!med) return;
    const qty = +row.querySelector(".rx-qty").value;
    items.push({ medicineId: med.id, name: med.name, dose: row.querySelector(".rx-amount").value.trim() || "1 tab",
                 dosage: row.querySelector(".rx-dose").value, days: +row.querySelector(".rx-days").value, qty });
    const hit = allergyConflict(consultPatient, med);
    if (hit) allergyHits.push(`${med.name} — patient is allergic to ${hit}`);
    if (daysUntil(med.expiry) < 0) expired.push(`${med.name}: EXPIRED on ${fmtDate(med.expiry)} — cannot be prescribed`);
    else if (qty > med.stock) errors.push(`${med.name}: only ${med.stock} in stock (needs ${qty})`);
    else if (med.stock - qty < RULES.REORDER_BELOW) notes.push(`${med.name} will fall below ${RULES.REORDER_BELOW} units (${med.stock - qty} left) — it will be added to the reorder list`);
    else if (med.stock - qty <= med.reorderLevel) notes.push(`${med.name} will drop to low stock (${med.stock - qty} left)`);
  });
  if (!allergyHits.length) rxOverride = false;
  const box = $("rxWarnings");
  if (box) box.innerHTML =
    allergyHits.map((t) => `<div class="allergy-alert"><i class="ph ph-warning"></i>ALLERGY CONFLICT: ${esc(t)}</div>`).join("") +
    (allergyHits.length ? `<label class="override-check"><input type="checkbox" ${rxOverride ? "checked" : ""} onchange="rxOverride=this.checked">
      <span>Override: I have reviewed this allergy and take clinical responsibility (recorded in the audit log)</span></label>` : "") +
    expired.map((t) => `<div class="allergy-alert"><i class="ph ph-hourglass-simple-low"></i>${esc(t)}</div>`).join("") +
    errors.map((t) => `<div class="allergy-alert"><i class="ph ph-package"></i>${esc(t)}</div>`).join("") +
    notes.map((t) => `<div class="tiny warn-inline"><i class="ph ph-trend-down"></i>${esc(t)}</div>`).join("");
  return { items, errors, allergyHits, expired };
}
/**
 * Saves the prescription, DEDUCTS medicines from inventory, and marks
 * the appointment Completed — all in one step.
 */
function savePrescription(event, aptId) {
  event.preventDefault();
  if (!guard("write_prescription")) return;
  const apt = findById("appointments", aptId);
  const p = getPatient(apt.patientId);
  const { items, errors, allergyHits, expired } = checkRxWarnings();
  // RULE (Pharmacy): never dispense expired medicine
  if (expired.length) {
    logRule("Pharmacy", "Expired medicine blocked", `${p.name}: ${expired.join("; ")}`, "blocked");
    toast("Remove the expired medicine before saving.", "error"); return;
  }
  // RULE (Pharmacy): cannot prescribe more than is in stock
  if (errors.length) {
    logRule("Pharmacy", "Prescription exceeds stock", `${p.name}: ${errors.join("; ")}`, "blocked");
    toast("Not enough stock — adjust the quantity.", "error"); return;
  }
  // RULE (Clinical Safety): drug-allergy conflict is blocked unless the doctor explicitly overrides
  if (allergyHits.length && !rxOverride) {
    logRule("Clinical Safety", "Drug-allergy conflict blocked", `${p.name}: ${allergyHits.join("; ")}`, "blocked");
    toast("Allergy conflict: choose another medicine or tick the override box.", "error"); return;
  }
  if (allergyHits.length) {
    logRule("Clinical Safety", "Allergy conflict overridden by doctor", `${p.name}: ${allergyHits.join("; ")}`, "override");
    logAudit("ALLERGY_OVERRIDE", `${apt.patientId}: ${allergyHits.join("; ")}`, "warn");
  }
  // RULE (Clinical Safety): abnormal vitals flag the visit Urgent
  const vitals = readVitals("cv") || apt.vitals;
  const flags = vitalsFlags(vitals);
  if (flags.length && apt.priority !== "Urgent") logRule("Clinical Safety", "Abnormal vitals flagged Urgent", `${p.name} (${p.id}): ${flags.join(", ")}`, "flagged");
  // Orders placed during the visit become lab / radiology records (worklist + billing)
  const diagnosis = $("rxDiagnosis").value.trim();
  const labOrders = [...document.querySelectorAll(".rx-lab:checked")].map((c) => orderLab(apt.patientId, c.value, aptId, flags.length ? "Urgent" : "Routine"));
  const imaging = [...document.querySelectorAll(".rx-img:checked")].map((c) => { const [m, part] = IMAGING_STUDIES[+c.value]; return orderImaging(apt.patientId, m, part, diagnosis, aptId); });
  const labs = [...labOrders.map((o) => ({ test: LAB_PANELS[o.panel].name, price: o.price, type: "lab", ref: o.id })),
                ...imaging.map((r) => ({ test: `${r.modality} ${r.part}`, price: r.price, type: "radiology", ref: r.id }))];
  if (vitals && JSON.stringify(vitals) !== JSON.stringify(apt.vitals)) recordVitals(apt.patientId, vitals, "Consultation");
  // 1) deduct stock
  items.forEach((i) => {
    const med = findById("inventory", i.medicineId);
    updateRecord("inventory", med.id, { stock: med.stock - i.qty });
    if (med.stock <= med.reorderLevel) toast(`Low stock alert: ${med.name} (${med.stock} left)`, "warn");
  });
  // 2) save prescription
  syncReorderList();                 // anything now below 10 units goes on the Admin reorder list
  const rx = insertRecord("prescriptions", { id: nextId("prescriptions", "RX-"), appointmentId: aptId, patientId: apt.patientId, doctorId: apt.doctorId,
    date: todayStr(), diagnosis: $("rxDiagnosis").value.trim(), notes: $("rxNotes").value.trim(), items, labs });
  // 3) close the consultation (vitals + priority are kept with the visit)
  updateRecord("appointments", aptId, { status: "Completed", vitals, priority: flags.length ? "Urgent" : apt.priority || "Routine" });
  logAudit("PRESCRIPTION_CREATE", `${rx.id} for ${apt.patientId} · ${items.length} medicine(s) deducted from inventory`);
  toast("Prescription saved and inventory updated.");
  navigate("queue");
  openPrescription(rx.id);
}

function renderDoctorRecords() {
  if (viewParams.patientId) {
    return `<div class="row"><button class="btn btn-light btn-sm" onclick="navigate('records',{q:'${esc(viewParams.q || "")}'})"><i class="ph ph-arrow-left"></i>All patients</button>
      <span class="tiny muted"><i class="ph ph-lock-simple"></i>Access to this chart is recorded in the audit log.</span></div>
      ${renderChart(viewParams.patientId, viewParams.section || "history", "doctor")}`;
  }
  const q = (viewParams.q || "").toLowerCase();
  const list = db.patients.filter((p) => !q || (p.name + p.id + p.phone).toLowerCase().includes(q));
  return `<div class="card">
    <div class="card-head"><h3><i class="ph ph-folder-user"></i>Patient Chart (EHR)</h3>
      <input placeholder="Search name, ID or phone…" style="margin:0;width:260px" value="${esc(viewParams.q || "")}" onchange="navigate('records',{q:this.value})"></div>
    <div class="table-wrap"><table>
      <thead><tr><th>Patient ID</th><th>Name</th><th>Age / Gender</th><th>Blood</th><th>Allergies</th><th>Chronic conditions</th><th>Alerts</th><th></th></tr></thead>
      <tbody>${list.map((p) => {
        const overdue = vaccineStatus(p.id).filter((s) => s.state === "Overdue").length;
        const pending = db.labOrders.filter((o) => o.patientId === p.id && o.status !== "Completed").length;
        return `<tr><td>${p.id}</td><td><strong>${esc(p.name)}</strong></td><td>${p.age} · ${esc(p.gender)}</td>
        <td><span class="badge badge-teal">${esc(p.bloodGroup)}</span></td>
        <td>${p.allergies !== "None" ? `<span class="badge badge-danger">${esc(p.allergies)}</span>` : `<span class="tiny muted">None</span>`}</td>
        <td class="tiny">${esc(p.chronicConditions || "—")}</td>
        <td><div class="row">${activeAdmission(p.id) ? `<span class="badge badge-info">In-patient</span>` : ""}${pending ? `<span class="badge badge-warning">${pending} lab pending</span>` : ""}${overdue ? `<span class="badge badge-danger">Vaccine overdue</span>` : ""}</div></td>
        <td><button class="btn btn-light btn-sm" onclick="openChart('${p.id}')"><i class="ph ph-folder-open"></i>Open chart</button></td></tr>`; }).join("") || emptyRow(8, "No patients found")}</tbody>
    </table></div>
    <p class="tiny muted mt"><i class="ph ph-lock-simple"></i>Every record you open is written to the security audit log.</p></div>`;
}
/** Opens a patient's full chart (doctor) and records the access in the audit log. */
function openChart(patientId, section = "history") {
  if (!guard("view_ehr", "Electronic Health Record")) return;
  logAudit("VIEW_EHR", `Opened full chart of ${patientId}`);
  closeModal();
  navigate("records", { patientId, section });
}

/* =====================================================================
   11. RECEPTIONIST DASHBOARD
   ===================================================================== */
const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

function renderReceptionRegister() {
  const nextPid = "SC-P-" + (db.counters.patients + 1);
  const recent = db.patients.slice(-6).reverse();
  return `<div class="grid-3-1">
    <div class="card"><div class="card-head"><h3><i class="ph ph-user-plus"></i>New Patient Registration</h3><span class="badge badge-teal">Next ID: ${nextPid}</span></div>
      <form class="form-grid" onsubmit="registerPatient(event)">
        <label class="full">Full name<input id="rgName" required maxlength="60" placeholder="e.g. Ahmed Khan"></label>
        <label>CNIC / B-Form<input id="rgCnic" required placeholder="35202-1234567-1" maxlength="15" inputmode="numeric" oninput="formatCNIC(this)" title="Format: XXXXX-XXXXXXX-X"></label>
        <label>Mobile number<input id="rgPhone" required placeholder="0300-1234567" pattern="03\\d{2}-?\\d{7}" title="Format: 0300-1234567"></label>
        <label>Age<input id="rgAge" type="number" min="0" max="120" required></label>
        <label>Gender<select id="rgGender"><option>Male</option><option>Female</option><option>Other</option></select></label>
        <label>Blood group<select id="rgBlood">${BLOOD_GROUPS.map((b) => `<option>${b}</option>`).join("")}</select></label>
        <label>Email (optional — creates portal login)<input id="rgEmail" type="email" placeholder="name@example.com"></label>
        <label>Height (cm, optional)<input id="rgHeight" type="number" min="40" max="230" placeholder="e.g. 170"></label>
        <label class="full">Known allergies<input id="rgAllergies" placeholder="e.g. Penicillin, Peanuts (or None)" value="None"></label>
        <label>Chronic conditions<input id="rgChronic" placeholder="e.g. Diabetes, Hypertension" maxlength="120"></label>
        <label>Family history<input id="rgFamily" placeholder="e.g. Father: heart disease" maxlength="120"></label>
        <label class="full">Address<input id="rgAddress" placeholder="House, street, area, city"></label>
        <div class="full"><button class="btn btn-primary btn-block"><i class="ph ph-user-plus"></i>Register Patient</button></div>
      </form>
    </div>
    <div class="card"><h3><i class="ph ph-clock-counter-clockwise"></i>Recently registered</h3>
      <div class="list">${recent.map((p) => `<div class="list-item"><div><div class="title">${esc(p.name)}</div>
        <span class="tiny muted">${p.id} · ${maskCNIC(p.cnic)}</span></div>
        <div class="row"><button class="btn btn-light btn-sm" onclick="openIdCard('${p.id}')" title="Print ID card"><i class="ph ph-identification-card"></i>ID card</button>
        <button class="btn btn-light btn-sm" onclick="navigate('appointments',{patientId:'${p.id}'})">Book</button></div></div>`).join("")}</div>
    </div></div>`;
}
/** Auto-inserts the dashes while typing: 3520212345671 → 35202-1234567-1 */
function formatCNIC(input) {
  const d = input.value.replace(/\D/g, "").slice(0, 13);
  input.value = d.length > 12 ? `${d.slice(0, 5)}-${d.slice(5, 12)}-${d.slice(12)}` : d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}
async function registerPatient(event) {
  event.preventDefault();
  if (!guard("register_patient")) return;
  const cnic = $("rgCnic").value.trim();
  let phone = $("rgPhone").value.trim();
  // RULE (Data Quality): Pakistani CNIC must be XXXXX-XXXXXXX-X (13 digits)
  if (!/^\d{5}-\d{7}-\d$/.test(cnic)) {
    logRule("Data Quality", "Invalid CNIC format blocked", `"${cnic || "(empty)"}" entered for ${$("rgName").value.trim() || "new patient"} — required XXXXX-XXXXXXX-X`, "blocked");
    return toast("CNIC must be 13 digits in the format XXXXX-XXXXXXX-X", "error");
  }
  if (!/^03\d{2}-?\d{7}$/.test(phone)) return toast("Phone must look like 0300-1234567", "error");
  if (!phone.includes("-")) phone = phone.slice(0, 4) + "-" + phone.slice(4);
  // RULE (Data Quality): one CNIC = one patient record
  const dup = db.patients.find((p) => p.cnic === cnic);
  if (dup) {
    logRule("Data Quality", "Duplicate CNIC registration blocked", `${maskCNIC(cnic)} already belongs to ${dup.name} (${dup.id})`, "blocked");
    return toast(`This CNIC is already registered to ${dup.name} (${dup.id}).`, "error");
  }
  const email = $("rgEmail").value.trim().toLowerCase();
  if (email && db.users.some((u) => u.email === email)) return toast("That email already has an account.", "error");

  db.counters.patients++;                                     // auto-generate unique Patient ID
  const p = insertRecord("patients", {
    id: "SC-P-" + db.counters.patients, name: $("rgName").value.trim(), cnic, phone, email,
    age: +$("rgAge").value, gender: $("rgGender").value, bloodGroup: $("rgBlood").value,
    allergies: $("rgAllergies").value.trim() || "None", address: $("rgAddress").value.trim(), registeredOn: todayStr(),
    chronicConditions: $("rgChronic").value.trim(), familyHistory: $("rgFamily").value.trim(), heightCm: +$("rgHeight").value || null
  });
  if (email) { db.users.push(await createUserObject({ email, password: "patient123", role: "patient", name: p.name, linkedId: p.id })); saveDB(); }
  logAudit("PATIENT_REGISTER", `${p.id} registered${email ? " with portal account" : ""}`);
  openModal(`<div class="center"><div class="state-icon success"><i class="ph ph-check-circle"></i></div><h2>Patient Registered</h2>
    <p>Unique Patient ID</p><p style="font-size:2rem;font-weight:800;color:var(--teal)">${p.id}</p>
    <p class="muted">${esc(p.name)} · ${maskCNIC(p.cnic)} · Blood ${esc(p.bloodGroup)}</p>
    ${email ? `<p class="tiny muted mt">Portal login: ${esc(email)} / patient123 (patient should change it)</p>` : ""}
    <div class="row mt" style="justify-content:center"><button class="btn btn-primary" onclick="closeModal();navigate('appointments',{patientId:'${p.id}'})"><i class="ph ph-calendar-blank"></i>Book Appointment</button>
    <button class="btn btn-light" onclick="openIdCard('${p.id}')"><i class="ph ph-identification-card"></i>Print ID card</button>
    <button class="btn btn-light" onclick="closeModal();navigate('register')">Register another</button></div></div>`, 520);
}

function renderReceptionAppointments() {
  const date = viewParams.listDate || todayStr();
  const pre = viewParams;
  const fDoc = viewParams.listDoctor || "", fStatus = viewParams.listStatus || "";
  const dayList = db.appointments.filter((a) => a.date === date);
  const list = dayList.filter((a) => (!fDoc || a.doctorId === fDoc) && (!fStatus || a.status === fStatus)).sort((a, b) => a.time.localeCompare(b.time));
  const count = (st) => dayList.filter((a) => a.status === st).length;
  const ref = pre.referralId && findById("referrals", pre.referralId);
  const keep = `listDate:'${date}',listDoctor:'${fDoc}',listStatus:'${fStatus}'`;
  afterRenderHooks.push(() => refreshSlots("rs"));
  return `<div class="grid-2">
    <div class="card"><h3><i class="ph ph-calendar-blank"></i>Schedule Appointment</h3>
      ${ref ? `<div class="rule-note"><i class="ph ph-arrow-square-out"></i><span>Booking for referral ${ref.id}: ${esc(ref.reason)} (${esc(ref.urgency)})</span></div>` : ""}
      <form onsubmit="scheduleAppointment(event)">
        <label>Patient<select id="rsPatient" required><option value="">Select patient…</option>
          ${db.patients.map((p) => `<option value="${p.id}" ${p.id === pre.patientId ? "selected" : ""}>${p.id} — ${esc(p.name)} (${esc(p.phone)})</option>`).join("")}</select></label>
        <label>Doctor (ranked by rating)<select id="rsDoctor" required onchange="refreshSlots('rs', true)"><option value="">Select doctor…</option>
          ${rankedDoctors().map((d, i) => `<option value="${d.id}" ${d.id === pre.doctorId ? "selected" : ""} ${d.status === "On Leave" ? "disabled" : ""}>
            #${i + 1} ${esc(d.name)} — ${esc(d.specialty)} · Rating ${d.rating.toFixed(1)} · ${pkr(d.fee)}${d.status === "On Leave" ? " (On Leave)" : ""}</option>`).join("")}</select></label>
        <label>Date<input id="rsDate" type="date" required min="${todayStr()}" value="${todayStr()}" onchange="refreshSlots('rs', true)"></label>
        <label>Time slot</label><div id="rsSlots"></div><input type="hidden" id="rsTime">
        <label class="mt">Reason for visit<input id="rsReason" placeholder="e.g. Fever, follow-up" maxlength="80"></label>
        <button class="btn btn-primary btn-block"><i class="ph ph-check"></i>Confirm Appointment</button>
      </form>
    </div>
    <div class="card"><div class="card-head"><h3><i class="ph ph-calendar-blank"></i>Appointments</h3>
        <input type="date" value="${date}" style="margin:0;width:auto" onchange="navigate('appointments',{listDate:this.value,listDoctor:'${fDoc}',listStatus:'${fStatus}'})"></div>
      <div class="row" style="margin-bottom:.7rem">
        <select style="margin:0;flex:1" onchange="navigate('appointments',{listDate:'${date}',listStatus:'${fStatus}',listDoctor:this.value})"><option value="">All doctors</option>
          ${db.doctors.map((d) => `<option value="${d.id}" ${d.id === fDoc ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select>
        <select style="margin:0;flex:1" onchange="navigate('appointments',{listDate:'${date}',listDoctor:'${fDoc}',listStatus:this.value})"><option value="">All statuses (${dayList.length})</option>
          ${["Scheduled", "Waiting", "Completed", "Cancelled"].map((st) => `<option value="${st}" ${st === fStatus ? "selected" : ""}>${st} (${count(st)})</option>`).join("")}</select></div>
      <div class="list">${list.map((a) => {
        const p = getPatient(a.patientId), d = getDoctor(a.doctorId);
        const actions = a.status === "Scheduled" ? `<button class="btn btn-secondary btn-sm" onclick="openCheckIn('${a.id}')">Check-in</button>
            <button class="btn btn-light btn-sm" onclick="setAptStatus('${a.id}','Cancelled')">Cancel</button>` : "";
        return `<div class="list-item"><div><div class="title">${fmtTime(a.time)} · ${esc(p.name)}</div>
          <span class="tiny muted">${a.id} · ${esc(d.name)} · ${esc(a.reason)}</span></div>
          <div class="row">${a.priority === "Urgent" && a.status !== "Completed" ? statusBadge("Urgent") : ""}${a.followUp ? `<span class="badge badge-teal">Follow-up</span>` : ""}${statusBadge(a.status)}${actions}</div></div>`;
      }).join("") || `<p class="empty">No appointments on ${fmtDate(date)}.</p>`}</div>
    </div></div>`;
}
function scheduleAppointment(event) {
  event.preventDefault();
  if (!guard("schedule_appointment")) return;
  const apt = createAppointment($("rsPatient").value, $("rsDoctor").value, $("rsDate").value, $("rsTime").value, $("rsReason").value.trim());
  if (!apt) return;
  if (viewParams.referralId) {
    updateRecord("referrals", viewParams.referralId, { status: "Appointment booked", appointmentId: apt.id });
    logAudit("REFERRAL_BOOKED", `${viewParams.referralId} → ${apt.id}`);
  }
  toast(`Appointment ${apt.id} booked · SMS confirmation sent.`);
  navigate("appointments", { listDate: apt.date });
}
/** Check-in = triage: the nurse/receptionist records vital signs. Abnormal readings flag the visit Urgent. */
function openCheckIn(aptId) {
  const a = findById("appointments", aptId), p = getPatient(a.patientId);
  openModal(`<h2>Check-in &amp; triage</h2>
    <p class="muted">${esc(p.name)} (${p.id}) · ${fmtTime(a.time)} with ${esc(getDoctor(a.doctorId).name)}</p>
    <p class="tiny muted mt">Normal limits: BP up to ${RULES.BP_SYS}/${RULES.BP_DIA} mmHg · Temp up to ${RULES.TEMP_F} °F · SpO2 ${RULES.SPO2}% or more</p>
    <div class="mt">${vitalsInputsHTML("ci", a.vitals)}</div>
    <div class="row mt"><button class="btn btn-primary" onclick="saveCheckIn('${a.id}')"><i class="ph ph-check"></i>Check in patient</button>
      <button class="btn btn-light" onclick="closeModal()">Cancel</button></div>`, 620);
}
function saveCheckIn(aptId) {
  if (!guard("record_vitals", "triage vital signs")) return;
  const a = findById("appointments", aptId), p = getPatient(a.patientId);
  const vitals = readVitals("ci");
  const flags = vitalsFlags(vitals);
  updateRecord("appointments", aptId, { status: "Waiting", vitals, priority: flags.length ? "Urgent" : "Routine" });
  logAudit("APPOINTMENT_STATUS", `${aptId} → Waiting (checked in${vitals ? ", vitals recorded" : ""})`);
  closeModal();
  if (flags.length) {
    logRule("Clinical Safety", "Abnormal vitals flagged Urgent", `${p.name} (${p.id}): ${flags.join(", ")}`, "flagged");
    toast(`URGENT: ${p.name} has abnormal vitals and was moved to the top of the doctor's queue.`, "warn");
  } else toast("Patient checked in.");
  navigate("appointments", { listDate: viewParams.listDate, listDoctor: viewParams.listDoctor, listStatus: viewParams.listStatus });
}
async function setAptStatus(aptId, status) {
  if (!guard("schedule_appointment")) return;
  if (status === "Cancelled" && !(await askConfirm("Cancel this appointment?", "Cancel appointment"))) return;
  updateRecord("appointments", aptId, { status });
  logAudit("APPOINTMENT_STATUS", `${aptId} → ${status}`);
  toast(`Appointment ${status === "Waiting" ? "checked in" : status.toLowerCase()}.`);
  navigate("appointments", viewParams);
}

/* ----- Billing -----
   Invoices are built AUTOMATICALLY from the visit:
     consultation fee (50% off for a follow-up) + lab tests ordered + medicines prescribed
   then the 20% senior-citizen discount is applied for patients aged 60+.
   Bed charges (days × ward rate) are billed at discharge — see the Beds section. */
let billDraft = null;    // invoice being prepared: { patientId, appointmentId, items: [{desc, qty, price, type}] }
const QUICK_ITEMS = [...LAB_TESTS.slice(0, 4).map(([d, p]) => [d, p, "lab"]), ["Dressing / injection", 250, "service"]];

/** Items of the draft plus the automatic senior discount (if the patient is 60+). */
function draftItemsWithDiscounts() {
  const senior = seniorDiscountLine(getPatient(billDraft.patientId), billDraft.items);
  return senior ? [...billDraft.items, senior] : billDraft.items.slice();
}

function renderReceptionBilling() {
  const pending = db.appointments.filter((a) => a.status === "Completed" && !db.bills.some((b) => b.appointmentId === a.id))
    .sort((a, b) => b.date.localeCompare(a.date));
  const orderOnly = db.patients.filter((p) => !pending.some((a) => a.patientId === p.id) && unbilledOrders(p.id).length);
  const bills = db.bills.slice().reverse().slice(0, 15);
  const draftPatient = billDraft && getPatient(billDraft.patientId);
  const draftItems = billDraft ? draftItemsWithDiscounts() : [];
  const draftTotal = draftItems.reduce((s, i) => s + i.qty * i.price, 0);
  return `
    <div class="stats">
      ${statTile("receipt", "Awaiting billing", pending.length + orderOnly.length, "warning")}
      ${statTile("money", "Collected today", pkr(revenueOn(todayStr())), "success")}
      ${statTile("warning-circle", "Unpaid invoices", db.bills.filter((b) => b.status === "Unpaid").length, "danger")}
    </div>
    <div class="grid-2 billing-grid">
      <div class="card"><h3><i class="ph ph-hourglass-medium"></i>Completed consultations awaiting invoice</h3>
        <div class="list">${pending.map((a) => { const p = getPatient(a.patientId);
          return `<div class="list-item"><div><div class="title">${esc(p.name)}
            ${a.followUp ? `<span class="badge badge-teal">Follow-up</span>` : ""}${p.age >= RULES.SENIOR_AGE ? `<span class="badge badge-info">Senior 60+</span>` : ""}</div>
          <span class="tiny muted">${a.id} · ${fmtDate(a.date)} · ${esc(getDoctor(a.doctorId).name)}</span></div>
          <button class="btn btn-primary btn-sm" onclick="startBill('${a.id}')">Create Invoice</button></div>`; }).join("") || `<p class="empty">All consultations are billed.</p>`}</div>
        ${orderOnly.length ? `<h4 class="mt" style="margin-bottom:.5rem">Unbilled lab, imaging &amp; vaccine orders</h4><div class="list">${orderOnly.map((p) => { const o = unbilledOrders(p.id);
          return `<div class="list-item"><div><div class="title">${esc(p.name)}</div><span class="tiny muted">${p.id} · ${o.map((i) => esc(i.desc)).join(", ")}</span></div>
          <div class="row"><strong>${pkr(o.reduce((t, i) => t + i.price, 0))}</strong><button class="btn btn-secondary btn-sm" onclick="startBill(null,'${p.id}')">Invoice</button></div></div>`; }).join("")}</div>` : ""}
        <div class="row mt"><select id="walkinPatient" style="margin:0;flex:1"><option value="">Walk-in / other patient…</option>
          ${db.patients.map((p) => `<option value="${p.id}">${p.id} — ${esc(p.name)}</option>`).join("")}</select>
          <button class="btn btn-light" onclick="startBill(null, $('walkinPatient').value)">New invoice</button></div>
      </div>
      <div class="card"><h3><i class="ph ph-credit-card"></i>Invoice builder <span class="tiny muted" style="font-weight:500">charges calculated automatically</span></h3>
        ${!billDraft ? `<p class="empty">Select a consultation on the left. Consultation, lab and medicine charges are added automatically.</p>` : `
          <p><strong>${esc(draftPatient.name)}</strong> <span class="tiny muted">${billDraft.patientId} · age ${draftPatient.age}${billDraft.appointmentId ? " · " + billDraft.appointmentId : ""}</span></p>
          ${draftPatient.age >= RULES.SENIOR_AGE ? `<div class="rule-note ok"><i class="ph ph-seal-percent"></i><span>Senior citizen (${draftPatient.age} yrs): 20% discount applied automatically.</span></div>` : ""}
          <div class="table-wrap mt"><table class="invoice-table"><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th><th></th></tr></thead><tbody>
            ${draftItems.map((i, n) => { const auto = n >= billDraft.items.length || itemType(i) === "discount";   // rule-based lines cannot be removed by hand
              return `<tr class="${itemType(i) === "discount" ? "discount-row" : ""}"><td>${esc(i.desc)}<div class="tiny muted">${ITEM_TYPES[itemType(i)]}</div></td>
              <td>${i.qty}</td><td>${pkr(i.price)}</td><td>${pkr(i.qty * i.price)}</td>
              <td>${auto ? `<span class="tiny muted">auto</span>` : `<button class="icon-btn" style="height:30px;width:30px" onclick="removeBillItem(${n})"><i class="ph ph-x"></i></button>`}</td></tr>`; }).join("")}
            <tr class="total-row"><td colspan="3"><strong>TOTAL</strong></td><td colspan="2"><strong>${pkr(draftTotal)}</strong></td></tr>
          </tbody></table></div>
          ${breakdownHTML(draftItems)}
          <div class="row mt">${QUICK_ITEMS.map(([d, p, t]) => `<button class="btn btn-light btn-sm" onclick="addBillItem('${d}',1,${p},'${t}')"><i class="ph ph-plus"></i>${d}</button>`).join("")}</div>
          <div class="row mt"><input id="biDesc" placeholder="Custom item" style="flex:2;margin:0"><input id="biQty" type="number" value="1" min="1" style="flex:.6;margin:0">
            <input id="biPrice" type="number" placeholder="Price" min="0" style="flex:1;margin:0">
            <button class="btn btn-light" onclick="addBillItem($('biDesc').value.trim(), +$('biQty').value, +$('biPrice').value, 'service')">Add</button></div>
          <div class="form-grid mt">
            <label>Payment method<select id="biMethod">${["Cash", "JazzCash", "EasyPaisa", "Card", "Bank Transfer"].map((m) => `<option>${m}</option>`).join("")}</select></label>
            <label>Status<select id="biStatus"><option>Paid</option><option>Unpaid</option></select></label></div>
          <div class="row"><button class="btn btn-primary" onclick="createBill()"><i class="ph ph-receipt"></i>Generate Receipt</button>
            <button class="btn btn-outline" onclick="billDraft=null;navigate('billing')">Discard</button></div>`}
      </div>
    </div>
    <div class="card"><h3><i class="ph ph-files"></i>Recent invoices</h3><div class="table-wrap"><table>
      <thead><tr><th>Invoice</th><th>Date</th><th>Patient</th><th>Items</th><th>Total</th><th>Method</th><th>Status</th><th></th></tr></thead>
      <tbody>${bills.map((b) => `<tr><td>${b.id}</td><td>${fmtDate(b.date)}</td><td>${esc(getPatient(b.patientId).name)}</td><td>${b.items.length}</td>
        <td><strong>${pkr(b.total)}</strong></td><td>${esc(b.method)}</td><td>${statusBadge(b.status)}</td>
        <td><div class="row"><button class="btn btn-light btn-sm" onclick="openReceipt('${b.id}')">Receipt</button>
          ${b.status === "Unpaid" ? `<button class="btn btn-secondary btn-sm" onclick="markPaid('${b.id}')">Mark paid</button>` : ""}</div></td></tr>`).join("") || emptyRow(8, "No invoices yet")}</tbody>
    </table></div></div>`;
}
/** Lab tests, imaging and vaccines for this patient that have a price but are not on any invoice yet. */
function unbilledOrders(patientId) {
  const items = [];
  db.labOrders.filter((o) => o.patientId === patientId && !o.billId && o.price > 0)
    .forEach((o) => items.push({ desc: "Lab: " + LAB_PANELS[o.panel].name, qty: 1, price: o.price, type: "lab", ref: ["labOrders", o.id] }));
  db.radiology.filter((r) => r.patientId === patientId && !r.billId && r.price > 0)
    .forEach((r) => items.push({ desc: `Imaging: ${r.modality} — ${r.part}`, qty: 1, price: r.price, type: "radiology", ref: ["radiology", r.id] }));
  db.vaccinations.filter((v) => v.patientId === patientId && !v.billId && v.price > 0)
    .forEach((v) => items.push({ desc: `Vaccine: ${v.vaccine} (dose ${v.doseNo})`, qty: 1, price: v.price, type: "vaccine", ref: ["vaccinations", v.id] }));
  return items;
}
/** Builds an invoice automatically: consultation (follow-up discount) + unbilled labs / imaging / vaccines + every prescribed medicine × unit price. */
function startBill(aptId, patientId) {
  if (!guard("manage_billing")) return;
  if (aptId) {
    const a = findById("appointments", aptId), d = getDoctor(a.doctorId);
    const rx = db.prescriptions.find((r) => r.appointmentId === aptId);
    const items = [{ desc: "Consultation — " + d.name, qty: 1, price: d.fee, type: "consultation" }];
    if (a.followUp) items.push({ desc: `Follow-up visit discount (50%, returning within ${RULES.FOLLOW_UP_DAYS} days)`, qty: 1,
                                 price: -Math.round(d.fee * RULES.FOLLOW_UP_DISCOUNT), type: "discount" });
    items.push(...unbilledOrders(a.patientId));
    if (rx) {
      rx.items.forEach((i) => items.push({ desc: i.name, qty: i.qty, price: findById("inventory", i.medicineId)?.price || 0, type: "medicine" }));
    }
    billDraft = { patientId: a.patientId, appointmentId: aptId, items };
  } else {
    if (!patientId) return toast("Select a patient first.", "error");
    billDraft = { patientId, appointmentId: null, items: unbilledOrders(patientId) };
  }
  navigate("billing");
}
function addBillItem(desc, qty, price, type = "service") {
  if (!desc || !(qty > 0) || !(price >= 0)) return toast("Enter item name, quantity and price.", "error");
  billDraft.items.push({ desc, qty, price, type });
  navigate("billing");
}
function removeBillItem(index) { billDraft.items.splice(index, 1); navigate("billing"); }
function createBill() {
  if (!guard("manage_billing")) return;
  if (!billDraft.items.length) return toast("Invoice has no items.", "error");
  const p = getPatient(billDraft.patientId);
  const items = draftItemsWithDiscounts();
  const bill = insertRecord("bills", { id: nextId("bills", "INV-"), patientId: billDraft.patientId, appointmentId: billDraft.appointmentId,
    date: todayStr(), items, total: Math.max(0, items.reduce((s, i) => s + i.qty * i.price, 0)),
    status: $("biStatus").value, method: $("biMethod").value });
  items.filter((i) => i.ref).forEach((i) => updateRecord(i.ref[0], i.ref[1], { billId: bill.id }));   // mark orders as billed
  logAudit("BILL_CREATE", `${bill.id} for ${bill.patientId} · ${pkr(bill.total)} (${bill.status})`);
  const b = billBreakdown(items);
  logRule("Billing", "Charges auto-calculated", `${bill.id} for ${p.name}: ` + Object.keys(ITEM_TYPES).filter((t) => b[t] && t !== "discount")
    .map((t) => `${ITEM_TYPES[t]} ${pkr(b[t])}`).join(", ") + ` → total ${pkr(bill.total)}`, "applied");
  if (items.some((i) => /^Follow-up/.test(i.desc))) logRule("Billing", "Follow-up discount applied", `${bill.id}: 50% off consultation for ${p.name}`, "applied");
  if (items.some((i) => /^Senior citizen/.test(i.desc))) logRule("Billing", "Senior citizen discount applied", `${bill.id}: 20% off for ${p.name} (age ${p.age})`, "applied");
  billDraft = null;
  navigate("billing");
  openReceipt(bill.id);
}
function markPaid(billId, method) {
  if (!guard("manage_billing")) return;
  updateRecord("bills", billId, method ? { status: "Paid", method } : { status: "Paid" });
  logAudit("BILL_PAID", `${billId} marked as paid`);
  toast("Invoice marked as paid.");
  if (currentTab === "billing") navigate("billing");
}

/* ----- Patient Communication Hub (simulated SMS / WhatsApp) ----- */
function reminderText(apt, channel) {
  const p = getPatient(apt.patientId), d = getDoctor(apt.doctorId);
  const greet = channel === "WhatsApp" ? `Assalam-o-Alaikum ${p.name},` : `ShifaCare: Dear ${p.name},`;
  return `${greet}\nReminder: your appointment with ${d.name} (${d.specialty}) is on ${fmtDate(apt.date)} at ${fmtTime(apt.time)}.\nToken: ${apt.id}. Please arrive 10 minutes early and bring your CNIC.\nReply C to confirm. Helpline 042-3555-0100`;
}
function renderReceptionComms() {
  const upcoming = db.appointments.filter((a) => a.date >= todayStr() && ["Scheduled", "Waiting"].includes(a.status))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const tomorrow = upcoming.filter((a) => a.date === todayStr(1)).length;
  afterRenderHooks.push(() => fillReminder());
  return `<div class="grid-2">
    <div class="card"><h3><i class="ph ph-quotes"></i>Send Appointment Reminder</h3>
      <label>Appointment<select id="cmApt" onchange="fillReminder()">${upcoming.map((a) => `<option value="${a.id}">${fmtDate(a.date)} ${fmtTime(a.time)} — ${esc(getPatient(a.patientId).name)} · ${esc(getDoctor(a.doctorId).name)}</option>`).join("") || `<option value="">No upcoming appointments</option>`}</select></label>
      <label>Channel<select id="cmChannel" onchange="fillReminder()"><option>WhatsApp</option><option>SMS</option></select></label>
      <label>Message<textarea id="cmText" rows="5" oninput="$('cmPreview').textContent=this.value"></textarea></label>
      <div class="phone-preview"><div class="tiny muted" style="margin-bottom:.4rem" id="cmTo">Preview</div><div class="bubble" id="cmPreview"></div></div>
      <div class="row mt"><button class="btn btn-primary" onclick="sendReminder()" ${upcoming.length ? "" : "disabled"}><i class="ph ph-paper-plane-tilt"></i>Send Reminder</button>
        <button class="btn btn-secondary" onclick="sendBulkReminders()" ${tomorrow ? "" : "disabled"}>Send all for tomorrow (${tomorrow})</button></div>
      <p class="tiny muted mt">Simulation: in a live system this would call an SMS gateway or the WhatsApp Business API over HTTPS.</p>
    </div>
    <div class="card"><h3><i class="ph ph-chats-circle"></i>Message Log</h3>
      <div class="list" style="max-height:520px;overflow-y:auto">${db.messages.slice().reverse().map((m) => `
        <div class="msg ${m.channel === "WhatsApp" ? "whatsapp" : ""}"><div class="row space-between">
          <strong>${esc(getPatient(m.patientId)?.name || "")} · ${esc(m.to)}</strong>
          <span class="row"><span class="badge ${m.channel === "WhatsApp" ? "badge-success" : "badge-info"}">${m.channel}</span>${statusBadge(m.status)}</span></div>
          <div class="tiny muted">${fmtDateTime(m.time)}</div><div style="white-space:pre-wrap;margin-top:.3rem">${esc(m.text)}</div></div>`).join("") || `<p class="empty">No messages yet.</p>`}</div>
    </div></div>`;
}
function fillReminder() {
  const apt = findById("appointments", $("cmApt").value);
  if (!apt) return;
  const text = reminderText(apt, $("cmChannel").value);
  $("cmText").value = text;
  $("cmPreview").textContent = text;
  $("cmTo").textContent = `To: ${getPatient(apt.patientId).phone} via ${$("cmChannel").value}`;
}
function sendMessage(apt, channel, text) {
  const p = getPatient(apt.patientId);
  const msg = insertRecord("messages", { id: nextId("messages", "MSG-"), time: new Date().toISOString(), patientId: p.id, to: p.phone, channel, text, status: "Sent" });
  // Simulate the network: the gateway confirms delivery after 2 seconds
  setTimeout(() => { updateRecord("messages", msg.id, { status: "Delivered" }); if (currentTab === "comms") navigate("comms"); }, 2000);
  return msg;
}
function sendReminder() {
  if (!guard("send_reminders")) return;
  const apt = findById("appointments", $("cmApt").value);
  const text = $("cmText").value.trim();
  if (!apt || !text) return toast("Choose an appointment and write a message.", "error");
  sendMessage(apt, $("cmChannel").value, text);
  logAudit("REMINDER_SENT", `${$("cmChannel").value} reminder for ${apt.id} to ${apt.patientId}`);
  toast("Reminder sent.");
  navigate("comms");
}
function sendBulkReminders() {
  if (!guard("send_reminders")) return;
  const list = db.appointments.filter((a) => a.date === todayStr(1) && a.status === "Scheduled");
  list.forEach((a) => sendMessage(a, "SMS", reminderText(a, "SMS")));
  logAudit("REMINDER_BULK", `${list.length} SMS reminders sent for tomorrow`);
  toast(`${list.length} reminder(s) sent.`);
  navigate("comms");
}

/* =====================================================================
   11b. WARD & BED MANAGEMENT (IPD — In-Patient Department)
   Bed life-cycle:  Available → (admit) → Occupied → (discharge) →
                    Needs Sanitization → (cleaned) → Available
   Rules: only Available beds can be assigned; bed charges = days × ward
   rate; discharge is blocked while the patient has any unpaid bill.
   ===================================================================== */
const BED_STATUS_CLASS = { Available: "available", Occupied: "occupied", "Needs Sanitization": "cleaning" };

function renderBeds() {
  const count = (s) => db.beds.filter((b) => b.status === s).length;
  const occupied = count("Occupied");
  const dailyIncome = db.admissions.filter((a) => a.status === "Admitted").reduce((s, a) => s + WARDS[a.ward].rate, 0);
  const history = db.admissions.filter((a) => a.status === "Discharged").sort((a, b) => b.dischargedOn.localeCompare(a.dischargedOn)).slice(0, 6);
  return `
    <div class="stats">
      ${statTile("bed", "Bed occupancy", `${Math.round((occupied / db.beds.length) * 100)}%`, "navy")}
      ${statTile("check-circle", "Available", count("Available"), "success")}
      ${statTile("user", "Occupied", occupied, "teal")}
      ${statTile("spray-bottle", "Needs sanitization", count("Needs Sanitization"), "warning")}
      ${statTile("money", "Bed charges / day", pkr(dailyIncome), "success")}
    </div>
    <div class="card">
      <div class="card-head">
        <div class="bed-legend">${Object.keys(BED_STATUS_CLASS).map((s) => `<span class="legend-item ${BED_STATUS_CLASS[s]}">${s}</span>`).join("")}</div>
        <button class="btn btn-primary" onclick="openAdmitForm()"><i class="ph ph-user-plus"></i>Admit patient</button>
      </div>
      ${Object.entries(WARDS).map(([ward, w]) => {
        const beds = db.beds.filter((b) => b.ward === ward);
        return `<div class="ward">
          <div class="ward-head"><h4><i class="ph ph-${w.icon}"></i>${ward} Ward</h4>
            <span class="tiny muted"><strong class="num">${beds.filter((b) => b.status === "Occupied").length}/${beds.length}</strong> occupied · <span class="num">${pkr(w.rate)}</span> per day</span></div>
          <div class="bed-grid">${beds.map(bedCardHTML).join("")}</div></div>`;
      }).join("")}
    </div>
    <div class="card"><h3><i class="ph ph-clock-counter-clockwise"></i>Recent discharges</h3><div class="table-wrap"><table>
      <thead><tr><th>Admission</th><th>Patient</th><th>Bed</th><th>Admitted</th><th>Discharged</th><th>Days</th><th>Bed charges</th><th>Invoice</th></tr></thead>
      <tbody>${history.map((a) => `<tr><td>${a.id}</td><td>${esc(getPatient(a.patientId).name)}</td><td>${a.bedId} · ${a.ward}</td>
        <td>${fmtDate(a.admittedOn)}</td><td>${fmtDate(a.dischargedOn)}</td><td>${bedDays(a, a.dischargedOn)}</td><td>${pkr(bedCharge(a, a.dischargedOn))}</td>
        <td>${a.billId && findById("bills", a.billId) ? `<button class="btn btn-light btn-sm" onclick="openReceipt('${a.billId}')">${a.billId}</button>` : "—"}</td></tr>`).join("") || emptyRow(8, "No discharges yet")}</tbody>
    </table></div></div>`;
}

function bedCardHTML(b) {
  const adm = db.admissions.find((a) => a.bedId === b.id && a.status === "Admitted");
  const p = adm && getPatient(adm.patientId);
  let body = "", action = "";
  if (b.status === "Occupied" && adm) {
    body = `<div class="bed-patient">${esc(p.name)}</div>
      <div class="tiny muted">${p.id} · ${p.age}y · since ${fmtDate(adm.admittedOn)}</div>
      <div class="tiny muted">${esc(adm.reason)}</div>
      <div class="bed-charge"><span>${bedDays(adm)} day(s) × ${pkr(WARDS[b.ward].rate)}</span><strong class="num">${pkr(bedCharge(adm))}</strong></div>`;
    action = `<button class="btn btn-light btn-sm btn-block" onclick="dischargePatient('${adm.id}')"><i class="ph ph-sign-out"></i>Discharge</button>`;
  } else if (b.status === "Needs Sanitization") {
    body = `<div class="tiny muted">Patient discharged. Bed must be cleaned before the next admission.</div>`;
    action = `<button class="btn btn-light btn-sm btn-block" onclick="markSanitized('${b.id}')"><i class="ph ph-sparkle"></i>Mark sanitized</button>`;
  } else {
    body = `<div class="tiny muted">Clean and ready</div>`;
    action = `<button class="btn btn-primary btn-sm btn-block" onclick="openAdmitForm('${b.id}')"><i class="ph ph-plus"></i>Admit</button>`;
  }
  return `<div class="bed-card ${BED_STATUS_CLASS[b.status]}">
    <div class="bed-top"><strong class="num">${b.id}</strong>${statusBadge(b.status)}</div>
    <div class="bed-body">${body}</div>${action}</div>`;
}

function openAdmitForm(bedId) {
  if (!guard("manage_beds")) return;
  const admittedIds = db.admissions.filter((a) => a.status === "Admitted").map((a) => a.patientId);
  openModal(`<h2>Admit patient</h2>
    <form onsubmit="admitPatient(event)">
      <label>Patient<select id="adPatient" required><option value="">Select patient…</option>
        ${db.patients.map((p) => `<option value="${p.id}">${p.id} — ${esc(p.name)} (${p.age}y)${admittedIds.includes(p.id) ? " · already admitted" : ""}</option>`).join("")}</select></label>
      <label>Bed <span class="tiny muted">(all beds are listed; the system only accepts beds that are Available)</span>
        <select id="adBed" required onchange="admitPreview()"><option value="">Select bed…</option>
        ${Object.entries(WARDS).map(([ward, w]) => `<optgroup label="${ward} ward · ${pkr(w.rate)} per day">
          ${db.beds.filter((b) => b.ward === ward).map((b) => `<option value="${b.id}" ${b.id === bedId ? "selected" : ""}>${b.id} — ${b.status}</option>`).join("")}</optgroup>`).join("")}</select></label>
      <label>Attending doctor<select id="adDoctor">${db.doctors.map((d) => `<option value="${d.id}">${esc(d.name)} — ${esc(d.specialty)}</option>`).join("")}</select></label>
      <label>Reason for admission<input id="adReason" required maxlength="80" placeholder="e.g. Pneumonia — IV antibiotics"></label>
      <div id="adPreview"></div>
      <button class="btn btn-primary btn-block"><i class="ph ph-bed"></i>Admit &amp; assign bed</button>
    </form>`, 560);
  admitPreview();
}
function admitPreview() {
  const b = findById("beds", $("adBed").value);
  $("adPreview").innerHTML = !b ? "" : b.status === "Available"
    ? `<div class="rule-note ok"><i class="ph ph-check-circle"></i><span>Bed ${b.id} is available. Charges: ${pkr(WARDS[b.ward].rate)} per day, calculated automatically.</span></div>`
    : `<div class="rule-note"><i class="ph ph-prohibit"></i><span>Bed ${b.id} is ${b.status.toLowerCase()} and cannot be assigned.</span></div>`;
}
function admitPatient(event) {
  event.preventDefault();
  if (!guard("manage_beds")) return;
  const p = getPatient($("adPatient").value), bed = findById("beds", $("adBed").value);
  if (!p || !bed) return toast("Choose a patient and a bed.", "error");
  // RULE: only Available beds may be assigned
  if (bed.status !== "Available") {
    logRule("Beds", bed.status === "Occupied" ? "Occupied bed assignment blocked" : "Unsanitized bed assignment blocked",
      `${bed.id} (${bed.ward}) is ${bed.status} — cannot admit ${p.name}`, "blocked");
    return toast(`Bed ${bed.id} is ${bed.status.toLowerCase()}. Choose an available bed.`, "error");
  }
  // RULE: a patient can only hold one bed at a time
  const current = activeAdmission(p.id);
  if (current) {
    logRule("Beds", "Duplicate admission blocked", `${p.name} is already admitted in bed ${current.bedId}`, "blocked");
    return toast(`${p.name} is already admitted (bed ${current.bedId}).`, "error");
  }
  const adm = insertRecord("admissions", { id: nextId("admissions", "ADM-"), patientId: p.id, bedId: bed.id, ward: bed.ward, doctorId: $("adDoctor").value,
    reason: $("adReason").value.trim(), admittedOn: todayStr(), status: "Admitted", dischargedOn: null, billId: null });
  updateRecord("beds", bed.id, { status: "Occupied" });
  logAudit("ADMISSION", `${adm.id}: ${p.id} admitted to ${bed.id}`);
  logRule("Beds", "Bed assigned — daily charges started", `${p.name} → ${bed.id} (${bed.ward}, ${pkr(WARDS[bed.ward].rate)}/day)`, "applied");
  closeModal();
  toast(`${p.name} admitted to bed ${bed.id}.`);
  navigate("beds");
}

/** Discharge: bill the stay automatically, block while anything is unpaid, then release the bed for cleaning. */
function dischargePatient(admId) {
  if (!guard("manage_beds")) return;
  const adm = findById("admissions", admId), p = getPatient(adm.patientId);
  // 1) Final bed bill (days × ward rate) is generated automatically the first time
  if (!adm.billId) {
    const days = bedDays(adm), rate = WARDS[adm.ward].rate;
    const items = [{ desc: `${adm.ward} ward bed ${adm.bedId} — ${days} day(s)`, qty: days, price: rate, type: "bed" }];
    const senior = seniorDiscountLine(p, items);
    if (senior) items.push(senior);
    const bill = insertRecord("bills", { id: nextId("bills", "INV-"), patientId: p.id, appointmentId: null, date: todayStr(), items,
      total: items.reduce((s, i) => s + i.qty * i.price, 0), status: "Unpaid", method: "Pending" });
    updateRecord("admissions", admId, { billId: bill.id });
    logRule("Billing", "Bed charges auto-calculated", `${bill.id} for ${p.name}: ${days} day(s) × ${pkr(rate)} = ${pkr(days * rate)}`, "applied");
    if (senior) logRule("Billing", "Senior citizen discount applied", `${bill.id}: 20% off for ${p.name} (age ${p.age})`, "applied");
  }
  // 2) RULE: no discharge while any bill is unpaid
  const unpaid = db.bills.filter((b) => b.patientId === p.id && b.status === "Unpaid");
  if (unpaid.length) {
    logRule("Billing", "Discharge blocked — unpaid bills", `${p.name}: ${unpaid.map((b) => `${b.id} (${pkr(b.total)})`).join(", ")}`, "blocked");
    openModal(`<div class="center"><div class="state-icon danger"><i class="ph ph-prohibit"></i></div><h2>Discharge blocked</h2>
      <p class="muted">${esc(p.name)} has ${unpaid.length} unpaid invoice(s). All bills must be cleared before the patient can be discharged.</p></div>
      <div class="list mt">${unpaid.map((b) => `<div class="list-item"><div><div class="title">${b.id} · ${pkr(b.total)}</div>
        <span class="tiny muted">${b.items.map((i) => esc(i.desc)).join(", ")}</span></div>
        <button class="btn btn-light btn-sm" onclick="openReceipt('${b.id}')">View</button></div>`).join("")}</div>
      ${can("manage_billing") ? `<div class="row mt"><select id="dcMethod" style="margin:0;width:auto">${["Cash", "JazzCash", "EasyPaisa", "Card", "Bank Transfer"].map((m) => `<option>${m}</option>`).join("")}</select>
          <button class="btn btn-primary" onclick="payAndDischarge('${admId}')"><i class="ph ph-money"></i>Collect ${pkr(unpaid.reduce((s, b) => s + b.total, 0))} &amp; discharge</button></div>`
        : `<p class="tiny muted mt"><i class="ph ph-info"></i>Payment must be collected at the reception desk (billing permission).</p>`}`, 560);
    return;
  }
  // 3) Discharge + bed goes to Needs Sanitization
  updateRecord("admissions", admId, { status: "Discharged", dischargedOn: todayStr() });
  updateRecord("beds", adm.bedId, { status: "Needs Sanitization" });
  logAudit("DISCHARGE", `${adm.id}: ${p.id} discharged from ${adm.bedId}`);
  logRule("Beds", "Bed set to Needs Sanitization", `${adm.bedId} released after discharge of ${p.name} (${p.id})`, "applied");
  closeModal();
  toast(`${p.name} discharged. Bed ${adm.bedId} sent for sanitization.`);
  navigate("beds");
}
function payAndDischarge(admId) {
  const adm = findById("admissions", admId), method = $("dcMethod").value;
  db.bills.filter((b) => b.patientId === adm.patientId && b.status === "Unpaid").forEach((b) => markPaid(b.id, method));
  dischargePatient(admId);
}
function markSanitized(bedId) {
  if (!guard("manage_beds")) return;
  updateRecord("beds", bedId, { status: "Available" });
  logAudit("BED_SANITIZED", `${bedId} cleaned and available`);
  toast(`Bed ${bedId} is clean and available.`);
  navigate("beds");
}

/* =====================================================================
   11c. CLINICAL MODULES — the patient chart
   ---------------------------------------------------------------------
   One patient chart, three views:
     Doctor       → records, orders and issues (vitals, labs, imaging,
                    surgery, vaccines, referrals, certificates, diet)
     Patient      → views and downloads their own records
     Reception /  → schedules and tracks (sample collection, imaging
     Admin          slots, OT board, vaccines due, referrals)
   Tables: db.vitalsLog, db.labOrders, db.radiology, db.surgeries,
           db.vaccinations, db.referrals, db.certificates, db.dietPlans
   ===================================================================== */
const CHART_SECTIONS = [
  ["history", "History & timeline", "clipboard-text"],
  ["vitals", "Vital signs", "heartbeat"],
  ["rx", "Prescriptions", "prescription"],
  ["labs", "Lab tests", "test-tube"],
  ["radiology", "Radiology", "scan"],
  ["surgery", "Surgeries", "first-aid-kit"],
  ["vaccines", "Vaccinations", "syringe"],
  ["referrals", "Referrals", "arrow-square-out"],
  ["certificates", "Certificates", "certificate"],
  ["diet", "Diet plans", "bowl-food"]
];

/* ---------- Small helpers ---------- */
function addDays(dateStr, n) { return todayStr(daysBetween(todayStr(), dateStr) + n); }
function refreshView() { navigate(currentTab, viewParams); }
function doctorName(id) { return getDoctor(id)?.name || "—"; }
function pronoun(p) { return p.gender === "Female" ? "she" : p.gender === "Male" ? "he" : "they"; }
/** Who may open a patient's clinical documents: doctors, or the patient themself. */
function canViewChart(patientId) {
  if (can("view_ehr")) return true;
  if (session && session.role === "patient" && session.linkedId === patientId) return true;
  guard("view_ehr", "another patient's clinical record");
  return false;
}
function emptyState(icon, text) { return `<div class="empty-state"><i class="ph ph-${icon}"></i><p>${text}</p></div>`; }
function sectionHead(title, actionHTML = "") { return `<div class="card-head"><h3>${title}</h3>${actionHTML}</div>`; }

/* ---------- Vital signs: ranges, BMI and log ---------- */
function bmiOf(weight, height) { return weight && height ? Math.round((weight / Math.pow(height / 100, 2)) * 10) / 10 : null; }
function bmiCategory(b) { return !b ? "" : b < 18.5 ? "Underweight" : b < 25 ? "Normal" : b < 30 ? "Overweight" : "Obese"; }
/** Returns "ok" | "high" | "low" for one reading (used for the coloured indicators). */
function vitalState(kind, r) {
  switch (kind) {
    case "bp":    return r.bpSys == null ? "" : r.bpSys > RULES.BP_SYS || r.bpDia > RULES.BP_DIA ? "high" : r.bpSys < 90 || r.bpDia < 60 ? "low" : "ok";
    case "pulse": return r.pulse == null ? "" : r.pulse > 100 ? "high" : r.pulse < 60 ? "low" : "ok";
    case "temp":  return r.temp == null ? "" : r.temp > RULES.TEMP_F ? "high" : r.temp < 95 ? "low" : "ok";
    case "spo2":  return r.spo2 == null ? "" : r.spo2 < RULES.SPO2 ? "low" : "ok";
    case "bmi":   return r.bmi == null ? "" : r.bmi >= 25 ? "high" : r.bmi < 18.5 ? "low" : "ok";
  }
  return "";
}
function vitalVal(value, state) {
  if (value == null || value === "") return `<span class="muted">—</span>`;
  const word = { high: "High", low: "Low", ok: "Normal" }[state] || "";
  return `<span class="vital-val ${state}" title="${word}">${value}</span>`;
}
/** Saves a set of readings to the long-term vitals log (the tracker). */
function recordVitals(patientId, v, source) {
  if (!v) return null;
  return insertRecord("vitalsLog", { id: nextId("vitalsLog", "VIT-"), patientId, time: new Date().toISOString(), ...v,
    bmi: bmiOf(v.weight, v.height), source, recordedBy: session ? session.name : "system" });
}
function vitalsHistory(patientId) { return db.vitalsLog.filter((v) => v.patientId === patientId).sort((a, b) => a.time.localeCompare(b.time)); }
function latestVitals(patientId) { return vitalsHistory(patientId).at(-1); }

/* ----- Vital signs trend chart (SVG) -----
   One measure at a time: blood pressure OR heart rate, chosen with the buttons.
   Hover, touch or use the arrow keys to read a visit. "Rx" marks under the line
   show when medicines were prescribed. Click one to open that prescription. */
const TREND_METRICS = {
  bp:    { label: "Blood pressure", floor: 170, step: 40, series: [["bpSys", "sys", "Systolic"], ["bpDia", "dia", "Diastolic"]],
           limits: [RULES.BP_SYS, RULES.BP_DIA], limitText: "Upper limit 140 / 90", read: (r) => `${r.bpSys}/${r.bpDia} mmHg` },
  pulse: { label: "Heart rate", floor: 110, step: 20, series: [["pulse", "sys", "Heart rate"]],
           limits: [100, 60], limitText: "Normal range 60 to 100", read: (r) => `${r.pulse} bpm` }
};
function trendChartHTML(patientId, metric = "bp", compact = false) {
  const m = TREND_METRICS[metric];
  const pts = vitalsHistory(patientId).filter((r) => m.series.every(([k]) => r[k])).slice(-8);
  if (pts.length < 2) return `<p class="empty">A trend appears after two visits with recorded vital signs.</p>`;
  const W = compact || window.innerWidth < 820 ? 500 : 1000, H = 262, L = 38, R = 44, T = 12, B = 56, min = 40;    // drawing size in SVG units
  const max = Math.ceil((Math.max(m.floor, ...pts.map((r) => r[m.series[0][0]])) + 10) / 20) * 20;
  const x = (i) => L + 18 + (i * (W - L - R - 36)) / (pts.length - 1);
  const y = (v) => T + ((max - v) * (H - T - B)) / (max - min);
  let grid = "";
  for (let v = 60; v <= max; v += m.step) grid += `<line class="bp-grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="bp-axis" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  const limits = m.limits.map((v) => `<line class="bp-limit" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="bp-limit-label" x="${W - R + 6}" y="${y(v) + 4}">${v}</text>`).join("");
  const lines = m.series.map(([k, cls]) => `<path class="bp-line bp-${cls}" d="${pts.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(r[k]).toFixed(1)}`).join(" ")}"/>` +
    pts.map((r, i) => `<circle class="bp-dot bp-${cls}" data-i="${i}" cx="${x(i).toFixed(1)}" cy="${y(r[k]).toFixed(1)}" r="4"/>`).join("")).join("");
  const labels = pts.map((r, i) => `<text class="bp-axis" x="${x(i)}" y="${H - 36}" text-anchor="middle">${new Date(r.time).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</text>`).join("");

  // Data for the hover box
  const word = { high: "High", low: "Low", ok: "Normal" };
  const data = pts.map((r, i) => ({ x: x(i) / W, when: fmtDateTime(r.time), value: m.read(r), cls: vitalState(metric, r), state: word[vitalState(metric, r)], source: r.source || "" }));

  return `<div class="bp-chart trend" data-pid="${patientId}" data-compact="${compact ? 1 : ""}">
    <div class="trend-head"><div class="trend-switch" role="group" aria-label="Choose a measure">${Object.entries(TREND_METRICS).map(([k, v]) =>
        `<button type="button" class="${k === metric ? "active" : ""}" aria-pressed="${k === metric}" onclick="switchTrend(this,'${k}')">${v.label}</button>`).join("")}</div>
      <div class="chart-legend">${m.series.map(([, cls, name]) => `<span class="lg lg-${cls}">${name}</span>`).join("")}<span class="lg lg-limit">${m.limitText}</span></div></div>
    <div class="trend-scroll"><div class="trend-plot" tabindex="0" role="group" data-points="${esc(JSON.stringify(data))}"
        aria-label="${m.label} over ${pts.length} visits, latest ${m.read(pts.at(-1))}. Use the left and right arrow keys to read each visit."
        onpointermove="trendHover(this,event)" onpointerdown="trendHover(this,event)" onpointerleave="trendClear(this)" onblur="trendClear(this)" onkeydown="trendKey(this,event)">
      <svg viewBox="0 0 ${W} ${H}">${grid}${limits}<line class="trend-cross" y1="${T}" y2="${H - B}" x1="0" x2="0"/>${lines}${labels}${rxMarksHTML(patientId, pts, x, H)}</svg>
      <div class="trend-tip" aria-live="polite"></div></div></div></div>`;
}
/** Prescription marks, placed between the visits by date. Marks that would overlap become one ("Rx 2"). */
function rxMarksHTML(patientId, pts, x, H) {
  const day = (t) => new Date(t).setHours(0, 0, 0, 0);
  const days = pts.map((r) => day(r.time)), groups = [];
  db.prescriptions.filter((rx) => rx.patientId === patientId && rx.items.length).sort((a, b) => a.date.localeCompare(b.date)).forEach((rx) => {
    const t = day(rx.date + "T00:00:00");
    if (t < days[0] || t > days.at(-1)) return;                         // outside the visits on the chart
    const i = days.filter((d) => d <= t).length - 1;
    const part = i < days.length - 1 ? (t - days[i]) / (days[i + 1] - days[i]) : 0;
    const px = x(i + part), last = groups.at(-1);
    if (last && px - last.x < 38) last.list.push(rx); else groups.push({ x: px, list: [rx] });
  });
  const text = (rx) => `${fmtDate(rx.date)}: ${rx.diagnosis} (${rx.items.map((i) => i.name).join(", ")})`;
  return groups.map((g) => {
    const open = `openPrescription('${g.list.at(-1).id}')`, all = esc(g.list.map(text).join("; "));
    return `<g class="rx-mark" role="button" tabindex="0" aria-label="Prescription ${all}" onclick="${open}" onkeydown="if(event.key==='Enter')${open}"><title>${all}</title>
      <rect x="${g.x - 17}" y="${H - 24}" width="34" height="19" rx="4"/><text x="${g.x}" y="${H - 10.5}" text-anchor="middle">Rx${g.list.length > 1 ? " " + g.list.length : ""}</text></g>`;
  }).join("");
}
function switchTrend(btn, metric) {
  const box = btn.closest(".trend"), fresh = document.createElement("div");
  fresh.innerHTML = trendChartHTML(box.dataset.pid, metric, Boolean(box.dataset.compact));
  box.replaceWith(fresh.firstElementChild);
}
function trendShow(plot, i) {
  const p = JSON.parse(plot.dataset.points)[i];
  plot.dataset.i = i;
  const px = p.x * plot.querySelector("svg").viewBox.baseVal.width, cross = plot.querySelector(".trend-cross");
  cross.setAttribute("x1", px); cross.setAttribute("x2", px);
  plot.querySelectorAll(".bp-dot").forEach((c) => c.setAttribute("r", +c.dataset.i === i ? 6 : 4));
  const tip = plot.querySelector(".trend-tip");
  tip.innerHTML = `<small>${esc(p.when)}</small><strong class="num">${esc(p.value)}</strong><span class="vital-val ${p.cls}">${p.state}</span><small>${esc(p.source)}</small>`;
  tip.style.left = p.x * 100 + "%";
  tip.classList.toggle("flip", p.x > 0.6);               // keeps the box inside the chart on the right side
  plot.classList.add("hovering");
}
function trendHover(plot, e) {
  const box = plot.getBoundingClientRect(), at = (e.clientX - box.left) / box.width;
  const points = JSON.parse(plot.dataset.points);
  trendShow(plot, points.reduce((best, p, i) => (Math.abs(p.x - at) < Math.abs(points[best].x - at) ? i : best), 0));
}
function trendKey(plot, e) {
  if (e.target !== plot || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
  e.preventDefault();
  const n = JSON.parse(plot.dataset.points).length, now = plot.dataset.i === undefined ? n : +plot.dataset.i;
  trendShow(plot, Math.min(n - 1, Math.max(0, now + (e.key === "ArrowRight" ? 1 : -1))));
}
function trendClear(plot) {
  plot.classList.remove("hovering"); delete plot.dataset.i;
  plot.querySelectorAll(".bp-dot").forEach((c) => c.setAttribute("r", 4));
}

function vitalsSectionHTML(p, mode) {
  const list = vitalsHistory(p.id);
  const last = list.at(-1) || {};
  return `
    ${mode === "doctor" ? `<div class="card"><h3><i class="ph ph-plus-circle"></i>Record vital signs</h3>
      ${vitalsInputsHTML("vx", { height: last.height || p.heightCm, weight: last.weight })}
      <button class="btn btn-primary" onclick="saveChartVitals('${p.id}')"><i class="ph ph-floppy-disk"></i>Save readings</button></div>` : ""}
    <div class="card">${sectionHead(`<i class="ph ph-chart-line-up"></i>Vitals tracker`, `<span class="tiny muted">Normal: BP up to 140/90 · Pulse 60–100 · Temp up to 100.4 °F · SpO2 94%+ · BMI 18.5–24.9</span>`)}
      ${trendChartHTML(p.id)}
      <div class="table-wrap mt"><table>
        <thead><tr><th>Date</th><th>BP (mmHg)</th><th>Pulse</th><th>Temp (°F)</th><th>SpO2 (%)</th><th>Weight (kg)</th><th>BMI</th><th>Recorded at</th></tr></thead>
        <tbody>${list.slice().reverse().map((r) => `<tr>
          <td>${fmtDateTime(r.time)}</td>
          <td>${vitalVal(r.bpSys != null ? `${r.bpSys}/${r.bpDia}` : null, vitalState("bp", r))}</td>
          <td>${vitalVal(r.pulse, vitalState("pulse", r))}</td><td>${vitalVal(r.temp, vitalState("temp", r))}</td>
          <td>${vitalVal(r.spo2, vitalState("spo2", r))}</td><td>${r.weight ?? "—"}</td>
          <td>${vitalVal(r.bmi, vitalState("bmi", r))} <span class="tiny muted">${bmiCategory(r.bmi)}</span></td>
          <td class="tiny muted">${esc(r.source || "")}</td></tr>`).join("") || emptyRow(8, "No vital signs recorded yet.")}</tbody>
      </table></div></div>`;
}
function saveChartVitals(patientId) {
  if (!guard("clinical_orders", "record vital signs")) return;
  const v = readVitals("vx");
  if (!v) return toast("Enter at least one reading.", "error");
  recordVitals(patientId, v, "Doctor (chart)");
  const p = getPatient(patientId), flags = vitalsFlags(v);
  if (flags.length) logRule("Clinical Safety", "Abnormal vitals flagged Urgent", `${p.name} (${p.id}): ${flags.join(", ")}`, "flagged");
  logAudit("VITALS_RECORD", `Vital signs recorded for ${patientId}`);
  toast(flags.length ? "Saved. Abnormal readings were flagged." : "Vital signs saved.", flags.length ? "warn" : "");
  refreshView();
}

/* ---------- 2. Patient history + longitudinal EHR timeline ---------- */
function timelineEvents(patientId) {
  const ev = [];
  const add = (date, icon, kind, title, detail, action = "") => ev.push({ date, icon, kind, title, detail, action });
  db.appointments.filter((a) => a.patientId === patientId && a.status === "Completed").forEach((a) => {
    const rx = db.prescriptions.find((r) => r.appointmentId === a.id);
    add(a.date, "stethoscope", "Consultation", `${doctorName(a.doctorId)} — ${rx ? rx.diagnosis : a.reason}`,
      rx ? rx.items.map((i) => i.name).join(", ") || "No medicines" : esc(a.reason), rx ? `openPrescription('${rx.id}')` : "");
  });
  db.labOrders.filter((o) => o.patientId === patientId).forEach((o) => {
    const abn = labAbnormal(o).length;
    add(o.completedOn || o.orderedOn, "test-tube", "Lab", `${LAB_PANELS[o.panel].name} — ${o.status}`,
      o.status === "Completed" ? (abn ? `${abn} result(s) outside the reference range` : "All results within range") : `Ordered by ${doctorName(o.doctorId)}`,
      o.status === "Completed" ? `openLabReport('${o.id}')` : "");
  });
  db.radiology.filter((r) => r.patientId === patientId).forEach((r) =>
    add(r.reportedOn || r.orderedOn, "scan", "Radiology", `${r.modality} ${r.part} — ${r.status}`, r.impression || r.indication, r.status === "Reported" ? `openRadReport('${r.id}')` : ""));
  db.surgeries.filter((s) => s.patientId === patientId).forEach((s) =>
    add(s.date, "first-aid-kit", "Surgery", `${s.procedure} — ${s.status}`, `${doctorName(s.surgeonId)} · ${s.theatre}`));
  db.vaccinations.filter((v) => v.patientId === patientId).forEach((v) =>
    add(v.date, "syringe", "Vaccination", `${v.vaccine} — dose ${v.doseNo}`, `Batch ${v.batch}`));
  db.referrals.filter((r) => r.patientId === patientId).forEach((r) =>
    add(r.date, "arrow-square-out", "Referral", `Referred to ${referralTarget(r)}`, `${r.urgency} · ${r.reason}`, `openReferralSlip('${r.id}')`));
  db.certificates.filter((c) => c.patientId === patientId).forEach((c) =>
    add(c.issuedOn, "certificate", "Certificate", `${c.type} certificate`, c.type === "Sick Leave" ? `${c.days} day(s) rest · ${c.diagnosis}` : `${c.verdict} · ${c.purpose}`, `openCertificate('${c.id}')`));
  db.dietPlans.filter((d) => d.patientId === patientId).forEach((d) =>
    add(d.startDate, "bowl-food", "Diet plan", DIET_TEMPLATES[d.template].name, `${d.kcal} kcal/day · ${d.status}`, `openDietPlan('${d.id}')`));
  db.admissions.filter((a) => a.patientId === patientId).forEach((a) =>
    add(a.admittedOn, "bed", "Admission", `Admitted to ${a.ward} ward (${a.bedId})`, `${a.reason}${a.dischargedOn ? ` · discharged ${fmtDate(a.dischargedOn)}` : " · currently admitted"}`));
  return ev.sort((a, b) => b.date.localeCompare(a.date));
}
function historySectionHTML(p, mode) {
  const lastRx = db.prescriptions.filter((r) => r.patientId === p.id).sort((a, b) => b.date.localeCompare(a.date))[0];
  const surgical = db.surgeries.filter((s) => s.patientId === p.id && s.status === "Completed");
  const events = timelineEvents(p.id);
  const fact = (icon, label, value, cls = "") => `<div class="fact ${cls}"><i class="ph ph-${icon}"></i><div><small>${label}</small><strong>${value}</strong></div></div>`;
  return `
    <div class="card">${sectionHead(`<i class="ph ph-clipboard-text"></i>Medical history`,
      mode === "doctor" ? `<button class="btn btn-light btn-sm" onclick="openHistoryForm('${p.id}')"><i class="ph ph-pencil-simple"></i>Edit history</button>` : "")}
      <div class="facts">
        ${fact("warning", "Allergies", esc(p.allergies), p.allergies !== "None" ? "danger" : "")}
        ${fact("heartbeat", "Chronic conditions", esc(p.chronicConditions || "None recorded"))}
        ${fact("drop", "Blood group", esc(p.bloodGroup))}
        ${fact("users-three", "Family history", esc(p.familyHistory || "Not recorded"))}
        ${fact("first-aid-kit", "Surgical history", surgical.map((s) => `${esc(s.procedure)} (${fmtDate(s.date)})`).join(", ") || "None")}
        ${fact("pill", "Current medication", lastRx ? lastRx.items.map((i) => esc(i.name)).join(", ") || "None" : "None")}
      </div>
    </div>
    <div class="card">${sectionHead(`<i class="ph ph-clock-counter-clockwise"></i>Longitudinal health record`, `<span class="tiny muted">${events.length} events, newest first</span>`)}
      <div class="ehr-timeline">${events.map((e) => `<div class="tl-item">
        <span class="tl-icon"><i class="ph ph-${e.icon}"></i></span>
        <div class="tl-body"><div class="tl-meta"><span class="num">${fmtDate(e.date)}</span><span class="cat-tag">${e.kind}</span></div>
          <div class="tl-title">${esc(e.title)}</div><div class="tiny muted">${esc(e.detail)}</div></div>
        ${e.action ? `<button class="btn btn-light btn-sm" onclick="${e.action}">Open</button>` : ""}</div>`).join("") || emptyState("clock", "No history yet.")}</div>
    </div>`;
}
function openHistoryForm(patientId) {
  const p = getPatient(patientId);
  openModal(`<h2>Edit medical history</h2><p class="muted">${esc(p.name)} (${p.id})</p>
    <form class="mt" onsubmit="saveHistory(event,'${p.id}')">
      <label>Allergies<input id="hxAllergies" value="${esc(p.allergies)}" placeholder="e.g. Penicillin, Peanuts (or None)"></label>
      <label>Chronic conditions<input id="hxChronic" value="${esc(p.chronicConditions || "")}" placeholder="e.g. Type 2 diabetes, Hypertension"></label>
      <label>Family history<input id="hxFamily" value="${esc(p.familyHistory || "")}" placeholder="e.g. Father: heart disease"></label>
      <label>Height (cm)<input id="hxHeight" type="number" min="40" max="230" value="${p.heightCm || ""}"></label>
      <button class="btn btn-primary btn-block"><i class="ph ph-floppy-disk"></i>Save history</button>
    </form>`, 520);
}
function saveHistory(event, patientId) {
  event.preventDefault();
  if (!guard("clinical_orders", "edit medical history")) return;
  updateRecord("patients", patientId, { allergies: $("hxAllergies").value.trim() || "None", chronicConditions: $("hxChronic").value.trim(),
    familyHistory: $("hxFamily").value.trim(), heightCm: +$("hxHeight").value || null });
  logAudit("EHR_UPDATE", `Medical history updated for ${patientId}`);
  closeModal(); toast("Medical history updated."); refreshView();
}

/* ---------- 3. Prescriptions (list; writing happens in the consultation) ---------- */
function rxSectionHTML(p) {
  const rxs = db.prescriptions.filter((r) => r.patientId === p.id).sort((a, b) => b.date.localeCompare(a.date));
  return `<div class="card">${sectionHead(`<i class="ph ph-prescription"></i>Prescriptions`, `<span class="tiny muted">Written in Consultation &amp; Rx; stock is deducted automatically</span>`)}
    <div class="table-wrap"><table><thead><tr><th>Rx</th><th>Date</th><th>Doctor</th><th>Diagnosis</th><th>Medicines (dose · frequency · days)</th><th></th></tr></thead>
    <tbody>${rxs.map((r) => `<tr><td>${r.id}</td><td>${fmtDate(r.date)}</td><td>${esc(doctorName(r.doctorId))}</td><td><strong>${esc(r.diagnosis)}</strong></td>
      <td class="tiny">${r.items.map((i) => `${esc(i.name)} · ${esc(i.dose || "1 tab")} · ${esc(i.dosage)} · ${i.days}d`).join("<br>") || "—"}</td>
      <td><button class="btn btn-light btn-sm" onclick="openPrescription('${r.id}')"><i class="ph ph-printer"></i>View</button></td></tr>`).join("") || emptyRow(6, "No prescriptions yet.")}</tbody></table></div></div>`;
}

/* ---------- 5. Lab tests (pathology) ---------- */
function labAbnormal(o) {
  if (!o.results) return [];
  return LAB_PANELS[o.panel].params.filter((pr) => { const f = resultFlag(pr, o.results[pr.key]); return f && f !== "Normal"; });
}
function rangeText(pr) { return pr.low != null && pr.high != null ? `${pr.low} – ${pr.high}` : pr.high != null ? `< ${pr.high}` : `> ${pr.low}`; }
function resultFlag(pr, v) {
  if (v == null || v === "") return "";
  if (pr.low != null && v < pr.low) return "Low";
  if (pr.high != null && v > pr.high) return "High";
  return "Normal";
}
function flagBadge(f) { return f ? `<span class="badge badge-${f === "Normal" ? "success" : "danger"}">${f}</span>` : ""; }
function orderLab(patientId, panel, appointmentId = null, priority = "Routine") {
  return insertRecord("labOrders", { id: nextId("labOrders", "LAB-"), patientId, doctorId: session.linkedId, appointmentId, panel, priority,
    orderedOn: todayStr(), status: "Ordered", results: null, comments: "", completedOn: null, price: LAB_PANELS[panel].price, billId: null });
}
function labsSectionHTML(p, mode) {
  const list = db.labOrders.filter((o) => o.patientId === p.id).sort((a, b) => b.orderedOn.localeCompare(a.orderedOn));
  return `<div class="card">${sectionHead(`<i class="ph ph-test-tube"></i>Lab tests`, mode === "doctor" ? `<div class="row">
      <select id="lbPanel" style="margin:0;width:auto">${Object.entries(LAB_PANELS).map(([k, v]) => `<option value="${k}">${esc(v.name)} · ${pkr(v.price)}</option>`).join("")}</select>
      <select id="lbPriority" style="margin:0;width:auto"><option>Routine</option><option>Urgent</option></select>
      <button class="btn btn-primary btn-sm" onclick="chartOrderLab('${p.id}')"><i class="ph ph-plus"></i>Order test</button></div>` : "")}
    ${labTableHTML(list, mode)}</div>`;
}
function labTableHTML(list, mode, showPatient = false) {
  return `<div class="table-wrap"><table><thead><tr><th>Order</th>${showPatient ? "<th>Patient</th>" : ""}<th>Test</th><th>Ordered</th><th>Priority</th><th>Status</th><th>Result</th><th></th></tr></thead>
    <tbody>${list.map((o) => { const abn = labAbnormal(o);
      let action = "";
      if (o.status === "Completed" && mode !== "track") action = `<button class="btn btn-light btn-sm" onclick="openLabReport('${o.id}')"><i class="ph ph-file-text"></i>Report</button>`;
      else if (mode === "doctor") action = `<button class="btn btn-primary btn-sm" onclick="openLabResults('${o.id}')">Enter results</button>`;
      else if (mode === "track" && o.status === "Ordered" && can("track_clinical")) action = `<button class="btn btn-secondary btn-sm" onclick="collectSample('${o.id}')"><i class="ph ph-drop"></i>Sample collected</button>`;
      return `<tr><td>${o.id}</td>${showPatient ? `<td>${esc(getPatient(o.patientId).name)}</td>` : ""}<td><strong>${esc(LAB_PANELS[o.panel].name)}</strong></td>
        <td>${fmtDate(o.orderedOn)}</td><td>${o.priority === "Urgent" ? statusBadge("Urgent") : `<span class="tiny muted">Routine</span>`}</td><td>${statusBadge(o.status)}</td>
        <td>${o.status !== "Completed" ? `<span class="tiny muted">Pending</span>` : mode === "track" ? `<span class="tiny muted">Reported</span>`
          : abn.length ? `<span class="badge badge-danger">${abn.length} abnormal</span>` : `<span class="badge badge-success">Within range</span>`}</td>
        <td>${action}</td></tr>`; }).join("") || emptyRow(showPatient ? 8 : 7, "No lab tests ordered.")}</tbody></table></div>`;
}
function chartOrderLab(patientId) {
  if (!guard("clinical_orders", "order lab tests")) return;
  const o = orderLab(patientId, $("lbPanel").value, null, $("lbPriority").value);
  logAudit("LAB_ORDER", `${o.id} ${LAB_PANELS[o.panel].name} for ${patientId}`);
  toast(`${LAB_PANELS[o.panel].name} ordered (${o.id}).`); refreshView();
}
function collectSample(labId) {
  if (!guard("track_clinical", "lab sample collection")) return;
  updateRecord("labOrders", labId, { status: "Sample Collected", collectedOn: todayStr() });
  logAudit("LAB_SAMPLE", `${labId} sample collected`);
  toast("Sample marked as collected."); refreshView();
}
function openLabResults(labId) {
  const o = findById("labOrders", labId), p = getPatient(o.patientId), panel = LAB_PANELS[o.panel];
  openModal(`<h2>Enter results · ${esc(panel.name)}</h2><p class="muted">${esc(p.name)} (${p.id}) · ${o.id} · ordered ${fmtDate(o.orderedOn)}</p>
    <form class="mt" onsubmit="saveLabResults(event,'${o.id}')">
      <div class="table-wrap"><table><thead><tr><th>Parameter</th><th>Result</th><th>Unit</th><th>Reference range</th><th>Flag</th></tr></thead><tbody>
      ${panel.params.map((pr) => `<tr><td><strong>${esc(pr.name)}</strong></td>
        <td><input id="lr_${pr.key}" type="number" step="any" required style="margin:0;width:110px" oninput="labLiveFlag('${o.panel}','${pr.key}')"></td>
        <td class="tiny">${esc(pr.unit)}</td><td class="tiny num">${rangeText(pr)}</td><td id="lf_${pr.key}"></td></tr>`).join("")}</tbody></table></div>
      <label class="mt">Pathologist comments<textarea id="lrComments" rows="2" placeholder="Interpretation, advice"></textarea></label>
      <button class="btn btn-primary btn-block"><i class="ph ph-check"></i>Verify &amp; publish report</button>
    </form>`, 680);
}
function labLiveFlag(panel, key) {
  const pr = LAB_PANELS[panel].params.find((x) => x.key === key);
  const v = parseFloat($("lr_" + key).value);
  $("lf_" + key).innerHTML = isNaN(v) ? "" : flagBadge(resultFlag(pr, v));
}
function saveLabResults(event, labId) {
  event.preventDefault();
  if (!guard("clinical_orders", "enter lab results")) return;
  const o = findById("labOrders", labId), p = getPatient(o.patientId), results = {};
  LAB_PANELS[o.panel].params.forEach((pr) => (results[pr.key] = parseFloat($("lr_" + pr.key).value)));
  updateRecord("labOrders", labId, { results, comments: $("lrComments").value.trim(), status: "Completed", completedOn: todayStr() });
  const abn = labAbnormal(o);
  if (abn.length) logRule("Clinical Safety", "Abnormal lab result flagged", `${p.name}: ${abn.map((pr) => `${pr.name} ${o.results[pr.key]} ${pr.unit} (${resultFlag(pr, o.results[pr.key])})`).join(", ")}`, "flagged");
  logAudit("LAB_RESULT", `${labId} results published${abn.length ? ` · ${abn.length} abnormal` : ""}`);
  closeModal(); toast(abn.length ? `Report published · ${abn.length} abnormal value(s) flagged.` : "Report published.", abn.length ? "warn" : ""); refreshView();
}
function openLabReport(labId) {
  const o = findById("labOrders", labId);
  if (!o || !canViewChart(o.patientId)) return;
  const p = getPatient(o.patientId), panel = LAB_PANELS[o.panel];
  logAudit("VIEW_LAB_REPORT", `${labId} of ${p.id}`);
  const html = `<div class="doc-paper">${docHeader("LABORATORY REPORT", `${o.id} · reported ${fmtDate(o.completedOn)}`)}
    ${docPatientLine(p)}<p class="tiny muted">Test: <strong>${esc(panel.name)}</strong> · Ordered by ${esc(doctorName(o.doctorId))} on ${fmtDate(o.orderedOn)}</p>
    <table class="mt"><thead><tr><th>Parameter</th><th>Result</th><th>Unit</th><th>Reference range</th><th>Flag</th></tr></thead><tbody>
      ${panel.params.map((pr) => { const v = o.results[pr.key], f = resultFlag(pr, v);
        return `<tr class="${f !== "Normal" ? "abnormal-row" : ""}"><td>${esc(pr.name)}</td><td><strong>${v}</strong></td><td>${esc(pr.unit)}</td><td class="num">${rangeText(pr)}</td><td>${flagBadge(f)}</td></tr>`; }).join("")}
    </tbody></table>
    ${o.comments ? `<p class="mt"><strong>Comments:</strong> ${esc(o.comments)}</p>` : ""}
    ${signatureBlock("ShifaCare Pathology Laboratory", "Electronically verified report")}</div>`;
  const text = [`SHIFACARE PATHOLOGY — ${panel.name.toUpperCase()}`, `Report ${o.id} · ${fmtDate(o.completedOn)}`, `Patient: ${p.name} (${p.id}), ${p.age}y ${p.gender}`, ``,
    ...panel.params.map((pr) => `${pr.name}: ${o.results[pr.key]} ${pr.unit}   [ref ${rangeText(pr)}]   ${resultFlag(pr, o.results[pr.key])}`), ``, `Comments: ${o.comments || "-"}`].join("\n");
  showDocument(html, `${o.id}_lab_report.txt`, text);
}

/* ---------- 6. Radiology ---------- */
function orderImaging(patientId, modality, part, indication, appointmentId = null) {
  return insertRecord("radiology", { id: nextId("radiology", "RAD-"), patientId, doctorId: session.linkedId, appointmentId, modality, part, indication,
    orderedOn: todayStr(), scheduledFor: null, status: "Ordered", findings: "", impression: "", radiologist: "", reportedOn: null,
    price: MODALITY_PRICE[modality], billId: null });
}
function radiologySectionHTML(p, mode) {
  const list = db.radiology.filter((r) => r.patientId === p.id).sort((a, b) => b.orderedOn.localeCompare(a.orderedOn));
  return `<div class="card">${sectionHead(`<i class="ph ph-scan"></i>Radiology &amp; imaging`, mode === "doctor" ? `<div class="row">
      <select id="rdModality" style="margin:0;width:auto">${Object.entries(MODALITY_PRICE).map(([m, pr]) => `<option value="${m}">${m} · ${pkr(pr)}</option>`).join("")}</select>
      <input id="rdPart" placeholder="Body part, e.g. Chest" style="margin:0;width:170px">
      <input id="rdIndication" placeholder="Clinical indication" style="margin:0;width:200px">
      <button class="btn btn-primary btn-sm" onclick="chartOrderImaging('${p.id}')"><i class="ph ph-plus"></i>Order</button></div>` : "")}
    ${radTableHTML(list, mode)}</div>`;
}
function radTableHTML(list, mode, showPatient = false) {
  return `<div class="table-wrap"><table><thead><tr><th>Order</th>${showPatient ? "<th>Patient</th>" : ""}<th>Study</th><th>Indication</th><th>Ordered</th><th>Appointment</th><th>Status</th><th></th></tr></thead>
    <tbody>${list.map((r) => {
      let action = "";
      if (r.status === "Reported" && mode !== "track") action = `<button class="btn btn-light btn-sm" onclick="openRadReport('${r.id}')"><i class="ph ph-file-text"></i>Report</button>`;
      else if (mode === "doctor" && r.status !== "Reported") action = `<button class="btn btn-primary btn-sm" onclick="openRadForm('${r.id}')">Enter report</button>`;
      else if (mode === "track" && r.status === "Ordered" && can("track_clinical")) action = `<button class="btn btn-secondary btn-sm" onclick="openImagingSlot('${r.id}')"><i class="ph ph-calendar-plus"></i>Schedule</button>`;
      return `<tr><td>${r.id}</td>${showPatient ? `<td>${esc(getPatient(r.patientId).name)}</td>` : ""}<td><strong>${esc(r.modality)}</strong> · ${esc(r.part)}</td>
        <td class="tiny">${esc(r.indication || "—")}</td><td>${fmtDate(r.orderedOn)}</td><td>${r.scheduledFor ? fmtDateTime(r.scheduledFor) : `<span class="tiny muted">—</span>`}</td>
        <td>${statusBadge(r.status)}</td><td>${action}</td></tr>`; }).join("") || emptyRow(showPatient ? 8 : 7, "No imaging ordered.")}</tbody></table></div>`;
}
function chartOrderImaging(patientId) {
  if (!guard("clinical_orders", "order imaging")) return;
  const part = $("rdPart").value.trim();
  if (!part) return toast("Enter the body part to be imaged.", "error");
  const r = orderImaging(patientId, $("rdModality").value, part, $("rdIndication").value.trim());
  logAudit("RADIOLOGY_ORDER", `${r.id} ${r.modality} ${r.part} for ${patientId}`);
  toast(`${r.modality} ordered (${r.id}).`); refreshView();
}
function openImagingSlot(radId) {
  const r = findById("radiology", radId);
  openModal(`<h2>Schedule ${esc(r.modality)}</h2><p class="muted">${esc(getPatient(r.patientId).name)} · ${esc(r.part)}</p>
    <div class="form-grid mt"><label>Date<input id="isDate" type="date" min="${todayStr()}" value="${todayStr(1)}"></label>
      <label>Time<input id="isTime" type="time" value="10:00"></label></div>
    <button class="btn btn-primary btn-block" onclick="scheduleImaging('${r.id}')"><i class="ph ph-calendar-check"></i>Confirm slot &amp; notify patient</button>`, 460);
}
function scheduleImaging(radId) {
  if (!guard("track_clinical", "schedule imaging")) return;
  const r = findById("radiology", radId), p = getPatient(r.patientId);
  const when = `${$("isDate").value}T${$("isTime").value}`;
  updateRecord("radiology", radId, { status: "Scheduled", scheduledFor: when });
  insertRecord("messages", { id: nextId("messages", "MSG-"), time: new Date().toISOString(), patientId: p.id, to: p.phone, channel: "SMS",
    text: `ShifaCare: Dear ${p.name}, your ${r.modality} (${r.part}) is booked for ${fmtDateTime(when)}. Ref ${r.id}.`, status: "Delivered" });
  logAudit("RADIOLOGY_SCHEDULE", `${radId} booked for ${when}`);
  closeModal(); toast("Imaging slot booked · SMS sent."); refreshView();
}
function openRadForm(radId) {
  const r = findById("radiology", radId);
  openModal(`<h2>Radiology report · ${esc(r.modality)} ${esc(r.part)}</h2><p class="muted">${esc(getPatient(r.patientId).name)} · Indication: ${esc(r.indication || "—")}</p>
    <form class="mt" onsubmit="saveRadReport(event,'${r.id}')">
      <label>Findings<textarea id="rfFindings" rows="4" required placeholder="Describe the findings"></textarea></label>
      <label>Impression<input id="rfImpression" required placeholder="e.g. Normal study"></label>
      <label>Reporting radiologist<input id="rfRadiologist" required value="${esc(RADIOLOGIST)}"></label>
      <button class="btn btn-primary btn-block"><i class="ph ph-check"></i>Sign &amp; publish report</button>
    </form>`, 600);
}
function saveRadReport(event, radId) {
  event.preventDefault();
  if (!guard("clinical_orders", "radiology report")) return;
  updateRecord("radiology", radId, { findings: $("rfFindings").value.trim(), impression: $("rfImpression").value.trim(),
    radiologist: $("rfRadiologist").value.trim(), status: "Reported", reportedOn: todayStr() });
  logAudit("RADIOLOGY_REPORT", `${radId} reported`);
  closeModal(); toast("Radiology report published."); refreshView();
}
function openRadReport(radId) {
  const r = findById("radiology", radId);
  if (!r || !canViewChart(r.patientId)) return;
  const p = getPatient(r.patientId);
  logAudit("VIEW_RADIOLOGY", `${radId} of ${p.id}`);
  const html = `<div class="doc-paper">${docHeader("RADIOLOGY REPORT", `${r.id} · ${fmtDate(r.reportedOn)}`)}
    ${docPatientLine(p)}<p><strong>Study:</strong> ${esc(r.modality)} — ${esc(r.part)}<br><strong>Clinical indication:</strong> ${esc(r.indication || "—")}<br>
    <span class="tiny muted">Referred by ${esc(doctorName(r.doctorId))}</span></p>
    <h4 class="mt">Findings</h4><p>${esc(r.findings)}</p>
    <h4 class="mt">Impression</h4><p><strong>${esc(r.impression)}</strong></p>
    ${signatureBlock(r.radiologist, "Consultant Radiologist")}</div>`;
  const text = [`SHIFACARE RADIOLOGY REPORT ${r.id}`, `Date: ${fmtDate(r.reportedOn)}`, `Patient: ${p.name} (${p.id})`, `Study: ${r.modality} — ${r.part}`,
    `Indication: ${r.indication || "-"}`, ``, `FINDINGS: ${r.findings}`, ``, `IMPRESSION: ${r.impression}`, ``, `Reported by: ${r.radiologist}`].join("\n");
  showDocument(html, `${r.id}_radiology.txt`, text);
}

/* ---------- 7. Surgeries & operation theatre ---------- */
function surgeriesSectionHTML(p, mode) {
  const list = db.surgeries.filter((s) => s.patientId === p.id).sort((a, b) => b.date.localeCompare(a.date));
  return `<div class="card">${sectionHead(`<i class="ph ph-first-aid-kit"></i>Surgeries &amp; procedures`,
      mode === "doctor" ? `<button class="btn btn-primary btn-sm" onclick="openSurgeryForm('${p.id}')"><i class="ph ph-plus"></i>Schedule surgery</button>` : "")}
    ${list.length ? `<div class="list">${list.map((s) => surgeryItemHTML(s, mode)).join("")}</div>` : emptyState("first-aid-kit", "No surgeries or procedures on record.")}</div>`;
}
function surgeryItemHTML(s, mode, showPatient = false) {
  const done = Object.values(s.checklist).filter(Boolean).length, total = Object.keys(PREOP_CHECKS).length;
  return `<div class="list-item surgery-item">
    <div class="row"><span class="time-slot num">${fmtTime(s.time)}<small>${fmtDate(s.date)}</small></span>
      <div><div class="title">${esc(s.procedure)} <span class="badge badge-muted">${esc(s.type)}</span></div>
        <span class="tiny muted">${showPatient ? `${esc(getPatient(s.patientId).name)} · ` : ""}${esc(doctorName(s.surgeonId))} · ${esc(s.theatre)} · ${esc(s.anaesthesia)} anaesthesia · pre-op ${done}/${total}</span>
        ${s.recoveryNotes && mode !== "track" ? `<div class="tiny"><strong>Recovery:</strong> ${esc(s.recoveryNotes)}</div>` : ""}</div></div>
    <div class="row">${otStepper(s.status)}${statusBadge(s.status)}
      ${mode === "doctor" ? `<button class="btn btn-light btn-sm" onclick="openSurgeryDetail('${s.id}')">Manage</button>` : ""}</div></div>`;
}
/** Small progress strip: Scheduled → Pre-op → In Theatre → Recovery → Completed */
function otStepper(status) {
  if (status === "Cancelled") return "";
  const i = SURGERY_FLOW.indexOf(status);
  return `<span class="ot-steps" title="${SURGERY_FLOW.join(" → ")}">${SURGERY_FLOW.map((_, n) => `<i class="${n < i ? "done" : n === i ? "now" : ""}"></i>`).join("")}</span>`;
}
function openSurgeryForm(patientId) {
  if (!guard("clinical_orders", "schedule surgery")) return;
  openModal(`<h2>Schedule surgery</h2>
    <form class="form-grid" onsubmit="saveSurgery(event)">
      <label class="full">Patient<select id="sgPatient" required>${db.patients.map((p) => `<option value="${p.id}" ${p.id === patientId ? "selected" : ""}>${p.id} — ${esc(p.name)}</option>`).join("")}</select></label>
      <label class="full">Procedure<select id="sgProcedure">${PROCEDURES.map(([n, t]) => `<option value="${esc(n)}">${esc(n)} (${t})</option>`).join("")}</select></label>
      <label>Surgeon<select id="sgSurgeon">${db.doctors.map((d) => `<option value="${d.id}" ${d.id === session.linkedId ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select></label>
      <label>Operation theatre<select id="sgTheatre">${THEATRES.map((t) => `<option>${t}</option>`).join("")}</select></label>
      <label>Date<input id="sgDate" type="date" required min="${todayStr()}" value="${todayStr(1)}"></label>
      <label>Start time<input id="sgTime" type="time" required value="09:00"></label>
      <label>Anaesthesia<select id="sgAnaesthesia"><option>General</option><option>Spinal</option><option>Local</option><option>Sedation</option></select></label>
      <label class="full">Pre-operative notes<textarea id="sgNotes" rows="2" placeholder="Indication, special preparation"></textarea></label>
      <div class="full"><button class="btn btn-primary btn-block"><i class="ph ph-calendar-check"></i>Book theatre</button></div>
    </form>`, 600);
}
function saveSurgery(event) {
  event.preventDefault();
  if (!guard("clinical_orders", "schedule surgery")) return;
  const date = $("sgDate").value, time = $("sgTime").value, theatre = $("sgTheatre").value, p = getPatient($("sgPatient").value);
  // RULE: one operation per theatre per start time
  const clash = db.surgeries.find((s) => s.theatre === theatre && s.date === date && s.time === time && s.status !== "Cancelled");
  if (clash) {
    logRule("Surgery", "Theatre double-booking blocked", `${theatre} already has ${clash.procedure} (${clash.id}) on ${fmtDate(date)} at ${fmtTime(time)}`, "blocked");
    return toast(`${theatre} is already booked at ${fmtTime(time)}.`, "error");
  }
  const procedure = $("sgProcedure").value;
  const s = insertRecord("surgeries", { id: nextId("surgeries", "SUR-"), patientId: p.id, surgeonId: $("sgSurgeon").value, procedure,
    type: PROCEDURES.find(([n]) => n === procedure)[1], theatre, date, time, anaesthesia: $("sgAnaesthesia").value, status: "Scheduled",
    checklist: { consent: false, fasting: false, labs: false, anaesthesia: false }, preOpNotes: $("sgNotes").value.trim(), recoveryNotes: "" });
  logAudit("SURGERY_SCHEDULE", `${s.id} ${procedure} for ${p.id} in ${theatre} on ${date} ${time}`);
  closeModal(); toast(`${procedure} booked in ${theatre}.`); refreshView();
}
function openSurgeryDetail(id) {
  const s = findById("surgeries", id), p = getPatient(s.patientId);
  const next = SURGERY_FLOW[SURGERY_FLOW.indexOf(s.status) + 1];
  openModal(`<h2>${esc(s.procedure)}</h2>
    <p class="muted">${esc(p.name)} (${p.id}) · ${esc(doctorName(s.surgeonId))} · ${esc(s.theatre)} · ${fmtDate(s.date)} ${fmtTime(s.time)}</p>
    <div class="row mt">${otStepper(s.status)}${statusBadge(s.status)}</div>
    ${s.preOpNotes ? `<p class="tiny mt"><strong>Pre-op notes:</strong> ${esc(s.preOpNotes)}</p>` : ""}
    <div class="form-section mt"><i class="ph ph-list-checks"></i>Pre-operative checklist <span class="tiny muted">(all items required before theatre)</span></div>
    <div class="checklist">${Object.entries(PREOP_CHECKS).map(([k, label]) => `<label class="check-chip"><input type="checkbox" ${s.checklist[k] ? "checked" : ""}
      ${s.status === "Completed" ? "disabled" : ""} onchange="toggleCheck('${s.id}','${k}',this.checked)"><span>${label}</span></label>`).join("")}</div>
    <label class="mt">Post-op / recovery notes<textarea id="sdRecovery" rows="3" placeholder="Recovery progress, wound, pain control, discharge advice">${esc(s.recoveryNotes || "")}</textarea></label>
    <div class="row mt">
      ${next ? `<button class="btn btn-primary" onclick="advanceSurgery('${s.id}')"><i class="ph ph-arrow-right"></i>Move to ${next}</button>` : ""}
      <button class="btn btn-light" onclick="saveRecoveryNotes('${s.id}')"><i class="ph ph-floppy-disk"></i>Save notes</button>
      ${s.status === "Scheduled" ? `<button class="btn btn-danger" onclick="cancelSurgery('${s.id}')">Cancel surgery</button>` : ""}</div>`, 620);
}
function toggleCheck(id, key, checked) {
  if (!guard("clinical_orders", "surgery checklist")) return;
  const s = findById("surgeries", id);
  updateRecord("surgeries", id, { checklist: { ...s.checklist, [key]: checked } });
}
function advanceSurgery(id) {
  if (!guard("clinical_orders", "update OT status")) return;
  const s = findById("surgeries", id), p = getPatient(s.patientId);
  const next = SURGERY_FLOW[SURGERY_FLOW.indexOf(s.status) + 1];
  // RULE: no patient enters theatre until every pre-op check is ticked
  const missing = Object.keys(PREOP_CHECKS).filter((k) => !s.checklist[k]);
  if (next === "In Theatre" && missing.length) {
    logRule("Surgery", "Theatre entry blocked — pre-op checklist incomplete", `${p.name} (${s.procedure}): missing ${missing.map((k) => PREOP_CHECKS[k].toLowerCase()).join(", ")}`, "blocked");
    return toast("Complete the pre-operative checklist first.", "error");
  }
  updateRecord("surgeries", id, { status: next, recoveryNotes: $("sdRecovery").value.trim() });
  logAudit("OT_STATUS", `${id} → ${next}`);
  closeModal(); toast(`${s.procedure}: ${next}.`); refreshView();
}
function saveRecoveryNotes(id) {
  if (!guard("clinical_orders", "recovery notes")) return;
  updateRecord("surgeries", id, { recoveryNotes: $("sdRecovery").value.trim() });
  closeModal(); toast("Notes saved."); refreshView();
}
async function cancelSurgery(id) {
  if (!guard("clinical_orders", "cancel surgery") || !(await askConfirm("Cancel this surgery?", "Cancel surgery"))) return;
  updateRecord("surgeries", id, { status: "Cancelled" });
  logAudit("OT_STATUS", `${id} → Cancelled`);
  closeModal(); refreshView();
}
/** Doctor tab: Surgery & OT schedule */
function renderSurgeries() {
  const all = db.surgeries.slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const mine = viewParams.mine ? all.filter((s) => s.surgeonId === session.linkedId) : all;
  const upcoming = mine.filter((s) => !["Completed", "Cancelled"].includes(s.status));
  const past = mine.filter((s) => ["Completed", "Cancelled"].includes(s.status)).reverse();
  return `<div class="stats">
      ${statTile("calendar-check", "Operations today", all.filter((s) => s.date === todayStr() && s.status !== "Cancelled").length)}
      ${statTile("clipboard-text", "Pre-op", all.filter((s) => s.status === "Pre-op").length, "warning")}
      ${statTile("first-aid-kit", "In theatre", all.filter((s) => s.status === "In Theatre").length, "danger")}
      ${statTile("bed", "In recovery", all.filter((s) => s.status === "Recovery").length, "navy")}
    </div>
    <div class="card">${sectionHead(`<i class="ph ph-calendar-blank"></i>Theatre schedule`, `<div class="row">
        <button class="chip ${viewParams.mine ? "" : "active"}" onclick="navigate('surgeries',{})">All surgeons</button>
        <button class="chip ${viewParams.mine ? "active" : ""}" onclick="navigate('surgeries',{mine:true})">My operations</button>
        <button class="btn btn-primary btn-sm" onclick="openSurgeryForm()"><i class="ph ph-plus"></i>Schedule surgery</button></div>`)}
      <div class="list">${upcoming.map((s) => surgeryItemHTML(s, "doctor", true)).join("") || `<p class="empty">No upcoming operations.</p>`}</div></div>
    <div class="card"><h3><i class="ph ph-clock-counter-clockwise"></i>Completed &amp; cancelled</h3>
      <div class="list">${past.slice(0, 8).map((s) => surgeryItemHTML(s, "doctor", true)).join("") || `<p class="empty">None yet.</p>`}</div></div>`;
}

/* ---------- 8. Vaccinations ---------- */
function nextDueFor(vaccine, doseNo, date) {
  const v = VACCINES[vaccine];
  if (doseNo < v.doses) return addDays(date, v.gaps[doseNo - 1]);
  return v.booster ? addDays(date, v.booster) : null;
}
/** One row per vaccine the patient has started: latest dose, next due date and state. */
function vaccineStatus(patientId) {
  const mine = db.vaccinations.filter((v) => v.patientId === patientId);
  return Object.keys(VACCINES).map((name) => {
    const doses = mine.filter((v) => v.vaccine === name).sort((a, b) => a.date.localeCompare(b.date));
    if (!doses.length) return null;
    const last = doses.at(-1), due = last.nextDue;
    const state = !due ? "Course complete" : due < todayStr() ? "Overdue" : daysUntil(due) <= 14 ? "Due soon" : "Up to date";
    return { name, doses: doses.length, last, due, state };
  }).filter(Boolean);
}
function vaccinesSectionHTML(p, mode) {
  const status = vaccineStatus(p.id);
  const history = db.vaccinations.filter((v) => v.patientId === p.id).sort((a, b) => b.date.localeCompare(a.date));
  const groupFor = p.age < 18 ? "Pediatric" : "Adult";
  return `<div class="card">${sectionHead(`<i class="ph ph-syringe"></i>Immunisation tracker`, `<div class="row">
      ${mode === "patient" && history.length ? `<button class="btn btn-light btn-sm" onclick="openVaccineCard('${p.id}')"><i class="ph ph-printer"></i>Vaccination card</button>` : ""}
      ${mode === "doctor" ? `<button class="btn btn-primary btn-sm" onclick="openVaccineForm('${p.id}')"><i class="ph ph-plus"></i>Record dose</button>` : ""}</div>`)}
    ${status.length ? `<div class="vax-grid">${status.map((s) => `<div class="vax-card ${s.state === "Overdue" ? "overdue" : s.state === "Due soon" ? "soon" : ""}">
        <div class="row space-between"><strong>${esc(s.name)}</strong>${statusBadge(s.state)}</div>
        <div class="tiny muted">${s.doses} of ${VACCINES[s.name].doses} dose(s) in course · last ${fmtDate(s.last.date)}</div>
        <div class="tiny">${s.due ? `Next due <strong class="num">${fmtDate(s.due)}</strong>` : "No further doses needed"}</div></div>`).join("")}</div>`
      : emptyState("syringe", "No vaccinations recorded yet.")}
    <p class="tiny muted mt">Recommended for this patient (${groupFor}): ${Object.entries(VACCINES).filter(([, v]) => v.group === groupFor).map(([n]) => esc(n)).join(", ")}</p>
    <div class="table-wrap mt"><table><thead><tr><th>Date</th><th>Vaccine</th><th>Dose</th><th>Batch no.</th><th>Site</th><th>Given by</th><th>Next due</th></tr></thead>
      <tbody>${history.map((v) => `<tr><td>${fmtDate(v.date)}</td><td><strong>${esc(v.vaccine)}</strong></td><td>${v.doseNo}</td><td class="num">${esc(v.batch)}</td>
        <td class="tiny">${esc(v.site)}</td><td class="tiny">${esc(doctorName(v.givenBy))}</td><td>${v.nextDue ? fmtDate(v.nextDue) : "—"}</td></tr>`).join("") || emptyRow(7, "No doses recorded.")}</tbody></table></div></div>`;
}
function openVaccineForm(patientId) {
  const p = getPatient(patientId);
  openModal(`<h2>Record vaccination</h2><p class="muted">${esc(p.name)} (${p.id}) · ${p.age} yrs</p>
    <form class="form-grid mt" onsubmit="saveVaccination(event,'${p.id}')">
      <label class="full">Vaccine<select id="vxVaccine" onchange="vaccineDoseHint('${p.id}')">${Object.entries(VACCINES).map(([n, v]) => `<option value="${esc(n)}">${esc(n)} (${v.group})</option>`).join("")}</select></label>
      <label>Date given<input id="vxDate" type="date" max="${todayStr()}" value="${todayStr()}" onchange="vaccineDoseHint('${p.id}')"></label>
      <label>Batch / lot number<input id="vxBatch" required placeholder="e.g. HBV-24B117"></label>
      <label class="full">Injection site<select id="vxSite"><option>Left deltoid</option><option>Right deltoid</option><option>Left anterolateral thigh</option><option>Right anterolateral thigh</option><option>Oral</option></select></label>
      <div class="full" id="vxHint"></div>
      <div class="full"><button class="btn btn-primary btn-block"><i class="ph ph-syringe"></i>Record dose</button></div>
    </form>`, 560);
  vaccineDoseHint(patientId);
}
function vaccineDoseHint(patientId) {
  const name = $("vxVaccine").value, prior = db.vaccinations.filter((v) => v.patientId === patientId && v.vaccine === name).sort((a, b) => a.date.localeCompare(b.date));
  const doseNo = prior.length + 1, last = prior.at(-1), date = $("vxDate").value;
  const next = nextDueFor(name, Math.min(doseNo, VACCINES[name].doses), date);
  $("vxHint").innerHTML = last && last.nextDue && date < last.nextDue
    ? `<div class="rule-note"><i class="ph ph-clock-countdown"></i><span>Too early: dose ${doseNo} of ${esc(name)} is not due until ${fmtDate(last.nextDue)}.</span></div>`
    : last && !last.nextDue ? `<div class="rule-note"><i class="ph ph-check-circle"></i><span>The ${esc(name)} course is already complete.</span></div>`
    : `<div class="rule-note ok"><i class="ph ph-info"></i><span>This will be dose ${doseNo}. ${next ? `Next due ${fmtDate(next)} (reminder scheduled).` : "Course complete after this dose."}</span></div>`;
}
function saveVaccination(event, patientId) {
  event.preventDefault();
  if (!guard("clinical_orders", "record vaccination")) return;
  const name = $("vxVaccine").value, date = $("vxDate").value, p = getPatient(patientId);
  const prior = db.vaccinations.filter((v) => v.patientId === patientId && v.vaccine === name).sort((a, b) => a.date.localeCompare(b.date));
  const last = prior.at(-1);
  // RULE: respect the minimum interval between doses, and don't repeat a completed course
  if (last && (!last.nextDue || date < last.nextDue)) {
    logRule("Clinical Safety", "Vaccine dose interval not met", `${p.name}: ${name} dose ${prior.length + 1} on ${fmtDate(date)} — ${last.nextDue ? `not due until ${fmtDate(last.nextDue)}` : "course already complete"}`, "blocked");
    return toast(last.nextDue ? `Too early: next ${name} dose is due ${fmtDate(last.nextDue)}.` : `${name} course is already complete.`, "error");
  }
  const doseNo = prior.length + 1;
  const v = insertRecord("vaccinations", { id: nextId("vaccinations", "VAC-"), patientId, vaccine: name, doseNo, date, batch: $("vxBatch").value.trim(),
    site: $("vxSite").value, givenBy: session.linkedId, nextDue: nextDueFor(name, Math.min(doseNo, VACCINES[name].doses), date), price: VACCINES[name].price, billId: null });
  logAudit("VACCINATION", `${v.id} ${name} dose ${doseNo} for ${patientId}`);
  closeModal(); toast(`${name} dose ${doseNo} recorded.${v.nextDue ? ` Next due ${fmtDate(v.nextDue)}.` : ""}`); refreshView();
}
/** All patients whose next dose is overdue or due within `days`. */
function vaccinesDue(days = 14) {
  return db.patients.flatMap((p) => vaccineStatus(p.id).filter((s) => s.due && daysUntil(s.due) <= days).map((s) => ({ p, ...s })))
    .sort((a, b) => a.due.localeCompare(b.due));
}
function sendVaccineReminder(patientId, vaccine) {
  if (!guard("track_clinical", "vaccination reminders")) return;
  const p = getPatient(patientId), s = vaccineStatus(patientId).find((x) => x.name === vaccine);
  insertRecord("messages", { id: nextId("messages", "MSG-"), time: new Date().toISOString(), patientId, to: p.phone, channel: "SMS",
    text: `ShifaCare: Dear ${p.name}, your next ${vaccine} dose is ${s.state === "Overdue" ? "overdue since" : "due on"} ${fmtDate(s.due)}. Please visit the vaccination counter (9 AM to 5 PM).`, status: "Delivered" });
  logAudit("REMINDER_SENT", `Vaccination reminder (${vaccine}) to ${patientId}`);
  toast("Vaccination reminder sent.");
}
function openVaccineCard(patientId) {
  if (!canViewChart(patientId)) return;
  const p = getPatient(patientId), list = db.vaccinations.filter((v) => v.patientId === patientId).sort((a, b) => a.date.localeCompare(b.date));
  const html = `<div class="doc-paper">${docHeader("IMMUNISATION RECORD", `Issued ${fmtDate(todayStr())}`)}${docPatientLine(p)}
    <table class="mt"><thead><tr><th>Date</th><th>Vaccine</th><th>Dose</th><th>Batch no.</th><th>Next due</th></tr></thead><tbody>
    ${list.map((v) => `<tr><td>${fmtDate(v.date)}</td><td>${esc(v.vaccine)}</td><td>${v.doseNo}</td><td>${esc(v.batch)}</td><td>${v.nextDue ? fmtDate(v.nextDue) : "—"}</td></tr>`).join("")}</tbody></table>
    ${signatureBlock("ShifaCare Vaccination Centre", "EPI / adult immunisation")}</div>`;
  const text = [`SHIFACARE IMMUNISATION RECORD`, `Patient: ${p.name} (${p.id})`, ``, ...list.map((v) => `${fmtDate(v.date)}  ${v.vaccine} dose ${v.doseNo}  batch ${v.batch}  next due ${v.nextDue ? fmtDate(v.nextDue) : "-"}`)].join("\n");
  showDocument(html, `Vaccination_card_${p.id}.txt`, text);
}

/* ---------- 9. Referrals ---------- */
function referralTarget(r) { return r.toDoctorId ? `${doctorName(r.toDoctorId)} (${getDoctor(r.toDoctorId)?.specialty || ""}, ShifaCare)` : `${r.toHospital} — ${r.department}`; }
function referralsSectionHTML(p, mode) {
  const list = db.referrals.filter((r) => r.patientId === p.id).sort((a, b) => b.date.localeCompare(a.date));
  return `<div class="card">${sectionHead(`<i class="ph ph-arrow-square-out"></i>Referrals`,
      mode === "doctor" ? `<button class="btn btn-primary btn-sm" onclick="openReferralForm('${p.id}')"><i class="ph ph-plus"></i>New referral</button>` : "")}
    ${referralTableHTML(list, mode)}</div>`;
}
function referralTableHTML(list, mode, showPatient = false) {
  return `<div class="table-wrap"><table><thead><tr><th>Ref</th>${showPatient ? "<th>Patient</th>" : ""}<th>Date</th><th>Referred to</th><th>Reason</th><th>Urgency</th><th>Status</th><th></th></tr></thead>
    <tbody>${list.map((r) => `<tr><td>${r.id}</td>${showPatient ? `<td>${esc(getPatient(r.patientId).name)}</td>` : ""}<td>${fmtDate(r.date)}</td>
      <td><strong>${esc(referralTarget(r))}</strong><div class="tiny muted">from ${esc(doctorName(r.fromDoctorId))}</div></td>
      <td class="tiny">${esc(r.reason)}</td><td>${statusBadge(r.urgency)}</td><td>${statusBadge(r.status)}</td>
      <td><div class="row">${mode !== "track" || can("track_clinical") ? `<button class="btn btn-light btn-sm" onclick="openReferralSlip('${r.id}')"><i class="ph ph-printer"></i>Slip</button>` : ""}
        ${mode === "track" && can("track_clinical") && r.status === "Sent" && r.toDoctorId ? `<button class="btn btn-secondary btn-sm" onclick="navigate('appointments',{patientId:'${r.patientId}',doctorId:'${r.toDoctorId}',referralId:'${r.id}'})">Book</button>` : ""}
        ${mode === "track" && can("track_clinical") && r.status !== "Completed" ? `<button class="btn btn-light btn-sm" onclick="completeReferral('${r.id}')">Mark done</button>` : ""}</div></td></tr>`).join("")
      || emptyRow(showPatient ? 8 : 7, "No referrals.")}</tbody></table></div>`;
}
function openReferralForm(patientId) {
  const p = getPatient(patientId), lv = latestVitals(patientId);
  const lastRx = db.prescriptions.filter((r) => r.patientId === patientId).sort((a, b) => b.date.localeCompare(a.date))[0];
  const summary = [`${p.age}-year-old ${p.gender.toLowerCase()}.`, p.chronicConditions ? `Known: ${p.chronicConditions}.` : "", `Allergies: ${p.allergies}.`,
    lastRx ? `Last diagnosis: ${lastRx.diagnosis} (${fmtDate(lastRx.date)}).` : "", lv && lv.bpSys ? `Latest BP ${lv.bpSys}/${lv.bpDia}, pulse ${lv.pulse ?? "-"}.` : ""].filter(Boolean).join(" ");
  openModal(`<h2>New referral</h2><p class="muted">${esc(p.name)} (${p.id})</p>
    <form class="form-grid mt" onsubmit="saveReferral(event,'${p.id}')">
      <label class="full">Refer to<select id="rfType" onchange="$('rfInternal').classList.toggle('hidden',this.value!=='internal');$('rfExternal').classList.toggle('hidden',this.value==='internal')">
        <option value="internal">Specialist at ShifaCare</option><option value="external">External hospital</option></select></label>
      <label class="full" id="rfInternal">Specialist<select id="rfDoctor">${db.doctors.filter((d) => d.id !== session.linkedId).map((d) => `<option value="${d.id}">${esc(d.name)} — ${esc(d.specialty)}</option>`).join("")}</select></label>
      <div class="full hidden form-grid" id="rfExternal" style="gap:0 1rem"><label>Hospital<input id="rfHospital" placeholder="e.g. Services Hospital Lahore"></label>
        <label>Department<input id="rfDept" placeholder="e.g. ENT"></label></div>
      <label class="full">Urgency<select id="rfUrgency"><option>Routine</option><option>Urgent</option><option>Emergency</option></select></label>
      <label class="full">Clinical reason for referral<textarea id="rfReason" rows="2" required placeholder="Why the patient needs specialist care"></textarea></label>
      <label class="full">Clinical summary<textarea id="rfSummary" rows="3">${esc(summary)}</textarea></label>
      <div class="full"><button class="btn btn-primary btn-block"><i class="ph ph-paper-plane-tilt"></i>Create referral letter</button></div>
    </form>`, 600);
}
function saveReferral(event, patientId) {
  event.preventDefault();
  if (!guard("clinical_orders", "create referral")) return;
  const internal = $("rfType").value === "internal";
  if (!internal && !$("rfHospital").value.trim()) return toast("Enter the hospital name.", "error");
  const p = getPatient(patientId), doc = internal ? getDoctor($("rfDoctor").value) : null;
  const r = insertRecord("referrals", { id: nextId("referrals", "REF-"), patientId, fromDoctorId: session.linkedId,
    toDoctorId: internal ? doc.id : null, toHospital: internal ? "ShifaCare" : $("rfHospital").value.trim(),
    department: internal ? doc.specialty : $("rfDept").value.trim() || "General", urgency: $("rfUrgency").value,
    reason: $("rfReason").value.trim(), summary: $("rfSummary").value.trim(), date: todayStr(), status: "Sent" });
  if (r.urgency === "Emergency") logRule("Clinical Safety", "Emergency referral raised", `${p.name} → ${referralTarget(r)}: ${r.reason}`, "flagged");
  logAudit("REFERRAL_CREATE", `${r.id} ${patientId} → ${referralTarget(r)} (${r.urgency})`);
  closeModal(); refreshView(); openReferralSlip(r.id);
}
function completeReferral(id) {
  if (!guard("track_clinical", "referral tracking")) return;
  updateRecord("referrals", id, { status: "Completed" });
  logAudit("REFERRAL_STATUS", `${id} → Completed`);
  refreshView();
}
function openReferralSlip(id) {
  const r = findById("referrals", id);
  if (!r) return;
  if (!can("track_clinical") && !canViewChart(r.patientId)) return;
  const p = getPatient(r.patientId), from = getDoctor(r.fromDoctorId);
  const html = `<div class="doc-paper">${docHeader("REFERRAL LETTER", `${r.id} · ${fmtDate(r.date)}`)}
    <div class="row space-between"><p><strong>To:</strong> ${esc(referralTarget(r))}</p>${statusBadge(r.urgency)}</div>
    ${docPatientLine(p)}
    <p class="mt">Dear colleague,<br>I am referring the above patient for your expert opinion and management.</p>
    <p class="mt"><strong>Reason for referral:</strong> ${esc(r.reason)}</p>
    <p class="mt"><strong>Clinical summary:</strong> ${esc(r.summary || "—")}</p>
    <p class="mt tiny muted">Please send your findings back to ShifaCare quoting reference ${r.id}.</p>
    ${signatureBlock(from.name, from.qualifications, from.pmdc)}</div>`;
  const text = [`SHIFACARE REFERRAL LETTER ${r.id}`, `Date: ${fmtDate(r.date)}   Urgency: ${r.urgency}`, `To: ${referralTarget(r)}`,
    `Patient: ${p.name} (${p.id}), ${p.age}y ${p.gender}`, ``, `Reason: ${r.reason}`, `Summary: ${r.summary}`, ``, `Referring doctor: ${from.name}, ${from.qualifications}`].join("\n");
  showDocument(html, `${r.id}_referral.txt`, text);
}

/* ---------- 10. Medical certificates ---------- */
function certificatesSectionHTML(p, mode) {
  const list = db.certificates.filter((c) => c.patientId === p.id).sort((a, b) => b.issuedOn.localeCompare(a.issuedOn));
  return `<div class="card">${sectionHead(`<i class="ph ph-certificate"></i>Medical certificates`,
      mode === "doctor" ? `<button class="btn btn-primary btn-sm" onclick="openCertificateForm('${p.id}')"><i class="ph ph-plus"></i>Issue certificate</button>` : "")}
    <div class="table-wrap"><table><thead><tr><th>No.</th><th>Type</th><th>Issued</th><th>Details</th><th>Doctor</th><th></th></tr></thead>
    <tbody>${list.map((c) => `<tr><td>${c.id}</td><td><strong>${c.type}</strong></td><td>${fmtDate(c.issuedOn)}</td>
      <td class="tiny">${c.type === "Sick Leave" ? `${c.days} day(s): ${fmtDate(c.from)} to ${fmtDate(c.to)} · ${esc(c.diagnosis)}` : `${esc(c.verdict)} for ${esc(c.purpose)}`}</td>
      <td class="tiny">${esc(doctorName(c.doctorId))}</td>
      <td><button class="btn btn-light btn-sm" onclick="openCertificate('${c.id}')"><i class="ph ph-printer"></i>Print / PDF</button></td></tr>`).join("")
      || emptyRow(6, "No certificates issued.")}</tbody></table></div></div>`;
}
function openCertificateForm(patientId) {
  const p = getPatient(patientId);
  const lastRx = db.prescriptions.filter((r) => r.patientId === patientId).sort((a, b) => b.date.localeCompare(a.date))[0];
  openModal(`<h2>Issue medical certificate</h2><p class="muted">${esc(p.name)} (${p.id}) · ${p.age} yrs</p>
    <form class="form-grid mt" onsubmit="saveCertificate(event,'${p.id}')">
      <label class="full">Certificate type<select id="ctType" onchange="$('ctSick').classList.toggle('hidden',this.value!=='Sick Leave');$('ctFit').classList.toggle('hidden',this.value==='Sick Leave')">
        <option>Sick Leave</option><option>Physical Fitness</option></select></label>
      <div class="full form-grid" id="ctSick" style="gap:0 1rem">
        <label class="full">Diagnosis<input id="ctDiagnosis" value="${esc(lastRx ? lastRx.diagnosis : "")}"></label>
        <label>Rest from<input id="ctFrom" type="date" value="${todayStr()}"></label>
        <label>Rest until<input id="ctTo" type="date" value="${todayStr(2)}"></label></div>
      <div class="full form-grid hidden" id="ctFit" style="gap:0 1rem">
        <label>Purpose<select id="ctPurpose"><option>Employment</option><option>University admission</option><option>Sports participation</option><option>Driving licence</option><option>Travel</option></select></label>
        <label>Assessment<select id="ctVerdict"><option>Physically fit</option><option>Fit with restrictions</option><option>Temporarily unfit</option></select></label></div>
      <label class="full">Remarks<input id="ctRemarks" placeholder="e.g. Light duties for one week"></label>
      <div class="full"><button class="btn btn-primary btn-block"><i class="ph ph-certificate"></i>Generate certificate</button></div>
    </form>`, 560);
}
function saveCertificate(event, patientId) {
  event.preventDefault();
  if (!guard("clinical_orders", "issue certificate")) return;
  const type = $("ctType").value;
  let data = { type, remarks: $("ctRemarks").value.trim() };
  if (type === "Sick Leave") {
    const from = $("ctFrom").value, to = $("ctTo").value;
    if (!$("ctDiagnosis").value.trim() || !from || !to || to < from) return toast("Enter a diagnosis and a valid rest period.", "error");
    data = { ...data, diagnosis: $("ctDiagnosis").value.trim(), from, to, days: daysBetween(from, to) + 1 };
  } else data = { ...data, purpose: $("ctPurpose").value, verdict: $("ctVerdict").value };
  const c = insertRecord("certificates", { id: nextId("certificates", "CERT-"), patientId, doctorId: session.linkedId, issuedOn: todayStr(), ...data });
  logAudit("CERTIFICATE_ISSUE", `${c.id} ${type} for ${patientId}`);
  closeModal(); refreshView(); openCertificate(c.id);
}
function openCertificate(id) {
  const c = findById("certificates", id);
  if (!c || !canViewChart(c.patientId)) return;
  const p = getPatient(c.patientId), d = getDoctor(c.doctorId), they = pronoun(p);
  const body = c.type === "Sick Leave"
    ? `This is to certify that <strong>${esc(p.name)}</strong> (age ${p.age}, CNIC ${maskCNIC(p.cnic)}) was examined by me on ${fmtDate(c.issuedOn)} and is suffering from
       <strong>${esc(c.diagnosis)}</strong>. ${they[0].toUpperCase() + they.slice(1)} ${they === "they" ? "are" : "is"} advised complete rest for
       <strong>${c.days} day(s)</strong>, from ${fmtDate(c.from)} to ${fmtDate(c.to)} (both days inclusive).`
    : `This is to certify that <strong>${esc(p.name)}</strong> (age ${p.age}, CNIC ${maskCNIC(p.cnic)}, blood group ${esc(p.bloodGroup)}) has been medically examined by me
       on ${fmtDate(c.issuedOn)} and is found <strong>${esc(c.verdict.toUpperCase())}</strong> for the purpose of <strong>${esc(c.purpose.toLowerCase())}</strong>.`;
  const html = `<div class="doc-paper certificate">${docHeader(c.type === "Sick Leave" ? "MEDICAL CERTIFICATE — SICK LEAVE" : "PHYSICAL FITNESS CERTIFICATE", `No. ${c.id} · ${fmtDate(c.issuedOn)}`)}
    <p class="cert-body">${body}</p>
    ${c.remarks ? `<p class="mt"><strong>Remarks:</strong> ${esc(c.remarks)}</p>` : ""}
    ${signatureBlock(d.name, d.qualifications, d.pmdc, true)}
    <div class="doc-verify mt"><p class="tiny muted">Employers and schools can scan the QR code, or enter certificate ${c.id} and the code below in "Verify document" on the ShifaCare website. Not valid for medico-legal purposes.</p>${qrBlock("CERT", c)}</div></div>`;
  const text = [`SHIFACARE — ${c.type.toUpperCase()} CERTIFICATE`, `No. ${c.id}   Date: ${fmtDate(c.issuedOn)}`, ``, body.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(), ``,
    c.remarks ? `Remarks: ${c.remarks}` : "", ``, `${d.name}, ${d.qualifications}, PMDC ${d.pmdc || "-"}`, ``, `Verification (QR): ${qrPayload("CERT", c)}`].join("\n");
  showDocument(html, `${c.id}_certificate.txt`, text, qrPayload("CERT", c));
}

/* ---------- 11. Diet plans ---------- */
function dietSectionHTML(p, mode) {
  const list = db.dietPlans.filter((d) => d.patientId === p.id).sort((a, b) => b.startDate.localeCompare(a.startDate));
  return `<div class="card">${sectionHead(`<i class="ph ph-bowl-food"></i>Clinical nutrition plans`,
      mode === "doctor" ? `<button class="btn btn-primary btn-sm" onclick="openDietForm('${p.id}')"><i class="ph ph-plus"></i>Create diet plan</button>` : "")}
    ${list.length ? `<div class="diet-grid">${list.map((d) => { const t = DIET_TEMPLATES[d.template];
      return `<div class="diet-card ${d.status !== "Active" ? "inactive" : ""}">
        <div class="row space-between"><strong>${esc(t.name)}</strong>${statusBadge(d.status)}</div>
        <div class="kcal num">${d.kcal.toLocaleString("en-US")} <small>kcal / day</small></div>
        <div class="tiny muted">${esc(t.macros)}</div>
        <div class="tiny">${fmtDate(d.startDate)} · review ${fmtDate(d.reviewDate)} · ${esc(doctorName(d.doctorId))}</div>
        <button class="btn btn-light btn-sm" onclick="openDietPlan('${d.id}')"><i class="ph ph-printer"></i>View &amp; print</button></div>`; }).join("")}</div>`
      : emptyState("bowl-food", "No diet plan prescribed.")}</div>`;
}
function openDietForm(patientId) {
  const p = getPatient(patientId), lv = latestVitals(patientId);
  const bmi = lv?.bmi;
  const suggest = /diabet/i.test(p.chronicConditions || "") ? "diabetic" : /hypertens|angina|cardiac/i.test(p.chronicConditions || "") ? "cardiac" : bmi >= 25 ? "weight" : "diabetic";
  openModal(`<h2>Create diet plan</h2><p class="muted">${esc(p.name)} · ${bmi ? `BMI ${bmi} (${bmiCategory(bmi)})` : "BMI not recorded"}${p.chronicConditions ? ` · ${esc(p.chronicConditions)}` : ""}</p>
    <form class="form-grid mt" onsubmit="saveDietPlan(event,'${p.id}')">
      <label class="full">Plan type<select id="dpTemplate" onchange="$('dpKcal').value=DIET_TEMPLATES[this.value].kcal">${Object.entries(DIET_TEMPLATES).map(([k, t]) =>
        `<option value="${k}" ${k === suggest ? "selected" : ""}>${esc(t.name)}</option>`).join("")}</select></label>
      <label>Daily calorie target (kcal)<input id="dpKcal" type="number" min="800" max="4000" step="50" value="${DIET_TEMPLATES[suggest].kcal}"></label>
      <label>Review after (weeks)<input id="dpWeeks" type="number" min="1" max="52" value="8"></label>
      <label class="full">Doctor's notes<input id="dpNotes" placeholder="e.g. Target HbA1c below 7%"></label>
      <div class="full"><button class="btn btn-primary btn-block"><i class="ph ph-bowl-food"></i>Create plan</button></div>
    </form>`, 560);
}
function saveDietPlan(event, patientId) {
  event.preventDefault();
  if (!guard("clinical_orders", "create diet plan")) return;
  db.dietPlans.filter((d) => d.patientId === patientId && d.status === "Active").forEach((d) => updateRecord("dietPlans", d.id, { status: "Superseded" }));
  const d = insertRecord("dietPlans", { id: nextId("dietPlans", "DIET-"), patientId, doctorId: session.linkedId, template: $("dpTemplate").value,
    kcal: +$("dpKcal").value, startDate: todayStr(), reviewDate: todayStr(7 * (+$("dpWeeks").value || 8)), notes: $("dpNotes").value.trim(), status: "Active" });
  logAudit("DIET_PLAN", `${d.id} ${d.template} for ${patientId}`);
  closeModal(); refreshView(); openDietPlan(d.id);
}
function openDietPlan(id) {
  const d = findById("dietPlans", id);
  if (!d || !canViewChart(d.patientId)) return;
  const p = getPatient(d.patientId), t = DIET_TEMPLATES[d.template], lv = latestVitals(p.id);
  const list = (title, items, cls) => `<div class="diet-list ${cls}"><h4>${title}</h4><ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul></div>`;
  const html = `<div class="doc-paper">${docHeader("CLINICAL NUTRITION PLAN", `${d.id} · ${fmtDate(d.startDate)}`)}
    ${docPatientLine(p)}<p class="tiny muted">${lv?.weight ? `Weight ${lv.weight} kg · ` : ""}${lv?.bmi ? `BMI ${lv.bmi} (${bmiCategory(lv.bmi)}) · ` : ""}${esc(p.chronicConditions || "")}</p>
    <div class="row space-between mt"><h4>${esc(t.name)}</h4><strong class="num">${d.kcal.toLocaleString("en-US")} kcal / day</strong></div>
    <p class="tiny">${esc(t.macros)}</p>
    <table class="mt"><thead><tr><th>Meal</th><th>Suggested menu</th></tr></thead><tbody>${t.meals.map(([m, f]) => `<tr><td><strong>${m}</strong></td><td>${esc(f)}</td></tr>`).join("")}</tbody></table>
    <div class="diet-lists mt">${list("Include", t.include, "inc")}${list("Limit", t.limit, "lim")}${list("Avoid", t.avoid, "avo")}</div>
    ${d.notes ? `<p class="mt"><strong>Doctor's notes:</strong> ${esc(d.notes)}</p>` : ""}
    <p class="tiny muted">Review date: ${fmtDate(d.reviewDate)}. Portion sizes may be adjusted at review.</p>
    ${signatureBlock(doctorName(d.doctorId), getDoctor(d.doctorId)?.qualifications || "")}</div>`;
  const text = [`SHIFACARE CLINICAL NUTRITION PLAN ${d.id}`, `Patient: ${p.name} (${p.id})`, `Plan: ${t.name} — ${d.kcal} kcal/day`, t.macros, ``,
    ...t.meals.map(([m, f]) => `${m}: ${f}`), ``, `INCLUDE: ${t.include.join("; ")}`, `LIMIT: ${t.limit.join("; ")}`, `AVOID: ${t.avoid.join("; ")}`, ``, `Notes: ${d.notes || "-"}`, `Review: ${fmtDate(d.reviewDate)}`].join("\n");
  showDocument(html, `${d.id}_diet_plan.txt`, text);
}

/* ---------- Shared document pieces ---------- */
function docPatientLine(p) {
  return `<p><strong>${esc(p.name)}</strong> (${p.id}) · ${p.age} yrs · ${esc(p.gender)} · Blood ${esc(p.bloodGroup)} · Allergies: ${esc(p.allergies)}</p>`;
}
function signatureBlock(name, title, pmdc, stamp = false) {
  return `<div class="signature"><div>${stamp ? `<div class="stamp">Clinic stamp</div>` : ""}</div>
    <div class="sign-line"><span class="sign-name">${esc(name)}</span><span class="tiny">${esc(title || "")}</span>${pmdc ? `<span class="tiny">PMDC Reg. No. ${esc(pmdc)}</span>` : ""}</div></div>`;
}

/* ---------- The chart: header + section tabs ---------- */
function chartGo(section) { navigate(currentTab, { ...viewParams, section }); }
function renderChart(patientId, section, mode) {
  const p = getPatient(patientId);
  if (!p) return `<div class="card"><p class="empty">Patient not found.</p></div>`;
  const lv = latestVitals(p.id), adm = activeAdmission(p.id);
  const counts = { labs: db.labOrders.filter((o) => o.patientId === p.id && o.status !== "Completed").length,
    vaccines: vaccineStatus(p.id).filter((s) => s.state === "Overdue" || s.state === "Due soon").length };
  const body = {
    history: () => historySectionHTML(p, mode), vitals: () => vitalsSectionHTML(p, mode), rx: () => rxSectionHTML(p),
    labs: () => labsSectionHTML(p, mode), radiology: () => radiologySectionHTML(p, mode), surgery: () => surgeriesSectionHTML(p, mode),
    vaccines: () => vaccinesSectionHTML(p, mode), referrals: () => referralsSectionHTML(p, mode),
    certificates: () => certificatesSectionHTML(p, mode), diet: () => dietSectionHTML(p, mode)
  }[section] || (() => historySectionHTML(p, mode));
  return `
    <div class="card chart-banner">
      <div class="row">${patientAvatar(p, "lg")}<div>
        <h3 style="margin:0">${esc(p.name)} <span class="tiny muted num">${p.id}</span></h3>
        <div class="id-strip"><span>${p.age} yrs · ${esc(p.gender)}</span><span>Blood <strong>${esc(p.bloodGroup)}</strong></span>
          <span>Allergies <strong class="${p.allergies !== "None" ? "text-danger" : ""}">${esc(p.allergies)}</strong></span>
          ${p.chronicConditions ? `<span>Conditions <strong>${esc(p.chronicConditions)}</strong></span>` : ""}
          ${lv ? `<span>Last BP <strong>${lv.bpSys ? `${lv.bpSys}/${lv.bpDia}` : "—"}</strong></span><span>BMI <strong>${lv.bmi ?? "—"}</strong></span>` : ""}</div></div></div>
      <div class="row">${adm ? `<span class="badge badge-info">In-patient · ${adm.bedId}</span>` : ""}
        <button class="btn btn-light btn-sm" onclick="openIdCard('${p.id}')"><i class="ph ph-identification-card"></i>ID card</button></div>
    </div>
    <nav class="subtabs" aria-label="Chart sections">${CHART_SECTIONS.map(([k, label, icon]) => `<button class="${k === section ? "active" : ""}" onclick="chartGo('${k}')">
      <i class="ph ph-${icon}"></i>${label}${counts[k] ? `<span class="count">${counts[k]}</span>` : ""}</button>`).join("")}</nav>
    ${body()}`;
}

/* ---------- Doctor tab: Lab & Imaging worklist ---------- */
function renderWorklist() {
  const pendingLabs = db.labOrders.filter((o) => o.status !== "Completed").sort((a, b) => (a.priority === "Urgent" ? -1 : 0) - (b.priority === "Urgent" ? -1 : 0) || a.orderedOn.localeCompare(b.orderedOn));
  const pendingRad = db.radiology.filter((r) => r.status !== "Reported");
  const recent = db.labOrders.filter((o) => o.status === "Completed").sort((a, b) => b.completedOn.localeCompare(a.completedOn)).slice(0, 8);
  const abnormal = recent.filter((o) => labAbnormal(o).length).length;
  return `<div class="stats">
      ${statTile("test-tube", "Lab tests awaiting results", pendingLabs.length, "warning")}
      ${statTile("drop", "Samples collected", pendingLabs.filter((o) => o.status === "Sample Collected").length, "navy")}
      ${statTile("scan", "Imaging awaiting report", pendingRad.length, "teal")}
      ${statTile("warning-circle", "Recent abnormal reports", abnormal, "danger")}
    </div>
    <div class="card"><h3><i class="ph ph-test-tube"></i>Pathology worklist</h3>${labTableHTML(pendingLabs, "doctor", true)}</div>
    <div class="card"><h3><i class="ph ph-scan"></i>Radiology worklist</h3>${radTableHTML(pendingRad, "doctor", true)}</div>
    <div class="card"><h3><i class="ph ph-check-circle"></i>Recently reported</h3>${labTableHTML(recent, "doctor", true)}</div>`;
}

/* ---------- Reception / Admin tab: clinical scheduling & tracking ---------- */
function renderClinicalTracking() {
  const admin = session.role === "admin";
  const labs = db.labOrders.filter((o) => o.status !== "Completed");
  const rad = db.radiology.filter((r) => r.status !== "Reported");
  const surg = db.surgeries.filter((s) => !["Completed", "Cancelled"].includes(s.status)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const due = vaccinesDue(14);
  const refs = db.referrals.filter((r) => r.status !== "Completed").sort((a, b) => ["Emergency", "Urgent", "Routine"].indexOf(a.urgency) - ["Emergency", "Urgent", "Routine"].indexOf(b.urgency));
  const month = todayStr().slice(0, 7);
  return `<div class="stats">
      ${statTile("test-tube", "Lab orders open", labs.length, "warning")}
      ${statTile("scan", "Imaging to schedule", rad.filter((r) => r.status === "Ordered").length, "navy")}
      ${statTile("first-aid-kit", "Operations booked", surg.length, "teal")}
      ${statTile("syringe", "Vaccines due / overdue", due.length, "danger")}
      ${statTile("arrow-square-out", "Open referrals", refs.length, "navy")}
    </div>
    ${admin ? `<div class="card"><h3><i class="ph ph-chart-bar"></i>Clinical activity this month</h3><div class="module-kpis">
      ${[["Lab reports", db.labOrders.filter((o) => (o.completedOn || "").startsWith(month)).length, "test-tube"],
         ["Imaging reports", db.radiology.filter((r) => (r.reportedOn || "").startsWith(month)).length, "scan"],
         ["Operations done", db.surgeries.filter((s) => s.status === "Completed" && s.date.startsWith(month)).length, "first-aid-kit"],
         ["Vaccine doses", db.vaccinations.filter((v) => v.date.startsWith(month)).length, "syringe"],
         ["Referrals", db.referrals.filter((r) => r.date.startsWith(month)).length, "arrow-square-out"],
         ["Certificates", db.certificates.filter((c) => c.issuedOn.startsWith(month)).length, "certificate"],
         ["Active diet plans", db.dietPlans.filter((d) => d.status === "Active").length, "bowl-food"],
         ["Vital-sign readings", db.vitalsLog.filter((v) => v.time.startsWith(month)).length, "heartbeat"]]
        .map(([l, n, i]) => `<div><i class="ph ph-${i}"></i><strong class="num">${n}</strong><span>${l}</span></div>`).join("")}</div>
      <p class="tiny muted mt"><i class="ph ph-lock-simple"></i>Admin sees activity and status only. Results and clinical notes stay with doctors and patients (least privilege).</p></div>` : ""}
    <div class="card">${sectionHead(`<i class="ph ph-first-aid-kit"></i>Operation theatre board`, `<span class="tiny muted">Status is updated by the surgical team</span>`)}
      <div class="list">${surg.map((s) => surgeryItemHTML(s, "track", true)).join("") || `<p class="empty">No operations booked.</p>`}</div></div>
    <div class="card"><h3><i class="ph ph-drop"></i>Lab sample collection</h3>${labTableHTML(labs, "track", true)}</div>
    <div class="card"><h3><i class="ph ph-scan"></i>Radiology appointments</h3>${radTableHTML(rad, "track", true)}</div>
    <div class="card"><h3><i class="ph ph-arrow-square-out"></i>Referral tracking</h3>${referralTableHTML(refs, "track", true)}</div>
    <div class="grid-2">
      <div class="card"><h3><i class="ph ph-syringe"></i>Vaccinations due (next 14 days) &amp; overdue</h3>
        <div class="list">${due.map((d) => `<div class="list-item"><div><div class="title">${esc(d.p.name)} <span class="tiny muted">${d.p.id}</span></div>
          <span class="tiny muted">${esc(d.name)} · ${d.state === "Overdue" ? "overdue since" : "due"} ${fmtDate(d.due)}</span></div>
          <div class="row">${statusBadge(d.state)}${!admin ? `<button class="btn btn-light btn-sm" onclick="sendVaccineReminder('${d.p.id}','${esc(d.name)}')"><i class="ph ph-paper-plane-tilt"></i>Remind</button>` : ""}</div></div>`).join("")
          || `<p class="empty">No vaccinations due.</p>`}</div></div>
      <div class="card"><h3><i class="ph ph-certificate"></i>Certificates issued</h3><div class="table-wrap"><table>
        <thead><tr><th>No.</th><th>Date</th><th>Patient</th><th>Type</th><th>Doctor</th></tr></thead>
        <tbody>${db.certificates.slice().sort((a, b) => b.issuedOn.localeCompare(a.issuedOn)).slice(0, 8).map((c) => `<tr><td class="num">${c.id}</td><td>${fmtDate(c.issuedOn)}</td>
          <td>${esc(getPatient(c.patientId).name)}</td><td>${esc(c.type)}${c.type === "Sick Leave" ? ` <span class="tiny muted">${c.days} day(s)</span>` : ""}</td><td class="tiny">${esc(doctorName(c.doctorId))}</td></tr>`).join("") || emptyRow(5, "No certificates issued.")}</tbody></table></div></div>
    </div>
    <div class="card"><h3><i class="ph ph-bowl-food"></i>Active diet plans</h3><div class="table-wrap"><table>
        <thead><tr><th>Patient</th><th>Plan</th><th>Target</th><th>Review</th></tr></thead>
        <tbody>${db.dietPlans.filter((d) => d.status === "Active").map((d) => `<tr><td>${esc(getPatient(d.patientId).name)}</td><td>${esc(DIET_TEMPLATES[d.template].name)}</td>
          <td class="num">${d.kcal} kcal</td><td>${daysUntil(d.reviewDate) <= 7 ? statusBadge("Due soon") : ""} ${fmtDate(d.reviewDate)}</td></tr>`).join("") || emptyRow(4, "No active diet plans.")}</tbody></table></div></div>`;
}

/* =====================================================================
   11d. QR DOCUMENT VERIFICATION
   Every patient ID card, prescription and medical certificate carries a
   QR code. The QR holds a short text "payload":
       SHIFACARE|RX|RX-0004|SC-P-1001|2026-12-01|K3F9QZ2M
       (clinic | type | document no. | patient | date | verification code)
   The verification code is a HASH of the other fields plus a secret
   clinic key. If anyone edits the document number, patient or date, the
   code no longer matches, so a forged or altered paper is detected.
   (A real hospital would sign documents on the server with a private
   key; this demo uses a keyed hash so it also works offline.)
   ===================================================================== */
const QR_SECRET = "SHIFACARE-CLINIC-QR-KEY-2026";   // demo key: on a real server this stays secret
const DOC_TYPES = {
  RX:   { table: "prescriptions", label: "Prescription",       date: (r) => r.date,         patient: (r) => r.patientId },
  CERT: { table: "certificates",  label: "Medical certificate", date: (r) => r.issuedOn,     patient: (r) => r.patientId },
  ID:   { table: "patients",      label: "Patient ID card",     date: (r) => r.registeredOn, patient: (r) => r.id }
};

/** cyrb53: a small, fast 53-bit hash function → short uppercase code. */
function hash53(text) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36).toUpperCase().padStart(8, "0").slice(-8);
}
function docSignature(type, id, patientId, date) { return hash53(`${QR_SECRET}|${type}|${id}|${patientId}|${date}`); }
/** The text stored inside the QR code for one document. */
function qrPayload(type, record) {
  const t = DOC_TYPES[type], pid = t.patient(record), date = t.date(record);
  return `SHIFACARE|${type}|${record.id}|${pid}|${date}|${docSignature(type, record.id, pid, date)}`;
}
/** Placeholder that renderQRCodes() turns into a real QR image. */
function qrBlock(type, record, size = 92) {
  const payload = qrPayload(type, record);
  return `<div class="qr-box"><div class="qr" data-qr="${esc(payload)}" data-size="${size}"></div>
    <span class="qr-caption">Scan to verify<br><strong class="num">${record.id} · ${payload.split("|")[5]}</strong></span></div>`;
}
/** Draws every pending QR inside `root` with the qrcodejs library (loaded from the CDN). */
function renderQRCodes(root = document) {
  root.querySelectorAll(".qr[data-qr]:not(.qr-done)").forEach((el) => {
    el.classList.add("qr-done");
    const size = +el.dataset.size || 92;
    if (window.QRCode) {
      // Dark modules on white, whatever the theme: scanners need strong contrast
      new QRCode(el, { text: el.dataset.qr, width: size, height: size, colorDark: "#0f172a", colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.M });
      el.title = "QR code: " + el.dataset.qr;
    } else {
      el.innerHTML = `<span class="qr-offline"><i class="ph ph-qr-code"></i>QR needs internet<br>(use the code below)</span>`;
    }
  });
}

/** Opens the verification window. `prefill` = QR text (e.g. from the Verify button on a document). */
function openVerifyModal(prefill = "") {
  const canScan = "BarcodeDetector" in window;
  openModal(`<h2><i class="ph ph-seal-check"></i> Verify a ShifaCare document</h2>
    <p class="muted">Scan the QR code on a prescription, medical certificate or patient ID card, or type the document number and the verification code printed under the QR.</p>
    <label class="mt">QR text, or document number + code<textarea id="vfInput" rows="2" placeholder="e.g. CERT-0001 K3F9QZ2M">${esc(prefill)}</textarea></label>
    ${canScan ? `<label>Or upload a photo of the QR code<input type="file" accept="image/*" onchange="scanQRImage(this)"></label>` : ""}
    <div class="row"><button class="btn btn-primary" onclick="verifyDocument($('vfInput').value)"><i class="ph ph-shield-check"></i>Verify</button>
      <button class="btn btn-light" onclick="closeModal()">Close</button></div>
    <div id="vfResult" class="mt"></div>`, 560);
  if (prefill) verifyDocument(prefill);
}
/** Reads a QR code from a photo (only in browsers that support BarcodeDetector, e.g. Chrome on Android/Mac). */
async function scanQRImage(input) {
  try {
    const bitmap = await createImageBitmap(input.files[0]);
    const codes = await new BarcodeDetector({ formats: ["qr_code"] }).detect(bitmap);
    if (!codes.length) return toast("No QR code found in that image.", "error");
    $("vfInput").value = codes[0].rawValue;
    verifyDocument(codes[0].rawValue);
  } catch (e) { toast("Could not read the image.", "error"); }
}
/** Shows a name as "Ali R." so a third party (e.g. an employer) does not see full patient details. */
function shortName(name) { const [first, ...rest] = name.split(" "); return rest.length ? `${first} ${rest.at(-1)[0]}.` : first; }

/** Checks a QR payload (or "DOC-ID CODE") against the clinic's records. */
function verifyDocument(text) {
  text = (text || "").trim();
  if (!text) return toast("Enter or scan the QR text first.", "error");
  let type, id, pid = null, date = null, code;
  if (text.startsWith("SHIFACARE|")) {
    [, type, id, pid, date, code] = text.split("|");
  } else {                                           // typed by hand: "RX-0004 K3F9QZ2M"
    [id, code] = text.toUpperCase().split(/[\s,·]+/);
    type = id?.startsWith("RX-") ? "RX" : id?.startsWith("CERT-") ? "CERT" : id?.startsWith("SC-P-") ? "ID" : null;
  }
  const t = DOC_TYPES[type], record = t && findById(t.table, id);
  const show = (ok, title, body) => {
    $("vfResult").innerHTML = `<div class="verify-result ${ok ? "ok" : "bad"}"><i class="ph-fill ph-${ok ? "seal-check" : "seal-warning"}"></i>
      <div><strong>${title}</strong>${body}</div></div>`;
  };
  if (!record) {
    logRule("Security", "Unknown document rejected", `Verification attempt for "${id || text.slice(0, 30)}" — no such document`, "blocked");
    logAudit("DOCUMENT_VERIFY", `FAILED: ${id || "unreadable"} not found`, "warn");
    return show(false, "Not a ShifaCare document", `<p>No ${t ? t.label.toLowerCase() : "document"} with number ${esc(id || "?")} exists in our records. Treat this paper as invalid.</p>`);
  }
  const realPid = t.patient(record), realDate = t.date(record);
  const expected = docSignature(type, id, realPid, realDate);
  const fieldsMatch = (pid === null || pid === realPid) && (date === null || date === realDate);
  if (code !== expected || !fieldsMatch) {
    logRule("Security", "Forged or altered document detected", `${t.label} ${id}: verification code or details do not match the record`, "blocked");
    logAudit("DOCUMENT_VERIFY", `FAILED: ${id} code mismatch (possible forgery)`, "danger");
    return show(false, "Verification FAILED", `<p>The code does not match ${esc(id)} in our records. The document may have been forged or altered. Contact ShifaCare on 042-3555-0100.</p>`);
  }
  const p = getPatient(realPid);
  const rows = [["Document", `${t.label} ${record.id}`], ["Date issued", fmtDate(realDate)], ["Patient", `${shortName(p.name)} (${p.id})`]];
  if (type === "RX") rows.push(["Prescribed by", doctorName(record.doctorId)], ["Medicines", String(record.items.length)]);
  if (type === "CERT") rows.push(["Issued by", doctorName(record.doctorId)],
    ["Certifies", record.type === "Sick Leave" ? `Sick leave, ${record.days} day(s): ${fmtDate(record.from)} to ${fmtDate(record.to)}` : `${record.verdict} (${record.purpose})`]);
  if (type === "ID") rows.push(["Blood group", p.bloodGroup], ["Registered", fmtDate(p.registeredOn)]);
  logAudit("DOCUMENT_VERIFY", `${record.id} verified as authentic`);
  show(true, "Authentic ShifaCare document", `<dl class="verify-dl">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
    <p class="tiny muted">Only the details needed to confirm the document are shown (data minimisation).</p>`);
}

/** Wallet-size patient ID card with photo initials, key medical facts and a QR code. */
function idCardHTML(p) {
  return `<div class="id-card">
    <div class="id-card-head"><span class="brand-logo"><i class="ph-fill ph-first-aid"></i></span><span>ShifaCare<small>Community Clinic · Patient ID</small></span></div>
    <div class="id-card-body">
      ${patientAvatar(p, "lg")}
      <div class="id-card-info">
        <strong class="id-card-name">${esc(p.name)}</strong>
        <span class="num">${p.id}</span>
        <dl><dt>CNIC</dt><dd>${maskCNIC(p.cnic)}</dd><dt>Age / Sex</dt><dd>${p.age} · ${esc(p.gender)}</dd>
          <dt>Blood</dt><dd><strong>${esc(p.bloodGroup)}</strong></dd><dt>Allergies</dt><dd class="${p.allergies !== "None" ? "text-danger" : ""}">${esc(p.allergies)}</dd></dl>
      </div>
      ${qrBlock("ID", p, 84)}
    </div>
    <div class="id-card-foot">In an emergency call 042-3555-0100 · Issued ${fmtDate(p.registeredOn)}</div>
  </div>`;
}
function openIdCard(patientId) {
  const p = getPatient(patientId);
  if (!p) return;
  // Privacy: patients see only their own card; staff need a patient-facing permission
  const allowed = session.role === "patient" ? p.id === session.linkedId : can("register_patient") || can("view_ehr");
  if (!allowed) return guard("other_patient_record", "another patient's ID card");
  logAudit("VIEW_ID_CARD", `${p.id} ID card opened`);
  showDocument(`<div class="doc-paper id-card-sheet">${idCardHTML(p)}<p class="tiny muted mt">Cut along the border. The QR code lets clinic staff and hospitals confirm this card is genuine.</p></div>`,
    `${p.id}_ID_card.txt`, [`SHIFACARE PATIENT ID CARD`, `${p.name} (${p.id})`, `CNIC ${maskCNIC(p.cnic)} · ${p.age} yrs · ${p.gender}`,
      `Blood group ${p.bloodGroup} · Allergies ${p.allergies}`, ``, `Verification: ${qrPayload("ID", p)}`].join("\n"), qrPayload("ID", p));
}

/* =====================================================================
   11e. EMERGENCY TRIAGE & AMBULANCE TRACKER
   Triage = sorting emergency patients by how urgently they need care:
     RED    — immediate (life-threatening)      → seen at once
     YELLOW — urgent but stable                  → seen within 30 min
     GREEN  — minor                              → seen within 120 min
   The clinic's ambulances move through: Available → Dispatched → Returning → Available
   ===================================================================== */
const TRIAGE = {
  Red:    { label: "Red — Immediate",   target: 0,   hint: "Chest pain, severe bleeding, unconscious, breathing difficulty, SpO2 under 90%" },
  Yellow: { label: "Yellow — Urgent",   target: 30,  hint: "High fever, fracture, moderate pain, abnormal vitals but stable" },
  Green:  { label: "Green — Non-urgent", target: 120, hint: "Small cuts, sprains, mild symptoms" }
};
const TRIAGE_ORDER = ["Red", "Yellow", "Green"];
const ACTIVE_CASE = ["Waiting", "In Treatment"];
const localTime = (iso) => fmtTime(new Date(iso).toTimeString().slice(0, 5));
const minutesSince = (iso) => Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
function triageBadge(level) { return `<span class="triage triage-${level.toLowerCase()}">${level}</span>`; }

/** Suggests a triage level from the vital signs (the nurse can still choose). */
function suggestTriage(v) {
  if (!v) return null;
  if ((v.spo2 && v.spo2 < 90) || (v.bpSys && (v.bpSys >= 180 || v.bpSys < 90)) || (v.pulse && (v.pulse > 130 || v.pulse < 45))) return "Red";
  return vitalsFlags(v).length || (v.pulse && v.pulse > 110) ? "Yellow" : "Green";
}

function helplineHTML() { return `<p class="helpline"><i class="ph ph-phone"></i><span>24/7 Clinic Emergency: <a class="num" href="tel:${CLINIC_EMERGENCY}">${CLINIC_EMERGENCY}</a></span></p>`; }
function renderEmergency() {
  const active = db.emergencies.filter((e) => ACTIVE_CASE.includes(e.status))
    .sort((a, b) => TRIAGE_ORDER.indexOf(a.triage) - TRIAGE_ORDER.indexOf(b.triage) || a.arrivedAt.localeCompare(b.arrivedAt));
  const closed = db.emergencies.filter((e) => !ACTIVE_CASE.includes(e.status)).sort((a, b) => b.arrivedAt.localeCompare(a.arrivedAt)).slice(0, 6);
  const n = (lvl) => active.filter((e) => e.triage === lvl).length;
  const overdue = active.filter((e) => e.status === "Waiting" && minutesSince(e.arrivedAt) > TRIAGE[e.triage].target).length;
  return `${helplineHTML()}<div class="stats">
      ${statTile("siren", "Red — immediate", n("Red"), "danger")}
      ${statTile("warning", "Yellow — urgent", n("Yellow"), "warning")}
      ${statTile("bandaids", "Green — non-urgent", n("Green"), "success")}
      ${statTile("timer", "Waiting over target", overdue, overdue ? "danger" : "navy")}
      ${statTile("ambulance", "Ambulances available", `${db.ambulances.filter((a) => a.status === "Available").length} / ${db.ambulances.length}`, "teal")}
    </div>
    <div class="card">${sectionHead(`<i class="ph ph-siren"></i>Emergency triage board`,
      `<button class="btn btn-primary btn-sm" onclick="openEmergencyForm()"><i class="ph ph-plus"></i>Log emergency case</button>`)}
      <div class="triage-key">${TRIAGE_ORDER.map((l) => `<span>${triageBadge(l)} ${TRIAGE[l].target ? `seen within ${TRIAGE[l].target} min` : "seen immediately"}</span>`).join("")}</div>
      <div class="list">${active.map(emergencyItemHTML).join("") || emptyState("first-aid", "No active emergency cases.")}</div></div>
    <div class="card">${sectionHead(`<i class="ph ph-ambulance"></i>Ambulance fleet`, `<button class="btn btn-secondary btn-sm" onclick="openDispatchForm()"><i class="ph ph-paper-plane-tilt"></i>Dispatch ambulance</button>`)}
      <div class="amb-grid">${db.ambulances.map(ambulanceCardHTML).join("")}</div>
      <h4 class="mt">Dispatch log</h4>
      <div class="table-wrap"><table><thead><tr><th>Call</th><th>Time</th><th>Ambulance</th><th>Pickup</th><th>Reason</th><th>Triage</th><th>Status</th></tr></thead>
        <tbody>${db.dispatches.slice().reverse().slice(0, 8).map((d) => `<tr><td class="num">${d.id}</td><td>${localTime(d.time)}</td><td>${d.ambulanceId}</td>
          <td>${esc(d.address)}<div class="tiny muted">${esc(d.caller)} · ${esc(d.phone)}</div></td><td class="tiny">${esc(d.reason)}</td>
          <td>${triageBadge(d.triage)}</td><td>${statusBadge(d.status)}</td></tr>`).join("") || emptyRow(7, "No dispatches yet.")}</tbody></table></div></div>
    <div class="card"><h3><i class="ph ph-clock-counter-clockwise"></i>Recently closed cases</h3><div class="table-wrap"><table>
      <thead><tr><th>Case</th><th>Arrived</th><th>Patient</th><th>Complaint</th><th>Triage</th><th>Outcome</th><th>Doctor</th></tr></thead>
      <tbody>${closed.map((e) => `<tr><td class="num">${e.id}</td><td>${fmtDateTime(e.arrivedAt)}</td><td>${esc(e.name)}</td><td class="tiny">${esc(e.complaint)}</td>
        <td>${triageBadge(e.triage)}</td><td>${statusBadge(e.status)}</td><td class="tiny">${esc(doctorName(e.doctorId))}</td></tr>`).join("") || emptyRow(7, "No closed cases.")}</tbody></table></div></div>`;
}
function emergencyItemHTML(e) {
  const wait = minutesSince(e.arrivedAt), target = TRIAGE[e.triage].target;
  const late = e.status === "Waiting" && wait > target;
  const v = e.vitals || {};
  const vit = [v.bpSys && `BP ${v.bpSys}/${v.bpDia}`, v.pulse && `Pulse ${v.pulse}`, v.spo2 && `SpO2 ${v.spo2}%`, v.temp && `Temp ${v.temp} °F`].filter(Boolean).join(" · ");
  const actions = e.status === "Waiting"
    ? `<button class="btn btn-primary btn-sm" onclick="startEmergency('${e.id}')"><i class="ph ph-stethoscope"></i>Start treatment</button>`
    : `<button class="btn btn-light btn-sm" onclick="closeEmergency('${e.id}','Discharged')">Discharge</button>
       <button class="btn btn-light btn-sm" onclick="closeEmergency('${e.id}','Admitted')">Admit</button>
       <button class="btn btn-light btn-sm" onclick="closeEmergency('${e.id}','Referred')">Refer out</button>`;
  return `<div class="list-item er-item er-${e.triage.toLowerCase()}">
    <div class="row">${triageBadge(e.triage)}
      <div><div class="title">${esc(e.name)} <span class="tiny muted">${e.age ? e.age + " yrs · " : ""}${esc(e.gender || "")}${e.patientId ? " · " + e.patientId : " · unregistered"}</span></div>
        <span class="tiny">${esc(e.complaint)}</span>
        <div class="tiny muted">${e.id} · ${e.arrival === "Ambulance" ? `<i class="ph ph-ambulance"></i> by ambulance` : "walk-in"} · arrived ${localTime(e.arrivedAt)}${vit ? " · " + vit : ""}${e.doctorId ? " · " + esc(doctorName(e.doctorId)) : ""}</div></div></div>
    <div class="row">
      <span class="wait ${late ? "late" : ""}"><i class="ph ph-timer"></i>${wait} min${late ? " · over target" : ""}</span>
      ${statusBadge(e.status)}
      <select class="retriage" aria-label="Change triage level" onchange="retriage('${e.id}', this.value)">${TRIAGE_ORDER.map((l) => `<option ${l === e.triage ? "selected" : ""}>${l}</option>`).join("")}</select>
      ${actions}</div></div>`;
}
function openEmergencyForm(prefill = {}) {
  if (!guard("emergency_triage", "log emergency case")) return;
  openModal(`<h2>Log emergency case</h2>${helplineHTML()}
    <form onsubmit="saveEmergency(event)">
      <div class="form-grid">
        <label class="full">Registered patient (optional)<select id="emPatient" onchange="emPatientChosen(this.value)"><option value="">Unregistered / unknown patient</option>
          ${db.patients.map((p) => `<option value="${p.id}">${p.id} — ${esc(p.name)}</option>`).join("")}</select></label>
        <label>Name<input id="emName" required maxlength="60" placeholder="e.g. Unknown male" value="${esc(prefill.name || "")}"></label>
        <label>Approx. age<input id="emAge" type="number" min="0" max="120"></label>
        <label>Gender<select id="emGender"><option>Male</option><option>Female</option><option>Other</option></select></label>
        <label>Arrival<select id="emArrival"><option ${prefill.arrival !== "Ambulance" ? "selected" : ""}>Walk-in</option><option ${prefill.arrival === "Ambulance" ? "selected" : ""}>Ambulance</option></select></label>
        <label class="full">Chief complaint<input id="emComplaint" required maxlength="120" placeholder="e.g. Road accident, head injury" value="${esc(prefill.complaint || "")}"></label>
      </div>
      <div class="form-section"><i class="ph ph-heartbeat"></i>Vital signs <span class="tiny muted">(a triage level is suggested from them)</span></div>
      ${vitalsInputsHTML("em")}
      <div class="form-section"><i class="ph ph-siren"></i>Triage priority <span class="tiny muted" id="emSuggest"></span></div>
      <div class="triage-pick">${TRIAGE_ORDER.map((l) => `<label class="triage-option t-${l.toLowerCase()}"><input type="radio" name="emTriage" value="${l}" ${l === (prefill.triage || "Yellow") ? "checked" : ""}>
        <span><strong>${TRIAGE[l].label}</strong><small>${TRIAGE[l].hint}</small></span></label>`).join("")}</div>
      <label class="mt">Assign doctor<select id="emDoctor"><option value="">Next available doctor</option>
        ${db.doctors.filter((d) => d.status !== "On Leave").map((d) => `<option value="${d.id}" ${session.linkedId === d.id ? "selected" : ""}>${esc(d.name)} — ${esc(d.specialty)}</option>`).join("")}</select></label>
      <button class="btn btn-primary btn-block"><i class="ph ph-check"></i>Add to triage board</button>
    </form>`, 680);
  document.querySelectorAll("#modalContent .vitals-grid input").forEach((i) => i.addEventListener("input", () => {
    const s = suggestTriage(readVitals("em"));
    $("emSuggest").textContent = s ? `Suggested from vitals: ${s}` : "";
  }));
}
function emPatientChosen(pid) {
  const p = getPatient(pid);
  if (!p) return;
  $("emName").value = p.name; $("emAge").value = p.age; $("emGender").value = p.gender;
}
function saveEmergency(event) {
  event.preventDefault();
  if (!guard("emergency_triage", "log emergency case")) return;
  const vitals = readVitals("em");
  let triage = document.querySelector("input[name=emTriage]:checked").value;
  const suggested = suggestTriage(vitals);
  // RULE: vital signs worse than the chosen level → priority is raised automatically
  if (suggested && TRIAGE_ORDER.indexOf(suggested) < TRIAGE_ORDER.indexOf(triage)) {
    logRule("Emergency", "Triage upgraded from vital signs", `${$("emName").value.trim()}: chosen ${triage}, vitals indicate ${suggested} (${vitalsFlags(vitals).join(", ") || "critical reading"})`, "applied");
    toast(`Vital signs indicate ${suggested}: triage raised from ${triage}.`, "warn");
    triage = suggested;
  }
  const e = insertRecord("emergencies", { id: nextId("emergencies", "ER-"), patientId: $("emPatient").value || null, name: $("emName").value.trim(),
    age: +$("emAge").value || null, gender: $("emGender").value, complaint: $("emComplaint").value.trim(), arrival: $("emArrival").value,
    triage, vitals, doctorId: $("emDoctor").value || null, arrivedAt: new Date().toISOString(), status: "Waiting", startedAt: null, closedAt: null });
  if (vitals && e.patientId) recordVitals(e.patientId, vitals, "Emergency");
  if (triage === "Red") logRule("Emergency", "Red triage — doctor alerted", `${e.id} ${e.name}: ${e.complaint}`, "flagged");
  logAudit("EMERGENCY_LOG", `${e.id} ${e.name} triaged ${triage}`);
  closeModal(); toast(`${e.id} added to the triage board (${triage}).`); refreshView();
}
function startEmergency(id) {
  if (!guard("emergency_triage")) return;
  const e = findById("emergencies", id);
  updateRecord("emergencies", id, { status: "In Treatment", startedAt: new Date().toISOString(), doctorId: session.role === "doctor" ? session.linkedId : e.doctorId });
  logAudit("EMERGENCY_STATUS", `${id} → In Treatment`);
  refreshView();
}
function closeEmergency(id, outcome) {
  if (!guard("emergency_triage")) return;
  updateRecord("emergencies", id, { status: outcome, closedAt: new Date().toISOString() });
  logAudit("EMERGENCY_STATUS", `${id} → ${outcome}`);
  toast(outcome === "Admitted" ? "Marked as admitted. Assign a bed in Ward & Bed Management." : `Case ${outcome.toLowerCase()}.`);
  refreshView();
}
function retriage(id, level) {
  if (!guard("emergency_triage")) return;
  const e = findById("emergencies", id);
  updateRecord("emergencies", id, { triage: level });
  logAudit("EMERGENCY_TRIAGE", `${id} re-triaged ${e.triage} → ${level}`);
  refreshView();
}

/* ----- Ambulances ----- */
const AMB_FLOW = ["Available", "Dispatched", "Returning"];
function ambulanceCardHTML(a) {
  const job = a.dispatchId && findById("dispatches", a.dispatchId);
  const i = AMB_FLOW.indexOf(a.status);
  const next = a.status === "Dispatched"
    ? `<button class="btn btn-light btn-sm" onclick="ambulanceReturning('${a.id}', true)">Returning with patient</button>
       <button class="btn btn-light btn-sm" onclick="ambulanceReturning('${a.id}', false)">Returning, no patient</button>`
    : a.status === "Returning" ? `<button class="btn btn-primary btn-sm" onclick="ambulanceArrived('${a.id}')"><i class="ph ph-flag-checkered"></i>Arrived at clinic</button>`
    : `<button class="btn btn-secondary btn-sm" onclick="openDispatchForm('${a.id}')"><i class="ph ph-paper-plane-tilt"></i>Dispatch</button>`;
  return `<div class="amb-card amb-${a.status.toLowerCase()}">
    <div class="row space-between"><div class="row"><span class="amb-icon"><i class="ph ph-ambulance"></i></span>
      <div><strong>${a.id}</strong> <span class="tiny muted num">${esc(a.reg)}</span><div class="tiny muted">${esc(a.crew)}</div></div></div>${statusBadge(a.status)}</div>
    <div class="amb-steps">${AMB_FLOW.map((s, n) => `<span class="${n === i ? "now" : n < i ? "done" : ""}">${s}</span>`).join("")}</div>
    <div class="tiny">${job ? `<strong>${job.id}</strong> · ${esc(job.address)} · ${esc(job.reason)}<br><span class="muted">${a.status === "Dispatched" ? "Out for" : "Returning since"} ${minutesSince(a.status === "Dispatched" ? job.time : job.returningAt)} min${a.status === "Returning" && job.withPatient ? " · patient on board" : ""}</span>`
      : `<span class="muted">At base · ${esc(a.base)}</span>`}</div>
    <div class="row">${can("dispatch_ambulance") ? next : ""}</div></div>`;
}
function openDispatchForm(ambulanceId = "") {
  if (!guard("dispatch_ambulance", "ambulance dispatch")) return;
  const free = db.ambulances.filter((a) => a.status === "Available");
  // RULE: no free ambulance → the call is passed to Rescue 1122
  if (!free.length) {
    logRule("Emergency", "No ambulance available — call forwarded to Rescue 1122", "All clinic ambulances are out on calls", "blocked");
    return toast("All ambulances are busy. Forward the call to Rescue 1122.", "error");
  }
  openModal(`<h2>Dispatch ambulance</h2>
    <form class="form-grid" onsubmit="saveDispatch(event)">
      <label class="full">Ambulance<select id="dsAmb">${free.map((a) => `<option value="${a.id}" ${a.id === ambulanceId ? "selected" : ""}>${a.id} · ${esc(a.reg)} · ${esc(a.crew)}</option>`).join("")}</select></label>
      <label>Caller name<input id="dsCaller" required maxlength="50"></label>
      <label>Caller phone<input id="dsPhone" required placeholder="0300-1234567" pattern="03\\d{2}-?\\d{7}"></label>
      <label class="full">Pickup address<input id="dsAddress" required maxlength="120" placeholder="House, street, area"></label>
      <label class="full">Reason<input id="dsReason" required maxlength="100" placeholder="e.g. Elderly man collapsed, breathing"></label>
      <label class="full">Expected priority<select id="dsTriage">${TRIAGE_ORDER.map((l) => `<option>${l}</option>`).join("")}</select></label>
      <div class="full"><button class="btn btn-primary btn-block"><i class="ph ph-paper-plane-tilt"></i>Dispatch now</button></div>
    </form>`, 560);
}
function saveDispatch(event) {
  event.preventDefault();
  if (!guard("dispatch_ambulance")) return;
  const a = findById("ambulances", $("dsAmb").value);
  if (a.status !== "Available") return toast(`${a.id} is not available.`, "error");
  const d = insertRecord("dispatches", { id: nextId("dispatches", "CALL-"), ambulanceId: a.id, time: new Date().toISOString(), caller: $("dsCaller").value.trim(),
    phone: $("dsPhone").value.trim(), address: $("dsAddress").value.trim(), reason: $("dsReason").value.trim(), triage: $("dsTriage").value,
    status: "Dispatched", returningAt: null, arrivedAt: null, withPatient: false });
  updateRecord("ambulances", a.id, { status: "Dispatched", dispatchId: d.id });
  logAudit("AMBULANCE_DISPATCH", `${a.id} → ${d.address} (${d.id})`);
  closeModal(); toast(`${a.id} dispatched to ${d.address}.`); refreshView();
}
function ambulanceReturning(ambId, withPatient) {
  if (!guard("dispatch_ambulance")) return;
  const a = findById("ambulances", ambId);
  updateRecord("dispatches", a.dispatchId, { status: "Returning", returningAt: new Date().toISOString(), withPatient });
  updateRecord("ambulances", ambId, { status: "Returning" });
  logAudit("AMBULANCE_STATUS", `${ambId} returning${withPatient ? " with patient" : ""}`);
  refreshView();
}
function ambulanceArrived(ambId) {
  if (!guard("dispatch_ambulance")) return;
  const a = findById("ambulances", ambId), d = findById("dispatches", a.dispatchId);
  updateRecord("dispatches", d.id, { status: d.withPatient ? "Patient delivered" : "Completed", arrivedAt: new Date().toISOString() });
  updateRecord("ambulances", ambId, { status: "Available", dispatchId: null });
  logAudit("AMBULANCE_STATUS", `${ambId} back at base`);
  refreshView();
  // A patient brought in by ambulance goes straight onto the triage board
  if (d.withPatient && can("emergency_triage")) openEmergencyForm({ name: `Patient from ${d.address}`, complaint: d.reason, arrival: "Ambulance", triage: d.triage });
}

/* =====================================================================
   11f. ICT INFRASTRUCTURE & SECURITY STATUS (Admin overview)
   ===================================================================== */
const ROLE_NAMES = { admin: "Admin", doctor: "Doctor", receptionist: "Receptionist", patient: "Patient" };
function securityPanelHTML() {
  const https = location.protocol === "https:";
  const hashed = db.users.filter((u) => u.passwordHash && !u.passwordHash.startsWith("weak-")).length;
  const cloud = typeof cloudStatus !== "undefined" && cloudStatus.connected;
  const bytes = new Blob([localStorage.getItem(DB_KEY) || ""]).size;
  const records = Object.values(db).filter(Array.isArray).reduce((s, t) => s + t.length, 0);
  const lastBackup = localStorage.getItem("shifacare_last_backup");
  const control = (icon, title, detail, state, label) => `<div class="sec-item"><span class="sec-icon ${state}"><i class="ph ph-${icon}"></i></span>
    <div><strong>${title}</strong><span>${detail}</span></div><span class="badge badge-${state}">${label}</span></div>`;
  const tier = (icon, title, detail, state) => `<div class="arch-node"><span class="dot ${state}"></span><i class="ph ph-${icon}"></i><strong>${title}</strong><span>${detail}</span></div>`;
  const allPerms = [...new Set(Object.values(PERMISSIONS).flat())];
  return `<div class="card">
    ${sectionHead(`<i class="ph ph-shield-checkered"></i>System Architecture &amp; Security`,
      `<button class="btn btn-primary btn-sm" onclick="downloadBackup()"><i class="ph ph-database"></i>Download Full System Backup (.json)</button>`)}
    <div class="arch">
      ${tier("browser", "Client", "Browser app: HTML, CSS, JavaScript", "ok")}
      <i class="ph ph-arrows-left-right arch-link"></i>
      ${tier("hard-drives", "Local database", `localStorage · ${(bytes / 1024).toFixed(0)} KB · ${records.toLocaleString("en-US")} records`, "ok")}
      <i class="ph ph-arrows-left-right arch-link"></i>
      ${tier("cloud", "Cloud database", cloud ? "Supabase PostgreSQL + RLS · connected" : "Supabase PostgreSQL + RLS · not connected", cloud ? "ok" : "off")}
      <i class="ph ph-arrows-left-right arch-link"></i>
      ${tier("globe", "Hosting", https ? "HTTPS · security headers active" : "Vercel CDN · HTTPS on deployment", https ? "ok" : "off")}
    </div>
    <div class="grid-2 mt">
      <div class="sec-list">
        <h4>Encryption &amp; access controls</h4>
        ${control("lock-key", "Password storage", `SHA-256 with a unique salt · ${hashed} of ${db.users.length} accounts hashed`, hashed === db.users.length ? "success" : "warning", hashed === db.users.length ? "Encrypted" : "Check")}
        ${control("lock-simple", "Data in transit", https ? "HTTPS / TLS encrypts all traffic" : "Local preview (file or HTTP). Vercel serves the live site over HTTPS only", https ? "success" : "warning", https ? "TLS active" : "Local preview")}
        ${control("database", "Data at rest", cloud ? "Supabase encrypts stored data (AES-256)" : "Browser storage on this computer is not encrypted. Use a password-protected device", cloud ? "success" : "warning", cloud ? "Encrypted" : "Device only")}
        ${control("identification-card", "Sensitive data masking", "CNIC numbers shown as 35202-*******-3", "success", "Active")}
        ${control("timer", "Session security", `Auto sign-out after ${SESSION_TIMEOUT_MIN} min · lockout after ${MAX_LOGIN_ATTEMPTS} failed logins`, "success", "Active")}
        ${control("qr-code", "Document verification", "QR codes on ID cards, prescriptions and certificates", "success", "Active")}
      </div>
      <div class="sec-list">
        <h4>Database sync</h4>
        ${control(cloud ? "cloud-check" : "cloud-slash", "Cloud sync", cloud ? `Connected · ${cloudStatus.synced} records synced${cloudStatus.lastSync ? " · last " + fmtDateTime(cloudStatus.lastSync) : ""}${cloudStatus.failed ? ` · ${cloudStatus.failed} failed` : ""}`
          : "Offline mode: data is saved in this browser only. Add the Supabase URL and key in supabase.js to sync", cloud ? "success" : "info", cloud ? "Cloud + Local" : "Local only")}
        ${control(navigator.onLine ? "wifi-high" : "wifi-slash", "Network", navigator.onLine ? "Internet connection available" : "No internet: the app keeps working offline", navigator.onLine ? "success" : "warning", navigator.onLine ? "Online" : "Offline")}
        ${control("floppy-disk", "Last backup", lastBackup ? fmtDateTime(lastBackup) : "No backup downloaded from this browser yet", lastBackup ? "success" : "warning", lastBackup ? "Saved" : "Not yet")}
        ${control("list-checks", "Audit trail", `${db.auditLogs.length} security events logged (append-only)`, "success", "Active")}
        <p class="tiny muted"><i class="ph ph-info"></i>The backup contains patient records and password hashes (never plain passwords). Store it on an encrypted drive.</p>
      </div>
    </div>
    <h4 class="mt">Role permissions (RBAC matrix)</h4>
    <div class="table-wrap rbac-wrap"><table class="rbac">
      <thead><tr><th>Permission</th>${Object.keys(PERMISSIONS).map((r) => `<th>${ROLE_NAMES[r]}</th>`).join("")}</tr></thead>
      <tbody>${allPerms.map((perm) => `<tr><td>${esc(PERMISSION_LABELS[perm] || perm)}</td>${Object.keys(PERMISSIONS).map((r) => PERMISSIONS[r].includes(perm)
        ? `<td><i class="ph-fill ph-check-circle yes" aria-label="allowed"></i></td>` : `<td><i class="ph ph-minus no" aria-label="not allowed"></i></td>`).join("")}</tr>`).join("")}</tbody>
    </table></div>
    <p class="tiny muted mt">Least privilege: each role gets only what its job needs. Every blocked attempt is written to the audit log.</p>
  </div>`;
}
/** Downloads the whole database as one JSON file, with a SHA-256 checksum to prove it was not changed later. */
async function downloadBackup() {
  if (!guard("system_backup", "full system backup")) return;
  const data = JSON.stringify(db);
  let checksum = "unavailable";
  if (window.crypto && crypto.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data));
    checksum = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  const counts = Object.fromEntries(Object.entries(db).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.length]));
  const backup = { system: "ShifaCare Community Clinic", format: 1, dbVersion: DB_VERSION, exportedAt: new Date().toISOString(),
    exportedBy: session.email, recordCounts: counts, sha256: checksum, data: db };
  downloadFile(`shifacare_backup_${todayStr()}.json`, JSON.stringify(backup, null, 2), "application/json");
  localStorage.setItem("shifacare_last_backup", backup.exportedAt);
  logAudit("SYSTEM_BACKUP", `Full backup downloaded (${Object.values(counts).reduce((s, n) => s + n, 0)} records, SHA-256 ${checksum.slice(0, 12)}…)`, "warn");
  toast("Backup downloaded. Keep it on an encrypted drive.");
  if (currentTab === "overview") refreshView();
}

/* =====================================================================
   12. PATIENT PORTAL
   DATA PRIVACY: every query below filters by session.linkedId, so a
   patient can only ever see their OWN appointments, records and bills.
   ===================================================================== */
function me() { return getPatient(session.linkedId); }

function renderPatientAppointments() {
  const p = me();
  const mine = db.appointments.filter((a) => a.patientId === p.id);
  const upcoming = mine.filter((a) => a.date >= todayStr() && ["Scheduled", "Waiting", "In Consultation"].includes(a.status)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const past = mine.filter((a) => !upcoming.includes(a)).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const toRate = past.filter((a) => a.status === "Completed" && !a.rated);
  return `
    <div class="card welcome-banner">
      <div class="row">${patientAvatar(p, "lg")}<div>
        <span class="eyebrow">Patient portal</span>
        <h3>Welcome back, ${esc(p.name)}</h3>
        <div class="id-strip"><span>Patient ID <strong class="num">${p.id}</strong></span><span>Blood group <strong>${esc(p.bloodGroup)}</strong></span>
          <span>Allergies <strong class="${p.allergies !== "None" ? "text-danger" : ""}">${esc(p.allergies)}</strong></span></div></div></div>
      <div class="row"><button class="btn btn-light" onclick="openIdCard('${p.id}')"><i class="ph ph-identification-card"></i>My ID card</button>
        <button class="btn btn-primary" onclick="navigate('findDoctors')"><i class="ph ph-calendar-plus"></i>Book an appointment</button></div>
    </div>
    ${toRate.length ? `<div class="card card-accent"><h3><i class="ph ph-star"></i>Rate your recent consultation</h3>
      ${toRate.map((a) => `<div class="list-item"><span>${esc(getDoctor(a.doctorId).name)} · ${fmtDate(a.date)}</span>
        <button class="btn btn-primary btn-sm" onclick="openRating('${a.id}')">Rate & Review</button></div>`).join("")}</div>` : ""}
    <div class="card"><div class="card-head"><h3><i class="ph ph-chart-line-up"></i>My blood pressure and heart rate</h3>
      <button class="btn btn-light btn-sm" onclick="navigate('myRecords',{section:'vitals'})">All readings</button></div>${trendChartHTML(p.id)}</div>
    <div class="grid-2">
      <div class="card"><h3><i class="ph ph-calendar-blank"></i>Upcoming appointments</h3><div class="list">${upcoming.map((a) => {
        const d = getDoctor(a.doctorId);
        return `<div class="list-item"><div class="row">${portrait(d, 40, false)}<div>
          <div class="title">${esc(d.name)}</div><span class="tiny muted">${esc(d.specialty)} · ${fmtDate(a.date)} at ${fmtTime(a.time)} · ${a.id}</span></div></div>
          <div class="row">${a.followUp ? `<span class="badge badge-teal" title="Returning within 7 days: 50% consultation fee">Follow-up</span>` : ""}${statusBadge(a.status)}${a.status === "Scheduled" ? `<button class="btn btn-light btn-sm" onclick="patientCancel('${a.id}')">Cancel</button>` : ""}</div></div>`;
      }).join("") || `<p class="empty">No upcoming appointments.</p>`}</div></div>
      <div class="card"><h3><i class="ph ph-clock"></i>Past appointments</h3><div class="list">${past.map((a) => `
        <div class="list-item"><div><div class="title">${esc(getDoctor(a.doctorId).name)}</div><span class="tiny muted">${fmtDate(a.date)} · ${esc(a.reason)}</span></div>
        <div class="row">${statusBadge(a.status)}${a.status === "Completed" && !a.rated ? `<button class="btn btn-light btn-sm" onclick="openRating('${a.id}')"><i class="ph ph-star"></i>Rate</button>` : a.rated ? `<span class="tiny muted"><i class="ph ph-check-circle"></i>Rated</span>` : ""}</div></div>`).join("") || `<p class="empty">No past visits.</p>`}</div></div>
    </div>`;
}
async function patientCancel(aptId) {
  const a = findById("appointments", aptId);
  if (a.patientId !== session.linkedId) return guard("other_patient_record", "another patient's appointment");
  if (!(await askConfirm("Cancel this appointment?", "Cancel appointment"))) return;
  updateRecord("appointments", aptId, { status: "Cancelled" });
  logAudit("APPOINTMENT_STATUS", `${aptId} cancelled by patient`);
  toast("Appointment cancelled.");
  navigate("myAppointments");
}

let patientFilter = "All";
function renderPatientDoctors() {
  const list = findDoctors(patientFilter, viewParams.q || "");
  return `<div class="card">
      <div class="card-head"><h3><i class="ph ph-magnifying-glass"></i>Find a doctor</h3>
        <input type="search" placeholder="Name, specialty, MRCP, UK, USA..." aria-label="Search doctors" style="margin:0;width:280px" value="${esc(viewParams.q || "")}" onchange="navigate('findDoctors',{q:this.value})"></div>
      <div class="tabs-line">${filterOptions().map((sp) =>
        `<button class="${sp === patientFilter ? "active" : ""} ${sp === INTL ? "tab-intl" : ""}" onclick="patientFilter='${esc(sp)}';navigate('findDoctors',viewParams)">${sp === INTL ? `<i class="ph ph-globe-simple"></i>` : ""}${esc(filterLabel(sp))}</button>`).join("")}</div>
      <div class="doctor-list">${list.map((d) => doctorRowHTML(d)).join("") || `<p class="empty">No doctor matches your search.</p>`}</div>
    </div>`;
}
/* ----- Appointment booking drawer -----
   Opens over the current page (website or patient portal). Visitors can pick
   a date and time first. They only sign in when they confirm. */
const BOOKING_DAYS = 14;       // date pills shown
const BOOKING_REASONS = ["New problem", "Follow-up visit", "Show test reports", "Medicine refill"];
let booking = null;            // the choices so far: { doctorId, date, time, reason }

function drawerHead(title) {
  return `<header class="drawer-head"><h2 id="drawerTitle">${title}</h2>
    <button class="modal-close" onclick="closeDrawer()" aria-label="Close"><i class="ph ph-x"></i></button></header>`;
}
function openBookingDrawer(doctorId, saved = {}) {
  const d = getDoctor(doctorId);
  booking = { doctorId, date: saved.date || nextFreeSlot(d)?.date || todayStr(), time: "", reason: saved.reason || "" };
  openDrawer(`${drawerHead("Book an appointment")}
    <div class="drawer-body">
      <div class="bk-doctor">${portrait(d, 64)}<div>
        <strong>${esc(d.name)}</strong><span class="dr-spec">${esc(d.specialty)}</span>
        <span class="tiny muted">${esc(d.timings.replace(" · ", ", "))} · PMDC ${esc(d.pmdc || "—")}</span></div></div>
      <input type="hidden" id="bkDoctor" value="${d.id}"><input type="hidden" id="bkDate" value="${booking.date}"><input type="hidden" id="bkTime">
      <h3>Date</h3><div class="date-pills" id="bkDates"></div>
      <h3>Time</h3><div id="bkSlots">${slotsHTML("bk", d.id, booking.date)}</div>
      <h3>Reason for visit</h3>
      <div class="reason-pills">${BOOKING_REASONS.map((r) => `<button type="button" class="chip" onclick="$('bkReason').value='${r}'">${r}</button>`).join("")}</div>
      <label class="sr-only" for="bkReason">Reason for visit</label>
      <input id="bkReason" maxlength="80" placeholder="e.g. Fever for 3 days" value="${esc(booking.reason)}">
    </div>
    <footer class="drawer-foot"><div id="bkSummary"></div>
      <button class="btn btn-primary btn-block btn-lg" id="bkConfirm" onclick="confirmPatientBooking()"></button></footer>`);
  renderDatePills();
  if (saved.time) document.querySelector(`#bkSlots .slot[data-time="${saved.time}"]:not(:disabled)`)?.click();
  updateBookingSummary();
}
function renderDatePills() {
  const doc = getDoctor(booking.doctorId);
  $("bkDates").innerHTML = Array.from({ length: BOOKING_DAYS }, (_, i) => todayStr(i)).map((date) => {
    const day = new Date(date + "T00:00:00"), off = !worksOn(doc, date), on = date === booking.date;
    return `<button type="button" class="date-pill ${off ? "off" : ""} ${on ? "active" : ""}" aria-pressed="${on}" data-date="${date}" onclick="pickBookingDate('${date}')">
      <small>${date === todayStr() ? "Today" : DAY_NAMES[day.getDay()]}</small><b class="num">${day.getDate()}</b><small>${off ? "Off" : day.toLocaleDateString("en-GB", { month: "short" })}</small></button>`;
  }).join("");
}
function pickBookingDate(date) {
  booking.date = date;
  $("bkDate").value = date;
  document.querySelectorAll("#bkDates .date-pill").forEach((b) => {
    const on = b.dataset.date === date;
    b.classList.toggle("active", on); b.setAttribute("aria-pressed", on);
  });
  refreshSlots("bk", true);            // clears the time and applies the off-duty rule
}
function bookingFee(doc, followUp) { return followUp ? doc.fee * (1 - RULES.FOLLOW_UP_DISCOUNT) : doc.fee; }
function updateBookingSummary() {
  const d = getDoctor(booking.doctorId), time = $("bkTime").value, patient = session && session.role === "patient";
  const followUp = patient && followUpSource(session.linkedId, d.id, booking.date);
  booking.time = time;
  $("bkSummary").innerHTML = `<span>${time ? `${fmtDate(booking.date)}, ${fmtTime(time)}` : "Choose a date and time"}</span>
    <span><strong class="num">${pkr(bookingFee(d, followUp))}</strong> <small class="muted">${followUp ? "follow-up fee, " : ""}pay at clinic</small></span>`;
  $("bkConfirm").disabled = !time;
  $("bkConfirm").textContent = patient ? "Confirm appointment" : "Sign in to confirm";
}
function confirmPatientBooking() {
  booking.reason = $("bkReason").value.trim();
  if (!session || session.role !== "patient") {          // visitor: keep the choices and continue after sign-in
    openLogin("patient", `Sign in as a patient to book with ${getDoctor(booking.doctorId).name}.`);
    pendingBooking = { ...booking };
    return;
  }
  if (!guard("book_appointment")) return;
  const apt = createAppointment(session.linkedId, booking.doctorId, booking.date, $("bkTime").value, booking.reason);
  if (!apt) { refreshSlots("bk"); return; }
  const d = getDoctor(apt.doctorId);
  if ($("appShell").classList.contains("hidden")) renderPublic(); else refreshView();      // update the page behind the drawer
  openDrawer(`${drawerHead("Appointment booked")}
    <div class="drawer-body bk-done"><i class="ph ph-calendar-check"></i>
      <h3>${fmtDate(apt.date)}, ${fmtTime(apt.time)}</h3><p>${esc(d.name)}, ${esc(d.specialty)}</p>
      <dl><dt>Booking number</dt><dd class="num">${apt.id}</dd><dt>Reason</dt><dd>${esc(apt.reason)}</dd>
        <dt>Fee at clinic</dt><dd class="num">${pkr(bookingFee(d, apt.followUp))}</dd></dl>
      <p class="tiny muted">A confirmation SMS has been sent (simulated). Please arrive 15 minutes early with your CNIC.</p></div>
    <footer class="drawer-foot"><button class="btn btn-primary btn-block btn-lg" onclick="closeDrawer();enterApp('myAppointments')">View my appointments</button></footer>`);
}

/* ----- Star rating & review ----- */
let ratingValue = 0;
function openRating(aptId) {
  const a = findById("appointments", aptId);
  if (a.patientId !== session.linkedId || a.status !== "Completed" || a.rated) return toast("This visit cannot be rated.", "error");
  ratingValue = 0;
  openModal(`<h2>Rate ${esc(getDoctor(a.doctorId).name)}</h2>
    <p class="muted">Consultation on ${fmtDate(a.date)}</p>
    <div class="star-input mt" id="starInput">${[1, 2, 3, 4, 5].map((n) => `<span onclick="setStars(${n})" onmouseover="previewStars(${n})" onmouseout="previewStars(ratingValue)"><i class="ph-fill ph-star"></i></span>`).join("")}</div>
    <label class="mt">Your review<textarea id="rvText" rows="3" maxlength="300" placeholder="How was your experience?"></textarea></label>
    <button class="btn btn-primary btn-block" onclick="submitReview('${a.id}')">Submit Review</button>`, 460);
}
function previewStars(n) { document.querySelectorAll("#starInput span").forEach((s, i) => s.classList.toggle("on", i < n)); }
function setStars(n) { ratingValue = n; previewStars(n); }
/** New average = (old average × old count + new stars) ÷ (old count + 1) */
function submitReview(aptId) {
  if (!guard("rate_doctor")) return;
  if (!ratingValue) return toast("Please select 1–5 stars.", "error");
  const a = findById("appointments", aptId), d = getDoctor(a.doctorId);
  const newRating = Math.round(((d.rating * d.reviews + ratingValue) / (d.reviews + 1)) * 10) / 10;
  updateRecord("doctors", d.id, { rating: newRating, reviews: d.reviews + 1 });
  insertRecord("reviews", { id: nextId("reviews", "REV-"), doctorId: d.id, patientId: a.patientId, appointmentId: a.id, stars: ratingValue,
    text: $("rvText").value.trim() || "No comment", date: todayStr() });
  updateRecord("appointments", aptId, { rated: true });
  logAudit("REVIEW_SUBMIT", `${ratingValue}-star review for ${d.id} (new avg ${newRating})`);
  closeModal();
  toast(`Thank you! ${d.name} is now rated ${newRating.toFixed(1)} / 5`);
  navigate("myAppointments");
}

function renderPatientRecords() {
  const p = me();
  return `<div class="row space-between"><p class="muted tiny"><i class="ph ph-lock-simple"></i>Only you and your treating doctors can see this record.</p>
      <button class="btn btn-primary btn-sm" onclick="downloadHistory()"><i class="ph ph-download-simple"></i>Download full medical history</button></div>
    ${renderChart(p.id, viewParams.section || "history", "patient")}`;
}
/** Plain-text export of the patient's complete record (all 11 modules). */
function downloadHistory() {
  const p = me();
  const by = (t, k) => db[t].filter((r) => r.patientId === p.id).sort((a, b) => String(a[k]).localeCompare(String(b[k])));
  const rxs = by("prescriptions", "date");
  const line = (t) => `\n=== ${t} ===`;
  const text = [`SHIFACARE COMMUNITY CLINIC — COMPLETE MEDICAL RECORD`, `Generated: ${new Date().toLocaleString()}`, ``,
    `Patient: ${p.name} (${p.id})`, `Age/Gender: ${p.age} / ${p.gender}   Blood group: ${p.bloodGroup}`, `Allergies: ${p.allergies}`,
    `Chronic conditions: ${p.chronicConditions || "-"}`, `Family history: ${p.familyHistory || "-"}`,
    line("VITAL SIGNS"), ...vitalsHistory(p.id).map((v) => `${fmtDateTime(v.time)}  BP ${v.bpSys ?? "-"}/${v.bpDia ?? "-"}  Pulse ${v.pulse ?? "-"}  Temp ${v.temp ?? "-"}  SpO2 ${v.spo2 ?? "-"}  Wt ${v.weight ?? "-"}  BMI ${v.bmi ?? "-"}`),
    line("LAB TESTS"), ...by("labOrders", "orderedOn").map((o) => `${fmtDate(o.orderedOn)}  ${LAB_PANELS[o.panel].name}  [${o.status}]` + (o.results ? "  " + LAB_PANELS[o.panel].params.map((pr) => `${pr.name} ${o.results[pr.key]} ${pr.unit} (${resultFlag(pr, o.results[pr.key])})`).join("; ") : "")),
    line("RADIOLOGY"), ...by("radiology", "orderedOn").map((r) => `${fmtDate(r.orderedOn)}  ${r.modality} ${r.part}  [${r.status}]  ${r.impression || ""}`),
    line("SURGERIES"), ...by("surgeries", "date").map((s) => `${fmtDate(s.date)}  ${s.procedure}  [${s.status}]  ${s.recoveryNotes || ""}`),
    line("VACCINATIONS"), ...by("vaccinations", "date").map((v) => `${fmtDate(v.date)}  ${v.vaccine} dose ${v.doseNo}  batch ${v.batch}  next due ${v.nextDue ? fmtDate(v.nextDue) : "-"}`),
    line("REFERRALS"), ...by("referrals", "date").map((r) => `${fmtDate(r.date)}  to ${referralTarget(r)}  [${r.urgency}, ${r.status}]  ${r.reason}`),
    line("CERTIFICATES"), ...by("certificates", "issuedOn").map((c) => `${fmtDate(c.issuedOn)}  ${c.type}  ${c.type === "Sick Leave" ? `${c.days} day(s) — ${c.diagnosis}` : `${c.verdict} — ${c.purpose}`}`),
    line("DIET PLANS"), ...by("dietPlans", "startDate").map((d) => `${fmtDate(d.startDate)}  ${DIET_TEMPLATES[d.template].name}  ${d.kcal} kcal/day  [${d.status}]`),
    line(`VISITS & PRESCRIPTIONS (${rxs.length})`), ...rxs.map((r) => "\n" + prescriptionText(r))].join("\n");
  downloadFile(`Medical_History_${p.id}.txt`, text);
  logAudit("DOWNLOAD_HISTORY", `${p.id} downloaded own medical history`);
}

function renderPatientBills() {
  const bills = db.bills.filter((b) => b.patientId === session.linkedId).sort((a, b) => b.date.localeCompare(a.date));
  const paid = bills.filter((b) => b.status === "Paid").reduce((s, b) => s + b.total, 0);
  const due = bills.filter((b) => b.status === "Unpaid").reduce((s, b) => s + b.total, 0);
  return `<div class="stats">${statTile("receipt", "Invoices", bills.length)}${statTile("check-circle", "Total paid", pkr(paid), "success")}${statTile("warning-circle", "Amount due", pkr(due), "danger")}</div>
    <div class="card"><h3><i class="ph ph-receipt"></i>My Billing Receipts</h3><div class="table-wrap"><table>
      <thead><tr><th>Invoice</th><th>Date</th><th>Items</th><th>Total</th><th>Status</th><th></th></tr></thead>
      <tbody>${bills.map((b) => `<tr><td>${b.id}</td><td>${fmtDate(b.date)}</td><td class="tiny">${b.items.map((i) => esc(i.desc)).join(", ")}</td>
        <td><strong>${pkr(b.total)}</strong></td><td>${statusBadge(b.status)}</td>
        <td><button class="btn btn-light btn-sm" onclick="openReceipt('${b.id}')">View receipt</button></td></tr>`).join("") || emptyRow(6, "No bills yet")}</tbody>
    </table></div></div>`;
}

/* =====================================================================
   13. START-UP
   ===================================================================== */
async function init() {
  $("year").textContent = new Date().getFullYear();
  initTheme();                                       // light / dark switch buttons
  initSupabase();                                   // from supabase.js (does nothing if not configured)
  loadDB();
  if (!db || db.version !== DB_VERSION) await seedDatabase();
  try { session = JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch { session = null; }
  renderPublic();
  initOpd();
  revealOnScroll();
  window.addEventListener("resize", placeInks);
  document.fonts.ready.then(placeInks);               // tab widths change when the Inter font arrives
  if (session) {
    checkSessionTimeout();
    if (session) enterApp();
  }
  // Activity tracking for the inactivity timeout
  ["click", "keydown"].forEach((ev) => document.addEventListener(ev, touchSession));
  setInterval(checkSessionTimeout, 30000);
  document.addEventListener("keydown", (e) => { 
    trapDrawerFocus(e);
    if (e.key !== "Escape") return;                       // Escape closes only the top layer
    if ($("loginModal").classList.contains("open")) closeLogin();
    else if ($("genericModal").classList.contains("open")) closeModal();
    else closeDrawer();
  });
  // LIVE rule log: when another browser tab (e.g. Reception) saves data, the Admin tab reloads it
  window.addEventListener("storage", (e) => {
    if (e.key === OPD_KEY) { loadOpd(); renderOpd(); }
    if (e.key !== DB_KEY) return;
    loadDB();
    if (session && session.role === "admin" && currentTab === "overview") refreshRuleLog();
  });
}
document.addEventListener("DOMContentLoaded", init);
