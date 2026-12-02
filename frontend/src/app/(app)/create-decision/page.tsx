"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { organizationsApi } from "@/lib/api/organizations";
import { proposalsApi } from "@/lib/api/proposals";
import {
  BallotFormat,
  ProposalAttachment,
  ProposalCategory,
  SystemRole,
  CreateEligibilityRuleDto,
} from "@/lib/types/api";
import {
  EligibilityRuleBuilder,
  ConfiguredRule,
} from "@/components/EligibilityRuleBuilder";
import { CATEGORY_LABEL, FORMAT_LABEL, sha256OfFile } from "@/lib/proposalLabels";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Info,
  Plus,
  Trash2,
} from "lucide-react";
import styles from "../create-election/create-election.module.css";
import local from "./create-decision.module.css";

type Step = 1 | 2 | 3 | 4;

const STEPS: { n: Step; label: string }[] = [
  { n: 1, label: "Proposal" },
  { n: 2, label: "Ballot & Rules" },
  { n: 3, label: "Eligibility" },
  { n: 4, label: "Review" },
];

const FORMAT_HELP: Record<BallotFormat, string> = {
  [BallotFormat.YES_NO_ABSTAIN]:
    "Approve or reject one motion. Abstentions count toward quorum but not the decision.",
  [BallotFormat.SINGLE_CHOICE]:
    "Voters pick exactly one option, e.g. one vendor out of several bids.",
  [BallotFormat.MULTI_SELECT]:
    "Voters approve up to N options, e.g. shortlist 3 of 8 projects.",
};

const THRESHOLD_PRESETS = [
  { value: 50, label: "Simple majority (>50%)" },
  { value: 60, label: "60%" },
  { value: 67, label: "Two-thirds (67%)" },
  { value: 75, label: "Three-quarters (75%)" },
];

interface OptionDraft {
  key: string;
  label: string;
  description: string;
}

let optionKeySeq = 0;
const newOption = (): OptionDraft => ({ key: `opt-${++optionKeySeq}`, label: "", description: "" });

