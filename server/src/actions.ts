import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const AI_UNAVAILABLE_MESSAGE =
  "Cover letter generation needs a Muse AI connection, and none is available right now. Connect Muse AI and try again — everything else in the hub works without it.";

const dateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date")
  .nullable()
  .optional();

const optText = (max: number) => z.string().max(max).default("");

const applicationShape = z.object({
  id: z.number(),
  company: z.string(),
  role: z.string(),
  location: z.string(),
  url: z.string(),
  salary: z.string(),
  status: z.enum(schema.APP_STATUSES),
  priority: z.enum(schema.PRIORITIES),
  applied_date: z.string().nullable(),
  deadline: z.string().nullable(),
  next_step: z.string(),
  next_step_date: z.string().nullable(),
  contact_name: z.string(),
  contact_detail: z.string(),
  notes: z.string(),
  job_description: z.string(),
  rejection_date: z.string().nullable(),
  rejection_method: z.string(),
  rejection_feedback: z.string(),
  updated_at: z.string(),
});

const applicationInput = z.object({
  company: z.string().trim().min(1, "Company is required").max(160),
  role: z.string().trim().min(1, "Role title is required").max(160),
  location: optText(120),
  url: optText(600),
  salary: optText(120),
  status: z.enum(schema.APP_STATUSES).default("saved"),
  priority: z.enum(schema.PRIORITIES).default("medium"),
  appliedDate: dateStr,
  deadline: dateStr,
  nextStep: optText(300),
  nextStepDate: dateStr,
  contactName: optText(120),
  contactDetail: optText(200),
  notes: z.string().max(4000).default(""),
  jobDescription: z.string().max(12000).default(""),
  rejectionDate: dateStr,
  rejectionMethod: z
    .enum(["", ...schema.REJECTION_METHODS])
    .default(""),
  rejectionFeedback: z.string().max(4000).default(""),
});

const coverLetterShape = z.object({
  id: z.number(),
  application_id: z.number().nullable(),
  title: z.string(),
  content: z.string(),
  updated_at: z.string(),
});

const coverLetterInput = z.object({
  applicationId: z.number().int().positive().nullable().optional(),
  title: z.string().max(200).default(""),
  content: z.string().max(20000).default(""),
});

const targetShape = z.object({
  id: z.number(),
  company: z.string(),
  website: z.string(),
  careers_url: z.string(),
  location: z.string(),
  industry: z.string(),
  why: z.string(),
  status: z.enum(schema.TARGET_STATUSES),
  notes: z.string(),
  updated_at: z.string(),
});

const targetInput = z.object({
  company: z.string().trim().min(1, "Employer name is required").max(160),
  website: optText(600),
  careersUrl: optText(600),
  location: optText(120),
  industry: optText(120),
  why: z.string().max(2000).default(""),
  status: z.enum(schema.TARGET_STATUSES).default("watching"),
  notes: z.string().max(4000).default(""),
});

const taskShape = z.object({
  id: z.number(),
  title: z.string(),
  due_date: z.string().nullable(),
  done: z.boolean(),
  application_id: z.number().nullable(),
  notes: z.string(),
});

const taskInput = z.object({
  title: z.string().trim().min(1, "Task is required").max(300),
  dueDate: dateStr,
  applicationId: z.number().int().positive().nullable().optional(),
  notes: z.string().max(2000).default(""),
});

const interviewShape = z.object({
  id: z.number(),
  application_id: z.number().nullable(),
  label: z.string(),
  scheduled_at: z.string(),
  format: z.enum(schema.INTERVIEW_FORMATS),
  with_whom: z.string(),
  location: z.string(),
  prep_notes: z.string(),
  questions: z.string(),
  outcome: z.string(),
  debrief: z.string(),
});

const interviewInput = z.object({
  applicationId: z.number().int().positive().nullable().optional(),
  label: optText(200),
  scheduledAt: z
    .string()
    .trim()
    .min(1, "Date and time are required")
    .max(40),
  format: z.enum(schema.INTERVIEW_FORMATS).default("video"),
  withWhom: optText(200),
  location: optText(200),
  prepNotes: z.string().max(6000).default(""),
  questions: z.string().max(4000).default(""),
  outcome: z.string().max(4000).default(""),
  debrief: z.string().max(4000).default(""),
});

const prepQuestion = z.object({
  question: z.string().max(500),
  answer: z.string().max(4000),
});

const interviewPrepShape = z.object({
  id: z.number(),
  application_id: z.number(),
  role_requirements: z.string(),
  anchor_words: z.string(),
  questions: z.array(prepQuestion),
  practice_notes: z.string(),
  updated_at: z.string(),
});

