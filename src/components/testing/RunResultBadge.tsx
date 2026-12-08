import type { TestRunResult } from "@/lib/api/testing.functions";

const RESULT_STYLE: Record<TestRunResult, string> = {
  success: "bg-success/10 text-success",
  failed: "bg-danger/10 text-danger",
};

// Result of a finished run next to its status: COMPLETED only says the
// cases finished processing, this says whether any of them failed.
export function RunResultBadge({
  result,
  failed,
  total,
  className = "text-[11px] px-2 py-0.5",
}: {
  result: TestRunResult | null;
  failed: number;
  total: number;
  className?: string;
}) {
  if (!result) return <span className="text-[11px] text-text-secondary">—</span>;
  return (
    <span
      data-testid="test-run-result"
      title={`${failed} de ${total} casos fallidos`}
      className={`font-semibold rounded-md whitespace-nowrap ${className} ${RESULT_STYLE[result]}`}
    >
      {result}
      <span className="font-normal tabular-nums">
        {" "}
        · {failed}/{total} fallidos
      </span>
    </span>
  );
}
