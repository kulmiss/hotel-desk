import type { ReactNode } from "react";

export function PageHead({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return <div className="ph"><h1 className="h1">{title}</h1><div className="row">{children}</div></div>;
}
