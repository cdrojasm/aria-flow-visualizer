import { CopyButton } from "./CopyButton";

const LONG_VALUE_LENGTH = 80;

/** Alert values such as history JSON: one clipped line, full value on hover or copy. */
export function LongValue({ value }: { value: string }) {
  if (value.length <= LONG_VALUE_LENGTH) return <>{value}</>;
  return (
    <span className="inline-flex max-w-full items-center gap-1 align-bottom">
      <span title={value} className="min-w-0 max-w-[26rem] truncate">
        {value}
      </span>
      <CopyButton text={value} label="Copiar valor completo" />
    </span>
  );
}
