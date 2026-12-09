"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { EXERCISE_TYPE_KEY } from "@/i18n/exerciseTypes";
import Field from "@/components/ui/field";
import ClassicSelectMenu from "@/components/ui/selectMenu/classicSelectMenu";

import AutoResizeTextArea from "@/components/ui/textArea/autoResizeTextArea";
/** Asks which type to rebuild an exercise as (blank = the model chooses) and, for a single card, an optional request. */
export default function RegenerateForm({ withRequest, withType = true, goLabel, hint, busy, onSubmit, onCancel }: {
  withRequest: boolean;
  withType?: boolean;
  goLabel?: string;
  hint?: string;
  busy: boolean;
  onSubmit: (opts: { exercise_type?: string; request?: string }) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("ingestion");
  const tEx = useTranslations("exercises");
  const [type, setType] = useState("");
  const [request, setRequest] = useState("");
  return (
    <form className="card flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); onSubmit({ exercise_type: type || undefined, request: request.trim() || undefined }); }}>
      {withType && <ClassicSelectMenu className="w-full" label={withRequest ? t("regenerateType") : t("mergeType")} options={["", ...Object.keys(EXERCISE_TYPE_KEY)]}
        optionLabel={(id) => (id === "" ? t("regenerateAuto") : tEx(EXERCISE_TYPE_KEY[id as keyof typeof EXERCISE_TYPE_KEY]))}
        selectedOption={type} onChange={(v) => setType(v as string)} />}
      {withRequest && (
        <Field label={t("regenerateRequest")}>
          <AutoResizeTextArea minRows={2} maxRows={8} value={request} placeholder={hint ?? t("regenerateRequestHint")} onChange={(e) => setRequest(e.target.value)} />
        </Field>
      )}
      <div className="btn-row flex-wrap">
        <button type="submit" className="btn btn-primary min-h-11" disabled={busy}>{busy ? t("reloading") : goLabel ?? t("regenerateGo")}</button>
        <button type="button" className="btn btn-secondary min-h-11" onClick={onCancel}>{t("cancel")}</button>
      </div>
    </form>
  );
}
