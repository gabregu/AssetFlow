"use client";

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useForm } from '../../../lib/useForm';
import { useSafeSubmit } from '../../../lib/useSafeSubmit';
import { 
    Truck, CheckCircle, Package, Send, Calendar, Clock, MapPin, Search, ChevronRight, Navigation, CheckCircle2, ChevronDown, ListFilter, LayoutGrid, List, MessageSquare, StickyNote,
    Filter,
    AlertCircle,
    User,
    ClipboardList,
    TrendingUp,
    BarChart3,
    ArrowUpRight,
    QrCode,
    Download,
    Loader2,
    Camera,
    PackagePlus,
    X as XIcon,
    Share2,
    Route,
    Headset,
    Building2
} from 'lucide-react';
import { Card } from '@/app/components/ui/Card';
import { Badge } from '@/app/components/ui/Badge';
import { Button } from '@/app/components/ui/Button';
import { Modal } from '@/app/components/ui/Modal';
import { QRScannerModal } from '@/app/components/ui/QRScannerModal';
import { useRouter } from 'next/navigation';
import { useStore } from '../../../lib/store';
import { generateTicketPDF } from '../../../lib/pdf-generator';
import { uploadDevicePhoto } from '../../../lib/upload';
import { supabase } from '../../../lib/supabase';
import CoordinationMessageModal from '../tickets/[id]/components/CoordinationMessageModal';

// Helper to format WhatsApp links
const getWhatsAppLink = (phone, text = '') => {
    let clean = (phone || '').replace(/\D/g, '');
    if (!clean) return '#';
    // Si es de Argentina y no tiene el 9 (longitud 12, ej: 5411...)
    if (clean.startsWith('54') && !clean.startsWith('549') && clean.length === 12) {
        clean = '549' + clean.slice(2);
    }
    // Si no tiene código de país y tiene 10 dígitos (Arg), le agregamos 549
    else if (clean.length === 10 && (clean.startsWith('11') || clean.startsWith('15') || clean.startsWith('2') || clean.startsWith('3'))) {
        clean = '549' + clean;
    }
    return text ? `https://wa.me/${clean}?text=${encodeURIComponent(text)}` : `https://wa.me/${clean}`;
};

