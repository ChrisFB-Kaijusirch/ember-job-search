// Job Search Hub — standalone local server.
//
// Runs the hub on your own machine with no Muse infrastructure:
//   bun install   (in this local/ folder, once)
//   bun run build (builds the web client into ./dist)
//   bun run start (serves the app + API on http://localhost:4173)
//
// Data lives in a SQLite database next to this file (job-search-hub.db),
// created on first run. Everything — applications, cover letters,
// interviews, documents, targets, settings — works locally.
//
// The one exception is the AI features — cover-letter generation and
// interview-prep drafting — which need a Muse AI connection. Without
// one, those actions return { ok: false, error } explaining that, and
// nothing else is affected.
// To enable it, set ANTHROPIC_API_KEY in the environment before
// starting the server; generation then calls the Anthropic API
// directly with your key.

import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { join } from "node:path";

const here = import.meta.dir;
const distDir = join(here, "dist");
const dbPath = join(here, "job-search-hub.db");
const PORT = Number(process.env.PORT ?? 4173);

const AI_UNAVAILABLE_MESSAGE =
  "Cover letter generation needs a Muse AI connection, and none is available right now. Connect Muse AI and try again — everything else in the hub works without it.";

const db = new Database(dbPath, { create: true });

db.exec(`
CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company TEXT NOT NULL,
  role TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  salary TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'saved',
  priority TEXT NOT NULL DEFAULT 'medium',
  applied_date TEXT,
  deadline TEXT,
  next_step TEXT NOT NULL DEFAULT '',
  next_step_date TEXT,
  contact_name TEXT NOT NULL DEFAULT '',
  contact_detail TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  job_description TEXT NOT NULL DEFAULT '',
  rejection_date TEXT,
  rejection_method TEXT NOT NULL DEFAULT '',
  rejection_feedback TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS cover_letters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER,
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS targets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company TEXT NOT NULL,
  website TEXT NOT NULL DEFAULT '',
  careers_url TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  industry TEXT NOT NULL DEFAULT '',
  why TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'watching',
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  due_date TEXT,
  done INTEGER NOT NULL DEFAULT 0,
  application_id INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS interviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER,
  label TEXT NOT NULL DEFAULT '',
  scheduled_at TEXT NOT NULL,
  format TEXT NOT NULL DEFAULT 'video',
  with_whom TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  prep_notes TEXT NOT NULL DEFAULT '',
  questions TEXT NOT NULL DEFAULT '',
  outcome TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'cv',
  version_label TEXT NOT NULL DEFAULT '',
  updated_date TEXT,
  link TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS profile (
  id INTEGER PRIMARY KEY,
  headline TEXT NOT NULL DEFAULT '',
  target_roles TEXT NOT NULL DEFAULT '',
  locations TEXT NOT NULL DEFAULT '',
  salary_notes TEXT NOT NULL DEFAULT '',
  strengths TEXT NOT NULL DEFAULT '',
  pitch TEXT NOT NULL DEFAULT '',
  full_name TEXT NOT NULL DEFAULT '',
  contact_email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  home_location TEXT NOT NULL DEFAULT '',
  education TEXT NOT NULL DEFAULT '',
  qualifications TEXT NOT NULL DEFAULT '',
  experience TEXT NOT NULL DEFAULT '',
  resume_text TEXT NOT NULL DEFAULT '',
  skills TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY,
  setup_completed INTEGER NOT NULL DEFAULT 0,
  salary_min INTEGER,
  preferred_locations TEXT NOT NULL DEFAULT '',
  job_types TEXT NOT NULL DEFAULT '',
  work_mode TEXT NOT NULL DEFAULT 'any',
  sweet_spot_keywords TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS job_boards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  url TEXT NOT NULL DEFAULT '',
  profile_url TEXT NOT NULL DEFAULT '',
  domain TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS interview_preps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL UNIQUE,
  role_requirements TEXT NOT NULL DEFAULT '',
  anchor_words TEXT NOT NULL DEFAULT '',
  questions_json TEXT NOT NULL DEFAULT '[]',
  practice_notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
`);

// Older local databases predate the interviews.debrief column — add it
// in place so existing data keeps working.
{
  const cols = db.query("PRAGMA table_info(interviews)").all() as {
    name: string;
  }[];
  if (!cols.some((c) => c.name === "debrief")) {
    db.exec("ALTER TABLE interviews ADD COLUMN debrief TEXT NOT NULL DEFAULT ''");
  }
}

/* ---------- small helpers ---------- */

