"use client";

import { useRouter } from "next/navigation";
import {FontAwesomeIcon} from "@fortawesome/react-fontawesome";
import { faArrowLeft } from "@fortawesome/free-solid-svg-icons";
import { backTarget } from "@/lib/navTree";

/** Back is the page's parent in the page tree (lib/navTree), never the browser history. */
export default function BackButton({ children, ariaLabel, onBefore, href }: { children?: React.ReactNode; ariaLabel?: string; onBefore?: () => void; /** Go exactly here (default: the page's parent). */ href?: string }) {
    const router = useRouter();
    const handleClick = () => {
        onBefore?.();
        router.push(href ?? backTarget(window.location.pathname));
    };

    return (
        <button
        className="btn btn-secondary min-h-11 min-w-11"
        aria-label={ariaLabel}
        onClick={handleClick}
        >
            <FontAwesomeIcon icon={faArrowLeft} />
            {children}
        </button>
    );
}
