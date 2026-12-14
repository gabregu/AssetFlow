-- ============================================================================
-- Migración 56: Normalizar dirección de oficina SFDC-Argentina (Juana Manso 999)
-- Quita "5th and 6th Floor" del campo dirección y coloca "Piso 5 y 6" en floorDept
-- Solo afecta registros cuya dirección contiene "Juana Manso 999" y "5th and 6th Floor"
-- ============================================================================

-- 1) VISTA PREVIA (opcional: podés correr solo estos dos SELECT primero para verificar cuántos registros coinciden)
SELECT
    id,
    client,
    requester,
    logistics->>'address' AS direccion_actual,
    logistics->>'floorDept' AS piso_actual
FROM public.tickets
WHERE COALESCE(logistics->>'address', '') ~* 'juana\s+manso\s+999'
  AND COALESCE(logistics->>'address', '') ~* '5th\s+and\s+6th\s+floor';

SELECT
    id,
    ticket_id,
    case_number,
    address AS direccion_actual
FROM public.logistics_tasks
WHERE COALESCE(address, '') ~* 'juana\s+manso\s+999'
  AND COALESCE(address, '') ~* '5th\s+and\s+6th\s+floor';

-- 2) ACTUALIZACIÓN EN public.tickets
--    - Limpia logistics.address a: 'Juana Manso 999, C1107CDA Cdad. Autónoma de Buenos Aires, Argentina'
--    - Coloca 'Piso 5 y 6' en logistics.floorDept (solo si estaba vacío, para no pisar ediciones manuales)
UPDATE public.tickets
SET logistics = jsonb_set(
    jsonb_set(
        COALESCE(logistics, '{}'::jsonb),
        '{address}',
        to_jsonb('Juana Manso 999, C1107CDA Cdad. Autónoma de Buenos Aires, Argentina'::text),
        true
    ),
    '{floorDept}',
    to_jsonb(
        CASE
            WHEN COALESCE(NULLIF(TRIM(logistics->>'floorDept'), ''), '') = '' THEN 'Piso 5 y 6'
            ELSE logistics->>'floorDept'
        END
    ),
    true
)
WHERE COALESCE(logistics->>'address', '') ~* 'juana\s+manso\s+999'
  AND COALESCE(logistics->>'address', '') ~* '5th\s+and\s+6th\s+floor';

-- 3) ACTUALIZACIÓN EN public.logistics_tasks
--    - Limpia address a: 'Juana Manso 999, C1107CDA Cdad. Autónoma de Buenos Aires, Argentina'
UPDATE public.logistics_tasks
SET address = 'Juana Manso 999, C1107CDA Cdad. Autónoma de Buenos Aires, Argentina'
WHERE COALESCE(address, '') ~* 'juana\s+manso\s+999'
  AND COALESCE(address, '') ~* '5th\s+and\s+6th\s+floor';

-- 4) ACTUALIZACIÓN EN associated_assets (casos asociados legacy dentro del JSONB del ticket)
UPDATE public.tickets t
SET associated_assets = (
    SELECT jsonb_agg(
        CASE
            WHEN jsonb_typeof(elem) = 'object'
             AND COALESCE(elem->'logistics'->>'address', '') ~* 'juana\s+manso\s+999'
             AND COALESCE(elem->'logistics'->>'address', '') ~* '5th\s+and\s+6th\s+floor'
            THEN jsonb_set(
                elem,
                '{logistics,address}',
                to_jsonb('Juana Manso 999, C1107CDA Cdad. Autónoma de Buenos Aires, Argentina'::text),
                true
            )
            ELSE elem
        END
    )
    FROM jsonb_array_elements(t.associated_assets) AS elem
)
WHERE jsonb_typeof(t.associated_assets) = 'array'
  AND EXISTS (
      SELECT 1
      FROM jsonb_array_elements(t.associated_assets) AS elem
      WHERE jsonb_typeof(elem) = 'object'
        AND COALESCE(elem->'logistics'->>'address', '') ~* 'juana\s+manso\s+999'
        AND COALESCE(elem->'logistics'->>'address', '') ~* '5th\s+and\s+6th\s+floor'
  );