type Row = Record<string, unknown>;
type Args = Record<string, unknown>;

const now = () => Date.now();
const str = (v: unknown, fallback = ""): string =>
  typeof v === "string" ? v : fallback;
const strOrNull = (v: unknown): string | null =>
  typeof v === "string" && v !== "" ? v : null;
const numOrNull = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
const reqId = (v: unknown): number => {
  if (typeof v !== "number" || !Number.isInteger(v) || v <= 0)
    throw new Error("A valid id is required.");
  return v;
};
const reqText = (v: unknown, label: string): string => {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) throw new Error(`${label} is required.`);
  return s;
};
const oneOf = (v: unknown, allowed: string[], fallback: string): string =>
  typeof v === "string" && allowed.includes(v) ? v : fallback;
const iso = (ms: unknown): string =>
  new Date(typeof ms === "number" ? ms : 0).toISOString();

function parsePrepQuestions(
  json: string,
): { question: string; answer: string }[] {
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (q): q is { question: string; answer: string } =>
          typeof q === "object" &&
          q !== null &&
          typeof (q as { question?: unknown }).question === "string" &&
          typeof (q as { answer?: unknown }).answer === "string",
      )
      .map((q) => ({ question: q.question, answer: q.answer }));
  } catch {
    return [];
  }
}

const APP_STATUSES = ["saved", "applied", "interviewing", "offer", "rejected", "withdrawn"];
const PRIORITIES = ["high", "medium", "low"];
const REJECTION_METHODS = ["", "seek_email", "direct_email", "phone", "portal", "letter", "in_person", "no_response", "other"];
const TARGET_STATUSES = ["watching", "researching", "contacted", "applied", "not_interested"];
const INTERVIEW_FORMATS = ["phone", "video", "in_person", "panel", "assessment", "other"];
const DOC_KINDS = ["cv", "cover_letter", "selection_criteria", "reference", "portfolio", "other"];
const WORK_MODES = ["any", "remote", "hybrid", "onsite"];

const all = (sql: string, ...params: unknown[]): Row[] =>
  db.query(sql).all(...(params as never[])) as Row[];
const get = (sql: string, ...params: unknown[]): Row | null =>
  (db.query(sql).get(...(params as never[])) as Row | null) ?? null;
const run = (sql: string, ...params: unknown[]) =>
  db.query(sql).run(...(params as never[]));

/* ---------- row -> response shapes (mirror server/src/actions.ts) ---------- */

const applicationShape = (r: Row) => ({
  id: r.id,
  company: r.company,
  role: r.role,
  location: r.location,
  url: r.url,
  salary: r.salary,
  status: r.status,
  priority: r.priority,
  applied_date: r.applied_date ?? null,
  deadline: r.deadline ?? null,
  next_step: r.next_step,
  next_step_date: r.next_step_date ?? null,
  contact_name: r.contact_name,
  contact_detail: r.contact_detail,
  notes: r.notes,
  job_description: r.job_description,
  rejection_date: r.rejection_date ?? null,
  rejection_method: r.rejection_method ?? "",
  rejection_feedback: r.rejection_feedback ?? "",
  updated_at: iso(r.updated_at),
});

const emptyProfile = {
  headline: "",
  target_roles: "",
  locations: "",
  salary_notes: "",
  strengths: "",
  pitch: "",
  full_name: "",
  contact_email: "",
  phone: "",
  home_location: "",
  education: "",
  qualifications: "",
  experience: "",
  resume_text: "",
  skills: "",
};

