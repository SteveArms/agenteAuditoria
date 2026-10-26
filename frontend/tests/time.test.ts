import { describe, expect, it } from "vitest";

import { daysBetween, deadlineHint, formatInstant, localDate } from "@/lib/time";

// 03:01 UTC del 26 de octubre: en Perú (UTC−5) todavía es la noche del 25.
const INSTANT = "2026-10-26T03:01:37+00:00";

describe("formatInstant", () => {
  it("muestra la hora de Perú (UTC−5) con su zona", () => {
    expect(formatInstant(INSTANT, "America/Lima")).toBe("25/10/2026 22:01 (UTC−5)");
  });

  it("usa la zona de quien mira si la interfaz se usa desde otro país", () => {
    expect(formatInstant(INSTANT, "Asia/Tokyo")).toBe("26/10/2026 12:01 (UTC+9)");
    expect(formatInstant(INSTANT, "UTC")).toBe("26/10/2026 03:01 (UTC±0)");
  });

  it("acepta instantes con desfase y valores ausentes o ilegibles", () => {
    expect(formatInstant("2026-10-25T22:01:37-05:00", "America/Lima")).toBe("25/10/2026 22:01 (UTC−5)");
    expect(formatInstant(undefined)).toBe("—");
    expect(formatInstant("no es una fecha")).toBe("no es una fecha");
  });
});

describe("localDate", () => {
  it("da el día de la zona, no el de UTC", () => {
    expect(localDate(INSTANT, "America/Lima")).toBe("2026-10-25");
    expect(localDate(INSTANT, "UTC")).toBe("2026-10-26");
    expect(localDate(INSTANT, "Asia/Tokyo")).toBe("2026-10-26");
  });
});

describe("deadlineHint", () => {
  it("cuenta días hasta el vencimiento sin decidir el plazo", () => {
    expect(daysBetween("2026-10-25", "2026-11-25")).toBe(31);
    expect(deadlineHint("2026-10-30", "2026-10-25")).toEqual({ text: "en 5 días", overdue: false });
    expect(deadlineHint("2026-10-26", "2026-10-25")).toEqual({ text: "en 1 día", overdue: false });
    expect(deadlineHint("2026-10-25", "2026-10-25")).toEqual({ text: "vence hoy", overdue: false });
  });

  it("marca como vencido lo que ya pasó", () => {
    expect(deadlineHint("2026-10-23", "2026-10-25")).toEqual({ text: "vencido hace 2 días", overdue: true });
    expect(deadlineHint("2026-10-24", "2026-10-25")).toEqual({ text: "vencido hace 1 día", overdue: true });
  });

  it("no se descuadra con el cambio de mes ni de año", () => {
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2);
  });
});
