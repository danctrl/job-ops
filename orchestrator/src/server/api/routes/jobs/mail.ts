import { badRequest } from "@infra/errors";
import { asyncRoute, fail, ok } from "@infra/http";
import {
  createApplicationDraft,
  listFollowUps,
  recordFollowUp,
} from "@server/services/application-mail";
import { type Request, type Response, Router } from "express";
import { z } from "zod";
import { requireJob } from "./shared";

export const jobsMailRouter = Router();

const draftSchema = z.object({ kind: z.enum(["application", "follow_up"]) });

jobsMailRouter.get(
  "/follow-ups",
  asyncRoute(async (_req: Request, res: Response) => {
    ok(res, { jobs: await listFollowUps() });
  }),
);

jobsMailRouter.post(
  "/:id/mail-draft",
  asyncRoute(async (req: Request, res: Response) => {
    const parsed = draftSchema.safeParse(req.body);
    if (!parsed.success) {
      return fail(res, badRequest("Invalid request body"));
    }
    await createApplicationDraft(
      await requireJob(req.params.id),
      parsed.data.kind,
    );
    ok(res, { saved: true });
  }),
);

jobsMailRouter.post(
  "/:id/followed-up",
  asyncRoute(async (req: Request, res: Response) => {
    const job = await requireJob(req.params.id);
    await recordFollowUp(job.id);
    ok(res, { saved: true });
  }),
);
