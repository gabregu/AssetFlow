-- ============================================================================
-- Migración 57: Optimización de PostgREST Egress (consultas livianas sin Base64)
-- + Triggers de protección para nunca perder firmas digitales al editar registros
-- ============================================================================

-- 1) TRIGGER DE PROTECCIÓN EN public.logistics_tasks
--    Si una actualización modifica delivery_info sin enviar signatureDataUrl/signature,
--    se conserva automáticamente la firma digital existente en la base de datos.
CREATE OR REPLACE FUNCTION public.preserve_task_delivery_signature()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF OLD.delivery_info IS NOT NULL AND jsonb_typeof(OLD.delivery_info) = 'object' THEN
        IF (OLD.delivery_info ? 'signatureDataUrl')
           AND COALESCE(NEW.delivery_info->>'signatureDataUrl', '') = '' THEN
            NEW.delivery_info := COALESCE(NEW.delivery_info, '{}'::jsonb)
                || jsonb_build_object('signatureDataUrl', OLD.delivery_info->'signatureDataUrl');
        END IF;
        IF (OLD.delivery_info ? 'signature')
           AND COALESCE(NEW.delivery_info->>'signature', '') = '' THEN
            NEW.delivery_info := COALESCE(NEW.delivery_info, '{}'::jsonb)
                || jsonb_build_object('signature', OLD.delivery_info->'signature');
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_preserve_task_delivery_signature ON public.logistics_tasks;
CREATE TRIGGER trg_preserve_task_delivery_signature
    BEFORE UPDATE OF delivery_info ON public.logistics_tasks
    FOR EACH ROW
    EXECUTE FUNCTION public.preserve_task_delivery_signature();

-- 2) TRIGGER DE PROTECCIÓN EN public.tickets
--    Conserva automáticamente signatureDataUrl / signature dentro de delivery_details
--    cuando se actualizan otros campos (ej. sycompEmailSentAt, contactAfterDate, facturación).
CREATE OR REPLACE FUNCTION public.preserve_ticket_delivery_signature()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF OLD.delivery_details IS NOT NULL AND jsonb_typeof(OLD.delivery_details) = 'object' THEN
        IF (OLD.delivery_details ? 'signatureDataUrl')
           AND COALESCE(NEW.delivery_details->>'signatureDataUrl', '') = '' THEN
            NEW.delivery_details := COALESCE(NEW.delivery_details, '{}'::jsonb)
                || jsonb_build_object('signatureDataUrl', OLD.delivery_details->'signatureDataUrl');
        END IF;
        IF (OLD.delivery_details ? 'signature')
           AND COALESCE(NEW.delivery_details->>'signature', '') = '' THEN
            NEW.delivery_details := COALESCE(NEW.delivery_details, '{}'::jsonb)
                || jsonb_build_object('signature', OLD.delivery_details->'signature');
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_preserve_ticket_delivery_signature ON public.tickets;
CREATE TRIGGER trg_preserve_ticket_delivery_signature
    BEFORE UPDATE OF delivery_details ON public.tickets
    FOR EACH ROW
    EXECUTE FUNCTION public.preserve_ticket_delivery_signature();

-- 3) RPC LIVIANA: get_logistics_tasks_lite()
--    Devuelve todas las columnas de logistics_tasks, omitiendo signatureDataUrl/signature
--    del JSONB delivery_info (reduce ~93% el peso de la tabla en cada carga).
--    Deja la marca "hasSignature": true para cargar la firma bajo demanda al imprimir PDF.
CREATE OR REPLACE FUNCTION public.get_logistics_tasks_lite()
RETURNS SETOF jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
    SELECT
        to_jsonb(lt) || jsonb_build_object(
            'delivery_info',
            CASE
                WHEN lt.delivery_info IS NULL OR jsonb_typeof(lt.delivery_info) <> 'object' THEN lt.delivery_info
                WHEN (lt.delivery_info ? 'signatureDataUrl') OR (lt.delivery_info ? 'signature') THEN
                    (lt.delivery_info - 'signatureDataUrl' - 'signature') || '{"hasSignature": true}'::jsonb
                ELSE lt.delivery_info
            END
        )
    FROM public.logistics_tasks lt
    ORDER BY lt.created_at DESC;
$$;

-- 4) RPC LIVIANA: get_tickets_lite()
--    Devuelve todas las columnas de tickets, omitiendo signatureDataUrl/signature
--    dentro de delivery_details (dejando "hasSignature": true).
CREATE OR REPLACE FUNCTION public.get_tickets_lite()
RETURNS SETOF jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
    SELECT
        to_jsonb(t) || jsonb_build_object(
            'delivery_details',
            CASE
                WHEN t.delivery_details IS NULL OR jsonb_typeof(t.delivery_details) <> 'object' THEN t.delivery_details
                WHEN (t.delivery_details ? 'signatureDataUrl') OR (t.delivery_details ? 'signature') THEN
                    (t.delivery_details - 'signatureDataUrl' - 'signature') || '{"hasSignature": true}'::jsonb
                ELSE t.delivery_details
            END
        )
    FROM public.tickets t
    ORDER BY t.date DESC;
$$;

-- Permisos: solo usuarios autenticados
REVOKE ALL ON FUNCTION public.get_logistics_tasks_lite() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_logistics_tasks_lite() TO authenticated;

REVOKE ALL ON FUNCTION public.get_tickets_lite() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_tickets_lite() TO authenticated;
