import * as api from "@client/api";
import { useSettings } from "@client/hooks/useSettings";
import {
  type ExtractorSourceId,
  PIPELINE_EXTRACTOR_SOURCE_IDS,
  sourceLabel,
} from "@shared/extractors";
import type { UpdateSettingsInput } from "@shared/settings-schema";
import { useQueryClient } from "@tanstack/react-query";
import type React from "react";
import { toast } from "sonner";
import { queryKeys } from "@/client/lib/queryKeys";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

/** The setting is a UTC hour; show it in the browser's time zone. */
const localTime = (utcHour: number) =>
  new Date(new Date().setUTCHours(utcHour, 0, 0, 0)).toLocaleTimeString(
    "en-GB",
    { hour: "2-digit", minute: "2-digit" },
  );

export const PipelineScheduleCard: React.FC = () => {
  const queryClient = useQueryClient();
  const { settings } = useSettings();
  if (!settings?.pipelineScheduleEnabled) return null;

  const sources = settings.pipelineScheduleSources.value;
  const save = async (update: Partial<UpdateSettingsInput>) => {
    try {
      const next = await api.updateSettings(update);
      queryClient.setQueryData(queryKeys.settings.current(), next);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to save schedule",
      );
    }
  };
  const toggleSource = (source: ExtractorSourceId, checked: boolean) => {
    const next = checked
      ? [...sources, source]
      : sources.filter((id) => id !== source);
    if (next.length > 0) void save({ pipelineScheduleSources: next });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">Daily job search</CardTitle>
        <Switch
          aria-label="Run the job search daily"
          checked={settings.pipelineScheduleEnabled.value}
          onCheckedChange={(checked) =>
            void save({ pipelineScheduleEnabled: checked })
          }
        />
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="flex items-center gap-3">
          <span>Start at</span>
          <Select
            value={String(settings.pipelineScheduleHour.value)}
            onValueChange={(value) =>
              void save({ pipelineScheduleHour: Number(value) })
            }
          >
            <SelectTrigger className="w-28" aria-label="Start time">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: 24 }, (_, hour) => (
                <SelectItem key={localTime(hour)} value={String(hour)}>
                  {localTime(hour)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {PIPELINE_EXTRACTOR_SOURCE_IDS.map((source) => (
            <div key={source} className="flex items-center gap-2">
              <Checkbox
                id={`schedule-${source}`}
                checked={sources.includes(source)}
                onCheckedChange={(checked) =>
                  toggleSource(source, checked === true)
                }
              />
              <label htmlFor={`schedule-${source}`}>
                {sourceLabel(source)}
              </label>
            </div>
          ))}
        </div>
        <p className="text-muted-foreground">
          Uses the search terms and country of your last manual run.
        </p>
      </CardContent>
    </Card>
  );
};
