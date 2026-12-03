import { useEffect, useRef, useState } from "react";
import { ShieldAlert } from "lucide-react";

const ACKNOWLEDGMENT_KEY = "transparelief_demo_disclaimer_ack";

export function DemoDisclaimerModal() {
  const [isOpen, setIsOpen] = useState(
    () => sessionStorage.getItem(ACKNOWLEDGMENT_KEY) === null,
  );
  const actionButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    actionButtonRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  function acknowledge() {
    sessionStorage.setItem(ACKNOWLEDGMENT_KEY, "true");
    setIsOpen(false);
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <section
        aria-describedby="demo-disclaimer-message"
        aria-labelledby="demo-disclaimer-title"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl border border-amber-400/35 bg-[#0E1624] p-6 text-white shadow-2xl"
        onKeyDown={(event) => {
          if (event.key === "Tab") {
            event.preventDefault();
            actionButtonRef.current?.focus();
          }
        }}
        role="dialog"
      >
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
          <ShieldAlert aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span>PROTOTYPE NOTICE · TRANSPARELIEF</span>
        </div>
        <h2 className="mt-2 text-xl font-bold text-white" id="demo-disclaimer-title">
          Disclaimer: This is a demo only
        </h2>
        <p
          className="mt-3 text-sm leading-relaxed text-slate-200"
          id="demo-disclaimer-message"
        >
          Disclaimer, this is demo only. All disaster alerts, household records,
          relief allocations, and Stellar testnet transactions shown in
          TranspaRelief are illustrative prototype data stored locally in your
          browser—not a live emergency dispatch or financial system. For real
          emergencies, please contact <strong>911</strong> or your local{" "}
          <strong>CDRRMO / Barangay</strong> immediately.
        </p>
        <button
          className="mt-5 w-full rounded-xl bg-[#D94832] px-4 py-3 font-semibold text-white transition hover:bg-[#B83A14] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
          onClick={acknowledge}
          ref={actionButtonRef}
          type="button"
        >
          I Understand — Enter Demo
        </button>
      </section>
    </div>
  );
}
