"use client";

import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

export interface HyperModeModalProps {
  open: boolean;
  onAddHyper: () => void;
  onJumpNext: () => void;
  onClose: () => void;
}

export function HyperModeModal({ open, onAddHyper, onJumpNext, onClose }: HyperModeModalProps) {
  return (
    <Modal
      open={open}
      title="Time's up for this block"
      description="Hyper mode extends only your manual timer. The actual schedule keeps its integrity."
      onClose={onClose}
      footer={
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={onAddHyper}>
            Add 25 min Hyper Mode
          </Button>
          <Button type="button" variant="secondary" onClick={onJumpNext}>
            Jump to next block
          </Button>
        </div>
      }
    >
      <p className="text-sm text-muted">
        Choose deliberate recovery or controlled escalation. Both paths stay logged for your
        behavioral graph.
      </p>
    </Modal>
  );
}
