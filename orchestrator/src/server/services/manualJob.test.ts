import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as settingsRepo from "../repositories/settings";
import { cleanJobTitle, inferManualJobDetails } from "./manualJob";

describe("cleanJobTitle", () => {
  it("strips German contract/work-mode noise after a dash", () => {
    expect(
      cleanJobTitle(
        "Produkt Owner – in Festanstellung (Voll- oder Teilzeit möglich)",
      ),
    ).toBe("Produkt Owner");
  });

  it("removes gender markers anywhere in the title", () => {
    expect(cleanJobTitle("Backend Engineer (m/w/d)")).toBe("Backend Engineer");
    expect(cleanJobTitle("Product Manager (all genders) - Remote")).toBe(
      "Product Manager",
    );
  });

  it("drops parenthetical contract noise but keeps meaningful qualifiers", () => {
    expect(cleanJobTitle("Data Analyst (Vollzeit)")).toBe("Data Analyst");
    expect(cleanJobTitle("Data Analyst (Healthcare)")).toBe(
      "Data Analyst (Healthcare)",
    );
  });

  it("strips English work-mode / contract tails", () => {
    expect(cleanJobTitle("Software Engineer | Remote")).toBe(
      "Software Engineer",
    );
    expect(cleanJobTitle("Software Engineer - Full-time")).toBe(
      "Software Engineer",
    );
  });

  it("leaves clean titles untouched", () => {
    expect(cleanJobTitle("Senior Product Owner")).toBe("Senior Product Owner");
    expect(cleanJobTitle("Werkstudent Marketing")).toBe(
      "Werkstudent Marketing",
    );
  });
});

const settingsMocks = vi.hoisted(() => ({
  getSetting: vi.fn(),
  getAllSettings: vi.fn().mockResolvedValue({}),
  getEffectiveSettings: vi.fn(),
}));

vi.mock("../repositories/settings", () => settingsMocks);
vi.mock("@server/repositories/settings", () => settingsMocks);
vi.mock("@server/services/settings", () => ({
  getEffectiveSettings: settingsMocks.getEffectiveSettings,
}));

function effectiveSettings(raw: Record<string, unknown>) {
  return {
    model: { value: raw.model ?? "gpt-4o-mini" },
    llmProvider: { value: raw.llmProvider ?? "openrouter" },
    llmBaseUrl: { value: raw.llmBaseUrl ?? null },
    llmPurposeOverrides: { value: {} },
    modelTailoring: { value: null },
  };
}

const originalEnv = process.env;
const originalFetch = global.fetch;

describe("manual job inference", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    process.env = { ...originalEnv, OPENROUTER_API_KEY: "test-key" };
    global.fetch = vi.fn();
    vi.mocked(settingsRepo.getSetting).mockResolvedValue(null);
    vi.mocked(settingsRepo.getAllSettings).mockResolvedValue({
      llmProvider: "openrouter",
      llmApiKey: "test-key",
    });
    settingsMocks.getEffectiveSettings.mockImplementation(async () =>
      effectiveSettings(await settingsMocks.getAllSettings()),
    );
  });

  afterEach(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("returns a warning when the API key is missing", async () => {
    delete process.env.OPENROUTER_API_KEY;
    vi.mocked(settingsRepo.getAllSettings).mockResolvedValue({});

    const result = await inferManualJobDetails("JD text");

    expect(result.job).toEqual({});
    expect(result.warning).toContain("LLM API key not set");
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("parses JSON even when wrapped in markdown fences", async () => {
    vi.mocked(global.fetch).mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content:
                'Here is the data: ```json\n{ "title": "Backend Engineer", "employer": "Acme", "salary": " 100k " }\n```',
            },
          },
        ],
      }),
    } as any);

    const result = await inferManualJobDetails("JD text");

    expect(result.warning).toBeUndefined();
    expect(result.job).toMatchObject({
      title: "Backend Engineer",
      employer: "Acme",
      salary: "100k",
    });
  });

  it("returns a warning when the API response fails", async () => {
    vi.mocked(global.fetch).mockResolvedValue({
      ok: false,
      status: 500,
    } as any);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const result = await inferManualJobDetails("JD text");

    expect(result.job).toEqual({});
    expect(result.warning).toContain("AI inference failed");
    warnSpy.mockRestore();
  });
});
