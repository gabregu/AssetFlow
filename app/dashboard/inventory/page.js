"use client";
import React, { useState, useTransition, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { useStore } from '../../../lib/store';
import {
    Plus, Search, Filter, Laptop, Smartphone, Monitor,
    HardDrive, Package, Trash2, Edit3, Eye, ArrowRight,
    TrendingUp, AlertTriangle, CheckCircle, Upload, Download, History,
    ChevronDown, ChevronUp, Key, UserPlus, Truck, MapPin, Box, User,
    Layers, Activity, Server, Printer, Loader2, Headphones, Camera, Dock, PenLine, Wifi, FileText
} from 'lucide-react';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import * as XLSX from 'xlsx';
import Link from 'next/link';

import { QRScannerModal } from '../../components/ui/QRScannerModal';
import { uploadDevicePhoto, uploadAssetInvoice } from '../../../lib/upload';

const parseAssetPhotoUrls = (rawPhotoUrl, photoUrlsArr) => {
    if (Array.isArray(photoUrlsArr) && photoUrlsArr.length > 0) return photoUrlsArr.filter(Boolean);
    if (!rawPhotoUrl) return [];
    if (Array.isArray(rawPhotoUrl)) return rawPhotoUrl.filter(Boolean);
    if (typeof rawPhotoUrl === 'string') {
        const trimmed = rawPhotoUrl.trim();
        if (!trimmed) return [];
        if (trimmed.startsWith('[')) {
            try {
                const parsed = JSON.parse(trimmed);
                if (Array.isArray(parsed)) return parsed.filter(Boolean);
            } catch (e) {
                // fallback
            }
        }
        return [trimmed];
    }
    return [];
};

const formatTodayShort = () => {
    const d = new Date();
    return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
};

const parseAssetNoteEntries = (notesStr, fallbackDateStr = '') => {
    if (!notesStr || typeof notesStr !== 'string') return [];
    const cleaned = notesStr
        .replace(/\[CON CARGADOR\]\s*\n?/gi, '')
        .replace(/\[BORRADO DE FABRICA\]\s*\n?/gi, '')
        // Split inline bracketed dates that were previously flattened onto a single line
        .replace(/\s+(?=\[\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/g, '\n')
        // Split inline unbracketed dates if preceded by sentence end/spaces
        .replace(/\s{2,}(?=\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}\s+)/g, '\n')
        .trim();
    if (!cleaned) return [];

    const lines = cleaned.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    return lines.map(line => {
        // Match [2/11/2026] or [2/11/2026, 15:30] followed by text
        const bracketMatch = line.match(/^\[(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})(?:[^\]]*)\]\s*(.*)$/);
        if (bracketMatch) {
            return { date: bracketMatch[1], text: bracketMatch[2].trim() };
        }
        // Match 2/11/2026 followed by text
        const plainDateMatch = line.match(/^(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})\s*[:\-]?\s+(.*)$/);
        if (plainDateMatch) {
            return { date: plainDateMatch[1], text: plainDateMatch[2].trim() };
        }
        return { date: fallbackDateStr || formatTodayShort(), text: line };
    }).filter(item => item.text.length > 0);
};

const serializeAssetNoteEntries = (entries) => {
    if (!Array.isArray(entries) || entries.length === 0) return '';
    return entries
        .filter(e => e && e.text && e.text.trim())
        .map(e => `${e.date || formatTodayShort()}  ${e.text.trim()}`)
        .join('\n');
};

const parseAssetName = (name) => {
    if (!name) return { title: '', specs: [] };
    const parts = name.split(/\s+/);
    const titleParts = [];
    const specs = [];
    
    const specKeywords = [
        'CPU', 'GPU', 'RAM', 'SSD', 'HDD', 'GB', 'TB', 'CTO',
        'ING', 'ESP', 'SPA', 'USA', 'LATAM', 'ENG'
    ];
    
    parts.forEach(part => {
        const cleanPart = part.replace(/[()]/g, '').toUpperCase();
        const isSpec = specKeywords.some(keyword => cleanPart === keyword || cleanPart.includes(keyword)) ||
                       /^\d+(CPU|GPU|RAM|GB|TB|SSD|HDD|CORE|HZ)$/i.test(cleanPart) ||
                       /^\(\w+\)$/.test(part);
        
        if (isSpec) {
            specs.push(part.replace(/[()]/g, ''));
        } else {
            titleParts.push(part);
        }
    });
    
    if (titleParts.length === 0 && parts.length > 0) {
        titleParts.push(parts[0]);
        specs.shift();
    }
    
    return {
        title: titleParts.join(' '),
        specs: specs
    };
};

