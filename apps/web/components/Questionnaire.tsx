"use client";

import { useEffect, useMemo, useState } from "react";

import {
  UI,
  itemTitle,
  optionLabel,
  scaleLabel,
  sectionDescription,
  sectionTitle,
  type Locale,
} from "@/lib/i18n";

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

const LEVEL_TEXT: Record<string, { en: string; zh: string }> = {
  insufficient: { en: "Not enough information", zh: "信息不足" },
  green: { en: "Low", zh: "低风险" },
  blue: { en: "Watch", zh: "需关注" },
  yellow: { en: "Elevated", zh: "中高风险" },
  red: { en: "High", zh: "高风险" },
};

const STUDENT_TYPES = ["in_school", "dropped_out", "migrant", "left_behind"] as const;

function flatten(items: ItemDef[]): ItemDef[] {
  return items.flatMap((item) => (item.type === "group" ? flatten(item.subquestions ?? []) : [item]));
}

function newCaseId(): string {
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(
    now.getDate(),
  ).padStart(2, "0")}`;
  return `CASE-${stamp}-${Math.random().toString(16).slice(2, 10)}`;
}

export default function Questionnaire({ config }: { config: QuestionnaireConfig }) {
  const [locale, setLocale] = useState<Locale>("zh");
  const [tab, setTab] = useState<"collect" | "explain" | "audit">("collect");
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [result, setResult] = useState<Evaluation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [caseId, setCaseId] = useState<string>(() => newCaseId());
  const [role, setRole] = useState<string>(config.default_role ?? "");
  const [studentType, setStudentType] = useState<string>("in_school");
  const [open, setOpen] = useState<Record<string, boolean>>({ A: true });

  const t = UI[locale];

  useEffect(() => {
    const saved = window.localStorage.getItem("cockpit.locale");
    if (saved === "en" || saved === "zh") setLocale(saved);
  }, []);

  useEffect(() => {
    window.localStorage.setItem("cockpit.locale", locale);
    document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
  }, [locale]);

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
      const empty = (!merged.options || merged.options.length === 0) && merged.scale === undefined;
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
      setTab("explain");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Network error");
    } finally {
      setBusy(false);
    }
  }

  function download() {
    if (!result) return;
    const record = {
      case_id: caseId,
      student_type: studentType,
      exported_at: new Date().toISOString(),
      evaluation: result,
    };
    const blob = new Blob([JSON.stringify(record, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${caseId}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function reset() {
    setAnswers({});
    setResult(null);
    setError(null);
    setCaseId(newCaseId());
    setTab("collect");
  }

  function renderItem(item: ItemDef) {
    const answer = answers[item.key] ?? {};
    const selected = answer.options ?? [];
    const multi = item.type === "multi" || item.type === "hybrid_multi";
    const hasOptions = (item.options?.length ?? 0) > 0;
    const showScale = scaleActive(item);
    const label = itemTitle(locale, item.key, item.title);

    return (
      <div className="item" key={item.key}>
        <h3>{label}</h3>
        {item.max_risk ? (
          <p className="hint">
            {locale === "zh"
              ? `本条目风险合计上限 ${item.max_risk}`
              : `Combined risk from this item is capped at ${item.max_risk}.`}
          </p>
        ) : null}

        {hasOptions ? (
          <div className="options" role={multi ? "group" : "radiogroup"} aria-label={label}>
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
                  <span>{optionLabel(locale, option.id, option.label)}</span>
                </label>
              );
            })}
          </div>
        ) : null}

        {showScale && item.scale ? (
          <div className="scale">
            <span className="hint" style={{ margin: 0 }}>
              {scaleLabel(locale, item.key, item.scale.label)}
            </span>
            <input
              type="range"
              min={0}
              max={5}
              step={1}
              value={answer.scale ?? 0}
              aria-label={scaleLabel(locale, item.key, item.scale.label)}
              onChange={(event) => update(item.key, { scale: Number(event.target.value) })}
            />
            <output>{answer.scale ?? 0}</output>
          </div>
        ) : null}
      </div>
    );
  }

  const top = result
    ? [...result.items].filter((i) => i.risk > 0).sort((a, b) => b.net - a.net).slice(0, 8)
    : [];

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="mark">◈</span>
          <div>
            <strong>{t.appTitle}</strong>
            <small>{t.appSubtitle}</small>
          </div>
        </div>
        <div className="topmeta">
          <span className="chip">{t.env}</span>
          <span className="chip">v{config.engine_version ?? "2.0.0"}</span>
          <span className="chip mono">{caseId}</span>
          <button className="lang" onClick={() => setLocale(locale === "zh" ? "en" : "zh")} aria-label={t.language}>
            {locale === "zh" ? "EN" : "中文"}
          </button>
        </div>
      </header>

      <div className="body">
        <aside className="sidebar">
          <h2>{t.context}</h2>

          <label className="field">
            <span>{t.caseLabel}</span>
            <input value={caseId} onChange={(event) => setCaseId(event.target.value)} />
          </label>

          <label className="field">
            <span>{t.roleLabel}</span>
            <select value={role} onChange={(event) => setRole(event.target.value)}>
              {(config.roles ?? ["default"]).map((entry) => (
                <option key={entry} value={entry}>
                  {locale === "zh" ? (entry === "default" ? "专业人员" : entry) : entry}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>{t.studentLabel}</span>
            <select value={studentType} onChange={(event) => setStudentType(event.target.value)}>
              {STUDENT_TYPES.map((entry) => (
                <option key={entry} value={entry}>
                  {(t.studentTypes as Record<string, string>)[entry]}
                </option>
              ))}
            </select>
          </label>

          <div className="progressbox">
            <div className="progresshead">
              <span>
                {answered} / {items.length} {t.answered}
              </span>
              <span>{ratio}%</span>
            </div>
            <div className="bar">
              <i style={{ width: `${ratio}%` }} />
            </div>
          </div>

          <button className="primary wide" onClick={submit} disabled={busy || answered === 0}>
            {busy ? t.scoring : t.score}
          </button>

          {result ? (
            <div className={`verdict ${result.alert.id}`}>
              <span className="k">{t.level}</span>
              <strong>{LEVEL_TEXT[result.alert.id]?.[locale] ?? result.alert.id}</strong>
              <span className="v">
                {t.netRisk} {result.scores.net_risk_score.toFixed(2)}
              </span>
            </div>
          ) : null}

          <p className="sidebar-note">{t.disclaimer}</p>
        </aside>

        <main className="main">
          <nav className="tabs" role="tablist">
            {(["collect", "explain", "audit"] as const).map((key) => (
              <button
                key={key}
                role="tab"
                aria-selected={tab === key}
                className={tab === key ? "active" : ""}
                onClick={() => setTab(key)}
              >
                {t.tabs[key]}
              </button>
            ))}
          </nav>

          {error ? <div className="alert error">{error}</div> : null}

          {tab === "collect" ? (
            <div className="panel">
              {config.sections.map((section) => {
                const isOpen = open[section.id] ?? false;
                return (
                  <section className={`group${isOpen ? " open" : ""}`} key={section.id}>
                    <button
                      className="grouphead"
                      onClick={() => setOpen((prev) => ({ ...prev, [section.id]: !isOpen }))}
                      aria-expanded={isOpen}
                    >
                      <span className="letter">{section.id}</span>
                      <span className="gtitle">
                        {sectionTitle(locale, section.id, section.title)}
                        <small>{sectionDescription(locale, section.id, section.description)}</small>
                      </span>
                      <span className="chev">{isOpen ? "−" : "+"}</span>
                    </button>
                    {isOpen ? (
                      <div className="groupbody">
                        {section.items.map((item) =>
                          item.type === "group" ? (
                            <div key={item.key}>
                              <div className="item">
                                <h3>{itemTitle(locale, item.key, item.title)}</h3>
                              </div>
                              {(item.subquestions ?? []).map((sub) =>
                                renderItem({ ...sub, section_title: section.title }),
                              )}
                            </div>
                          ) : (
                            renderItem({ ...item, section_title: section.title })
                          ),
                        )}
                      </div>
                    ) : null}
                  </section>
                );
              })}
            </div>
          ) : null}

          {tab === "explain" ? (
            <div className="panel">
              {!result ? (
                <div className="alert info">{t.emptyExplain}</div>
              ) : (
                <>
                  <div className={`banner ${result.alert.id}`}>
                    <strong>{result.alert.headline}</strong>
                    <span>{result.alert.label}</span>
                  </div>

                  <div className="metrics">
                    <div className="metric">
                      <div className="k">{t.netRisk}</div>
                      <div className="v">{result.scores.net_risk_score.toFixed(2)}</div>
                    </div>
                    <div className="metric">
                      <div className="k">{t.totalRisk}</div>
                      <div className="v">{result.scores.total_risk.toFixed(2)}</div>
                    </div>
                    <div className="metric">
                      <div className="k">{t.protection}</div>
                      <div className="v">{result.scores.effective_protection.toFixed(2)}</div>
                    </div>
                    <div className="metric">
                      <div className="k">{t.coverage}</div>
                      <div className="v">{Math.round(result.coverage.ratio * 100)}%</div>
                    </div>
                  </div>

                  <ul className="rules">
                    <li>{t.ruleRisk}</li>
                    <li>{t.ruleNeutral}</li>
                    <li>{t.ruleProtection}</li>
                    <li>{t.ruleCoverage}</li>
                  </ul>

                  {result.hard_flags.length ? (
                    <div className="alert error">
                      <strong>{t.hardFlags}</strong>
                      <ul>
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
                      <h3 className="sub">{t.actions}</h3>
                      <ul className="actions">
                        {result.alert.actions.map((action) => (
                          <li key={action}>{action}</li>
                        ))}
                      </ul>
                    </>
                  ) : null}

                  {top.length ? (
                    <>
                      <h3 className="sub">{t.contributions}</h3>
                      <table className="contrib">
                        <thead>
                          <tr>
                            <th>{t.item}</th>
                            <th>{t.section}</th>
                            <th className="num">{t.risk}</th>
                            <th className="num">{t.net}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {top.map((item) => (
                            <tr key={item.key}>
                              <td>{itemTitle(locale, item.key, item.title)}</td>
                              <td>{item.section_title}</td>
                              <td className="num">{item.risk.toFixed(2)}</td>
                              <td className="num">{item.net.toFixed(2)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </>
                  ) : null}
                </>
              )}
            </div>
          ) : null}

          {tab === "audit" ? (
            <div className="panel">
              {!result ? (
                <div className="alert info">{t.emptyAudit}</div>
              ) : (
                <>
                  <dl className="audit">
                    <dt>{t.caseLabel}</dt>
                    <dd className="mono">{caseId}</dd>
                    <dt>eval_id</dt>
                    <dd className="mono">{result.eval_id}</dd>
                    <dt>{t.roleLabel}</dt>
                    <dd>{result.role}</dd>
                    <dt>{t.studentLabel}</dt>
                    <dd>{t.studentTypes[studentType as (typeof STUDENT_TYPES)[number]] ?? studentType}</dd>
                    <dt>engine</dt>
                    <dd className="mono">
                      v{result.engine_version} · questionnaire v{result.questionnaire_version}
                    </dd>
                    <dt>generated_at</dt>
                    <dd className="mono">{new Date(result.generated_at).toISOString()}</dd>
                  </dl>
                  <p className="hint">{t.exportNote}</p>
                  <div className="row">
                    <button className="primary" onClick={download}>
                      {t.download}
                    </button>
                    <button className="ghost" onClick={() => window.print()}>
                      {t.print}
                    </button>
                    <button className="ghost" onClick={reset}>
                      {t.reset}
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : null}
        </main>
      </div>

      <footer className="footer">{t.disclaimer}</footer>
    </div>
  );
}
