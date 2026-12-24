import { toast } from "sonner";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";

/** Fetch with feedback; failures appear in the error notice. */
export async function fetchWithFeedback() {
  const remote = await useApp.getState().fetch();
  if (remote) toast.success(t.errors.fetched(remote));
}