function getHub() {
  const p = get("SELECT * FROM profile LIMIT 1");
  const s = get("SELECT * FROM settings LIMIT 1");
  return {
    applications: all("SELECT * FROM applications ORDER BY updated_at DESC").map(applicationShape),
    coverLetters: all("SELECT * FROM cover_letters ORDER BY updated_at DESC").map((r) => ({
      id: r.id,
      application_id: r.application_id ?? null,
      title: r.title,
      content: r.content,
      updated_at: iso(r.updated_at),
    })),
    targets: all("SELECT * FROM targets ORDER BY company ASC").map((r) => ({
      id: r.id,
      company: r.company,
      website: r.website,
      careers_url: r.careers_url,
      location: r.location,
      industry: r.industry,
      why: r.why,
      status: r.status,
      notes: r.notes,
      updated_at: iso(r.updated_at),
    })),
    tasks: all("SELECT * FROM tasks ORDER BY done ASC, due_date ASC").map((r) => ({
      id: r.id,
      title: r.title,
      due_date: r.due_date ?? null,
      done: r.done === 1,
      application_id: r.application_id ?? null,
      notes: r.notes,
    })),
    interviews: all("SELECT * FROM interviews ORDER BY scheduled_at ASC").map((r) => ({
      id: r.id,
      application_id: r.application_id ?? null,
      label: r.label,
      scheduled_at: r.scheduled_at,
      format: r.format,
      with_whom: r.with_whom,
      location: r.location,
      prep_notes: r.prep_notes,
      questions: r.questions,
      outcome: r.outcome,
      debrief: r.debrief ?? "",
    })),
    interviewPreps: all("SELECT * FROM interview_preps ORDER BY application_id ASC").map((r) => ({
      id: r.id,
      application_id: r.application_id,
      role_requirements: r.role_requirements,
      anchor_words: r.anchor_words,
      questions: parsePrepQuestions(str(r.questions_json, "[]")),
      practice_notes: r.practice_notes,
      updated_at: iso(r.updated_at),
    })),
    documents: all("SELECT * FROM documents ORDER BY name ASC").map((r) => ({
      id: r.id,
      name: r.name,
      kind: r.kind,
      version_label: r.version_label,
      updated_date: r.updated_date ?? null,
      link: r.link,
      notes: r.notes,
    })),
    profile: p
      ? {
          headline: p.headline,
          target_roles: p.target_roles,
          locations: p.locations,
          salary_notes: p.salary_notes,
          strengths: p.strengths,
          pitch: p.pitch,
          full_name: p.full_name,
          contact_email: p.contact_email,
          phone: p.phone,
          home_location: p.home_location,
          education: p.education,
          qualifications: p.qualifications,
          experience: p.experience,
          resume_text: p.resume_text,
          skills: p.skills,
        }
      : emptyProfile,
    settings: s
      ? {
          setup_completed: s.setup_completed === 1,
          salary_min: s.salary_min ?? null,
          preferred_locations: s.preferred_locations,
          job_types: s.job_types,
          work_mode: s.work_mode,
          sweet_spot_keywords: s.sweet_spot_keywords,
        }
      : {
          setup_completed: false,
          salary_min: null,
          preferred_locations: "",
          job_types: "",
          work_mode: "any",
          sweet_spot_keywords: "",
        },
    jobBoards: all("SELECT * FROM job_boards ORDER BY name ASC").map((r) => ({
      id: r.id,
      name: r.name,
      url: r.url,
      profile_url: r.profile_url,
      domain: r.domain,
      notes: r.notes,
    })),
  };
}

function applicationValues(a: Args) {
  return {
    company: reqText(a.company, "Company"),
    role: reqText(a.role, "Role title"),
    location: str(a.location),
    url: str(a.url),
    salary: str(a.salary),
    status: oneOf(a.status, APP_STATUSES, "saved"),
    priority: oneOf(a.priority, PRIORITIES, "medium"),
    applied_date: strOrNull(a.appliedDate),
    deadline: strOrNull(a.deadline),
    next_step: str(a.nextStep),
    next_step_date: strOrNull(a.nextStepDate),
    contact_name: str(a.contactName),
    contact_detail: str(a.contactDetail),
    notes: str(a.notes),
    job_description: str(a.jobDescription),
    rejection_date: strOrNull(a.rejectionDate),
    rejection_method: oneOf(a.rejectionMethod, REJECTION_METHODS, ""),
    rejection_feedback: str(a.rejectionFeedback),
  };
}

