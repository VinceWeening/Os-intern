"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";

export function MonthReviewReminder({
  reminderId,
  month,
  location,
  count,
  href,
}: {
  reminderId: string;
  month: string;
  location: string;
  count: number;
  href: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    try {
      if (sessionStorage.getItem(reminderId)) return;
    } catch {
      // The reminder still works when browser storage is unavailable.
    }
    element.showModal();
    return () => element.close();
  }, [reminderId]);

  function dismiss() {
    try {
      sessionStorage.setItem(reminderId, "dismissed");
    } catch {
      // Closing the dialog does not depend on browser storage.
    }
    dialog.current?.close();
  }

  const message = count === 1
    ? `Er is nog 1 afslag van ${location} uit ${month} niet gecontroleerd.`
    : `Er zijn nog ${count} afslagen van ${location} uit ${month} niet gecontroleerd.`;

  return (
    <>
      <p className="notice report-review-notice">
        {message} <Link className="text-link" href={href}>Bekijk openstaande controles</Link>
      </p>
      <dialog
        ref={dialog}
        className="panel report-review-dialog"
        aria-labelledby="review-reminder-title"
        aria-describedby="review-reminder-description"
        onCancel={dismiss}
      >
        <h2 id="review-reminder-title">Openstaande controles</h2>
        <p id="review-reminder-description">{message}</p>
        <div className="button-row">
          <Link className="button primary" href={href} onClick={dismiss}>
            Bekijk afslagen
          </Link>
          <button className="button secondary" type="button" onClick={dismiss}>
            Later
          </button>
        </div>
      </dialog>
    </>
  );
}
