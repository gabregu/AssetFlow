-- ==============================================================================
-- MIGRACIÓN 54: Log de Auditoría Automático de Inventario (Solo Administrador)
-- ==============================================================================
-- Registra automáticamente cualquier ingreso, movimiento de depósito/caja,
-- entrega, recupero, cambio de estado, edición o eliminación sobre public.assets.
-- ==============================================================================

-- 1. Crear tabla de logs
CREATE TABLE IF NOT EXISTS public.inventory_logs (
    id BIGSERIAL PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    asset_id TEXT,
    serial TEXT,
    asset_name TEXT,
    asset_type TEXT,
    country TEXT,
    action TEXT NOT NULL, -- INGRESO | MOVIMIENTO | ENTREGA | RECUPERO | CAMBIO_ESTADO | EDICION | ELIMINADO
    summary TEXT NOT NULL,
    old_values JSONB DEFAULT '{}'::jsonb,
    new_values JSONB DEFAULT '{}'::jsonb,
    performed_by TEXT,
    performed_by_email TEXT
);

-- 2. Índices para consultas rápidas
CREATE INDEX IF NOT EXISTS idx_inventory_logs_created_at ON public.inventory_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_logs_country ON public.inventory_logs (country);
CREATE INDEX IF NOT EXISTS idx_inventory_logs_action ON public.inventory_logs (action);
CREATE INDEX IF NOT EXISTS idx_inventory_logs_serial ON public.inventory_logs (serial);

-- 3. Habilitar Row Level Security (solo lectura para 'admin'; inmutable desde el frontend)
ALTER TABLE public.inventory_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read inventory logs" ON public.inventory_logs;
CREATE POLICY "Admins read inventory logs" ON public.inventory_logs
FOR SELECT
TO authenticated
USING (
    LOWER(COALESCE(public.get_my_role(), '')) = 'admin'
);

GRANT SELECT ON TABLE public.inventory_logs TO authenticated;
GRANT ALL ON TABLE public.inventory_logs TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.inventory_logs_id_seq TO service_role;

-- 4. Función trigger automática (SECURITY DEFINER para que cualquier rol que edite assets deje registro)
CREATE OR REPLACE FUNCTION public.log_asset_inventory_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email TEXT := NULL;
    v_actor TEXT := NULL;
    v_action TEXT := 'EDICION';
    v_parts TEXT[] := ARRAY[]::TEXT[];
    v_old JSONB := '{}'::jsonb;
    v_new JSONB := '{}'::jsonb;
    v_old_loc TEXT;
    v_new_loc TEXT;
    v_old_assignee TEXT;
    v_new_assignee TEXT;
