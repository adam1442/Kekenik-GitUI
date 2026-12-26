import { describe, expect, it } from "vitest";
import { accentTokens, ACCENTS, contrast } from "./accent";

describe("accent colour", () => {
  it("stays readable for every preset and for extreme custom colours", () => {
    const colors = [...Object.values(ACCENTS).filter(Boolean), "#000000", "#ffffff"];
    for (const color of colors) {
      for (const theme of ["dark", "light"] as const) {
        const tokens = accentTokens(color, theme);
        const surface = theme === "dark" ? "#1e1f22" : "#ffffff";
        expect(contrast(tokens["--primary"]!, surface)).toBeGreaterThanOrEqual(4.5);
        expect(
          contrast(tokens["--primary-container"]!, "#ffffff"),
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrast(tokens["--primary"]!, tokens["--on-primary"]!),
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
