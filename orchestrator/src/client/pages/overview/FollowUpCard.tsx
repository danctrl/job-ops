import * as api from "@client/api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type React from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const QUERY_KEY = ["jobs", "follow-ups"] as const;

const daysSince = (isoDate: string) =>
  Math.floor((Date.now() - new Date(isoDate).getTime()) / 86_400_000);

export const FollowUpCard: React.FC = () => {
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: QUERY_KEY, queryFn: api.getFollowUps });
  const action = useMutation({
    mutationFn: ({ id, draft }: { id: string; draft: boolean }) =>
      draft ? api.createMailDraft(id, "follow_up") : api.markFollowedUp(id),
    onSuccess: (_result, { draft }) => {
      if (draft) toast.success("Follow-up draft saved to your mailbox.");
      return queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
    onError: (error) => toast.error(error.message),
  });

  if (!data?.jobs.length) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          Follow up ({data.jobs.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {data.jobs.map((job) => (
          <div key={job.id} className="flex flex-wrap items-center gap-3">
            <Link to={`/job/${job.id}`} className="min-w-0 flex-1 truncate">
              {job.title} · {job.employer}
            </Link>
            <span className="text-muted-foreground">
              {job.appliedAt ? `${daysSince(job.appliedAt)} days` : ""}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={action.isPending}
              onClick={() => action.mutate({ id: job.id, draft: true })}
            >
              Draft follow-up
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={action.isPending}
              onClick={() => action.mutate({ id: job.id, draft: false })}
            >
              Done
            </Button>
          </div>
        ))}
      </CardContent>
    </Card>
  );
};
