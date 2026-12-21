"use client";
import { useT } from "@/hooks/useT";
import { buttonClass } from "@/components/simulation/Controls";

/** A button that stops a running background job; the job's promise is rejected and its worker terminated. */
export function CancelJob({ jobs }: { jobs: { cancel: () => void } }) {
  const { t } = useT();
  return (
    <button className={buttonClass} onClick={jobs.cancel} data-cancel-job>
      {t("■ Cancel", "■ 取消")}
    </button>
  );
}
