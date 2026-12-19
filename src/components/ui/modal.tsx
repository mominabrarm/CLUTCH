"use client";

import { useEffect, useId, useRef, type ReactNode, type SyntheticEvent } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

type ModalProps = {
  children: ReactNode;
  isOpen: boolean;
  onClose: () => void;
  title: string;
};

export function Modal({ children, isOpen, onClose, title }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) dialog.showModal();
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  function handleCancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    onClose();
  }

  return (
    <dialog
      aria-labelledby={titleId}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-lg border-0 bg-transparent p-0 text-slate-900 backdrop:bg-slate-950/40"
      onCancel={handleCancel}
      ref={dialogRef}
    >
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-4 py-4 sm:px-6">
          <h2 className="text-lg font-semibold text-slate-900" id={titleId}>
            {title}
          </h2>
          <Button
            aria-label="Close dialog"
            className="-mr-2 -mt-2"
            onClick={onClose}
            variant="ghost"
          >
            <X aria-hidden="true" className="size-5" />
          </Button>
        </div>
        <div className="p-4 sm:p-6">{children}</div>
      </div>
    </dialog>
  );
}
