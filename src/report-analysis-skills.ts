// Bundled analysis skill methods, adapted from the installed analysis-* skills.
// Keep these available offline; report generation does not depend on Codex or filesystem paths.
export const REPORT_ANALYSIS_SKILLS: ReadonlyArray<{ id: string; guidance: string }> = [
  {
    "id": "analysis-composition",
    "guidance": "查看分类金额与占比是否同向，核对分类是否互斥。比例只使用已有结果，不能用占比上升推断金额上升。"
  },
  {
    "id": "analysis-anomaly",
    "guidance": "对照相近时期和历史分布，检查季节、节假日、漏记及少数大额付款。最大一笔未必异常，不自动删除或判断动机。"
  },
  {
    "id": "analysis-attribution",
    "guidance": "区分频率、平均付款金额和少数大额记录。比较剔除前后结果，检查有无相反变化抵消，重叠对象不能重复加总。统计分解不能证明原因。"
  },
  {
    "id": "analysis-comparison",
    "guidance": "先核对日期、筛选、有效天数和计量单位。区分实际合计与折算值，基期为零不报增长率。"
  },
  {
    "id": "analysis-correlation",
    "guidance": "同一天出现可能来自同一笔付款或周末效应。没有验证结果，不宣称显著相关或因果关系。"
  },
  {
    "id": "analysis-data-preparation",
    "guidance": "注意备注同义词、跨分类记账和缺失日期。明细仅为当前页，不能把样本当成全部。仅使用提供的只读数据。"
  },
  {
    "id": "analysis-insight-card",
    "guidance": "优先解释对读者有用的变化，标明关键证据和局限，不强行给建议。"
  },
  {
    "id": "analysis-investigation",
    "guidance": "把猜想转成能核实的问题，寻找会推翻初步解释的证据。已知事实、可能原因与未知条件分开写。"
  },
  {
    "id": "analysis-ltv",
    "guidance": "个人账本没有客户价值数据，不推算客户终身价值。"
  },
  {
    "id": "analysis-pareto",
    "guidance": "检查支出是否集中在少数交易，结合扣除后的金额判断。不能预设二八比例。"
  },
  {
    "id": "analysis-rfm",
    "guidance": "不把消费频次套入客户分群，不推断用户价值。"
  },
  {
    "id": "analysis-forecast",
    "guidance": "历史趋势仅说明已记录变化，不据此预测未来付款或承诺节省金额。"
  },
  {
    "id": "analysis-retention",
    "guidance": "多周持续出现可提示重复行为，不推断客户留存率。"
  },
  {
    "id": "analysis-funnel",
    "guidance": "账本没有完整行为步骤，不能推断转化率或流失原因。"
  }
];

export const REPORT_SKILLS_GUIDANCE = `\n\n以下是内置分析技能的方法。根据当前报告问题与实际提供的数据自行选择适用方法；这些是分析指导，不是已经执行的工具或计算结果。优先使用程序已计算的证据，无法核验的数据、计算和模型结果不得编造。个人账本通常没有客户、获客批次、行为事件或完整预测样本，不满足条件时不要输出留存、漏斗、RFM、LTV或预测结论；不要为了使用技能而强行生成内容。数据加工仅指理解已有计算口径，不操作或修改用户数据。保留现有报告格式及证据引用要求。\n` + REPORT_ANALYSIS_SKILLS.map(skill => `\n[${skill.id}] ${skill.guidance}`).join("\n");
