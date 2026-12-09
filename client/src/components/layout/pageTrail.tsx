"use client";

import { usePathname } from "next/navigation";
import Breadcrumbs from "./breadcrumbs";

/** The way back on desktop: the trail sits in the page flow above the title, no bar. Not on Home (nothing above it) nor on a phone (round Back + tab bar). */
export default function PageTrail() {
	const path = usePathname();
	if (path === "/") return null;
	return <div className="mx-auto -mb-3 hidden w-full max-w-6xl px-6 pt-3 md:block lg:px-8"><Breadcrumbs path={path} /></div>;
}
