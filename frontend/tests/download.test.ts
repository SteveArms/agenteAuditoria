import { afterEach, describe, expect, it, vi } from "vitest";

import { downloadJson } from "@/lib/download";

describe("downloadJson", () => {
  afterEach(() => vi.restoreAllMocks());

  it("descarga un JSON sangrado con el nombre pedido y libera la URL", async () => {
    let blob: Blob | undefined;
    const create = vi.fn((value: Blob) => { blob = value; return "blob:local"; });
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe("dsar-api-abc.json");
      expect(this.href).toBe("blob:local");
    });

    downloadJson("dsar-api-abc.json", { case_id: "DSAR-API-ABC", ok: true });

    expect(click).toHaveBeenCalledOnce();
    expect(revoke).toHaveBeenCalledWith("blob:local");
    expect(document.querySelector("a[download]")).toBeNull();
    expect(await blob?.text()).toBe('{\n  "case_id": "DSAR-API-ABC",\n  "ok": true\n}\n');
  });
});