BEGIN
    -- Identificar al usuario autenticado en Supabase (o fallback al campo updated_by/add_by_user)
    BEGIN
        v_email := NULLIF(TRIM(COALESCE(auth.jwt() ->> 'email', '')), '');
    EXCEPTION WHEN OTHERS THEN
        v_email := NULL;
    END;

    IF v_email IS NOT NULL THEN
        SELECT name INTO v_actor
        FROM public.users
        WHERE LOWER(email) = LOWER(v_email)
        LIMIT 1;
    END IF;

    -- CASO 1: INGRESO (INSERT)
    IF TG_OP = 'INSERT' THEN
        v_actor := COALESCE(NULLIF(TRIM(v_actor), ''), NULLIF(TRIM(NEW.updated_by), ''), NULLIF(TRIM(NEW.add_by_user), ''), v_email, 'Sistema');

        v_parts := array_append(v_parts, 'Ingreso al stock');
        IF COALESCE(TRIM(NEW.status), '') <> '' THEN
            v_parts := array_append(v_parts, 'Estado: ' || NEW.status);
        END IF;
        IF COALESCE(TRIM(NEW.location_id), '') <> '' THEN
            v_parts := array_append(v_parts, 'Ubicación: ' || NEW.location_id);
        END IF;
        IF COALESCE(TRIM(NEW.assignee), '') <> '' THEN
            v_parts := array_append(v_parts, 'Asignado: ' || NEW.assignee);
        END IF;
        IF COALESCE(TRIM(NEW.sfdc_case), '') <> '' THEN
            v_parts := array_append(v_parts, 'Caso: ' || NEW.sfdc_case);
        END IF;

        v_new := jsonb_build_object(
            'status', NEW.status,
            'location_id', NEW.location_id,
            'assignee', NEW.assignee,
            'country', NEW.country,
            'sfdc_case', NEW.sfdc_case,
            'box_number', NEW.box_number
        );

        INSERT INTO public.inventory_logs (
            asset_id, serial, asset_name, asset_type, country,
            action, summary, old_values, new_values, performed_by, performed_by_email
        ) VALUES (
            NEW.id::TEXT, NEW.serial, COALESCE(NEW.name, NEW.model_number, NEW.type, 'Equipo'), NEW.type, NEW.country,
            'INGRESO', array_to_string(v_parts, ' · '), '{}'::jsonb, v_new, v_actor, v_email
        );

        RETURN NEW;
    END IF;

    -- CASO 2: ELIMINADO (DELETE)
    IF TG_OP = 'DELETE' THEN
        v_actor := COALESCE(NULLIF(TRIM(v_actor), ''), NULLIF(TRIM(OLD.updated_by), ''), v_email, 'Sistema');

        v_parts := array_append(v_parts, 'Equipo eliminado del inventario');
        IF COALESCE(TRIM(OLD.status), '') <> '' THEN
            v_parts := array_append(v_parts, 'Último estado: ' || OLD.status);
        END IF;
        IF COALESCE(TRIM(OLD.location_id), '') <> '' THEN
            v_parts := array_append(v_parts, 'Última ubicación: ' || OLD.location_id);
        END IF;
        IF COALESCE(TRIM(OLD.assignee), '') <> '' THEN
            v_parts := array_append(v_parts, 'Asignado: ' || OLD.assignee);
        END IF;

        v_old := jsonb_build_object(
            'status', OLD.status,
            'location_id', OLD.location_id,
            'assignee', OLD.assignee,
            'country', OLD.country,
            'sfdc_case', OLD.sfdc_case,
            'box_number', OLD.box_number
        );

        INSERT INTO public.inventory_logs (
            asset_id, serial, asset_name, asset_type, country,
            action, summary, old_values, new_values, performed_by, performed_by_email
        ) VALUES (
            OLD.id::TEXT, OLD.serial, COALESCE(OLD.name, OLD.model_number, OLD.type, 'Equipo'), OLD.type, OLD.country,
            'ELIMINADO', array_to_string(v_parts, ' · '), v_old, '{}'::jsonb, v_actor, v_email
        );

        RETURN OLD;
    END IF;

    -- CASO 3: ACTUALIZACIÓN (UPDATE)
    IF TG_OP = 'UPDATE' THEN
        v_actor := COALESCE(NULLIF(TRIM(v_actor), ''), NULLIF(TRIM(NEW.updated_by), ''), v_email, 'Sistema');

        v_old_loc := COALESCE(NULLIF(TRIM(OLD.location_id), ''), 'Sin ubicación');
        v_new_loc := COALESCE(NULLIF(TRIM(NEW.location_id), ''), 'Sin ubicación');
        v_old_assignee := COALESCE(NULLIF(TRIM(OLD.assignee), ''), 'Sin asignar');
        v_new_assignee := COALESCE(NULLIF(TRIM(NEW.assignee), ''), 'Sin asignar');

        IF OLD.location_id IS DISTINCT FROM NEW.location_id THEN
            v_parts := array_append(v_parts, 'Ubicación: ' || v_old_loc || ' → ' || v_new_loc);
            v_old := v_old || jsonb_build_object('location_id', OLD.location_id);
            v_new := v_new || jsonb_build_object('location_id', NEW.location_id);
        END IF;

        IF OLD.status IS DISTINCT FROM NEW.status THEN
            v_parts := array_append(v_parts, 'Estado: ' || COALESCE(OLD.status, '-') || ' → ' || COALESCE(NEW.status, '-'));
            v_old := v_old || jsonb_build_object('status', OLD.status);
            v_new := v_new || jsonb_build_object('status', NEW.status);
        END IF;

        IF OLD.assignee IS DISTINCT FROM NEW.assignee THEN
            v_parts := array_append(v_parts, 'Asignado: ' || v_old_assignee || ' → ' || v_new_assignee);
            v_old := v_old || jsonb_build_object('assignee', OLD.assignee);
            v_new := v_new || jsonb_build_object('assignee', NEW.assignee);
        END IF;

        IF OLD.country IS DISTINCT FROM NEW.country THEN
            v_parts := array_append(v_parts, 'Cliente: ' || COALESCE(OLD.country, '-') || ' → ' || COALESCE(NEW.country, '-'));
            v_old := v_old || jsonb_build_object('country', OLD.country);
            v_new := v_new || jsonb_build_object('country', NEW.country);
        END IF;

        IF OLD.box_number IS DISTINCT FROM NEW.box_number THEN
            v_parts := array_append(v_parts, 'Caja: ' || COALESCE(NULLIF(TRIM(OLD.box_number), ''), '-') || ' → ' || COALESCE(NULLIF(TRIM(NEW.box_number), ''), '-'));
            v_old := v_old || jsonb_build_object('box_number', OLD.box_number);
            v_new := v_new || jsonb_build_object('box_number', NEW.box_number);
        END IF;

        IF OLD.sfdc_case IS DISTINCT FROM NEW.sfdc_case THEN
            v_parts := array_append(v_parts, 'Caso: ' || COALESCE(NULLIF(TRIM(OLD.sfdc_case), ''), '-') || ' → ' || COALESCE(NULLIF(TRIM(NEW.sfdc_case), ''), '-'));
            v_old := v_old || jsonb_build_object('sfdc_case', OLD.sfdc_case);
            v_new := v_new || jsonb_build_object('sfdc_case', NEW.sfdc_case);
        END IF;

        IF OLD.name IS DISTINCT FROM NEW.name THEN
            v_parts := array_append(v_parts, 'Modelo: ' || COALESCE(OLD.name, '-') || ' → ' || COALESCE(NEW.name, '-'));
            v_old := v_old || jsonb_build_object('name', OLD.name);
            v_new := v_new || jsonb_build_object('name', NEW.name);
        END IF;

        IF OLD.serial IS DISTINCT FROM NEW.serial THEN
            v_parts := array_append(v_parts, 'Serial: ' || COALESCE(OLD.serial, '-') || ' → ' || COALESCE(NEW.serial, '-'));
            v_old := v_old || jsonb_build_object('serial', OLD.serial);
            v_new := v_new || jsonb_build_object('serial', NEW.serial);
        END IF;

        IF OLD.notes IS DISTINCT FROM NEW.notes THEN
            v_parts := array_append(v_parts, 'Notas actualizadas');
        END IF;

        -- Si no cambió ningún campo relevante (solo timestamps internos), no ensuciar el log
        IF array_length(v_parts, 1) IS NULL THEN
            RETURN NEW;
        END IF;

        -- Clasificación inteligente de la acción
        IF (NEW.status = 'Asignado' AND OLD.status IS DISTINCT FROM 'Asignado')
           OR (OLD.assignee IS DISTINCT FROM NEW.assignee
               AND COALESCE(TRIM(NEW.assignee), '') NOT IN ('', 'Almacén', 'Sin asignar')
               AND COALESCE(TRIM(OLD.assignee), '') IN ('', 'Almacén', 'Sin asignar')) THEN
            v_action := 'ENTREGA';
        ELSIF (OLD.status = 'Asignado' AND NEW.status IN ('Verificacion HW', 'Por Recuperar', 'Disponible', 'Reutilizado', 'Nuevo', 'Dañado', 'En Reparación'))
           OR (OLD.assignee IS DISTINCT FROM NEW.assignee
               AND COALESCE(TRIM(NEW.assignee), '') IN ('Almacén', 'Sin asignar')
               AND COALESCE(TRIM(OLD.assignee), '') NOT IN ('', 'Almacén', 'Sin asignar')) THEN
            v_action := 'RECUPERO';
        ELSIF (OLD.location_id IS DISTINCT FROM NEW.location_id) OR (OLD.box_number IS DISTINCT FROM NEW.box_number) THEN
            v_action := 'MOVIMIENTO';
        ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
            v_action := 'CAMBIO_ESTADO';
        ELSE
            v_action := 'EDICION';
        END IF;

        INSERT INTO public.inventory_logs (
            asset_id, serial, asset_name, asset_type, country,
            action, summary, old_values, new_values, performed_by, performed_by_email
        ) VALUES (
            NEW.id::TEXT, NEW.serial, COALESCE(NEW.name, NEW.model_number, NEW.type, 'Equipo'), NEW.type, NEW.country,
            v_action, array_to_string(v_parts, ' · '), v_old, v_new, v_actor, v_email
        );

        RETURN NEW;
    END IF;

    RETURN NULL;
END;
$$;

-- 5. Asociar el trigger a public.assets (idempotente)
DROP TRIGGER IF EXISTS trg_log_asset_inventory_changes ON public.assets;
CREATE TRIGGER trg_log_asset_inventory_changes
AFTER INSERT OR UPDATE OR DELETE ON public.assets
FOR EACH ROW
EXECUTE FUNCTION public.log_asset_inventory_changes();
