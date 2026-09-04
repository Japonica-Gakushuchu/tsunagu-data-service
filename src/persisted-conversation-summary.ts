const STATUS_LABELS: Record<string, string> = {
  normal: "普段通り",
  attention: "注意して確認",
  review_required: "人による確認が必要",
};

const DAILY_STATE_LABELS: Record<string, string> = {
  meal: "食事",
  sleep: "睡眠",
  outing: "外出",
  mood: "気分",
  activity: "活動",
  physicalCondition: "体調",
};

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

export function buildPersistedConversationSummary(analysis: Record<string, unknown>): string {
  const status = typeof analysis.status === "string" ? analysis.status : "unknown";
  const dailyState = record(analysis.dailyState);
  const details = Object.entries(DAILY_STATE_LABELS).flatMap(([key, label]) => {
    const summary = record(dailyState?.[key])?.summary;
    return typeof summary === "string" && summary.trim()
      ? [`${label}: ${summary.replace(/\s+/gu, " ").trim()}`]
      : [];
  });
  const nextCallTopics = Array.isArray(analysis.nextCallTopics) ? analysis.nextCallTopics : [];
  const topics = nextCallTopics.slice(0, 3).flatMap((value) => {
    const topic = record(value)?.topic;
    return typeof topic === "string" && topic.trim()
      ? [`次回: ${topic.replace(/\s+/gu, " ").trim()}`]
      : [];
  });
  return [`判定: ${STATUS_LABELS[status] ?? status}`, ...details, ...topics]
    .join("\n")
    .slice(0, 2_000);
}
