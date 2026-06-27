import { createCoverLetterSamplePreviewObjectUrl } from "@client/lib/private-pdf";
import { useObjectUrl } from "@client/lib/useObjectUrl";
import { SettingsSectionFrame } from "@client/pages/settings/components/SettingsSectionFrame";
import type { UpdateSettingsInput } from "@shared/settings-schema.js";
import {
  COVER_LETTER_RENDERER_LABELS,
  COVER_LETTER_RENDERER_VALUES,
  COVER_LETTER_THEME_LABELS,
  COVER_LETTER_THEME_VALUES,
  type CoverLetterRenderer,
  type CoverLetterTheme,
} from "@shared/types.js";
import { Loader2 } from "lucide-react";
import type React from "react";
import { useCallback } from "react";
import {
  type Path,
  type PathValue,
  useFormContext,
  useWatch,
} from "react-hook-form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type CoverLetterSectionProps = {
  isLoading: boolean;
  isSaving: boolean;
  layoutMode?: "accordion" | "panel";
};

export const CoverLetterSection: React.FC<CoverLetterSectionProps> = ({
  isLoading,
  isSaving,
  layoutMode,
}) => {
  const { control, setValue } = useFormContext<UpdateSettingsInput>();

  const rendererValue = (useWatch({
    control,
    name: "coverLetterRenderer",
  }) ?? "typst") as CoverLetterRenderer;
  const themeValue = (useWatch({
    control,
    name: "coverLetterTheme",
  }) ?? "classic") as CoverLetterTheme;

  const disabled = isLoading || isSaving;

  const setDirtyTouchedValue = <TField extends Path<UpdateSettingsInput>>(
    field: TField,
    value: PathValue<UpdateSettingsInput, TField>,
  ) => setValue(field, value, { shouldDirty: true, shouldTouch: true });

  const loadPreview = useCallback(
    () =>
      createCoverLetterSamplePreviewObjectUrl({
        renderer: rendererValue,
        theme: themeValue,
      }),
    [rendererValue, themeValue],
  );
  const { objectUrl: previewUrl, error: previewError } =
    useObjectUrl(loadPreview);

  return (
    <SettingsSectionFrame
      mode={layoutMode}
      title="Cover letter"
      value="cover-letter"
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="cover-letter-renderer"
            className="text-sm font-medium"
          >
            Renderer
          </label>
          <Select
            value={rendererValue}
            onValueChange={(value) =>
              setDirtyTouchedValue(
                "coverLetterRenderer",
                value as CoverLetterRenderer,
              )
            }
            disabled={disabled}
          >
            <SelectTrigger id="cover-letter-renderer">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {COVER_LETTER_RENDERER_VALUES.map((value) => (
                <SelectItem key={value} value={value}>
                  {COVER_LETTER_RENDERER_LABELS[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Engine used to compile the cover letter PDF.
          </p>
        </div>

        {rendererValue === "typst" ? (
          <div className="space-y-1.5">
            <label htmlFor="cover-letter-theme" className="text-sm font-medium">
              Template
            </label>
            <Select
              value={themeValue}
              onValueChange={(value) =>
                setDirtyTouchedValue(
                  "coverLetterTheme",
                  value as CoverLetterTheme,
                )
              }
              disabled={disabled}
            >
              <SelectTrigger id="cover-letter-theme">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COVER_LETTER_THEME_VALUES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {COVER_LETTER_THEME_LABELS[value]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Typst template used for generated cover letters.
            </p>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <span className="text-sm font-medium">Preview</span>
          {previewError ? (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
              {previewError}
            </div>
          ) : previewUrl ? (
            <iframe
              title="Cover letter sample preview"
              src={previewUrl}
              className="h-[520px] w-full rounded-md border border-border/50 bg-background"
            />
          ) : (
            <div className="flex h-[520px] items-center justify-center rounded-md border border-border/50 bg-background/30 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Rendering sample preview
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Sample content rendered with the selected renderer and template.
          </p>
        </div>
      </div>
    </SettingsSectionFrame>
  );
};