async function generateCoverLetter(a: Args) {
  const id = reqId(a.applicationId);
  const app = get("SELECT * FROM applications WHERE id = ?", id);
  if (!app) throw new Error("Application not found.");
  const p = get("SELECT * FROM profile LIMIT 1");

  const suppliedDesc = str(a.jobDescription).trim();
  const jobDesc = suppliedDesc || str(app.job_description);
  if (suppliedDesc && suppliedDesc !== app.job_description) {
    run("UPDATE applications SET job_description = ?, updated_at = ? WHERE id = ?", suppliedDesc, now(), id);
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    // No Muse AI connection configured: fail gracefully, never crash.
    return { ok: false, error: AI_UNAVAILABLE_MESSAGE };
  }

  const profileBlock = p
    ? [
        p.full_name ? `Full name: ${p.full_name}` : "",
        p.headline ? `Headline: ${p.headline}` : "",
        p.contact_email ? `Email: ${p.contact_email}` : "",
        p.phone ? `Phone: ${p.phone}` : "",
        p.home_location ? `Location: ${p.home_location}` : "",
        p.education ? `Education:\n${p.education}` : "",
        p.qualifications ? `Qualifications & credentials:\n${p.qualifications}` : "",
        p.experience ? `Experience summary:\n${p.experience}` : "",
        p.resume_text ? `Resume text:\n${p.resume_text}` : "",
        p.skills ? `Skills:\n${p.skills}` : "",
        p.strengths ? `Strengths & proof points:\n${p.strengths}` : "",
        p.pitch ? `Personal pitch:\n${p.pitch}` : "",
        p.target_roles ? `Target roles: ${p.target_roles}` : "",
      ]
        .filter(Boolean)
        .join("\n\n")
    : "No profile details saved yet.";

  const today = new Date().toLocaleDateString("en-AU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const prompt = `Write a tailored cover letter for this job application. Use ONLY facts provided about the applicant — do not invent employers, dates, licences, qualifications or achievements that are not in the profile/resume. If a detail is missing, leave it out or use a neutral phrasing rather than guessing. Be honest about transferable experience where direct experience is not listed.

APPLICANT PROFILE:
${profileBlock}

JOB:
Role: ${app.role}
Company: ${app.company}
Location: ${app.location || "Not specified"}
${app.contact_name ? `Hiring contact: ${app.contact_name}` : ""}
${jobDesc ? `Job description / ad:\n${jobDesc}` : "No job description provided — tailor to the role title and company, and to the applicant's relevant experience."}
${app.notes ? `Applicant notes about this role:\n${app.notes}` : ""}
${str(a.extraNotes) ? `Extra points to include:\n${str(a.extraNotes)}` : ""}

Tone requested: ${oneOf(a.tone, ["professional", "warm", "concise"], "professional")}
Date to use on letter: ${today}

Requirements for the letter:
- Start with applicant name and contact details if provided, then date, then company/role line if sensible.
- Address to the hiring contact by name if provided, otherwise "Dear Hiring Manager,".
- 3-4 body paragraphs, roughly 300-420 words for the body: (1) why this role/company, (2) most relevant experience matched to the job's requirements, (3) education/qualifications that matter here — include specific qualifications only if they are in the profile, (4) what the applicant brings and a clear closing with availability for interview.
- Professional, confident, not boastful. No placeholders like [Your Name] — use the real name if provided, otherwise sign as the applicant.
- End with "Yours sincerely," (or "Kind regards,") followed by the applicant's name and qualifications line if provided.
- Return only the finished letter text, ready to copy or print. No commentary, no markdown headings.`;

  let content = "";
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-5",
        max_tokens: 1500,
        system:
          "You are an expert career writer. You write honest, specific, tailored cover letters grounded only in the applicant's real experience and qualifications.",
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) return { ok: false, error: AI_UNAVAILABLE_MESSAGE };
    const data = (await res.json()) as {
      content?: { type: string; text?: string }[];
    };
    content = (data.content ?? [])
      .filter((b) => b.type === "text")
      .map((b) => b.text ?? "")
      .join("")
      .trim();
  } catch {
    return { ok: false, error: AI_UNAVAILABLE_MESSAGE };
  }
  if (!content) {
    return { ok: false, error: "The letter came back empty — please try again." };
  }
  const title = `Cover letter — ${app.role} at ${app.company}`;
  const t = now();
  const info = run(
    "INSERT INTO cover_letters (application_id, title, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
    id,
    title,
    content,
    t,
    t,
  );
  return { ok: true, id: Number(info.lastInsertRowid), content, title };
}

async function generateInterviewPrep(a: Args) {
  const id = reqId(a.applicationId);
  const app = get("SELECT * FROM applications WHERE id = ?", id);
  if (!app) throw new Error("Application not found.");
  if (!str(app.job_description).trim()) {
    return {
      ok: false,
      error:
        "Add the job description for this role first — the prep draft is built from the actual ad, so it matches what this employer is asking for.",
    };
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    // No Muse AI connection configured: fail gracefully, never crash.
    return { ok: false, error: AI_UNAVAILABLE_MESSAGE };
  }

  const p = get("SELECT * FROM profile LIMIT 1");
  const profileBlock = p
    ? [
        p.headline ? `Headline: ${p.headline}` : "",
        p.experience ? `Experience summary:\n${p.experience}` : "",
        p.resume_text ? `Resume text:\n${p.resume_text}` : "",
        p.skills ? `Skills:\n${p.skills}` : "",
        p.strengths ? `Strengths & proof points:\n${p.strengths}` : "",
        p.education ? `Education:\n${p.education}` : "",
        p.qualifications ? `Qualifications & credentials:\n${p.qualifications}` : "",
      ]
        .filter(Boolean)
        .join("\n\n")
    : "No profile details saved yet.";

  const prompt = `Prepare interview preparation material for this job application. Base everything on the job description and the applicant profile provided — do not invent requirements the ad doesn't state.

JOB:
Role: ${app.role}
Company: ${app.company}
Location: ${app.location || "Not specified"}
Job description / ad:
${app.job_description}

APPLICANT PROFILE:
${profileBlock}

Respond with ONLY a JSON object (no markdown fences, no commentary) of this shape:
{"roleRequirements": "<one requirement per line, each starting with '- ', 5-10 lines, in the ad's own terms>", "questions": ["<6-8 likely interview questions for this role, phrased as the interviewer would ask them>"]}`;

  let roleRequirements = "";
  let newQuestions: string[] = [];
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-5",
        max_tokens: 1500,
        system:
          "You are an experienced interview coach. You prepare applicants using only the real job description and their real background — specific, practical and honest, never generic filler.",
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) return { ok: false, error: AI_UNAVAILABLE_MESSAGE };
    const data = (await res.json()) as {
      content?: { type: string; text?: string }[];
    };
    const text = (data.content ?? [])
      .filter((b) => b.type === "text")
      .map((b) => b.text ?? "")
      .join("")
      .trim();
    const parsed = JSON.parse(text) as {
      roleRequirements?: unknown;
      questions?: unknown;
    };
    roleRequirements =
      typeof parsed.roleRequirements === "string"
        ? parsed.roleRequirements.trim()
        : "";
    newQuestions = (Array.isArray(parsed.questions) ? parsed.questions : [])
      .filter((q): q is string => typeof q === "string")
      .map((q) => q.trim())
      .filter(Boolean)
      .slice(0, 12);
  } catch {
    return { ok: false, error: AI_UNAVAILABLE_MESSAGE };
  }
  if (!roleRequirements || newQuestions.length === 0) {
    return {
      ok: false,
      error: "The prep draft came back empty — please try again.",
    };
  }

  const existing = get(
    "SELECT * FROM interview_preps WHERE application_id = ?",
    id,
  );
  const oldAnswers = new Map(
    parsePrepQuestions(existing ? str(existing.questions_json, "[]") : "[]").map(
      (q) => [q.question.trim().toLowerCase(), q.answer] as const,
    ),
  );
  const merged = newQuestions.map((q) => ({
    question: q,
    answer: oldAnswers.get(q.trim().toLowerCase()) ?? "",
  }));

  let prepId: number;
  if (existing) {
    run(
      "UPDATE interview_preps SET role_requirements = ?, questions_json = ?, updated_at = ? WHERE id = ?",
      roleRequirements, JSON.stringify(merged), now(), existing.id,
    );
    prepId = Number(existing.id);
  } else {
    const t = now();
    const info = run(
      "INSERT INTO interview_preps (application_id, role_requirements, questions_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      id, roleRequirements, JSON.stringify(merged), t, t,
    );
    prepId = Number(info.lastInsertRowid);
  }
  return { ok: true, id: prepId, roleRequirements, questions: merged };
}

/* ---------- action dispatch (mirrors the Muse action contract) ---------- */

const handlers: Record<string, (a: Args) => unknown | Promise<unknown>> = {
  getHub: () => getHub(),

  addApplication: (a) => {
    const v = applicationValues(a);
    const t = now();
    const info = run(
      `INSERT INTO applications (company, role, location, url, salary, status, priority, applied_date, deadline, next_step, next_step_date, contact_name, contact_detail, notes, job_description, rejection_date, rejection_method, rejection_feedback, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      v.company, v.role, v.location, v.url, v.salary, v.status, v.priority,
      v.applied_date, v.deadline, v.next_step, v.next_step_date, v.contact_name,
      v.contact_detail, v.notes, v.job_description, v.rejection_date,
      v.rejection_method, v.rejection_feedback, t, t,
    );
    return { id: Number(info.lastInsertRowid) };
  },

  updateApplication: (a) => {
    const id = reqId(a.id);
    const v = applicationValues(a);
    run(
      `UPDATE applications SET company = ?, role = ?, location = ?, url = ?, salary = ?, status = ?, priority = ?, applied_date = ?, deadline = ?, next_step = ?, next_step_date = ?, contact_name = ?, contact_detail = ?, notes = ?, job_description = ?, rejection_date = ?, rejection_method = ?, rejection_feedback = ?, updated_at = ? WHERE id = ?`,
      v.company, v.role, v.location, v.url, v.salary, v.status, v.priority,
      v.applied_date, v.deadline, v.next_step, v.next_step_date, v.contact_name,
      v.contact_detail, v.notes, v.job_description, v.rejection_date,
      v.rejection_method, v.rejection_feedback, now(), id,
    );
    return { ok: true };
  },

  setApplicationStatus: (a) => {
    const id = reqId(a.id);
    const app = get("SELECT * FROM applications WHERE id = ?", id);
    if (!app) throw new Error("Application not found.");
    const status = oneOf(a.status, APP_STATUSES, str(app.status));
    let applied = app.applied_date as string | null;
    let rejected = app.rejection_date as string | null;
    if (status === "applied" && !applied) applied = strOrNull(a.appliedDate);
    if (status === "rejected" && !rejected) rejected = strOrNull(a.rejectionDate);
    run(
      "UPDATE applications SET status = ?, applied_date = ?, rejection_date = ?, updated_at = ? WHERE id = ?",
      status, applied, rejected, now(), id,
    );
    return { ok: true };
  },

  recordRejection: (a) => {
    const id = reqId(a.id);
    if (!get("SELECT id FROM applications WHERE id = ?", id))
      throw new Error("Application not found.");
    run(
      "UPDATE applications SET status = 'rejected', rejection_date = ?, rejection_method = ?, rejection_feedback = ?, updated_at = ? WHERE id = ?",
      strOrNull(a.rejectionDate),
      oneOf(a.rejectionMethod, REJECTION_METHODS, ""),
      str(a.rejectionFeedback),
      now(),
      id,
    );
    return { ok: true };
  },

  deleteApplication: (a) => {
    const id = reqId(a.id);
    run("DELETE FROM cover_letters WHERE application_id = ?", id);
    run("DELETE FROM interview_preps WHERE application_id = ?", id);
    run("DELETE FROM applications WHERE id = ?", id);
    return { ok: true };
  },

  saveCoverLetter: (a) => {
    const t = now();
    if (typeof a.id === "number") {
      run(
        "UPDATE cover_letters SET application_id = ?, title = ?, content = ?, updated_at = ? WHERE id = ?",
        numOrNull(a.applicationId), str(a.title), str(a.content), t, a.id,
      );
      return { id: a.id };
    }
    const info = run(
      "INSERT INTO cover_letters (application_id, title, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      numOrNull(a.applicationId), str(a.title), str(a.content), t, t,
    );
    return { id: Number(info.lastInsertRowid) };
  },

  deleteCoverLetter: (a) => {
    run("DELETE FROM cover_letters WHERE id = ?", reqId(a.id));
    return { ok: true };
  },

  generateCoverLetter: (a) => generateCoverLetter(a),

  addTarget: (a) => {
    const t = now();
    const info = run(
      `INSERT INTO targets (company, website, careers_url, location, industry, why, status, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      reqText(a.company, "Employer name"), str(a.website), str(a.careersUrl),
      str(a.location), str(a.industry), str(a.why),
      oneOf(a.status, TARGET_STATUSES, "watching"), str(a.notes), t, t,
    );
    return { id: Number(info.lastInsertRowid) };
  },

  updateTarget: (a) => {
    run(
      `UPDATE targets SET company = ?, website = ?, careers_url = ?, location = ?, industry = ?, why = ?, status = ?, notes = ?, updated_at = ? WHERE id = ?`,
      reqText(a.company, "Employer name"), str(a.website), str(a.careersUrl),
      str(a.location), str(a.industry), str(a.why),
      oneOf(a.status, TARGET_STATUSES, "watching"), str(a.notes), now(), reqId(a.id),
    );
    return { ok: true };
  },

  deleteTarget: (a) => {
    run("DELETE FROM targets WHERE id = ?", reqId(a.id));
    return { ok: true };
  },

  addTask: (a) => {
    const t = now();
    const info = run(
      "INSERT INTO tasks (title, due_date, application_id, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
      reqText(a.title, "Task"), strOrNull(a.dueDate), numOrNull(a.applicationId),
      str(a.notes), t, t,
    );
    return { id: Number(info.lastInsertRowid) };
  },

  updateTask: (a) => {
    run(
      "UPDATE tasks SET title = ?, due_date = ?, application_id = ?, notes = ?, updated_at = ? WHERE id = ?",
      reqText(a.title, "Task"), strOrNull(a.dueDate), numOrNull(a.applicationId),
      str(a.notes), now(), reqId(a.id),
    );
    return { ok: true };
  },

  setTaskDone: (a) => {
    run(
      "UPDATE tasks SET done = ?, updated_at = ? WHERE id = ?",
      a.done === true ? 1 : 0, now(), reqId(a.id),
    );
    return { ok: true };
  },

  deleteTask: (a) => {
    run("DELETE FROM tasks WHERE id = ?", reqId(a.id));
    return { ok: true };
  },

  addInterview: (a) => {
    const t = now();
    const info = run(
      `INSERT INTO interviews (application_id, label, scheduled_at, format, with_whom, location, prep_notes, questions, outcome, debrief, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      numOrNull(a.applicationId), str(a.label), reqText(a.scheduledAt, "Date and time"),
      oneOf(a.format, INTERVIEW_FORMATS, "video"), str(a.withWhom), str(a.location),
      str(a.prepNotes), str(a.questions), str(a.outcome), str(a.debrief), t, t,
    );
    return { id: Number(info.lastInsertRowid) };
  },

  updateInterview: (a) => {
    run(
      `UPDATE interviews SET application_id = ?, label = ?, scheduled_at = ?, format = ?, with_whom = ?, location = ?, prep_notes = ?, questions = ?, outcome = ?, debrief = ?, updated_at = ? WHERE id = ?`,
      numOrNull(a.applicationId), str(a.label), reqText(a.scheduledAt, "Date and time"),
      oneOf(a.format, INTERVIEW_FORMATS, "video"), str(a.withWhom), str(a.location),
      str(a.prepNotes), str(a.questions), str(a.outcome), str(a.debrief), now(), reqId(a.id),
    );
    return { ok: true };
  },

  saveInterviewPrep: (a) => {
    const applicationId = reqId(a.applicationId);
    if (!get("SELECT id FROM applications WHERE id = ?", applicationId))
      throw new Error("Application not found.");
    const questions = (Array.isArray(a.questions) ? a.questions : [])
      .map((q) => {
        const item = (q ?? {}) as Record<string, unknown>;
        return { question: str(item.question).trim(), answer: str(item.answer) };
      })
      .filter((q) => q.question)
      .slice(0, 30);
    const existing = get(
      "SELECT id FROM interview_preps WHERE application_id = ?",
      applicationId,
    );
    if (existing) {
      run(
        "UPDATE interview_preps SET role_requirements = ?, anchor_words = ?, questions_json = ?, practice_notes = ?, updated_at = ? WHERE id = ?",
        str(a.roleRequirements), str(a.anchorWords), JSON.stringify(questions),
        str(a.practiceNotes), now(), existing.id,
      );
      return { id: Number(existing.id) };
    }
    const t = now();
    const info = run(
      "INSERT INTO interview_preps (application_id, role_requirements, anchor_words, questions_json, practice_notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      applicationId, str(a.roleRequirements), str(a.anchorWords),
      JSON.stringify(questions), str(a.practiceNotes), t, t,
    );
    return { id: Number(info.lastInsertRowid) };
  },

  generateInterviewPrep: (a) => generateInterviewPrep(a),

  deleteInterview: (a) => {
    run("DELETE FROM interviews WHERE id = ?", reqId(a.id));
    return { ok: true };
  },

  addDocument: (a) => {
    const t = now();
    const info = run(
      `INSERT INTO documents (name, kind, version_label, updated_date, link, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      reqText(a.name, "Document name"), oneOf(a.kind, DOC_KINDS, "cv"),
      str(a.versionLabel), strOrNull(a.updatedDate), str(a.link), str(a.notes), t, t,
    );
    return { id: Number(info.lastInsertRowid) };
  },

  updateDocument: (a) => {
    run(
      `UPDATE documents SET name = ?, kind = ?, version_label = ?, updated_date = ?, link = ?, notes = ?, updated_at = ? WHERE id = ?`,
      reqText(a.name, "Document name"), oneOf(a.kind, DOC_KINDS, "cv"),
      str(a.versionLabel), strOrNull(a.updatedDate), str(a.link), str(a.notes),
      now(), reqId(a.id),
    );
    return { ok: true };
  },

  deleteDocument: (a) => {
    run("DELETE FROM documents WHERE id = ?", reqId(a.id));
    return { ok: true };
  },

  saveProfile: (a) => {
    const values = [
      str(a.headline), str(a.targetRoles), str(a.locations), str(a.salaryNotes),
      str(a.strengths), str(a.pitch), str(a.fullName), str(a.contactEmail),
      str(a.phone), str(a.homeLocation), str(a.education), str(a.qualifications),
      str(a.experience), str(a.resumeText), str(a.skills), now(),
    ];
    const existing = get("SELECT id FROM profile LIMIT 1");
    if (existing) {
      run(
        `UPDATE profile SET headline = ?, target_roles = ?, locations = ?, salary_notes = ?, strengths = ?, pitch = ?, full_name = ?, contact_email = ?, phone = ?, home_location = ?, education = ?, qualifications = ?, experience = ?, resume_text = ?, skills = ?, updated_at = ? WHERE id = ?`,
        ...values, existing.id,
      );
    } else {
      run(
        `INSERT INTO profile (id, headline, target_roles, locations, salary_notes, strengths, pitch, full_name, contact_email, phone, home_location, education, qualifications, experience, resume_text, skills, updated_at)
         VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ...values,
      );
    }
    return { ok: true };
  },

  saveSettings: (a) => {
    const existing = get("SELECT * FROM settings LIMIT 1");
    const setupCompleted =
      a.markSetupComplete === true || existing?.setup_completed === 1 ? 1 : 0;
    const values = [
      setupCompleted,
      numOrNull(a.salaryMin),
      str(a.preferredLocations),
      str(a.jobTypes),
      oneOf(a.workMode, WORK_MODES, "any"),
      str(a.sweetSpotKeywords),
      now(),
    ];
    if (existing) {
      run(
        `UPDATE settings SET setup_completed = ?, salary_min = ?, preferred_locations = ?, job_types = ?, work_mode = ?, sweet_spot_keywords = ?, updated_at = ? WHERE id = ?`,
        ...values, existing.id,
      );
    } else {
      run(
        `INSERT INTO settings (id, setup_completed, salary_min, preferred_locations, job_types, work_mode, sweet_spot_keywords, updated_at)
         VALUES (1, ?, ?, ?, ?, ?, ?, ?)`,
        ...values,
      );
    }
    return { ok: true };
  },

  addJobBoard: (a) => {
    const t = now();
    const info = run(
      `INSERT INTO job_boards (name, url, profile_url, domain, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      reqText(a.name, "Board name"), str(a.url), str(a.profileUrl),
      str(a.domain), str(a.notes), t, t,
    );
    return { id: Number(info.lastInsertRowid) };
  },

  updateJobBoard: (a) => {
    run(
      `UPDATE job_boards SET name = ?, url = ?, profile_url = ?, domain = ?, notes = ?, updated_at = ? WHERE id = ?`,
      reqText(a.name, "Board name"), str(a.url), str(a.profileUrl),
      str(a.domain), str(a.notes), now(), reqId(a.id),
    );
    return { ok: true };
  },

  deleteJobBoard: (a) => {
    run("DELETE FROM job_boards WHERE id = ?", reqId(a.id));
    return { ok: true };
  },
};

/* ---------- HTTP ---------- */

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });

const server = Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);

    if (url.pathname === "/actions" && req.method === "POST") {
      let body: { action?: unknown; args?: unknown };
      try {
        body = (await req.json()) as { action?: unknown; args?: unknown };
      } catch {
        return json({ error: "Request body must be JSON." }, 400);
      }
      const action = typeof body.action === "string" ? body.action : "";
      const handler = handlers[action];
      if (!handler) return json({ error: `Unknown action: ${action}` }, 400);
      try {
        const args =
          body.args != null && typeof body.args === "object"
            ? (body.args as Args)
            : {};
        return json(await handler(args));
      } catch (e) {
        return json(
          { error: e instanceof Error ? e.message : "Something went wrong." },
          400,
        );
      }
    }

    if (req.method === "GET") {
      const rel = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
      if (rel && !rel.includes("..")) {
        const file = Bun.file(join(distDir, rel));
        if (await file.exists()) return new Response(file);
      }
      const index = Bun.file(join(distDir, "index.html"));
      if (await index.exists()) return new Response(index);
      return new Response(
        "The web client hasn't been built yet. Run `bun run build` in this folder first.",
        { status: 503, headers: { "content-type": "text/plain" } },
      );
    }

    return new Response("Not found", { status: 404 });
  },
});

console.log(`Job Search Hub (standalone) listening on http://localhost:${server.port}`);
console.log(`Database: ${dbPath}`);
console.log(
  process.env.ANTHROPIC_API_KEY
    ? "Muse AI: connected via ANTHROPIC_API_KEY — cover letter generation is on."
    : "Muse AI: not connected (set ANTHROPIC_API_KEY to enable cover letter generation). Tracking works without it.",
);
if (!existsSync(distDir)) {
  console.log("Note: ./dist not found — run `bun run build` to build the web client.");
}
