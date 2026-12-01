import React from 'react';
import { ChevronLeft, ChevronRight } from '@mui/icons-material';

interface PaginationProps {
  total: number;
  pageSize?: number;
  page: number;
  onPageChange: (page: number) => void;
}

export const Pagination: React.FC<PaginationProps> = ({
  total,
  pageSize = 10,
  page,
  onPageChange,
}) => {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
      <p className="text-[var(--muted)] font-semibold">
        Showing {start}-{end} of {total}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}
        >
          <ChevronLeft sx={{ fontSize: 14 }} /> Prev
        </button>
        <span className="font-extrabold text-[var(--ink)]">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages}
          className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}
        >
          Next <ChevronRight sx={{ fontSize: 14 }} />
        </button>
      </div>
    </div>
  );
};

export const usePagination = (total: number, pageSize = 10) => {
  const [page, setPage] = React.useState(1);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (page > totalPages) setPage(totalPages);
  const start = (page - 1) * pageSize;
  return { page, setPage, start, pageSize, totalPages };
};
