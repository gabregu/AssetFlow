"use client";
import React, { useState, useEffect, useRef } from 'react';
import { useJsApiLoader } from '@react-google-maps/api';
import { useSafeSubmit } from '../../../lib/useSafeSubmit';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { useStore } from '../../../lib/store';

import { MoreVertical, RefreshCw, Filter, Search, Eye, Trash2, Archive, AlertCircle, Clock, CheckCircle, CheckCircle2, Loader2, Map, ChevronDown, ChevronUp, Upload, Plus, GitMerge, Check, MapPin, Hash, Phone, Mail } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getStatusVariant } from './constants';
import { Modal } from '../../components/ui/Modal';
import { ServiceMap } from '../../components/ui/ServiceMap';
import { supabase } from '../../../lib/supabase';
import { CopyButton } from '../../components/ui/CopyButton';
import { ContactHoldBadge } from './components/ContactHoldWidget';

const getTypeStyles = (type) => {
    switch (String(type || '').toLowerCase()) {
        case 'entrega': return { label: 'ENT', color: '#16a34a', bg: '#dcfce7' };
        case 'recolección':
        case 'retiro':
        case 'recupero': return { label: 'REC', color: '#dc2626', bg: '#fee2e2' };
        case 'reemplazo': return { label: 'REE', color: '#ea580c', bg: '#ffedd5' };
        case 'garantia':
        case 'garantía': return { label: 'GAR', color: '#4b5563', bg: '#f3f4f6' };
        default: return { label: type?.substring(0,3).toUpperCase() || 'N/A', color: '#4b5563', bg: '#f3f4f6' };
    }
};

// Detecta si el servicio ya tiene notas humanas, instrucciones o contacto registrado (ignorando notas automáticas de CSV/sistema)
const AUTO_NOTE_REGEX = /^(===\s*(AUTOMATIZACI[OÓ]N|DESVINCULADO|CASO DESVINCULADO|FUSI[OÓ]N)|⚠️\s*ATENCI[OÓ]N:|Estado:\s*El ticket principal|Desbloqueo autom[aá]tico:|Asignaci[oó]n:|Coordinaci[oó]n:|Equipos:|Recepci[oó]n:|Estado:\s*Caso \[)/i;

const getTicketContactNotesInfo = (ticket) => {
    try {
        const entries = [];

        if (Array.isArray(ticket?.chatLog)) {
            ticket.chatLog.forEach(msg => {
                if (!msg) return;
                const text = String(
                    typeof msg === 'string'
                        ? msg
                        : (msg.text || msg.content || msg.message || '')
                ).trim();
                if (!text) return;
                entries.push({
                    text,
                    author: typeof msg === 'object' ? String(msg.user || msg.author || msg.sender || '') : '',
                    date: typeof msg === 'object' ? (msg.timestamp || msg.date || '') : ''
                });
            });
        }

        const instr = typeof ticket?.instructions === 'string' ? ticket.instructions.trim() : '';
        if (instr) {
            entries.push({
                text: instr,
                author: String(ticket?.instructionsUpdatedBy || ''),
                date: ''
            });
        }

        if (Array.isArray(ticket?.internalNotes)) {
            ticket.internalNotes.forEach(n => {
                if (!n) return;
                const rawText = typeof n === 'string' ? n : String(n.content || n.text || '');
                const text = rawText.trim();
                if (!text) return;
                const author = typeof n === 'object' ? String(n.user || n.author || '') : '';
                if (/sistema\s*\(autom[aá]tico\)/i.test(author)) return;
                if (AUTO_NOTE_REGEX.test(text)) return;
                entries.push({
                    text,
                    author,
                    date: typeof n === 'object' ? (n.date || n.timestamp || '') : ''
                });
            });
        }

        if (entries.length === 0) {
            return { hasNotes: false, count: 0, lastNote: null, tooltip: '' };
        }

        const sorted = [...entries].sort((a, b) => {
            const ta = a.date ? new Date(a.date).getTime() : 0;
            const tb = b.date ? new Date(b.date).getTime() : 0;
            return (isNaN(tb) ? 0 : tb) - (isNaN(ta) ? 0 : ta);
        });
        const last = sorted[0];
        let dateFormatted = '';
        if (last.date) {
            const d = new Date(last.date);
            if (!isNaN(d.getTime())) {
                dateFormatted = d.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
            }
        }
        const header = [dateFormatted, last.author].filter(Boolean).join(' · ');
        const preview = last.text.length > 180 ? `${last.text.slice(0, 180)}…` : last.text;
        const tooltip = `${entries.length > 1 ? `${entries.length} notas/contactos — Última` : 'Nota / Contacto'}${header ? ` (${header})` : ''}:\n${preview}`;

        return { hasNotes: true, count: entries.length, lastNote: last, tooltip };
    } catch (_) {
        return { hasNotes: false, count: 0, lastNote: null, tooltip: '' };
    }
};

// Helpers del Motor Logístico para Importación SFDC con Reglas
const extractEmployeeName = (subject, requestedFor) => {
    if (!subject) return requestedFor || 'Desconocido';
    const cleanSubject = subject.replace(/\[[^\]]+\]/g, '').trim();
    
    const forMatch = cleanSubject.match(/(?:case for|for)\s+([A-Z][a-z\u00c0-\u00ff]+(?:\s+[A-Z][a-z\u00c0-\u00ff]+)+)/i);
    if (forMatch && forMatch[1]) {
        return forMatch[1].trim();
    }
    
    const parts = cleanSubject.split('-');
    if (parts.length > 1) {
        const lastPart = parts[parts.length - 1].trim();
        const techTerms = ['laptop', 'device', 'windows', 'macbook', 'apple', 'mobile', 'yubikey', 'headset', 'monitor', 'swap', 'request', 'bundle', 'provisioning', 'onboarding', 'offboarding', 'collection', 'recolect', 'itam', 'bag', 'kit', 'accs', 'accesorio', 'arg', 'cl', 'uy', 'br', 'la', 'us', 'es'];
        const wordCount = lastPart.split(/\s+/).filter(Boolean).length;
        const hasTech = techTerms.some(term => lastPart.toLowerCase().includes(term));
        if (wordCount >= 2 && wordCount <= 4 && !hasTech) {
            return lastPart;
        }
    }
    
    return requestedFor || 'Desconocido';
};

const classifyAction = (subject) => {
    const sub = (subject || '').toLowerCase();
    
    if (sub.includes('swap request bundle')) {
        return { action: 'RETIRO', isSwapBundle: true, needsWarning: false };
    }
    if (sub.includes('offboarding') || sub.includes('collection')) {
        return { action: 'RETIRO', needsWarning: false };
    }
    if (sub.includes('swap') || sub.includes('refresh') || sub.includes('upgrade') || sub.includes('breakfix')) {
        return { action: 'REEMPLAZO', needsWarning: true };
    }
    return { action: 'ENTREGA', needsWarning: false };
};

const SFDC_AR_OFFICE_ADDRESS = 'Juana Manso 999, C1107CDA Cdad. Autónoma de Buenos Aires, Argentina';
const SFDC_AR_OFFICE_FLOOR = 'Piso 5 y 6';

// Regla específica para la oficina de SFDC-Argentina:
// quita "5th and 6th Floor" del campo dirección y lo coloca en "Piso y Departamento" como "Piso 5 y 6".
const normalizeSfdcOfficeAddress = (rawAddress, existingFloorDept = '') => {
    const addr = String(rawAddress || '').trim();
    const floor = String(existingFloorDept || '').trim();
    if (/juana\s+manso\s+999/i.test(addr) && /5th\s+and\s+6th\s+floor/i.test(addr)) {
        return {
            address: SFDC_AR_OFFICE_ADDRESS,
            floorDept: floor || SFDC_AR_OFFICE_FLOOR
        };
    }
    return { address: addr, floorDept: floor };
};

const findContactDetailsFromHistory = (employeeName, localTickets) => {
    if (!localTickets || localTickets.length === 0) return null;
    const normalize = (val) => (val || '').normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const searchName = normalize(employeeName);
    
    const userTickets = localTickets.filter(t => 
        t.requester && normalize(t.requester) === searchName && t.logistics
    );
    
    if (userTickets.length === 0) return null;
    
    const latestTicket = userTickets.sort((a, b) => {
        const idA = parseInt(String(a.id).replace('CAS-', '')) || 0;
        const idB = parseInt(String(b.id).replace('CAS-', '')) || 0;
        return idB - idA;
    })[0];
    
    const normalizedAddr = normalizeSfdcOfficeAddress(latestTicket.logistics.address || '', latestTicket.logistics.floorDept || '');
    return {
        address: normalizedAddr.address,
        floorDept: normalizedAddr.floorDept,
        phone: latestTicket.logistics.phone || '',
        email: latestTicket.logistics.email || ''
    };
};

