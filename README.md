# ShifaCare Community Clinic — ICT-Based Digital Management System

A responsive web app for a community clinic, built with plain HTML, CSS and JavaScript. It works offline using `localStorage` and can sync to a Supabase cloud database.

## Files
| File | Purpose |
|---|---|
| `index.html` | Page structure: public site, login modal, dashboard shell |
| `style.css` | Design: teal, white and slate-blue theme, responsive layout, print styles |
| `script.js` | Logic: data layer, sample data, security/RBAC, all 4 dashboards |
| `supabase.js` | Cloud config, SQL for the 22 tables, sync helpers |
| `vercel.json` | Security headers (CSP, HSTS, X-Frame-Options) for the live site |

## Run it
Double-click `index.html`. Nothing needs to be installed.

## Demo logins (one-click buttons in the login window)
| Role | Email | Password |
|---|---|---|
| Admin | admin@shifacare.pk | admin123 |
| Doctor | ayesha.siddiqui@shifacare.pk | doctor123 |
| Receptionist | reception@shifacare.pk | reception123 |
| Patient | ali.raza@example.com | patient123 |

While you're logged in, the icons at the top switch roles instantly. **Reset Demo Data** in the sidebar restores the sample data.

The homepage **Sign in** panel has four portal cards with a Sign in and a Demo button for each of the 4 roles.

**Light / dark theme:** the sun/moon button in the website header and in the dashboard top bar switches the theme. All colours are CSS variables (`:root` for light, `[data-theme="dark"]` for dark in `style.css`). The choice is saved in localStorage (`shifacare_theme`). On a first visit the app follows the operating system's setting. Printed receipts and prescriptions always print on white.

## Suggested presentation flow
1. **Public page:** search for a doctor by specialty, name or training (try "MRCP", "UK", "USA" or "foreign"), or click the **Foreign qualified / International experience** filter. Or click a symptom such as **Chest Pain**: the department, advice and matching doctors appear. Click **Book appointment**: a drawer slides in. Pick a date and time, then sign in to confirm. Your choice is kept.
2. **Doctor:** in Today's Queue, click **Call In** for Ali Raza. The EHR shows a penicillin allergy. Prescribe Augmentin: saving is blocked until you pick another medicine or tick the override box. Save a valid prescription. It is created and the medicine stock goes down.
3. **Receptionist:** under Billing, create an invoice for that visit. The consultation fee and medicines are added automatically. Then print the receipt and send a WhatsApp reminder.
4. **Patient:** rate the completed visit. The doctor's average rating updates. Then download your prescriptions and medical history.
5. **Admin:** open the inventory (low-stock and expiry badges) and the audit log (every action above is recorded). Click "Simulate unauthorized access", then export the daily report as CSV.

## Photos, booking drawer, live OPD and trend chart
- **Photos** load by URL from Unsplash (`DOCTOR_PHOTOS` in `script.js`, hero and department images in `index.html`). The people are stock models, not the named doctors. If a photo cannot load, the drawn portrait or a CSS gradient shows instead. `vercel.json` allows `images.unsplash.com` in the Content-Security-Policy.
- **Symptom finder** (`SYMPTOMS`): each symptom maps to one or more specialties. It is a directory, not a diagnosis.
- **Booking drawer**: date and time pills use the same rules as reception (off-duty days, double booking, follow-up discount). Only times inside the doctor's clinic hours are offered.
- **Live OPD display**: on the homepage and in every dashboard sidebar. Tokens are demo data kept in localStorage (`shifacare_opd`) and restart each day. They move by themselves while the board is visible. To show it live, open the homepage in one tab, sign in as Doctor in another, and click **Call In**: Room 02 moves to the next token.
- **Trend chart**: blood pressure or heart rate over recent visits, on the patient home page, the doctor's consultation screen and the chart's Vital signs tab. Hover or use the arrow keys to read a visit. Click an **Rx** mark to open that prescription.

