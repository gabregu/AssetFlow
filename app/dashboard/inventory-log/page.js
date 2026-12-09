'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useStore } from '../../../lib/store';
import { supabase } from '../../../lib/supabase';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { CopyButton } from '../../components/ui/CopyButton';
import * as XLSX from 'xlsx';
import {
    ClipboardList,
    Search,
    RefreshCw,
    Download,
    ShieldAlert,
    ArrowRightLeft,
    PackagePlus,
    Send,
    RotateCcw,
    Tag,
    Edit3,
    Trash2,
    Calendar,
    User,
    Filter
} from 'lucide-react';

const PAGE_SIZE = 100;

const ACTION_META = {
    INGRESO: {
        label: 'Ingreso',
        bg: 'rgba(16, 185, 129, 0.12)',
        color: '#059669',
        border: 'rgba(16, 185, 129, 0.3)',
        icon: PackagePlus
    },
    MOVIMIENTO: {
        label: 'Movimiento',
        bg: 'rgba(37, 99, 235, 0.12)',
        color: '#2563eb',
        border: 'rgba(37, 99, 235, 0.3)',
        icon: ArrowRightLeft
    },
    ENTREGA: {
        label: 'Entrega',
        bg: 'rgba(79, 70, 229, 0.12)',
        color: '#4f46e5',
        border: 'rgba(79, 70, 229, 0.3)',
        icon: Send
    },
    RECUPERO: {
        label: 'Recupero',
        bg: 'rgba(245, 158, 11, 0.14)',
        color: '#b45309',
        border: 'rgba(245, 158, 11, 0.35)',
        icon: RotateCcw
    },
    CAMBIO_ESTADO: {
        label: 'Estado',
        bg: 'rgba(147, 51, 234, 0.12)',
        color: '#7e22ce',
        border: 'rgba(147, 51, 234, 0.3)',
        icon: Tag
    },
    EDICION: {
        label: 'Edición',
        bg: 'rgba(100, 116, 139, 0.12)',
        color: '#475569',
        border: 'rgba(100, 116, 139, 0.25)',
        icon: Edit3
    },
    ELIMINADO: {
        label: 'Eliminado',
        bg: 'rgba(239, 68, 68, 0.12)',
        color: '#dc2626',
        border: 'rgba(239, 68, 68, 0.3)',
        icon: Trash2
    }
};

function formatDateTime(isoStr) {
    if (!isoStr) return '-';
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return isoStr;
    return d.toLocaleString('es-AR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
    });
}

