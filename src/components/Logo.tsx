import { Network } from "lucide-react";

export function Logo() {
  return (
    <span className="flex size-7 items-center justify-center rounded-sm bg-primary-container text-on-primary-container">
      <Network className="size-4 -rotate-90" aria-hidden />
    </span>
  );
}
