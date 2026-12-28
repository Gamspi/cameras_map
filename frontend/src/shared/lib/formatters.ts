export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return "—";
  }

  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  if (hours > 0) {
    return `${hours} ч ${minutes} мин ${secs} с`;
  }
  if (minutes > 0) {
    return `${minutes} мин ${secs} с`;
  }
  return `${secs} с`;
}

export function formatResolution(
  width: number | null | undefined,
  height: number | null | undefined,
): string {
  if (!width || !height) return "—";
  return `${width} × ${height}`;
}

export function formatFps(fps: number | null | undefined): string {
  if (fps === null || fps === undefined || !Number.isFinite(fps)) return "—";
  return Number.isInteger(fps) ? String(fps) : fps.toFixed(1).replace(".", ",");
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return `${pad2(date.getDate())}.${pad2(date.getMonth() + 1)}.${date.getFullYear()}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return `${pad2(date.getDate())}.${pad2(date.getMonth() + 1)}.${date.getFullYear()} ${pad2(
    date.getHours(),
  )}:${pad2(date.getMinutes())}`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return "—";
  }
  if (bytes < 1024) return `${bytes} Б`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 10 ? 0 : 1).replace(".", ",")} КБ`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 0 : 1).replace(".", ",")} МБ`;
  const gb = mb / 1024;
  return `${gb.toFixed(2).replace(".", ",")} ГБ`;
}

/**
 * Parses `hh:mm:ss`, `mm:ss`, or `ss` input into seconds.
 * Returns `undefined` when empty or invalid.
 */
export function parseDurationInput(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;

  const parts = trimmed.split(":");
  if (parts.length > 3) return undefined;

  const nums = parts.map((p) => {
    if (!/^\d+$/.test(p.trim())) return Number.NaN;
    return Number(p.trim());
  });

  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return undefined;

  if (nums.length === 1) {
    return nums[0];
  }
  if (nums.length === 2) {
    const [mm, ss] = nums;
    if (ss >= 60) return undefined;
    return mm * 60 + ss;
  }
  const [hh, mm, ss] = nums;
  if (mm >= 60 || ss >= 60) return undefined;
  return hh * 3600 + mm * 60 + ss;
}

export type DatePreset = "today" | "7d" | "30d" | "all";

function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function getDatePresetRange(preset: DatePreset): {
  date_from?: string;
  date_to?: string;
} {
  if (preset === "all") return {};

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dateTo = toIsoDate(today);

  if (preset === "today") {
    return { date_from: dateTo, date_to: dateTo };
  }

  const daysBack = preset === "7d" ? 6 : 29;
  const from = new Date(today);
  from.setDate(today.getDate() - daysBack);
  return { date_from: toIsoDate(from), date_to: dateTo };
}
