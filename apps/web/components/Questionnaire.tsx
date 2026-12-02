"use client";

import { useMemo, useState } from "react";

/* ---------- shapes of the generated configuration ---------- */

type ItemType = "mcq" | "multi" | "scale" | "group" | "hybrid" | "hybrid_multi";

interface OptionDef {
  id: string;
  label: string;
  risk: number;
  neutral: number;
  protection: number;
  hard_trigger?: boolean;
  activates_scale?: boolean;
}

interface ScaleDef {
  label: string;
  map_to: "risk" | "protection";
  hard_threshold?: number | null;
}

interface ItemDef {
  key: string;
  title: string;
  type: ItemType;
  section_id: string;
  section_title: string;
  options?: OptionDef[];
  scale?: ScaleDef | null;
  max_risk?: number | null;
  subquestions?: ItemDef[];
}

interface SectionDef {
  id: string;
  title: string;
  description?: string;
  items: ItemDef[];
}

export interface QuestionnaireConfig {
  title: string;
  description?: string;
  disclaimer?: string;
  sections: SectionDef[];
  default_role?: string;
  roles?: string[];
  questionnaire_version?: string;
  engine_version?: string;
}

interface Evaluation {
  eval_id: string;
  generated_at: string;
  engine_version: string;
  questionnaire_version: string;
  role: string;
  alert: { id: string; label: string; headline: string; actions: string[] };
  scores: {
    total_risk: number;
    total_neutral: number;
    total_protection: number;
    effective_neutral: number;
    effective_protection: number;
    protection_cap_factor: number;
    core_risk: number;
    net_risk_score: number;
  };
  hard_flags: { key: string; title: string; reason: string }[];
  items: {
    key: string;
    title: string;
    section_title: string;
    selected_labels: string[];
    scale_value: number | null;
    risk: number;
    protection: number;
    net: number;
    hard_flag: boolean;
  }[];
  coverage: { answered_items: number; scoreable_items: number; ratio: number; complete: boolean };
  notes: string[];
  disclaimer: string;
}

type Answer = { options?: string[]; scale?: number };
type AnswerMap = Record<string, Answer>;

const LEVEL_TEXT: Record<string, string> = {
  insufficient: "Not enough information",
  green: "Low",
  blue: "Watch",
  yellow: "Elevated",
  red: "High",
};

function flatten(items: ItemDef[]): ItemDef[] {
  return items.flatMap((item) => (item.type === "group" ? flatten(item.subquestions ?? []) : [item]));
}