const interviewPrepInput = z.object({
  applicationId: z.number().int().positive(),
  roleRequirements: z.string().max(6000).default(""),
  anchorWords: z.string().max(600).default(""),
  questions: z.array(prepQuestion).max(30).default([]),
  practiceNotes: z.string().max(6000).default(""),
});

function parsePrepQuestions(json: string): { question: string; answer: string }[] {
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

const documentShape = z.object({
  id: z.number(),
  name: z.string(),
  kind: z.enum(schema.DOC_KINDS),
  version_label: z.string(),
  updated_date: z.string().nullable(),
  link: z.string(),
  notes: z.string(),
});

const documentInput = z.object({
  name: z.string().trim().min(1, "Document name is required").max(200),
  kind: z.enum(schema.DOC_KINDS).default("cv"),
  versionLabel: optText(120),
  updatedDate: dateStr,
  link: optText(600),
  notes: z.string().max(2000).default(""),
});

const profileShape = z.object({
  headline: z.string(),
  target_roles: z.string(),
  locations: z.string(),
  salary_notes: z.string(),
  strengths: z.string(),
  pitch: z.string(),
  full_name: z.string(),
  contact_email: z.string(),
  phone: z.string(),
  home_location: z.string(),
  education: z.string(),
  qualifications: z.string(),
  experience: z.string(),
  resume_text: z.string(),
  skills: z.string(),
});

const profileInput = z.object({
  headline: z.string().max(300).default(""),
  targetRoles: z.string().max(1000).default(""),
  locations: z.string().max(500).default(""),
  salaryNotes: z.string().max(1000).default(""),
  strengths: z.string().max(4000).default(""),
  pitch: z.string().max(4000).default(""),
  fullName: z.string().max(160).default(""),
  contactEmail: z.string().max(200).default(""),
  phone: z.string().max(80).default(""),
  homeLocation: z.string().max(200).default(""),
  education: z.string().max(4000).default(""),
  qualifications: z.string().max(4000).default(""),
  experience: z.string().max(12000).default(""),
  resumeText: z.string().max(20000).default(""),
  skills: z.string().max(4000).default(""),
});

const settingsShape = z.object({
  setup_completed: z.boolean(),
  salary_min: z.number().nullable(),
  preferred_locations: z.string(),
  job_types: z.string(),
  work_mode: z.enum(schema.WORK_MODES),
  sweet_spot_keywords: z.string(),
});

const settingsInput = z.object({
  salaryMin: z.number().int().min(0).max(1000000).nullable().default(null),
  preferredLocations: z.string().max(500).default(""),
  jobTypes: z.string().max(500).default(""),
  workMode: z.enum(schema.WORK_MODES).default("any"),
  sweetSpotKeywords: z.string().max(1000).default(""),
  markSetupComplete: z.boolean().default(false),
});

const jobBoardShape = z.object({
  id: z.number(),
  name: z.string(),
  url: z.string(),
  profile_url: z.string(),
  domain: z.string(),
  notes: z.string(),
});

const jobBoardInput = z.object({
  name: z.string().trim().min(1, "Board name is required").max(120),
  url: optText(600),
  profileUrl: optText(600),
  domain: optText(200),
  notes: z.string().max(1000).default(""),
});

const okResponse = z.object({ ok: z.literal(true) });
type Ok = z.infer<typeof okResponse>;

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

const defaultSettings = {
  setup_completed: false,
  salary_min: null,
  preferred_locations: "",
  job_types: "",
  work_mode: "any" as const,
  sweet_spot_keywords: "",
};

export const Actions = {
  getHub: defineAction({
    description:
      "Returns everything in the job search hub: applications, cover letters, target employers, follow-up tasks, interviews, documents, the profile/pitch, the search settings and the job boards list.",
    request: z.object({}),
    response: z.object({
      applications: z.array(applicationShape),
      coverLetters: z.array(coverLetterShape),
      targets: z.array(targetShape),
      tasks: z.array(taskShape),
      interviews: z.array(interviewShape),
      documents: z.array(documentShape),
      interviewPreps: z.array(interviewPrepShape),
      profile: profileShape,
      settings: settingsShape,
      jobBoards: z.array(jobBoardShape),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [apps, cls, tgts, tsks, ivs, docs, preps, prof, setts, boards] =
        await Promise.all([
          db
            .select()
            .from(schema.applications)
            .orderBy(desc(schema.applications.updatedAt)),
          db
            .select()
            .from(schema.coverLetters)
            .orderBy(desc(schema.coverLetters.updatedAt)),
          db.select().from(schema.targets).orderBy(asc(schema.targets.company)),
          db
            .select()
            .from(schema.tasks)
            .orderBy(asc(schema.tasks.done), asc(schema.tasks.dueDate)),
          db
            .select()
            .from(schema.interviews)
            .orderBy(asc(schema.interviews.scheduledAt)),
          db.select().from(schema.documents).orderBy(asc(schema.documents.name)),
          db
            .select()
            .from(schema.interviewPreps)
            .orderBy(asc(schema.interviewPreps.applicationId)),
          db.select().from(schema.profile).limit(1),
          db.select().from(schema.settings).limit(1),
          db.select().from(schema.jobBoards).orderBy(asc(schema.jobBoards.name)),
        ]);
      const p = prof[0];
      const s = setts[0];
      return {
        applications: apps.map((r) => ({
          id: r.id,
          company: r.company,
          role: r.role,
          location: r.location,
          url: r.url,
          salary: r.salary,
          status: r.status,
          priority: r.priority,
          applied_date: r.appliedDate,
          deadline: r.deadline,
          next_step: r.nextStep,
          next_step_date: r.nextStepDate,
          contact_name: r.contactName,
          contact_detail: r.contactDetail,
          notes: r.notes,
          job_description: r.jobDescription,
          rejection_date: r.rejectionDate ?? null,
          rejection_method: r.rejectionMethod ?? "",
          rejection_feedback: r.rejectionFeedback ?? "",
          updated_at: r.updatedAt.toISOString(),
        })),
        coverLetters: cls.map((r) => ({
          id: r.id,
          application_id: r.applicationId,
          title: r.title,
          content: r.content,
          updated_at: r.updatedAt.toISOString(),
        })),
        targets: tgts.map((r) => ({
          id: r.id,
          company: r.company,
          website: r.website,
          careers_url: r.careersUrl,
          location: r.location,
          industry: r.industry,
          why: r.why,
          status: r.status,
          notes: r.notes,
          updated_at: r.updatedAt.toISOString(),
        })),
        tasks: tsks.map((r) => ({
          id: r.id,
          title: r.title,
          due_date: r.dueDate,
          done: r.done === 1,
          application_id: r.applicationId,
          notes: r.notes,
        })),
        interviews: ivs.map((r) => ({
          id: r.id,
          application_id: r.applicationId,
          label: r.label,
          scheduled_at: r.scheduledAt,
          format: r.format,
          with_whom: r.withWhom,
          location: r.location,
          prep_notes: r.prepNotes,
          questions: r.questions,
          outcome: r.outcome,
          debrief: r.debrief ?? "",
        })),
        interviewPreps: preps.map((r) => ({
          id: r.id,
          application_id: r.applicationId,
          role_requirements: r.roleRequirements,
          anchor_words: r.anchorWords,
          questions: parsePrepQuestions(r.questionsJson),
          practice_notes: r.practiceNotes,
          updated_at: r.updatedAt.toISOString(),
        })),
        documents: docs.map((r) => ({
          id: r.id,
          name: r.name,
          kind: r.kind,
          version_label: r.versionLabel,
          updated_date: r.updatedDate,
          link: r.link,
          notes: r.notes,
        })),
        profile: p
          ? {
              headline: p.headline,
              target_roles: p.targetRoles,
              locations: p.locations,
              salary_notes: p.salaryNotes,
              strengths: p.strengths,
              pitch: p.pitch,
              full_name: p.fullName,
              contact_email: p.contactEmail,
              phone: p.phone,
              home_location: p.homeLocation,
              education: p.education,
              qualifications: p.qualifications,
              experience: p.experience,
              resume_text: p.resumeText,
              skills: p.skills,
            }
          : emptyProfile,
        settings: s
          ? {
              setup_completed: s.setupCompleted === 1,
              salary_min: s.salaryMin ?? null,
              preferred_locations: s.preferredLocations,
              job_types: s.jobTypes,
              work_mode: s.workMode,
              sweet_spot_keywords: s.sweetSpotKeywords,
            }
          : defaultSettings,
        jobBoards: boards.map((r) => ({
          id: r.id,
          name: r.name,
          url: r.url,
          profile_url: r.profileUrl,
          domain: r.domain,
          notes: r.notes,
        })),
      };
    },
  }),

  addApplication: defineAction({
    description: "Adds a job application to the tracker.",
    request: applicationInput,
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .insert(schema.applications)
        .values({
          company: args.company,
          role: args.role,
          location: args.location,
          url: args.url,
          salary: args.salary,
          status: args.status,
          priority: args.priority,
          appliedDate: args.appliedDate ?? null,
          deadline: args.deadline ?? null,
          nextStep: args.nextStep,
          nextStepDate: args.nextStepDate ?? null,
          contactName: args.contactName,
          contactDetail: args.contactDetail,
          notes: args.notes,
          jobDescription: args.jobDescription,
          rejectionDate: args.rejectionDate ?? null,
          rejectionMethod: args.rejectionMethod ?? "",
          rejectionFeedback: args.rejectionFeedback ?? "",
        })
        .returning({ id: schema.applications.id });
      const row = rows[0];
      if (!row) throw new Error("Could not save the application.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateApplication: defineAction({
    description: "Updates an existing job application.",
    request: applicationInput.extend({
      id: z.number().int().positive(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<Ok> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.applications)
        .set({
          company: args.company,
          role: args.role,
          location: args.location,
          url: args.url,
          salary: args.salary,
          status: args.status,
          priority: args.priority,
          appliedDate: args.appliedDate ?? null,
          deadline: args.deadline ?? null,
          nextStep: args.nextStep,
          nextStepDate: args.nextStepDate ?? null,
          contactName: args.contactName,
          contactDetail: args.contactDetail,
          notes: args.notes,
          jobDescription: args.jobDescription,
          rejectionDate: args.rejectionDate ?? null,
          rejectionMethod: args.rejectionMethod ?? "",
          rejectionFeedback: args.rejectionFeedback ?? "",
          updatedAt: new Date(),
        })
        .where(eq(schema.applications.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setApplicationStatus: defineAction({
    description:
      "Changes one application's status on its own (e.g. marks it applied or rejected) without editing the whole record. When marking it applied and no applied date is recorded yet, the supplied date is stored as the applied date. When marking it rejected and no rejection date is recorded yet, the supplied date is stored as the rejection date.",
    request: z.object({
      id: z.number().int().positive(),
      status: z.enum(schema.APP_STATUSES),
      appliedDate: dateStr,
      rejectionDate: dateStr,
    }),
    response: okResponse,
    async handler(ctx, args): Promise<Ok> {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.applications)
        .where(eq(schema.applications.id, args.id))
        .limit(1);
      const app = rows[0];
      if (!app) throw new Error("Application not found.");
      const patch: {
        status: (typeof schema.APP_STATUSES)[number];
        appliedDate?: string;
        rejectionDate?: string;
        updatedAt: Date;
      } = { status: args.status, updatedAt: new Date() };
      if (args.status === "applied" && !app.appliedDate && args.appliedDate) {
        patch.appliedDate = args.appliedDate;
      }
      if (args.status === "rejected" && !app.rejectionDate && args.rejectionDate) {
        patch.rejectionDate = args.rejectionDate;
      }
      await db
        .update(schema.applications)
        .set(patch)
        .where(eq(schema.applications.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  recordRejection: defineAction({
    description:
      "Records rejection details for an application — date, how the rejection was advised, and any feedback — and marks the application as rejected.",
    request: z.object({
      id: z.number().int().positive(),
      rejectionDate: dateStr,
      rejectionMethod: z.enum(["", ...schema.REJECTION_METHODS]).default(""),
      rejectionFeedback: z.string().max(4000).default(""),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<Ok> {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.applications)
        .where(eq(schema.applications.id, args.id))
        .limit(1);
      if (!rows[0]) throw new Error("Application not found.");
      await db
        .update(schema.applications)
        .set({
          status: "rejected",
          rejectionDate: args.rejectionDate ?? null,
          rejectionMethod: args.rejectionMethod ?? "",
          rejectionFeedback: args.rejectionFeedback ?? "",
          updatedAt: new Date(),
        })
        .where(eq(schema.applications.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteApplication: defineAction({
    description: "Deletes a job application and its saved cover letters.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<Ok> {
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.coverLetters)
        .where(eq(schema.coverLetters.applicationId, args.id));
      await db
        .delete(schema.interviewPreps)
        .where(eq(schema.interviewPreps.applicationId, args.id));
      await db
        .delete(schema.applications)
        .where(eq(schema.applications.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveCoverLetter: defineAction({
    description: "Saves a cover letter against an application so it can be viewed, edited and reused.",
    request: coverLetterInput.extend({ id: z.number().int().positive().optional() }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (args.id) {
        await db
          .update(schema.coverLetters)
          .set({
            applicationId: args.applicationId ?? null,
            title: args.title,
            content: args.content,
            updatedAt: new Date(),
          })
          .where(eq(schema.coverLetters.id, args.id));
        ctx.invalidateQueries();
        return { id: args.id };
      }
      const rows = await db
        .insert(schema.coverLetters)
        .values({
          applicationId: args.applicationId ?? null,
          title: args.title,
          content: args.content,
        })
        .returning({ id: schema.coverLetters.id });
      const row = rows[0];
      if (!row) throw new Error("Could not save the cover letter.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteCoverLetter: defineAction({
    description: "Deletes a saved cover letter.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<Ok> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.coverLetters).where(eq(schema.coverLetters.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  generateCoverLetter: defineAction({
    description:
      "Generates a tailored cover letter for an application from the saved profile, resume, experience and education, and saves it against that application. Requires a Muse AI connection; without one it returns ok:false with an explanation instead of failing.",
    request: z.object({
      applicationId: z.number().int().positive(),
      jobDescription: z.string().max(12000).optional(),
      tone: z.enum(["professional", "warm", "concise"]).default("professional"),
      extraNotes: z.string().max(2000).default(""),
    }),
    response: z.discriminatedUnion("ok", [
      z.object({
        ok: z.literal(true),
        id: z.number(),
        content: z.string(),
        title: z.string(),
      }),
      z.object({ ok: z.literal(false), error: z.string() }),
    ]),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const apps = await db.select().from(schema.applications).where(eq(schema.applications.id, args.applicationId)).limit(1);
      const app = apps[0];
      if (!app) throw new Error("Application not found.");
      const profRows = await db.select().from(schema.profile).limit(1);
      const p = profRows[0];

      const jobDesc = (args.jobDescription ?? "").trim() || app.jobDescription || "";
      // If a job description was supplied in this call, persist it on the application
      if ((args.jobDescription ?? "").trim() && (args.jobDescription ?? "").trim() !== app.jobDescription) {
        await db.update(schema.applications).set({ jobDescription: (args.jobDescription ?? "").trim(), updatedAt: new Date() }).where(eq(schema.applications.id, app.id));
      }

      const profileBlock = p ? [
        p.fullName ? `Full name: ${p.fullName}` : "",
        p.headline ? `Headline: ${p.headline}` : "",
        p.contactEmail ? `Email: ${p.contactEmail}` : "",
        p.phone ? `Phone: ${p.phone}` : "",
        p.homeLocation ? `Location: ${p.homeLocation}` : "",
        p.education ? `Education:\n${p.education}` : "",
        p.qualifications ? `Qualifications & credentials:\n${p.qualifications}` : "",
        p.experience ? `Experience summary:\n${p.experience}` : "",
        p.resumeText ? `Resume text:\n${p.resumeText}` : "",
        p.skills ? `Skills:\n${p.skills}` : "",
        p.strengths ? `Strengths & proof points:\n${p.strengths}` : "",
        p.pitch ? `Personal pitch:\n${p.pitch}` : "",
        p.targetRoles ? `Target roles: ${p.targetRoles}` : "",
      ].filter(Boolean).join("\n\n") : "No profile details saved yet.";

      const today = new Date().toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" });

      const prompt = `Write a tailored cover letter for this job application. Use ONLY facts provided about the applicant — do not invent employers, dates, licences, qualifications or achievements that are not in the profile/resume. If a detail is missing, leave it out or use a neutral phrasing rather than guessing. Be honest about transferable experience where direct experience is not listed.

APPLICANT PROFILE:
${profileBlock}

JOB:
Role: ${app.role}
Company: ${app.company}
Location: ${app.location || "Not specified"}
${app.contactName ? `Hiring contact: ${app.contactName}` : ""}
${jobDesc ? `Job description / ad:\n${jobDesc}` : "No job description provided — tailor to the role title and company, and to the applicant's relevant experience."}
${app.notes ? `Applicant notes about this role:\n${app.notes}` : ""}
${args.extraNotes ? `Extra points to include:\n${args.extraNotes}` : ""}

Tone requested: ${args.tone}
Date to use on letter: ${today}

Requirements for the letter:
- Start with applicant name and contact details if provided, then date, then company/role line if sensible.
- Address to the hiring contact by name if provided, otherwise "Dear Hiring Manager,".
- 3-4 body paragraphs, roughly 300-420 words for the body: (1) why this role/company, (2) most relevant experience matched to the job's requirements, (3) education/qualifications that matter here — include specific qualifications only if they are in the profile, (4) what the applicant brings and a clear closing with availability for interview.
- Professional, confident, not boastful. No clichés like "I am writing to express..." more than once. No placeholders like [Your Name] — use the real name if provided, otherwise sign as the applicant.
- End with "Yours sincerely," (or "Kind regards,") followed by the applicant's name and qualifications line if provided.
- Return only the finished letter text, ready to copy or print. No commentary, no markdown headings.`;

      let content: string;
      try {
        const result = await ctx.inference.complete(prompt, {
          schema: z.object({ coverLetter: z.string() }),
          system: "You are an expert career writer. You write honest, specific, tailored cover letters grounded only in the applicant's real experience and qualifications.",
        });
        content = result.coverLetter.trim();
      } catch {
        // No Muse AI connection (or the connection failed): report it
        // plainly instead of crashing — the rest of the hub is unaffected.
        return { ok: false as const, error: AI_UNAVAILABLE_MESSAGE };
      }
      if (!content) {
        return {
          ok: false as const,
          error: "The letter came back empty — please try again.",
        };
      }
      const title = `Cover letter — ${app.role} at ${app.company}`;

      const rows = await db.insert(schema.coverLetters).values({
        applicationId: app.id,
        title,
        content,
      }).returning({ id: schema.coverLetters.id });
      const row = rows[0];
      if (!row) throw new Error("Generated the letter but could not save it.");
      ctx.invalidateQueries();
      return { ok: true as const, id: row.id, content, title };
    },
  }),

  addTarget: defineAction({
    description: "Adds a target employer to the watchlist.",
    request: targetInput,
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .insert(schema.targets)
        .values({
          company: args.company,
          website: args.website,
          careersUrl: args.careersUrl,
          location: args.location,
          industry: args.industry,
          why: args.why,
          status: args.status,
          notes: args.notes,
        })
        .returning({ id: schema.targets.id });
      const row = rows[0];
      if (!row) throw new Error("Could not save the target employer.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateTarget: defineAction({
    description: "Updates a target employer on the watchlist.",
    request: targetInput.extend({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<Ok> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.targets)
        .set({
          company: args.company,
          website: args.website,
          careersUrl: args.careersUrl,
          location: args.location,
          industry: args.industry,
          why: args.why,
          status: args.status,
          notes: args.notes,
          updatedAt: new Date(),
        })
        .where(eq(schema.targets.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteTarget: defineAction({
    description: "Removes a target employer from the watchlist.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<Ok> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.targets).where(eq(schema.targets.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addTask: defineAction({
    description: "Adds a follow-up task, optionally linked to an application.",
    request: taskInput,
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .insert(schema.tasks)
        .values({
          title: args.title,
          dueDate: args.dueDate ?? null,
          applicationId: args.applicationId ?? null,
          notes: args.notes,
        })
        .returning({ id: schema.tasks.id });
      const row = rows[0];
      if (!row) throw new Error("Could not save the task.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateTask: defineAction({
    description: "Updates a follow-up task.",
    request: taskInput.extend({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<Ok> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.tasks)
        .set({
          title: args.title,
          dueDate: args.dueDate ?? null,
          applicationId: args.applicationId ?? null,
          notes: args.notes,
          updatedAt: new Date(),
        })
        .where(eq(schema.tasks.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setTaskDone: defineAction({
    description: "Marks a follow-up task done or not done.",
    request: z.object({
      id: z.number().int().positive(),
      done: z.boolean(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<Ok> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.tasks)
        .set({ done: args.done ? 1 : 0, updatedAt: new Date() })
        .where(eq(schema.tasks.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteTask: defineAction({
    description: "Deletes a follow-up task.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<Ok> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.tasks).where(eq(schema.tasks.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addInterview: defineAction({
    description: "Adds an interview with its preparation notes.",
    request: interviewInput,
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .insert(schema.interviews)
        .values({
          applicationId: args.applicationId ?? null,
          label: args.label,
          scheduledAt: args.scheduledAt,
          format: args.format,
          withWhom: args.withWhom,
          location: args.location,
          prepNotes: args.prepNotes,
          questions: args.questions,
          outcome: args.outcome,
          debrief: args.debrief,
        })
        .returning({ id: schema.interviews.id });
      const row = rows[0];
      if (!row) throw new Error("Could not save the interview.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateInterview: defineAction({
    description: "Updates an interview and its preparation notes.",
    request: interviewInput.extend({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<Ok> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.interviews)
        .set({
          applicationId: args.applicationId ?? null,
          label: args.label,
          scheduledAt: args.scheduledAt,
          format: args.format,
          withWhom: args.withWhom,
          location: args.location,
          prepNotes: args.prepNotes,
          questions: args.questions,
          outcome: args.outcome,
          debrief: args.debrief,
          updatedAt: new Date(),
        })
        .where(eq(schema.interviews.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteInterview: defineAction({
    description: "Deletes an interview record.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<Ok> {
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.interviews)
        .where(eq(schema.interviews.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveInterviewPrep: defineAction({
    description:
      "Saves the interview preparation workspace for one application: the role requirements summary, anchor words, likely questions with the user's prepared answers, and practice run-through notes. Creates the prep record if this application doesn't have one yet.",
    request: interviewPrepInput,
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const apps = await db
        .select()
        .from(schema.applications)
        .where(eq(schema.applications.id, args.applicationId))
        .limit(1);
      if (!apps[0]) throw new Error("Application not found.");
      const values = {
        applicationId: args.applicationId,
        roleRequirements: args.roleRequirements,
        anchorWords: args.anchorWords,
        questionsJson: JSON.stringify(
          args.questions
            .map((q) => ({ question: q.question.trim(), answer: q.answer }))
            .filter((q) => q.question),
        ),
        practiceNotes: args.practiceNotes,
      };
      const existing = await db
        .select()
        .from(schema.interviewPreps)
        .where(eq(schema.interviewPreps.applicationId, args.applicationId))
        .limit(1);
      if (existing[0]) {
        await db
          .update(schema.interviewPreps)
          .set({ ...values, updatedAt: new Date() })
          .where(eq(schema.interviewPreps.id, existing[0].id));
        ctx.invalidateQueries();
        return { id: existing[0].id };
      }
      const rows = await db
        .insert(schema.interviewPreps)
        .values(values)
        .returning({ id: schema.interviewPreps.id });
      const row = rows[0];
      if (!row) throw new Error("Could not save the interview preparation.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  generateInterviewPrep: defineAction({
    description:
      "Drafts interview preparation for an application with Muse AI: a summary of the role's key requirements and a list of likely interview questions, drawn from the application's saved job description and the user's profile. Saves the draft into the application's prep workspace, keeping any answers already written for questions that stay the same, and leaving anchor words and practice notes untouched. Requires a Muse AI connection; without one it returns ok:false with an explanation instead of failing.",
    request: z.object({
      applicationId: z.number().int().positive(),
    }),
    response: z.discriminatedUnion("ok", [
      z.object({
        ok: z.literal(true),
        id: z.number(),
        roleRequirements: z.string(),
        questions: z.array(prepQuestion),
      }),
      z.object({ ok: z.literal(false), error: z.string() }),
    ]),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const apps = await db
        .select()
        .from(schema.applications)
        .where(eq(schema.applications.id, args.applicationId))
        .limit(1);
      const app = apps[0];
      if (!app) throw new Error("Application not found.");
      if (!app.jobDescription.trim()) {
        return {
          ok: false as const,
          error:
            "Add the job description for this role first — the prep draft is built from the actual ad, so it matches what this employer is asking for.",
        };
      }
      const profRows = await db.select().from(schema.profile).limit(1);
      const p = profRows[0];
      const profileBlock = p
        ? [
            p.headline ? `Headline: ${p.headline}` : "",
            p.experience ? `Experience summary:\n${p.experience}` : "",
            p.resumeText ? `Resume text:\n${p.resumeText}` : "",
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
${app.jobDescription}

APPLICANT PROFILE:
${profileBlock}

Produce:
1. roleRequirements: a plain-text summary of what this role actually asks for — one requirement per line, each starting with "- ". Cover the duties, skills, experience, qualifications and personal qualities the ad names, in the ad's own terms. 5-10 lines. No heading, no commentary.
2. questions: 6-8 interview questions this applicant is most likely to be asked for THIS role — a mix of questions about the role's key requirements, behavioural questions matched to the duties in the ad, and one or two about motivation for this employer. Phrase each as the interviewer would ask it.`;

      let draft: { roleRequirements: string; questions: string[] };
      try {
        draft = await ctx.inference.complete(prompt, {
          schema: z.object({
            roleRequirements: z.string(),
            questions: z.array(z.string()).min(1).max(12),
          }),
          system:
            "You are an experienced interview coach. You prepare applicants using only the real job description and their real background — specific, practical and honest, never generic filler.",
        });
      } catch {
        return { ok: false as const, error: AI_UNAVAILABLE_MESSAGE };
      }
      const roleRequirements = draft.roleRequirements.trim();
      const newQuestions = draft.questions
        .map((q) => q.trim())
        .filter(Boolean)
        .slice(0, 12);
      if (!roleRequirements || newQuestions.length === 0) {
        return {
          ok: false as const,
          error: "The prep draft came back empty — please try again.",
        };
      }

      const existingRows = await db
        .select()
        .from(schema.interviewPreps)
        .where(eq(schema.interviewPreps.applicationId, app.id))
        .limit(1);
      const existing = existingRows[0];
      const oldAnswers = new Map(
        (existing ? parsePrepQuestions(existing.questionsJson) : []).map(
          (q) => [q.question.trim().toLowerCase(), q.answer] as const,
        ),
      );
      const merged = newQuestions.map((q) => ({
        question: q,
        answer: oldAnswers.get(q.trim().toLowerCase()) ?? "",
      }));

      let id: number;
      if (existing) {
        await db
          .update(schema.interviewPreps)
          .set({
            roleRequirements,
            questionsJson: JSON.stringify(merged),
            updatedAt: new Date(),
          })
          .where(eq(schema.interviewPreps.id, existing.id));
        id = existing.id;
      } else {
        const rows = await db
          .insert(schema.interviewPreps)
          .values({
            applicationId: app.id,
            roleRequirements,
            questionsJson: JSON.stringify(merged),
          })
          .returning({ id: schema.interviewPreps.id });
        const row = rows[0];
        if (!row) throw new Error("Drafted the prep but could not save it.");
        id = row.id;
      }
      ctx.invalidateQueries();
      return {
        ok: true as const,
        id,
        roleRequirements,
        questions: merged,
      };
    },
  }),

  addDocument: defineAction({
    description: "Adds a job-search document entry (CV, cover letter, etc.).",
    request: documentInput,
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .insert(schema.documents)
        .values({
          name: args.name,
          kind: args.kind,
          versionLabel: args.versionLabel,
          updatedDate: args.updatedDate ?? null,
          link: args.link,
          notes: args.notes,
        })
        .returning({ id: schema.documents.id });
      const row = rows[0];
      if (!row) throw new Error("Could not save the document.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateDocument: defineAction({
    description: "Updates a job-search document entry.",
    request: documentInput.extend({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<Ok> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.documents)
        .set({
          name: args.name,
          kind: args.kind,
          versionLabel: args.versionLabel,
          updatedDate: args.updatedDate ?? null,
          link: args.link,
          notes: args.notes,
          updatedAt: new Date(),
        })
        .where(eq(schema.documents.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteDocument: defineAction({
    description: "Deletes a job-search document entry.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<Ok> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.documents).where(eq(schema.documents.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveProfile: defineAction({
    description:
      "Saves the job-search profile including resume, experience, education and qualifications used to generate cover letters.",
    request: profileInput,
    response: okResponse,
    async handler(ctx, args): Promise<Ok> {
      const db = ctx.db<typeof schema>();
      const values = {
        headline: args.headline,
        targetRoles: args.targetRoles,
        locations: args.locations,
        salaryNotes: args.salaryNotes,
        strengths: args.strengths,
        pitch: args.pitch,
        fullName: args.fullName,
        contactEmail: args.contactEmail,
        phone: args.phone,
        homeLocation: args.homeLocation,
        education: args.education,
        qualifications: args.qualifications,
        experience: args.experience,
        resumeText: args.resumeText,
        skills: args.skills,
        updatedAt: new Date(),
      };
      const existing = await db.select().from(schema.profile).limit(1);
      if (existing[0]) {
        await db
          .update(schema.profile)
          .set(values)
          .where(eq(schema.profile.id, existing[0].id));
      } else {
        await db.insert(schema.profile).values({ id: 1, ...values });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveSettings: defineAction({
    description:
      "Saves the search settings collected by the setup wizard and the Settings screen: salary floor, preferred locations, job types, work mode and sweet-spot keywords. Can also mark first-run setup as complete.",
    request: settingsInput,
    response: okResponse,
    async handler(ctx, args): Promise<Ok> {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.settings).limit(1);
      const current = existing[0];
      const values = {
        setupCompleted: args.markSetupComplete || current?.setupCompleted === 1 ? 1 : 0,
        salaryMin: args.salaryMin ?? null,
        preferredLocations: args.preferredLocations,
        jobTypes: args.jobTypes,
        workMode: args.workMode,
        sweetSpotKeywords: args.sweetSpotKeywords,
        updatedAt: new Date(),
      };
      if (current) {
        await db
          .update(schema.settings)
          .set(values)
          .where(eq(schema.settings.id, current.id));
      } else {
        await db.insert(schema.settings).values({ id: 1, ...values });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addJobBoard: defineAction({
    description: "Adds a job board or network the user searches on, with its site and profile links.",
    request: jobBoardInput,
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .insert(schema.jobBoards)
        .values({
          name: args.name,
          url: args.url,
          profileUrl: args.profileUrl,
          domain: args.domain,
          notes: args.notes,
        })
        .returning({ id: schema.jobBoards.id });
      const row = rows[0];
      if (!row) throw new Error("Could not save the job board.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateJobBoard: defineAction({
    description: "Updates a job board or network entry.",
    request: jobBoardInput.extend({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<Ok> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.jobBoards)
        .set({
          name: args.name,
          url: args.url,
          profileUrl: args.profileUrl,
          domain: args.domain,
          notes: args.notes,
          updatedAt: new Date(),
        })
        .where(eq(schema.jobBoards.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteJobBoard: defineAction({
    description: "Removes a job board or network entry.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<Ok> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.jobBoards).where(eq(schema.jobBoards.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
