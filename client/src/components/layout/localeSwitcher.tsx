"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Globe } from "lucide-react";
import { getUserById } from "@/api/user";
import ClassicSelectMenu from "@/components/ui/selectMenu/classicSelectMenu";
import { LOCALES, LOCALE_COOKIE, suggestedLocales, type Locale } from "@/i18n/locales";

const NAMES: Record<Locale, string> = { en: "English", fr: "Français", zh: "中文" };

/** The interface language (the app's words). Never the language being studied. The shared dropdown as a pill: globe and code in the bar; the list shows each language in its own script, as a bottom sheet on a phone. */
export default function LocaleSwitcher({ currentUserId }: { currentUserId: string | null }) {
	const router = useRouter();
	const locale = useLocale();
	const t = useTranslations("locale");
	const [natives, setNatives] = useState<string[]>([]);

	useEffect(() => {
		if (!currentUserId) return setNatives([]);
		getUserById(currentUserId)
			.then((u) => setNatives(u?.preferences?.native_language_iso639_2 ?? []))
			.catch(() => setNatives([]));
	}, [currentUserId]);

	const suggested = suggestedLocales(natives);
	const others = LOCALES.filter((l) => !suggested.includes(l));
	const groups = suggested.length
		? [{ label: t("recommendedHeading"), options: [...suggested] }, ...(others.length ? [{ label: t("othersHeading"), options: others }] : [])]
		: [{ label: t("allHeading"), options: [...others] }];

	const select = (v: string | string[]) => {
		if (typeof v !== "string" || !v) return;
		document.cookie = `${LOCALE_COOKIE}=${v}; path=/; max-age=31536000; samesite=lax`;
		router.refresh();
	};

	return (
		<ClassicSelectMenu
			variant="trigger"
			ariaLabel={t("label")}
			options={[...LOCALES]}
			groups={groups}
			selectedOption={locale}
			onChange={select}
			triggerIcon={<Globe aria-hidden size={16} />}
			triggerContent={(l) => l.toUpperCase()}
			optionLabel={(l) => NAMES[l as Locale]}
			optionLang={(l) => l}
			optionBadge={(l) => l.toUpperCase()}
			footer={t("hint")}
			sheetBelow={640}
			className="shrink-0"
			popupEnd
		/>
	);
}