export default function MyDeliveriesPage() {
    const { 
        tickets, 
        assets,
        currentUser, 
        updateTicket, 
        logisticsTasks, 
        updateLogisticsTask,
        addTicket,
        addLogisticsTask,
        getClientName,
        countryFilter,
        refreshData
    } = useStore();

    const router = useRouter();

    // Google Maps for route optimization - check if already loaded (loaded by other pages)
    const [isMapsLoaded, setIsMapsLoaded] = useState(false);
    const [coordDelivery, setCoordDelivery] = useState(null);
    const coordModalProps = useMemo(() => {
        if (!coordDelivery) {
            return { ticket: {}, editedData: {}, unifiedTasks: [] };
        }
        const liveTicket = tickets.find(t => String(t.id) === String(coordDelivery.id)) || coordDelivery;
        const editedData = {
            ...coordDelivery,
            requester: coordDelivery.requester,
            subject: coordDelivery.displaySubject || coordDelivery.subject,
            salesforceCase:
                coordDelivery.caseNumber && coordDelivery.caseNumber !== 'Caso Principal'
                    ? coordDelivery.caseNumber
                    : coordDelivery.salesforceCase,
            logistics: {
                ...(coordDelivery.logistics || {}),
                phone:
                    coordDelivery.displayPhone && coordDelivery.displayPhone !== 'Sin teléfono'
                        ? coordDelivery.displayPhone
                        : (coordDelivery.logistics?.phone || ''),
                address: coordDelivery.displayAddress || coordDelivery.logistics?.address || '',
                floorDept: coordDelivery.displayFloorDept || coordDelivery.logistics?.floorDept || '',
                date: coordDelivery.displayDate || coordDelivery.logistics?.date || '',
                timeSlot: coordDelivery.timeSlot || coordDelivery.logistics?.timeSlot || ''
            }
        };
        const unifiedTasks = coordDelivery.taskId
            ? (logisticsTasks || []).filter(tk => String(tk.id) === String(coordDelivery.taskId))
            : (logisticsTasks || []).filter(tk => String(tk.ticket_id || tk.ticketId) === String(coordDelivery.id));
        return { ticket: liveTicket, editedData, unifiedTasks };
    }, [coordDelivery, tickets, logisticsTasks]);
    useEffect(() => {
        if (typeof window !== 'undefined' && window.google && window.google.maps) {
            setIsMapsLoaded(true);
            return;
        }
        // Try loading the script if not already present
        const existingScript = document.getElementById('google-map-script');
        if (existingScript) {
            existingScript.addEventListener('load', () => setIsMapsLoaded(true));
            return;
        }
        const script = document.createElement('script');
        script.id = 'google-map-script-deliveries';
        script.src = `https://maps.googleapis.com/maps/api/js?key=${process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY}&libraries=places,geometry`;
        script.async = true;
        script.onload = () => setIsMapsLoaded(true);
        document.head.appendChild(script);
    }, []);
    
    // Identidad del usuario para filtrado (Definida a nivel de componente para evitar ReferenceErrors)
    const uName = (currentUser?.name || '').trim().toLowerCase();
    const uId = String(currentUser?.id || currentUser?.uid || currentUser?.uuid || '');

    // Refresco al cargar - sin escuchar window.focus para evitar recargas durante descarga de PDF
    useEffect(() => {
        refreshData();
    }, []);

    const [searchTerm, setSearchTerm] = useState('');
    const [filterStatus, setFilterStatus] = useState('En Transito'); // Solo activos por defecto
    const [selectedDelivery, setSelectedDelivery] = useState(null);
    const [isDeliveryModalOpen, setIsDeliveryModalOpen] = useState(null);
    const [optimizedOrder, setOptimizedOrder] = useState([]);
    const [editingOrderId, setEditingOrderId] = useState(null);
    const [editOrderValue, setEditOrderValue] = useState("");
    const [isScannerOpen, setIsScannerOpen] = useState(false);
    const [showDownloadPrompt, setShowDownloadPrompt] = useState(false);
    const [completedDeliveryForPdf, setCompletedDeliveryForPdf] = useState(null);
    const cameraInputRef = useRef(null);
    const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

    // Route optimization state
    const [isOptimizationModalOpen, setIsOptimizationModalOpen] = useState(false);
    const [optimizationOrigin, setOptimizationOrigin] = useState('oficina');
    const { isSubmitting: isOptimizing, safeSubmit: safeOptimize } = useSafeSubmit();

    // Route export to Google Maps state (>10 paradas)
    const [routeExportModal, setRouteExportModal] = useState({
        isOpen: false,
        deliveries: [],
        title: ''
    });

    const [toast, setToast] = useState({ show: false, message: '', type: 'success' });

    const showToast = (message, type = 'success') => {
        setToast({ show: true, message, type });
        setTimeout(() => setToast({ show: false, message: '', type: 'success' }), 5000);
    };

    // ── RETURN RECEIPT STATE ──────────────────────────────────────────────────
    const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
    const [isSubmittingReturn, setIsSubmittingReturn] = useState(false);
    const [returnForm, setReturnForm] = useState({
        targetTicketId: '',
        deliveredByName: '',
        serial: '',
        deviceType: 'Laptop',
        notes: ''
    });
    const signatureCanvasRef = React.useRef(null);
    const [isDrawing, setIsDrawing] = useState(false);
    const [hasSignature, setHasSignature] = useState(false);
    const lastPos = React.useRef(null);

    // Firma Digital para Modal de Entrega / Recupero Principal
    const deliverySignatureCanvasRef = React.useRef(null);
    const [isDeliveryDrawing, setIsDeliveryDrawing] = useState(false);
    const [hasDeliverySignature, setHasDeliverySignature] = useState(false);
    const deliveryLastPos = React.useRef(null);

    const getDeliverySignatureDataUrl = () => {
        const canvas = deliverySignatureCanvasRef.current;
        if (!canvas || !hasDeliverySignature) return null;
        return canvas.toDataURL('image/png');
    };

    const clearDeliverySignature = () => {
        const canvas = deliverySignatureCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        setHasDeliverySignature(false);
    };

    const handleDeliverySignatureStart = (e) => {
        e.preventDefault();
        const canvas = deliverySignatureCanvasRef.current;
        if (!canvas) return;
        setIsDeliveryDrawing(true);
        deliveryLastPos.current = getCanvasPos(e, canvas);
    };

    const handleDeliverySignatureMove = (e) => {
        e.preventDefault();
        if (!isDeliveryDrawing) return;
        const canvas = deliverySignatureCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const pos = getCanvasPos(e, canvas);
        ctx.beginPath();
        ctx.moveTo(deliveryLastPos.current.x, deliveryLastPos.current.y);
        ctx.lineTo(pos.x, pos.y);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.stroke();
        deliveryLastPos.current = pos;
        setHasDeliverySignature(true);
    };

    const handleDeliverySignatureEnd = (e) => {
        e.preventDefault();
        setIsDeliveryDrawing(false);
        deliveryLastPos.current = null;
    };

    const getSignatureDataUrl = () => {
        const canvas = signatureCanvasRef.current;
        if (!canvas) return null;
        return canvas.toDataURL('image/png');
    };

    const clearSignature = () => {
        const canvas = signatureCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        setHasSignature(false);
    };

    const getCanvasPos = (e, canvas) => {
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        return { x: (clientX - rect.left) * scaleX, y: (clientY - rect.top) * scaleY };
    };

    const handleSignatureStart = (e) => {
        e.preventDefault();
        const canvas = signatureCanvasRef.current;
        if (!canvas) return;
        setIsDrawing(true);
        lastPos.current = getCanvasPos(e, canvas);
    };

    const handleSignatureMove = (e) => {
        e.preventDefault();
        if (!isDrawing) return;
        const canvas = signatureCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const pos = getCanvasPos(e, canvas);
        ctx.beginPath();
        ctx.moveTo(lastPos.current.x, lastPos.current.y);
        ctx.lineTo(pos.x, pos.y);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.stroke();
        lastPos.current = pos;
        setHasSignature(true);
    };

    const handleSignatureEnd = (e) => {
        e.preventDefault();
        setIsDrawing(false);
        lastPos.current = null;
    };

    const handleReturnSubmit = async (e) => {
        try {
            e.preventDefault();
            if (!returnForm.serial.trim()) {
                showToast('El número de serie es obligatorio', 'error');
                return;
            }
            if (!returnForm.deliveredByName.trim()) {
                showToast('El nombre de quien entrega es obligatorio', 'error');
                return;
            }
            if (!hasSignature) {
                showToast('La firma digital es obligatoria', 'error');
                return;
            }

            setIsSubmittingReturn(true);
            
            const now = new Date();
            const dateStr = now.toISOString().split('T')[0];
            const timeStr = now.toTimeString().slice(0, 5);
            const signatureDataUrl = getSignatureDataUrl();
            const clientName = getClientName ? getClientName(countryFilter) : (countryFilter || 'SFDC');

            // Find target ticket if specified
            const selectedTicketId = returnForm.targetTicketId || (myAssignedDeliveries.length > 0 ? myAssignedDeliveries[0].id : null);
            const targetTicket = tickets.find(t => t.id === selectedTicketId);

            let ticketId = selectedTicketId;

            if (targetTicket) {
                // 1. Vincular la tarea de recupero adicional directamente al Ticket Principal existente (Aparecerá en Casos Asociados)
                const randomSubId = `${targetTicket.id}-${Math.floor(Math.random() * 9000) + 1000}`;
                
                if (addLogisticsTask) {
                    await addLogisticsTask({
                        ticket_id: targetTicket.id,
                        ticketId: targetTicket.id,
                        caseNumber: randomSubId,
                        subject: `Recupero Adicional - ${returnForm.deviceType} S/N: ${returnForm.serial.trim()}`,
                        method: 'Recupero',
                        status: 'Recibido',
                        case_type: 'recoleccion',
                        delivery_person: currentUser?.name || '',
                        assigned_to: currentUser?.id || null,
                        assets: [{ serial: returnForm.serial.trim(), type: returnForm.deviceType, action: 'Recupero' }],
                        notes: returnForm.notes || '',
                        date: dateStr
                    });
                }

                // 2. Agregar nota de recepción al historial interno del ticket principal
                const currentNotes = targetTicket.internalNotes || [];
                const newNote = {
                    author: currentUser?.name || 'Conductor',
                    date: now.toISOString(),
                    text: `📦 RECUPERO ADICIONAL RECIBIDO: ${returnForm.deviceType} S/N: ${returnForm.serial.trim()} entregado por ${returnForm.deliveredByName.trim()}. ${returnForm.notes ? 'Obs: ' + returnForm.notes : ''}`.trim()
                };
                
                await updateTicket(targetTicket.id, {
                    internalNotes: [...currentNotes, newNote],
                    deliveryDetails: {
                        ...(targetTicket.deliveryDetails || {}),
                        receivedBy: returnForm.deliveredByName.trim(),
                        lastReceivedAt: now.toISOString(),
                        signatureDataUrl: signatureDataUrl || targetTicket.deliveryDetails?.signatureDataUrl
                    }
                });
            } else {
                // Si no hay ticket principal activo, crear un Ticket Independiente nuevo de respaldo
                const newTicketData = {
                    subject: `[RECUPERO ADICIONAL] ${returnForm.deviceType} S/N: ${returnForm.serial.trim()} - Recibido por ${currentUser?.name}`,
                    requester: returnForm.deliveredByName.trim(),
                    priority: 'Media',
                    status: 'Abierto',
                    deliveryStatus: 'Recibido',
                    client: clientName,
                    internalNotes: [
                        {
                            author: currentUser?.name || 'Conductor',
                            date: now.toISOString(),
                            text: `Dispositivo recibido por conductor ${currentUser?.name} el ${dateStr} a las ${timeStr}. ${returnForm.notes ? 'Obs: ' + returnForm.notes : ''}`.trim()
                        }
                    ],
                    logistics: {
                        type: 'Recupero',
                        deliveryPerson: currentUser?.name || '',
                        date: dateStr
                    },
                    associatedCases: [
                        {
                            caseNumber: 'Recupero Adicional',
                            method: 'Recupero',
                            assets: [{ serial: returnForm.serial.trim(), type: returnForm.deviceType }]
                        }
                    ],
                    deliveryDetails: {
                        receivedBy: returnForm.deliveredByName.trim(),
                        deliveredAt: now.toISOString(),
                        actualTime: timeStr,
                        notes: returnForm.notes,
                        signatureDataUrl: signatureDataUrl
                    }
                };

                const createdTicket = await addTicket(newTicketData);
                if (!createdTicket) throw new Error('Error al crear el ticket. Intente nuevamente.');

                ticketId = createdTicket?.id || null;

                if (addLogisticsTask) {
                    await addLogisticsTask({
                        ticket_id: ticketId,
                        method: 'Recupero',
                        status: 'Recibido',
                        delivery_person: currentUser?.name || '',
                        assigned_to: currentUser?.id || null,
                        assets: [{ serial: returnForm.serial.trim(), type: returnForm.deviceType, action: 'Recupero' }],
                        notes: returnForm.notes || '',
                        date: dateStr
                    });
                }
            }

            // 3. Generar PDF Remito
            const { generateReturnRemitoPDF } = await import('../../../lib/pdf-generator');
            if (generateReturnRemitoPDF) {
                await generateReturnRemitoPDF({
                    ticketId: ticketId || 'ADICIONAL',
                    driverName: currentUser?.name || 'Conductor',
                    deliveredByName: returnForm.deliveredByName,
                    deviceType: returnForm.deviceType,
                    serial: returnForm.serial.trim(),
                    notes: returnForm.notes,
                    date: dateStr,
                    time: timeStr,
                    clientName,
                    signatureDataUrl
                });
            }

            showToast('Recepción registrada correctamente. Remito generado.', 'success');
            setIsReturnModalOpen(false);
            setReturnForm({ targetTicketId: '', deliveredByName: '', serial: '', deviceType: 'Laptop', notes: '' });
            clearSignature();
            await refreshData();
        } catch (err) {
            console.error('Error registrando recepción:', err);
            alert('Error crítico: ' + (err.stack || err.message || err));
            showToast('Error al registrar: ' + (err.message || 'intente nuevamente'), 'error');
        } finally {
            setIsSubmittingReturn(false);
        }
    };


    const handlePhotoCapture = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        
        setIsUploadingPhoto(true);
        try {
            const displayId = selectedDelivery?.displayId || 'delivery';
            const publicUrl = await uploadDevicePhoto(file, `delivery_${displayId}`);
            setFieldValue('photoUrl', publicUrl);
            showToast('Foto cargada correctamente', 'success');
        } catch (err) {
            console.error(err);
            showToast('Error al subir la fotografía', 'error');
        } finally {
            setIsUploadingPhoto(false);
            if (cameraInputRef.current) {
                cameraInputRef.current.value = '';
            }
        }
    };

    const {
        values: deliveryForm,
        setValues: setDeliveryForm,
        setFieldValue,
        isSubmitting,
        handleChange,
        handleSubmit: handleDeliverySubmit
    } = useForm({
        initialValues: {
            receivedBy: '',
            dni: '',
            notes: '',
            deliveredDate: '',
            actualTime: '',
            photoUrl: null,
            sendWhatsapp: false,
            emailAddress: ''
        },
        validate: (vals) => {
            const errs = {};
            if (!vals.receivedBy) errs.receivedBy = 'El nombre es obligatorio';
            if (!vals.dni) errs.dni = 'El DNI es obligatorio';
            return errs;
        },
        onSubmit: async (formValues) => {
            // Combinar la fecha y hora manuales del formulario para crear el timestamp en la zona horaria del usuario
            let finalDeliveredAt = new Date().toISOString();
            if (formValues.deliveredDate && formValues.actualTime) {
                const [yr, mo, dy] = formValues.deliveredDate.split('-').map(Number);
                const [hr, mn] = formValues.actualTime.split(':').map(Number);
                const localDateObj = new Date(yr, mo - 1, dy, hr, mn);
                if (!isNaN(localDateObj.getTime())) {
                    finalDeliveredAt = localDateObj.toISOString();
                }
            }

            // Cascaded photo update to assets in inventory
            if (formValues.photoUrl) {
                let assetsToUpdate = [];
                if (selectedDelivery.taskAssets && selectedDelivery.taskAssets.length > 0) {
                    assetsToUpdate = selectedDelivery.taskAssets;
                } else if (selectedDelivery.associatedAssets && selectedDelivery.associatedAssets.length > 0) {
                    assetsToUpdate = selectedDelivery.associatedAssets;
                } else if (selectedDelivery.assetInfo?.serial) {
                    assetsToUpdate = [selectedDelivery.assetInfo];
                }

                for (const asset of assetsToUpdate) {
                    if (asset.serial || asset.id) {
                        const currentNotes = asset.notes || '';
                        const query = supabase.from('assets').update({ 
                            photo_url: formValues.photoUrl,
                            notes: `${currentNotes}\n[Estado registrado en entrega/devolución]: ${formValues.notes || 'Sin observaciones'}`.trim()
                        });
                        
                        if (asset.id && String(asset.id).startsWith('AST-')) {
                            await query.eq('id', asset.id);
                        } else if (asset.serial) {
                            await query.eq('serial', asset.serial);
                        }
                    }
                }
            }

            const signatureDataUrl = getDeliverySignatureDataUrl();

            // Lógica para actualizar usando la nueva tabla de tareas
            if (selectedDelivery.taskId) {
                // Actualizar la tarea relacional directamente
                await updateLogisticsTask(selectedDelivery.taskId, {
                    status: 'Entregado',
                    deliveryInfo: {
                        receivedBy: formValues.receivedBy,
                        dni: formValues.dni,
                        notes: formValues.notes,
                        deliveredAt: finalDeliveredAt,
                        actualTime: formValues.actualTime,
                        sendWhatsapp: formValues.sendWhatsapp,
                        emailAddress: formValues.emailAddress,
                        photoUrl: formValues.photoUrl || null,
                        signatureDataUrl: signatureDataUrl || null
                    }
                });
            } else if (selectedDelivery.isMainTicket) {
                // Caso legacy: Ticket principal sin tareas asignadas
                const updatedLogistics = {
                    ...selectedDelivery.logistics,
                    status: 'Entregado',
                    deliveryInfo: {
                        receivedBy: formValues.receivedBy,
                        dni: formValues.dni,
                        notes: formValues.notes,
                        deliveredAt: finalDeliveredAt,
                        actualTime: formValues.actualTime,
                        sendWhatsapp: formValues.sendWhatsapp,
                        emailAddress: formValues.emailAddress,
                        photoUrl: formValues.photoUrl || null,
                        signatureDataUrl: signatureDataUrl || null
                    }
                };
                const success = await updateTicket(selectedDelivery.id, { logistics: updatedLogistics });
                if (!success) throw new Error('Error al actualizar el ticket principal');
            } else if (selectedDelivery.legacyCaseIndex !== undefined) {
                // Caso legacy: Sub-caso anidado en associatedCases del ticket principal
                const parentTicket = tickets.find(t => t.id === selectedDelivery.id);
                if (parentTicket && parentTicket.associatedCases) {
                    const updatedCases = [...parentTicket.associatedCases];
                    updatedCases[selectedDelivery.legacyCaseIndex] = {
                        ...updatedCases[selectedDelivery.legacyCaseIndex],
                        logistics: {
                            ...updatedCases[selectedDelivery.legacyCaseIndex].logistics,
                            status: 'Entregado',
                            deliveryInfo: {
                                receivedBy: formValues.receivedBy,
                                dni: formValues.dni,
                                notes: formValues.notes,
                                deliveredAt: finalDeliveredAt,
                                actualTime: formValues.actualTime,
                                sendWhatsapp: formValues.sendWhatsapp,
                                emailAddress: formValues.emailAddress,
                                photoUrl: formValues.photoUrl || null,
                                signatureDataUrl: signatureDataUrl || null
                            }
                        }
                    };
                    const success = await updateTicket(parentTicket.id, { associatedCases: updatedCases });
                    if (!success) throw new Error('Error al actualizar el sub-caso');
                }
            }
            
            showToast('Entrega registrada correctamente', 'success');
            await refreshData(); // Sincronización total tras el guardado
            setIsDeliveryModalOpen(false);
            setCompletedDeliveryForPdf({
                delivery: selectedDelivery,
                form: { ...formValues, signatureDataUrl }
            });
            setShowDownloadPrompt(true);
            setDeliveryForm({ receivedBy: '', dni: '', notes: '', deliveredDate: '', actualTime: '', photoUrl: null, sendWhatsapp: false, emailAddress: '' });
            clearDeliverySignature();
        }
    });

    // 1. APLANAR DATOS: Convertir las tareas relacionales en una lista de Entregas individuales
    const myAssignedDeliveries = useMemo(() => {
        if (!currentUser) return [];
        
        const items = [];

        // 1. Procesar tareas de la nueva tabla relacional
        logisticsTasks.forEach(task => {
            if (!task) return;
            const driverName = (task.delivery_person || task.deliveryPerson || '').trim().toLowerCase();
            const driverUid = String(task.assigned_to || task.assignedTo || '');
            
            // FILTRO: Solo si está asignado a MÍ
            const isAssignedByName = driverName && (driverName === uName || uName.includes(driverName) || driverName.includes(uName));
            const isAssignedByUid = driverUid && (driverUid === uId);
            
            if (isAssignedByName || isAssignedByUid) {
                // FILTRO: Solo si está en 'En Transito'
                if (task.status === 'En Transito') {
                    const parentTicket = tickets.find(t => t && String(t.id) === String(task.ticket_id || task.ticketId));
                    
                    items.push({
                        ...parentTicket, // Datos base del ticket
                        id: parentTicket?.id,
                        taskId: task.id,
                        isMainTicket: false, // Ahora todo se trata como tarea individual
                        displayId: task.case_number || (parentTicket?.id ? String(parentTicket.id).substring(0, 8) : 'SUB-CASE'),
                        displaySubject: task.subject || parentTicket?.subject,
                        caseNumber: task.caseNumber || task.case_number,
                        displayAddress: task.address || parentTicket?.logistics?.address || 'Sin dirección',
                        displayFloorDept: task.floorDept || task.floor_dept || parentTicket?.logistics?.floorDept || '',
                        displayStatus: task.status || 'Pendiente',
                        displayDate: task.date,
                        requester: task.recipient || parentTicket?.requester || 'Destinatario',
                        displayPhone: task.phone || parentTicket?.logistics?.phone || parentTicket?.requesterPhone || 'Sin teléfono',
                        timeSlot: task.time_slot || task.timeSlot,
                        deliveryOrder: task.delivery_order || task.deliveryOrder || 0,
                        taskAssets: task.assets || [],
                        taskAccessories: task.accessories || [],
                        taskYubikeys: task.yubikeys || [],
                        deliveryInfo: task.deliveryInfo || task.delivery_info || {},
                        instructions: task.instructions || parentTicket?.logistics?.instructions || parentTicket?.instructions || '',
                        hasNewNotes: (() => {
                            const chat = parentTicket?.chatLog || task.chat_log || task.chatLog || [];
                            return chat.length > 0;
                        })(),
                        hasUnreadChat: (() => {
                            const chat = parentTicket?.chatLog || task.chat_log || task.chatLog || [];
                            if (chat.length === 0) return false;
                            return chat[chat.length - 1].user !== currentUser?.name;
                        })()
                    });
                }
            }
        });

        // 2. Compatibilidad Legacy: Buscar en tickets y sus casos asociados anidados
        tickets.forEach(t => {
            const hasNewTasks = logisticsTasks.some(tk => tk && String(tk.ticket_id || tk.ticketId) === String(t.id));
            if (hasNewTasks) return; // Si ya tiene tareas nuevas, ignoramos el modo legacy

            // A. Revisar el ticket principal
            const tDriverName = (t.logistics?.delivery_person || t.logistics?.deliveryPerson || '').toLowerCase();
            const tDriverUid = t.logistics?.assigned_to || t.logistics?.assignedTo;
            const isTicketAssigned = (tDriverName && (tDriverName === uName || uName.includes(tDriverName) || tDriverName.includes(uName))) || 
                                     (tDriverUid && (String(tDriverUid) === uId));
            
            if (isTicketAssigned && t.logistics?.status === 'En Transito') {
                items.push({
                    ...t,
                    isMainTicket: true,
                    displayId: t.id,
                    displaySubject: t.subject,
                    displayAddress: t.logistics?.address,
                    displayFloorDept: t.logistics?.floorDept || '',
                    displayStatus: t.logistics?.status || 'Pendiente',
                    displayDate: t.logistics?.date,
                    instructions: t.instructions || '',
                    hasNewNotes: (() => {
                        const chat = t.chatLog || [];
                        return chat.length > 0;
                    })(),
                    hasUnreadChat: (() => {
                        const chat = t.chatLog || [];
                        if (chat.length === 0) return false;
                        return chat[chat.length - 1].user !== currentUser?.name;
                    })()
                });
            }

            // B. REVISAR CASOS ASOCIADOS LEGACY (Unificado por normalizador ahora)
            if (t.associatedCases && Array.isArray(t.associatedCases)) {
                t.associatedCases.forEach((c, idx) => {
                    if (!c) return;
                    const cDriverName = (c.delivery_person || '').toLowerCase();
                    const cDriverUid = String(c.assigned_to || '');
                    const isCaseAssigned = (cDriverName && (cDriverName === uName || uName.includes(cDriverName) || cDriverName.includes(uName))) || 
                                           (cDriverUid && (cDriverUid === uId));
                    
                    if (isCaseAssigned) {
                        const cStatus = c.logistics?.status || 'Pendiente';
                        if (cStatus === 'En Transito') {
                            items.push({
                                ...t, // Datos del ticket padre
                                id: t.id,
                                legacyCaseIndex: idx,
                                isMainTicket: false,
                                displayId: c.caseNumber || c.case_number || `${String(t.id).substring(0,8)}-${idx}`,
                                displaySubject: c.subject || t.subject,
                                displayAddress: c.logistics?.address || t.logistics?.address,
                                displayFloorDept: c.logistics?.floorDept || t.logistics?.floorDept || '',
                                displayStatus: cStatus,
                                displayDate: c.logistics?.date,
                                requester: c.requester || t.requester,
                                timeSlot: c.logistics?.timeSlot || 'AM',
                                taskAssets: c.assets || [],
                                taskAccessories: c.accessories || [],
                                deliveryOrder: c.logistics?.deliveryOrder || c.logistics?.delivery_order || 0,
                                instructions: c.instructions || t.instructions || '',
                                hasNewNotes: (() => {
                                    const chat = t.chatLog || [];
                                    return chat.length > 0;
                                })(),
                                hasUnreadChat: (() => {
                                    const chat = t.chatLog || [];
                                    if (chat.length === 0) return false;
                                    return chat[chat.length - 1].user !== currentUser?.name;
                                })()
                            });
                        }
                    }
                });
            }
        });

        // Aplicar orden optimizado si existe
        if (optimizedOrder.length > 0) {
            return [...items].sort((a, b) => {
                const keyA = a.taskId ? `task-${a.taskId}` : `ticket-${a.id}`;
                const keyB = b.taskId ? `task-${b.taskId}` : `ticket-${b.id}`;
                const idxA = optimizedOrder.indexOf(keyA);
                const idxB = optimizedOrder.indexOf(keyB);
                const safeA = idxA === -1 ? 9999 : idxA;
                const safeB = idxB === -1 ? 9999 : idxB;
                return safeA - safeB;
            });
        }

        return items;
    }, [tickets, currentUser, optimizedOrder, logisticsTasks]);

    // 2. ESTADÍSTICAS MOVIDAS A /dashboard/my-stats

    // 3. AGRUPAR POR FECHA
    const groupedDeliveries = useMemo(() => {
        const groups = {};
        
        myAssignedDeliveries.forEach(delivery => {
            const date = delivery.displayDate || 'Sin Fecha';
            if (!groups[date]) groups[date] = [];
            groups[date].push(delivery);
        });

        // Ordenar cada grupo por el número de orden de visita
        Object.keys(groups).forEach(date => {
            groups[date].sort((a, b) => (a.deliveryOrder || 0) - (b.deliveryOrder || 0));
        });

        // Ordenar fechas cronológicamente
        return Object.keys(groups)
            .sort((a, b) => {
                if (a === 'Sin Fecha') return 1;
                if (b === 'Sin Fecha') return -1;
                const dateA = new Date(a);
                const dateB = new Date(b);
                if (isNaN(dateA.getTime())) return 1;
                if (isNaN(dateB.getTime())) return -1;
                return dateA - dateB;
            })
            .reduce((acc, key) => {
                acc[key] = groups[key];
                return acc;
            }, {});
    }, [myAssignedDeliveries]);

    // Procesar escaneo automático desde URL (vía QR) - Movido aquí para evitar ReferenceError
    useEffect(() => {
        if (typeof window === 'undefined') return;
        
        const params = new URLSearchParams(window.location.search);
        const scanId = params.get('scan');
        
        if (scanId && myAssignedDeliveries.length > 0) {
            const targetId = String(scanId).trim();
            const delivery = myAssignedDeliveries.find(d => 
                String(d.id) === targetId || 
                String(d.displayId) === targetId
            );

            if (delivery) {
                const today = new Date();
                const year = today.getFullYear();
                const month = String(today.getMonth() + 1).padStart(2, '0');
                const day = String(today.getDate()).padStart(2, '0');
                const localDateStr = `${year}-${month}-${day}`;
                const hours = String(today.getHours()).padStart(2, '0');
                const minutes = String(today.getMinutes()).padStart(2, '0');
                const localTimeStr = `${hours}:${minutes}`;

                // Reducido delay para mayor velocidad de respuesta
                setTimeout(() => {
                    setSelectedDelivery(delivery);
                    setIsDeliveryModalOpen(true);
                    setDeliveryForm(prev => ({
                        ...prev,
                        receivedBy: delivery.requester || '',
                        dni: '',
                        notes: '',
                        deliveredDate: localDateStr,
                        actualTime: localTimeStr
                    }));
                    showToast('Envío identificado desde QR', 'success');
                    
                    // Limpiar la URL
                    params.delete('scan');
                    const newQuery = params.toString();
                    router.replace(window.location.pathname + (newQuery ? `?${newQuery}` : ''));
                }, 100);
            }
        }
    }, [myAssignedDeliveries.length]);

    const handleUpdateOrder = async (delivery, newValue) => {
        const orderNum = parseInt(newValue);
        if (isNaN(orderNum)) return;

        try {
            if (delivery.taskId) {
                await updateLogisticsTask(delivery.taskId, { deliveryOrder: orderNum });
            } else if (delivery.isMainTicket) {
                const updatedLogistics = {
                    ...delivery.logistics,
                    deliveryOrder: orderNum
                };
                await updateTicket(delivery.id, { logistics: updatedLogistics });
            }
            showToast('Orden actualizado', 'success');
        } catch (error) {
            console.error('Error al actualizar orden:', error);
            showToast('Error al guardar el orden', 'error');
        }
    };



    const handleScanSuccess = (data) => {
        setIsScannerOpen(false);
        if (!data) {
            showToast('Lectura incorrecta', 'error');
            return;
        }

        // Extraer ID (puede venir como string directo o en un objeto)
        let scannedText = data.id || data.raw || (typeof data === 'string' ? data : '');
        
        // Si el texto es una URL, extraer el ID (soporta /tickets/ID o ?scan=ID)
        if (scannedText.includes('/dashboard/tickets/')) {
            const parts = scannedText.split('/');
            scannedText = parts[parts.length - 1];
        } else if (scannedText.includes('?scan=')) {
            try {
                const url = new URL(scannedText);
                scannedText = url.searchParams.get('scan') || scannedText;
            } catch (e) {
                // Fallback si no es una URL válida pero contiene el parámetro
                const match = scannedText.match(/[?&]scan=([^&]+)/);
                if (match) scannedText = match[1];
            }
        }

        // Buscar el envío en la lista del conductor
        const targetId = String(scannedText).trim();
        const delivery = myAssignedDeliveries.find(d => 
            String(d.id) === targetId || 
            String(d.displayId) === targetId
        );

        if (delivery) {
            const today = new Date();
            const year = today.getFullYear();
            const month = String(today.getMonth() + 1).padStart(2, '0');
            const day = String(today.getDate()).padStart(2, '0');
            const localDateStr = `${year}-${month}-${day}`;
            const hours = String(today.getHours()).padStart(2, '0');
            const minutes = String(today.getMinutes()).padStart(2, '0');
            const localTimeStr = `${hours}:${minutes}`;

            setSelectedDelivery(delivery);
            setIsDeliveryModalOpen(true);
            setDeliveryForm({
                receivedBy: delivery.requester || '',
                dni: '',
                notes: '',
                deliveredDate: localDateStr,
                actualTime: localTimeStr,
                sendWhatsapp: false,
                emailAddress: ''
            });
            showToast('Envío encontrado', 'success');
        } else {
            showToast(`Envío #${targetId} no asignado o ya entregado`, 'error');
        }
    };

    const navigateToAddress = (address, app = 'google') => {
        if (!address || address === 'Sin dirección' || address === 'Dirección no especificada') {
            showToast('Dirección no especificada para este envío', 'error');
            return;
        }
        if (app === 'waze') {
            const url = `https://waze.com/ul?q=${encodeURIComponent(address)}&navigate=yes`;
            window.open(url, '_blank');
            return;
        }
        // Modo Navegación GPS guiada paso a paso (Turn-by-turn) de Google Maps
        const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}&dir_action=navigate`;
        window.open(url, '_blank');
    };

    const openGoogleMaps = (address) => {
        navigateToAddress(address, 'google');
    };

    const openGoogleMapsMultiStop = (stops) => {
        if (!stops || stops.length === 0) return;
        if (stops.length === 1) {
            navigateToAddress(stops[0].displayAddress, 'google');
            return;
        }
        const destination = stops[stops.length - 1].displayAddress;
        const waypoints = stops.slice(0, stops.length - 1).map(s => s.displayAddress);
        const waypointsParam = waypoints.map(addr => encodeURIComponent(addr)).join('%7C');
        const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&waypoints=${waypointsParam}&travelmode=driving`;
        window.open(url, '_blank');
    };

    const exportRouteToMaps = (deliveriesList, routeTitle = 'Ruta') => {
        // Filtrar entregas pendientes y con dirección válida
        const validDeliveries = (deliveriesList || []).filter(d => {
            const isFinished = d.displayStatus === 'Entregado' || d.displayStatus === 'Resuelto';
            if (isFinished) return false;
            const addr = (d.displayAddress || '').trim();
            return addr.length > 5 && addr.toLowerCase() !== 'sin dirección' && addr.toLowerCase() !== 'dirección no especificada';
        });

        if (validDeliveries.length === 0) {
            showToast('No hay envíos pendientes con dirección válida para armar la ruta', 'warning');
            return;
        }

        if (validDeliveries.length === 1) {
            navigateToAddress(validDeliveries[0].displayAddress, 'google');
            showToast('Abriendo navegación en Google Maps para el único destino pendiente', 'success');
            return;
        }

        // Límite nativo de Google Maps: hasta 10 paradas (9 waypoints + 1 destino)
        if (validDeliveries.length <= 10) {
            openGoogleMapsMultiStop(validDeliveries);
            showToast(`Ruta de ${validDeliveries.length} paradas exportada a Google Maps`, 'success');
            return;
        }

        // Más de 10 paradas: abrir modal selector de tramos
        setRouteExportModal({
            isOpen: true,
            deliveries: validDeliveries,
            title: routeTitle
        });
    };

    const handleExportAllRoute = () => {
        const allDeliveries = Object.values(groupedDeliveries).flat();
        exportRouteToMaps(allDeliveries, 'General');
    };

    const handleExportDayRoute = (dayDeliveries, dateLabel) => {
        exportRouteToMaps(dayDeliveries, `del ${dateLabel}`);
    };

    const getColorByDate = (dateStr) => {
        if (dateStr === 'Sin Fecha') return '#94a3b8';
        const today = new Date().toISOString().split('T')[0];
        if (dateStr === today) return '#3b82f6'; // Azul hoy
        if (dateStr < today) return '#ef4444'; // Rojo retrasado
        return '#10b981'; // Verde futuro
    };

    // Ayudante para identificar el tipo de operación
    const getOperationType = (delivery) => {
        const subject = (delivery.displaySubject || '').toLowerCase();
        if (subject.includes('collection') || subject.includes('recupero') || subject.includes('proceso de baja') || subject.includes('retiro')) {
            return { label: 'RECUPERO', color: '#f59e0b', icon: '📥' };
        }
        return { label: 'ENTREGA', color: '#10b981', icon: '📤' };
    };

    // Mensaje rápido de WhatsApp: "Voy en camino" para que el destinatario se prepare
    const buildOnMyWayMessage = (delivery) => {
        const driverName = String(currentUser?.name || '').trim();
        const rawRequester = String(delivery?.requester || '').trim();
        const firstName = rawRequester && rawRequester.toLowerCase() !== 'destinatario'
            ? rawRequester.split(/\s+/)[0]
            : '';
        const op = getOperationType(delivery);
        const actionPhrase = op.label === 'RECUPERO' ? 'voy a recolectar' : 'te estoy llevando';
        const rawCaseNum = delivery?.caseNumber && delivery.caseNumber !== 'Caso Principal'
            ? String(delivery.caseNumber).trim()
            : String(delivery?.displayId || delivery?.id || '').trim();
        const cleanDesc = String(delivery?.displaySubject || delivery?.subject || '').trim();
        const caseParts = [];
        if (rawCaseNum) caseParts.push(`#${rawCaseNum.replace(/^#/, '')}`);
        if (cleanDesc) caseParts.push(`(${cleanDesc})`);
        const caseInfo = caseParts.length > 0 ? caseParts.join(' ') : 'tu solicitud';

        const greeting = firstName ? `Hola ${firstName}! 👋` : 'Hola! 👋';
        const intro = driverName ? `Soy ${driverName}, el conductor.` : 'Soy el conductor.';
        return `${greeting} ${intro} Te aviso que ${actionPhrase} lo relacionado al caso: ${caseInfo}. Sos la próxima parada en mi ruta, ¡voy en camino!\n\nSaludos!`;
    };

    // Ayudante para resumir contenido con detalle
    const getDevicesList = (delivery) => {
        const list = [];
        
        if (delivery.taskId) {
            // Nueva arquitectura: usar datos detallados de la tarea
            const taskAssetsList = Array.isArray(delivery.taskAssets) ? delivery.taskAssets : [];
            const accessories = Array.isArray(delivery.taskAccessories) ? delivery.taskAccessories : [];
            const yubikeys = Array.isArray(delivery.taskYubikeys) ? delivery.taskYubikeys : [];

            if (taskAssetsList.length > 0) {
                taskAssetsList.forEach(asset => {
                    const globalAsset = assets?.find(a => a.serial === asset.serial);
                    const devType = globalAsset?.type || globalAsset?.deviceType || asset.deviceType || asset.model || 'Equipo';
                    list.push(`${devType}: ${asset.serial || 'Sin Serial'}`);
                });
            }
            if (accessories.length > 0) {
                const accNames = accessories.map(a => a.name || 'Accesorio').join(', ');
                list.push(`${accessories.length} Accesorios: ${accNames}`);
            } else if (typeof delivery.taskAccessories === 'object' && delivery.taskAccessories !== null) {
                // Manejar caso donde accesorios es un objeto de flags (ej: {backpack: true})
                const active = Object.entries(delivery.taskAccessories)
                    .filter(([_, val]) => val === true || val === 'true')
                    .map(([key]) => key.replace(/([A-Z])/g, ' $1').toLowerCase());
                if (active.length > 0) list.push(`Accesorios: ${active.join(', ')}`);
            }

            if (yubikeys.length > 0) {
                const yubiSerials = yubikeys.map(y => y.serial || 'S/N').join(', ');
                list.push(`${yubikeys.length} YubiKeys: ${yubiSerials}`);
            }
        } else if (delivery.isMainTicket) {
            // Caso legacy
            if (delivery.assetInfo?.serial) {
                const globalAsset = assets?.find(a => a.serial === delivery.assetInfo.serial);
                const devType = globalAsset?.type || globalAsset?.deviceType || delivery.assetInfo.deviceType || delivery.assetInfo.model || 'Equipo';
                list.push(`${devType}: ${delivery.assetInfo.serial}`);
            }
            if (delivery.accessoriesCount) {
                list.push(`${delivery.accessoriesCount} Accesorios`);
            } else if (typeof delivery.accessories === 'object' && delivery.accessories !== null) {
                const active = Object.entries(delivery.accessories)
                    .filter(([_, val]) => val === true || val === 'true')
                    .map(([key]) => key.replace(/([A-Z])/g, ' $1').toLowerCase());
                if (active.length > 0) list.push(`Accesorios: ${active.join(', ')}`);
            }
            if (delivery.yubikeysCount) {
                list.push(`${delivery.yubikeysCount} YubiKeys`);
            }
        }
        
        return list.length > 0 ? list : ['Sin items definidos'];
    };

    // Route Optimization Logic
    const handleOptimizeRoute = async () => {
        if (!isMapsLoaded) {
            alert('El mapa aún se está cargando, por favor intenta nuevamente en unos segundos.');
            return;
        }
        const allDeliveries = Object.values(groupedDeliveries).flat();
        await safeOptimize(async () => {
            const geocoder = new window.google.maps.Geocoder();

            let originLoc;
            if (optimizationOrigin === 'gps') {
                if (!navigator.geolocation) {
                    alert('La geolocalización no está soportada por tu navegador.');
                    return;
                }
                const pos = await new Promise((resolve, reject) => {
                    navigator.geolocation.getCurrentPosition(resolve, reject, {
                        enableHighAccuracy: true,
                        timeout: 10000,
                        maximumAge: 0
                    });
                }).catch(err => {
                    let errMsg = 'No se pudo obtener la ubicación GPS.';
                    if (err.code === 1) errMsg += ' Por favor, permite el acceso a la ubicación.';
                    else if (err.code === 2) errMsg += ' La ubicación no está disponible.';
                    else if (err.code === 3) errMsg += ' Se agotó el tiempo de espera.';
                    alert(errMsg);
                    throw err;
                });
                originLoc = new window.google.maps.LatLng(pos.coords.latitude, pos.coords.longitude);
            } else {
                const originAddress = optimizationOrigin === 'oficina'
                    ? 'Padre Castiglia 1638, Boulogne, Buenos Aires, Argentina'
                    : 'Fraga 1312, CABA, Argentina';
                const originResult = await new Promise((resolve, reject) => {
                    geocoder.geocode({ address: originAddress }, (results, status) => {
                        if (status === 'OK') resolve(results[0]);
                        else reject(status);
                    });
                });
                originLoc = originResult.geometry.location;
            }

            const deliveriesToRoute = allDeliveries.filter(d => {
                const addr = d.displayAddress;
                return addr && addr.length > 5 && addr !== 'Sin dirección' && addr !== 'Dirección no especificada';
            });

            const deliveriesWithLoc = [];
            for (const delivery of deliveriesToRoute) {
                try {
                    const res = await new Promise((resolve) => {
                        geocoder.geocode({ address: delivery.displayAddress }, (results, status) => {
                            if (status === 'OK') resolve(results[0]);
                            else resolve(null);
                        });
                    });
                    if (res) {
                        deliveriesWithLoc.push({
                            uniqueId: delivery.taskId ? `task-${delivery.taskId}` : `ticket-${delivery.id}`,
                            loc: res.geometry.location,
                            delivery
                        });
                    }
                    await new Promise(r => setTimeout(r, 250));
                } catch (e) { console.error(e); }
            }

            let currentLoc = originLoc;
            const orderedUniqueIds = [];
            const pool = [...deliveriesWithLoc];

            while (pool.length > 0) {
                let nearestIdx = -1;
                let minDist = Infinity;
                for (let i = 0; i < pool.length; i++) {
                    const d = window.google.maps.geometry.spherical.computeDistanceBetween(currentLoc, pool[i].loc);
                    if (d < minDist) { minDist = d; nearestIdx = i; }
                }
                if (nearestIdx !== -1) {
                    orderedUniqueIds.push(pool[nearestIdx].uniqueId);
                    currentLoc = pool[nearestIdx].loc;
                    pool.splice(nearestIdx, 1);
                } else { break; }
            }

            const unmapped = allDeliveries
                .map(d => d.taskId ? `task-${d.taskId}` : `ticket-${d.id}`)
                .filter(uid => !orderedUniqueIds.includes(uid));

            setOptimizedOrder([...orderedUniqueIds, ...unmapped]);
            setIsOptimizationModalOpen(false);
            showToast('¡Ruta optimizada correctamente según distancia más corta!', 'success');
        }).catch(error => {
            console.error(error);
            alert('Error al optimizar ruta: ' + error.message);
        });
    };

    return (
        <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '1rem' }}>
            {/* Header Mobile-friendly */}
            <div style={{ marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                    <h1 style={{ fontSize: '2rem', fontWeight: 900, color: 'var(--text-main)', margin: 0, letterSpacing: '-0.02em' }}>
                        Mis <span style={{ color: 'var(--primary-color)' }}>Envíos</span>
                    </h1>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', marginTop: '0.25rem' }}>
                        Logística y ruta de entregas asignada
                    </p>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <Button
                        variant="secondary"
                        icon={Navigation}
                        onClick={handleExportAllRoute}
                        style={{ padding: '0.45rem 0.75rem', fontSize: '0.78rem', fontWeight: 700, height: '42px', borderRadius: '12px', borderColor: 'var(--border)' }}
                        title="Exportar todas las paradas pendientes a Google Maps"
                    >
                        Ruta Maps
                    </Button>
                    <Button
                        variant="secondary"
                        icon={isOptimizing ? Loader2 : Route}
                        onClick={() => setIsOptimizationModalOpen(true)}
                        style={{ padding: '0.45rem 0.75rem', fontSize: '0.78rem', fontWeight: 700, height: '42px', borderRadius: '12px' }}
                    >
                        Optimizar
                    </Button>
                    <Button 
                        variant="primary" 
                        icon={QrCode} 
                        onClick={() => setIsScannerOpen(true)}
                        style={{ 
                            borderRadius: '12px', 
                            width: '42px', 
                            height: '42px', 
                            padding: 0, 
                            display: 'flex', 
                            justifyContent: 'center',
                            boxShadow: '0 4px 12px rgba(37, 99, 235, 0.2)'
                        }}
                        title="Escanear Etiqueta"
                    />
                </div>
            </div>

            {/* Stats Bar movida a /dashboard/my-stats */}

            {Object.keys(groupedDeliveries).length === 0 ? (
                <Card style={{ textAlign: 'center', padding: '4rem 2rem' }}>
                    <Truck size={48} style={{ color: 'var(--text-secondary)', opacity: 0.2, marginBottom: '1rem' }} />
                    <h3 style={{ fontSize: '1.2rem', color: 'var(--text-main)' }}>No tienes envíos asignados pendientes</h3>
                    <p style={{ color: 'var(--text-secondary)' }}>Cuando se te asigne un nuevo servicio, aparecerá en esta lista.</p>
                </Card>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2.5rem' }}>
                    {Object.entries(groupedDeliveries).map(([date, deliveries]) => {
                        const dayColor = getColorByDate(date);
                        const formattedDateStr = (() => {
                            const d = (date && date !== 'Sin Fecha') ? new Date(date + 'T00:00:00') : null;
                            const isInvalid = !d || isNaN(d.getTime());
                            
                            if (isInvalid) return 'Fecha no definida';
                            
                            const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
                            const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
                            return `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]}`;
                        })();
                        const pendingDayDeliveries = deliveries.filter(d => d.displayStatus !== 'Entregado' && d.displayStatus !== 'Resuelto');
                        return (
                            <div key={date} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                <div style={{ 
                                    display: 'flex', 
                                    alignItems: 'center', 
                                    gap: '0.75rem', 
                                    padding: '0.5rem 0.75rem',
                                    position: 'sticky',
                                    top: '0',
                                    backgroundColor: 'var(--background)',
                                    zIndex: 10,
                                    margin: '0 -0.5rem',
                                    flexWrap: 'wrap'
                                }}>
                                    <div style={{ backgroundColor: dayColor, width: '10px', height: '10px', borderRadius: '50%' }}></div>
                                    <h2 style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--text-main)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: 0 }}>
                                        {formattedDateStr}
                                    </h2>
                                    <div style={{ flex: 1, minWidth: '10px', height: '1px', background: `linear-gradient(to right, ${dayColor}44, transparent)` }}></div>
                                    {pendingDayDeliveries.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => handleExportDayRoute(deliveries, formattedDateStr)}
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '5px',
                                                fontSize: '0.72rem',
                                                fontWeight: 700,
                                                padding: '3px 10px',
                                                borderRadius: '20px',
                                                background: `${dayColor}15`,
                                                color: dayColor,
                                                border: `1px solid ${dayColor}44`,
                                                cursor: 'pointer',
                                                transition: 'all 0.2s ease',
                                                whiteSpace: 'nowrap'
                                            }}
                                            className="hover-scale"
                                            title={`Abrir ruta de ${formattedDateStr} en Google Maps`}
                                        >
                                            <Navigation size={12} />
                                            <span>Ruta Maps ({pendingDayDeliveries.length})</span>
                                        </button>
                                    )}
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1rem' }}>
                                    {deliveries.map(delivery => (
                                        <Card key={delivery.taskId || `${delivery.id}-${delivery.displayId}`} style={{ borderLeft: `5px solid ${delivery.status === 'Resuelto' ? '#22c55e' : dayColor}` }}>
                                            <div className="flex-mobile-column" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
                                                <div style={{ flex: 1, width: '100%' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
                                                        <span style={{ fontWeight: 800, color: dayColor, fontSize: '1.1rem' }}>#{delivery.displayId}</span>
                                                        {!delivery.isMainTicket && <span style={{ fontSize: '0.66rem', background: 'var(--background)', color: 'var(--text-secondary)', border: '1px solid var(--border)', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>{delivery.client || 'Caso SFDC'}</span>}
                                                        {(delivery.instructions || delivery.hasNewNotes) && (
                                                            <div 
                                                                className={delivery.hasUnreadChat ? "unread-badge-v2" : ""}
                                                                style={{ 
                                                                    color: delivery.hasUnreadChat ? 'white' : 'var(--primary-color)',
                                                                    width: delivery.hasUnreadChat ? '26px' : 'auto',
                                                                    height: delivery.hasUnreadChat ? '26px' : 'auto',
                                                                    display: 'flex',
                                                                    marginRight: '8px'
                                                                }}
                                                            >
                                                                <MessageSquare 
                                                                    size={16} 
                                                                    fill={delivery.hasUnreadChat ? 'white' : 'none'} 
                                                                    stroke={delivery.hasUnreadChat ? 'none' : 'currentColor'}
                                                                />
                                                            </div>
                                                        )}
                                                        <Badge variant={
                                                            delivery.displayStatus === 'Entregado' ? 'success' :
                                                            delivery.displayStatus === 'En Transito' ? 'info' :
                                                            delivery.displayStatus === 'Para Coordinar' ? 'warning' :
                                                            'default' // Pendiente
                                                        }>
                                                            {delivery.displayStatus || 'Pendiente'}
                                                        </Badge>
                                                    </div>
                                                    <div style={{ marginBottom: '0.5rem' }}>
                                                        <p style={{ margin: '0 0 4px 0', fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: '1.2' }}>{delivery.displaySubject}</p>
                                                        <h3 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0 }}>{delivery.requester}</h3>
                                                    </div>

                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                                                        <div>
                                                            <div 
                                                                onClick={() => openGoogleMaps(delivery.displayAddress)}
                                                                style={{ 
                                                                    display: 'flex', 
                                                                    alignItems: 'flex-start', 
                                                                    gap: '0.5rem', 
                                                                    color: dayColor, 
                                                                    cursor: 'pointer',
                                                                    fontSize: '0.9rem',
                                                                    fontWeight: 500,
                                                                    lineHeight: 1.3
                                                                }}
                                                                className="hover-underline"
                                                                title="Toca para iniciar navegación GPS en Google Maps"
                                                            >
                                                                <MapPin size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
                                                                <span style={{ flex: 1 }}>
                                                                    {delivery.displayAddress}
                                                                    <Navigation size={12} style={{ opacity: 0.7, marginLeft: '4px', display: 'inline-block', verticalAlign: 'middle' }} />
                                                                    {delivery.displayFloorDept && (
                                                                        <strong style={{ display: 'block', marginTop: '4px', color: '#1e293b', fontSize: '0.85rem', backgroundColor: '#e2e8f0', padding: '2px 8px', borderRadius: '4px', width: 'fit-content', fontWeight: '700' }}>
                                                                            Piso y Depto: {delivery.displayFloorDept}
                                                                        </strong>
                                                                    )}
                                                                </span>
                                                                {String(delivery.client || '').trim().toLowerCase() === 'sfdc-argentina' && (() => {
                                                                    const point = delivery.deliveryInfo?.officeDropoffPoint || delivery.logistics?.deliveryInfo?.officeDropoffPoint || '';
                                                                    if (point === 'techbar') {
                                                                        return (
                                                                            <span
                                                                                onClick={(e) => e.stopPropagation()}
                                                                                title="Techbar (Mesa de Ayuda)"
                                                                                aria-label="Techbar"
                                                                                style={{
                                                                                    display: 'inline-flex',
                                                                                    alignItems: 'center',
                                                                                    justifyContent: 'center',
                                                                                    width: '32px',
                                                                                    height: '32px',
                                                                                    borderRadius: '10px',
                                                                                    backgroundColor: '#f3e8ff',
                                                                                    color: '#7c3aed',
                                                                                    border: '1.5px solid #c4b5fd',
                                                                                    flexShrink: 0
                                                                                }}
                                                                            >
                                                                                <Headset size={18} />
                                                                            </span>
                                                                        );
                                                                    }
                                                                    if (point === 'recepcion') {
                                                                        return (
                                                                            <span
                                                                                onClick={(e) => e.stopPropagation()}
                                                                                title="Recepción / Oficina"
                                                                                aria-label="Recepción / Oficina"
                                                                                style={{
                                                                                    display: 'inline-flex',
                                                                                    alignItems: 'center',
                                                                                    justifyContent: 'center',
                                                                                    width: '32px',
                                                                                    height: '32px',
                                                                                    borderRadius: '10px',
                                                                                    backgroundColor: '#fef3c7',
                                                                                    color: '#b45309',
                                                                                    border: '1.5px solid #fcd34d',
                                                                                    flexShrink: 0
                                                                                }}
                                                                            >
                                                                                <Building2 size={18} />
                                                                            </span>
                                                                        );
                                                                    }
                                                                    return null;
                                                                })()}
                                                            </div>

                                                            {delivery.displayAddress && delivery.displayAddress !== 'Sin dirección' && (
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.35rem', marginLeft: '1.6rem' }}>
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            navigateToAddress(delivery.displayAddress, 'google');
                                                                        }}
                                                                        style={{
                                                                            display: 'inline-flex',
                                                                            alignItems: 'center',
                                                                            gap: '4px',
                                                                            fontSize: '0.72rem',
                                                                            fontWeight: 700,
                                                                            padding: '2px 8px',
                                                                            borderRadius: '6px',
                                                                            backgroundColor: 'rgba(37, 99, 235, 0.08)',
                                                                            color: '#1d4ed8',
                                                                            border: '1px solid rgba(37, 99, 235, 0.25)',
                                                                            cursor: 'pointer'
                                                                        }}
                                                                        className="hover-scale"
                                                                        title="Iniciar navegación GPS en Google Maps"
                                                                    >
                                                                        <Navigation size={11} />
                                                                        <span>Navegar GPS</span>
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            navigateToAddress(delivery.displayAddress, 'waze');
                                                                        }}
                                                                        style={{
                                                                            display: 'inline-flex',
                                                                            alignItems: 'center',
                                                                            gap: '4px',
                                                                            fontSize: '0.72rem',
                                                                            fontWeight: 700,
                                                                            padding: '2px 8px',
                                                                            borderRadius: '6px',
                                                                            backgroundColor: 'rgba(16, 185, 129, 0.08)',
                                                                            color: '#059669',
                                                                            border: '1px solid rgba(16, 185, 129, 0.25)',
                                                                            cursor: 'pointer'
                                                                        }}
                                                                        className="hover-scale"
                                                                        title="Navegar en Waze"
                                                                    >
                                                                        <span>Waze</span>
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </div>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', color: 'var(--text-main)', fontSize: '0.95rem', fontWeight: 600, marginTop: '0.2rem', flexWrap: 'wrap' }}>
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                                <Calendar size={16} />
                                                                {delivery.displayDate || 'No definida'}
                                                            </div>
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                                <Clock size={16} />
                                                                Turno: {delivery.timeSlot || 'AM'}
                                                            </div>
                                                            {delivery.displayPhone && delivery.displayPhone !== 'Sin teléfono' && (
                                                                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', rowGap: '0.4rem' }}>
                                                                    <a 
                                                                        href={`tel:${delivery.displayPhone}`}
                                                                        style={{ 
                                                                            display: 'flex', 
                                                                            alignItems: 'center', 
                                                                            gap: '0.4rem', 
                                                                            color: 'var(--primary-color)',
                                                                            textDecoration: 'none',
                                                                            fontWeight: 700
                                                                        }}
                                                                    >
                                                                        <div style={{ width: '18px', height: '18px', background: 'var(--primary-color)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
                                                                            <span style={{ fontSize: '10px' }}>📞</span>
                                                                        </div>
                                                                        {delivery.displayPhone}
                                                                    </a>
                                                                    <a 
                                                                        href={getWhatsAppLink(delivery.displayPhone)}
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        style={{ 
                                                                            display: 'flex', 
                                                                            alignItems: 'center', 
                                                                            justifyContent: 'center',
                                                                            width: '24px', 
                                                                            height: '24px', 
                                                                            background: '#25D366', 
                                                                            borderRadius: '50%', 
                                                                            color: 'white',
                                                                            textDecoration: 'none',
                                                                            marginLeft: '0.6rem',
                                                                            boxShadow: '0 2px 5px rgba(0,0,0,0.1)',
                                                                            transition: 'transform 0.2s ease',
                                                                            cursor: 'pointer'
                                                                        }}
                                                                        className="hover-scale"
                                                                        title="Enviar WhatsApp"
                                                                        onClick={(e) => e.stopPropagation()}
                                                                    >
                                                                        <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
                                                                            <path d="M12.004 2c-5.518 0-9.996 4.477-9.996 9.996 0 1.763.46 3.479 1.337 4.996L2 22l5.144-1.35c1.47.8 3.119 1.22 4.86 1.22 5.518 0 9.996-4.477 9.996-9.996 0-5.518-4.477-9.996-9.996-9.996zm6.398 14.288c-.252.712-1.252 1.3-1.724 1.393-.42.083-.967.149-2.766-.596-2.298-.952-3.778-3.29-3.892-3.443-.115-.152-.934-1.242-.934-2.37 0-1.127.591-1.681.802-1.905.21-.224.458-.28.61-.28h.439c.143 0 .334-.052.52.4.191.463.649 1.583.706 1.698.057.115.095.248.019.4-.076.152-.115.248-.229.382-.115.133-.242.297-.344.4-.115.115-.236.242-.102.473.134.23 1.05 1.737 2.25 2.808 1.157 1.031 2.133 1.35 2.438 1.503.305.152.48.133.659-.076.178-.21.763-.888.966-1.194.204-.305.407-.257.687-.152.28.105 1.776.837 2.082.99.306.153.51.229.585.353.076.124.076.721-.176 1.433z"/>
                                                                        </svg>
                                                                    </a>
                                                                    <a
                                                                        href={getWhatsAppLink(delivery.displayPhone, buildOnMyWayMessage(delivery))}
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        onClick={(e) => e.stopPropagation()}
                                                                        style={{
                                                                            display: 'inline-flex',
                                                                            alignItems: 'center',
                                                                            gap: '0.35rem',
                                                                            padding: '4px 10px',
                                                                            borderRadius: '999px',
                                                                            background: '#16a34a',
                                                                            color: '#ffffff',
                                                                            fontSize: '0.73rem',
                                                                            fontWeight: 700,
                                                                            textDecoration: 'none',
                                                                            marginLeft: '0.5rem',
                                                                            boxShadow: '0 2px 5px rgba(22, 163, 74, 0.25)',
                                                                            whiteSpace: 'nowrap',
                                                                            cursor: 'pointer'
                                                                        }}
                                                                        className="hover-scale"
                                                                        title="Avisar por WhatsApp que vas en camino"
                                                                    >
                                                                        <Truck size={13} /> Voy en camino
                                                                    </a>
                                                                </div>
                                                            )}
                                                            <div style={{ marginTop: '0.35rem' }}>
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        setCoordDelivery(delivery);
                                                                    }}
                                                                    style={{
                                                                        display: 'inline-flex',
                                                                        alignItems: 'center',
                                                                        gap: '0.4rem',
                                                                        padding: '5px 10px',
                                                                        borderRadius: '8px',
                                                                        border: 'none',
                                                                        background: '#0284c7',
                                                                        color: '#ffffff',
                                                                        fontSize: '0.75rem',
                                                                        fontWeight: 700,
                                                                        cursor: 'pointer'
                                                                    }}
                                                                    title="Generar mensaje de coordinación para WhatsApp o Slack"
                                                                >
                                                                    <MessageSquare size={13} /> Mensaje de Coordinación
                                                                </button>
                                                            </div>
                                                        </div>

                                                        {/* Listado de Items en la Tarjeta */}
                                                        <div style={{ 
                                                            marginTop: '0.75rem', 
                                                            padding: '0.6rem', 
                                                            background: 'rgba(0,0,0,0.03)', 
                                                            borderRadius: '8px',
                                                            borderLeft: `3px solid ${dayColor}`
                                                        }}>
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                                                                <div style={{ fontSize: '0.65rem', fontWeight: 800, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                                                    Contenido
                                                                </div>
                                                                <div style={{ 
                                                                    fontSize: '0.7rem', 
                                                                    fontWeight: 900, 
                                                                    color: getOperationType(delivery).color,
                                                                    backgroundColor: `${getOperationType(delivery).color}15`,
                                                                    padding: '2px 8px',
                                                                    borderRadius: '4px',
                                                                    border: `1px solid ${getOperationType(delivery).color}44`
                                                                }}>
                                                                    {getOperationType(delivery).icon} {getOperationType(delivery).label}
                                                                </div>
                                                            </div>
                                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                                                {getDevicesList(delivery).map((item, idx) => (
                                                                    <div key={idx} style={{ fontSize: '0.8rem', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                                        <div style={{ width: '4px', height: '4px', backgroundColor: dayColor, borderRadius: '50%', flexShrink: 0 }}></div>
                                                                        {item}
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex-mobile-column" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'flex-end', width: '100%', maxWidth: '200px' }}>
                                                    {delivery.displayStatus !== 'Entregado' && (
                                                        <Button 
                                                            icon={CheckCircle2}
                                                            onClick={() => {
                                                                setSelectedDelivery(delivery);
                                                                setIsDeliveryModalOpen(true);
                                                                
                                                                const today = new Date();
                                                                const year = today.getFullYear();
                                                                const month = String(today.getMonth() + 1).padStart(2, '0');
                                                                const day = String(today.getDate()).padStart(2, '0');
                                                                const localDateStr = `${year}-${month}-${day}`;
                                                                const hours = String(today.getHours()).padStart(2, '0');
                                                                const minutes = String(today.getMinutes()).padStart(2, '0');
                                                                const localTimeStr = `${hours}:${minutes}`;

                                                                setDeliveryForm(prev => ({
                                                                    ...prev,
                                                                    receivedBy: delivery.requester || '',
                                                                    dni: '',
                                                                    notes: '',
                                                                    deliveredDate: localDateStr,
                                                                    actualTime: localTimeStr
                                                                }));
                                                            }}
                                                            style={{ padding: '0.75rem 1.5rem', fontSize: '1rem', width: '100%', backgroundColor: dayColor, borderColor: dayColor }}
                                                        >
                                                            REGISTRAR
                                                        </Button>
                                                    )}

                                                    <div style={{ display: 'flex', flexDirection: 'row', gap: '10px', alignItems: 'center', justifyContent: 'flex-end', width: '100%' }}>
                                                        <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase' }}>
                                                            Orden de Visita:
                                                        </label>
                                                        {editingOrderId === (delivery.taskId || delivery.id) ? (
                                                            <input
                                                                type="number"
                                                                autoFocus
                                                                value={editOrderValue}
                                                                onChange={(e) => setEditOrderValue(e.target.value)}
                                                                onBlur={() => {
                                                                    handleUpdateOrder(delivery, editOrderValue);
                                                                    setEditingOrderId(null);
                                                                }}
                                                                onKeyDown={(e) => {
                                                                    if (e.key === 'Enter') {
                                                                        handleUpdateOrder(delivery, editOrderValue);
                                                                        setEditingOrderId(null);
                                                                    }
                                                                }}
                                                                style={{
                                                                    width: '45px',
                                                                    height: '45px',
                                                                    backgroundColor: 'white',
                                                                    border: `2px solid ${dayColor}`,
                                                                    borderRadius: '50%',
                                                                    textAlign: 'center',
                                                                    fontWeight: 800,
                                                                    fontSize: '1.2rem',
                                                                    color: dayColor,
                                                                    outline: 'none',
                                                                    boxShadow: `0 4px 10px ${dayColor}44`
                                                                }}
                                                            />
                                                        ) : (
                                                            <div 
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setEditingOrderId(delivery.taskId || delivery.id);
                                                                    setEditOrderValue(String(delivery.deliveryOrder || 0));
                                                                }}
                                                                style={{ 
                                                                    width: '45px', 
                                                                    height: '45px', 
                                                                    display: 'flex', 
                                                                    alignItems: 'center', 
                                                                    justifyContent: 'center', 
                                                                    backgroundColor: dayColor, 
                                                                    borderRadius: '50%', 
                                                                    color: 'white', 
                                                                    fontWeight: 800,
                                                                    fontSize: '1.2rem',
                                                                    cursor: 'pointer',
                                                                    boxShadow: `0 4px 10px ${dayColor}44`,
                                                                    transition: 'transform 0.2s ease'
                                                                }}
                                                                onMouseOver={(e) => e.currentTarget.style.transform = 'scale(1.1)'}
                                                                onMouseOut={(e) => e.currentTarget.style.transform = 'scale(1)'}
                                                            >
                                                                {delivery.deliveryOrder || 0}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </Card>
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Modal de Registro de Entrega */}
            {/* disableOutsideClick: evita que el modal se cierre al tocar
                el banner de descarga del PDF en dispositivos mobile */}
            <Modal
                isOpen={isDeliveryModalOpen}
                onClose={() => setIsDeliveryModalOpen(false)}
                title={`Registro de Entrega/Recupero: #${selectedDelivery?.displayId}`}
                disableOutsideClick={true}
            >
                <form onSubmit={handleDeliverySubmit}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        {/* Nombre del Destinatario/Requester */}
                        {selectedDelivery?.requester && (
                            <div style={{ 
                                display: 'flex', 
                                alignItems: 'center', 
                                gap: '0.5rem',
                                color: 'var(--accent-primary)',
                                fontWeight: 700,
                                fontSize: '1.1rem',
                                padding: '0.2rem 0.5rem'
                            }}>
                                <User size={18} />
                                {selectedDelivery.requester}
                            </div>
                        )}

                        {/* Fecha y Hora Editable */}
                        <div style={{ 
                            background: 'var(--surface-active)', 
                            borderRadius: 'var(--radius-md)', 
                            padding: '0.75rem',
                            border: '1px solid var(--border)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '1rem'
                        }}>
                            <div style={{ flex: 1 }}>
                                <label htmlFor="deliveredDate" style={{ fontSize: '0.7rem', textTransform: 'uppercase', fontWeight: 800, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>Día de Operación</label>
                                <input
                                    id="deliveredDate"
                                    type="date"
                                    value={deliveryForm.deliveredDate}
                                    onChange={(e) => setDeliveryForm({ ...deliveryForm, deliveredDate: e.target.value })}
                                    style={{
                                        fontWeight: 700,
                                        fontSize: '0.95rem',
                                        border: '1px solid var(--border)',
                                        borderRadius: 'var(--radius-sm)',
                                        background: 'var(--surface-main)',
                                        color: 'var(--text-main)',
                                        padding: '6px 10px',
                                        width: '100%',
                                        boxSizing: 'border-box',
                                        fontFamily: 'inherit'
                                    }}
                                    required
                                />
                            </div>
                            <div style={{ flex: 1 }}>
                                <label htmlFor="actualTime" style={{ fontSize: '0.7rem', textTransform: 'uppercase', fontWeight: 800, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px', textAlign: 'right' }}>Hora de Registro</label>
                                <input
                                    id="actualTime"
                                    type="time"
                                    value={deliveryForm.actualTime}
                                    onChange={(e) => setDeliveryForm({ ...deliveryForm, actualTime: e.target.value })}
                                    style={{
                                        fontWeight: 700,
                                        fontSize: '0.95rem',
                                        border: '1px solid var(--border)',
                                        borderRadius: 'var(--radius-sm)',
                                        background: 'var(--surface-main)',
                                        color: 'var(--text-main)',
                                        padding: '6px 10px',
                                        width: '100%',
                                        boxSizing: 'border-box',
                                        textAlign: 'right',
                                        fontFamily: 'inherit'
                                    }}
                                    required
                                />
                            </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)' }}>Recibido por (Nombre Completo)</label>
                            <input
                                type="text"
                                value={deliveryForm.receivedBy}
                                onChange={(e) => setDeliveryForm({ ...deliveryForm, receivedBy: e.target.value })}
                                style={{
                                    padding: '0.75rem',
                                    borderRadius: 'var(--radius-sm)',
                                    border: '1px solid var(--border)',
                                    background: 'var(--surface-main)',
                                    color: 'var(--text-main)',
                                    fontSize: '0.95rem'
                                }}
                                placeholder="Ej: Juan Pérez"
                                required
                            />
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)' }}>DNI / Identificación</label>
                            <input
                                type="text"
                                value={deliveryForm.dni}
                                onChange={(e) => setDeliveryForm({ ...deliveryForm, dni: e.target.value })}
                                style={{
                                    padding: '0.75rem',
                                    borderRadius: 'var(--radius-sm)',
                                    border: '1px solid var(--border)',
                                    background: 'var(--surface-main)',
                                    color: 'var(--text-main)',
                                    fontSize: '0.95rem'
                                }}
                                placeholder="Ej: 12.345.678"
                                required
                            />
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)' }}>Notas adicionales</label>
                            <textarea
                                value={deliveryForm.notes}
                                onChange={(e) => setDeliveryForm({ ...deliveryForm, notes: e.target.value })}
                                style={{
                                    padding: '0.75rem',
                                    borderRadius: 'var(--radius-sm)',
                                    border: '1px solid var(--border)',
                                    background: 'var(--surface-main)',
                                    color: 'var(--text-main)',
                                    fontSize: '0.95rem',
                                    minHeight: '80px',
                                    resize: 'vertical'
                                }}
                                placeholder="Cualquier observación relevante sobre la entrega..."
                            />
                        </div>

                        {/* Registro Fotográfico (Opcional) */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.5rem' }}>
                            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)' }}>Fotografía de Estado (Opcional)</label>
                            <input 
                                type="file" 
                                accept="image/*" 
                                capture="environment" 
                                ref={cameraInputRef} 
                                onChange={handlePhotoCapture} 
                                style={{ display: 'none' }} 
                            />
                            {deliveryForm.photoUrl ? (
                                <div style={{ position: 'relative', width: '100%', height: '160px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', overflow: 'hidden' }}>
                                    <img 
                                        src={deliveryForm.photoUrl} 
                                        alt="Foto de estado" 
                                        style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setDeliveryForm(prev => ({ ...prev, photoUrl: null }))}
                                        style={{
                                            position: 'absolute',
                                            top: '8px',
                                            right: '8px',
                                            backgroundColor: '#ef4444',
                                            color: 'white',
                                            border: 'none',
                                            borderRadius: '50%',
                                            width: '28px',
                                            height: '28px',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            cursor: 'pointer',
                                            fontSize: '16px',
                                            fontWeight: 'bold',
                                            boxShadow: '0 2px 8px rgba(0,0,0,0.3)'
                                        }}
                                        title="Eliminar foto"
                                    >
                                        ✕
                                    </button>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => cameraInputRef.current?.click()}
                                    disabled={isUploadingPhoto}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: '0.5rem',
                                        padding: '0.75rem',
                                        border: '1px dashed var(--border)',
                                        backgroundColor: 'var(--surface-active)',
                                        color: 'var(--text-main)',
                                        borderRadius: 'var(--radius-sm)',
                                        cursor: 'pointer',
                                        fontWeight: 600,
                                        fontSize: '0.9rem',
                                        width: '100%',
                                        transition: 'all 0.2s'
                                    }}
                                >
                                    {isUploadingPhoto ? (
                                        <>
                                            <Loader2 size={18} className="animate-spin" />
                                            <span>Subiendo fotografía...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Camera size={18} />
                                            <span>Tomar Foto del Estado</span>
                                        </>
                                    )}
                                </button>
                            )}
                        </div>

                        {/* Firma Digital (Opcional) */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.5rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)' }}>
                                    Firma Digital
                                </label>
                                {hasDeliverySignature && (
                                    <button
                                        type="button"
                                        onClick={clearDeliverySignature}
                                        style={{ 
                                            display: 'flex', 
                                            alignItems: 'center', 
                                            gap: '4px', 
                                            background: 'none', 
                                            border: '1px solid var(--border)', 
                                            borderRadius: '6px', 
                                            padding: '2px 8px', 
                                            cursor: 'pointer', 
                                            fontSize: '0.75rem', 
                                            color: 'var(--text-secondary)' 
                                        }}
                                    >
                                        <XIcon size={12} /> Borrar
                                    </button>
                                )}
                            </div>
                            <div style={{ border: `2px solid ${hasDeliverySignature ? '#10b981' : 'var(--border)'}`, borderRadius: '8px', overflow: 'hidden', background: 'white', touchAction: 'none' }}>
                                <canvas
                                    ref={deliverySignatureCanvasRef}
                                    width={500}
                                    height={150}
                                    style={{ width: '100%', height: '120px', display: 'block', cursor: 'crosshair' }}
                                    onMouseDown={handleDeliverySignatureStart}
                                    onMouseMove={handleDeliverySignatureMove}
                                    onMouseUp={handleDeliverySignatureEnd}
                                    onMouseLeave={handleDeliverySignatureEnd}
                                    onTouchStart={handleDeliverySignatureStart}
                                    onTouchMove={handleDeliverySignatureMove}
                                    onTouchEnd={handleDeliverySignatureEnd}
                                />
                            </div>
                            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: '0' }}>
                                {hasDeliverySignature ? '✅ Firma capturada' : 'Firme en el recuadro con el dedo o el mouse'}
                            </p>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '1.5rem' }}>
                            <div style={{ display: 'flex', gap: '1rem' }}>
                                <Button 
                                    type="button" 
                                    variant="secondary" 
                                    onClick={() => setIsDeliveryModalOpen(false)} 
                                    style={{ flex: 1 }}
                                >
                                    CANCELAR
                                </Button>
                                <Button 
                                    type="submit" 
                                    icon={isSubmitting ? Loader2 : CheckCircle2} 
                                    disabled={isSubmitting}
                                    style={{ flex: 1 }}
                                    className={isSubmitting ? "animate-pulse" : ""}
                                >
                                    {isSubmitting ? 'REGISTRANDO...' : 'CONFIRMAR ENTREGA'}
                                </Button>
                            </div>
                        </div>
                    </div>
                </form>
            </Modal>

            {/* Modal de Prompt de Descarga de PDF */}
            <Modal
                isOpen={showDownloadPrompt}
                onClose={() => setShowDownloadPrompt(false)}
                title="Entrega Registrada con Éxito"
            >
                <div style={{ textAlign: 'center', padding: '1rem' }}>
                    <CheckCircle2 size={48} style={{ color: '#10b981', margin: '0 auto 1rem' }} />
                    <h3 style={{ fontSize: '1.2rem', marginBottom: '1rem' }}>La entrega se guardó correctamente.</h3>
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>¿Desea descargar el Remito PDF?</p>
                    
                    <div style={{ display: 'flex', gap: '1rem', flexDirection: 'column' }}>
                        <Button 
                            type="button" 
                            onClick={() => {
                                if (completedDeliveryForPdf) {
                                    const { delivery, form } = completedDeliveryForPdf;
                                    // 1. Normalizar activos de hardware
                                    let associatedAssets = [];
                                    if (delivery.taskAssets && delivery.taskAssets.length > 0) {
                                        associatedAssets = delivery.taskAssets;
                                    } else if (delivery.associatedAssets && delivery.associatedAssets.length > 0) {
                                        associatedAssets = delivery.associatedAssets;
                                    } else if (delivery.assetInfo?.serial) {
                                        associatedAssets = [{
                                            serial: delivery.assetInfo.serial,
                                            type: delivery.assetInfo.model || 'Hardware',
                                            name: delivery.assetInfo.name || '-'
                                        }];
                                    }

                                    // 2. Normalizar accesorios
                                    const mappedAccessories = {};
                                    if (Array.isArray(delivery.taskAccessories)) {
                                        delivery.taskAccessories.forEach(acc => {
                                            const name = typeof acc === 'string' ? acc : (acc.name || acc);
                                            if (name === 'Mochila Técnica' || name === 'backpack') mappedAccessories.backpack = true;
                                            else if (name === 'Filtro de Pantalla' || name === 'screenFilter') mappedAccessories.screenFilter = true;
                                            else if (name === 'Mouse Óptico' || name === 'mouse') mappedAccessories.mouse = true;
                                            else if (name === 'Teclado USB' || name === 'keyboard') mappedAccessories.keyboard = true;
                                            else if (name === 'Auriculares con Micrófono' || name === 'headset') mappedAccessories.headset = true;
                                            else if (name === 'Cargador Original' || name === 'charger') mappedAccessories.charger = true;
                                            else if (name) mappedAccessories[name] = true;
                                        });
                                    } else if (delivery.taskAccessories && typeof delivery.taskAccessories === 'object') {
                                        Object.assign(mappedAccessories, delivery.taskAccessories);
                                    } else {
                                        Object.assign(mappedAccessories, delivery.accessories || {});
                                    }

                                    // 3. Normalizar Yubikeys
                                    const mappedYubikeys = (delivery.taskYubikeys && delivery.taskYubikeys.length > 0
                                        ? delivery.taskYubikeys
                                        : delivery.yubikeys || []
                                    ).map(yk => ({
                                        serial: typeof yk === 'string' ? yk : yk.serial,
                                        type: (typeof yk === 'object' && yk?.type) || delivery.logistics?.type || 'Entrega'
                                    }));

                                    // 4. Crear ticket virtual compatible
                                    const virtualTicket = {
                                        ...delivery,
                                        subject: delivery.displaySubject || delivery.subject,
                                        caseNumber: delivery.caseNumber || delivery.case_number || (delivery.taskId ? delivery.displayId : ''),
                                        associatedAssets,
                                        accessories: mappedAccessories,
                                        yubikeys: mappedYubikeys,
                                        logistics: {
                                            ...(delivery.logistics || {}),
                                            trackingNumber: delivery.trackingNumber || delivery.tracking_number || delivery.logistics?.trackingNumber || delivery.logistics?.tracking_number || ''
                                        }
                                    };

                                    const deliveredAtTime = (() => {
                                        if (form.deliveredDate && form.actualTime) {
                                            const [yr, mo, dy] = form.deliveredDate.split('-').map(Number);
                                            const [hr, mn] = form.actualTime.split(':').map(Number);
                                            const localDateObj = new Date(yr, mo - 1, dy, hr, mn);
                                            if (!isNaN(localDateObj.getTime())) {
                                                return localDateObj.toISOString();
                                            }
                                        }
                                        return new Date().toISOString();
                                    })();

                                    setTimeout(() => {
                                        generateTicketPDF(virtualTicket, assets, {
                                            receivedBy: form.receivedBy,
                                            dni: form.dni,
                                            notes: form.notes,
                                            actualTime: form.actualTime || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                                            deliveredAt: deliveredAtTime,
                                            signatureDataUrl: form.signatureDataUrl || null
                                        }, 'download');
                                    }, 0);
                                }
                                setShowDownloadPrompt(false);
                            }}
                            icon={Download}
                            style={{ 
                                padding: '0.75rem 1.5rem', 
                                fontSize: '1rem', 
                                backgroundColor: '#25D366', 
                                borderColor: '#25D366',
                                color: 'white',
                                fontWeight: 'bold',
                                boxShadow: '0 4px 12px rgba(37, 211, 102, 0.2)'
                            }}
                        >
                            SÍ, DESCARGAR PDF
                        </Button>
                        <Button 
                            type="button" 
                            variant="primary" 
                            onClick={() => {
                                if (completedDeliveryForPdf) {
                                    const { delivery, form } = completedDeliveryForPdf;
                                    
                                    let associatedAssets = [];
                                    if (delivery.taskAssets && delivery.taskAssets.length > 0) {
                                        associatedAssets = delivery.taskAssets;
                                    } else if (delivery.associatedAssets && delivery.associatedAssets.length > 0) {
                                        associatedAssets = delivery.associatedAssets;
                                    } else if (delivery.assetInfo?.serial) {
                                        associatedAssets = [{
                                            serial: delivery.assetInfo.serial,
                                            type: delivery.assetInfo.model || 'Hardware',
                                            name: delivery.assetInfo.name || '-'
                                        }];
                                    }

                                    const mappedAccessories = {};
                                    if (Array.isArray(delivery.taskAccessories)) {
                                        delivery.taskAccessories.forEach(acc => {
                                            const name = typeof acc === 'string' ? acc : (acc.name || acc);
                                            if (name === 'Mochila Técnica' || name === 'backpack') mappedAccessories.backpack = true;
                                            else if (name === 'Filtro de Pantalla' || name === 'screenFilter') mappedAccessories.screenFilter = true;
                                            else if (name === 'Mouse Óptico' || name === 'mouse') mappedAccessories.mouse = true;
                                            else if (name === 'Teclado USB' || name === 'keyboard') mappedAccessories.keyboard = true;
                                            else if (name === 'Auriculares con Micrófono' || name === 'headset') mappedAccessories.headset = true;
                                            else if (name === 'Cargador Original' || name === 'charger') mappedAccessories.charger = true;
                                            else if (name) mappedAccessories[name] = true;
                                        });
                                    } else if (delivery.taskAccessories && typeof delivery.taskAccessories === 'object') {
                                        Object.assign(mappedAccessories, delivery.taskAccessories);
                                    } else {
                                        Object.assign(mappedAccessories, delivery.accessories || {});
                                    }

                                    const mappedYubikeys = (delivery.taskYubikeys && delivery.taskYubikeys.length > 0
                                        ? delivery.taskYubikeys
                                        : delivery.yubikeys || []
                                    ).map(yk => ({
                                        serial: typeof yk === 'string' ? yk : yk.serial,
                                        type: (typeof yk === 'object' && yk?.type) || delivery.logistics?.type || 'Entrega'
                                    }));

                                    const virtualTicket = {
                                        ...delivery,
                                        subject: delivery.displaySubject || delivery.subject,
                                        caseNumber: delivery.caseNumber || delivery.case_number || (delivery.taskId ? delivery.displayId : ''),
                                        associatedAssets,
                                        accessories: mappedAccessories,
                                        yubikeys: mappedYubikeys,
                                        logistics: {
                                            ...(delivery.logistics || {}),
                                            trackingNumber: delivery.trackingNumber || delivery.tracking_number || delivery.logistics?.trackingNumber || delivery.logistics?.tracking_number || ''
                                        }
                                    };

                                    const deliveredAtTime = (() => {
                                        if (form.deliveredDate && form.actualTime) {
                                            const [yr, mo, dy] = form.deliveredDate.split('-').map(Number);
                                            const [hr, mn] = form.actualTime.split(':').map(Number);
                                            const localDateObj = new Date(yr, mo - 1, dy, hr, mn);
                                            if (!isNaN(localDateObj.getTime())) {
                                                return localDateObj.toISOString();
                                            }
                                        }
                                        return new Date().toISOString();
                                    })();

                                    setTimeout(() => {
                                        generateTicketPDF(virtualTicket, assets, {
                                            receivedBy: form.receivedBy,
                                            dni: form.dni,
                                            notes: form.notes,
                                            actualTime: form.actualTime || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                                            deliveredAt: deliveredAtTime,
                                            signatureDataUrl: form.signatureDataUrl || null
                                        }, 'share');
                                    }, 0);
                                }
                                setShowDownloadPrompt(false);
                            }}
                            icon={Share2}
                            style={{ 
                                padding: '0.75rem 1.5rem', 
                                fontSize: '1rem', 
                                backgroundColor: '#25D366', 
                                borderColor: '#25D366',
                                color: 'white',
                                fontWeight: 'bold',
                                boxShadow: '0 4px 12px rgba(37, 211, 102, 0.2)'
                            }}
                        >
                            COMPARTIR
                        </Button>
                        <Button 
                            type="button" 
                            variant="secondary" 
                            onClick={() => setShowDownloadPrompt(false)}
                            style={{ padding: '0.75rem 1.5rem', fontSize: '1rem' }}
                        >
                            NO, CERRAR
                        </Button>
                    </div>
                </div>
            </Modal>

            {/* QR Scanner Modal */}
            <QRScannerModal 
                isOpen={isScannerOpen}
                onClose={() => setIsScannerOpen(false)}
                onScanSuccess={handleScanSuccess}
            />

            {/* Toast Notification */}
            {toast.show && (
                <div style={{
                    position: 'fixed',
                    bottom: '2rem',
                    right: '2rem',
                    backgroundColor: toast.type === 'success' ? '#10b981' : '#ef4444',
                    color: 'white',
                    padding: '1rem 1.5rem',
                    borderRadius: 'var(--radius-md)',
                    boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
                    zIndex: 2000,
                    animation: 'fadeIn 0.3s ease-out',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    fontWeight: 600,
                    fontSize: '0.9rem'
                }}>
                    {toast.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                    {toast.message}
                </div>
            )}

            {/* ── Floating Button: Recibí un Dispositivo ─────────────────── */}
            <button
                onClick={() => {
                    setReturnForm({ deliveredByName: '', serial: '', deviceType: 'Laptop', notes: '' });
                    clearSignature();
                    setIsReturnModalOpen(true);
                }}
                title="Recibí un Dispositivo"
                style={{
                    position: 'fixed',
                    bottom: '2rem',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    zIndex: 1500,
                    background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                    color: 'white',
                    border: 'none',
                    borderRadius: '50%',
                    width: '3.5rem',
                    height: '3.5rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 8px 24px rgba(217,119,6,0.45)',
                    cursor: 'pointer',
                    transition: 'transform 0.15s, box-shadow 0.15s'
                }}
                onMouseEnter={e => { e.currentTarget.style.transform = 'translateX(-50%) scale(1.1)'; e.currentTarget.style.boxShadow = '0 12px 32px rgba(217,119,6,0.55)'; }}
                onMouseLeave={e => { e.currentTarget.style.transform = 'translateX(-50%) scale(1)'; e.currentTarget.style.boxShadow = '0 8px 24px rgba(217,119,6,0.45)'; }}
            >
                <PackagePlus size={26} strokeWidth={2.5} />
            </button>

            {/* ── Modal: Registrar Recepción de Activo ───────────────────── */}
            <Modal
                isOpen={isReturnModalOpen}
                onClose={() => setIsReturnModalOpen(false)}
                title="📦 Registrar Recepción de Dispositivo"
                disableOutsideClick={true}
            >
                <form onSubmit={handleReturnSubmit}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

                        {/* Info banner */}
                        <div style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: '8px', padding: '0.75rem 1rem', fontSize: '0.85rem', color: '#92400e' }}>
                            ⚠️ Al confirmar se agregará el caso asociado al servicio seleccionado y se descargará el remito.
                        </div>

                        {/* Selección del Servicio / Ticket Principal */}
                        <div>
                            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.4rem', color: 'var(--text-secondary)' }}>
                                Asociar a Servicio / Ticket *
                            </label>
                            <select
                                className="form-select"
                                value={returnForm.targetTicketId || (myAssignedDeliveries.length > 0 ? myAssignedDeliveries[0].id : '')}
                                onChange={e => setReturnForm(p => ({ ...p, targetTicketId: e.target.value }))}
                                style={{ width: '100%', padding: '0.65rem 0.9rem', fontSize: '0.95rem' }}
                            >
                                {myAssignedDeliveries.map(d => (
                                    <option key={d.id} value={d.id}>
                                        [{d.displayId}] {d.requester ? `${d.requester} - ` : ''}{d.displaySubject || d.subject}
                                    </option>
                                ))}
                                <option value="NEW_STANDALONE">➕ Crear como servicio independiente</option>
                            </select>
                        </div>

                        {/* Quien entrega */}
                        <div>
                            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.4rem', color: 'var(--text-secondary)' }}>
                                Nombre de quien entrega el dispositivo *
                            </label>
                            <input
                                type="text"
                                placeholder="Nombre completo"
                                value={returnForm.deliveredByName}
                                onChange={e => setReturnForm(p => ({ ...p, deliveredByName: e.target.value }))}
                                required
                                style={{ width: '100%', padding: '0.65rem 0.9rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--background)', color: 'var(--text-main)', fontSize: '0.95rem', boxSizing: 'border-box' }}
                            />
                        </div>

                        {/* Tipo de dispositivo */}
                        <div>
                            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.4rem', color: 'var(--text-secondary)' }}>
                                Tipo de Dispositivo *
                            </label>
                            <select
                                className="form-select"
                                value={returnForm.deviceType}
                                onChange={e => setReturnForm(p => ({ ...p, deviceType: e.target.value }))}
                                style={{ width: '100%', padding: '0.65rem 0.9rem', fontSize: '0.95rem' }}
                            >
                                <option value="Laptop">Laptop</option>
                                <option value="Celular">Celular / Smartphone</option>
                                <option value="Tablet">Tablet</option>
                                    <option value="Modem 4G">Modem 4G</option>
                                <option value="YubiKey">YubiKey</option>
                                <option value="Accesorio">Accesorio</option>
                                <option value="Otro">Otro</option>
                            </select>
                        </div>

                        {/* Número de Serie */}
                        <div>
                            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.4rem', color: 'var(--text-secondary)' }}>
                                Número de Serie (S/N) *
                            </label>
                            <input
                                type="text"
                                placeholder="Ej: C02XY1234ABC"
                                value={returnForm.serial}
                                onChange={e => setReturnForm(p => ({ ...p, serial: e.target.value }))}
                                required
                                style={{ width: '100%', padding: '0.65rem 0.9rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--background)', color: 'var(--text-main)', fontSize: '0.95rem', fontFamily: 'monospace', boxSizing: 'border-box' }}
                            />
                        </div>

                        {/* Observaciones */}
                        <div>
                            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.4rem', color: 'var(--text-secondary)' }}>
                                Observaciones (opcional)
                            </label>
                            <textarea
                                placeholder="Estado del dispositivo, accesorios incluidos, etc."
                                value={returnForm.notes}
                                onChange={e => setReturnForm(p => ({ ...p, notes: e.target.value }))}
                                rows={2}
                                style={{ width: '100%', padding: '0.65rem 0.9rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--background)', color: 'var(--text-main)', fontSize: '0.95rem', resize: 'vertical', boxSizing: 'border-box' }}
                            />
                        </div>

                        {/* Firma Digital */}
                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                                <label style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                                    Firma Digital *
                                </label>
                                {hasSignature && (
                                    <button
                                        type="button"
                                        onClick={clearSignature}
                                        style={{ display: 'flex', alignItems: 'center', gap: '4px', background: 'none', border: '1px solid var(--border)', borderRadius: '6px', padding: '2px 8px', cursor: 'pointer', fontSize: '0.75rem', color: 'var(--text-secondary)' }}
                                    >
                                        <XIcon size={12} /> Borrar
                                    </button>
                                )}
                            </div>
                            <div style={{ border: `2px solid ${hasSignature ? '#10b981' : 'var(--border)'}`, borderRadius: '8px', overflow: 'hidden', background: 'white', touchAction: 'none' }}>
                                <canvas
                                    ref={signatureCanvasRef}
                                    width={500}
                                    height={150}
                                    style={{ width: '100%', height: '120px', display: 'block', cursor: 'crosshair' }}
                                    onMouseDown={handleSignatureStart}
                                    onMouseMove={handleSignatureMove}
                                    onMouseUp={handleSignatureEnd}
                                    onMouseLeave={handleSignatureEnd}
                                    onTouchStart={handleSignatureStart}
                                    onTouchMove={handleSignatureMove}
                                    onTouchEnd={handleSignatureEnd}
                                />
                            </div>
                            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.3rem' }}>
                                {hasSignature ? '✅ Firma capturada' : 'Firme en el recuadro con el dedo o el mouse'}
                            </p>
                        </div>

                        {/* Botones */}
                        <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() => setIsReturnModalOpen(false)}
                                style={{ flex: 1 }}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                icon={isSubmittingReturn ? Loader2 : PackagePlus}
                                disabled={isSubmittingReturn}
                                style={{ flex: 2, background: 'linear-gradient(135deg, #f59e0b, #d97706)', border: 'none' }}
                                className={isSubmittingReturn ? 'animate-pulse' : ''}
                            >
                                {isSubmittingReturn ? 'Registrando...' : 'Confirmar y Generar Remito'}
                            </Button>
                        </div>
                    </div>
                </form>
            </Modal>

            {/* Modal de Tramos de Ruta para Google Maps (>10 paradas) */}
            <Modal
                isOpen={routeExportModal.isOpen}
                onClose={() => setRouteExportModal({ isOpen: false, deliveries: [], title: '' })}
                title={`Exportar ${routeExportModal.title} a Google Maps`}
            >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: '1.4', margin: 0 }}>
                        Tienes <strong>{routeExportModal.deliveries.length} paradas pendientes</strong>. Dado que Google Maps soporta hasta 10 paradas por enlace, la ruta se organizó en los siguientes tramos ordenados:
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        {Array.from({ length: Math.ceil(routeExportModal.deliveries.length / 10) }).map((_, idx) => {
                            const startIdx = idx * 10;
                            const endIdx = Math.min((idx + 1) * 10, routeExportModal.deliveries.length);
                            const chunk = routeExportModal.deliveries.slice(startIdx, endIdx);
                            return (
                                <button
                                    key={idx}
                                    type="button"
                                    onClick={() => {
                                        openGoogleMapsMultiStop(chunk);
                                        showToast(`Abriendo Tramo ${idx + 1} (${chunk.length} paradas) en Google Maps`, 'success');
                                        setRouteExportModal({ isOpen: false, deliveries: [], title: '' });
                                    }}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        padding: '0.85rem 1rem',
                                        borderRadius: '10px',
                                        border: '1px solid var(--border)',
                                        background: 'var(--background)',
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                        transition: 'all 0.2s ease'
                                    }}
                                    className="hover-scale"
                                >
                                    <div>
                                        <div style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--primary-color)' }}>
                                            Tramo {idx + 1}: Paradas {startIdx + 1} a {endIdx} ({chunk.length} paradas)
                                        </div>
                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '3px' }}>
                                            Desde #{chunk[0]?.displayId || chunk[0]?.id} ({chunk[0]?.requester || 'Destino'}) hasta #{chunk[chunk.length - 1]?.displayId || chunk[chunk.length - 1]?.id}
                                        </div>
                                    </div>
                                    <Navigation size={18} style={{ color: 'var(--primary-color)', flexShrink: 0 }} />
                                </button>
                            );
                        })}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                        <Button 
                            variant="secondary" 
                            onClick={() => setRouteExportModal({ isOpen: false, deliveries: [], title: '' })}
                        >
                            Cerrar
                        </Button>
                    </div>
                </div>
            </Modal>

            {/* Optimization Modal */}
            <Modal isOpen={isOptimizationModalOpen} onClose={() => setIsOptimizationModalOpen(false)} title="Optimizar Recorrido">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                    <p style={{ color: 'var(--text-secondary)' }}>
                        Selecciona el punto de partida. El sistema ordenará tus envíos automáticamente calculando la ruta más corta.
                    </p>
                    <div>
                        <select
                            className="form-select"
                            value={optimizationOrigin}
                            onChange={(e) => setOptimizationOrigin(e.target.value)}
                        >
                            <option value="oficina">Oficina (Padre Castiglia 1638, Boulogne)</option>
                            <option value="deposito">Depósito (Fraga 1312, CABA)</option>
                            <option value="gps">Mi Ubicación Actual (GPS)</option>
                        </select>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '1rem' }}>
                        <Button variant="secondary" onClick={() => setIsOptimizationModalOpen(false)} disabled={isOptimizing}>Cancelar</Button>
                        <Button
                            onClick={handleOptimizeRoute}
                            disabled={isOptimizing}
                            icon={isOptimizing ? Loader2 : Route}
                        >
                            {isOptimizing ? 'Calculando...' : 'Optimizar Ahora'}
                        </Button>
                    </div>
                </div>
            </Modal>

            <CoordinationMessageModal
                isOpen={Boolean(coordDelivery)}
                onClose={() => setCoordDelivery(null)}
                ticket={coordModalProps.ticket}
                editedData={coordModalProps.editedData}
                unifiedTasks={coordModalProps.unifiedTasks}
                currentUser={currentUser}
                updateTicket={updateTicket}
            />

            <style jsx>{`
                .hover-underline:hover span {
                    text-decoration: underline;
                }
                .hover-scale {
                    transition: transform 0.2s ease;
                }
                .hover-scale:hover {
                    transform: scale(1.03);
                }
                @keyframes fadeIn {
                    from { opacity: 0; transform: translateY(10px); }
                    to { opacity: 1; transform: translateY(0); }
                }
                @media (max-width: 768px) {
                    .hide-mobile {
                        display: none !important;
                    }
                    .flex-mobile-column {
                        flex-direction: column !important;
                        align-items: stretch !important;
                        max-width: none !important;
                    }
                }
            `}</style>
        </div>
    );
}
