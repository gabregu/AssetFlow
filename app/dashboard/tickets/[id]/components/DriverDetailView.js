'use client';

import React, { useState } from 'react';
import { useStore } from '@/lib/store';
import { Card } from '@/app/components/ui/Card';
import { Button } from '@/app/components/ui/Button';
import { Badge } from '@/app/components/ui/Badge';
import { 
    Phone, 
    MessageCircle, 
    MapPin, 
    Navigation, 
    Package, 
    User,
    ChevronLeft,
    Clock,
    Calendar,
    Settings,
    MessageSquare,
    Truck,
    Headset,
    Building2
} from 'lucide-react';
import Link from 'next/link';
import InstructionsCard from './InstructionsCard';
import DriverCaseModal from './DriverCaseModal';
import CoordinationMessageModal from './CoordinationMessageModal';
import { ContactHoldControl } from '../../components/ContactHoldWidget';
import { getStatusVariant } from '../../constants';

export default function DriverDetailView({ 
    ticket, 
    editedData, 
    setEditedData, 
    updateTicket, 
    currentUser,
    unifiedTasks,
    updateLogisticsTask,
    addLogisticsTask,
    updateAsset
}) {
    const { assets } = useStore();
    // Estado LOCAL para el modal del conductor — no toca el CaseConfigModal de admin
    const [selectedTaskIndex, setSelectedTaskIndex] = useState(null);
    const [isCoordModalOpen, setIsCoordModalOpen] = useState(false);
    const selectedTask = selectedTaskIndex !== null ? (unifiedTasks || [])[selectedTaskIndex] : null;

    // Extraer datos del contacto de forma segura (asegurando primitivos para evitar fallos de React)
    const contactName = typeof ticket?.requester === 'string' ? ticket.requester : 'Destinatario';
    const contactPhone = typeof ticket?.logistics?.phone === 'string' || typeof ticket?.logistics?.phone === 'number'
        ? String(ticket.logistics.phone)
        : (typeof ticket?.deliveryDetails?.contactPhone === 'string' || typeof ticket?.deliveryDetails?.contactPhone === 'number'
            ? String(ticket.deliveryDetails.contactPhone) : '');
    const address = typeof ticket?.logistics?.address === 'string' ? ticket.logistics.address : 'Dirección no especificada';
    const floorDept = typeof ticket?.logistics?.floorDept === 'string' || typeof ticket?.logistics?.floorDept === 'number' ? String(ticket.logistics.floorDept) : '';
    const status = typeof ticket?.logistics?.status === 'string' ? ticket.logistics.status : 'Pendiente';

    const formatWaPhone = (phone) => {
        let clean = String(phone || '').replace(/\D/g, '');
        if (!clean) return '';
        if (clean.startsWith('54') && !clean.startsWith('549') && clean.length === 12) {
            clean = '549' + clean.slice(2);
        } else if (clean.length === 10 && (clean.startsWith('11') || clean.startsWith('15') || clean.startsWith('2') || clean.startsWith('3'))) {
            clean = '549' + clean;
        }
        return clean;
    };

    const handleWhatsApp = () => {
        const cleanPhone = formatWaPhone(contactPhone);
        if (!cleanPhone) return;
        window.open(`https://wa.me/${cleanPhone}`, '_blank');
    };

    const handleOnMyWayWhatsApp = () => {
        const cleanPhone = formatWaPhone(contactPhone);
        if (!cleanPhone) return;

        const driverName = String(currentUser?.name || '').trim();
        const firstName = contactName && contactName.toLowerCase() !== 'destinatario'
            ? contactName.trim().split(/\s+/)[0]
            : '';

        let hasDelivery = false;
        let hasCollection = false;
        (unifiedTasks || []).forEach(t => {
            if (!t || t.status === 'Cancelado' || t.status === 'No requiere accion') return;
            const ct = String(t.caseType || t.case_type || '').toLowerCase();
            const subj = String(t.subject || '').toLowerCase();
            if (ct === 'recoleccion' || /collection|recupero|recovery|recolecci|retiro|baja|offboarding/.test(subj)) {
                hasCollection = true;
            } else {
                hasDelivery = true;
            }
        });
        if (!hasDelivery && !hasCollection) {
            const subj = String(ticket?.subject || '').toLowerCase();
            if (/collection|recupero|recovery|recolecci|retiro|baja|offboarding/.test(subj)) hasCollection = true;
            else hasDelivery = true;
        }
        const actionPhrase = hasDelivery && hasCollection
            ? 'te estoy llevando y voy a recolectar'
            : hasCollection
                ? 'voy a recolectar'
                : 'te estoy llevando';

        const firstTaskCase = (unifiedTasks || []).find(t => {
            const n = String(t?.caseNumber || t?.case_number || '').trim();
            return n && n !== 'Caso Principal';
        });
        const rawCaseNum = String(
            ticket?.salesforceCase ||
            firstTaskCase?.caseNumber ||
            firstTaskCase?.case_number ||
            ticket?.id ||
            ''
        ).trim().replace(/^#/, '');
        const cleanDesc = String(ticket?.subject || '').trim();
        const caseParts = [];
        if (rawCaseNum) caseParts.push(`#${rawCaseNum}`);
        if (cleanDesc) caseParts.push(`(${cleanDesc})`);
        const caseInfo = caseParts.length > 0 ? caseParts.join(' ') : 'tu solicitud';

        const greeting = firstName ? `Hola ${firstName}! 👋` : 'Hola! 👋';
        const intro = driverName ? `Soy ${driverName}, el conductor.` : 'Soy el conductor.';
        const msg = `${greeting} ${intro} Te aviso que ${actionPhrase} lo relacionado al caso: ${caseInfo}. Sos la próxima parada en mi ruta, ¡voy en camino!\n\nSaludos!`;

        window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`, '_blank');
    };

    const handleCall = () => {
        if (!contactPhone) return;
        window.location.href = `tel:${String(contactPhone)}`;
    };

    const handleNavigate = () => {
        window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`, '_blank');
    };

    return (
        <div style={{ padding: '0.5rem', display: 'flex', flexDirection: 'column', gap: '1rem', paddingBottom: '3rem' }}>
            
            {/* Modal liviano del conductor */}
            <DriverCaseModal
                isOpen={selectedTaskIndex !== null}
                onClose={() => setSelectedTaskIndex(null)}
                task={selectedTask}
                ticket={ticket}
                updateLogisticsTask={updateLogisticsTask}
                addLogisticsTask={addLogisticsTask}
                updateTicket={updateTicket}
                currentUser={currentUser}
                updateAsset={updateAsset}
                assets={assets}
            />

            {/* Header / Botón Volver */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <Link href="/dashboard/my-tickets">
                    <Button variant="ghost" size="sm" icon={ChevronLeft} style={{ padding: '0.4rem' }}></Button>
                </Link>
                <div style={{ flex: 1 }}>
                    <h2 style={{ fontSize: '1.1rem', fontWeight: 800, letterSpacing: '-0.01em' }}>Detalle de Servicio</h2>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Ticket #{ticket?.id ? ticket.id.toString().substring(0, 8) : ''}</p>
                </div>
                <Badge variant={getStatusVariant(status)} style={{ padding: '0.5rem 1rem', fontSize: '0.9rem' }}>
                    {status}
                </Badge>
            </div>

            {/* CONTACT CARD */}
            <Card style={{ padding: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                    <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#3b82f6' }}>
                        <User size={24} />
                    </div>
                    <div>
                        <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>{contactName}</h3>
                        <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Cliente / Recibe</p>
                    </div>
                </div>

                <div style={{ marginBottom: '0.75rem' }}>
                    <ContactHoldControl
                        ticket={ticket}
                        updateTicket={updateTicket}
                        currentUser={currentUser}
                        compact
                    />
                </div>

                <div style={{ display: 'flex', gap: '0.75rem' }}>
                    <Button 
                        variant="secondary" 
                        icon={Phone} 
                        onClick={handleCall} 
                        style={{ flex: 1, padding: '1rem', height: 'auto', flexDirection: 'column', gap: '0.5rem' }}
                        disabled={!contactPhone}
                    >
                        Llamar
                    </Button>
                    <Button 
                        variant="success" 
                        icon={MessageCircle} 
                        onClick={handleWhatsApp} 
                        style={{ flex: 1, padding: '1rem', height: 'auto', flexDirection: 'column', gap: '0.5rem' }}
                        disabled={!contactPhone}
                    >
                        WhatsApp
                    </Button>
                </div>
                <Button
                    variant="success"
                    icon={Truck}
                    onClick={handleOnMyWayWhatsApp}
                    disabled={!contactPhone}
                    style={{
                        width: '100%',
                        marginTop: '0.75rem',
                        padding: '0.85rem 1rem',
                        borderRadius: '10px',
                        background: '#16a34a',
                        borderColor: '#16a34a',
                        color: '#ffffff',
                        fontWeight: 700
                    }}
                >
                    Voy en camino (WhatsApp)
                </Button>
                <Button
                    variant="primary"
                    icon={MessageSquare}
                    onClick={() => setIsCoordModalOpen(true)}
                    style={{
                        width: '100%',
                        marginTop: '0.75rem',
                        padding: '0.85rem 1rem',
                        borderRadius: '10px',
                        background: '#0284c7',
                        borderColor: '#0284c7',
                        fontWeight: 700
                    }}
                >
                    Mensaje de Coordinación
                </Button>
            </Card>

            <CoordinationMessageModal
                isOpen={isCoordModalOpen}
                onClose={() => setIsCoordModalOpen(false)}
                ticket={ticket}
                editedData={editedData || ticket}
                unifiedTasks={unifiedTasks}
                currentUser={currentUser}
                updateTicket={updateTicket}
            />

            {/* LOCATION CARD */}
            <Card style={{ padding: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                    <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: '#fef2f2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444' }}>
                        <MapPin size={24} />
                    </div>
                    <div style={{ flex: 1 }}>
                        <h4 style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase' }}>Dirección de Entrega</h4>
                        <p style={{ fontSize: '0.95rem', fontWeight: 500, lineHeight: '1.3', margin: 0 }}>{address}</p>
                        {floorDept && (
                            <p style={{ fontSize: '0.85rem', fontWeight: 700, color: '#1e293b', backgroundColor: '#e2e8f0', padding: '2px 8px', borderRadius: '4px', width: 'fit-content', margin: '4px 0 0 0' }}>
                                Piso y Depto: {floorDept}
                            </p>
                        )}
                    </div>
                    {String(ticket?.client || '').trim().toLowerCase() === 'sfdc-argentina' && (() => {
                        const taskWithPoint = (unifiedTasks || []).find(t => (t?.deliveryInfo || t?.delivery_info)?.officeDropoffPoint);
                        const point = (taskWithPoint?.deliveryInfo || taskWithPoint?.delivery_info)?.officeDropoffPoint
                            || ticket?.logistics?.deliveryInfo?.officeDropoffPoint
                            || '';
                        if (point === 'techbar') {
                            return (
                                <span
                                    title="Techbar (Mesa de Ayuda)"
                                    aria-label="Techbar"
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        width: '40px',
                                        height: '40px',
                                        borderRadius: '12px',
                                        backgroundColor: '#f3e8ff',
                                        color: '#7c3aed',
                                        border: '1.5px solid #c4b5fd',
                                        flexShrink: 0
                                    }}
                                >
                                    <Headset size={21} />
                                </span>
                            );
                        }
                        if (point === 'recepcion') {
                            return (
                                <span
                                    title="Recepción / Oficina"
                                    aria-label="Recepción / Oficina"
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        width: '40px',
                                        height: '40px',
                                        borderRadius: '12px',
                                        backgroundColor: '#fef3c7',
                                        color: '#b45309',
                                        border: '1.5px solid #fcd34d',
                                        flexShrink: 0
                                    }}
                                >
                                    <Building2 size={21} />
                                </span>
                            );
                        }
                        return null;
                    })()}
                </div>
                <Button 
                    variant="primary" 
                    icon={Navigation} 
                    onClick={handleNavigate} 
                    style={{ width: '100%', padding: '1rem', fontSize: '1rem', borderRadius: '12px' }}
                >
                    COMO LLEGAR (GPS)
                </Button>
            </Card>

            {/* TASKS / ITEMS CARD */}
            <Card title="Ítems del Caso" action={<p style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Toca un ítem para ver detalle</p>}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {(() => {
                        const visibleTasks = (unifiedTasks || []).filter(t => {
                            if (!t) return false;
                            const s = (typeof t.status === 'string' ? t.status : '').toLowerCase().trim();
                            // Filtramos robusto contra variantes de "No requiere accion" o "Sin intervencion"
                            return s !== 'no requiere accion' && s !== 'sin intervención' && s !== 'sin intervencion' && !s.includes('no requiere');
                        });

                        if (visibleTasks.length === 0) {
                            return <p style={{ textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem', padding: '1rem' }}>No hay ítems para coordinar.</p>;
                        }

                        return visibleTasks.map((task, visibleIdx) => {
                            const originalIdx = (unifiedTasks || []).findIndex(t => t === task || (t && t.id && task && t.id === task.id));
                            
                            return (
                                <div 
                                    key={task.id || `task-${visibleIdx}`} 
                                    onClick={() => setSelectedTaskIndex(originalIdx)}
                                    style={{ 
                                        padding: '1rem', 
                                        border: '1px solid var(--border)', 
                                        borderRadius: '12px', 
                                        backgroundColor: 'white',
                                        cursor: 'pointer',
                                        transition: 'transform 0.1s active',
                                        boxShadow: 'var(--shadow-sm)'
                                    }}
                                >
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                            <Package size={16} style={{ color: 'var(--primary-color)' }} />
                                            <span style={{ fontWeight: 800, fontSize: '0.9rem' }}>{typeof task.caseNumber === 'string' || typeof task.caseNumber === 'number' ? task.caseNumber : `Sub-caso`}</span>
                                        </div>
                                        <Badge variant={getStatusVariant(typeof task.status === 'string' ? task.status : 'Pendiente')}>{typeof task.status === 'string' ? task.status : 'Pendiente'}</Badge>
                                    </div>
                                    
                                    <h4 style={{ fontSize: '0.9rem', fontWeight: 600, marginBottom: '0.75rem', color: 'var(--text-main)' }}>{typeof task.subject === 'string' ? task.subject : 'Caso Asociado'}</h4>
                                    
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginTop: '0.5rem' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                            <Calendar size={14} /> {typeof task.date === 'string' ? task.date : 'Sin fecha'}
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                            <Clock size={14} /> {typeof task.time_slot === 'string' ? task.time_slot : 'Por coordinar'}
                                        </div>
                                    </div>

                                    <Button 
                                        variant="ghost" 
                                        size="sm" 
                                        icon={Settings} 
                                        style={{ width: '100%', marginTop: '1rem', fontSize: '0.75rem', borderTop: '1px solid #f1f5f9', borderRadius: 0, height: '32px' }}
                                    >
                                        VER DETALLE / CONFIRMAR ENTREGA
                                    </Button>
                                </div>
                            );
                        });
                    })()}
                </div>
            </Card>

            {/* CHAT / INSTRUCTIONS */}
            <InstructionsCard 
                ticket={ticket}
                editedData={editedData}
                setEditedData={setEditedData}
                updateTicket={updateTicket}
                currentUser={currentUser}
            />

            <div style={{ padding: '1rem', textAlign: 'center' }}>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Operado por {currentUser?.name}</p>
            </div>
            
        </div>
    );
}
