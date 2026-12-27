import * as api from "@client/api";
import { Mail } from "lucide-react";
import type React from "react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export const MailDraftButton: React.FC<{ jobId: string }> = ({ jobId }) => {
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await api.createMailDraft(jobId, "application");
      toast.success("Draft saved to your mailbox. Add the recipient and send.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to save the draft",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Button
      size="sm"
      variant="outline"
      className="h-9 w-full justify-start"
      onClick={() => void save()}
      disabled={saving}
    >
      <Mail className="mr-1.5 h-3.5 w-3.5" />
      {saving ? "Saving draft..." : "Save mail draft"}
    </Button>
  );
};
