import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type Hub = ApiResponse<typeof api, "getHub">;
type Application = Hub["applications"][number];
type Target = Hub["targets"][number];
type Task = Hub["tasks"][number];
type Interview = Hub["interviews"][number];
type DocEntry = Hub["documents"][number];
type Profile = Hub["profile"];
type CoverLetter = Hub["coverLetters"][number];
type Settings = Hub["settings"];
type JobBoard = Hub["jobBoards"][number];
type InterviewPrep = Hub["interviewPreps"][number];
type PrepQuestion = InterviewPrep["questions"][number];


type Tab = "today" | "applications" | "reports" | "targets" | "interviews" | "documents" | "settings";

const APP_STATUS_LABELS: Record<Application["status"], string> = {
  saved: "Saved",
  applied: "Applied",
  interviewing: "Interviewing",
  offer: "Offer",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

const TARGET_STATUS_LABELS: Record<Target["status"], string> = {
  watching: "Watching",
  researching: "Researching",
  contacted: "Contacted",
  applied: "Applied",
  not_interested: "Not interested",
};

const FORMAT_LABELS: Record<Interview["format"], string> = {
  phone: "Phone",
  video: "Video",
  in_person: "In person",
  panel: "Panel",
  assessment: "Assessment",
  other: "Other",
};

const DOC_KIND_LABELS: Record<DocEntry["kind"], string> = {
  cv: "CV / résumé",
  cover_letter: "Cover letter",
  selection_criteria: "Selection criteria",
  reference: "Reference",
  portfolio: "Portfolio",
  other: "Other",
};

const PRIORITY_LABELS: Record<Application["priority"], string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

const REJECTION_METHOD_LABELS: Record<string, string> = {
  "": "Not recorded",
  seek_email: "Job board email — unlikely to progress",
  direct_email: "Email from employer / recruiter",
  phone: "Phone call",
  portal: "Employer portal / application system",
  letter: "Letter",
  in_person: "In person",
  no_response: "No response — assumed closed",
  other: "Other",
};

const REJECTION_METHOD_OPTIONS = [
  { value: "", label: "How were you told? — choose…" },
  { value: "seek_email", label: "Job board email — unlikely to progress" },
  { value: "direct_email", label: "Email from employer / recruiter" },
  { value: "phone", label: "Phone call" },
  { value: "portal", label: "Employer portal / application system" },
  { value: "letter", label: "Letter" },
  { value: "in_person", label: "In person" },
  { value: "no_response", label: "No response — assumed closed" },
  { value: "other", label: "Other" },
] as const;

function rejectionMethodLabel(method: string): string {
  return REJECTION_METHOD_LABELS[method] ?? method;
}

function todayStr(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function fmtDate(s: string | null): string {
  if (!s) return "";
  const d = new Date(`${s}T00:00:00`);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function fmtDateTime(s: string): string {
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function datePart(s: string): string {
  return s.slice(0, 10);
}

const inputCls =
  "w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base text-[var(--text)] placeholder:text-[var(--dim)]";
const labelCls = "block text-sm font-medium text-[var(--text)] mb-1";
const btnPrimary =
  "inline-flex items-center justify-center rounded-[var(--radius)] bg-[var(--action)] px-4 py-2 text-sm font-semibold text-[var(--action-text)] disabled:opacity-50";
const btnGhost =
  "inline-flex items-center justify-center rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--text)] disabled:opacity-50";
const btnDanger =
  "inline-flex items-center justify-center rounded-[var(--radius)] border border-[var(--danger)] px-3 py-2 text-sm font-medium text-[var(--danger)] disabled:opacity-50";

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <span className={labelCls}>{label}</span>
      {children}
    </div>
  );
}

function FormShell({
  title,
  error,
  onSubmit,
  onCancel,
  submitLabel,
  pending,
  children,
}: {
  title: string;
  error: string | null;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
  submitLabel: string;
  pending: boolean;
  children: ReactNode;
}) {
  return (
    <form
      onSubmit={onSubmit}
      className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-alt)] p-4"
    >
      <h3 className="font-serif text-lg font-semibold text-[var(--text)]">
        {title}
      </h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">{children}</div>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-[var(--danger)]">
          {error}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="submit" className={btnPrimary} disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </button>
        <button type="button" className={btnGhost} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function StatusPill({ label, tone }: { label: string; tone: "accent" | "action" | "plain" }) {
  const cls =
    tone === "action"
      ? "bg-[var(--action)] text-[var(--action-text)]"
      : tone === "accent"
        ? "bg-[var(--accent)] text-[var(--accent-text)]"
        : "bg-[var(--surface-alt)] text-[var(--dim)]";
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}
    >
      {label}
    </span>
  );
}

function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-[var(--radius)] border border-dashed border-[var(--border)] px-4 py-6 text-center text-sm text-[var(--dim)]">
      {children}
    </p>
  );
}

/* ---------------- Applications ---------------- */

type RejectionMethod = "" | "seek_email" | "direct_email" | "phone" | "portal" | "letter" | "in_person" | "no_response" | "other";

type AppFormState = {
  company: string;
  role: string;
  location: string;
  url: string;
  salary: string;
  status: Application["status"];
  priority: Application["priority"];
  appliedDate: string;
  deadline: string;
  nextStep: string;
  nextStepDate: string;
  contactName: string;
  contactDetail: string;
  notes: string;
  jobDescription: string;
  rejectionDate: string;
  rejectionMethod: RejectionMethod;
  rejectionFeedback: string;
};

const emptyAppForm: AppFormState = {
  company: "",
  role: "",
  location: "",
  url: "",
  salary: "",
  status: "saved",
  priority: "medium",
  appliedDate: "",
  deadline: "",
  nextStep: "",
  nextStepDate: "",
  contactName: "",
  contactDetail: "",
  notes: "",
  jobDescription: "",
  rejectionDate: "",
  rejectionMethod: "",
  rejectionFeedback: "",
};

function appToForm(a: Application): AppFormState {
  return {
    company: a.company,
    role: a.role,
    location: a.location,
    url: a.url,
    salary: a.salary,
    status: a.status,
    priority: a.priority,
    appliedDate: a.applied_date ?? "",
    deadline: a.deadline ?? "",
    nextStep: a.next_step,
    nextStepDate: a.next_step_date ?? "",
    contactName: a.contact_name,
    contactDetail: a.contact_detail,
    notes: a.notes,
    jobDescription: a.job_description ?? "",
    rejectionDate: a.rejection_date ?? "",
    rejectionMethod: (a.rejection_method ?? "") as RejectionMethod,
    rejectionFeedback: a.rejection_feedback ?? "",
  };
}

