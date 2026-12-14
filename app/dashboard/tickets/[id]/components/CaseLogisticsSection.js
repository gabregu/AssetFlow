'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useSafeSubmit } from '@/lib/useSafeSubmit';
import { Badge } from '@/app/components/ui/Badge';
import { getStatusVariant } from '../../constants';
import { ChevronDown, ExternalLink, Check, Headset, Building2 } from 'lucide-react';
import { useStore } from '@/lib/store';

const TrackingBadge = ({ method, trackingNumber }) => {
    const [copied, setCopied] = React.useState(false);
    if (!method || !trackingNumber) return null;
    
    const isCorreoArgentino = String(method).toLowerCase().includes('correo argentino') || String(method).toLowerCase().trim() === 'correo';
    const isAndreani = String(method).toLowerCase().includes('andreani');
    
    if (!isCorreoArgentino && !isAndreani) return null;

    const handleTrack = (e) => {
        e.stopPropagation();
        
        // Clean tracking number (remove "TN:" or "TN" prefix if any)
        const cleanTN = String(trackingNumber).trim().replace(/^(tn:?\s*)/i, '').trim();
        
        // Copy to clipboard
        navigator.clipboard.writeText(cleanTN);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        
        // Open URL
        const url = isCorreoArgentino 
            ? 'https://www.correoargentino.com.ar/formularios/e-commerce'
            : `https://seguimiento.andreani.com/envio/${cleanTN}`;
        
        window.open(url, '_blank');
    };

    return (
        <span 
            onClick={handleTrack}
            title={isCorreoArgentino ? `Copiar TN: ${trackingNumber} e ir a Correo Argentino` : `Ir a seguimiento de Andreani: ${trackingNumber}`}
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '2px 6px',
                background: copied ? 'rgba(16, 185, 129, 0.1)' : 'rgba(37, 99, 235, 0.08)',
                border: `1px solid ${copied ? 'rgba(16, 185, 129, 0.3)' : 'rgba(37, 99, 235, 0.2)'}`,
                color: copied ? '#10b981' : '#2563eb',
                borderRadius: '4px',
                fontSize: '0.7rem',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.2s',
                userSelect: 'none'
            }}
            className="tracking-badge-hover"
        >
            {copied ? (
                <>
                    <Check size={10} strokeWidth={3} />
                    <span>¡TN Copiado!</span>
                </>
            ) : (
                <>
                    <span>TN: {trackingNumber}</span>
                    <ExternalLink size={10} strokeWidth={2.5} />
                </>
            )}
        </span>
    );
};