export default function TicketsPage() {
    const { tickets, assets, sfdcCases, addTicket, deleteTickets, updateTicket, importSfdcCases, currentUser, users, countryFilter, logisticsTasks, entities, getClientName, refreshData } = useStore();
    const fileInputRef = useRef(null);
    const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
    const router = useRouter();
    const [importMode, setImportMode] = useState('STANDARD'); // 'SFDC' | 'STANDARD'
    
    const triggerImport = (mode) => {
        setImportMode(mode);
        if (fileInputRef.current) {
            fileInputRef.current.click();
        }
    };

    const showToast = (message, type = 'success') => {
        setToast({ show: true, message, type });
        setTimeout(() => setToast({ show: false, message: '', type: 'success' }), 5000);
    };


    const [filter, setFilter] = useState('');
    const [sortConfig, setSortConfig] = useState({ key: 'date', direction: 'desc' });
    const [columnFilters, setColumnFilters] = useState({ statuses: [], requester: '' });
    const toggleStatusFilter = (statusValue) => {
        setColumnFilters(prev => {
            const current = Array.isArray(prev.statuses) ? prev.statuses : [];
            const next = current.includes(statusValue)
                ? current.filter(s => s !== statusValue)
                : [...current, statusValue];
            return { ...prev, statuses: next };
        });
    };
    const [selectedTickets, setSelectedTickets] = useState([]);
    const [showServicesMap, setShowServicesMap] = useState(false);
    const [mapFilteredTicketIds, setMapFilteredTicketIds] = useState(null);
    const [contactFilter, setContactFilter] = useState('ALL'); // 'ALL' | 'UNCONTACTED' | 'WITH_NOTES'
    const [filtersHydrated, setFiltersHydrated] = useState(false);

    // Restaurar búsqueda, filtros y orden activos al volver desde el detalle de un caso
    useEffect(() => {
        if (typeof window === 'undefined') return;
        try {
            const raw = window.sessionStorage.getItem('assetflow_tickets_list_filters_v1');
            if (raw) {
                const saved = JSON.parse(raw);
                if (typeof saved.filter === 'string') setFilter(saved.filter);
                if (saved.columnFilters && typeof saved.columnFilters === 'object') {
                    const savedStatuses = Array.isArray(saved.columnFilters.statuses) ? saved.columnFilters.statuses : [];
                    const savedRequester = typeof saved.columnFilters.requester === 'string' ? saved.columnFilters.requester : '';
                    setColumnFilters({ statuses: savedStatuses, requester: savedRequester });
                }
                if (['ALL', 'UNCONTACTED', 'WITH_NOTES'].includes(saved.contactFilter)) {
                    setContactFilter(saved.contactFilter);
                }
                if (saved.sortConfig && typeof saved.sortConfig.key === 'string' && ['asc', 'desc'].includes(saved.sortConfig.direction)) {
                    setSortConfig(saved.sortConfig);
                }
            }
        } catch (_) {}
        setFiltersHydrated(true);
    }, []);

    // Persistir búsqueda, filtros y orden en la sesión de la pestaña actual
    useEffect(() => {
        if (!filtersHydrated || typeof window === 'undefined') return;
        try {
            window.sessionStorage.setItem('assetflow_tickets_list_filters_v1', JSON.stringify({
                filter,
                columnFilters,
                contactFilter,
                sortConfig
            }));
        } catch (_) {}
    }, [filtersHydrated, filter, columnFilters, contactFilter, sortConfig]);
    
    // Manual Creation State
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [newTicket, setNewTicket] = useState({ subject: '', requester: '', priority: 'Media', status: 'Pendiente', caseNumber: '', country: '', address: '', zipCode: '', phone: '', email: '', type: 'Entrega', floor: '', sycompCase: '', addressStatus: 'idle' });
    const [requesterSuggestions, setRequesterSuggestions] = useState([]);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [modalAddressStatus, setModalAddressStatus] = useState('idle'); // idle | validating | valid | invalid | api_error

    const closeModal = () => {
        setIsModalOpen(false);
        setRequesterSuggestions([]);
        setShowSuggestions(false);
        setModalAddressStatus('idle');
        setNewTicket({ subject: '', requester: '', priority: 'Media', status: 'Pendiente', caseNumber: '', country: '', address: '', zipCode: '', phone: '', email: '', type: 'Entrega', floor: '', sycompCase: '', addressStatus: 'idle' });
    };

    // Search existing tickets by requester name (strictly isolated by active client)
    const handleRequesterChange = (value) => {
        setNewTicket(prev => ({ ...prev, requester: value }));
        setModalAddressStatus('idle');
        if (value.trim().length < 2) {
            setRequesterSuggestions([]);
            setShowSuggestions(false);
            return;
        }
        const normalize = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
        const query = normalize(value);
        const seen = new Set();
        const expectedClient = getClientName(countryFilter);

        const matches = (tickets || [])
            .filter(t => {
                // Strictly isolate by active client filter if a specific client is selected
                if (expectedClient && expectedClient !== 'Todos') {
                    if (t.client !== expectedClient) return false;
                }
                const name = normalize(t.requester);
                return name && name.includes(query) && !seen.has(name) && seen.add(name);
            })
            .slice(0, 5)
            .map(t => ({
                requester: t.requester,
                address: t.logistics?.address || '',
                phone: t.logistics?.phone || '',
                email: t.logistics?.email || '',
                floor: t.logistics?.floorDept || '',
                client: t.client || ''
            }));
        setRequesterSuggestions(matches);
        setShowSuggestions(matches.length > 0);
    };

    const applyRequesterSuggestion = (suggestion) => {
        setNewTicket(prev => ({
            ...prev,
            requester: suggestion.requester,
            address: suggestion.address,
            phone: suggestion.phone,
            email: suggestion.email,
            floor: suggestion.floor,
        }));
        setModalAddressStatus(suggestion.address ? 'valid' : 'idle');
        setShowSuggestions(false);
        setRequesterSuggestions([]);
    };
    // Load Google Maps Script globally for this page (shares instance with ticket detail page)
    const { isLoaded: isMapsLoaded } = useJsApiLoader({
        id: 'google-map-script',
        googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
        libraries: ['places', 'geometry']
    });

    const validateModalAddress = () => {
        if (!isMapsLoaded || !window.google || !window.google.maps) {
            setModalAddressStatus('api_error');
            return;
        }
        const address = newTicket.address;
        if (!address) return;
        setModalAddressStatus('validating');
        const timeoutId = setTimeout(() => setModalAddressStatus('api_error'), 8000);
        try {
            const geocoder = new window.google.maps.Geocoder();
            geocoder.geocode({ address }, (results, status) => {
                clearTimeout(timeoutId);
                if (status === 'OK' && results && results[0]) {
                    setModalAddressStatus('valid');
                    setNewTicket(prev => ({ ...prev, address: results[0].formatted_address }));
                } else if (status === 'ZERO_RESULTS') {
                    setModalAddressStatus('invalid');
                } else {
                    setModalAddressStatus('api_error');
                }
            });
        } catch (e) {
            clearTimeout(timeoutId);
            setModalAddressStatus('api_error');
        }
    };

    const isTicketActive = (t) => {
        if (!t || !t.status) return false;
        const status = t.status.toLowerCase().trim();
        const closedStatuses = [
            'resuelto',
            'cerrado',
            'servicio facturado',
            'caso sfdc cerrado',
            'cancelado',
            'entregado',
            'finalizado',
            'no requiere accion'
        ];
        return !closedStatuses.includes(status);
    };

    

        const [filterType, setFilterType] = useState('ALL'); // 'ALL', 'DELIVERY', 'COLLECTION', 'NEW_HIRE'

    const canDelete = currentUser?.role === 'admin' || currentUser?.role === 'Gerencial' || currentUser?.role === 'Administrativo';

    // ── DETECCIÓN DE DUPLICADOS ──────────────────────────────────────────────
    // Detecta tickets activos que comparten el mismo solicitante + mismo tipo de
    // servicio (Recolección/Entrega/etc.), lo que indica una posible duplicación
    // por importación SFDC en dos momentos distintos.
    const duplicateTicketIds = React.useMemo(() => {
        if (!tickets || tickets.length === 0) return new Set();
        const normalize = (v) => (v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
        const resolvedStatuses = ['resuelto', 'cerrado', 'servicio facturado', 'caso sfdc cerrado', 'cancelado', 'entregado', 'finalizado', 'no requiere accion'];
        const activeTickets = tickets.filter(t => t && t.status && !resolvedStatuses.includes(t.status.toLowerCase().trim()));

        // Agrupar por (requester normalizado + label del SRV badge)
        // Usar el label del badge (ENT, REC, REE, GAR) como clave para que
        // todas las variantes del mismo tipo (recupero/retiro/recolección → REC) 
        // queden en el mismo grupo.
        const groups = {};
        for (const t of activeTickets) {
            const req = normalize(t.requester);
            if (!req || req === 'desconocido') continue;
            const srvType = t.type || t.logistics?.type || '';
            const typeLabel = getTypeStyles(srvType).label; // 'ENT', 'REC', 'REE', 'GAR', etc.
            if (!typeLabel || typeLabel === 'N/A') continue;
            const key = `${req}||${typeLabel}`;
            if (!groups[key]) groups[key] = [];
            groups[key].push(t.id);
        }

        // Los IDs que aparecen más de una vez en el mismo grupo son duplicados
        const dupIds = new Set();
        for (const ids of Object.values(groups)) {
            if (ids.length >= 2) ids.forEach(id => dupIds.add(id));
        }
        return dupIds;
    }, [tickets]);

    const handleFileUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (event) => {
            const buffer = event.target.result;
            const decoder = new TextDecoder('utf-8');
            let text = decoder.decode(buffer);

            // Si detectamos el carácter de reemplazo , re-decodificamos como Latin1
            if (text.includes('')) {
                console.log("Detectada codificación no UTF-8 en Tickets. Re-decodificando como ISO-8859-1...");
                const latinDecoder = new TextDecoder('iso-8859-1');
                text = latinDecoder.decode(buffer);
            }

            try {
                if (text.includes('"Mailing Country"wner Alias"')) {
                    text = text.replace('"Mailing Country"wner Alias"', '"Mailing Country","Case Owner Alias"');
                }

                const parseCSV = (str) => {
                    const arr = [];
                    let quote = false, col = 0, row = 0, c = 0, val = '';
                    for (; c < str.length; c++) {
                        const cc = str[c], nc = str[c + 1];
                        if (cc === '"') {
                            if (quote && nc === '"') { val += '"'; c++; }
                            else { quote = !quote; }
                        } else if (cc === ',' && !quote) {
                            if (!arr[row]) arr[row] = [];
                            arr[row][col] = val; val = ''; col++;
                        } else if ((cc === '\r' || cc === '\n') && !quote) {
                            if (cc === '\r' && nc === '\n') c++;
                            if (!arr[row]) arr[row] = [];
                            arr[row][col] = val; val = ''; row++; col = 0;
                        } else {
                            val += cc;
                        }
                    }
                    if (val || (arr[row] && arr[row].length > 0)) {
                        if (!arr[row]) arr[row] = [];
                        arr[row][col] = val;
                    }
                    return arr;
                };

                const data = parseCSV(text);
                if (data.length < 2) return;

                const headers = data[0].map(h => h.trim().replace(/^"|"$/g, ''));
                const rows = data.slice(1);
                
                const getVal = (rowValues, colName) => {
                    const index = headers.indexOf(colName);
                    if (index === -1) {
                        const indexAlt = headers.findIndex(h => h.toLowerCase() === colName.toLowerCase());
                        return indexAlt !== -1 ? (rowValues[indexAlt] || '').trim() : '';
                    }
                    return (rowValues[index] || '').trim();
                };

                const newCases = [];
                
                // --- NUEVO: Permitir Sobrescribir Región ---
                let overrideRegion = false;
                if (countryFilter !== 'Todos') {
                    overrideRegion = confirm(`¿Deseas asignar todos los casos importados a la región "${countryFilter}"?\n\n(Aceptar = Usar "${countryFilter}" / Cancelar = Usar país del CSV)`);
                }
                for (let i = 0; i < rows.length; i++) {
                    const rowValues = rows[i];
                    if (!rowValues || rowValues.length === 0) continue;
                    
                    const caseNum = getVal(rowValues, 'Case Number');
                    if (!caseNum) continue;

                    const mailingCountry = getVal(rowValues, 'Mailing Country') || '';
                    if (!mailingCountry) {
                        alert(`Error en fila ${i + 2}: Falta "Mailing Country". Abortando importación.`);
                        return;
                    }

                    // Cálculo de Age basado en fecha de apertura (Copiado de salesforce-cases/page.js para consistencia)
                    const openedRaw = getVal(rowValues, 'Date/Time Opened');
                    let ageDisplay = '0 días';
                    let openedDisplay = openedRaw;

                    if (openedRaw) {
                        const openedDate = new Date(openedRaw);
                        if (!isNaN(openedDate.getTime())) {
                            const now = new Date();
                            const diffTime = Math.abs(now - openedDate);
                            const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
                            ageDisplay = diffDays === 1 ? '1 día' : `${diffDays} días`;
                            openedDisplay = openedDate.toLocaleDateString(); // Solo fecha
                        }
                    }

                    newCases.push({
                        caseNumber: caseNum,
                        subject: getVal(rowValues, 'Subject') || 'Sin Asunto',
                        requestedFor: getVal(rowValues, 'Requested For') || 'Desconocido',
                        priority: getVal(rowValues, 'Priority') || 'Medium',
                        status: getVal(rowValues, 'Status') || 'New',
                        country: overrideRegion ? countryFilter : mailingCountry,
                        mailingStreet: getVal(rowValues, 'Mailing Street') || '',
                        mobile: getVal(rowValues, 'Mobile') || '',
                        email: getVal(rowValues, 'Contact: Email') || '',
                        zipCode: getVal(rowValues, 'Mailing Zip/Postal Code') || '',
                        dateOpened: openedDisplay,
                        startDate: getVal(rowValues, 'Start Date') || '',
                        caseRecordType: getVal(rowValues, 'Case Record Type') || '',
                        resourceType: getVal(rowValues, 'Resource Type') || '',
                        caseOwner: getVal(rowValues, 'Case Owner Alias') || '',
                        age: ageDisplay,
                        description: getVal(rowValues, 'Description') || ''
                    });
                }
                
                // --- INTEGRACION: Importar también como casos SFDC ---
                if (newCases.length > 0) {
                    await importSfdcCases(newCases);
                }

                let ticketsCreated = 0;
                let casesProcessed = 0;
                let ticketsSkipped = 0;

                if (importMode === 'SFDC') {
                    // --- MODO SFDC: Con reglas de Agrupación y Clasificación ---
                    const groups = {};
                    newCases.forEach(c => {
                        const employeeName = extractEmployeeName(c.subject, c.requestedFor);
                        const classification = classifyAction(c.subject);
                        
                        const dateRaw = c.dateOpened ? c.dateOpened.split(/[ T]/)[0] : 'nodate';
                        const normalizeName = (val) => (val || '').normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
                        const groupKey = `${normalizeName(employeeName)}_${classification.action}_${dateRaw}`;
                        
                        if (!groups[groupKey]) {
                            groups[groupKey] = {
                                employeeName,
                                action: classification.action,
                                needsWarning: classification.needsWarning,
                                hasSwapBundle: classification.isSwapBundle || false,
                                cases: []
                            };
                        }
                        groups[groupKey].cases.push(c);
                        if (classification.needsWarning) {
                            groups[groupKey].needsWarning = true;
                        }
                        if (classification.isSwapBundle) {
                            groups[groupKey].hasSwapBundle = true;
                        }
                    });

                    const groupEntries = Object.values(groups);

                    // Helper: normaliza texto para comparaciones
                    const normalizeStr = (v) => (v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
                    // Helper: clasifica el tipo de servicio para comparación
                    const getLogType = (act) => act === 'ENTREGA' ? 'entrega' : act === 'REEMPLAZO' ? 'reemplazo' : 'recolección';
                    // Statuses que se consideran cerrados (no fusionamos con ellos)
                    const closedStatuses = ['resuelto', 'cerrado', 'servicio facturado', 'caso sfdc cerrado', 'cancelado', 'entregado', 'finalizado', 'no requiere accion'];

                    let ticketsMerged = 0;

                    for (const groupData of groupEntries) {
                        const { employeeName, action, needsWarning, hasSwapBundle, cases: group } = groupData;
                        
                        // Filtrar casos que ya existen en tickets o tareas logísticas
                        const uniqueGroupCases = group.filter(c => {
                            const cNum = String(c.caseNumber || '').trim();
                            if (!cNum) return false;
                            const alreadyExists = (
                                (tickets && tickets.some(t => 
                                    String(t.id).trim() === cNum || 
                                    (t.salesforceCase && String(t.salesforceCase).trim() === cNum) ||
                                    (t.associatedCases && t.associatedCases.some(ac => String(ac.caseNumber || ac.case_number).trim() === cNum)) ||
                                    (t.excludedCases && t.excludedCases.some(ec => String(ec).trim() === cNum)) ||
                                    (t.subject && t.subject.includes(cNum)) ||
                                    (t.internalNotes && t.internalNotes.some(n => {
                                        if (typeof n === 'string') return n.includes(cNum);
                                        if (n && typeof n === 'object' && (n.content || n.text)) return (n.content || n.text).includes(cNum);
                                        return false;
                                    }))
                                )) || 
                                (logisticsTasks && logisticsTasks.some(tk => String(tk.case_number || tk.caseNumber).trim() === cNum))
                            );

                            if (alreadyExists) {
                                ticketsSkipped++;
                                return false;
                            }
                            return true;
                        });

                        if (uniqueGroupCases.length === 0) continue;

                        // ── ANTI-DUPLICADO: Buscar ticket activo con mismo empleado + mismo tipo ──
                        // Si ya existe un ticket abierto para este empleado con el mismo tipo de
                        // servicio (ej. Recolección), fusionamos en vez de crear uno nuevo.
                        const expectedLogType = getLogType(action);
                        const existingActiveTicket = tickets && tickets.find(t => {
                            if (!t || !t.status) return false;
                            if (closedStatuses.includes(t.status.toLowerCase().trim())) return false;
                            const sameRequester = normalizeStr(t.requester) === normalizeStr(employeeName);
                            const tType = normalizeStr(t.logistics?.type || t.type || '');
                            const sameType = tType.includes(expectedLogType) || expectedLogType.includes(tType);
                            return sameRequester && sameType;
                        });

                        if (existingActiveTicket) {
                            // ── MODO FUSIÓN: Añadir solo los casos verdaderamente nuevos al ticket existente ──
                            const existingCaseNums = new Set(
                                (existingActiveTicket.associatedCases || []).map(ac => String(ac.caseNumber || ac.case_number || '').trim())
                            );
                            const casesToMerge = uniqueGroupCases.filter(c => !existingCaseNums.has(String(c.caseNumber).trim()));

                            if (casesToMerge.length > 0) {
                                const mergedAssociatedCases = [
                                    ...(existingActiveTicket.associatedCases || []),
                                    ...casesToMerge.map(c => ({
                                        caseNumber: c.caseNumber,
                                        subject: c.subject,
                                        status: c.status,
                                        priority: c.priority,
                                        dateOpened: c.dateOpened,
                                        logistics: {
                                            address: normalizeSfdcOfficeAddress(existingActiveTicket.logistics?.address || c.country).address,
                                            phone: existingActiveTicket.logistics?.phone || c.mobile || '',
                                            email: existingActiveTicket.logistics?.email || c.email || '',
                                            method: '',
                                            status: 'Pendiente'
                                        }
                                    }))
                                ];

                                const mergeNote = `=== AUTOMATIZACIÓN: CASOS FUSIONADOS (${new Date().toLocaleDateString()}) ===\n` +
                                    `Se han añadido ${casesToMerge.length} nuevo(s) caso(s) SFDC a este ticket existente de ${employeeName}:\n` +
                                    casesToMerge.map(c => `• [SFDC-${c.caseNumber}] ${c.subject}`).join('\n') +
                                    `\n\n⚠️ Este ticket fue actualizado automáticamente en lugar de crear un duplicado.`;

                                const existingNotes = existingActiveTicket.internalNotes || [];
                                await updateTicket(existingActiveTicket.id, {
                                    associatedCases: mergedAssociatedCases,
                                    internalNotes: [...existingNotes, mergeNote]
                                });
                                ticketsMerged++;
                                casesProcessed += casesToMerge.length;
                            } else {
                                // Todos los casos ya estaban en el ticket existente
                                ticketsSkipped += uniqueGroupCases.length;
                            }
                            continue; // Pasar al siguiente grupo sin crear ticket nuevo
                        }

                        // ── MODO NORMAL: No existe ticket activo previo — crear uno nuevo ──
                        const mainCase = uniqueGroupCases[0];
                        const siblings = uniqueGroupCases.slice(1);

                        // Historial de Contacto
                        const historicalContact = findContactDetailsFromHistory(employeeName, tickets);
                        const rawMainAddress = mainCase.mailingStreet && mainCase.country ? `${mainCase.mailingStreet}, ${mainCase.country} ${mainCase.zipCode}` : '';
                        const normalizedMain = normalizeSfdcOfficeAddress(rawMainAddress, '');
                        let contactInfo = {
                            address: normalizedMain.address,
                            floorDept: normalizedMain.floorDept,
                            phone: mainCase.mobile || '',
                            email: mainCase.email || ''
                        };
                        
                        if (historicalContact && (historicalContact.address || historicalContact.phone || historicalContact.email)) {
                            if (historicalContact.address) {
                                const normalizedHist = normalizeSfdcOfficeAddress(historicalContact.address, historicalContact.floorDept || '');
                                contactInfo.address = normalizedHist.address;
                                contactInfo.floorDept = normalizedHist.floorDept;
                            }
                            if (historicalContact.phone) contactInfo.phone = historicalContact.phone;
                            if (historicalContact.email) contactInfo.email = historicalContact.email;
                        }

                        // Limpieza de Asunto y Formateo Final
                        let cleanSubject = mainCase.subject.replace(/\[SFDC-[^\]]+\]\s*/g, '').trim();
                        const ticketSubject = `${cleanSubject}${siblings.length > 0 ? ` (+ ${siblings.length} casos agrupados)` : ''}`;

                        const ticketData = {
                            subject: ticketSubject,
                            salesforceCase: mainCase.caseNumber,
                            requester: employeeName,
                            priority: mainCase.priority === 'High' ? 'Alta' : 'Media',
                            status: hasSwapBundle ? 'Bloqueado / A la Espera' : 'Pendiente',
                            client: getClientName(mainCase.country),
                            logistics: {
                                address: contactInfo.address || mainCase.country,
                                floorDept: contactInfo.floorDept,
                                phone: contactInfo.phone,
                                email: contactInfo.email,
                                type: action === 'ENTREGA' ? 'Entrega' : (action === 'REEMPLAZO' ? 'Reemplazo' : 'Recolección')
                            },
                            associatedCases: uniqueGroupCases.map(c => ({
                                caseNumber: c.caseNumber,
                                subject: c.subject,
                                status: c.status,
                                priority: c.priority,
                                dateOpened: c.dateOpened,
                                logistics: {
                                    address: contactInfo.address || c.country,
                                    phone: contactInfo.phone,
                                    email: contactInfo.email,
                                    method: '',
                                    status: 'Pendiente'
                                }
                            }))
                        };

                        ticketData.internalNotes = [];

                        if (siblings.length > 0) {
                            const siblingNotes = siblings.map(s => `• Caso Adicional: [SFDC-${s.caseNumber}] ${s.subject}`).join('\n');
                            ticketData.internalNotes.push(`=== AUTOMATIZACIÓN: CASOS AGRUPADOS ===\nSe han agrupado ${siblings.length} casos adicionales para este flujo físico en el mismo día para ${employeeName}:\n${siblingNotes}`);
                        }

                        if (needsWarning) {
                            ticketData.internalNotes.push(`⚠️ ATENCIÓN: Estar atentos al próximo nuevo caso de RETIRO, ya que en los próximos días ingresará un caso para ir a buscar el asset reemplazado o dañado. O tal vez no se requiera acción porque el asset fue robado o extraviado.`);
                        }
                        
                        if (ticketData.internalNotes.length > 0) {
                            ticketData.description = (mainCase.description || '') + '\n\n' + ticketData.internalNotes.join('\n\n');
                        }

                        await addTicket(ticketData);
                        ticketsCreated++;
                        casesProcessed += uniqueGroupCases.length;
                    }

                    const mergedMsg = ticketsMerged > 0 ? ` | ${ticketsMerged} fusionados en tickets existentes` : '';
                    showToast(`Importación completa: ${ticketsCreated} creados, ${casesProcessed} casos procesados${mergedMsg} (${ticketsSkipped} omitidos).`, 'success');
                } else {
                    // --- MODO STANDARD: Sin ninguna regla (Comportamiento actual) ---
                    for (const c of newCases) {
                        const alreadyExists = tickets.some(t => 
                            (t.subject && t.subject.includes(c.caseNumber)) || 
                            (t.associatedCases && t.associatedCases.some(ac => ac.caseNumber === c.caseNumber)) ||
                            (t.internalNotes && t.internalNotes.some(n => {
                                if (typeof n === 'string') return n.includes(c.caseNumber);
                                if (n && typeof n === 'object' && n.content) return n.content.includes(c.caseNumber);
                                return false;
                            }))
                        );

                        if (alreadyExists) {
                            ticketsSkipped++;
                            continue;
                        }

                        const subject = `[SFDC-${c.caseNumber}] ${c.subject}`;
                        const rawCaseAddr = c.mailingStreet && c.country ? `${c.mailingStreet}, ${c.country} ${c.zipCode}` : c.country;
                        const normalizedCaseAddr = normalizeSfdcOfficeAddress(rawCaseAddr, '');
                        
                        const newTicketData = {
                            subject: subject,
                            requester: c.requestedFor,
                            priority: c.priority === 'High' ? 'Alta' : 'Media',
                            status: 'Pendiente',
                            client: getClientName(c.country),
                            internalNotes: [],
                            logistics: {
                                address: normalizedCaseAddr.address || c.country,
                                floorDept: normalizedCaseAddr.floorDept,
                                phone: c.mobile || '',
                                email: c.email || '',
                                type: 'Entrega'
                            },
                            associatedCases: [{
                                caseNumber: c.caseNumber,
                                subject: c.subject,
                                status: c.status,
                                priority: c.priority,
                                dateOpened: c.dateOpened,
                                logistics: {
                                    address: normalizedCaseAddr.address || c.country,
                                    phone: c.mobile || '',
                                    email: c.email || '',
                                    method: '',
                                    status: 'Pendiente'
                                }
                            }]
                        };

                        await addTicket(newTicketData);
                        ticketsCreated++;
                        casesProcessed++;
                    }

                    showToast(`Importación completa: ${casesProcessed} casos procesados. ${ticketsCreated} servicios creados (${ticketsSkipped} omitidos por ya existir).`, 'success');
                }

            } catch (err) {
                console.error("Error procesando CSV:", err);
                alert("Error al procesar el archivo CSV: " + err.message);
            }
            e.target.value = null; // reset 
        };
        reader.readAsArrayBuffer(file);
    };

    const handleSelectAll = (e) => {
        if (e.target.checked) {
            setSelectedTickets(sortedAndFilteredTickets.map(t => t.id));
        } else {
            setSelectedTickets([]);
        }
    };

    const handleSelectOne = (id) => {
        setSelectedTickets(prev =>
            prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
        );
    };

    const handleBulkDelete = () => {
        if (confirm(`¿Estás seguro de que deseas eliminar ${selectedTickets.length} tickets seleccionados?`)) {
            deleteTickets(selectedTickets);
            setSelectedTickets([]);
        }
    };

    const handleMergeTickets = async () => {
        if (selectedTickets.length < 2) return;
        
        const selectedObjects = (tickets || []).filter(t => selectedTickets.includes(t.id));
        const firstRequester = selectedObjects[0].requester;
        const differentRequester = selectedObjects.some(t => t.requester !== firstRequester);
        
        if (differentRequester) {
            if (!confirm("Los servicios seleccionados pertenecen a diferentes solicitantes. ¿Estás seguro de que deseas fusionarlos de todos modos?")) {
                return;
            }
        } else {
            if (!confirm(`¿Estás seguro de que deseas fusionar los ${selectedTickets.length} servicios de ${firstRequester} en uno solo?`)) {
                return;
            }
        }
        
        // Ordenar por ID para mantener el más viejo (menor ID) como primario
        selectedObjects.sort((a, b) => {
            const numA = parseInt(a.id.split('-')[1]) || 0;
            const numB = parseInt(b.id.split('-')[1]) || 0;
            return numA - numB;
        });
        
        const primary = selectedObjects[0];
        const sources = selectedObjects.slice(1);
        const sourceIds = sources.map(s => s.id);
        
        try {
            // 1. Unificar asociados
            let mergedCases = primary.associatedCases ? [...primary.associatedCases] : [];
            
            // Garantizar que el caso primario principal esté listado en asociados
            const matchPrimary = primary.subject.match(/\[SFDC-(\d+)\]/i);
            if (matchPrimary) {
                const pCaseNum = matchPrimary[1];
                if (!mergedCases.some(mc => mc.caseNumber === pCaseNum)) {
                    const subText = primary.subject.replace(/\[SFDC-\d+\]\s*/i, '').replace(/\s*\(\+\s*\d+\s*casos agrupados\)/i, '');
                    mergedCases.push({
                        caseNumber: pCaseNum,
                        subject: subText,
                        status: primary.status,
                        priority: primary.priority === 'Alta' ? 'High' : 'Medium',
                        dateOpened: primary.date || new Date().toISOString().split('T')[0],
                        logistics: {
                            address: primary.logistics?.address || '',
                            phone: primary.logistics?.phone || '',
                            email: primary.logistics?.email || '',
                            method: '',
                            status: 'Pendiente'
                        }
                    });
                }
            }
            
            // Extraer y agrupar de los tickets secundarios
            sources.forEach(src => {
                const srcCases = src.associatedCases || [];
                srcCases.forEach(c => {
                    if (!mergedCases.some(mc => mc.caseNumber === c.caseNumber)) {
                        mergedCases.push(c);
                    }
                });
                
                const match = src.subject.match(/\[SFDC-(\d+)\]/i);
                if (match) {
                    const caseNum = match[1];
                    if (!mergedCases.some(mc => mc.caseNumber === caseNum)) {
                        const subText = src.subject.replace(/\[SFDC-\d+\]\s*/i, '').replace(/\s*\(\+\s*\d+\s*casos agrupados\)/i, '');
                        mergedCases.push({
                            caseNumber: caseNum,
                            subject: subText,
                            status: src.status,
                            priority: src.priority === 'Alta' ? 'High' : 'Medium',
                            dateOpened: src.date || new Date().toISOString().split('T')[0],
                            logistics: {
                                address: src.logistics?.address || '',
                                phone: src.logistics?.phone || '',
                                email: src.logistics?.email || '',
                                method: '',
                                status: 'Pendiente'
                            }
                        });
                    }
                }
            });
            
            // 2. Combinar notas internas
            let mergedNotes = primary.internalNotes ? [...primary.internalNotes] : [];
            sources.forEach(src => {
                if (src.internalNotes && src.internalNotes.length > 0) {
                    mergedNotes.push(`=== NOTAS FUSIONADAS DE ${src.id} ===`);
                    src.internalNotes.forEach(note => {
                        mergedNotes.push(note);
                    });
                }
            });
            
            mergedNotes.push(`=== FUSIÓN DE SERVICIOS [${new Date().toLocaleString()}] ===\nSe fusionaron los servicios: ${sourceIds.join(', ')} en este servicio por el usuario ${currentUser?.name || 'Operador'}.`);
            
            // Actualizar ticket principal en DB
            const updatedSubject = primary.subject.includes('casos agrupados') 
                ? primary.subject 
                : `${primary.subject} (+ casos agrupados)`;
                
            const { error: primaryError } = await supabase.from('tickets').update({
                associated_assets: mergedCases,
                internal_notes: mergedNotes,
                subject: updatedSubject
            }).eq('id', primary.id);
            
            if (primaryError) throw primaryError;
            
            // 3. Mover tareas logísticas al ticket principal
            const { error: taskError } = await supabase.from('logistics_tasks')
                .update({ ticket_id: primary.id })
                .in('ticket_id', sourceIds);
                
            if (taskError) {
                console.error("Error moving logistics tasks:", taskError);
            }
            
            // 4. Mover inventario relacionado
            const { error: assetError } = await supabase.from('assets')
                .update({ sfdc_case: primary.id })
                .in('sfdc_case', sourceIds);
                
            if (assetError) {
                console.error("Error moving assets:", assetError);
            }
            
            // 5. Eliminar tickets secundarios
            const { error: deleteError } = await supabase.from('tickets')
                .delete()
                .in('id', sourceIds);
                
            if (deleteError) throw deleteError;
            
            // 6. Recargar estado local
            await refreshData();
            
            setSelectedTickets([]);
            showToast("Servicios fusionados con éxito", "success");
        } catch (err) {
            console.error("Error during merge:", err);
            alert("Error al fusionar servicios: " + err.message);
        }
    };

    const { isSubmitting: isSubmittingManual, safeSubmit: safeSubmitTicket } = useSafeSubmit();

    
    const handleCreate = async (e) => {
        if (e) e.preventDefault();
        
        if (!newTicket.subject || !newTicket.requester) {
            showToast("Por favor completa el Asunto y Solicitante", "error");
            return;
        }

        await safeSubmitTicket(async () => {
            const clean = (str) => typeof str === 'string' ? str.trim().replace(/[\r\n\t\0]+/g, ' ') : String(str || '');
            
            const caseNumClean = newTicket.caseNumber ? String(newTicket.caseNumber).trim() : '';
            
            const ticketData = {
                sycompCase: newTicket.sycompCase,
                country: countryFilter,
                floor: newTicket.floor,
                ...newTicket,
                subject: clean(newTicket.subject),
                requester: clean(newTicket.requester),
                associatedCases: caseNumClean !== '' ? [{
                    caseNumber: clean(caseNumClean).replace(/\s/g, ''),
                    subject: clean(newTicket.subject),
                    logistics: {
                        address: clean(newTicket.address),
                        addressStatus: newTicket.addressStatus || 'idle',
                        phone: clean(newTicket.phone),
                        email: clean(newTicket.email),
                        method: '',
                        status: 'Pendiente'
                    }
                }] : [],
                logistics: {
                    address: clean(newTicket.address),
                    phone: clean(newTicket.phone),
                    email: clean(newTicket.email),
                    type: newTicket.type,
                      method: '',
                      deliveryPerson: '',
                      addressStatus: newTicket.addressStatus || 'idle'
                }
            };
            const createdTicket = await addTicket(ticketData);
            console.log("Manual ticket created:", createdTicket);
            closeModal();
            
            if (createdTicket?.id) {
                showToast("Servicio creado correctamente", "success");
                router.push(`/dashboard/tickets/${createdTicket.id}`);
            }
        }).catch(error => {
            console.error("Error creating ticket:", error);
            showToast("Error al crear el servicio: " + (error.message || "Error desconocido"), "error");
            setTimeout(() => {
                alert("Error del sistema al guardar: " + (error.message || JSON.stringify(error)) + "\nPor favor avísale a soporte.");
            }, 100);
        });
    };

    const handleSort = (key) => {
        let direction = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const sortedAndFilteredTickets = React.useMemo(() => {
        // ... (existing filter/sort logic remains same)
        let result = (tickets || []).filter(t => {
            const associatedTasks = (logisticsTasks || []).filter(tk => String(tk.ticket_id) === String(t.id));
            const taskRecipients = associatedTasks.map(tk => String(tk.recipient || '').toLowerCase());
            const taskAddresses = associatedTasks.map(tk => String(tk.address || '').toLowerCase());
            const matchesSearch = String(t.subject || '').toLowerCase().includes(filter.toLowerCase()) ||
                String(t.requester || '').toLowerCase().includes(filter.toLowerCase()) ||
                String(t.id || '').toLowerCase().includes(filter.toLowerCase()) ||
                taskRecipients.some(rec => rec.includes(filter.toLowerCase())) ||
                taskAddresses.some(addr => addr.includes(filter.toLowerCase()));

            const isCurrentMonth = (dateStr) => {
                if (!dateStr) return false;
                const tDate = new Date(dateStr.includes('T') ? dateStr : dateStr + 'T00:00:00');
                const now = new Date();
                return tDate.getFullYear() === now.getFullYear() && tDate.getMonth() === now.getMonth();
            };

            const activeStatusFilters = Array.isArray(columnFilters.statuses) ? columnFilters.statuses : [];
            const hasStatusFilter = activeStatusFilters.length > 0;
            const matchesStatus = !hasStatusFilter || activeStatusFilters.some(st =>
                st === 'Resuelto'
                    ? (t.status === 'Resuelto' && isCurrentMonth(t.date))
                    : t.status === st
            );
            const matchesRequester = !columnFilters.requester || String(t.requester || '').toLowerCase().includes(columnFilters.requester.toLowerCase());

            // Excluir cerrados/resueltos de la vista por defecto, a menos que estemos buscando por texto o filtrando por estado
            const isNotResolved = (filter.trim().length > 0 || hasStatusFilter) ? true : isTicketActive(t);

            // Filtrado por Cliente (campo explícito)
            // Aislamiento por Cliente
            const expectedClient = getClientName(countryFilter);
            const matchesCountry = expectedClient === 'Todos' || t.client === expectedClient;

            // Filtrado por Tipo (Delivery, Collection, New Hire)
            // Helper New Hire
            const isNewHire = (t) => {
                const isNewHireSubject = String(t.subject || '').toLowerCase().includes('new hire') || String(t.subject || '').toLowerCase().includes('nuevo ingreso');
                let isFutureDate = false;
                if (t.logistics?.date) {
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    const rawDate = t.deliveryCompletedDate || t.closedDate || t.date;
                    const ticketDate = new Date((rawDate && typeof rawDate === 'string' && !rawDate.includes('T') ? rawDate + 'T00:00:00' : rawDate));
                    ticketDate.setHours(0, 0, 0, 0);
                    if (ticketDate > today) isFutureDate = true;
                }
                return isNewHireSubject || isFutureDate;
            };

            let matchesType = true;
            if (filterType === 'DELIVERY') {
                matchesType = !String(t.subject || '').toLowerCase().includes('collection') && !String(t.subject || '').toLowerCase().includes('offboarding') && !isNewHire(t);
            } else if (filterType === 'COLLECTION') {
                matchesType = String(t.subject || '').toLowerCase().includes('collection') || String(t.subject || '').toLowerCase().includes('offboarding');
            } else if (filterType === 'NEW_HIRE') {
                matchesType = isNewHire(t);
            }

            return matchesSearch && matchesStatus && matchesRequester && isNotResolved && matchesCountry && matchesType;
        });

        if (sortConfig.key) {
            result.sort((a, b) => {
                const valA = a[sortConfig.key] || '';
                const valB = b[sortConfig.key] || '';
                if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
                if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
                // Si son iguales, ordenamos por ID numérico descendente para que el último creado quede arriba
                const numA = parseInt((a.id || '').split('-')[1]) || 0;
                const numB = parseInt((b.id || '').split('-')[1]) || 0;
                if (numA !== numB) return numB - numA; // Siempre desc para el secundario
                return 0;
            });
        }
        return result;
    }, [tickets, filter, sortConfig, columnFilters, countryFilter, filterType]);

    // Diccionario rápido ticket.id -> info de notas/contacto humano (objeto plano para no colisionar con el ícono Map)
    const ticketNotesById = React.useMemo(() => {
        const dict = Object.create(null);
        (sortedAndFilteredTickets || []).forEach(t => {
            if (t && t.id !== undefined && t.id !== null) {
                dict[String(t.id)] = getTicketContactNotesInfo(t);
            }
        });
        return dict;
    }, [sortedAndFilteredTickets]);

    const baseDisplayedTickets = React.useMemo(() => {
        if (!mapFilteredTicketIds) return sortedAndFilteredTickets;
        const allowed = new Set(mapFilteredTicketIds);
        return sortedAndFilteredTickets.filter(t => allowed.has(t.id));
    }, [sortedAndFilteredTickets, mapFilteredTicketIds]);

    const contactFilterCounts = React.useMemo(() => {
        let withNotes = 0;
        let uncontacted = 0;
        baseDisplayedTickets.forEach(t => {
            if (ticketNotesById[String(t.id)]?.hasNotes) withNotes += 1;
            else uncontacted += 1;
        });
        return { all: baseDisplayedTickets.length, withNotes, uncontacted };
    }, [baseDisplayedTickets, ticketNotesById]);

    const tableDisplayedTickets = React.useMemo(() => {
        if (contactFilter === 'WITH_NOTES') {
            return baseDisplayedTickets.filter(t => ticketNotesById[String(t.id)]?.hasNotes);
        }
        if (contactFilter === 'UNCONTACTED') {
            return baseDisplayedTickets.filter(t => !ticketNotesById[String(t.id)]?.hasNotes);
        }
        return baseDisplayedTickets;
    }, [baseDisplayedTickets, contactFilter, ticketNotesById]);

    const statsByType = React.useMemo(() => {
        // Filter by country first to match the view logic roughly (ignoring status for now or keeping it consistent?)
        // The original logic in Cases filtered by country. Here we probably should too.
        // But `tickets` here includes all statuses. We usually care about active tickets for these counts.
        const activeTickets = (tickets || []).filter(t => isTicketActive(t));

        const expectedClient = getClientName(countryFilter);
        const filteredByCountry = activeTickets.filter(t => expectedClient === 'Todos' || t.client === expectedClient);

        const isNewHire = (t) => {
            const isNewHireSubject = String(t.subject || '').toLowerCase().includes('new hire') || String(t.subject || '').toLowerCase().includes('nuevo ingreso');
            let isFutureDate = false;
            if (t.logistics?.date) {
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                const rawDate = t.deliveryCompletedDate || t.closedDate || t.date;
                const ticketDate = new Date((rawDate && typeof rawDate === 'string' && !rawDate.includes('T') ? rawDate + 'T00:00:00' : rawDate));
                ticketDate.setHours(0, 0, 0, 0);
                if (ticketDate > today) isFutureDate = true;
            }
            return isNewHireSubject || isFutureDate;
        };

        const deliveryCount = filteredByCountry.filter(t => !String(t.subject || '').toLowerCase().includes('collection') && !String(t.subject || '').toLowerCase().includes('offboarding') && !isNewHire(t)).length;
        const collectionCount = filteredByCountry.filter(t => String(t.subject || '').toLowerCase().includes('collection') || String(t.subject || '').toLowerCase().includes('offboarding')).length;
        const newHireCount = filteredByCountry.filter(t => isNewHire(t)).length;

        return { delivery: deliveryCount, collection: collectionCount, newHire: newHireCount };
    }, [tickets, countryFilter, sfdcCases]);

    // Estadísticas para las tarjetas KPI
    // Estadísticas para las tarjetas KPI
    const stats = React.useMemo(() => {
        // Filter by client field
        const expectedClient = getClientName(countryFilter);
        const filteredByCountry = (tickets || []).filter(t => expectedClient === 'Todos' || t.client === expectedClient);

        const now = new Date();
        const currentYear = now.getFullYear();
        const currentMonth = now.getMonth();

        const isCurrentMonth = (dateStr) => {
            if (!dateStr) return false;
            const tDate = new Date(dateStr.includes('T') ? dateStr : dateStr + 'T00:00:00');
            return tDate.getFullYear() === currentYear && tDate.getMonth() === currentMonth;
        };

        return {
            total: filteredByCountry.filter(t => isTicketActive(t)).length,
            pendientes: filteredByCountry.filter(t => t.status === 'Pendiente').length,
            enProgreso: filteredByCountry.filter(t => t.status === 'En Progreso').length,
            bloqueados: filteredByCountry.filter(t => t.status === 'Bloqueado / A la Espera').length,
            resueltos: filteredByCountry.filter(t => t.status === 'Resuelto' && isCurrentMonth(t.date)).length
        };
    }, [tickets, countryFilter]);

    const SortIcon = ({ column }) => {
        if (sortConfig.key !== column) return <span style={{ opacity: 0.3, marginLeft: '4px' }}>↕</span>;
        return <span style={{ marginLeft: '4px', color: 'var(--primary-color)' }}>{sortConfig.direction === 'asc' ? '↑' : '↓'}</span>;
    };

    return (
        <div>
            {toast.show && (
                <div style={{
                    position: 'fixed',
                    bottom: '2rem',
                    right: '2rem',
                    backgroundColor: toast.type === 'success' ? '#10b981' : '#ef4444',
                    color: 'white',
                    padding: '1rem 1.5rem',
                    borderRadius: 'var(--radius-md)',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                    zIndex: 1000,
                    animation: 'fadeIn 0.3s ease-out',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    fontWeight: 500
                }}>
                    {toast.message}
                </div>
            )}
            <div style={{ marginBottom: '2rem' }} className="flex-mobile-column">
                <div>
                    <h1 style={{ fontSize: '1.8rem', fontWeight: 700, color: 'var(--text-main)' }}>Gestión de Servicios</h1>
                    <p style={{ color: 'var(--text-secondary)' }}>Gestiona y resuelve las incidencias reportadas de cliente {countryFilter}.</p>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                        <input
                            type="file"
                            ref={fileInputRef}
                            accept=".csv"
                            onChange={handleFileUpload}
                            style={{ display: 'none' }}
                        />
                        <Button
                            icon={Map}
                            onClick={() => setShowServicesMap(prev => !prev)}
                            style={{
                                backgroundColor: showServicesMap ? '#2563eb' : 'white',
                                borderColor: '#2563eb',
                                color: showServicesMap ? 'white' : '#2563eb',
                                fontWeight: 700,
                                boxShadow: 'var(--shadow-sm)'
                            }}
                        >
                            {showServicesMap ? 'Ocultar Mapa' : 'Ver Mapa de Servicios'}
                        </Button>
                        {getClientName(countryFilter).toUpperCase().includes('SFDC') && (
                            <Button 
                                onClick={() => triggerImport('SFDC')} 
                                style={{ 
                                    backgroundColor: 'white', 
                                    borderColor: '#00a1e0', 
                                    color: '#00a1e0',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    fontWeight: 600,
                                    boxShadow: 'var(--shadow-sm)'
                                }}
                            >
                                <svg viewBox="0 0 24 24" width="16" height="16" style={{ marginRight: '6px', fill: '#00a1e0', flexShrink: 0 }}>
                                    <path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z" />
                                </svg>
                                Importar SFDC
                            </Button>
                        )}
                        <Button 
                            icon={Upload} 
                            onClick={() => triggerImport('STANDARD')} 
                            variant="secondary"
                        >
                            Importar CSV
                        </Button>
                        <Button icon={Plus} onClick={() => {
                            setNewTicket({ ...newTicket, country: countryFilter });
                            setIsModalOpen(true);
                        }} style={{ backgroundColor: '#8b5cf6', borderColor: '#8b5cf6', color: 'white' }}>
                            Nuevo Servicio
                        </Button>
                    </div>
                    {canDelete && selectedTickets.length > 0 && (
                        <Button
                            variant="secondary"
                            size="sm"
                            icon={Trash2}
                            style={{ color: '#ef4444', borderColor: '#ef4444' }}
                            onClick={handleBulkDelete}
                        >
                            Eliminar ({selectedTickets.length})
                        </Button>
                    )}
                </div>
            </div>

            <div style={{ display: 'flex', gap: '2rem', marginBottom: '2.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <Card
                    className="p-4 clickable-card"
                    style={{
                        borderLeft: '4px solid #8b5cf6',
                        cursor: 'pointer',
                        backgroundColor: (columnFilters.statuses || []).length === 0 ? 'rgba(139, 92, 246, 0.15)' : 'var(--surface)',
                        transition: 'all 0.2s ease',
                        minWidth: '220px',
                        boxShadow: (columnFilters.statuses || []).length === 0 ? 'inset 0 0 0 1px #8b5cf6, var(--shadow-sm)' : 'var(--shadow-sm)',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                        padding: '1.5rem'
                    }}
                    onClick={() => setColumnFilters({ ...columnFilters, statuses: [] })}
                    title="Mostrar todos los servicios activos"
                >
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 0.5rem 0', color: 'var(--text-secondary)' }}>Total de Servicios</h3>
                    <h2 style={{ fontSize: '2.5rem', fontWeight: 800, margin: 0, color: 'var(--text-main)', lineHeight: '1' }}>{stats.total}</h2>
                </Card>

                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', maxWidth: '640px', alignItems: 'center' }}>
                    {[
                        { value: 'Pendiente', label: 'Pendiente', count: stats.pendientes, border: '#eab308', bg: '#fef08a', color: '#854d0e' },
                        { value: 'En Progreso', label: 'En Progreso', count: stats.enProgreso, border: '#3b82f6', bg: '#bfdbfe', color: '#1e40af' },
                        { value: 'Bloqueado / A la Espera', label: 'Bloqueado / A la Espera', count: stats.bloqueados, border: '#ef4444', bg: '#fecaca', color: '#991b1b' },
                        { value: 'Resuelto', label: 'Resuelto', count: stats.resueltos, border: '#22c55e', bg: '#bbf7d0', color: '#166534' }
                    ].map(pill => {
                        const isSelected = (columnFilters.statuses || []).includes(pill.value);
                        return (
                            <button
                                key={pill.value}
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => toggleStatusFilter(pill.value)}
                                title={isSelected ? `Quitar filtro ${pill.label}` : `Sumar filtro ${pill.label} (podés combinar varios)`}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.4rem',
                                    padding: '0.6rem 1.2rem',
                                    borderRadius: '9999px',
                                    border: isSelected ? `2px solid ${pill.border}` : '1px solid var(--border)',
                                    backgroundColor: isSelected ? pill.bg : 'var(--surface)',
                                    color: isSelected ? pill.color : 'var(--text-main)',
                                    fontWeight: isSelected ? 700 : 600,
                                    cursor: 'pointer',
                                    transition: 'all 0.15s ease',
                                    fontSize: '0.9rem',
                                    boxShadow: isSelected ? '0 2px 6px rgba(0,0,0,0.08)' : 'none'
                                }}
                            >
                                {isSelected && <Check size={14} strokeWidth={3} />}
                                <span>{pill.label}</span>
                                {pill.count > 0 && <span>({pill.count})</span>}
                            </button>
                        );
                    })}
                </div>
            </div>


            {showServicesMap && (
                <div style={{ marginBottom: '2rem', animation: 'fadeIn 0.25s ease-out' }}>
                    <Card style={{ padding: '1rem', border: '1.5px solid #bfdbfe' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                <Map size={20} style={{ color: '#2563eb' }} />
                                <div>
                                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)' }}>
                                        Mapa de Servicios por Zona de Proximidad
                                    </h3>
                                    <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                        Hacé clic en cualquier ubicación para ver los servicios cercanos, seleccionarlos en bloque o fusionarlos.
                                    </p>
                                </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                {mapFilteredTicketIds && (
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        onClick={() => setMapFilteredTicketIds(null)}
                                        style={{ borderColor: '#2563eb', color: '#2563eb', fontWeight: 700 }}
                                    >
                                        Mostrar todos en la tabla ({mapFilteredTicketIds.length} filtrados por zona) ✕
                                    </Button>
                                )}
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => setShowServicesMap(false)}
                                >
                                    Cerrar Mapa ✕
                                </Button>
                            </div>
                        </div>

                        <ServiceMap
                            tickets={sortedAndFilteredTickets.map(t => {
                                const associatedTasks = (logisticsTasks || []).filter(tk => String(tk.ticket_id) === String(t.id));
                                const fallbackTaskAddr = associatedTasks.find(tk => tk.address && tk.address.trim().length > 4)?.address || '';
                                return {
                                    ...t,
                                    displayAddress: t.logistics?.address || t.address || fallbackTaskAddr || ''
                                };
                            })}
                            selectedTickets={selectedTickets}
                            onToggleSelectTicket={(ticketId) => handleSelectOne(ticketId)}
                            onSelectMultipleTickets={(ids, shouldSelect = true) => {
                                setSelectedTickets(prev => {
                                    const next = new Set(prev);
                                    ids.forEach(id => {
                                        if (shouldSelect) next.add(id);
                                        else next.delete(id);
                                    });
                                    return Array.from(next);
                                });
                            }}
                            onFilterBySelection={(ids) => {
                                setMapFilteredTicketIds(ids);
                            }}
                            enableProximityTools={true}
                            countryFilter={countryFilter}
                        />
                    </Card>
                </div>
            )}

            <Card>
                

                <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', alignItems: 'center' }} className="flex-mobile-column">
                    {selectedTickets.length > 0 && canDelete ? (
                        <div style={{
                            flex: 1,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '1rem',
                            background: '#fee2e2',
                            border: '1px solid #fecaca',
                            padding: '0.5rem 1rem',
                            borderRadius: 'var(--radius-md)',
                            animation: 'fadeIn 0.3s ease-out'
                        }}>
                            <span style={{ fontWeight: 600, color: '#991b1b' }}>{selectedTickets.length} servicios seleccionados</span>
                            <Button size="sm" onClick={handleBulkDelete} style={{ backgroundColor: '#ef4444', borderColor: '#ef4444', color: 'white' }}>
                                <Trash2 size={16} style={{ marginRight: '0.5rem' }} /> Borrar Seleccionados
                            </Button>
                            {selectedTickets.length >= 2 && (
                                <Button 
                                    size="sm" 
                                    onClick={handleMergeTickets} 
                                    style={{ backgroundColor: '#8b5cf6', borderColor: '#8b5cf6', color: 'white' }}
                                >
                                    <GitMerge size={16} style={{ marginRight: '0.5rem' }} /> Fusionar Seleccionados
                                </Button>
                            )}
                            <Button variant="ghost" size="sm" onClick={() => setSelectedTickets([])} style={{ marginLeft: 'auto', color: '#64748b' }}>
                                Cancelar
                            </Button>
                        </div>
                    ) : (
                        <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
                            <Search size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
                            <input
                                type="text"
                                placeholder="Buscar servicios..."
                                value={filter}
                                onChange={(e) => setFilter(e.target.value)}
                                style={{
                                    width: '100%',
                                    padding: filter ? '0.6rem 2.2rem 0.6rem 2.5rem' : '0.6rem 1rem 0.6rem 2.5rem',
                                    borderRadius: 'var(--radius-md)',
                                    border: '1px solid var(--border)',
                                    outline: 'none',
                                    backgroundColor: 'var(--background)',
                                    color: 'var(--text-main)'
                                }}
                            />
                            {filter && (
                                <button
                                    type="button"
                                    onClick={() => setFilter('')}
                                    title="Borrar búsqueda"
                                    style={{
                                        position: 'absolute',
                                        right: '8px',
                                        top: '50%',
                                        transform: 'translateY(-50%)',
                                        border: 'none',
                                        background: 'transparent',
                                        color: 'var(--text-secondary)',
                                        cursor: 'pointer',
                                        fontSize: '0.85rem',
                                        fontWeight: 700,
                                        padding: '2px 6px',
                                        lineHeight: 1
                                    }}
                                >
                                    ✕
                                </button>
                            )}
                        </div>
                    )}
                    {!selectedTickets.length && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                            <button
                                type="button"
                                onClick={() => setContactFilter('ALL')}
                                style={{
                                    padding: '0.42rem 0.75rem',
                                    borderRadius: '999px',
                                    fontSize: '0.76rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    border: `1px solid ${contactFilter === 'ALL' ? 'var(--primary-color)' : 'var(--border)'}`,
                                    background: contactFilter === 'ALL' ? 'rgba(37, 99, 235, 0.1)' : 'var(--background)',
                                    color: contactFilter === 'ALL' ? 'var(--primary-color)' : 'var(--text-secondary)',
                                    whiteSpace: 'nowrap'
                                }}
                            >
                                Todos ({contactFilterCounts.all})
                            </button>
                            <button
                                type="button"
                                onClick={() => setContactFilter(contactFilter === 'UNCONTACTED' ? 'ALL' : 'UNCONTACTED')}
                                title="Mostrar únicamente los casos que aún no tienen notas ni contacto registrado"
                                style={{
                                    padding: '0.42rem 0.75rem',
                                    borderRadius: '999px',
                                    fontSize: '0.76rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    border: `1px solid ${contactFilter === 'UNCONTACTED' ? '#d97706' : 'rgba(217, 119, 6, 0.35)'}`,
                                    background: contactFilter === 'UNCONTACTED' ? '#f59e0b' : 'rgba(245, 158, 11, 0.08)',
                                    color: contactFilter === 'UNCONTACTED' ? '#ffffff' : '#b45309',
                                    whiteSpace: 'nowrap'
                                }}
                            >
                                Sin contactar ({contactFilterCounts.uncontacted})
                            </button>
                            <button
                                type="button"
                                onClick={() => setContactFilter(contactFilter === 'WITH_NOTES' ? 'ALL' : 'WITH_NOTES')}
                                title="Mostrar los casos que ya tienen notas o contacto registrado"
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    padding: '0.42rem 0.75rem',
                                    borderRadius: '999px',
                                    fontSize: '0.76rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    border: `1px solid ${contactFilter === 'WITH_NOTES' ? '#0284c7' : 'rgba(2, 132, 199, 0.35)'}`,
                                    background: contactFilter === 'WITH_NOTES' ? '#0284c7' : 'rgba(2, 132, 199, 0.08)',
                                    color: contactFilter === 'WITH_NOTES' ? '#ffffff' : '#0369a1',
                                    whiteSpace: 'nowrap'
                                }}
                            >
                                <Eye size={13} /> Con notas ({contactFilterCounts.withNotes})
                            </button>
                        </div>
                    )}
                    {((columnFilters.statuses || []).length > 0 || columnFilters.requester !== '' || filter !== '' || mapFilteredTicketIds || contactFilter !== 'ALL') && !selectedTickets.length && (
                        <Button variant="ghost" size="sm" onClick={() => {
                            setColumnFilters({ statuses: [], requester: '' });
                            setFilter('');
                            setMapFilteredTicketIds(null);
                            setContactFilter('ALL');
                        }}>Limpiar Filtros</Button>
                    )}
                </div>

                <div className="table-responsive">
                    
                    <div className="mobile-only">
                        {tableDisplayedTickets.map((ticket, index) => {
                            const isGrouped = ticket.associatedCases && ticket.associatedCases.length > 0;
                            const subjectPrefix = '';
                            const rawSubject = ticket.subject || 'Sin Asunto';
                                const cleanedSubject = rawSubject.replace(/\[SFDC-[\w\d]+\]\s*/gi, '').replace(/\s*\(\+.*\scasos agrupados\)/i, '').trim();
                                const subjectText = `${subjectPrefix}${cleanedSubject}`;
                            const notesInfo = ticketNotesById[String(ticket.id)] || { hasNotes: false, count: 0, tooltip: '' };
                            return (
                                <Card key={`mobile-${ticket.id}-${index}`} style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                        <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-main)' }}>{ticket.id}</div>
                                        <Badge variant={getStatusVariant(ticket.status)} style={{ fontSize: '0.75rem', padding: '2px 8px' }}>
                                            {ticket.status}
                                        </Badge>
                                    </div>
                                    <div style={{ fontWeight: 600, fontSize: '1rem', color: isGrouped ? 'var(--primary-color)' : 'var(--text-main)' }}>
                                        {subjectText}
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                                        <div style={{ width: '20px', height: '20px', borderRadius: '50%', background: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.6rem', fontWeight: 700, color: 'var(--text-main)' }}>
                                            {String(ticket.requester || '?').charAt(0)}
                                        </div>
                                        <span>{ticket.requester || 'Sin Solicitante'}</span>
                                        {notesInfo.hasNotes && (
                                            <Link
                                                href={`/dashboard/tickets/${ticket.id}?scrollTo=chat`}
                                                title={notesInfo.tooltip}
                                                style={{
                                                    display: 'inline-flex', alignItems: 'center', gap: '3px',
                                                    padding: '2px 7px', borderRadius: '999px',
                                                    background: 'rgba(2, 132, 199, 0.12)', color: '#0369a1',
                                                    border: '1px solid rgba(2, 132, 199, 0.3)',
                                                    fontSize: '0.68rem', fontWeight: 700, textDecoration: 'none'
                                                }}
                                            >
                                                <Eye size={12} />
                                                {notesInfo.count > 1 && <span>{notesInfo.count}</span>}
                                            </Link>
                                        )}
                                        {isTicketActive(ticket) && <ContactHoldBadge ticket={ticket} compact />}
                                    </div>
                                    <div style={{ marginTop: '0.5rem', display: 'flex', justifyContent: 'flex-end' }}>
                                        <Link href={`/dashboard/tickets/${ticket.id}`}>
                                            <Button variant="ghost" size="sm" style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                                <MoreVertical size={16} /> Ver Detalles
                                            </Button>
                                        </Link>
                                    </div>
                                </Card>
                            );
                        })}
                    </div>
                    <table className="desktop-only" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                        <thead>
                            <tr style={{ borderBottom: '1px solid var(--border)' }}>
                                {canDelete && (
                                    <th style={{ padding: '1rem', width: '40px' }}>
                                        <input
                                            type="checkbox"
                                            onChange={handleSelectAll}
                                            checked={tableDisplayedTickets.length > 0 && selectedTickets.length === tableDisplayedTickets.length}
                                            style={{ cursor: 'pointer', width: '16px', height: '16px' }}
                                        />
                                    </th>
                                )}
                                <th onClick={() => handleSort('id')} style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.875rem', cursor: 'pointer', userSelect: 'none' }}>ID <SortIcon column="id" /></th>
                                <th onClick={() => handleSort('requester')} style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.875rem', cursor: 'pointer', userSelect: 'none' }}>SOLICITANTE <SortIcon column="requester" /></th>
                                <th onClick={() => handleSort('subject')} style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.875rem', cursor: 'pointer', userSelect: 'none' }}>ASUNTO <SortIcon column="subject" /></th>
                                <th style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.875rem' }}>DIRECCIÓN</th>
                                <th onClick={() => handleSort('date')} style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.875rem', cursor: 'pointer', userSelect: 'none' }}>FECHA <SortIcon column="date" /></th>
                                <th onClick={() => handleSort('status')} style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.875rem', cursor: 'pointer', userSelect: 'none' }}>ESTADO <SortIcon column="status" /></th>
                                <th style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.875rem' }}>SRV</th>
                                <th style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.875rem' }}>DETALLE</th>
                            </tr>
                        </thead>
                        <tbody>
                            {tableDisplayedTickets.map((ticket, index) => {
                                // Determine if grouped
                                const isGrouped = ticket.associatedCases && ticket.associatedCases.length > 0;
                                const subjectPrefix = '';
                                const rawSubject = ticket.subject || 'Sin Asunto';
                                const cleanedSubject = rawSubject.replace(/\[SFDC-[\w\d]+\]\s*/gi, '').replace(/\s*\(\+.*\scasos agrupados\)/i, '').trim();
                                const subjectText = `${subjectPrefix}${cleanedSubject}`;
                                
                                // Logistics Address
                                const address = ticket.logistics?.address || ticket.address || '';
                                
                                // Type
                                const srvType = ticket.type || ticket.logistics?.type || 'No definido';
                                const typeStyles = getTypeStyles(srvType);

                                // Date formatting
                                const dateStr = ticket.date ? new Date(ticket.date).toLocaleDateString('es-AR') : '';

                                // Detectar si este ticket es un duplicado potencial
                                const isDuplicate = duplicateTicketIds.has(ticket.id);
                                const notesInfo = ticketNotesById[String(ticket.id)] || { hasNotes: false, count: 0, tooltip: '' };

                                return (
                                    <tr
                                        key={`${ticket.id}-${index}`}
                                        className="table-row-hover"
                                        title={isDuplicate ? '⚠️ Posible duplicado: existe otro servicio activo para este solicitante con el mismo tipo. Verificar manualmente.' : undefined}
                                        style={{
                                            borderBottom: '1px solid var(--border)',
                                            ...(isDuplicate ? {
                                                background: 'linear-gradient(90deg, rgba(37,99,235,0.07) 0%, rgba(37,99,235,0.03) 100%)',
                                                borderLeft: '3px solid #2563eb',
                                                boxShadow: 'inset 3px 0 0 #2563eb'
                                            } : {})
                                        }}
                                    >
                                        {canDelete && (
                                            <td style={{ padding: '1rem' }}>
                                                <input
                                                    type="checkbox"
                                                    checked={selectedTickets.includes(ticket.id)}
                                                    onChange={() => handleSelectOne(ticket.id)}
                                                    style={{ cursor: 'pointer', width: '16px', height: '16px' }}
                                                />
                                            </td>
                                        )}
                                        <td className="hover-container" style={{ padding: '1rem', fontWeight: 500, whiteSpace: 'nowrap' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                            {isDuplicate && (
                                                <span
                                                    title="Posible duplicado — mismo solicitante y tipo de servicio en otro ticket activo"
                                                    style={{
                                                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                                                        width: '18px', height: '18px', borderRadius: '50%',
                                                        background: '#2563eb', color: '#fff',
                                                        fontSize: '0.6rem', fontWeight: 800,
                                                        flexShrink: 0, cursor: 'help', lineHeight: 1
                                                    }}
                                                >2</span>
                                            )}
                                            {ticket.id}
                                            </div>
                                        </td>
                                        <td className="hover-container" style={{ padding: '1rem' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                                <div style={{ width: '24px', height: '24px', borderRadius: '50%', background: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', fontWeight: 700, flexShrink: 0 }}>
                                                    {String(ticket.requester || '?').charAt(0)}
                                                </div>
                                                <span style={{ fontWeight: 500 }}>{ticket.requester || 'Sin Solicitante'}</span>
                                                {notesInfo.hasNotes && (
                                                    <Link
                                                        href={`/dashboard/tickets/${ticket.id}?scrollTo=chat`}
                                                        title={notesInfo.tooltip}
                                                        style={{
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: '3px',
                                                            padding: '2px 7px',
                                                            borderRadius: '999px',
                                                            background: 'rgba(2, 132, 199, 0.12)',
                                                            color: '#0369a1',
                                                            border: '1px solid rgba(2, 132, 199, 0.3)',
                                                            fontSize: '0.7rem',
                                                            fontWeight: 700,
                                                            textDecoration: 'none',
                                                            flexShrink: 0
                                                        }}
                                                    >
                                                        <Eye size={13} />
                                                        {notesInfo.count > 1 && <span>{notesInfo.count}</span>}
                                                    </Link>
                                                )}
                                                {isTicketActive(ticket) && <ContactHoldBadge ticket={ticket} />}
                                            </div>
                                        </td>
                                        <td style={{ padding: '1rem', maxWidth: '250px' }}>
                                            <div style={{ fontWeight: 600, fontSize: '0.9rem', color: isGrouped ? 'var(--primary-color)' : 'inherit' }}>
                                                {subjectText}
                                            </div>
                                        </td>
                                        <td style={{ padding: '1rem', maxWidth: '200px', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                                            {address ? (
                                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '4px' }}>
                                                    <Map size={14} style={{ marginTop: '2px', flexShrink: 0 }} />
                                                    <span style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', textOverflow: 'ellipsis' }} title={address}>
                                                        {address}
                                                    </span>
                                                </div>
                                            ) : '-'}
                                        </td>
                                        <td className="hover-container" style={{ padding: '1rem', color: 'var(--text-secondary)', fontSize: '0.9rem', whiteSpace: 'nowrap' }}>
                                            {dateStr || ticket.date}
                                        </td>
                                        <td style={{ padding: '1rem' }}>
                                            <Badge 
                                                variant={getStatusVariant(ticket.status)} 
                                                style={{ fontSize: '0.75rem', padding: '4px 10px', boxShadow: 'var(--shadow-sm)', border: '1px solid currentColor', fontWeight: 600, whiteSpace: 'nowrap' }}
                                            >
                                                {ticket.status}
                                            </Badge>
                                        </td>
                                        <td style={{ padding: '1rem', whiteSpace: 'nowrap' }}>
                                            <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0.25rem 0.5rem', borderRadius: '0.375rem', fontSize: '0.75rem', fontWeight: 700, backgroundColor: typeStyles.bg, color: typeStyles.color, border: `1px solid ${typeStyles.color}` }} title={srvType}>
                                                {typeStyles.label}
                                            </div>
                                        </td>
                                        <td style={{ padding: '1rem' }}>
                                            <Link href={`/dashboard/tickets/${ticket.id}`}>
                                                <Button variant="ghost" size="sm" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}><MoreVertical size={16} /> Ver Detalles</Button>
                                            </Link>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </Card>

            <Modal isOpen={isModalOpen} onClose={() => closeModal()} title="Crear Nuevo Servicio" disableOutsideClick={true}>
                <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                    {/* 1) Tipo de Servicio */}
                    <div className="form-group">
                        <label className="form-label">Tipo de Servicio</label>
                        <select
                            className="form-select"
                            value={newTicket.type || 'Entrega'}
                            onChange={e => setNewTicket({ ...newTicket, type: e.target.value })}
                        >
                            <option value="Entrega">Entrega</option>
                            <option value="Recupero">Recupero</option>
                            <option value="Reemplazo">Reemplazo</option>
                            <option value="Garantia">Garantia</option>
                        </select>
                    </div>

                    {/* 2) Asunto */}
                    <div className="form-group">
                        <label className="form-label">Asunto</label>
                        <input
                            className="form-input"
                            placeholder="Ej: Problema con monitor"
                            value={newTicket.subject}
                            onChange={e => setNewTicket({ ...newTicket, subject: e.target.value })}
                        />
                    </div>

                    {/* 3) Solicitante */}
                    <div className="form-group" style={{ position: 'relative' }}>
                        <label className="form-label">Solicitante</label>
                        <input
                            className="form-input"
                            placeholder="Nombre del empleado"
                            value={newTicket.requester}
                            onChange={e => handleRequesterChange(e.target.value)}
                            onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                            autoComplete="off"
                        />
                        {showSuggestions && requesterSuggestions.length > 0 && (
                            <div style={{
                                position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 9999,
                                background: 'var(--surface, #ffffff)', backgroundColor: 'var(--surface, #ffffff)',
                                border: '1px solid var(--border)',
                                borderRadius: '8px', boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.25), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                                overflow: 'hidden', marginTop: '4px'
                            }}>
                                {requesterSuggestions.map((s, i) => (
                                    <div
                                        key={i}
                                        onMouseDown={() => applyRequesterSuggestion(s)}
                                        style={{
                                            padding: '0.65rem 1rem', cursor: 'pointer',
                                            background: 'var(--surface, #ffffff)', backgroundColor: 'var(--surface, #ffffff)',
                                            borderBottom: i < requesterSuggestions.length - 1 ? '1px solid var(--border)' : 'none',
                                            display: 'flex', flexDirection: 'column', gap: '3px',
                                            transition: 'background 0.15s ease'
                                        }}
                                        onMouseEnter={e => e.currentTarget.style.background = 'rgba(59, 130, 246, 0.08)'}
                                        onMouseLeave={e => e.currentTarget.style.background = 'var(--surface, #ffffff)'}
                                    >
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-main)' }}>{s.requester}</span>
                                            {s.client && (
                                                <span style={{ fontSize: '0.65rem', fontWeight: 600, padding: '1px 6px', borderRadius: '4px', background: 'rgba(59, 130, 246, 0.1)', color: 'var(--primary-color)' }}>
                                                    {s.client}
                                                </span>
                                            )}
                                        </div>
                                        {s.address && <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>📍 {s.address}</span>}
                                        {(s.phone || s.email) && (
                                            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'flex', gap: '8px' }}>
                                                {s.phone && <span>📞 {s.phone}</span>}
                                                {s.email && <span>✉ {s.email}</span>}
                                            </span>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* 4) Direccion & 5) Piso / Dpto */}
                    <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1rem' }}>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                Dirección Completa
                                {modalAddressStatus === 'valid' && <span style={{ fontSize: '0.7rem', color: '#22c55e', fontWeight: 700 }}>✓ Validada</span>}
                                {modalAddressStatus === 'invalid' && <span style={{ fontSize: '0.7rem', color: '#ef4444', fontWeight: 700 }}>⚠ No encontrada</span>}
                                {modalAddressStatus === 'api_error' && <span style={{ fontSize: '0.7rem', color: '#f59e0b', fontWeight: 700 }}>⚠ Sin validar</span>}
                            </label>
                            <div style={{ position: 'relative' }}>
                                {modalAddressStatus === 'valid'
                                    ? <CheckCircle2 size={12} style={{ position: 'absolute', left: '10px', top: '15px', color: '#22c55e' }} />
                                    : <MapPin size={12} style={{ position: 'absolute', left: '10px', top: '15px', color: 'var(--text-secondary)' }} />
                                }
                                <input
                                    className="form-input"
                                    style={{
                                        paddingLeft: '2.2rem',
                                        paddingRight: newTicket.address ? '80px' : '10px',
                                        height: 'auto',
                                        minHeight: '42px',
                                        fontSize: '1.1rem',
                                        fontWeight: 600,
                                        lineHeight: '1.4',
                                        background: 'var(--background)',
                                        color: 'var(--text-main)',
                                        borderColor: modalAddressStatus === 'valid' ? '#22c55e' : modalAddressStatus === 'invalid' ? '#ef4444' : 'var(--border)'
                                    }}
                                    placeholder="Ej: Av. Siempreviva 742"
                                    value={newTicket.address}
                                    onChange={e => { setModalAddressStatus('idle'); setNewTicket({ ...newTicket, address: e.target.value }); }}
                                />
                                {newTicket.address && (
                                    <button
                                        type="button"
                                        onClick={validateModalAddress}
                                        style={{
                                            position: 'absolute', right: '4px', top: '4px', bottom: '4px',
                                            border: 'none',
                                            background: modalAddressStatus === 'valid' ? '#dcfce7' : '#eff6ff',
                                            color: modalAddressStatus === 'valid' ? '#166534' : '#1d4ed8',
                                            borderRadius: '4px', padding: '0 8px',
                                            fontSize: '0.7rem', fontWeight: 600, cursor: 'pointer',
                                            display: 'flex', alignItems: 'center', gap: '4px'
                                        }}
                                    >
                                        {modalAddressStatus === 'validating' ? (
                                            <Loader2 size={12} className="animate-spin" />
                                        ) : modalAddressStatus === 'valid' ? (
                                            <><CheckCircle size={12} /> OK</>
                                        ) : (
                                            'Validar'
                                        )}
                                    </button>
                                )}
                            </div>
                        </div>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label">Piso y Departamento</label>
                            <div style={{ position: 'relative' }}>
                                <Hash size={12} style={{ position: 'absolute', left: '10px', top: '15px', color: 'var(--text-secondary)' }} />
                                <input
                                    className="form-input"
                                    style={{
                                        paddingLeft: '2.2rem',
                                        height: 'auto',
                                        minHeight: '42px',
                                        fontSize: '1.1rem',
                                        fontWeight: 600,
                                        lineHeight: '1.4',
                                        background: 'var(--background)',
                                        color: 'var(--text-main)'
                                    }}
                                    placeholder="Ej: Piso 5, Depto B"
                                    value={newTicket.floor}
                                    onChange={e => setNewTicket({ ...newTicket, floor: e.target.value })}
                                />
                            </div>
                        </div>
                    </div>

                    {/* 6) Telefono & 7) Correo */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label">Teléfono de contacto</label>
                            <div style={{ position: 'relative' }}>
                                <Phone size={12} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-secondary)' }} />
                                <input
                                    className="form-input"
                                    style={{ paddingLeft: '2.2rem', height: '32px', fontSize: '0.85rem' }}
                                    placeholder="Ej: +54 9 11..."
                                    value={newTicket.phone}
                                    onChange={e => setNewTicket({ ...newTicket, phone: e.target.value })}
                                />
                            </div>
                        </div>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label">Correo electrónico</label>
                            <div style={{ position: 'relative' }}>
                                <Mail size={12} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-secondary)' }} />
                                <input
                                    type="email"
                                    className="form-input"
                                    style={{ paddingLeft: '2.2rem', height: '32px', fontSize: '0.85rem' }}
                                    placeholder="Ej: usuario@empresa.com"
                                    value={newTicket.email}
                                    onChange={e => setNewTicket({ ...newTicket, email: e.target.value })}
                                />
                            </div>
                        </div>
                    </div>

                    {/* 8) Prioridad */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                        <div className="form-group">
                            <label className="form-label">Caso (Opcional)</label>
                            <input
                                className="form-input"
                                placeholder="Ej: SYC-12345"
                                value={newTicket.sycompCase}
                                onChange={e => setNewTicket({ ...newTicket, sycompCase: e.target.value })}
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Prioridad</label>
                        <select
                            className="form-select"
                            value={newTicket.priority || 'Media'}
                            onChange={e => setNewTicket({ ...newTicket, priority: e.target.value })}
                        >
                            <option value="Baja">Baja</option>
                            <option value="Media">Media</option>
                            <option value="Alta">Alta</option>
                        </select>
                    </div>
                    </div>

                    {/* 9) Caso SFDC (solo si el cliente tiene SFDC) */}
                    {getClientName(countryFilter).toUpperCase().includes('SFDC') && (
                        <div className="form-group" style={{ borderTop: '1px solid var(--border)', paddingTop: '1rem' }}>
                            <label className="form-label" style={{ color: 'var(--primary-color)' }}>Caso SFDC</label>
                            <input
                                className="form-input"
                                placeholder="Ej: 03102345"
                                value={newTicket.caseNumber}
                                onChange={e => setNewTicket({ ...newTicket, caseNumber: e.target.value })}
                            />
                        </div>
                    )}

                    <div className="flex-mobile-column" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
                        <Button type="button" variant="secondary" onClick={() => closeModal()} style={{ flex: 1 }} disabled={isSubmittingManual}>Cancelar</Button>
                        <Button type="button" onClick={handleCreate} style={{ flex: 1 }} disabled={isSubmittingManual}>
                            {isSubmittingManual ? 'Procesando...' : 'Crear Servicio'}
                        </Button>
                    </div>
                </form>
            </Modal>
        </div >
    );
}