function ApplicationForm({
  initial,
  editingId,
  onDone,
}: {
  initial: AppFormState;
  editingId: number | null;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [f, setF] = useState<AppFormState>(initial);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<AppFormState>) => setF((p) => ({ ...p, ...patch }));

  const save = useMutation({
    mutationFn: async () => {
      const isRejected = f.status === "rejected";
      const payload = {
        company: f.company,
        role: f.role,
        location: f.location,
        url: f.url,
        salary: f.salary,
        status: f.status,
        priority: f.priority,
        appliedDate: f.appliedDate || null,
        deadline: f.deadline || null,
        nextStep: f.nextStep,
        nextStepDate: f.nextStepDate || null,
        contactName: f.contactName,
        contactDetail: f.contactDetail,
        notes: f.notes,
        jobDescription: f.jobDescription,
        rejectionDate: isRejected ? (f.rejectionDate || null) : (f.rejectionDate || null),
        rejectionMethod: f.rejectionMethod,
        rejectionFeedback: f.rejectionFeedback,
      };
      return editingId
        ? await api.updateApplication({ ...payload, id: editingId })
        : await api.addApplication(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hub"] });
      onDone();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Save failed."),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!f.company.trim()) {
      setError("Company is required.");
      return;
    }
    if (!f.role.trim()) {
      setError("Role title is required.");
      return;
    }
    setError(null);
    save.mutate();
  };

  return (
    <FormShell
      title={editingId ? "Edit application" : "Add application"}
      error={error}
      onSubmit={submit}
      onCancel={onDone}
      submitLabel={editingId ? "Save changes" : "Save application"}
      pending={save.isPending}
    >
      <Field label="Company *">
        <input {...FIELDS.addApplication.company} className={inputCls} value={f.company} onChange={(e) => set({ company: e.target.value })} placeholder="Employer name" />
      </Field>
      <Field label="Role title *">
        <input {...FIELDS.addApplication.role} className={inputCls} value={f.role} onChange={(e) => set({ role: e.target.value })} placeholder="Job title" />
      </Field>
      <Field label="Status">
        <select aria-label="Application status" className={inputCls} value={f.status} onChange={(e) => set({ status: e.target.value as Application["status"] })}>
          {Object.entries(APP_STATUS_LABELS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
      </Field>
      <Field label="Priority">
        <select aria-label="Priority" className={inputCls} value={f.priority} onChange={(e) => set({ priority: e.target.value as Application["priority"] })}>
          {Object.entries(PRIORITY_LABELS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
      </Field>
      <Field label="Location">
        <input {...FIELDS.addApplication.location} className={inputCls} value={f.location} onChange={(e) => set({ location: e.target.value })} placeholder="City / remote" />
      </Field>
      <Field label="Salary / package">
        <input {...FIELDS.addApplication.salary} className={inputCls} value={f.salary} onChange={(e) => set({ salary: e.target.value })} placeholder="As advertised or discussed" />
      </Field>
      <Field label="Date applied">
        <input type="date" aria-label="Date applied" className={inputCls} value={f.appliedDate} onChange={(e) => set({ appliedDate: e.target.value })} />
      </Field>
      <Field label="Closing date / deadline">
        <input type="date" aria-label="Closing date or deadline" className={inputCls} value={f.deadline} onChange={(e) => set({ deadline: e.target.value })} />
      </Field>
      <Field label="Next step">
        <input {...FIELDS.addApplication.nextStep} className={inputCls} value={f.nextStep} onChange={(e) => set({ nextStep: e.target.value })} placeholder="e.g. Follow up with recruiter" />
      </Field>
      <Field label="Next step date">
        <input type="date" aria-label="Next step date" className={inputCls} value={f.nextStepDate} onChange={(e) => set({ nextStepDate: e.target.value })} />
      </Field>
      <Field label="Contact name">
        <input {...FIELDS.addApplication.contactName} className={inputCls} value={f.contactName} onChange={(e) => set({ contactName: e.target.value })} placeholder="Recruiter or hiring manager" />
      </Field>
      <Field label="Contact detail">
        <input {...FIELDS.addApplication.contactDetail} className={inputCls} value={f.contactDetail} onChange={(e) => set({ contactDetail: e.target.value })} placeholder="Phone or email" />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Job listing link">
          <input {...FIELDS.addApplication.url} type="url" className={inputCls} value={f.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://…" />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Job description / ad text — used to tailor your cover letter">
          <textarea {...FIELDS.addApplication.jobDescription} className={inputCls} rows={6} value={f.jobDescription} onChange={(e) => set({ jobDescription: e.target.value })} placeholder="Paste the full job ad here — duties, requirements, selection criteria. The cover letter writer uses this to match your experience to this exact job." />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Notes">
          <textarea {...FIELDS.addApplication.notes} className={inputCls} rows={3} value={f.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Anything worth remembering about this one" />
        </Field>
      </div>
      {f.status === "rejected" ? (
        <>
          <div className="sm:col-span-2 rounded-[var(--radius)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]">
            <strong>Rejection details</strong>
            <span className="block text-[var(--dim)]">Recording when and how you heard — and any feedback — builds a pattern that helps the next applications. Leave blank anything you weren't told.</span>
          </div>
          <Field label="Date you were rejected">
            <input type="date" aria-label="Rejection date" className={inputCls} value={f.rejectionDate} onChange={(e) => set({ rejectionDate: e.target.value })} />
          </Field>
          <Field label="How were you advised?">
            <select aria-label="How rejection was advised" className={inputCls} value={f.rejectionMethod} onChange={(e) => set({ rejectionMethod: e.target.value as RejectionMethod })}>
              {REJECTION_METHOD_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Feedback / reason given — and what you'd do differently">
              <textarea {...FIELDS.addApplication.rejectionFeedback} className={inputCls} rows={4} value={f.rejectionFeedback} onChange={(e) => set({ rejectionFeedback: e.target.value })} placeholder={"Paste or summarise what they said, e.g. \"Job board email: unlikely to progress — no specific reason given.\"\nThen add your own read: over/under-qualified, missing licence or check, salary, experience gap — anything to watch next time."} />
            </Field>
          </div>
        </>
      ) : (
        <>
          <Field label="Rejection date (if rejected)">
            <input type="date" aria-label="Rejection date" className={inputCls} value={f.rejectionDate} onChange={(e) => set({ rejectionDate: e.target.value })} />
          </Field>
          <Field label="How were you advised of rejection?">
            <select aria-label="How rejection was advised" className={inputCls} value={f.rejectionMethod} onChange={(e) => set({ rejectionMethod: e.target.value as RejectionMethod })}>
              {REJECTION_METHOD_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Rejection feedback notes">
              <textarea {...FIELDS.addApplication.rejectionFeedback} className={inputCls} rows={3} value={f.rejectionFeedback} onChange={(e) => set({ rejectionFeedback: e.target.value })} placeholder="What they said, and your take on why — for future applications" />
            </Field>
          </div>
        </>
      )}
    </FormShell>
  );
}

function CoverLetterPanel({ app, letters, profile, onGoToProfile, openSignal = 0, highlightLetterId = null }: { app: Application; letters: CoverLetter[]; profile: Profile; onGoToProfile: () => void; openSignal?: number; highlightLetterId?: number | null }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  // A search result pointing at one of this application's letters opens
  // the panel so the letter itself can be scrolled to and highlighted.
  useEffect(() => {
    if (openSignal) setOpen(true);
  }, [openSignal]);
  const [jobDesc, setJobDesc] = useState(app.job_description ?? "");
  const [extraNotes, setExtraNotes] = useState("");
  const [tone, setTone] = useState<"professional" | "warm" | "concise">("professional");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [genError, setGenError] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualText, setManualText] = useState("");

  // keep jobDesc in sync when app updates and panel hasn't been edited
  const hasProfileMaterial = Boolean(
    (profile.resume_text && profile.resume_text.trim()) ||
    (profile.experience && profile.experience.trim()) ||
    (profile.strengths && profile.strengths.trim()) ||
    (profile.education && profile.education.trim())
  );

  const generate = useMutation({
    mutationFn: async () => await api.generateCoverLetter({ applicationId: app.id, jobDescription: jobDesc || undefined, tone, extraNotes }),
    onSuccess: (res) => {
      if (!res.ok) {
        // No Muse AI connection — say so plainly; nothing else breaks.
        setGenError(res.error);
        setOpen(true);
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["hub"] });
      setGenError(null);
      setOpen(true);
    },
    onError: (e) => setGenError(e instanceof Error ? e.message : "Could not generate the letter. Try again."),
  });

  const saveEdit = useMutation({
    mutationFn: async () => {
      const letter = letters.find((l) => l.id === editingId);
      return await api.saveCoverLetter({ id: editingId ?? undefined, applicationId: app.id, title: letter?.title ?? `Cover letter — ${app.role} at ${app.company}`, content: editText });
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["hub"] }); setEditingId(null); },
  });

  const saveManual = useMutation({
    mutationFn: async () =>
      await api.saveCoverLetter({ applicationId: app.id, title: `Cover letter — ${app.role} at ${app.company}`, content: manualText }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hub"] });
      setManualOpen(false);
      setManualText("");
    },
    onError: (e) => setGenError(e instanceof Error ? e.message : "Could not save the letter."),
  });

  const delLetter = useMutation({
    mutationFn: async (id: number) => await api.deleteCoverLetter({ id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["hub"] }),
  });

  const copyText = async (id: number, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopiedId(id); setTimeout(() => setCopiedId(null), 2000); } catch { /* clipboard may be unavailable */ }
  };

  const downloadText = (letter: CoverLetter) => {
    const blob = new Blob([letter.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${app.company} - ${app.role} - Cover Letter.txt`.replace(/[\\/:*?"<>|]/g, "-");
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mt-4 border-t border-[var(--border)] pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-[var(--text)]">Cover letter {letters.length ? `· ${letters.length} saved` : ""}</h4>
        <button type="button" className={btnGhost} onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? "Hide cover letter" : letters.length ? "View cover letter" : "Write cover letter"}
        </button>
      </div>

      {open ? (
        <div className="mt-3 grid gap-3">
          {!hasProfileMaterial ? (
            <div className="rounded-[var(--radius)] bg-[var(--surface-alt)] px-3 py-3 text-sm text-[var(--text)]">
              <p className="font-medium">Add your resume details first for a properly tailored letter.</p>
              <p className="mt-1 text-[var(--dim)]">The writer uses your experience, education, qualifications and resume text from your profile. Without them it can only use the job title.</p>
              <button type="button" className={`${btnPrimary} mt-2`} onClick={onGoToProfile}>Go to CV &amp; pitch — add resume details</button>
            </div>
          ) : null}

          <div>
            <span className={labelCls}>Job description for this role</span>
            <textarea {...FIELDS.generateCoverLetter.jobDescription} aria-label={`Job description for ${app.role} at ${app.company}`} className={inputCls} rows={5} value={jobDesc} onChange={(e) => setJobDesc(e.target.value)} placeholder="Paste the job ad here if you haven't already — the more detail, the better the match." />
            <p className="mt-1 text-xs text-[var(--dim)]">Saved with this application when you generate.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <span className={labelCls}>Tone</span>
              <select aria-label="Cover letter tone" className={inputCls} value={tone} onChange={(e) => setTone(e.target.value as typeof tone)}>
                <option value="professional">Professional</option>
                <option value="warm">Warm &amp; personable</option>
                <option value="concise">Concise &amp; direct</option>
              </select>
            </div>
            <div>
              <span className={labelCls}>Anything specific to mention? (optional)</span>
              <input {...FIELDS.generateCoverLetter.extraNotes} aria-label="Extra points for cover letter" className={inputCls} value={extraNotes} onChange={(e) => setExtraNotes(e.target.value)} placeholder="e.g. Referral, why this company" />
            </div>
          </div>

          {genError ? <p role="alert" className="text-sm text-[var(--danger)]">{genError}</p> : null}

          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnPrimary} disabled={generate.isPending} onClick={() => generate.mutate()}>
              {generate.isPending ? "Writing your letter…" : letters.length ? "Write a new version" : "Write my cover letter automatically"}
            </button>
            {generate.isPending ? <span className="self-center text-sm text-[var(--dim)]">Matching your resume, experience and education to this job — this takes a few seconds.</span> : null}
          </div>
          <p className="text-xs text-[var(--dim)]">Automatic letter writing is powered by Muse AI and needs a Muse AI connection. Without one, the hub will tell you — and you can still write and save a letter yourself below; tracking never depends on the AI connection.</p>

          {manualOpen ? (
            <div className="grid gap-2">
              <span className={labelCls}>Your cover letter</span>
              <textarea {...FIELDS.saveCoverLetter.content} aria-label={`Write a cover letter for ${app.role} at ${app.company}`} className={inputCls} rows={12} value={manualText} onChange={(e) => setManualText(e.target.value)} placeholder="Write or paste your letter here — it will be saved against this application." />
              <div className="flex flex-wrap gap-2">
                <button type="button" className={btnPrimary} disabled={saveManual.isPending || !manualText.trim()} onClick={() => saveManual.mutate()}>
                  {saveManual.isPending ? "Saving…" : "Save my letter"}
                </button>
                <button type="button" className={btnGhost} onClick={() => setManualOpen(false)}>Cancel</button>
              </div>
            </div>
          ) : (
            <div>
              <button type="button" className={btnGhost} onClick={() => setManualOpen(true)}>
                Write it myself instead
              </button>
            </div>
          )}

          {letters.length === 0 && !generate.isPending ? (
            <p className="text-sm text-[var(--dim)]">No cover letter saved for this application yet. Generate one and it will be stored here against this job, ready to view, edit and reuse.</p>
          ) : null}

          {letters.map((letter) => (
            <article
              key={letter.id}
              id={`letter-${letter.id}`}
              className={`scroll-mt-32 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-alt)] p-3 ${highlightLetterId === letter.id ? "ring-2 ring-[var(--action)]" : ""}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[var(--text)]">{letter.title}</p>
                <p className="text-xs text-[var(--dim)]">Saved {new Date(letter.updated_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</p>
              </div>
              {editingId === letter.id ? (
                <div className="mt-2 grid gap-2">
                  <textarea {...FIELDS.saveCoverLetter.content} aria-label={`Edit cover letter for ${app.role}`} className={inputCls} rows={16} value={editText} onChange={(e) => setEditText(e.target.value)} />
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={btnPrimary} disabled={saveEdit.isPending} onClick={() => saveEdit.mutate()}>{saveEdit.isPending ? "Saving…" : "Save edits"}</button>
                    <button type="button" className={btnGhost} onClick={() => setEditingId(null)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-[var(--radius)] bg-[var(--surface)] p-3 text-sm leading-relaxed text-[var(--text)]">{letter.content}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" className={btnGhost} onClick={() => copyText(letter.id, letter.content)}>{copiedId === letter.id ? "Copied ✓" : "Copy letter"}</button>
                    <button type="button" className={btnGhost} onClick={() => downloadText(letter)}>Download .txt</button>
                    <button type="button" className={btnGhost} onClick={() => { setEditingId(letter.id); setEditText(letter.content); }}>Edit letter</button>
                    <button type="button" className={btnDanger} disabled={delLetter.isPending} onClick={() => delLetter.mutate(letter.id)}>Delete</button>
                  </div>
                </>
              )}
            </article>
          ))}
        </div>
      ) : letters.length ? (
        <p className="mt-1 text-sm text-[var(--dim)]">Latest: {letters[0]?.title} — tap View to read, edit, copy or download it.</p>
      ) : null}
    </div>
  );
}

function RejectionPanel({ app, today }: { app: Application; today: string }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(app.rejection_date ?? "");
  const [method, setMethod] = useState(app.rejection_method ?? "");
  const [feedback, setFeedback] = useState(app.rejection_feedback ?? "");
  const [error, setError] = useState<string | null>(null);

  // Sync from server when app changes and panel is closed
  const hasDetails = Boolean(app.rejection_date || app.rejection_method || app.rejection_feedback);

  const save = useMutation({
    mutationFn: async () =>
      await api.recordRejection({
        id: app.id,
        rejectionDate: date || null,
        rejectionMethod: method as "" | "seek_email" | "direct_email" | "phone" | "portal" | "letter" | "in_person" | "no_response" | "other",
        rejectionFeedback: feedback,
      }),
    onSuccess: () => {
      setError(null);
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ["hub"] });
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't save rejection details."),
  });

  const openPanel = () => {
    setDate(app.rejection_date ?? today);
    setMethod(app.rejection_method ?? "");
    setFeedback(app.rejection_feedback ?? "");
    setError(null);
    setOpen(true);
  };

  if (app.status !== "rejected") return null;

  return (
    <div className="mt-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-alt)] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-[var(--text)]">Rejection — what happened</h4>
        {!open ? (
          <button type="button" className={btnGhost} onClick={openPanel}>
            {hasDetails ? "Edit details" : "Log date, how you heard & feedback"}
          </button>
        ) : null}
      </div>

      {!open ? (
        hasDetails ? (
          <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm text-[var(--text)] sm:grid-cols-2">
            {app.rejection_date ? (
              <div><dt className="inline text-[var(--dim)]">Date: </dt><dd className="inline">{fmtDate(app.rejection_date)}</dd></div>
            ) : null}
            {app.rejection_method ? (
              <div><dt className="inline text-[var(--dim)]">How advised: </dt><dd className="inline">{rejectionMethodLabel(app.rejection_method)}</dd></div>
            ) : null}
            {app.rejection_feedback ? (
              <div className="sm:col-span-2 mt-1">
                <dt className="text-[var(--dim)]">Feedback / notes</dt>
                <dd className="mt-0.5 whitespace-pre-wrap">{app.rejection_feedback}</dd>
              </div>
            ) : null}
          </dl>
        ) : (
          <p className="mt-1 text-sm text-[var(--dim)]">No details logged yet. Add the date, how you were told, and any feedback — it helps spot patterns for the next applications.</p>
        )
      ) : (
        <div className="mt-3 grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <span className={labelCls}>Date rejected</span>
              <input type="date" aria-label={`Rejection date for ${app.role} at ${app.company}`} className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <span className={labelCls}>How were you advised?</span>
              <select aria-label={`How rejection was advised for ${app.role} at ${app.company}`} className={inputCls} value={method} onChange={(e) => setMethod(e.target.value)}>
                {REJECTION_METHOD_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <span className={labelCls}>Feedback / reason — and your read on it</span>
            <textarea {...FIELDS.recordRejection.rejectionFeedback} aria-label={`Rejection feedback for ${app.role} at ${app.company}`} className={inputCls} rows={4} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder={"e.g. Job board email: \"unlikely to progress further\" — no specific reason given.\nMy read: possibly over-qualified on seniority, or missing a requirement they screened for."} />
            <p className="mt-1 text-xs text-[var(--dim)]">Quote what they actually said first, then add what you think it means for next time.</p>
          </div>
          {error ? <p role="alert" className="text-sm text-[var(--danger)]">{error}</p> : null}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnPrimary} disabled={save.isPending} onClick={() => save.mutate()}>
              {save.isPending ? "Saving…" : "Save rejection details"}
            </button>
            <button type="button" className={btnGhost} onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- Interview preparation ---------------- */

function InterviewDebriefEditor({ interview }: { interview: Interview }) {
  const queryClient = useQueryClient();
  const [text, setText] = useState(interview.debrief ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const save = useMutation({
    mutationFn: async () =>
      await api.updateInterview({
        id: interview.id,
        applicationId: interview.application_id,
        label: interview.label,
        scheduledAt: interview.scheduled_at,
        format: interview.format,
        withWhom: interview.with_whom,
        location: interview.location,
        prepNotes: interview.prep_notes,
        questions: interview.questions,
        outcome: interview.outcome,
        debrief: text,
      }),
    onSuccess: () => {
      setError(null);
      setSaved(true);
      queryClient.invalidateQueries({ queryKey: ["hub"] });
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't save the debrief."),
  });
  return (
    <div className="grid gap-2">
      <span className={labelCls}>
        Debrief — {interview.label || "interview"} ({fmtDateTime(interview.scheduled_at)})
      </span>
      <textarea
        {...FIELDS.updateInterview.debrief}
        aria-label={`Debrief for interview on ${interview.scheduled_at}`}
        className={inputCls}
        rows={3}
        value={text}
        onChange={(e) => { setText(e.target.value); setSaved(false); }}
        placeholder="Straight after the interview, while it's fresh: what went well, where you stumbled, questions that caught you out, what to practise before the next one."
      />
      {error ? <p role="alert" className="text-sm text-[var(--danger)]">{error}</p> : null}
      <div>
        <button type="button" className={btnGhost} disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Saving…" : saved ? "Debrief saved ✓" : "Save debrief"}
        </button>
      </div>
    </div>
  );
}

function PrepEditor({
  app,
  prep,
  interviews,
}: {
  app: Application;
  prep: InterviewPrep | undefined;
  interviews: Interview[];
}) {
  const queryClient = useQueryClient();
  const [requirements, setRequirements] = useState(prep?.role_requirements ?? "");
  const [anchorWords, setAnchorWords] = useState(prep?.anchor_words ?? "");
  const [questions, setQuestions] = useState<PrepQuestion[]>(prep?.questions ?? []);
  const [practiceNotes, setPracticeNotes] = useState(prep?.practice_notes ?? "");
  const [newQuestion, setNewQuestion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const anchors = anchorWords.split(",").map((w) => w.trim()).filter(Boolean);
  const answered = questions.filter((q) => q.answer.trim()).length;

  const save = useMutation({
    mutationFn: async () =>
      await api.saveInterviewPrep({
        applicationId: app.id,
        roleRequirements: requirements,
        anchorWords,
        questions: questions
          .map((q) => ({ question: q.question.trim(), answer: q.answer }))
          .filter((q) => q.question),
        practiceNotes,
      }),
    onSuccess: () => {
      setError(null);
      setNotice("Preparation saved.");
      queryClient.invalidateQueries({ queryKey: ["hub"] });
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't save your preparation."),
  });

  const generate = useMutation({
    mutationFn: async () => await api.generateInterviewPrep({ applicationId: app.id }),
    onSuccess: (res) => {
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setError(null);
      setRequirements(res.roleRequirements);
      setQuestions(res.questions);
      setNotice("Draft ready — edit the requirements, write your answers in your own words, then save.");
      queryClient.invalidateQueries({ queryKey: ["hub"] });
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't draft the preparation. Try again."),
  });

  const setQuestion = (i: number, patch: Partial<PrepQuestion>) =>
    setQuestions((qs) => qs.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const removeQuestion = (i: number) =>
    setQuestions((qs) => qs.filter((_, j) => j !== i));
  const addQuestion = () => {
    const q = newQuestion.trim();
    if (!q) return;
    setQuestions((qs) => [...qs, { question: q, answer: "" }]);
    setNewQuestion("");
  };

  return (
    <div className="mt-3 grid gap-4">
      {/* Role requirements */}
      <div>
        <span className={labelCls}>What this role asks for</span>
        <textarea
          {...FIELDS.saveInterviewPrep.roleRequirements}
          aria-label={`Role requirements for ${app.role} at ${app.company}`}
          className={inputCls}
          rows={6}
          value={requirements}
          onChange={(e) => setRequirements(e.target.value)}
          placeholder={"One requirement per line, in the employer's own terms — duties, skills, experience, qualifications. Draft it from the job description below, or write it yourself."}
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" className={btnPrimary} disabled={generate.isPending} onClick={() => generate.mutate()}>
            {generate.isPending ? "Drafting…" : "Draft requirements & questions from the job description"}
          </button>
          {generate.isPending ? <span className="text-sm text-[var(--dim)]">Reading the ad and your profile — a few seconds.</span> : null}
        </div>
        <p className="mt-1 text-xs text-[var(--dim)]">
          {app.job_description.trim()
            ? "Drafting is powered by Muse AI and needs a Muse AI connection; without one the hub will say so, and everything here still works by hand."
            : "Drafting needs the job description saved on this application (add it in the cover letter section or by editing the application). You can also write the requirements yourself."}
        </p>
      </div>

      {/* Likely questions & prepared answers */}
      <div>
        <span className={labelCls}>
          Likely questions &amp; your answers{questions.length ? ` — ${answered} of ${questions.length} answered` : ""}
        </span>
        {questions.length === 0 ? (
          <p className="text-sm text-[var(--dim)]">No questions yet. Draft them from the job description above, or add your own below — then write a short answer for each, in your own words, with a real example where you can.</p>
        ) : (
          <div className="grid gap-3">
            {questions.map((q, i) => (
              <div key={i} className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-alt)] p-3">
                <div className="flex items-start gap-2">
                  <input
                    aria-label={`Likely question ${i + 1} for ${app.role}`}
                    className={`${inputCls} font-medium`}
                    value={q.question}
                    maxLength={500}
                    onChange={(e) => setQuestion(i, { question: e.target.value })}
                  />
                  <button type="button" className={btnDanger} onClick={() => removeQuestion(i)} aria-label={`Remove question ${i + 1}`}>
                    Remove
                  </button>
                </div>
                <textarea
                  aria-label={`Your prepared answer to question ${i + 1}`}
                  className={`${inputCls} mt-2`}
                  rows={3}
                  value={q.answer}
                  maxLength={4000}
                  onChange={(e) => setQuestion(i, { answer: e.target.value })}
                  placeholder="Your answer — a real example beats a general claim. Situation, what you did, how it turned out."
                />
              </div>
            ))}
          </div>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          <input
            aria-label="Add your own likely question"
            className={`${inputCls} min-w-52 flex-1`}
            value={newQuestion}
            maxLength={500}
            onChange={(e) => setNewQuestion(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addQuestion(); } }}
            placeholder="Add a question you expect — e.g. Why do you want this role?"
          />
          <button type="button" className={btnGhost} onClick={addQuestion} disabled={!newQuestion.trim()}>
            Add question
          </button>
        </div>
      </div>

      {/* Anchor words */}
      <div>
        <span className={labelCls}>Anchor words</span>
        <input
          {...FIELDS.saveInterviewPrep.anchorWords}
          aria-label={`Anchor words for ${app.role} at ${app.company}`}
          className={inputCls}
          value={anchorWords}
          onChange={(e) => setAnchorWords(e.target.value)}
          placeholder="e.g. Calm, Numbers, Team, Results — a few short words, separated by commas"
        />
        <p className="mt-1 text-xs text-[var(--dim)]">Three to five short words that point to your strongest examples. When a question throws you, glance at an anchor word and tell that story.</p>
        {anchors.length ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {anchors.map((w, i) => (
              <StatusPill key={`${w}-${i}`} label={w} tone="accent" />
            ))}
          </div>
        ) : null}
      </div>

      {/* Practice run-through */}
      <div>
        <span className={labelCls}>Practice run-through</span>
        <textarea
          {...FIELDS.saveInterviewPrep.practiceNotes}
          aria-label={`Practice run-through notes for ${app.role} at ${app.company}`}
          className={inputCls}
          rows={4}
          value={practiceNotes}
          onChange={(e) => setPracticeNotes(e.target.value)}
          placeholder={"Do a run-through out loud — ideally timed, ideally to another person or a recording — then note it here: date, which questions you practised, where you stumbled, what to tighten."}
        />
      </div>

      {error ? <p role="alert" className="text-sm text-[var(--danger)]">{error}</p> : null}
      {notice && !error ? <p className="text-sm text-[var(--dim)]">{notice}</p> : null}
      <div>
        <button type="button" className={btnPrimary} disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Saving…" : "Save preparation"}
        </button>
      </div>

      {/* Debriefs against this application's interviews */}
      {interviews.length ? (
        <div className="grid gap-3 border-t border-[var(--border)] pt-3">
          <h5 className="text-sm font-semibold text-[var(--text)]">After the interview — debrief</h5>
          {interviews.map((iv) => (
            <InterviewDebriefEditor key={`${iv.id}-${iv.debrief}`} interview={iv} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function InterviewPrepPanel({
  app,
  prep,
  interviews,
  openSignal = 0,
  highlighted = false,
}: {
  app: Application;
  prep: InterviewPrep | undefined;
  interviews: Interview[];
  openSignal?: number;
  highlighted?: boolean;
}) {
  const [open, setOpen] = useState(app.status === "interviewing");

  // A search result pointing at this application's prep opens the panel
  // so the matching text is on screen when the card is scrolled to.
  useEffect(() => {
    if (openSignal) setOpen(true);
  }, [openSignal]);
  const answered = prep ? prep.questions.filter((q) => q.answer.trim()).length : 0;
  const hint = prep
    ? [
        prep.role_requirements.trim() ? "requirements noted" : null,
        prep.questions.length ? `${answered}/${prep.questions.length} answers ready` : null,
        prep.anchor_words.trim() ? "anchor words set" : null,
      ].filter(Boolean).join(" · ")
    : "";

  return (
    <div
      id={`prep-for-${app.id}`}
      className={`mt-4 scroll-mt-32 border-t border-[var(--border)] pt-4 ${highlighted ? "rounded-[var(--radius)] ring-2 ring-[var(--action)] ring-offset-4 ring-offset-[var(--surface)]" : ""}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-[var(--text)]">
          Interview preparation{hint ? ` · ${hint}` : ""}
        </h4>
        <button type="button" className={btnGhost} onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? "Hide preparation" : prep ? "Open preparation" : "Prepare for interview"}
        </button>
      </div>
      {open ? (
        <PrepEditor
          key={prep?.updated_at ?? "new"}
          app={app}
          prep={prep}
          interviews={interviews}
        />
      ) : !prep ? (
        <p className="mt-1 text-sm text-[var(--dim)]">Work through this role&apos;s requirements, likely questions with your answers, anchor words and a practice run — saved against this application, ready before you walk in.</p>
      ) : null}
    </div>
  );
}

function ApplicationCard({
  app,
  today,
  onEdit,
  coverLetters,
  profile,
  onGoToProfile,
  prep,
  interviews,
  highlighted = false,
  letterSignal = 0,
  prepSignal = 0,
  highlightLetterId = null,
  prepHighlighted = false,
}: {
  app: Application;
  today: string;
  onEdit: () => void;
  coverLetters: CoverLetter[];
  profile: Profile;
  onGoToProfile: () => void;
  prep: InterviewPrep | undefined;
  interviews: Interview[];
  highlighted?: boolean;
  letterSignal?: number;
  prepSignal?: number;
  highlightLetterId?: number | null;
  prepHighlighted?: boolean;
}) {
  const queryClient = useQueryClient();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const del = useMutation({
    mutationFn: () => api.deleteApplication({ id: app.id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["hub"] }),
  });
  const setStatus = useMutation({
    mutationFn: async (status: Application["status"]) =>
      await api.setApplicationStatus({
        id: app.id,
        status,
        appliedDate: status === "applied" && !app.applied_date ? today : null,
        rejectionDate: status === "rejected" && !app.rejection_date ? today : null,
      }),
    onSuccess: () => {
      setStatusError(null);
      queryClient.invalidateQueries({ queryKey: ["hub"] });
    },
    onError: (e) =>
      setStatusError(e instanceof Error ? e.message : "Couldn't change the status."),
  });
  const nextOverdue =
    app.next_step_date != null && app.next_step_date < today &&
    app.status !== "rejected" && app.status !== "withdrawn" && app.status !== "offer";

  return (
    <article
      id={`app-${app.id}`}
      className={`scroll-mt-32 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 ${highlighted ? "ring-2 ring-[var(--action)]" : ""}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-serif text-lg font-semibold leading-snug text-[var(--text)]">
            {app.role}
          </h3>
          <p className="text-sm text-[var(--dim)]">
            {app.company}
            {app.location ? ` · ${app.location}` : ""}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-1.5">
            <label className="text-xs font-medium text-[var(--dim)]" htmlFor={`status-${app.id}`}>
              Status
            </label>
            <select
              id={`status-${app.id}`}
              aria-label={`Status for ${app.role} at ${app.company}`}
              className="rounded-full border border-[var(--border)] bg-[var(--surface-alt)] px-2.5 py-1 text-xs font-semibold text-[var(--text)] disabled:opacity-50"
              value={app.status}
              disabled={setStatus.isPending}
              onChange={(e) => setStatus.mutate(e.target.value as Application["status"])}
            >
              {Object.entries(APP_STATUS_LABELS).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
            {app.priority === "high" ? <StatusPill label="High priority" tone="plain" /> : null}
          </div>
          {setStatus.isPending ? (
            <span className="text-xs text-[var(--dim)]">Saving…</span>
          ) : null}
          {statusError ? (
            <span role="alert" className="text-xs text-[var(--danger)]">{statusError}</span>
          ) : null}
        </div>
      </div>

      <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm text-[var(--text)] sm:grid-cols-2">
        {app.salary ? (
          <div><dt className="inline text-[var(--dim)]">Salary: </dt><dd className="inline">{app.salary}</dd></div>
        ) : null}
        {app.applied_date ? (
          <div><dt className="inline text-[var(--dim)]">Applied: </dt><dd className="inline">{fmtDate(app.applied_date)}</dd></div>
        ) : null}
        {app.deadline ? (
          <div><dt className="inline text-[var(--dim)]">Deadline: </dt><dd className="inline">{fmtDate(app.deadline)}</dd></div>
        ) : null}
        {app.contact_name ? (
          <div><dt className="inline text-[var(--dim)]">Contact: </dt><dd className="inline">{app.contact_name}{app.contact_detail ? ` — ${app.contact_detail}` : ""}</dd></div>
        ) : null}
        {app.status === "rejected" && app.rejection_date ? (
          <div><dt className="inline text-[var(--dim)]">Rejected: </dt><dd className="inline">{fmtDate(app.rejection_date)}</dd></div>
        ) : null}
        {app.status === "rejected" && app.rejection_method ? (
          <div><dt className="inline text-[var(--dim)]">Advised via: </dt><dd className="inline">{rejectionMethodLabel(app.rejection_method)}</dd></div>
        ) : null}
      </dl>

      {app.next_step ? (
        <p className={`mt-3 rounded-[var(--radius)] px-3 py-2 text-sm ${nextOverdue ? "bg-[var(--action)] font-medium text-[var(--action-text)]" : "bg-[var(--surface-alt)] text-[var(--text)]"}`}>
          Next: {app.next_step}
          {app.next_step_date ? ` — ${nextOverdue ? "was due " : ""}${fmtDate(app.next_step_date)}` : ""}
        </p>
      ) : null}

      {app.notes ? (
        <p className="mt-3 whitespace-pre-wrap text-sm text-[var(--text)]">{app.notes}</p>
      ) : null}

      {app.job_description ? (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-medium text-[var(--dim)]">Job description saved for this role</summary>
          <p className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap text-sm text-[var(--text)]">{app.job_description}</p>
        </details>
      ) : null}

      <RejectionPanel app={app} today={today} />

      <CoverLetterPanel app={app} letters={coverLetters} profile={profile} onGoToProfile={onGoToProfile} openSignal={letterSignal} highlightLetterId={highlightLetterId} />

      <InterviewPrepPanel app={app} prep={prep} interviews={interviews} openSignal={prepSignal} highlighted={prepHighlighted} />

      <div className="mt-4 flex flex-wrap gap-2">
        {app.url ? (
          <a href={app.url} target="_blank" rel="noreferrer" className={btnGhost}>
            Open listing
          </a>
        ) : null}
        <button type="button" className={btnGhost} onClick={onEdit}>
          Edit
        </button>
        {confirmingDelete ? (
          <>
            <button type="button" className={btnDanger} disabled={del.isPending} onClick={() => del.mutate()}>
              {del.isPending ? "Deleting…" : "Confirm delete"}
            </button>
            <button type="button" className={btnGhost} onClick={() => setConfirmingDelete(false)}>
              Keep it
            </button>
          </>
        ) : (
          <button type="button" className={btnDanger} onClick={() => setConfirmingDelete(true)}>
            Delete
          </button>
        )}
      </div>
    </article>
  );
}

/* ---------------- Targets ---------------- */

type TargetFormState = {
  company: string;
  website: string;
  careersUrl: string;
  location: string;
  industry: string;
  why: string;
  status: Target["status"];
  notes: string;
};

const emptyTargetForm: TargetFormState = {
  company: "",
  website: "",
  careersUrl: "",
  location: "",
  industry: "",
  why: "",
  status: "watching",
  notes: "",
};

function TargetForm({
  initial,
  editingId,
  onDone,
}: {
  initial: TargetFormState;
  editingId: number | null;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [f, setF] = useState<TargetFormState>(initial);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<TargetFormState>) => setF((p) => ({ ...p, ...patch }));

  const save = useMutation({
    mutationFn: async () =>
      editingId
        ? await api.updateTarget({ ...f, id: editingId })
        : await api.addTarget(f),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hub"] });
      onDone();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Save failed."),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!f.company.trim()) {
      setError("Employer name is required.");
      return;
    }
    setError(null);
    save.mutate();
  };

  return (
    <FormShell
      title={editingId ? "Edit target employer" : "Add target employer"}
      error={error}
      onSubmit={submit}
      onCancel={onDone}
      submitLabel={editingId ? "Save changes" : "Add employer"}
      pending={save.isPending}
    >
      <Field label="Employer *">
        <input {...FIELDS.addTarget.company} className={inputCls} value={f.company} onChange={(e) => set({ company: e.target.value })} placeholder="Company name" />
      </Field>
      <Field label="Status">
        <select aria-label="Target status" className={inputCls} value={f.status} onChange={(e) => set({ status: e.target.value as Target["status"] })}>
          {Object.entries(TARGET_STATUS_LABELS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
      </Field>
      <Field label="Location">
        <input {...FIELDS.addTarget.location} className={inputCls} value={f.location} onChange={(e) => set({ location: e.target.value })} />
      </Field>
      <Field label="Industry / type">
        <input {...FIELDS.addTarget.industry} className={inputCls} value={f.industry} onChange={(e) => set({ industry: e.target.value })} placeholder="e.g. Automotive, logistics, retail" />
      </Field>
      <Field label="Website">
        <input {...FIELDS.addTarget.website} type="url" className={inputCls} value={f.website} onChange={(e) => set({ website: e.target.value })} placeholder="https://…" />
      </Field>
      <Field label="Careers page">
        <input {...FIELDS.addTarget.careersUrl} type="url" className={inputCls} value={f.careersUrl} onChange={(e) => set({ careersUrl: e.target.value })} placeholder="https://…" />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Why this employer">
          <textarea {...FIELDS.addTarget.why} className={inputCls} rows={2} value={f.why} onChange={(e) => set({ why: e.target.value })} placeholder="What appeals, who you know there, what roles to watch for" />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Notes">
          <textarea {...FIELDS.addTarget.notes} className={inputCls} rows={2} value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
      </div>
    </FormShell>
  );
}

function TargetCard({ target, onEdit, highlighted = false }: { target: Target; onEdit: () => void; highlighted?: boolean }) {
  const queryClient = useQueryClient();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const del = useMutation({
    mutationFn: () => api.deleteTarget({ id: target.id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["hub"] }),
  });
  return (
    <article
      id={`target-${target.id}`}
      className={`scroll-mt-32 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 ${highlighted ? "ring-2 ring-[var(--action)]" : ""}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-serif text-lg font-semibold leading-snug text-[var(--text)]">{target.company}</h3>
          <p className="text-sm text-[var(--dim)]">
            {[target.location, target.industry].filter(Boolean).join(" · ")}
          </p>
        </div>
        <StatusPill label={TARGET_STATUS_LABELS[target.status]} tone="accent" />
      </div>
      {target.why ? <p className="mt-3 whitespace-pre-wrap text-sm text-[var(--text)]">{target.why}</p> : null}
      {target.notes ? <p className="mt-2 whitespace-pre-wrap text-sm text-[var(--dim)]">{target.notes}</p> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {target.careers_url ? (
          <a href={target.careers_url} target="_blank" rel="noreferrer" className={btnGhost}>Careers page</a>
        ) : null}
        {target.website ? (
          <a href={target.website} target="_blank" rel="noreferrer" className={btnGhost}>Website</a>
        ) : null}
        <button type="button" className={btnGhost} onClick={onEdit}>Edit</button>
        {confirmingDelete ? (
          <>
            <button type="button" className={btnDanger} disabled={del.isPending} onClick={() => del.mutate()}>
              {del.isPending ? "Deleting…" : "Confirm delete"}
            </button>
            <button type="button" className={btnGhost} onClick={() => setConfirmingDelete(false)}>Keep it</button>
          </>
        ) : (
          <button type="button" className={btnDanger} onClick={() => setConfirmingDelete(true)}>Delete</button>
        )}
      </div>
    </article>
  );
}

/* ---------------- Tasks ---------------- */

function TaskForm({
  applications,
  onDone,
}: {
  applications: Application[];
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [applicationId, setApplicationId] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () =>
      api.addTask({
        title,
        dueDate: dueDate || null,
        applicationId: applicationId ? Number(applicationId) : null,
        notes,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hub"] });
      onDone();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Save failed."),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Task is required.");
      return;
    }
    setError(null);
    save.mutate();
  };

  return (
    <FormShell
      title="Add follow-up"
      error={error}
      onSubmit={submit}
      onCancel={onDone}
      submitLabel="Save follow-up"
      pending={save.isPending}
    >
      <div className="sm:col-span-2">
        <Field label="Task *">
          <input {...FIELDS.addTask.title} className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Send thank-you email after interview" />
        </Field>
      </div>
      <Field label="Due date">
        <input type="date" aria-label="Task due date" className={inputCls} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
      </Field>
      <Field label="Linked application">
        <select aria-label="Linked application" className={inputCls} value={applicationId} onChange={(e) => setApplicationId(e.target.value)}>
          <option value="">None</option>
          {applications.map((a) => (
            <option key={a.id} value={a.id}>{a.role} — {a.company}</option>
          ))}
        </select>
      </Field>
      <div className="sm:col-span-2">
        <Field label="Notes">
          <textarea {...FIELDS.addTask.notes} className={inputCls} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>
    </FormShell>
  );
}

function TaskRow({
  task,
  applications,
  today,
}: {
  task: Task;
  applications: Application[];
  today: string;
}) {
  const queryClient = useQueryClient();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const toggle = useMutation({
    mutationFn: () => api.setTaskDone({ id: task.id, done: !task.done }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["hub"] }),
  });
  const del = useMutation({
    mutationFn: () => api.deleteTask({ id: task.id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["hub"] }),
  });
  const linked = task.application_id != null
    ? applications.find((a) => a.id === task.application_id)
    : undefined;
  const overdue = !task.done && task.due_date != null && task.due_date < today;

  return (
    <li className="flex items-start gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5">
      <input
        type="checkbox"
        aria-label={`Mark done: ${task.title}`}
        className="mt-1 h-5 w-5 shrink-0 accent-[#c75b26]"
        checked={task.done}
        onChange={() => toggle.mutate()}
      />
      <div className="min-w-0 flex-1">
        <p className={`text-sm ${task.done ? "text-[var(--dim)] line-through" : "text-[var(--text)]"}`}>
          {task.title}
        </p>
        <p className="text-xs text-[var(--dim)]">
          {task.due_date ? (
            <span className={overdue ? "font-semibold text-[var(--danger)]" : undefined}>
              {overdue ? "Overdue — " : "Due "}{fmtDate(task.due_date)}
            </span>
          ) : null}
          {linked ? <span>{task.due_date ? " · " : ""}{linked.role} at {linked.company}</span> : null}
        </p>
        {task.notes ? <p className="mt-1 whitespace-pre-wrap text-xs text-[var(--dim)]">{task.notes}</p> : null}
      </div>
      {confirmingDelete ? (
        <span className="flex shrink-0 gap-1">
          <button type="button" aria-label={`Confirm delete task: ${task.title}`} className="px-2 py-1 text-sm font-medium text-[var(--danger)]" disabled={del.isPending} onClick={() => del.mutate()}>
            Delete
          </button>
          <button type="button" aria-label={`Keep task: ${task.title}`} className="px-2 py-1 text-sm text-[var(--dim)]" onClick={() => setConfirmingDelete(false)}>
            Keep
          </button>
        </span>
      ) : (
        <button type="button" aria-label={`Delete task: ${task.title}`} className="shrink-0 px-2 py-1 text-sm text-[var(--dim)]" onClick={() => setConfirmingDelete(true)}>
          ✕
        </button>
      )}
    </li>
  );
}

/* ---------------- Interviews ---------------- */

type InterviewFormState = {
  applicationId: string;
  label: string;
  scheduledAt: string;
  format: Interview["format"];
  withWhom: string;
  location: string;
  prepNotes: string;
  questions: string;
  outcome: string;
  debrief: string;
};

const emptyInterviewForm: InterviewFormState = {
  applicationId: "",
  label: "",
  scheduledAt: "",
  format: "video",
  withWhom: "",
  location: "",
  prepNotes: "",
  questions: "",
  outcome: "",
  debrief: "",
};

function interviewToForm(iv: Interview): InterviewFormState {
  return {
    applicationId: iv.application_id != null ? String(iv.application_id) : "",
    label: iv.label,
    scheduledAt: iv.scheduled_at,
    format: iv.format,
    withWhom: iv.with_whom,
    location: iv.location,
    prepNotes: iv.prep_notes,
    questions: iv.questions,
    outcome: iv.outcome,
    debrief: iv.debrief ?? "",
  };
}

function InterviewForm({
  initial,
  editingId,
  applications,
  onDone,
}: {
  initial: InterviewFormState;
  editingId: number | null;
  applications: Application[];
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [f, setF] = useState<InterviewFormState>(initial);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<InterviewFormState>) => setF((p) => ({ ...p, ...patch }));

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        applicationId: f.applicationId ? Number(f.applicationId) : null,
        label: f.label,
        scheduledAt: f.scheduledAt,
        format: f.format,
        withWhom: f.withWhom,
        location: f.location,
        prepNotes: f.prepNotes,
        questions: f.questions,
        outcome: f.outcome,
        debrief: f.debrief,
      };
      return editingId
        ? await api.updateInterview({ ...payload, id: editingId })
        : await api.addInterview(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hub"] });
      onDone();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Save failed."),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!f.scheduledAt) {
      setError("Date and time are required.");
      return;
    }
    setError(null);
    save.mutate();
  };

  return (
    <FormShell
      title={editingId ? "Edit interview" : "Add interview"}
      error={error}
      onSubmit={submit}
      onCancel={onDone}
      submitLabel={editingId ? "Save changes" : "Save interview"}
      pending={save.isPending}
    >
      <Field label="Application">
        <select aria-label="Interview application" className={inputCls} value={f.applicationId} onChange={(e) => set({ applicationId: e.target.value })}>
          <option value="">Not linked</option>
          {applications.map((a) => (
            <option key={a.id} value={a.id}>{a.role} — {a.company}</option>
          ))}
        </select>
      </Field>
      <Field label="Round / label">
        <input {...FIELDS.addInterview.label} className={inputCls} value={f.label} onChange={(e) => set({ label: e.target.value })} placeholder="e.g. First interview, Final round" />
      </Field>
      <Field label="Date & time *">
        <input type="datetime-local" aria-label="Interview date and time" className={inputCls} value={f.scheduledAt} onChange={(e) => set({ scheduledAt: e.target.value })} />
      </Field>
      <Field label="Format">
        <select aria-label="Interview format" className={inputCls} value={f.format} onChange={(e) => set({ format: e.target.value as Interview["format"] })}>
          {Object.entries(FORMAT_LABELS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
      </Field>
      <Field label="With whom">
        <input {...FIELDS.addInterview.withWhom} className={inputCls} value={f.withWhom} onChange={(e) => set({ withWhom: e.target.value })} placeholder="Names / titles" />
      </Field>
      <Field label="Where / link">
        <input {...FIELDS.addInterview.location} className={inputCls} value={f.location} onChange={(e) => set({ location: e.target.value })} placeholder="Address or meeting link" />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Preparation notes">
          <textarea {...FIELDS.addInterview.prepNotes} className={inputCls} rows={4} value={f.prepNotes} onChange={(e) => set({ prepNotes: e.target.value })} placeholder="Points to make, examples to use, things to research" />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Questions to ask them">
          <textarea {...FIELDS.addInterview.questions} className={inputCls} rows={3} value={f.questions} onChange={(e) => set({ questions: e.target.value })} placeholder="One per line works well" />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Outcome">
          <textarea {...FIELDS.addInterview.outcome} className={inputCls} rows={3} value={f.outcome} onChange={(e) => set({ outcome: e.target.value })} placeholder="How it went, what they said, what happens next" />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Debrief — for next time">
          <textarea {...FIELDS.addInterview.debrief} className={inputCls} rows={3} value={f.debrief} onChange={(e) => set({ debrief: e.target.value })} placeholder="What you did well, where you stumbled, questions that caught you out, what to practise before the next one" />
        </Field>
      </div>
    </FormShell>
  );
}

function InterviewCard({
  interview,
  applications,
  onEdit,
  highlighted = false,
}: {
  interview: Interview;
  applications: Application[];
  onEdit: () => void;
  highlighted?: boolean;
}) {
  const queryClient = useQueryClient();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const del = useMutation({
    mutationFn: () => api.deleteInterview({ id: interview.id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["hub"] }),
  });
  const linked = interview.application_id != null
    ? applications.find((a) => a.id === interview.application_id)
    : undefined;

  return (
    <article
      id={`interview-${interview.id}`}
      className={`scroll-mt-32 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 ${highlighted ? "ring-2 ring-[var(--action)]" : ""}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-serif text-lg font-semibold leading-snug text-[var(--text)]">
            {linked ? `${linked.role} — ${linked.company}` : interview.label || "Interview"}
          </h3>
          <p className="text-sm text-[var(--dim)]">
            {fmtDateTime(interview.scheduled_at)} · {FORMAT_LABELS[interview.format]}
            {linked && interview.label ? ` · ${interview.label}` : ""}
          </p>
        </div>
      </div>
      <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm text-[var(--text)] sm:grid-cols-2">
        {interview.with_whom ? (
          <div><dt className="inline text-[var(--dim)]">With: </dt><dd className="inline">{interview.with_whom}</dd></div>
        ) : null}
        {interview.location ? (
          <div><dt className="inline text-[var(--dim)]">Where: </dt><dd className="inline">{interview.location}</dd></div>
        ) : null}
      </dl>
      {interview.prep_notes ? (
        <div className="mt-3">
          <h4 className="text-sm font-semibold text-[var(--text)]">Preparation</h4>
          <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--text)]">{interview.prep_notes}</p>
        </div>
      ) : null}
      {interview.questions ? (
        <div className="mt-3">
          <h4 className="text-sm font-semibold text-[var(--text)]">Questions to ask</h4>
          <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--text)]">{interview.questions}</p>
        </div>
      ) : null}
      {interview.outcome ? (
        <div className="mt-3">
          <h4 className="text-sm font-semibold text-[var(--text)]">Outcome</h4>
          <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--text)]">{interview.outcome}</p>
        </div>
      ) : null}
      {interview.debrief ? (
        <div className="mt-3">
          <h4 className="text-sm font-semibold text-[var(--text)]">Debrief</h4>
          <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--text)]">{interview.debrief}</p>
        </div>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={btnGhost} onClick={onEdit}>Edit</button>
        {confirmingDelete ? (
          <>
            <button type="button" className={btnDanger} disabled={del.isPending} onClick={() => del.mutate()}>
              {del.isPending ? "Deleting…" : "Confirm delete"}
            </button>
            <button type="button" className={btnGhost} onClick={() => setConfirmingDelete(false)}>Keep it</button>
          </>
        ) : (
          <button type="button" className={btnDanger} onClick={() => setConfirmingDelete(true)}>Delete</button>
        )}
      </div>
    </article>
  );
}

/* ---------------- Documents & profile ---------------- */

type DocFormState = {
  name: string;
  kind: DocEntry["kind"];
  versionLabel: string;
  updatedDate: string;
  link: string;
  notes: string;
};

const emptyDocForm: DocFormState = {
  name: "",
  kind: "cv",
  versionLabel: "",
  updatedDate: "",
  link: "",
  notes: "",
};

const SLOW_SAVE_MESSAGE =
  "Saving is taking too long. The list below has been refreshed — if the document is there, it saved. If not, please try again.";

function DocumentForm({
  initial,
  editingId,
  onDone,
}: {
  initial: DocFormState;
  editingId: number | null;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [f, setF] = useState<DocFormState>(initial);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<DocFormState>) => setF((p) => ({ ...p, ...patch }));

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name: f.name,
        kind: f.kind,
        versionLabel: f.versionLabel,
        updatedDate: f.updatedDate || null,
        link: f.link,
        notes: f.notes,
      };
      const call = editingId
        ? api.updateDocument({ ...payload, id: editingId })
        : api.addDocument(payload);
      // The save request has no built-in time limit, so a stalled
      // connection leaves this form sitting on "Saving…" indefinitely —
      // even when the document actually saved. Stop waiting after 20
      // seconds: refresh the list (a save that did go through shows up
      // there) and tell the user what happened instead of hanging.
      let timer: ReturnType<typeof setTimeout> | undefined;
      const tooSlow = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(SLOW_SAVE_MESSAGE)), 20000);
      });
      try {
        return await Promise.race([call, tooSlow]);
      } catch (e) {
        if (e instanceof Error && e.message === SLOW_SAVE_MESSAGE) {
          queryClient.invalidateQueries({ queryKey: ["hub"] });
        }
        throw e;
      } finally {
        clearTimeout(timer);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hub"] });
      onDone();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Save failed."),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) {
      setError("Document name is required.");
      return;
    }
    setError(null);
    save.mutate();
  };

  return (
    <FormShell
      title={editingId ? "Edit document" : "Add document"}
      error={error}
      onSubmit={submit}
      onCancel={onDone}
      submitLabel={editingId ? "Save changes" : "Save document"}
      pending={save.isPending}
    >
      <Field label="Name *">
        <input {...FIELDS.addDocument.name} className={inputCls} value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. CV — customer service version" />
      </Field>
      <Field label="Type">
        <select aria-label="Document type" className={inputCls} value={f.kind} onChange={(e) => set({ kind: e.target.value as DocEntry["kind"] })}>
          {Object.entries(DOC_KIND_LABELS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
      </Field>
      <Field label="Version">
        <input {...FIELDS.addDocument.versionLabel} className={inputCls} value={f.versionLabel} onChange={(e) => set({ versionLabel: e.target.value })} placeholder="e.g. v3, tailored for dealerships" />
      </Field>
      <Field label="Last updated">
        <input type="date" aria-label="Document last updated date" className={inputCls} value={f.updatedDate} onChange={(e) => set({ updatedDate: e.target.value })} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Link (Drive, Dropbox, etc.)">
          <input {...FIELDS.addDocument.link} type="url" className={inputCls} value={f.link} onChange={(e) => set({ link: e.target.value })} placeholder="https://…" />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Notes">
          <textarea {...FIELDS.addDocument.notes} className={inputCls} rows={2} value={f.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="What this version emphasises, where you've sent it" />
        </Field>
      </div>
    </FormShell>
  );
}

function ProfileForm({ profile, onDone }: { profile: Profile; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [f, setF] = useState({
    headline: profile.headline,
    targetRoles: profile.target_roles,
    locations: profile.locations,
    salaryNotes: profile.salary_notes,
    strengths: profile.strengths,
    pitch: profile.pitch,
    fullName: profile.full_name,
    contactEmail: profile.contact_email,
    phone: profile.phone,
    homeLocation: profile.home_location,
    education: profile.education,
    qualifications: profile.qualifications,
    experience: profile.experience,
    resumeText: profile.resume_text,
    skills: profile.skills,
  });
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<typeof f>) => setF((p) => ({ ...p, ...patch }));

  const save = useMutation({
    mutationFn: () => api.saveProfile(f),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hub"] });
      onDone();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Save failed."),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    save.mutate();
  };

  return (
    <FormShell
      title="Your profile — used for every cover letter"
      error={error}
      onSubmit={submit}
      onCancel={onDone}
      submitLabel="Save profile"
      pending={save.isPending}
    >
      <div className="sm:col-span-2 rounded-[var(--radius)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--dim)]">
        Fill this in once. When you tap “Write my cover letter” on any application, the hub matches these details — your resume, experience, education and qualifications — to that job's description.
      </div>
      <Field label="Full name (as it appears on letters)">
        <input {...FIELDS.saveProfile.fullName} className={inputCls} value={f.fullName} onChange={(e) => set({ fullName: e.target.value })} placeholder="e.g. Alex Morgan" />
      </Field>
      <Field label="Your location">
        <input {...FIELDS.saveProfile.homeLocation} className={inputCls} value={f.homeLocation} onChange={(e) => set({ homeLocation: e.target.value })} placeholder="City / suburb" />
      </Field>
      <Field label="Email for letters">
        <input {...FIELDS.saveProfile.contactEmail} type="email" className={inputCls} value={f.contactEmail} onChange={(e) => set({ contactEmail: e.target.value })} placeholder="you@example.com" />
      </Field>
      <Field label="Phone">
        <input {...FIELDS.saveProfile.phone} className={inputCls} value={f.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="Mobile" />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Headline">
          <input {...FIELDS.saveProfile.headline} className={inputCls} value={f.headline} onChange={(e) => set({ headline: e.target.value })} placeholder="One line: who you are and what you're after" />
        </Field>
      </div>
      <Field label="Target roles">
        <input {...FIELDS.saveProfile.targetRoles} className={inputCls} value={f.targetRoles} onChange={(e) => set({ targetRoles: e.target.value })} placeholder="Titles you're aiming for" />
      </Field>
      <Field label="Locations you'll work">
        <input {...FIELDS.saveProfile.locations} className={inputCls} value={f.locations} onChange={(e) => set({ locations: e.target.value })} placeholder="Where you'll work / remote" />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Education">
          <textarea {...FIELDS.saveProfile.education} className={inputCls} rows={3} value={f.education} onChange={(e) => set({ education: e.target.value })} placeholder={"e.g.\nBachelor of Business — Example University, 2019\n…one qualification per line, with institution and year"} />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Qualifications & credentials">
          <textarea {...FIELDS.saveProfile.qualifications} className={inputCls} rows={3} value={f.qualifications} onChange={(e) => set({ qualifications: e.target.value })} placeholder={"e.g.\nDriver licence — Class C\nFirst aid certificate\nLicences, tickets, clearances, memberships…"} />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Experience summary — roles, employers, dates, achievements">
          <textarea {...FIELDS.saveProfile.experience} className={inputCls} rows={6} value={f.experience} onChange={(e) => set({ experience: e.target.value })} placeholder={"e.g.\nCustomer Service Officer, Example Council — Jan 2022 to present: …\nAdministration Assistant, Example Logistics — Jun 2019 to Dec 2021: …\nOne role per line or paragraph, with dates and what you actually did."} />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Skills">
          <textarea {...FIELDS.saveProfile.skills} className={inputCls} rows={3} value={f.skills} onChange={(e) => set({ skills: e.target.value })} placeholder="Systems, tools and capabilities — e.g. Microsoft 365, complaint handling, data entry, rostering, team leadership…" />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Paste your full resume text here">
          <textarea {...FIELDS.saveProfile.resumeText} className={inputCls} rows={8} value={f.resumeText} onChange={(e) => set({ resumeText: e.target.value })} placeholder="Paste the whole resume — the cover letter writer reads this to pull the exact experience that fits each job. The more complete, the better the letter." />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Salary notes">
          <textarea {...FIELDS.saveProfile.salaryNotes} className={inputCls} rows={2} value={f.salaryNotes} onChange={(e) => set({ salaryNotes: e.target.value })} placeholder="Your range, must-haves, what you'd flex on" />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Key strengths & proof points">
          <textarea {...FIELDS.saveProfile.strengths} className={inputCls} rows={4} value={f.strengths} onChange={(e) => set({ strengths: e.target.value })} placeholder="Results and experience you can point to in an interview" />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Short pitch">
          <textarea {...FIELDS.saveProfile.pitch} className={inputCls} rows={4} value={f.pitch} onChange={(e) => set({ pitch: e.target.value })} placeholder="Your answer to “tell me about yourself”" />
        </Field>
      </div>
    </FormShell>
  );
}

/* ---------------- Reports ---------------- */

function daysBetween(a: string, b: string): number {
  const da = new Date(`${a}T00:00:00`).getTime();
  const db = new Date(`${b}T00:00:00`).getTime();
  if (Number.isNaN(da) || Number.isNaN(db)) return 0;
  return Math.round((db - da) / 86400000);
}

function pct(part: number, whole: number): string {
  if (whole <= 0) return "—";
  return `${Math.round((part / whole) * 100)}%`;
}

/* ---- Analytics helpers — everything below is worked out live from the
   tracked applications, notes, salaries and the user's own settings
   (salary floor, focus locations, sweet-spot keywords, job boards), so
   it stays true as the search moves and works for any job seeker. ---- */

function formatMoney(n: number): string {
  return `$${Math.round(n).toLocaleString("en-AU")}`;
}

function salaryLineLabel(salaryMin: number | null): string {
  return salaryMin != null ? `the ${formatMoney(salaryMin)} line` : "your salary line";
}

function parseSalaryRange(
  salary: string,
): { low: number; high: number } | null {
  const s = salary.trim();
  if (!s) return null;
  const lower = s.toLowerCase();
  const isHourly = /\/hr|\bper hour\b|\bhourly\b/.test(lower);
  // Pull every dollar figure, handling $79,898.21, $75k and $59K–$70K.
  const figures: number[] = [];
  const re = /\$?\s*(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(k)?\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(lower)) !== null) {
    const raw = m[1];
    if (!raw) continue;
    let v = Number(raw.replace(/,/g, ""));
    if (Number.isNaN(v)) continue;
    if (m[2]) v *= 1000;
    // Skip years and small stray numbers that aren't pay.
    if (!isHourly && v < 1000) continue;
    if (v > 300000) continue;
    figures.push(v);
  }
  if (figures.length === 0) return null;
  let low = Math.min(...figures);
  let high = Math.max(...figures);
  if (isHourly) {
    // Convert an hourly rate to a rough full-time annual equivalent.
    if (low < 10 || low > 200) return null;
    low = Math.round(low * 38 * 52);
    high = Math.round(high * 38 * 52);
    return { low, high };
  }
  if (low < 20000) return null;
  return { low, high };
}

function parseSalaryLow(salary: string): number | null {
  return parseSalaryRange(salary)?.low ?? null;
}

type AppCategory = string;

/** Group an application by area. A matched target employer's industry
 *  (from the user's own target list) wins; otherwise broad sector
 *  keywords in the company/role decide; otherwise "Other". */
function categoryForApplication(
  app: Application,
  targets: Target[],
): AppCategory {
  const company = app.company.toLowerCase();
  const matched = targets.find(
    (t) =>
      t.company.toLowerCase() === company ||
      company.includes(t.company.toLowerCase().split(" (")[0] ?? "") ||
      t.company.toLowerCase().includes(company.split(" (")[0] ?? company),
  );
  if (matched?.industry.trim()) return matched.industry.trim();
  const hay = `${app.company} ${app.role}`.toLowerCase();
  if (/council|government|public service|department of|public sector/.test(hay))
    return "Government & public sector";
  if (/health|hospital|clinic|aged care|disability|community services|ndis/.test(hay))
    return "Health, care & community";
  if (/university|school|college|education|training/.test(hay)) return "Education";
  if (/software|technology|\bit\b|digital|customer success/.test(hay))
    return "Tech & digital";
  if (/transport|logistics|freight|warehouse|construction|manufacturing/.test(hay))
    return "Transport, construction & ops";
  if (/retail|hospitality|hotel|restaurant|tourism/.test(hay))
    return "Retail & hospitality";
  if (/automotive|motor|vehicle|parts/.test(hay)) return "Automotive";
  if (/finance|bank|insurance|accounting|legal/.test(hay))
    return "Finance, insurance & professional";
  return "Other";
}

/** Which channel an application came through, read from the listing URL
 *  against the user's own job boards list (name + domain), with generic
 *  fallbacks for employer portals and direct email. */
function channelForApplication(app: Application, boards: JobBoard[]): string {
  const url = app.url.toLowerCase();
  const notes = `${app.notes} ${app.job_description}`.toLowerCase();
  for (const b of boards) {
    const domain = b.domain.trim().toLowerCase();
    if (domain && url.includes(domain)) return b.name;
  }
  for (const b of boards) {
    const name = b.name.trim().toLowerCase();
    if (name && notes.includes(name)) return b.name;
  }
  if (url.includes("workday")) return "Workday";
  if (url) return "Employer / other link";
  if (
    notes.includes("apply by email") ||
    notes.includes("apply route is email") ||
    notes.includes("emailed")
  )
    return "Direct email";
  if (notes.includes("portal")) return "Employer portal";
  return "Not recorded";
}

const GAP_THEMES: { label: string; pattern: RegExp }[] = [
  {
    label: "Sector or industry experience",
    pattern: /sector experience|industry (experience|background)|no .* experience in|new industry|different industry/,
  },
  {
    label: "Finance, payroll & bookkeeping",
    pattern: /payroll|bookkeeping|accounts payable|accounts receivable|finance depth|xero|myob/,
  },
  {
    label: "Licence, ticket or check needed",
    pattern: /licence|license|ticket|blue card|working with children|wwcc|screening check|police check|cpr|first aid|immunisation|certification/,
  },
  {
    label: "Specific system or product knowledge",
    pattern: /product knowledge|system knowledge|software knowledge|no experience with|never used/,
  },
  {
    label: "No prior title in that exact role",
    pattern: /no prior .* title|no .* title|never done|no dedicated|no formal/,
  },
];

function gapThemesFor(app: Application, salaryMin: number | null): string[] {
  const hay = `${app.notes} ${app.rejection_feedback}`.toLowerCase();
  const found: string[] = [];
  for (const g of GAP_THEMES) if (g.pattern.test(hay)) found.push(g.label);
  // Salary as a reason is read from the salary itself, against the line
  // the user set in their preferences (no line set → no salary theme).
  const low = parseSalaryLow(app.salary);
  if (salaryMin != null && low != null && low < salaryMin)
    found.push(`Salary below ${salaryLineLabel(salaryMin)}`);
  if (/closed|expired|not actively hiring/.test(hay))
    found.push("Role closed, expired or not live");
  if (/part-time|contract rather|casual|term-time|rotating roster/.test(hay))
    found.push("Hours or contract type not a fit");
  return found;
}

function isExceptionalFlagged(app: Application): boolean {
  // Only the deliberate flag at the start of the notes counts — phrases
  // like "not exceptional — flag only if…" must not trigger it.
  return /(^|\n)\s*exceptional\s*—/.test(app.notes.toLowerCase());
}

function isSweetSpot(app: Application, keywordsCsv: string): boolean {
  // Judged from the role itself (title, employer, ad text) plus the
  // deliberate flags in the notes — not from background mentions, which
  // appear in almost every note and would mark everything a sweet spot.
  const notes = app.notes.toLowerCase();
  if (notes.includes("sweet spot")) return true;
  if (isExceptionalFlagged(app)) return true;
  const keywords = keywordsCsv
    .split(",")
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);
  if (keywords.length === 0) return false;
  const hay = `${app.role} ${app.company} ${app.job_description}`.toLowerCase();
  return keywords.some((k) => hay.includes(k));
}

function BarRow({
  label,
  value,
  max,
  sub,
  tone = "accent",
}: {
  label: string;
  value: number;
  max: number;
  sub?: string;
  tone?: "accent" | "action";
}) {
  const width = max > 0 ? Math.max((value / max) * 100, value > 0 ? 3 : 0) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-[var(--text)]">{label}</span>
        <span className="shrink-0 font-semibold text-[var(--text)]">
          {value}
          {sub ? <span className="ml-1.5 text-xs font-normal text-[var(--dim)]">{sub}</span> : null}
        </span>
      </div>
      <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-alt)]" role="img" aria-label={`${label}: ${value}`}>
        <div
          className={`h-full rounded-full ${tone === "action" ? "bg-[var(--action)]" : "bg-[var(--accent)]"}`}
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
}

function StatTile({ value, label, sub }: { value: string; label: string; sub?: string }) {
  return (
    <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5">
      <span className="block font-serif text-2xl font-bold leading-tight text-[var(--text)]">{value}</span>
      <span className="block text-xs font-medium text-[var(--dim)]">{label}</span>
      {sub ? <span className="mt-0.5 block text-xs text-[var(--dim)]">{sub}</span> : null}
    </div>
  );
}

function ReportCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
      <h3 className="font-serif text-lg font-semibold text-[var(--text)]">{title}</h3>
      <div className="mt-3 grid gap-3">{children}</div>
    </section>
  );
}

function ReportsSection({
  data,
  today,
  onViewStatus,
}: {
  data: Hub;
  today: string;
  onViewStatus: (status: string) => void;
}) {
  const [copied, setCopied] = useState(false);

  const r = useMemo(() => {
    const apps = data.applications;
    const total = apps.length;
    const byStatus = new Map<Application["status"], number>();
    for (const a of apps) byStatus.set(a.status, (byStatus.get(a.status) ?? 0) + 1);
    const count = (s: Application["status"]) => byStatus.get(s) ?? 0;

    const submittedApps = apps.filter(
      (a) =>
        a.applied_date != null ||
        a.status === "applied" ||
        a.status === "interviewing" ||
        a.status === "offer" ||
        a.status === "rejected",
    );
    const submitted = submittedApps.length;
    const responses = count("interviewing") + count("offer") + count("rejected");
    const activeCount = total - count("rejected") - count("withdrawn");

    // Weekly activity — applications submitted per week, last 8 weeks.
    const dayMs = 86400000;
    const todayDate = new Date(`${today}T00:00:00`);
    const monday = new Date(todayDate);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const weeks: { label: string; count: number }[] = [];
    for (let i = 7; i >= 0; i--) {
      const start = new Date(monday.getTime() - i * 7 * dayMs);
      const end = new Date(start.getTime() + 7 * dayMs);
      const c = submittedApps.filter((a) => {
        if (!a.applied_date) return false;
        const d = new Date(`${a.applied_date}T00:00:00`);
        return d >= start && d < end;
      }).length;
      weeks.push({
        label:
          i === 0
            ? "This week"
            : start.toLocaleDateString(undefined, { day: "numeric", month: "short" }),
        count: c,
      });
    }
    // Drop the empty weeks before the search started — only show from the
    // first week that actually has submissions (always keep "This week").
    const firstActive = weeks.findIndex((w) => w.count > 0);
    const displayWeeks =
      firstActive === -1 ? weeks.slice(-1) : weeks.slice(firstActive);
    const thisWeek = weeks[weeks.length - 1]?.count ?? 0;
    const thisMonth = submittedApps.filter(
      (a) => a.applied_date != null && a.applied_date.slice(0, 7) === today.slice(0, 7),
    ).length;

    // Rejections
    const rejected = apps.filter((a) => a.status === "rejected");
    const waits: number[] = [];
    for (const a of rejected) {
      if (a.applied_date && a.rejection_date) {
        const w = daysBetween(a.applied_date, a.rejection_date);
        if (w >= 0) waits.push(w);
      }
    }
    const avgWait =
      waits.length > 0 ? Math.round(waits.reduce((s, v) => s + v, 0) / waits.length) : null;
    const methodCounts = new Map<string, number>();
    for (const a of rejected) {
      const key = a.rejection_method || "";
      methodCounts.set(key, (methodCounts.get(key) ?? 0) + 1);
    }
    const methods = [...methodCounts.entries()]
      .map(([method, c]) => ({ method, label: rejectionMethodLabel(method), count: c }))
      .sort((a, b) => b.count - a.count);
    const withFeedback = rejected.filter((a) => a.rejection_feedback.trim()).length;
    const withMethod = rejected.filter((a) => a.rejection_method).length;
    const withDate = rejected.filter((a) => a.rejection_date).length;

    // Locations
    const locCounts = new Map<string, number>();
    for (const a of apps) {
      const key = a.location.trim();
      if (key) locCounts.set(key, (locCounts.get(key) ?? 0) + 1);
    }
    const locations = [...locCounts.entries()]
      .map(([label, c]) => ({ label, count: c }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    // Follow-through
    const tasksTotal = data.tasks.length;
    const tasksDone = data.tasks.filter((t) => t.done).length;
    const tasksOverdue = data.tasks.filter(
      (t) => !t.done && t.due_date != null && t.due_date < today,
    ).length;
    const appsWithLetter = new Set(data.coverLetters.map((cl) => cl.application_id));
    const submittedWithLetter = submittedApps.filter((a) => appsWithLetter.has(a.id)).length;

    const interviewsTotal = data.interviews.length;
    const interviewsUpcoming = data.interviews.filter(
      (iv) => datePart(iv.scheduled_at) >= today,
    ).length;
    const formatCounts = new Map<string, number>();
    for (const iv of data.interviews)
      formatCounts.set(iv.format, (formatCounts.get(iv.format) ?? 0) + 1);
    const formats = [...formatCounts.entries()]
      .map(([f, c]) => ({
        label: FORMAT_LABELS[f as Interview["format"]] ?? f,
        count: c,
      }))
      .sort((a, b) => b.count - a.count);

    const targetCounts = new Map<Target["status"], number>();
    for (const t of data.targets)
      targetCounts.set(t.status, (targetCounts.get(t.status) ?? 0) + 1);

    const soonLimit = new Date(todayDate.getTime() + 14 * dayMs);
    const soonStr = `${soonLimit.getFullYear()}-${String(soonLimit.getMonth() + 1).padStart(2, "0")}-${String(soonLimit.getDate()).padStart(2, "0")}`;
    const closingSoon = apps
      .filter(
        (a) =>
          a.status !== "rejected" &&
          a.status !== "withdrawn" &&
          a.deadline != null &&
          a.deadline >= today &&
          a.deadline <= soonStr,
      )
      .sort((a, b) => (a.deadline ?? "").localeCompare(b.deadline ?? ""));

    const goneQuiet = apps
      .filter(
        (a) =>
          a.status === "applied" &&
          a.applied_date != null &&
          daysBetween(a.applied_date, today) >= 14 &&
          !(a.next_step_date != null && a.next_step_date >= today),
      )
      .sort((a, b) => (a.applied_date ?? "").localeCompare(b.applied_date ?? ""));

    /* ---- Analytics ---- */
    // What you're applying for — category mix for submitted vs all tracked.
    type CatRow = {
      category: AppCategory;
      tracked: number;
      submitted: number;
      rejected: number;
      interviewing: number;
      withdrawn: number;
    };
    const catMap = new Map<AppCategory, CatRow>();
    const ensureCat = (c: AppCategory): CatRow => {
      let row = catMap.get(c);
      if (!row) {
        row = { category: c, tracked: 0, submitted: 0, rejected: 0, interviewing: 0, withdrawn: 0 };
        catMap.set(c, row);
      }
      return row;
    };
    const submittedIds = new Set(submittedApps.map((a) => a.id));
    for (const a of apps) {
      const row = ensureCat(categoryForApplication(a, data.targets));
      row.tracked += 1;
      if (submittedIds.has(a.id)) row.submitted += 1;
      if (a.status === "rejected") row.rejected += 1;
      if (a.status === "interviewing" || a.status === "offer") row.interviewing += 1;
      if (a.status === "withdrawn") row.withdrawn += 1;
    }
    const categories = [...catMap.values()].sort(
      (a, b) => b.submitted - a.submitted || b.tracked - a.tracked,
    );
    const topCategory = categories.find((c) => c.submitted > 0) ?? categories[0] ?? null;
    const maxCatSubmitted = Math.max(1, ...categories.map((c) => c.submitted));

    // Salary discipline against the line from the user's own settings.
    // A range that straddles the line is counted separately, not as
    // below it. No line set → no salary split is computed at all.
    const salaryMin = data.settings.salary_min;
    const salaryOf = (list: Application[]) =>
      list.map((a) => {
        const range = parseSalaryRange(a.salary);
        return { app: a, low: range?.low ?? null, high: range?.high ?? null };
      });
    const subSalary = salaryOf(submittedApps);
    const subStated = subSalary.filter((x) => x.low != null);
    const subAtOrAbove =
      salaryMin == null ? [] : subStated.filter((x) => (x.low ?? 0) >= salaryMin);
    const subStraddle =
      salaryMin == null
        ? []
        : subStated.filter(
            (x) => (x.low ?? 0) < salaryMin && (x.high ?? 0) >= salaryMin,
          );
    const subBelow =
      salaryMin == null ? [] : subStated.filter((x) => (x.high ?? 0) < salaryMin);
    const withdrawnApps = apps.filter((a) => a.status === "withdrawn");
    const wdSalary = salaryOf(withdrawnApps);
    const wdStated = wdSalary.filter((x) => x.low != null);
    const wdBelow =
      salaryMin == null ? [] : wdStated.filter((x) => (x.high ?? 0) < salaryMin);

    // Why roles were passed on — gap themes in the withdrawn notes.
    const gapCounts = new Map<string, number>();
    let withdrawnWithGapNote = 0;
    for (const a of withdrawnApps) {
      const themes = gapThemesFor(a, salaryMin);
      if (themes.length) withdrawnWithGapNote += 1;
      for (const t of themes) gapCounts.set(t, (gapCounts.get(t) ?? 0) + 1);
    }
    const gaps = [...gapCounts.entries()]
      .map(([label, c]) => ({ label, count: c }))
      .sort((a, b) => b.count - a.count);
    const maxGap = Math.max(1, ...gaps.map((g) => g.count));
    const topGap = gaps[0] ?? null;

    // How you're applying — channel, place, priority.
    const channelCounts = new Map<string, number>();
    for (const a of submittedApps) {
      const ch = channelForApplication(a, data.jobBoards);
      channelCounts.set(ch, (channelCounts.get(ch) ?? 0) + 1);
    }
    const channels = [...channelCounts.entries()]
      .map(([label, c]) => ({ label, count: c }))
      .sort((a, b) => b.count - a.count);
    const maxChannel = Math.max(1, ...channels.map((c) => c.count));
    const remoteSubmitted = submittedApps.filter((a) =>
      /remote/i.test(a.location),
    ).length;
    // Focus locations come from the user's own preferences (up to three
    // shown); each counts submitted applications in that place.
    const focusLocations = data.settings.preferred_locations
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3)
      .map((label) => ({
        label,
        count: submittedApps.filter((a) =>
          a.location.toLowerCase().includes(label.toLowerCase()),
        ).length,
      }));
    const priorityCounts = new Map<Application["priority"], number>();
    for (const a of submittedApps)
      priorityCounts.set(a.priority, (priorityCounts.get(a.priority) ?? 0) + 1);

    // Where the edge is — sweet-spot alignment, against the keywords
    // from the user's own settings.
    const sweetKeywords = data.settings.sweet_spot_keywords;
    const sweetSubmitted = submittedApps.filter((a) =>
      isSweetSpot(a, sweetKeywords),
    );
    const exceptionalSubmitted = submittedApps.filter(isExceptionalFlagged);

    // Timing — how long submitted roles have had to come back.
    const appliedDates = submittedApps
      .map((a) => a.applied_date)
      .filter((d): d is string => d != null)
      .sort();
    const earliestApplied = appliedDates[0] ?? null;
    const daysSearching = earliestApplied ? daysBetween(earliestApplied, today) : null;
    const stillWaiting = submittedApps.filter((a) => a.status === "applied").length;
    const withinWeek = submittedApps.filter(
      (a) => a.applied_date != null && daysBetween(a.applied_date, today) <= 7,
    ).length;

    // Plain-language reads, generated from the numbers above.
    const insights: string[] = [];
    if (submitted > 0 && count("interviewing") + count("offer") === 0) {
      insights.push(
        daysSearching != null && daysSearching <= 14
          ? `Too early for verdicts: the first application went in ${daysSearching} day${daysSearching === 1 ? "" : "s"} ago and ${stillWaiting} of ${submitted} submitted are still waiting to hear. No interviews yet says more about timing than about fit.`
          : `No interviews yet from ${submitted} submitted applications, with ${stillWaiting} still waiting to hear — worth watching, but outcomes are still landing.`,
      );
    }
    if (topCategory && topCategory.submitted > 0) {
      insights.push(
        `Your biggest block is ${topCategory.category} — ${topCategory.submitted} of ${submitted} submitted (${pct(topCategory.submitted, submitted)}). That is where most of your chances are concentrated, so news there matters more than anywhere else.`,
      );
    }
    if (salaryMin != null && subStated.length > 0) {
      insights.push(
        subBelow.length === 0
          ? `Salary discipline is holding on stated pay: ${subAtOrAbove.length} of ${subStated.length} submitted roles with a figure sit fully at or above ${salaryLineLabel(salaryMin)}${subStraddle.length ? `, and ${subStraddle.length} more straddle it (their range starts below and ends above)` : ""} — none sit wholly below it. ${submitted - subStated.length} submitted roles have no stated figure, so their pay is still to be confirmed.`
          : `Salary discipline: ${subAtOrAbove.length} of ${subStated.length} submitted roles with a stated figure sit at or above ${salaryLineLabel(salaryMin)}; ${subBelow.length} sit wholly below it — ${subBelow.map((x) => `${x.app.role} at ${x.app.company} (${x.app.salary})`).join("; ")}.`,
      );
    }
    if (salaryMin != null && wdBelow.length > 0) {
      insights.push(
        `Pay filtered the pass pile too: ${wdBelow.length} of the ${wdStated.length} passed-on roles with a stated figure were below ${salaryLineLabel(salaryMin)} — they were passed on, not applied for.`,
      );
    }
    if (topGap && withdrawnApps.length > 0) {
      insights.push(
        `The most common theme across the ${withdrawnApps.length} passed-on roles is “${topGap.label}” (${topGap.count} roles). If a theme keeps appearing, it is either worth closing — a check, a ticket or a short course — or worth screening out earlier, before time goes into a letter.`,
      );
    }
    if (sweetSubmitted.length > 0) {
      insights.push(
        `${sweetSubmitted.length} of ${submitted} submitted roles (${pct(sweetSubmitted.length, submitted)}) match your sweet-spot keywords (${sweetKeywords}), including ${exceptionalSubmitted.length} flagged exceptional in your notes. That is where your edge is strongest.`,
      );
    }
    if (rejected.length > 0 && avgWait != null && avgWait <= 5) {
      insights.push(
        `Rejections so far have been fast — an average of ${avgWait} days from applying to hearing — which points to early screening (shortlists and keyword/requirement checks) rather than late-stage decisions.`,
      );
    }
    if (submitted > 0) {
      insights.push(
        `Cover letters are on ${submittedWithLetter} of ${submitted} submitted applications (${pct(submittedWithLetter, submitted)}). Tailored letters are your main lever at the screening stage, so any submitted role without one is the first thing to fix.`,
      );
    }

    const funnelMax = Math.max(total, 1);
    const maxWeek = Math.max(1, ...weeks.map((w) => w.count));
    const maxMethod = Math.max(1, ...methods.map((m) => m.count));
    const maxLoc = Math.max(1, ...locations.map((l) => l.count));

    return {
      total,
      count,
      submitted,
      responses,
      activeCount,
      weeks: displayWeeks,
      thisWeek,
      thisMonth,
      maxWeek,
      rejected,
      avgWait,
      waitsCount: waits.length,
      methods,
      maxMethod,
      withFeedback,
      withMethod,
      withDate,
      locations,
      maxLoc,
      tasksTotal,
      tasksDone,
      tasksOverdue,
      submittedWithLetter,
      interviewsTotal,
      interviewsUpcoming,
      formats,
      targetCounts,
      closingSoon,
      goneQuiet,
      funnelMax,
      coverLetterCount: data.coverLetters.length,
      targetTotal: data.targets.length,
      docCount: data.documents.length,
      categories,
      maxCatSubmitted,
      topCategory,
      subStatedCount: subStated.length,
      subAtOrAboveCount: subAtOrAbove.length,
      subStraddle,
      subBelow,
      wdStatedCount: wdStated.length,
      wdBelowCount: wdBelow.length,
      withdrawnApps,
      gaps,
      maxGap,
      withdrawnWithGapNote,
      channels,
      maxChannel,
      remoteSubmitted,
      focusLocations,
      salaryMin,
      sweetKeywords,
      priorityCounts,
      sweetSubmittedCount: sweetSubmitted.length,
      exceptionalSubmittedCount: exceptionalSubmitted.length,
      earliestApplied,
      daysSearching,
      stillWaiting,
      withinWeek,
      insights,
    };
  }, [data, today]);

  const summaryText = useMemo(() => {
    const lines: string[] = [];
    lines.push(`Job search summary — ${fmtDate(today)}`);
    lines.push("");
    lines.push(
      `Tracked: ${r.total} roles · Submitted: ${r.submitted} · Active: ${r.activeCount} · Saved (not yet applied): ${r.count("saved")}`,
    );
    lines.push(
      `Interviewing: ${r.count("interviewing")} · Offers: ${r.count("offer")} · Rejected: ${r.count("rejected")} · Withdrawn / passed on: ${r.count("withdrawn")}`,
    );
    lines.push(
      `Response rate: ${pct(r.responses, r.submitted)} of submitted applications have had an outcome or an interview · Interview/offer rate: ${pct(r.count("interviewing") + r.count("offer"), r.submitted)}`,
    );
    lines.push(
      `Applied this week: ${r.thisWeek} · Applied this month: ${r.thisMonth}`,
    );
    lines.push("");
    lines.push("Rejections");
    lines.push(
      `Rejection rate: ${pct(r.count("rejected"), r.submitted)} of submitted applications`,
    );
    if (r.avgWait != null)
      lines.push(`Average time from applying to hearing: ${r.avgWait} days (across ${r.waitsCount} rejections with both dates logged)`);
    for (const m of r.methods) lines.push(`- Heard via ${m.label}: ${m.count}`);
    lines.push(
      `Feedback logged on ${r.withFeedback} of ${r.rejected.length} rejections`,
    );
    lines.push("");
    lines.push("Follow-through");
    lines.push(
      `Follow-ups: ${r.tasksDone} of ${r.tasksTotal} done${r.tasksOverdue ? ` · ${r.tasksOverdue} overdue` : ""}`,
    );
    lines.push(
      `Cover letters: ${r.coverLetterCount} saved · ${r.submittedWithLetter} of ${r.submitted} submitted applications have one (${pct(r.submittedWithLetter, r.submitted)})`,
    );
    lines.push(
      `Interviews: ${r.interviewsTotal} logged · ${r.interviewsUpcoming} coming up`,
    );
    lines.push(
      `Target employers: ${r.targetTotal} on the watchlist · Documents on file: ${r.docCount}`,
    );
    lines.push("");
    lines.push("Analytics — what you're applying for");
    for (const c of r.categories) {
      if (c.tracked === 0) continue;
      lines.push(
        `- ${c.category}: ${c.submitted} submitted of ${c.tracked} tracked (${pct(c.submitted, r.submitted)} of all submitted) · ${c.rejected} rejected · ${c.interviewing} at interview/offer · ${c.withdrawn} passed on`,
      );
    }
    lines.push(
      r.sweetKeywords
        ? `Matching your sweet-spot keywords (${r.sweetKeywords}): ${r.sweetSubmittedCount} of ${r.submitted} submitted (${pct(r.sweetSubmittedCount, r.submitted)}) · Flagged exceptional in notes: ${r.exceptionalSubmittedCount}`
        : `Flagged exceptional in notes: ${r.exceptionalSubmittedCount} · No sweet-spot keywords set — add them in Settings to track your strongest-fit roles`,
    );
    lines.push("");
    if (r.salaryMin != null) {
      lines.push(`Analytics — salary & ${salaryLineLabel(r.salaryMin)}`);
      lines.push(
        `Submitted with a stated figure: ${r.subStatedCount} · At or above ${formatMoney(r.salaryMin)}: ${r.subAtOrAboveCount} · Straddling ${formatMoney(r.salaryMin)}: ${r.subStraddle.length} · Wholly below ${formatMoney(r.salaryMin)}: ${r.subBelow.length} · No figure stated: ${r.submitted - r.subStatedCount}`,
      );
      for (const x of r.subStraddle)
        lines.push(`- Straddles the line: ${x.app.role} — ${x.app.company} — ${x.app.salary}`);
      for (const x of r.subBelow)
        lines.push(`- Below the line: ${x.app.role} — ${x.app.company} — ${x.app.salary}`);
      lines.push(
        `Passed on with a stated figure: ${r.wdStatedCount} · Of those, below ${formatMoney(r.salaryMin)}: ${r.wdBelowCount}`,
      );
    } else {
      lines.push("Analytics — salary");
      lines.push(
        `No salary line set — add one in Settings and this section will check every stated figure against it. Submitted with a stated figure: ${r.subStatedCount} · No figure stated: ${r.submitted - r.subStatedCount}`,
      );
    }
    lines.push("");
    lines.push("Analytics — why roles were passed on");
    if (r.gaps.length) {
      for (const g of r.gaps) lines.push(`- ${g.label}: ${g.count} of ${r.withdrawnApps.length} passed-on roles`);
    } else {
      lines.push("No gap themes found in the passed-on notes yet.");
    }
    lines.push("");
    lines.push("Analytics — how you're applying");
    for (const ch of r.channels) lines.push(`- Via ${ch.label}: ${ch.count} submitted`);
    lines.push(
      `Place: ${r.focusLocations.map((f) => `${f.count} in ${f.label}`).join(" · ")}${r.focusLocations.length ? " · " : ""}${r.remoteSubmitted} remote submitted`,
    );
    lines.push(
      `Still waiting to hear: ${r.stillWaiting} of ${r.submitted} submitted · Applied in the last 7 days: ${r.withinWeek}${r.earliestApplied ? ` · First application: ${fmtDate(r.earliestApplied)} (${r.daysSearching} days ago)` : ""}`,
    );
    if (r.insights.length) {
      lines.push("");
      lines.push("What the analytics suggest");
      for (const s of r.insights) lines.push(`- ${s}`);
    }
    if (r.closingSoon.length) {
      lines.push("");
      lines.push("Closing in the next two weeks");
      for (const a of r.closingSoon)
        lines.push(`- ${a.role} — ${a.company} — closes ${fmtDate(a.deadline)}`);
    }
    if (r.goneQuiet.length) {
      lines.push("");
      lines.push("Applied 2+ weeks ago, no next step booked");
      for (const a of r.goneQuiet)
        lines.push(
          `- ${a.role} — ${a.company} — applied ${fmtDate(a.applied_date)} (${a.applied_date ? daysBetween(a.applied_date, today) : 0} days ago)`,
        );
    }
    if (r.rejected.length) {
      lines.push("");
      lines.push("Rejection detail");
      for (const a of r.rejected) {
        lines.push(
          `- ${a.role} — ${a.company}${a.rejection_date ? ` — rejected ${fmtDate(a.rejection_date)}` : ""}${a.rejection_method ? ` — ${rejectionMethodLabel(a.rejection_method)}` : ""}`,
        );
        if (a.rejection_feedback.trim())
          lines.push(`  Feedback: ${a.rejection_feedback.trim()}`);
      }
    }
    return lines.join("\n");
  }, [r, today]);

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard may be unavailable */
    }
  };

  const downloadSummary = () => {
    const blob = new Blob([summaryText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Job search summary - ${today}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (r.total === 0) {
    return (
      <section aria-label="Reports" className="mt-4">
        <EmptyNote>
          Nothing to report yet — once applications are tracked, this page totals them up:
          pipeline, outcomes, rejection patterns and follow-through, all in one summary.
        </EmptyNote>
      </section>
    );
  }

  const funnel: { status: Application["status"]; label: string }[] = [
    { status: "saved", label: "Saved — not yet applied" },
    { status: "applied", label: "Applied — waiting to hear" },
    { status: "interviewing", label: "Interviewing" },
    { status: "offer", label: "Offer" },
  ];

  return (
    <section aria-label="Reports" className="mt-4 grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-[var(--dim)]">
          The full picture, worked out from everything tracked in the hub — as at {fmtDate(today)}.
        </p>
        <div className="flex gap-2">
          <button type="button" className={btnGhost} onClick={copySummary}>
            {copied ? "Copied ✓" : "Copy summary"}
          </button>
          <button type="button" className={btnGhost} onClick={downloadSummary}>
            Download .txt
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Headline numbers">
        <StatTile value={String(r.total)} label="Roles tracked" />
        <StatTile value={String(r.submitted)} label="Applications submitted" sub={`${r.thisWeek} this week · ${r.thisMonth} this month`} />
        <StatTile value={pct(r.responses, r.submitted)} label="Response rate" sub={`${r.responses} of ${r.submitted} submitted have an outcome or interview`} />
        <StatTile value={pct(r.count("interviewing") + r.count("offer"), r.submitted)} label="Reached interview / offer" sub={`${r.count("interviewing") + r.count("offer")} of ${r.submitted} submitted`} />
        <StatTile value={String(r.count("offer"))} label="Offers" />
        <StatTile value={String(r.activeCount)} label="Still in play" sub={`${r.count("saved")} saved, not yet applied`} />
        <StatTile value={String(r.interviewsUpcoming)} label="Interviews coming up" sub={`${r.interviewsTotal} logged in total`} />
        <StatTile value={pct(r.count("rejected"), r.submitted)} label="Rejection rate" sub={`${r.count("rejected")} of ${r.submitted} submitted`} />
      </div>

      <ReportCard title="Pipeline — where everything stands">
        {funnel.map((f) => (
          <BarRow
            key={f.status}
            label={f.label}
            value={r.count(f.status)}
            max={r.funnelMax}
            sub={pct(r.count(f.status), r.total)}
          />
        ))}
        <div className="mt-1 grid gap-3 border-t border-[var(--border)] pt-3">
          <BarRow label="Rejected" value={r.count("rejected")} max={r.funnelMax} sub={pct(r.count("rejected"), r.total)} tone="action" />
          <BarRow label="Withdrawn / passed on" value={r.count("withdrawn")} max={r.funnelMax} sub={pct(r.count("withdrawn"), r.total)} tone="action" />
        </div>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(APP_STATUS_LABELS) as Application["status"][]).map((s) => (
            <button key={s} type="button" className={btnGhost} onClick={() => onViewStatus(s)}>
              View {APP_STATUS_LABELS[s].toLowerCase()} ({r.count(s)})
            </button>
          ))}
        </div>
      </ReportCard>

      <ReportCard title="Pace — applications submitted per week">
        {r.weeks.map((w) => (
          <BarRow key={w.label} label={w.label === "This week" ? "This week" : `Week of ${w.label}`} value={w.count} max={r.maxWeek} />
        ))}
        {r.submitted === 0 ? (
          <p className="text-sm text-[var(--dim)]">No applied dates recorded yet — the pace chart fills in as applications are marked applied with a date.</p>
        ) : null}
      </ReportCard>

      <div className="border-t-2 border-[var(--accent)] pt-1" aria-hidden="true" />
      <p className="-mt-2 text-sm text-[var(--dim)]">
        <strong className="text-[var(--text)]">Analytics</strong> — what the pattern of applications says about what you&apos;re applying for and how you&apos;re applying. Worked out live from the roles, salaries and notes tracked in the hub.
      </p>

      <ReportCard title="Analytics — what you're applying for">
        <p className="text-sm text-[var(--dim)]">
          Submitted applications by area. The area comes from the industry on your target list when an employer matches it, and from broad sector keywords in the company and role name otherwise.
        </p>
        {r.categories.filter((c) => c.submitted > 0).map((c) => (
          <BarRow key={c.category} label={c.category} value={c.submitted} max={r.maxCatSubmitted} sub={`${pct(c.submitted, r.submitted)} of submitted`} />
        ))}
        {r.submitted === 0 ? (
          <p className="text-sm text-[var(--dim)]">No submitted applications yet — the mix appears once applications are in.</p>
        ) : null}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-[var(--text)]">
            <thead>
              <tr className="border-b border-[var(--border)] text-xs text-[var(--dim)]">
                <th scope="col" className="py-2 pr-2 font-medium">Area</th>
                <th scope="col" className="py-2 pr-2 font-medium">Tracked</th>
                <th scope="col" className="py-2 pr-2 font-medium">Submitted</th>
                <th scope="col" className="py-2 pr-2 font-medium">Rejected</th>
                <th scope="col" className="py-2 font-medium">Passed on</th>
              </tr>
            </thead>
            <tbody>
              {r.categories.map((c) => (
                <tr key={c.category} className="border-b border-[var(--border)] last:border-0">
                  <td className="py-2 pr-2">{c.category}</td>
                  <td className="py-2 pr-2">{c.tracked}</td>
                  <td className="py-2 pr-2 font-semibold">{c.submitted}</td>
                  <td className="py-2 pr-2">{c.rejected}{c.submitted ? ` (${pct(c.rejected, c.submitted)})` : ""}</td>
                  <td className="py-2">{c.withdrawn}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-[var(--dim)]">
          Read the rejection share per area with care while numbers are small — one or two outcomes can swing a percentage. The mix itself is the useful signal for now.
        </p>
      </ReportCard>

      <ReportCard title="Analytics — where your edge is">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <StatTile value={String(r.sweetSubmittedCount)} label="Submitted matching your sweet spot" sub={`of ${r.submitted} submitted · ${pct(r.sweetSubmittedCount, r.submitted)}`} />
          <StatTile value={String(r.exceptionalSubmittedCount)} label="Flagged exceptional in your notes" sub="Marked “exceptional —” at the start of a note" />
          <StatTile value={r.daysSearching != null ? `${r.daysSearching} days` : "—"} label="Since first application" sub={r.earliestApplied ? `First applied ${fmtDate(r.earliestApplied)}` : "No applied dates yet"} />
        </div>
        {r.sweetKeywords ? (
          <>
            <BarRow label={`Sweet spot — ${r.sweetKeywords}`} value={r.sweetSubmittedCount} max={Math.max(r.submitted, 1)} sub={pct(r.sweetSubmittedCount, r.submitted)} />
            <BarRow label="Outside the sweet spot — stretching into a new area" value={r.submitted - r.sweetSubmittedCount} max={Math.max(r.submitted, 1)} sub={pct(r.submitted - r.sweetSubmittedCount, r.submitted)} tone="action" />
            <p className="text-sm text-[var(--dim)]">
              Sweet-spot roles match the keywords in your settings — the work your experience speaks to most directly. Stretch roles can work too, but they ask you to prove transfer, not just experience. Change the keywords any time in Settings.
            </p>
          </>
        ) : (
          <p className="text-sm text-[var(--dim)]">
            No sweet-spot keywords set yet. Add a few in Settings — the kinds of work your experience speaks to most directly, like “customer service, administration, logistics” — and this card will track how many of your applications sit in that zone.
          </p>
        )}
        <p className="text-sm text-[var(--text)]">
          <strong>{r.stillWaiting} of {r.submitted}</strong> submitted are still waiting to hear, and <strong>{r.withinWeek}</strong> were applied in the last 7 days — most outcomes haven&apos;t had time to land yet.
        </p>
      </ReportCard>

      <div className="grid gap-4 sm:grid-cols-2">
        <ReportCard title={r.salaryMin != null ? `Analytics — salary & ${salaryLineLabel(r.salaryMin)}` : "Analytics — salary"}>
          {r.salaryMin == null ? (
            <p className="text-sm text-[var(--dim)]">
              No salary line set yet. Add the lowest annual salary you&apos;d accept in Settings, and this card will check every stated figure against it — at or above, straddling, or wholly below.
            </p>
          ) : (
          <div className="grid grid-cols-2 gap-2">
            <StatTile value={String(r.subAtOrAboveCount)} label={`Submitted at or above ${formatMoney(r.salaryMin)}`} sub={`of ${r.subStatedCount} with a stated figure`} />
            <StatTile value={String(r.subBelow.length)} label={`Submitted wholly below ${formatMoney(r.salaryMin)}`} sub="with a stated figure" />
            <StatTile value={String(r.subStraddle.length)} label={`Submitted straddling ${formatMoney(r.salaryMin)}`} sub="Range starts below, ends above" />
            <StatTile value={String(r.submitted - r.subStatedCount)} label="Submitted with no figure stated" sub="Pay still to be confirmed" />
            <StatTile value={String(r.wdBelowCount)} label={`Passed on wholly below ${formatMoney(r.salaryMin)}`} sub={`of ${r.wdStatedCount} passed on with a figure`} />
          </div>
          )}
          {r.subStraddle.length ? (
            <ul className="grid gap-2">
              {r.subStraddle.map((x) => (
                <li key={x.app.id} className="rounded-[var(--radius)] bg-[var(--surface-alt)] px-3 py-2.5 text-sm text-[var(--text)]">
                  <strong>Straddles the line:</strong> {x.app.role} — {x.app.company}
                  <span className="block text-xs text-[var(--dim)]">{x.app.salary} · {APP_STATUS_LABELS[x.app.status]}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {r.subBelow.length ? (
            <ul className="grid gap-2">
              {r.subBelow.map((x) => (
                <li key={x.app.id} className="rounded-[var(--radius)] bg-[var(--surface-alt)] px-3 py-2.5 text-sm text-[var(--text)]">
                  <strong>{x.app.role}</strong> — {x.app.company}
                  <span className="block text-xs text-[var(--dim)]">{x.app.salary} · {APP_STATUS_LABELS[x.app.status]}</span>
                </li>
              ))}
            </ul>
          ) : r.subStatedCount > 0 && r.salaryMin != null ? (
            <p className="text-sm text-[var(--dim)]">No submitted role with a stated figure sits wholly below the line — the discipline is holding. Roles with no figure stated are the ones to check before offer stage.</p>
          ) : r.salaryMin != null ? (
            <p className="text-sm text-[var(--dim)]">No submitted role has a stated salary figure yet, so the check can&apos;t run — it starts working as soon as a figure is recorded.</p>
          ) : null}
          <p className="text-sm text-[var(--dim)]">
            Hourly rates are converted at 38 hours × 52 weeks to compare them with annual salaries. “Not stated”, award and enterprise-agreement wording counts as no figure.
          </p>
        </ReportCard>

        <ReportCard title="Analytics — how you're applying">
          <div>
            <h4 className="text-sm font-semibold text-[var(--text)]">Where applications went in</h4>
            <div className="mt-2 grid gap-3">
              {r.channels.length ? r.channels.map((ch) => (
                <BarRow key={ch.label} label={ch.label} value={ch.count} max={r.maxChannel} sub={pct(ch.count, r.submitted)} />
              )) : <p className="text-sm text-[var(--dim)]">No submitted applications yet.</p>}
            </div>
          </div>
          <div className="border-t border-[var(--border)] pt-3 grid gap-3">
            {r.focusLocations.map((f) => (
              <BarRow key={f.label} label={f.label} value={f.count} max={Math.max(r.submitted, 1)} sub={pct(f.count, r.submitted)} />
            ))}
            <BarRow label="Remote" value={r.remoteSubmitted} max={Math.max(r.submitted, 1)} sub={pct(r.remoteSubmitted, r.submitted)} />
            {r.focusLocations.length === 0 ? (
              <p className="text-sm text-[var(--dim)]">Add your preferred locations in Settings and this card will count how many applications land in each.</p>
            ) : null}
          </div>
          <div className="border-t border-[var(--border)] pt-3">
            <h4 className="text-sm font-semibold text-[var(--text)]">Priority mix of submitted roles</h4>
            <div className="mt-2 grid gap-3">
              {(["high", "medium", "low"] as const).map((p) => (
                <BarRow key={p} label={PRIORITY_LABELS[p]} value={r.priorityCounts.get(p) ?? 0} max={Math.max(r.submitted, 1)} sub={pct(r.priorityCounts.get(p) ?? 0, r.submitted)} />
              ))}
            </div>
          </div>
          <p className="text-sm text-[var(--dim)]">
            Channel is read from each listing link against the job boards in your settings, plus your notes (employer portal or direct email). If a channel dominates, its screening habits — keywords, knockout questions, salary bands — dominate your results too.
          </p>
        </ReportCard>
      </div>

      <ReportCard title="Analytics — why roles were passed on">
        {r.withdrawnApps.length === 0 ? (
          <p className="text-sm text-[var(--dim)]">No roles passed on yet. When you pass on a role, the honest-gap notes on it are grouped here so the recurring reasons stand out.</p>
        ) : r.gaps.length === 0 ? (
          <p className="text-sm text-[var(--dim)]">{r.withdrawnApps.length} roles passed on, but no gap themes were found in their notes. Adding an “honest gap” line when you pass on a role makes this analysis work.</p>
        ) : (
          <>
            <p className="text-sm text-[var(--dim)]">
              Themes counted from the notes on the {r.withdrawnApps.length} passed-on (withdrawn) roles — {r.withdrawnWithGapNote} of them name at least one theme. A role can count under more than one theme.
            </p>
            {r.gaps.map((g) => (
              <BarRow key={g.label} label={g.label} value={g.count} max={r.maxGap} sub={pct(g.count, r.withdrawnApps.length)} tone="action" />
            ))}
            <p className="text-sm text-[var(--text)]">
              The pattern to act on: if a theme keeps appearing — sector experience, finance depth, or a licence/check — it is either worth closing (a check or short course) or worth screening out earlier, before time goes into a letter.
            </p>
          </>
        )}
      </ReportCard>

      <ReportCard title="What the analytics suggest">
        {r.insights.length ? (
          <ul className="grid gap-2">
            {r.insights.map((s, i) => (
              <li key={i} className="rounded-[var(--radius)] bg-[var(--surface-alt)] px-3 py-2.5 text-sm leading-relaxed text-[var(--text)]">{s}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[var(--dim)]">Not enough tracked data yet for a read — add applications with dates, salaries and notes and this section will spell out what it means.</p>
        )}
        <p className="text-sm text-[var(--dim)]">
          These reads are generated from the numbers on this page only — your tracked roles, dates, salaries and notes. They update every time the hub data changes.
        </p>
      </ReportCard>

      <ReportCard title="Rejections & feedback">
        {r.rejected.length === 0 ? (
          <p className="text-sm text-[var(--dim)]">No rejections recorded yet. When one lands, log the date, how you heard and any feedback on the application — it will be analysed here.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <StatTile value={String(r.rejected.length)} label="Rejections" />
              <StatTile value={pct(r.count("rejected"), r.submitted)} label="Of submitted applications" />
              <StatTile value={r.avgWait != null ? `${r.avgWait} days` : "—"} label="Average time to hear" sub={r.avgWait != null ? `Across ${r.waitsCount} with both dates logged` : "Needs applied + rejection dates"} />
              <StatTile value={pct(r.withFeedback, r.rejected.length)} label="Have feedback logged" sub={`${r.withFeedback} of ${r.rejected.length}`} />
            </div>
            <div>
              <h4 className="text-sm font-semibold text-[var(--text)]">How you heard</h4>
              <div className="mt-2 grid gap-3">
                {r.methods.map((m) => (
                  <BarRow key={m.label} label={m.label} value={m.count} max={r.maxMethod} sub={pct(m.count, r.rejected.length)} tone="action" />
                ))}
              </div>
            </div>
            <p className="text-sm text-[var(--dim)]">
              Detail logged: date on {r.withDate} of {r.rejected.length} · how you heard on {r.withMethod} of {r.rejected.length} · feedback on {r.withFeedback} of {r.rejected.length}. The more complete the log, the clearer the pattern.
            </p>
            <ul className="grid gap-2">
              {r.rejected.map((a) => (
                <li key={a.id} className="rounded-[var(--radius)] bg-[var(--surface-alt)] px-3 py-2.5 text-sm text-[var(--text)]">
                  <strong>{a.role}</strong> — {a.company}
                  <span className="block text-xs text-[var(--dim)]">
                    {a.applied_date ? `Applied ${fmtDate(a.applied_date)}` : "Applied date not logged"}
                    {a.rejection_date ? ` · Rejected ${fmtDate(a.rejection_date)}` : " · Rejection date not logged"}
                    {a.applied_date && a.rejection_date ? ` · ${daysBetween(a.applied_date, a.rejection_date)} days` : ""}
                    {a.rejection_method ? ` · ${rejectionMethodLabel(a.rejection_method)}` : ""}
                  </span>
                  {a.rejection_feedback ? (
                    <span className="mt-1 block whitespace-pre-wrap">{a.rejection_feedback}</span>
                  ) : (
                    <span className="mt-1 block text-[var(--dim)]">No feedback logged for this one yet.</span>
                  )}
                </li>
              ))}
            </ul>
            <div>
              <button type="button" className={btnGhost} onClick={() => onViewStatus("rejected")}>
                Open the rejected applications
              </button>
            </div>
          </>
        )}
      </ReportCard>

      <div className="grid gap-4 sm:grid-cols-2">
        <ReportCard title="Follow-through">
          <BarRow label="Follow-ups done" value={r.tasksDone} max={Math.max(r.tasksTotal, 1)} sub={r.tasksTotal ? pct(r.tasksDone, r.tasksTotal) : undefined} />
          <BarRow label="Follow-ups still open" value={r.tasksTotal - r.tasksDone} max={Math.max(r.tasksTotal, 1)} />
          {r.tasksOverdue > 0 ? (
            <p className="text-sm font-medium text-[var(--danger)]">{r.tasksOverdue} follow-up{r.tasksOverdue === 1 ? " is" : "s are"} overdue — they are listed on the Today tab.</p>
          ) : (
            <p className="text-sm text-[var(--dim)]">No overdue follow-ups.</p>
          )}
          <div className="border-t border-[var(--border)] pt-3">
            <BarRow label="Submitted applications with a cover letter" value={r.submittedWithLetter} max={Math.max(r.submitted, 1)} sub={pct(r.submittedWithLetter, r.submitted)} />
            <p className="mt-2 text-sm text-[var(--dim)]">{r.coverLetterCount} cover letter{r.coverLetterCount === 1 ? "" : "s"} saved in total.</p>
          </div>
        </ReportCard>

        <ReportCard title="Interviews, targets & documents">
          <p className="text-sm text-[var(--text)]">
            <strong>{r.interviewsTotal}</strong> interview{r.interviewsTotal === 1 ? "" : "s"} logged · <strong>{r.interviewsUpcoming}</strong> coming up
          </p>
          {r.formats.length ? (
            <div className="grid gap-3">
              {r.formats.map((f) => (
                <BarRow key={f.label} label={f.label} value={f.count} max={Math.max(r.interviewsTotal, 1)} />
              ))}
            </div>
          ) : null}
          <div className="border-t border-[var(--border)] pt-3">
            <p className="text-sm font-semibold text-[var(--text)]">Target employers — {r.targetTotal} on the watchlist</p>
            <div className="mt-2 grid gap-3">
              {(Object.keys(TARGET_STATUS_LABELS) as Target["status"][])
                .filter((s) => (r.targetCounts.get(s) ?? 0) > 0)
                .map((s) => (
                  <BarRow key={s} label={TARGET_STATUS_LABELS[s]} value={r.targetCounts.get(s) ?? 0} max={Math.max(r.targetTotal, 1)} />
                ))}
            </div>
            {r.targetTotal === 0 ? <p className="mt-1 text-sm text-[var(--dim)]">No target employers yet.</p> : null}
          </div>
          <p className="text-sm text-[var(--dim)]">{r.docCount} document{r.docCount === 1 ? "" : "s"} listed under CV &amp; pitch.</p>
        </ReportCard>
      </div>

      {r.locations.length ? (
        <ReportCard title="Where you've applied">
          {r.locations.map((l) => (
            <BarRow key={l.label} label={l.label} value={l.count} max={r.maxLoc} sub={pct(l.count, r.total)} />
          ))}
        </ReportCard>
      ) : null}

      <ReportCard title="Needs a decision">
        <div>
          <h4 className="text-sm font-semibold text-[var(--text)]">Closing in the next two weeks</h4>
          {r.closingSoon.length ? (
            <ul className="mt-2 grid gap-2">
              {r.closingSoon.map((a) => (
                <li key={a.id} className="rounded-[var(--radius)] bg-[var(--surface-alt)] px-3 py-2.5 text-sm text-[var(--text)]">
                  <strong>{a.role}</strong> — {a.company}
                  <span className="block text-xs text-[var(--dim)]">Closes {fmtDate(a.deadline)} · {APP_STATUS_LABELS[a.status]}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-[var(--dim)]">No deadlines in the next two weeks.</p>
          )}
        </div>
        <div className="border-t border-[var(--border)] pt-3">
          <h4 className="text-sm font-semibold text-[var(--text)]">Gone quiet — applied 2+ weeks ago, no next step booked</h4>
          {r.goneQuiet.length ? (
            <ul className="mt-2 grid gap-2">
              {r.goneQuiet.map((a) => (
                <li key={a.id} className="rounded-[var(--radius)] bg-[var(--surface-alt)] px-3 py-2.5 text-sm text-[var(--text)]">
                  <strong>{a.role}</strong> — {a.company}
                  <span className="block text-xs text-[var(--dim)]">
                    Applied {fmtDate(a.applied_date)} — {a.applied_date ? daysBetween(a.applied_date, today) : 0} days ago
                    {a.next_step ? ` · Last noted step: ${a.next_step}` : " · No next step recorded"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-[var(--dim)]">Nothing has gone quiet — every application from 2+ weeks ago either has a next step booked or an outcome.</p>
          )}
        </div>
      </ReportCard>

      <ReportCard title="Full summary — copy or download">
        <p className="max-h-96 overflow-auto whitespace-pre-wrap rounded-[var(--radius)] bg-[var(--surface-alt)] p-3 text-sm leading-relaxed text-[var(--text)]">
          {summaryText}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnPrimary} onClick={copySummary}>
            {copied ? "Copied ✓" : "Copy summary"}
          </button>
          <button type="button" className={btnGhost} onClick={downloadSummary}>
            Download .txt
          </button>
        </div>
      </ReportCard>
    </section>
  );
}

/* ---------------- Job boards ---------------- */

type BoardFormState = {
  name: string;
  url: string;
  profileUrl: string;
  domain: string;
  notes: string;
};

const emptyBoardForm: BoardFormState = {
  name: "",
  url: "",
  profileUrl: "",
  domain: "",
  notes: "",
};

function domainFromUrl(url: string): string {
  const m = url.trim().toLowerCase().match(/^(?:https?:\/\/)?(?:www\.)?([^/]+)/);
  return m?.[1] ?? "";
}

function JobBoardsManager({ boards }: { boards: JobBoard[] }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<{ initial: BoardFormState; id: number | null } | null>(null);
  const [f, setF] = useState<BoardFormState>(emptyBoardForm);
  const [error, setError] = useState<string | null>(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<number | null>(null);
  const set = (patch: Partial<BoardFormState>) => setF((p) => ({ ...p, ...patch }));

  const openForm = (initial: BoardFormState, id: number | null) => {
    setF(initial);
    setForm({ initial, id });
    setError(null);
  };

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name: f.name,
        url: f.url,
        profileUrl: f.profileUrl,
        domain: f.domain.trim() || domainFromUrl(f.url),
        notes: f.notes,
      };
      return form?.id
        ? await api.updateJobBoard({ ...payload, id: form.id })
        : await api.addJobBoard(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hub"] });
      setForm(null);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Save failed."),
  });

  const del = useMutation({
    mutationFn: async (id: number) => await api.deleteJobBoard({ id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hub"] });
      setConfirmingDeleteId(null);
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) {
      setError("Give the board or network a name.");
      return;
    }
    setError(null);
    save.mutate();
  };

  return (
    <div>
      {boards.length === 0 && !form ? (
        <EmptyNote>No job boards yet. Add the sites and networks you actually search — Seek, LinkedIn, Indeed, a government jobs portal, an industry board, whatever fits your field.</EmptyNote>
      ) : (
        <ul className="grid gap-2">
          {boards.map((b) => (
            <li key={b.id} className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--text)]">{b.name}</p>
                  <p className="text-xs text-[var(--dim)]">
                    {b.domain ? `Matches links containing “${b.domain}” in reports` : "No domain set — add the site link so reports can match it"}
                  </p>
                  {b.notes ? <p className="mt-1 whitespace-pre-wrap text-xs text-[var(--dim)]">{b.notes}</p> : null}
                </div>
                <div className="flex shrink-0 flex-wrap gap-1">
                  {b.url ? (
                    <a href={b.url} target="_blank" rel="noreferrer" className={btnGhost}>Open board</a>
                  ) : null}
                  {b.profile_url ? (
                    <a href={b.profile_url} target="_blank" rel="noreferrer" className={btnGhost}>My profile</a>
                  ) : null}
                  <button
                    type="button"
                    className={btnGhost}
                    onClick={() =>
                      openForm(
                        { name: b.name, url: b.url, profileUrl: b.profile_url, domain: b.domain, notes: b.notes },
                        b.id,
                      )
                    }
                  >
                    Edit
                  </button>
                  {confirmingDeleteId === b.id ? (
                    <>
                      <button type="button" className={btnDanger} disabled={del.isPending} onClick={() => del.mutate(b.id)}>
                        {del.isPending ? "Deleting…" : "Confirm delete"}
                      </button>
                      <button type="button" className={btnGhost} onClick={() => setConfirmingDeleteId(null)}>Keep it</button>
                    </>
                  ) : (
                    <button type="button" className={btnDanger} onClick={() => setConfirmingDeleteId(b.id)}>Delete</button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {form ? (
        <form onSubmit={submit} className="mt-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-alt)] p-4">
          <h4 className="font-serif text-base font-semibold text-[var(--text)]">
            {form.id ? "Edit job board" : "Add job board"}
          </h4>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Name *">
              <input {...FIELDS.addJobBoard.name} className={inputCls} value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Seek, LinkedIn, Indeed" />
            </Field>
            <Field label="Website">
              <input {...FIELDS.addJobBoard.url} type="url" className={inputCls} value={f.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://…" />
            </Field>
            <Field label="Your profile link there">
              <input {...FIELDS.addJobBoard.profileUrl} type="url" className={inputCls} value={f.profileUrl} onChange={(e) => set({ profileUrl: e.target.value })} placeholder="https://… (optional)" />
            </Field>
            <Field label="Domain for report matching">
              <input {...FIELDS.addJobBoard.domain} className={inputCls} value={f.domain} onChange={(e) => set({ domain: e.target.value })} placeholder="e.g. seek.com — filled from the website if left blank" />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Notes">
                <textarea {...FIELDS.addJobBoard.notes} className={inputCls} rows={2} value={f.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Alerts you've set, search terms you use there…" />
              </Field>
            </div>
          </div>
          {error ? <p role="alert" className="mt-3 text-sm text-[var(--danger)]">{error}</p> : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="submit" className={btnPrimary} disabled={save.isPending}>
              {save.isPending ? "Saving…" : form.id ? "Save changes" : "Add board"}
            </button>
            <button type="button" className={btnGhost} onClick={() => setForm(null)}>Cancel</button>
          </div>
        </form>
      ) : (
        <div className="mt-3">
          <button type="button" className={btnPrimary} onClick={() => openForm(emptyBoardForm, null)}>
            Add job board
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------- Settings ---------------- */

const WORK_MODE_LABELS: Record<Settings["work_mode"], string> = {
  any: "Any — remote, hybrid or on-site",
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "On-site",
};

type PrefsFormState = {
  salaryMin: string;
  preferredLocations: string;
  jobTypes: string;
  workMode: Settings["work_mode"];
  sweetSpotKeywords: string;
};

function prefsFromSettings(s: Settings): PrefsFormState {
  return {
    salaryMin: s.salary_min != null ? String(s.salary_min) : "",
    preferredLocations: s.preferred_locations,
    jobTypes: s.job_types,
    workMode: s.work_mode,
    sweetSpotKeywords: s.sweet_spot_keywords,
  };
}

function prefsPayload(f: PrefsFormState) {
  const parsed = f.salaryMin.trim() === "" ? null : Number(f.salaryMin.replace(/[^0-9.]/g, ""));
  return {
    salaryMin: parsed != null && !Number.isNaN(parsed) && parsed > 0 ? Math.round(parsed) : null,
    preferredLocations: f.preferredLocations,
    jobTypes: f.jobTypes,
    workMode: f.workMode,
    sweetSpotKeywords: f.sweetSpotKeywords,
  };
}

function PreferencesFields({
  f,
  set,
}: {
  f: PrefsFormState;
  set: (patch: Partial<PrefsFormState>) => void;
}) {
  return (
    <>
      <Field label="Lowest salary you'd accept (per year)">
        <input {...FIELDS.saveSettings.salaryMin} inputMode="numeric" className={inputCls} value={f.salaryMin} onChange={(e) => set({ salaryMin: e.target.value })} placeholder="e.g. 70000 — leave blank for no line" />
      </Field>
      <Field label="Work arrangement">
        <select aria-label="Work arrangement" className={inputCls} value={f.workMode} onChange={(e) => set({ workMode: e.target.value as Settings["work_mode"] })}>
          {Object.entries(WORK_MODE_LABELS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
      </Field>
      <div className="sm:col-span-2">
        <Field label="Preferred locations">
          <input {...FIELDS.saveSettings.preferredLocations} className={inputCls} value={f.preferredLocations} onChange={(e) => set({ preferredLocations: e.target.value })} placeholder="Comma-separated — e.g. Brisbane, Gold Coast, Remote" />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Job types you'll consider">
          <input {...FIELDS.saveSettings.jobTypes} className={inputCls} value={f.jobTypes} onChange={(e) => set({ jobTypes: e.target.value })} placeholder="e.g. Full-time, permanent; part-time considered" />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Sweet-spot keywords — the work your experience speaks to most directly">
          <input {...FIELDS.saveSettings.sweetSpotKeywords} className={inputCls} value={f.sweetSpotKeywords} onChange={(e) => set({ sweetSpotKeywords: e.target.value })} placeholder="Comma-separated — e.g. customer service, administration, logistics" />
        </Field>
        <p className="mt-1 text-xs text-[var(--dim)]">Reports count an application as “sweet spot” when its role, employer or ad text mentions one of these.</p>
      </div>
    </>
  );
}

function SettingsSection({
  data,
  onRerunWizard,
}: {
  data: Hub;
  onRerunWizard: () => void;
}) {
  const queryClient = useQueryClient();
  const [f, setF] = useState<PrefsFormState>(() => prefsFromSettings(data.settings));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const set = (patch: Partial<PrefsFormState>) => {
    setF((p) => ({ ...p, ...patch }));
    setSaved(false);
  };

  const save = useMutation({
    mutationFn: async () =>
      await api.saveSettings({ ...prefsPayload(f), markSetupComplete: false }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hub"] });
      setSaved(true);
      setError(null);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Save failed."),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    save.mutate();
  };

  return (
    <section aria-label="Settings" className="mt-4 grid gap-6">
      <form onSubmit={submit} className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="font-serif text-xl font-semibold text-[var(--text)]">Search preferences</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          These drive the reports: the salary line your applications are checked against, the locations counted as “yours”, and the keywords that mark a role as your sweet spot.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <PreferencesFields f={f} set={set} />
        </div>
        {error ? <p role="alert" className="mt-3 text-sm text-[var(--danger)]">{error}</p> : null}
        {saved ? <p className="mt-3 text-sm text-[var(--text)]">Preferences saved.</p> : null}
        <div className="mt-4">
          <button type="submit" className={btnPrimary} disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save preferences"}
          </button>
        </div>
      </form>

      <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="font-serif text-xl font-semibold text-[var(--text)]">Job boards &amp; networks</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          The places you search. Reports match each application&apos;s listing link against these to show where your applications are going in.
        </p>
        <div className="mt-3">
          <JobBoardsManager boards={data.jobBoards} />
        </div>
      </div>

      <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="font-serif text-xl font-semibold text-[var(--text)]">Setup</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Run the first-time setup again — your details, boards, resume, targets and preferences — without losing anything you&apos;ve tracked.
        </p>
        <div className="mt-3">
          <button type="button" className={btnGhost} onClick={onRerunWizard}>
            Re-run the setup wizard
          </button>
        </div>
      </div>

      <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="font-serif text-xl font-semibold text-[var(--text)]">Muse AI connection</h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          The automatic cover letter writer is powered by Muse AI and needs a Muse AI connection to work. When this hub runs inside Muse, that connection is already there. Running standalone, connect Muse AI as described in the project README — without it, letter generation will say so plainly, and everything else (applications, interviews, documents, reports) keeps working on its own.
        </p>
      </div>
    </section>
  );
}

/* ---------------- Setup wizard ---------------- */

const WIZARD_STEPS = [
  "Your details",
  "Job boards",
  "Resume & documents",
  "Target employers",
  "Preferences",
] as const;

function profilePayloadFrom(
  profile: Profile,
  patch: Partial<{
    fullName: string;
    contactEmail: string;
    phone: string;
    homeLocation: string;
    resumeText: string;
  }>,
) {
  return {
    headline: profile.headline,
    targetRoles: profile.target_roles,
    locations: profile.locations,
    salaryNotes: profile.salary_notes,
    strengths: profile.strengths,
    pitch: profile.pitch,
    fullName: patch.fullName ?? profile.full_name,
    contactEmail: patch.contactEmail ?? profile.contact_email,
    phone: patch.phone ?? profile.phone,
    homeLocation: patch.homeLocation ?? profile.home_location,
    education: profile.education,
    qualifications: profile.qualifications,
    experience: profile.experience,
    resumeText: patch.resumeText ?? profile.resume_text,
    skills: profile.skills,
  };
}

function SetupWizard({ data, onDone }: { data: Hub; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Step 1 — details
  const [details, setDetails] = useState({
    fullName: data.profile.full_name,
    contactEmail: data.profile.contact_email,
    phone: data.profile.phone,
    homeLocation: data.profile.home_location,
  });
  const patchDetails = (patch: Partial<typeof details>) =>
    setDetails((p) => ({ ...p, ...patch }));

  // Step 3 — resume
  const [resumeText, setResumeText] = useState(data.profile.resume_text);
  const [docName, setDocName] = useState("");
  const [docLink, setDocLink] = useState("");
  const [docMsg, setDocMsg] = useState<string | null>(null);

  // Step 4 — one target employer at a time
  const [targetName, setTargetName] = useState("");
  const [targetWhy, setTargetWhy] = useState("");
  const [targetMsg, setTargetMsg] = useState<string | null>(null);

  // Step 5 — preferences
  const [prefs, setPrefs] = useState<PrefsFormState>(() =>
    prefsFromSettings(data.settings),
  );
  const patchPrefs = (patch: Partial<PrefsFormState>) =>
    setPrefs((p) => ({ ...p, ...patch }));

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["hub"] });

  const saveDetails = useMutation({
    mutationFn: async () =>
      await api.saveProfile(profilePayloadFrom(data.profile, details)),
    onSuccess: () => {
      invalidate();
      setError(null);
      setStep(1);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't save your details."),
  });

  const saveResume = useMutation({
    mutationFn: async () =>
      await api.saveProfile(profilePayloadFrom(data.profile, { resumeText })),
    onSuccess: () => {
      invalidate();
      setError(null);
      setStep(3);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't save your resume."),
  });

  const addDoc = useMutation({
    mutationFn: async () =>
      await api.addDocument({
        name: docName,
        kind: "cv",
        versionLabel: "",
        updatedDate: null,
        link: docLink,
        notes: "",
      }),
    onSuccess: () => {
      invalidate();
      setDocName("");
      setDocLink("");
      setDocMsg("Document added — it'll be listed under CV & pitch.");
    },
    onError: (e) => setDocMsg(e instanceof Error ? e.message : "Couldn't add the document."),
  });

  const addTargetQuick = useMutation({
    mutationFn: async () =>
      await api.addTarget({
        company: targetName,
        website: "",
        careersUrl: "",
        location: "",
        industry: "",
        why: targetWhy,
        status: "watching",
        notes: "",
      }),
    onSuccess: () => {
      invalidate();
      setTargetName("");
      setTargetWhy("");
      setTargetMsg("Employer added to your target list.");
    },
    onError: (e) => setTargetMsg(e instanceof Error ? e.message : "Couldn't add the employer."),
  });

  const finish = useMutation({
    mutationFn: async (withPrefs: boolean) =>
      await api.saveSettings({
        ...(withPrefs
          ? prefsPayload(prefs)
          : prefsPayload(prefsFromSettings(data.settings))),
        markSetupComplete: true,
      }),
    onSuccess: () => {
      invalidate();
      onDone();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't finish setup."),
  });

  const readResumeFile = (file: File) => {
    if (file.size > 200000) {
      setError("That file is too large to read as text — paste the resume text instead.");
      return;
    }
    file
      .text()
      .then((text) => {
        setResumeText(text.slice(0, 20000));
        setError(null);
      })
      .catch(() => setError("Couldn't read that file — paste the resume text instead."));
  };

  const lastStep = step === WIZARD_STEPS.length - 1;

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-16">
        <header className="pt-6">
          <h1 className="font-serif text-3xl font-bold text-[var(--text)]">
            Set up your job search hub
          </h1>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Five short steps to make this hub yours. Every step can be skipped — you can change all of it later in Settings.
          </p>
        </header>

        <ol aria-label="Setup progress" className="mt-5 flex flex-wrap gap-1.5">
          {WIZARD_STEPS.map((label, i) => (
            <li
              key={label}
              aria-current={i === step ? "step" : undefined}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                i === step
                  ? "bg-[var(--accent)] text-[var(--accent-text)]"
                  : i < step
                    ? "bg-[var(--surface)] text-[var(--text)] border border-[var(--border)]"
                    : "bg-[var(--surface-alt)] text-[var(--dim)]"
              }`}
            >
              {i + 1}. {label}
            </li>
          ))}
        </ol>

        <section className="mt-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4" aria-label={`Setup step ${step + 1}: ${WIZARD_STEPS[step]}`}>
          {step === 0 ? (
            <div>
              <h2 className="font-serif text-xl font-semibold text-[var(--text)]">Your details</h2>
              <p className="mt-1 text-sm text-[var(--dim)]">Used at the top of your cover letters and in your profile. Only what you&apos;re happy to share with employers.</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Full name (as it appears on letters)">
                  <input {...FIELDS.saveProfile.fullName} className={inputCls} value={details.fullName} onChange={(e) => patchDetails({ fullName: e.target.value })} placeholder="e.g. Alex Morgan" />
                </Field>
                <Field label="Your location">
                  <input {...FIELDS.saveProfile.homeLocation} className={inputCls} value={details.homeLocation} onChange={(e) => patchDetails({ homeLocation: e.target.value })} placeholder="City / suburb" />
                </Field>
                <Field label="Email for letters">
                  <input {...FIELDS.saveProfile.contactEmail} type="email" className={inputCls} value={details.contactEmail} onChange={(e) => patchDetails({ contactEmail: e.target.value })} placeholder="you@example.com" />
                </Field>
                <Field label="Phone">
                  <input {...FIELDS.saveProfile.phone} className={inputCls} value={details.phone} onChange={(e) => patchDetails({ phone: e.target.value })} placeholder="Mobile" />
                </Field>
              </div>
            </div>
          ) : null}

          {step === 1 ? (
            <div>
              <h2 className="font-serif text-xl font-semibold text-[var(--text)]">Job boards &amp; networks</h2>
              <p className="mt-1 text-sm text-[var(--dim)]">Where do you look for jobs? Add each board or network you use, with a link to your profile there if you have one. Reports use these to show where your applications are going in.</p>
              <div className="mt-3">
                <JobBoardsManager boards={data.jobBoards} />
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div>
              <h2 className="font-serif text-xl font-semibold text-[var(--text)]">Resume &amp; documents</h2>
              <p className="mt-1 text-sm text-[var(--dim)]">Paste your resume text — the cover letter writer matches it to each job. You can also pick a plain-text resume file (.txt or .md) to fill this in, and register document links (Drive, Dropbox, or a file path note) so you always send the current version.</p>
              <div className="mt-3 grid gap-3">
                <div>
                  <span className={labelCls}>Resume text</span>
                  <textarea {...FIELDS.saveProfile.resumeText} aria-label="Your resume text" className={inputCls} rows={8} value={resumeText} onChange={(e) => setResumeText(e.target.value)} placeholder="Paste your whole resume here…" />
                  <div className="mt-2">
                    <label className={btnGhost}>
                      Choose a text file instead
                      <input
                        type="file"
                        accept=".txt,.md,text/plain,text/markdown"
                        className="sr-only"
                        aria-label="Choose a plain-text resume file"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) readResumeFile(file);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                </div>
                <div className="rounded-[var(--radius)] bg-[var(--surface-alt)] p-3">
                  <p className="text-sm font-semibold text-[var(--text)]">Register a document</p>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    <Field label="Document name">
                      <input {...FIELDS.addDocument.name} className={inputCls} value={docName} onChange={(e) => setDocName(e.target.value)} placeholder="e.g. CV — general version" />
                    </Field>
                    <Field label="Link to the file">
                      <input {...FIELDS.addDocument.link} type="url" className={inputCls} value={docLink} onChange={(e) => setDocLink(e.target.value)} placeholder="https://…" />
                    </Field>
                  </div>
                  {docMsg ? <p className="mt-2 text-sm text-[var(--text)]">{docMsg}</p> : null}
                  <div className="mt-3">
                    <button
                      type="button"
                      className={btnGhost}
                      disabled={addDoc.isPending || !docName.trim()}
                      onClick={() => addDoc.mutate()}
                    >
                      {addDoc.isPending ? "Adding…" : "Add document"}
                    </button>
                  </div>
                  {data.documents.length ? (
                    <p className="mt-2 text-xs text-[var(--dim)]">{data.documents.length} document{data.documents.length === 1 ? "" : "s"} registered so far.</p>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div>
              <h2 className="font-serif text-xl font-semibold text-[var(--text)]">Target employers</h2>
              <p className="mt-1 text-sm text-[var(--dim)]">Employers you&apos;d like to work for, whether or not they&apos;re advertising. Add as many as you like now — or skip and build the list as you go.</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Employer">
                  <input {...FIELDS.addTarget.company} className={inputCls} value={targetName} onChange={(e) => setTargetName(e.target.value)} placeholder="Company name" />
                </Field>
                <Field label="Why this employer">
                  <input {...FIELDS.addTarget.why} className={inputCls} value={targetWhy} onChange={(e) => setTargetWhy(e.target.value)} placeholder="What appeals, who you know there…" />
                </Field>
              </div>
              {targetMsg ? <p className="mt-2 text-sm text-[var(--text)]">{targetMsg}</p> : null}
              <div className="mt-3">
                <button
                  type="button"
                  className={btnGhost}
                  disabled={addTargetQuick.isPending || !targetName.trim()}
                  onClick={() => addTargetQuick.mutate()}
                >
                  {addTargetQuick.isPending ? "Adding…" : "Add employer"}
                </button>
              </div>
              {data.targets.length ? (
                <ul className="mt-3 grid gap-1">
                  {data.targets.map((t) => (
                    <li key={t.id} className="text-sm text-[var(--text)]">
                      <strong>{t.company}</strong>
                      {t.why ? <span className="text-[var(--dim)]"> — {t.why}</span> : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {step === 4 ? (
            <div>
              <h2 className="font-serif text-xl font-semibold text-[var(--text)]">Preferences</h2>
              <p className="mt-1 text-sm text-[var(--dim)]">Your lines in the sand. Reports check every application against these — the salary floor, the places you&apos;ll work, and the keywords that mark a role as your sweet spot.</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <PreferencesFields f={prefs} set={patchPrefs} />
              </div>
            </div>
          ) : null}

          {error ? <p role="alert" className="mt-3 text-sm text-[var(--danger)]">{error}</p> : null}

          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-4">
            {step > 0 ? (
              <button type="button" className={btnGhost} onClick={() => { setError(null); setStep(step - 1); }}>
                Back
              </button>
            ) : null}
            {step === 0 ? (
              <button type="button" className={btnPrimary} disabled={saveDetails.isPending} onClick={() => saveDetails.mutate()}>
                {saveDetails.isPending ? "Saving…" : "Save & continue"}
              </button>
            ) : null}
            {step === 1 ? (
              <button type="button" className={btnPrimary} onClick={() => { setError(null); setStep(2); }}>
                Continue
              </button>
            ) : null}
            {step === 2 ? (
              <button type="button" className={btnPrimary} disabled={saveResume.isPending} onClick={() => saveResume.mutate()}>
                {saveResume.isPending ? "Saving…" : "Save & continue"}
              </button>
            ) : null}
            {step === 3 ? (
              <button type="button" className={btnPrimary} onClick={() => { setError(null); setStep(4); }}>
                Continue
              </button>
            ) : null}
            {lastStep ? (
              <button type="button" className={btnPrimary} disabled={finish.isPending} onClick={() => finish.mutate(true)}>
                {finish.isPending ? "Finishing…" : "Finish setup"}
              </button>
            ) : null}
            {!lastStep ? (
              <button
                type="button"
                className={btnGhost}
                onClick={() => { setError(null); setStep(step + 1); }}
              >
                Skip this step
              </button>
            ) : (
              <button type="button" className={btnGhost} disabled={finish.isPending} onClick={() => finish.mutate(false)}>
                Skip &amp; finish
              </button>
            )}
            {step === 0 ? (
              <button type="button" className="px-2 py-2 text-sm text-[var(--dim)] underline" disabled={finish.isPending} onClick={() => finish.mutate(false)}>
                Skip setup entirely
              </button>
            ) : null}
          </div>
        </section>

        <p className="mt-4 text-center text-xs text-[var(--dim)]">
          Step {step + 1} of {WIZARD_STEPS.length} · Nothing here is shared — it all stays in your hub.
        </p>
      </main>
    </div>
  );
}

/* ---------------- Main ---------------- */

/* ---------------- Search everything ---------------- */

/** One navigation request from a search result: which element to scroll
 *  to (with a fallback when the precise element renders later, e.g. a
 *  letter inside a panel that has to open first), which application the
 *  result belongs to, and which of its panels to open. `nonce` makes
 *  repeated taps on results for the same record re-trigger. */
type NavTarget = {
  elId: string;
  fallbackElId?: string;
  appId: number | null;
  panel: "letter" | "prep" | null;
  letterId: number | null;
  nonce: number;
};

type SearchResultItem = {
  key: string;
  title: string;
  context: string;
  snippet: string;
  term: string;
  tab: Tab;
  nav: Omit<NavTarget, "nonce">;
};

type SearchGroup = { label: string; results: SearchResultItem[] };

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Flattens whitespace, then cuts a window of text around the first
 *  occurrence of any search term so the match is visible in context. */
function snippetAround(text: string, terms: string[]): { snippet: string; term: string } {
  const flat = text.replace(/\s+/g, " ").trim();
  const lower = flat.toLowerCase();
  let idx = -1;
  let term = terms[0] ?? "";
  for (const t of terms) {
    const i = lower.indexOf(t);
    if (i >= 0 && (idx < 0 || i < idx)) {
      idx = i;
      term = t;
    }
  }
  if (idx < 0) return { snippet: flat.slice(0, 140), term: "" };
  const start = Math.max(0, idx - 50);
  const end = Math.min(flat.length, idx + term.length + 90);
  return {
    snippet: `${start > 0 ? "…" : ""}${flat.slice(start, end)}${end < flat.length ? "…" : ""}`,
    term,
  };
}

/** A record matches when every word of the query appears somewhere in
 *  its fields (case-insensitive substring — partial words match too).
 *  Returns the first field containing a term, for the snippet, or null. */
function matchFields(
  fields: { label: string; text: string }[],
  terms: string[],
): { label: string; text: string } | null {
  const usable = fields.filter((f) => f.text.trim());
  if (usable.length === 0) return null;
  const haystack = usable.map((f) => f.text.toLowerCase()).join("\n");
  if (!terms.every((t) => haystack.includes(t))) return null;
  return usable.find((f) => terms.some((t) => f.text.toLowerCase().includes(t))) ?? usable[0] ?? null;
}

const SEARCH_GROUP_CAP = 10;

function searchHub(data: Hub, rawQuery: string): SearchGroup[] {
  const terms = rawQuery.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];
  const appById = new Map(data.applications.map((a) => [a.id, a] as const));
  const groups: SearchGroup[] = [];

  const applications: SearchResultItem[] = [];
  for (const a of data.applications) {
    const hit = matchFields(
      [
        { label: "Employer", text: a.company },
        { label: "Role", text: a.role },
        { label: "Location", text: a.location },
        { label: "Status", text: `${a.status} ${APP_STATUS_LABELS[a.status]}` },
        { label: "Next step", text: a.next_step },
        { label: "Notes", text: a.notes },
        { label: "Contact", text: `${a.contact_name} ${a.contact_detail}` },
        { label: "Job description", text: a.job_description },
        { label: "Rejection feedback", text: a.rejection_feedback },
      ],
      terms,
    );
    if (!hit) continue;
    const { snippet, term } = snippetAround(hit.text, terms);
    applications.push({
      key: `app-${a.id}`,
      title: `${a.role} — ${a.company}`,
      context: `${APP_STATUS_LABELS[a.status]}${a.location ? ` · ${a.location}` : ""} · matched in ${hit.label.toLowerCase()}`,
      snippet,
      term,
      tab: "applications",
      nav: { elId: `app-${a.id}`, appId: a.id, panel: null, letterId: null },
    });
  }
  if (applications.length) groups.push({ label: "Applications", results: applications });

  const letters: SearchResultItem[] = [];
  for (const cl of data.coverLetters) {
    const hit = matchFields(
      [
        { label: "Title", text: cl.title },
        { label: "Letter text", text: cl.content },
      ],
      terms,
    );
    if (!hit) continue;
    const linked = cl.application_id != null ? appById.get(cl.application_id) : undefined;
    const { snippet, term } = snippetAround(hit.text, terms);
    letters.push({
      key: `letter-${cl.id}`,
      title: cl.title || (linked ? `Cover letter — ${linked.role} at ${linked.company}` : "Cover letter"),
      context: linked
        ? `For ${linked.role} at ${linked.company} · matched in ${hit.label.toLowerCase()}`
        : `Not linked to an application · matched in ${hit.label.toLowerCase()}`,
      snippet,
      term,
      tab: linked ? "applications" : "documents",
      nav: linked
        ? { elId: `letter-${cl.id}`, fallbackElId: `app-${linked.id}`, appId: linked.id, panel: "letter", letterId: cl.id }
        : { elId: "", appId: null, panel: null, letterId: null },
    });
  }
  if (letters.length) groups.push({ label: "Cover letters", results: letters });

  const documents: SearchResultItem[] = [];
  for (const d of data.documents) {
    const hit = matchFields(
      [
        { label: "Name", text: d.name },
        { label: "Kind", text: DOC_KIND_LABELS[d.kind] },
        { label: "Version", text: d.version_label },
        { label: "Notes", text: d.notes },
      ],
      terms,
    );
    if (!hit) continue;
    const { snippet, term } = snippetAround(hit.text, terms);
    documents.push({
      key: `doc-${d.id}`,
      title: d.name,
      context: `${DOC_KIND_LABELS[d.kind]}${d.version_label ? ` · ${d.version_label}` : ""} · matched in ${hit.label.toLowerCase()}`,
      snippet,
      term,
      tab: "documents",
      nav: { elId: `doc-${d.id}`, appId: null, panel: null, letterId: null },
    });
  }
  if (documents.length) groups.push({ label: "Documents", results: documents });

  const targets: SearchResultItem[] = [];
  for (const t of data.targets) {
    const hit = matchFields(
      [
        { label: "Employer", text: t.company },
        { label: "Why them", text: t.why },
        { label: "Notes", text: t.notes },
        { label: "Location", text: t.location },
        { label: "Industry", text: t.industry },
      ],
      terms,
    );
    if (!hit) continue;
    const { snippet, term } = snippetAround(hit.text, terms);
    targets.push({
      key: `target-${t.id}`,
      title: t.company,
      context: `${TARGET_STATUS_LABELS[t.status]}${t.location ? ` · ${t.location}` : ""} · matched in ${hit.label.toLowerCase()}`,
      snippet,
      term,
      tab: "targets",
      nav: { elId: `target-${t.id}`, appId: null, panel: null, letterId: null },
    });
  }
  if (targets.length) groups.push({ label: "Target employers", results: targets });

  const interviews: SearchResultItem[] = [];
  for (const iv of data.interviews) {
    const linked = iv.application_id != null ? appById.get(iv.application_id) : undefined;
    const hit = matchFields(
      [
        { label: "Label", text: iv.label },
        { label: "Role", text: linked ? `${linked.role} ${linked.company}` : "" },
        { label: "With", text: iv.with_whom },
        { label: "Location", text: iv.location },
        { label: "Preparation", text: iv.prep_notes },
        { label: "Questions to ask", text: iv.questions },
        { label: "Outcome", text: iv.outcome },
        { label: "Debrief", text: iv.debrief },
      ],
      terms,
    );
    if (!hit) continue;
    const { snippet, term } = snippetAround(hit.text, terms);
    interviews.push({
      key: `interview-${iv.id}`,
      title: linked ? `${linked.role} — ${linked.company}` : iv.label || "Interview",
      context: `${fmtDateTime(iv.scheduled_at)} · ${FORMAT_LABELS[iv.format]} · matched in ${hit.label.toLowerCase()}`,
      snippet,
      term,
      tab: "interviews",
      nav: { elId: `interview-${iv.id}`, appId: null, panel: null, letterId: null },
    });
  }
  if (interviews.length) groups.push({ label: "Interviews", results: interviews });

  const preps: SearchResultItem[] = [];
  for (const p of data.interviewPreps) {
    const linked = appById.get(p.application_id);
    if (!linked) continue;
    const questionFields = p.questions.flatMap((q, i) => [
      { label: `Likely question ${i + 1}`, text: q.question },
      { label: `Prepared answer ${i + 1}`, text: q.answer },
    ]);
    const hit = matchFields(
      [
        { label: "Role requirements", text: p.role_requirements },
        { label: "Anchor words", text: p.anchor_words },
        ...questionFields,
        { label: "Practice notes", text: p.practice_notes },
      ],
      terms,
    );
    if (!hit) continue;
    const { snippet, term } = snippetAround(hit.text, terms);
    preps.push({
      key: `prep-${p.id}`,
      title: `Interview prep — ${linked.role} at ${linked.company}`,
      context: `Matched in ${hit.label.toLowerCase()}`,
      snippet,
      term,
      tab: "applications",
      nav: { elId: `prep-for-${linked.id}`, fallbackElId: `app-${linked.id}`, appId: linked.id, panel: "prep", letterId: null },
    });
  }
  if (preps.length) groups.push({ label: "Interview preparation", results: preps });

  return groups;
}

function HighlightedSnippet({ text, term }: { text: string; term: string }) {
  if (!term) return <>{text}</>;
  const parts = text.split(new RegExp(`(${escapeRegExp(term)})`, "gi"));
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="rounded-sm bg-[var(--surface-alt)] px-0.5 font-semibold text-[var(--text)]">
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

function HubSearch({ data, onOpenResult }: { data: Hub; onOpenResult: (r: SearchResultItem) => void }) {
  const [query, setQuery] = useState("");
  const active = query.trim().length >= 2;
  const groups = useMemo(() => (active ? searchHub(data, query) : []), [data, query, active]);
  const total = groups.reduce((n, g) => n + g.results.length, 0);

  return (
    <div className="mt-5">
      <div className="relative">
        <label className="sr-only" htmlFor="hub-search">Search everything in the hub</label>
        <input
          id="hub-search"
          type="text"
          inputMode="search"
          enterKeyHint="search"
          className="w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] py-3 pl-4 pr-11 text-base text-[var(--text)] shadow-sm placeholder:text-[var(--dim)]"
          placeholder="Search everything in the hub…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
        />
        {query ? (
          <button
            type="button"
            aria-label="Clear search"
            className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-lg leading-none text-[var(--dim)]"
            onClick={() => setQuery("")}
          >
            ×
          </button>
        ) : null}
      </div>

      {query.trim().length === 1 ? (
        <p className="mt-2 text-sm text-[var(--dim)]">Keep typing — search starts at two characters.</p>
      ) : null}

      {active ? (
        <section aria-label="Search results" className="mt-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
          {total === 0 ? (
            <p className="text-sm text-[var(--text)]">
              No matches for “{query.trim()}” anywhere in the hub. Try a shorter word, or a different spelling.
            </p>
          ) : (
            <>
              <p className="text-sm font-medium text-[var(--text)]">
                {total} {total === 1 ? "result" : "results"} for “{query.trim()}”
              </p>
              <div className="mt-3 grid gap-5">
                {groups.map((g) => (
                  <div key={g.label}>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">
                      {g.label} · {g.results.length}
                    </h3>
                    <ul className="mt-2 grid gap-2">
                      {g.results.slice(0, SEARCH_GROUP_CAP).map((r) => (
                        <li key={r.key}>
                          <button
                            type="button"
                            className="block w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-left"
                            onClick={() => onOpenResult(r)}
                          >
                            <span className="block text-sm font-semibold text-[var(--text)]">{r.title}</span>
                            <span className="block text-xs text-[var(--dim)]">{r.context}</span>
                            {r.snippet ? (
                              <span className="mt-1 block text-sm text-[var(--text)]">
                                <HighlightedSnippet text={r.snippet} term={r.term} />
                              </span>
                            ) : null}
                          </button>
                        </li>
                      ))}
                    </ul>
                    {g.results.length > SEARCH_GROUP_CAP ? (
                      <p className="mt-2 text-xs text-[var(--dim)]">
                        …and {g.results.length - SEARCH_GROUP_CAP} more in {g.label.toLowerCase()} — add another word to narrow it down.
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      ) : null}
    </div>
  );
}

const TABS: { id: Tab; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "applications", label: "Applications" },
  { id: "reports", label: "Reports" },
  { id: "targets", label: "Targets" },
  { id: "interviews", label: "Interviews" },
  { id: "documents", label: "CV & pitch" },
  { id: "settings", label: "Settings" },
];

export function App() {
  const [tab, setTab] = useState<Tab>("today");
  const [appFilter, setAppFilter] = useState<string>("all");
  const [appForm, setAppForm] = useState<{ initial: AppFormState; id: number | null } | null>(null);
  const [targetForm, setTargetForm] = useState<{ initial: TargetFormState; id: number | null } | null>(null);
  const [taskFormOpen, setTaskFormOpen] = useState(false);
  const [interviewForm, setInterviewForm] = useState<{ initial: InterviewFormState; id: number | null } | null>(null);
  const [docForm, setDocForm] = useState<{ initial: DocFormState; id: number | null } | null>(null);
  const [profileFormOpen, setProfileFormOpen] = useState(false);
  const [wizardForced, setWizardForced] = useState(false);
  const [navTarget, setNavTarget] = useState<NavTarget | null>(null);
  const [highlightKey, setHighlightKey] = useState<string | null>(null);

  const hub = useQuery({ queryKey: ["hub"], queryFn: () => api.getHub({}) });
  const today = todayStr();

  // First run (setup not completed) shows the wizard before the hub;
  // Settings can re-open it at any time. Someone who already has data
  // and a completed setup never sees it uninvited.
  const showWizard =
    hub.data != null && (wizardForced || !hub.data.settings.setup_completed);

  const derived = useMemo(() => {
    const data = hub.data;
    if (!data) return null;
    const active = data.applications.filter(
      (a) => a.status !== "rejected" && a.status !== "withdrawn",
    );
    const overdueSteps = active
      .filter((a) => a.next_step && a.next_step_date != null && a.next_step_date < today)
      .sort((a, b) => (a.next_step_date ?? "").localeCompare(b.next_step_date ?? ""));
    const dueSteps = active
      .filter((a) => a.next_step && a.next_step_date != null && a.next_step_date >= today)
      .sort((a, b) => (a.next_step_date ?? "").localeCompare(b.next_step_date ?? ""));
    const openTasks = data.tasks.filter((t) => !t.done);
    const upcomingInterviews = data.interviews.filter(
      (iv) => datePart(iv.scheduled_at) >= today,
    );
    const counts = new Map<Application["status"], number>();
    for (const a of data.applications) counts.set(a.status, (counts.get(a.status) ?? 0) + 1);
    const recentRejections = data.applications
      .filter((a) => a.status === "rejected")
      .sort((a, b) => (b.rejection_date ?? b.updated_at).localeCompare(a.rejection_date ?? a.updated_at));
    return { active, overdueSteps, dueSteps, openTasks, upcomingInterviews, counts, recentRejections };
  }, [hub.data, today]);

  // After a search result is tapped, scroll to the record it came from
  // (falling back to its application card when the exact element, e.g. a
  // letter inside a just-opened panel, isn't there yet) and let the
  // highlight fade after a few seconds.
  useEffect(() => {
    if (!navTarget) return;
    const scrollTimer = setTimeout(() => {
      const el =
        document.getElementById(navTarget.elId) ??
        (navTarget.fallbackElId ? document.getElementById(navTarget.fallbackElId) : null);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 300);
    const clearTimer = setTimeout(() => setHighlightKey(null), 6000);
    return () => {
      clearTimeout(scrollTimer);
      clearTimeout(clearTimer);
    };
  }, [navTarget]);

  function openSearchResult(r: SearchResultItem) {
    setTab(r.tab);
    if (r.tab === "applications") setAppFilter("all");
    setAppForm(null);
    setHighlightKey(r.nav.elId || null);
    setNavTarget({ ...r.nav, nonce: Date.now() });
  }

  if (hub.data && showWizard) {
    return (
      <SetupWizard
        data={hub.data}
        onDone={() => setWizardForced(false)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-16">
        <header className="pt-6">
          <h1 className="font-serif text-3xl font-bold text-[var(--text)]">
            The job hunt, in one place
          </h1>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Applications, target employers, follow-ups, interviews and your CV — kept together so nothing slips.
          </p>
          {hub.data ? <HubSearch data={hub.data} onOpenResult={openSearchResult} /> : null}
        </header>

        <nav aria-label="Job search sections" className="sticky top-0 z-10 -mx-4 mt-5 bg-[var(--bg)] px-4 py-2">
          <div className="flex flex-wrap gap-1" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${
                  tab === t.id
                    ? "bg-[var(--accent)] text-[var(--accent-text)]"
                    : "bg-[var(--surface-alt)] text-[var(--text)]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </nav>

        {hub.isPending ? (
          <p className="py-10 text-center text-sm text-[var(--dim)]">Loading your hub…</p>
        ) : hub.error ? (
          <div className="py-10 text-center">
            <p className="text-sm text-[var(--danger)]">
              Couldn't load the hub. {hub.error instanceof Error ? hub.error.message : ""}
            </p>
            <button type="button" className={`${btnGhost} mt-3`} onClick={() => hub.refetch()}>
              Try again
            </button>
          </div>
        ) : hub.data && derived ? (
          <>
            {tab === "today" ? (
              <section aria-label="Today" className="mt-4 grid gap-6">
                <div className="flex flex-wrap gap-2" aria-label="Pipeline summary">
                  {(Object.keys(APP_STATUS_LABELS) as Application["status"][]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-left"
                      onClick={() => {
                        setAppFilter(s);
                        setTab("applications");
                      }}
                    >
                      <span className="block font-serif text-xl font-bold text-[var(--text)]">
                        {derived.counts.get(s) ?? 0}
                      </span>
                      <span className="block text-xs text-[var(--dim)]">{APP_STATUS_LABELS[s]}</span>
                    </button>
                  ))}
                </div>

                <div>
                  <h2 className="font-serif text-xl font-semibold text-[var(--text)]">Needs attention</h2>
                  {derived.overdueSteps.length === 0 && derived.openTasks.filter((t) => t.due_date != null && t.due_date < today).length === 0 ? (
                    <p className="mt-2 text-sm text-[var(--dim)]">Nothing overdue. Add an application or a follow-up and it will show up here when it's due.</p>
                  ) : (
                    <ul className="mt-3 grid gap-2">
                      {derived.overdueSteps.map((a) => (
                        <li key={`step-${a.id}`} className="rounded-[var(--radius)] border-l-4 border-[var(--action)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)]">
                          <strong>{a.next_step}</strong> — {a.role} at {a.company}
                          <span className="block text-xs font-medium text-[var(--danger)]">Was due {fmtDate(a.next_step_date)}</span>
                        </li>
                      ))}
                      {derived.openTasks
                        .filter((t) => t.due_date != null && t.due_date < today)
                        .map((t) => (
                          <li key={`task-${t.id}`} className="rounded-[var(--radius)] border-l-4 border-[var(--action)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)]">
                            <strong>{t.title}</strong>
                            <span className="block text-xs font-medium text-[var(--danger)]">Was due {fmtDate(t.due_date)}</span>
                          </li>
                        ))}
                    </ul>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-serif text-xl font-semibold text-[var(--text)]">Follow-ups</h2>
                    <button type="button" className={btnPrimary} onClick={() => setTaskFormOpen((v) => !v)}>
                      {taskFormOpen ? "Close" : "Add follow-up"}
                    </button>
                  </div>
                  {taskFormOpen ? (
                    <div className="mt-3">
                      <TaskForm applications={hub.data.applications} onDone={() => setTaskFormOpen(false)} />
                    </div>
                  ) : null}
                  {hub.data.tasks.length === 0 ? (
                    <div className="mt-3">
                      <EmptyNote>No follow-ups yet. Add one whenever you send an application, get a reply, or promise to chase someone.</EmptyNote>
                    </div>
                  ) : (
                    <ul className="mt-3 grid gap-2">
                      {hub.data.tasks.map((t) => (
                        <TaskRow key={t.id} task={t} applications={hub.data.applications} today={today} />
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <h2 className="font-serif text-xl font-semibold text-[var(--text)]">Coming up</h2>
                  {derived.upcomingInterviews.length === 0 && derived.dueSteps.length === 0 ? (
                    <p className="mt-2 text-sm text-[var(--dim)]">No interviews or dated next steps ahead yet.</p>
                  ) : (
                    <ul className="mt-3 grid gap-2">
                      {derived.upcomingInterviews.slice(0, 3).map((iv) => {
                        const linked = iv.application_id != null
                          ? hub.data.applications.find((a) => a.id === iv.application_id)
                          : undefined;
                        return (
                          <li key={`iv-${iv.id}`} className="rounded-[var(--radius)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)] border border-[var(--border)]">
                            <strong>Interview:</strong>{" "}
                            {linked ? `${linked.role} at ${linked.company}` : iv.label || "Interview"}
                            <span className="block text-xs text-[var(--dim)]">{fmtDateTime(iv.scheduled_at)} · {FORMAT_LABELS[iv.format]}</span>
                          </li>
                        );
                      })}
                      {derived.dueSteps.slice(0, 3).map((a) => (
                        <li key={`due-${a.id}`} className="rounded-[var(--radius)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)] border border-[var(--border)]">
                          <strong>{a.next_step}</strong> — {a.role} at {a.company}
                          <span className="block text-xs text-[var(--dim)]">{fmtDate(a.next_step_date)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {derived.recentRejections.length > 0 ? (
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-serif text-xl font-semibold text-[var(--text)]">Rejections &amp; feedback</h2>
                      <button
                        type="button"
                        className={btnGhost}
                        onClick={() => { setAppFilter("rejected"); setTab("applications"); }}
                      >
                        View all rejected
                      </button>
                    </div>
                    <p className="mt-1 text-sm text-[var(--dim)]">When and how you heard, plus any feedback — kept together so patterns are easy to spot for the next applications.</p>
                    <ul className="mt-3 grid gap-2">
                      {derived.recentRejections.slice(0, 5).map((a) => (
                        <li key={`rej-${a.id}`} className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)]">
                          <strong>{a.role}</strong> — {a.company}
                          <span className="block text-xs text-[var(--dim)]">
                            {a.rejection_date ? `Rejected ${fmtDate(a.rejection_date)}` : "Rejection date not logged"}
                            {a.rejection_method ? ` · ${rejectionMethodLabel(a.rejection_method)}` : ""}
                            {a.applied_date ? ` · Applied ${fmtDate(a.applied_date)}` : ""}
                          </span>
                          {a.rejection_feedback ? (
                            <span className="mt-1 block whitespace-pre-wrap">{a.rejection_feedback}</span>
                          ) : (
                            <span className="mt-1 block text-[var(--dim)]">No feedback logged yet — open the application to add what they said and your read on it.</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </section>
            ) : null}

            {tab === "reports" ? (
              <ReportsSection
                data={hub.data}
                today={today}
                onViewStatus={(status) => {
                  setAppFilter(status);
                  setTab("applications");
                }}
              />
            ) : null}

            {tab === "applications" ? (
              <section aria-label="Applications" className="mt-4 grid gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-sm text-[var(--text)]">
                    Show
                    <select
                      aria-label="Filter applications by status"
                      className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm"
                      value={appFilter}
                      onChange={(e) => setAppFilter(e.target.value)}
                    >
                      <option value="all">All statuses</option>
                      {Object.entries(APP_STATUS_LABELS).map(([v, l]) => (
                        <option key={v} value={v}>{l}</option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className={btnPrimary}
                    onClick={() => setAppForm(appForm ? null : { initial: emptyAppForm, id: null })}
                  >
                    {appForm ? "Close" : "Add application"}
                  </button>
                </div>
                {appForm ? (
                  <div
                    ref={(el) => {
                      el?.scrollIntoView({ block: "start" });
                    }}
                  >
                    <ApplicationForm
                      key={appForm.id ?? "new"}
                      initial={appForm.initial}
                      editingId={appForm.id}
                      onDone={() => setAppForm(null)}
                    />
                  </div>
                ) : null}
                {hub.data.applications.length === 0 && !appForm ? (
                  <EmptyNote>No applications tracked yet. Tap “Add application” when you find a role worth going for — even one you've only saved to look at later.</EmptyNote>
                ) : (
                  hub.data.applications
                    .filter((a) => appFilter === "all" || a.status === appFilter)
                    .map((a) => (
                      <ApplicationCard
                        key={a.id}
                        app={a}
                        today={today}
                        coverLetters={hub.data.coverLetters.filter((cl) => cl.application_id === a.id)}
                        profile={hub.data.profile}
                        prep={hub.data.interviewPreps.find((p) => p.application_id === a.id)}
                        interviews={hub.data.interviews.filter((iv) => iv.application_id === a.id)}
                        onGoToProfile={() => { setTab("documents"); setProfileFormOpen(true); }}
                        onEdit={() => setAppForm({ initial: appToForm(a), id: a.id })}
                        highlighted={highlightKey === `app-${a.id}`}
                        letterSignal={navTarget?.appId === a.id && navTarget.panel === "letter" ? navTarget.nonce : 0}
                        prepSignal={navTarget?.appId === a.id && navTarget.panel === "prep" ? navTarget.nonce : 0}
                        highlightLetterId={navTarget?.appId === a.id && navTarget.panel === "letter" ? navTarget.letterId : null}
                        prepHighlighted={highlightKey === `prep-for-${a.id}`}
                      />
                    ))
                )}
                {hub.data.applications.length > 0 &&
                hub.data.applications.filter((a) => appFilter === "all" || a.status === appFilter).length === 0 ? (
                  <EmptyNote>Nothing with that status yet.</EmptyNote>
                ) : null}
              </section>
            ) : null}

            {tab === "targets" ? (
              <section aria-label="Target employers" className="mt-4 grid gap-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm text-[var(--dim)]">Employers you'd like to work for, whether or not they're advertising.</p>
                  <button
                    type="button"
                    className={btnPrimary}
                    onClick={() => setTargetForm(targetForm ? null : { initial: emptyTargetForm, id: null })}
                  >
                    {targetForm ? "Close" : "Add employer"}
                  </button>
                </div>
                {targetForm ? (
                  <TargetForm
                    key={targetForm.id ?? "new"}
                    initial={targetForm.initial}
                    editingId={targetForm.id}
                    onDone={() => setTargetForm(null)}
                  />
                ) : null}
                {hub.data.targets.length === 0 && !targetForm ? (
                  <EmptyNote>No target employers yet. Add the places you'd actually like to work — it's a different list from the jobs that happen to be advertised.</EmptyNote>
                ) : (
                  hub.data.targets.map((t) => (
                    <TargetCard
                      key={t.id}
                      target={t}
                      highlighted={highlightKey === `target-${t.id}`}
                      onEdit={() =>
                        setTargetForm({
                          initial: {
                            company: t.company,
                            website: t.website,
                            careersUrl: t.careers_url,
                            location: t.location,
                            industry: t.industry,
                            why: t.why,
                            status: t.status,
                            notes: t.notes,
                          },
                          id: t.id,
                        })
                      }
                    />
                  ))
                )}
              </section>
            ) : null}

            {tab === "interviews" ? (
              <section aria-label="Interviews" className="mt-4 grid gap-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm text-[var(--dim)]">Every interview, with prep notes and a debrief space.</p>
                  <button
                    type="button"
                    className={btnPrimary}
                    onClick={() => setInterviewForm(interviewForm ? null : { initial: emptyInterviewForm, id: null })}
                  >
                    {interviewForm ? "Close" : "Add interview"}
                  </button>
                </div>
                {interviewForm ? (
                  <InterviewForm
                    key={interviewForm.id ?? "new"}
                    initial={interviewForm.initial}
                    editingId={interviewForm.id}
                    applications={hub.data.applications}
                    onDone={() => setInterviewForm(null)}
                  />
                ) : null}
                {hub.data.interviews.length === 0 && !interviewForm ? (
                  <EmptyNote>No interviews logged yet. When one gets booked, add it here and use the prep notes to walk in ready.</EmptyNote>
                ) : (
                  [...hub.data.interviews]
                    .sort((a, b) => b.scheduled_at.localeCompare(a.scheduled_at))
                    .map((iv) => (
                      <InterviewCard
                        key={iv.id}
                        interview={iv}
                        applications={hub.data.applications}
                        highlighted={highlightKey === `interview-${iv.id}`}
                        onEdit={() => setInterviewForm({ initial: interviewToForm(iv), id: iv.id })}
                      />
                    ))
                )}
              </section>
            ) : null}

            {tab === "documents" ? (
              <section aria-label="CV and pitch" className="mt-4 grid gap-6">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-serif text-xl font-semibold text-[var(--text)]">Your profile &amp; resume — for cover letters</h2>
                    <button type="button" className={btnPrimary} onClick={() => setProfileFormOpen((v) => !v)}>
                      {profileFormOpen ? "Close" : hub.data.profile.headline || hub.data.profile.pitch || hub.data.profile.resume_text || hub.data.profile.experience ? "Edit profile" : "Add resume details"}
                    </button>
                  </div>
                  <p className="mt-1 text-sm text-[var(--dim)]">This is what the automatic cover letter writer uses. Add your resume text, experience, education and qualifications once — every letter is then tailored from it.</p>
                  {profileFormOpen ? (
                    <div className="mt-3">
                      <ProfileForm profile={hub.data.profile} onDone={() => setProfileFormOpen(false)} />
                    </div>
                  ) : hub.data.profile.headline || hub.data.profile.pitch || hub.data.profile.strengths || hub.data.profile.experience || hub.data.profile.resume_text || hub.data.profile.education ? (
                    <div className="mt-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
                      {hub.data.profile.full_name ? (
                        <p className="font-serif text-lg font-semibold text-[var(--text)]">{hub.data.profile.full_name}</p>
                      ) : null}
                      {hub.data.profile.headline ? (
                        <p className="font-serif text-base font-semibold text-[var(--text)]">{hub.data.profile.headline}</p>
                      ) : null}
                      <dl className="mt-2 grid gap-1 text-sm text-[var(--text)]">
                        {hub.data.profile.contact_email || hub.data.profile.phone ? (
                          <div><dt className="inline text-[var(--dim)]">Contact: </dt><dd className="inline">{[hub.data.profile.contact_email, hub.data.profile.phone, hub.data.profile.home_location].filter(Boolean).join(" · ")}</dd></div>
                        ) : null}
                        {hub.data.profile.target_roles ? (
                          <div><dt className="inline text-[var(--dim)]">Target roles: </dt><dd className="inline">{hub.data.profile.target_roles}</dd></div>
                        ) : null}
                        {hub.data.profile.locations ? (
                          <div><dt className="inline text-[var(--dim)]">Locations: </dt><dd className="inline">{hub.data.profile.locations}</dd></div>
                        ) : null}
                        {hub.data.profile.salary_notes ? (
                          <div><dt className="inline text-[var(--dim)]">Salary: </dt><dd className="inline whitespace-pre-wrap">{hub.data.profile.salary_notes}</dd></div>
                        ) : null}
                      </dl>
                      {hub.data.profile.education ? (
                        <div className="mt-3"><h3 className="text-sm font-semibold text-[var(--text)]">Education</h3><p className="mt-1 whitespace-pre-wrap text-sm text-[var(--text)]">{hub.data.profile.education}</p></div>
                      ) : null}
                      {hub.data.profile.qualifications ? (
                        <div className="mt-3"><h3 className="text-sm font-semibold text-[var(--text)]">Qualifications</h3><p className="mt-1 whitespace-pre-wrap text-sm text-[var(--text)]">{hub.data.profile.qualifications}</p></div>
                      ) : null}
                      {hub.data.profile.experience ? (
                        <div className="mt-3"><h3 className="text-sm font-semibold text-[var(--text)]">Experience</h3><p className="mt-1 whitespace-pre-wrap text-sm text-[var(--text)]">{hub.data.profile.experience}</p></div>
                      ) : null}
                      {hub.data.profile.skills ? (
                        <div className="mt-3"><h3 className="text-sm font-semibold text-[var(--text)]">Skills</h3><p className="mt-1 whitespace-pre-wrap text-sm text-[var(--text)]">{hub.data.profile.skills}</p></div>
                      ) : null}
                      {hub.data.profile.resume_text ? (
                        <details className="mt-3"><summary className="cursor-pointer text-sm font-semibold text-[var(--text)]">Full resume text on file</summary><p className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap text-sm text-[var(--text)]">{hub.data.profile.resume_text}</p></details>
                      ) : null}
                      {hub.data.profile.pitch ? (
                        <div className="mt-3">
                          <h3 className="text-sm font-semibold text-[var(--text)]">Pitch</h3>
                          <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--text)]">{hub.data.profile.pitch}</p>
                        </div>
                      ) : null}
                      {hub.data.profile.strengths ? (
                        <div className="mt-3">
                          <h3 className="text-sm font-semibold text-[var(--text)]">Strengths & proof points</h3>
                          <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--text)]">{hub.data.profile.strengths}</p>
                        </div>
                      ) : null}
                      <div className="mt-4 rounded-[var(--radius)] bg-[var(--surface-alt)] px-3 py-2 text-sm text-[var(--text)]">
                        <strong>Cover letters:</strong> {hub.data.coverLetters.length} saved across your applications. Open any application and tap “View cover letter” to read, edit, copy or re-use its letter, or write a new version.
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3">
                      <EmptyNote>Nothing written yet. Tap “Add resume details” and paste your resume, experience, education and qualifications — then the hub can write a tailored cover letter for any job in one tap.</EmptyNote>
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-serif text-xl font-semibold text-[var(--text)]">Documents</h2>
                    <button
                      type="button"
                      className={btnPrimary}
                      onClick={() => setDocForm(docForm ? null : { initial: emptyDocForm, id: null })}
                    >
                      {docForm ? "Close" : "Add document"}
                    </button>
                  </div>
                  {docForm ? (
                    <div className="mt-3">
                      <DocumentForm
                        key={docForm.id ?? "new"}
                        initial={docForm.initial}
                        editingId={docForm.id}
                        onDone={() => setDocForm(null)}
                      />
                    </div>
                  ) : null}
                  {hub.data.documents.length === 0 && !docForm ? (
                    <div className="mt-3">
                      <EmptyNote>No documents listed yet. Add your CV and cover letter versions with links to where the files live, so you always send the current one.</EmptyNote>
                    </div>
                  ) : (
                    <ul className="mt-3 grid gap-2">
                      {hub.data.documents.map((d) => (
                        <DocRow
                          key={d.id}
                          doc={d}
                          highlighted={highlightKey === `doc-${d.id}`}
                          onEdit={() =>
                            setDocForm({
                              initial: {
                                name: d.name,
                                kind: d.kind,
                                versionLabel: d.version_label,
                                updatedDate: d.updated_date ?? "",
                                link: d.link,
                                notes: d.notes,
                              },
                              id: d.id,
                            })
                          }
                        />
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            ) : null}

            {tab === "settings" ? (
              <SettingsSection
                data={hub.data}
                onRerunWizard={() => setWizardForced(true)}
              />
            ) : null}
          </>
        ) : null}
      </main>
    </div>
  );
}

function DocRow({ doc, onEdit, highlighted = false }: { doc: DocEntry; onEdit: () => void; highlighted?: boolean }) {
  const queryClient = useQueryClient();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const del = useMutation({
    mutationFn: () => api.deleteDocument({ id: doc.id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["hub"] }),
  });
  return (
    <li
      id={`doc-${doc.id}`}
      className={`scroll-mt-32 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 ${highlighted ? "ring-2 ring-[var(--action)]" : ""}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-serif text-base font-semibold text-[var(--text)]">{doc.name}</h3>
          <p className="text-xs text-[var(--dim)]">
            {DOC_KIND_LABELS[doc.kind]}
            {doc.version_label ? ` · ${doc.version_label}` : ""}
            {doc.updated_date ? ` · updated ${fmtDate(doc.updated_date)}` : ""}
          </p>
        </div>
      </div>
      {doc.notes ? <p className="mt-2 whitespace-pre-wrap text-sm text-[var(--text)]">{doc.notes}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {doc.link ? (
          <a href={doc.link} target="_blank" rel="noreferrer" className={btnGhost}>Open file</a>
        ) : null}
        <button type="button" className={btnGhost} onClick={onEdit}>Edit</button>
        {confirmingDelete ? (
          <>
            <button type="button" className={btnDanger} disabled={del.isPending} onClick={() => del.mutate()}>
              {del.isPending ? "Deleting…" : "Confirm delete"}
            </button>
            <button type="button" className={btnGhost} onClick={() => setConfirmingDelete(false)}>Keep it</button>
          </>
        ) : (
          <button type="button" className={btnDanger} onClick={() => setConfirmingDelete(true)}>Delete</button>
        )}
      </div>
    </li>
  );
}
