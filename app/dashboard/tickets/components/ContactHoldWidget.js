'use client';

import React, { useState, useEffect } from 'react';
import { PauseCircle, BellRing, X, Edit3, Calendar } from 'lucide-react';

const getTodayLocalYMD = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

export const getContactHoldInfo = (ticket) => {
    try {
        const rawDate = String(ticket?.deliveryDetails?.contactAfterDate || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
            return { hasHold: false, date: '', shortDate: '', fullDate: '', reason: '', by: '', isDue: false, tooltip: '' };
        }
        const [y, m, d] = rawDate.split('-');
        const shortDate = `${d}/${m}`;
        const fullDate = `${d}/${m}/${y}`;
        const reason = String(ticket?.deliveryDetails?.contactAfterReason || '').trim();
        const by = String(ticket?.deliveryDetails?.contactAfterBy || '').trim();
        const today = getTodayLocalYMD();
        const isDue = today >= rawDate;

        const reasonPart = reason ? ` (${reason})` : '';
        const byPart = by ? ` — cargado por ${by}` : '';
        const tooltip = isDue
            ? `Ya se puede retomar contacto desde el ${fullDate}${reasonPart}${byPart}`
            : `No contactar hasta el ${fullDate}${reasonPart}${byPart}`;

        return { hasHold: true, date: rawDate, shortDate, fullDate, reason, by, isDue, tooltip };
    } catch (_) {
        return { hasHold: false, date: '', shortDate: '', fullDate: '', reason: '', by: '', isDue: false, tooltip: '' };
    }
};

export function ContactHoldBadge({ ticket, compact = false }) {
    const info = getContactHoldInfo(ticket);
    if (!info.hasHold) return null;

    const isDue = info.isDue;
    return (
        <span
            title={info.tooltip}
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
                padding: compact ? '2px 6px' : '2px 8px',
                borderRadius: '999px',
                fontSize: compact ? '0.66rem' : '0.7rem',
                fontWeight: 700,
                whiteSpace: 'nowrap',
                flexShrink: 0,
                backgroundColor: isDue ? 'rgba(22, 163, 74, 0.12)' : 'rgba(245, 158, 11, 0.14)',
                color: isDue ? '#15803d' : '#b45309',
                border: `1px solid ${isDue ? 'rgba(22, 163, 74, 0.35)' : 'rgba(245, 158, 11, 0.4)'}`
            }}
        >
            {isDue ? <BellRing size={compact ? 11 : 12} /> : <PauseCircle size={compact ? 11 : 12} />}
            <span>{isDue ? `Retomar (${info.shortDate})` : `Hasta ${info.shortDate}`}</span>
        </span>
    );
}

const REASON_PRESETS = ['Vacaciones', 'De viaje', 'Indisponible'];