export default function CaseLogisticsSection({
    task,
    ticket: ticketProp,
    onUpdateTask,
    users,
    currentUser,
    saveRef  // <-- ref externo para poder llamar saveAll() desde el padre
}) {
    // Whether this task is blocked (waiting for a dependency to complete)
    const isBlocked = task?.status === 'Bloqueado';

    const [localValues, setLocalValues] = React.useState({});
    const localStateRef = React.useRef({});
    const statusExplicitlyChangedRef = React.useRef(false);
    
    // Inicialización inmediata para evitar problemas si se guarda muy rápido
    if (Object.keys(localStateRef.current).length === 0 && task) {
        const initial = {
            status: task.status || 'Pendiente',
            method: task.method || '',
            delivery_person: task.delivery_person || task.deliveryPerson || '',
            coordinated_by: task.coordinated_by || task.coordinatedBy || '',
            tracking_number: task.tracking_number || task.trackingNumber || '',
            date: task.date || '',
            time_slot: task.time_slot || task.timeSlot || 'AM',
            address: task.address || '',
            deliveryInfo: task.deliveryInfo || task.delivery_info || {},
            assigned_to: task.assigned_to || task.assignedTo || ''
        };
        localStateRef.current = initial;
        // setLocalValues(initial); // No se puede llamar set durante render, se hace en useEffect
    }
    const { isSubmitting: isSaving, safeSubmit: safeSaveAll } = useSafeSubmit();
    const [isStatusOpen, setIsStatusOpen] = useState(false);
    const statusDropdownRef = useRef(null);

    // Cerrar dropdown al hacer click fuera
    useEffect(() => {
        function handleClickOutside(event) {
            if (statusDropdownRef.current && !statusDropdownRef.current.contains(event.target)) {
                setIsStatusOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    React.useEffect(() => {
        if (!task) return;

        const initialState = {
            status: task.status || 'Pendiente',
            method: task.method || '',
            delivery_person: task.delivery_person || task.deliveryPerson || '',
            coordinated_by: task.coordinated_by || task.coordinatedBy || currentUser?.name || '',
            tracking_number: task.tracking_number || task.trackingNumber || '',
            date: task.date || '',
            time_slot: task.time_slot || task.timeSlot || 'AM',
            address: task.address || '',
            deliveryInfo: task.deliveryInfo || task.delivery_info || {},
            assigned_to: task.assigned_to || task.assignedTo || ''
        };
        setLocalValues(initialState);
        localStateRef.current = initialState;
        statusExplicitlyChangedRef.current = false;
    }, [task?.id, task?.status, task?.updated_at, currentUser]);

    // Intentar obtener la dirección del ticket padre (si existe)
    // Esto es para mostrar al usuario de dónde se hereda
    const store = useStore();
    const parentTicket = ticketProp || store.tickets.find(t => String(t.id) === String(task?.ticket_id || task?.ticketId || ''));
    const serviceAddress = parentTicket?.logistics?.address || '';
    const isInherited = !localValues.address;
    const resolvedClient = parentTicket?.client || task?.client || '';
    const isSfdcArgentina = String(resolvedClient).trim().toLowerCase() === 'sfdc-argentina';
    const officeDropoffPoint = localValues.deliveryInfo?.officeDropoffPoint || '';

    const isRelational = !!task.id;

    const updateLogistics = (updatesOrField, valueIfSingle) => {
        let incomingUpdates = {};
        if (typeof updatesOrField === 'string') {
            incomingUpdates[updatesOrField] = valueIfSingle;
        } else {
            incomingUpdates = { ...updatesOrField };
        }

        // Combinar instantáneamente con el historial exacto local para evadir race-conditions (clickeos rápidos)
        const absoluteState = { ...localStateRef.current, ...incomingUpdates };
        localStateRef.current = absoluteState; // Persistir para la próxima iteración instantánea

        const finalUpdates = { ...incomingUpdates };
        let currentStatus = incomingUpdates.status !== undefined ? incomingUpdates.status : absoluteState.status;

        // --- AUTOMATIZACIÓN DE ESTADO ---
        // Aplicar solo si no es un estado terminal o protegido ni un cambio manual explícito
        const TERMINAL_STATUSES = ['En Preparación', 'Entregado', 'Finalizado', 'Cancelado', 'Recuperado', 'Caso SFDC Cerrado', 'Servicio Facturado', 'No requiere accion'];
        const isExplicitStatus = incomingUpdates.status !== undefined;
        if (isExplicitStatus) {
            statusExplicitlyChangedRef.current = true;
        }

        if (!isExplicitStatus && !statusExplicitlyChangedRef.current && !TERMINAL_STATUSES.includes(currentStatus)) {
            const hasDriver = !!absoluteState.delivery_person;
            const hasDate = !!absoluteState.date;
            const hasTimeSlot = !!absoluteState.time_slot;

            if (hasDate && hasTimeSlot) {
                currentStatus = 'En Transito';
                finalUpdates.status = 'En Transito';
            } else if (hasDriver && !hasDate) {
                currentStatus = 'Para Coordinar';
                finalUpdates.status = 'Para Coordinar';
            }
        }

        // Si se cambia a Repartidor Propio, limpiar cualquier número de seguimiento previo de correo
        if (incomingUpdates.method !== undefined && /propio|repartidor/i.test(String(incomingUpdates.method || ''))) {
            finalUpdates.tracking_number = '';
            absoluteState.tracking_number = '';
        }

        // Si cambiamos el repartidor, buscamos su UID (assigned_to)
        if (incomingUpdates.delivery_person) {
            const matchedUser = users.find(u => u.name === incomingUpdates.delivery_person);
            const assignedTo = matchedUser ? (matchedUser.id || matchedUser.uid) : null;
            finalUpdates.assigned_to = assignedTo;
            absoluteState.assigned_to = assignedTo; // Sincronizar en el estado absoluto
        }

        // Si el estado es Entregado o Finalizado, autocompletar la fecha de entrega con el día de hoy
        if (incomingUpdates.status === 'Entregado' || incomingUpdates.status === 'Finalizado') {
            if (!absoluteState.deliveryInfo?.deliveredDate) {
                const today = new Date().toISOString().split('T')[0];
                finalUpdates.deliveryInfo = {
                    ...(absoluteState.deliveryInfo || {}),
                    deliveredDate: today
                };
                absoluteState.deliveryInfo = finalUpdates.deliveryInfo; // Sincronizar en el estado absoluto
            }
        }

        // 1. Actualización visual inmediata, sincronizando el status calculado
        absoluteState.status = currentStatus;
        localStateRef.current = absoluteState;
        setLocalValues({ ...absoluteState });
        
        // El autoguardado ha sido removido. 
        // Los datos se guardarán solo al llamar a saveAll() (botón azul).
    };

    // Función de guardado COMPLETO: envía el estado local total a la DB de una vez
    const saveAll = async (extraUpdates = {}) => {
        const state = localStateRef.current;
        console.log("saveAll triggered in CaseLogisticsSection. Current state:", state);
        
        if (!state || Object.keys(state).length === 0) {
            console.warn("saveAll aborted: state is empty");
            return { data: true }; // Nada que guardar es éxito
        }

        return await safeSaveAll(async () => {
            let currentStatus = state.status || task.status || 'Pendiente';
            const isManualStatusChange = statusExplicitlyChangedRef.current;

            // Solo evitar revertir automáticamente 'Entregado' si el usuario NO cambió el estado manualmente
            if (!isManualStatusChange && task.status === 'Entregado' && currentStatus !== 'Entregado' && !['Finalizado', 'Cancelado'].includes(currentStatus)) {
                currentStatus = 'Entregado';
            }

            // Aplicar lógica de negocio automática solo si el usuario no eligió manualmente un estado
            const TERMINAL_STATUSES = ['En Preparación', 'Entregado', 'Finalizado', 'Cancelado', 'Recuperado', 'Caso SFDC Cerrado', 'Servicio Facturado', 'No requiere accion'];
            if (!isManualStatusChange && !TERMINAL_STATUSES.includes(currentStatus)) {
                const hasDriver = !!state.delivery_person;
                const hasDate = !!state.date;
                const hasTimeSlot = !!state.time_slot;

                if (hasDate && hasTimeSlot) {
                    currentStatus = 'En Transito';
                } else if (hasDriver && !hasDate) {
                    currentStatus = 'Para Coordinar';
                }
            }

            const isOwnDriver = /propio|repartidor/i.test(String(state.method || ''));
            const payload = {
                status: currentStatus,
                method: state.method,
                delivery_person: state.delivery_person,
                assigned_to: state.assigned_to,
                date: state.date,
                time_slot: state.time_slot,
                coordinated_by: state.coordinated_by,
                tracking_number: isOwnDriver ? '' : state.tracking_number,
                address: state.address,
                deliveryInfo: state.deliveryInfo,
                ...extraUpdates
            };

            console.log("Sending saveAll payload:", payload);
            const result = await onUpdateTask(payload);
            console.log("saveAll result:", result);
            
            if (result?.error) {
                alert("Error al guardar los cambios: " + (result.error.message || "Error desconocido"));
                throw result.error;
            }
            statusExplicitlyChangedRef.current = false;
            return result;
        }).catch(err => {
            console.error("Save all failed:", err);
            if (!err?.message?.includes('Error al guardar')) {
                alert("Error crítico al guardar los cambios.");
            }
            return { error: err };
        });
    };

    // Exponer saveAll al padre vía ref de forma robusta
    React.useImperativeHandle(saveRef, () => saveAll);

    if (!task) return null;

    const showExecutionFields = true;

    return (
        <div style={{ marginTop: '0.5rem' }}>
            {/* Blocked Case Banner */}
            {isBlocked && (
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    padding: '0.875rem 1rem',
                    background: 'rgba(100,116,139,0.08)',
                    border: '1px solid rgba(100,116,139,0.25)',
                    borderRadius: 'var(--radius-md)',
                    marginBottom: '1.25rem'
                }}>
                    <span style={{ fontSize: '1.25rem' }}>&#x1F512;</span>
                    <div>
                        <p style={{ margin: 0, fontSize: '0.8rem', fontWeight: 700, color: '#475569' }}>Caso Bloqueado</p>
                        <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b', marginTop: '2px' }}>
                            Este caso estar&aacute; disponible para coordinar cuando el caso de Entrega correspondiente sea marcado como <strong>Entregado</strong>.
                        </p>
                    </div>
                </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
                <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--primary-color)', margin: 0, textTransform: 'uppercase', letterSpacing: '0.025em' }}>
                    Logística y Estado
                </h4>
                {isSaving && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--primary-color)', fontSize: '0.7rem', fontWeight: 600 }}>
                        <div className="spinner-mini" style={{ width: '12px', height: '12px', border: '2px solid rgba(37, 99, 235, 0.2)', borderTopColor: 'var(--primary-color)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }}></div>
                        Guardando...
                    </div>
                )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1.25rem' }}>

                <div style={{ height: '1px', background: 'var(--border)', margin: '0.5rem 0' }}></div>

                <div className="form-group">
                    <label className="form-label">Medio Proveedor</label>
                    <select
                        className="form-select"
                        value={localValues.method || ''}
                        onChange={e => updateLogistics('method', e.target.value)}
                    >
                        <option value="">Seleccionar...</option>
                        <option value="Andreani">Andreani</option>
                        <option value="Correo Argentino">Correo Argentino</option>
                        <option value="Repartidor Propio">Repartidor Propio</option>
                    </select>
                </div>

                {showExecutionFields && (localValues.method === 'Andreani' || localValues.method === 'Correo Argentino') && (
                    <div className="form-group">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                            <label className="form-label" style={{ margin: 0 }}>Número de Seguimiento</label>
                            {localValues.tracking_number && (
                                <TrackingBadge method={localValues.method} trackingNumber={localValues.tracking_number} />
                            )}
                        </div>
                        <input
                            className="form-input"
                            placeholder="Ej: AR123456789"
                            value={localValues.tracking_number || ''}
                            onChange={e => updateLogistics('tracking_number', e.target.value)}
                        />
                    </div>
                )}

                {showExecutionFields && localValues.method === 'Repartidor Propio' && (
                    <div className="form-group">
                        <label className="form-label">Nombre del Repartidor</label>
                        <select
                            className="form-select"
                            value={localValues.delivery_person || ''}
                            onChange={e => updateLogistics('delivery_person', e.target.value)}
                        >
                            <option value="">Seleccionar repartidor...</option>
                            {users.filter(u => u.role === 'Conductor' || u.role === 'admin' || u.role === 'Administrador' || u.role === 'Administrativo' || u.role === 'Gerencial').map(u => (
                                <option key={u.id} value={u.name}>
                                    {u.name} {u.role === 'Conductor' ? '(Conductor)' : (u.role === 'admin' || u.role === 'Administrador' || u.role === 'Administrativo') ? '(Admin/Gestión)' : `(${u.role})`}
                                </option>
                            ))}
                        </select>
                    </div>
                )}


                {showExecutionFields && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                        <div className="form-group">
                            <label className="form-label">Fecha de Entrega/Retiro</label>
                            <input
                                id={`delivery-date-${task.id || 'legacy'}`}
                                name="delivery_date"
                                type="date"
                                className="form-input"
                                value={localValues.date || ''}
                                onChange={e => {
                                    const newDate = e.target.value;
                                    const updates = { date: newDate };
                                    if (newDate && currentUser?.name) {
                                        updates.coordinated_by = currentUser.name;
                                    }
                                    updateLogistics(updates);
                                }}
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Turno (AM / PM)</label>
                            <div style={{ display: 'flex', gap: '0.4rem', height: '42px' }}>
                                {['AM', 'PM'].map(slot => {
                                    return (
                                        <button
                                            key={slot}
                                            type="button"
                                            onClick={() => {
                                                const updates = { time_slot: slot };
                                                if (currentUser?.name) {
                                                    updates.coordinated_by = currentUser.name;
                                                }
                                                updateLogistics(updates);
                                            }}
                                            style={{
                                                flex: 1,
                                                borderRadius: '6px',
                                                border: '1px solid var(--border)',
                                                background: (localValues.time_slot || 'AM') === slot ? 'var(--primary-color)' : 'var(--surface)',
                                                color: (localValues.time_slot || 'AM') === slot ? 'white' : 'var(--text-main)',
                                                fontWeight: 600,
                                                cursor: 'pointer'
                                            }}
                                        >
                                            {slot}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                )}

                <div className="form-group">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                        <label className="form-label" style={{ margin: 0 }}>Dirección de Entrega / Retiro</label>
                        {!isInherited && (
                            <button 
                                onClick={() => updateLogistics('address', '')}
                                style={{ fontSize: '0.65rem', color: 'var(--primary-color)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600, textTransform: 'uppercase' }}
                            >
                                ↺ Restablecer a Servicios
                            </button>
                        )}
                    </div>
                    <div style={{ position: 'relative' }}>
                        <input
                            className="form-input"
                            placeholder={serviceAddress || "Ej: Av. Siempreviva 123"}
                            value={localValues.address || ''}
                            onChange={e => updateLogistics('address', e.target.value)}
                            style={{ 
                                paddingRight: isInherited ? '80px' : '10px',
                                border: isInherited ? '1px dashed var(--border)' : '1px solid var(--primary-color)',
                                background: isInherited ? 'rgba(0,0,0,0.02)' : 'white'
                            }}
                        />
                        {isInherited && (
                            <span style={{ 
                                position: 'absolute', 
                                right: '10px', 
                                top: '50%', 
                                transform: 'translateY(-50%)', 
                                fontSize: '0.6rem', 
                                fontWeight: 800, 
                                color: 'var(--text-secondary)',
                                textTransform: 'uppercase',
                                pointerEvents: 'none',
                                opacity: 0.7
                            }}>
                                [Heredada]
                            </span>
                        )}
                    </div>
                    {isInherited && serviceAddress && (
                        <p style={{ margin: '4px 0 0 0', fontSize: '0.7rem', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
                            Usando dirección del Servicio: {serviceAddress}
                        </p>
                    )}
                </div>

                {isSfdcArgentina && (
                    <div className="form-group">
                        <label className="form-label" style={{ marginBottom: '6px' }}>
                            Punto en Oficina (solo vista conductor)
                        </label>
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <button
                                type="button"
                                onClick={() => {
                                    const nextVal = officeDropoffPoint === 'techbar' ? '' : 'techbar';
                                    updateLogistics('deliveryInfo', {
                                        ...(localValues.deliveryInfo || {}),
                                        officeDropoffPoint: nextVal
                                    });
                                }}
                                style={{
                                    flex: 1,
                                    minWidth: '120px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '0.45rem',
                                    padding: '0.55rem 0.75rem',
                                    borderRadius: '8px',
                                    fontSize: '0.8rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    border: `1.5px solid ${officeDropoffPoint === 'techbar' ? '#7c3aed' : 'var(--border)'}`,
                                    background: officeDropoffPoint === 'techbar' ? '#f3e8ff' : 'var(--surface)',
                                    color: officeDropoffPoint === 'techbar' ? '#6d28d9' : 'var(--text-secondary)',
                                    transition: 'all 0.15s ease'
                                }}
                                title="Indica al conductor que debe dejar o retirar directo en Techbar"
                            >
                                <Headset size={15} />
                                <span>Techbar</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    const nextVal = officeDropoffPoint === 'recepcion' ? '' : 'recepcion';
                                    updateLogistics('deliveryInfo', {
                                        ...(localValues.deliveryInfo || {}),
                                        officeDropoffPoint: nextVal
                                    });
                                }}
                                style={{
                                    flex: 1,
                                    minWidth: '120px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '0.45rem',
                                    padding: '0.55rem 0.75rem',
                                    borderRadius: '8px',
                                    fontSize: '0.8rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    border: `1.5px solid ${officeDropoffPoint === 'recepcion' ? '#d97706' : 'var(--border)'}`,
                                    background: officeDropoffPoint === 'recepcion' ? '#fef3c7' : 'var(--surface)',
                                    color: officeDropoffPoint === 'recepcion' ? '#b45309' : 'var(--text-secondary)',
                                    transition: 'all 0.15s ease'
                                }}
                                title="Indica al conductor que debe dejar o retirar en Recepción / Oficina"
                            >
                                <Building2 size={15} />
                                <span>Recepción / Oficina</span>
                            </button>
                        </div>
                    </div>
                )}

                {showExecutionFields && (
                    <div className="form-group">
                        <label className="form-label">Coordinado por</label>
                        <select
                            className="form-select"
                            value={localValues.coordinated_by || ''}
                            onChange={e => updateLogistics('coordinated_by', e.target.value)}
                        >
                            <option value="">Seleccionar responsable...</option>
                            {currentUser?.name && (
                                <option value={currentUser.name}>
                                    {currentUser.name} (Tú)
                                </option>
                            )}
                            {users
                                .filter(u => u.name !== currentUser?.name)
                                .map(u => (
                                    <option key={u.id} value={u.name}>
                                        {u.name} {u.role ? `(${u.role})` : ''}
                                    </option>
                                ))
                            }
                        </select>
                    </div>
                )}

                <div className="form-group">
                    <label className="form-label">Notas Adicionales (se muestran en el Remito impreso)</label>
                    <textarea
                        className="form-input"
                        value={localValues.deliveryInfo?.notes || ''}
                        onChange={e => updateLogistics('deliveryInfo', { ...(localValues.deliveryInfo || {}), notes: e.target.value })}
                        placeholder="Escriba aquí notas o aclaraciones que se imprimirán en el remito..."
                        style={{
                            minHeight: '80px',
                            resize: 'vertical',
                            width: '100%',
                            padding: '0.625rem 0.875rem',
                            border: '1px solid var(--border)',
                            borderRadius: 'var(--radius-md)',
                            fontFamily: 'inherit',
                            fontSize: '0.875rem',
                            background: 'var(--background)',
                            color: 'var(--text-main)'
                        }}
                    />
                </div>

                {showExecutionFields && (
                    <div className="form-group" style={{ marginBottom: '0.5rem', position: 'relative' }} ref={statusDropdownRef}>
                        <label className="form-label" style={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
                            Estado de la Logística / Envío
                        </label>
                        <div 
                            onClick={() => setIsStatusOpen(!isStatusOpen)}
                            style={{ 
                                cursor: 'pointer', 
                                padding: '0.625rem 0.875rem', 
                                border: '1px solid var(--border)', 
                                borderRadius: 'var(--radius-md)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                background: 'var(--background)',
                                transition: 'all 0.2s',
                                boxShadow: isStatusOpen ? '0 0 0 2px rgba(37, 99, 235, 0.1)' : 'none',
                                borderColor: isStatusOpen ? 'var(--primary-color)' : 'var(--border)'
                            }}
                        >
                            <Badge
                                variant={getStatusVariant(localValues.status || 'Pendiente')}
                                style={{
                                    padding: '0.4rem 0.7rem',
                                    fontSize: '0.8rem',
                                    borderRadius: '6px',
                                    fontWeight: 700
                                }}
                            >
                                {(localValues.status || 'Pendiente') === 'No requiere accion' ? 'Sin intervención' : (localValues.status || 'Pendiente')}
                            </Badge>
                            <ChevronDown 
                                size={16} 
                                style={{ 
                                    opacity: 0.5, 
                                    transform: isStatusOpen ? 'rotate(180deg)' : 'rotate(0)',
                                    transition: 'transform 0.3s ease'
                                }} 
                            />
                        </div>

                        {isStatusOpen && (
                            <div style={{
                                position: 'absolute',
                                bottom: '100%',
                                left: 0,
                                right: 0,
                                zIndex: 100,
                                marginBottom: '0.5rem',
                                background: 'var(--surface)',
                                border: '1px solid var(--border)',
                                borderRadius: '12px',
                                boxShadow: '0 -10px 25px -5px rgba(0, 0, 0, 0.1), 0 -8px 10px -6px rgba(0, 0, 0, 0.1)',
                                overflow: 'hidden',
                                animation: 'modalSlideUp 0.2s ease-out'
                            }}>
                                {[
                                    'Pendiente',
                                    'En Preparación',
                                    'Para Coordinar',
                                    'En Transito',
                                    'Entregado',
                                    'No requiere accion',
                                    'Cancelado'
                                ].map(s => {
                                    const isSelected = (localValues.status || 'Pendiente') === s;
                                    const variant = getStatusVariant(s);
                                    
                                    return (
                                        <div
                                            key={s}
                                            onClick={() => {
                                                updateLogistics('status', s);
                                                setIsStatusOpen(false);
                                            }}
                                            style={{
                                                padding: '0.75rem 1rem',
                                                cursor: 'pointer',
                                                display: 'flex',
                                                alignItems: 'center',
                                                background: isSelected ? 'rgba(37, 99, 235, 0.05)' : 'transparent',
                                                transition: 'background 0.2s'
                                            }}
                                            onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(37, 99, 235, 0.05)'}
                                            onMouseLeave={(e) => e.currentTarget.style.background = isSelected ? 'rgba(37, 99, 235, 0.05)' : 'transparent'}
                                        >
                                            <Badge
                                                variant={variant}
                                                style={{
                                                    padding: '0.35rem 0.6rem',
                                                    fontSize: '0.75rem',
                                                    borderRadius: '6px',
                                                    fontWeight: isSelected ? 700 : 500,
                                                    opacity: isSelected ? 1 : 0.8
                                                }}
                                            >
                                                {s === 'No requiere accion' ? 'Sin intervención' : s}
                                            </Badge>
                                            {isSelected && (
                                                <div style={{ marginLeft: 'auto', width: '6px', height: '6px', background: 'var(--primary-color)', borderRadius: '50%' }}></div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {(localValues.status === 'Entregado' || localValues.status === 'Finalizado') && localValues.delivery_person && (
                    <div style={{ marginTop: '1rem', padding: '1rem', background: 'rgba(34, 197, 94, 0.05)', borderRadius: '8px', border: '1px solid rgba(34, 197, 94, 0.2)' }}>
                        <h5 style={{ fontSize: '0.8rem', fontWeight: 700, color: '#166534', marginBottom: '0.75rem', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <div style={{ width: '6px', height: '6px', background: '#22c55e', borderRadius: '50%' }}></div>
                            Información de Entrega
                        </h5>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1rem' }}>
                            <div className="form-group">
                                <label className="form-label" style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--primary-color)' }}>Recibido por</label>
                                <input
                                    className="form-input"
                                    style={{ padding: '0.6rem 0.875rem', fontSize: '1.1rem', fontWeight: 800, border: '2px solid var(--primary-color)', background: 'rgba(37, 99, 235, 0.02)' }}
                                    value={localValues.deliveryInfo?.receivedBy || ''}
                                    onChange={e => updateLogistics('deliveryInfo', { ...(localValues.deliveryInfo || {}), receivedBy: e.target.value })}
                                    placeholder="Nombre completo"
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label" style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--primary-color)' }}>DNI</label>
                                <input
                                    className="form-input"
                                    style={{ padding: '0.6rem 0.875rem', fontSize: '1.1rem', fontWeight: 800, border: '2px solid var(--primary-color)', background: 'rgba(37, 99, 235, 0.02)' }}
                                    value={localValues.deliveryInfo?.dni || ''}
                                    onChange={e => updateLogistics('deliveryInfo', { ...(localValues.deliveryInfo || {}), dni: e.target.value })}
                                    placeholder="DNI"
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label" style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--primary-color)' }}>Fecha de Entrega</label>
                                <input
                                    type="date"
                                    className="form-input"
                                    style={{ padding: '0.6rem 0.875rem', fontSize: '1.1rem', fontWeight: 800, border: '2px solid var(--primary-color)', background: 'rgba(37, 99, 235, 0.02)' }}
                                    value={localValues.deliveryInfo?.deliveredDate || ''}
                                    onChange={e => updateLogistics('deliveryInfo', { ...(localValues.deliveryInfo || {}), deliveredDate: e.target.value })}
                                />
                            </div>
                        </div>
                        <div className="form-group" style={{ marginTop: '0.75rem' }}>
                            <label className="form-label" style={{ fontSize: '0.75rem', opacity: 0.8 }}>Notas de Entrega</label>
                            <textarea
                                className="form-input"
                                style={{ padding: '0.4rem 0.75rem', minHeight: '60px', resize: 'vertical', fontSize: '0.85rem' }}
                                value={localValues.deliveryInfo?.notes || ''}
                                onChange={e => updateLogistics('deliveryInfo', { ...(localValues.deliveryInfo || {}), notes: e.target.value })}
                                placeholder="Observaciones del repartidor..."
                            />
                        </div>
                    </div>
                )}
            </div>
            
            <style jsx>{`
                .tracking-badge-hover:hover {
                    filter: brightness(0.95);
                    transform: scale(1.02);
                }
            `}</style>
        </div>
    );
}
