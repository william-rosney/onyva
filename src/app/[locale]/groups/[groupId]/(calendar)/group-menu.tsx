"use client";

import { useEffect, useId, useRef, useState, type FocusEvent } from "react";
import { Link } from "@/i18n/navigation";
import { LinkPending } from "../../../link-pending";

/** A link from the Calendar to another page of the Group. */
export type GroupPageLink = { href: string; label: string };

/** The Group's name on a phone, which opens the links to its pages. */
export function GroupMenu({ name, links }: { name: string; links: GroupPageLink[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!isOpen) return;
    function onPointerDown(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setIsOpen(false);
    }
    // On the document, because Safari does not focus a button that is clicked.
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setIsOpen(false);
      button.current?.focus();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen]);

  function closeWhenFocusLeaves({ currentTarget, relatedTarget }: FocusEvent) {
    if (relatedTarget && !currentTarget.contains(relatedTarget)) setIsOpen(false);
  }

  return (
    <div ref={container} onBlur={closeWhenFocusLeaves} className="relative lg:hidden">
      <h1 className="font-display text-2xl leading-tight font-extrabold wrap-anywhere">
        <button
          ref={button}
          type="button"
          aria-expanded={isOpen}
          aria-controls={menuId}
          onClick={() => setIsOpen(!isOpen)}
          className="inline-flex min-h-11 max-w-full items-center gap-2 text-left"
        >
          <span className="min-w-0">{name}</span>
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className={`size-6 shrink-0 fill-none stroke-current stroke-3 ${isOpen ? "rotate-180" : ""}`}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </h1>
      <nav
        id={menuId}
        aria-label={name}
        hidden={!isOpen}
        className="border-ink absolute top-full left-0 z-20 mt-1 w-64 max-w-full rounded-2xl border-2 bg-white p-2 shadow-lg"
      >
        <ul>
          {links.map(({ href, label }) => (
            <li key={href}>
              <Link
                href={href}
                className="active:bg-ink/10 hover:bg-ink/10 relative flex min-h-12 items-center rounded-xl px-4 font-semibold"
              >
                {label}
                <LinkPending />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
