import { cn } from "@shared/lib";
import type {
  AnalysisResultPayload,
  AnalysisType,
  SpeedResult,
  TrafficResult,
} from "../model/types";

export interface AnalysisResultViewProps {
  type: AnalysisType;
  result: AnalysisResultPayload | null;
  error?: string | null;
  className?: string;
}

const CLASS_LABELS: Record<string, string> = {
  car: "Легковые авто",
  truck: "Грузовики",
  bus: "Автобусы",
  motorcycle: "Мотоциклы",
  person: "Пешеходы",
};

function isTrafficResult(value: AnalysisResultPayload): value is TrafficResult {
  return (
    typeof value === "object" &&
    value !== null &&
    "total" in value &&
    "by_class" in value &&
    typeof value.by_class === "object" &&
    value.by_class !== null
  );
}

function isSpeedResult(value: AnalysisResultPayload): value is SpeedResult {
  return (
    typeof value === "object" &&
    value !== null &&
    "avg_speed_kmh" in value &&
    "max_speed_kmh" in value &&
    "min_speed_kmh" in value
  );
}

export function AnalysisResultView({
  type,
  result,
  error,
  className,
}: AnalysisResultViewProps) {
  if (error) {
    return (
      <div
        className={cn("va-analysis-result", className)}
        style={{ color: "var(--color-status-error-text)" }}
      >
        Ошибка анализа: {error}
      </div>
    );
  }

  if (!result) {
    return (
      <div
        className={cn("va-analysis-result", className)}
        style={{ color: "var(--color-text-muted)" }}
      >
        Результат ещё не готов.
      </div>
    );
  }

  if (type === "traffic" && isTrafficResult(result)) {
    const entries = Object.entries(result.by_class).sort((a, b) => b[1] - a[1]);
    const maxCount = Math.max(1, ...entries.map(([, count]) => count));

    return (
      <div className={cn("va-analysis-result", className)}>
        <div className="va-analysis-summary-grid">
          <div className="va-analysis-stat">
            <div className="va-analysis-stat-label">Всего объектов</div>
            <div className="va-analysis-stat-value">{result.total}</div>
          </div>
          <div className="va-analysis-stat">
            <div className="va-analysis-stat-label">Классов</div>
            <div className="va-analysis-stat-value">{entries.length}</div>
          </div>
        </div>

        <div className="va-analysis-bars">
          {entries.map(([key, count]) => (
            <div key={key} className="va-analysis-bar-row">
              <span className="va-analysis-bar-label">
                {CLASS_LABELS[key] ?? key}
              </span>
              <div className="va-analysis-bar-track">
                <div
                  className="va-analysis-bar-fill"
                  style={{ width: `${Math.round((count / maxCount) * 100)}%` }}
                />
              </div>
              <span className="va-analysis-bar-count">{count}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (type === "speed" && isSpeedResult(result)) {
    const unit = result.unit || "км/ч";
    return (
      <div className={cn("va-analysis-result", className)}>
        <div className="va-analysis-summary-grid">
          <div className="va-analysis-stat">
            <div className="va-analysis-stat-label">Средняя скорость</div>
            <div className="va-analysis-stat-value">
              {result.avg_speed_kmh.toFixed(1).replace(".", ",")} {unit === "km/h" ? "км/ч" : unit}
            </div>
          </div>
          <div className="va-analysis-stat">
            <div className="va-analysis-stat-label">Максимум</div>
            <div className="va-analysis-stat-value">
              {result.max_speed_kmh.toFixed(1).replace(".", ",")} {unit === "km/h" ? "км/ч" : unit}
            </div>
          </div>
          <div className="va-analysis-stat">
            <div className="va-analysis-stat-label">Минимум</div>
            <div className="va-analysis-stat-value">
              {result.min_speed_kmh.toFixed(1).replace(".", ",")} {unit === "km/h" ? "км/ч" : unit}
            </div>
          </div>
          {typeof result.samples === "number" && (
            <div className="va-analysis-stat">
              <div className="va-analysis-stat-label">Замеров</div>
              <div className="va-analysis-stat-value">{result.samples}</div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <pre
      className={cn("va-analysis-result", className)}
      style={{
        margin: 0,
        padding: 10,
        borderRadius: "var(--radius-md)",
        backgroundColor: "var(--color-surface-subtle)",
        overflowX: "auto",
        fontSize: 12,
      }}
    >
      {JSON.stringify(result, null, 2)}
    </pre>
  );
}