export function ContactHoldControl({ ticket, updateTicket, currentUser, compact = false }) {
    const [optimisticHold, setOptimisticHold] = useState(undefined); // undefined = use ticket prop
    const [isEditing, setIsEditing] = useState(false);
    const [dateInput, setDateInput] = useState('');
    const [reasonInput, setReasonInput] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        setOptimisticHold(undefined);
        setIsEditing(false);
    }, [ticket?.id]);

    const effectiveTicket = optimisticHold !== undefined
        ? {
            ...ticket,
            deliveryDetails: {
                ...(ticket?.deliveryDetails || {}),
                contactAfterDate: optimisticHold.date,
                contactAfterReason: optimisticHold.reason,
                contactAfterBy: optimisticHold.by
            }
        }
        : ticket;

    const info = getContactHoldInfo(effectiveTicket);

    const openEditor = () => {
        setDateInput(info.date || getTodayLocalYMD());
        setReasonInput(info.reason || '');
        setIsEditing(true);
    };

    const handleSave = async () => {
        if (!dateInput || !ticket?.id || !updateTicket || isSaving) return;
        setIsSaving(true);
        const cleanReason = reasonInput.trim();
        const by = currentUser?.name || '';
        setOptimisticHold({ date: dateInput, reason: cleanReason, by });
        setIsEditing(false);
        try {
            await updateTicket(ticket.id, {
                deliveryDetails: {
                    ...(ticket?.deliveryDetails || {}),
                    contactAfterDate: dateInput,
                    contactAfterReason: cleanReason,
                    contactAfterBy: by
                }
            });
        } catch (err) {
            console.error('Error guardando fecha de no contactar:', err);
            setOptimisticHold(undefined);
            alert('No se pudo guardar la fecha de contacto.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleClear = async () => {
        if (!ticket?.id || !updateTicket || isSaving) return;
        setIsSaving(true);
        setOptimisticHold({ date: '', reason: '', by: '' });
        setIsEditing(false);
        try {
            await updateTicket(ticket.id, {
                deliveryDetails: {
                    ...(ticket?.deliveryDetails || {}),
                    contactAfterDate: '',
                    contactAfterReason: '',
                    contactAfterBy: ''
                }
            });
        } catch (err) {
            console.error('Error quitando fecha de no contactar:', err);
            setOptimisticHold(undefined);
            alert('No se pudo quitar el aviso.');
        } finally {
            setIsSaving(false);
        }
    };

    if (isEditing) {
        return (
            <div style={{
                padding: compact ? '0.7rem' : '0.75rem 0.9rem',
                borderRadius: '10px',
                backgroundColor: 'rgba(245, 158, 11, 0.08)',
                border: '1px solid rgba(245, 158, 11, 0.35)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.55rem'
            }}>
                <div style={{ fontSize: '0.73rem', fontWeight: 700, color: '#b45309', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Calendar size={13} />
                    <span>No contactar hasta la fecha:</span>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                        type="date"
                        value={dateInput}
                        onChange={(e) => setDateInput(e.target.value)}
                        style={{
                            padding: '0.4rem 0.55rem',
                            borderRadius: '7px',
                            border: '1px solid rgba(217, 119, 6, 0.4)',
                            backgroundColor: '#ffffff',
                            color: '#1e293b',
                            fontSize: '0.8rem',
                            fontWeight: 600
                        }}
                    />
                    <input
                        type="text"
                        placeholder="Motivo opcional (ej: Vacaciones)"
                        value={reasonInput}
                        onChange={(e) => setReasonInput(e.target.value)}
                        maxLength={60}
                        style={{
                            flex: '1 1 150px',
                            padding: '0.4rem 0.6rem',
                            borderRadius: '7px',
                            border: '1px solid var(--border)',
                            backgroundColor: '#ffffff',
                            color: '#1e293b',
                            fontSize: '0.8rem'
                        }}
                    />
                </div>
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    {REASON_PRESETS.map((preset) => (
                        <button
                            key={preset}
                            type="button"
                            onClick={() => setReasonInput(preset)}
                            style={{
                                padding: '2px 8px',
                                borderRadius: '999px',
                                fontSize: '0.68rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                border: `1px solid ${reasonInput === preset ? '#d97706' : 'rgba(217, 119, 6, 0.3)'}`,
                                backgroundColor: reasonInput === preset ? '#fef3c7' : '#ffffff',
                                color: '#92400e'
                            }}
                        >
                            {preset}
                        </button>
                    ))}
                    <div style={{ marginLeft: 'auto', display: 'flex', gap: '0.4rem' }}>
                        <button
                            type="button"
                            onClick={() => setIsEditing(false)}
                            style={{
                                padding: '4px 10px',
                                borderRadius: '7px',
                                border: '1px solid var(--border)',
                                backgroundColor: '#ffffff',
                                color: 'var(--text-secondary)',
                                fontSize: '0.74rem',
                                fontWeight: 600,
                                cursor: 'pointer'
                            }}
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            onClick={handleSave}
                            disabled={!dateInput || isSaving}
                            style={{
                                padding: '4px 12px',
                                borderRadius: '7px',
                                border: 'none',
                                backgroundColor: '#d97706',
                                color: '#ffffff',
                                fontSize: '0.74rem',
                                fontWeight: 700,
                                cursor: !dateInput || isSaving ? 'not-allowed' : 'pointer',
                                opacity: !dateInput || isSaving ? 0.6 : 1
                            }}
                        >
                            Guardar
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    if (info.hasHold) {
        const isDue = info.isDue;
        return (
            <div style={{
                padding: compact ? '0.6rem 0.75rem' : '0.6rem 0.85rem',
                borderRadius: '10px',
                backgroundColor: isDue ? 'rgba(22, 163, 74, 0.1)' : 'rgba(245, 158, 11, 0.12)',
                border: `1.5px solid ${isDue ? 'rgba(22, 163, 74, 0.35)' : 'rgba(245, 158, 11, 0.45)'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.6rem',
                flexWrap: 'wrap'
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: isDue ? '#15803d' : '#92400e', fontSize: compact ? '0.78rem' : '0.82rem', fontWeight: 700 }}>
                    {isDue ? <BellRing size={16} style={{ flexShrink: 0 }} /> : <PauseCircle size={16} style={{ flexShrink: 0 }} />}
                    <span>
                        {isDue
                            ? `Ya se puede retomar contacto (desde ${info.fullDate})`
                            : `No contactar hasta el ${info.fullDate}`}
                        {info.reason ? ` — ${info.reason}` : ''}
                    </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                    <button
                        type="button"
                        onClick={openEditor}
                        title="Cambiar fecha o motivo"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            border: '1px solid rgba(100,116,139,0.3)',
                            backgroundColor: '#ffffff',
                            color: '#334155',
                            fontSize: '0.7rem',
                            fontWeight: 600,
                            cursor: 'pointer'
                        }}
                    >
                        <Edit3 size={11} /> Cambiar
                    </button>
                    <button
                        type="button"
                        onClick={handleClear}
                        title="Quitar aviso de no contactar"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '2px',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            border: '1px solid rgba(220, 38, 38, 0.25)',
                            backgroundColor: '#ffffff',
                            color: '#b91c1c',
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            cursor: 'pointer'
                        }}
                    >
                        <X size={11} /> Quitar
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div>
            <button
                type="button"
                onClick={openEditor}
                style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: compact ? '5px 10px' : '4px 10px',
                    borderRadius: '8px',
                    border: '1px dashed rgba(217, 119, 6, 0.5)',
                    backgroundColor: 'rgba(245, 158, 11, 0.06)',
                    color: '#b45309',
                    fontSize: compact ? '0.75rem' : '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                }}
                title="Marcar una fecha hasta la cual no se debe contactar al empleado (ej. vacaciones)"
            >
                <PauseCircle size={13} /> No contactar hasta...
            </button>
        </div>
    );
}