export default function Questionnaire({ config }: { config: QuestionnaireConfig }) {
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [result, setResult] = useState<Evaluation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [role, setRole] = useState<string>(config.default_role ?? "");

  const items = useMemo(() => config.sections.flatMap((s) => flatten(s.items)), [config]);
  const answered = useMemo(
    () =>
      items.filter((item) => {
        const answer = answers[item.key];
        return Boolean(answer && ((answer.options && answer.options.length) || answer.scale !== undefined));
      }).length,
    [answers, items],
  );
  const ratio = items.length ? Math.round((answered / items.length) * 100) : 0;

  function update(key: string, patch: Answer) {
    setAnswers((prev) => {
      const next = { ...prev };
      const merged = { ...next[key], ...patch };
      const empty =
        (!merged.options || merged.options.length === 0) && merged.scale === undefined;
      if (empty) delete next[key];
      else next[key] = merged;
      return next;
    });
  }

  function toggleOption(item: ItemDef, optionId: string, multi: boolean) {
    const current = answers[item.key]?.options ?? [];
    if (multi) {
      const next = current.includes(optionId)
        ? current.filter((id) => id !== optionId)
        : [...current, optionId];
      update(item.key, { options: next });
      return;
    }
    update(item.key, { options: [optionId], scale: undefined });
  }

  function scaleActive(item: ItemDef): boolean {
    if (item.type === "scale") return true;
    const selected = answers[item.key]?.options ?? [];
    const options = item.options ?? [];
    return selected.some((id) => options.find((o) => o.id === id)?.activates_scale);
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/evaluate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ answers, role: role || undefined }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload?.error?.message ?? `Request failed (${response.status})`);
        return;
      }
      setResult(payload as Evaluation);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Network error");
    } finally {
      setBusy(false);
    }
  }

  function download() {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `screening-${result.eval_id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function reset() {
    setAnswers({});
    setResult(null);
    setError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderItem(item: ItemDef) {
    const answer = answers[item.key] ?? {};
    const selected = answer.options ?? [];
    const multi = item.type === "multi" || item.type === "hybrid_multi";
    const hasOptions = (item.options?.length ?? 0) > 0;
    const showScale = scaleActive(item);

    return (
      <div className="item" key={item.key}>
        <h3>{item.title}</h3>
        {item.max_risk ? <p className="hint">Combined risk from this item is capped at {item.max_risk}.</p> : null}

        {hasOptions ? (
          <div className="options" role={multi ? "group" : "radiogroup"} aria-label={item.title}>
            {(item.options ?? []).map((option) => {
              const isSelected = selected.includes(option.id);
              return (
                <label className={`opt${isSelected ? " selected" : ""}`} key={option.id}>
                  <input
                    type={multi ? "checkbox" : "radio"}
                    name={item.key}
                    checked={isSelected}
                    onChange={() => toggleOption(item, option.id, multi)}
                  />
                  <span>{option.label}</span>
                </label>
              );
            })}
          </div>
        ) : null}

        {showScale && item.scale ? (
          <div className="scale">
            <span className="hint" style={{ margin: 0 }}>
              {item.scale.label}
            </span>
            <input
              type="range"
              min={0}
              max={5}
              step={1}
              value={answer.scale ?? 0}
              aria-label={item.scale.label}
              onChange={(event) => update(item.key, { scale: Number(event.target.value) })}
            />
            <output>{answer.scale ?? 0}</output>
          </div>
        ) : null}
      </div>
    );
  }

  if (result) {
    const top = [...result.items].filter((i) => i.risk > 0).sort((a, b) => b.net - a.net).slice(0, 6);
    return (
      <main className="wrap">
        <div className="masthead">
          <div>
            <h1>Screening summary</h1>
            <p>
              Evaluation <code>{result.eval_id}</code> · {new Date(result.generated_at).toLocaleString()} ·
              engine {result.engine_version}
            </p>
          </div>
          <span className="badge">{result.coverage.complete ? "Complete" : "Partial coverage"}</span>
        </div>

        <section className="result">
          <span className={`level ${result.alert.id}`}>
            {LEVEL_TEXT[result.alert.id] ?? result.alert.id}
          </span>
          <h2 style={{ marginTop: 14 }}>{result.alert.headline}</h2>
          <p className="lead">{result.alert.label}</p>

          <div className="metrics">
            <div className="metric">
              <div className="k">Net risk</div>
              <div className="v">{result.scores.net_risk_score.toFixed(2)}</div>
            </div>
            <div className="metric">
              <div className="k">Total risk</div>
              <div className="v">{result.scores.total_risk.toFixed(2)}</div>
            </div>
            <div className="metric">
              <div className="k">Protection</div>
              <div className="v">{result.scores.effective_protection.toFixed(2)}</div>
            </div>
            <div className="metric">
              <div className="k">Coverage</div>
              <div className="v">{Math.round(result.coverage.ratio * 100)}%</div>
            </div>
          </div>

          {result.hard_flags.length ? (
            <div className="disclaimer" style={{ marginTop: 4 }}>
              <strong>Hard flags</strong>
              <ul style={{ margin: "8px 0 0", paddingLeft: 20 }}>
                {result.hard_flags.map((flag) => (
                  <li key={flag.key}>
                    <strong>{flag.title}</strong> — {flag.reason}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {result.alert.actions.length ? (
            <>
              <h3 style={{ fontSize: 15, marginBottom: 6 }}>Suggested next steps</h3>
              <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14 }}>
                {result.alert.actions.map((action) => (
                  <li key={action}>{action}</li>
                ))}
              </ul>
            </>
          ) : null}

          {top.length ? (
            <>
              <h3 style={{ fontSize: 15, margin: "20px 0 0" }}>Largest contributions</h3>
              <table className="contrib">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Section</th>
                    <th style={{ textAlign: "right" }}>Risk</th>
                    <th style={{ textAlign: "right" }}>Net</th>
                  </tr>
                </thead>
                <tbody>
                  {top.map((item) => (
                    <tr key={item.key}>
                      <td>{item.title}</td>
                      <td>{item.section_title}</td>
                      <td className="num">{item.risk.toFixed(2)}</td>
                      <td className="num">{item.net.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : null}

          <p className="footnote">{result.disclaimer}</p>

          <div className="row">
            <button className="primary" onClick={download}>
              Download JSON
            </button>
            <button className="ghost" onClick={reset}>
              Start a new screening
            </button>
            <button className="ghost" onClick={() => window.print()}>
              Print
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="wrap">
      <div className="masthead">
        <div>
          <h1>{config.title}</h1>
          <p>{config.description}</p>
        </div>
        <span className="badge">v{config.questionnaire_version ?? "2.0"}</span>
      </div>

      <div className="disclaimer">{config.disclaimer}</div>

      {config.roles && config.roles.length > 1 ? (
        <div className="section" style={{ paddingBottom: 20 }}>
          <h2>Respondent role</h2>
          <div className="options" role="radiogroup" aria-label="Respondent role">
            {config.roles.map((entry) => (
              <label className={`opt${role === entry ? " selected" : ""}`} key={entry}>
                <input type="radio" name="role" checked={role === entry} onChange={() => setRole(entry)} />
                <span>{entry}</span>
              </label>
            ))}
          </div>
        </div>
      ) : null}

      {config.sections.map((section) => (
        <section className="section" key={section.id}>
          <h2>
            {section.id} · {section.title}
          </h2>
          {section.items.map((item) =>
            item.type === "group" ? (
              <div key={item.key}>
                <div className="item" style={{ paddingBottom: 4 }}>
                  <h3 style={{ marginBottom: 2 }}>{item.title}</h3>
                </div>
                {(item.subquestions ?? []).map((sub) => renderItem({ ...sub, section_title: section.title }))}
              </div>
            ) : (
              renderItem({ ...item, section_title: section.title })
            ),
          )}
        </section>
      ))}

      {error ? (
        <div className="disclaimer" style={{ borderColor: "var(--bad)" }}>
          {error}
        </div>
      ) : null}

      <div className="subbar">
        <span className="progress">
          {answered} / {items.length} answered
        </span>
        <span className="bar">
          <i style={{ width: `${ratio}%` }} />
        </span>
        <button className="primary" onClick={submit} disabled={busy || answered === 0}>
          {busy ? "Scoring…" : "Score"}
        </button>
      </div>
    </main>
  );
}
