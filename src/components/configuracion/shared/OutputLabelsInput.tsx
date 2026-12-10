import { useEffect, useState } from "react";

/** Keeps the user's separators while editing; the configuration stores a normalized list. */
export function OutputLabelsInput({
  labels,
  onChange,
  disabled,
  placeholder,
}: {
  labels: string[];
  onChange: (labels: string[]) => void;
  disabled?: boolean;
  placeholder: string;
}) {
  const canonical = labels.join(", ");
  const [draft, setDraft] = useState(canonical);

  useEffect(() => setDraft(canonical), [canonical]);

  const commit = () => {
    const next = draft
      .split(",")
      .map((label) => label.trim())
      .filter(Boolean);
    setDraft(next.join(", "));
    onChange(next);
  };

  return (
    <input
      value={draft}
      disabled={disabled}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commit();
        }
      }}
      placeholder={placeholder}
      className="w-full h-9 rounded-md border border-border px-3 text-[13px]"
    />
  );
}
