'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useStore } from '@/lib/store';
import { useJsApiLoader } from '@react-google-maps/api';

const libraries = ['places', 'geometry'];

// Helper to identify unconfigured automatic SFDC cases
const isAutoUnconfiguredCase = (task) => {
    const caseNum = task.caseNumber || task.case_number;
    if (!caseNum) return false;
    
    // Check if it's an 8-digit SFDC case number
    const isSFDCCase = /^\d{8}$/.test(String(caseNum).trim());
    if (!isSFDCCase) return false;
    
    // Check if it has no assets, yubikeys, or active accessories
    const hasNoAssets = !task.assets || task.assets.length === 0;
    const hasNoYubikeys = !task.yubikeys || task.yubikeys.length === 0;
    const hasNoAccessories = !task.accessories || !Object.values(task.accessories).some(v => v === true || v === 'true');
    
    const isUnconfigured = !task.method || task.method === 'Sin método' || task.method === 'Pendiente' || 
                           !task.status || task.status === 'No requiere accion' || task.status === 'Pendiente';
    
    return hasNoAssets && hasNoYubikeys && hasNoAccessories && isUnconfigured;
};

export function useTicketDetail() {
    const params = useParams();
    const router = useRouter();
    const { 
        tickets, assets, consumables, users, sfdcCases, yubikeys, 
        addTicket, updateTicket, deleteTicket, addAsset, updateAsset, 
        updateConsumableStock, currentUser,
        logisticsTasks, addLogisticsTask, updateLogisticsTask, deleteLogisticsTask
    } = useStore();

    const [editedData, setEditedData] = useState({});
    const [selectedCaseIndex, setSelectedCaseIndex] = useState(null);
    const ticket = useMemo(() => {
        let found = tickets.find(t => t.id === params.id);
        if (found) return found;

        const paramIdStr = String(params.id).trim();

        // Check if it's a case number in logisticsTasks
        const matchingTask = logisticsTasks.find(lt => String(lt.case_number || lt.caseNumber || '').trim() === paramIdStr);
        if (matchingTask && matchingTask.ticket_id) {
            found = tickets.find(t => t.id === matchingTask.ticket_id);
            if (found) return found;
        }

        // Fallback: Check in legacy associatedCases or main subject
        found = tickets.find(t => {
            const mainCaseMatch = (t.subject || '').match(/SFDC-(\d+)/);
            if (mainCaseMatch && mainCaseMatch[1] === paramIdStr) return true;
            
            const assocCases = t.associatedCases || [];
            return assocCases.some(ac => String(ac.caseNumber || ac.case_number || '').trim() === paramIdStr);
        });
        return found;
    }, [tickets, params.id, logisticsTasks]);
    const ticketTasks = useMemo(() => {
        const tasks = logisticsTasks.filter(t => t.ticket_id === params.id);
        const ticketClient = ticket?.client || ticket?.logistics?.country || 'Argentina';
        return tasks.map(t => ({
            ...t,
            country: t.country || ticketClient
        }));
    }, [logisticsTasks, params.id, ticket]);

    const [showAutoCases, setShowAutoCases] = useState(true);

    // Lista unificada: Mostrar las tareas reales de la base de datos (Casos Consolidados/Manuales) 
    // y los asociados automáticos heredados de la columna JSONB por defecto (showAutoCases = true).
    // Si el usuario desactiva "showAutoCases", se ocultan los automáticos legacy.
    const unifiedTasks = useMemo(() => {
        const baseTasks = ticketTasks || [];
        const legacyCases = (editedData && editedData.associatedCases) || [];
        
        // Deduplicar por caseNumber (evitar duplicar si ya existe en ticketTasks)
        const filteredLegacy = legacyCases.filter(lc => 
            lc && lc.caseNumber && lc.caseNumber !== 'Caso Principal' && 
            !baseTasks.some(rt => String(rt.caseNumber || rt.case_number).trim() === String(lc.caseNumber).trim())
        );

        if (!showAutoCases) {
            // Si showAutoCases es falso, incluimos:
            // 1. Las tareas reales de base de datos que no estén vacías/inactivas.
            // 2. Los casos automáticos/legacy que ya han sido configurados (que no sean AutoUnconfigured).
            const activeBase = baseTasks.filter(t => !isAutoUnconfiguredCase(t));
            const activeLegacy = filteredLegacy.filter(lc => !isAutoUnconfiguredCase(lc));
            
            const tasks = [...activeBase, ...activeLegacy];
            const ticketClient = ticket?.client || ticket?.logistics?.country || 'Argentina';
            return tasks.map(t => ({
                ...t,
                country: t.country || ticketClient
            }));
        }

        // Si showAutoCases es verdadero, mostramos todos (reales y legacy, configurados o no)
        const tasks = [...baseTasks, ...filteredLegacy];
        const ticketClient = ticket?.client || ticket?.logistics?.country || 'Argentina';
        return tasks.map(t => ({
            ...t,
            country: t.country || ticketClient
        }));
    }, [ticketTasks, ticket, showAutoCases, editedData]);

    // Keep selectedCaseIndex locked to the same caseNumber if the list changes/re-orders (e.g. during promotion)
    const lastSelectedCaseNumberRef = useRef(null);
    useEffect(() => {
        const currentTasks = unifiedTasks || [];
        if (selectedCaseIndex !== null && currentTasks[selectedCaseIndex]) {
            lastSelectedCaseNumberRef.current = currentTasks[selectedCaseIndex].caseNumber || currentTasks[selectedCaseIndex].case_number;
        } else if (selectedCaseIndex === null) {
            lastSelectedCaseNumberRef.current = null;
        }
    }, [selectedCaseIndex, unifiedTasks]);

    useEffect(() => {
        if (lastSelectedCaseNumberRef.current !== null) {
            const currentTasks = unifiedTasks || [];
            const newIndex = currentTasks.findIndex(t => 
                String(t.caseNumber || t.case_number || '').trim() === String(lastSelectedCaseNumberRef.current).trim()
            );
            if (newIndex !== -1 && newIndex !== selectedCaseIndex) {
                console.log(`Adjusting selectedCaseIndex from ${selectedCaseIndex} to ${newIndex} to match caseNumber ${lastSelectedCaseNumberRef.current}`);
                setSelectedCaseIndex(newIndex);
            }
        }
    }, [unifiedTasks, selectedCaseIndex]);

    // Auto-select case if URL parameter is a case number
    useEffect(() => {
        if (!params.id || !unifiedTasks || unifiedTasks.length === 0 || selectedCaseIndex !== null) return;

        const paramIdStr = String(params.id).trim();
        // Match 8-digit SFDC case or custom consolidated format (ej: CAS-1201-1358)
        const isCaseNumber = /^\d{8}$/.test(paramIdStr) || /^CAS-\d+-\d+$/i.test(paramIdStr);
        if (isCaseNumber) {
            const idx = unifiedTasks.findIndex(t => 
                String(t.caseNumber || t.case_number || '').trim() === paramIdStr
            );
            if (idx !== -1) {
                console.log(`Auto-selecting case number ${paramIdStr} at index ${idx}`);
                setSelectedCaseIndex(idx);
            }
        }
    }, [params.id, unifiedTasks, selectedCaseIndex]);

    const [editMode, setEditMode] = useState(false);
    const [editLogistics, setEditLogistics] = useState(false);
    const [editAssets, setEditAssets] = useState(false);
    const [editAccessories, setEditAccessories] = useState(false);
    const [editSchedule, setEditSchedule] = useState(false);
    const [editContact, setEditContact] = useState(false);
    const [newNote, setNewNote] = useState('');
    const [addressStatus, setAddressStatus] = useState('idle');
    const autoLinkedRef = useRef({});

    const { isLoaded, loadError } = useJsApiLoader({
        id: 'google-map-script',
        googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY,
        libraries
    });

    // State for Asset Search
    const [serialQuery, setSerialQuery] = useState('');
    const [assetSearchResult, setAssetSearchResult] = useState(null);
    const [isAssetModalOpen, setIsAssetModalOpen] = useState(false);
    const [isInventorySelectorOpen, setIsInventorySelectorOpen] = useState(false);
    const [inventorySearchQuery, setInventorySearchQuery] = useState('');
    const [newAsset, setNewAsset] = useState({ model: '', type: 'Laptop', serial: '', status: 'Nuevo' });
    const [verifyDeliveryModal, setVerifyDeliveryModal] = useState({ isOpen: false, serial: null });

    // Smart Replacement state
    const [replacementSerial, setReplacementSerial] = useState('');
    const [smartRecommendations, setSmartRecommendations] = useState([]);
    const [assetToReplace, setAssetToReplace] = useState(null);
    const [isSmartSearchOpen, setIsSmartSearchOpen] = useState(false);
    const [smartFilters, setSmartFilters] = useState({ eng: false, size: 'All' });

    // Sincronizar editedData con el ticket del store cuando cambia externamente
    useEffect(() => {
        if (!ticket) return;

        // Si editedData está vacío, o hay una sincronización pendiente (nuevos casos asociados en el store),
        // o el ticketID cambió, procedemos a actualizar/sincronizar.
        const storeCases = Array.isArray(ticket.associatedCases) ? ticket.associatedCases : [];
        const localCases = Array.isArray(editedData?.associatedCases) ? editedData.associatedCases : [];
        const storeChat = Array.isArray(ticket.chatLog) ? ticket.chatLog : [];
        const localChat = Array.isArray(editedData?.chatLog) ? editedData.chatLog : [];
        
        const needsInitialSync = !editedData || Object.keys(editedData).length === 0 || editedData.id !== ticket.id;
        const needsBackgroundSync = storeCases.length > localCases.length;
        const needsChatSync = storeChat.length !== localChat.length || ticket.instructionsUpdatedBy !== editedData?.instructionsUpdatedBy || ticket.instructions !== editedData?.instructions;

        // Solo bloqueamos la sincronización si el usuario está editando activamente campos de texto 
        // (editMode o editContact). El simple hecho de tener un caso seleccionado para ver 
        // (selectedCaseIndex !== null) no debería bloquear la carga inicial de los casos.
        const isActivelyEditing = editMode || editContact || editLogistics || editAssets || editAccessories || editSchedule;
        
        // CRITICAL: If we have real DB tasks (New Architecture), we should NOT overwrite 
        // the UI cases with the legacy 'associatedCases' column from the ticket,
        // as this causes the "disappearing assets" bug during the background sync.
        const hasRealTasks = ticketTasks && ticketTasks.length > 0;

        if (needsInitialSync || ((needsBackgroundSync || needsChatSync) && !isActivelyEditing)) {
            console.log("Synchronizing editedData with store ticket:", ticket.id);
            
            let normalizedCases = needsInitialSync 
                ? [...storeCases] 
                : (hasRealTasks ? (editedData.associatedCases || []) : [...storeCases]);
            
            if (!hasRealTasks && normalizedCases.length === 0) {
                const oldAssets = Array.isArray(ticket.associatedAssets) ? ticket.associatedAssets : (ticket.associatedAssetSerial ? [{ serial: ticket.associatedAssetSerial, type: ticket.logistics?.type || 'Entrega' }] : []);
                normalizedCases = [{
                    caseNumber: 'Caso Principal',
                    subject: ticket.subject || 'Gestion de Servicio',
                    assets: oldAssets.map(item => typeof item === 'string' ? { serial: item, type: ticket.logistics?.type || 'Entrega' } : item),
                    accessories: ticket.accessories || { backpack: false, screenFilter: false, filterSize: '14"' },
                    logistics: {
                        method: ticket.logistics?.method || '',
                        date: ticket.logistics?.date || ticket.logistics?.datetime?.split('T')[0] || '',
                        timeSlot: ticket.logistics?.timeSlot || 'AM',
                        status: ticket.deliveryStatus || 'Pendiente',
                        deliveryInfo: ticket.logistics?.deliveryInfo || null,
                        lastUpdated: ticket.logistics?.lastUpdated || new Date().toISOString()
                    }
                }];
            } else if (!hasRealTasks) {
                normalizedCases = normalizedCases.filter(Boolean).map(c => ({
                    ...c,
                    assets: c.assets || [],
                    accessories: c.accessories || { backpack: false, screenFilter: false, filterSize: '14"' },
                    // Unificación total a snake_case
                    status: c.status || c.logistics?.status || 'Pendiente',
                    method: c.method || c.logistics?.method || '',
                    delivery_person: c.delivery_person || c.deliveryPerson || c.logistics?.deliveryPerson || c.logistics?.delivery_person || '',
                    assigned_to: c.assigned_to || c.assignedTo || c.logistics?.assigned_to || c.logistics?.assignedTo || '',
                    date: c.date || c.logistics?.date || '',
                    time_slot: c.time_slot || c.timeSlot || c.logistics?.timeSlot || 'AM',
                    coordinated_by: c.coordinated_by || c.coordinatedBy || c.logistics?.coordinatedBy || '',
                    tracking_number: c.tracking_number || c.trackingNumber || c.logistics?.trackingNumber || c.logistics?.tracking_number || '',
                    logistics: c.logistics || { status: 'Pendiente' } // Mantener logistics solo para retrocompatibilidad profunda si es necesario
                }));
            }

            setEditedData(prev => ({
                ...prev,
                ...ticket,
                associatedCases: normalizedCases,
                internalNotes: Array.isArray(ticket.internalNotes) ? ticket.internalNotes : [],
                chatLog: Array.isArray(ticket.chatLog) ? ticket.chatLog : [],
                instructionsUpdatedBy: ticket.instructionsUpdatedBy
            }));
        }
    }, [ticket, editMode, editContact, editLogistics, editAssets, editAccessories, editSchedule, ticketTasks]);

    // Automatización: Vincular casos hermanos automáticamente al cargar o actualizar sfdcCases
    useEffect(() => {
        // Solo ejecutamos la vinculación automática si tenemos el ticket base y casos SFDC cargados
        if (!ticket || !sfdcCases || sfdcCases.length === 0) return;

        // Evitar bucle infinito y vinculación repetida en la misma sesión
        if (autoLinkedRef.current[ticket.id]) return;

        const normalize = (val) => (val || '').normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
        const requesterName = normalize(ticket.requester);
        
        // Sincronización robusta de duplicados: revisar tanto el campo legacy como la tabla real de base de datos
        const linkedLegacy = (ticket.associatedCases || []).map(c => c.caseNumber).filter(Boolean);
        const linkedReal = (ticketTasks || []).map(c => c.caseNumber).filter(Boolean);
        // Casos excluidos manualmente por el usuario (borrados desde la UI)
        const excludedCases = (ticket.excludedCases || []);
        const allLinked = [...new Set([...linkedLegacy, ...linkedReal, ...excludedCases])];
        
        // También incluimos el número de caso principal si está en el subject para no re-vincularlo a sí mismo
        const mainCaseMatch = (ticket.subject || '').match(/SFDC-(\d+)/);
        if (mainCaseMatch) allLinked.push(mainCaseMatch[1]);

        // ─── NUEVO: Construir un índice de todos los casos ya manejados en el sistema ───
        // Un caso SFDC está "ya manejado" si aparece en logisticsTasks, en associatedCases
        // de CUALQUIER otro ticket, en el subject de otro ticket, o en su excludedCases.
        const terminalStatuses = ['Caso SFDC Cerrado', 'Servicio Facturado', 'Cancelado', 'Entregado', 'Facturado'];
        
        const allHandledCaseNumbers = new Set();

        // 1. Casos en logistics_tasks (nueva arquitectura)
        (logisticsTasks || []).forEach(lt => {
            const cn = lt.case_number || lt.caseNumber;
            if (cn) allHandledCaseNumbers.add(String(cn).trim());
        });

        // 2. Casos asociados en CUALQUIER otro ticket (no el actual)
        (tickets || []).forEach(t => {
            if (t.id === ticket.id) return; // saltar el ticket actual

            // Caso principal en el subject
            const m = (t.subject || '').match(/SFDC-(\d+)/);
            if (m) allHandledCaseNumbers.add(m[1]);

            // En associatedCases del ticket
            (t.associatedCases || []).forEach(ac => {
                const cn = ac.caseNumber || ac.case_number;
                if (cn) allHandledCaseNumbers.add(String(cn).trim());
            });

            // En excludedCases del ticket
            (t.excludedCases || []).forEach(ec => {
                if (ec) allHandledCaseNumbers.add(String(ec).trim());
            });

            // Si el ticket mismo está en estado terminal, marcar sus casos para no re-vincularlos
            if (terminalStatuses.includes(t.status)) {
                const ms = (t.subject || '').match(/SFDC-(\d+)/);
                if (ms) allHandledCaseNumbers.add(ms[1]);
            }
        });
        // ─────────────────────────────────────────────────────────────────────────────────

        const siblings = sfdcCases.filter(sc => {
            const rf = normalize(sc.requestedFor);
            const caseNum = String(sc.caseNumber || '').trim();
            
            // 1. Debe ser del mismo solicitante
            if (rf !== requesterName) return false;
            // 2. No debe estar ya vinculado a este ticket
            if (allLinked.includes(caseNum)) return false;
            // 3. No debe estar ya manejado en ningún otro ticket del sistema
            if (allHandledCaseNumbers.has(caseNum)) return false;
            
            return true;
        });

        if (siblings.length > 0) {
            console.log(`Auto-linking ${siblings.length} NEW sibling cases for ${ticket.requester} (${siblings.map(s => s.caseNumber).join(', ')})`);
            
            // Registrar que ya se procedió a la vinculación de este ticket para no repetirlo
            autoLinkedRef.current[ticket.id] = true;

            const newAssociatedCases = siblings.map(sc => ({
                caseNumber: sc.caseNumber,
                subject: sc.subject,
                assets: [],
                accessories: { backpack: false, screenFilter: false, filterSize: '14"' },
                logistics: { method: '', date: '', timeSlot: 'AM', status: 'Pendiente' }
            }));

            const updatedTicketData = {
                ...ticket,
                associatedCases: [...(ticket.associatedCases || []), ...newAssociatedCases]
            };

            // Notar que NO llamamos a setEditedData aquí directamente para no interrumpir al usuario.
            // El primer useEffect sincronizará editedData si el usuario NO está editando.
            updateTicket(ticket.id, updatedTicketData);
        } else {
            // Aunque no haya nuevos casos para vincular, marcar como procesado para no volver a correr
            autoLinkedRef.current[ticket.id] = true;
        }
    }, [ticket?.id, ticket?.requester, sfdcCases]); // Dependencias estables

    const provisioningSuggestions = useMemo(() => {
        if (!ticket || !ticket.subject) return [];
        const subject = (ticket.subject || "").toLowerCase();
        let targetStatuses = ['Nuevo', 'Disponible', 'Recuperado'];
        if (subject.includes('provisioning') || subject.includes('nuevo ingreso') || subject.includes('new hire')) {
            targetStatuses = ['Nuevo', 'Disponible'];
        } else if (subject.includes('replacement') || subject.includes('reemplazo') || subject.includes('break') || subject.includes('fix') || subject.includes('rotura')) {
            targetStatuses = ['Disponible', 'Recuperado'];
        }

        const isWindows = subject.includes('windows') || subject.includes('dell') || subject.includes('hp');
        const isStandard = subject.includes('standard');
        const isDeveloper = subject.includes('development') || subject.includes('developer') || subject.includes('max') || subject.includes('pro max');

        const ticketCountry = ticket?.logistics?.country;

        return assets.filter(asset => {
            if (ticketCountry && asset.country !== ticketCountry) return false;
            if (asset.assignee !== 'Almacén') return false;
            if (!targetStatuses.includes(asset.status)) return false;
            if (isWindows) {
                const isDell = (asset.limitations || asset.name || "").toLowerCase().includes('dell');
                const isHP = (asset.limitations || asset.name || "").toLowerCase().includes('hp');
                if (!isDell && !isHP) return false;
            } else {
                if (asset.type !== 'Laptop') return false;
                if ((asset.name || "").toLowerCase().includes('dell') || (asset.name || "").toLowerCase().includes('hp')) return false;
            }
            if (!isWindows) {
                const ramMatch = (asset.hardwareSpec || asset.name || "").match(/(\d+)\s*gb/i);
                const ramValue = ramMatch ? parseInt(ramMatch[1]) : 0;
                if (isStandard && ramValue >= 64) return false;
                else if (isDeveloper && ramValue < 64) return false;
            }
            return true;
        })
        .sort((a, b) => {
            const statusOrder = { 'Nuevo': 1, 'Disponible': 2, 'Recuperado': 3 };
            const scoreA = statusOrder[a.status] || 99;
            const scoreB = statusOrder[b.status] || 99;
            if (scoreA !== scoreB) return scoreA - scoreB;
            if (isWindows) {
                const aIsDell = (a.name || "").toLowerCase().includes('dell');
                const bIsDell = (b.name || "").toLowerCase().includes('dell');
                if (aIsDell && !bIsDell) return -1;
                if (!aIsDell && bIsDell) return 1;
            }
            return 0;
        })
        .slice(0, 4);
    }, [ticket, assets]);

    const validateAddress = () => {
        if (!isLoaded || loadError || typeof window === 'undefined' || !window.google || !window.google.maps) {
            console.error("Google Maps API not loaded properly.", { isLoaded, loadError });
            setAddressStatus('api_error');
            return;
        }
        const address = editedData.logistics?.address;
        if (!address) return;

        setAddressStatus('validating');

        // Timeout de seguridad: si el geocoder no responde en 8 segundos, mostrar error
        const timeoutId = setTimeout(() => {
            setAddressStatus('api_error');
        }, 8000);

        try {
            const geocoder = new window.google.maps.Geocoder();
            geocoder.geocode({ address: address }, (results, status) => {
                clearTimeout(timeoutId);
                if (status === 'OK' && results && results[0]) {
                    setAddressStatus('valid');
                    setEditedData(prev => ({
                        ...prev,
                        logistics: { ...(prev.logistics || {}), address: results[0].formatted_address }
                    }));
                } else if (status === 'ZERO_RESULTS') {
                    setAddressStatus('invalid');
                } else {
                    console.error("Google Maps Geocoding failed with status:", status);
                    setAddressStatus('api_error');
                }
            });
        } catch (error) {
            clearTimeout(timeoutId);
            console.error("Error creating geocoder or during geocoding:", error);
            setAddressStatus('api_error');
        }
    };

    const handleUpdate = async () => {
        const errSpan = document.getElementById('save-error-msg');
        try {
            // Preservar siempre el Estado de Gestión actual al editar detalles del ticket
            const statusUpdate = ticket.status;
            const dataToUpdate = { ...editedData, status: statusUpdate };
            
            if (errSpan) errSpan.textContent = "2.1 Preparando actualización...";
            console.log("handleUpdate calling updateTicket with:", dataToUpdate);
            const success = await updateTicket(ticket.id, dataToUpdate);
            
            if (errSpan) errSpan.textContent = "2.2 Actualización respondida.";
            if (success !== false) { // updateTicket returns false on error
                setEditedData(dataToUpdate);
                setEditMode(false);
                return { success: true };
            }
            return { success: false, error: "El servidor rechazó la actualización o la sesión expiró." };
        } catch (error) {
            console.error("Error in handleUpdate:", error);
            return { success: false, error: error.message || String(error) };
        }
    };

    const handleDelete = () => {
        if (confirm('¿Estás seguro de que deseas eliminar este ticket? Esta acción no se puede deshacer.')) {
            deleteTicket(ticket.id);
            router.push('/dashboard/tickets');
        }
    };

    const handleAssetSearch = () => {
        if (!serialQuery.trim()) return;
        
        // Get ticket region from logistics
        const ticketCountry = ticket?.logistics?.country;
        const normalizedQuery = serialQuery.trim().toLowerCase();
        
        // Lenovo Fix: permitimos buscar por el serial sin la 'S' inicial si se escanea la caja
        const queryWithoutS = (normalizedQuery.startsWith('s') && normalizedQuery.length > 7) 
            ? normalizedQuery.substring(1) 
            : normalizedQuery;

        // Search for the asset in the specific region
        const found = assets.find(a => {
            const assetSerialLower = (a.serial || '').toLowerCase();
            return (assetSerialLower === normalizedQuery || assetSerialLower === queryWithoutS) && 
                   (!ticketCountry || a.country === ticketCountry);
        });

        if (found) {
            setAssetSearchResult({ 
                name: found.name, 
                type: found.type, 
                status: found.status, 
                serial: found.serial,
                region: found.country
            });
        } else {
            // Check if it exists in another region for better UX feedback
            const inOtherRegion = assets.find(a => {
                const assetSerialLower = (a.serial || '').toLowerCase();
                return assetSerialLower === normalizedQuery || assetSerialLower === queryWithoutS;
            });
            if (inOtherRegion) {
                setAssetSearchResult({
                    status: 'wrong_region',
                    region: inOtherRegion.country,
                    serial: inOtherRegion.serial
                });
            } else {
                setAssetSearchResult('not_found');
            }
        }
    };

    const automateDeliveryStatus = (updatedData) => {
        const currentDeliveryStatus = updatedData.deliveryStatus;
        if (
            (!currentDeliveryStatus || currentDeliveryStatus === 'Pendiente') &&
            (updatedData.associatedAssets && updatedData.associatedAssets.length > 0)
        ) {
            return { ...updatedData, deliveryStatus: 'Para Coordinar' };
        }
        return updatedData;
    };

    const handleReplaceAsset = (newAsset) => {
        if (!assetToReplace) return;
        handleUnlinkAsset(assetToReplace.serial);
        const currentAssets = editedData.associatedAssets || [];
        const serialToLink = newAsset.serial;

        setEditedData(prev => {
            const newData = {
                ...prev,
                associatedAssets: [...prev.associatedAssets.filter(a => (typeof a === 'string' ? a : a.serial) !== assetToReplace.serial), { serial: serialToLink, type: '' }]
            };
            const automatedData = automateDeliveryStatus(newData);
            updateTicket(ticket.id, automatedData);
            return automatedData;
        });

        const requesterName = editedData.requester || ticket.requester;
        updateAsset(newAsset.id, {
            status: 'Asignado',
            assignee: requesterName,
            notes: (newAsset.notes ? newAsset.notes + '\n' : '') +
                `[${new Date().toLocaleDateString()}] Reemplazo Smart del equipo ${assetToReplace.serial} vía Ticket #${ticket.id} (${requesterName})`
        });

        alert(`Equipo reemplazado con éxito. Se ha vinculado el serial ${serialToLink}.`);
        setIsSmartSearchOpen(false);
        setReplacementSerial('');
        setSmartRecommendations([]);
        setAssetToReplace(null);
    };

    const handleLinkAsset = () => {
        if (assetSearchResult && assetSearchResult !== 'not_found' && assetSearchResult.status !== 'wrong_region') {
            const currentAssets = editedData.associatedAssets || [];
            const serialToLink = assetSearchResult.serial;
            const isAlreadyLinked = currentAssets.some(item => (typeof item === 'string' ? item : item.serial) === serialToLink);

            if (!isAlreadyLinked) {
                const newData = {
                    ...editedData,
                    associatedAssets: [...currentAssets, { serial: serialToLink, type: '' }]
                };
                const automatedData = automateDeliveryStatus(newData);
                updateTicket(ticket.id, automatedData);
                setEditedData(automatedData);
                const fullAsset = assets.find(a => a.serial && a.serial.toLowerCase() === serialToLink.toLowerCase());
                if (fullAsset) {
                    const requesterName = editedData.requester || ticket.requester;
                    updateAsset(fullAsset.id, {
                        status: 'Asignado',
                        assignee: requesterName,
                        sfdcCase: ticket.id,
                        notes: (fullAsset.notes ? fullAsset.notes + '\n' : '') +
                            `[${new Date().toLocaleDateString()}] Auto-asignado vía Ticket #${ticket.id} (${requesterName})`
                    });
                }
            }
            setAssetSearchResult(null);
            setSerialQuery('');
        }
    };

    const handleUnlinkAsset = (serial) => {
        setEditedData(prev => {
            const newData = {
                ...prev,
                associatedAssets: (prev.associatedAssets || []).filter(item => (typeof item === 'string' ? item : item.serial) !== serial)
            };
            updateTicket(ticket.id, newData);
            return newData;
        });

        const fullAsset = assets.find(a => a.serial && a.serial.toLowerCase() === serial.toLowerCase());
        if (fullAsset) {
            updateAsset(fullAsset.id, {
                status: 'Disponible',
                assignee: 'Almacén',
                sfdcCase: null,
                notes: (fullAsset.notes ? fullAsset.notes + '\n' : '') +
                    `[${new Date().toLocaleDateString()}] Desvinculado de Ticket #${ticket.id}. Vuelve a Almacén.`
            });
        }
    };

    const handleCreateAsset = async (e, taskOverride = null) => {
        if (e && e.preventDefault) e.preventDefault();
        
        // Determinar el país/cliente del caso actual de forma robusta (priorizando taskOverride / localTask del modal)
        const currentTask = taskOverride || ((selectedCaseIndex !== null && unifiedTasks) ? unifiedTasks[selectedCaseIndex] : null);
        const taskCountry = currentTask?.country || ticket?.client || ticket?.logistics?.country || 'Argentina';

        // Lenovo Fix: al escanear la caja el serial viene con una 'S' extra
        const trimmedSerial = serialQuery.trim();
        const cleanedSerial = (trimmedSerial.toUpperCase().startsWith('S') && trimmedSerial.length > 7)
            ? trimmedSerial.substring(1)
            : trimmedSerial;

        const subjectNormalized = (currentTask?.subject || ticket?.subject || '').toLowerCase();
        const isCollection = subjectNormalized.includes('recupero') ||
                             subjectNormalized.includes('collection') ||
                             subjectNormalized.includes('recoleccion') ||
                             subjectNormalized.includes('recolección') ||
                             subjectNormalized.includes('retiro') ||
                             subjectNormalized.includes('baja');
        const defaultActionType = isCollection ? 'Recupero' : 'Entrega';

        const assetModelName = (newAsset.model || newAsset.type || 'Laptop').trim();
        const initialStatus = isCollection ? 'Por Recuperar' : (newAsset.status || 'Asignado');

        const createdAsset = {
            name: assetModelName,
            type: newAsset.type || 'Laptop',
            serial: cleanedSerial,
            status: initialStatus,
            assignee: editedData.requester || ticket.requester,
            country: taskCountry,
            sfdcCase: currentTask?.caseNumber || currentTask?.case_number || ticket.id
        };
        
        // 1. Guardar en el inventario global de base de datos
        try {
            await addAsset(createdAsset);
        } catch (err) {
            console.warn('Error guardando activo en inventario (se vincula igualmente al caso):', err);
        }

        const newTaskAsset = {
            serial: cleanedSerial,
            name: assetModelName,
            model: assetModelName,
            type: defaultActionType,
            hardware_type: newAsset.type || 'Laptop',
            status: initialStatus
        };

        // 2. Vincular directamente al caso/tarea seleccionada si existe (respetando los activos ya en el borrador)
        let updatedTaskAssets = null;
        if (currentTask) {
            const currentTaskAssets = currentTask.assets || [];
            const alreadyInTask = currentTaskAssets.some(a => {
                const s = typeof a === 'string' ? a : a.serial;
                return s && s.toLowerCase() === cleanedSerial.toLowerCase();
            });
            updatedTaskAssets = alreadyInTask ? currentTaskAssets : [...currentTaskAssets, newTaskAsset];
            await handleUpdateTask({
                assets: updatedTaskAssets
            });
        }

        // 3. Mantener retrocompatibilidad con la lista general del ticket
        const currentAssets = editedData.associatedAssets || [];
        const newData = {
            ...editedData,
            associatedAssets: [...currentAssets, { serial: cleanedSerial, type: defaultActionType }]
        };
        const automatedData = automateDeliveryStatus(newData);
        updateTicket(ticket.id, automatedData);
        setEditedData(automatedData);
        
        setNewAsset({ model: '', type: 'Laptop', serial: '', status: 'Nuevo' });
        setIsAssetModalOpen(false);
        setAssetSearchResult(null);
        setSerialQuery('');

        return { newTaskAsset, updatedTaskAssets };
    };

    const toggleAccessory = (type) => {
        const isCurrentlyActive = editedData.accessories?.[type] || false;
        const consumableMap = { backpack: 'backpack-id-placeholder', screenFilter: 'filter-id-placeholder' };
        const consumableId = consumableMap[type];
        if (consumableId) {
            updateConsumableStock(consumableId, isCurrentlyActive ? 1 : -1);
        }
        setEditedData({
            ...editedData,
            accessories: { ...editedData.accessories, [type]: !isCurrentlyActive }
        });
    };

    const handleUpdateTask = async (partialData) => {
        const currentTask = (selectedCaseIndex !== null && unifiedTasks) ? unifiedTasks[selectedCaseIndex] : null;
        if (!currentTask) return { error: { message: "No task selected" } };
        
        console.log("handleUpdateTask called with:", partialData, "for task:", currentTask.id || currentTask.caseNumber);

        try {
            if (currentTask.id) {
                // Nueva arquitectura: actualización directa en DB
                if (ticket.status === 'Pendiente' || ticket.status === 'Pendiente') {
                    await updateTicket(ticket.id, { status: 'En Progreso' });
                }
                return await updateLogisticsTask(currentTask.id, partialData);
            } else {
                // Promocionar el caso a la base de datos relacional (logistics_tasks)
                if (ticket.status === 'Pendiente' || ticket.status === 'Pendiente') {
                    await updateTicket(ticket.id, { status: 'En Progreso' });
                }

                const caseNum = currentTask.caseNumber || currentTask.case_number;

                // Extraer de forma segura buscando tanto en la raíz como en logistics
                const taskSubject = partialData.subject !== undefined ? partialData.subject : (currentTask.subject || '');
                const taskStatus = partialData.status !== undefined ? partialData.status : (currentTask.status || currentTask.logistics?.status || 'Pendiente');
                const taskMethod = partialData.method !== undefined ? partialData.method : (currentTask.method || currentTask.logistics?.method || '');
                
                const taskDeliveryPerson = partialData.delivery_person !== undefined ? partialData.delivery_person : 
                                           (partialData.deliveryPerson !== undefined ? partialData.deliveryPerson : 
                                           (currentTask.delivery_person || currentTask.deliveryPerson || currentTask.logistics?.deliveryPerson || currentTask.logistics?.delivery_person || ''));
                                           
                const taskAssignedTo = partialData.assigned_to !== undefined ? partialData.assigned_to : 
                                       (partialData.assignedTo !== undefined ? partialData.assignedTo : 
                                       (currentTask.assigned_to || currentTask.assignedTo || currentTask.logistics?.assignedTo || currentTask.logistics?.assigned_to || ''));
                                       
                const taskDate = partialData.date !== undefined ? partialData.date : (currentTask.date || currentTask.logistics?.date || '');
                
                const taskTimeSlot = partialData.time_slot !== undefined ? partialData.time_slot : 
                                     (partialData.timeSlot !== undefined ? partialData.timeSlot : 
                                     (currentTask.time_slot || currentTask.timeSlot || currentTask.logistics?.timeSlot || currentTask.logistics?.time_slot || 'AM'));
                                     
                const taskAddress = partialData.address !== undefined ? partialData.address : (currentTask.address || currentTask.logistics?.address || '');
                
                const taskTrackingNumber = partialData.tracking_number !== undefined ? partialData.tracking_number : 
                                           (partialData.trackingNumber !== undefined ? partialData.trackingNumber : 
                                           (currentTask.tracking_number || currentTask.trackingNumber || currentTask.logistics?.trackingNumber || currentTask.logistics?.tracking_number || ''));
                                           
                const taskAssets = partialData.assets !== undefined ? partialData.assets : (currentTask.assets || []);
                const taskAccessories = partialData.accessories !== undefined ? partialData.accessories : (currentTask.accessories || { backpack: false, screenFilter: false, filterSize: '14"' });
                const taskYubikeys = partialData.yubikeys !== undefined ? partialData.yubikeys : (currentTask.yubikeys || []);
                
                const taskDeliveryInfo = partialData.deliveryInfo !== undefined ? partialData.deliveryInfo : 
                                         (partialData.delivery_info !== undefined ? partialData.delivery_info : 
                                         (currentTask.deliveryInfo || currentTask.delivery_info || currentTask.logistics?.deliveryInfo || {}));
                                         
                const taskCoordinatedBy = partialData.coordinated_by !== undefined ? partialData.coordinated_by : 
                                          (partialData.coordinatedBy !== undefined ? partialData.coordinatedBy : 
                                          (currentTask.coordinated_by || currentTask.coordinatedBy || currentTask.logistics?.coordinatedBy || ''));

                const newTask = {
                    ticketId: ticket.id,
                    caseNumber: caseNum,
                    subject: taskSubject,
                    status: taskStatus,
                    method: taskMethod,
                    deliveryPerson: taskDeliveryPerson,
                    assignedTo: taskAssignedTo,
                    date: taskDate,
                    timeSlot: taskTimeSlot,
                    address: taskAddress,
                    trackingNumber: taskTrackingNumber,
                    assets: taskAssets,
                    accessories: taskAccessories,
                    accessories_qty: partialData.accessories_qty !== undefined ? partialData.accessories_qty : (currentTask.accessories_qty || {}),
                    yubikeys: taskYubikeys,
                    deliveryInfo: taskDeliveryInfo,
                    coordinatedBy: taskCoordinatedBy
                };

                console.log("Promoting legacy/auto task to database row:", newTask);
                const result = await addLogisticsTask(newTask);
                
                if (result && !result.error) {
                    // Remover el caso del arreglo JSON 'associatedCases' del ticket para no tenerlo duplicado
                    const updatedCases = (editedData.associatedCases || []).filter(c => 
                        String(c.caseNumber || c.case_number || '').trim() !== String(caseNum).trim()
                    );
                    
                    setEditedData(prev => ({ ...prev, associatedCases: updatedCases }));
                    await updateTicket(ticket.id, { associatedCases: updatedCases });
                    
                    return { data: result.data };
                } else {
                    return { error: result?.error || { message: "Error al promover caso asociado a base de datos" } };
                }
            }
        } catch (err) {
            console.error("handleUpdateTask exception:", err);
            return { error: err };
        }
    };



    const handleUnlinkCase = async (caseToUnlink, { skipConfirm = false } = {}) => {
        const caseNum = caseToUnlink.caseNumber || caseToUnlink.case_number;
        const subject = caseToUnlink.subject || caseToUnlink.type || 'Caso Desvinculado';
        
        if (!skipConfirm && !confirm(`¿Estás seguro de que deseas desvincular el caso ${caseNum} y convertirlo en un servicio independiente?`)) {
            return;
        }

        try {
            const isRec = /collection|recupero|recovery|recolecci|retiro|baja/i.test(subject);
            const newTicketData = {
                subject: caseNum ? `[SFDC-${caseNum}] ${subject}` : subject,
                salesforceCase: caseNum || null,
                requester: ticket.requester,
                priority: caseToUnlink.priority === 'High' ? 'Alta' : 'Media',
                status: 'Pendiente',
                client: ticket.client,
                internalNotes: [`=== DESVINCULADO ===\nEste caso fue desvinculado del servicio original ${ticket.id} el ${new Date().toLocaleString()}`],
                logistics: {
                    ...ticket.logistics,
                    address: caseToUnlink.address || caseToUnlink.logistics?.address || ticket.logistics?.address || '',
                    type: isRec ? 'Recolección' : (ticket.logistics?.type || 'Entrega')
                },
                associatedCases: [{
                    caseNumber: caseNum,
                    subject: subject,
                    status: caseToUnlink.status || 'Pendiente',
                    priority: caseToUnlink.priority || 'Medium',
                    dateOpened: caseToUnlink.dateOpened || new Date().toISOString().split('T')[0],
                    logistics: { ...(caseToUnlink.logistics || {}) }
                }]
            };

            const created = await addTicket(newTicketData);

            if (caseToUnlink.id && caseToUnlink.ticket_id) {
                await deleteLogisticsTask(caseToUnlink.id);
            }

            let newAssociatedCases = (ticket.associatedCases || []).filter(ac => String(ac.caseNumber || '').trim() !== String(caseNum || '').trim());
            const currentExcluded = ticket.excludedCases || [];
            const newExcludedCases = caseNum ? [...new Set([...currentExcluded, String(caseNum).trim()])] : currentExcluded;
            let newSubject = ticket.subject;
            
            if (newAssociatedCases.length <= 1) {
                newSubject = newSubject.replace(/\s*\(\+\s*\d+\s*casos agrupados\)/i, '');
            } else {
                newSubject = newSubject.replace(/\(\+\s*\d+\s*casos agrupados\)/i, `(+ ${newAssociatedCases.length - 1} casos agrupados)`);
            }

            await updateTicket(ticket.id, {
                associatedCases: newAssociatedCases,
                excludedCases: newExcludedCases,
                subject: newSubject,
                internalNotes: [...(ticket.internalNotes || []), `=== CASO DESVINCULADO ===\nEl caso ${caseNum} fue extraído a un nuevo servicio independiente (${created?.id || 'nuevo'}) el ${new Date().toLocaleString()}`]
            });

            alert(`Caso desvinculado exitosamente${created?.id ? ` en el nuevo servicio ${created.id}` : ''}.`);
        } catch (error) {
            console.error('Error desvinculando caso:', error);
            alert('Error al desvincular el caso: ' + error.message);
        }
    };

    return {
        ticket, editedData, setEditedData,
        editMode, setEditMode,
        editLogistics, setEditLogistics,
        editAssets, setEditAssets,
        editAccessories, setEditAccessories,
        editSchedule, setEditSchedule,
        editContact, setEditContact,
        newNote, setNewNote,
        addressStatus, setAddressStatus,
        selectedCaseIndex, setSelectedCaseIndex,
        isLoaded,
        serialQuery, setSerialQuery,
        assetSearchResult, setAssetSearchResult,
        isAssetModalOpen, setIsAssetModalOpen,
        isInventorySelectorOpen, setIsInventorySelectorOpen,
        inventorySearchQuery, setInventorySearchQuery,
        newAsset, setNewAsset,
        verifyDeliveryModal, setVerifyDeliveryModal,
        handleUnlinkCase,
        smartRecommendations, setSmartRecommendations,
        assetToReplace, setAssetToReplace,
        isSmartSearchOpen, setIsSmartSearchOpen,
        smartFilters, setSmartFilters,
        provisioningSuggestions,
        validateAddress,
        handleUpdate,
        handleDelete,
        handleAssetSearch,
        handleReplaceAsset,
        handleLinkAsset,
        handleUnlinkAsset,
        handleCreateAsset,
        handleUpdateTask,
        toggleAccessory,
        updateTicket,
        assets,
        consumables,
        yubikeys,
        users,
        currentUser,
        sfdcCases,
        logisticsTasks,
        ticketTasks,
        unifiedTasks,
        showAutoCases,
        setShowAutoCases,
        addLogisticsTask,
        updateLogisticsTask,
        deleteLogisticsTask,
        updateAsset,
        updateConsumableStock
    };
}