export default function InventoryPage() {
    const router = useRouter();
    const {
        tickets, assets, consumables, yubikeys, deliveries, sfdcCases, lastImportedCases, users, currentUser, rates, expenses, loading,
        addTicket, updateTicket, deleteTicket, deleteTickets, addAsset, addAssets, updateAsset, deleteAsset,
        addDelivery, deleteDelivery, deleteDeliveries, updateConsumableStock, updateConsumable, addConsumable, deleteConsumable,
        addYubikey, updateYubikey, deleteYubikey,
        clearInventory, clearInventoryLaptops, clearInventorySmartphones, updateRates, addExpense, deleteExpense,
        importSfdcCases, clearSfdcCases, removeSfdcCase,
        countryFilter, setCountryFilter, entities = [],
        assetInvoices = {}, updateAssetInvoice,
        login, logout, signup, addUser, deleteUser, updateUser, updatePassword, sendPasswordReset,
        onlineUsers, refreshData, setLoading
    } = useStore();


    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isConsumableModalOpen, setIsConsumableModalOpen] = useState(false);
    const [isAddAccessoryModalOpen, setIsAddAccessoryModalOpen] = useState(false);
    const [isBarcodeScanModalOpen, setIsBarcodeScanModalOpen] = useState(false);
    const [quickScanCode, setQuickScanCode] = useState('');
    const [editingAsset, setEditingAsset] = useState(null);
    const [selectedConsumable, setSelectedConsumable] = useState(null);

    const cameraInputRef = useRef(null);
    const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
    const [isImagePreviewOpen, setIsImagePreviewOpen] = useState(false);
    const [previewImageUrl, setPreviewImageUrl] = useState('');
    const [previewImageList, setPreviewImageList] = useState([]);
    const [newNoteText, setNewNoteText] = useState('');

    const handlePhotoCapture = async (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;

        setIsUploadingPhoto(true);
        try {
            const serial = newAsset.serial || 'new_asset';
            const uploadedUrls = [];
            for (const file of files) {
                const publicUrl = await uploadDevicePhoto(file, `asset_${serial}`);
                if (publicUrl) uploadedUrls.push(publicUrl);
            }
            if (uploadedUrls.length > 0) {
                setNewAsset(prev => {
                    const currentPhotos = parseAssetPhotoUrls(prev.photoUrl, prev.photoUrls);
                    const nextPhotos = [...currentPhotos, ...uploadedUrls];
                    return {
                        ...prev,
                        photoUrls: nextPhotos,
                        photoUrl: nextPhotos[0] || null
                    };
                });
            }
        } catch (err) {
            console.error('Error capture photo:', err);
            alert('Error al subir la fotografía de estado.');
        } finally {
            setIsUploadingPhoto(false);
            if (cameraInputRef.current) {
                cameraInputRef.current.value = '';
            }
        }
    };

    const invoiceInputRef = useRef(null);
    const [isUploadingInvoice, setIsUploadingInvoice] = useState(false);

    const handleInvoiceCapture = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsUploadingInvoice(true);
        try {
            const serial = newAsset.serial || (editingAsset ? editingAsset.serial : 'asset');
            const res = await uploadAssetInvoice(file, `factura_${serial}`);
            setNewAsset(prev => ({
                ...prev,
                invoiceUrl: res.url,
                invoiceFilename: res.fileName
            }));
            if (editingAsset && updateAssetInvoice) {
                await updateAssetInvoice(editingAsset.id, {
                    invoiceUrl: res.url,
                    invoiceFilename: res.fileName,
                    uploadedAt: new Date().toISOString(),
                    uploadedBy: currentUser?.name || 'Administrador'
                });
            }
            alert(`Factura "${res.fileName}" adjuntada con éxito.`);
        } catch (err) {
            console.error('Error al subir factura:', err);
            alert('Error al adjuntar factura: ' + (err.message || 'Error desconocido'));
        } finally {
            setIsUploadingInvoice(false);
            if (invoiceInputRef.current) {
                invoiceInputRef.current.value = '';
            }
        }
    };
    const [stockChange, setStockChange] = useState(0);

    // Yubikey Modals State
    const [isAddYubikeyModalOpen, setIsAddYubikeyModalOpen] = useState(false);
    const [isYubikeyModalOpen, setIsYubikeyModalOpen] = useState(false);
    const [selectedYubikey, setSelectedYubikey] = useState(null);
    const [yubikeyStockChange, setYubikeyStockChange] = useState(0);
    const [isStockExpanded, setIsStockExpanded] = useState(false);
    const [stockReportStatuses, setStockReportStatuses] = useState([]); // [] = Todos los estados en "Stock Disponible por Modelo"
    const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
    const [assigningAsset, setAssigningAsset] = useState(null);
    const [isScannerOpen, setIsScannerOpen] = useState(false);
    const [assignmentData, setAssignmentData] = useState({
        userId: '',
        userName: '',
        address: '',
        deliveryMethod: 'Andreani'
    });

    const [newAccessory, setNewAccessory] = useState({
        name: '', category: 'Otro', stock: 0, barcode: ''
    });

    const [newAsset, setNewAsset] = useState({
        name: '', type: 'Laptop', serial: '', assignee: 'Almacén', status: 'Nuevo',
        date: new Date().toISOString().split('T')[0], vendor: 'Other', purchaseOrder: '',
        modelNumber: '', partNumber: '', hardwareSpec: '', imei: '-', imei2: '',
        eolDate: '', notes: '', sfdcCase: '', oem: '', country: 'Argentina', cod: '', boxNumber: '',
        locationId: '', photoUrl: null, photoUrls: [], hasCharger: false, isFactoryReset: false
    });

    const [hwChecklist, setHwChecklist] = useState({
        serial: false,
        cleaning: false,
        wipe: false,
        reinstall: false
    });

    const uniqueAssetNames = React.useMemo(() => {
        if (!assets || assets.length === 0) return [];
        const filtered = assets.filter(a => a.type === newAsset.type);
        const names = filtered.map(a => a.name?.trim()).filter(Boolean);
        return Array.from(new Set(names)).sort((a, b) => a.localeCompare(b));
    }, [assets, newAsset.type]);

    const [bulkBoxNumber, setBulkBoxNumber] = useState('');
    const [replacementSerial, setReplacementSerial] = useState('');
    const [smartRecommendations, setSmartRecommendations] = useState([]);
    const [assetToReplace, setAssetToReplace] = useState(null);
    const [isSmartSearchOpen, setIsSmartSearchOpen] = useState(false);
    const [searchFilter, setSearchFilter] = useState('');
    const [sortConfig, setSortConfig] = useState({ key: 'dateLastUpdate', direction: 'desc' });
    const [columnFilters, setColumnFilters] = useState({ status: 'All', type: 'All', assignee: '' });
    const [statusFilter, setStatusFilter] = useState(null); // Nuevo estado para el filtro visual de tarjetas
    const [selectedDeviceType, setSelectedDeviceType] = useState(null); // null = todos los tipos
    const [codFilter, setCodFilter] = useState(false); // Filtro para activos en COD
    const [boxFilter, setBoxFilter] = useState(''); // Filtro para agrupar por Caja
    const [activeTab, setActiveTab] = useState('hardware'); // 'hardware', 'accessories', 'yubikeys'
    const [yubikeySearchFilter, setYubikeySearchFilter] = useState('');
    const [isYubikeyInventoryExpanded, setIsYubikeyInventoryExpanded] = useState(false);
    const [isInventoryExpanded, setIsInventoryExpanded] = useState(false);
    const [selectedAssets, setSelectedAssets] = useState([]);
    const [isSaving, setIsSaving] = useState(false);
    const [isPending, startTransition] = useTransition();

    // Quick Detail Modal State
    const [stockDetailModal, setStockDetailModal] = useState({ isOpen: false, model: '', status: '', items: [] });
    
    // Export Modal State
    const [isExportModalOpen, setIsExportModalOpen] = useState(false);
    const [isFullInventoryModalOpen, setIsFullInventoryModalOpen] = useState(false);
    const [exportSettings, setExportSettings] = useState({
        mode: 'advanced', // 'all', 'advanced'
        types: [],
        statuses: [],
        models: []
    });

    const handleSort = (key) => {
        let direction = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const handleToggleAsset = (assetId) => {
        setSelectedAssets(prev => 
            prev.includes(assetId) ? prev.filter(id => id !== assetId) : [...prev, assetId]
        );
    };

    const handleSelectAll = (e) => {
        if (e.target.checked) {
            setSelectedAssets(filteredAssets.map(a => a.id));
        } else {
            setSelectedAssets([]);
        }
    };

    const handleBulkDelete = () => {
        if (window.confirm(`⚠️ ADVERTENCIA ⚠️\n\nEstás a punto de ELIMINAR PERMANENTEMENTE ${selectedAssets.length} equipos del inventario.\n\nEsta acción no se puede deshacer. ¿Deseas continuar?`)) {
            selectedAssets.forEach(id => {
                deleteAsset(id);
            });
            setSelectedAssets([]);
        }
    };


    const handleBulkBajaDeEquipo = () => {
        if (window.confirm(`Vas a reasignar de forma masiva a "Baja de Equipo" los ${selectedAssets.length} equipos seleccionados. ¿Continuar?`)) {
            selectedAssets.forEach(id => {
                const assetStr = assets.find(a => a.id === id);
                if (assetStr) {
                    const now = new Date().toISOString();
                    updateAsset(id, { 
                        ...assetStr, 
                        assignee: 'Baja de Equipo',
                        boxNumber: bulkBoxNumber || assetStr.boxNumber,
                        dateLastUpdate: now,
                        updatedBy: currentUser.name,
                        lastAssetCheck: now
                    });
                }
            });
            setSelectedAssets([]);
            setBulkBoxNumber('');
        }
    };

    const handleBulkAssignBox = () => {
        if (!bulkBoxNumber) return alert("Por favor ingresa un número de caja.");
        if (window.confirm(`¿Asignar la caja "${bulkBoxNumber}" a los ${selectedAssets.length} equipos seleccionados?`)) {
            selectedAssets.forEach(id => {
                const assetStr = assets.find(a => a.id === id);
                if (assetStr) {
                    const now = new Date().toISOString();
                    updateAsset(id, { 
                        ...assetStr, 
                        boxNumber: bulkBoxNumber,
                        dateLastUpdate: now,
                        updatedBy: currentUser.name,
                        lastAssetCheck: now
                    });
                }
            });
            setSelectedAssets([]);
            setBulkBoxNumber('');
        }
    };

    const handleStockClick = (model, status) => {
        // Filter assets for this specific bucket
        const items = assets.filter(a => {
            const matchModel = a.name === model;
            if (status === '__ALL__') return matchModel;
            let matchStatus = false;
            if (status === 'Nuevo') matchStatus = a.status === 'Nuevo' || a.status === 'Disponible';
            else if (status === 'Dañado') matchStatus = ['Dañado', 'Rota', 'De Baja'].includes(a.status);
            else matchStatus = a.status === status;

            return matchModel && matchStatus;
        });

        setStockDetailModal({
            isOpen: true,
            model: model,
            status: status,
            items: items
        });
    };

    const filteredAssets = React.useMemo(() => {
        const lowerSearch = searchFilter.toLowerCase();
        // Lenovo Fix: permitimos buscar por el serial sin la 'S' inicial si se escanea la caja
        const searchWithoutS = (lowerSearch.startsWith('s') && lowerSearch.length > 7) ? lowerSearch.substring(1) : lowerSearch;

        let result = (assets || []).filter(a => {
            if (!a) return false;
            const nameStr = String(a.name || '').toLowerCase();
            const serialStr = String(a.serial || '').toLowerCase();
            const imeiStr = String(a.imei || '').toLowerCase();
            const imei2Str = String(a.imei2 || '').toLowerCase();
            const assigneeStr = String(a.assignee || '').toLowerCase();
            const codStr = String(a.cod || '').toLowerCase();
            const notesStr = String(a.notes || '').toLowerCase();

            const matchesSearch = !lowerSearch ||
                nameStr.includes(lowerSearch) ||
                serialStr.includes(lowerSearch) ||
                serialStr.includes(searchWithoutS) ||
                (a.imei && a.imei !== '-' && imeiStr.includes(lowerSearch)) ||
                (a.imei2 && a.imei2 !== '-' && imei2Str.includes(lowerSearch)) ||
                assigneeStr.includes(lowerSearch) ||
                (a.cod && codStr.includes(lowerSearch)) ||
                notesStr.includes(lowerSearch);

            if (!matchesSearch) return false;

            let matchesStatus = false;
            if (columnFilters.status === 'All') {
                matchesStatus = true;
            } else if (columnFilters.status === 'Nuevo') {
                matchesStatus = a.status === 'Nuevo' || a.status === 'Disponible';
            } else if (columnFilters.status === 'Dañado') {
                matchesStatus = ['Dañado', 'Rota', 'De Baja', 'EOL'].includes(a.status);
            } else {
                matchesStatus = a.status === columnFilters.status;
            }

            // --- FILTRO VISUAL POR ESTADO (CARDS SUPERIORES) ---
            if (statusFilter) {
                if (statusFilter === 'Nuevo') {
                    matchesStatus = matchesStatus && (a.status === 'Nuevo' || a.status === 'Disponible');
                } else if (statusFilter === 'Almacén') {
                    matchesStatus = matchesStatus && (a.assignee === 'Almacén' || a.assignee === 'En Almacén');
                } else if (statusFilter === 'Dañado') {
                    matchesStatus = matchesStatus && ['Dañado', 'Rota', 'De Baja', 'EOL'].includes(a.status);
                } else if (statusFilter === 'Baja de Equipos') {
                    const lStatus = String(a.status || '').toLowerCase();
                    const lAssignee = String(a.assignee || '').toLowerCase();
                    matchesStatus = matchesStatus && (lStatus.includes('baja de equipo') || lAssignee.includes('baja de equipo'));
                } else {
                    matchesStatus = matchesStatus && a.status === statusFilter;
                }
            }

            if (codFilter) {
                matchesStatus = matchesStatus && a.cod && String(a.cod).trim() !== '';
            }

            const matchesType = columnFilters.type === 'All' || a.type === columnFilters.type;
            const matchesAssignee = !columnFilters.assignee || assigneeStr.includes(String(columnFilters.assignee || '').toLowerCase());

            // Filter by Country
            let matchesCountry = true;
            if (countryFilter !== 'Todos') {
                if (a.country) {
                    matchesCountry = String(a.country).toLowerCase().includes(String(countryFilter || '').toLowerCase());
                } else if (a.notes && String(a.notes).includes(countryFilter)) {
                    matchesCountry = true;
                } else {
                    matchesCountry = false;
                }
            }

            // --- FILTRO POR TIPO DE DISPOSITIVO ---
            const matchesSelectedType = !selectedDeviceType || a.type === selectedDeviceType;

            // --- FILTRO POR CAJA ---
            const matchesBoxFilter = !boxFilter || (a.boxNumber && String(a.boxNumber).trim() === boxFilter);

            // --- DEFAULT VISIBILITY ---
            let matchesDefaultVisibility = true;
            if (searchFilter === '' && !codFilter && !statusFilter && !boxFilter) {
                matchesDefaultVisibility = a.assignee === 'Almacén' || a.assignee === 'En Almacén';
            }

            return matchesStatus && matchesType && matchesAssignee && matchesCountry && matchesSelectedType && matchesBoxFilter && matchesDefaultVisibility;
        });

        if (sortConfig.key) {
            result.sort((a, b) => {
                const valA = a[sortConfig.key] || '';
                const valB = b[sortConfig.key] || '';
                if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
                if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
                return 0;
            });
        }
        return result;
    }, [assets, searchFilter, sortConfig, columnFilters, statusFilter, codFilter, countryFilter, selectedDeviceType, boxFilter]);

    const boxesInFilter = React.useMemo(() => {
        const boxes = new Set();
        filteredAssets.forEach(a => {
            if (a.boxNumber && a.boxNumber.trim() !== '') {
                boxes.add(a.boxNumber.trim().toUpperCase());
            }
        });
        return boxes.size;
    }, [filteredAssets]);

    const SortIcon = ({ column }) => {
        if (sortConfig.key !== column) return <span style={{ opacity: 0.3, marginLeft: '4px' }}>↕</span>;
        return <span style={{ marginLeft: '4px', color: 'var(--primary-color)' }}>{sortConfig.direction === 'asc' ? '↑' : '↓'}</span>;
    };

    // Helper para limpiar entradas (especialmente útil para copiar y pegar de Excel/Salesforce)
    const cleanInput = (val) => {
        if (typeof val !== 'string') return val;
        // Reemplazar tabulaciones y saltos de línea por espacios (pero NO trim() para permitir escribir espacios)
        return val.replace(/[\r\n\t]+/g, ' ');
    };

    const handleFieldChange = (field, value, shouldClean = true) => {
        let cleanedValue = shouldClean ? cleanInput(value) : value;
        // Lenovo Fix: al escanear la caja el serial viene con una 'S' extra
        if (field === 'serial' && typeof cleanedValue === 'string') {
            const trimmed = cleanedValue.trim();
            if (trimmed.toUpperCase().startsWith('S') && trimmed.length > 7) {
                cleanedValue = trimmed.substring(1);
            }
        }
        setNewAsset(prev => ({ ...prev, [field]: cleanedValue }));
    };

    const handlePaste = (field, e) => {
        e.preventDefault();
        const pastedData = e.clipboardData.getData('text');
        // Al pegar sí limpiamos agresivamente (incluyendo trim)
        const cleanedValue = pastedData.replace(/[\r\n\t]+/g, ' ').trim();
        setNewAsset(prev => ({ ...prev, [field]: cleanedValue }));
    };

    const handleCreateOrUpdate = async (e) => {
        e.preventDefault();

        // Validar que el asignado no esté vacío
        if (!newAsset.assignee || newAsset.assignee.trim() === '') {
            alert('Por favor ingresá el nombre del asignado.');
            return;
        }

        const isNoDevuelto = newAsset.status === 'No Devuelto' || newAsset.status?.startsWith('No Devuelto');

        if (editingAsset && editingAsset.status === 'Verificacion HW' && newAsset.status !== 'Verificacion HW' && !isNoDevuelto) {
            if (!hwChecklist.serial || !hwChecklist.cleaning || !hwChecklist.wipe || !hwChecklist.reinstall) {
                alert('Debe completar todos los pasos del Checklist de Verificación HW antes de cambiar el estado del equipo.');
                return;
            }
        }

        // Verificar duplicados solo si estamos CREANDO un activo nuevo
        if (!editingAsset) {
            const duplicateAsset = assets.find(a => a.serial.toLowerCase() === newAsset.serial.toLowerCase());
            if (duplicateAsset) {
                alert(`Error: Ya existe un activo con el número de serie "${newAsset.serial}".\n\nEl activo ya está registrado:\n- Asignado a: ${duplicateAsset.assignee}\n- Estado: ${duplicateAsset.status}\n- País: ${duplicateAsset.country || 'No especificado'}`);
                return;
            }
        }

        // No permitir crear activos nuevos como "No Devuelto"
        if (!editingAsset && isNoDevuelto) {
            alert('No se puede dar de alta un activo nuevo con el estado "No Devuelto". Los equipos no devueltos no ingresan al inventario.');
            return;
        }

        // Si se edita un activo existente y se pasa a "No Devuelto", avisar, borrar del inventario y registrar en el caso asociado
        if (editingAsset && isNoDevuelto) {
            const targetUser = (editingAsset.assignee && editingAsset.assignee !== 'Almacén')
                ? editingAsset.assignee
                : (newAsset.assignee && newAsset.assignee !== 'Almacén' ? newAsset.assignee : 'el usuario');

            const confirmDelete = window.confirm(
                `⚠️ AVISO IMPORTANTE:\n\n` +
                `Al cambiar el estado a "No Devuelto", este activo será borrado del inventario y solo quedará un registro en el caso asociado indicando que el dispositivo NO fue devuelto por parte del usuario: ${targetUser}.\n\n` +
                `¿Deseas continuar?`
            );

            if (!confirmDelete) {
                return;
            }

            try {
                setIsSaving(true);
                const nowFormatted = new Date().toLocaleString();
                const updatedBy = currentUser?.name || 'Sistema';

                // Buscar caso / ticket asociado
                const targetCaseNum = editingAsset.sfdcCase || newAsset.sfdcCase;
                const targetSerial = (editingAsset.serial || newAsset.serial || '').trim().toLowerCase();

                const matchingTicket = (tickets || []).find(t => 
                    (targetCaseNum && (String(t.caseNumber) === String(targetCaseNum) || String(t.id) === String(targetCaseNum))) ||
                    (targetSerial && (
                        (Array.isArray(t.assets) && t.assets.some(a => (a.serial || '').trim().toLowerCase() === targetSerial)) ||
                        (Array.isArray(t.associatedCases) && t.associatedCases.some(c => Array.isArray(c.assets) && c.assets.some(a => (a.serial || '').trim().toLowerCase() === targetSerial))) ||
                        (Array.isArray(t.items) && t.items.some(i => (i.serial || '').trim().toLowerCase() === targetSerial))
                    )) ||
                    (targetUser !== 'el usuario' && t.employeeName && t.employeeName.toLowerCase() === targetUser.toLowerCase())
                );

                if (matchingTicket && updateTicket) {
                    const noteText = `[${nowFormatted}] ⚠️ DISPOSITIVO NO DEVUELTO: El equipo ${editingAsset.name || editingAsset.model || 'Dispositivo'} (S/N: ${editingAsset.serial}) fue marcado como "No Devuelto" y borrado del inventario. El dispositivo NO fue devuelto por parte del usuario: ${targetUser}. (Registrado por: ${updatedBy})`;

                    const currentNotes = Array.isArray(matchingTicket.internalNotes) ? [...matchingTicket.internalNotes] : [];
                    currentNotes.push(noteText);

                    let updatedAssets = matchingTicket.assets;
                    if (Array.isArray(updatedAssets)) {
                        updatedAssets = updatedAssets.map(a => {
                            if (typeof a === 'object' && a.serial && a.serial.trim().toLowerCase() === targetSerial) {
                                return { ...a, status: 'No Devuelto', notReturned: true };
                            }
                            return a;
                        });
                    }

                    let updatedAssociatedCases = matchingTicket.associatedCases;
                    if (Array.isArray(updatedAssociatedCases)) {
                        updatedAssociatedCases = updatedAssociatedCases.map(c => {
                            if (Array.isArray(c.assets)) {
                                return {
                                    ...c,
                                    assets: c.assets.map(a => {
                                        if (typeof a === 'object' && a.serial && a.serial.trim().toLowerCase() === targetSerial) {
                                            return { ...a, status: 'No Devuelto', notReturned: true };
                                        }
                                        return a;
                                    })
                                };
                            }
                            return c;
                        });
                    }

                    await updateTicket(matchingTicket.id, {
                        internalNotes: currentNotes,
                        ...(updatedAssets ? { assets: updatedAssets } : {}),
                        ...(updatedAssociatedCases ? { associatedCases: updatedAssociatedCases } : {})
                    });
                }

                await deleteAsset(editingAsset.id);
                closeModal();
                alert(matchingTicket
                    ? `El activo fue borrado del inventario. Se registró la constancia en el caso #${matchingTicket.caseNumber || matchingTicket.id} indicando que no fue devuelto por ${targetUser}.`
                    : `El activo fue borrado del inventario.`
                );
                return;
            } catch (err) {
                console.error('Error al procesar activo no devuelto:', err);
                alert('Error al procesar el cambio: ' + (err.message || 'Error desconocido'));
                return;
            } finally {
                setIsSaving(false);
            }
        }

        try {
            setIsSaving(true);
            const now = new Date().toISOString();
            const updatedBy = currentUser?.name || 'Sistema';

            // Si el usuario dejó un comentario escrito en el campo de nueva nota sin apretar "+ Agregar", lo sumamos con fecha de hoy
            let finalNotes = newAsset.notes || '';
            if (newNoteText.trim()) {
                const existingEntries = parseAssetNoteEntries(finalNotes);
                finalNotes = serializeAssetNoteEntries([
                    ...existingEntries,
                    { date: formatTodayShort(), text: newNoteText.trim() }
                ]);
            }

            const assetPayload = {
                ...newAsset,
                notes: finalNotes,
                hasCharger: (newAsset.status === 'Recuperado' || newAsset.status === 'Bloqueado') ? Boolean(newAsset.hasCharger) : false,
                isFactoryReset: newAsset.status === 'Recuperado' ? Boolean(newAsset.isFactoryReset) : false,
                dateLastUpdate: now,
                updatedBy: updatedBy,
                lastAssetCheck: now
            };

            if (editingAsset) {
                await updateAsset(editingAsset.id, assetPayload);
                closeModal();
            } else {
                const serialCreado = newAsset.serial;
                await addAsset(assetPayload);
                closeModal();
                // Mostrar el activo recién creado en la lista
                setSearchFilter(serialCreado);
                setStatusFilter(null);
                setCodFilter(false);
                setBoxFilter('');
                setColumnFilters({ status: 'All', type: 'All', assignee: '' });
                setIsInventoryExpanded(true);
            }
        } catch (error) {
            console.error('Error saving asset:', error);
            alert('Error al guardar el activo: ' + (error.message || 'Error desconocido'));
        } finally {
            setIsSaving(false);
        }
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setEditingAsset(null);
        setNewNoteText('');
        setNewAsset({
            name: '', type: 'Laptop', serial: '', assignee: 'Almacén', status: 'Disponible',
            date: new Date().toISOString().split('T')[0], vendor: 'Other', purchaseOrder: '',
            modelNumber: '', partNumber: '', hardwareSpec: '', imei: '-', imei2: '',
            eolDate: '', notes: '', sfdcCase: '', oem: '', cod: '', boxNumber: '', country: 'Argentina',
            locationId: '', photoUrl: null, photoUrls: [], hasCharger: false, isFactoryReset: false, invoiceUrl: null, invoiceFilename: null
        });
    };

    const handleEdit = (asset) => {
        if (!asset) return;
        setEditingAsset(asset);
        setNewNoteText('');
        const parsedPhotos = parseAssetPhotoUrls(asset.photoUrl, asset.photoUrls);
        const cleanRawNotes = (asset.notes || '')
            .replace(/\[CON CARGADOR\]\s*\n?/gi, '')
            .replace(/\[BORRADO DE FABRICA\]\s*\n?/gi, '')
            .trim();
        setNewAsset({
            id: asset.id,
            name: asset.name || asset.model || '',
            type: asset.type || 'Laptop',
            serial: asset.serial || '',
            assignee: asset.assignee ?? 'Almacén',
            status: asset.status || 'Disponible',
            date: asset.date ? String(asset.date).substring(0, 10) : new Date().toISOString().split('T')[0],
            vendor: asset.vendor || 'Other',
            purchaseOrder: asset.purchaseOrder || asset.po || '',
            modelNumber: asset.modelNumber || asset.model_number || '',
            partNumber: asset.partNumber || asset.part_number || '',
            hardwareSpec: asset.hardwareSpec || '',
            imei: asset.imei || '-',
            imei2: asset.imei2 || '',
            eolDate: asset.eolDate || '',
            notes: cleanRawNotes,
            sfdcCase: asset.sfdcCase || asset.case || '',
            oem: asset.oem || '',
            country: asset.country || 'Argentina',
            cod: asset.cod || '',
            boxNumber: asset.boxNumber || '',
            locationId: asset.locationId || '',
            photoUrl: parsedPhotos[0] || null,
            photoUrls: parsedPhotos,
            hasCharger: Boolean(asset.hasCharger || /\[CON CARGADOR\]/i.test(asset.notes || '')),
            isFactoryReset: Boolean(asset.isFactoryReset || /\[BORRADO DE FABRICA\]/i.test(asset.notes || '')),
            invoiceUrl: asset.invoiceUrl || (assetInvoices[asset.id]?.invoiceUrl) || (asset.serial && assetInvoices[asset.serial]?.invoiceUrl) || null,
            invoiceFilename: asset.invoiceFilename || (assetInvoices[asset.id]?.invoiceFilename) || (asset.serial && assetInvoices[asset.serial]?.invoiceFilename) || null
        });
        setHwChecklist({ serial: false, cleaning: false, wipe: false, reinstall: false });
        setIsModalOpen(true);
    };

    const handleDelete = (id) => {
        if (window.confirm('¿Estás seguro de que deseas eliminar este activo?')) {
            deleteAsset(id);
        }
    };

    const handlePrintLabel = async (asset) => {
        try {
            const qrDataUrl = await QRCode.toDataURL(asset.serial, {
                margin: 0,
                width: 200,
                color: { dark: '#000000', light: '#ffffff' }
            });

            const canvas = document.createElement('canvas');
            JsBarcode(canvas, asset.serial, {
                format: "CODE128",
                width: 3.0,
                height: 60,
                displayValue: false,
                margin: 10
            });
            const barcodeDataUrl = canvas.toDataURL("image/png");

            // Crear un iframe oculto para imprimir
            let iframe = document.getElementById('print-iframe');
            if (!iframe) {
                iframe = document.createElement('iframe');
                iframe.id = 'print-iframe';
                iframe.style.position = 'absolute';
                iframe.style.width = '0';
                iframe.style.height = '0';
                iframe.style.border = 'none';
                document.body.appendChild(iframe);
            }

            const typeText = asset.type || 'Laptop';
            const typeFontSize = typeText.length > 14 ? '5.6pt' : (typeText.length > 10 ? '6.5pt' : '8pt');

            const content = `
                <html>
                    <head>
                        <style>
                            @page {
                                size: 50mm 25mm;
                                margin: 0;
                            }
                            * {
                                box-sizing: border-box;
                                -webkit-print-color-adjust: exact;
                            }
                            html, body {
                                width: 50mm;
                                height: 25mm;
                                margin: 0;
                                padding: 0;
                                background: #fff;
                                overflow: hidden;
                            }
                            .label-container {
                                width: 50mm;
                                height: 25mm;
                                padding: 1.5mm 2mm;
                                display: flex;
                                flex-direction: column;
                                font-family: sans-serif;
                            }
                            .top-section {
                                display: flex;
                                justify-content: space-between;
                                margin-bottom: 0.5mm;
                            }
                            .top-left {
                                flex: 1;
                                min-width: 0;
                                padding-right: 1mm;
                            }
                            .top-right {
                                text-align: right;
                                flex-shrink: 0;
                            }
                            .type-label {
                                font-size: ${typeFontSize};
                                font-weight: 900;
                                text-transform: uppercase;
                                line-height: 1;
                                margin-bottom: 0.5mm;
                                white-space: nowrap;
                                overflow: hidden;
                                text-overflow: ellipsis;
                            }
                            .asset-name {
                                font-size: 5.5pt;
                                line-height: 1.1;
                                font-weight: 600;
                                display: -webkit-box;
                                -webkit-line-clamp: 1;
                                -webkit-box-orient: vertical;
                                overflow: hidden;
                                margin-bottom: 0.5mm;
                            }
                            .status-badge {
                                font-size: 5pt;
                                font-weight: 800;
                                text-transform: uppercase;
                                background: #000;
                                color: #fff;
                                padding: 0.2mm 0.8mm;
                                border-radius: 0.4mm;
                                display: inline-block;
                            }
                            .loc-region {
                                font-size: 6pt;
                                font-weight: 800;
                                color: #64748b;
                                text-transform: uppercase;
                                letter-spacing: 0.05em;
                                margin-bottom: 0.5mm;
                            }
                            .footer-id {
                                font-size: 5pt;
                                font-weight: 700;
                                line-height: 1.2;
                            }
                            .footer-val {
                                font-size: 6pt;
                                font-weight: 900;
                            }
                            .barcode-section {
                                flex: 1;
                                display: flex;
                                flex-direction: column;
                                justify-content: flex-end;
                                align-items: center;
                            }
                            .barcode-img {
                                width: 100%;
                                height: 9mm;
                                object-fit: fill;
                            }
                            .serial-text {
                                font-size: 8pt;
                                font-weight: 900;
                                margin: 0;
                                margin-top: 0.5mm;
                                letter-spacing: 0.5mm;
                                text-align: center;
                            }
                        </style>
                    </head>
                    <body>
                        <div class="label-container">
                            <div class="top-section">
                                <div class="top-left">
                                    <div class="type-label">${asset.type}</div>
                                    <div class="asset-name">${asset.name}</div>
                                    <span class="status-badge">${asset.status}</span>
                                </div>
                                <div class="top-right">
                                    <div class="loc-region">${asset.country || 'ARGENTINA'}</div>
                                    <div class="footer-id">${asset.locationId || '-'}</div>
                                    <div class="footer-val">AST-${asset.id?.toString().slice(-4) || 'XXXX'}</div>
                                </div>
                            </div>
                            <div class="barcode-section">
                                <img class="barcode-img" src="${barcodeDataUrl}" />
                                <p class="serial-text">${asset.serial}</p>
                            </div>
                        </div>
                    </body>
                </html>
            `;

            const doc = iframe.contentWindow.document;
            doc.open();
            doc.write(content);
            doc.close();

            setTimeout(() => {
                iframe.contentWindow.focus();
                iframe.contentWindow.print();
            }, 500);

        } catch (err) {
            console.error('Error printing label:', err);
            alert('Error al imprimir la etiqueta');
        }
    };

    const handlePrintConsumableLabel = async (item) => {
        try {
            const canvas = document.createElement('canvas');
            JsBarcode(canvas, item.barcode || item.name || '00000000', {
                format: "CODE128",
                width: 2.0,
                height: 40,
                displayValue: true,
                fontSize: 10,
                margin: 0
            });
            const barcodeDataUrl = canvas.toDataURL("image/png");

            // Crear un iframe oculto para imprimir
            let iframe = document.getElementById('print-iframe');
            if (!iframe) {
                iframe = document.createElement('iframe');
                iframe.id = 'print-iframe';
                iframe.style.position = 'absolute';
                iframe.style.width = '0';
                iframe.style.height = '0';
                iframe.style.border = 'none';
                document.body.appendChild(iframe);
            }

            const content = `
                <html>
                    <head>
                        <style>
                            @page {
                                size: 50mm 25mm;
                                margin: 0;
                            }
                            * {
                                box-sizing: border-box;
                                -webkit-print-color-adjust: exact;
                            }
                            html, body {
                                width: 50mm;
                                height: 25mm;
                                margin: 0;
                                padding: 0;
                                background: #fff;
                                overflow: hidden;
                            }
                            .label-container {
                                width: 50mm;
                                height: 25mm;
                                padding: 1.5mm 2mm;
                                display: flex;
                                flex-direction: column;
                                justify-content: space-between;
                                font-family: sans-serif;
                            }
                            .category-label {
                                font-size: 6.5pt;
                                font-weight: 800;
                                color: #64748b;
                                text-transform: uppercase;
                                letter-spacing: 0.05em;
                                margin-bottom: 0.5mm;
                            }
                            .item-name {
                                font-size: 7.5pt;
                                font-weight: 800;
                                color: #000000;
                                line-height: 1.1;
                                word-break: break-word;
                                display: -webkit-box;
                                -webkit-line-clamp: 2;
                                -webkit-box-orient: vertical;
                                overflow: hidden;
                                margin-bottom: 1mm;
                            }
                            .barcode-section {
                                width: 100%;
                                height: 10mm;
                                display: flex;
                                align-items: center;
                                justify-content: center;
                            }
                            .barcode-img {
                                max-width: 100%;
                                max-height: 100%;
                                object-fit: contain;
                            }
                        </style>
                    </head>
                    <body>
                        <div class="label-container">
                            <div>
                                <div class="category-label">${item.category || 'ACCESORIO'}</div>
                                <div class="item-name">${item.name}</div>
                            </div>
                            <div class="barcode-section">
                                <img class="barcode-img" src="${barcodeDataUrl}" />
                            </div>
                        </div>
                    </body>
                </html>
            `;

            const doc = iframe.contentWindow.document;
            doc.open();
            doc.write(content);
            doc.close();

            setTimeout(() => {
                iframe.contentWindow.focus();
                iframe.contentWindow.print();
            }, 500);

        } catch (err) {
            console.error('Error printing consumable label:', err);
            alert('Error al imprimir la etiqueta del accesorio');
        }
    };

    const handleAdjustStock = async (e) => {
        e.preventDefault();
        if (selectedConsumable) {
            await updateConsumable(selectedConsumable.id, {
                stock: stockChange,
                barcode: selectedConsumable.barcode || '',
                category: selectedConsumable.category || 'Otro'
            });
            setIsConsumableModalOpen(false);
            setStockChange(0);
            setSelectedConsumable(null);
        }
    };

    const handleQuickScanSubmit = (e) => {
        if (e && e.preventDefault) e.preventDefault();
        if (!quickScanCode) return;
        
        const codeToFind = quickScanCode.trim().toLowerCase();
        const found = consumables.find(c => c.barcode && c.barcode.trim().toLowerCase() === codeToFind);
        
        if (found) {
            setSelectedConsumable(found);
            setStockChange(found.stock);
            setIsConsumableModalOpen(true);
            setIsBarcodeScanModalOpen(false);
            setQuickScanCode('');
        } else {
            alert(`No se encontró ningún artículo con el código de barras "${quickScanCode}".`);
        }
    };

    // Yubikey Handlers
    const [newYubikey, setNewYubikey] = useState({ type: 'YubiKey 5 NFC', serial: '', status: 'Nuevo', country: countryFilter !== 'Todos' ? countryFilter : 'Argentina' });

    const handleAddYubikey = async (e) => {
        e.preventDefault();
        try {
            const yubiType = newYubikey.type || newYubikey.name || 'YubiKey 5 NFC';
            await addYubikey({ 
                type: yubiType,
                serial: newYubikey.serial,
                status: newYubikey.status,
                country: newYubikey.country || 'Argentina'
            });
            setIsAddYubikeyModalOpen(false);
            setNewYubikey({ type: 'YubiKey 5 NFC', serial: '', status: 'Nuevo', country: countryFilter !== 'Todos' ? countryFilter : 'Argentina' });
            alert("Security Key creada correctamente");
        } catch (error) {
            alert("Error al crear Security Key: " + error.message);
        }
    };

    const handleDeleteYubikeyItem = async (id) => {
        if (confirm('¿Estás seguro de eliminar este item?')) {
            await deleteYubikey(id);
        }
    };

    const handleUpdateYubikey = async (e) => {
        e.preventDefault();
        if (selectedYubikey) {
            await updateYubikey(selectedYubikey.id, selectedYubikey);
            setIsYubikeyModalOpen(false);
            setSelectedYubikey(null);
        }
    };

    const handleAddAccessory = async (e) => {
        if (e && e.preventDefault) e.preventDefault();
        alert("Paso 1: Iniciando creación. name=" + newAccessory.name);
        try {
            const accessoryWithCountry = {
                ...newAccessory,
                country: countryFilter !== 'Todos' ? countryFilter : 'Argentina'
            };
            
            alert("Paso 2: Llamando a Supabase con country=" + accessoryWithCountry.country);
            await addConsumable(accessoryWithCountry);
            
            alert("Paso 3: Artículo insertado. Cerrando modal...");
            setNewAccessory({ name: '', category: 'Otro', stock: 0, barcode: '' });
            setIsAddAccessoryModalOpen(false);
            
        } catch (error) {
            alert("Error atrapado en catch: " + (error && error.message ? error.message : JSON.stringify(error)));
        }
    };

    const handleDeleteConsumable = (id) => {
        if (window.confirm('¿Estás seguro de que deseas eliminar este accesorio de la lista?')) {
            deleteConsumable(id);
        }
    };

    const handleAssignClick = (asset) => {
        setAssigningAsset(asset);
        setIsAssignModalOpen(true);
    };

    const handleAssignSubmit = (e) => {
        e.preventDefault();
        if (!assignmentData.userName) {
            alert('Por favor selecciona un usuario.');
            return;
        }

        // 1. Crear Ticket de Entrega
        const newTicket = {
            subject: `Entrega de Equipo: ${assigningAsset.name}`,
            requester: assignmentData.userName,
            priority: 'Media',
            status: 'En Progreso',
            associatedAssets: [assigningAsset.serial],
            logistics: {
                type: 'Entrega',
                address: assignmentData.address,
                method: assignmentData.deliveryMethod,
                datetime: new Date().toISOString().slice(0, 16)
            }
        };
        addTicket(newTicket);

        // 2. Actualizar Activo
        const now = new Date().toISOString();
        updateAsset(assigningAsset.id, {
            ...assigningAsset,
            status: 'Asignado',
            assignee: assignmentData.userName,
            dateLastUpdate: now,
            updatedBy: currentUser.name,
            lastAssetCheck: now
        });

        alert(`Asignado con éxito. Se ha creado el ticket para ${assignmentData.userName}.`);
        setIsAssignModalOpen(false);
        setAssigningAsset(null);
        setAssignmentData({ userId: '', userName: '', address: '', deliveryMethod: 'Andreani' });
    };

    const getTypeIcon = (type) => {
        switch (type) {
            case 'Laptop': return Laptop;
            case 'Smartphone': return Smartphone;
            case 'Tablet': return Smartphone;
            case 'Monitor': return Monitor;
            case 'Impresora': return Printer;
            case 'Tableta de dibujo': return PenLine;
            case 'Disco Externo': return HardDrive;
            case 'Proyector': return Monitor; // Use monitor for projector
            case 'UPS': return Activity; // Use activity for UPS
            case 'Switch / Router': return Server; // Use server for switch
            case 'Modem 4G': return Wifi;
            case 'Otros': return Layers;
            case 'Security keys': return Key;
            default: return Package;
        }
    };

    const handleReplacementSearch = (serial) => {
        setReplacementSerial(serial);
        if (serial.length < 3) {
            setAssetToReplace(null);
            setSmartRecommendations([]);
            return;
        }

        const target = assets.find(a => a.serial.toLowerCase() === serial.toLowerCase());
        if (target) {
            setAssetToReplace(target);
            // Buscar equipos disponibles que se parezcan
            const available = assets.filter(a =>
                a.serial.toLowerCase() !== serial.toLowerCase() &&
                ['Nuevo', 'Disponible', 'Recuperado'].includes(a.status) &&
                a.assignee === 'Almacén'
            );

            const scored = available.map(a => {
                let score = 0;
                if (a.type === target.type) score += 40;
                if (a.oem === target.oem) score += 30;
                if (a.hardwareSpec === target.hardwareSpec) score += 20;
                if (a.name === target.name) score += 10;
                return { ...a, score };
            }).filter(a => a.score > 0).sort((a, b) => b.score - a.score);

            // Deduplicar recomendaciones por modelo para no saturar si hay muchos del mismo tipo
            const uniqueModels = [];
            const result = [];
            for (const item of scored) {
                if (!uniqueModels.includes(item.name)) {
                    uniqueModels.push(item.name);
                    result.push(item);
                }
                if (result.length >= 4) break;
            }

            setSmartRecommendations(result);
        } else {
            setAssetToReplace(null);
            setSmartRecommendations([]);
        }
    };

    const handleCsvUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                // Validación de País Seleccionado
                if (countryFilter === 'Todos') {
                    alert('⚠️ Por favor selecciona un PAÍS específico antes de cargar el archivo.\n\nEsto asegura que los activos se asignen a la ubicación correcta.');
                    e.target.value = null;
                    return;
                }

                const text = event.target.result;
                const rows = text.split('\n').filter(row => row.trim() !== '');
                if (rows.length < 2) {
                    alert('El archivo CSV parece estar vacío o solo tiene cabeceras.');
                    return;
                }

                // Normalización de Cabeceras (Mapping)
                const rawHeaders = rows[0].split(',').map(h => h.trim().replace(/^"|"$/g, '').toLowerCase()); // Remove quotes and lower

                const headerMap = {
                    // Critical Fields
                    'serial': 'serial', 'nro serie': 'serial', 'numero de serie': 'serial', 'sn': 'serial', 's/n': 'serial', 'service tag': 'serial',
                    'name': 'name', 'nombre': 'name', 'equipo': 'name', 'device': 'name', 'producto': 'name',
                    'type': 'type', 'tipo': 'type', 'categoria': 'type',
                    'status': 'status', 'estado': 'status',
                    'assignee': 'assignee', 'asignee': 'assignee', 'usuario': 'assignee', 'asignado a': 'assignee', 'user': 'assignee',

                    // Extended Fields (Mapped to internal camelCase)
                    'date': 'date', 'fecha': 'date',
                    'vendor': 'vendor', 'proveedor': 'vendor',
                    'purchase order': 'purchaseOrder', 'po': 'purchaseOrder', 'orden de compra': 'purchaseOrder',
                    'sfdc_case': 'sfdcCase', 'sfdc case': 'sfdcCase', 'caso sfdc': 'sfdcCase', 'sfdc': 'sfdcCase',
                    'oem': 'oem', 'marca': 'oem',
                    'model': 'modelNumber', 'modelo': 'modelNumber',
                    'hardware spec': 'hardwareSpec', 'spec': 'hardwareSpec', 'especificaciones': 'hardwareSpec', 'hardwarespec': 'hardwareSpec',
                    'partnumber': 'partNumber', 'part number': 'partNumber', 'pn': 'partNumber', 'numero de parte': 'partNumber',
                    'imei': 'imei', 'imei 2': 'imei2', 'imei2': 'imei2',
                    'eol': 'eolDate', 'eol date': 'eolDate', 'fin de vida': 'eolDate',
                    'notes': 'notes', 'notas': 'notes', 'comentarios': 'notes', 'comments': 'notes',
                    'country': 'country', 'pais': 'country', 'país': 'country', 'location': 'country', 'ubicacion': 'country', 'ubicación': 'country',
                    'cod': 'cod', 'lote': 'cod', 'pote': 'cod',
                    'box_number': 'boxNumber', 'box number': 'boxNumber', 'caja': 'boxNumber', 'box': 'boxNumber', 'nro caja': 'boxNumber'
                };

                const mappedHeaders = rawHeaders.map(h => headerMap[h] || h);

                // Validate critical headers
                if (!mappedHeaders.includes('serial')) {
                    alert('Error: No se encontró la columna "Serial" o "Numero de Serie" en el CSV. Es obligatoria.');
                    return;
                }

                // NOTE: We relaxed the mandatory column check. If column is missing, we assume user wants to import into selected filter.

                const newAssets = rows.slice(1).map(row => {
                    // Robust CSV Parser: Handles commas in quotes AND empty fields correctly
                    const values = [];
                    let currentVal = '';
                    let inQuotes = false;
                    for (let i = 0; i < row.length; i++) {
                        const char = row[i];
                        if (char === '"') {
                            inQuotes = !inQuotes;
                        } else if (char === ',' && !inQuotes) {
                            values.push(currentVal.trim().replace(/^"|"$/g, ''));
                            currentVal = '';
                        } else {
                            currentVal += char;
                        }
                    }
                    // Push the last value
                    values.push(currentVal.trim().replace(/^"|"$/g, ''));

                    const asset = {};
                    mappedHeaders.forEach((header, index) => {
                        if (values[index] !== undefined && values[index] !== '') {
                            asset[header] = values[index];
                        }
                    });

                    // Defaults/Cleanups
                    if (!asset.type) asset.type = 'Laptop';
                    if (!asset.status) asset.status = 'Disponible';
                    if (!asset.assignee) asset.assignee = 'Almacén'; // Default to Warehouse if empty

                    // --- NORMALIZATION START ---
                    // Normalize Status to match App Enums (Nuevo, Asignado, Recuperado, etc.)
                    const statusMap = {
                        'new': 'Nuevo', 'nuevo': 'Nuevo',
                        'available': 'Disponible', 'disponible': 'Disponible', 'stock': 'Disponible',
                        'assigned': 'Asignado', 'asignado': 'Asignado', 'in use': 'Asignado', 'en uso': 'Asignado',
                        'recovered': 'Recuperado', 'recuperado': 'Recuperado',
                        'repair': 'En Reparación', 'en reparación': 'En Reparación', 'broken': 'Dañado', 'dañado': 'Dañado',
                        'eol': 'EOL', 'end of life': 'EOL', 'baja': 'EOL'
                    };
                    const lowerStatus = (asset.status || '').toLowerCase().trim();
                    if (statusMap[lowerStatus]) {
                        asset.status = statusMap[lowerStatus];
                    } else {
                        // Capitalize first letter as fallback if not in map
                        asset.status = asset.status.charAt(0).toUpperCase() + asset.status.slice(1).toLowerCase();
                    }

                    // Normalize Type
                    const typeMap = {
                        'notebook': 'Laptop', 'laptop': 'Laptop', 'portatil': 'Laptop', 'latop': 'Laptop',
                        'smartphone': 'Smartphone', 'phone': 'Smartphone', 'celular': 'Smartphone', 'movil': 'Smartphone',
                        'tablet': 'Tablet', 'ipad': 'Tablet',
                        'monitor': 'Monitor', 'display': 'Monitor',
                        'otros': 'Otros', 'otro': 'Otros',
                        'key': 'Security keys', 'security key': 'Security keys', 'yubikey': 'Security keys'
                    };
                    const lowerType = (asset.type || '').toLowerCase().trim();
                    if (typeMap[lowerType]) {
                        asset.type = typeMap[lowerType];
                    }

                    // Normalize Assignee (Warehouse normalization)
                    const assigneeMap = {
                        'whse': 'Almacén', 'warehouse': 'Almacén', 'almacen': 'Almacén',
                        'stock': 'Almacén', 'office': 'Almacén', 'deposito': 'Almacén'
                    };
                    const lowerAssignee = (asset.assignee || '').toLowerCase().trim();
                    if (assigneeMap[lowerAssignee]) {
                        asset.assignee = assigneeMap[lowerAssignee];
                    }
                    // --- NORMALIZATION END ---

                    // --- VALIDACIÓN Y ASIGNACIÓN DE PAÍS ---
                    if (countryFilter !== 'Todos') {
                        const rowCountry = (asset.country || '').trim();

                        if (rowCountry) {
                            const rowLower = rowCountry.toLowerCase().trim();
                            const filterLower = countryFilter.toLowerCase().trim();

                            // Helper to normalize any "SFDC-Country" or "Country" to a base key
                            const getBaseKey = (name) => {
                                let key = name.replace(/^sfdc-/, '').trim();
                                if (key === 'herness') key = 'harness';
                                return key;
                            };

                            const rowBase = getBaseKey(rowLower);
                            const filterBase = getBaseKey(filterLower);

                            // Check compatibility:
                            // - Base keys match exactly (e.g. harness === harness, chile === chile, argentina === argentina)
                            // - OR: CSV row is general "argentina", and active filter is "harness" (or vice versa) since harness is in Argentina
                            const isCompatible = (rowBase === filterBase) || 
                                                 (rowBase === 'argentina' && filterBase === 'harness') ||
                                                 (rowBase === 'harness' && filterBase === 'argentina');

                            if (isCompatible) {
                                asset.country = countryFilter; // Normalize to active filter (e.g. harness)
                            } else {
                                asset._validationError = `Conflicto de País: El archivo dice "${rowCountry}" pero estás en la vista "${countryFilter}".`;
                            }
                        } else {
                            // If country is missing in CSV row, AUTO-ASSIGN the selected filter
                            asset.country = countryFilter;
                        }
                    } else {
                        // If Global view (Todos), allow whatever is in CSV, default to Argentina if missing?
                        // Better to leave as is or default to Argentina if undefined
                        if (!asset.country) asset.country = 'Argentina';
                    }

                    return asset;
                }).filter(a => a.serial && a.serial.length > 2); // Filter empty rows

                // --- BLOQUEO DE SEGURIDAD (Post-Procesamiento) ---
                const invalidAssets = newAssets.filter(a => a._validationError);
                if (invalidAssets.length > 0) {
                    alert(`⛔ BLOQUEO DE SEGURIDAD ⛔\n\nEl archivo CSV contiene items que NO coinciden con el país seleccionado (${countryFilter}).\n\nEjemplo de error: ${invalidAssets[0]._validationError}\n\nPor seguridad, verifica tu archivo y asegúrate de que la columna "Country" tenga el valor "${countryFilter}" en TODAS las filas.`);
                    return; // Abortar toda la operación
                }

                if (newAssets.length > 0) {
                    const existingSerials = new Set(assets.map(a => (a.serial || '').toString().toLowerCase().trim()));
                    const seenInCsv = new Set();
                    const toAdd = [];
                    const skippedItems = [];

                    newAssets.forEach(asset => {
                        const normalizedSerial = (asset.serial || '').toString().toLowerCase().trim();

                        // Check against DB assets AND duplicates within the file itself
                        if (existingSerials.has(normalizedSerial) || seenInCsv.has(normalizedSerial)) {
                            skippedItems.push(`${asset.serial} (${asset.name || 'Sin nombre'})`);
                        } else {
                            seenInCsv.add(normalizedSerial);
                            // Ensure strict string format for Serial to match consistency
                            asset.serial = (asset.serial || '').toString().trim();
                            toAdd.push(asset);
                        }
                    });

                    if (toAdd.length > 0) {
                        try {
                            // Intento 1: Guardar con TODOS los campos mapeados
                            await addAssets(toAdd);

                            let msg = `✅ Éxito: ${toAdd.length} activos cargados correctamente.`;
                            if (skippedItems.length > 0) {
                                msg += `\n\n⚠️ Se omitieron ${skippedItems.length} duplicados:\n${skippedItems.slice(0, 15).join('\n')}`;
                                if (skippedItems.length > 15) msg += `\n... y ${skippedItems.length - 15} más. (Ver consola para detalle)`;
                                console.warn("Duplicados omitidos:", skippedItems);
                            }
                            alert(msg);
                        } catch (err) {
                            console.warn("Intento de carga completa falló, probando importación segura...", err);

                            // Intento 2: Importación Segura (Fallback)
                            // Si falla por columnas faltantes, movemos los datos extra a 'notes'
                            if (err.message && (err.message.includes('Could not find') || err.message.includes('column'))) {
                                const confirmation = window.confirm(
                                    `¿Quieres que guarde estos datos dentro del campo "Notas" para no perderlos y completar la importación?`
                                );

                                if (confirmation) {
                                    const safeAssets = toAdd.map(asset => {
                                        const safe = {
                                            name: asset.name,
                                            type: asset.type,
                                            serial: asset.serial,
                                            status: asset.status,
                                            assignee: asset.assignee,
                                            date: asset.date,
                                            hardwareSpec: asset.hardwareSpec,
                                            notes: asset.notes || '',
                                            country: asset.country // Now safe to keep
                                        };

                                        // Campos potencialmente "nuevos" o conflictivos (Country ya no es riesgoso)
                                        const riskyFields = [
                                            'imei', 'imei2', 'purchaseOrder', 'sfdcCase',
                                            'oem', 'modelNumber', 'partNumber', 'eolDate', 'vendor'
                                        ];

                                        let extraInfo = [];
                                        riskyFields.forEach(field => {
                                            if (asset[field]) {
                                                extraInfo.push(`${field.toUpperCase()}: ${asset[field]}`);
                                            }
                                        });

                                        if (extraInfo.length > 0) {
                                            safe.notes = (safe.notes ? safe.notes + '\n\n' : '') +
                                                '--- DATOS IMPORTADOS ---\n' +
                                                extraInfo.join('\n');
                                        }

                                        return safe;
                                    });

                                    try {
                                        await addAssets(safeAssets);
                                        alert(`✅ Importación Segura completada: ${safeAssets.length} activos guardados.\n(Los datos de IMEI, Pais, etc. se guardaron en "Notas").`);
                                    } catch (retryErr) {
                                        console.error("Fallo final importación segura:", retryErr);
                                        alert(`❌ Error Crítico: No se pudo importar ni siquiera en modo seguro.\n${retryErr.message}`);
                                    }
                                }
                            } else {
                                alert(`❌ Error DB: ${err.message}\nCódigo: ${err.code || 'N/A'}\nHint: ${err.hint || 'Posible Bloqueo por Permisos o Datos Inválidos'}`);
                            }
                        }
                    } else {
                        alert(`ℹ️ No hay activos nuevos. Todos los ${skippedCount} registros del CSV ya existen.`);
                    }
                } else {
                    alert('⚠️ No se encontraron filas válidas en el CSV.');
                }
            } catch (error) {
                console.error("CSV Parse Error:", error);
                alert('❌ Error procesando el archivo CSV. Revisa el formato.');
            }
            e.target.value = null; // Reset input
        };
        reader.readAsText(file);
    };

    const handleQuickExport = () => {
        let targetAssets = selectedAssets.length > 0 ? assets.filter(a => selectedAssets.includes(a.id)) : filteredAssets;
        
        const hardwareData = targetAssets.map(a => ({
            "Tipo": "Hardware",
            "Nombre del Equipo": a.name,
            "Serial / ID": a.serial,
            "Estado": a.status,
            "COD": a.cod || '-',
            "Vendor": a.vendor || '-',
            "Modelo": a.hardwareSpec || '-',
            "Orden de Compra": a.purchaseOrder || '-',
            "Notas": a.notes || '-',
            "Ubicación": a.country || 'N/A',
            "Actualizado Por": a.updatedBy || 'Sistema',
            "Fecha Actualización": a.dateLastUpdate ? new Date(a.dateLastUpdate).toLocaleDateString() : '-',
            "Caja": a.boxNumber || '-'
        }));

        const wb = XLSX.utils.book_new();

        if (hardwareData.length > 0) {
            const wsHardware = XLSX.utils.json_to_sheet(hardwareData);
            const wscols = [
                { wch: 10 }, { wch: 25 }, { wch: 20 }, { wch: 15 }, { wch: 15 }, { wch: 20 }, { wch: 25 }, { wch: 20 }, { wch: 30 }, { wch: 15 }, { wch: 20 }, { wch: 15 }, { wch: 15 }
            ];
            wsHardware['!cols'] = wscols;
            XLSX.utils.book_append_sheet(wb, wsHardware, "Equipos");
        }

        let fileName = `Inventario_Filtrado_${new Date().toISOString().split('T')[0]}.xlsx`;
        XLSX.writeFile(wb, fileName);
    };

    const handleExportWarehouse = () => {
        // Obtenemos las listas ya filtradas por el país seleccionado
        let filteredDocs = applyCountryFilter(assets);
        let filteredYubis = applyCountryFilter(yubikeys);
        let filteredCons = applyCountryFilter(consumables);

        // Apply Advanced Export Filters
        if (exportSettings.mode === 'advanced') {
            filteredDocs = filteredDocs.filter(a => {
                if (exportSettings.types.length > 0 && !exportSettings.types.includes(a.type || a.name)) return false;
                if (exportSettings.statuses.length > 0 && !exportSettings.statuses.includes(a.status)) return false;
                if (exportSettings.models.length > 0 && !exportSettings.models.includes(a.hardwareSpec || a.name)) return false;
                return true;
            });
            filteredYubis = filteredYubis.filter(y => {
                if (exportSettings.types.length > 0 && !exportSettings.types.includes(y.type)) return false;
                if (exportSettings.statuses.length > 0 && !exportSettings.statuses.includes(y.status)) return false;
                return true;
            });
        }

        // 1. Filtrar Hardware
        let hardwareData;
        if (exportSettings.mode === 'all') {
            // MODO ADMINISTRATIVO: Exportar TODO con columnas de base de datos
            hardwareData = filteredDocs.map(a => ({
                "id": a.id,
                "name": a.name,
                "type": a.type,
                "serial": a.serial,
                "status": a.status,
                "assignee": a.assignee,
                "date": a.date,
                "notes": a.notes,
                "country": a.country,
                "box_number": a.box_number || a.boxNumber,
                "cod": a.cod,
                "imei": a.imei,
                "imei_2": a.imei_2 || a.imei2,
                "sfdc_case": a.sfdc_case || a.sfdcCase,
                "purchase_order": a.purchase_order || a.purchaseOrder,
                "vendor": a.vendor,
                "hardware_spec": a.hardware_spec || a.hardwareSpec,
                "model_number": a.model_number || a.modelNumber,
                "part_number": a.part_number || a.partNumber,
                "eol_date": a.eol_date || a.eolDate,
                "oem": a.oem,
                "updated_by": a.updated_by || a.updatedBy,
                "date_last_update": a.date_last_update || a.dateLastUpdate,
                "last_asset_check": a.last_asset_check || a.lastAssetCheck,
                "location_id": a.location_id || a.locationId,
                "date_mapped": a.date_mapped || a.dateMapped,
                "add_by_user": a.add_by_user || a.addByUser
            }));
        } else {
            // MODO AVANZADO
            hardwareData = filteredDocs.map(a => ({
                "Tipo": "Hardware",
                "Nombre del Equipo": a.name,
                "Serial / ID": a.serial,
                "Estado": a.status,
                "COD": a.cod || '-',
                "Vendor": a.vendor || '-',
                "Modelo": a.hardwareSpec || '-',
                "Orden de Compra": a.purchaseOrder || '-',
                "Notas": a.notes || '-',
                "Ubicación": a.country || 'N/A',
                "Actualizado Por": a.updatedBy || 'Sistema',
                "Fecha Actualización": a.dateLastUpdate ? new Date(a.dateLastUpdate).toLocaleDateString() : '-',
                "Caja": a.boxNumber || '-'
            }));
        }

        // 2. Filtrar Yubikeys
        let yubikeyData;
        if (exportSettings.mode === 'all') {
            yubikeyData = filteredYubis.map(y => ({
                "id": y.id,
                "name": y.name,
                "model": y.model,
                "type": y.type,
                "serial": y.serial,
                "status": y.status,
                "assignee": y.assignee,
                "country": y.country,
                "stock": y.stock,
                "created_at": y.created_at,
                "add_by_user": y.add_by_user
            }));
        } else {
            yubikeyData = filteredYubis.map(y => ({
                "Tipo": "Security Key",
                "Modelo": y.type,
                "Serial": y.serial,
                "Estado": y.status,
                "Ubicación": y.country || 'N/A',
                "Agregado Por": y.add_by_user || '-',
                "Fecha de Alta": new Date(y.created_at).toLocaleDateString()
            }));
        }

        // 3. Filtrar Accesorios (Stock)
        const accessoryData = filteredCons.map(c => {
            if (exportSettings.mode === 'all') {
                return {
                    "id": c.id,
                    "name": c.name,
                    "category": c.category,
                    "stock": c.stock,
                    "country": c.country,
                    "created_at": c.created_at
                };
            }
            return {
                "Artículo": c.name,
                "Categoría": c.category,
                "Stock Actual": c.stock,
                "Estado del Stock": c.stock > 10 ? 'Suficiente' : c.stock > 0 ? 'Bajo' : 'Agotado'
            };
        });

        // Crear Libro de Excel
        const wb = XLSX.utils.book_new();

        // Agregar Hoja de Hardware
        if (hardwareData.length > 0) {
            const wsHardware = XLSX.utils.json_to_sheet(hardwareData);
            
            // Auto-width adjustment simple logic
            const wscols = exportSettings.mode === 'all' 
                ? Object.keys(hardwareData[0]).map(() => ({ wch: 20 }))
                : [
                    { wch: 10 }, { wch: 25 }, { wch: 20 }, { wch: 15 }, { wch: 15 }, { wch: 20 }, { wch: 25 }, { wch: 20 }, { wch: 30 }, { wch: 15 }, { wch: 20 }, { wch: 15 }, { wch: 15 }
                ];
            
            wsHardware['!cols'] = wscols;
            XLSX.utils.book_append_sheet(wb, wsHardware, "Equipos");
        }

        // Agregar Hoja de Security Keys
        if (yubikeyData.length > 0) {
            const wsYubikeys = XLSX.utils.json_to_sheet(yubikeyData);
            if (exportSettings.mode === 'all' && yubikeyData[0]) {
                wsYubikeys['!cols'] = Object.keys(yubikeyData[0]).map(() => ({ wch: 18 }));
            }
            XLSX.utils.book_append_sheet(wb, wsYubikeys, "Security Keys");
        }

        // Agregar Hoja de Accesorios
        if (accessoryData.length > 0 && exportSettings.mode === 'all') { // Only export accessories in "All" mode
            const wsAccessories = XLSX.utils.json_to_sheet(accessoryData);
            if (exportSettings.mode === 'all' && accessoryData[0]) {
                wsAccessories['!cols'] = Object.keys(accessoryData[0]).map(() => ({ wch: 18 }));
            }
            XLSX.utils.book_append_sheet(wb, wsAccessories, "Accesorios");
        }

        let fileName = `Inventario_${exportSettings.mode === 'all' ? 'Completo' : exportSettings.value || exportSettings.mode}_${new Date().toISOString().split('T')[0]}.xlsx`;
        XLSX.writeFile(wb, fileName);
        setIsExportModalOpen(false);
    };

    const getStatusVariant = (status) => {
        switch (status) {
            case 'Nuevo': return 'success';
            case 'Asignado': return 'info';
            case 'Recuperado': return 'info';
            case 'Por Recuperar': return 'warning';
            case 'En Reparación': 
            case 'Verificacion HW': return 'warning';
            case 'Bloqueado':
            case 'Dañado':
            case 'EOL': return 'danger';
            default: return 'default';
        }
    };

    // Helper: Apply country filter to assets (same logic as filteredAssets)
    const applyCountryFilter = (assetList) => {
        if (!assetList || !Array.isArray(assetList)) return [];
        if (countryFilter === 'Todos') return assetList;
        return assetList.filter(a => {
            if (!a) return false;
            if (a.country) {
                // Comparación exacta (case-insensitive) para evitar falsos positivos
                // ej: "Argentina" no debe matchear "SFDC-Argentina"
                return String(a.country).toLowerCase().trim() === String(countryFilter || '').toLowerCase().trim();
            } else if (a.notes && String(a.notes).includes(countryFilter)) {
                return true;
            } else {
                return false;
            }
        });
    };

    // KPI Calculations - STRICT FOCUS ON PHYSICAL WAREHOUSE STOCK
    const allAssetsNonAssigned = applyCountryFilter(assets).filter(a => 
        a.assignee === 'Almacén' || a.assignee === 'En Almacén'
    );
    const warehouseAssets = allAssetsNonAssigned;

    const totalAssets = warehouseAssets.length;
    const enReparacion = allAssetsNonAssigned.filter(a => a.status === 'En Reparación').length;
    const novos = allAssetsNonAssigned.filter(a => a.status === 'Nuevo' || a.status === 'Disponible').length;
    const recuperados = allAssetsNonAssigned.filter(a => a.status === 'Recuperado').length;
    const dañados = allAssetsNonAssigned.filter(a => ['Dañado', 'EOL', 'Rota', 'De Baja'].includes(a.status)).length;
    const destructionCount = allAssetsNonAssigned.filter(a => a.cod && a.cod.trim() !== '').length;

    const categoriesCount = new Set(allAssetsNonAssigned.map(a => a.type)).size || (activeTab === 'hardware' ? 4 : 0);
    const deviceTypes = ['Laptop', 'Smartphone', 'Tablet', 'Monitor', 'Impresora', 'Tableta de dibujo', 'Disco Externo', 'Proyector', 'UPS', 'Switch / Router', 'Modem 4G', 'Otros'];

    const statuses = ['Almacén', 'Nuevo', 'Recuperado', 'Por Recuperar', 'Verificacion HW', 'En Reparación', 'Dañado', 'EOL', 'Baja de Equipos']; // Removed 'Asignado'

    const visibleStockStatuses = stockReportStatuses.length > 0
        ? statuses.filter(s => stockReportStatuses.includes(s))
        : statuses;

    const { stockByModelEntries, stockByModelTotals } = React.useMemo(() => {
        const grouped = allAssetsNonAssigned
            .filter(a => !selectedDeviceType || a.type === selectedDeviceType)
            .reduce((acc, a) => {
                const modelName = a.name || 'Sin modelo';
                if (!acc[modelName]) {
                    acc[modelName] = { total: 0, type: a.type };
                    statuses.forEach(s => { acc[modelName][s] = 0; });
                }
                acc[modelName].total++;
                const normalizedStatus = a.status === 'Disponible'
                    ? 'Nuevo'
                    : (['Rota', 'De Baja'].includes(a.status) ? 'Dañado' : a.status);
                if (acc[modelName][normalizedStatus] !== undefined) {
                    acc[modelName][normalizedStatus]++;
                }
                return acc;
            }, {});

        const typeOrder = { 'Laptop': 1, 'Smartphone': 2, 'Security keys': 3, 'Tablet': 4 };
        const entries = Object.entries(grouped)
            .map(([model, data]) => {
                const filteredTotal = visibleStockStatuses.reduce((sum, s) => sum + (data[s] || 0), 0);
                return [model, { ...data, filteredTotal }];
            })
            .filter(([, data]) => stockReportStatuses.length === 0 || data.filteredTotal > 0)
            .sort((a, b) => {
                const typeCompare = (typeOrder[a[1].type] || 99) - (typeOrder[b[1].type] || 99);
                if (typeCompare !== 0) return typeCompare;
                return a[0].localeCompare(b[0]);
            });

        const totals = { grandTotal: 0 };
        statuses.forEach(s => { totals[s] = 0; });
        entries.forEach(([, data]) => {
            visibleStockStatuses.forEach(s => {
                totals[s] += (data[s] || 0);
            });
            totals.grandTotal += data.filteredTotal;
        });

        return { stockByModelEntries: entries, stockByModelTotals: totals };
    }, [allAssetsNonAssigned, selectedDeviceType, stockReportStatuses]);

    const handleToggleStockReportStatus = (st) => {
        setStockReportStatuses(prev =>
            prev.includes(st) ? prev.filter(item => item !== st) : [...prev, st]
        );
    };

    const handleExportStockByModelReport = (e) => {
        if (e) e.stopPropagation();
        if (stockByModelEntries.length === 0) {
            alert('No hay equipos con los estados seleccionados para generar el reporte.');
            return;
        }

        const rows = stockByModelEntries.map(([model, data]) => {
            const row = {
                'Tipo': data.type || '-',
                'Modelo': model
            };
            visibleStockStatuses.forEach(s => {
                row[s] = data[s] || 0;
            });
            row['Total'] = data.filteredTotal;
            return row;
        });

        const totalRow = {
            'Tipo': '',
            'Modelo': 'TOTAL GENERAL'
        };
        visibleStockStatuses.forEach(s => {
            totalRow[s] = stockByModelTotals[s] || 0;
        });
        totalRow['Total'] = stockByModelTotals.grandTotal;
        rows.push(totalRow);

        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = [
            { wch: 16 },
            { wch: 44 },
            ...visibleStockStatuses.map(s => ({ wch: Math.max(12, s.length + 3) })),
            { wch: 12 }
        ];
        XLSX.utils.book_append_sheet(wb, ws, 'Cantidades por Modelo');

        const cleanClient = String(countryFilter || 'Todos').replace(/[^a-zA-Z0-9_-]/g, '_');
        const statusSlug = stockReportStatuses.length > 0
            ? stockReportStatuses.map(s => s.replace(/[^a-zA-Z0-9]/g, '')).join('_')
            : 'Todos';
        const todayStr = new Date().toISOString().split('T')[0];
        XLSX.writeFile(wb, `Stock_Por_Modelo_${cleanClient}_${statusSlug}_${todayStr}.xlsx`);
    };

    // Performance Optimization: Memoize all summary counts
    const { countsByType, totalCountsByType, countsByStatus } = React.useMemo(() => {
        const typeCounts = {};
        const totalTypeCounts = {};
        const statusCounts = {};

        // Category counts (Left side cards)
        const allAssetsGlobal = applyCountryFilter(assets);
        deviceTypes.forEach(type => {
            typeCounts[type] = allAssetsNonAssigned.filter(a => a.type === type).length;
            totalTypeCounts[type] = allAssetsGlobal.filter(a => a.type === type).length;
        });

        // Status counts (Right side grid)
        const filteredBySelectedType = selectedDeviceType 
            ? allAssetsNonAssigned.filter(a => a.type === selectedDeviceType) 
            : allAssetsNonAssigned;

        // Special Handling for BAJA DE EQUIPOS and COD (Global counts, both in and out of warehouse)
        const allAssetsForGlobalCounts = selectedDeviceType 
            ? applyCountryFilter(assets).filter(a => a.type === selectedDeviceType) 
            : applyCountryFilter(assets);

        statuses.forEach(status => {
            if (status === 'Baja de Equipos') {
                statusCounts[status] = allAssetsForGlobalCounts.filter(a => 
                    (a.status && a.status.toLowerCase().includes('baja de equipo')) || 
                    (a.assignee && a.assignee.toLowerCase().includes('baja de equipo'))
                ).length;
            } else if (status === 'Por Recuperar' || status === 'Verificacion HW') {
                statusCounts[status] = allAssetsForGlobalCounts.filter(a => a.status === status).length;
            } else {
                statusCounts[status] = filteredBySelectedType.filter(a => 
                    a.status === status || 
                    (status === 'Almacén' && (a.assignee === 'Almacén' || a.assignee === 'En Almacén')) ||
                    (status === 'Nuevo' && a.status === 'Disponible')
                ).length;
            }
        });

        // COD count specifically (Global)
        statusCounts['COD'] = allAssetsForGlobalCounts.filter(a => String(a.cod || '').trim() !== '').length;

        return { countsByType: typeCounts, totalCountsByType: totalTypeCounts, countsByStatus: statusCounts };
    }, [allAssetsNonAssigned, selectedDeviceType, assets, countryFilter]);

    const availableBoxes = React.useMemo(() => {
        const boxes = new Set();
        applyCountryFilter(assets).forEach(a => {
            if (String(a.boxNumber || '').trim() !== '') {
                boxes.add(String(a.boxNumber || '').trim().toUpperCase());
            }
        });
        return Array.from(boxes).sort((a, b) => {
            const numA = parseInt(a);
            const numB = parseInt(b);
            if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
            return a.localeCompare(b);
        });
    }, [assets, countryFilter]);

    const getCountryInitial = (country) => {
        if (!country) return '-';
        const c = country.toUpperCase();
        if (c.includes('ARGENTINA')) return 'AR';
        if (c.includes('CHILE')) return 'CH';
        if (c.includes('COLOMBIA')) return 'CO';
        if (c.includes('COSTA RICA')) return 'CR';
        if (c.includes('URUGUAY')) return 'UY';
        return country.substring(0, 2).toUpperCase();
    };

    // Filter Yubikeys based on Country
    const filteredYubikeys = applyCountryFilter(yubikeys).filter(y => {
        if (!yubikeySearchFilter) return true;
        const searchLower = yubikeySearchFilter.toLowerCase();
        return (
            String(y.serial || '').toLowerCase().includes(searchLower) ||
            String(y.type || '').toLowerCase().includes(searchLower) ||
            String(y.assignee || '').toLowerCase().includes(searchLower) ||
            String(y.status || '').toLowerCase().includes(searchLower)
        );
    });

    const renderYubikeyTable = (items) => (
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
            <thead style={{ background: 'var(--background)', borderBottom: '1px solid var(--border)' }}>
                <tr>
                    <th style={{ padding: '1rem', textAlign: 'left', fontWeight: 600, color: 'var(--text-secondary)' }}>Tipo</th>
                    <th style={{ padding: '1rem', textAlign: 'left', fontWeight: 600, color: 'var(--text-secondary)' }}>Serial / ID</th>
                    <th style={{ padding: '1rem', textAlign: 'left', fontWeight: 600, color: 'var(--text-secondary)' }}>Usuario</th>
                    <th style={{ padding: '1rem', textAlign: 'left', fontWeight: 600, color: 'var(--text-secondary)' }}>Estado</th>
                    <th style={{ padding: '1rem', textAlign: 'left', fontWeight: 600, color: 'var(--text-secondary)' }}>Región</th>
                    <th style={{ padding: '1rem', textAlign: 'left', fontWeight: 600, color: 'var(--text-secondary)' }}>Agregado Por</th>
                    <th style={{ padding: '1rem', textAlign: 'left', fontWeight: 600, color: 'var(--text-secondary)' }}>Fecha Alta</th>
                </tr>
            </thead>
            <tbody>
                {items.slice(0, 500).map((item) => (
                    <tr key={item.id} style={{ borderBottom: '1px solid var(--border)', transition: 'background 0.2s' }}>
                        <td style={{ padding: '1rem', color: 'var(--text-main)', fontWeight: 500 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <Key size={16} color="var(--primary-color)" />
                                {item.type}
                            </div>
                        </td>
                        <td style={{ padding: '1rem', color: 'var(--text-main)' }}>{item.serial}</td>
                        <td style={{ padding: '1rem', color: 'var(--text-secondary)' }}>{item.assignee || '-'}</td>
                        <td style={{ padding: '1rem' }}>
                            <span style={{
                                padding: '0.25rem 0.75rem',
                                borderRadius: '999px',
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                background: getStatusVariant(item.status) === 'success' ? '#dcfce7' :
                                    getStatusVariant(item.status) === 'info' ? '#dbeafe' : '#f3f4f6',
                                color: getStatusVariant(item.status) === 'success' ? '#166534' :
                                    getStatusVariant(item.status) === 'info' ? '#1e40af' : '#374151'
                            }}>
                                {item.status}
                            </span>
                        </td>
                        <td style={{ padding: '1rem', color: 'var(--text-main)' }}>
                            {item.country && (
                                <span style={{ fontSize: '0.8rem', fontWeight: 600, padding: '0.2rem 0.5rem', borderRadius: '4px', background: 'var(--background-secondary)', border: '1px solid var(--border)' }}>
                                    {getCountryInitial(item.country)}
                                </span>
                            )}
                            {!item.country && '-'}
                        </td>
                        <td style={{ padding: '1rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{item.add_by_user || '-'}</td>
                        <td style={{ padding: '1rem', color: 'var(--text-secondary)' }}>
                            {new Date(item.created_at).toLocaleDateString()}
                        </td>
                    </tr>
                ))}
                {items.length === 0 && (
                    <tr>
                        <td colSpan="7" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                            No hay Security Keys registradas.
                        </td>
                    </tr>
                )}
            </tbody>
        </table>
    );

    return (
        <div style={{ paddingBottom: '4rem', animation: 'fadeIn 0.5s ease-out' }}>
            <div className="flex-mobile-column" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '2rem', flexWrap: 'wrap', gap: '1.5rem' }}>
                <div>
                    <h1 style={{ fontSize: '1.8rem', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
                        Inventario por Cliente: {countryFilter}
                    </h1>
                    <p style={{ color: 'var(--text-secondary)' }}>Control de activos de hardware y stock de consumibles.</p>
                </div>

                <div className="flex-mobile-column" style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
                    <div className="flex-mobile-column" style={{ display: 'flex', gap: '1rem', background: 'var(--background)', padding: '0.25rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', width: '100%' }}>
                        <button
                            style={{
                                padding: '0.5rem 1rem',
                                borderRadius: 'calc(var(--radius-md) - 2px)',
                                border: 'none',
                                background: activeTab === 'hardware' ? 'var(--primary-color)' : 'transparent',
                                color: activeTab === 'hardware' ? 'white' : 'var(--text-secondary)',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.5rem',
                                fontWeight: 600,
                                transition: 'all 0.2s ease',
                                width: '100%',
                                justifyContent: 'center'
                            }}
                            onClick={() => setActiveTab('hardware')}
                        >
                            <Laptop size={18} /> Equipos
                        </button>
                        <button
                            style={{
                                padding: '0.5rem 1rem',
                                borderRadius: 'calc(var(--radius-md) - 2px)',
                                border: 'none',
                                background: activeTab === 'accessories' ? 'var(--primary-color)' : 'transparent',
                                color: activeTab === 'accessories' ? 'white' : 'var(--text-secondary)',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.5rem',
                                fontWeight: 600,
                                transition: 'all 0.2s ease',
                                width: '100%',
                                justifyContent: 'center'
                            }}
                            onClick={() => setActiveTab('accessories')}
                        >
                            <Box size={18} /> Accesorios
                        </button>
                        <button
                            style={{
                                padding: '0.5rem 1rem',
                                borderRadius: 'calc(var(--radius-md) - 2px)',
                                border: 'none',
                                background: activeTab === 'yubikeys' ? 'var(--primary-color)' : 'transparent',
                                color: activeTab === 'yubikeys' ? 'white' : 'var(--text-secondary)',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.5rem',
                                fontWeight: 600,
                                transition: 'all 0.2s ease',
                                width: '100%',
                                justifyContent: 'center'
                            }}
                            onClick={() => setActiveTab('yubikeys')}
                        >
                            <Key size={18} /> Security Keys
                        </button>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', alignItems: 'flex-end' }}>
                        {(currentUser?.role === 'admin' || currentUser?.role === 'Gerencial' || currentUser?.role === 'Administrativo') && (
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                <input
                                    type="file"
                                    id="csv-upload-top"
                                    accept=".csv"
                                    style={{ display: 'none' }}
                                    onChange={handleCsvUpload}
                                />
                                <Button
                                    variant="outline"
                                    size="sm"
                                    icon={Upload}
                                    onClick={() => document.getElementById('csv-upload-top').click()}
                                >
                                    Cargar CSV
                                </Button>
                                {/* Botón de Exportar Reporte movido al modal de Inventario Completo */}
                            </div>
                        )}
                        {(currentUser?.role === 'admin' || currentUser?.role === 'Gerencial') && (
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    icon={Trash2}
                                    onClick={() => {
                                        const scopeMsg = countryFilter === 'Todos' ? 'TODO EL INVENTARIO (GLOBAL)' : `EL INVENTARIO DE ${countryFilter.toUpperCase()}`;
                                        if (window.confirm(`⚠️ ADVERTENCIA: Esta acción BORRARÁ ${scopeMsg}.\n\n¿Estás absolutamente seguro?`)) {
                                            if (window.confirm('¿Confirmación final? Esta acción es irreversible.')) {
                                                clearInventory(countryFilter);
                                            }
                                        }
                                    }}
                                    style={{ color: '#ef4444', borderColor: '#ef4444', fontSize: '0.75rem', padding: '0.2rem 0.5rem' }}
                                    title="Vaciar todo el inventario (Equipos y Accesorios)"
                                >
                                    {countryFilter === 'Todos' ? 'Vaciar Todo' : `Vaciar ${countryFilter}`}
                                </Button>

                                <Button
                                    variant="outline"
                                    size="sm"
                                    icon={Trash2}
                                    onClick={() => {
                                        const scopeMsg = countryFilter === 'Todos' ? 'TODAS LAS LAPTOPS (GLOBAL)' : `LAS LAPTOPS DE ${countryFilter.toUpperCase()}`;
                                        if (window.confirm(`⚠️ ADVERTENCIA: Esta acción BORRARÁ ${scopeMsg}.\n\n¿Estás absolutamente seguro?`)) {
                                            if (window.confirm('¿Confirmación final? Esta acción es irreversible.')) {
                                                clearInventoryLaptops(countryFilter);
                                            }
                                        }
                                    }}
                                    style={{ color: '#ef4444', borderColor: '#ef4444', fontSize: '0.75rem', padding: '0.2rem 0.5rem' }}
                                    title="Vaciar solo laptops"
                                >
                                    Vaciar Laptops
                                </Button>

                                <Button
                                    variant="outline"
                                    size="sm"
                                    icon={Trash2}
                                    onClick={() => {
                                        const scopeMsg = countryFilter === 'Todos' ? 'TODOS LOS SMARTPHONES (GLOBAL)' : `LOS SMARTPHONES DE ${countryFilter.toUpperCase()}`;
                                        if (window.confirm(`⚠️ ADVERTENCIA: Esta acción BORRARÁ ${scopeMsg}.\n\n¿Estás absolutamente seguro?`)) {
                                            if (window.confirm('¿Confirmación final? Esta acción es irreversible.')) {
                                                clearInventorySmartphones(countryFilter);
                                            }
                                        }
                                    }}
                                    style={{ color: '#ef4444', borderColor: '#ef4444', fontSize: '0.75rem', padding: '0.2rem 0.5rem' }}
                                    title="Vaciar solo smartphones"
                                >
                                    Vaciar Celulares
                                </Button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Global Inventory KPIs Removidos */}


            {/* Resumen Ejecutivo de Inventario */}
            {activeTab === 'hardware' && (
                <Card style={{ marginBottom: '2rem' }}>
                    <div className="flex-mobile-column" style={{ display: 'flex', gap: '2rem', alignItems: 'start' }}>
                        {/* Columna Izquierda: Totales por Tipo */}
                        <div style={{ flex: 1, width: '100%' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
                                <div style={{ width: '3px', height: '16px', background: 'var(--primary-color)', borderRadius: '2px' }}></div>
                                <h4 style={{ fontSize: '0.9rem', fontWeight: 700, margin: 0 }}>Inventario por Tipo</h4>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                {deviceTypes.map(type => {
                                    const count = countsByType[type] || 0;
                                    const totalCount = totalCountsByType[type] || 0;
                                    const Icon = getTypeIcon(type);
                                    const isSelected = selectedDeviceType === type;
                                    return (
                                        <div
                                            key={type}
                                            onClick={() => {
                                                const newType = isSelected ? null : type;
                                                setSelectedDeviceType(newType);
                                                if (newType) setIsInventoryExpanded(true);
                                            }}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                padding: '0.75rem 1rem',
                                                background: isSelected ? 'var(--primary-color)' : 'var(--background)',
                                                borderRadius: '12px',
                                                cursor: 'pointer',
                                                transition: 'all 0.2s ease',
                                                border: isSelected ? '2px solid var(--primary-color)' : '2px solid transparent',
                                                boxShadow: isSelected ? '0 4px 12px rgba(37, 99, 235, 0.2)' : 'none'
                                            }}
                                        >
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                                <div style={{ 
                                                    padding: '0.4rem', 
                                                    background: isSelected ? 'rgba(255,255,255,0.2)' : 'rgba(37, 99, 235, 0.1)', 
                                                    color: isSelected ? 'white' : 'var(--primary-color)',
                                                    borderRadius: '8px'
                                                }}>
                                                    <Icon size={18} />
                                                </div>
                                                <div>
                                                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: isSelected ? 'white' : 'var(--text-main)' }}>{type}s</div>
                                                    <div style={{ fontSize: '0.7rem', color: isSelected ? 'rgba(255,255,255,0.8)' : 'var(--text-secondary)' }}>
                                                        Total Registros: {totalCount} / En Almacén: {count}
                                                    </div>
                                                </div>
                                            </div>
                                            <div style={{ 
                                                fontSize: '1rem', 
                                                fontWeight: 800, 
                                                color: isSelected ? 'white' : 'var(--primary-color)',
                                                background: isSelected ? 'rgba(255,255,255,0.15)' : 'white',
                                                padding: '0.2rem 0.6rem',
                                                borderRadius: '6px',
                                                border: isSelected ? 'none' : '1px solid var(--border)'
                                            }}>
                                                {count}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Columna Derecha: Totales por Estado */}
                        <div style={{ flex: 1.5, width: '100%' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <div style={{ width: '3px', height: '16px', background: 'var(--primary-color)', borderRadius: '2px' }}></div>
                                    <h4 style={{ fontSize: '0.9rem', fontWeight: 700, margin: 0 }}>Equipos por Estado</h4>
                                </div>
                                {(selectedDeviceType || statusFilter || codFilter) && (
                                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                        {statusFilter && <Badge variant="primary" style={{ cursor: 'pointer' }} onClick={() => setStatusFilter(null)}>Filtro: {statusFilter} x</Badge>}
                                        {selectedDeviceType && <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Tipo: {selectedDeviceType === 'Otros' ? 'Otros' : `${selectedDeviceType}s`}</span>}
                                        {codFilter && <Badge variant="warning" style={{ cursor: 'pointer' }} onClick={() => setCodFilter(false)}>Filtro: COD x</Badge>}
                                    </div>
                                )}
                            </div>
                            <div className="grid-responsive-3">
                                {statuses.map(status => {
                                    const count = countsByStatus[status] || 0;
                                    const color = getStatusVariant(status) === 'success' ? '#16a34a' : getStatusVariant(status) === 'info' ? '#2563eb' : getStatusVariant(status) === 'warning' ? '#f59e0b' : getStatusVariant(status) === 'danger' ? '#ef4444' : 'var(--text-secondary)';

                                    const isSelected = statusFilter === status;

                                    return (
                                        <div
                                            key={status}
                                            onClick={() => {
                                                if (statusFilter === status) {
                                                    setStatusFilter(null); // Toggle off
                                                } else {
                                                    setStatusFilter(status); // Set filter
                                                    setIsInventoryExpanded(true); // Auto-expand list
                                                }
                                            }}
                                            style={{
                                                padding: '1rem',
                                                background: 'var(--background)',
                                                borderRadius: '12px',
                                                border: isSelected ? `2px solid ${color}` : '1px solid var(--border)',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                gap: '0.5rem',
                                                cursor: 'pointer',
                                                transition: 'all 0.2s',
                                                transform: isSelected ? 'scale(1.02)' : 'scale(1)',
                                                boxShadow: isSelected ? '0 4px 12px rgba(0,0,0,0.1)' : 'none',
                                                textAlign: 'center',
                                            }}>
                                            <div style={{ fontSize: '1.5rem', fontWeight: 800, color: color, marginBottom: '0.2rem' }}>
                                                {count}
                                            </div>
                                            <div style={{ fontSize: '0.65rem', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{status}</div>
                                        </div>
                                    );
                                })}
                                {(() => {
                                    const codCount = countsByStatus['COD'] || 0;
                                    return (
                                        <div
                                            onClick={() => {
                                                setCodFilter(!codFilter);
                                                setIsInventoryExpanded(true);
                                            }}
                                            style={{
                                                padding: '1rem',
                                                background: 'var(--background)',
                                                borderRadius: '12px',
                                                border: codFilter ? `2px solid #a855f7` : '1px solid var(--border)',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                gap: '0.5rem',
                                                cursor: 'pointer',
                                                transition: 'all 0.2s',
                                                transform: codFilter ? 'scale(1.02)' : 'scale(1)',
                                                boxShadow: codFilter ? '0 4px 12px rgba(0,0,0,0.1)' : 'none',
                                                textAlign: 'center',
                                            }}>
                                            <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#a855f7', marginBottom: '0.2rem' }}>
                                                {codCount}
                                            </div>
                                            <div style={{ fontSize: '0.65rem', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>COD</div>
                                        </div>
                                    );
                                })()}
                                <div style={{
                                    padding: '1rem',
                                    background: 'var(--background)',
                                    borderRadius: '12px',
                                    border: boxFilter ? `2px solid var(--primary-color)` : '1px solid var(--border)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '0.5rem',
                                    transition: 'all 0.2s',
                                    boxShadow: boxFilter ? '0 4px 12px rgba(0,0,0,0.1)' : 'none',
                                }}>
                                    <select
                                        value={boxFilter}
                                        onChange={(e) => {
                                            setBoxFilter(e.target.value);
                                            setIsInventoryExpanded(true);
                                        }}
                                        style={{
                                            width: '100%',
                                            padding: '0.5rem',
                                            borderRadius: '6px',
                                            border: '1px solid var(--border)',
                                            background: 'var(--surface)',
                                            color: 'var(--text-main)',
                                            fontSize: '0.8rem',
                                            fontWeight: 600,
                                            outline: 'none',
                                            cursor: 'pointer'
                                        }}
                                    >
                                        <option value="">FILTRAR POR CAJA</option>
                                        {availableBoxes.map(box => (
                                            <option key={box} value={box}>CAJA: {box}</option>
                                        ))}
                                    </select>
                                    <div style={{ fontSize: '0.65rem', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                        {boxFilter 
                                            ? `${filteredAssets.length} ACTIVO${filteredAssets.length !== 1 ? 'S' : ''} EN ESTA CAJA`
                                            : `${boxesInFilter} CAJA${boxesInFilter !== 1 ? 'S' : ''} EN FILTRO`
                                        }
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </Card>
            )}

            {/* Stock por Modelo - Desplegable */}
            {activeTab === 'hardware' && (novos > 0 || recuperados > 0) && (
                <div style={{ marginBottom: '2rem' }}>
                    <div
                        onClick={() => setIsStockExpanded(!isStockExpanded)}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            marginBottom: '1rem',
                            cursor: 'pointer',
                            padding: '0.5rem 1rem',
                            background: 'var(--surface)',
                            borderRadius: '12px',
                            border: '1px solid var(--border)',
                            transition: 'all 0.2s'
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <div style={{ width: '4px', height: '24px', background: 'var(--primary-color)', borderRadius: '4px' }}></div>
                            <h2 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0 }}>Stock Disponible por Modelo</h2>
                            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', background: 'var(--background)', padding: '2px 8px', borderRadius: '999px', border: '1px solid var(--border)' }}>
                                {stockByModelEntries.length} modelos · {stockByModelTotals.grandTotal} eq.
                            </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                            <button
                                type="button"
                                onClick={handleExportStockByModelReport}
                                title="Exportar reporte Excel con cantidades por modelo según los estados filtrados"
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.35rem',
                                    padding: '5px 10px',
                                    borderRadius: '8px',
                                    border: '1px solid #86efac',
                                    background: '#f0fdf4',
                                    color: '#15803d',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    cursor: 'pointer'
                                }}
                            >
                                <Download size={14} /> Exportar Cantidades (.xlsx)
                            </button>
                            {isStockExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                        </div>
                    </div>

                    {isStockExpanded && (
                        <Card style={{ padding: 0, overflow: 'hidden' }}>
                            {/* Filtro de estados para vista y reporte */}
                            <div style={{
                                padding: '0.75rem 1rem',
                                borderBottom: '1px solid var(--border)',
                                background: 'var(--background)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.45rem',
                                flexWrap: 'wrap'
                            }}>
                                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', marginRight: '0.25rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <Filter size={12} /> Filtrar por estado:
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setStockReportStatuses([])}
                                    style={{
                                        padding: '4px 10px',
                                        borderRadius: '999px',
                                        fontSize: '0.72rem',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        border: `1px solid ${stockReportStatuses.length === 0 ? 'var(--primary-color)' : 'var(--border)'}`,
                                        background: stockReportStatuses.length === 0 ? 'var(--primary-color)' : 'var(--surface)',
                                        color: stockReportStatuses.length === 0 ? '#ffffff' : 'var(--text-secondary)'
                                    }}
                                >
                                    Todos
                                </button>
                                {statuses.map(s => {
                                    const isSelected = stockReportStatuses.includes(s);
                                    const statusCount = countsByStatus[s] || 0;
                                    return (
                                        <button
                                            key={s}
                                            type="button"
                                            onClick={() => handleToggleStockReportStatus(s)}
                                            style={{
                                                padding: '4px 10px',
                                                borderRadius: '999px',
                                                fontSize: '0.72rem',
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                                border: `1px solid ${isSelected ? '#0284c7' : 'var(--border)'}`,
                                                background: isSelected ? '#0284c7' : 'var(--surface)',
                                                color: isSelected ? '#ffffff' : 'var(--text-main)',
                                                opacity: !isSelected && statusCount === 0 ? 0.5 : 1
                                            }}
                                        >
                                            {s} ({statusCount})
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="table-responsive">
                                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                                    <thead>
                                        <tr style={{ background: 'var(--background)', borderBottom: '1px solid var(--border)' }}>
                                            <th style={{ padding: '1rem', fontWeight: 700 }}>MODELO</th>
                                            {visibleStockStatuses.map(s => (
                                                <th key={s} style={{ padding: '0.75rem 0.5rem', fontWeight: 700, textAlign: 'center', fontSize: '0.7rem' }}>{s.toUpperCase()}</th>
                                            ))}
                                            <th style={{ padding: '1rem', fontWeight: 700, textAlign: 'center' }}>TOTAL</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {stockByModelEntries.length === 0 ? (
                                            <tr>
                                                <td colSpan={visibleStockStatuses.length + 2} style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                                                    No hay equipos disponibles para los estados seleccionados.
                                                </td>
                                            </tr>
                                        ) : stockByModelEntries.map(([model, data]) => {
                                            const Icon = getTypeIcon(data.type);
                                            return (
                                                <tr key={model} style={{ borderBottom: '1px solid var(--border)' }}>
                                                    <td style={{ padding: '0.75rem 1rem' }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                            <div style={{ padding: '0.4rem', background: 'var(--background)', borderRadius: '6px', color: 'var(--text-secondary)' }}>
                                                                <Icon size={14} />
                                                            </div>
                                                            <span style={{ fontWeight: 600 }}>{model}</span>
                                                        </div>
                                                    </td>
                                                    {visibleStockStatuses.map(s => (
                                                        <td key={s} style={{ padding: '0.5rem', textAlign: 'center' }}>
                                                            <span
                                                                onClick={() => data[s] > 0 && handleStockClick(model, s)}
                                                                style={{
                                                                    padding: '0.2rem 0.5rem',
                                                                    borderRadius: '4px',
                                                                    background: data[s] > 0 ? `${getStatusVariant(s) === 'success' ? 'rgba(22, 163, 74, 0.1)' : getStatusVariant(s) === 'info' ? 'rgba(37, 99, 235, 0.1)' : getStatusVariant(s) === 'warning' ? 'rgba(245, 158, 11, 0.1)' : 'rgba(239, 68, 68, 0.1)'}` : 'transparent',
                                                                    color: data[s] > 0 ? (getStatusVariant(s) === 'success' ? '#16a34a' : getStatusVariant(s) === 'info' ? '#2563eb' : getStatusVariant(s) === 'warning' ? '#f59e0b' : '#ef4444') : 'var(--text-secondary)',
                                                                    fontWeight: data[s] > 0 ? 700 : 400,
                                                                    opacity: data[s] > 0 ? 1 : 0.2,
                                                                    fontSize: '0.8rem',
                                                                    cursor: data[s] > 0 ? 'pointer' : 'default',
                                                                    textDecoration: data[s] > 0 ? 'underline' : 'none'
                                                                }}>
                                                                {data[s]}
                                                            </span>
                                                        </td>
                                                    ))}
                                                    <td
                                                        style={{ padding: '0.75rem 1rem', textAlign: 'center', fontWeight: 700, color: 'var(--primary-color)', cursor: 'pointer', textDecoration: 'underline' }}
                                                        onClick={() => handleStockClick(model, stockReportStatuses.length === 1 ? stockReportStatuses[0] : '__ALL__')}
                                                        title="Ver dispositivos de este modelo"
                                                    >{data.filteredTotal}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                    {stockByModelEntries.length > 0 && (
                                        <tfoot>
                                            <tr style={{ background: 'var(--background)', borderTop: '2px solid var(--border)', fontWeight: 800 }}>
                                                <td style={{ padding: '0.85rem 1rem', color: 'var(--text-main)' }}>TOTAL GENERAL</td>
                                                {visibleStockStatuses.map(s => (
                                                    <td key={s} style={{ padding: '0.6rem 0.5rem', textAlign: 'center', color: 'var(--text-main)' }}>
                                                        {stockByModelTotals[s] || 0}
                                                    </td>
                                                ))}
                                                <td style={{ padding: '0.85rem 1rem', textAlign: 'center', color: 'var(--primary-color)', fontSize: '0.95rem' }}>
                                                    {stockByModelTotals.grandTotal}
                                                </td>
                                            </tr>
                                        </tfoot>
                                    )}
                                </table>
                            </div>
                        </Card>
                    )}
                </div>
            )}
            {activeTab === 'hardware' && (
                <Card id="inventory-list">
                    <div className="flex-mobile-column" style={{ display: 'flex', gap: '1rem', marginBottom: '2rem', flexWrap: 'wrap', alignItems: 'center' }}>
                        <div style={{ position: 'relative', flex: 1, minWidth: '250px' }}>
                            <Search size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
                            <input
                                type="text"
                                placeholder="Buscar por serie, IMEI, modelo o usuario..."
                                className="form-input"
                                style={{ paddingLeft: '2.5rem', paddingRight: '2.5rem' }}
                                value={searchFilter}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setSearchFilter(val);
                                    if (val.trim() !== '') {
                                        startTransition(() => {
                                            setStatusFilter(null);
                                            setCodFilter(false);
                                            setBoxFilter('');
                                            setColumnFilters({ status: 'All', type: 'All', assignee: '' });
                                            setIsInventoryExpanded(true);
                                        });
                                    }
                                }}
                            />
                            <button
                                onClick={() => setIsScannerOpen(true)}
                                style={{
                                    position: 'absolute',
                                    right: '8px',
                                    top: '50%',
                                    transform: 'translateY(-50%)',
                                    background: 'var(--primary-color)',
                                    color: 'white',
                                    border: 'none',
                                    borderRadius: '6px',
                                    padding: '6px',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
                                }}
                                title="Escanear Código"
                            >
                                <Camera size={16} />
                            </button>
                        </div>

                        {(columnFilters.status !== 'All' || columnFilters.type !== 'All' || columnFilters.assignee !== '') && (
                            <Button variant="ghost" size="sm" onClick={() => setColumnFilters({ status: 'All', type: 'All', assignee: '' })}>Limpiar Filtros</Button>
                        )}

                        {(currentUser?.role === 'admin' || currentUser?.role === 'Gerencial' || currentUser?.role === 'Administrativo') && (
                            <Button
                                icon={Plus}
                                title="Añadir nuevo equipo"
                                onClick={() => {
                                    setEditingAsset(null);
                                    setNewAsset({
                                        name: '', type: 'Laptop', serial: '', assignee: 'Almacén', status: 'Nuevo',
                                        date: new Date().toISOString().split('T')[0], vendor: 'Other', purchaseOrder: '',
                                        modelNumber: '', partNumber: '', hardwareSpec: '', imei: '-',
                                        eolDate: '', notes: '', sfdcCase: '', oem: '', imei2: '', cod: '', boxNumber: '', country: countryFilter
                                    });
                                    setIsModalOpen(true);
                                }}
                            >
                                Añadir Activo
                            </Button>
                        )}

                        <Button
                            variant={isSmartSearchOpen ? "primary" : "outline"}
                            icon={TrendingUp}
                            onClick={() => setIsSmartSearchOpen(!isSmartSearchOpen)}
                        >
                            {isSmartSearchOpen ? "Cerrar Recomendador" : "Buscador de Reemplazos"}
                        </Button>
                    </div>

                    {/* Recomendador Inteligente */}
                    {isSmartSearchOpen && (
                        <div style={{
                            marginBottom: '2rem',
                            padding: '1.5rem',
                            background: 'linear-gradient(135deg, rgba(37, 99, 235, 0.05) 0%, rgba(37, 99, 235, 0.02) 100%)',
                            borderRadius: '16px',
                            border: '1px solid rgba(37, 99, 235, 0.1)',
                            animation: 'slideDown 0.3s ease-out'
                        }}>
                            <div className="flex-mobile-column" style={{ display: 'flex', gap: '2rem', alignItems: 'flex-start' }}>
                                <div style={{ flex: 1 }}>
                                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
                                        Serial del Equipo a Reemplazar
                                    </label>
                                    <div style={{ position: 'relative' }}>
                                        <Search size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--primary-color)' }} />
                                        <input
                                            type="text"
                                            placeholder="Ej: C70CYYYKXC"
                                            className="form-input"
                                            style={{ paddingLeft: '2.5rem', borderColor: 'var(--primary-color)' }}
                                            value={replacementSerial}
                                            onChange={(e) => handleReplacementSearch(e.target.value)}
                                        />
                                    </div>

                                    {assetToReplace && (
                                        <div style={{ marginTop: '1rem', padding: '1rem', background: 'white', borderRadius: '12px', border: '1px solid var(--border)' }}>
                                            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '0.5rem' }}>Equipo Encontrado</div>
                                            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                                                <div style={{ padding: '0.5rem', background: 'var(--background)', borderRadius: '8px' }}>
                                                    {React.createElement(getTypeIcon(assetToReplace.type), { size: 20, color: 'var(--primary-color)' })}
                                                </div>
                                                <div>
                                                    <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{assetToReplace.name}</div>
                                                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                                        {assetToReplace.oem} • {assetToReplace.hardwareSpec}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <div style={{ flex: 2 }}>
                                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
                                        Recomendaciones del Stock ({smartRecommendations.length})
                                    </label>
                                    <div className="grid-responsive-2">
                                        {smartRecommendations.length > 0 ? smartRecommendations.map(rec => (
                                            <div key={rec.id} style={{
                                                padding: '0.75rem',
                                                background: 'white',
                                                borderRadius: '12px',
                                                border: '1px solid var(--border)',
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                transition: 'all 0.2s',
                                                cursor: 'pointer'
                                            }}
                                                className="hover-card"
                                                onClick={() => handleAssignClick(rec)}
                                            >
                                                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                                                    <div style={{ padding: '0.4rem', background: 'rgba(34, 197, 94, 0.1)', color: '#16a34a', borderRadius: '8px' }}>
                                                        <CheckCircle size={16} />
                                                    </div>
                                                    <div>
                                                        <div style={{ fontSize: '0.85rem', fontWeight: 700 }}>{rec.name}</div>
                                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{rec.serial}</div>
                                                    </div>
                                                </div>
                                                <Button variant="ghost" size="sm" icon={ArrowRight} />
                                            </div>
                                        )) : (
                                            <div style={{
                                                gridColumn: 'span 2',
                                                padding: '2rem',
                                                textAlign: 'center',
                                                background: 'rgba(255,255,255,0.5)',
                                                borderRadius: '12px',
                                                border: '1px dashed var(--border)',
                                                color: 'var(--text-secondary)',
                                                fontSize: '0.85rem'
                                            }}>
                                                {replacementSerial.length < 3 ? "Ingresa un serial para ver recomendaciones" : "No se encontraron equipos similares disponibles"}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Listado de Inventario (Desplegable Inline) */}
                    <div style={{ marginBottom: '2rem', marginTop: '1rem' }}>
                        <div
                            onClick={() => setIsInventoryExpanded(!isInventoryExpanded)}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                marginBottom: '1rem',
                                cursor: 'pointer',
                                padding: '1rem',
                                background: 'white',
                                borderRadius: '12px',
                                border: '1px solid var(--border)',
                                boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
                                transition: 'all 0.2s',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                <div style={{ width: '4px', height: '24px', background: 'var(--primary-color)', borderRadius: '4px' }}></div>
                                <h3 style={{ fontSize: '1.2rem', fontWeight: 700, margin: 0 }}>
                                    Inventario: {countryFilter}
                                </h3>
                                <Badge variant="info" style={{ fontSize: '0.85rem', padding: '0.2rem 0.5rem' }}>{filteredAssets.length}</Badge>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                {(searchFilter !== '' || statusFilter !== null || selectedDeviceType !== null || codFilter) && (
                                    <span style={{ fontSize: '0.8rem', color: 'var(--primary-color)', fontWeight: 600 }}>Filtros Aplicados</span>
                                )}
                                {isInventoryExpanded ? <ChevronUp size={20} color="var(--text-secondary)" /> : <ChevronDown size={20} color="var(--text-secondary)" />}
                            </div>
                        </div>

                        {isInventoryExpanded && (
                            <div style={{ animation: 'slideDown 0.3s ease-out' }}>
                                <div className="flex-mobile-column" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', gap: '1rem' }}>
                                    {selectedAssets.length > 0 ? (
                                        <div className="flex-mobile-column" style={{ display: 'flex', alignItems: 'center', gap: '1rem', background: 'rgba(37, 99, 235, 0.1)', padding: '0.5rem 1rem', borderRadius: '8px', border: '1px solid rgba(37, 99, 235, 0.2)' }}>
                                            <span style={{ fontWeight: 600, color: 'var(--primary-color)' }}>{selectedAssets.length} seleccionados</span>
                                            {(currentUser?.role === 'admin' || currentUser?.role === 'Gerencial') && (
                                                <Button variant="danger" size="sm" icon={Trash2} onClick={handleBulkDelete}>
                                                    Eliminar
                                                </Button>
                                            )}

                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', borderLeft: '1px solid rgba(37, 99, 235, 0.2)', paddingLeft: '0.75rem' }}>
                                                <Box size={14} style={{ color: 'var(--primary-color)' }} />
                                                    <input 
                                                        type="text" 
                                                        placeholder="Caja N°"
                                                        value={bulkBoxNumber}
                                                        onChange={(e) => setBulkBoxNumber(e.target.value)}
                                                        style={{ 
                                                            width: '70px', 
                                                            padding: '0.2rem 0.5rem', 
                                                            fontSize: '0.75rem', 
                                                            borderRadius: '4px', 
                                                            border: '1px solid var(--border)',
                                                            outline: 'none'
                                                        }}
                                                    />
                                                    <Button 
                                                        variant="ghost" 
                                                        size="sm" 
                                                        onClick={handleBulkAssignBox}
                                                        style={{ padding: '0.2rem 0.4rem', color: 'var(--primary-color)' }}
                                                        title="Guardar Caja"
                                                    >
                                                        <CheckCircle size={16} />
                                                    </Button>
                                                </div>
                                            <Button variant="outline" size="sm" onClick={handleBulkBajaDeEquipo}>
                                                BAJA DE EQUIPO
                                            </Button>
                                            <Button 
                                                variant="outline" 
                                                size="sm" 
                                                onClick={() => {
                                                    if (window.confirm(`¿Marcar ${selectedAssets.length} equipo(s) como verificados hoy?`)) {
                                                        const now = new Date().toISOString();
                                                        selectedAssets.forEach(id => {
                                                            const assetStr = assets.find(a => a.id === id);
                                                            if (assetStr) {
                                                                updateAsset(id, {
                                                                    ...assetStr,
                                                                    lastAssetCheck: now,
                                                                    dateLastUpdate: now,
                                                                    updatedBy: currentUser.name
                                                                });
                                                            }
                                                        });
                                                        setSelectedAssets([]);
                                                    }
                                                }}
                                                style={{ color: '#16a34a', borderColor: '#16a34a' }}
                                            >
                                                ✓ Verificar
                                            </Button>
                                        </div>
                                    ) : (
                                        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                                            Visualización detallada de los equipos. Usa los filtros superiores para refinar la vista.
                                        </p>
                                    )}
                                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            icon={Download}
                                            onClick={handleQuickExport}
                                            title="Exportar rápidamente lo que ves en esta tabla"
                                        >
                                            Exportar Reporte
                                        </Button>
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            icon={Filter}
                                            onClick={() => setIsExportModalOpen(true)}
                                            title="Exportar usando múltiples filtros combinados"
                                        >
                                            Exportación Avanzada
                                        </Button>
                                    </div>
                                </div>
                                <div className="table-responsive" style={{ maxHeight: '65vh', overflowX: 'auto', overflowY: 'auto', background: 'white', borderRadius: '12px', border: '1px solid var(--border)', boxShadow: '0 4px 12px rgba(0,0,0,0.05)' }}>
                                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                                        <thead style={{ position: 'sticky', top: 0, backgroundColor: 'var(--surface)', zIndex: 10, borderBottom: '2px solid var(--border)' }}>
                                            <tr>
                                                <th style={{ padding: '0.65rem 0.5rem', width: '36px', textAlign: 'center' }}>
                                                    <input 
                                                        type="checkbox" 
                                                        onChange={handleSelectAll} 
                                                        checked={filteredAssets.length > 0 && selectedAssets.length === filteredAssets.length}
                                                        style={{ cursor: 'pointer', width: '15px', height: '15px' }}
                                                    />
                                                </th>
                                                <th onClick={() => handleSort('name')} style={{ padding: '0.65rem 0.75rem', fontWeight: 700, color: 'var(--text-secondary)', fontSize: '0.76rem', cursor: 'pointer', minWidth: '300px' }}>ACTIVO <SortIcon column="name" /></th>
                                                <th onClick={() => handleSort('serial')} style={{ padding: '0.65rem 0.75rem', fontWeight: 700, color: 'var(--text-secondary)', fontSize: '0.76rem', cursor: 'pointer', minWidth: '110px' }}>SERIAL <SortIcon column="serial" /></th>
                                                <th onClick={() => handleSort('country')} style={{ padding: '0.65rem 0.5rem', fontWeight: 700, color: 'var(--text-secondary)', fontSize: '0.76rem', cursor: 'pointer', minWidth: '65px', textAlign: 'center' }}>CLIENTE <SortIcon column="country" /></th>
                                                <th onClick={() => handleSort('assignee')} style={{ padding: '0.65rem 0.75rem', fontWeight: 700, color: 'var(--text-secondary)', fontSize: '0.76rem', cursor: 'pointer', minWidth: '115px' }}>USUARIO <SortIcon column="assignee" /></th>
                                                <th onClick={() => handleSort('sfdcCase')} style={{ padding: '0.65rem 0.75rem', fontWeight: 700, color: 'var(--text-secondary)', fontSize: '0.76rem', cursor: 'pointer', minWidth: '90px' }}>CASO <SortIcon column="sfdcCase" /></th>
                                                <th onClick={() => handleSort('locationId')} style={{ padding: '0.65rem 0.75rem', fontWeight: 700, color: 'var(--text-secondary)', fontSize: '0.76rem', cursor: 'pointer', minWidth: '110px' }}>UBICACIÓN <SortIcon column="locationId" /></th>
                                                <th onClick={() => handleSort('status')} style={{ padding: '0.65rem 0.75rem', fontWeight: 700, color: 'var(--text-secondary)', fontSize: '0.76rem', cursor: 'pointer', minWidth: '95px' }}>ESTADO <SortIcon column="status" /></th>
                                                <th style={{ padding: '0.65rem 0.75rem', fontWeight: 700, color: 'var(--text-secondary)', fontSize: '0.76rem', textAlign: 'right', minWidth: '125px' }}>ACCIONES</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filteredAssets.length > 0 ? filteredAssets.map((asset) => (
                                                <tr key={asset.id} className="table-row" style={{ borderBottom: '1px solid var(--border)', backgroundColor: selectedAssets.includes(asset.id) ? 'rgba(37, 99, 235, 0.05)' : 'transparent' }}>
                                                    <td style={{ padding: '0.6rem 0.5rem', textAlign: 'center' }}>
                                                        <input 
                                                            type="checkbox" 
                                                            checked={selectedAssets.includes(asset.id)}
                                                            onChange={() => handleToggleAsset(asset.id)}
                                                            style={{ cursor: 'pointer', width: '15px', height: '15px' }}
                                                        />
                                                    </td>
                                                    <td style={{ padding: '0.6rem 0.75rem' }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                                                            <div style={{ padding: '0.45rem', backgroundColor: 'var(--background)', borderRadius: '8px', color: 'var(--text-secondary)', border: '1px solid var(--border)', flexShrink: 0 }}>
                                                                {React.createElement(getTypeIcon(asset.type), { size: 16 })}
                                                            </div>
                                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                                <Link href={`/dashboard/inventory/${asset.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                                                                    {(() => {
                                                                        const assetData = parseAssetName(asset.name);
                                                                        const extraSpecs = [];
                                                                        if (asset.hardwareSpec) {
                                                                            asset.hardwareSpec.split(/[\/|,]+/).map(s => s.trim()).filter(Boolean).forEach(s => {
                                                                                if (!assetData.specs.some(es => es.toLowerCase() === s.toLowerCase())) {
                                                                                    extraSpecs.push(s);
                                                                                }
                                                                            });
                                                                        }
                                                                        const allSpecs = [...assetData.specs, ...extraSpecs];
                                                                        return (
                                                                            <>
                                                                                <div style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-main)', lineHeight: 1.25 }} className="hover-link">
                                                                                    {assetData.title}
                                                                                    {asset.modelNumber && !assetData.title.toLowerCase().includes(asset.modelNumber.toLowerCase()) && (
                                                                                        <span style={{ fontWeight: 500, fontSize: '0.76rem', color: 'var(--text-secondary)', marginLeft: '6px' }}>
                                                                                            ({asset.modelNumber})
                                                                                        </span>
                                                                                    )}
                                                                                </div>
                                                                                {allSpecs.length > 0 && (
                                                                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px', marginTop: '3px', marginBottom: '2px' }}>
                                                                                        {allSpecs.map((spec, idx) => (
                                                                                            <span key={idx} style={{
                                                                                                fontSize: '0.6rem',
                                                                                                fontWeight: 700,
                                                                                                backgroundColor: 'var(--background)',
                                                                                                border: '1px solid var(--border)',
                                                                                                color: 'var(--text-secondary)',
                                                                                                padding: '1px 5px',
                                                                                                borderRadius: '4px',
                                                                                                whiteSpace: 'nowrap',
                                                                                                textTransform: 'uppercase'
                                                                                            }}>
                                                                                                {spec}
                                                                                            </span>
                                                                                        ))}
                                                                                    </div>
                                                                                )}
                                                                            </>
                                                                        );
                                                                    })()}
                                                                </Link>
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '3px', flexWrap: 'wrap' }}>
                                                                    <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>{asset.type}</span>
                                                                    {asset.oem && (
                                                                        <span style={{ fontSize: '0.66rem', color: 'var(--text-secondary)', fontWeight: 600 }}>• {asset.oem}</span>
                                                                    )}
                                                                    {(asset.hasCharger || /\[CON CARGADOR\]/i.test(asset.notes || '')) && (asset.status === 'Recuperado' || asset.status === 'Bloqueado') && (
                                                                        <span
                                                                            style={{
                                                                                background: 'rgba(37, 99, 235, 0.1)',
                                                                                color: '#2563eb',
                                                                                border: '1px solid #93c5fd',
                                                                                borderRadius: '4px',
                                                                                padding: '1px 5px',
                                                                                fontSize: '0.62rem',
                                                                                fontWeight: 700,
                                                                                display: 'inline-flex',
                                                                                alignItems: 'center',
                                                                                gap: '3px'
                                                                            }}
                                                                            title="El equipo incluye su cargador"
                                                                        >
                                                                            🔌 Con cargador
                                                                        </span>
                                                                    )}
                                                                    {(asset.isFactoryReset || /\[BORRADO DE FABRICA\]/i.test(asset.notes || '')) && asset.status === 'Recuperado' && (
                                                                        <span
                                                                            style={{
                                                                                background: 'rgba(22, 163, 74, 0.1)',
                                                                                color: '#15803d',
                                                                                border: '1px solid #86efac',
                                                                                borderRadius: '4px',
                                                                                padding: '1px 5px',
                                                                                fontSize: '0.62rem',
                                                                                fontWeight: 700,
                                                                                display: 'inline-flex',
                                                                                alignItems: 'center',
                                                                                gap: '3px'
                                                                            }}
                                                                            title="El equipo fue borrado de fábrica"
                                                                        >
                                                                            🧹 Borrado de Fábrica
                                                                        </span>
                                                                    )}
                                                                    {(() => {
                                                                        const photos = parseAssetPhotoUrls(asset.photoUrl, asset.photoUrls);
                                                                        if (photos.length === 0) return null;
                                                                        return (
                                                                            <button
                                                                                type="button"
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    e.preventDefault();
                                                                                    setPreviewImageList(photos);
                                                                                    setPreviewImageUrl(photos[0]);
                                                                                    setIsImagePreviewOpen(true);
                                                                                }}
                                                                                style={{
                                                                                    border: 'none',
                                                                                    background: 'rgba(16, 185, 129, 0.1)',
                                                                                    color: '#10b981',
                                                                                    borderRadius: '4px',
                                                                                    padding: '1px 5px',
                                                                                    fontSize: '0.62rem',
                                                                                    fontWeight: 'bold',
                                                                                    cursor: 'pointer',
                                                                                    display: 'flex',
                                                                                    alignItems: 'center',
                                                                                    gap: '3px'
                                                                                }}
                                                                                title="Ver fotografías del estado"
                                                                            >
                                                                                📷 {photos.length > 1 ? `Ver Fotos (${photos.length})` : 'Ver Foto'}
                                                                            </button>
                                                                        );
                                                                    })()}
                                                                    {(() => {
                                                                        const inv = assetInvoices[asset.id] || (asset.serial ? assetInvoices[asset.serial] : null) || {};
                                                                        const invUrl = asset.invoiceUrl || inv.invoiceUrl || inv.url;
                                                                        if (!invUrl) return null;
                                                                        return (
                                                                            <a
                                                                                href={invUrl}
                                                                                target="_blank"
                                                                                rel="noreferrer"
                                                                                onClick={(e) => e.stopPropagation()}
                                                                                style={{
                                                                                    background: 'rgba(2, 132, 199, 0.1)',
                                                                                    color: '#0284c7',
                                                                                    border: '1px solid #7dd3fc',
                                                                                    borderRadius: '4px',
                                                                                    padding: '1px 5px',
                                                                                    fontSize: '0.62rem',
                                                                                    fontWeight: 'bold',
                                                                                    cursor: 'pointer',
                                                                                    display: 'inline-flex',
                                                                                    alignItems: 'center',
                                                                                    gap: '3px',
                                                                                    textDecoration: 'none'
                                                                                }}
                                                                                title="Ver Factura de Compra"
                                                                            >
                                                                                <FileText size={10} /> Factura
                                                                            </a>
                                                                        );
                                                                    })()}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td style={{ padding: '0.6rem 0.75rem', fontFamily: 'monospace', fontSize: '0.8rem', fontWeight: 600 }}>{asset.serial}</td>
                                                    <td style={{ padding: '0.6rem 0.5rem', textAlign: 'center' }}>
                                                        {asset.country && (
                                                            <span style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                width: '25px',
                                                                height: '25px',
                                                                borderRadius: '6px',
                                                                backgroundColor: 'var(--background)',
                                                                border: '1px solid var(--border)',
                                                                fontSize: '0.7rem',
                                                                fontWeight: 700,
                                                                color: 'var(--text-primary)'
                                                            }} title={asset.country}>
                                                                {getCountryInitial(asset.country)}
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td style={{ padding: '0.6rem 0.75rem' }}>
                                                        {asset.assignee === 'Almacén' ? (
                                                            <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', background: 'var(--background)', padding: '0.2rem 0.45rem', borderRadius: '4px', whiteSpace: 'nowrap' }}>En Almacén</span>
                                                        ) : (
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                                <div style={{ width: '22px', height: '22px', borderRadius: '50%', background: 'var(--primary-color)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', fontWeight: 700, flexShrink: 0 }}>
                                                                    {asset.assignee.charAt(0)}
                                                                </div>
                                                                <span style={{ fontWeight: 500, fontSize: '0.8rem' }}>{asset.assignee}</span>
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td style={{ padding: '0.6rem 0.75rem', fontSize: '0.8rem' }}>
                                                        {asset.sfdcCase ? (
                                                            <Link href={`/dashboard/tickets/${asset.sfdcCase}`} className="hover-link" style={{ fontWeight: 600, color: 'var(--primary-color)', fontSize: '0.8rem' }}>
                                                                {asset.sfdcCase}
                                                            </Link>
                                                        ) : (
                                                            <span style={{ opacity: 0.3 }}>-</span>
                                                        )}
                                                    </td>
                                                    <td style={{ padding: '0.6rem 0.75rem' }}>
                                                        {asset.locationId ? (
                                                            <Badge variant="info" style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', width: 'fit-content', backgroundColor: 'rgba(37, 99, 235, 0.05)', color: 'var(--primary-color)', border: '1px solid var(--primary-color)', fontSize: '0.72rem', padding: '2px 6px', whiteSpace: 'nowrap' }}>
                                                                <MapPin size={11} /> {asset.locationId}
                                                            </Badge>
                                                        ) : <span style={{ opacity: 0.3 }}>-</span>}
                                                    </td>
                                                    <td style={{ padding: '0.6rem 0.75rem', whiteSpace: 'nowrap' }}>
                                                        <Badge variant={getStatusVariant(asset.status)} style={{ fontSize: '0.72rem' }}>{asset.status}</Badge>
                                                    </td>
                                                    <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                        {asset.lastAssetCheck && (
                                                            <div style={{ 
                                                                fontSize: '0.64rem', 
                                                                color: '#16a34a', 
                                                                fontWeight: 600,
                                                                marginBottom: '2px',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'flex-end',
                                                                gap: '3px'
                                                            }}
                                                            title={`Verificado: ${new Date(asset.lastAssetCheck).toLocaleString('es-AR')}`}
                                                            >
                                                                ✓ {new Date(asset.lastAssetCheck).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' })}
                                                            </div>
                                                        )}
                                                        <div style={{ display: 'flex', gap: '0.25rem', justifyContent: 'flex-end', alignItems: 'center' }}>
                                                            <Button 
                                                                variant="secondary" 
                                                                size="sm" 
                                                                icon={Printer} 
                                                                onClick={() => handlePrintLabel(asset)} 
                                                                title="Imprimir Etiqueta"
                                                                style={{ color: 'var(--primary-color)', borderColor: 'var(--primary-color)', background: 'rgba(37, 99, 235, 0.05)', padding: '0.25rem 0.45rem' }}
                                                            />
                                                            {(asset.status === 'Nuevo' || asset.status === 'Disponible' || asset.status === 'Recuperado') && (
                                                                <Button variant="ghost" size="sm" icon={UserPlus} onClick={() => handleAssignClick(asset)} title="Asignar" style={{ padding: '0.25rem 0.45rem' }} />
                                                            )}
                                                            <Button variant="ghost" size="sm" icon={Eye} onClick={() => router.push(`/dashboard/inventory/${asset.id}`)} style={{ padding: '0.25rem 0.45rem' }} />
                                                            <Button variant="ghost" size="sm" icon={Edit3} onClick={() => handleEdit(asset)} style={{ padding: '0.25rem 0.45rem' }} />
                                                        </div>
                                                    </td>
                                                </tr>
                                            )) : (
                                                <tr>
                                                    <td colSpan="9" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                                                        No se encontraron activos que coincidan con la búsqueda.
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </div>
                </Card>
            )}



            {/* ACCESORIOS TAB */}
            {activeTab === 'accessories' && (
                /* ACCESORIOS TAB */
                <Card
                    title="Inventario de Consumibles"
                    action={
                        (currentUser?.role === 'admin' || currentUser?.role === 'Gerencial' || currentUser?.role === 'Administrativo') && (
                            <div style={{ display: 'flex', gap: '0.75rem' }}>
                                <Button 
                                    size="sm" 
                                    icon={Camera} 
                                    variant="ghost"
                                    title="Escanear rápidamente un accesorio"
                                    onClick={() => setIsBarcodeScanModalOpen(true)}
                                >
                                    Escanear
                                </Button>
                                <Button 
                                    size="sm" 
                                    icon={Plus} 
                                    title="Añadir nuevo artículo"
                                    onClick={() => setIsAddAccessoryModalOpen(true)}
                                >
                                    Añadir Artículo
                                </Button>
                            </div>
                        )
                    }
                >

                    <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
                        Accesorios genéricos controlados por cantidad unitaria.
                    </p>
                    <div className="table-responsive">
                        {consumables.length === 0 && (
                            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                                <Package size={48} style={{ opacity: 0.2, marginBottom: '1rem' }} />
                                <p>No hay consumibles registrados todavía.</p>
                            </div>
                        )}
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                                    <th style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.85rem' }}>ARTÍCULO</th>
                                    <th style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.85rem' }}>CATEGORÍA</th>
                                    <th style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.85rem' }}>STOCK</th>
                                    <th style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.85rem' }}>ESTADO</th>
                                    <th style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.85rem', textAlign: 'right' }}>ACCIONES</th>
                                </tr>
                            </thead>
                            <tbody>
                                {applyCountryFilter(consumables).map((item) => (
                                    <tr key={item.id} style={{ borderBottom: '1px solid var(--border)' }}>
                                        <td style={{ padding: '1rem' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                                <div style={{ padding: '0.5rem', backgroundColor: 'var(--background)', borderRadius: '10px', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}>
                                                    <Package size={18} />
                                                </div>
                                                <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                    <span style={{ fontWeight: 600 }}>{item.name}</span>
                                                    {item.barcode && (
                                                        <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontFamily: 'monospace', marginTop: '0.2rem' }}>
                                                            Código: {item.barcode}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td style={{ padding: '1rem', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                                            {item.category || 'Otro'}
                                        </td>
                                        <td style={{ padding: '1rem' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                <span style={{
                                                    fontSize: '1.2rem',
                                                    fontWeight: 800,
                                                    color: item.stock < 5 ? '#ef4444' : 'inherit'
                                                }}>
                                                    {item.stock}
                                                </span>
                                                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Unidades</span>
                                            </div>
                                        </td>
                                        <td style={{ padding: '1rem' }}>
                                            <Badge variant={item.stock > 10 ? 'success' : item.stock > 0 ? 'warning' : 'danger'}>
                                                {item.stock > 10 ? 'Suficiente' : item.stock > 0 ? 'Stock Bajo' : 'Agotado'}
                                            </Badge>
                                        </td>
                                        <td style={{ padding: '1rem', textAlign: 'right' }}>
                                            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', alignItems: 'center' }}>
                                                <Button 
                                                    variant="secondary" 
                                                    size="sm" 
                                                    icon={Printer} 
                                                    onClick={() => handlePrintConsumableLabel(item)} 
                                                    title="Imprimir Etiqueta"
                                                    style={{ color: 'var(--primary-color)', borderColor: 'var(--primary-color)', background: 'rgba(37, 99, 235, 0.05)' }}
                                                />
                                                <Button variant="ghost" size="sm" icon={Edit3} onClick={() => {
                                                    setSelectedConsumable(item);
                                                    setStockChange(item.stock);
                                                    setIsConsumableModalOpen(true);
                                                }} />
                                                {(currentUser?.role === 'admin' || currentUser?.role === 'Gerencial') && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        icon={Trash2}
                                                        onClick={() => handleDeleteConsumable(item.id)}
                                                        style={{ color: '#ef4444' }}
                                                        title="Eliminar de la lista"
                                                    />
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}

            {/* --- TABLA YUBIKEYS (SECURITY KEYS) --- */}
            {activeTab === 'yubikeys' && (
                <>
                    {/* Tarjeta de Resumen */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                        {Object.entries(applyCountryFilter(yubikeys).reduce((acc, curr) => {
                            const key = `${curr.model || curr.type} - ${curr.status}`;
                            if (!acc[key]) acc[key] = { model: curr.model, status: curr.status, count: 0 };
                            acc[key].count += 1;
                            return acc;
                        }, {})).map(([key, data]) => (
                            <div key={key} style={{
                                backgroundColor: 'var(--card-bg)', padding: '1.25rem', borderRadius: '12px',
                                border: '1px solid var(--border)', boxShadow: '0 2px 4px rgba(0,0,0,0.05)'
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                    <span style={{ fontWeight: 600, fontSize: '1rem' }}>{data.model || data.type}</span>
                                    <Badge variant={getStatusVariant(data.status)}>{data.status}</Badge>
                                </div>
                                <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>
                                    {data.count} <span style={{ fontSize: '0.85rem', fontWeight: 400, color: 'var(--text-secondary)' }}>Unidades</span>
                                </div>
                            </div>
                        ))}
                        {applyCountryFilter(yubikeys).length === 0 && (
                            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)', gridColumn: '1 / -1' }}>
                                No hay datos de resumen disponibles.
                            </div>
                        )}
                    </div>

                    <Card
                        title={
                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', cursor: 'pointer' }} onClick={() => setIsYubikeyInventoryExpanded(!isYubikeyInventoryExpanded)}>
                                <span>Inventario Detallado</span>
                                {isYubikeyInventoryExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                            </div>
                        }
                        action={
                            (currentUser?.role === 'admin' || currentUser?.role === 'Gerencial' || currentUser?.role === 'Administrativo') && (
                                <Button size="sm" icon={Plus} onClick={() => setIsAddYubikeyModalOpen(true)}>
                                    Añadir Security Key
                                </Button>
                            )
                        }
                    >
                        {/* Search Bar for Yubikeys */}
                        <div style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <div className="search-container" style={{ flex: 1 }}>
                                <Search className="search-icon" size={20} />
                                <input
                                    type="text"
                                    placeholder="Buscar por Modelo, Serial o Región..."
                                    className="search-input"
                                    value={yubikeySearchFilter}
                                    onChange={(e) => setYubikeySearchFilter(e.target.value)}
                                />
                            </div>
                        </div>

                        {isYubikeyInventoryExpanded && (
                            <div className="table-responsive" style={{ transition: 'all 0.3s ease' }}>
                                {applyCountryFilter(yubikeys).length === 0 && <p style={{ padding: '1rem', color: 'var(--text-secondary)' }}>No hay Security Keys registradas para este cliente.</p>}
                                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                                    <thead>
                                        <tr style={{ borderBottom: '1px solid var(--border)' }}>
                                            <th style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.85rem' }}>MODELO</th>
                                            <th style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.85rem' }}>SERIAL</th>
                                            <th style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.85rem' }}>ESTADO</th>
                                            <th style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.85rem' }}>CLIENTE</th>
                                            <th style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.85rem', textAlign: 'right' }}>ACCIONES</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {applyCountryFilter(yubikeys)
                                            .filter(item => {
                                                const searchLower = yubikeySearchFilter.toLowerCase();
                                                return (
                                                    (item.model && item.model.toLowerCase().includes(searchLower)) ||
                                                    (item.name && item.name.toLowerCase().includes(searchLower)) ||
                                                    (item.serial && item.serial.toLowerCase().includes(searchLower)) ||
                                                    (item.country && item.country.toLowerCase().includes(searchLower))
                                                );
                                            })
                                            .sort((a, b) => {
                                                const typeA = (a.model || a.name || '').toLowerCase();
                                                const typeB = (b.model || b.name || '').toLowerCase();
                                                if (typeA < typeB) return -1;
                                                if (typeA > typeB) return 1;

                                                const serialA = (a.serial || '').toLowerCase();
                                                const serialB = (b.serial || '').toLowerCase();
                                                if (serialA < serialB) return -1;
                                                if (serialA > serialB) return 1;

                                                const statusA = (a.status || '').toLowerCase();
                                                const statusB = (b.status || '').toLowerCase();
                                                if (statusA < statusB) return -1;
                                                if (statusA > statusB) return 1;

                                                return 0;
                                            })
                                            .map((item) => (
                                                <tr key={item.id} style={{ borderBottom: '1px solid var(--border)' }}>
                                                    <td style={{ padding: '1rem' }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                                            <div style={{ padding: '0.5rem', backgroundColor: 'var(--background)', borderRadius: '10px', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}>
                                                                <Key size={18} />
                                                            </div>
                                                            <div>
                                                                <span style={{ fontWeight: 600, display: 'block' }}>{item.name}</span>
                                                                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{item.model}</span>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td style={{ padding: '1rem', fontWeight: 600, fontSize: '0.9rem', fontFamily: 'monospace' }}>
                                                        {item.serial || '-'}
                                                    </td>
                                                    <td style={{ padding: '1rem' }}>
                                                        <Badge variant={getStatusVariant(item.status)}>{item.status}</Badge>
                                                    </td>
                                                    <td style={{ padding: '1rem' }}>
                                                        {item.country && (
                                                            <span style={{
                                                                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                                                                width: '24px', height: '24px', borderRadius: '4px',
                                                                backgroundColor: 'var(--background)', border: '1px solid var(--border)',
                                                                fontSize: '0.7rem', fontWeight: 700
                                                            }} title={item.country}>
                                                                {getCountryInitial(item.country)}
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td style={{ padding: '1rem', textAlign: 'right' }}>
                                                        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                                                            <Button variant="ghost" size="sm" icon={Edit3} onClick={() => {
                                                                setSelectedYubikey(item);
                                                                setIsYubikeyModalOpen(true);
                                                            }} />
                                                            {(currentUser?.role === 'admin' || currentUser?.role === 'Gerencial') && (
                                                                <Button
                                                                    variant="ghost"
                                                                    size="sm"
                                                                    icon={Trash2}
                                                                    onClick={() => handleDeleteYubikeyItem(item.id)}
                                                                    style={{ color: '#ef4444' }}
                                                                    title="Eliminar item"
                                                                />
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Card>
                </>
            )}

            {/* Modal para Activos de Hardware */}
            <Modal isOpen={isModalOpen} onClose={closeModal} title={editingAsset ? "Editar Activo" : "Registrar Nuevo Activo"}>
                <form onSubmit={handleCreateOrUpdate}>
                    <div className="form-group">
                        <label className="form-label">Nombre del Modelo / Descripción</label>
                        <input
                            required
                            className="form-input"
                            placeholder="Ej: MacBook Pro 16 M3"
                            value={newAsset.name}
                            onChange={e => handleFieldChange('name', e.target.value)}
                            onPaste={e => handlePaste('name', e)}
                            list="asset-names-list"
                        />
                        <datalist id="asset-names-list">
                            {uniqueAssetNames.map(name => (
                                <option key={name} value={name} />
                            ))}
                        </datalist>
                    </div>

                    <div className="grid-responsive-2">
                        <div className="form-group">
                            <label className="form-label">Tipo de Activo</label>
                            <select
                                className="form-select"
                                value={newAsset.type}
                                onChange={e => setNewAsset({ ...newAsset, type: e.target.value })}
                            >
                                <option value="Laptop">Laptop</option>
                                <option value="Smartphone">Smartphone</option>
                                <option value="Tablet">Tablet</option>
                                <option value="Monitor">Monitor</option>
                                <option value="Impresora">Impresora</option>
                                <option value="Tableta de dibujo">Tableta de dibujo</option>
                                <option value="Disco Externo">Disco Externo</option>
                                <option value="Proyector">Proyector</option>
                                <option value="UPS">UPS</option>
                                <option value="Switch / Router">Switch / Router</option>
                                    <option value="Modem 4G">Modem 4G</option>
                                <option value="Otros">Otros</option>
                                <option value="Security keys">Security Keys</option>
                            </select>
                        </div>
                        <div className="form-group">
                            <label className="form-label">Número de Serie (S/N)</label>
                            <input
                                required
                                className="form-input"
                                placeholder="SN-123456"
                                value={newAsset.serial}
                                onChange={e => handleFieldChange('serial', e.target.value)}
                                onPaste={e => handlePaste('serial', e)}
                            />
                        </div>
                    </div>

                    <div className="grid-responsive-2">
                        <div className="form-group">
                            <label className="form-label">Estado</label>
                            <select
                                className="form-select"
                                value={newAsset.status}
                                onChange={e => setNewAsset({ ...newAsset, status: e.target.value })}
                            >
                                <option value="Nuevo">Nuevo</option>
                                <option value="Asignado">Asignado</option>
                                <option value="Recuperado">Recuperado</option>
                                <option value="Bloqueado">Bloqueado</option>
                                <option value="Por Recuperar">Por Recuperar</option>
                                <option value="Verificacion HW">Verificacion HW</option>
                                <option value="En Reparación">En Reparación</option>
                                <option value="Dañado">Dañado</option>
                                <option value="EOL">EOL</option>
                                <option value="No Devuelto">No Devuelto ⚠️</option>
                            </select>
                            {(newAsset.status === 'Recuperado' || newAsset.status === 'Bloqueado') && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.5rem' }}>
                                    <label
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '0.5rem',
                                            padding: '0.5rem 0.75rem',
                                            borderRadius: '8px',
                                            backgroundColor: newAsset.hasCharger ? 'rgba(37, 99, 235, 0.08)' : 'var(--background)',
                                            border: `1px solid ${newAsset.hasCharger ? '#3b82f6' : 'var(--border)'}`,
                                            cursor: 'pointer',
                                            fontSize: '0.85rem',
                                            fontWeight: 600,
                                            color: newAsset.hasCharger ? '#1d4ed8' : 'var(--text-main)',
                                            transition: 'all 0.15s ease'
                                        }}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={Boolean(newAsset.hasCharger)}
                                            onChange={e => setNewAsset(prev => ({ ...prev, hasCharger: e.target.checked }))}
                                            style={{ width: '16px', height: '16px', cursor: 'pointer', accentColor: '#2563eb' }}
                                        />
                                        <span>🔌 Incluye cargador</span>
                                    </label>
                                    {newAsset.status === 'Recuperado' && (
                                        <label
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '0.5rem',
                                                padding: '0.5rem 0.75rem',
                                                borderRadius: '8px',
                                                backgroundColor: newAsset.isFactoryReset ? 'rgba(22, 163, 74, 0.08)' : 'var(--background)',
                                                border: `1px solid ${newAsset.isFactoryReset ? '#22c55e' : 'var(--border)'}`,
                                                cursor: 'pointer',
                                                fontSize: '0.85rem',
                                                fontWeight: 600,
                                                color: newAsset.isFactoryReset ? '#15803d' : 'var(--text-main)',
                                                transition: 'all 0.15s ease'
                                            }}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={Boolean(newAsset.isFactoryReset)}
                                                onChange={e => setNewAsset(prev => ({ ...prev, isFactoryReset: e.target.checked }))}
                                                style={{ width: '16px', height: '16px', cursor: 'pointer', accentColor: '#16a34a' }}
                                            />
                                            <span>🧹 Equipo Borrado de Fábrica</span>
                                        </label>
                                    )}
                                </div>
                            )}
                        </div>
                        <div className="form-group">
                            <label className="form-label">Asignado a</label>
                            <select
                                className="form-select"
                                value={['Almacén', 'Baja de Equipo', 'En Reparación'].includes(newAsset.assignee) ? newAsset.assignee : (newAsset.assignee === '' ? 'Almacén' : 'Asignado')}
                                onChange={e => {
                                    const val = e.target.value;
                                    if (val === 'Asignado') {
                                        // Limpiar para que el usuario ingrese el nombre
                                        setNewAsset({ ...newAsset, assignee: '' });
                                    } else {
                                        setNewAsset({ ...newAsset, assignee: val });
                                    }
                                }}
                            >
                                <option value="Almacén">Almacén</option>
                                <option value="Asignado">Asignado</option>
                                <option value="Baja de Equipo">Baja de Equipo</option>
                                <option value="En Reparación">En Reparación</option>
                            </select>
                            {/* Campo de nombre cuando está Asignado */}
                            {!['Almacén', 'Baja de Equipo', 'En Reparación'].includes(newAsset.assignee) && (
                                <input
                                    type="text"
                                    className="form-input"
                                    placeholder="Nombre del asignado..."
                                    value={newAsset.assignee}
                                    onChange={e => handleFieldChange('assignee', e.target.value)}
                                    style={{ marginTop: '0.5rem' }}
                                />
                            )}
                        </div>
                        <div className="form-group">
                            <label className="form-label">Cliente</label>
                            <select
                                className="form-select"
                                value={newAsset.country || 'Argentina'}
                                onChange={e => setNewAsset({ ...newAsset, country: e.target.value })}
                            >
                                {(entities && entities.length > 0 ? entities : [{ id: '1', name: 'SFDC-Argentina' }, { id: '2', name: 'Argentina' }]).map(e => <option key={e.id || e.name} value={e.name}>{e.name}</option>)}
                            </select>
                        </div>
                    </div>

                    <div className="grid-responsive-2">
                        <div className="form-group">
                            <label className="form-label">Fecha de Ingreso</label>
                            <input
                                type="date"
                                className="form-input"
                                value={newAsset.date}
                                onChange={e => setNewAsset({ ...newAsset, date: e.target.value })}
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Proveedor</label>
                            <select
                                className="form-select"
                                value={newAsset.vendor}
                                onChange={e => setNewAsset({ ...newAsset, vendor: e.target.value })}
                            >
                                <option value="MacStation">MacStation</option>
                                <option value="Tacco">Tacco</option>
                                <option value="Other">Other</option>
                            </select>
                        </div>
                    </div>

                    <div className="grid-responsive-4">
                        <div className="form-group">
                            <label className="form-label">Orden de Compra (PO)</label>
                            <input
                                className="form-input"
                                placeholder="PO-XXXX"
                                value={newAsset.purchaseOrder}
                                onChange={e => handleFieldChange('purchaseOrder', e.target.value)}
                                onPaste={e => handlePaste('purchaseOrder', e)}
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label">OEM</label>
                            <input
                                className="form-input"
                                placeholder="Fabricante..."
                                value={newAsset.oem || ''}
                                onChange={e => handleFieldChange('oem', e.target.value)}
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label">CASO</label>
                            <input
                                className="form-input"
                                placeholder="Case #..."
                                value={newAsset.sfdcCase || ''}
                                onChange={e => handleFieldChange('sfdcCase', e.target.value)}
                                onPaste={e => handlePaste('sfdcCase', e)}
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label">IMEI (Solo Smartphones)</label>
                            <input
                                className="form-input"
                                placeholder="358900..."
                                value={newAsset.imei || ''}
                                onChange={e => handleFieldChange('imei', e.target.value)}
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label">IMEI 2 (Opcional)</label>
                            <input
                                className="form-input"
                                placeholder="358900..."
                                value={newAsset.imei2 || ''}
                                onChange={e => handleFieldChange('imei2', e.target.value)}
                            />
                        </div>
                    </div>
                    <div className="grid-responsive-2">
                        <div className="form-group">
                            <label className="form-label">Modelo Técnico</label>
                            <input
                                className="form-input"
                                placeholder="Ej: A2485"
                                value={newAsset.modelNumber}
                                onChange={e => handleFieldChange('modelNumber', e.target.value)}
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Part Number</label>
                            <input
                                className="form-input"
                                placeholder="Ej: Z15S005DW"
                                value={newAsset.partNumber}
                                onChange={e => handleFieldChange('partNumber', e.target.value)}
                                onPaste={e => handlePaste('partNumber', e)}
                            />
                        </div>
                    </div>

                    <div className="form-group">
                        <label className="form-label">Hardware Spec</label>
                        <input
                            className="form-input"
                            placeholder="M2 / 8CPU / 8GPU / 24GB / 512GB"
                            value={newAsset.hardwareSpec}
                            onChange={e => handleFieldChange('hardwareSpec', e.target.value)}
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label">Fecha EOL (Fin de Vida Útil)</label>
                        <input
                            type="date"
                            className="form-input"
                            value={newAsset.eolDate}
                            onChange={e => setNewAsset({ ...newAsset, eolDate: e.target.value })}
                        />
                    </div>

                    <div className="grid-responsive-2">
                        <div className="form-group">
                            <label className="form-label">Número de Caja</label>
                            <div style={{ position: 'relative' }}>
                                <Box size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
                                <input
                                    className="form-input"
                                    style={{ paddingLeft: '2.5rem' }}
                                    placeholder="Ej: 102"
                                    value={newAsset.boxNumber || ''}
                                    onChange={e => handleFieldChange('boxNumber', e.target.value)}
                                />
                            </div>
                        </div>

                        <div className="form-group">
                            <label className="form-label">Ubicación</label>
                            <div style={{ position: 'relative' }}>
                                <MapPin size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
                                <input
                                    className="form-input"
                                    style={{ paddingLeft: '2.5rem' }}
                                    placeholder="Ej: MBA-H-ING-15 o empleado"
                                    value={newAsset.locationId || ''}
                                    onChange={e => handleFieldChange('locationId', e.target.value)}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="form-group">
                        <label className="form-label">Notas Adicionales (Historial por Fecha)</label>
                        {(() => {
                            const noteEntries = parseAssetNoteEntries(newAsset.notes);
                            const handleAddNoteEntry = () => {
                                const trimmed = newNoteText.trim();
                                if (!trimmed) return;
                                const updated = [...noteEntries, { date: formatTodayShort(), text: trimmed }];
                                setNewAsset(prev => ({ ...prev, notes: serializeAssetNoteEntries(updated) }));
                                setNewNoteText('');
                            };
                            const handleRemoveNoteEntry = (idxToRemove) => {
                                const updated = noteEntries.filter((_, i) => i !== idxToRemove);
                                setNewAsset(prev => ({ ...prev, notes: serializeAssetNoteEntries(updated) }));
                            };

                            return (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                                    {noteEntries.length > 0 ? (
                                        <div style={{
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: '0.4rem',
                                            maxHeight: '180px',
                                            overflowY: 'auto',
                                            padding: '0.6rem',
                                            borderRadius: '8px',
                                            backgroundColor: 'var(--background)',
                                            border: '1px solid var(--border)'
                                        }}>
                                            {noteEntries.map((entry, idx) => (
                                                <div
                                                    key={idx}
                                                    style={{
                                                        display: 'flex',
                                                        alignItems: 'flex-start',
                                                        justifyContent: 'space-between',
                                                        gap: '0.6rem',
                                                        padding: '0.4rem 0.55rem',
                                                        borderRadius: '6px',
                                                        backgroundColor: 'var(--surface)',
                                                        border: '1px solid var(--border)',
                                                        fontSize: '0.83rem'
                                                    }}
                                                >
                                                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', flex: 1, minWidth: 0 }}>
                                                        <span style={{
                                                            fontWeight: 700,
                                                            fontSize: '0.75rem',
                                                            color: '#1e40af',
                                                            backgroundColor: '#dbeafe',
                                                            padding: '1px 6px',
                                                            borderRadius: '4px',
                                                            whiteSpace: 'nowrap',
                                                            flexShrink: 0
                                                        }}>
                                                            {entry.date}
                                                        </span>
                                                        <span style={{ color: 'var(--text-main)', wordBreak: 'break-word', lineHeight: 1.35 }}>
                                                            {entry.text}
                                                        </span>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveNoteEntry(idx)}
                                                        style={{
                                                            background: 'none',
                                                            border: 'none',
                                                            color: '#94a3b8',
                                                            cursor: 'pointer',
                                                            fontSize: '0.8rem',
                                                            padding: '0 4px',
                                                            lineHeight: 1
                                                        }}
                                                        title="Eliminar comentario"
                                                    >
                                                        ✕
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div style={{
                                            padding: '0.65rem',
                                            borderRadius: '8px',
                                            backgroundColor: 'var(--background)',
                                            border: '1px dashed var(--border)',
                                            color: 'var(--text-secondary)',
                                            fontSize: '0.8rem',
                                            textAlign: 'center'
                                        }}>
                                            No hay comentarios registrados aún.
                                        </div>
                                    )}

                                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                        <input
                                            type="text"
                                            className="form-input"
                                            placeholder={`Escribir comentario (se guardará con fecha ${formatTodayShort()})...`}
                                            value={newNoteText}
                                            onChange={e => setNewNoteText(e.target.value)}
                                            onKeyDown={e => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    handleAddNoteEntry();
                                                }
                                            }}
                                            style={{ flex: 1 }}
                                        />
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={handleAddNoteEntry}
                                            disabled={!newNoteText.trim()}
                                            style={{ whiteSpace: 'nowrap' }}
                                        >
                                            + Agregar Nota
                                        </Button>
                                    </div>
                                </div>
                            );
                        })()}
                    </div>

                    {/* Registro Fotográfico del Dispositivo (Múltiples Fotos) */}
                    <div className="form-group" style={{ marginTop: '1rem' }}>
                        <label className="form-label">Fotografías del Estado del Dispositivo (Opcional - Permite varias fotos)</label>
                        <input
                            type="file"
                            accept="image/*"
                            multiple
                            ref={cameraInputRef}
                            onChange={handlePhotoCapture}
                            style={{ display: 'none' }}
                        />
                        {(() => {
                            const currentPhotos = parseAssetPhotoUrls(newAsset.photoUrl, newAsset.photoUrls);
                            return (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                                    {currentPhotos.length > 0 && (
                                        <div style={{
                                            display: 'grid',
                                            gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
                                            gap: '0.6rem'
                                        }}>
                                            {currentPhotos.map((url, idx) => (
                                                <div
                                                    key={`${url}-${idx}`}
                                                    style={{
                                                        position: 'relative',
                                                        width: '100%',
                                                        height: '115px',
                                                        borderRadius: 'var(--radius-md)',
                                                        border: '1px solid var(--border)',
                                                        overflow: 'hidden',
                                                        backgroundColor: 'var(--background)'
                                                    }}
                                                >
                                                    <img
                                                        src={url}
                                                        alt={`Foto ${idx + 1} del equipo`}
                                                        onClick={() => {
                                                            setPreviewImageList(currentPhotos);
                                                            setPreviewImageUrl(url);
                                                            setIsImagePreviewOpen(true);
                                                        }}
                                                        style={{ width: '100%', height: '100%', objectFit: 'cover', cursor: 'pointer' }}
                                                        title="Clic para ampliar foto"
                                                    />
                                                    <span style={{
                                                        position: 'absolute',
                                                        bottom: '6px',
                                                        left: '6px',
                                                        backgroundColor: 'rgba(0,0,0,0.65)',
                                                        color: 'white',
                                                        fontSize: '0.65rem',
                                                        fontWeight: 700,
                                                        padding: '1px 6px',
                                                        borderRadius: '4px'
                                                    }}>
                                                        Foto {idx + 1}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const nextPhotos = currentPhotos.filter((_, i) => i !== idx);
                                                            setNewAsset(prev => ({
                                                                ...prev,
                                                                photoUrls: nextPhotos,
                                                                photoUrl: nextPhotos[0] || null
                                                            }));
                                                        }}
                                                        style={{
                                                            position: 'absolute',
                                                            top: '6px',
                                                            right: '6px',
                                                            backgroundColor: '#ef4444',
                                                            color: 'white',
                                                            border: 'none',
                                                            borderRadius: '50%',
                                                            width: '24px',
                                                            height: '24px',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            cursor: 'pointer',
                                                            fontSize: '13px',
                                                            fontWeight: 'bold',
                                                            boxShadow: '0 2px 6px rgba(0,0,0,0.3)'
                                                        }}
                                                        title="Eliminar esta foto"
                                                    >
                                                        ✕
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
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
                                                <span>Subiendo fotografía(s)...</span>
                                            </>
                                        ) : (
                                            <>
                                                <Camera size={18} />
                                                <span>{currentPhotos.length > 0 ? '+ Agregar Otra Foto del Estado / Daños' : 'Tomar / Subir Fotos del Estado'}</span>
                                            </>
                                        )}
                                    </button>
                                </div>
                            );
                        })()}
                    </div>

                    {/* Factura de Compra */}
                    <div className="form-group" style={{ marginTop: '1rem', background: 'rgba(2, 132, 199, 0.04)', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid #bae6fd' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                            <label className="form-label" style={{ fontWeight: 700, color: '#0369a1', margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <FileText size={16} /> Factura de Compra (PDF o Imagen)
                            </label>
                            {newAsset.invoiceUrl && (
                                <a
                                    href={newAsset.invoiceUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0284c7', textDecoration: 'underline' }}
                                >
                                    Ver {newAsset.invoiceFilename || 'factura adjunta'}
                                </a>
                            )}
                        </div>
                        <input
                            type="file"
                            accept=".pdf,image/*"
                            ref={invoiceInputRef}
                            onChange={handleInvoiceCapture}
                            style={{ display: 'none' }}
                        />
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                icon={FileText}
                                onClick={() => invoiceInputRef.current?.click()}
                                disabled={isUploadingInvoice}
                                style={{ fontSize: '0.8rem' }}
                            >
                                {isUploadingInvoice ? (
                                    <>
                                        <Loader2 size={16} className="animate-spin" />
                                        <span>Subiendo factura...</span>
                                    </>
                                ) : (
                                    <span>{newAsset.invoiceUrl ? 'Cambiar Factura' : 'Adjuntar Factura (PDF/Imagen)'}</span>
                                )}
                            </Button>
                            {newAsset.invoiceUrl && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setNewAsset(prev => ({ ...prev, invoiceUrl: null, invoiceFilename: null }))}
                                    style={{ color: '#ef4444', fontSize: '0.75rem' }}
                                >
                                    Eliminar Factura
                                </Button>
                            )}
                        </div>
                    </div>

                    {editingAsset && editingAsset.status === 'Verificacion HW' && (
                        <div style={{ marginTop: '1.5rem', padding: '1rem', background: 'rgba(234, 179, 8, 0.1)', border: '1px solid rgba(234, 179, 8, 0.3)', borderRadius: 'var(--radius-md)' }}>
                            <h4 style={{ margin: '0 0 0.75rem 0', color: '#854d0e', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <CheckCircle size={18} />
                                Checklist de Verificación HW (Requerido)
                            </h4>
                            <p style={{ fontSize: '0.8rem', color: '#a16207', marginBottom: '1rem', marginTop: 0 }}>
                                Complete todos los pasos para poder ingresar el equipo al stock o cambiar su estado.
                            </p>
                            
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.75rem' }}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                                    <input 
                                        type="checkbox" 
                                        checked={hwChecklist.serial} 
                                        onChange={e => setHwChecklist(prev => ({ ...prev, serial: e.target.checked }))} 
                                        style={{ width: '16px', height: '16px' }}
                                    />
                                    Verificar que el Serial / Modelo coincida con el sistema
                                </label>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                                    <input 
                                        type="checkbox" 
                                        checked={hwChecklist.cleaning} 
                                        onChange={e => setHwChecklist(prev => ({ ...prev, cleaning: e.target.checked }))} 
                                        style={{ width: '16px', height: '16px' }}
                                    />
                                    Limpieza física del dispositivo
                                </label>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                                    <input 
                                        type="checkbox" 
                                        checked={hwChecklist.wipe} 
                                        onChange={e => setHwChecklist(prev => ({ ...prev, wipe: e.target.checked }))} 
                                        style={{ width: '16px', height: '16px' }}
                                    />
                                    Borrado seguro de datos (Wipe)
                                </label>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                                    <input 
                                        type="checkbox" 
                                        checked={hwChecklist.reinstall} 
                                        onChange={e => setHwChecklist(prev => ({ ...prev, reinstall: e.target.checked }))} 
                                        style={{ width: '16px', height: '16px' }}
                                    />
                                    Reinstalación de Sistema Operativo
                                </label>
                            </div>
                        </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '2.5rem' }}>
                        <Button type="button" variant="ghost" onClick={closeModal}>Cancelar</Button>
                        <Button type="submit" loading={isSaving}>{editingAsset ? "Guardar Cambios" : "Registrar Activo"}</Button>
                    </div>
                </form>
            </Modal>

            {/* Modal para Editar Stock */}
            <Modal isOpen={isConsumableModalOpen} onClose={() => setIsConsumableModalOpen(false)} title="Editar Accesorio / Consumible">
                <form onSubmit={handleAdjustStock}>
                    <p style={{ marginBottom: '1.5rem', fontSize: '0.9rem' }}>
                        Editando artículo: <strong>{selectedConsumable?.name}</strong>
                        <br />
                        <span style={{ color: 'var(--text-secondary)' }}>Stock Actual: {selectedConsumable?.stock} unidades</span>
                    </p>

                    <div className="form-group">
                        <label className="form-label">Nuevo Stock Total</label>
                        <input
                            type="number"
                            required
                            className="form-input"
                            min="0"
                            value={stockChange}
                            onChange={(e) => setStockChange(parseInt(e.target.value) || 0)}
                        />
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.5rem' }}>
                            Ingrese la cantidad total real que hay en inventario.
                        </p>
                    </div>

                    <div className="form-group">
                        <label className="form-label">Código de Barras</label>
                        <input
                            type="text"
                            className="form-input"
                            placeholder="Escanee o ingrese el código de barras"
                            value={selectedConsumable?.barcode || ''}
                            onChange={(e) => setSelectedConsumable({ ...selectedConsumable, barcode: e.target.value })}
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label">Categoría</label>
                        <select
                            className="form-select"
                            value={selectedConsumable?.category || 'Otro'}
                            onChange={(e) => setSelectedConsumable({ ...selectedConsumable, category: e.target.value })}
                        >
                            <option value="Headset / Auricular">Headset / Auricular</option>
                            <option value="Cámara Web">Cámara Web</option>
                            <option value="Docking Station">Docking Station</option>
                            <option value="Mochila">Mochila</option>
                            <option value="Protector de pantalla">Protector de pantalla</option>
                            <option value="Mouse">Mouse</option>
                            <option value="Teclado">Teclado</option>
                            <option value="Filtro">Filtro</option>
                            <option value="Otro">Otro</option>
                        </select>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '2rem' }}>
                        <Button type="button" variant="ghost" onClick={() => setIsConsumableModalOpen(false)}>Cancelar</Button>
                        <Button type="submit">Actualizar Stock</Button>
                    </div>
                </form>
            </Modal>

            {/* Modal para Escaneo Rápido de Código de Barras */}
            <Modal isOpen={isBarcodeScanModalOpen} onClose={() => setIsBarcodeScanModalOpen(false)} title="Escanear Artículo">
                <form onSubmit={handleQuickScanSubmit}>
                    <p style={{ marginBottom: '1.5rem', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                        Escanee el código de barras con el lector físico o ingréselo manualmente. El sistema abrirá automáticamente el editor de stock para el artículo encontrado.
                    </p>

                    <div className="form-group">
                        <label className="form-label">Código de Barras</label>
                        <input
                            type="text"
                            required
                            autoFocus
                            className="form-input"
                            placeholder="Escanee o ingrese el código..."
                            value={quickScanCode}
                            onChange={(e) => setQuickScanCode(e.target.value)}
                        />
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '2.5rem' }}>
                        <Button type="button" variant="ghost" onClick={() => setIsBarcodeScanModalOpen(false)}>Cancelar</Button>
                        <Button type="submit">Buscar y Editar</Button>
                    </div>
                </form>
            </Modal>

            {/* Modal de Vista Previa de Imagen */}
            <Modal
                isOpen={isImagePreviewOpen}
                onClose={() => setIsImagePreviewOpen(false)}
                title="Fotografías del Estado del Equipo"
            >
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem', padding: '0.5rem' }}>
                    <div style={{ width: '100%', maxHeight: '62vh', borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--border)', backgroundColor: '#0f172a', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <img 
                            src={previewImageUrl} 
                            alt="Estado del dispositivo" 
                            style={{ width: '100%', height: 'auto', maxHeight: '62vh', objectFit: 'contain' }} 
                        />
                    </div>
                    {previewImageList.length > 1 && (
                        <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', width: '100%', padding: '0.25rem 0', justifyContent: 'center', flexWrap: 'wrap' }}>
                            {previewImageList.map((url, idx) => (
                                <img
                                    key={`${url}-${idx}`}
                                    src={url}
                                    alt={`Miniatura ${idx + 1}`}
                                    onClick={() => setPreviewImageUrl(url)}
                                    style={{
                                        width: '64px',
                                        height: '64px',
                                        objectFit: 'cover',
                                        borderRadius: '6px',
                                        cursor: 'pointer',
                                        border: previewImageUrl === url ? '2.5px solid #2563eb' : '1px solid var(--border)',
                                        opacity: previewImageUrl === url ? 1 : 0.65
                                    }}
                                />
                            ))}
                        </div>
                    )}
                    <Button 
                        type="button" 
                        variant="secondary" 
                        onClick={() => setIsImagePreviewOpen(false)}
                        style={{ width: '100%' }}
                    >
                        CERRAR
                    </Button>
                </div>
            </Modal>

            {/* Modal para Crear Nuevo Accesorio */}
            <Modal isOpen={isAddAccessoryModalOpen} onClose={() => setIsAddAccessoryModalOpen(false)} title="Añadir Nuevo Artículo a Accesorios">
                <form onSubmit={handleAddAccessory}>
                    <div className="form-group">
                        <label className="form-label">Nombre del Artículo</label>
                        <input
                            required
                            className="form-input"
                            placeholder="Ej: Teclado Logitech K120"
                            value={newAccessory.name}
                            onChange={e => setNewAccessory({ ...newAccessory, name: e.target.value })}
                        />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Categoría</label>
                        <select
                            className="form-select"
                            value={newAccessory.category}
                            onChange={e => setNewAccessory({ ...newAccessory, category: e.target.value })}
                        >
                            <option value="Headset / Auricular">Headset / Auricular</option>
                            <option value="Cámara Web">Cámara Web</option>
                            <option value="Docking Station">Docking Station</option>
                            <option value="Mochila">Mochila</option>
                            <option value="Protector de pantalla">Protector de pantalla</option>
                            <option value="Mouse">Mouse</option>
                            <option value="Teclado">Teclado</option>
                            <option value="Filtro">Filtro</option>
                            <option value="Otro">Otro</option>
                        </select>
                    </div>
                    <div className="form-group">
                        <label className="form-label">Stock Inicial</label>
                        <input
                            type="number"
                            required
                            min="0"
                            className="form-input"
                            value={newAccessory.stock}
                            onChange={e => setNewAccessory({ ...newAccessory, stock: e.target.value })}
                        />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Código de Barras</label>
                        <input
                            type="text"
                            className="form-input"
                            placeholder="Escanee o ingrese el código de barras"
                            value={newAccessory.barcode || ''}
                            onChange={e => setNewAccessory({ ...newAccessory, barcode: e.target.value })}
                        />
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '2.5rem' }}>
                        <Button type="button" variant="ghost" onClick={() => setIsAddAccessoryModalOpen(false)}>Cancelar</Button>
                        <Button 
                            type="button" 
                            onClick={(e) => {
                                if (!newAccessory.name) {
                                    alert("Por favor, ingrese un nombre para el artículo.");
                                    return;
                                }
                                if (newAccessory.stock === '' || newAccessory.stock < 0) {
                                    alert("Por favor, ingrese un stock válido (mayor o igual a 0).");
                                    return;
                                }
                                handleAddAccessory(e);
                            }}
                        >
                            Crear Artículo
                        </Button>
                    </div>
                </form>
            </Modal>
            {/* Modal para Asignación Directa */}
            <Modal isOpen={isAssignModalOpen} onClose={() => setIsAssignModalOpen(false)} title="Asignar Activo a Usuario">
                <form onSubmit={handleAssignSubmit}>
                    <div style={{ marginBottom: '1.5rem', padding: '1rem', background: 'var(--background)', borderRadius: '12px', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                        <div style={{ padding: '0.75rem', background: 'rgba(37, 99, 235, 0.1)', color: 'var(--primary-color)', borderRadius: '10px' }}>
                            {assigningAsset && React.createElement(getTypeIcon(assigningAsset.type), { size: 24 })}
                        </div>
                        <div>
                            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Asignando:</p>
                            <p style={{ margin: 0, fontWeight: 700 }}>{assigningAsset?.name}</p>
                            <p style={{ margin: 0, fontSize: '0.75rem', fontFamily: 'monospace' }}>S/N: {assigningAsset?.serial}</p>
                        </div>
                    </div>

                    <div className="form-group">
                        <label className="form-label">Seleccionar Usuario</label>
                        <select
                            required
                            className="form-select"
                            value={assignmentData.userName}
                            onChange={e => setAssignmentData({ ...assignmentData, userName: e.target.value })}
                        >
                            <option value="">Seleccione un usuario...</option>
                            {users.map(u => (
                                <option key={u.id} value={u.name}>{u.name} ({u.role})</option>
                            ))}
                        </select>
                    </div>

                    <div className="form-group">
                        <label className="form-label">Dirección de Entrega</label>
                        <div style={{ position: 'relative' }}>
                            <MapPin size={16} style={{ position: 'absolute', left: '12px', top: '12px', color: 'var(--text-secondary)' }} />
                            <input
                                className="form-input"
                                placeholder="Ej: Calle Principal 123..."
                                style={{ paddingLeft: '2.5rem' }}
                                value={assignmentData.address}
                                onChange={e => setAssignmentData({ ...assignmentData, address: e.target.value })}
                            />
                        </div>
                    </div>

                    <div className="form-group">
                        <label className="form-label">Método de Envío</label>
                        <select
                            className="form-select"
                            value={assignmentData.deliveryMethod}
                            onChange={e => setAssignmentData({ ...assignmentData, deliveryMethod: e.target.value })}
                        >
                            <option value="Andreani">Andreani</option>
                            <option value="Correo Argentino">Correo Argentino</option>
                            <option value="Repartidor Propio">Repartidor Propio</option>
                            <option value="Retiro en Oficina">Retiro en Oficina</option>
                        </select>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '2.5rem' }}>
                        <Button type="button" variant="ghost" onClick={() => setIsAssignModalOpen(false)}>Cancelar</Button>
                        <Button type="submit" icon={Truck}>Confirmar y Crear Ticket</Button>
                    </div>
                </form>
            </Modal>
            {/* Quick Detail Modal for Stock Numbers */}
            <Modal
                isOpen={stockDetailModal.isOpen}
                onClose={() => setStockDetailModal({ ...stockDetailModal, isOpen: false })}
                title={`${stockDetailModal.model} - ${stockDetailModal.status}`}
            >
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
                        <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                            Se encontraron <strong>{stockDetailModal.items.length}</strong> equipos.
                        </p>
                        <button
                            onClick={() => {
                                const rows = [['Serial', 'Estado', 'Ubicacion/Usuario', 'Caja']];
                                stockDetailModal.items.forEach(item => {
                                    rows.push([item.serial || '-', item.status || '-', item.assignee || '-', item.boxNumber || item.locationId || '-']);
                                });
                                const csv = rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
                                const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url; a.download = (stockDetailModal.model + '_' + stockDetailModal.status + '.csv').replace(/\s+/g, '_');
                                a.click(); URL.revokeObjectURL(url);
                            }}
                            style={{ padding: '0.4rem 0.8rem', background: 'var(--primary-color)', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}
                        >
                            ⬇ Exportar CSV
                        </button>
                    </div>
                    <div style={{ maxHeight: '400px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: '8px' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                            <thead style={{ position: 'sticky', top: 0, background: 'var(--surface)' }}>
                                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                                    <th style={{ padding: '0.75rem', textAlign: 'left' }}>Serial</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left' }}>Estado Real</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left' }}>Ubicación/Usuario</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left' }}>Caja</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'right' }}>Acción</th>
                                </tr>
                            </thead>
                            <tbody>
                                {stockDetailModal.items.map(item => (
                                    <tr key={item.id} style={{ borderBottom: '1px solid var(--border)' }}>
                                        <td style={{ padding: '0.75rem', fontWeight: 600 }}>{item.serial}</td>
                                        <td style={{ padding: '0.75rem' }}>
                                            <Badge variant={getStatusVariant(item.status)}>{item.status}</Badge>
                                        </td>
                                        <td style={{ padding: '0.75rem' }}>{item.assignee}</td>
                                        <td style={{ padding: '0.75rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{item.boxNumber || item.locationId || '-'}</td>
                                        <td style={{ padding: '0.75rem', textAlign: 'right' }}>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={() => {
                                                    setEditingAsset(item);
                                                    setNewAsset({ ...item, date: item.date || new Date().toISOString().split('T')[0] });
                                                    setIsModalOpen(true);
                                                    setStockDetailModal({ ...stockDetailModal, isOpen: false });
                                                }}
                                            >
                                                Editar
                                            </Button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </Modal>

            {/* Modal para Añadir/Editar Security Key */}
            <Modal
                isOpen={isAddYubikeyModalOpen || isYubikeyModalOpen}
                onClose={() => {
                    setIsAddYubikeyModalOpen(false);
                    setIsYubikeyModalOpen(false);
                    setSelectedYubikey(null);
                    setNewYubikey({ type: 'YubiKey 5 NFC', serial: '', status: 'Nuevo', country: 'Argentina' }); // Reset form
                }}
                title={selectedYubikey ? "Editar Security Key" : "Añadir Security Key"}
            >
                <form onSubmit={(e) => {
                    e.preventDefault();
                    if (selectedYubikey) {
                        // Edit Mode
                        handleUpdateYubikey(e);
                    } else {
                        // Add Mode
                        handleAddYubikey(e);
                    }
                }}>
                    <div className="form-group">
                        <label className="form-label">Modelo / Tipo de Security Key</label>
                        <input
                            type="text"
                            required
                            className="form-input"
                            value={selectedYubikey ? (selectedYubikey.type || selectedYubikey.name || '') : (newYubikey.type || newYubikey.name || '')}
                            onChange={(e) => selectedYubikey ? setSelectedYubikey({ ...selectedYubikey, type: e.target.value }) : setNewYubikey({ ...newYubikey, type: e.target.value })}
                            placeholder="Ej: YubiKey 5 NFC"
                        />
                    </div>
                    {/* Serial Number Field */}
                    <div className="form-group">
                        <label className="form-label">Número de Serie (Serial)</label>
                        <input
                            type="text"
                            className="form-input"
                            value={selectedYubikey ? selectedYubikey.serial || '' : newYubikey.serial || ''}
                            onChange={(e) => selectedYubikey ? setSelectedYubikey({ ...selectedYubikey, serial: e.target.value }) : setNewYubikey({ ...newYubikey, serial: e.target.value })}
                            placeholder="Ej: 12345678"
                        />
                    </div>

                    {/* Stock Removed - Individual Tracking implied */}

                    <div className="form-group">
                        <label className="form-label">Estado</label>
                        <select
                            className="form-select"
                            value={selectedYubikey ? selectedYubikey.status : newYubikey.status}
                            onChange={(e) => selectedYubikey ? setSelectedYubikey({ ...selectedYubikey, status: e.target.value }) : setNewYubikey({ ...newYubikey, status: e.target.value })}
                        >
                            <option value="Nuevo">Nuevo</option>
                            <option value="Disponible">Disponible</option>
                            <option value="Asignado">Asignado</option>
                            <option value="Recuperado">Recuperado</option>
                            <option value="Dañado">Dañado</option>
                        </select>
                    </div>
                    <div className="form-group">
                        <label className="form-label">Región</label>
                        <select
                            className="form-select"
                            value={selectedYubikey ? selectedYubikey.country : newYubikey.country}
                            onChange={(e) => selectedYubikey ? setSelectedYubikey({ ...selectedYubikey, country: e.target.value }) : setNewYubikey({ ...newYubikey, country: e.target.value })}
                        >
                            {entities.map(e => <option key={e.id} value={e.name}>{e.name}</option>)}
                        </select>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '2rem' }}>
                        <Button type="button" variant="ghost" onClick={() => {
                            setIsAddYubikeyModalOpen(false);
                            setIsYubikeyModalOpen(false);
                            setSelectedYubikey(null);
                        }}>Cancelar</Button>
                        <Button type="submit">Guardar</Button>
                    </div>
                </form>
            </Modal>

            {/* Modal de Opciones de Exportación */}
            <Modal
                isOpen={isExportModalOpen}
                onClose={() => setIsExportModalOpen(false)}
                title="Opciones de Exportación"
            >
                <div style={{ padding: '0.5rem 0' }}>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
                        Selecciona el tipo de reporte que deseas generar para el país: <strong>{countryFilter}</strong>
                    </p>

                    <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                        <label className="form-label" style={{ fontWeight: 700 }}>Exportar Por:</label>
                        <div className="grid-responsive-2" style={{ marginTop: '0.5rem' }}>
                            {[
                                { id: 'all', label: 'Exportación Cruda (Toda la BD)', icon: Layers },
                                { id: 'advanced', label: 'Exportación Avanzada', icon: Filter }
                            ].map(opt => (
                                <div
                                    key={opt.id}
                                    onClick={() => setExportSettings({ mode: opt.id, types: [], statuses: [], models: [] })}
                                    style={{
                                        padding: '1rem',
                                        borderRadius: '12px',
                                        border: exportSettings.mode === opt.id ? '2px solid var(--primary-color)' : '1px solid var(--border)',
                                        background: exportSettings.mode === opt.id ? 'rgba(37, 99, 235, 0.05)' : 'transparent',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.75rem',
                                        transition: 'all 0.2s'
                                    }}
                                >
                                    <div style={{
                                        padding: '0.5rem',
                                        borderRadius: '8px',
                                        background: exportSettings.mode === opt.id ? 'var(--primary-color)' : 'var(--background)',
                                        color: exportSettings.mode === opt.id ? 'white' : 'var(--text-secondary)'
                                    }}>
                                        {opt.icon && React.createElement(opt.icon, { size: 18 })}
                                    </div>
                                    <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>{opt.label}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {exportSettings.mode !== 'all' && (
                        <div className="form-group" style={{ animation: 'slideDown 0.3s ease-out' }}>
                            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                                Selecciona múltiples opciones. Dejar un bloque vacío significa "Incluir todos".
                            </p>

                            <div style={{ marginBottom: '1.5rem' }}>
                                <label style={{ fontWeight: 700, fontSize: '0.85rem', display: 'block', marginBottom: '0.5rem' }}>Tipos de Equipo:</label>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '0.5rem' }}>
                                    {['Laptop', 'Smartphone', 'Tablet', 'Monitor', 'Impresora', 'Tableta de dibujo', 'Disco Externo', 'Proyector', 'UPS', 'Switch / Router', 'Otros'].map(t => (
                                        <label key={t} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', cursor: 'pointer' }}>
                                            <input type="checkbox" checked={exportSettings.types.includes(t)} onChange={(e) => {
                                                setExportSettings(prev => ({
                                                    ...prev,
                                                    types: e.target.checked ? [...prev.types, t] : prev.types.filter(x => x !== t)
                                                }))
                                            }} />
                                            {t}
                                        </label>
                                    ))}
                                </div>
                            </div>

                            <div style={{ marginBottom: '1.5rem' }}>
                                <label style={{ fontWeight: 700, fontSize: '0.85rem', display: 'block', marginBottom: '0.5rem' }}>Estados:</label>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '0.5rem' }}>
                                    {statuses.map(s => (
                                        <label key={s} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', cursor: 'pointer' }}>
                                            <input type="checkbox" checked={exportSettings.statuses.includes(s)} onChange={(e) => {
                                                setExportSettings(prev => ({
                                                    ...prev,
                                                    statuses: e.target.checked ? [...prev.statuses, s] : prev.statuses.filter(x => x !== s)
                                                }))
                                            }} />
                                            {s}
                                        </label>
                                    ))}
                                </div>
                            </div>

                            <div style={{ marginBottom: '1.5rem' }}>
                                <label style={{ fontWeight: 700, fontSize: '0.85rem', display: 'block', marginBottom: '0.5rem' }}>Modelos:</label>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '0.5rem', maxHeight: '150px', overflowY: 'auto', padding: '0.5rem', border: '1px solid var(--border)', borderRadius: '6px' }}>
                                    {[...new Set(assets.map(a => a.hardwareSpec || a.name))].filter(Boolean).sort().map(m => (
                                        <label key={m} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={m}>
                                            <input type="checkbox" checked={exportSettings.models.includes(m)} onChange={(e) => {
                                                setExportSettings(prev => ({
                                                    ...prev,
                                                    models: e.target.checked ? [...prev.models, m] : prev.models.filter(x => x !== m)
                                                }))
                                            }} />
                                            {m}
                                        </label>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '2.5rem' }}>
                        <Button variant="ghost" onClick={() => setIsExportModalOpen(false)}>Cancelar</Button>
                        <Button 
                            icon={Download} 
                            disabled={false}
                            onClick={handleExportWarehouse}
                        >
                            Generar Excel
                        </Button>
                    </div>
                </div>
            </Modal>

            <QRScannerModal 
                isOpen={isScannerOpen} 
                onClose={() => setIsScannerOpen(false)} 
                onScanSuccess={(result) => {
                    const text = result.id || result.raw || '';
                    if (!text) return;

                    // Poner el serial en el buscador y resetear todos los filtros
                    // (mismo comportamiento que escribir en el input de búsqueda)
                    setSearchFilter(text);
                    setStatusFilter(null);
                    setCodFilter(false);
                    setBoxFilter('');
                    setColumnFilters({ status: 'All', type: 'All', assignee: '' });
                    setIsInventoryExpanded(true);
                    setIsScannerOpen(false);
                }} 
            />
        </div>
    );
}
