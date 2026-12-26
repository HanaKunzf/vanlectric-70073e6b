import { describe, it, expect } from "vitest";
import {
  calculate,
  INVERTER_EFFICIENCY,
  RESERVE_MARGIN,
} from "@/logic/calculator";
import { initialWizardState, type WizardState, type ApplianceEntry } from "@/types";

/** Build a wizard state from the initial one, overriding only what a test needs. */
function makeState(
  appliances: Record<string, Partial<ApplianceEntry>> = {},
  overrides: Partial<WizardState> = {},
): WizardState {
  const entries: Record<string, ApplianceEntry> = {};
  for (const [id, e] of Object.entries(appliances)) entries[id] = { enabled: true, ...e };
  return {
    ...structuredClone(initialWizardState),
    step4: { appliances: entries },
    ...overrides,
  };
}

describe("calculate() — daily energy", () => {
  it("returns zero load for an empty plan", () => {
    const r = calculate(makeState());
    expect(r.applianceSubtotalWh).toBe(0);
    expect(r.totalDailyWh).toBe(0);
    expect(r.hasInverterLoad).toBe(false);
    expect(r.inverterSizeRecommendedW).toBe(0);
  });

  it("uses watts × hours for a simple 12V appliance", () => {
    const r = calculate(makeState({ tv: { watts: 35, hours: 2 } }));
    expect(r.dailyWh12V).toBeCloseTo(70);
    expect(r.lines.find((l) => l.id === "tv")?.wh).toBeCloseTo(70);
  });

  it("ignores disabled appliances and unknown ids", () => {
    const state = makeState({ tv: { watts: 35, hours: 2 }, "not-a-real-id": { watts: 999, hours: 9 } });
    state.step4.appliances.tv.enabled = false;
    expect(calculate(state).applianceSubtotalWh).toBe(0);
  });

  it("adds a safety reserve on top of appliances + remote work", () => {
    const r = calculate(makeState({ tv: { watts: 50, hours: 2 } }, { step9: { remoteWork: "partTime" } }));
    const before = 100 + 200;
    expect(r.remoteWorkWh).toBe(200);
    expect(r.totalDailyWh).toBeCloseTo(before * (1 + RESERVE_MARGIN));
    expect(r.reserveWh).toBeCloseTo(before * RESERVE_MARGIN);
  });

  it("applies inverter losses to 230V appliances run from the battery", () => {
    const r = calculate(makeState({ laptop: { watts: 60, hours: 4 } }));
    expect(r.hasInverterLoad).toBe(true);
    expect(r.dailyWh230VInverter).toBeCloseTo(240 / INVERTER_EFFICIENCY);
    expect(r.inverterLossWh).toBeCloseTo(240 / INVERTER_EFFICIENCY - 240);
  });

  it("excludes shore-only appliances from off-grid sizing", () => {
    const r = calculate(makeState({ induction: {}, kettle: { shoreOnly: true } }));
    expect(r.applianceSubtotalWh).toBe(0);
    expect(r.shoreLines.map((l) => l.id).sort()).toEqual(["induction", "kettle"]);
  });

  it("uses a climate-dependent duty cycle for compressor fridges", () => {
    const fridge = { "fridge-medium": { watts: 45 } };
    const cold = calculate(makeState(fridge, { step3: { climate: "cold" }, step11: { insulation: "full" } }));
    const warm = calculate(makeState(fridge, { step3: { climate: "warm" }, step11: { insulation: "none" } }));
    expect(cold.dailyWh12V).toBeCloseTo(45 * 24 * 0.15);
    expect(warm.dailyWh12V).toBeCloseTo(45 * 24 * 0.78);
    expect(warm.dailyWh12V).toBeGreaterThan(cold.dailyWh12V);
  });

  it("scales people-dependent loads", () => {
    const one = calculate(makeState({ phones: {} }, { step8: { people: 1 } }));
    const four = calculate(makeState({ phones: {} }, { step8: { people: 4 } }));
    expect(four.dailyWh12V - one.dailyWh12V).toBeCloseTo(3 * 10 * 3);
  });
});

describe("calculate() — component sizing", () => {
  it("never recommends less than a 100Ah battery", () => {
    const r = calculate(makeState({ phones: {} }));
    expect(r.recommendedBatteryAh).toBe(100);
    expect(r.components.find((c) => c.key === "battery")).toBeDefined();
  });

  it("battery covers the required Ah", () => {
    const r = calculate(makeState({ "fridge-large": {}, starlink: {}, laptop: {} }, { step2: { profile: "fulltimer" } }));
    expect(r.recommendedBatteryAh).toBeGreaterThanOrEqual(Math.min(r.requiredAh, 600));
  });

  it("caps solar at what fits on the roof", () => {
    const r = calculate(makeState({ "fridge-large": {}, starlink: { hours: 24 }, ebike: {} }, { step1: { size: "L1" } }));
    expect(r.recommendedSolarW).toBeLessThanOrEqual(Math.max(50, r.maxSolarW));
  });

  it("recommends at least 50W of solar", () => {
    expect(calculate(makeState()).recommendedSolarW).toBe(50);
  });

  it("adds a DC-DC charger only for drivers", () => {
    const offGrid = calculate(makeState({ tv: {} }, { step5: { frequency: "off-grid" } }));
    const daily = calculate(makeState({ tv: {} }, { step5: { frequency: "daily", duration: "1-2h" } }));
    expect(offGrid.hasDCDC).toBe(false);
    expect(offGrid.components.some((c) => c.key === "dcdc")).toBe(false);
    expect(daily.hasDCDC).toBe(true);
    expect(daily.components.some((c) => c.key === "dcdc")).toBe(true);
    expect(daily.alternatorDailyWh).toBeGreaterThan(0);
  });

  it("sizes an inverter above the largest 230V appliance", () => {
    const r = calculate(makeState({ kettle: { watts: 1200 }, laptop: {} }));
    expect(r.inverterSizeRecommendedW).toBeGreaterThanOrEqual(1200);
  });

  it("produces a consistent budget", () => {
    const r = calculate(makeState({ "fridge-medium": {}, laptop: {}, phones: {} }));
    expect(r.totalBudget).toBeGreaterThan(0);
    expect(r.totalBudget).toBeCloseTo(r.subtotal + r.contingency);
    for (const v of [r.totalDailyWh, r.requiredAh, r.recommendedSolarW, r.totalBudget]) {
      expect(Number.isFinite(v)).toBe(true);
    }
  });
});
