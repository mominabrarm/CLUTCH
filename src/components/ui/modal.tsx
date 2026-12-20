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
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border-0 bg-transparent p-0 text-[#111111] shadow-xl backdrop:bg-[#111111]/40 backdrop:backdrop-blur-[2px]"
      onCancel={handleCancel}
      ref={dialogRef}
    >
      <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF]">
        <div className="flex items-center justify-between gap-4 border-b border-[#E5E7EB] bg-[#F8F9FB] px-5 py-3.5">
          <h2 className="text-base font-semibold text-[#111111]" id={titleId}>
            {title}
          </h2>
          <Button
            aria-label="Close dialog"
            className="-mr-1"
            onClick={onClose}
            size="small"
            variant="ghost"
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </dialog>
  );
}