## Motion and emergency number
- Blocks on the website glide in when scrolled into view (`revealOnScroll`, IntersectionObserver). Dashboard tabs fade in (`playMotion`) and the active-tab marker slides (`moveInk`). All of it is off when the device asks for reduced motion.
- The clinic helpline is **9112** (24/7): `CLINIC_EMERGENCY` in `script.js`, and written in `index.html`. It is a made-up number for this project. Rescue 1122 is Punjab's real public ambulance service and appears only in the "no free ambulance" rule.

## Smart hospital business rules
Every rule lives in section 8b of `script.js` (the `RULES` constants). Each time one fires, it is written to the **Smart Rules Triggered Log** on the Admin overview. If the Admin dashboard is open in a second browser tab, the log updates live while you work in the first.

| Area | Rule | How to show it |
|---|---|---|
| Appointments | Double-booking blocked | Reception, Appointments: choose Dr. Ayesha and today, then click a crossed-out (booked) slot |
| Appointments | Off-duty days blocked | Choose Dr. Tariq Mahmood (Tue–Sat) and a Monday, or any doctor on a Sunday |
| Appointments | Follow-up within 7 days = 50% consultation fee | Book a patient with the same doctor they saw in the last 7 days (e.g. Sadia Noor with Dr. Usman Gillani) |
| Billing | Consultation + lab + medicine + bed charges added automatically | Billing: Create Invoice for Zainab Bibi |
| Billing | 20% senior-citizen discount (age 60+) | Same invoice: Zainab is 62 |
| Billing | No discharge with unpaid bills | Ward & Bed Management: Discharge Kulsoom Akhtar. The bed bill is generated and discharge is blocked until it is paid |
| Beds | Occupied / unsanitized beds cannot be assigned | Admit patient, then pick bed ICU-01 (occupied) or G-05 (needs sanitization) |
| Beds | Daily bed charges (General Rs 2,500, Private Rs 8,000, ICU Rs 25,000) | Shown live on each occupied bed card |
| Beds | Discharged bed becomes Needs Sanitization | Discharge a patient, then click Mark sanitized |
| Clinical safety | Drug-allergy conflict blocked (override must be ticked) | Prescribe Augmentin to Ali Raza (penicillin allergy) |
| Clinical safety | BP > 140/90, Temp > 100.4 °F, SpO2 < 94% flagged Urgent | Reception: Check-in a patient and enter BP 150/95. They move to the top of the doctor's queue |
| Data quality | CNIC must be XXXXX-XXXXXXX-X; no duplicate CNIC | Register a patient with 12 digits, or with Ali Raza's CNIC 35202-4567891-3 |
| Pharmacy | Expired medicine and over-stock quantities blocked | Prescribe Flagyl 400mg (expired), or a quantity larger than the stock |
| Pharmacy | Fewer than 10 units = auto-added to the Admin reorder list | Prescribe 5 Concor 5mg (12 left). It appears under Medicine Inventory, Reorder List |
| Clinical safety | Abnormal lab result flagged | Lab & Imaging: enter results for Imran's fasting sugar (e.g. 140) |
| Clinical safety | Emergency referral flagged | Any chart, Referrals: send a referral with urgency Emergency |
| Surgery | Same theatre, date and time cannot be booked twice | Surgery & OT: schedule a case in Cath Lab at the same time as Imran's angiography |
| Surgery | No theatre entry until the pre-op checklist is complete | Surgery & OT: Maryam Shah's lipoma excision, click Move to In Theatre |
| Vaccination | Dose given before the minimum interval is blocked | Ali Raza's chart, Vaccinations: give Hepatitis B dose 3 today |
| Emergency | Triage raised automatically when vital signs are worse than the level chosen | Emergency Triage: Log emergency case, choose Green, enter SpO2 86 |
| Emergency | Red case alerts the doctor | Log a Red case. A banner appears on the doctor's Today's Queue |
| Emergency | No free ambulance = call forwarded to Rescue 1122 | Dispatch AMB-02, then click Dispatch ambulance again |
| Security | Forged, altered or unknown documents rejected | Verify document: change one character of a QR text, or enter CERT-0001 with a wrong code |

