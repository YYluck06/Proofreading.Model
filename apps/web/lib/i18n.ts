/**
 * Bilingual copy for the screening cockpit.
 *
 * The questionnaire itself lives in config/questionnaire.json (English). This
 * module supplies the Chinese display layer keyed by the same ids, so switching
 * language never touches the scoring configuration or the engine.
 */

export type Locale = "en" | "zh";

export const UI = {
  en: {
    appTitle: "Judicial Compliance Cockpit",
    appSubtitle: "Dynamic risk assessment and tiered intervention for minors",
    env: "Rules + AI",
    caseLabel: "Case",
    roleLabel: "Role",
    studentLabel: "Calibration profile",
    context: "Case context",
    tabs: {
      collect: "Assessment",
      explain: "Rule explanation",
      audit: "Audit & export",
    },
    sections: "Assessment sections",
    answered: "answered",
    score: "Generate assessment",
    scoring: "Scoring…",
    reset: "New case",
    download: "Export JSON",
    print: "Print",
    empty: "No assessment yet — complete the panel and generate one.",
    emptyExplain: "Rule-level detail appears once an assessment exists.",
    emptyAudit: "Nothing to export yet.",
    netRisk: "Net risk",
    totalRisk: "Total risk",
    protection: "Protection",
    coverage: "Coverage",
    level: "Level",
    hardFlags: "Hard flags",
    actions: "Suggested next steps",
    contributions: "Largest contributions",
    item: "Item",
    section: "Section",
    risk: "Risk",
    net: "Net",
    disclaimer: "Decision support only. Not a diagnosis; every result must be reviewed by a qualified professional.",
    exportNote: "The export contains the answers you entered. Desensitise before sharing.",
    explainIntro: "The engine combines a deterministic rule layer with an optional calibrated model.",
    ruleRisk: "Option weights are summed per item, capped by each item's max_risk.",
    ruleNeutral: "Neutral information is discounted before it is subtracted.",
    ruleProtection: "Protection is capped relative to risk so safeguards cannot mask a serious signal.",
    ruleCoverage: "Below the coverage floor the result is reported as insufficient, not banded.",
    version: "Version",
    language: "Language",
    studentTypes: {
      in_school: "In school",
      dropped_out: "Dropped out",
      migrant: "Migrant",
      left_behind: "Left-behind",
    },
  },
  zh: {
    appTitle: "司法合规驾驶舱",
    appSubtitle: "未成年人风险动态评估与分级干预",
    env: "规则 + AI",
    caseLabel: "案件编号",
    roleLabel: "使用角色",
    studentLabel: "校准学生类型",
    context: "案件上下文",
    tabs: {
      collect: "评估采集面板",
      explain: "规则命中解释与可解释性",
      audit: "审计留痕与导出",
    },
    sections: "评估维度",
    answered: "已填写",
    score: "生成合规研判",
    scoring: "研判中…",
    reset: "新建案件",
    download: "导出 JSON",
    print: "打印",
    empty: "尚未生成研判结果，请补充信息后点击「生成合规研判」。",
    emptyExplain: "生成研判结果后，此处展示规则命中细节。",
    emptyAudit: "暂无可以导出的内容。",
    netRisk: "净风险",
    totalRisk: "总风险",
    protection: "保护因子",
    coverage: "覆盖度",
    level: "风险等级",
    hardFlags: "硬性预警",
    actions: "建议处置",
    contributions: "主要贡献项",
    item: "条目",
    section: "维度",
    risk: "风险",
    net: "净值",
    disclaimer: "本系统仅为辅助工具，不构成诊断；任何结论均须由具备资质的专业人员结合事实与证据复核。",
    exportNote: "导出内容包含本次填写的答案，对外提供前请先做脱敏处理。",
    explainIntro: "系统采用「规则引擎 + AI 模型」双引擎结构，规则层结果可完全复现。",
    ruleRisk: "选项权重按条目累加，并受该条目的最大风险值限制。",
    ruleNeutral: "中性信息先做折扣，再参与扣减。",
    ruleProtection: "保护因子按风险比例封顶，避免以保护因素掩盖严重信号。",
    ruleCoverage: "覆盖度低于下限时，只报告「信息不足」，不做分级。",
    version: "版本",
    language: "语言",
    studentTypes: {
      in_school: "在校学生",
      dropped_out: "辍学",
      migrant: "流动",
      left_behind: "留守",
    },
  },
} as const;