export default function CreateDecisionPage() {
  const router = useRouter();
  const { isAuthenticated, isInitialized, hasRole, employee } = useAuthStore();
  const canCreate = hasRole(SystemRole.ELECTION_ADMIN) || hasRole(SystemRole.SYSTEM_ADMIN);

  const [step, setStep] = useState<Step>(1);

  // Step 1 — proposal document
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState<ProposalCategory>(ProposalCategory.PROJECT);
  const [attachments, setAttachments] = useState<ProposalAttachment[]>([]);
  const [attUrl, setAttUrl] = useState("");
  const [attFile, setAttFile] = useState<File | null>(null);
  const [isHashing, setIsHashing] = useState(false);

  // Step 2 — ballot & decision rules
  const [format, setFormat] = useState<BallotFormat>(BallotFormat.YES_NO_ABSTAIN);
  const [options, setOptions] = useState<OptionDraft[]>([newOption(), newOption()]);
  const [maxSelections, setMaxSelections] = useState("2");
  const [quorum, setQuorum] = useState("50");
  const [threshold, setThreshold] = useState("50");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Step 3 — eligibility
  const [rules, setRules] = useState<ConfiguredRule[]>([]);

  const [organizationId, setOrganizationId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isInitialized && (!isAuthenticated || !canCreate)) router.replace("/dashboard");
  }, [isInitialized, isAuthenticated, canCreate, router]);

  useEffect(() => {
    if (!isAuthenticated) return;
    (async () => {
      try {
        let orgId = employee?.organizationalUnit?.organizationId;
        if (!orgId) {
          const orgs = await organizationsApi.getOrganizations();
          if (orgs.length > 0) orgId = orgs[0].id;
        }
        if (orgId) setOrganizationId(orgId);
      } catch (err) {
        console.error("Failed to load organization:", err);
      }
    })();
  }, [isAuthenticated, employee]);

  const usesCustomOptions = format !== BallotFormat.YES_NO_ABSTAIN;
  const cleanOptions = options.filter((o) => o.label.trim());

  // ── Attachments (hashed locally; only the hash + link are stored) ───────
  const addAttachment = async () => {
    if (!attFile || !attUrl.trim()) {
      setError("Choose the file to fingerprint and enter the link where it is published.");
      return;
    }
    setIsHashing(true);
    try {
      const sha256 = await sha256OfFile(attFile);
      setAttachments((prev) => [...prev, { name: attFile.name, url: attUrl.trim(), sha256 }]);
      setAttFile(null);
      setAttUrl("");
      setError(null);
    } catch {
      setError("Could not compute the file fingerprint in this browser.");
    } finally {
      setIsHashing(false);
    }
  };

  // ── Validation ──────────────────────────────────────────────────────────
  const validate = (s: Step): string | null => {
    if (s === 1) {
      if (title.trim().length < 4) return "Enter a title (at least 4 characters).";
      if (!body.trim()) return "Write the proposal text voters will decide on.";
    }
    if (s === 2) {
      if (usesCustomOptions) {
        if (cleanOptions.length < 2) return "Add at least 2 options.";
        const labels = cleanOptions.map((o) => o.label.trim().toLowerCase());
        if (new Set(labels).size !== labels.length) return "Option labels must be unique.";
      }
      if (format === BallotFormat.MULTI_SELECT) {
        const m = parseInt(maxSelections, 10);
        if (!m || m < 1 || m > cleanOptions.length) return `Max selections must be between 1 and ${cleanOptions.length}.`;
      }
      const q = parseInt(quorum, 10);
      const t = parseInt(threshold, 10);
      if (isNaN(q) || q < 0 || q > 100) return "Quorum must be between 0 and 100%.";
      if (isNaN(t) || t < 1 || t > 100) return "Threshold must be between 1 and 100%.";
      if (!startDate || !endDate) return "Choose when voting opens and closes.";
      if (new Date(startDate) >= new Date(endDate)) return "Voting must open before it closes.";
    }
    return null;
  };

  const next = () => {
    const msg = validate(step);
    setError(msg);
    if (!msg) setStep((s) => (s + 1) as Step);
  };
  const back = () => {
    setError(null);
    setStep((s) => (s - 1) as Step);
  };

  const ruleToDto = (rule: ConfiguredRule): CreateEligibilityRuleDto =>
    rule.type === "scope"
      ? {
          unitId: rule.unitId || undefined,
          includeDescendants: rule.includeDescendants,
          allowedPositionIds: rule.allowedPositionIds.length > 0 ? rule.allowedPositionIds : undefined,
          minTenureMonths: rule.minTenureMonths,
          requiredStatus: rule.requiredStatus,
          description: rule.description,
        }
      : { employeeId: rule.employeeId, description: rule.description };

  const submit = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      if (!organizationId) throw new Error("No organization found to associate with this decision.");
      const created = await proposalsApi.createProposal({
        title: title.trim(),
        description: summary.trim() || undefined,
        body: body.trim(),
        organizationId,
        category,
        ballotFormat: format,
        maxSelections: format === BallotFormat.MULTI_SELECT ? parseInt(maxSelections, 10) : undefined,
        options: usesCustomOptions
          ? cleanOptions.map((o) => ({ label: o.label.trim(), description: o.description.trim() || undefined }))
          : undefined,
        attachments,
        quorumPercent: parseInt(quorum, 10),
        thresholdPercent: parseInt(threshold, 10),
        startDate: new Date(startDate).toISOString(),
        endDate: new Date(endDate).toISOString(),
        eligibilityRules: rules.map(ruleToDto),
      });
      router.push(`/decisions/${created.id}`);
    } catch (err: any) {
      setError(err.message || "Failed to create the decision vote.");
      setIsSubmitting(false);
    }
  };

  if (!isInitialized || !canCreate) {
    return (
      <div className="container" style={{ padding: "4rem 0", textAlign: "center" }}>
        <div className="spinner" />
      </div>
    );
  }

  const navBtn = { display: "inline-flex", alignItems: "center", gap: "0.4rem" } as const;
  const hint = { fontSize: "0.72rem", color: "var(--color-text-3)", marginTop: "0.2rem" } as const;

  return (
    <div className={`container ${styles.page}`}>
      <div className={styles.header}>
        <h1 className={styles.title}>New Decision Vote</h1>
        <p className={styles.subtitle}>
          Put a project, procurement, budget or policy decision to a tamper-evident vote. The proposal text,
          options and rules are anchored on-chain when voting opens.
        </p>
      </div>

      <div className={styles.stepper} aria-label="Creation steps">
        {STEPS.map(({ n, label }) => (
          <div key={n} className={styles.stepItem}>
            <div
              className={`${styles.stepBubble} ${
                step === n ? styles.stepBubbleActive : step > n ? styles.stepBubbleCompleted : ""
              }`}
            >
              {step > n ? <Check size={16} /> : n}
            </div>
            <span className={`${styles.stepLabel} ${step === n ? styles.stepLabelActive : ""}`}>{label}</span>
          </div>
        ))}
      </div>

      {error && (
        <div className={styles.errorBanner} role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* ── Step 1: Proposal ── */}
      {step === 1 && (
        <div className={styles.card}>
          <h2 className={styles.stepTitle}>1. What is being decided?</h2>
          <div className={styles.formGrid}>
            <div className={`form-group ${styles.fullCol}`}>
              <label className="form-label" htmlFor="d-title">Title *</label>
              <input
                id="d-title"
                className="form-input"
                placeholder="e.g. Select the vendor for the 2026 laptop refresh"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className={`form-group ${styles.fullCol}`}>
              <label className="form-label">Category</label>
              <div className={styles.radioGroup}>
                {Object.values(ProposalCategory).map((c) => (
                  <button
                    type="button"
                    key={c}
                    className={`${styles.radioCard} ${local.choice} ${category === c ? styles.radioCardSelected : ""}`}
                    onClick={() => setCategory(c)}
                    aria-pressed={category === c}
                  >
                    <span className={styles.radioCardTitle}>{CATEGORY_LABEL[c]}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className={`form-group ${styles.fullCol}`}>
              <label className="form-label" htmlFor="d-summary">Short summary</label>
              <input
                id="d-summary"
                className="form-input"
                placeholder="One line shown on the decision card"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
              />
            </div>

            <div className={`form-group ${styles.fullCol}`}>
              <label className="form-label" htmlFor="d-body">Proposal text *</label>
              <textarea
                id="d-body"
                className="form-input"
                rows={9}
                placeholder="Background, what exactly is being decided, costs, risks, and what happens if it passes…"
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
              <span style={hint}>This exact text is hashed and anchored on-chain. It cannot change once voting opens.</span>
            </div>

            <div className={`form-group ${styles.fullCol}`}>
              <label className="form-label">Supporting documents</label>
              <span style={{ ...hint, marginTop: 0, marginBottom: "0.4rem" }}>
                Pick the file to fingerprint it locally (SHA-256; the file is not uploaded) and enter the link where
                voters can read it. Anyone can later check the file matches.
              </span>
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                <input
                  type="file"
                  className="form-input"
                  style={{ flex: "1 1 200px" }}
                  onChange={(e) => setAttFile(e.target.files?.[0] ?? null)}
                  aria-label="File to fingerprint"
                />
                <input
                  type="url"
                  className="form-input"
                  style={{ flex: "2 1 240px" }}
                  placeholder="https://intranet/…/quote-comparison.pdf"
                  value={attUrl}
                  onChange={(e) => setAttUrl(e.target.value)}
                  aria-label="Document link"
                />
                <button type="button" className="btn btn-outline" onClick={addAttachment} disabled={isHashing} style={navBtn}>
                  {isHashing ? <Loader2 size={15} className="spinner" /> : <Plus size={15} />} Add
                </button>
              </div>
              {attachments.length > 0 && (
                <ul style={{ margin: "0.6rem 0 0", paddingLeft: "1.1rem", fontSize: "0.83rem", lineHeight: 1.7 }}>
                  {attachments.map((a, i) => (
                    <li key={a.sha256 + i}>
                      {a.name}{" "}
                      <span style={{ fontFamily: "monospace", fontSize: "0.7rem", color: "var(--color-text-3)" }}>
                        {a.sha256.slice(0, 16)}…
                      </span>{" "}
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setAttachments((prev) => prev.filter((_, j) => j !== i))}
                        aria-label={`Remove ${a.name}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className={styles.navRow}>
            <Link href="/decisions" className="btn btn-outline">Cancel</Link>
            <button type="button" className="btn btn-primary" onClick={next} style={navBtn}>
              <span>Next: Ballot & rules</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}

      {/* ── Step 2: Ballot & decision rules ── */}
      {step === 2 && (
        <div className={styles.card}>
          <h2 className={styles.stepTitle}>2. Ballot, decision rules & schedule</h2>
          <div className={styles.formGrid}>
            <div className={`form-group ${styles.fullCol}`}>
              <label className="form-label">Ballot format</label>
              <div className={styles.radioGroup}>
                {Object.values(BallotFormat).map((f) => (
                  <button
                    type="button"
                    key={f}
                    className={`${styles.radioCard} ${local.choice} ${format === f ? styles.radioCardSelected : ""}`}
                    onClick={() => setFormat(f)}
                    aria-pressed={format === f}
                  >
                    <span className={styles.radioCardTitle}>{FORMAT_LABEL[f]}</span>
                    <span className={styles.radioCardDesc}>{FORMAT_HELP[f]}</span>
                  </button>
                ))}
              </div>
            </div>

            {usesCustomOptions ? (
              <div className={`form-group ${styles.fullCol}`}>
                <label className="form-label">Options *</label>
                {options.map((o, i) => (
                  <div key={o.key} style={{ display: "flex", gap: "0.5rem", marginBottom: "0.5rem", flexWrap: "wrap" }}>
                    <input
                      className="form-input"
                      style={{ flex: "1 1 180px" }}
                      placeholder={`Option ${i + 1}, e.g. Vendor ${String.fromCharCode(65 + (i % 26))}`}
                      value={o.label}
                      aria-label={`Option ${i + 1} label`}
                      onChange={(e) =>
                        setOptions((prev) => prev.map((x) => (x.key === o.key ? { ...x, label: e.target.value } : x)))
                      }
                    />
                    <input
                      className="form-input"
                      style={{ flex: "2 1 240px" }}
                      placeholder="Details (quote, timeline, owner…)"
                      value={o.description}
                      aria-label={`Option ${i + 1} details`}
                      onChange={(e) =>
                        setOptions((prev) => prev.map((x) => (x.key === o.key ? { ...x, description: e.target.value } : x)))
                      }
                    />
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={options.length <= 2}
                      onClick={() => setOptions((prev) => prev.filter((x) => x.key !== o.key))}
                      aria-label={`Remove option ${i + 1}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setOptions((prev) => [...prev, newOption()])}
                  disabled={options.length >= 50}
                  style={{ ...navBtn, alignSelf: "flex-start" }}
                >
                  <Plus size={14} /> Add option
                </button>
              </div>
            ) : (
              <div className={`form-group ${styles.fullCol}`}>
                <span style={{ ...hint, fontSize: "0.82rem" }}>
                  The ballot will offer <strong>Yes</strong>, <strong>No</strong> and <strong>Abstain</strong>.
                </span>
              </div>
            )}

            {format === BallotFormat.MULTI_SELECT && (
              <div className="form-group">
                <label className="form-label" htmlFor="d-max">Max selections per voter</label>
                <input
                  id="d-max"
                  type="number"
                  min={1}
                  max={Math.max(1, cleanOptions.length)}
                  className="form-input"
                  value={maxSelections}
                  onChange={(e) => setMaxSelections(e.target.value)}
                />
                <span style={hint}>Also the maximum number of winning options.</span>
              </div>
            )}

            <div className="form-group">
              <label className="form-label" htmlFor="d-quorum">Quorum (% of eligible voters)</label>
              <input
                id="d-quorum"
                type="number"
                min={0}
                max={100}
                className="form-input"
                value={quorum}
                onChange={(e) => setQuorum(e.target.value)}
              />
              <span style={hint}>If turnout is below this, the result is “No quorum”.</span>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="d-threshold">Pass threshold (%)</label>
              <select
                id="d-threshold-preset"
                className="form-input"
                aria-label="Threshold preset"
                value={THRESHOLD_PRESETS.some((p) => String(p.value) === threshold) ? threshold : "custom"}
                onChange={(e) => e.target.value !== "custom" && setThreshold(e.target.value)}
                style={{ marginBottom: "0.4rem" }}
              >
                {THRESHOLD_PRESETS.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
                <option value="custom">Custom…</option>
              </select>
              <input
                id="d-threshold"
                type="number"
                min={1}
                max={100}
                className="form-input"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
              />
              <span style={hint}>
                {format === BallotFormat.YES_NO_ABSTAIN
                  ? "Share of Yes among Yes+No votes needed to pass."
                  : format === BallotFormat.SINGLE_CHOICE
                    ? "Share of ballots the leading option needs to win."
                    : "Share of voters that must approve an option for it to qualify."}
              </span>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="d-start">Voting opens *</label>
              <input id="d-start" type="datetime-local" className="form-input" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="d-end">Voting closes *</label>
              <input id="d-end" type="datetime-local" className="form-input" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>

          <div className={styles.navRow}>
            <button type="button" className="btn btn-outline" onClick={back} style={navBtn}>
              <ArrowLeft size={15} /> <span>Back</span>
            </button>
            <button type="button" className="btn btn-primary" onClick={next} style={navBtn}>
              <span>Next: Eligibility</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}

      {/* ── Step 3: Eligibility ── */}
      {step === 3 && (
        <div className={styles.card}>
          <h2 className={styles.stepTitle}>3. Who gets a vote?</h2>
          <EligibilityRuleBuilder organizationId={organizationId} rules={rules} onChange={setRules} />
          <div className={styles.navRow}>
            <button type="button" className="btn btn-outline" onClick={back} style={navBtn}>
              <ArrowLeft size={15} /> <span>Back</span>
            </button>
            <button type="button" className="btn btn-primary" onClick={next} style={navBtn}>
              <span>Next: Review</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}

      {/* ── Step 4: Review ── */}
      {step === 4 && (
        <div className={styles.card}>
          <h2 className={styles.stepTitle}>4. Review & create</h2>
          <div className={styles.summaryGrid}>
            <div className={styles.summarySection}>
              <h3 className={styles.summarySectionTitle}>Proposal</h3>
              <dl className={styles.summaryList}>
                <dt>Title</dt>
                <dd style={{ fontWeight: 600 }}>{title}</dd>
                <dt>Category</dt>
                <dd>{CATEGORY_LABEL[category]}</dd>
                {summary && (<><dt>Summary</dt><dd>{summary}</dd></>)}
                <dt>Documents</dt>
                <dd>{attachments.length === 0 ? "None" : attachments.map((a) => a.name).join(", ")}</dd>
              </dl>
            </div>
            <div className={styles.summarySection}>
              <h3 className={styles.summarySectionTitle}>Decision rules</h3>
              <dl className={styles.summaryList}>
                <dt>Ballot</dt>
                <dd>{FORMAT_LABEL[format]}{format === BallotFormat.MULTI_SELECT ? ` (up to ${maxSelections})` : ""}</dd>
                <dt>Options</dt>
                <dd>{usesCustomOptions ? cleanOptions.map((o) => o.label.trim()).join(" · ") : "Yes · No · Abstain"}</dd>
                <dt>Quorum</dt>
                <dd>{quorum}%</dd>
                <dt>Threshold</dt>
                <dd>{threshold}%</dd>
                <dt>Voting</dt>
                <dd>{new Date(startDate).toLocaleString()} → {new Date(endDate).toLocaleString()}</dd>
              </dl>
            </div>
            <div className={`${styles.summarySection} ${styles.fullCol}`}>
              <h3 className={styles.summarySectionTitle}>Eligibility ({rules.length} rule{rules.length !== 1 ? "s" : ""})</h3>
              {rules.length === 0 ? (
                <p style={{ display: "flex", gap: "0.5rem", alignItems: "center", fontSize: "0.85rem", margin: 0 }}>
                  <Info size={16} style={{ color: "var(--color-primary)", flexShrink: 0 }} />
                  All active employees of the organization will be eligible.
                </p>
              ) : (
                <ul style={{ margin: 0, paddingLeft: "1.25rem", fontSize: "0.85rem", lineHeight: 1.6 }}>
                  {rules.map((r) => (
                    <li key={r.id}>
                      {r.type === "scope"
                        ? `${r.unitName ?? "Whole organization"}${r.unitId && r.includeDescendants ? " (+ sub-units)" : ""}${
                            r.positionNames?.length ? ` — ${r.positionNames.join(", ")}` : ""
                          }`
                        : `${r.employeeName} (${r.employeeCode})`}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <p style={{ ...hint, fontSize: "0.8rem", marginTop: "1rem" }}>
            The decision is created as a draft. It opens automatically at the scheduled time; you can also open it
            early from its page. Once open, its text, options, rules and voter count are frozen on-chain.
          </p>

          <div className={styles.navRow}>
            <button type="button" className="btn btn-outline" disabled={isSubmitting} onClick={back} style={navBtn}>
              <ArrowLeft size={15} /> <span>Back</span>
            </button>
            <button type="button" className="btn btn-primary" disabled={isSubmitting} onClick={submit} style={navBtn}>
              {isSubmitting ? (
                <><Loader2 size={16} className="spinner" /><span>Creating…</span></>
              ) : (
                <><CheckCircle2 size={16} /><span>Create decision vote</span></>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
