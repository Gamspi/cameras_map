import { useEffect, useState } from "react";
import { cn } from "@shared/lib";
import { Icon } from "./Icon";

export interface PaginationProps {
  total: number;
  offset: number;
  limit: number;
  pageSizeOptions?: number[];
  onPageChange: (nextOffset: number) => void;
  onLimitChange: (nextLimit: number) => void;
  className?: string;
}

export function Pagination({
  total,
  offset,
  limit,
  pageSizeOptions = [50, 100, 200],
  onPageChange,
  onLimitChange,
  className,
}: PaginationProps) {
  const safeLimit = Math.max(1, limit);
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const currentPage = Math.min(totalPages, Math.floor(offset / safeLimit) + 1);

  const [pageInput, setPageInput] = useState<string>(String(currentPage));

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  const goToPage = (page: number) => {
    const clamped = Math.min(totalPages, Math.max(1, Math.floor(page)));
    setPageInput(String(clamped));
    onPageChange((clamped - 1) * safeLimit);
  };

  const commitInput = () => {
    const parsed = Number.parseInt(pageInput, 10);
    if (Number.isFinite(parsed)) {
      goToPage(parsed);
    } else {
      setPageInput(String(currentPage));
    }
  };

  return (
    <div className={cn("va-pagination", className)}>
      <div className="va-pagination-group">
        <span>Результатов на странице:</span>
        <span className="va-pagination-sizes">
          {pageSizeOptions.map((size) => (
            <button
              key={size}
              type="button"
              className={cn(
                "va-pagination-size-btn",
                size === safeLimit && "is-active",
              )}
              onClick={() => {
                if (size !== safeLimit) {
                  onLimitChange(size);
                }
              }}
            >
              {size}
            </button>
          ))}
        </span>
      </div>

      <div className="va-pagination-group">
        <span>Страница:</span>
        <input
          type="text"
          inputMode="numeric"
          aria-label="Номер страницы"
          className="va-pagination-page-input"
          value={pageInput}
          onChange={(event) => setPageInput(event.target.value.replace(/[^\d]/g, ""))}
          onBlur={commitInput}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              commitInput();
            }
          }}
        />
        <span>из {totalPages}</span>
      </div>

      <div className="va-pagination-arrows">
        <button
          type="button"
          className="va-pagination-arrow"
          disabled={currentPage <= 1}
          aria-label="Предыдущая страница"
          onClick={() => goToPage(currentPage - 1)}
        >
          <Icon name="caretLeft" size={16} />
        </button>
        <button
          type="button"
          className="va-pagination-arrow"
          disabled={currentPage >= totalPages}
          aria-label="Следующая страница"
          onClick={() => goToPage(currentPage + 1)}
        >
          <Icon name="caretRightDark" size={16} />
        </button>
      </div>
    </div>
  );
}
