-- ==============================================================================
-- MIGRACIÓN 55: Papelera de Reciclaje (Retención 7 días · Solo Administrador)
-- ==============================================================================
-- Captura automáticamente cualquier borrado en tickets (+ sus logistics_tasks),
-- logistics_tasks individuales y assets, reteniendo los datos por 7 días con
-- restauración en 1 clic y purga automática al vencer.
-- ==============================================================================

-- 1. Tabla centralizada de Papelera
CREATE TABLE IF NOT EXISTS public.trash_bin (
    id BIGSERIAL PRIMARY KEY,
    deleted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
    entity_type TEXT NOT NULL, -- 'ticket' | 'logistics_task' | 'asset' | 'subcase'
    entity_id TEXT NOT NULL,
    client TEXT,
    title TEXT NOT NULL,
    subtitle TEXT,
    deleted_by TEXT,
    deleted_by_email TEXT,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    related_tasks JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_trash_bin_deleted_at ON public.trash_bin (deleted_at DESC);
CREATE INDEX IF NOT EXISTS idx_trash_bin_expires_at ON public.trash_bin (expires_at);
CREATE INDEX IF NOT EXISTS idx_trash_bin_entity_type ON public.trash_bin (entity_type);

-- 2. Seguridad RLS: solo 'admin' puede leer o purgar la papelera
ALTER TABLE public.trash_bin ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read trash bin" ON public.trash_bin;
CREATE POLICY "Admins read trash bin" ON public.trash_bin
FOR SELECT
TO authenticated
USING (
    LOWER(COALESCE(public.get_my_role(), '')) = 'admin'
);

DROP POLICY IF EXISTS "Admins delete trash bin" ON public.trash_bin;
CREATE POLICY "Admins delete trash bin" ON public.trash_bin
FOR DELETE
TO authenticated
USING (
    LOWER(COALESCE(public.get_my_role(), '')) = 'admin'
);

GRANT SELECT, DELETE ON TABLE public.trash_bin TO authenticated;
GRANT ALL ON TABLE public.trash_bin TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.trash_bin_id_seq TO service_role;

-- 3. Función helper para identificar al usuario actual de forma segura
CREATE OR REPLACE FUNCTION public.get_current_actor_info(OUT actor_name TEXT, OUT actor_email TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    actor_email := NULL;
    actor_name := NULL;
    BEGIN
        actor_email := NULLIF(TRIM(COALESCE(auth.jwt() ->> 'email', '')), '');
    EXCEPTION WHEN OTHERS THEN
        actor_email := NULL;
    END;

    IF actor_email IS NOT NULL THEN
        SELECT name INTO actor_name
        FROM public.users
        WHERE LOWER(email) = LOWER(actor_email)
        LIMIT 1;
    END IF;

    actor_name := COALESCE(NULLIF(TRIM(actor_name), ''), actor_email, 'Sistema');
END;
$$;

-- 4. Función de purga automática (elimina todo lo vencido > 7 días)
CREATE OR REPLACE FUNCTION public.purge_expired_trash()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_deleted INTEGER := 0;
BEGIN
    DELETE FROM public.trash_bin WHERE expires_at <= now();
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RETURN v_deleted;
END;
$$;

GRANT EXECUTE ON FUNCTION public.purge_expired_trash() TO authenticated;

-- 5. Trigger BEFORE DELETE en public.tickets (captura el ticket + todas sus logistics_tasks antes del CASCADE)
CREATE OR REPLACE FUNCTION public.trg_archive_deleted_ticket()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor TEXT;
    v_email TEXT;
    v_tasks JSONB := '[]'::jsonb;
BEGIN
    -- Purga oportunista de ítems vencidos (> 7 días)
    DELETE FROM public.trash_bin WHERE expires_at <= now();

    SELECT actor_name, actor_email INTO v_actor, v_email FROM public.get_current_actor_info();

    -- Marcar en esta transacción que estamos borrando este ticket para no duplicar sus tareas en trash_bin
    PERFORM set_config('app.deleting_ticket_id', OLD.id::text, true);

    SELECT COALESCE(jsonb_agg(to_jsonb(lt)), '[]'::jsonb)
    INTO v_tasks
    FROM public.logistics_tasks lt
    WHERE lt.ticket_id = OLD.id;

    INSERT INTO public.trash_bin (
        entity_type, entity_id, client, title, subtitle,
        deleted_by, deleted_by_email, payload, related_tasks
    ) VALUES (
        'ticket',
        OLD.id::text,
        OLD.client,
        COALESCE(OLD.id::text, '') || ' — ' || COALESCE(OLD.subject, 'Sin asunto'),
        'Solicitante: ' || COALESCE(OLD.requester, '-') ||
            CASE WHEN COALESCE(OLD.salesforce_case, '') <> '' THEN ' · SFDC-' || OLD.salesforce_case ELSE '' END ||
            CASE WHEN jsonb_array_length(v_tasks) > 0 THEN ' · ' || jsonb_array_length(v_tasks)::text || ' sub-caso(s)' ELSE '' END,
        v_actor,
        v_email,
        to_jsonb(OLD),
        v_tasks
    );

    RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_trash_tickets ON public.tickets;
CREATE TRIGGER trg_trash_tickets
BEFORE DELETE ON public.tickets
FOR EACH ROW
EXECUTE FUNCTION public.trg_archive_deleted_ticket();

-- 6. Trigger BEFORE DELETE en public.logistics_tasks (solo si se borra individualmente, no por CASCADE de ticket)
CREATE OR REPLACE FUNCTION public.trg_archive_deleted_logistics_task()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor TEXT;
    v_email TEXT;
    v_parent_deleting TEXT;
    v_client TEXT;
BEGIN
    v_parent_deleting := current_setting('app.deleting_ticket_id', true);
    IF v_parent_deleting IS NOT NULL AND v_parent_deleting = OLD.ticket_id::text THEN
        RETURN OLD;
    END IF;

    DELETE FROM public.trash_bin WHERE expires_at <= now();

    SELECT actor_name, actor_email INTO v_actor, v_email FROM public.get_current_actor_info();
    SELECT client INTO v_client FROM public.tickets WHERE id = OLD.ticket_id LIMIT 1;

    INSERT INTO public.trash_bin (
        entity_type, entity_id, client, title, subtitle,
        deleted_by, deleted_by_email, payload, related_tasks
    ) VALUES (
        'logistics_task',
        OLD.id::text,
        v_client,
        COALESCE(NULLIF(OLD.case_number, ''), 'Sub-caso') || ' — ' || COALESCE(OLD.subject, 'Sin asunto'),
        'Ticket padre: ' || COALESCE(OLD.ticket_id::text, '-') || ' · Estado: ' || COALESCE(OLD.status, '-'),
        v_actor,
        v_email,
        to_jsonb(OLD),
        '[]'::jsonb
    );

    RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_trash_logistics_tasks ON public.logistics_tasks;
CREATE TRIGGER trg_trash_logistics_tasks
BEFORE DELETE ON public.logistics_tasks
FOR EACH ROW
EXECUTE FUNCTION public.trg_archive_deleted_logistics_task();

-- 7. Trigger BEFORE DELETE en public.assets
CREATE OR REPLACE FUNCTION public.trg_archive_deleted_asset()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor TEXT;
    v_email TEXT;
BEGIN
    DELETE FROM public.trash_bin WHERE expires_at <= now();

    SELECT actor_name, actor_email INTO v_actor, v_email FROM public.get_current_actor_info();

    INSERT INTO public.trash_bin (
        entity_type, entity_id, client, title, subtitle,
        deleted_by, deleted_by_email, payload, related_tasks
    ) VALUES (
        'asset',
        OLD.id::text,
        OLD.country,
        COALESCE(OLD.name, OLD.type, 'Equipo') || CASE WHEN COALESCE(OLD.serial, '') <> '' THEN ' · S/N: ' || OLD.serial ELSE '' END,
        'Estado: ' || COALESCE(OLD.status, '-') ||
            CASE WHEN COALESCE(OLD.assignee, '') <> '' THEN ' · Asignado: ' || OLD.assignee ELSE '' END ||
            CASE WHEN COALESCE(OLD.location_id, '') <> '' THEN ' · Ubicación: ' || OLD.location_id ELSE '' END,
        v_actor,
        v_email,
        to_jsonb(OLD),
        '[]'::jsonb
    );

    RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_trash_assets ON public.assets;
CREATE TRIGGER trg_trash_assets
BEFORE DELETE ON public.assets
FOR EACH ROW
EXECUTE FUNCTION public.trg_archive_deleted_asset();

-- 8. RPC para archivar sub-casos JSON (cuando se quita un caso asociado que aún no estaba en logistics_tasks)
CREATE OR REPLACE FUNCTION public.archive_subcase_to_trash(
    p_ticket_id TEXT,
    p_client TEXT,
    p_case_number TEXT,
    p_subject TEXT,
    p_payload JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor TEXT;
    v_email TEXT;
BEGIN
    DELETE FROM public.trash_bin WHERE expires_at <= now();
    SELECT actor_name, actor_email INTO v_actor, v_email FROM public.get_current_actor_info();

    INSERT INTO public.trash_bin (
        entity_type, entity_id, client, title, subtitle,
        deleted_by, deleted_by_email, payload, related_tasks
    ) VALUES (
        'subcase',
        COALESCE(NULLIF(TRIM(p_case_number), ''), p_ticket_id || '-subcase'),
        p_client,
        COALESCE(NULLIF(TRIM(p_case_number), ''), 'Sub-caso') || ' — ' || COALESCE(p_subject, 'Sin asunto'),
        'Ticket padre: ' || COALESCE(p_ticket_id, '-') || ' · Caso asociado',
        v_actor,
        v_email,
        jsonb_build_object(
            'ticket_id', p_ticket_id,
            'case_number', p_case_number,
            'case_data', COALESCE(p_payload, '{}'::jsonb)
        ),
        '[]'::jsonb
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.archive_subcase_to_trash(TEXT, TEXT, TEXT, TEXT, JSONB) TO authenticated;

-- 9. RPC para restaurar en 1 clic (solo Admin)
CREATE OR REPLACE FUNCTION public.restore_from_trash(p_trash_id BIGINT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_item public.trash_bin%ROWTYPE;
    v_ticket public.tickets%ROWTYPE;
    v_task public.logistics_tasks%ROWTYPE;
    v_asset public.assets%ROWTYPE;
    v_task_json JSONB;
    v_parent_id TEXT;
    v_case_num TEXT;
    v_loc_exists BOOLEAN;
BEGIN
    IF LOWER(COALESCE(public.get_my_role(), '')) <> 'admin' THEN
        RAISE EXCEPTION 'Solo administradores pueden restaurar elementos de la papelera.';
    END IF;

    SELECT * INTO v_item FROM public.trash_bin WHERE id = p_trash_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El elemento ya no existe en la papelera.';
    END IF;

    -- RESTAURAR TICKET (+ sus logistics_tasks asociadas)
    IF v_item.entity_type = 'ticket' THEN
        v_ticket := jsonb_populate_record(NULL::public.tickets, v_item.payload);
        INSERT INTO public.tickets VALUES (v_ticket.*)
        ON CONFLICT (id) DO NOTHING;

        IF v_item.related_tasks IS NOT NULL AND jsonb_typeof(v_item.related_tasks) = 'array' THEN
            FOR v_task_json IN SELECT jsonb_array_elements(v_item.related_tasks) LOOP
                v_task := jsonb_populate_record(NULL::public.logistics_tasks, v_task_json);
                INSERT INTO public.logistics_tasks VALUES (v_task.*)
                ON CONFLICT (id) DO NOTHING;
            END LOOP;
        END IF;

    -- RESTAURAR TAREA LOGÍSTICA INDIVIDUAL
    ELSIF v_item.entity_type = 'logistics_task' THEN
        v_task := jsonb_populate_record(NULL::public.logistics_tasks, v_item.payload);
        IF NOT EXISTS (SELECT 1 FROM public.tickets WHERE id = v_task.ticket_id) THEN
            RAISE EXCEPTION 'El ticket padre (%) no existe. Restaurá primero el ticket padre.', v_task.ticket_id;
        END IF;

        INSERT INTO public.logistics_tasks VALUES (v_task.*)
        ON CONFLICT (id) DO NOTHING;

        -- Quitar de excluded_cases del ticket padre si estaba excluido
        IF COALESCE(TRIM(v_task.case_number), '') <> '' THEN
            UPDATE public.tickets
            SET excluded_cases = COALESCE(
                (SELECT jsonb_agg(e) FROM jsonb_array_elements(COALESCE(excluded_cases, '[]'::jsonb)) e
                 WHERE TRIM(BOTH '"' FROM e::text) <> TRIM(v_task.case_number)),
                '[]'::jsonb
            )
            WHERE id = v_task.ticket_id;
        END IF;

    -- RESTAURAR SUB-CASO JSON EN TICKET PADRE
    ELSIF v_item.entity_type = 'subcase' THEN
        v_parent_id := v_item.payload ->> 'ticket_id';
        v_case_num := v_item.payload ->> 'case_number';

        IF NOT EXISTS (SELECT 1 FROM public.tickets WHERE id = v_parent_id) THEN
            RAISE EXCEPTION 'El ticket padre (%) no existe. Restaurá primero el ticket padre.', v_parent_id;
        END IF;

        UPDATE public.tickets
        SET
            associated_assets = COALESCE(associated_assets, '[]'::jsonb) || jsonb_build_array(v_item.payload -> 'case_data'),
            excluded_cases = COALESCE(
                (SELECT jsonb_agg(e) FROM jsonb_array_elements(COALESCE(excluded_cases, '[]'::jsonb)) e
                 WHERE TRIM(BOTH '"' FROM e::text) <> TRIM(COALESCE(v_case_num, ''))),
                '[]'::jsonb
            )
        WHERE id = v_parent_id;

    -- RESTAURAR EQUIPO (ASSET)
    ELSIF v_item.entity_type = 'asset' THEN
        v_asset := jsonb_populate_record(NULL::public.assets, v_item.payload);

        -- Verificar si su location_id todavía existe en warehouse_locations para no fallar por FK
        IF COALESCE(TRIM(v_asset.location_id), '') <> '' THEN
            SELECT EXISTS(SELECT 1 FROM public.warehouse_locations WHERE id = v_asset.location_id) INTO v_loc_exists;
            IF NOT v_loc_exists THEN
                v_asset.location_id := NULL;
            END IF;
        END IF;

        INSERT INTO public.assets VALUES (v_asset.*)
        ON CONFLICT (id) DO NOTHING;
    ELSE
        RAISE EXCEPTION 'Tipo de elemento no soportado: %', v_item.entity_type;
    END IF;

    DELETE FROM public.trash_bin WHERE id = p_trash_id;

    RETURN jsonb_build_object(
        'success', true,
        'entity_type', v_item.entity_type,
        'entity_id', v_item.entity_id
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.restore_from_trash(BIGINT) TO authenticated;

-- 10. Programar purga diaria automática con pg_cron (si la extensión está habilitada en Supabase)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        PERFORM cron.unschedule('purge_trash_bin_daily');
        PERFORM cron.schedule('purge_trash_bin_daily', '0 4 * * *', 'SELECT public.purge_expired_trash();');
    END IF;
EXCEPTION WHEN OTHERS THEN
    -- Si pg_cron no está disponible en este plan, la purga corre automáticamente en cada borrado y al abrir Papelera
    NULL;
END $$;