export default function InventoryLogPage() {
    const { currentUser, countryFilter, loading: storeLoading } = useStore();

    const [logs, setLogs] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [isLoading, setIsLoading] = useState(true);
    const [isLoadingMore, setIsLoadingMore] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [tableMissing, setTableMissing] = useState(false);

    // Filtros
    const [scope, setScope] = useState('all'); // 'all' | 'current'
    const [actionFilter, setActionFilter] = useState('ALL');
    const [searchInput, setSearchInput] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');

    const isAdmin = currentUser?.role?.toLowerCase() === 'admin';

    // Debounce de búsqueda para no disparar una consulta por cada tecla
    useEffect(() => {
        const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 350);
        return () => clearTimeout(t);
    }, [searchInput]);

    const fetchLogs = useCallback(async (offset = 0, append = false) => {
        if (!isAdmin) return;
        if (append) setIsLoadingMore(true);
        else setIsLoading(true);
        setErrorMsg('');
        setTableMissing(false);

        try {
            let query = supabase
                .from('inventory_logs')
                .select('*', { count: 'exact' })
                .order('created_at', { ascending: false })
                .range(offset, offset + PAGE_SIZE - 1);

            if (scope === 'current' && countryFilter && countryFilter !== 'Todos') {
                if (countryFilter === 'SFDC-Argentina' || countryFilter === 'Argentina') {
                    query = query.in('country', ['SFDC-Argentina', 'Argentina']);
                } else {
                    query = query.eq('country', countryFilter);
                }
            }

            if (actionFilter !== 'ALL') {
                query = query.eq('action', actionFilter);
            }

            if (dateFrom) {
                query = query.gte('created_at', `${dateFrom}T00:00:00`);
            }
            if (dateTo) {
                query = query.lte('created_at', `${dateTo}T23:59:59.999`);
            }

            if (debouncedSearch) {
                const safeTerm = debouncedSearch.replace(/[,()]/g, ' ').trim();
                if (safeTerm) {
                    query = query.or(
                        `serial.ilike.%${safeTerm}%,asset_name.ilike.%${safeTerm}%,performed_by.ilike.%${safeTerm}%,summary.ilike.%${safeTerm}%,country.ilike.%${safeTerm}%`
                    );
                }
            }

            const { data, error, count } = await query;

            if (error) {
                if (error.code === '42P01' || error.code === 'PGRST205' || /inventory_logs/i.test(error.message || '')) {
                    setTableMissing(true);
                } else {
                    setErrorMsg(error.message || 'No se pudieron cargar los registros.');
                }
                if (!append) {
                    setLogs([]);
                    setTotalCount(0);
                }
                return;
            }

            setLogs(prev => (append ? [...prev, ...(data || [])] : (data || [])));
            setTotalCount(count ?? (data?.length || 0));
        } catch (err) {
            setErrorMsg(err?.message || 'Error inesperado cargando el log.');
        } finally {
            setIsLoading(false);
            setIsLoadingMore(false);
        }
    }, [isAdmin, scope, countryFilter, actionFilter, dateFrom, dateTo, debouncedSearch]);

    useEffect(() => {
        if (isAdmin) {
            fetchLogs(0, false);
        }
    }, [isAdmin, fetchLogs]);

    // Conteo rápido por tipo en los registros cargados
    const stats = useMemo(() => {
        const counts = {
            INGRESO: 0,
            MOVIMIENTO: 0,
            ENTREGA: 0,
            RECUPERO: 0,
            CAMBIO_ESTADO: 0,
            ELIMINADO: 0
        };
        logs.forEach(l => {
            if (counts[l.action] !== undefined) counts[l.action] += 1;
        });
        return counts;
    }, [logs]);

    const handleExportExcel = () => {
        if (logs.length === 0) return;
        const rows = logs.map(l => ({
            'Fecha y Hora': formatDateTime(l.created_at),
            'Acción': ACTION_META[l.action]?.label || l.action,
            'Modelo': l.asset_name || '',
            'Tipo': l.asset_type || '',
            'Serial': l.serial || '',
            'Detalle del Cambio': l.summary || '',
            'Cliente / Entorno': l.country || '',
            'Usuario': l.performed_by || '',
            'Email Usuario': l.performed_by_email || ''
        }));

        const ws = XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = [
            { wch: 18 },
            { wch: 14 },
            { wch: 28 },
            { wch: 14 },
            { wch: 20 },
            { wch: 52 },
            { wch: 18 },
            { wch: 22 },
            { wch: 26 }
        ];
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Log Inventario');
        const todayStr = new Date().toISOString().split('T')[0];
        XLSX.writeFile(wb, `Log_Inventario_${todayStr}.xlsx`);
    };

    if (storeLoading) {
        return (
            <div style={{ padding: '2rem', color: 'var(--text-secondary)' }}>
                Verificando permisos...
            </div>
        );
    }

    if (!isAdmin) {
        return (
            <div style={{ padding: '2rem', maxWidth: '600px', margin: '3rem auto' }}>
                <Card>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '1rem', padding: '1.5rem 0' }}>
                        <div style={{
                            width: '56px',
                            height: '56px',
                            borderRadius: '50%',
                            background: 'rgba(239, 68, 68, 0.1)',
                            color: '#dc2626',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                        }}>
                            <ShieldAlert size={28} />
                        </div>
                        <h2 style={{ margin: 0, fontSize: '1.25rem', color: 'var(--text-main)' }}>Acceso Restringido</h2>
                        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                            Esta sección es exclusiva para usuarios con rol <strong>Administrador</strong>.
                        </p>
                    </div>
                </Card>
            </div>
        );
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <ClipboardList size={26} color="var(--primary-color)" />
                        <h1 style={{ fontSize: '1.65rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                            Log de Inventario
                        </h1>
                        <span style={{
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: '999px',
                            background: 'rgba(37, 99, 235, 0.1)',
                            color: 'var(--primary-color)',
                            textTransform: 'uppercase'
                        }}>
                            Solo Admin
                        </span>
                    </div>
                    <p style={{ margin: '0.35rem 0 0 0', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                        Registro automático de ingresos, movimientos en depósito, entregas, recuperos y cambios de estado.
                    </p>
                </div>

                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                    <Button
                        variant="secondary"
                        size="sm"
                        icon={RefreshCw}
                        disabled={isLoading}
                        onClick={() => fetchLogs(0, false)}
                    >
                        {isLoading ? 'Actualizando...' : 'Actualizar'}
                    </Button>
                    <Button
                        variant="primary"
                        size="sm"
                        icon={Download}
                        disabled={logs.length === 0}
                        onClick={handleExportExcel}
                    >
                        Exportar Excel
                    </Button>
                </div>
            </div>

            {/* Aviso si aún no se corrió la migración SQL */}
            {tableMissing && (
                <Card style={{ border: '1px solid rgba(245, 158, 11, 0.4)', background: 'rgba(245, 158, 11, 0.06)' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <strong style={{ color: '#b45309', fontSize: '0.95rem' }}>
                            ⚠️ Falta activar la tabla de logs en Supabase
                        </strong>
                        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-main)' }}>
                            Ejecutá el archivo <code>migrations/54_create_inventory_logs.sql</code> una sola vez en el <strong>SQL Editor</strong> de Supabase. Apenas lo corras, todos los cambios del inventario comenzarán a registrarse automáticamente aquí.
                        </p>
                    </div>
                </Card>
            )}

            {errorMsg && (
                <Card style={{ border: '1px solid rgba(239, 68, 68, 0.35)', background: 'rgba(239, 68, 68, 0.06)' }}>
                    <span style={{ color: '#dc2626', fontSize: '0.88rem', fontWeight: 600 }}>Error: {errorMsg}</span>
                </Card>
            )}

            {/* Barra de Filtros */}
            <Card style={{ padding: '1rem 1.25rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                    {/* Fila 1: Buscador, alcance de cliente y fechas */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 2fr) auto auto auto', gap: '0.75rem', alignItems: 'end' }} className="grid-mobile-single">
                        <div>
                            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '4px' }}>
                                Buscar
                            </label>
                            <div style={{ position: 'relative' }}>
                                <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
                                <input
                                    type="text"
                                    className="form-input"
                                    placeholder="Serial, modelo, usuario o ubicación..."
                                    value={searchInput}
                                    onChange={e => setSearchInput(e.target.value)}
                                    style={{ paddingLeft: '2.1rem', height: '38px', fontSize: '0.88rem', width: '100%' }}
                                />
                            </div>
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '4px' }}>
                                Alcance
                            </label>
                            <div style={{ display: 'flex', borderRadius: '8px', border: '1px solid var(--border)', overflow: 'hidden', height: '38px' }}>
                                <button
                                    type="button"
                                    onClick={() => setScope('all')}
                                    style={{
                                        padding: '0 0.85rem',
                                        border: 'none',
                                        cursor: 'pointer',
                                        fontSize: '0.8rem',
                                        fontWeight: 600,
                                        background: scope === 'all' ? 'var(--primary-color)' : 'var(--background)',
                                        color: scope === 'all' ? '#fff' : 'var(--text-secondary)'
                                    }}
                                >
                                    Todos los clientes
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setScope('current')}
                                    style={{
                                        padding: '0 0.85rem',
                                        border: 'none',
                                        borderLeft: '1px solid var(--border)',
                                        cursor: 'pointer',
                                        fontSize: '0.8rem',
                                        fontWeight: 600,
                                        background: scope === 'current' ? 'var(--primary-color)' : 'var(--background)',
                                        color: scope === 'current' ? '#fff' : 'var(--text-secondary)',
                                        whiteSpace: 'nowrap'
                                    }}
                                >
                                    Solo {countryFilter || 'Actual'}
                                </button>
                            </div>
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '4px' }}>
                                Desde
                            </label>
                            <input
                                type="date"
                                className="form-input"
                                value={dateFrom}
                                onChange={e => setDateFrom(e.target.value)}
                                style={{ height: '38px', fontSize: '0.85rem' }}
                            />
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '4px' }}>
                                Hasta
                            </label>
                            <input
                                type="date"
                                className="form-input"
                                value={dateTo}
                                onChange={e => setDateTo(e.target.value)}
                                style={{ height: '38px', fontSize: '0.85rem' }}
                            />
                        </div>
                    </div>

                    {/* Fila 2: Pills rápidas por tipo de acción */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginRight: '4px' }}>
                            <Filter size={13} /> Acción:
                        </span>
                        {[
                            { key: 'ALL', label: `Todas (${totalCount})` },
                            { key: 'INGRESO', label: 'Ingresos' },
                            { key: 'MOVIMIENTO', label: 'Movimientos' },
                            { key: 'ENTREGA', label: 'Entregas' },
                            { key: 'RECUPERO', label: 'Recuperos' },
                            { key: 'CAMBIO_ESTADO', label: 'Estados' },
                            { key: 'EDICION', label: 'Ediciones' },
                            { key: 'ELIMINADO', label: 'Eliminados' }
                        ].map(item => {
                            const active = actionFilter === item.key;
                            const meta = ACTION_META[item.key];
                            return (
                                <button
                                    key={item.key}
                                    type="button"
                                    onClick={() => setActionFilter(item.key)}
                                    style={{
                                        padding: '0.32rem 0.7rem',
                                        borderRadius: '999px',
                                        fontSize: '0.76rem',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        border: `1px solid ${active ? (meta?.color || 'var(--primary-color)') : 'var(--border)'}`,
                                        background: active ? (meta?.bg || 'rgba(37, 99, 235, 0.12)') : 'var(--background)',
                                        color: active ? (meta?.color || 'var(--primary-color)') : 'var(--text-secondary)',
                                        transition: 'all 0.15s ease'
                                    }}
                                >
                                    {item.label}
                                </button>
                            );
                        })}

                        {(searchInput || dateFrom || dateTo || actionFilter !== 'ALL') && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSearchInput('');
                                    setDateFrom('');
                                    setDateTo('');
                                    setActionFilter('ALL');
                                }}
                                style={{
                                    marginLeft: 'auto',
                                    background: 'none',
                                    border: 'none',
                                    color: 'var(--primary-color)',
                                    fontSize: '0.78rem',
                                    fontWeight: 600,
                                    cursor: 'pointer'
                                }}
                            >
                                Limpiar filtros
                            </button>
                        )}
                    </div>
                </div>
            </Card>

            {/* Resumen compacto */}
            {logs.length > 0 && (
                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    <span>Mostrando <strong>{logs.length}</strong> de <strong>{totalCount}</strong> eventos</span>
                    <span>·</span>
                    <span>Ingresos: <strong style={{ color: '#059669' }}>{stats.INGRESO}</strong></span>
                    <span>·</span>
                    <span>Movimientos: <strong style={{ color: '#2563eb' }}>{stats.MOVIMIENTO}</strong></span>
                    <span>·</span>
                    <span>Entregas: <strong style={{ color: '#4f46e5' }}>{stats.ENTREGA}</strong></span>
                    <span>·</span>
                    <span>Recuperos: <strong style={{ color: '#b45309' }}>{stats.RECUPERO}</strong></span>
                    <span>·</span>
                    <span>Estados: <strong style={{ color: '#7e22ce' }}>{stats.CAMBIO_ESTADO}</strong></span>
                </div>
            )}

            {/* Tabla principal */}
            <Card style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                        <thead>
                            <tr style={{ background: 'var(--background)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                                <th style={{ padding: '0.8rem 1rem', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><Calendar size={12} /> Fecha / Hora</span>
                                </th>
                                <th style={{ padding: '0.8rem 0.75rem', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
                                    Acción
                                </th>
                                <th style={{ padding: '0.8rem 0.75rem', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
                                    Equipo / Serial
                                </th>
                                <th style={{ padding: '0.8rem 0.75rem', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
                                    Detalle del Cambio
                                </th>
                                <th style={{ padding: '0.8rem 0.75rem', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
                                    Cliente
                                </th>
                                <th style={{ padding: '0.8rem 1rem', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><User size={12} /> Usuario</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading ? (
                                <tr>
                                    <td colSpan={6} style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                                        Cargando movimientos...
                                    </td>
                                </tr>
                            ) : logs.length === 0 ? (
                                <tr>
                                    <td colSpan={6} style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                                        {tableMissing
                                            ? 'Aún no se ejecutó la migración SQL en Supabase.'
                                            : 'No hay registros de cambios para los filtros seleccionados.'}
                                    </td>
                                </tr>
                            ) : (
                                logs.map(log => {
                                    const meta = ACTION_META[log.action] || ACTION_META.EDICION;
                                    const IconComp = meta.icon;
                                    return (
                                        <tr
                                            key={log.id}
                                            style={{
                                                borderBottom: '1px solid var(--border)',
                                                transition: 'background 0.12s ease'
                                            }}
                                            onMouseEnter={e => e.currentTarget.style.background = 'var(--background)'}
                                            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                        >
                                            <td style={{ padding: '0.75rem 1rem', whiteSpace: 'nowrap', color: 'var(--text-secondary)', fontFamily: 'monospace', fontSize: '0.8rem' }}>
                                                {formatDateTime(log.created_at)}
                                            </td>
                                            <td style={{ padding: '0.75rem 0.75rem', whiteSpace: 'nowrap' }}>
                                                <span style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '5px',
                                                    padding: '3px 9px',
                                                    borderRadius: '999px',
                                                    fontSize: '0.74rem',
                                                    fontWeight: 700,
                                                    background: meta.bg,
                                                    color: meta.color,
                                                    border: `1px solid ${meta.border}`
                                                }}>
                                                    <IconComp size={12} />
                                                    {meta.label}
                                                </span>
                                            </td>
                                            <td style={{ padding: '0.75rem 0.75rem', minWidth: '180px' }}>
                                                <div style={{ fontWeight: 700, color: 'var(--text-main)', fontSize: '0.84rem' }}>
                                                    {log.asset_name || 'Equipo'}
                                                </div>
                                                {log.serial && (
                                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                                                        <span style={{ fontFamily: 'monospace', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                                                            {log.serial}
                                                        </span>
                                                        <CopyButton text={log.serial} iconSize={11} />
                                                    </div>
                                                )}
                                            </td>
                                            <td style={{ padding: '0.75rem 0.75rem', color: 'var(--text-main)', lineHeight: 1.45, maxWidth: '420px' }}>
                                                {log.summary}
                                            </td>
                                            <td style={{ padding: '0.75rem 0.75rem', whiteSpace: 'nowrap', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                                {log.country || '-'}
                                            </td>
                                            <td style={{ padding: '0.75rem 1rem', whiteSpace: 'nowrap' }} title={log.performed_by_email || ''}>
                                                <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.82rem' }}>
                                                    {log.performed_by || 'Sistema'}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Paginación "Cargar más" */}
                {logs.length < totalCount && (
                    <div style={{ padding: '1rem', textAlign: 'center', borderTop: '1px solid var(--border)', background: 'var(--background)' }}>
                        <Button
                            variant="secondary"
                            size="sm"
                            disabled={isLoadingMore}
                            onClick={() => fetchLogs(logs.length, true)}
                        >
                            {isLoadingMore ? 'Cargando...' : `Cargar más (${totalCount - logs.length} restantes)`}
                        </Button>
                    </div>
                )}
            </Card>
        </div>
    );
}
