"use client";

import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

export interface SkipModalProps {
  open: boolean;
  reason: string;
  loading?: boolean;
  onReasonChange: (value: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}

export function SkipModal({
  open,
  reason,
  loading = false,
  onReasonChange,
  onConfirm,
  onClose,
}: SkipModalProps) {
  const valid = reason.trim().length >= 10;
  return (
    <Modal
      open={open}
      title="Why are you skipping this block?"
      description="Minimum ten characters. NEXORA uses this for pattern detection, not judgment."
      onClose={onClose}
      footer={
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" variant="danger" disabled={!valid} loading={loading} onClick={onConfirm}>
            Confirm skip
          </Button>
        </div>
      }
    >
      <textarea
        value={reason}
        onChange={(event) => onReasonChange(event.target.value)}
        rows={5}
        className="w-full rounded-xl border border-surface2 bg-surface2/40 px-3 py-2 text-sm text-txt focus:border-accent-cyan focus:outline-none focus:ring-2 focus:ring-accent-cyan/40"
        placeholder="Name the friction honestly. What stole this block?"
      />
    </Modal>
  );
}
