import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { t } from "@/i18n/en";
import { closeConfirm, useConfirm } from "@/stores/confirm";
import { cn } from "@/utils/cn";

export const DANGER_BUTTON =
  "border-error bg-error-container text-on-error-container hover:bg-error-container hover:brightness-110";
export const INPUT =
  "h-9 w-full min-w-0 rounded-sm border border-outline-variant bg-surface-lowest px-3 outline-none focus:border-primary";

export function ConfirmDialog() {
  const request = useConfirm((s) => s.request);
  if (!request) return null;
  const { title, description, body, confirm, danger, onConfirm } = request;
  return (
    <Dialog title={title} description={description} onClose={closeConfirm}>
      {body}
      <div className="flex justify-end gap-2">
        <Button size="lg" onClick={closeConfirm}>
          {t.confirm.cancel}
        </Button>
        <Button
          size="lg"
          variant="primary"
          className={cn(danger && DANGER_BUTTON)}
          onClick={() => {
            closeConfirm();
            onConfirm();
          }}
        >
          {confirm}
        </Button>
      </div>
    </Dialog>
  );
}
