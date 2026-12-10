'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Modal } from '@/app/components/ui/Modal';
import { Button } from '@/app/components/ui/Button';
import { Copy, Check, MessageSquare, RotateCcw } from 'lucide-react';

const SlackIcon = ({ size = 14 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
        <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313zM8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312zM18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312zM15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.523-2.522v-2.522h2.523zM15.165 17.688a2.527 2.527 0 0 1-2.523-2.523 2.526 2.526 0 0 1 2.523-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z"/>
    </svg>
);

const WhatsAppIcon = ({ size = 14 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.72.937 3.659 1.432 5.626 1.433h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
);

const SENDER_STORAGE_KEY = 'assetflow_coordination_sender_name';

export default function CoordinationMessageModal({
    isOpen,
    onClose,
    ticket,
    editedData,
    unifiedTasks = [],
    currentUser,
    updateTicket
}) {
    const defaultSender = useMemo(() => {
        if (typeof window !== 'undefined') {
            const saved = window.localStorage.getItem(SENDER_STORAGE_KEY);
            if (saved !== null) return saved;
        }
        const firstName = String(currentUser?.name || '').trim().split(/\s+/)[0] || '';
        return firstName;
    }, [currentUser?.name]);

    const [senderName, setSenderName] = useState(defaultSender);
    const [templateType, setTemplateType] = useState('initial'); // 'initial' | 'confirm' | 'reminder'
    const [lang, setLang] = useState('es'); // 'es' | 'en'
    const [messageText, setMessageText] = useState('');
    const [logToHistory, setLogToHistory] = useState(true);
    const [feedback, setFeedback] = useState('');

    // Sincronizar senderName inicial si se carga después
    useEffect(() => {
        if (isOpen && !senderName && defaultSender) {
            setSenderName(defaultSender);
        }
    }, [isOpen, defaultSender]);

    // Extraer datos reales del ticket/casos
    const caseContext = useMemo(() => {
        const isSFDC = /SFDC/i.test(ticket?.client || '');
        const fullName = String(editedData?.requester || ticket?.requester || '').trim();
        const firstName = fullName.split(/\s+/)[0] || fullName || '';

        const stripSfdc = (v) => String(v || '').trim().replace(/^SFDC-/i, '').trim();
        const rawSubject = ticket?.subject || '';
        const subjectSfdcMatch = rawSubject.match(/\[(SFDC-[^\]]+)\]/i) || rawSubject.match(/SFDC-([A-Z0-9]+)/i);
        const associatedList = editedData?.associatedCases?.length ? editedData.associatedCases : (ticket?.associatedCases || []);
        const firstAssociated = associatedList.find(c => {
            const n = String(c?.caseNumber || c?.case_number || '').trim();
            return n && n !== 'Caso Principal';
        });
        const firstTaskCase = (unifiedTasks || []).find(t => {
            const n = String(t?.caseNumber || t?.case_number || '').trim();
            return n && n !== 'Caso Principal';
        });

        let caseLabel = '';
        if (isSFDC) {
            const num =
                stripSfdc(editedData?.salesforceCase || ticket?.salesforceCase) ||
                (subjectSfdcMatch ? stripSfdc(subjectSfdcMatch[1] || subjectSfdcMatch[0]) : '') ||
                stripSfdc(firstAssociated?.caseNumber || firstAssociated?.case_number) ||
                stripSfdc(firstTaskCase?.caseNumber || firstTaskCase?.case_number);
            caseLabel = num ? `SFDC-${num}` : (ticket?.id || '');
        } else {
            caseLabel = String(firstAssociated?.caseNumber || firstTaskCase?.caseNumber || ticket?.id || '').trim();
        }

        // Detectar operación: retiro, entrega o entrega y retiro
        let hasDelivery = false;
        let hasCollection = false;
        (unifiedTasks || []).forEach(t => {
            if (!t || t.status === 'Cancelado' || t.status === 'No requiere accion') return;
            const ct = String(t.caseType || t.case_type || '').toLowerCase();
            const subj = String(t.subject || '').toLowerCase();
            if (ct === 'recoleccion' || /collection|recupero|recovery|recolecci|retiro|baja|offboarding/.test(subj)) {
                hasCollection = true;
            } else if (ct === 'entrega' || /provisioning|onboarding|delivery|entrega|new hire|breakfix|replacement/.test(subj)) {
                hasDelivery = true;
            }
        });

        if (!hasDelivery && !hasCollection) {
            const fallbackText = `${rawSubject} ${editedData?.logistics?.type || ticket?.logistics?.type || ticket?.type || ''}`.toLowerCase();
            if (/swap|intercambio|bundle/.test(fallbackText)) {
                hasDelivery = true;
                hasCollection = true;
            } else if (/collection|recupero|recovery|recolecci|retiro|baja|offboarding/.test(fallbackText)) {
                hasCollection = true;
            } else {
                hasDelivery = true;
            }
        }

        let opEs = 'la entrega de tu equipo';
        let opEn = 'the delivery of your equipment';
        if (hasDelivery && hasCollection) {
            opEs = 'la entrega y el retiro de equipos';
            opEn = 'the delivery and collection of your equipment';
        } else if (hasCollection) {
            opEs = 'el retiro de tu equipo';
            opEn = 'the collection of your equipment';
        }

        // Buscar fecha/turno agendado (para plantilla de confirmación)
        const scheduledTask = (unifiedTasks || []).find(t => t?.date && t.date !== 'Pendiente' && t.date !== 'Sin fecha');
        const scheduledDate = scheduledTask?.date || editedData?.logistics?.date || ticket?.logistics?.date || '';
        const scheduledSlot = scheduledTask?.timeSlot || scheduledTask?.time_slot || editedData?.logistics?.timeSlot || ticket?.logistics?.timeSlot || '';

        const phone = String(editedData?.logistics?.phone || ticket?.logistics?.phone || '').trim();
        const email = String(editedData?.logistics?.email || ticket?.logistics?.email || '').trim();
        const address = String(editedData?.logistics?.address || ticket?.logistics?.address || '').trim();
        const floorDept = String(editedData?.logistics?.floorDept || ticket?.logistics?.floorDept || '').trim();
        const fullAddress = (floorDept && floorDept !== '-' && !address.toLowerCase().includes(floorDept.toLowerCase()))
            ? `${address}${address ? ', ' : ''}${floorDept}`
            : address;

        return {
            fullName,
            firstName,
            caseLabel,
            opEs,
            opEn,
            phone,
            email,
            fullAddress,
            scheduledDate,
            scheduledSlot
        };
    }, [ticket, editedData, unifiedTasks]);

    const buildTemplateText = (tpl, language, sender) => {
        const cleanSender = String(sender || '').trim();
        const greetingEs = caseContext.firstName ? `Hola ${caseContext.firstName}! 👋` : 'Hola! 👋';
        const greetingEn = caseContext.firstName ? `Hi ${caseContext.firstName}! 👋` : 'Hi! 👋';
        const caseRefEs = caseContext.caseLabel ? `el caso ${caseContext.caseLabel}` : 'un caso';
        const caseRefEn = caseContext.caseLabel ? `case ${caseContext.caseLabel}` : 'a case';

        const introEs = cleanSender
            ? `${greetingEs} Soy ${cleanSender}, te escribo de soporte IT / logística.`
            : `${greetingEs} Te escribimos de soporte IT / logística.`;
        const introEn = cleanSender
            ? `${greetingEn} This is ${cleanSender} from IT Support / Logistics.`
            : `${greetingEn} We're reaching out from IT Support / Logistics.`;

        if (language === 'en') {
            if (tpl === 'confirm') {
                const datePart = caseContext.scheduledDate
                    ? `${caseContext.scheduledDate}${caseContext.scheduledSlot ? ` (${caseContext.scheduledSlot})` : ''}`
                    : '[Date & Time Slot]';
                return [
                    `${introEn} We confirm your visit for ${caseRefEn} (${caseContext.opEn}):`,
                    '',
                    `- Date & Time Slot: ${datePart}`,
                    `- Address: ${caseContext.fullAddress || '[Address]'}`,
                    caseContext.phone ? `- Contact Phone: ${caseContext.phone}` : '- Contact Phone: [Phone]',
                    '',
                    'Please let us know if you need to make any changes. Thank you!'
                ].join('\n');
            }
            if (tpl === 'reminder') {
                return [
                    `${introEn} Just following up on ${caseRefEn} to coordinate ${caseContext.opEn}.`,
                    '',
                    'Could you please confirm your full address, contact phone, and available day/time slot (AM / PM) so we can schedule the visit?',
                    '',
                    'Thank you!'
                ].join('\n');
            }
            return [
                `${introEn} We received ${caseRefEn} to coordinate ${caseContext.opEn}.`,
                '',
                'To schedule the visit, could you please confirm these 3 details?',
                '',
                '- Full address (street, number, floor/apt, city & ZIP)',
                caseContext.phone ? `- Contact phone — currently on file: ${caseContext.phone}` : '- Contact phone',
                '- Available day and time slot (AM / PM) for the visit.',
                '',
                'Thank you!'
            ].join('\n');
        }

        // Español
        if (tpl === 'confirm') {
            let formattedDate = caseContext.scheduledDate;
            if (/^\d{4}-\d{2}-\d{2}$/.test(formattedDate)) {
                const [y, m, d] = formattedDate.split('-');
                formattedDate = `${d}/${m}/${y}`;
            }
            const datePart = formattedDate
                ? `${formattedDate}${caseContext.scheduledSlot ? ` (turno ${caseContext.scheduledSlot})` : ''}`
                : '[Día y turno AM/PM]';
            return [
                `${introEs} Te confirmamos la visita agendada por ${caseRefEs} para ${caseContext.opEs}:`,
                '',
                `- Fecha y franja horaria: ${datePart}`,
                `- Dirección: ${caseContext.fullAddress || '[Dirección]'}`,
                caseContext.phone ? `- Celular de contacto: ${caseContext.phone}` : '- Celular de contacto: [Teléfono]',
                '',
                'Cualquier inconveniente avisanos por este medio. ¡Muchas gracias!'
            ].join('\n');
        }

        if (tpl === 'reminder') {
            return [
                `${introEs} Te escribimos nuevamente por ${caseRefEs} para poder coordinar ${caseContext.opEs}.`,
                '',
                'Cuando puedas, ¿nos confirmás por favor dirección completa, celular de contacto y día/franja horaria (AM / PM) disponible?',
                '',
                '¡Muchas gracias!'
            ].join('\n');
        }

        // Plantilla principal (Coordinación inicial)
        return [
            `${introEs} Nos ingresó ${caseRefEs} para coordinar ${caseContext.opEs}.`,
            '',
            'Para agendar la visita, ¿podrías confirmarnos por favor estos 3 datos?',
            '',
            '- Dirección completa (calle, altura, piso/depto, localidad y CP)',
            caseContext.phone ? `- Celular de contacto — actualmente figura: ${caseContext.phone}` : '- Celular de contacto',
            '- Día y franja horaria (mañana AM / tarde PM) disponible para la visita.',
            '',
            '¡Muchas gracias!'
        ].join('\n');
    };

    // Regenerar mensaje cuando se abre el modal o cambia plantilla/idioma/remitente
    useEffect(() => {
        if (!isOpen) return;
        setMessageText(buildTemplateText(templateType, lang, senderName));
    }, [isOpen, templateType, lang, senderName, caseContext]);

    const handleSenderChange = (val) => {
        setSenderName(val);
        if (typeof window !== 'undefined') {
            try {
                window.localStorage.setItem(SENDER_STORAGE_KEY, val);
            } catch (_) {}
        }
    };

    const copyToClipboard = async (text) => {
        if (navigator?.clipboard?.writeText) {
            try {
                await navigator.clipboard.writeText(text);
                return true;
            } catch (_) {}
        }
        try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.left = '-9999px';
            document.body.appendChild(ta);
            ta.focus();
            ta.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            return ok;
        } catch (_) {
            return false;
        }
    };

    const recordContactInHistory = async (channelLabel) => {
        if (!logToHistory || !updateTicket || !ticket?.id) return;
        try {
            const currentNotes = Array.isArray(ticket.internalNotes) ? ticket.internalNotes : [];
            const tplLabel = templateType === 'confirm'
                ? 'Confirmación de visita'
                : templateType === 'reminder'
                    ? 'Seguimiento / Recordatorio'
                    : 'Coordinación inicial';
            const newNote = {
                content: `Contacto (${channelLabel}): Se envió mensaje de "${tplLabel}" a ${caseContext.fullName || 'empleado'}${senderName ? ` (por ${senderName})` : ''}.`,
                user: currentUser?.name || senderName || 'Operador',
                date: new Date().toISOString()
            };
            await updateTicket(ticket.id, {
                internalNotes: [...currentNotes, newNote]
            });
        } catch (err) {
            console.warn('No se pudo registrar el contacto en el historial:', err);
        }
    };

    const handleCopyOnly = async () => {
        const ok = await copyToClipboard(messageText);
        if (ok) {
            setFeedback('✓ Mensaje copiado al portapapeles');
            setTimeout(() => setFeedback(''), 3000);
            await recordContactInHistory('Copiado');
        } else {
            alert('No se pudo copiar automáticamente. Seleccioná el texto y copiá con Ctrl + C.');
        }
    };

    const handleSendSlack = async () => {
        if (!caseContext.email) {
            alert('No hay un correo electrónico registrado para abrir el chat en Slack.');
            return;
        }
        await copyToClipboard(messageText);
        setFeedback('✓ Mensaje copiado — pegalo con Ctrl + V en tu app de Slack');
        setTimeout(() => setFeedback(''), 4500);
        window.open(`https://slack.com/app_redirect?channel=${encodeURIComponent(caseContext.email)}`, '_blank');
        recordContactInHistory('Slack');
    };

    const handleSendWhatsApp = () => {
        let cleanPhone = caseContext.phone.replace(/\D/g, '');
        if (!cleanPhone) {
            alert('No hay un número de teléfono registrado para abrir WhatsApp.');
            return;
        }
        if (cleanPhone.startsWith('54') && !cleanPhone.startsWith('549') && cleanPhone.length === 12) {
            cleanPhone = '549' + cleanPhone.slice(2);
        } else if (cleanPhone.length === 10 && (cleanPhone.startsWith('11') || cleanPhone.startsWith('15') || cleanPhone.startsWith('2') || cleanPhone.startsWith('3'))) {
            cleanPhone = '549' + cleanPhone;
        }
        setFeedback('✓ Abriendo WhatsApp con el mensaje listo...');
        setTimeout(() => setFeedback(''), 3000);
        window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(messageText)}`, '_blank');
        recordContactInHistory('WhatsApp');
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={`Mensaje de Coordinación — ${caseContext.fullName || 'Empleado'}`}
        >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* Fila superior: Quién escribe + Idioma */}
                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                    <div style={{ flex: '1 1 180px' }}>
                        <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                            Quién escribe (se recuerda en tu navegador)
                        </label>
                        <input
                            type="text"
                            className="form-input"
                            placeholder="Ej: Guille"
                            value={senderName}
                            onChange={e => handleSenderChange(e.target.value)}
                            style={{ height: '36px', fontSize: '0.88rem', width: '100%' }}
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                            Idioma
                        </label>
                        <div style={{ display: 'flex', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden', height: '36px' }}>
                            {['es', 'en'].map(l => (
                                <button
                                    key={l}
                                    type="button"
                                    onClick={() => setLang(l)}
                                    style={{
                                        padding: '0 0.75rem',
                                        border: 'none',
                                        cursor: 'pointer',
                                        fontSize: '0.78rem',
                                        fontWeight: 700,
                                        background: lang === l ? 'var(--primary-color)' : 'var(--background)',
                                        color: lang === l ? '#fff' : 'var(--text-secondary)'
                                    }}
                                >
                                    {l.toUpperCase()}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Selector de Plantilla */}
                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    {[
                        { key: 'initial', label: 'Coordinación inicial (3 datos)' },
                        { key: 'confirm', label: 'Confirmación de visita' },
                        { key: 'reminder', label: 'Seguimiento / Recordatorio' }
                    ].map(t => {
                        const active = templateType === t.key;
                        return (
                            <button
                                key={t.key}
                                type="button"
                                onClick={() => setTemplateType(t.key)}
                                style={{
                                    padding: '0.35rem 0.75rem',
                                    borderRadius: '999px',
                                    fontSize: '0.76rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    border: `1px solid ${active ? 'var(--primary-color)' : 'var(--border)'}`,
                                    background: active ? 'rgba(37, 99, 235, 0.12)' : 'var(--background)',
                                    color: active ? 'var(--primary-color)' : 'var(--text-secondary)'
                                }}
                            >
                                {t.label}
                            </button>
                        );
                    })}
                    <button
                        type="button"
                        onClick={() => setMessageText(buildTemplateText(templateType, lang, senderName))}
                        title="Restablecer texto automático"
                        style={{
                            marginLeft: 'auto',
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            color: 'var(--text-secondary)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '0.74rem',
                            fontWeight: 600
                        }}
                    >
                        <RotateCcw size={12} /> Restablecer
                    </button>
                </div>

                {/* Cuadro de texto editable */}
                <div>
                    <textarea
                        className="form-input"
                        value={messageText}
                        onChange={e => setMessageText(e.target.value)}
                        rows={10}
                        style={{
                            width: '100%',
                            padding: '0.85rem',
                            fontSize: '0.88rem',
                            lineHeight: 1.5,
                            fontFamily: 'inherit',
                            resize: 'vertical',
                            background: 'var(--background)',
                            color: 'var(--text-main)',
                            border: '1px solid var(--border)',
                            borderRadius: '10px'
                        }}
                    />
                </div>

                {/* Opción registrar en Historial */}
                {updateTicket && (
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: 'var(--text-secondary)', cursor: 'pointer', userSelect: 'none' }}>
                        <input
                            type="checkbox"
                            checked={logToHistory}
                            onChange={e => setLogToHistory(e.target.checked)}
                        />
                        Registrar automáticamente en el Historial del caso al copiar o enviar
                    </label>
                )}

                {feedback && (
                    <div style={{
                        padding: '0.55rem 0.85rem',
                        borderRadius: '8px',
                        background: 'rgba(16, 185, 129, 0.12)',
                        border: '1px solid rgba(16, 185, 129, 0.35)',
                        color: '#047857',
                        fontSize: '0.82rem',
                        fontWeight: 700
                    }}>
                        {feedback}
                    </div>
                )}

                {/* Botones de envío / copiado */}
                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', paddingTop: '0.5rem', borderTop: '1px solid var(--border)' }}>
                    <Button
                        variant="secondary"
                        size="sm"
                        icon={feedback.includes('copiado') ? Check : Copy}
                        onClick={handleCopyOnly}
                        style={{ flex: '1 1 130px', justifyContent: 'center', fontWeight: 700 }}
                    >
                        Copiar texto
                    </Button>

                    <button
                        type="button"
                        onClick={handleSendSlack}
                        disabled={!caseContext.email}
                        title={!caseContext.email ? 'Falta correo electrónico' : 'Copia el mensaje y abre el chat en tu app de Slack'}
                        style={{
                            flex: '1 1 150px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.45rem',
                            padding: '0.55rem 0.9rem',
                            borderRadius: '8px',
                            border: 'none',
                            cursor: caseContext.email ? 'pointer' : 'not-allowed',
                            background: caseContext.email ? '#4A154B' : '#9ca3af',
                            color: '#ffffff',
                            fontSize: '0.82rem',
                            fontWeight: 700,
                            opacity: caseContext.email ? 1 : 0.6
                        }}
                    >
                        <SlackIcon size={14} /> Copiar y abrir Slack
                    </button>

                    <button
                        type="button"
                        onClick={handleSendWhatsApp}
                        disabled={!caseContext.phone}
                        title={!caseContext.phone ? 'Falta número de teléfono' : 'Abre WhatsApp con el mensaje ya escrito'}
                        style={{
                            flex: '1 1 150px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.45rem',
                            padding: '0.55rem 0.9rem',
                            borderRadius: '8px',
                            border: 'none',
                            cursor: caseContext.phone ? 'pointer' : 'not-allowed',
                            background: caseContext.phone ? '#25D366' : '#9ca3af',
                            color: '#ffffff',
                            fontSize: '0.82rem',
                            fontWeight: 700,
                            opacity: caseContext.phone ? 1 : 0.6
                        }}
                    >
                        <WhatsAppIcon size={14} /> Enviar por WhatsApp
                    </button>
                </div>
            </div>
        </Modal>
    );
}
