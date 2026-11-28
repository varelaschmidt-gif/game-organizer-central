import type { ReactNode } from "react";

export function FinanceDisclosure({
  label,
  initiallyOpen = false,
  children,
  className = "",
}: {
  label: ReactNode;
  initiallyOpen?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <details className={className} open={initiallyOpen}>
      <summary className="cursor-pointer rounded-lg px-4 py-3 text-sm font-semibold marker:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        {label}
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  );
}
