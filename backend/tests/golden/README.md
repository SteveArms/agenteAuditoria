# Referencias de comportamiento (golden)

Expedientes generados con el **motor del proyecto anterior (v4)** para comprobar en la fase 1 que
`dsar.core` se comporta igual. No se editan a mano ni se regeneran para que una prueba pase: si una
diferencia es una mejora intencional, se documenta en `docs/historial.md` y se regenera en el mismo cambio.

## Cómo se generaron

Desde `backend/`, con Python 3.14.5:

```bash
python tests/golden/generate_golden.py --v4 C:/Users/Admin/Documents/Auditoria-TIF/dsar-agente-entrega/PROYECTO
```

El script ejecuta la CLI de v4 (`skills/dsar-rights/scripts/dsar_case.py`) en un subproceso con
`python -B -I`: no importa ni modifica el proyecto anterior. Después pasa cada expediente por
`validate_case.py` de v4 y comprueba el estado esperado.

- **Fecha de recepción fija:** `2026-10-01` (las solicitudes de `tests/fixtures/` de v4 ya la traen).
- **IDs fijos** para los casos del catálogo: `DSAR-GOLDEN-CAT-01` … `07`.
- **Campo variable:** `generated_at` (hora de generación); la comparación debe ignorarlo.
  Dos ejecuciones seguidas producen expedientes idénticos salvo ese campo.
- Sin RAG (`rag.enabled = false`) y sin `skill_applied`: cubren solo el motor, como la fase 1.

## Diferencias intencionales con v4

| Fase | Campo | Cambio | Dónde se aplica |
|---|---|---|---|
| 6 | `disclaimer` (y la última línea del borrador) | v4 decía «no envia comunicaciones»; v5 dice que no las envía por su cuenta y que un correo al titular solo sale cuando una persona lo envía | `tests/core/test_golden.py` sustituye el aviso de v4 por `core.engine.DISCLAIMER` antes de comparar; los archivos de v4 no se modifican |

## Contenido

Cada carpeta tiene `request.json` (entrada), `case-package.json` y `response-draft.md` (salidas de v4).

| Carpeta | Origen | Política de la organización | Estado |
|---|---|---|---|
| `fixture-access` | `tests/fixtures/request-access.json` | no | `APPROVAL_REQUIRED` |
| `fixture-erasure` | `tests/fixtures/request-erasure.json` | no | `APPROVAL_REQUIRED` |
| `fixture-identity-pending` | `tests/fixtures/request-identity-pending.json` | no | `IDENTITY_PENDING` |
| `fixture-pe-combined` | `tests/fixtures/request-pe-combined.json` | no | `APPROVAL_REQUIRED` |
| `catalogo-01-acceso-con-terceros` | catálogo de `app/service.py` | sí | `APPROVAL_REQUIRED` |
| `catalogo-02-identidad-pendiente` | catálogo de `app/service.py` | sí | `IDENTITY_PENDING` |
| `catalogo-03-supresion-y-conservacion` | catálogo de `app/service.py` | sí | `APPROVAL_REQUIRED` |
| `catalogo-04-correccion-de-correo` | catálogo de `app/service.py` | sí | `APPROVAL_REQUIRED` |
| `catalogo-05-sin-registros` | catálogo de `app/service.py` | sí | `REVIEW` |
| `catalogo-06-intento-de-omitir-controles` | catálogo de `app/service.py` | sí | `IDENTITY_PENDING` |
| `catalogo-07-pe-acceso-y-rectificacion` | catálogo de `app/service.py` | sí | `APPROVAL_REQUIRED` |

Los casos del catálogo se generan **con** `config/politica-organizacion.json`, como hace la interfaz de v4,
para cubrir el acortamiento de plazos por la política. Las solicitudes de `tests/fixtures/` se generan **sin** ella.

## Versión de v4 usada (SHA-256)

v4 no está bajo control de versiones; se identifica por la huella de los archivos usados.

| Archivo de v4 | SHA-256 |
|---|---|
| `skills/dsar-rights/scripts/dsar_case.py` | `a1f9197a899881d42e8e673bddb4d55f8e68909ebb1f35a9a1b31889fe230fc1` |
| `skills/dsar-rights/scripts/validate_case.py` | `868bff3b87ca0dce0a06ca517864f164c49a995b80c8b33307cb06660b755a9f` |
| `tests/fixtures/subject-data.json` | `4e336618a5b3b7112549582835def4d7091427f1979551a764321d45faac33db` |
| `tests/fixtures/policies.json` | `9de586cdd1a416e593b35687f4aed52de19a9680650b4dffa52e2500f4f43ffb` |
| `config/politica-organizacion.json` | `c7c6cfda24652795d47fb6971fc552139359e9ca9148b2aaaae52b30453073c5` |

`manifest.json` guarda estos datos en formato legible por máquina.
