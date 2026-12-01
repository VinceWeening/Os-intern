"use client";
import Link, { useLinkStatus } from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";

function NavigationHint() {
  const { pending } = useLinkStatus();
  return (
    <>
      <span className={pending ? "nav-progress is-pending" : "nav-progress"} aria-hidden="true" />
    </>
  );
}

// The shared layout stays mounted while navigating, so the active item
// follows the URL instead of a prop from each page.
export function NavLink({
  href,
  match,
  current,
  children,
}: {
  href: string;
  match: string;
  current?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [prefetch, setPrefetch] = useState(false);
  const isCurrent = current ?? pathname.startsWith(match);
  return (
    <Link
      href={href}
      prefetch={prefetch ? null : false}
      onMouseEnter={() => setPrefetch(true)}
      onFocus={() => setPrefetch(true)}
      aria-current={isCurrent ? "page" : undefined}
    >
      {children}
      <NavigationHint />
    </Link>
  );
}