## Clinical modules (11 features)
Doctors open a patient from **Patient Chart (EHR)**. The chart has one tab per module. Patients see the same chart, read-only, under **My Health Record**, and can download or print every document. Reception and Admin follow the work under **Clinical Tracking** / **Clinical Services**.

| # | Module | Doctor (record / order / issue) | Patient portal (view / download) | Reception / Admin (schedule / track) |
|---|---|---|---|---|
| 1 | Appointments | Today's Queue, Call In | Book, cancel, rate | Appointments: book, filter by doctor and status, check-in |
| 2 | Patient history | Chart, History: chronic conditions, allergies, blood group, family history, timeline | History tab and timeline | Registration captures conditions, family history, height |
| 3 | Prescriptions | Consultation: dose, frequency, days; allergy check; stock goes down | Prescriptions tab, print | Billing adds medicines automatically |
| 4 | Vital signs | Chart, Vitals: BP trend chart, BMI, normal/high/low markers | Vitals tab | Triage at check-in |
| 5 | Lab tests | Order CBC, Lipid, HbA1c, LFT, sugar; enter results; reference ranges | Lab report with flags | Mark sample collected; bill the test |
| 6 | Radiology | Order X-Ray, Ultrasound, CT, MRI; write the report | Imaging report | Book the scan slot (SMS sent) |
| 7 | Surgery | Surgery & OT: schedule, pre-op checklist, theatre status, recovery notes | Surgery tab | OT schedule for today |
| 8 | Vaccinations | Record dose and batch; next due date calculated | Vaccination card | Due and overdue list, send reminder SMS |
| 9 | Referrals | Specialist or external hospital, urgency, printable slip | Referral slip | Book the specialist appointment, mark done |
| 10 | Certificates | Sick leave or fitness, signature and stamp | Print / download | Issued-certificates register |
| 11 | Diet plans | Diabetic, Cardiac, Weight, High-protein; calorie target | Printable plan | Active plans list |

Lab tests, imaging and vaccines that have not been billed appear in Billing automatically.

## ICT & security features
**QR verification.** Patient ID cards, prescriptions and medical certificates carry a real QR code (qrcodejs library). The QR holds the document number, patient, date and an 8-character verification code. The code is a keyed hash of those details, so changing any of them breaks it. Anyone can check a document under **Verify a Document** on the website (or **Verify document QR** in the dashboard sidebar), by scanning, pasting the QR text, or typing the number and code printed under the QR. Successful checks show only minimal details (e.g. "Ali R."). Failed checks are logged as security rules. ID cards: patient portal (**My ID card**), Register Patient (**ID card**), and the patient chart.

**Emergency Triage** (Doctor and Receptionist). Log urgent cases with Red / Yellow / Green priority. The board sorts by priority and shows waiting time against the target (Red immediately, Yellow 30 min, Green 120 min). Cases move Waiting → In Treatment → Discharged / Admitted / Referred. The ambulance fleet moves Available → Dispatched → Returning → Available, with a dispatch log. When an ambulance arrives with a patient, the triage form opens.

**System Architecture & Security** (bottom of the Admin overview). Shows the architecture (browser, local database, cloud database, hosting), encryption status (honest: browser storage is not encrypted, HTTPS applies on the deployed site), cloud/local sync status, the full RBAC permission matrix, and **Download Full System Backup (.json)** with a SHA-256 checksum. The backup contains password hashes (never plain passwords), so keep it on an encrypted drive.

The sample data was updated (database version 6), so the first load after this update resets the demo data automatically.

## Deploy (GitHub + Vercel + Supabase)
1. Supabase: create a project. Open the SQL Editor, paste `SUPABASE_SQL` from `supabase.js` and click Run.
2. In `supabase.js`, fill in `url` and `anonKey`, then set `enabled: true`.
3. Push this folder to a GitHub repository.
4. On Vercel, import the repository. Choose framework preset "Other"; no build step is needed.
