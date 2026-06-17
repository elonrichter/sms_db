"use client";

import { Button } from "@/components/ui";
import { Modal } from "@/components/Modal";

// Shows a server-generated secret (password / API token) exactly once. There is no
// way to retrieve it again (SPEC 03 §4.1, §4.2).
export function SecretModal({
  title,
  value,
  onClose,
}: {
  title: string;
  value: string | null;
  onClose: () => void;
}) {
  return (
    <Modal
      open={value !== null}
      onClose={onClose}
      title={`${title} — copy it now`}
      footer={
        <>
          <Button variant="secondary" onClick={() => value && navigator.clipboard?.writeText(value)}>
            Copy
          </Button>
          <Button onClick={onClose}>Done</Button>
        </>
      }
    >
      <p className="text-amber-700">This value is shown only once and cannot be retrieved again.</p>
      <pre className="mt-3 overflow-x-auto rounded-md bg-slate-900 px-3 py-2 font-mono text-xs text-green-300">
        {value}
      </pre>
    </Modal>
  );
}