/** Chinese display copy keyed by the same ids the config uses. */
export const ZH = {
  sections: {
    A: { title: "家庭监护", description: "监护人情况、教养方式与家庭功能。" },
    B: { title: "个体认知与心理", description: "气质、攻击性、价值观念与自我认同。" },
    C: { title: "社会交往", description: "同伴群体与社区环境。" },
    D: { title: "学校教育", description: "出勤、参与度与法治教育。" },
    E: { title: "网络行为", description: "上网时长、深夜上网、不良内容接触与网络社交。" },
    F: { title: "情感发展", description: "获得的支持与情绪调节能力。" },
    G: { title: "自我管理", description: "时间管理与金钱管理。" },
  } as Record<string, { title: string; description?: string }>,

  items: {
    a1: "监护状况",
    a2: "教养方式",
    a3: "家庭功能",
    a3_1: "家庭沟通",
    a3_2: "家庭冲突",
    b1: "个性与行为",
    b1_1: "冲动控制",
    b1_2: "攻击倾向",
    b2: "价值观念（极端 / 消极）",
    b3: "自我认同",
    c1: "同伴关系",
    c2: "社区环境",
    d1: "学校参与",
    d2: "法治教育",
    e1a: "上网影响日常生活",
    e1b: "深夜上网",
    e2: "不良内容接触",
    e3: "网络社交行为",
    f1: "情感支持",
    f2: "情绪调节",
    g1: "时间管理与自律",
    g2: "金钱管理",
  } as Record<string, string>,

  options: {
    guardian_engaged: "监护人积极参与（保护性）",
    single_parent: "单亲家庭",
    parental_unemployment: "父母失业",
    weak_supervision: "监护缺位 / 监管薄弱",
    chronic_illness: "家中有人患慢性病",
    migrant_family: "流动家庭（频繁搬迁）",
    left_behind: "留守儿童",
    parents_absent: "父母常年外出",
    parents_unreachable: "父母失联",
    no_caregiver: "事实无人监护",

    authoritative: "民主型（讲道理、有边界）",
    traditional: "传统型（重规矩）",
    permissive: "放任型（溺爱）",
    neglectful: "忽视型",
    violent: "暴力型（虐待）",

    positive_values: "积极正向的价值观",
    peer_influenced: "受同伴影响",
    unclear_values: "价值观模糊",
    occasional_extreme: "偶有极端言论",
    extreme_views: "坚定的极端观念",

    no_delinquent_peers: "无不良同伴",
    occasional_delinquent_peers: "偶尔接触不良同伴",
    delinquent_peers: "有稳定的不良同伴群体",
    delinquent_gang: "加入不良团伙",

    supportive_community: "资源充足、安全社区",
    average_community: "一般社区",
    resource_poor_community: "资源匮乏社区",
    unsafe_community: "治安较差",
    high_crime_community: "社区犯罪多发",
    high_risk_community: "已知高风险社区",

    engaged_learner: "积极投入学习",
    occasional_absence: "偶有缺勤",
    occasional_truancy: "偶有逃课",
    chronic_absence: "长期缺勤",
    frequent_truancy: "频繁逃课",
    dropout: "已辍学",

    active_participation: "深度参与法治活动",
    scheduled_lessons: "有固定课程",
    occasional_outreach: "仅偶尔宣传",
    no_legal_education: "未接受法治教育",

    positive_content: "以正向 / 教育内容为主",
    game_content: "游戏内容",
    sexual_content: "色情内容",
    fraud_content: "诈骗信息",
    violent_content: "暴力血腥内容",
    illicit_market_content: "黑灰产 / 地下交易信息",

    healthy_online: "健康的网络关系",
    cyberbullied: "遭受网络欺凌",
    risky_online_circle: "卷入高风险网络圈子",
    cyberbullying_offender: "参与或发起网络欺凌",

    good_financial_skills: "理财观念良好",
    no_debt: "无负债",
    impulse_spending: "偶有冲动消费",
    scam_victim: "曾遭遇诈骗",
    in_debt: "目前负债",
    severe_debt: "严重负债 / 高利贷",
  } as Record<string, string>,

  scales: {
    a3_1: "沟通困难程度（0 = 开放，5 = 严重障碍）",
    a3_2: "冲突强度（0 = 平静，5 = 暴力冲突）",
    b1_1: "冲动程度（0 = 沉稳，5 = 极易失控）",
    b1_2: "攻击行为频率（0 = 无，5 = 频繁）",
    b2: "观念极端程度（0 = 无，5 = 极端）",
    b3: "自我认同混乱（0 = 自信，5 = 混乱 / 自我否定）",
    c1: "同伴影响强度（0 = 无，5 = 非常强）",
    c2: "社区影响强度（0 = 无，5 = 非常强）",
    d1: "逃学频率与持续性（0 = 无，5 = 频繁 / 长期）",
    d2: "法治教育效果（0 = 无，5 = 良好）",
    e1a: "对日常生活的干扰（0 = 无，5 = 严重受影响）",
    e1b: "深夜上网频率（0 = 无，5 = 通宵）",
    e2: "接触频率 / 沉浸程度（0 = 无，5 = 频繁）",
    e3: "影响强度（0 = 无，5 = 非常强）",
    f1: "获得的关心与支持（0 = 匮乏，5 = 充足）",
    f2: "情绪调节困难（0 = 良好，5 = 严重）",
    g1: "时间管理问题（0 = 自律，5 = 混乱）",
    g2: "金钱观念 / 行为问题（0 = 良好，5 = 严重）",
  } as Record<string, string>,
};

export function sectionTitle(locale: Locale, id: string, fallback: string): string {
  return locale === "zh" ? ZH.sections[id]?.title ?? fallback : fallback;
}

export function sectionDescription(locale: Locale, id: string, fallback?: string): string | undefined {
  return locale === "zh" ? ZH.sections[id]?.description ?? fallback : fallback;
}

export function itemTitle(locale: Locale, key: string, fallback: string): string {
  return locale === "zh" ? ZH.items[key] ?? fallback : fallback;
}

export function optionLabel(locale: Locale, id: string, fallback: string): string {
  return locale === "zh" ? ZH.options[id] ?? fallback : fallback;
}

export function scaleLabel(locale: Locale, key: string, fallback: string): string {
  return locale === "zh" ? ZH.scales[key] ?? fallback : fallback;
}
