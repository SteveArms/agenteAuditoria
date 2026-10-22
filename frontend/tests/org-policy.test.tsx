import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { ListaEditable } from "@/components/ListaEditable";
import { deadlineStatus, fromForm, parseHistory, toForm, validateForm, type LegalProfile } from "@/lib/org-policy";

const POLICY = {
  org_id: "ORG-ANDINA-001",
  name: "Comercial Andina S.A.C. (ficticia)",
  version: "1.0",
  effective_date: "2026-09-01",
  legal_profile: "PE-LEY29733",
  internal_response_days_by_right: { access: 15, rectification: 7 },
  approvers: { default: "Oficial de Datos Personales", erasure: "Oficial y Asesoría Legal", access: "Delegado" },
  always_confidential_fields: ["internal_risk_score"],
  systems_to_query: ["crm-demo", "hris-demo"],
  channels: ["privacidad@andina.example.test"],
  identity_methods: ["Correo de confirmación"],
  notes: "campo que el formulario no edita",
};

const PERU: LegalProfile = {
  id: "PE-LEY29733", label: "Perú", day_type_label: "días hábiles",
  supported_rights: ["access", "rectification", "erasure"],
  legal_days_by_right: { access: 20, rectification: 10, erasure: 10 },
};

describe("formulario de la política", () => {
  it("ida y vuelta sin perder campos, tampoco los que no edita", () => {
    expect(fromForm(toForm(POLICY))).toEqual(POLICY);
  });

  it("un plazo vacío se omite (se usa el legal) y un aprobador vacío cae en el de por defecto", () => {
    const form = toForm(POLICY);
    form.deadlines.rectification = "";
    form.approvers.erasure = " ";
    const policy = fromForm(form);
    expect(policy.internal_response_days_by_right).toEqual({ access: 15 });
    expect(policy.approvers).toEqual({ default: "Oficial de Datos Personales", access: "Delegado" });
  });

  it("marca los plazos que superan la ley, los no enteros y los derechos que el perfil no admite", () => {
    const form = toForm(POLICY);
    form.deadlines = { access: "25", rectification: "2.5", objection: "5" };
    form.approvers.default = "";
    expect(validateForm(form, PERU)).toEqual({
      "plazo-access": "Supera el plazo legal (20 días hábiles).",
      "plazo-rectification": "Escribe un número entero de días, desde 1.",
      "plazo-objection": "El perfil legal elegido no admite este derecho.",
      "aprobador-default": "Indica quién aprueba por defecto.",
    });
    expect(validateForm(toForm(POLICY), PERU)).toEqual({});
  });

  it("explica cada plazo frente al legal", () => {
    expect(deadlineStatus("15", 20)).toEqual({ kind: "ok", text: "5 días antes que la ley" });
    expect(deadlineStatus("19", 20)).toEqual({ kind: "ok", text: "1 día antes que la ley" });
    expect(deadlineStatus("20", 20)).toEqual({ kind: "neutral", text: "Igual que la ley" });
    expect(deadlineStatus("", 20)).toEqual({ kind: "neutral", text: "Usa el plazo legal" });
  });

  it("agrupa el historial por momento de guardado, del más reciente al más antiguo", () => {
    expect(parseHistory([
      "20261022T052427Z-organizacion-politica-interna.md", "20261022T052427Z-politica-organizacion.json",
      "20261022T052434Z-politica-organizacion.json", "otro-archivo.txt",
    ])).toEqual([
      { stamp: "2026-10-22 05:24:34 UTC", date: "2026-10-22 05:24:34 UTC", parts: ["Reglas"] },
      { stamp: "2026-10-22 05:24:27 UTC", date: "2026-10-22 05:24:27 UTC", parts: ["Reglas", "Procedimiento"] },
    ]);
  });
});

function Harness() {
  const [items, setItems] = useState(["crm-demo"]);
  return <ListaEditable id="sistemas" label="Sistemas a consultar" description="Dónde buscar." items={items} onChange={setItems} placeholder="sistema" />;
}

describe("ListaEditable", () => {
  it("añade con Intro, avisa de duplicados y quita con su botón", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const input = screen.getByRole("textbox", { name: "Sistemas a consultar" });
    await user.type(input, "hris-demo{Enter}");
    expect(screen.getByRole("list", { name: "Sistemas a consultar: lista actual" })).toHaveTextContent("crm-demohris-demo");
    await user.type(input, "crm-demo{Enter}");
    expect(screen.getByRole("status")).toHaveTextContent("«crm-demo» ya está en la lista.");
    await user.click(screen.getByRole("button", { name: "Quitar crm-demo" }));
    expect(screen.getByRole("list", { name: "Sistemas a consultar: lista actual" })).not.toHaveTextContent("crm-demo");
  });
});
