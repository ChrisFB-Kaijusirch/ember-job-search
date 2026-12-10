import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const APP_STATUSES = [
  "saved",
  "applied",
  "interviewing",
  "offer",
  "rejected",
  "withdrawn",
] as const;

export const PRIORITIES = ["high", "medium", "low"] as const;

export const REJECTION_METHODS = [
  "seek_email",
  "direct_email",
  "phone",
  "portal",
  "letter",
  "in_person",
  "no_response",
  "other",
] as const;

export const TARGET_STATUSES = [
  "watching",
  "researching",
  "contacted",
  "applied",
  "not_interested",
] as const;

export const INTERVIEW_FORMATS = [
  "phone",
  "video",
  "in_person",
  "panel",
  "assessment",
  "other",
] as const;

export const DOC_KINDS = [
  "cv",
  "cover_letter",
  "selection_criteria",
  "reference",
  "portfolio",
  "other",
] as const;

export const WORK_MODES = ["any", "remote", "hybrid", "onsite"] as const;

const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
};

export const applications = sqliteTable("applications", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  company: text("company").notNull(),
  role: text("role").notNull(),
  location: text("location").notNull().default(""),
  url: text("url").notNull().default(""),
  salary: text("salary").notNull().default(""),
  status: text("status", { enum: APP_STATUSES }).notNull().default("saved"),
  priority: text("priority", { enum: PRIORITIES }).notNull().default("medium"),
  appliedDate: text("applied_date"),
  deadline: text("deadline"),
  nextStep: text("next_step").notNull().default(""),
  nextStepDate: text("next_step_date"),
  contactName: text("contact_name").notNull().default(""),
  contactDetail: text("contact_detail").notNull().default(""),
  notes: text("notes").notNull().default(""),
  jobDescription: text("job_description").notNull().default(""),
  rejectionDate: text("rejection_date"),
  rejectionMethod: text("rejection_method").notNull().default(""),
  rejectionFeedback: text("rejection_feedback").notNull().default(""),
  ...timestamps,
});

export const coverLetters = sqliteTable("cover_letters", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  applicationId: integer("application_id"),
  title: text("title").notNull().default(""),
  content: text("content").notNull().default(""),
  ...timestamps,
});

export const targets = sqliteTable("targets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  company: text("company").notNull(),
  website: text("website").notNull().default(""),
  careersUrl: text("careers_url").notNull().default(""),
  location: text("location").notNull().default(""),
  industry: text("industry").notNull().default(""),
  why: text("why").notNull().default(""),
  status: text("status", { enum: TARGET_STATUSES })
    .notNull()
    .default("watching"),
  notes: text("notes").notNull().default(""),
  ...timestamps,
});

export const tasks = sqliteTable("tasks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  dueDate: text("due_date"),
  done: integer("done").notNull().default(0),
  applicationId: integer("application_id"),
  notes: text("notes").notNull().default(""),
  ...timestamps,
});

export const interviews = sqliteTable("interviews", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  applicationId: integer("application_id"),
  label: text("label").notNull().default(""),
  scheduledAt: text("scheduled_at").notNull(),
  format: text("format", { enum: INTERVIEW_FORMATS })
    .notNull()
    .default("video"),
  withWhom: text("with_whom").notNull().default(""),
  location: text("location").notNull().default(""),
  prepNotes: text("prep_notes").notNull().default(""),
  questions: text("questions").notNull().default(""),
  outcome: text("outcome").notNull().default(""),
  debrief: text("debrief").notNull().default(""),
  ...timestamps,
});

/** One row per application: the interview preparation workspace for that
 *  role. `questionsJson` stores a JSON array of { question, answer } —
 *  the likely questions for the role and the user's prepared answers.
 *  `roleRequirements` is the user's own summary of what the role asks
 *  for (optionally drafted by Muse AI from the saved job description),
 *  `anchorWords` a short comma-separated list to lean on under pressure,
 *  and `practiceNotes` the log of practice run-throughs. */
export const interviewPreps = sqliteTable("interview_preps", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  applicationId: integer("application_id").notNull().unique(),
  roleRequirements: text("role_requirements").notNull().default(""),
  anchorWords: text("anchor_words").notNull().default(""),
  questionsJson: text("questions_json").notNull().default("[]"),
  practiceNotes: text("practice_notes").notNull().default(""),
  ...timestamps,
});

export const documents = sqliteTable("documents", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  kind: text("kind", { enum: DOC_KINDS }).notNull().default("cv"),
  versionLabel: text("version_label").notNull().default(""),
  updatedDate: text("updated_date"),
  link: text("link").notNull().default(""),
  notes: text("notes").notNull().default(""),
  ...timestamps,
});

export const profile = sqliteTable("profile", {
  id: integer("id").primaryKey(),
  headline: text("headline").notNull().default(""),
  targetRoles: text("target_roles").notNull().default(""),
  locations: text("locations").notNull().default(""),
  salaryNotes: text("salary_notes").notNull().default(""),
  strengths: text("strengths").notNull().default(""),
  pitch: text("pitch").notNull().default(""),
  fullName: text("full_name").notNull().default(""),
  contactEmail: text("contact_email").notNull().default(""),
  phone: text("phone").notNull().default(""),
  homeLocation: text("home_location").notNull().default(""),
  education: text("education").notNull().default(""),
  qualifications: text("qualifications").notNull().default(""),
  experience: text("experience").notNull().default(""),
  resumeText: text("resume_text").notNull().default(""),
  skills: text("skills").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/** One row (id = 1). Holds the setup-wizard answers that drive the
 *  reports' salary line, focus locations and sweet-spot keywords, plus
 *  whether first-run setup has been completed. */
export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey(),
  setupCompleted: integer("setup_completed").notNull().default(0),
  salaryMin: integer("salary_min"),
  preferredLocations: text("preferred_locations").notNull().default(""),
  jobTypes: text("job_types").notNull().default(""),
  workMode: text("work_mode", { enum: WORK_MODES }).notNull().default("any"),
  sweetSpotKeywords: text("sweet_spot_keywords").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/** Job boards / networks the user searches on, with their profile links.
 *  `domain` is the substring matched against application URLs to name the
 *  channel in reports (e.g. "seek.com" → "Seek"). */
export const jobBoards = sqliteTable("job_boards", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  url: text("url").notNull().default(""),
  profileUrl: text("profile_url").notNull().default(""),
  domain: text("domain").notNull().default(""),
  notes: text("notes").notNull().default(""),
  ...timestamps,
});
