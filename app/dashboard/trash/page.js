'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useStore } from '../../../lib/store';
import { supabase } from '../../../lib/supabase';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import {
    Trash2,
    RotateCcw,
    RefreshCw,
    Search,
    ShieldAlert,
    Ticket,
    Package,
    Layers,
    Clock,
    User,
    Filter
} from 'lucide-react';

const TYPE_META = {
    ticket: {
        label: 'Servicio',
        bg: 'rgba(37, 99, 235, 0.12)',
        color: '#2563eb',
        border: 'rgba(37, 99, 235, 0.3)',
        icon: Ticket
    },
    logistics_task: {
        label: 'Sub-caso',
        bg: 'rgba(124, 58, 237, 0.12)',
        color: '#7c3aed',
        border: 'rgba(124, 58, 237, 0.3)',
        icon: Layers
    },
    subcase: {
        label: 'Sub-caso',
        bg: 'rgba(124, 58, 237, 0.12)',
        color: '#7c3aed',
        border: 'rgba(124, 58, 237, 0.3)',
        icon: Layers
    },
    asset: {
        label: 'Equipo',
        bg: 'rgba(16, 185, 129, 0.12)',
        color: '#059669',
        border: 'rgba(16, 185, 129, 0.3)',
        icon: Package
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

function getRemainingInfo(expiresAt) {
    if (!expiresAt) return { text: '7 días', color: '#475569', bg: 'rgba(100,116,139,0.1)' };
    const diffMs = new Date(expiresAt).getTime() - Date.now();
    if (diffMs <= 0) return { text: 'Vencido', color: '#dc2626', bg: 'rgba(239,68,68,0.12)' };
    const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;

    if (days >= 3) {
        return { text: `${days}d ${hours}h`, color: '#0f766e', bg: 'rgba(13,148,136,0.1)' };
    }
    if (days >= 1) {
        return { text: `${days}d ${hours}h`, color: '#b45309', bg: 'rgba(245,158,11,0.14)' };
    }
    return { text: `${Math.max(1, hours)}h`, color: '#dc2626', bg: 'rgba(239,68,68,0.12)' };
}

export default function TrashBinPage() {
    const { currentUser, refreshData, loading: storeLoading } = useStore();

    const [items, setItems] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [busyId, setBusyId] = useState(null);
    const [tableMissing, setTableMissing] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [toast, setToast] = useState(null);

    const [typeFilter, setTypeFilter] = useState('ALL');
    const [searchQuery, setSearchQuery] = useState('');

    const isAdmin = currentUser?.role?.toLowerCase() === 'admin';

    const showToast = (text, type = 'success') => {
        setToast({ text, type });
        setTimeout(() => setToast(null), 4000);
    };

    const fetchTrash = useCallback(async () => {
        if (!isAdmin) return;
        setIsLoading(true);
        setErrorMsg('');
        setTableMissing(false);

        try {
            // Limpiar silenciosamente ítems vencidos (> 7 días)
            try {
                await supabase.rpc('purge_expired_trash');
            } catch (_) {}

            const { data, error } = await supabase
                .from('trash_bin')
                .select('*')
                .order('deleted_at', { ascending: false })
                .limit(200);

            if (error) {
                if (error.code === '42P01' || error.code === 'PGRST205' || /trash_bin/i.test(error.message || '')) {
                    setTableMissing(true);
                } else {
                    setErrorMsg(error.message || 'Error al cargar la papelera.');
                }
                setItems([]);
                return;
            }

            setItems(data || []);
        } catch (err) {
            setErrorMsg(err?.message || 'Error inesperado al cargar la papelera.');
        } finally {
            setIsLoading(false);
        }
    }, [isAdmin]);

    useEffect(() => {
        if (isAdmin) fetchTrash();
    }, [isAdmin, fetchTrash]);

    const handleRestore = async (item) => {
        if (!window.confirm(`¿Restaurar "${item.title}" a su lugar original?`)) return;
        setBusyId(item.id);
        try {
            const { data, error } = await supabase.rpc('restore_from_trash', { p_trash_id: item.id });
            if (error) throw error;
            setItems(prev => prev.filter(i => i.id !== item.id));
            showToast(`✓ Restaurado correctamente: ${item.title}`, 'success');
            if (refreshData) refreshData(true);
        } catch (err) {
            console.error('Error restaurando desde papelera:', err);
            showToast(`✕ No se pudo restaurar: ${err?.message || 'Error desconocido'}`, 'error');
        } finally {
            setBusyId(null);
        }
    };

    const handlePermanentDelete = async (item) => {
        if (!window.confirm(`¿Eliminar DEFINITIVAMENTE "${item.title}" de la papelera? Esta acción no se puede deshacer.`)) return;
        setBusyId(item.id);
        try {
            const { error } = await supabase.from('trash_bin').delete().eq('id', item.id);
            if (error) throw error;
            setItems(prev => prev.filter(i => i.id !== item.id));
            showToast(`Eliminado definitivamente: ${item.title}`, 'success');
        } catch (err) {
            showToast(`✕ Error al eliminar: ${err?.message || 'Error desconocido'}`, 'error');
        } finally {
            setBusyId(null);
        }
    };

    const filteredItems = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return items.filter(item => {
            if (typeFilter === 'ticket' && item.entity_type !== 'ticket') return false;
            if (typeFilter === 'subcase' && item.entity_type !== 'logistics_task' && item.entity_type !== 'subcase') return false;
            if (typeFilter === 'asset' && item.entity_type !== 'asset') return false;

            if (!q) return true;
            return (
                (item.title || '').toLowerCase().includes(q) ||
                (item.subtitle || '').toLowerCase().includes(q) ||
                (item.entity_id || '').toLowerCase().includes(q) ||
                (item.client || '').toLowerCase().includes(q) ||
                (item.deleted_by || '').toLowerCase().includes(q)
            );
        });
    }, [items, typeFilter, searchQuery]);

    if (storeLoading) {
        return <div style={{ padding: '2rem', color: 'var(--text-secondary)' }}>Verificando permisos...</div>;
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
                            La Papelera de Reciclaje es exclusiva para usuarios con rol <strong>Administrador</strong>.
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
                        <Trash2 size={26} color="#dc2626" />
                        <h1 style={{ fontSize: '1.65rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                            Papelera de Borrados
                        </h1>
                        <span style={{
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: '999px',
                            background: 'rgba(239, 68, 68, 0.1)',
                            color: '#dc2626',
                            textTransform: 'uppercase'
                        }}>
                            Retención 7 días · Solo Admin
                        </span>
                    </div>
                    <p style={{ margin: '0.35rem 0 0 0', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                        Todo servicio, sub-caso o equipo eliminado se resguarda automáticamente durante 7 días antes de purgarse de forma definitiva.
                    </p>
                </div>

                <Button
                    variant="secondary"
                    size="sm"
                    icon={RefreshCw}
                    disabled={isLoading}
                    onClick={fetchTrash}
                >
                    {isLoading ? 'Actualizando...' : 'Actualizar'}
                </Button>
            </div>

            {tableMissing && (
                <Card style={{ border: '1px solid rgba(245, 158, 11, 0.4)', background: 'rgba(245, 158, 11, 0.06)' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <strong style={{ color: '#b45309', fontSize: '0.95rem' }}>
                            ⚠️ Falta activar la tabla de Papelera en Supabase
                        </strong>
                        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-main)' }}>
                            Ejecutá el archivo <code>migrations/55_create_trash_bin.sql</code> una sola vez en el <strong>SQL Editor</strong> de Supabase para activar el resguardo automático de 7 días y la restauración en 1 clic.
                        </p>
                    </div>
                </Card>
            )}

            {errorMsg && (
                <Card style={{ border: '1px solid rgba(239, 68, 68, 0.35)', background: 'rgba(239, 68, 68, 0.06)' }}>
                    <span style={{ color: '#dc2626', fontSize: '0.88rem', fontWeight: 600 }}>Error: {errorMsg}</span>
                </Card>
            )}

            {/* Filtros */}
            <Card style={{ padding: '1rem 1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', justifyContent: 'space-between' }}>
                    <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: '420px' }}>
                        <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
                        <input
                            type="text"
                            className="form-input"
                            placeholder="Buscar por ID, caso, solicitante, serial o usuario..."
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            style={{ paddingLeft: '2.1rem', height: '38px', fontSize: '0.86rem', width: '100%' }}
                        />
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                            <Filter size={13} /> Tipo:
                        </span>
                        {[
                            { key: 'ALL', label: `Todos (${items.length})` },
                            { key: 'ticket', label: 'Servicios' },
                            { key: 'subcase', label: 'Sub-casos' },
                            { key: 'asset', label: 'Equipos' }
                        ].map(opt => {
                            const active = typeFilter === opt.key;
                            return (
                                <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => setTypeFilter(opt.key)}
                                    style={{
                                        padding: '0.32rem 0.75rem',
                                        borderRadius: '999px',
                                        fontSize: '0.76rem',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        border: `1px solid ${active ? 'var(--primary-color)' : 'var(--border)'}`,
                                        background: active ? 'rgba(37, 99, 235, 0.12)' : 'var(--background)',
                                        color: active ? 'var(--primary-color)' : 'var(--text-secondary)'
                                    }}
                                >
                                    {opt.label}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </Card>

            {/* Tabla */}
            <Card style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                        <thead>
                            <tr style={{ background: 'var(--background)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                                <th style={{ padding: '0.8rem 1rem', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
                                    Tipo
                                </th>
                                <th style={{ padding: '0.8rem 0.75rem', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
                                    Elemento Borrado
                                </th>
                                <th style={{ padding: '0.8rem 0.75rem', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
                                    Cliente
                                </th>
                                <th style={{ padding: '0.8rem 0.75rem', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><User size={12} /> Borrado por</span>
                                </th>
                                <th style={{ padding: '0.8rem 0.75rem', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><Clock size={12} /> Vence en</span>
                                </th>
                                <th style={{ padding: '0.8rem 1rem', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)', textAlign: 'right' }}>
                                    Acciones
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading ? (
                                <tr>
                                    <td colSpan={6} style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                                        Cargando papelera...
                                    </td>
                                </tr>
                            ) : filteredItems.length === 0 ? (
                                <tr>
                                    <td colSpan={6} style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                                        {tableMissing
                                            ? 'Aún no se ejecutó migrations/55_create_trash_bin.sql en Supabase.'
                                            : 'La papelera está vacía.'}
                                    </td>
                                </tr>
                            ) : (
                                filteredItems.map(item => {
                                    const meta = TYPE_META[item.entity_type] || TYPE_META.ticket;
                                    const IconComp = meta.icon;
                                    const rem = getRemainingInfo(item.expires_at);
                                    const isBusy = busyId === item.id;

                                    return (
                                        <tr
                                            key={item.id}
                                            style={{ borderBottom: '1px solid var(--border)', opacity: isBusy ? 0.55 : 1 }}
                                        >
                                            <td style={{ padding: '0.8rem 1rem', whiteSpace: 'nowrap' }}>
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
                                            <td style={{ padding: '0.8rem 0.75rem', maxWidth: '380px' }}>
                                                <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>
                                                    {item.title}
                                                </div>
                                                {item.subtitle && (
                                                    <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                                                        {item.subtitle}
                                                    </div>
                                                )}
                                                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '2px', fontFamily: 'monospace' }}>
                                                    Borrado el {formatDateTime(item.deleted_at)}
                                                </div>
                                            </td>
                                            <td style={{ padding: '0.8rem 0.75rem', whiteSpace: 'nowrap', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                                {item.client || '-'}
                                            </td>
                                            <td style={{ padding: '0.8rem 0.75rem', whiteSpace: 'nowrap' }} title={item.deleted_by_email || ''}>
                                                <span style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.82rem' }}>
                                                    {item.deleted_by || 'Sistema'}
                                                </span>
                                            </td>
                                            <td style={{ padding: '0.8rem 0.75rem', whiteSpace: 'nowrap' }}>
                                                <span style={{
                                                    display: 'inline-block',
                                                    padding: '3px 8px',
                                                    borderRadius: '6px',
                                                    fontSize: '0.74rem',
                                                    fontWeight: 700,
                                                    background: rem.bg,
                                                    color: rem.color
                                                }}>
                                                    {rem.text}
                                                </span>
                                            </td>
                                            <td style={{ padding: '0.8rem 1rem', whiteSpace: 'nowrap', textAlign: 'right' }}>
                                                <div style={{ display: 'inline-flex', gap: '0.5rem' }}>
                                                    <Button
                                                        variant="primary"
                                                        size="sm"
                                                        icon={RotateCcw}
                                                        disabled={isBusy}
                                                        onClick={() => handleRestore(item)}
                                                        style={{ background: '#059669', borderColor: '#059669' }}
                                                    >
                                                        Restaurar
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        icon={Trash2}
                                                        disabled={isBusy}
                                                        onClick={() => handlePermanentDelete(item)}
                                                        style={{ color: '#dc2626' }}
                                                        title="Eliminar definitivamente ahora"
                                                    />
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            {toast && (
                <div style={{
                    position: 'fixed',
                    bottom: '24px',
                    right: '24px',
                    zIndex: 99999,
                    padding: '0.75rem 1.15rem',
                    borderRadius: '10px',
                    background: toast.type === 'error' ? '#dc2626' : '#059669',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.86rem',
                    boxShadow: '0 10px 25px rgba(0,0,0,0.22)'
                }}>
                    {toast.text}
                </div>
            )}
        </div>
    );
}
