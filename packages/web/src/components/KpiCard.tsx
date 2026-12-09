import type { ReactNode } from "react";

export interface KpiCardProps {
  label: string;
  value: string;
  sublabel?: string;
  icon?: ReactNode;
}

export function KpiCard({ label, value, sublabel, icon }: KpiCardProps) {
  return (
    <div className="panel-console rounded-lg p-4">
      <div className="flex items-center justify-between text-xs uppercase tracking-[0.12em] text-[#8ea2b8]">
        <span>{label}</span>
        {icon ? <span className="text-[#c89d54]">{icon}</span> : null}
      </div>
      <div className="mt-2 font-mono text-2xl font-semibold text-[#f3ebd8]">
        {value}
      </div>
      {sublabel ? (
        <div className="mt-1 text-xs text-[#8ea2b8]">{sublabel}</div>
      ) : null}
    </div>
  );
}
