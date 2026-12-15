"use client";
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { 
    Search, 
    Plus, 
    Box, 
    Map as MapIcon, 
    Maximize2, 
    ScanLine, 
    CheckCircle2, 
    AlertTriangle,
    Navigation,
    Info,
    History,
    Trash2,
    ShieldCheck,
    ClipboardCheck,
    XCircle,
    Scan,
    Printer,
    ExternalLink,
    Edit3,
    ChevronLeft,
    ChevronRight,
    ChevronUp,
    ChevronDown,
    ArrowUpDown,
    Laptop,
    SlidersHorizontal,
    Download,
    Camera,
    QrCode,
    Truck,
    Smartphone,
    Package,
    FileText,
    Move
} from 'lucide-react';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import * as XLSX from 'xlsx';
import { useStore } from '../../../lib/store';
import { uploadDevicePhoto, uploadAssetInvoice } from '../../../lib/upload';
import { getExchangeRateForDate } from '@/lib/billing';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';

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

const getCustomLabelFontSizePt = (text) => {
    const clean = (text || '').trim();
    const len = clean.length;
    const lines = clean.split(/\r?\n/).length;
    if (lines >= 4 || len > 65) return 7.5;
    if (lines === 3 || len > 42) return 9.5;
    if (len > 28) return 11.5;
    if (len > 18) return 13.5;
    if (len > 10) return 15.5;
    return 18;
};

const CustomInstructionLabelModal = React.memo(({ isOpen, onClose }) => {
    const [customLabelText, setCustomLabelText] = useState('');
    const [customLabelIncludeBorder, setCustomLabelIncludeBorder] = useState(true);
    const [customLabelIncludeDate, setCustomLabelIncludeDate] = useState(false);
    const [customLabelCopies, setCustomLabelCopies] = useState(1);

    if (!isOpen) return null;

    const handlePrint = (e) => {
        if (e) e.preventDefault();
        const text = (customLabelText || '').trim();
        if (!text) {
            alert('Por favor escriba un mensaje o seleccione un atajo rápido para imprimir.');
            return;
        }
        try {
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

            const fontSizePt = getCustomLabelFontSizePt(text);
            const escapedHtml = text
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/\r?\n/g, '<br/>');
            const todayStr = formatTodayShort();
            const copies = Math.max(1, Math.min(20, parseInt(customLabelCopies, 10) || 1));

            const singlePageHtml = `
                <div class="label-page">
                    <div class="label-outer">
                        <div class="label-inner">
                            <div class="msg-box"><span class="msg-text">${escapedHtml}</span></div>
                            ${customLabelIncludeDate ? `<div class="footer-date">${todayStr}</div>` : ''}
                        </div>
                    </div>
                </div>
            `;

            const pagesHtml = Array.from({ length: copies }, () => singlePageHtml).join('');

            const content = `
                <html>
                    <head>
                        <style>
                            @page { size: 50mm 25mm; margin: 0; }
                            * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                            html, body { width: 50mm; height: 25mm; margin: 0; padding: 0; background: #fff; }
                            .label-page {
                                width: 50mm;
                                height: 25mm;
                                page-break-after: always;
                                break-after: page;
                                overflow: hidden;
                            }
                            .label-outer {
                                width: 50mm;
                                height: 25mm;
                                padding: 2.5mm 3.0mm 1.0mm 0.8mm;
                                display: flex;
                                align-items: center;
                                justify-content: center;
                            }
                            .label-inner {
                                width: 100%;
                                height: 100%;
                                border: ${customLabelIncludeBorder ? '0.6mm solid #000' : 'none'};
                                border-radius: ${customLabelIncludeBorder ? '1.8mm' : '0'};
                                padding: 1.7mm 2mm 1.1mm 2mm;
                                display: flex;
                                flex-direction: column;
                                align-items: center;
                                justify-content: center;
                                font-family: Arial, Helvetica, sans-serif;
                                overflow: hidden;
                            }
                            .msg-box {
                                flex: 1;
                                width: 100%;
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                overflow: hidden;
                            }
                            .msg-text {
                                display: block;
                                width: 100%;
                                margin: auto;
                                text-align: center;
                                font-size: ${fontSizePt}pt;
                                font-weight: 900;
                                color: #000;
                                line-height: 1.12;
                                letter-spacing: 0.01em;
                                word-break: break-word;
                            }
                            .footer-date {
                                width: 100%;
                                text-align: right;
                                font-size: 5pt;
                                font-weight: 800;
                                color: #000;
                                line-height: 1;
                                margin-top: 0.4mm;
                            }
                        </style>
                    </head>
                    <body>
                        ${pagesHtml}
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
            }, 300);
        } catch (err) {
            console.error('Error printing custom instruction label:', err);
            alert('Error al imprimir la etiqueta de instrucción');
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Imprimir Etiqueta de Instrucción (50mm × 25mm)"
        >
            <form onSubmit={handlePrint} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* Vista Previa en Vivo (Proporción 2:1 -> 50mm x 25mm) */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.4rem' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Vista Previa de Etiqueta (50mm × 25mm)
                    </span>
                    <div style={{
                        width: '300px',
                        height: '150px',
                        backgroundColor: '#ffffff',
                        borderRadius: '8px',
                        padding: '8px',
                        boxShadow: '0 4px 14px rgba(0,0,0,0.12)',
                        border: '1px solid #cbd5e1',
                        display: 'flex',
                        alignItems: 'stretch',
                        justifyContent: 'stretch'
                    }}>
                        <div style={{
                            flex: 1,
                            border: customLabelIncludeBorder ? '3px solid #000000' : '1px dashed #cbd5e1',
                            borderRadius: customLabelIncludeBorder ? '8px' : '4px',
                            padding: '8px 12px',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            overflow: 'hidden',
                            fontFamily: 'Arial, Helvetica, sans-serif'
                        }}>
                            <div style={{
                                flex: 1,
                                width: '100%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                textAlign: 'center',
                                fontWeight: 900,
                                color: customLabelText.trim() ? '#000000' : '#94a3b8',
                                lineHeight: 1.12,
                                wordBreak: 'break-word',
                                whiteSpace: 'pre-wrap',
                                fontSize: `${Math.round(getCustomLabelFontSizePt(customLabelText || 'Dejar en Oficina') * 1.45)}px`
                            }}>
                                <span style={{ display: 'block', width: '100%', textAlign: 'center' }}>
                                    {customLabelText.trim() || 'Dejar en Oficina'}
                                </span>
                            </div>
                            {customLabelIncludeDate && (
                                <div style={{
                                    width: '100%',
                                    textAlign: 'right',
                                    fontSize: '10px',
                                    fontWeight: 800,
                                    color: '#000000',
                                    lineHeight: 1,
                                    marginTop: '2px'
                                }}>
                                    {formatTodayShort()}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Campo de texto */}
                <div className="form-group" style={{ margin: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                        <label className="form-label" style={{ fontWeight: 700, fontSize: '0.85rem', margin: 0 }}>
                            Mensaje / Instrucción a Imprimir
                        </label>
                        {customLabelText && (
                            <button
                                type="button"
                                onClick={() => setCustomLabelText('')}
                                style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}
                            >
                                Limpiar texto
                            </button>
                        )}
                    </div>
                    <textarea
                        rows={2}
                        value={customLabelText}
                        onChange={e => setCustomLabelText(e.target.value)}
                        placeholder="Ej: Dejar en Oficina / Dejarlo en guardia..."
                        autoFocus
                        className="form-input"
                        style={{
                            width: '100%',
                            padding: '0.6rem 0.75rem',
                            borderRadius: '8px',
                            border: '1.5px solid var(--primary-color)',
                            backgroundColor: 'var(--background)',
                            color: 'var(--text-main)',
                            fontSize: '1rem',
                            fontWeight: 700,
                            resize: 'vertical'
                        }}
                    />
                </div>

                {/* Atajos rápidos de 1 clic */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                        ⚡ Frases rápidas (1 clic):
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                        {[
                            'Dejar en Oficina',
                            'Dejarlo en Guardia',
                            'Entregar en la Oficina',
                            'Reservado',
                            'Urgente',
                            'Sin Cargador',
                            'Falta Borrado',
                            'Para Envío',
                            'Revisar Equipo'
                        ].map(phrase => {
                            const isActive = customLabelText.trim() === phrase;
                            return (
                                <button
                                    key={phrase}
                                    type="button"
                                    onClick={() => setCustomLabelText(phrase)}
                                    style={{
                                        padding: '4px 10px',
                                        borderRadius: '999px',
                                        fontSize: '0.74rem',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        border: isActive ? '1.5px solid #2563eb' : '1px solid var(--border)',
                                        backgroundColor: isActive ? '#eff6ff' : 'var(--background-secondary)',
                                        color: isActive ? '#1d4ed8' : 'var(--text-main)',
                                        transition: 'all 0.15s ease'
                                    }}
                                >
                                    {phrase}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Opciones de formato y copias */}
                <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                    padding: '0.65rem 0.85rem',
                    borderRadius: '8px',
                    backgroundColor: 'var(--background-secondary)',
                    border: '1px solid var(--border)'
                }}>
                    <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}>
                            <input
                                type="checkbox"
                                checked={customLabelIncludeBorder}
                                onChange={e => setCustomLabelIncludeBorder(e.target.checked)}
                                style={{ width: '15px', height: '15px', cursor: 'pointer' }}
                            />
                            Recuadro negro
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}>
                            <input
                                type="checkbox"
                                checked={customLabelIncludeDate}
                                onChange={e => setCustomLabelIncludeDate(e.target.checked)}
                                style={{ width: '15px', height: '15px', cursor: 'pointer' }}
                            />
                            Incluir fecha abajo
                        </label>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Copias:</label>
                        <input
                            type="number"
                            min={1}
                            max={20}
                            value={customLabelCopies}
                            onChange={e => setCustomLabelCopies(e.target.value)}
                            style={{
                                width: '58px',
                                padding: '3px 6px',
                                borderRadius: '6px',
                                border: '1px solid var(--border)',
                                backgroundColor: 'var(--background)',
                                color: 'var(--text-main)',
                                fontSize: '0.85rem',
                                fontWeight: 700,
                                textAlign: 'center'
                            }}
                        />
                    </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.25rem' }}>
                    <Button type="button" variant="secondary" onClick={onClose}>
                        Cancelar
                    </Button>
                    <Button type="submit" variant="primary" icon={Printer}>
                        Imprimir Etiqueta
                    </Button>
                </div>
            </form>
        </Modal>
    );
});
CustomInstructionLabelModal.displayName = 'CustomInstructionLabelModal';

const parseAssetNoteEntries = (notesStr, fallbackDateStr = '') => {
    if (!notesStr || typeof notesStr !== 'string') return [];
    const cleaned = notesStr
        .replace(/\[CON CARGADOR\]\s*\n?/gi, '')
        .replace(/\[BORRADO DE FABRICA\]\s*\n?/gi, '')
        .replace(/\s+(?=\[\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/g, '\n')
        .replace(/\s{2,}(?=\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}\s+)/g, '\n')
        .trim();
    if (!cleaned) return [];

    const lines = cleaned.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    return lines.map(line => {
        const bracketMatch = line.match(/^\[(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})(?:[^\]]*)\]\s*(.*)$/);
        if (bracketMatch) {
            return { date: bracketMatch[1], text: bracketMatch[2].trim() };
        }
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

// Helper to classify aisles between Location W, H, and DEPÓSITO
const isLocDep = (aisleName) => {
    return (aisleName || '').toUpperCase().startsWith('DEP-');
};

// Parses any DEP location ID (e.g. "DEP-AA-5-1", "DEP-A-A-5-1", "DEP-A-A-5-1__EdPuzzle Inc")
// into its canonical components: { repisaRaw, repisaClean: "AA", canonicalAisle: "DEP-AA", estante: "5", pos: "1", canonicalLocId: "DEP-AA-5-1" }
const parseDepLocation = (rawId) => {
    if (!rawId) return null;
    const base = String(rawId).split('__')[0].trim().toUpperCase();
    if (!base.startsWith('DEP-')) return null;
    const parts = base.split('-').filter(Boolean);
    if (parts.length < 4) return null;
    const rawPos = parts[parts.length - 1];
    const rawEstante = parts[parts.length - 2];
    const posNum = parseInt(rawPos, 10);
    const estanteNum = parseInt(rawEstante, 10);
    const pos = !isNaN(posNum) ? String(posNum) : rawPos;
    const estante = !isNaN(estanteNum) ? String(estanteNum) : rawEstante;
    const repisaRaw = parts.slice(1, parts.length - 2).join('-');
    const repisaClean = repisaRaw.replace(/[^A-Z0-9]/g, '');
    if (!repisaClean) return null;
    return {
        repisaRaw,
        repisaClean,
        canonicalAisle: `DEP-${repisaClean}`,
        estante,
        pos,
        canonicalLocId: `DEP-${repisaClean}-${estante}-${pos}`
    };
};

const normalizeDepAisle = (aisleName) => {
    if (!aisleName) return '';
    const upper = String(aisleName).trim().toUpperCase();
    if (!upper.startsWith('DEP-')) return upper;
    const repisaClean = upper.replace(/^DEP-/, '').replace(/[^A-Z0-9]/g, '');
    return repisaClean ? `DEP-${repisaClean}` : upper;
};

const isAssetInDepAisle = (assetLocId, aisleName) => {
    if (!assetLocId || !aisleName) return false;
    const parsed = parseDepLocation(assetLocId);
    const normAisle = normalizeDepAisle(aisleName);
    if (parsed && normAisle.startsWith('DEP-')) {
        return parsed.canonicalAisle === normAisle;
    }
    return String(assetLocId).toUpperCase().startsWith(`${String(aisleName).toUpperCase()}-`);
};

const isSameWarehouseLocation = (assetLocId, targetLocId) => {
    if (!assetLocId || !targetLocId) return false;
    const aClean = String(assetLocId).split('__')[0].trim().toUpperCase();
    const tClean = String(targetLocId).split('__')[0].trim().toUpperCase();
    if (aClean === tClean) return true;
    const parsedA = parseDepLocation(aClean);
    const parsedT = parseDepLocation(tClean);
    if (parsedA && parsedT) {
        return parsedA.canonicalLocId === parsedT.canonicalLocId;
    }
    return false;
};

const isLocH = (aisleName) => {
    if (isLocDep(aisleName)) return false; // DEP is never H
    const upper = (aisleName || '').toUpperCase();
    if (upper.endsWith('-H') || upper.startsWith('H-')) return true;
    if (upper.endsWith('-W') || upper.startsWith('W-')) return false;

    // Exact legacy matches that exist in the DB without -H but belong to H
    const legacyH = [
        'USADOS', 'COD ABRIL26', 'DELL PRO 14 U7', 'DELL PRO MAX 16 PREMIUM', 
        'HP-ZBOOK-FURY 16 G11', 'MBA 16 M2 PRO', 'SERIES'
    ];
    return legacyH.includes(upper);
};

const isLocCaja = (aisle) => aisle?.toUpperCase().startsWith('CAJA');

const SFDC_TO_COUNTRY = {
    'SFDC-Argentina': 'Argentina',
    'SFDC-Chile': 'Chile',
    'SFDC-Colombia': 'Colombia',
    'SFDC-Costa Rica': 'Costa Rica',
    'SFDC-Uruguay': 'Uruguay',
};

// Map countryFilter values like 'SFDC-Argentina' to the real country name used in warehouse_locations
const sanitizeCountryForLocation = (countryFilter) => {
    if (!countryFilter || countryFilter === 'Todos') return 'Argentina';
    return SFDC_TO_COUNTRY[countryFilter] || countryFilter;
};

// Normalized country matching: supports SFDC-Argentina vs Argentina, exact, and empty fallbacks
const isCountryMatch = (itemCountry, filter) => {
    if (!filter || filter === 'Todos') return true;
    const sfdcCountry = SFDC_TO_COUNTRY[filter] || filter;
    const itemCountryStr = String(itemCountry || '').trim();
    if (!itemCountryStr) {
        return filter === 'SFDC-Argentina' || filter === 'Argentina';
    }
    return itemCountryStr === filter || 
           itemCountryStr === sfdcCountry || 
           (filter === 'SFDC-Argentina' && itemCountryStr === 'Argentina') ||
           (filter === 'Argentina' && itemCountryStr === 'SFDC-Argentina');
};

const getDisplayAisle = (aisleName) => {
    if (isLocDep(aisleName)) {
        // DEP-A → Repisa A
        const repisa = (aisleName || '').toUpperCase().replace(/^DEP-/, '');
        return `Repisa ${repisa}`;
    }
    return (aisleName || '').replace(/-H$/i, '').replace(/^H-/i, '').replace(/-W$/i, '').replace(/^W-/i, '').trim();
};

const combineAisleName = (manufacturer, aisle) => {
    const m = (manufacturer || '').trim().toUpperCase();
    const a = (aisle || '').trim().toUpperCase();
    if (!m || m === 'NINGUNO') return a;
    if (a.startsWith(m)) return a;
    return `${m} ${a}`;
};

const detectManufacturer = (aisleName, manufacturersList = []) => {
    const upper = (aisleName || '').toUpperCase().replace(/-H$/, '');
    
    // Hardcoded aliases for known brands
    if (upper.startsWith('MBA ') || upper.startsWith('MBA-') || upper.startsWith('MBP ') || upper.startsWith('MBP-') || upper.startsWith('MACBOOK') || upper.startsWith('IMAC') || upper.startsWith('MAC ')) {
        if (manufacturersList.map(m => m.toUpperCase()).includes('APPLE')) {
            return 'APPLE';
        }
    }

    for (const m of manufacturersList) {
        const upperM = m.toUpperCase();
        if (upper === upperM || upper.startsWith(upperM + ' ') || upper.startsWith(upperM + '-')) return upperM;
    }
    return 'NINGUNO';
};

const getGroupedByBrand = (locations, manufacturersList = []) => {
    const grouped = {};
    manufacturersList.forEach(m => {
        grouped[m.toUpperCase()] = [];
    });
    grouped['NINGUNO'] = [];

    locations.forEach(([aisle, locs]) => {
        const m = detectManufacturer(aisle, manufacturersList);
        grouped[m].push([aisle, locs]);
    });
    return grouped;
};

export default function WarehousePage() {
    const router = useRouter();
    const { 
        warehouseLocations,
        assets, 
        mapAssetToLocation, 
        addWarehouseLocation,
        deleteWarehouseLocation,
        updateWarehouseLocation,
        renameWarehouseGroup,
        currentUser,
        countryFilter,
        depositoConfig,
        updateDepositoConfig,
        assetRepairs = {},
        updateAssetRepair,
        assetInvoices = {},
        updateAssetInvoice,
        updateAsset,
        deleteAsset,
        tickets = [],
        updateTicket,
        entities = [],
        logisticsTasks = [],
        deliveries = [],
        users = [],
        rates
    } = useStore();

    // Tipo de cambio mensual de referencia (Facturación)
    const currentExchangeRate = useMemo(() => {
        const rate = getExchangeRateForDate(rates, new Date());
        return rate > 0 ? rate : (rates?.exchangeRate ? parseFloat(rates.exchangeRate) : 1540);
    }, [rates]);

    // Helper unificado para calcular totales en USD y ARS con cotización mensual
    const calculateRepairTotals = useCallback((rep, customRate = null) => {
        const exRate = customRate || Number(rep?.exchangeRate) || currentExchangeRate || 1540;
        const rCost = Number(rep?.repairCost || 0);
        const rCurr = rep?.repairCurrency || 'USD';
        const aCost = Number(rep?.additionalCost || 0);
        const aCurr = rep?.additionalCurrency || 'USD';

        const rUSD = rCurr === 'ARS' ? (exRate > 0 ? rCost / exRate : rCost) : rCost;
        const aUSD = aCurr === 'ARS' ? (exRate > 0 ? aCost / exRate : aCost) : aCost;
        const totalUSD = rUSD + aUSD;
        const totalARS = totalUSD * exRate;

        return {
            totalUSD,
            totalARS,
            rUSD,
            aUSD,
            rCost,
            rCurr,
            aCost,
            aCurr,
            exRate
        };
    }, [currentExchangeRate]);

    // Formato de fecha y hora para aprobaciones y rechazos
    const formatApprovalDateTime = useCallback((dateStr) => {
        if (!dateStr) return '';
        try {
            const d = new Date(dateStr);
            if (isNaN(d.getTime())) return String(dateStr);
            return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' ' +
                   d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
        } catch (e) {
            return String(dateStr);
        }
    }, []);

    // Determinar estado de aprobación unificado (Aprobado, No Aprobado, Pendiente)
    const getRepairApprovalStatus = useCallback((rep) => {
        if (!rep) return { status: 'pending', isApproved: false, isRejected: false, isPending: true, label: 'Pendiente', by: null, date: null };
        if (rep.approvalStatus === 'approved' || rep.isApproved === true) {
            return {
                status: 'approved',
                isApproved: true,
                isRejected: false,
                isPending: false,
                label: 'Aprobado',
                by: rep.approvedBy || 'Administrador',
                date: rep.approvedDate
            };
        }
        if (rep.approvalStatus === 'rejected' || (rep.isApproved === false && (rep.rejectedBy || rep.rejectedDate))) {
            return {
                status: 'rejected',
                isApproved: false,
                isRejected: true,
                isPending: false,
                label: 'NO Aprobado',
                by: rep.rejectedBy || 'Administrador',
                date: rep.rejectedDate
            };
        }
        return {
            status: 'pending',
            isApproved: false,
            isRejected: false,
            isPending: true,
            label: 'Pendiente',
            by: null,
            date: null
        };
    }, []);

    // Mapping and Audit States
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedLocation, setSelectedLocation] = useState(null);
    const popoverCardRef = useRef(null);
    const popoverDragPosRef = useRef({ locId: null, left: null, top: null });

    const handlePopoverDragStart = useCallback((e) => {
        if (e.button !== undefined && e.button !== 0 && e.type === 'mousedown') return;
        if (e.target.closest('button') || e.target.closest('input') || e.target.closest('a')) return;
        const cardEl = popoverCardRef.current;
        if (!cardEl) return;
        e.preventDefault();
        const rect = cardEl.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        const offsetX = clientX - rect.left;
        const offsetY = clientY - rect.top;

        const onMove = (ev) => {
            const cx = ev.touches ? ev.touches[0].clientX : ev.clientX;
            const cy = ev.touches ? ev.touches[0].clientY : ev.clientY;
            const maxLeft = Math.max(8, window.innerWidth - cardEl.offsetWidth - 8);
            const maxTop = Math.max(8, window.innerHeight - 60);
            const nextLeft = Math.max(8, Math.min(maxLeft, cx - offsetX));
            const nextTop = Math.max(8, Math.min(maxTop, cy - offsetY));
            cardEl.style.left = `${nextLeft}px`;
            cardEl.style.top = `${nextTop}px`;
            cardEl.style.right = 'auto';
            cardEl.style.bottom = 'auto';
            cardEl.style.transform = 'none';
            popoverDragPosRef.current = {
                locId: cardEl.getAttribute('data-popover-loc-id') || null,
                left: nextLeft,
                top: nextTop
            };
        };

        const onUp = () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
            window.removeEventListener('touchmove', onMove);
            window.removeEventListener('touchend', onUp);
        };

        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
        window.addEventListener('touchmove', onMove, { passive: false });
        window.addEventListener('touchend', onUp);
    }, []);
    const [selectedGroup, setSelectedGroup] = useState(null);
    const [selectedAssetId, setSelectedAssetId] = useState(null);
    const [isMappingMode, setIsMappingMode] = useState(false);
    const [isAuditMode, setIsAuditMode] = useState(false);
    const [isDragMoveMode, setIsDragMoveMode] = useState(false);
    const [shelfModelFilter, setShelfModelFilter] = useState(null); // { aisle, model } para resaltar un modelo en una repisa
    const [expandedModelShelves, setExpandedModelShelves] = useState({}); // { [aisle]: true } para desplegar >5 modelos en una repisa
    const dragSourceRef = useRef(null); // { locId, assetIds, count }
    const dragSourceElRef = useRef(null);
    const dragOverElRef = useRef(null);
    const isMovingDragRef = useRef(false);
    const [dragMoveToast, setDragMoveToast] = useState(null);
    const dragToastTimerRef = useRef(null);

    const clearDragHighlights = useCallback(() => {
        if (dragSourceElRef.current) {
            dragSourceElRef.current.classList.remove('wh-drag-source');
            dragSourceElRef.current = null;
        }
        if (dragOverElRef.current) {
            dragOverElRef.current.classList.remove('wh-drag-target-empty', 'wh-drag-target-occupied');
            dragOverElRef.current = null;
        }
    }, []);

    const showDragToast = useCallback((text, type = 'success') => {
        setDragMoveToast({ text, type });
        if (dragToastTimerRef.current) clearTimeout(dragToastTimerRef.current);
        dragToastTimerRef.current = setTimeout(() => setDragMoveToast(null), 3500);
    }, []);

    // Mapa O(1) de ubicación canónica -> activos del cliente actual (evita 650+ assets.filter por render)
    const depAssetsByCanonicalLoc = useMemo(() => {
        const map = new Map();
        for (const a of assets) {
            if (!a.locationId || !isCountryMatch(a.country, countryFilter)) continue;
            const parsed = parseDepLocation(a.locationId);
            const key = parsed
                ? parsed.canonicalLocId
                : String(a.locationId).split('__')[0].trim().toUpperCase();
            let bucket = map.get(key);
            if (!bucket) {
                bucket = [];
                map.set(key, bucket);
            }
            bucket.push(a);
        }
        return map;
    }, [assets, countryFilter]);

    const ensureDepLocationExists = useCallback(async (rawLocId) => {
        const parsedDep = parseDepLocation(rawLocId);
        const canonicalId = parsedDep ? parsedDep.canonicalLocId : rawLocId;
        if (!parsedDep) return canonicalId;

        const locationCountry = sanitizeCountryForLocation(countryFilter);
        const exactRowExists = warehouseLocations.some(l => l.id === canonicalId);
        const clientRowExists = warehouseLocations.some(
            l => isCountryMatch(l.country, countryFilter) && isSameWarehouseLocation(l.id, canonicalId)
        );

        if (!exactRowExists) {
            const resAdd = await addWarehouseLocation({
                aisle: parsedDep.canonicalAisle,
                section: parsedDep.estante,
                level: parsedDep.pos,
                id: canonicalId,
                country: locationCountry
            });
            if (resAdd?.error && resAdd.error.code !== '23505') {
                throw new Error(resAdd.error.message || `No se pudo crear la ubicación ${canonicalId}`);
            }
            if (resAdd?.error?.code === '23505' && !clientRowExists) {
                const resClient = await addWarehouseLocation({
                    aisle: parsedDep.canonicalAisle,
                    section: parsedDep.estante,
                    level: parsedDep.pos,
                    id: `${canonicalId}__${locationCountry}`,
                    country: locationCountry
                });
                if (resClient?.error && resClient.error.code !== '23505') {
                    throw new Error(resClient.error.message || `No se pudo registrar la ubicación ${canonicalId}`);
                }
            }
        } else if (!clientRowExists) {
            const resClient = await addWarehouseLocation({
                aisle: parsedDep.canonicalAisle,
                section: parsedDep.estante,
                level: parsedDep.pos,
                id: `${canonicalId}__${locationCountry}`,
                country: locationCountry
            });
            if (resClient?.error && resClient.error.code !== '23505') {
                throw new Error(resClient.error.message || `No se pudo registrar la ubicación ${canonicalId}`);
            }
        }
        return canonicalId;
    }, [warehouseLocations, countryFilter, addWarehouseLocation]);

    const handleDropAssetOnSlot = useCallback(async (targetLocId, targetAssets = [], droppedPayload = null) => {
        if (isMovingDragRef.current) return;
        const activeSource = droppedPayload || dragSourceRef.current;
        dragSourceRef.current = null;
        clearDragHighlights();

        if (!activeSource) return;
        const sourceLocId = activeSource.locId;
        const sourceIds = activeSource.assetIds || [];

        if (!sourceLocId || !targetLocId || isSameWarehouseLocation(sourceLocId, targetLocId)) return;

        const sourceAssets = assets.filter(a => sourceIds.includes(a.id));
        if (sourceAssets.length === 0) return;

        const parsedTarget = parseDepLocation(targetLocId);
        const canonicalTargetId = parsedTarget ? parsedTarget.canonicalLocId : targetLocId;
        const parsedSource = parseDepLocation(sourceLocId);
        const canonicalSourceId = parsedSource ? parsedSource.canonicalLocId : sourceLocId;

        if (targetAssets.length > 0) {
            const targetLabels = targetAssets.map(a => a.serial || a.name).join(', ');
            const confirmed = window.confirm(
                `La posición ${canonicalTargetId} ya tiene ${targetAssets.length} equipo(s) (${targetLabels}).\n\n` +
                `¿Querés INTERCAMBIAR las posiciones entre ${canonicalSourceId} y ${canonicalTargetId}?\n` +
                `(Aceptar = Intercambiar lugares | Cancelar = No mover)`
            );
            if (!confirmed) return;
        }

        isMovingDragRef.current = true;
        try {
            if (targetAssets.length > 0) {
                const ensureBoth = Promise.all([
                    ensureDepLocationExists(canonicalTargetId),
                    ensureDepLocationExists(canonicalSourceId)
                ]);

                const results = await Promise.all([
                    ...sourceAssets.map(a => mapAssetToLocation(a.id, canonicalTargetId, { beforeUpdate: () => ensureBoth })),
                    ...targetAssets.map(b => mapAssetToLocation(b.id, canonicalSourceId, { beforeUpdate: () => ensureBoth }))
                ]);
                const failed = results.find(r => r?.error);
                if (failed) throw new Error(failed.error.message || 'Error intercambiando equipos');
                showDragToast(`⇄ Intercambiados: ${canonicalSourceId} ⇄ ${canonicalTargetId}`, 'success');
            } else {
                const ensureTarget = ensureDepLocationExists(canonicalTargetId);
                const results = await Promise.all(
                    sourceAssets.map(a => mapAssetToLocation(a.id, canonicalTargetId, { beforeUpdate: () => ensureTarget }))
                );
                const failed = results.find(r => r?.error);
                if (failed) throw new Error(failed.error.message || 'Error moviendo equipo');
                const label = sourceAssets.length > 1
                    ? `${sourceAssets.length} equipos`
                    : (sourceAssets[0].serial || sourceAssets[0].name || 'Equipo');
                showDragToast(`✓ ${label} movido: ${canonicalSourceId} → ${canonicalTargetId}`, 'success');
            }
        } catch (err) {
            console.error('Error al mover por Drag & Drop:', err);
            showDragToast(`✕ Error al mover: ${err?.message || 'Intentá nuevamente'}`, 'error');
        } finally {
            isMovingDragRef.current = false;
        }
    }, [assets, clearDragHighlights, ensureDepLocationExists, mapAssetToLocation, showDragToast]);
    const [mappingStep, setMappingStep] = useState(1); // 1: Scan Asset, 2: Scan Location
    const [scannedAsset, setScannedAsset] = useState(null);

    // Admin inline serial editing state
    const [editingSerialAssetId, setEditingSerialAssetId] = useState(null);
    const [editingSerialValue, setEditingSerialValue] = useState('');
    const [isSavingSerial, setIsSavingSerial] = useState(false);

    // Factura de compra upload state
    const invoiceFileInputRef = useRef(null);
    const [uploadingInvoiceAsset, setUploadingInvoiceAsset] = useState(null);
    const [isUploadingInvoice, setIsUploadingInvoice] = useState(false);

    const handleSaveSerialInline = async (assetId, newSerial) => {
        const clean = (newSerial || '').trim().toUpperCase();
        if (!clean) {
            alert("El número de serie no puede estar vacío.");
            return;
        }
        const targetAsset = assets.find(a => a.id === assetId || a.serial === assetId);
        if (!targetAsset) {
            alert("No se encontró el activo a modificar.");
            return;
        }
        if (clean === (targetAsset.serial || '').trim().toUpperCase()) {
            setEditingSerialAssetId(null);
            return;
        }
        const duplicate = assets.find(a => a.id !== targetAsset.id && (a.serial || '').trim().toUpperCase() === clean);
        if (duplicate) {
            const proceed = window.confirm(`⚠️ Ya existe otro activo con el serial "${clean}" (${duplicate.name || duplicate.id}). ¿Deseas asignarlo de todas formas?`);
            if (!proceed) return;
        }

        try {
            setIsSavingSerial(true);
            const oldSerial = targetAsset.serial;
            await updateAsset(targetAsset.id, { serial: clean });

            if (oldSerial && assetRepairs[oldSerial]) {
                await updateAssetRepair(targetAsset.id, { ...assetRepairs[oldSerial] });
            }
            if (oldSerial && assetInvoices[oldSerial]) {
                await updateAssetInvoice(targetAsset.id, { ...assetInvoices[oldSerial] });
            }

            setEditingSerialAssetId(null);
            alert(`Número de serie actualizado correctamente a: ${clean}`);
        } catch (err) {
            console.error("Error al actualizar serial:", err);
            alert("Error al actualizar el serial: " + (err.message || "Error desconocido"));
        } finally {
            setIsSavingSerial(false);
        }
    };

    const handleTriggerInvoiceUpload = (asset) => {
        setUploadingInvoiceAsset(asset);
        if (invoiceFileInputRef.current) {
            invoiceFileInputRef.current.value = '';
            invoiceFileInputRef.current.click();
        }
    };

    const handleInvoiceFileChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file || !uploadingInvoiceAsset) return;

        try {
            setIsUploadingInvoice(true);
            const res = await uploadAssetInvoice(file, `factura_${uploadingInvoiceAsset.serial || uploadingInvoiceAsset.id}`);
            await updateAssetInvoice(uploadingInvoiceAsset.id, {
                invoiceUrl: res.url,
                invoiceFilename: res.fileName,
                uploadedAt: new Date().toISOString(),
                uploadedBy: currentUser?.name || 'Administrador'
            });
            alert(`Factura "${res.fileName}" adjuntada correctamente al equipo.`);
        } catch (err) {
            console.error('Error al subir factura:', err);
            alert('Error al adjuntar factura: ' + (err.message || 'Error desconocido'));
        } finally {
            setIsUploadingInvoice(false);
            setUploadingInvoiceAsset(null);
            if (invoiceFileInputRef.current) {
                invoiceFileInputRef.current.value = '';
            }
        }
    };
    useEffect(() => {
        if (!selectedLocation) return;

        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                setSelectedLocation(null);
            }
        };

        const handleOutsideClick = (e) => {
            if (
                e.target.closest('[data-popover-card="true"]') ||
                e.target.closest('[data-warehouse-slot="true"]') ||
                e.target.closest('.modal-content') ||
                e.target.closest('.modal-overlay') ||
                e.target.closest('button')
            ) {
                return;
            }
            setSelectedLocation(null);
        };

        window.addEventListener('keydown', handleKeyDown);
        const timer = setTimeout(() => {
            window.addEventListener('mousedown', handleOutsideClick);
        }, 120);

        return () => {
            clearTimeout(timer);
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('mousedown', handleOutsideClick);
        };
    }, [selectedLocation]);

    // Move Asset States
    const [isMoveAssetModalOpen, setIsMoveAssetModalOpen] = useState(false);
    const [movingAsset, setMovingAsset] = useState(null);
    const [targetLocationId, setTargetLocationId] = useState('');

    // Edit Asset States
    const [isEditAssetModalOpen, setIsEditAssetModalOpen] = useState(false);
    const [editingAssetObj, setEditingAssetObj] = useState(null);
    const [editAssetForm, setEditAssetForm] = useState({
        name: '',
        type: 'Laptop',
        serial: '',
        status: 'Disponible',
        assignee: 'Almacén',
        country: 'Argentina',
        date: new Date().toISOString().substring(0, 10),
        vendor: 'Other',
        purchaseOrder: '',
        oem: '',
        sfdcCase: '',
        imei: '-',
        imei2: '',
        modelNumber: '',
        partNumber: '',
        hardwareSpec: '',
        notes: '',
        photoUrl: null,
        photoUrls: [],
        hasCharger: false,
        isFactoryReset: false
    });
    const [editAssetNewNote, setEditAssetNewNote] = useState('');
    const editAssetPhotoInputRef = useRef(null);
    const [isUploadingEditPhoto, setIsUploadingEditPhoto] = useState(false);
    const [isSavingAsset, setIsSavingAsset] = useState(false);

    const handleEditAssetPhotoUpload = async (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;

        setIsUploadingEditPhoto(true);
        try {
            const serial = editAssetForm.serial || 'asset';
            const uploadedUrls = [];
            for (const file of files) {
                const publicUrl = await uploadDevicePhoto(file, `asset_${serial}`);
                if (publicUrl) uploadedUrls.push(publicUrl);
            }
            if (uploadedUrls.length > 0) {
                setEditAssetForm(prev => {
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
            console.error('Error subiendo foto de estado en almacén:', err);
            alert('Error al subir la fotografía de estado.');
        } finally {
            setIsUploadingEditPhoto(false);
            if (editAssetPhotoInputRef.current) {
                editAssetPhotoInputRef.current.value = '';
            }
        }
    };

    // Repair Modal States (Presupuestos, Falla, Revisión Proveedor y Aprobación)
    const [isRepairModalOpen, setIsRepairModalOpen] = useState(false);
    const [repairModalAsset, setRepairModalAsset] = useState(null);
    const [repairForm, setRepairForm] = useState({
        company: '',
        issueDescription: '',
        vendorReview: '',
        repairCost: '',
        repairCurrency: 'USD',
        additionalCost: '',
        additionalCurrency: 'USD',
        approvalStatus: 'pending', // 'approved' | 'rejected' | 'pending'
        isApproved: false,
        approvedBy: null,
        approvedDate: null,
        rejectedBy: null,
        rejectedDate: null,
        notes: ''
    });

    const handleOpenRepairModal = (targetAsset) => {
        if (!targetAsset) return;
        setRepairModalAsset(targetAsset);
        const currentRep = assetRepairs[targetAsset.id] || (targetAsset.serial ? assetRepairs[targetAsset.serial] : null) || {};
        const statusInfo = getRepairApprovalStatus(currentRep);
        setRepairForm({
            company: currentRep.company || (targetAsset.vendor && targetAsset.vendor !== 'Other' ? targetAsset.vendor : ''),
            issueDescription: currentRep.issueDescription || '',
            vendorReview: currentRep.vendorReview || '',
            repairCost: currentRep.repairCost !== undefined ? String(currentRep.repairCost) : '',
            repairCurrency: currentRep.repairCurrency || 'USD',
            additionalCost: currentRep.additionalCost !== undefined ? String(currentRep.additionalCost) : '',
            additionalCurrency: currentRep.additionalCurrency || 'USD',
            approvalStatus: statusInfo.status,
            isApproved: statusInfo.isApproved,
            approvedBy: currentRep.approvedBy || null,
            approvedDate: currentRep.approvedDate || null,
            rejectedBy: currentRep.rejectedBy || null,
            rejectedDate: currentRep.rejectedDate || null,
            notes: currentRep.notes || ''
        });
        setIsRepairModalOpen(true);
    };

    const handleSaveRepairModal = async (e) => {
        if (e) e.preventDefault();
        if (!repairModalAsset) return;
        const calc = calculateRepairTotals(repairForm);
        const isApproved = repairForm.approvalStatus === 'approved';
        const isRejected = repairForm.approvalStatus === 'rejected';
        const userName = currentUser?.name || 'Administrador';
        const now = new Date().toISOString();

        const success = await updateAssetRepair(repairModalAsset.id, {
            ...repairForm,
            exchangeRate: currentExchangeRate,
            totalCostUSD: calc.totalUSD,
            totalCostARS: calc.totalARS,
            totalCost: calc.totalUSD,
            isApproved: isApproved,
            approvalStatus: repairForm.approvalStatus,
            approvedBy: isApproved ? (repairForm.approvedBy || userName) : null,
            approvedDate: isApproved ? (repairForm.approvedDate || now) : null,
            rejectedBy: isRejected ? (repairForm.rejectedBy || userName) : null,
            rejectedDate: isRejected ? (repairForm.rejectedDate || now) : null
        });
        if (success) {
            setIsRepairModalOpen(false);
            setRepairModalAsset(null);
        }
    };

    // Identificar qué conductor recogió/entregó el equipo (tareas de logística, tickets, entregas o notas)
    const getDriverForAsset = useCallback((asset) => {
        if (!asset) return null;

        const assetSerial = String(asset.serial || '').trim().toLowerCase();
        const assetId = String(asset.id || '');
        const assetCase = String(asset.sfdcCase || asset.sfdc_case || '').trim().toLowerCase();

        const resolveName = (val) => {
            if (!val || typeof val !== 'string') return null;
            const cleanVal = val.trim();
            if (!cleanVal) return null;
            if (users && users.length > 0) {
                const u = users.find(user => 
                    String(user.id).toLowerCase() === cleanVal.toLowerCase() || 
                    (user.username && user.username.toLowerCase() === cleanVal.toLowerCase()) ||
                    (user.email && user.email.toLowerCase() === cleanVal.toLowerCase())
                );
                if (u?.name) return u.name;
            }
            return cleanVal;
        };

        // 1. Campo directo en activo
        if (asset.delivered_by || asset.deliveredBy || asset.driver) {
            const d = resolveName(asset.delivered_by || asset.deliveredBy || asset.driver);
            if (d) return d;
        }

        // 2. Búsqueda en logisticsTasks
        if (logisticsTasks && logisticsTasks.length > 0) {
            const matchingTasks = logisticsTasks.filter(task => {
                let taskAssets = task.assets;
                if (typeof taskAssets === 'string') {
                    try { taskAssets = JSON.parse(taskAssets); } catch (e) { taskAssets = []; }
                }
                if (!Array.isArray(taskAssets)) taskAssets = [];

                const assetImei = String(asset.imei || '').trim().toLowerCase();
                const hasAsset = taskAssets.some(item => {
                    if (!item) return false;
                    const itemSerial = String(item.serial || item.sn || item.s_n || '').trim().toLowerCase();
                    const itemImei = String(item.imei || '').trim().toLowerCase();
                    const itemId = String(item.id || item.asset_id || item.assetId || '');
                    const serialOrImeiMatch = (assetSerial && itemSerial && itemSerial === assetSerial) ||
                                              (assetImei && assetImei !== '-' && (itemImei === assetImei || itemSerial === assetImei));
                    return serialOrImeiMatch || (assetId && itemId && itemId === assetId);
                });
                const matchesTicketCase = assetCase && task.caseNumber && task.caseNumber.toLowerCase() === assetCase;
                return hasAsset || matchesTicketCase;
            });

            if (matchingTasks.length > 0) {
                const bestTask = matchingTasks.find(t => t.method === 'Recupero' || t.status === 'Recuperado' || t.status === 'Recibido') || matchingTasks[0];
                const driverVal = bestTask.delivery_person || bestTask.deliveryPerson || bestTask.assigned_to || bestTask.assignedTo;
                const d = resolveName(driverVal);
                if (d) return d;
            }
        }

        // 3. Búsqueda en tickets
        if (tickets && tickets.length > 0) {
            const assetImei = String(asset.imei || '').trim().toLowerCase();
            const matchingTickets = tickets.filter(ticket => {
                let assoc = ticket.associatedCases;
                if (typeof assoc === 'string') {
                    try { assoc = JSON.parse(assoc); } catch (e) { assoc = []; }
                }
                if (!Array.isArray(assoc)) assoc = [];
                const hasAssoc = assoc.some(c => Array.isArray(c?.assets) && c.assets.some(a => {
                    const aSer = String(a?.serial || '').trim().toLowerCase();
                    const aImei = String(a?.imei || '').trim().toLowerCase();
                    return (assetSerial && aSer === assetSerial) || (assetImei && assetImei !== '-' && (aImei === assetImei || aSer === assetImei));
                }));

                let items = Array.isArray(ticket.items) ? ticket.items : (Array.isArray(ticket.assets) ? ticket.assets : []);
                if (typeof items === 'string') {
                    try { items = JSON.parse(items); } catch (e) { items = []; }
                }
                if (!Array.isArray(items)) items = [];
                const hasItem = items.some(i => {
                    const iSer = String(i?.serial || '').trim().toLowerCase();
                    const iImei = String(i?.imei || '').trim().toLowerCase();
                    return (assetSerial && iSer === assetSerial) || (assetImei && assetImei !== '-' && (iImei === assetImei || iSer === assetImei));
                });

                const matchesCase = assetCase && (
                    (ticket.caseNumber && ticket.caseNumber.toLowerCase() === assetCase) || 
                    String(ticket.id).toLowerCase() === assetCase
                );

                return hasAssoc || hasItem || matchesCase;
            });

            if (matchingTickets.length > 0) {
                for (const t of matchingTickets) {
                    const driverVal = t.logistics?.deliveryPerson || t.logistics?.delivery_person || t.delivery_person || t.deliveryPerson || t.assignedTo || t.assigned_driver;
                    const d = resolveName(driverVal);
                    if (d) return d;

                    if (Array.isArray(t.internalNotes)) {
                        for (const note of t.internalNotes) {
                            const noteText = typeof note === 'string' ? note : (note?.text || '');
                            const m = noteText.match(/(?:recibido por conductor|conductor|chofer)\s+([A-Za-zÀ-ÿ\s]{2,30})/i);
                            if (m && m[1]) return m[1].trim();
                        }
                    }
                }
            }
        }

        // 4. Búsqueda en deliveries
        if (deliveries && deliveries.length > 0) {
            const matchingDel = deliveries.find(d => {
                const delSerial = String(d.serial || '').trim().toLowerCase();
                const dAssets = Array.isArray(d.assets) ? d.assets : [];
                return (assetSerial && delSerial === assetSerial) || dAssets.some(a => String(a?.serial || '').trim().toLowerCase() === assetSerial);
            });
            if (matchingDel) {
                const d = resolveName(matchingDel.driver || matchingDel.delivery_person || matchingDel.deliveryPerson);
                if (d) return d;
            }
        }

        // 5. Búsqueda en notas del activo (ej: "[fecha] RECUPERADO ... por Juan Conductor - Asignado a posición...")
        if (asset.notes && typeof asset.notes === 'string') {
            const matchPor = asset.notes.match(/por\s+([A-Za-zÀ-ÿ0-9\s]{2,35}?)(?:\s*-\s*Asignado|\s*-\s*|\s*\.|\s*\(|$|\n)/i);
            if (matchPor && matchPor[1]) {
                const candidate = matchPor[1].trim();
                const lower = candidate.toLowerCase();
                if (!['el', 'la', 'un', 'una', 'usuario', 'almacén', 'almacen', 'revisión', 'revision', 'verificación hw', 'verificacion hw'].includes(lower)) {
                    return candidate;
                }
            }
            const matchConductor = asset.notes.match(/(?:conductor|chofer)[:\s]+([A-Za-zÀ-ÿ0-9\s]{2,35}?)(?:\s+el|\s+-|\.|$|\n)/i);
            if (matchConductor && matchConductor[1]) {
                return matchConductor[1].trim();
            }
        }

        return null;
    }, [logisticsTasks, tickets, deliveries, users]);

    // Obtener la fecha en que el conductor realizó el retiro del equipo (para "Verificacion HW")
    const getPickupDateForAsset = useCallback((asset) => {
        if (!asset) return null;

        const formatPickupDate = (raw) => {
            if (!raw) return null;
            const s = String(raw).trim();
            if (!s || s === 'Pendiente' || s === 'Sin fecha') return null;
            // YYYY-MM-DD (o ISO con T)
            const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
            if (isoMatch) {
                return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
            }
            // DD/MM/YYYY o D/M/YYYY
            const dmyMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
            if (dmyMatch) {
                const dd = dmyMatch[1].padStart(2, '0');
                const mm = dmyMatch[2].padStart(2, '0');
                const yyyy = dmyMatch[3].length === 2 ? `20${dmyMatch[3]}` : dmyMatch[3];
                return `${dd}/${mm}/${yyyy}`;
            }
            const parsed = new Date(s);
            if (!isNaN(parsed.getTime())) {
                const dd = String(parsed.getDate()).padStart(2, '0');
                const mm = String(parsed.getMonth() + 1).padStart(2, '0');
                const yyyy = parsed.getFullYear();
                return `${dd}/${mm}/${yyyy}`;
            }
            return null;
        };

        const assetSerial = String(asset.serial || '').trim().toLowerCase();
        const assetImei = String(asset.imei || '').trim().toLowerCase();
        const assetId = String(asset.id || '');
        const assetCase = String(asset.sfdcCase || asset.sfdc_case || '').trim().toLowerCase();

        // 1. Buscar en logisticsTasks (priorizando tareas de retiro ya entregadas/recuperadas)
        if (logisticsTasks && logisticsTasks.length > 0) {
            const matchingTasks = logisticsTasks.filter(task => {
                let taskAssets = task.assets;
                if (typeof taskAssets === 'string') {
                    try { taskAssets = JSON.parse(taskAssets); } catch (e) { taskAssets = []; }
                }
                if (!Array.isArray(taskAssets)) taskAssets = [];
                const hasAsset = taskAssets.some(item => {
                    if (!item) return false;
                    const itemSerial = String(item.serial || item.sn || item.s_n || '').trim().toLowerCase();
                    const itemImei = String(item.imei || '').trim().toLowerCase();
                    const itemId = String(item.id || item.asset_id || item.assetId || '');
                    const serialOrImeiMatch = (assetSerial && itemSerial && itemSerial === assetSerial) ||
                        (assetImei && assetImei !== '-' && (itemImei === assetImei || itemSerial === assetImei));
                    return serialOrImeiMatch || (assetId && itemId && itemId === assetId);
                });
                const taskCase = String(task.caseNumber || task.case_number || '').trim().toLowerCase();
                const matchesTicketCase = assetCase && taskCase && taskCase === assetCase;
                return hasAsset || matchesTicketCase;
            });

            if (matchingTasks.length > 0) {
                const isRecoveryTask = (t) => {
                    const subj = String(t.subject || '').toLowerCase();
                    const ct = String(t.caseType || t.case_type || '').toLowerCase();
                    return ct === 'recoleccion' || /collection|recupero|retiro|baja|offboarding/.test(subj);
                };
                const isDoneTask = (t) => ['Entregado', 'Finalizado', 'Recuperado', 'Recibido'].includes(t.status);
                const bestTask =
                    matchingTasks.find(t => isRecoveryTask(t) && isDoneTask(t)) ||
                    matchingTasks.find(t => isDoneTask(t)) ||
                    matchingTasks.find(t => isRecoveryTask(t)) ||
                    matchingTasks[0];

                const di = bestTask.deliveryInfo || bestTask.delivery_info || {};
                const taskDate = formatPickupDate(di.deliveredDate || di.deliveredAt || bestTask.date);
                if (taskDate) return taskDate;
            }
        }

        // 2. Buscar en notas del activo (ej: "[14/12/2026] RECUPERADO (Ingresado a Verificación HW)...")
        if (asset.notes && typeof asset.notes === 'string') {
            const noteMatch = asset.notes.match(/\[([^\]]+)\]\s*(?:[^\n]*?(?:RECUPERADO|RETIRADO|Verificaci[oó]n HW))/i);
            if (noteMatch && noteMatch[1]) {
                const d = formatPickupDate(noteMatch[1]);
                if (d) return d;
            }
        }

        // 3. Buscar en tickets asociados
        if (tickets && tickets.length > 0) {
            const matchingTicket = tickets.find(ticket => {
                let assoc = ticket.associatedCases;
                if (typeof assoc === 'string') {
                    try { assoc = JSON.parse(assoc); } catch (e) { assoc = []; }
                }
                if (!Array.isArray(assoc)) assoc = [];
                const hasAssoc = assoc.some(c => Array.isArray(c?.assets) && c.assets.some(a => {
                    const aSer = String(a?.serial || '').trim().toLowerCase();
                    const aImei = String(a?.imei || '').trim().toLowerCase();
                    return (assetSerial && aSer === assetSerial) || (assetImei && assetImei !== '-' && (aImei === assetImei || aSer === assetImei));
                }));
                const matchesCase = assetCase && (
                    (ticket.caseNumber && ticket.caseNumber.toLowerCase() === assetCase) ||
                    (ticket.salesforceCase && String(ticket.salesforceCase).toLowerCase() === assetCase) ||
                    String(ticket.id).toLowerCase() === assetCase
                );
                return hasAssoc || matchesCase;
            });
            if (matchingTicket) {
                const tDate = formatPickupDate(
                    matchingTicket.deliveryCompletedDate ||
                    matchingTicket.deliveryDetails?.deliveredDate ||
                    matchingTicket.deliveryDetails?.deliveredAt ||
                    matchingTicket.logistics?.deliveryInfo?.deliveredDate ||
                    matchingTicket.logistics?.date
                );
                if (tDate) return tDate;
            }
        }

        // 4. Buscar en deliveries
        if (deliveries && deliveries.length > 0) {
            const matchingDel = deliveries.find(d => {
                const delSerial = String(d.serial || '').trim().toLowerCase();
                const dAssets = Array.isArray(d.assets) ? d.assets : [];
                return (assetSerial && delSerial === assetSerial) || dAssets.some(a => String(a?.serial || '').trim().toLowerCase() === assetSerial);
            });
            if (matchingDel) {
                const dDate = formatPickupDate(matchingDel.deliveredDate || matchingDel.date || matchingDel.created_at);
                if (dDate) return dDate;
            }
        }

        return null;
    }, [logisticsTasks, tickets, deliveries]);

    const handleOpenEditAsset = (assetToEdit) => {
        if (!assetToEdit) return;
        setEditingAssetObj(assetToEdit);
        setEditAssetNewNote('');
        const parsedPhotos = parseAssetPhotoUrls(assetToEdit.photoUrl, assetToEdit.photoUrls);
        const cleanRawNotes = (assetToEdit.notes || '')
            .replace(/\[CON CARGADOR\]\s*\n?/gi, '')
            .replace(/\[BORRADO DE FABRICA\]\s*\n?/gi, '')
            .trim();
        setEditAssetForm({
            id: assetToEdit.id,
            name: assetToEdit.name || assetToEdit.model || assetToEdit.type || '',
            model: assetToEdit.model || assetToEdit.name || '',
            type: assetToEdit.type || 'Laptop',
            serial: assetToEdit.serial || '',
            status: assetToEdit.status || 'Disponible',
            assignee: assetToEdit.assignee || 'Almacén',
            country: assetToEdit.country || 'Argentina',
            date: assetToEdit.date ? String(assetToEdit.date).substring(0, 10) : new Date().toISOString().substring(0, 10),
            vendor: assetToEdit.vendor || 'Other',
            purchaseOrder: assetToEdit.purchaseOrder || assetToEdit.po || '',
            oem: assetToEdit.oem || '',
            sfdcCase: assetToEdit.sfdcCase || assetToEdit.case || '',
            imei: assetToEdit.imei || '-',
            imei2: assetToEdit.imei2 || '',
            modelNumber: assetToEdit.modelNumber || assetToEdit.model_number || '',
            partNumber: assetToEdit.partNumber || assetToEdit.part_number || '',
            hardwareSpec: assetToEdit.hardwareSpec || '',
            notes: cleanRawNotes,
            photoUrl: parsedPhotos[0] || null,
            photoUrls: parsedPhotos,
            hasCharger: Boolean(assetToEdit.hasCharger || /\[CON CARGADOR\]/i.test(assetToEdit.notes || '')),
            isFactoryReset: Boolean(assetToEdit.isFactoryReset || /\[BORRADO DE FABRICA\]/i.test(assetToEdit.notes || ''))
        });

        const currentRep = assetRepairs[assetToEdit.id] || (assetToEdit.serial ? assetRepairs[assetToEdit.serial] : null) || {};
        const statusInfo = getRepairApprovalStatus(currentRep);
        setRepairForm({
            company: currentRep.company || (assetToEdit.vendor && assetToEdit.vendor !== 'Other' ? assetToEdit.vendor : ''),
            issueDescription: currentRep.issueDescription || '',
            vendorReview: currentRep.vendorReview || '',
            repairCost: currentRep.repairCost !== undefined ? String(currentRep.repairCost) : '',
            repairCurrency: currentRep.repairCurrency || 'USD',
            additionalCost: currentRep.additionalCost !== undefined ? String(currentRep.additionalCost) : '',
            additionalCurrency: currentRep.additionalCurrency || 'USD',
            approvalStatus: statusInfo.status,
            isApproved: statusInfo.isApproved,
            approvedBy: currentRep.approvedBy || null,
            approvedDate: currentRep.approvedDate || null,
            rejectedBy: currentRep.rejectedBy || null,
            rejectedDate: currentRep.rejectedDate || null,
            notes: currentRep.notes || ''
        });

        setIsEditAssetModalOpen(true);
    };

    const handleSaveEditAsset = async (e) => {
        e.preventDefault();
        const targetAssetObj = editingAssetObj || (editAssetForm?.id ? assets.find(a => a.id === editAssetForm.id) : null) || (editAssetForm?.serial ? assets.find(a => (a.serial || '').toLowerCase() === editAssetForm.serial.toLowerCase()) : null);
        if (!targetAssetObj) {
            alert('Error: No se pudo identificar el activo a modificar.');
            return;
        }

        const isNoDevuelto = editAssetForm.status === 'No Devuelto' || editAssetForm.status?.startsWith('No Devuelto');

        if (isNoDevuelto) {
            const targetUser = (targetAssetObj.assignee && targetAssetObj.assignee !== 'Almacén')
                ? targetAssetObj.assignee
                : (editAssetForm.assignee && editAssetForm.assignee !== 'Almacén' ? editAssetForm.assignee : 'el usuario');

            const confirmDelete = window.confirm(
                `⚠️ AVISO IMPORTANTE:\n\n` +
                `Al cambiar el estado a "No Devuelto", este activo será borrado del inventario y solo quedará un registro en el caso asociado indicando que el dispositivo NO fue devuelto por parte del usuario: ${targetUser}.\n\n` +
                `¿Deseas continuar?`
            );

            if (!confirmDelete) {
                return;
            }

            try {
                setIsSavingAsset(true);
                const nowFormatted = new Date().toLocaleString();
                const updatedBy = currentUser?.name || 'Administrador';

                // Buscar caso / ticket asociado
                const targetCaseNum = targetAssetObj.sfdcCase || editAssetForm.sfdcCase;
                const targetSerial = (targetAssetObj.serial || editAssetForm.serial || '').trim().toLowerCase();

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
                    const noteText = `[${nowFormatted}] ⚠️ DISPOSITIVO NO DEVUELTO: El equipo ${targetAssetObj.name || targetAssetObj.model || 'Dispositivo'} (S/N: ${targetAssetObj.serial}) fue marcado como "No Devuelto" y borrado del inventario. El dispositivo NO fue devuelto por parte del usuario: ${targetUser}. (Registrado por: ${updatedBy})`;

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

                if (deleteAsset) {
                    await deleteAsset(targetAssetObj.id);
                }

                setIsEditAssetModalOpen(false);
                setEditingAssetObj(null);
                alert(matchingTicket
                    ? `El activo fue borrado del inventario. Se registró la constancia en el caso #${matchingTicket.caseNumber || matchingTicket.id} indicando que no fue devuelto por ${targetUser}.`
                    : `El activo fue borrado del inventario.`
                );
                return;
            } catch (err) {
                console.error('Error al procesar activo no devuelto en almacén:', err);
                alert('Error al procesar el cambio: ' + (err.message || 'Error desconocido'));
                return;
            } finally {
                setIsSavingAsset(false);
            }
        }

        try {
            setIsSavingAsset(true);
            const now = new Date().toISOString();
            const updatedBy = currentUser?.name || 'Administrador';

            let finalNotes = editAssetForm.notes || '';
            if (editAssetNewNote.trim()) {
                const existingEntries = parseAssetNoteEntries(finalNotes);
                finalNotes = serializeAssetNoteEntries([
                    ...existingEntries,
                    { date: formatTodayShort(), text: editAssetNewNote.trim() }
                ]);
            }

            await updateAsset(targetAssetObj.id, {
                name: (editAssetForm.name || editAssetForm.model || '').trim(),
                model: (editAssetForm.name || editAssetForm.model || '').trim(),
                type: editAssetForm.type,
                serial: editAssetForm.serial.trim(),
                status: editAssetForm.status,
                assignee: editAssetForm.assignee.trim() || 'Almacén',
                country: editAssetForm.country,
                date: editAssetForm.date,
                vendor: editAssetForm.vendor,
                purchaseOrder: editAssetForm.purchaseOrder.trim(),
                oem: editAssetForm.oem.trim(),
                sfdcCase: editAssetForm.sfdcCase.trim(),
                imei: editAssetForm.imei.trim(),
                imei2: editAssetForm.imei2.trim(),
                modelNumber: editAssetForm.modelNumber.trim(),
                model_number: editAssetForm.modelNumber.trim(),
                partNumber: editAssetForm.partNumber.trim(),
                part_number: editAssetForm.partNumber.trim(),
                hardwareSpec: editAssetForm.hardwareSpec.trim(),
                notes: finalNotes,
                photoUrls: editAssetForm.photoUrls || [],
                photoUrl: (editAssetForm.photoUrls && editAssetForm.photoUrls[0]) || editAssetForm.photoUrl || null,
                hasCharger: (editAssetForm.status === 'Recuperado' || editAssetForm.status === 'Bloqueado') ? Boolean(editAssetForm.hasCharger) : false,
                isFactoryReset: editAssetForm.status === 'Recuperado' ? Boolean(editAssetForm.isFactoryReset) : false,
                dateLastUpdate: now,
                updatedBy: updatedBy,
                lastAssetCheck: now
            });
            setEditAssetNewNote('');

            if (updateAssetRepair && (repairForm.company || repairForm.repairCost || repairForm.additionalCost || repairForm.issueDescription || repairForm.vendorReview || repairForm.approvalStatus !== 'pending' || repairForm.isApproved || (targetAssetObj.locationId || '').toUpperCase().startsWith('DEP-Z') || editAssetForm.status === 'En Reparación')) {
                const calc = calculateRepairTotals(repairForm);
                const isApproved = repairForm.approvalStatus === 'approved';
                const isRejected = repairForm.approvalStatus === 'rejected';
                const userName = currentUser?.name || 'Administrador';
                const now = new Date().toISOString();

                await updateAssetRepair(targetAssetObj.id, {
                    ...repairForm,
                    exchangeRate: currentExchangeRate,
                    totalCostUSD: calc.totalUSD,
                    totalCostARS: calc.totalARS,
                    totalCost: calc.totalUSD,
                    isApproved: isApproved,
                    approvalStatus: repairForm.approvalStatus,
                    approvedBy: isApproved ? (repairForm.approvedBy || userName) : null,
                    approvedDate: isApproved ? (repairForm.approvedDate || now) : null,
                    rejectedBy: isRejected ? (repairForm.rejectedBy || userName) : null,
                    rejectedDate: isRejected ? (repairForm.rejectedDate || now) : null
                });
            }

            setIsEditAssetModalOpen(false);
            setEditingAssetObj(null);
            alert('Activo actualizado correctamente.');
        } catch (err) {
            console.error('Error actualizando activo:', err);
            alert('Error al actualizar el activo: ' + (err.message || 'Error desconocido'));
        } finally {
            setIsSavingAsset(false);
        }
    };

    // Move All Assets States
    const [isMoveAllModalOpen, setIsMoveAllModalOpen] = useState(false);
    const [movingAllSourceLocation, setMovingAllSourceLocation] = useState(null);
    const [targetAllLocationId, setTargetAllLocationId] = useState('');
    
    // Audit State
    const [auditLocation, setAuditLocation] = useState(null);
    const [scannedAuditAssets, setScannedAuditAssets] = useState([]);
    const [auditSearchQuery, setAuditSearchQuery] = useState('');
    
    // Camera QR Scanner State
    const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);
    
    // Modals
    const [isAddLocationModalOpen, setIsAddLocationModalOpen] = useState(false);
    const [isSavingLocation, setIsSavingLocation] = useState(false);
    const [newLoc, setNewLoc] = useState({ id: '', aisle: '', section: '', level: '' });
    const [isEditLocationModalOpen, setIsEditLocationModalOpen] = useState(false);
    const [isSavingEditLocation, setIsSavingEditLocation] = useState(false);
    const [editLoc, setEditLoc] = useState({ aisle: '', section: '', level: '' });
    const [newLocationType, setNewLocationType] = useState('W');
    const [editLocationType, setEditLocationType] = useState('W');
    const [newLocManufacturer, setNewLocManufacturer] = useState('NINGUNO');
    const [editLocManufacturer, setEditLocManufacturer] = useState('NINGUNO');
    // Depósito-specific state (Repisa A-E, Estante 1-5, Posición 1-5)
    const [depRepisa, setDepRepisa] = useState('A');
    const [depEstante, setDepEstante] = useState('1');
    const [depPosicion, setDepPosicion] = useState('1');
    const [newLocationClient, setNewLocationClient] = useState('');

    useEffect(() => {
        if (countryFilter && countryFilter !== 'Todos') {
            setNewLocationClient(countryFilter);
        } else if (!newLocationClient && entities && entities.length > 0) {
            setNewLocationClient(entities[0].name);
        }
    }, [countryFilter, isAddLocationModalOpen, entities]);
    
    // Rename Group States
    const [isRenameGroupModalOpen, setIsRenameGroupModalOpen] = useState(false);
    const [renameGroupOldName, setRenameGroupOldName] = useState('');
    const [renameGroupType, setRenameGroupType] = useState('W');
    const [renameGroupManufacturer, setRenameGroupManufacturer] = useState('NINGUNO');
    const [renameGroupCategory, setRenameGroupCategory] = useState('');
    const [renameGroupRows, setRenameGroupRows] = useState(5);
    const [renameGroupCols, setRenameGroupCols] = useState(10);
    const [manufacturers, setManufacturers] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('warehouse_manufacturers');
            return saved ? JSON.parse(saved) : ['APPLE', 'DELL', 'HP', 'SAMSUNG'];
        }
        return ['APPLE', 'DELL', 'HP', 'SAMSUNG'];
    });
    const [groupByBrand, setGroupByBrand] = useState(false);
    const [isManageManufacturersOpen, setIsManageManufacturersOpen] = useState(false);
    const [newManufacturerName, setNewManufacturerName] = useState('');

    // Custom Instruction Label (50mm x 25mm) Modal State
    const [isCustomLabelModalOpen, setIsCustomLabelModalOpen] = useState(false);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            localStorage.setItem('warehouse_manufacturers', JSON.stringify(manufacturers));
        }
    }, [manufacturers]);

    // Premium Dashboard Filters
    const [selectedBrand, setSelectedBrand] = useState('ALL');
    const [typeFilter, setTypeFilter] = useState('ALL');
    const [cpuFilter, setCpuFilter] = useState('ALL');
    const [ramFilter, setRamFilter] = useState('ALL');
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [locationSearch, setLocationSearch] = useState('');
    const [modelFilter, setModelFilter] = useState('ALL');   // MBA | MBP | ALL
    const [sizeFilter, setSizeFilter] = useState('ALL');     // 13 | 14 | 15 | 16 | ALL

    // Extract unique CPUs from assets dynamically (filtered by active client/country)
    const uniqueCpus = useMemo(() => {
        const cpuPatterns = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'ULTRA', 'CORE', 'I3', 'I5', 'I7', 'I9'];
        const cpus = new Set();
        assets.forEach(a => {
            if (!isCountryMatch(a.country, countryFilter)) return;
            const combined = `${a.name || ''} ${a.hardwareSpec || ''}`.toUpperCase();
            cpuPatterns.forEach(pattern => {
                const regex = new RegExp(`\\b${pattern}\\b`);
                if (regex.test(combined)) cpus.add(pattern);
            });
        });
        return Array.from(cpus).sort((a, b) => {
            if (a.startsWith('M') && !b.startsWith('M')) return -1;
            if (!a.startsWith('M') && b.startsWith('M')) return 1;
            return a.localeCompare(b);
        });
    }, [assets, countryFilter]);

    // Extract unique RAM sizes dynamically (filtered by active client/country)
    const uniqueRams = useMemo(() => {
        const rams = new Set();
        assets.forEach(a => {
            if (!isCountryMatch(a.country, countryFilter)) return;
            const combined = `${a.name || ''} ${a.hardwareSpec || ''}`.toUpperCase();
            const match = combined.match(/\b(\d+GB)\b/);
            if (match) rams.add(match[1]);
        });
        return Array.from(rams).sort((a, b) => parseInt(a) - parseInt(b));
    }, [assets, countryFilter]);

    // Extract unique phone models (iPhone X, Galaxy S...) dynamically based on typeFilter
    const uniquePhoneModels = useMemo(() => {
        const smartphoneTypes = ['smartphone', 'celular', 'iphone'];
        const phones = assets.filter(a => isCountryMatch(a.country, countryFilter) && smartphoneTypes.includes((a.type || '').toLowerCase()));
        // Get unique model prefixes - first 2-3 words of the name
        const modelSet = new Set();
        phones.forEach(a => {
            const name = (a.name || '').trim();
            if (name) {
                // For iPhones: "iPhone 13", "iPhone 14 Pro", "iPhone 15 Plus" → use first 2 words
                // For Samsung: "Galaxy S23", "Galaxy A53" → use first 2 words
                const words = name.split(/\s+/);
                const modelKey = words.slice(0, 2).join(' ');
                if (modelKey.length > 2) modelSet.add(modelKey);
            }
        });
        return Array.from(modelSet).sort();
    }, [assets, countryFilter]);

    // Helper to normalize IDs for comparison
    const normalizeId = (id) => {
        if (!id) return '';
        let normalized = id.toString().replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
        if (normalized.startsWith('s') && normalized.length > 7) {
            return normalized.substring(1);
        }
        return normalized;
    };

    // Filter assets based on search/filters
    const filteredAssets = useMemo(() => {
        return assets.filter(asset => {
            const hasTextSearch = !!(locationSearch && locationSearch.trim().length > 0);

            // Text Search Evaluation (Matches Serial, IMEI, IMEI2, Name, ID, Location, Notes, Model, Case, etc.)
            let isTextSearchMatch = false;
            let isStrongIdentifierMatch = false; // Exact or close match on Serial or IMEI

            if (hasTextSearch) {
                const searchLower = String(locationSearch).toLowerCase().trim();
                const searchNorm = searchLower.replace(/[^a-z0-9]/g, '');
                const searchWithoutS = (searchNorm.startsWith('s') && searchNorm.length > 7) ? searchNorm.substring(1) : searchNorm;

                const nameLower = String(asset.name || '').toLowerCase();
                const nameMatch = nameLower.includes(searchLower);

                const serialLower = String(asset.serial || asset.sn || asset.s_n || '').toLowerCase();
                const serialNorm = serialLower.replace(/[^a-z0-9]/g, '');
                const serialMatch = serialLower.includes(searchLower) || 
                    (searchNorm.length >= 3 && (serialNorm.includes(searchNorm) || serialNorm.includes(searchWithoutS)));

                const imeiLower = String(asset.imei ?? asset.IMEI ?? '').toLowerCase().trim();
                const imeiNorm = imeiLower.replace(/[^a-z0-9]/g, '');
                const imeiMatch = imeiLower !== '-' && imeiLower.length > 0 && 
                    (imeiLower.includes(searchLower) || (searchNorm.length >= 3 && imeiNorm.includes(searchNorm)));

                const imei2Lower = String(asset.imei2 ?? asset.imei_2 ?? asset.IMEI2 ?? '').toLowerCase().trim();
                const imei2Norm = imei2Lower.replace(/[^a-z0-9]/g, '');
                const imei2Match = imei2Lower !== '-' && imei2Lower.length > 0 && 
                    (imei2Lower.includes(searchLower) || (searchNorm.length >= 3 && imei2Norm.includes(searchNorm)));

                const idLower = String(asset.id || '').toLowerCase();
                const idMatch = idLower.includes(searchLower) || (searchNorm.length >= 3 && idLower.replace(/[^a-z0-9]/g, '').includes(searchNorm));

                const locLower = String(asset.locationId || asset.location_id || '').toLowerCase();
                const locMatch = locLower.includes(searchLower);

                const notesLower = String(asset.notes || '').toLowerCase();
                const notesNorm = notesLower.replace(/[^a-z0-9]/g, '');
                const notesMatch = notesLower.includes(searchLower) || (searchNorm.length >= 5 && notesNorm.includes(searchNorm));

                const hwLower = String(asset.hardwareSpec || asset.hardware_spec || '').toLowerCase();
                const modelNumLower = String(asset.modelNumber || asset.model_number || '').toLowerCase();
                const partNumLower = String(asset.partNumber || asset.part_number || '').toLowerCase();
                const caseLower = String(asset.sfdcCase || asset.sfdc_case || '').toLowerCase();
                const codLower = String(asset.cod || '').toLowerCase();
                const otherFieldsMatch = hwLower.includes(searchLower) || 
                    modelNumLower.includes(searchLower) || 
                    partNumLower.includes(searchLower) || 
                    caseLower.includes(searchLower) || 
                    codLower.includes(searchLower);

                let anyFieldMatch = false;
                if (!nameMatch && !serialMatch && !imeiMatch && !imei2Match && !idMatch && !locMatch && !notesMatch && !otherFieldsMatch) {
                    for (const key of Object.keys(asset)) {
                        const val = asset[key];
                        if (val && typeof val !== 'object') {
                            const valStr = String(val).toLowerCase();
                            if (valStr.includes(searchLower) || (searchNorm.length >= 5 && valStr.replace(/[^a-z0-9]/g, '').includes(searchNorm))) {
                                anyFieldMatch = true;
                                break;
                            }
                        }
                    }
                }

                isTextSearchMatch = nameMatch || serialMatch || imeiMatch || imei2Match || idMatch || locMatch || notesMatch || otherFieldsMatch || anyFieldMatch;
                isStrongIdentifierMatch = serialMatch || imeiMatch || imei2Match;

                if (!isTextSearchMatch) return false;
            }

            // Country Filter (bypassed if user is searching specifically by a Serial or IMEI)
            if (!isStrongIdentifierMatch && countryFilter !== 'Todos') {
                if (!isCountryMatch(asset.country, countryFilter)) return false;
            }
            
            // Brand filters
            if (!isStrongIdentifierMatch && selectedBrand !== 'ALL') {
                const oem = (asset.oem || '').toUpperCase();
                const nameUpper = (asset.name || '').toUpperCase();
                const typeUpper = (asset.type || '').toUpperCase();
                if (selectedBrand === 'WINDOWS') {
                    if (oem === 'APPLE' || nameUpper.includes('IPHONE') || nameUpper.includes('MACBOOK') || nameUpper.startsWith('MBA') || nameUpper.startsWith('MBP')) return false;
                } else if (selectedBrand === 'MANTENIMIENTO') {
                    if (!['Mantenimiento', 'Dañado'].includes(asset.status)) return false;
                } else if (selectedBrand === 'APPLE') {
                    const isApple = oem === 'APPLE' || nameUpper.includes('IPHONE') || nameUpper.includes('MACBOOK') || typeUpper.includes('IPHONE') || nameUpper.startsWith('MBA') || nameUpper.startsWith('MBP');
                    if (!isApple) return false;
                } else {
                    if (oem !== selectedBrand.toUpperCase()) return false;
                }
            }

            // Type Filter
            if (!isStrongIdentifierMatch && typeFilter !== 'ALL') {
                const assetType = (asset.type || '').toLowerCase();
                const filterLower = typeFilter.toLowerCase();
                if (assetType !== filterLower) {
                    if (filterLower === 'laptop' && (assetType === 'notebook' || assetType === 'macbook')) {
                        // Accept synonyms
                    } else if (filterLower === 'smartphone' && (assetType === 'celular' || assetType === 'iphone')) {
                        // Accept synonyms
                    } else {
                        return false;
                    }
                }
            }

            // CPU Filter
            if (!isStrongIdentifierMatch && cpuFilter !== 'ALL') {
                const searchTxt = (asset.name || '') + ' ' + (asset.hardwareSpec || '');
                if (!searchTxt.toLowerCase().includes(cpuFilter.toLowerCase())) return false;
            }

            // RAM Filter
            if (!isStrongIdentifierMatch && ramFilter !== 'ALL') {
                const searchTxt = (asset.name || '') + ' ' + (asset.hardwareSpec || '');
                if (!searchTxt.toLowerCase().includes(ramFilter.toLowerCase())) return false;
            }

            // Status Filter
            if (!isStrongIdentifierMatch && statusFilter !== 'ALL') {
                const normStatus = (asset.status || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                const normFilter = statusFilter.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                if (normFilter.includes('REPARACION')) {
                    const normAssignee = (asset.assignee || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                    if (!normStatus.includes('REPARACION') && !normAssignee.includes('REPARACION')) return false;
                } else if (normStatus !== normFilter && asset.status !== statusFilter) {
                    return false;
                }
            }

            // Model Filter (MBA / MBP / iPhone models)
            if (!isStrongIdentifierMatch && modelFilter !== 'ALL') {
                const nameUpper = (asset.name || '').toUpperCase();
                const specUpper = (asset.hardwareSpec || '').toUpperCase();
                const modelNumUpper = (asset.modelNumber || '').toUpperCase();
                const modelUpper = (asset.model || '').toUpperCase();
                const filterUpper = modelFilter.toUpperCase();
                const combined = `${nameUpper} ${specUpper} ${modelNumUpper} ${modelUpper}`;
                
                // For laptop models use startsWith (MBA, MBP), for phones use includes
                const isLaptopModel = modelFilter === 'MBA' || modelFilter === 'MBP' || modelFilter.startsWith('Dell') || modelFilter.startsWith('HP');
                if (isLaptopModel) {
                    if (!nameUpper.startsWith(filterUpper) && !combined.includes(filterUpper)) return false;
                } else {
                    if (!combined.includes(filterUpper)) return false;
                }
            }

            // Size Filter (13 / 14 / 15 / 16 pulgadas)
            if (!isStrongIdentifierMatch && sizeFilter !== 'ALL') {
                const nameLower = (asset.name || '').toLowerCase();
                // Match " 13 " or "13"" patterns like "MBA 13 M4"
                const sizePattern = new RegExp(`\\b${sizeFilter}\\b`);
                if (!sizePattern.test(nameLower)) return false;
            }

            return true;
        });
    }, [assets, countryFilter, selectedBrand, typeFilter, cpuFilter, ramFilter, statusFilter, locationSearch, modelFilter, sizeFilter]);
    // DEBUG: Analyze passing assets for APPLE+Smartphone mismatch
    const debugFilterInfo = useMemo(() => {
        if (selectedBrand !== 'APPLE' || typeFilter !== 'Smartphone') return null;
        const typeGroups = {};
        filteredAssets.forEach(a => {
            const t = a.type || '(empty)';
            typeGroups[t] = (typeGroups[t] || 0) + 1;
        });
        console.warn('[WAREHOUSE DEBUG] APPLE+Smartphone filtered assets:', filteredAssets.length, 'by type:', typeGroups);
        console.warn('[WAREHOUSE DEBUG] Sample names:', filteredAssets.slice(0, 5).map(a => a.name + ' | type:' + a.type + ' | oem:' + a.oem));
        return typeGroups;
    }, [filteredAssets, selectedBrand, typeFilter]);


    // Compute set of highlighted locationIds (when any search/filter is active)
    const hasActiveSearch = useMemo(() => {
        return selectedBrand !== 'ALL' || typeFilter !== 'ALL' || cpuFilter !== 'ALL' || ramFilter !== 'ALL' || statusFilter !== 'ALL' || locationSearch !== '' || modelFilter !== 'ALL' || sizeFilter !== 'ALL';
    }, [selectedBrand, typeFilter, cpuFilter, ramFilter, statusFilter, locationSearch, modelFilter, sizeFilter]);

    const highlightedLocationIds = useMemo(() => {
        if (!hasActiveSearch) return new Set();
        const ids = new Set();
        filteredAssets.forEach(a => { 
            if (a.locationId) {
                ids.add(a.locationId);
                ids.add(a.locationId.toUpperCase().trim());
                const parsedDep = parseDepLocation(a.locationId);
                if (parsedDep) {
                    ids.add(parsedDep.canonicalLocId);
                }
            }
        });
        return ids;
    }, [filteredAssets, hasActiveSearch]);

    // Auto-normalize any DEP-* asset locationId that has hyphens inside the repisa code (e.g. DEP-A-A-5-1 -> DEP-AA-5-1)
    const normalizedDepAssetsRef = useRef(new Set());
    useEffect(() => {
        if (!assets || assets.length === 0) return;
        const toFix = assets.filter(a => {
            if (!a.locationId || normalizedDepAssetsRef.current.has(a.id)) return false;
            const parsed = parseDepLocation(a.locationId);
            if (!parsed) return false;
            const currentClean = String(a.locationId).split('__')[0].trim().toUpperCase();
            return currentClean !== parsed.canonicalLocId;
        });
        if (toFix.length === 0) return;
        toFix.forEach(a => normalizedDepAssetsRef.current.add(a.id));
        (async () => {
            for (const a of toFix) {
                const parsed = parseDepLocation(a.locationId);
                if (parsed) {
                    await mapAssetToLocation(a.id, parsed.canonicalLocId);
                }
            }
        })();
    }, [assets]);

    // Automatically smooth-scroll to the highlighted slot during search
    useEffect(() => {
        if (hasActiveSearch && highlightedLocationIds.size > 0) {
            const timer = setTimeout(() => {
                const el = document.querySelector('.blink-highlight') || document.querySelector('[data-highlighted="true"]');
                if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
            }, 300);
            return () => clearTimeout(timer);
        }
    }, [hasActiveSearch, highlightedLocationIds]);

    // Assets that match filter AND are physically located in the warehouse
    const warehouseFilteredAssets = useMemo(() => {
        return filteredAssets.filter(a => !!a.locationId);
    }, [filteredAssets]);


    // Group locations by aisle, filtered by country
    const groupedLocations = useMemo(() => {
        const groups = {};
        const filtered = warehouseLocations.filter(loc => 
            isCountryMatch(loc.country, countryFilter)
        );
        filtered.forEach(loc => {
            const aisleKey = isLocDep(loc.aisle) ? normalizeDepAisle(loc.aisle) : loc.aisle;
            if (!groups[aisleKey]) groups[aisleKey] = [];
            groups[aisleKey].push(loc);
        });
        // Include any DEP-* slot referenced by assets of this client so they always render on the shelf grid
        assets.forEach(a => {
            if (!isCountryMatch(a.country, countryFilter) || !a.locationId) return;
            const parsed = parseDepLocation(a.locationId);
            if (parsed) {
                if (!groups[parsed.canonicalAisle]) groups[parsed.canonicalAisle] = [];
                if (!groups[parsed.canonicalAisle].some(l => isSameWarehouseLocation(l.id, parsed.canonicalLocId))) {
                    groups[parsed.canonicalAisle].push({
                        id: parsed.canonicalLocId,
                        aisle: parsed.canonicalAisle,
                        section: parsed.estante,
                        level: parsed.pos,
                        country: a.country || countryFilter
                    });
                }
            }
        });
        return groups;
    }, [warehouseLocations, assets, countryFilter]);

    // Track visual sorting of group aisles
    const [groupOrder, setGroupOrder] = useState([]);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem(`warehouse_group_order_${countryFilter}`);
            const availableAisles = Object.keys(groupedLocations);
            if (saved) {
                try {
                    const parsed = JSON.parse(saved);
                    const existing = parsed.filter(a => availableAisles.includes(a));
                    const added = availableAisles.filter(a => !existing.includes(a));
                    setGroupOrder([...existing, ...added]);
                } catch (e) {
                    setGroupOrder(availableAisles.sort());
                }
            } else {
                setGroupOrder(availableAisles.sort());
            }
        }
    }, [groupedLocations, countryFilter]);

    // Sorted Grouped Locations, filtered by active filters
    const sortedGroupedLocations = useMemo(() => {
        const entries = Object.entries(groupedLocations);
        const hasActiveFilter = selectedBrand !== 'ALL' || cpuFilter !== 'ALL' || ramFilter !== 'ALL' || statusFilter !== 'ALL' || locationSearch !== '' || modelFilter !== 'ALL' || sizeFilter !== 'ALL';

        const filteredEntries = entries.map(([aisle, locations]) => {
            const matchingLocs = locations.filter(loc => {
                const locAssets = assets.filter(a => isCountryMatch(a.country, countryFilter) && isSameWarehouseLocation(a.locationId, loc.id));
                if (locationSearch) {
                    const searchLower = locationSearch.toLowerCase();
                    const locIdMatch = String(loc.id || '').toLowerCase().includes(searchLower);
                    const hasMatchingAsset = locAssets.some(a => filteredAssets.some(fa => fa.id === a.id));
                    return locIdMatch || hasMatchingAsset;
                }
                if (!hasActiveFilter) return true;
                return locAssets.some(a => filteredAssets.some(fa => fa.id === a.id));
            });
            return [aisle, matchingLocs];
        }).filter(([_, locations]) => locations.length > 0);

        filteredEntries.sort(([aisleA], [aisleB]) => {
            const idxA = groupOrder.indexOf(aisleA);
            const idxB = groupOrder.indexOf(aisleB);
            if (idxA === -1 && idxB === -1) return aisleA.localeCompare(aisleB);
            if (idxA === -1) return 1;
            if (idxB === -1) return -1;
            return idxA - idxB;
        });
        return filteredEntries;
    }, [groupedLocations, groupOrder, filteredAssets, selectedBrand, cpuFilter, ramFilter, statusFilter, locationSearch, assets, countryFilter]);

    // Split between Location W, H and DEPÓSITO
    const locationsW = useMemo(() => {
        return sortedGroupedLocations.filter(([aisle]) => !isLocH(aisle) && !isLocDep(aisle) && !isLocCaja(aisle));
    }, [sortedGroupedLocations]);

    const locationsH = useMemo(() => {
        return sortedGroupedLocations.filter(([aisle]) => isLocH(aisle));
    }, [sortedGroupedLocations]);

    const locationsD = useMemo(() => {
        // Sort DEP aisles by repisa letter (A→E), then by natural estante/posición
        const deps = sortedGroupedLocations.filter(([aisle]) => isLocDep(aisle));
        return deps.sort(([a], [b]) => a.localeCompare(b));
    }, [sortedGroupedLocations]);

    // Stats calculations
    const totalAssetsW = useMemo(() => {
        return assets.filter(a => {
            if (!isCountryMatch(a.country, countryFilter)) return false;
            if (!a.locationId) return false;
            const loc = warehouseLocations.find(l => l.id === a.locationId);
            return loc && !isLocH(loc.aisle) && !isLocDep(loc.aisle) && !isLocCaja(loc.aisle);
        }).length;
    }, [assets, warehouseLocations, countryFilter]);

    const totalAssetsH = useMemo(() => {
        return assets.filter(a => {
            if (!isCountryMatch(a.country, countryFilter)) return false;
            if (!a.locationId) return false;
            const loc = warehouseLocations.find(l => l.id === a.locationId);
            return loc && isLocH(loc.aisle);
        }).length;
    }, [assets, warehouseLocations, countryFilter]);

    const totalAssetsDep = useMemo(() => {
        return assets.filter(a => {
            if (!isCountryMatch(a.country, countryFilter)) return false;
            if (!a.locationId) return false;
            if (parseDepLocation(a.locationId)) return true;
            const loc = warehouseLocations.find(l => l.id === a.locationId);
            return loc && isLocDep(loc.aisle);
        }).length;
    }, [assets, warehouseLocations, countryFilter]);

    const statusCounts = useMemo(() => {
        const filtered = assets.filter(a => {
            if (!isCountryMatch(a.country, countryFilter)) return false;
            return !!a.locationId;
        });
        const nuevos = filtered.filter(a => (a.status || '').toUpperCase() === 'NUEVO').length;
        const reparacion = filtered.filter(a => {
            const s = (a.status || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            const asg = (a.assignee || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            return s.includes('REPARACION') || asg.includes('REPARACION');
        }).length;
        const eol = filtered.filter(a => {
            const s = (a.status || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            const asg = (a.assignee || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            if (s.includes('REPARACION') || asg.includes('REPARACION')) return false;
            return s.includes('DANADO') || s.includes('MANTENIMIENTO') || s.includes('EOL');
        }).length;
        const actualTotal = filtered.length;
        const reutilizados = Math.max(0, actualTotal - nuevos - reparacion - eol);
        return { nuevos, reutilizados, reparacion, eol, total: actualTotal || 1, actualTotal };
    }, [assets, countryFilter]);

    const targetLocationsGrouped = useMemo(() => {
        const groups = {};
        const filtered = warehouseLocations.filter(loc => 
            isCountryMatch(loc.country, countryFilter)
        );
        filtered.forEach(loc => {
            if (!groups[loc.aisle]) groups[loc.aisle] = [];
            groups[loc.aisle].push(loc);
        });
        Object.keys(groups).forEach(aisle => {
            groups[aisle].sort((a, b) => {
                if (a.section !== b.section) return String(a.section).localeCompare(String(b.section));
                return String(a.level).localeCompare(String(b.level));
            });
        });
        return groups;
    }, [warehouseLocations, countryFilter]);

    const moveGroup = (aisle, direction) => {
        if (isLocDep(aisle)) return; // DEP aisles are always sorted A→E automatically
        const isH = isLocH(aisle);
        const sameTypeAisles = groupOrder.filter(a => !isLocDep(a) && isLocH(a) === isH);
        const idxInType = sameTypeAisles.indexOf(aisle);
        if (idxInType === -1) return;
        
        let swapWithAisle = null;
        if (direction === 'up' && idxInType > 0) {
            swapWithAisle = sameTypeAisles[idxInType - 1];
        } else if (direction === 'down' && idxInType < sameTypeAisles.length - 1) {
            swapWithAisle = sameTypeAisles[idxInType + 1];
        }
        
        if (!swapWithAisle) return;
        
        const newOrder = [...groupOrder];
        const idxA = newOrder.indexOf(aisle);
        const idxB = newOrder.indexOf(swapWithAisle);
        if (idxA !== -1 && idxB !== -1) {
            newOrder[idxA] = swapWithAisle;
            newOrder[idxB] = aisle;
            setGroupOrder(newOrder);
            localStorage.setItem(`warehouse_group_order_${countryFilter}`, JSON.stringify(newOrder));
        }
    };

    const sortGroupsAlphabetically = (isH) => {
        const sameTypeAisles = groupOrder.filter(a => !isLocDep(a) && isLocH(a) === isH);
        const sorted = [...sameTypeAisles].sort((a, b) => a.localeCompare(b));
        
        const newOrder = [...groupOrder];
        let sortedIdx = 0;
        for (let i = 0; i < newOrder.length; i++) {
            if (!isLocDep(newOrder[i]) && isLocH(newOrder[i]) === isH) {
                newOrder[i] = sorted[sortedIdx];
                sortedIdx++;
            }
        }
        setGroupOrder(newOrder);
        localStorage.setItem(`warehouse_group_order_${countryFilter}`, JSON.stringify(newOrder));
    };

    const toggleScanMode = useCallback(() => {
        setIsMappingMode(prev => {
            const nextMode = !prev;
            if (nextMode) {
                setIsAuditMode(false);
                setMappingStep(1);
                setScannedAsset(null);
            }
            return nextMode;
        });
    }, []);

    useEffect(() => {
        let buffer = '';
        let lastKeyTime = Date.now();

        const handleGlobalKeyDown = (e) => {
            if (e.ctrlKey || e.altKey || e.metaKey) return;

            const now = Date.now();
            if (now - lastKeyTime > 2000) {
                buffer = '';
            }
            lastKeyTime = now;

            if (e.key.length === 1) {
                buffer += e.key;
            }

            if (buffer.length > 50) {
                buffer = buffer.slice(-50);
            }

            const normalizedBuffer = buffer.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
            if (normalizedBuffer.endsWith('CMDTOGGLESCAN')) {
                toggleScanMode();
                buffer = '';
                
                if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) {
                    setTimeout(() => {
                        const valNorm = document.activeElement.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
                        if (valNorm.includes('CMDTOGGLESCAN')) {
                            document.activeElement.value = '';
                        }
                        setSearchQuery('');
                    }, 10);
                }
            }
        };

        window.addEventListener('keydown', handleGlobalKeyDown);
        return () => window.removeEventListener('keydown', handleGlobalKeyDown);
    }, [toggleScanMode]);

    const handlePrintControlBarcode = () => {
        try {
            const command = "CMDTOGGLESCAN";
            const canvas = document.createElement('canvas');
            JsBarcode(canvas, command, {
                format: "CODE128",
                displayValue: false,
                margin: 5,
                height: 50,
                width: 2.0
            });
            const barcodeDataUrl = canvas.toDataURL("image/png");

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
                            @page { size: 50mm 25mm; margin: 0; }
                            * { box-sizing: border-box; -webkit-print-color-adjust: exact; }
                            html, body { width: 50mm; height: 25mm; margin: 0; padding: 0; background: #fff; overflow: hidden; }
                            .label-container {
                                width: 50mm;
                                height: 25mm;
                                padding: 1.5mm 3mm;
                                display: flex;
                                flex-direction: column;
                                justify-content: space-between;
                                align-items: center;
                                font-family: sans-serif;
                            }
                            .cmd-title { 
                                font-size: 6pt; 
                                font-weight: 800; 
                                color: #2563eb; 
                                text-transform: uppercase; 
                                letter-spacing: 0.05em;
                                text-align: center;
                            }
                            .barcode-img { width: 95%; height: 11mm; object-fit: fill; margin: 0.5mm 0; }
                            .cmd-text {
                                font-size: 6pt;
                                font-weight: 700;
                                color: #000;
                                letter-spacing: 0.1em;
                            }
                            .cmd-footer { font-size: 4.5pt; opacity: 0.5; font-weight: 600; text-align: center; width: 100%; }
                        </style>
                    </head>
                    <body>
                        <div class="label-container">
                            <div class="cmd-title">CÓDIGO DE CONTROL: MODO ESCANEO</div>
                            <img src="${barcodeDataUrl}" class="barcode-img" />
                            <div class="cmd-text">${command}</div>
                            <div class="cmd-footer">AssetFlow WMS - Escanear para alternar modo</div>
                        </div>
                        <script>
                            window.onload = () => {
                                window.print();
                                setTimeout(() => window.close(), 500);
                            };
                        </script>
                    </body>
                </html>
            `;

            const doc = iframe.contentWindow.document;
            doc.open();
            doc.write(content);
            doc.close();
        } catch (err) {
            console.error('Print error:', err);
            alert('Error al generar etiqueta de control');
        }
    };

    const handleScanAsset = (e) => {
        e.preventDefault();
        const val = searchQuery.trim().toUpperCase();
        if (val.replace(/[^A-Z0-9]/g, '') === 'CMDTOGGLESCAN') {
            toggleScanMode();
            setSearchQuery('');
            return;
        }
        const searchNorm = normalizeId(searchQuery);
        const asset = assets.find(a => 
            normalizeId(a.id) === searchNorm || 
            normalizeId(a.serial) === searchNorm ||
            (a.imei && a.imei !== '-' && normalizeId(a.imei) === searchNorm) ||
            (a.imei2 && a.imei2 !== '-' && normalizeId(a.imei2) === searchNorm)
        );
        if (asset) {
            setScannedAsset(asset);
            setMappingStep(2);
            setSearchQuery('');
        } else {
            alert("Activo no encontrado.");
        }
    };

    const handleScanLocation = (locationId, event = null) => {
        const searchNorm = normalizeId(locationId);
        const parsedDepInput = parseDepLocation(locationId);
        let loc = warehouseLocations.find(l => 
            isCountryMatch(l.country, countryFilter) && (
                normalizeId(l.id) === searchNorm ||
                (parsedDepInput && isSameWarehouseLocation(l.id, parsedDepInput.canonicalLocId))
            )
        ) || warehouseLocations.find(l => normalizeId(l.id) === searchNorm);

        if (loc && parsedDepInput) {
            loc = { ...loc, id: parsedDepInput.canonicalLocId, aisle: parsedDepInput.canonicalAisle, section: parsedDepInput.estante, level: parsedDepInput.pos };
        }

        if (!loc) {
            // Auto-mock DEP location if it matches format DEP-X-Y-Z
            const mockCountry = sanitizeCountryForLocation(countryFilter);
            if (parsedDepInput) {
                loc = { id: parsedDepInput.canonicalLocId, aisle: parsedDepInput.canonicalAisle, section: parsedDepInput.estante, level: parsedDepInput.pos, country: mockCountry };
            } else if (locationId.toUpperCase().startsWith('CAJA-')) {
                const cajaNum = locationId.toUpperCase().replace(/^CAJA-/, '');
                loc = { id: locationId.toUpperCase(), aisle: 'CAJA', section: '-', level: cajaNum, country: mockCountry };
            } else if (locationId.toUpperCase().startsWith('REV-')) {
                const revNum = locationId.toUpperCase().replace(/^REV-/, '');
                loc = { id: locationId.toUpperCase(), aisle: 'REV', section: '-', level: revNum, country: mockCountry };
            } else if (locationId.toUpperCase().startsWith('ARM-')) {
                loc = { id: locationId.toUpperCase(), aisle: 'ARM', section: '-', level: '-', country: mockCountry };
            } else {
                alert("Ubicación no encontrada: " + locationId);
                return;
            }
        }

        setSelectedGroup(null);

        if (isAuditMode) {
            setAuditLocation(loc);
            setScannedAuditAssets([]);
            return;
        }

        if (mappingStep === 2 && scannedAsset) {
            confirmMapping(scannedAsset.id, loc.id);
        } else {
            setSelectedLocation(loc);
            const locAssets = assets.filter(a => isCountryMatch(a.country, countryFilter) && isSameWarehouseLocation(a.locationId, loc.id));
            if (locAssets.length === 1) {
                setSelectedAssetId(locAssets[0].id);
            } else if (locAssets.length === 0) {
                setSelectedAssetId(null);
                setTimeout(() => {
                    const scannedId = window.prompt(`La ubicación ${loc.id} está vacía.\n\nEscanee o ingrese el ID/Serial del Activo para asignarlo aquí:`);
                    if (scannedId) {
                        const val = scannedId.trim().toUpperCase();
                        const searchNormAsset = normalizeId(val);
                        const asset = assets.find(a => 
                            isCountryMatch(a.country, countryFilter) && (
                                normalizeId(a.id) === searchNormAsset || 
                                (a.serial && normalizeId(a.serial) === searchNormAsset) ||
                                (a.imei && a.imei !== '-' && normalizeId(a.imei) === searchNormAsset) ||
                                (a.imei2 && a.imei2 !== '-' && normalizeId(a.imei2) === searchNormAsset)
                            )
                        );
                        if (asset) {
                            confirmMapping(asset.id, loc.id);
                        } else {
                            alert("Activo no encontrado: " + val);
                        }
                    }
                }, 50);
            } else {
                setSelectedAssetId(null);
            }

            if (typeof document !== 'undefined' && (!event || !event.currentTarget)) {
                const escapedId = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(loc.id) : loc.id.replace(/["\\]/g, '\\$&');
                const foundEl = document.querySelector(`[data-slot-id="${escapedId}"]`);
                if (foundEl) {
                    foundEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
            }
        }
    };

    const handleLocationSearchSubmit = (e) => {
        e.preventDefault();
        const val = searchQuery.trim().toUpperCase();
        if (val.replace(/[^A-Z0-9]/g, '') === 'CMDTOGGLESCAN') {
            toggleScanMode();
            setSearchQuery('');
            return;
        }
        handleScanLocation(searchQuery);
        setSearchQuery('');
    };

    const handleAuditScan = (e) => {
        e.preventDefault();
        const val = auditSearchQuery.trim().toUpperCase();
        if (val.replace(/[^A-Z0-9]/g, '') === 'CMDTOGGLESCAN') {
            toggleScanMode();
            setAuditSearchQuery('');
            return;
        }
        const searchNorm = normalizeId(auditSearchQuery);
        const asset = assets.find(a => 
            normalizeId(a.id) === searchNorm || 
            normalizeId(a.serial) === searchNorm ||
            (a.imei && a.imei !== '-' && normalizeId(a.imei) === searchNorm) ||
            (a.imei2 && a.imei2 !== '-' && normalizeId(a.imei2) === searchNorm)
        );
        
        if (asset) {
            if (!scannedAuditAssets.find(a => a.id === asset.id)) {
                setScannedAuditAssets(prev => [...prev, asset]);
            }
            setAuditSearchQuery('');
        } else {
            alert("Activo no encontrado.");
        }
    };

    const finishAudit = async () => {
        if (!auditLocation) return;
        
        const expected = assets.filter(a => isCountryMatch(a.country, countryFilter) && isSameWarehouseLocation(a.locationId, auditLocation.id));
        const matches = scannedAuditAssets.filter(s => expected.find(e => e.id === s.id));
        const extras = scannedAuditAssets.filter(s => !expected.find(e => e.id === s.id));
        const missing = expected.filter(e => !scannedAuditAssets.find(s => s.id === e.id));

        if (extras.length > 0 || missing.length > 0) {
            if (!window.confirm(`La auditoría encontró discrepancias:\n- ${missing.length} Faltantes\n- ${extras.length} Sobrantes\n\n¿Desea finalizar de todos modos?`)) return;
        }

        alert(`Auditoría finalizada para ${auditLocation.id}.`);
        setAuditLocation(null);
        setScannedAuditAssets([]);
        setIsAuditMode(false);
    };

    const confirmMapping = async (assetId, locationId) => {
        const parsedDep = parseDepLocation(locationId);
        let finalLocationId = parsedDep ? parsedDep.canonicalLocId : locationId;
        const isDep = Boolean(parsedDep) || finalLocationId.startsWith('DEP-');
        const locationCountry = sanitizeCountryForLocation(countryFilter);

        if (isDep && parsedDep) {
            const targetAssets = assets.filter(a => isCountryMatch(a.country, countryFilter) && isSameWarehouseLocation(a.locationId, finalLocationId));
            if (targetAssets.length > 0) {
                const repisa = parsedDep.repisaClean;
                const estante = parsedDep.estante;
                let nextPos = null;
                const config = depositoConfig[`DEP-${repisa}`] || { rows: 5, cols: 10 };
                for (let p = 1; p <= config.cols; p++) {
                    const candidateId = `DEP-${repisa}-${estante}-${p}`;
                    if (!assets.some(a => isCountryMatch(a.country, countryFilter) && isSameWarehouseLocation(a.locationId, candidateId))) {
                        nextPos = p;
                        break;
                    }
                }

                if (nextPos !== null) {
                    const candidateId = `DEP-${repisa}-${estante}-${nextPos}`;
                    if (candidateId !== finalLocationId) {
                        const doMove = window.confirm(
                            `⚠️ La ubicación ${finalLocationId} ya está ocupada.\n\n` +
                            `¿Querés asignar el equipo a la próxima posición libre automáticamente: ${candidateId}?`
                        );
                        if (doMove) {
                            finalLocationId = candidateId;
                            if (!warehouseLocations.some(l => isCountryMatch(l.country, countryFilter) && isSameWarehouseLocation(l.id, candidateId))) {
                                let resAdd = await addWarehouseLocation({ aisle: `DEP-${repisa}`, section: estante, level: String(nextPos), id: candidateId, country: locationCountry });
                                if (resAdd.error && resAdd.error.code === '23505') {
                                    resAdd = await addWarehouseLocation({ aisle: `DEP-${repisa}`, section: estante, level: String(nextPos), id: `${candidateId}__${locationCountry}`, country: locationCountry });
                                }
                                if (resAdd.error && resAdd.error.code !== '23505') { alert('Error al crear ubicación: ' + resAdd.error.message); return; }
                            }
                        } else {
                            return; // Cancel mapping completely
                        }
                    }
                } else {
                    const force = window.confirm(`Todas las posiciones en DEP-${repisa}-${estante} están ocupadas.\n\n¿Forzar asignación en ${finalLocationId}?`);
                    if (!force) return;
                }
            }
        }
        const finalParsedDep = parseDepLocation(finalLocationId);
        if (finalParsedDep && !warehouseLocations.some(l => isCountryMatch(l.country, countryFilter) && isSameWarehouseLocation(l.id, finalParsedDep.canonicalLocId))) {
            let resAdd = await addWarehouseLocation({ aisle: finalParsedDep.canonicalAisle, section: finalParsedDep.estante, level: finalParsedDep.pos, id: finalParsedDep.canonicalLocId, country: locationCountry });
            if (resAdd.error && resAdd.error.code === '23505') {
                resAdd = await addWarehouseLocation({ aisle: finalParsedDep.canonicalAisle, section: finalParsedDep.estante, level: finalParsedDep.pos, id: `${finalParsedDep.canonicalLocId}__${locationCountry}`, country: locationCountry });
            }
            if (resAdd.error && resAdd.error.code !== '23505') { alert('Error al crear ubicación en depósito: ' + resAdd.error.message); return; }
        } else if ((finalLocationId.startsWith('CAJA-') || finalLocationId.startsWith('REV-') || finalLocationId.startsWith('ARM-')) && !warehouseLocations.some(l => l.id === finalLocationId)) {
            let mockAisle = 'CAJA';
            if (finalLocationId.startsWith('REV-')) mockAisle = 'REV';
            else if (finalLocationId.startsWith('ARM-')) mockAisle = 'ARM';
            
            const { error: addErr } = await addWarehouseLocation({ aisle: mockAisle, section: '-', level: '-', id: finalLocationId, country: locationCountry });
            if (addErr && addErr.code !== '23505') { alert('Error al crear ubicación: ' + addErr.message); return; }
        }

        const res = await mapAssetToLocation(assetId, finalLocationId);
        if (!res.error) {
            setScannedAsset(null);
            setMappingStep(1);
            setIsMappingMode(false);
            alert(`¡Éxito! Activo vinculado a ${finalLocationId}`);
        } else {
            alert("Error al vincular: " + res.error.message);
        }
    };

    const handleMoveAsset = async (e) => {
        if (e) e.preventDefault();
        if (!movingAsset || !targetLocationId) return;

        const parsedTargetDep = parseDepLocation(targetLocationId);
        let finalTargetId = parsedTargetDep ? parsedTargetDep.canonicalLocId : targetLocationId;
        const targetAssets = assets.filter(a => isCountryMatch(a.country, countryFilter) && isSameWarehouseLocation(a.locationId, finalTargetId));
        const locationCountry = sanitizeCountryForLocation(countryFilter);
        
        try {
            if (targetAssets.length > 0) {
                const isDep = Boolean(parsedTargetDep) || finalTargetId.startsWith('DEP-');
                if (isDep && parsedTargetDep) {
                    const repisa = parsedTargetDep.repisaClean;
                    const estante = parsedTargetDep.estante;
                    let nextPos = null;
                    const config = depositoConfig[`DEP-${repisa}`] || { rows: 5, cols: 10 };
                    for (let p = 1; p <= config.cols; p++) {
                        const candidateId = `DEP-${repisa}-${estante}-${p}`;
                        if (!assets.some(a => isCountryMatch(a.country, countryFilter) && isSameWarehouseLocation(a.locationId, candidateId))) {
                            nextPos = p;
                            break;
                        }
                    }

                    if (nextPos !== null) {
                        const candidateId = `DEP-${repisa}-${estante}-${nextPos}`;
                        if (candidateId !== finalTargetId) {
                            const doMove = window.confirm(
                                `⚠️ La ubicación destino ${finalTargetId} ya está ocupada.\n\n` +
                                `¿Querés mover el equipo a la próxima posición libre automáticamente: ${candidateId}?`
                            );
                            if (doMove) {
                                finalTargetId = candidateId;
                                if (!warehouseLocations.some(l => isCountryMatch(l.country, countryFilter) && isSameWarehouseLocation(l.id, candidateId))) {
                                    let resAdd = await addWarehouseLocation({ aisle: `DEP-${repisa}`, section: estante, level: String(nextPos), id: candidateId, country: locationCountry });
                                    if (resAdd.error && resAdd.error.code === '23505') {
                                        resAdd = await addWarehouseLocation({ aisle: `DEP-${repisa}`, section: estante, level: String(nextPos), id: `${candidateId}__${locationCountry}`, country: locationCountry });
                                    }
                                    if (resAdd.error && resAdd.error.code !== '23505') { alert('Error al crear ubicación: ' + resAdd.error.message); return; }
                                }
                            } else {
                                return; // Cancel mapping completely
                            }
                        }
                    } else {
                        const force = window.confirm(`Todas las posiciones en DEP-${repisa}-${estante} están ocupadas.\n\n¿Forzar movimiento a ${finalTargetId}?`);
                        if (!force) return;
                    }
                } else {
                    const confirmMove = window.confirm(
                        `La ubicación destino (${finalTargetId}) ya está ocupada por el activo:\n` +
                        `"${targetAssets[0].name}" (SN: ${targetAssets[0].serial || 'N/A'}).\n\n` +
                        `¿Desea agregar este activo a dicha ubicación?`
                    );
                    if (!confirmMove) return;
                }
            }

            const finalParsedDep = parseDepLocation(finalTargetId);
            if (finalParsedDep && !warehouseLocations.some(l => isCountryMatch(l.country, countryFilter) && isSameWarehouseLocation(l.id, finalParsedDep.canonicalLocId))) {
                let resAdd = await addWarehouseLocation({ aisle: finalParsedDep.canonicalAisle, section: finalParsedDep.estante, level: finalParsedDep.pos, id: finalParsedDep.canonicalLocId, country: locationCountry });
                if (resAdd.error && resAdd.error.code === '23505') {
                    resAdd = await addWarehouseLocation({ aisle: finalParsedDep.canonicalAisle, section: finalParsedDep.estante, level: finalParsedDep.pos, id: `${finalParsedDep.canonicalLocId}__${locationCountry}`, country: locationCountry });
                }
                if (resAdd.error && resAdd.error.code !== '23505') { alert('Error al crear ubicación en depósito: ' + resAdd.error.message); return; }
            }

            const res = await mapAssetToLocation(movingAsset.id, finalTargetId);
            if (res.error) {
                alert("Error al mover el activo: " + (res.error.message || res.error));
                return;
            }
            alert("Activo movido con éxito.");

            setIsMoveAssetModalOpen(false);
            setMovingAsset(null);
            setTargetLocationId('');
            setSelectedLocation(null);
            setSelectedAssetId(null);
        } catch (err) {
            console.error(err);
            alert("Ocurrió un error inesperado al mover el activo.");
        }
    };

    const handleMoveAllAssets = async (e) => {
        if (e) e.preventDefault();
        if (!movingAllSourceLocation || !targetAllLocationId) return;

        const sourceLocId = movingAllSourceLocation.id;
        const sourceAssets = assets.filter(a => isCountryMatch(a.country, countryFilter) && isSameWarehouseLocation(a.locationId, sourceLocId));
        if (sourceAssets.length === 0) return;

        const targetAssets = assets.filter(a => isCountryMatch(a.country, countryFilter) && isSameWarehouseLocation(a.locationId, targetAllLocationId));

        try {
            if (targetAssets.length > 0) {
                const confirmMove = window.confirm(
                    `La ubicación destino (${targetAllLocationId}) ya está ocupada por ${targetAssets.length} activo(s).\n\n` +
                    `¿Desea mover todos los activos (${sourceAssets.length} equipos) a dicha ubicación?`
                );
                if (!confirmMove) return;
            }

            // Move all source assets to target location
            for (const sa of sourceAssets) {
                const res = await mapAssetToLocation(sa.id, targetAllLocationId);
                if (res.error) {
                    alert("Error al mover activos: " + (res.error.message || res.error));
                    return;
                }
            }
            alert("¡Éxito! Todos los activos han sido movidos.");

            setIsMoveAllModalOpen(false);
            setMovingAllSourceLocation(null);
            setTargetAllLocationId('');
            setSelectedLocation(null);
            setSelectedAssetId(null);
        } catch (err) {
            console.error(err);
            alert("Ocurrió un error inesperado al mover los activos.");
        }
    };

    const handleAddLocation = async (e) => {
        e.preventDefault();
        const targetClient = (newLocationClient && newLocationClient !== 'Todos')
            ? newLocationClient
            : (countryFilter && countryFilter !== 'Todos' ? countryFilter : '');

        if (!targetClient) {
            alert("Por favor seleccione un Cliente / Entorno específico antes de crear una ubicación.");
            return;
        }

        setIsSavingLocation(true);
        try {
            let aisleName, fullId;

            if (newLocationType === 'D') {
                // DEPÓSITO: Repisa (A-E) → aisle = DEP-A, section = estante (1-5), level = posición (1-5)
                aisleName = `DEP-${depRepisa}`;
                const section = depEstante;
                const level = depPosicion;
                fullId = `${aisleName}-${section}-${level}`;
                const adjustedLoc = { aisle: aisleName, section, level };
                let res = await addWarehouseLocation({ ...adjustedLoc, id: fullId, country: targetClient });
                if (res.error && res.error.code === '23505') {
                    // Check if it already exists for THIS client or if the ID collision is from another client
                    const existsInSameClient = warehouseLocations.some(l =>
                        isCountryMatch(l.country, targetClient) &&
                        (l.id === fullId || l.id === `${fullId}__${targetClient}` || (l.aisle === aisleName && String(l.section) === String(section) && String(l.level) === String(level)))
                    );
                    if (!existsInSameClient) {
                        res = await addWarehouseLocation({ ...adjustedLoc, id: `${fullId}__${targetClient}`, country: targetClient });
                    }
                }
                if (res.error) {
                    if (res.error.code === '23505') {
                        alert(`La ubicación ${fullId} ya existe para el cliente ${targetClient}.`);
                    } else {
                        alert("Error al crear ubicación: " + res.error.message);
                    }
                } else {
                    setIsAddLocationModalOpen(false);
                    setDepRepisa('A'); setDepEstante('1'); setDepPosicion('1');
                }
                return;
            }

            aisleName = newLoc.aisle.trim().toUpperCase();
            aisleName = combineAisleName(newLocManufacturer, aisleName);
            
            if (newLocationType === 'H') {
                if (!aisleName.endsWith('-H')) aisleName = `${aisleName}-H`;
            } else if (newLocationType === 'W') {
                if (aisleName.endsWith('-H')) {
                    aisleName = aisleName.slice(0, -2);
                } else if (aisleName.startsWith('H-')) {
                    aisleName = aisleName.slice(2);
                }
                if (isLocH(aisleName)) {
                    // Prevent clash with legacy H names
                    aisleName = `${aisleName}-W`;
                }
            }

            const adjustedLoc = { ...newLoc, aisle: aisleName };
            fullId = `${aisleName}-${adjustedLoc.section}-${adjustedLoc.level}`;
            let res = await addWarehouseLocation({ ...adjustedLoc, id: fullId, country: targetClient });
            if (res.error && res.error.code === '23505') {
                const existsInSameClient = warehouseLocations.some(l =>
                    isCountryMatch(l.country, targetClient) &&
                    (l.id === fullId || l.id === `${fullId}__${targetClient}`)
                );
                if (!existsInSameClient) {
                    res = await addWarehouseLocation({ ...adjustedLoc, id: `${fullId}__${targetClient}`, country: targetClient });
                }
            }
            
            if (res.error) {
                if (res.error.code === '23505') {
                    alert(`La ubicación ${fullId} ya existe para el cliente ${targetClient}.`);
                } else {
                    alert("Error al crear ubicación: " + res.error.message);
                }
            } else {
                setIsAddLocationModalOpen(false);
                setNewLoc({ id: '', aisle: '', section: '', level: '' });
                setNewLocationType('W');
                setNewLocManufacturer(manufacturers[0] || 'NINGUNO');
            }
        } catch (err) {
            console.error(err);
            alert("Ocurrió un error inesperado.");
        } finally {
            setIsSavingLocation(false);
        }
    };

    const handleDeleteLocation = async (id) => {
        if (!window.confirm(`¿Está seguro de eliminar la ubicación ${id}? Esta acción no se puede deshacer.`)) return;
        const res = await deleteWarehouseLocation(id);
        if (!res.error) {
            setSelectedLocation(null);
        } else {
            alert("Error al eliminar: " + res.error.message);
        }
    };

    const handleDeleteGroup = async (aisle, e) => {
        e.stopPropagation();
        
        const locationsToDelete = warehouseLocations.filter(l => (l.aisle === aisle || (isLocDep(aisle) && normalizeDepAisle(l.aisle) === normalizeDepAisle(aisle))) && isCountryMatch(l.country, countryFilter));
        const hasAssets = isLocDep(aisle)
            ? assets.some(a => isCountryMatch(a.country, countryFilter) && isAssetInDepAisle(a.locationId, aisle))
            : locationsToDelete.some(loc => assets.some(a => isCountryMatch(a.country, countryFilter) && a.locationId === loc.id));
        if (hasAssets) {
            alert('No se puede eliminar la repisa porque contiene equipos asignados. Reubique los equipos primero.');
            return;
        }
        
        if (!window.confirm(`¿Está seguro de eliminar la repisa "${aisle}" y todas sus posiciones? Esta acción no se puede deshacer.`)) return;
        
        let errorOcurred = false;
        for (const loc of locationsToDelete) {
            const res = await deleteWarehouseLocation(loc.id);
            if (res.error) {
                errorOcurred = true;
                alert("Error al eliminar la posición " + loc.id + ": " + res.error.message);
                break;
            }
        }
        
        if (!errorOcurred) {
            setSelectedGroup(null);
            alert('Repisa eliminada correctamente.');
        }
    };

    const handleEditLocation = async (e) => {
        e.preventDefault();
        setIsSavingEditLocation(true);
        try {
            let aisleName = editLoc.aisle.trim().toUpperCase();
            aisleName = combineAisleName(editLocManufacturer, aisleName);
            
            if (editLocationType === 'H' && !isLocH(aisleName)) {
                aisleName = `${aisleName}-H`;
            } else if (editLocationType === 'W' && isLocH(aisleName)) {
                if (aisleName.endsWith('-H')) {
                    aisleName = aisleName.slice(0, -2);
                } else if (aisleName.startsWith('H-')) {
                    aisleName = aisleName.slice(2);
                }
            }

            const res = await updateWarehouseLocation(selectedLocation.id, {
                ...selectedLocation,
                aisle: aisleName,
                section: editLoc.section,
                level: editLoc.level
            });
            
            if (res.error) {
                alert("Error al actualizar la ubicación: " + res.error.message);
            } else {
                setIsEditLocationModalOpen(false);
                setSelectedLocation(res.data);
                alert("¡Ubicación actualizada correctamente!");
            }
        } catch (err) {
            console.error(err);
            alert("Ocurrió un error inesperado al actualizar.");
        } finally {
            setIsSavingEditLocation(false);
        }
    };

    const handleRenameGroup = async (e) => {
        e.preventDefault();
        
        let newAisle = renameGroupCategory.trim().toUpperCase();
        if (renameGroupType === 'D') {
            let letter = newAisle.replace(/^REPISA\s+/i, '').replace(/^DEP-/i, '').replace(/[^A-Z0-9]/g, '').trim();
            if (!letter) letter = newAisle.replace(/[^A-Z0-9]/g, '');
            newAisle = `DEP-${letter}`;
        } else {
            newAisle = combineAisleName(renameGroupManufacturer, newAisle);
            
            if (renameGroupType === 'H') {
                if (!newAisle.endsWith('-H')) newAisle = `${newAisle}-H`;
            } else if (renameGroupType === 'W') {
                if (newAisle.endsWith('-H')) {
                    newAisle = newAisle.slice(0, -2);
                } else if (newAisle.startsWith('H-')) {
                    newAisle = newAisle.slice(2);
                }
                if (isLocH(newAisle)) {
                    newAisle = `${newAisle}-W`;
                }
            }
        }

        if (newAisle && newAisle !== renameGroupOldName) {
            if (renameGroupType === 'D') {
                updateDepositoConfig({
                    ...depositoConfig,
                    [newAisle]: { rows: Number(renameGroupRows), cols: Number(renameGroupCols) }
                });
            }
            const res = await renameWarehouseGroup(renameGroupOldName, newAisle);
            if (res?.error) {
                alert("Error al renombrar: " + res.error.message);
            } else {
                setIsRenameGroupModalOpen(false);
            }
        } else {
            if (renameGroupType === 'D' && newAisle === renameGroupOldName) {
                updateDepositoConfig({
                    ...depositoConfig,
                    [newAisle]: { rows: Number(renameGroupRows), cols: Number(renameGroupCols) }
                });
            }
            setIsRenameGroupModalOpen(false);
        }
    };

    const handlePrintCajaQrLabel = async (cajaId) => {
        try {
            const locId = cajaId.startsWith('CAJA-') ? cajaId : `CAJA-${cajaId}`;
            const cajaNum = locId.replace(/^CAJA-/i, '');
            const cajaAssets = assets.filter(a => isCountryMatch(a.country, countryFilter) && a.locationId === locId);
            
            const origin = typeof window !== 'undefined' ? window.location.origin : 'https://assetflow-yawi.vercel.app';
            const qrUrl = `${origin}/dashboard/warehouse?caja=${cajaNum}`;
            
            const qrDataUrl = await QRCode.toDataURL(qrUrl, {
                errorCorrectionLevel: 'M',
                margin: 3,
                width: 320,
                color: {
                    dark: '#000000',
                    light: '#ffffff'
                }
            });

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
                            @page { size: 50mm 25mm; margin: 0; }
                            * { box-sizing: border-box; -webkit-print-color-adjust: exact; }
                            html, body { width: 50mm; height: 25mm; margin: 0; padding: 0; background: #fff; overflow: hidden; }
                            .label-container {
                                width: 50mm;
                                height: 25mm;
                                padding: 1.5mm 2mm;
                                display: flex;
                                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                            }
                        </style>
                    </head>
                    <body>
                        <div class="label-container">
                            <div style="display: flex; height: 100%; width: 100%; gap: 2mm; align-items: center;">
                                <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; width: 23mm; height: 23mm; background: #fff;">
                                    <img src="${qrDataUrl}" style="width: 22mm; height: 22mm; object-fit: contain; image-rendering: -webkit-optimize-contrast; image-rendering: pixelated;" />
                                    <span style="font-size: 3.5pt; font-weight: 700; color: #64748b; margin-top: 0.2mm; text-align: center;">Escanear QR</span>
                                </div>
                                <div style="flex: 1; display: flex; flex-direction: column; justify-content: space-between; height: 100%; overflow: hidden; padding: 0.5mm 0;">
                                    <div>
                                        <div style="font-size: 4.5pt; font-weight: 800; color: #b45309; text-transform: uppercase; letter-spacing: 0.05em;">ZONA CAJAS • EOL</div>
                                        <div style="font-size: 11pt; font-weight: 900; color: #000; line-height: 1.1; margin-top: 0.5mm;">CAJA ${cajaNum}</div>
                                        <div style="font-size: 6pt; font-weight: 800; color: #1e293b; margin-top: 0.5mm;">${cajaAssets.length} Equipos EOL</div>
                                    </div>
                                    <div style="font-size: 4.5pt; color: #475569; line-height: 1.15; border-top: 0.5px dashed #cbd5e1; padding-top: 0.5mm; max-height: 8.5mm; overflow: hidden;">
                                        ${cajaAssets.slice(0, 3).map(a => `<div>• ${a.serial}</div>`).join('')}
                                        ${cajaAssets.length > 3 ? `<div style="font-weight: 700; color: #b45309;">+${cajaAssets.length - 3} seriales más...</div>` : ''}
                                    </div>
                                    <div style="font-size: 3.5pt; color: #94a3b8; font-weight: 700; text-align: right;">AssetFlow WMS</div>
                                </div>
                            </div>
                        </div>
                        <script>
                            window.onload = () => {
                                window.print();
                                setTimeout(() => window.close(), 500);
                            };
                        </script>
                    </body>
                </html>
            `;

            const doc = iframe.contentWindow.document;
            doc.open();
            doc.write(content);
            doc.close();
        } catch (err) {
            console.error('Print QR error:', err);
            alert('Error al generar etiqueta QR de la caja');
        }
    };

    const handlePrintAllCajasLabels = async (onlyOccupied = false) => {
        try {
            const totalCount = depositoConfig?.cajasCount || 80;
            const boxNumbers = Array.from({ length: totalCount }, (_, i) => i + 1)
                .filter(num => {
                    if (!onlyOccupied) return true;
                    const locId = `CAJA-${num}`;
                    return assets.some(a => isCountryMatch(a.country, countryFilter) && a.locationId === locId);
                });

            if (boxNumbers.length === 0) {
                alert('No hay cajas con equipos para imprimir.');
                return;
            }

            const origin = typeof window !== 'undefined' ? window.location.origin : 'https://assetflow-yawi.vercel.app';
            const labelsHtml = await Promise.all(boxNumbers.map(async (num) => {
                const locId = `CAJA-${num}`;
                const cajaAssets = assets.filter(a => isCountryMatch(a.country, countryFilter) && a.locationId === locId);
                const qrUrl = `${origin}/dashboard/warehouse?caja=${num}`;
                
                const qrDataUrl = await QRCode.toDataURL(qrUrl, {
                    errorCorrectionLevel: 'M',
                    margin: 3,
                    width: 320,
                    color: {
                        dark: '#000000',
                        light: '#ffffff'
                    }
                });

                return `
                    <div class="label-page">
                        <div class="label-container">
                            <div style="display: flex; height: 100%; width: 100%; gap: 2mm; align-items: center;">
                                <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; width: 23mm; height: 23mm; background: #fff;">
                                    <img src="${qrDataUrl}" style="width: 22mm; height: 22mm; object-fit: contain; image-rendering: -webkit-optimize-contrast; image-rendering: pixelated;" />
                                    <span style="font-size: 3.5pt; font-weight: 700; color: #64748b; margin-top: 0.2mm; text-align: center;">Escanear QR</span>
                                </div>
                                <div style="flex: 1; display: flex; flex-direction: column; justify-content: space-between; height: 100%; overflow: hidden; padding: 0.5mm 0;">
                                    <div>
                                        <div style="font-size: 4.5pt; font-weight: 800; color: #b45309; text-transform: uppercase; letter-spacing: 0.05em;">ZONA CAJAS • EOL</div>
                                        <div style="font-size: 11pt; font-weight: 900; color: #000; line-height: 1.1; margin-top: 0.5mm;">CAJA ${num}</div>
                                        <div style="font-size: 6pt; font-weight: 800; color: #1e293b; margin-top: 0.5mm;">${cajaAssets.length} Equipos EOL</div>
                                    </div>
                                    <div style="font-size: 4.5pt; color: #475569; line-height: 1.15; border-top: 0.5px dashed #cbd5e1; padding-top: 0.5mm; max-height: 8.5mm; overflow: hidden;">
                                        ${cajaAssets.slice(0, 3).map(a => `<div>• ${a.serial}</div>`).join('')}
                                        ${cajaAssets.length > 3 ? `<div style="font-weight: 700; color: #b45309;">+${cajaAssets.length - 3} seriales más...</div>` : ''}
                                    </div>
                                    <div style="font-size: 3.5pt; color: #94a3b8; font-weight: 700; text-align: right;">AssetFlow WMS</div>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            }));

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
                            @page { size: 50mm 25mm; margin: 0; }
                            * { box-sizing: border-box; -webkit-print-color-adjust: exact; }
                            html, body { width: 50mm; margin: 0; padding: 0; background: #fff; }
                            .label-page {
                                width: 50mm;
                                height: 25mm;
                                page-break-after: always;
                                break-after: page;
                                overflow: hidden;
                            }
                            .label-container {
                                width: 50mm;
                                height: 25mm;
                                padding: 1.5mm 2.5mm;
                                display: flex;
                                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                            }
                        </style>
                    </head>
                    <body>
                        ${labelsHtml.join('')}
                        <script>
                            window.onload = () => {
                                window.print();
                                setTimeout(() => window.close(), 500);
                            };
                        </script>
                    </body>
                </html>
            `;

            const doc = iframe.contentWindow.document;
            doc.open();
            doc.write(content);
            doc.close();
        } catch (err) {
            console.error('Batch print error:', err);
            alert('Error al generar etiquetas masivas');
        }
    };

    const handleScannerDecoded = (decodedText) => {
        const text = (decodedText || '').trim();
        let targetCaja = null;

        try {
            if (text.includes('?')) {
                const url = new URL(text.startsWith('http') ? text : `https://dummy.com/${text}`);
                const cajaVal = url.searchParams.get('caja');
                const locVal = url.searchParams.get('loc');
                if (cajaVal) targetCaja = cajaVal.toUpperCase().startsWith('CAJA-') ? cajaVal.toUpperCase() : `CAJA-${cajaVal}`;
                else if (locVal) targetCaja = locVal.toUpperCase();
            }
        } catch (e) {}

        if (!targetCaja) {
            const match = text.match(/CAJA[- ]?(\d+)/i);
            if (match) {
                targetCaja = `CAJA-${match[1]}`;
            }
        }

        if (targetCaja) {
            handleScanLocation(targetCaja);
        } else {
            const searchNorm = normalizeId(text);
            const loc = warehouseLocations.find(l => normalizeId(l.id) === searchNorm);
            if (loc) {
                handleScanLocation(loc.id);
            } else {
                const asset = assets.find(a => 
                    normalizeId(a.serial) === searchNorm || 
                    normalizeId(a.id) === searchNorm ||
                    (a.imei && a.imei !== '-' && normalizeId(a.imei) === searchNorm) ||
                    (a.imei2 && a.imei2 !== '-' && normalizeId(a.imei2) === searchNorm)
                );
                if (asset && asset.locationId) {
                    handleScanLocation(asset.locationId);
                } else {
                    alert(`Código escaneado: ${text}\nNo se encontró caja o activo correspondiente.`);
                }
            }
        }
    };

    // Auto-select location from URL params on load
    useEffect(() => {
        if (typeof window !== 'undefined' && assets.length > 0) {
            const params = new URLSearchParams(window.location.search);
            const cajaParam = params.get('caja');
            const locParam = params.get('loc');
            const target = cajaParam ? (cajaParam.toUpperCase().startsWith('CAJA-') ? cajaParam.toUpperCase() : `CAJA-${cajaParam}`) : locParam;
            if (target) {
                setTimeout(() => {
                    handleScanLocation(target.toUpperCase());
                }, 300);
            }
        }
    }, [assets.length]);

    // Handle Camera Scanner Lifecycle
    useEffect(() => {
        let scanner = null;
        let isMounted = true;

        if (isCameraScannerOpen) {
            const timer = setTimeout(async () => {
                try {
                    const { Html5Qrcode } = await import('html5-qrcode');
                    const element = document.getElementById('caja-qr-reader');
                    if (!element || !isMounted) return;

                    scanner = new Html5Qrcode('caja-qr-reader');
                    await scanner.start(
                        { facingMode: 'environment' },
                        {
                            fps: 10,
                            qrbox: { width: 220, height: 220 }
                        },
                        (decodedText) => {
                            if (decodedText && isMounted) {
                                handleScannerDecoded(decodedText);
                                if (scanner && scanner.isScanning) {
                                    scanner.stop().then(() => {
                                        try { scanner.clear(); } catch (e) {}
                                        setIsCameraScannerOpen(false);
                                    }).catch(() => {
                                        setIsCameraScannerOpen(false);
                                    });
                                } else {
                                    setIsCameraScannerOpen(false);
                                }
                            }
                        },
                        () => {}
                    );
                } catch (err) {
                    console.error('Camera scanner error:', err);
                }
            }, 300);

            return () => {
                isMounted = false;
                clearTimeout(timer);
                if (scanner) {
                    try {
                        if (scanner.isScanning) {
                            scanner.stop().then(() => {
                                try { scanner.clear(); } catch (e) {}
                            }).catch(console.error);
                        } else {
                            scanner.clear();
                        }
                    } catch (e) {}
                }
            };
        }
    }, [isCameraScannerOpen]);

    const handlePrintAssetLabel = async (asset) => {
        if (!asset) return;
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
                            @page { size: 50mm 25mm; margin: 0; }
                            * { box-sizing: border-box; -webkit-print-color-adjust: exact; }
                            html, body { width: 50mm; height: 25mm; margin: 0; padding: 0; background: #fff; overflow: hidden; }
                            .label-container { width: 50mm; height: 25mm; padding: 1.5mm 2mm; display: flex; flex-direction: column; font-family: sans-serif; }
                            .top-section { display: flex; justify-content: space-between; margin-bottom: 0.5mm; }
                            .top-left { flex: 1; min-width: 0; padding-right: 1mm; }
                            .top-right { text-align: right; flex-shrink: 0; }
                            .type-label { font-size: ${typeFontSize}; font-weight: 900; text-transform: uppercase; line-height: 1; margin-bottom: 0.5mm; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                            .asset-name { font-size: 5.5pt; line-height: 1.1; font-weight: 600; display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; margin-bottom: 0.5mm; }
                            .status-badge { font-size: 5pt; font-weight: 800; text-transform: uppercase; background: #000; color: #fff; padding: 0.2mm 0.8mm; border-radius: 0.4mm; display: inline-block; }
                            .loc-region { font-size: 6pt; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 0.5mm; }
                            .footer-id { font-size: 5pt; font-weight: 700; line-height: 1.2; }
                            .footer-val { font-size: 6pt; font-weight: 900; }
                            .barcode-section { flex: 1; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; }
                            .barcode-img { width: 100%; height: 9mm; object-fit: fill; }
                            .serial-text { font-size: 8pt; font-weight: 900; margin: 0; margin-top: 0.5mm; letter-spacing: 0.5mm; text-align: center; }
                        </style>
                    </head>
                    <body>
                        <div class="label-container">
                            <div class="top-section">
                                <div class="top-left">
                                    <div class="type-label">${asset.type || 'Laptop'}</div>
                                    <div class="asset-name">${asset.name || ''}</div>
                                    <span class="status-badge">${asset.status || ''}</span>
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
            setTimeout(() => { iframe.contentWindow.focus(); iframe.contentWindow.print(); }, 500);
        } catch (err) {
            console.error('Error printing asset label:', err);
            alert('Error al imprimir la etiqueta del equipo');
        }
    };

    const handlePrintRepisaLabel = (aisleName) => {
        // displayName = "Repisa L", letter = "L"
        const displayName = getDisplayAisle(aisleName);
        const parts = displayName.split(' ');
        const letter = parts.slice(1).join(' ') || displayName; // everything after "Repisa"
        try {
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
                            @page { size: 50mm 25mm; margin: 0; }
                            * { box-sizing: border-box; -webkit-print-color-adjust: exact; }
                            html, body { width: 50mm; height: 25mm; margin: 0; padding: 0; background: #fff; overflow: hidden; }
                            .label-outer {
                                width: 50mm;
                                height: 25mm;
                                padding: 2mm;
                                display: flex;
                                align-items: stretch;
                            }
                            .label-inner {
                                flex: 1;
                                background: #c7d2fe;
                                border-radius: 3mm;
                                display: flex;
                                flex-direction: row;
                                align-items: center;
                                justify-content: space-between;
                                padding: 2mm 3mm 2mm 3.5mm;
                                font-family: Arial, sans-serif;
                            }
                            .left-block {
                                display: flex;
                                flex-direction: column;
                                justify-content: center;
                                gap: 0.8mm;
                            }
                            .repisa-word {
                                font-size: 15pt;
                                font-weight: 900;
                                color: #0f172a;
                                text-transform: uppercase;
                                line-height: 1;
                                letter-spacing: 0.01em;
                            }
                            .sub-line {
                                font-size: 5pt;
                                font-weight: 700;
                                color: #1e3a8a;
                                text-transform: uppercase;
                                letter-spacing: 0.04em;
                                line-height: 1.4;
                            }
                            .letter-block {
                                font-size: 38pt;
                                font-weight: 900;
                                color: #0f172a;
                                line-height: 1;
                                letter-spacing: -0.02em;
                                display: flex;
                                align-items: center;
                                justify-content: flex-end;
                                padding-right: 1mm;
                            }
                        </style>
                    </head>
                    <body>
                        <div class="label-outer">
                            <div class="label-inner">
                                <div class="left-block">
                                    <div class="repisa-word">REPISA</div>
                                    <div class="sub-line">Asset Flow<br>Mapeo Deposito</div>
                                </div>
                                <div class="letter-block">${letter}</div>
                            </div>
                        </div>
                    </body>
                </html>
            `;

            const doc = iframe.contentWindow.document;
            doc.open();
            doc.write(content);
            doc.close();
            setTimeout(() => { iframe.contentWindow.focus(); iframe.contentWindow.print(); }, 300);
        } catch (err) {
            console.error('Error printing repisa label:', err);
            alert('Error al imprimir etiqueta de repisa');
        }
    };

    const handlePrintLocationLabel = async (location) => {
        try {
            if (isLocCaja(location.aisle) || (location.id && location.id.toUpperCase().startsWith('CAJA-'))) {
                await handlePrintCajaQrLabel(location.id);
                return;
            }

            const canvas = document.createElement('canvas');
            JsBarcode(canvas, location.id, {
                format: "CODE128",
                displayValue: false,
                margin: 10,
                height: 80,
                width: 3.0
            });
            const barcodeDataUrl = canvas.toDataURL("image/png");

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
                            @page { size: 50mm 25mm; margin: 0; }
                            * { box-sizing: border-box; -webkit-print-color-adjust: exact; }
                            html, body { width: 50mm; height: 25mm; margin: 0; padding: 0; background: #fff; overflow: hidden; }
                            .label-container {
                                width: 50mm;
                                height: 25mm;
                                padding: 1.5mm 4mm;
                                display: flex;
                                flex-direction: column;
                                justify-content: flex-start;
                                font-family: sans-serif;
                            }
                            .loc-region { 
                                font-size: 5pt; 
                                font-weight: 800; 
                                color: #64748b; 
                                text-transform: uppercase; 
                                letter-spacing: 0.05em;
                                margin-bottom: 0.3mm;
                            }
                            .loc-aisle { 
                                font-size: 6pt; 
                                font-weight: 900; 
                                color: #000; 
                                text-transform: uppercase;
                                line-height: 1.2;
                            }
                            .loc-details { 
                                font-size: 6pt; 
                                font-weight: 700; 
                                color: #334155; 
                                margin-top: 1mm;
                                margin-bottom: 1mm;
                                line-height: 1.2;
                            }
                            .barcode-img { width: 100%; height: 14mm; object-fit: fill; }
                        </style>
                    </head>
                    <body>
                        <div class="label-container">
                            <div class="loc-region">${location.country} - LOCACIÓN ${isLocH(location.aisle) ? 'H' : 'W'}</div>
                            <div class="loc-aisle">GRUPO ${getDisplayAisle(location.aisle)}</div>
                            <div class="loc-details">${location.section} - ${location.level}</div>
                            <img src="${barcodeDataUrl}" class="barcode-img" />
                            <div style="font-size: 4pt; opacity: 0.4; font-weight: 600; text-align: right; margin-top: 0;">AssetFlow WMS</div>
                        </div>
                        <script>
                            window.onload = () => {
                                window.print();
                                setTimeout(() => window.close(), 500);
                            };
                        </script>
                    </body>
                </html>
            `;

            const doc = iframe.contentWindow.document;
            doc.open();
            doc.write(content);
            doc.close();
        } catch (err) {
            console.error('Print error:', err);
            alert('Error al generar etiqueta');
        }
    };

    const buildAssetTooltip = (assetsInLoc, locId) => {
        if (!assetsInLoc || assetsInLoc.length === 0) return `Ubicación: ${locId}\n(Vacío)`;
        const a = assetsInLoc[0];
        const titleLines = [];
        titleLines.push(`Ubicación: ${locId}`);
        if (assetsInLoc.length > 1) {
            titleLines.push(`(Contiene ${assetsInLoc.length} equipos)`);
        }
        titleLines.push(`Modelo: ${a.hardwareSpec || a.name || '-'}`);
        titleLines.push(`N/P: ${a.partNumber || a.part_number || '-'}`);
        titleLines.push(`SN: ${a.serial || '-'}`);
        if (a.imei && a.imei !== '-') {
            titleLines.push(`IMEI: ${a.imei}`);
        }
        if (a.imei2 && a.imei2 !== '-') {
            titleLines.push(`IMEI 2: ${a.imei2}`);
        }
        titleLines.push(`Estado: ${a.status || '-'}`);
        
        const repair = assetRepairs[a.id] || (a.serial ? assetRepairs[a.serial] : null);
        if (repair) {
            if (repair.company) titleLines.push(`Empresa Presupuesto: ${repair.company}`);
            if (repair.issueDescription) titleLines.push(`Falla/Problema: ${repair.issueDescription}`);
            if (repair.vendorReview) titleLines.push(`Revisión Proveedor: ${repair.vendorReview}`);
            const calc = calculateRepairTotals(repair);
            if (calc.totalUSD > 0 || repair.totalCost !== undefined) {
                titleLines.push(`Total Reparación: USD $${calc.totalUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (≈ ARS $${Math.round(calc.totalARS).toLocaleString('es-AR')})`);
            }
            const statusInfo = getRepairApprovalStatus(repair);
            if (statusInfo.isApproved) {
                titleLines.push(`Aprobación: Aprobado ✅ (${statusInfo.by || 'Admin'})`);
            } else if (statusInfo.isRejected) {
                titleLines.push(`Aprobación: NO Aprobado ❌ (${statusInfo.by || 'Admin'})`);
            } else {
                titleLines.push(`Aprobación: Pendiente ⏳`);
            }
        }

        let dateStr = '-';
        if (a.dateMapped) dateStr = new Date(a.dateMapped).toLocaleDateString();
        else if (a.dateLastUpdate) dateStr = new Date(a.dateLastUpdate).toLocaleDateString();
        else if (a.created_at) dateStr = new Date(a.created_at).toLocaleDateString();
        else if (a.date) dateStr = new Date(a.date).toLocaleDateString();
        
        titleLines.push(`Ingreso: ${dateStr}`);
        return titleLines.join('\n');
    };

    const getLocationStatusColors = (locationAssets) => {
        if (!locationAssets || locationAssets.length === 0) {
            return { bgColor: 'transparent', borderColor: 'var(--border)' };
        }

        // 1. En Reparación (Violeta)
        const isReparacion = locationAssets.some(a => {
            const s = (a.status || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            const asg = (a.assignee || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            return s.includes('REPARACION') || asg.includes('REPARACION');
        });

        if (isReparacion) {
            return { bgColor: '#8b5cf6', borderColor: '#7c3aed' }; // Violeta
        }

        // 2. Dañado / EOL (Rojo)
        const isDanado = locationAssets.some(a => {
            const s = (a.status || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            return s.includes('DANADO') || s.includes('EOL');
        });

        if (isDanado) {
            return { bgColor: '#ef4444', borderColor: '#dc2626' }; // Rojo
        }

        // 3. Mantenimiento (Naranja)
        const isMantenimiento = locationAssets.some(a => {
            const s = (a.status || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            return s.includes('MANTENIMIENTO');
        });

        if (isMantenimiento) {
            return { bgColor: '#f97316', borderColor: '#ea580c' }; // Naranja
        }

        // 4. Nuevo (Verde)
        const isNuevo = locationAssets.some(a => {
            const s = (a.status || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            return s.includes('NUEVO');
        });

        if (isNuevo) {
            return { bgColor: '#10b981', borderColor: '#059669' }; // Verde
        }

        // 5. Recuperado / Reutilizado / Verificacion HW / Bloqueado / Por Recuperar (Azul)
        return { bgColor: '#3b82f6', borderColor: '#2563eb' }; // Azul
    };

    const renderArmarioCelulares = () => {
        const isAdmin = currentUser?.role === 'admin' || currentUser?.role === 'Administrador' || currentUser?.role === 'Gerencial';
        const armarioAssets = assets.filter(a => isCountryMatch(a.country, countryFilter) && a.locationId && a.locationId.toUpperCase().startsWith('ARM-'));
        const armarioCount = armarioAssets.length;
        const isArgentinaClient = !countryFilter || countryFilter === 'Todos' || countryFilter === 'SFDC-Argentina' || countryFilter === 'Argentina';
        if (!isArgentinaClient && armarioCount === 0) return null;
        const armarioFilteredAssets = hasActiveSearch ? filteredAssets.filter(a => isCountryMatch(a.country, countryFilter) && a.locationId && a.locationId.toUpperCase().startsWith('ARM-')) : [];
        const armarioFilteredCount = armarioFilteredAssets.length;

        const defaultOrganizers = [
            { id: 1, name: 'ORG 1', slots: 28 },
            { id: 2, name: 'ORG 2', slots: 28 },
            { id: 3, name: 'ORG 3', slots: 28 }
        ];
        const organizers = depositoConfig?.armarioOrganizers || defaultOrganizers;

        // Robust check for organizer location match by id, org-id, or custom name
        const isOrgLoc = (locId, orgId, orgName) => {
            if (!locId) return false;
            const l = locId.toUpperCase().trim();
            const idPart = `ARM-O${orgId}-`;
            const orgIdPart = `ARM-ORG${orgId}-`;
            const namePart = orgName ? `ARM-${orgName.toUpperCase().trim()}-` : '';
            return l.startsWith(idPart) || l.startsWith(orgIdPart) || (namePart && l.startsWith(namePart));
        };

        const orgAssets = armarioAssets.filter(a => organizers.some(org => isOrgLoc(a.locationId, org.id, org.name)));
        const orgAssetsCount = orgAssets.length;
        const orgFilteredTotal = hasActiveSearch ? filteredAssets.filter(a => organizers.some(org => isOrgLoc(a.locationId, org.id, org.name))).length : 0;
        const iphAssets = armarioAssets.filter(a => a.locationId && a.locationId.toUpperCase().startsWith('ARM-IPH-'));
        const iphFilteredCount = hasActiveSearch ? filteredAssets.filter(a => a.locationId && a.locationId.toUpperCase().startsWith('ARM-IPH-')).length : 0;
        const samAssets = armarioAssets.filter(a => a.locationId && a.locationId.toUpperCase().startsWith('ARM-SAM-'));
        const samFilteredCount = hasActiveSearch ? filteredAssets.filter(a => a.locationId && a.locationId.toUpperCase().startsWith('ARM-SAM-')).length : 0;
        const eolAssets = armarioAssets.filter(a => a.locationId && a.locationId.toUpperCase().startsWith('ARM-CAJA-'));
        const eolFilteredCount = hasActiveSearch ? filteredAssets.filter(a => a.locationId && a.locationId.toUpperCase().startsWith('ARM-CAJA-')).length : 0;

        const getBoxCount = (prefix) => {
            let max = 0;
            armarioAssets.forEach(a => {
                if (a.locationId && a.locationId.toUpperCase().startsWith(prefix)) {
                    const numStr = a.locationId.toUpperCase().replace(prefix, '');
                    const num = parseInt(numStr, 10);
                    if (!isNaN(num) && num > max) max = num;
                }
            });
            return max;
        };

        const iphBoxCount = Math.max(6, getBoxCount('ARM-IPH-CAJA') + 1);
        const samBoxCount = Math.max(6, getBoxCount('ARM-SAM-CAJA') + 1);
        const eolBoxCount = Math.max(6, getBoxCount('ARM-CAJA-') + 1);

        const renderOrganizerCircle = (locId) => {
            const normLocId = (locId || '').toUpperCase().trim();
            const locationAssets = armarioAssets.filter(a => (a.locationId || '').toUpperCase().trim() === normLocId);
            const assetCount = locationAssets.length;
            const isSelected = (selectedLocation?.id || '').toUpperCase().trim() === normLocId || (auditLocation?.id || '').toUpperCase().trim() === normLocId;
            const isHighlighted = hasActiveSearch && (
                highlightedLocationIds.has(locId) || 
                highlightedLocationIds.has(normLocId)
            );
            const isNotHighlighted = hasActiveSearch && !isHighlighted;
            const filteredInSlot = hasActiveSearch ? filteredAssets.filter(a => (a.locationId || '').toUpperCase().trim() === normLocId).length : 0;

            let bgColor = 'transparent';
            let borderColor = 'var(--border)';

            if (assetCount > 0) {
                const colors = getLocationStatusColors(locationAssets);
                bgColor = colors.bgColor;
                borderColor = colors.borderColor;
            }
            if (isAuditMode && auditLocation?.id === locId) { bgColor = '#ec4899'; borderColor = '#db2777'; }

            const isFilteredHit = isHighlighted && filteredInSlot > 0;
            const numMatch = locId.match(/\d+$/);
            const num = numMatch ? parseInt(numMatch[0], 10) : 1;
            const alignLeft = ((num - 1) % 7) >= 3;
            const alignTop = num <= 14;
            const alignBottom = num >= 35;

            return (
                <div key={locId} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', position: 'relative', zIndex: isSelected ? 1001 : 1 }}>
                    <div 
                        onClick={(e) => handleScanLocation(locId, e)} data-warehouse-slot="true" data-slot-id={locId}
                        title={buildAssetTooltip(locationAssets, locId)}
                        className={isHighlighted && !isSelected ? 'blink-highlight search-pulse' : ''}
                        style={{
                            width: isFilteredHit ? '22px' : '18px',
                            height: isFilteredHit ? '22px' : '18px',
                            borderRadius: '50%',
                            background: isSelected ? '#eab308' : (isFilteredHit ? '#16a34a' : bgColor),
                            border: isSelected ? `2px solid ${isAuditMode ? '#6d28d9' : '#ca8a04'}` : (isFilteredHit ? '2px solid #14532d' : `1px solid ${borderColor}`),
                            cursor: 'pointer', transition: 'all 0.15s ease',
                            boxShadow: isSelected ? '0 0 8px rgba(234,179,8,0.4)' : (isFilteredHit ? '0 0 10px rgba(22,163,74,0.9)' : 'none'),
                            opacity: isNotHighlighted ? 0.2 : assetCount > 0 ? 1 : 0.4,
                            position: 'relative',
                            zIndex: isSelected ? 1002 : 1,
                            display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}
                    >
                        {isFilteredHit && (
                            <span style={{ fontSize: '10px', color: 'white', fontWeight: 900, lineHeight: 1 }}>✓</span>
                        )}
                        {renderSlotPopover(normLocId, isSelected, { alignLeft, alignTop, alignBottom })}
                    </div>
                </div>
            );
        };

        const handleQuickAdd = (e, locId) => {
            e.stopPropagation();
            const scannedId = window.prompt(`Agregar activo a ${locId}.\nEscanee o ingrese el ID/Serial:`);
            if (scannedId) {
                const val = scannedId.trim().toUpperCase();
                const searchNormAsset = normalizeId(val);
                const asset = assets.find(a => 
                    isCountryMatch(a.country, countryFilter) && (
                        normalizeId(a.id) === searchNormAsset || 
                        (a.serial && normalizeId(a.serial) === searchNormAsset) ||
                        (a.imei && a.imei !== '-' && normalizeId(a.imei) === searchNormAsset) ||
                        (a.imei2 && a.imei2 !== '-' && normalizeId(a.imei2) === searchNormAsset)
                    )
                );
                if (asset) {
                    confirmMapping(asset.id, locId);
                } else {
                    alert("Activo no encontrado: " + val);
                }
            }
        };

        const renderBox = (locId, iconType = 'box') => {
            const normLocId = (locId || '').toUpperCase().trim();
            const locationAssets = armarioAssets.filter(a => (a.locationId || '').toUpperCase().trim() === normLocId);
            const assetCount = locationAssets.length;
            // Count only filtered assets in this specific box (case-insensitive)
            const filteredInBox = hasActiveSearch ? filteredAssets.filter(a => (a.locationId || '').toUpperCase().trim() === normLocId).length : 0;
            const isSelected = (selectedLocation?.id || '').toUpperCase().trim() === normLocId || (auditLocation?.id || '').toUpperCase().trim() === normLocId;
            const isHighlighted = hasActiveSearch && (highlightedLocationIds.has(locId) || highlightedLocationIds.has(normLocId));
            const isNotHighlighted = hasActiveSearch && !isHighlighted;

            const boxNames = depositoConfig?.armarioBoxNames || {};
            const boxCustomName = boxNames[locId] || '';
            const boxNum = locId.match(/\d+$/)?.[0] || locId;

            const handleRenameBox = (e) => {
                e.stopPropagation();
                const newName = window.prompt(`Nombre / Modelo para la Caja #${boxNum} (${locId}):`, boxCustomName);
                if (newName !== null) {
                    const updatedBoxNames = { ...(depositoConfig?.armarioBoxNames || {}), [locId]: newName.trim() };
                    updateDepositoConfig({ ...depositoConfig, armarioBoxNames: updatedBoxNames });
                }
            };

            let borderColor = 'var(--border)';
            let bgColor = 'var(--background-secondary)';
            if (assetCount > 0) {
                borderColor = '#3b82f6';
                bgColor = '#eff6ff';
            }
            if (isSelected) {
                borderColor = '#ca8a04';
                bgColor = '#fef08a';
            }
            if (isAuditMode && auditLocation?.id === locId) {
                borderColor = '#8b5cf6';
                bgColor = '#f3e8ff';
            }

            const alignLeft = boxNum >= 4;
            return (
                <div 
                    key={locId}
                    onClick={(e) => handleScanLocation(locId, e)} data-warehouse-slot="true" data-slot-id={locId}
                    title={`${boxCustomName ? `${boxCustomName} (${locId})` : locId}\n${buildAssetTooltip(locationAssets, locId)}`}
                    className={isHighlighted && !isSelected ? 'blink-highlight search-pulse' : ''}
                    style={{
                        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between',
                        width: '76px', minHeight: '76px', borderRadius: '10px', padding: '6px 4px',
                        background: bgColor, border: `2px solid ${borderColor}`,
                        cursor: 'pointer', transition: 'all 0.15s ease',
                        boxShadow: isSelected ? '0 0 8px rgba(234,179,8,0.4)' : '0 2px 4px rgba(0,0,0,0.05)',
                        opacity: isNotHighlighted ? 0.2 : 1,
                        position: 'relative',
                        zIndex: isSelected ? 1002 : 1
                    }}
                >
                    {renderSlotPopover(locId, isSelected, { alignLeft, offsetX: 10 })}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', padding: '0 2px' }}>
                        <span style={{ fontSize: '0.65rem', fontWeight: 800, color: 'var(--text-secondary)', opacity: 0.8 }}>
                            #{boxNum}
                        </span>
                        <div 
                            onClick={handleRenameBox}
                            title="Nombrar / Cambiar modelo de esta caja"
                            style={{ cursor: 'pointer', color: '#3b82f6', display: 'flex', alignItems: 'center', opacity: 0.7 }}
                        >
                            <Edit3 size={10} />
                        </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1px', margin: '2px 0' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                            {iconType === 'box' ? <Package size={16} color={assetCount > 0 ? '#3b82f6' : '#9ca3af'} /> : <Smartphone size={16} color={assetCount > 0 ? '#3b82f6' : '#9ca3af'} />}
                            <span style={{ fontSize: '0.75rem', fontWeight: 900, color: hasActiveSearch && filteredInBox > 0 ? '#9ca3af' : 'var(--text-main)' }}>{assetCount}</span>
                        </div>
                        {hasActiveSearch && filteredInBox > 0 && (
                            <span style={{
                                fontSize: '0.82rem', fontWeight: 900,
                                color: 'white', background: '#16a34a',
                                padding: '1px 6px', borderRadius: '6px',
                                lineHeight: 1.3, letterSpacing: '-0.02em'
                            }}>
                                {filteredInBox}✓
                            </span>
                        )}
                    </div>

                    <div 
                        onClick={handleRenameBox}
                        title={boxCustomName ? `Modelo: ${boxCustomName} (Clic para cambiar)` : 'Clic para asignar nombre/modelo (Ej: iPhone 13)'}
                        style={{
                            fontSize: '0.58rem', fontWeight: 700, color: boxCustomName ? '#1e40af' : 'var(--text-secondary)',
                            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '68px',
                            textAlign: 'center', background: boxCustomName ? '#dbeafe' : 'rgba(0,0,0,0.04)',
                            padding: '1px 3px', borderRadius: '4px', width: '100%'
                        }}
                    >
                        {boxCustomName || '+ Nombre'}
                    </div>

                    {assetCount > 0 && (
                        <div 
                            onClick={(e) => handleQuickAdd(e, locId)}
                            style={{ position: 'absolute', top: '-6px', right: '-6px', background: '#3b82f6', color: 'white', borderRadius: '50%', width: '18px', height: '18px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 'bold', zIndex: 10, border: '2px solid white', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }}
                            title="Agregar otro equipo a esta caja"
                        >
                            +
                        </div>
                    )}
                </div>
            );
        };

        return (
            <Card style={{ flex: 1, padding: '0', display: 'flex', flexDirection: 'column', border: '2px solid #2563eb', overflow: 'visible', position: 'relative', marginBottom: '1.5rem' }}>
                <div style={{ background: '#eff6ff', padding: '1.25rem', borderBottom: '1px solid #bfdbfe', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <h2 style={{ fontSize: '1.2rem', fontWeight: 900, letterSpacing: '0.05em', margin: 0, color: '#1e3a8a' }}>ARMARIO CELULARES</h2>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#2563eb', backgroundColor: '#dbeafe', padding: '3px 8px', borderRadius: '12px' }}>
                            Depósito Centralizado
                        </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                        <Button
                            variant="ghost" size="xs" icon={Download}
                            onClick={(e) => {
                                e.stopPropagation();
                                const wb = XLSX.utils.book_new();
                                const data = armarioAssets.map(a => {
                                    let dateStr = '-';
                                    if (a.dateMapped) dateStr = new Date(a.dateMapped).toLocaleDateString();
                                    else if (a.dateLastUpdate) dateStr = new Date(a.dateLastUpdate).toLocaleDateString();
                                    else if (a.created_at) dateStr = new Date(a.created_at).toLocaleDateString();
                                    else if (a.date) dateStr = new Date(a.date).toLocaleDateString();
                                    return {
                                        'Ubicación': a.locationId || '-',
                                        'Modelo': a.hardwareSpec || a.model || a.name || '-',
                                        'N/P': a.partNumber || a.part_number || '-',
                                        'SN': a.serial || a.sn || '-',
                                        'Estado': a.status || '-',
                                        'Ingreso (Fecha)': dateStr
                                    };
                                });
                                const ws = XLSX.utils.json_to_sheet(data);
                                XLSX.utils.book_append_sheet(wb, ws, "Armario");
                                XLSX.writeFile(wb, `Export_Armario_${new Date().toISOString().split('T')[0]}.xlsx`);
                            }}
                            title="Exportar Armario Completo"
                            style={{ padding: '4px', color: '#2563eb' }}
                        />
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontSize: '0.9rem', color: '#1e3a8a', fontWeight: 800 }}>
                                {hasActiveSearch ? `${armarioFilteredCount} / ${armarioCount} EQUIPOS` : `${armarioCount} EQUIPOS`}
                            </span>
                            {hasActiveSearch && armarioFilteredCount > 0 && (
                                <span style={{
                                    background: '#16a34a', color: 'white',
                                    padding: '2px 8px', borderRadius: '8px',
                                    fontSize: '0.75rem', fontWeight: 900
                                }}>
                                    {armarioFilteredCount} en armario✓
                                </span>
                            )}
                        </div>
                    </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
                    <div style={{ padding: '1.25rem', borderBottom: '1px dashed var(--border)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-main)' }}>ESTANTE 1 (Superior) - Rotos / Reutilizados</span>
                                {hasActiveSearch && orgFilteredTotal > 0 && (
                                    <span style={{
                                        background: '#16a34a', color: 'white',
                                        padding: '2px 8px', borderRadius: '8px',
                                        fontSize: '0.75rem', fontWeight: 900
                                    }}>
                                        {orgFilteredTotal} en organizadores✓
                                    </span>
                                )}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                <Button
                                    variant="outline"
                                    size="xs"
                                    onClick={() => {
                                        const newOrgs = [...organizers];
                                        const nextId = newOrgs.length > 0 ? Math.max(...newOrgs.map(o => o.id)) + 1 : 1;
                                        newOrgs.push({ id: nextId, name: `ORG ${nextId}`, slots: 28 });
                                        updateDepositoConfig({ ...depositoConfig, armarioOrganizers: newOrgs });
                                    }}
                                    style={{ fontSize: '0.7rem', padding: '2px 8px', height: '24px', borderColor: 'var(--border)' }}
                                    title="Añadir nuevo organizador"
                                >
                                    + Agregar ORG
                                </Button>
                                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                    {hasActiveSearch && orgFilteredTotal > 0 ? `${orgFilteredTotal} de ${orgAssetsCount} Equipos` : `${orgAssetsCount} Equipos`}
                                </span>
                            </div>
                        </div>
                        <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                            {organizers.map((org, index) => {
                                const orgTotalAssets = armarioAssets.filter(a => isOrgLoc(a.locationId, org.id, org.name)).length;
                                const orgFilteredAssets = hasActiveSearch ? filteredAssets.filter(a => isOrgLoc(a.locationId, org.id, org.name)).length : 0;
                                return (
                                <div key={`org-${org.id}`} style={{ 
                                    background: 'var(--background-secondary)', 
                                    padding: '0.75rem', 
                                    borderRadius: '8px', 
                                    border: hasActiveSearch && orgFilteredAssets > 0 ? '2px solid #16a34a' : '1px solid var(--border)',
                                    boxShadow: hasActiveSearch && orgFilteredAssets > 0 ? '0 0 10px rgba(22,163,74,0.2)' : 'none',
                                    transition: 'all 0.2s ease'
                                }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                                        <div 
                                            style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                                            onClick={() => {
                                                const newName = window.prompt(`Ingrese nuevo nombre para el organizador (actual: ${org.name}):`, org.name);
                                                if (newName) {
                                                    const newOrgs = [...organizers];
                                                    newOrgs[index].name = newName;
                                                    updateDepositoConfig({ ...depositoConfig, armarioOrganizers: newOrgs });
                                                }
                                            }}
                                            title="Clic para cambiar nombre"
                                        >
                                            <span>{org.name}</span>
                                            <span style={{ color: '#3b82f6' }}>({orgTotalAssets})</span>
                                            {hasActiveSearch && orgFilteredAssets > 0 && (
                                                <span style={{
                                                    background: '#16a34a', color: 'white',
                                                    padding: '2px 7px', borderRadius: '6px',
                                                    fontSize: '0.75rem', fontWeight: 900,
                                                    boxShadow: '0 1px 3px rgba(0,0,0,0.2)'
                                                }}>
                                                    {orgFilteredAssets}✓
                                                </span>
                                            )}
                                            <Edit3 size={12} style={{ opacity: 0.5 }} />
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <div 
                                                style={{ fontSize: '0.65rem', color: 'var(--text-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', background: 'var(--background)', padding: '2px 4px', borderRadius: '4px', border: '1px solid var(--border)' }}
                                                onClick={() => {
                                                    const newSlots = window.prompt(`Ingrese cantidad de posiciones (actual: ${org.slots}):`, org.slots);
                                                    const parsed = parseInt(newSlots);
                                                    if (!isNaN(parsed) && parsed > 0) {
                                                        const newOrgs = [...organizers];
                                                        newOrgs[index].slots = parsed;
                                                        updateDepositoConfig({ ...depositoConfig, armarioOrganizers: newOrgs });
                                                    }
                                                }}
                                                title="Clic para cambiar cantidad de posiciones"
                                            >
                                                {org.slots} pos. <Edit3 size={10} style={{ opacity: 0.5 }} />
                                            </div>
                                            {isAdmin && (
                                                <div
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        if (orgTotalAssets > 0) {
                                                            alert(`No se puede eliminar "${org.name}" porque contiene ${orgTotalAssets} equipo(s). Mueva o retire los equipos primero.`);
                                                            return;
                                                        }
                                                        if (window.confirm(`¿Está seguro de eliminar el organizador "${org.name}"?`)) {
                                                            const newOrgs = organizers.filter(o => o.id !== org.id);
                                                            updateDepositoConfig({ ...depositoConfig, armarioOrganizers: newOrgs });
                                                        }
                                                    }}
                                                    title={`Eliminar organizador ${org.name}`}
                                                    style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', padding: '2px 4px', borderRadius: '4px', background: '#fef2f2', border: '1px solid #fecaca', color: '#ef4444' }}
                                                >
                                                    <Trash2 size={12} />
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px' }}>
                                        {Array.from({length: org.slots}, (_, i) => i + 1).map(pos => renderOrganizerCircle(`ARM-O${org.id}-${pos}`))}
                                    </div>
                                </div>
                            );})}
                        </div>
                    </div>

                    <div style={{ padding: '1.25rem', borderBottom: '1px dashed var(--border)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-main)' }}>ESTANTE 2 (Nuevos) - iPhones</span>
                                {hasActiveSearch && iphFilteredCount > 0 && (
                                    <span style={{
                                        background: '#16a34a', color: 'white',
                                        padding: '2px 8px', borderRadius: '8px',
                                        fontSize: '0.75rem', fontWeight: 900
                                    }}>
                                        {iphFilteredCount}✓
                                    </span>
                                )}
                            </div>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                {hasActiveSearch && iphFilteredCount > 0 ? `${iphFilteredCount} de ${iphAssets.length} Equipos` : `${iphAssets.length} Equipos`}
                            </span>
                        </div>
                        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                            {Array.from({length: iphBoxCount}, (_, i) => i + 1).map(boxNum => renderBox(`ARM-IPH-CAJA${boxNum}`, 'phone'))}
                        </div>
                    </div>

                    <div style={{ padding: '1.25rem', borderBottom: '1px dashed var(--border)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-main)' }}>ESTANTE 3 (Nuevos) - Samsungs</span>
                                {hasActiveSearch && samFilteredCount > 0 && (
                                    <span style={{
                                        background: '#16a34a', color: 'white',
                                        padding: '2px 8px', borderRadius: '8px',
                                        fontSize: '0.75rem', fontWeight: 900
                                    }}>
                                        {samFilteredCount}✓
                                    </span>
                                )}
                            </div>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                {hasActiveSearch && samFilteredCount > 0 ? `${samFilteredCount} de ${samAssets.length} Equipos` : `${samAssets.length} Equipos`}
                            </span>
                        </div>
                        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                            {Array.from({length: samBoxCount}, (_, i) => i + 1).map(boxNum => renderBox(`ARM-SAM-CAJA${boxNum}`, 'phone'))}
                        </div>
                    </div>

                    <div style={{ padding: '1.25rem', background: '#fef2f2' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#b91c1c' }}>BASE (Chatarra / EOL)</span>
                                {hasActiveSearch && eolFilteredCount > 0 && (
                                    <span style={{
                                        background: '#16a34a', color: 'white',
                                        padding: '2px 8px', borderRadius: '8px',
                                        fontSize: '0.75rem', fontWeight: 900
                                    }}>
                                        {eolFilteredCount}✓
                                    </span>
                                )}
                            </div>
                            <span style={{ fontSize: '0.75rem', color: '#b91c1c' }}>
                                {hasActiveSearch && eolFilteredCount > 0 ? `${eolFilteredCount} de ${eolAssets.length} Equipos` : `${eolAssets.length} Equipos`}
                            </span>
                        </div>
                        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                            {Array.from({length: eolBoxCount}, (_, i) => i + 1).map(boxNum => renderBox(`ARM-CAJA-${boxNum}`, 'box'))}
                        </div>
                    </div>
                </div>
            </Card>
        );
    };


    const renderAisle = (aisle, locations, totalAislesCount, listAislesArray, isHZone = false, isDepZone = false) => {
        let aisleAssetsCount = 0;
        let aisleAssets = [];
        if (isDepZone) {
            aisleAssets = assets.filter(a => 
                isCountryMatch(a.country, countryFilter) &&
                isAssetInDepAisle(a.locationId, aisle)
            );
        } else {
            aisleAssets = assets.filter(a => 
                isCountryMatch(a.country, countryFilter) &&
                locations.some(loc => isSameWarehouseLocation(a.locationId, loc.id))
            );
        }
        aisleAssetsCount = aisleAssets.length;
        
        let aisleOldestAssetId = null;
        let aisleNewestAssetId = null;
        if (aisleAssets.length > 1) {
            const validAssets = aisleAssets.filter(a => a.date || a.created_at || a.dateMapped || a.dateLastUpdate);
            const sortedByDate = [...validAssets].sort((a, b) => {
                const dateA = new Date(a.dateMapped || a.date || a.created_at || a.dateLastUpdate || 0).getTime();
                const dateB = new Date(b.dateMapped || b.date || b.created_at || b.dateLastUpdate || 0).getTime();
                return dateA - dateB;
            });
            if (sortedByDate.length > 1) {
                const oldestDate = new Date(sortedByDate[0].dateMapped || sortedByDate[0].date || sortedByDate[0].created_at || sortedByDate[0].dateLastUpdate).getTime();
                const newestDate = new Date(sortedByDate[sortedByDate.length - 1].dateMapped || sortedByDate[sortedByDate.length - 1].date || sortedByDate[sortedByDate.length - 1].created_at || sortedByDate[sortedByDate.length - 1].dateLastUpdate).getTime();
                if (oldestDate !== newestDate) {
                    aisleOldestAssetId = sortedByDate[0].id;
                    aisleNewestAssetId = sortedByDate[sortedByDate.length - 1].id;
                }
            }
        }
        
        const badgeColor = isDepZone ? '#10b981' : (isHZone ? '#64748b' : '#2563eb');
        
        return (
            <div key={aisle} style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 onClick={() => { setSelectedGroup(aisle); setSelectedLocation(null); }} style={{ fontSize: '0.78rem', fontWeight: 800, color: selectedGroup === aisle ? 'var(--primary-color)' : 'var(--text-secondary)', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0, cursor: 'pointer' }}>
                        <span style={{ borderBottom: selectedGroup === aisle ? '2px solid var(--primary-color)' : 'none' }}>{getDisplayAisle(aisle)}</span>
                        {currentUser?.role === 'admin' && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Button 
                                    variant="ghost" 
                                    size="xs" 
                                    icon={Edit3} 
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setRenameGroupOldName(aisle);
                                        
                                        let type = isLocDep(aisle) ? 'D' : (isLocH(aisle) ? 'H' : 'W');
                                        let mfg = detectManufacturer(aisle, manufacturers);
                                        let cat = getDisplayAisle(aisle);
                                        
                                        if (mfg !== 'NINGUNO') {
                                            // Handle known Apple prefixes
                                            const aliases = ['MBA ', 'MBA-', 'MBP ', 'MBP-', 'MACBOOK', 'IMAC', 'MAC '];
                                            let matchedAlias = '';
                                            if (mfg === 'APPLE') {
                                                for (let alias of aliases) {
                                                    if (cat.toUpperCase().startsWith(alias)) {
                                                        matchedAlias = alias;
                                                        break;
                                                    }
                                                }
                                                if (matchedAlias) {
                                                    cat = cat.substring(matchedAlias.length).trim();
                                                }
                                            } else {
                                                let substr = cat;
                                                if (substr.toUpperCase().startsWith(mfg + ' ')) {
                                                    substr = substr.substring(mfg.length + 1).trim();
                                                } else if (substr.toUpperCase().startsWith(mfg)) {
                                                    substr = substr.substring(mfg.length).trim();
                                                }
                                                cat = substr;
                                            }
                                        }

                                        setRenameGroupType(type);
                                        setRenameGroupManufacturer(mfg);
                                        setRenameGroupCategory(cat);
                                        
                                        if (type === 'D') {
                                            const config = depositoConfig[aisle] || { rows: 5, cols: 10 };
                                            setRenameGroupRows(config.rows);
                                            setRenameGroupCols(config.cols);
                                        }
                                        
                                        setIsRenameGroupModalOpen(true);
                                    }}
                                    style={{ padding: '2px', height: '16px', width: '16px', opacity: 0.5 }}
                                />
                                <Button 
                                    variant="ghost" 
                                    size="xs" 
                                    icon={Trash2} 
                                    onClick={(e) => handleDeleteGroup(aisle, e)}
                                    title="Eliminar Repisa"
                                    style={{ padding: '2px', height: '16px', width: '16px', opacity: 0.5, color: '#ef4444' }}
                                />
                            </div>
                        )}
                        {/* Botón imprimir nombre de repisa - visible para admin y Administrativo */}
                        {(currentUser?.role === 'admin' || currentUser?.role === 'Administrativo' || currentUser?.role === 'Gerencial') && isDepZone && (
                            <Button
                                variant="ghost"
                                size="xs"
                                icon={Printer}
                                onClick={(e) => { e.stopPropagation(); handlePrintRepisaLabel(aisle); }}
                                title={`Imprimir etiqueta: ${getDisplayAisle(aisle)}`}
                                style={{ padding: '2px', height: '16px', width: '16px', opacity: 0.6, color: '#0d9488' }}
                            />
                        )}
                        {(currentUser?.role === 'admin') && isDepZone && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginLeft: '4px', background: 'rgba(0,0,0,0.03)', padding: '2px 6px', borderRadius: '4px' }} onClick={e => e.stopPropagation()}>
                                <span style={{ fontSize: '0.65rem', color: 'var(--text-secondary)', marginRight: '2px' }}>Espacios:</span>
                                <Button
                                    variant="ghost"
                                    size="xs"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        const config = depositoConfig[aisle] || { rows: 5, cols: 10 };
                                        if (config.cols > 1) {
                                            updateDepositoConfig({ ...depositoConfig, [aisle]: { ...config, cols: config.cols - 1 } });
                                        }
                                    }}
                                    style={{ padding: '0', height: '16px', width: '16px', minHeight: '16px', fontSize: '12px', fontWeight: 'bold' }}
                                    title="Restar un espacio"
                                >
                                    -
                                </Button>
                                <span style={{ fontSize: '0.7rem', fontWeight: 800 }}>{(depositoConfig[aisle] || {cols: 10}).cols}</span>
                                <Button
                                    variant="ghost"
                                    size="xs"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        const config = depositoConfig[aisle] || { rows: 5, cols: 10 };
                                        if (config.cols < 50) {
                                            updateDepositoConfig({ ...depositoConfig, [aisle]: { ...config, cols: config.cols + 1 } });
                                        }
                                    }}
                                    style={{ padding: '0', height: '16px', width: '16px', minHeight: '16px', fontSize: '12px', fontWeight: 'bold' }}
                                    title="Sumar un espacio"
                                >
                                    +
                                </Button>
                            </div>
                        )}
                        {!groupByBrand && totalAislesCount > 1 && (
                            <div style={{ display: 'flex', gap: '1px', alignItems: 'center', background: 'rgba(0,0,0,0.03)', borderRadius: '4px', padding: '1px' }} onClick={e => e.stopPropagation()}>
                                <Button
                                    variant="ghost"
                                    size="xs"
                                    icon={ChevronUp}
                                    onClick={() => moveGroup(aisle, 'up')}
                                    disabled={listAislesArray.findIndex(([a]) => a === aisle) === 0}
                                    style={{ padding: '2px', height: '16px', width: '16px', opacity: listAislesArray.findIndex(([a]) => a === aisle) === 0 ? 0.25 : 0.6 }}
                                    title="Mover Arriba"
                                />
                                <Button
                                    variant="ghost"
                                    size="xs"
                                    icon={ChevronDown}
                                    onClick={() => moveGroup(aisle, 'down')}
                                    disabled={listAislesArray.findIndex(([a]) => a === aisle) === listAislesArray.length - 1}
                                    style={{ padding: '2px', height: '16px', width: '16px', opacity: listAislesArray.findIndex(([a]) => a === aisle) === listAislesArray.length - 1 ? 0.25 : 0.6 }}
                                    title="Mover Abajo"
                                />
                            </div>
                        )}
                    </h3>
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                        <Button
                            variant="ghost"
                            size="xs"
                            icon={Download}
                            onClick={(e) => {
                                e.stopPropagation();
                                const wb = XLSX.utils.book_new();
                                const data = aisleAssets.map(a => {
                                    let dateStr = '-';
                                    if (a.dateMapped) dateStr = new Date(a.dateMapped).toLocaleDateString();
                                    else if (a.dateLastUpdate) dateStr = new Date(a.dateLastUpdate).toLocaleDateString();
                                    else if (a.created_at) dateStr = new Date(a.created_at).toLocaleDateString();
                                    else if (a.date) dateStr = new Date(a.date).toLocaleDateString();
                                    const row = {
                                        'Ubicación': a.locationId || '-',
                                        'Modelo': a.hardwareSpec || a.model || a.name || '-',
                                        'N/P': a.partNumber || a.part_number || '-',
                                        'SN': a.serial || a.sn || '-',
                                        'Estado': a.status || '-',
                                        'Ingreso (Fecha)': dateStr
                                    };
                                    if (aisle === 'DEP-Z') {
                                        const rep = assetRepairs[a.id] || (a.serial ? assetRepairs[a.serial] : null);
                                        const calc = calculateRepairTotals(rep);
                                        const statusInfo = getRepairApprovalStatus(rep);
                                        row['1) Empresa Presupuesto'] = rep?.company || '-';
                                        row['Falla / Problema'] = rep?.issueDescription || '-';
                                        row['Revisión Proveedor'] = rep?.vendorReview || '-';
                                        row['2) Valor Reparación'] = rep?.repairCost ?? 0;
                                        row['Moneda Reparación'] = rep?.repairCurrency || 'USD';
                                        row['3) Gasto Adicional'] = rep?.additionalCost ?? 0;
                                        row['Moneda Gasto Adic.'] = rep?.additionalCurrency || 'USD';
                                        row['4) Total Presupuestado (USD)'] = Number(calc.totalUSD.toFixed(2));
                                        row['Total Presupuestado (ARS)'] = Number(calc.totalARS.toFixed(2));
                                        row['Tipo de Cambio Ref.'] = calc.exRate;
                                        row['5) Estado Aprobación'] = statusInfo.label;
                                        row['Aprobado / No Aprobado Por'] = statusInfo.by || '-';
                                        row['Fecha Decisión'] = statusInfo.date ? formatApprovalDateTime(statusInfo.date) : '-';
                                        row['Notas'] = rep?.notes || '-';
                                    }
                                    return row;
                                });
                                const ws = XLSX.utils.json_to_sheet(data);
                                XLSX.utils.book_append_sheet(wb, ws, "Equipos");
                                XLSX.writeFile(wb, `Export_${aisle}_${new Date().toISOString().split('T')[0]}.xlsx`);
                            }}
                            title={`Exportar equipos de ${getDisplayAisle(aisle)}`}
                            style={{ padding: '2px', height: '18px', width: '18px', opacity: 0.7, color: '#10b981', marginRight: '8px' }}
                        />
                        <span style={{ fontSize: '0.7rem', color: badgeColor, fontWeight: 700 }}>
                            {aisleAssetsCount} EQUIPOS
                        </span>
                    </div>
                </div>
                
                {/* Cell grid box */}
                {isDepZone ? (() => {
                    const rawConfig = depositoConfig[aisle] || { rows: 5, cols: 10 };
                    let maxRows = Number(rawConfig.rows) || 5;
                    let maxCols = Number(rawConfig.cols) || 10;
                    aisleAssets.forEach(a => {
                        const parsed = parseDepLocation(a.locationId);
                        if (parsed) {
                            const r = parseInt(parsed.estante, 10);
                            const c = parseInt(parsed.pos, 10);
                            if (!isNaN(r) && r > maxRows && r <= 20) maxRows = r;
                            if (!isNaN(c) && c > maxCols && c <= 50) maxCols = c;
                        }
                    });
                    const config = { ...rawConfig, rows: maxRows, cols: maxCols };
                    const estantesIndices = Array.from({ length: config.rows }, (_, i) => config.rows - i);
                    const posIndices = Array.from({ length: config.cols }, (_, i) => i + 1);

                    // Agrupar equipos de esta repisa por modelo (con desglose por estado para tooltip)
                    const aisleModelStats = (() => {
                        const byModel = Object.create(null);
                        aisleAssets.forEach(a => {
                            const modelName = String(a?.name || a?.model || 'Sin modelo').trim() || 'Sin modelo';
                            if (!byModel[modelName]) {
                                byModel[modelName] = { model: modelName, count: 0, statuses: Object.create(null) };
                            }
                            byModel[modelName].count += 1;
                            const st = a?.status === 'Disponible' ? 'Nuevo' : (a?.status || 'Sin estado');
                            byModel[modelName].statuses[st] = (byModel[modelName].statuses[st] || 0) + 1;
                        });
                        return Object.values(byModel).sort((a, b) => {
                            if (b.count !== a.count) return b.count - a.count;
                            return a.model.localeCompare(b.model);
                        });
                    })();
                    const isModelsExpanded = Boolean(expandedModelShelves[aisle]);
                    const MAX_VISIBLE_MODEL_CHIPS = 5;
                    const visibleModelStats = isModelsExpanded
                        ? aisleModelStats
                        : aisleModelStats.slice(0, MAX_VISIBLE_MODEL_CHIPS);
                    const hiddenModelsCount = Math.max(0, aisleModelStats.length - MAX_VISIBLE_MODEL_CHIPS);
                    const isShelfModelFiltering = shelfModelFilter?.aisle === aisle;

                    return (
                    <div style={{ 
                        display: 'flex', 
                        flexDirection: 'column', 
                        gap: '6px',
                        background: 'var(--background)',
                        padding: '16px 12px 12px 12px',
                        borderRadius: '8px',
                        border: '1px solid #a7f3d0'
                    }}>
                        <div style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '6px',
                            marginBottom: '8px',
                            paddingLeft: '24px'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#065f46' }}>
                                    Total dispositivos en {getDisplayAisle(aisle)}: {aisleAssetsCount}
                                </span>
                                {isShelfModelFiltering && (
                                    <button
                                        type="button"
                                        onClick={() => setShelfModelFilter(null)}
                                        style={{
                                            fontSize: '0.68rem',
                                            fontWeight: 700,
                                            padding: '2px 8px',
                                            borderRadius: '999px',
                                            border: '1px solid #a7f3d0',
                                            background: '#ecfdf5',
                                            color: '#047857',
                                            cursor: 'pointer'
                                        }}
                                    >
                                        ✕ Quitar resaltado
                                    </button>
                                )}
                            </div>
                            {aisleModelStats.length > 0 && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                                    {visibleModelStats.map(item => {
                                        const isActiveChip = isShelfModelFiltering && shelfModelFilter?.model === item.model;
                                        const statusBreakdown = Object.entries(item.statuses)
                                            .map(([st, cnt]) => `${cnt} ${st}`)
                                            .join(' · ');
                                        return (
                                            <button
                                                key={item.model}
                                                type="button"
                                                onClick={() => {
                                                    setShelfModelFilter(prev =>
                                                        prev?.aisle === aisle && prev?.model === item.model
                                                            ? null
                                                            : { aisle, model: item.model }
                                                    );
                                                }}
                                                title={`${item.model} — ${item.count} equipo${item.count === 1 ? '' : 's'} en ${getDisplayAisle(aisle)} (${statusBreakdown}). Clic para resaltar en esta repisa.`}
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '5px',
                                                    padding: '2px 8px',
                                                    borderRadius: '999px',
                                                    fontSize: '0.7rem',
                                                    fontWeight: 600,
                                                    cursor: 'pointer',
                                                    border: `1px solid ${isActiveChip ? '#059669' : '#d1fae5'}`,
                                                    background: isActiveChip ? '#059669' : '#ffffff',
                                                    color: isActiveChip ? '#ffffff' : '#065f46',
                                                    transition: 'all 0.12s ease',
                                                    maxWidth: '280px'
                                                }}
                                            >
                                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {item.model}
                                                </span>
                                                <span style={{
                                                    fontWeight: 800,
                                                    padding: '0 5px',
                                                    borderRadius: '999px',
                                                    fontSize: '0.68rem',
                                                    background: isActiveChip ? 'rgba(255,255,255,0.22)' : '#dcfce7',
                                                    color: isActiveChip ? '#ffffff' : '#047857',
                                                    flexShrink: 0
                                                }}>
                                                    {item.count}
                                                </span>
                                            </button>
                                        );
                                    })}
                                    {hiddenModelsCount > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setExpandedModelShelves(prev => ({ ...prev, [aisle]: !prev[aisle] }))}
                                            style={{
                                                padding: '2px 8px',
                                                borderRadius: '999px',
                                                fontSize: '0.69rem',
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                                border: '1px dashed #6ee7b7',
                                                background: '#f0fdf4',
                                                color: '#047857'
                                            }}
                                        >
                                            {isModelsExpanded ? 'Ver menos' : `+${hiddenModelsCount} más`}
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>

                        {aisle === 'DEP-Z' && (() => {
                            const zAssets = assets.filter(a => isCountryMatch(a.country, countryFilter) && isAssetInDepAisle(a.locationId, 'DEP-Z'));
                            let totalBudgetUSD = 0;
                            let totalBudgetARS = 0;
                            let approvedCount = 0;
                            let rejectedCount = 0;
                            let pendingCount = 0;
                            zAssets.forEach(a => {
                                const rep = assetRepairs[a.id] || (a.serial ? assetRepairs[a.serial] : null);
                                if (rep) {
                                    const calc = calculateRepairTotals(rep);
                                    totalBudgetUSD += calc.totalUSD;
                                    totalBudgetARS += calc.totalARS;
                                    const statusInfo = getRepairApprovalStatus(rep);
                                    if (statusInfo.isApproved) approvedCount++;
                                    else if (statusInfo.isRejected) rejectedCount++;
                                    else pendingCount++;
                                } else {
                                    pendingCount++;
                                }
                            });

                            return (
                                <div style={{
                                    background: 'linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%)',
                                    border: '1.5px solid #c4b5fd',
                                    borderRadius: '8px',
                                    padding: '0.65rem 0.9rem',
                                    marginBottom: '0.75rem',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    flexWrap: 'wrap',
                                    gap: '0.5rem'
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <span style={{ fontSize: '1.3rem' }}>🛠️</span>
                                        <div>
                                            <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#5b21b6' }}>
                                                Control de Presupuestos de Reparación (Repisa Z)
                                            </div>
                                            <div style={{ fontSize: '0.7rem', color: '#6d28d9' }}>
                                                Equipos para reparación: empresa, presupuestos y aprobaciones (T/C mes: ${currentExchangeRate.toLocaleString('es-AR')})
                                            </div>
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.75rem' }}>
                                            <span style={{ background: '#dcfce7', color: '#15803d', fontWeight: 800, padding: '3px 8px', borderRadius: '12px', border: '1px solid #86efac' }}>
                                                ✓ {approvedCount} Aprobados
                                            </span>
                                            <span style={{ background: '#fee2e2', color: '#991b1b', fontWeight: 800, padding: '3px 8px', borderRadius: '12px', border: '1px solid #fca5a5' }}>
                                                ✕ {rejectedCount} No Aprobados
                                            </span>
                                            <span style={{ background: '#fef3c7', color: '#b45309', fontWeight: 800, padding: '3px 8px', borderRadius: '12px', border: '1px solid #fde68a' }}>
                                                ⏳ {pendingCount} Pendientes
                                            </span>
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', background: '#ffffff', padding: '4px 10px', borderRadius: '8px', border: '1px solid #ddd6fe' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <span style={{ fontSize: '0.72rem', color: '#6d28d9', fontWeight: 700 }}>Total:</span>
                                                <span style={{ fontSize: '0.95rem', fontWeight: 900, color: '#4c1d95' }}>
                                                    USD ${totalBudgetUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </span>
                                            </div>
                                            <span style={{ fontSize: '0.65rem', color: '#7c3aed', fontWeight: 600 }}>
                                                ≈ ARS ${Math.round(totalBudgetARS).toLocaleString('es-AR')}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            );
                        })()}
                        
                        {estantesIndices.map(estante => {
                            const isEstanteSelected = selectedLocation?.id && (
                                selectedLocation.id.startsWith(`${aisle}-${estante}-`) ||
                                (parseDepLocation(selectedLocation.id)?.canonicalAisle === normalizeDepAisle(aisle) && String(parseDepLocation(selectedLocation.id)?.estante) === String(estante))
                            );
                            return (
                            <div key={`estante-${estante}`} style={{ display: 'flex', alignItems: 'center', gap: '8px', position: 'relative', zIndex: isEstanteSelected ? 1000 : 1 }}>
                                <div style={{ width: '16px', textAlign: 'right', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                                    {estante}
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: `repeat(${config.cols}, 1fr)`, gap: '6px', flex: 1, position: 'relative' }}>
                                    {posIndices.map(pos => {
                                        const locId = `${aisle}-${estante}-${pos}`;
                                        const normLocId = (locId || '').toUpperCase().trim();
                                        const locationAssets = depAssetsByCanonicalLoc.get(normLocId) || [];
                                        const assetCount = locationAssets.length;
                                        
                                        const isSelected = isSameWarehouseLocation(selectedLocation?.id, locId) || isSameWarehouseLocation(auditLocation?.id, locId);
                                        
                                        let bgColor = 'transparent';
                                        let borderColor = 'var(--border)';

                                        if (assetCount > 0) {
                                            const colors = getLocationStatusColors(locationAssets);
                                            bgColor = colors.bgColor;
                                            borderColor = colors.borderColor;
                                        }
                                        
                                        if (isAuditMode && auditLocation?.id === locId) {
                                            bgColor = '#ec4899';
                                            borderColor = '#db2777';
                                        }

                                        const matchesGlobalSearch = hasActiveSearch && (
                                            highlightedLocationIds.has(locId) || 
                                            highlightedLocationIds.has(normLocId)
                                        );
                                        const matchesShelfModel = isShelfModelFiltering && locationAssets.some(
                                            a => (String(a?.name || a?.model || 'Sin modelo').trim() || 'Sin modelo') === shelfModelFilter.model
                                        );
                                        const isHighlighted = matchesGlobalSearch || matchesShelfModel;
                                        const isNotHighlighted = (hasActiveSearch && !matchesGlobalSearch) || (isShelfModelFiltering && !matchesShelfModel);
                                        const alignLeft = pos > (config.cols / 2);
                                        const alignTop = estante >= config.rows - 1;
                                        const alignBottom = estante <= 2;
                                        return (
                                            <div 
                                                key={`pos-${pos}`}
                                                onDragOver={(e) => {
                                                    if (!isDragMoveMode || !dragSourceRef.current) return;
                                                    e.preventDefault();
                                                    e.dataTransfer.dropEffect = 'move';
                                                    const slotEl = e.currentTarget.querySelector('[data-warehouse-slot="true"]');
                                                    if (slotEl && dragOverElRef.current !== slotEl) {
                                                        if (dragOverElRef.current) {
                                                            dragOverElRef.current.classList.remove('wh-drag-target-empty', 'wh-drag-target-occupied');
                                                        }
                                                        if (!isSameWarehouseLocation(dragSourceRef.current.locId, locId)) {
                                                            slotEl.classList.add(assetCount > 0 ? 'wh-drag-target-occupied' : 'wh-drag-target-empty');
                                                            dragOverElRef.current = slotEl;
                                                        } else {
                                                            dragOverElRef.current = null;
                                                        }
                                                    }
                                                }}
                                                onDragLeave={(e) => {
                                                    if (!e.currentTarget.contains(e.relatedTarget)) {
                                                        const slotEl = e.currentTarget.querySelector('[data-warehouse-slot="true"]');
                                                        if (slotEl && dragOverElRef.current === slotEl) {
                                                            slotEl.classList.remove('wh-drag-target-empty', 'wh-drag-target-occupied');
                                                            dragOverElRef.current = null;
                                                        }
                                                    }
                                                }}
                                                onDrop={(e) => {
                                                    e.preventDefault();
                                                    if (!isDragMoveMode) return;
                                                    let parsedPayload = null;
                                                    try {
                                                        const raw = e.dataTransfer.getData('text/plain');
                                                        if (raw && raw.startsWith('{')) parsedPayload = JSON.parse(raw);
                                                    } catch (_) {}
                                                    handleDropAssetOnSlot(locId, locationAssets, parsedPayload);
                                                }}
                                                style={{
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    alignItems: 'center',
                                                    gap: '4px',
                                                    padding: isDragMoveMode ? '3px 0' : 0,
                                                    position: 'relative',
                                                    zIndex: isSelected ? 1001 : 1
                                                }}
                                            >
                                                <div 
                                                    draggable={isDragMoveMode && assetCount > 0}
                                                    onDragStart={(e) => {
                                                        if (!isDragMoveMode || assetCount === 0 || isMovingDragRef.current) {
                                                            e.preventDefault();
                                                            return;
                                                        }
                                                        const payload = {
                                                            locId,
                                                            assetIds: locationAssets.map(a => a.id),
                                                            count: assetCount
                                                        };
                                                        dragSourceRef.current = payload;
                                                        e.dataTransfer.effectAllowed = 'move';
                                                        e.dataTransfer.setData('text/plain', JSON.stringify(payload));
                                                        const el = e.currentTarget;
                                                        requestAnimationFrame(() => {
                                                            if (dragSourceElRef.current && dragSourceElRef.current !== el) {
                                                                dragSourceElRef.current.classList.remove('wh-drag-source');
                                                            }
                                                            el.classList.add('wh-drag-source');
                                                            dragSourceElRef.current = el;
                                                        });
                                                    }}
                                                    onDragEnd={() => {
                                                        dragSourceRef.current = null;
                                                        clearDragHighlights();
                                                    }}
                                                    onClick={(e) => handleScanLocation(locId, e)} 
                                                    data-warehouse-slot="true" 
                                                    data-slot-id={locId}
                                                    data-highlighted={isHighlighted ? "true" : undefined}
                                                    title={isDragMoveMode
                                                        ? (assetCount > 0
                                                            ? `Arrastrá para mover (${locId}) — ${buildAssetTooltip(locationAssets, locId)}`
                                                            : `Soltá aquí para mover a ${locId}`)
                                                        : buildAssetTooltip(locationAssets, locId)}
                                                    className={isHighlighted && !isSelected ? 'blink-highlight search-pulse' : ''}
                                                    style={{
                                                        width: '22px',
                                                        height: '22px',
                                                        borderRadius: '50%',
                                                        background: isSelected ? '#eab308' : bgColor,
                                                        border: isSelected
                                                            ? `2px solid ${isAuditMode ? '#6d28d9' : '#ca8a04'}`
                                                            : (isDragMoveMode && assetCount === 0 ? '1.5px dashed #94a3b8' : `1px solid ${borderColor}`),
                                                        cursor: isDragMoveMode ? (assetCount > 0 ? 'grab' : 'copy') : 'pointer',
                                                        transition: 'transform 0.12s ease, box-shadow 0.12s ease, opacity 0.12s ease',
                                                        boxShadow: isSelected ? '0 0 8px rgba(234,179,8,0.4)' : 'none',
                                                        opacity: isNotHighlighted ? 0.2 : (assetCount > 0 ? 1 : (isDragMoveMode ? 0.72 : 0.4)),
                                                        position: 'relative',
                                                        zIndex: isSelected ? 1002 : (isHighlighted ? 99 : 1)
                                                    }}
                                                >
                                                    {locationAssets.some(a => a.id === aisleOldestAssetId) && (
                                                        <div style={{ position: 'absolute', top: '-6px', right: '-6px', fontSize: '10px', zIndex: 10 }} title="Equipo más antiguo en esta ubicación (FIFO)">
                                                            ⏳
                                                        </div>
                                                    )}
                                                    {locationAssets.some(a => a.id === aisleNewestAssetId) && (
                                                        <div style={{ position: 'absolute', top: '-6px', left: '-6px', fontSize: '10px', zIndex: 10 }} title="Equipo más nuevo en esta ubicación">
                                                            ✨
                                                        </div>
                                                    )}
                                                    {/* In Repisa Z, show mini badge for repair approval status */}
                                                    {isDepZone && aisle === 'DEP-Z' && assetCount > 0 && (() => {
                                                        const a = locationAssets[0];
                                                        const rep = a ? (assetRepairs[a.id] || (a.serial ? assetRepairs[a.serial] : null)) : null;
                                                        const statusInfo = getRepairApprovalStatus(rep);
                                                        let bg = '#f59e0b';
                                                        let icon = '⏳';
                                                        let title = `Pendiente de aprobación (${rep?.company || 'Sin presupuesto'})`;
                                                        if (statusInfo.isApproved) {
                                                            bg = '#16a34a';
                                                            icon = '✓';
                                                            title = `Reparación Aprobada (${rep?.company || 'Taller'}) por ${statusInfo.by || 'Admin'}`;
                                                        } else if (statusInfo.isRejected) {
                                                            bg = '#dc2626';
                                                            icon = '✕';
                                                            title = `Reparación NO Aprobada (${rep?.company || 'Taller'}) por ${statusInfo.by || 'Admin'}`;
                                                        }

                                                        return (
                                                            <div 
                                                                style={{ 
                                                                    position: 'absolute', 
                                                                    top: '-5px', 
                                                                    right: '-5px', 
                                                                    fontSize: '8.5px', 
                                                                    zIndex: 10,
                                                                    background: bg,
                                                                    color: 'white',
                                                                    borderRadius: '50%',
                                                                    width: '14px',
                                                                    height: '14px',
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'center',
                                                                    fontWeight: 900,
                                                                    border: '1.5px solid white',
                                                                    boxShadow: '0 1px 3px rgba(0,0,0,0.2)'
                                                                }} 
                                                                title={title}
                                                            >
                                                                {icon}
                                                            </div>
                                                        );
                                                    })()}
                                                    {renderSlotPopover(locId, isSelected, { alignLeft, alignTop, alignBottom })}
                                                </div>
                                                {estante === 1 && (
                                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 600, marginTop: '2px' }}>
                                                        {pos}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                            );
                        })}
                    </div>
                );
                })() : (
                    <div style={{ 
                        display: 'grid', 
                        gridTemplateColumns: 'repeat(auto-fill, minmax(22px, 1fr))', 
                        gap: '6px',
                        background: 'var(--background-secondary)',
                        padding: '8px',
                        borderRadius: '8px',
                        border: '1px dashed var(--border)'
                    }}>
                        {locations.sort((a,b) => a.id.localeCompare(b.id)).map((loc, index) => {
                            const locationAssets = assets.filter(a => 
                                isCountryMatch(a.country, countryFilter) &&
                                a.locationId === loc.id
                            );
                            const assetCount = locationAssets.length;
                            const isSelected = selectedLocation?.id === loc.id || auditLocation?.id === loc.id;
                            
                            let bgColor = 'var(--surface)';
                            let textColor = 'var(--text-main)';
                            let borderColor = 'var(--border)';
                            let borderStyle = 'solid';

                            if (assetCount > 0) {
                                textColor = 'white';
                                const status = locationAssets[0]?.status;
                                if ((status || '').toLowerCase().includes('reparac')) {
                                    bgColor = '#8b5cf6';
                                } else if (['Mantenimiento', 'Dañado'].includes(status)) {
                                    bgColor = '#f97316';
                                } else if (status === 'Asignado') {
                                    bgColor = '#84cc16';
                                } else {
                                    bgColor = '#2563eb';
                                }
                                borderColor = 'transparent';
                            } else {
                                borderStyle = 'dashed';
                            }

                            if (isAuditMode && auditLocation?.id === loc.id) {
                                bgColor = '#8b5cf6';
                                textColor = 'white';
                                borderColor = 'transparent';
                            }

                            const isHighlighted = hasActiveSearch && highlightedLocationIds.has(loc.id);
                            const isNotHighlighted = hasActiveSearch && !highlightedLocationIds.has(loc.id);
                            return (
                                <div 
                                    key={loc.id}
                                    onClick={(e) => handleScanLocation(loc.id, e)} data-warehouse-slot="true" data-slot-id={loc.id}
                                    title={buildAssetTooltip(locationAssets, loc.id)}
                                    className={isHighlighted && !isSelected ? 'search-pulse' : ''}
                                    style={{
                                        aspectRatio: '1.4/1',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        background: isSelected ? '#eab308' : bgColor,
                                        color: isHighlighted ? '#713f12' : textColor,
                                        borderRadius: '6px',
                                        border: isSelected ? `2px solid ${isAuditMode ? '#8b5cf6' : '#ca8a04'}` : `1px ${borderStyle} ${borderColor}`,
                                        cursor: 'pointer',
                                        transition: 'all 0.15s ease',
                                        boxShadow: isSelected ? '0 0 8px rgba(234,179,8,0.4)' : 'none',
                                        opacity: isNotHighlighted ? 0.2 : 1,
                                        position: 'relative',
                                        zIndex: isSelected ? 1002 : 1
                                    }}
                                >
                                    {locationAssets.some(a => a.id === aisleOldestAssetId) && (
                                        <div style={{ position: 'absolute', top: '-6px', right: '-6px', fontSize: '10px', zIndex: 10 }} title="Equipo más antiguo en esta ubicación (FIFO)">
                                            ⏳
                                        </div>
                                    )}
                                    {locationAssets.some(a => a.id === aisleNewestAssetId) && (
                                        <div style={{ position: 'absolute', top: '-6px', left: '-6px', fontSize: '10px', zIndex: 10 }} title="Equipo más nuevo en esta ubicación">
                                            ✨
                                        </div>
                                    )}
                                    {renderCellContent(loc, assetCount, locationAssets)}
                                    {renderSlotPopover(loc.id, isSelected, { alignLeft: (index % 6) >= 3 })}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        );
    };

    // Donut chart angles calculation
    const total = statusCounts.total;
    const percentNuevos = (statusCounts.nuevos / total) * 100;
    const percentReutilizados = (statusCounts.reutilizados / total) * 100;
    const percentReparacion = ((statusCounts.reparacion || 0) / total) * 100;

    // Export Zona Cajas (entire Zona Cajas or a specific Caja) to a 2-sheet Excel workbook
    const handleExportZonaCajasExcel = (specificLocId = null) => {
        try {
            const getCajaNumber = (locId) => {
                const m = String(locId || '').toUpperCase().match(/^CAJA-(\d+)/);
                return m ? parseInt(m[1], 10) : 999999;
            };

            const targetAssets = assets
                .filter(a => {
                    if (!isCountryMatch(a.country, countryFilter)) return false;
                    if (!a.locationId) return false;
                    if (specificLocId) {
                        return isSameWarehouseLocation(a.locationId, specificLocId);
                    }
                    return String(a.locationId).toUpperCase().startsWith('CAJA-');
                })
                .sort((a, b) => {
                    const nA = getCajaNumber(a.locationId);
                    const nB = getCajaNumber(b.locationId);
                    if (nA !== nB) return nA - nB;
                    return String(a.locationId || '').localeCompare(String(b.locationId || ''));
                });

            if (targetAssets.length === 0) {
                alert(specificLocId ? `No hay equipos en ${specificLocId} para exportar.` : 'No hay equipos en Zona Cajas para exportar.');
                return;
            }

            const detailRows = targetAssets.map(a => {
                const cajaNum = getCajaNumber(a.locationId);
                let dateStr = '-';
                if (a.dateMapped) dateStr = new Date(a.dateMapped).toLocaleDateString('es-AR');
                else if (a.dateLastUpdate) dateStr = new Date(a.dateLastUpdate).toLocaleDateString('es-AR');
                else if (a.created_at) dateStr = new Date(a.created_at).toLocaleDateString('es-AR');
                else if (a.date) dateStr = new Date(a.date).toLocaleDateString('es-AR');

                const cleanNotes = String(a.notes || '')
                    .replace(/\[CON CARGADOR\]\s*\n?/gi, '')
                    .replace(/\[BORRADO DE FABRICA\]\s*\n?/gi, '')
                    .trim();

                return {
                    'N° de Caja': cajaNum !== 999999 ? cajaNum : '-',
                    'Ubicación': a.locationId || '-',
                    'ID Activo': a.id || '-',
                    'Tipo': a.type || '-',
                    'Marca (OEM)': a.oem || '-',
                    'Nombre / Modelo': a.name || a.model || '-',
                    'Hardware Spec': a.hardwareSpec || a.hardware_spec || '-',
                    'Modelo Técnico': a.modelNumber || a.model_number || '-',
                    'N/P (Part Number)': a.partNumber || a.part_number || '-',
                    'SN (Número de Serie)': a.serial || a.sn || '-',
                    'IMEI': (a.imei && a.imei !== '-') ? a.imei : '-',
                    'Estado': a.status || '-',
                    'Caso SFDC': a.sfdcCase || a.sfdc_case || '-',
                    'Orden de Compra (PO)': a.purchaseOrder || a.purchase_order || '-',
                    'Incluye Cargador': a.hasCharger ? 'Sí' : 'No',
                    'Borrado de Fábrica': a.isFactoryReset ? 'Sí' : 'No',
                    'Ingreso a Caja (Fecha)': dateStr,
                    'Fecha EOL': a.eolDate || a.eol_date || '-',
                    'Notas': cleanNotes || '-'
                };
            });

            // Group by box for Sheet 2 ("Resumen por Caja")
            const boxMap = new Map();
            targetAssets.forEach(a => {
                const loc = String(a.locationId || '-').toUpperCase();
                if (!boxMap.has(loc)) {
                    boxMap.set(loc, []);
                }
                boxMap.get(loc).push(a);
            });

            const summaryRows = Array.from(boxMap.entries())
                .sort(([locA], [locB]) => getCajaNumber(locA) - getCajaNumber(locB))
                .map(([loc, list]) => {
                    const cajaNum = getCajaNumber(loc);
                    const statusCountsMap = {};
                    const modelCountsMap = {};
                    list.forEach(item => {
                        const st = item.status || 'Sin Estado';
                        statusCountsMap[st] = (statusCountsMap[st] || 0) + 1;
                        const mod = item.name || item.model || 'Sin Modelo';
                        modelCountsMap[mod] = (modelCountsMap[mod] || 0) + 1;
                    });
                    const estadosStr = Object.entries(statusCountsMap).map(([st, c]) => `${c} ${st}`).join(', ');
                    const modelosStr = Object.entries(modelCountsMap).map(([m, c]) => `${c}x ${m}`).join(' | ');
                    const serialesStr = list.map(item => item.serial || item.sn || item.imei || item.id).filter(Boolean).join(', ');

                    return {
                        'N° de Caja': cajaNum !== 999999 ? cajaNum : '-',
                        'Código Caja': loc,
                        'Cantidad de Equipos': list.length,
                        'Estados': estadosStr,
                        'Modelos en Caja': modelosStr,
                        'Seriales (S/N)': serialesStr
                    };
                });

            const wb = XLSX.utils.book_new();
            const wsDetail = XLSX.utils.json_to_sheet(detailRows);
            const wsSummary = XLSX.utils.json_to_sheet(summaryRows);

            XLSX.utils.book_append_sheet(wb, wsDetail, 'Equipos en Cajas');
            XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumen por Caja');

            const dateTag = new Date().toISOString().split('T')[0];
            const fileName = specificLocId
                ? `Export_${specificLocId}_${countryFilter}_${dateTag}.xlsx`
                : `Export_Zona_Cajas_${countryFilter}_${dateTag}.xlsx`;

            XLSX.writeFile(wb, fileName);
        } catch (err) {
            console.error('Error exporting Zona Cajas Excel:', err);
            alert('Error al exportar Excel de Zona Cajas.');
        }
    };

    // Helper to render customized text lines in grid cells
        const renderSelectionInfoContent = (isFloating = false, onClose = null) => {
        if (!selectedLocation) {
            if (isFloating) return null;
            return (
                <Card style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', color: 'var(--text-secondary)', minHeight: '180px' }}>
                    <History size={32} style={{ opacity: 0.15, marginBottom: '0.75rem' }} />
                    <p style={{ fontSize: '0.8rem', margin: 0 }}>Seleccione una ubicación en el mapa para ver sus detalles.</p>
                </Card>
            );
        }

        const locationAssets = assets.filter(a => isCountryMatch(a.country, countryFilter) && isSameWarehouseLocation(a.locationId, selectedLocation.id));
        const asset = selectedAssetId ? locationAssets.find(a => a.id === selectedAssetId) : (locationAssets.length === 1 ? locationAssets[0] : null);

        if (isFloating) {
            return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.78rem' }}>
                    {/* Header: Draggable Location Bar & Close */}
                    <div
                        data-popover-drag-handle="true"
                        onMouseDown={handlePopoverDragStart}
                        onTouchStart={handlePopoverDragStart}
                        title="Arrastrar con el mouse para mover esta tarjeta"
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            borderBottom: '1px solid var(--border)',
                            padding: '0.35rem 0.45rem',
                            margin: '-0.45rem -0.45rem 0.1rem -0.45rem',
                            borderRadius: '8px 8px 0 0',
                            background: 'var(--background-secondary, #f8fafc)',
                            cursor: 'grab',
                            userSelect: 'none'
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                            <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', opacity: 0.7, lineHeight: 1 }} title="Arrastrar para mover">
                                ✥
                            </span>
                            <span style={{ fontSize: '0.85rem', fontWeight: 900, color: 'var(--primary-color)', whiteSpace: 'nowrap' }}>
                                {selectedLocation.id}
                            </span>
                            {asset && (
                                <span style={{ 
                                    padding: '1px 6px', borderRadius: '8px', fontSize: '0.62rem', fontWeight: 800, whiteSpace: 'nowrap',
                                    backgroundColor: (asset.status || '').toLowerCase().includes('reparac') ? '#f5f3ff' : (['Mantenimiento', 'Dañado'].includes(asset.status) ? '#fff7ed' : (asset.status === 'Asignado' ? '#f0fdf4' : '#eff6ff')),
                                    color: (asset.status || '').toLowerCase().includes('reparac') ? '#7c3aed' : (['Mantenimiento', 'Dañado'].includes(asset.status) ? '#ea580c' : (asset.status === 'Asignado' ? '#16a34a' : '#2563eb')),
                                    border: '1px solid currentColor'
                                }}>
                                    {asset.status}
                                </span>
                            )}
                            {locationAssets.length > 1 && !asset && (
                                <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
                                    ({locationAssets.length} equipos)
                                </span>
                            )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <span style={{ fontSize: '0.6rem', color: 'var(--text-secondary)', fontWeight: 600, opacity: 0.75 }}>
                                Mover
                            </span>
                            {onClose && (
                                <button
                                    onClick={onClose}
                                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '1px 5px', borderRadius: '4px', color: 'var(--text-secondary)', fontSize: '0.95rem', fontWeight: 800, lineHeight: 1 }}
                                    title="Cerrar"
                                >✕</button>
                            )}
                        </div>
                    </div>

                    {/* Content */}
                    {locationAssets.length > 0 && !asset ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                            <div style={{ maxHeight: '130px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.3rem', paddingRight: '2px' }}>
                                {locationAssets.map(a => (
                                    <div 
                                        key={a.id} 
                                        onClick={() => setSelectedAssetId(a.id)}
                                        style={{ 
                                            padding: '0.35rem 0.5rem', background: 'var(--background-secondary)', 
                                            borderRadius: '6px', border: '1px solid var(--border)', cursor: 'pointer'
                                        }}
                                    >
                                        <div style={{ fontWeight: 700, fontSize: '0.75rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', marginTop: '1px' }}>
                                            <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{a.serial || 'N/A'}</span>
                                            <span style={{ color: (a.status || '').toLowerCase().includes('reparac') ? '#7c3aed' : '#2563eb', fontWeight: 700 }}>{a.status}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', marginTop: '0.2rem' }}>
                                <Button 
                                    variant="outline" size="xs" icon={Edit3}
                                    onClick={() => {
                                        setEditLoc({ aisle: selectedLocation.aisle, section: selectedLocation.section, level: selectedLocation.level });
                                        setEditLocationType(isLocH(selectedLocation.aisle) ? 'H' : 'W');
                                        setEditLocManufacturer(detectManufacturer(selectedLocation.aisle, manufacturers));
                                        setIsEditLocationModalOpen(true);
                                        if (onClose) onClose();
                                    }}
                                    style={{ height: '26px', fontSize: '0.68rem' }}
                                >Editar Ubic</Button>
                                <Button 
                                    variant="primary" size="xs" icon={Navigation}
                                    onClick={() => {
                                        setMovingAllSourceLocation(selectedLocation);
                                        setTargetAllLocationId('');
                                        setIsMoveAllModalOpen(true);
                                        if (onClose) onClose();
                                    }}
                                    style={{ height: '26px', fontSize: '0.68rem' }}
                                >Mover Todos</Button>
                                {String(selectedLocation.id || '').toUpperCase().startsWith('CAJA-') && (
                                    <Button
                                        variant="outline"
                                        size="xs"
                                        icon={Download}
                                        onClick={() => handleExportZonaCajasExcel(selectedLocation.id)}
                                        style={{ gridColumn: 'span 2', height: '26px', fontSize: '0.68rem', color: '#15803d', borderColor: '#86efac', backgroundColor: '#f0fdf4', fontWeight: 700 }}
                                    >
                                        Exportar esta Caja (Excel)
                                    </Button>
                                )}
                            </div>
                        </div>
                    ) : asset ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                            <div>
                                <div style={{ fontWeight: 800, fontSize: '0.8rem', color: 'var(--text-main)', lineHeight: '1.2' }}>{asset.name}</div>
                                {/* Serial con opción de edición rápida para administrador */}
                                {editingSerialAssetId === asset.id ? (
                                    <div style={{ background: 'rgba(59, 130, 246, 0.08)', padding: '5px 7px', borderRadius: '6px', border: '1px solid #bfdbfe', display: 'flex', flexDirection: 'column', gap: '3px', margin: '3px 0' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <label style={{ fontSize: '0.68rem', fontWeight: 800, color: '#1e40af' }}>
                                                ✏️ Editar Serial (Admin):
                                            </label>
                                            <span style={{ fontSize: '0.58rem', color: 'var(--text-secondary)' }}>Enter para guardar</span>
                                        </div>
                                        <div style={{ display: 'flex', gap: '3px', alignItems: 'center' }}>
                                            <input
                                                type="text"
                                                value={editingSerialValue}
                                                onChange={(e) => setEditingSerialValue(e.target.value.toUpperCase())}
                                                placeholder="Nuevo serial..."
                                                autoFocus
                                                style={{
                                                    flex: 1,
                                                    padding: '2px 5px',
                                                    fontSize: '0.74rem',
                                                    fontFamily: 'monospace',
                                                    fontWeight: 700,
                                                    borderRadius: '4px',
                                                    border: '1.5px solid #3b82f6',
                                                    backgroundColor: 'var(--background)',
                                                    color: 'var(--text-main)',
                                                    outline: 'none'
                                                }}
                                                onKeyDown={async (e) => {
                                                    if (e.key === 'Enter') {
                                                        await handleSaveSerialInline(asset.id, editingSerialValue);
                                                    } else if (e.key === 'Escape') {
                                                        setEditingSerialAssetId(null);
                                                    }
                                                }}
                                            />
                                            <button
                                                type="button"
                                                disabled={isSavingSerial}
                                                onClick={() => handleSaveSerialInline(asset.id, editingSerialValue)}
                                                style={{
                                                    padding: '2px 6px',
                                                    background: '#16a34a',
                                                    color: 'white',
                                                    border: 'none',
                                                    borderRadius: '4px',
                                                    fontSize: '0.68rem',
                                                    fontWeight: 800,
                                                    cursor: 'pointer'
                                                }}
                                            >
                                                {isSavingSerial ? '...' : '✓'}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setEditingSerialAssetId(null)}
                                                style={{
                                                    padding: '2px 5px',
                                                    background: '#e2e8f0',
                                                    color: '#475569',
                                                    border: 'none',
                                                    borderRadius: '4px',
                                                    fontSize: '0.68rem',
                                                    cursor: 'pointer'
                                                }}
                                            >
                                                ✕
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '2px', flexWrap: 'wrap', gap: '3px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                            <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.74rem', color: 'var(--text-secondary)' }}>SN: {asset.serial || 'N/A'}</span>
                                            {(currentUser?.role === 'admin' || currentUser?.role === 'Administrador' || currentUser?.role === 'Gerencial') && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setEditingSerialAssetId(asset.id);
                                                        setEditingSerialValue(asset.serial || '');
                                                    }}
                                                    style={{
                                                        background: 'rgba(59, 130, 246, 0.08)',
                                                        border: '1px solid #bfdbfe',
                                                        borderRadius: '4px',
                                                        padding: '1px 5px',
                                                        fontSize: '0.62rem',
                                                        fontWeight: 700,
                                                        color: '#2563eb',
                                                        cursor: 'pointer',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '2px'
                                                    }}
                                                    title="Editar número de serie como administrador"
                                                >
                                                    <Edit3 size={9} /> Editar SN
                                                </button>
                                            )}
                                        </div>
                                        {asset.model_number && <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>N/P: {asset.model_number}</span>}
                                    </div>
                                )}
                                {asset.hardwareSpec && (
                                    <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginTop: '1px' }}>{asset.hardwareSpec}</div>
                                )}

                                {/* Factura de Compra en el popover flotante */}
                                {(() => {
                                    const inv = assetInvoices[asset.id] || (asset.serial ? assetInvoices[asset.serial] : null) || {};
                                    const invUrl = asset.invoiceUrl || inv.invoiceUrl || inv.url;
                                    const invFileName = asset.invoiceFilename || inv.fileName || inv.invoiceFilename || 'factura_compra.pdf';

                                    return (
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '3px 6px', background: 'rgba(2, 132, 199, 0.05)', borderRadius: '6px', border: '1px dashed #7dd3fc', marginTop: '3px' }}>
                                            <span style={{ fontSize: '0.68rem', display: 'flex', alignItems: 'center', gap: '3px', color: '#0369a1' }}>
                                                <FileText size={11} /> <strong>Factura:</strong>
                                            </span>
                                            {invUrl ? (
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                                                    <a
                                                        href={invUrl}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        style={{
                                                            fontSize: '0.65rem',
                                                            fontWeight: 800,
                                                            color: '#0284c7',
                                                            textDecoration: 'none',
                                                            padding: '1px 6px',
                                                            background: '#ffffff',
                                                            borderRadius: '4px',
                                                            border: '1px solid #0284c7',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: '2px'
                                                        }}
                                                        title={`Ver factura: ${invFileName}`}
                                                    >
                                                        📄 Ver Factura
                                                    </a>
                                                    {(currentUser?.role === 'admin' || currentUser?.role === 'Administrador' || currentUser?.role === 'Gerencial') && (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleTriggerInvoiceUpload(asset);
                                                            }}
                                                            style={{
                                                                background: 'none',
                                                                border: 'none',
                                                                cursor: 'pointer',
                                                                fontSize: '0.65rem',
                                                                color: '#0284c7',
                                                                padding: '1px 3px'
                                                            }}
                                                            title="Reemplazar factura"
                                                        >
                                                            ✏️
                                                        </button>
                                                    )}
                                                </div>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleTriggerInvoiceUpload(asset);
                                                    }}
                                                    style={{
                                                        fontSize: '0.64rem',
                                                        fontWeight: 700,
                                                        color: '#0284c7',
                                                        background: '#ffffff',
                                                        border: '1px solid #0284c7',
                                                        borderRadius: '4px',
                                                        padding: '1px 6px',
                                                        cursor: 'pointer',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '2px'
                                                    }}
                                                >
                                                    + Adjuntar Factura
                                                </button>
                                            )}
                                        </div>
                                    );
                                })()}
                            </div>

                            {getDriverForAsset(asset) && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.7rem', color: '#1d4ed8', fontWeight: 700, background: '#eff6ff', padding: '2px 6px', borderRadius: '4px' }}>
                                    <Truck size={12} style={{ flexShrink: 0 }} />
                                    <span>Conductor: {getDriverForAsset(asset)}</span>
                                </div>
                            )}

                            {/* Repair Tracking Info (Repisa Z / En Reparación) */}
                            {(() => {
                                const isRepairTarget = (selectedLocation?.aisle === 'DEP-Z' || (selectedLocation?.id || '').toUpperCase().startsWith('DEP-Z') || (asset.status || '').toLowerCase().includes('reparac') || !!assetRepairs[asset.id] || (asset.serial && !!assetRepairs[asset.serial]));
                                if (!isRepairTarget) return null;
                                const rep = assetRepairs[asset.id] || (asset.serial ? assetRepairs[asset.serial] : null) || {};
                                const calc = calculateRepairTotals(rep);
                                const statusInfo = getRepairApprovalStatus(rep);

                                const bgCard = statusInfo.isApproved ? 'rgba(22,163,74,0.08)' : (statusInfo.isRejected ? 'rgba(220,38,38,0.08)' : 'rgba(245,158,11,0.08)');
                                const borderCard = statusInfo.isApproved ? '#86efac' : (statusInfo.isRejected ? '#fca5a5' : '#fde68a');
                                const headerColor = statusInfo.isApproved ? '#166534' : (statusInfo.isRejected ? '#991b1b' : '#92400e');

                                return (
                                    <div style={{
                                        background: bgCard,
                                        border: `1.5px solid ${borderCard}`,
                                        borderRadius: '8px',
                                        padding: '0.5rem 0.65rem',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '0.35rem',
                                        marginTop: '0.2rem'
                                    }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <span style={{ fontSize: '0.7rem', fontWeight: 800, color: headerColor, textTransform: 'uppercase', letterSpacing: '0.03em', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                {statusInfo.isRejected ? '❌' : (statusInfo.isApproved ? '✅' : '🔧')} Presupuesto Reparación
                                            </span>
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleOpenRepairModal(asset);
                                                    if (onClose) onClose();
                                                }}
                                                style={{
                                                    background: 'none',
                                                    border: 'none',
                                                    color: 'var(--primary-color)',
                                                    fontSize: '0.65rem',
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                    textDecoration: 'underline'
                                                }}
                                            >
                                                Editar
                                            </button>
                                        </div>

                                        {rep.issueDescription && (
                                            <div style={{ fontSize: '0.65rem', background: 'rgba(0,0,0,0.03)', padding: '3px 6px', borderRadius: '4px', borderLeft: '2px solid #a855f7' }}>
                                                <strong style={{ color: '#6b21a8' }}>Falla/Problema:</strong> {rep.issueDescription}
                                            </div>
                                        )}

                                        {rep.vendorReview && (
                                            <div style={{ fontSize: '0.65rem', background: 'rgba(0,0,0,0.03)', padding: '3px 6px', borderRadius: '4px', borderLeft: '2px solid #3b82f6' }}>
                                                <strong style={{ color: '#1d4ed8' }}>Revisión Proveedor:</strong> {rep.vendorReview}
                                            </div>
                                        )}
                                        
                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3px', fontSize: '0.68rem' }}>
                                            <div>
                                                <span style={{ color: 'var(--text-secondary)' }}>Empresa:</span>{' '}
                                                <strong style={{ color: 'var(--text-main)' }}>{rep.company || 'Sin asignar'}</strong>
                                            </div>
                                            <div>
                                                <span style={{ color: 'var(--text-secondary)' }}>Valor:</span>{' '}
                                                <strong style={{ color: 'var(--text-main)' }}>{calc.rCurr} ${calc.rCost.toLocaleString('es-AR')}</strong>
                                            </div>
                                            <div>
                                                <span style={{ color: 'var(--text-secondary)' }}>Adicional:</span>{' '}
                                                <strong style={{ color: 'var(--text-main)' }}>{calc.aCurr} ${calc.aCost.toLocaleString('es-AR')}</strong>
                                            </div>
                                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                                                    <span style={{ color: 'var(--text-secondary)' }}>Total:</span>{' '}
                                                    <strong style={{ color: statusInfo.isApproved ? '#16a34a' : (statusInfo.isRejected ? '#dc2626' : '#b45309'), fontSize: '0.74rem' }}>USD ${calc.totalUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                                                </div>
                                                <span style={{ fontSize: '0.6rem', color: statusInfo.isApproved ? '#15803d' : (statusInfo.isRejected ? '#991b1b' : '#92400e'), opacity: 0.85 }}>
                                                    ≈ ARS ${Math.round(calc.totalARS).toLocaleString('es-AR')}
                                                </span>
                                            </div>
                                        </div>

                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', paddingTop: '4px', borderTop: '1px dashed var(--border)' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                    {statusInfo.isApproved && (
                                                        <span style={{ fontSize: '0.65rem', fontWeight: 800, color: '#166534', display: 'flex', alignItems: 'center', gap: '3px' }}>
                                                            <span style={{ background: '#16a34a', color: 'white', borderRadius: '50%', width: '13px', height: '13px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '9px', fontWeight: 900 }}>✓</span>
                                                            Aprobada
                                                        </span>
                                                    )}
                                                    {statusInfo.isRejected && (
                                                        <span style={{ fontSize: '0.65rem', fontWeight: 800, color: '#dc2626', display: 'flex', alignItems: 'center', gap: '3px' }}>
                                                            <span style={{ background: '#dc2626', color: 'white', borderRadius: '50%', width: '13px', height: '13px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', fontWeight: 900 }} title="Cruz Roja - NO Aprobado">✕</span>
                                                            NO Aprobada
                                                        </span>
                                                    )}
                                                    {statusInfo.isPending && (
                                                        <span style={{ fontSize: '0.65rem', fontWeight: 700, color: '#b45309' }}>
                                                            ⏳ Pendiente
                                                        </span>
                                                    )}
                                                </div>

                                                <div style={{ display: 'flex', gap: '3px' }}>
                                                    <button
                                                        type="button"
                                                        onClick={async (e) => {
                                                            e.stopPropagation();
                                                            await updateAssetRepair(asset.id, {
                                                                ...rep,
                                                                isApproved: true,
                                                                approvalStatus: 'approved',
                                                                approvedBy: currentUser?.name || 'Administrador',
                                                                approvedDate: new Date().toISOString(),
                                                                rejectedBy: null,
                                                                rejectedDate: null
                                                            });
                                                        }}
                                                        style={{
                                                            background: statusInfo.isApproved ? '#16a34a' : '#ffffff',
                                                            color: statusInfo.isApproved ? '#ffffff' : '#16a34a',
                                                            border: '1px solid #16a34a',
                                                            borderRadius: '4px',
                                                            padding: '2px 6px',
                                                            fontSize: '0.62rem',
                                                            fontWeight: 800,
                                                            cursor: 'pointer'
                                                        }}
                                                        title="Aprobar presupuesto"
                                                    >
                                                        ✓ Aprobar
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={async (e) => {
                                                            e.stopPropagation();
                                                            await updateAssetRepair(asset.id, {
                                                                ...rep,
                                                                isApproved: false,
                                                                approvalStatus: 'rejected',
                                                                rejectedBy: currentUser?.name || 'Administrador',
                                                                rejectedDate: new Date().toISOString(),
                                                                approvedBy: null,
                                                                approvedDate: null
                                                            });
                                                        }}
                                                        style={{
                                                            background: statusInfo.isRejected ? '#dc2626' : '#ffffff',
                                                            color: statusInfo.isRejected ? '#ffffff' : '#dc2626',
                                                            border: '1px solid #dc2626',
                                                            borderRadius: '4px',
                                                            padding: '2px 6px',
                                                            fontSize: '0.62rem',
                                                            fontWeight: 800,
                                                            cursor: 'pointer'
                                                        }}
                                                        title="Marcar como NO aprobado"
                                                    >
                                                        ✕ No Aprobar
                                                    </button>
                                                </div>
                                            </div>

                                            {(statusInfo.isApproved || statusInfo.isRejected) && (
                                                <div style={{ fontSize: '0.6rem', color: statusInfo.isApproved ? '#166534' : '#991b1b', opacity: 0.9 }}>
                                                    {statusInfo.isApproved ? 'Por: ' : 'No aprobado por: '}
                                                    <strong>{statusInfo.by}</strong>
                                                    {statusInfo.date ? ` el ${formatApprovalDateTime(statusInfo.date)}` : ''}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })()}

                            <div style={{ fontSize: '0.65rem', color: 'var(--text-secondary)', opacity: 0.85 }}>
                                Mapeado: {asset.dateMapped ? new Date(asset.dateMapped).toLocaleDateString() : 'N/A'} • {asset.updatedBy || 'Almacén'}
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', marginTop: '0.25rem' }}>
                                <Button 
                                    variant="outline" 
                                    size="xs" 
                                    icon={Edit3} 
                                    onClick={() => { handleOpenEditAsset(asset); if (onClose) onClose(); }}
                                    style={{ height: '26px', fontSize: '0.7rem' }}
                                >Editar</Button>
                                <Button 
                                    variant="primary" 
                                    size="xs" 
                                    icon={Navigation} 
                                    onClick={() => { setMovingAsset(asset); setTargetLocationId(''); setIsMoveAssetModalOpen(true); if (onClose) onClose(); }}
                                    style={{ height: '26px', fontSize: '0.7rem' }}
                                >Mover</Button>
                                <Button 
                                    variant="outline" 
                                    size="xs" 
                                    icon={Printer} 
                                    onClick={() => handlePrintLocationLabel(selectedLocation)}
                                    style={{ height: '24px', fontSize: '0.65rem', color: '#0d9488', borderColor: '#0d9488' }}
                                >
                                    {isLocCaja(selectedLocation.aisle) || selectedLocation.id.startsWith('CAJA-') ? 'QR Caja' : 'Etiqueta Pos'}
                                </Button>
                                <Button 
                                    variant="outline" 
                                    size="xs" 
                                    icon={Printer} 
                                    onClick={() => handlePrintAssetLabel(asset)}
                                    style={{ height: '24px', fontSize: '0.65rem', color: '#7c3aed', borderColor: '#7c3aed' }}
                                >
                                    Etiqueta Laptop
                                </Button>
                            </div>

                            {locationAssets.length > 1 && (
                                <Button 
                                    variant="ghost" 
                                    size="xs" 
                                    onClick={() => setSelectedAssetId(null)}
                                    style={{ height: '22px', fontSize: '0.68rem', marginTop: '1px' }}
                                >&larr; Ver los otros {locationAssets.length - 1} equipos</Button>
                            )}
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', padding: '0.25rem 0' }}>
                            <div style={{ color: 'var(--text-secondary)', textAlign: 'center', fontSize: '0.75rem' }}>
                                Ubicación vacía / disponible.
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
                                <Button 
                                    variant="outline" 
                                    size="xs" 
                                    icon={Edit3} 
                                    onClick={() => {
                                        setEditLoc({ aisle: selectedLocation.aisle, section: selectedLocation.section, level: selectedLocation.level });
                                        setEditLocationType(isLocH(selectedLocation.aisle) ? 'H' : 'W');
                                        setEditLocManufacturer(detectManufacturer(selectedLocation.aisle, manufacturers));
                                        setIsEditLocationModalOpen(true);
                                        if (onClose) onClose();
                                    }}
                                    style={{ height: '26px', fontSize: '0.7rem' }}
                                >Editar Ubic</Button>
                                <Button 
                                    variant="outline" 
                                    size="xs" 
                                    icon={Printer} 
                                    onClick={() => handlePrintLocationLabel(selectedLocation)}
                                    style={{ height: '26px', fontSize: '0.7rem', color: '#0d9488', borderColor: '#0d9488' }}
                                >
                                    {isLocCaja(selectedLocation.aisle) || selectedLocation.id.startsWith('CAJA-') ? 'QR Caja' : 'Etiqueta Pos'}
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            );
        }

        const cardStyle = {
            padding: '1.25rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem'
        };

        const CardContainer = Card;

        if (locationAssets.length > 0 && !asset) {
            return (
                <CardContainer style={cardStyle}>
                    <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                            <span style={{ fontSize: '0.65rem', fontWeight: 800, color: 'var(--primary-color)', textTransform: 'uppercase' }}>Equipos en Ubicación</span>
                            <h3 style={{ fontSize: '1.05rem', fontWeight: 900, margin: 0, marginTop: '2px' }}>Ubicación: {selectedLocation.id}</h3>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>Total: {locationAssets.length} equipos</div>
                        </div>
                        <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                            {locationAssets.length > 0 && (
                                <Button 
                                    variant="outline" 
                                    size="sm" 
                                    icon={Download} 
                                    onClick={() => {
                                        const wb = XLSX.utils.book_new();
                                        const dataToExport = locationAssets.map(a => ({
                                            'ID': a.id,
                                            'Nombre': a.name,
                                            'Modelo': a.modelNumber || a.hardwareSpec || 'N/A',
                                            'Número de Serie': a.serial || 'N/A',
                                            'IMEI': (a.imei && a.imei !== '-') ? a.imei : '',
                                            'Estado': a.status,
                                            'Ubicación': a.locationId || 'N/A',
                                            'Asignado a': a.assignee || 'Almacén',
                                            'Última Actualización': a.date_last_update ? new Date(a.date_last_update).toLocaleDateString() : 'N/A',
                                            'Notas': a.notes || ''
                                        }));
                                        const ws = XLSX.utils.json_to_sheet(dataToExport);
                                        XLSX.utils.book_append_sheet(wb, ws, "Equipos");
                                        XLSX.writeFile(wb, `Equipos_${selectedLocation.id}_${new Date().toISOString().split('T')[0]}.xlsx`);
                                    }}
                                    style={{ height: '28px', fontSize: '0.75rem', padding: '0 8px' }}
                                >
                                    Exportar
                                </Button>
                            )}
                            {isFloating && onClose && (
                                <button
                                    onClick={onClose}
                                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px 6px', borderRadius: '4px', color: 'var(--text-secondary)', fontSize: '1rem', fontWeight: 800, lineHeight: 1 }}
                                    title="Cerrar"
                                >✕</button>
                            )}
                        </div>
                    </div>
                    
                    <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.4rem', paddingRight: '4px', maxHeight: isFloating ? '220px' : 'calc(100vh - 310px)' }}>
                        {locationAssets.map(a => (
                            <div 
                                key={a.id} 
                                onClick={() => setSelectedAssetId(a.id)}
                                style={{ 
                                    fontSize: '0.8rem', 
                                    padding: '0.45rem 0.65rem', 
                                    background: 'var(--background-secondary)', 
                                    borderRadius: '6px', 
                                    border: '1px solid var(--border)', 
                                    cursor: 'pointer',
                                    transition: 'all 0.15s ease'
                                }}
                            >
                                <div style={{ fontWeight: 700, marginBottom: '1px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span>{a.name}</span>
                                </div>
                                {a.hardwareSpec && <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginBottom: '3px' }}>{a.hardwareSpec}</div>}
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--text-main)', fontSize: '0.75rem' }}>
                                        {a.serial ? a.serial : (a.imei && a.imei !== '-' ? `IMEI: ${a.imei}` : 'N/A')}
                                        {a.serial && a.imei && a.imei !== '-' ? ` | IMEI: ${a.imei}` : ''}
                                    </span>
                                    <span style={{ 
                                        padding: '1px 6px', borderRadius: '4px', fontSize: '0.65rem', fontWeight: 800,
                                        backgroundColor: (a.status || '').toLowerCase().includes('reparac') ? '#f5f3ff' : (['Mantenimiento', 'Dañado'].includes(a.status) ? '#fff7ed' : (a.status === 'Asignado' ? '#f0fdf4' : '#eff6ff')),
                                        color: (a.status || '').toLowerCase().includes('reparac') ? '#7c3aed' : (['Mantenimiento', 'Dañado'].includes(a.status) ? '#ea580c' : (a.status === 'Asignado' ? '#16a34a' : '#2563eb')),
                                        border: '1px solid currentColor'
                                    }}>
                                        {a.status}
                                    </span>
                                </div>
                                {getDriverForAsset(a) && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.67rem', color: '#1d4ed8', marginTop: '3px' }}>
                                        <Truck size={11} style={{ flexShrink: 0 }} />
                                        <span>Conductor: <strong>{getDriverForAsset(a)}</strong></span>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                    
                    <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.35rem', marginTop: 'auto' }}>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <Button 
                                variant="outline" 
                                size="sm" 
                                icon={Edit3} 
                                onClick={() => {
                                    setEditLoc({
                                        aisle: selectedLocation.aisle,
                                        section: selectedLocation.section,
                                        level: selectedLocation.level
                                    });
                                    setEditLocationType(isLocH(selectedLocation.aisle) ? 'H' : 'W');
                                    setEditLocManufacturer(detectManufacturer(selectedLocation.aisle, manufacturers));
                                    setIsEditLocationModalOpen(true);
                                    if (isFloating && onClose) onClose();
                                }}
                                style={{ flex: 1, height: '32px', fontSize: '0.75rem' }}
                            >Editar Ubicación</Button>
                            <Button 
                                variant="outline" 
                                size="sm" 
                                icon={Printer} 
                                onClick={() => handlePrintLocationLabel(selectedLocation)}
                                style={{ flex: 1, height: '32px', fontSize: '0.75rem', color: '#0d9488', borderColor: '#0d9488', backgroundColor: 'rgba(13,148,136,0.07)' }}
                            >
                                {isLocCaja(selectedLocation.aisle) || selectedLocation.id.startsWith('CAJA-') ? 'Etiqueta QR' : 'Etiqueta de posición'}
                            </Button>
                        </div>
                        <Button 
                            variant="primary" 
                            size="sm" 
                            icon={Navigation} 
                            onClick={() => {
                                setMovingAllSourceLocation(selectedLocation);
                                setTargetAllLocationId('');
                                setIsMoveAllModalOpen(true);
                                if (isFloating && onClose) onClose();
                            }}
                            style={{ height: '32px', fontSize: '0.75rem', width: '100%' }}
                        >Mover Todos los Activos ({locationAssets.length})</Button>
                    </div>
                </CardContainer>
            );
        }

        return (
            <CardContainer data-selection-card="true" style={{ ...cardStyle, animation: 'none', filter: 'none', outline: 'none' }}>
                <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                        <span style={{ fontSize: '0.65rem', fontWeight: 800, color: 'var(--primary-color)', textTransform: 'uppercase' }}>Información de Selección</span>
                        <h3 style={{ fontSize: '1.05rem', fontWeight: 900, margin: 0, marginTop: '2px' }}>Ubicación: {selectedLocation.id}</h3>
                    </div>
                    {isFloating && onClose && (
                        <button
                            onClick={onClose}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px 6px', borderRadius: '4px', color: 'var(--text-secondary)', fontSize: '1rem', fontWeight: 800, lineHeight: 1 }}
                            title="Cerrar"
                        >✕</button>
                    )}
                </div>

                <div style={{ fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    {asset ? (
                        <>
                            <div><strong>Modelo:</strong> {asset.name}</div>
                            <div><strong>N/P:</strong> {asset.model_number || asset.part_number || 'N/A'}</div>

                            {/* Serial con opción de edición rápida para administrador */}
                            {editingSerialAssetId === asset.id ? (
                                <div style={{ background: 'rgba(59, 130, 246, 0.08)', padding: '6px 8px', borderRadius: '6px', border: '1px solid #bfdbfe', display: 'flex', flexDirection: 'column', gap: '4px', margin: '2px 0' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <label style={{ fontSize: '0.72rem', fontWeight: 800, color: '#1e40af' }}>
                                            ✏️ Editar Serial (Admin):
                                        </label>
                                        <span style={{ fontSize: '0.62rem', color: 'var(--text-secondary)' }}>Enter para guardar</span>
                                    </div>
                                    <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                                        <input
                                            type="text"
                                            value={editingSerialValue}
                                            onChange={(e) => setEditingSerialValue(e.target.value.toUpperCase())}
                                            placeholder="Nuevo serial..."
                                            autoFocus
                                            style={{
                                                flex: 1,
                                                padding: '3px 6px',
                                                fontSize: '0.8rem',
                                                fontFamily: 'monospace',
                                                fontWeight: 700,
                                                borderRadius: '4px',
                                                border: '1.5px solid #3b82f6',
                                                backgroundColor: 'var(--background)',
                                                color: 'var(--text-main)',
                                                outline: 'none'
                                            }}
                                            onKeyDown={async (e) => {
                                                if (e.key === 'Enter') {
                                                    await handleSaveSerialInline(asset.id, editingSerialValue);
                                                } else if (e.key === 'Escape') {
                                                    setEditingSerialAssetId(null);
                                                }
                                            }}
                                        />
                                        <button
                                            type="button"
                                            disabled={isSavingSerial}
                                            onClick={() => handleSaveSerialInline(asset.id, editingSerialValue)}
                                            style={{
                                                padding: '3px 8px',
                                                background: '#16a34a',
                                                color: 'white',
                                                border: 'none',
                                                borderRadius: '4px',
                                                fontSize: '0.72rem',
                                                fontWeight: 800,
                                                cursor: 'pointer'
                                            }}
                                        >
                                            {isSavingSerial ? '...' : '✓'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setEditingSerialAssetId(null)}
                                            style={{
                                                padding: '3px 6px',
                                                background: '#e2e8f0',
                                                color: '#475569',
                                                border: 'none',
                                                borderRadius: '4px',
                                                fontSize: '0.72rem',
                                                cursor: 'pointer'
                                            }}
                                        >
                                            ✕
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px' }}>
                                    <div>
                                        <strong>SN:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.85rem' }}>{asset.serial || 'N/A'}</span>
                                    </div>
                                    {(currentUser?.role === 'admin' || currentUser?.role === 'Administrador' || currentUser?.role === 'Gerencial') && (
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setEditingSerialAssetId(asset.id);
                                                setEditingSerialValue(asset.serial || '');
                                            }}
                                            style={{
                                                background: 'rgba(59, 130, 246, 0.08)',
                                                border: '1px solid #bfdbfe',
                                                borderRadius: '4px',
                                                padding: '1px 6px',
                                                fontSize: '0.68rem',
                                                fontWeight: 700,
                                                color: '#2563eb',
                                                cursor: 'pointer',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '3px'
                                            }}
                                            title="Editar número de serie como administrador"
                                        >
                                            <Edit3 size={10} /> Editar Serial
                                        </button>
                                    )}
                                </div>
                            )}

                            {/* Factura de Compra */}
                            {(() => {
                                const inv = assetInvoices[asset.id] || (asset.serial ? assetInvoices[asset.serial] : null) || {};
                                const invUrl = asset.invoiceUrl || inv.invoiceUrl || inv.url;
                                const invFileName = asset.invoiceFilename || inv.fileName || inv.invoiceFilename || 'factura_compra.pdf';

                                return (
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 6px', background: 'rgba(2, 132, 199, 0.05)', borderRadius: '6px', border: '1px dashed #7dd3fc', marginTop: '2px' }}>
                                        <span style={{ fontSize: '0.73rem', display: 'flex', alignItems: 'center', gap: '4px', color: '#0369a1' }}>
                                            <FileText size={13} /> <strong>Factura de Compra:</strong>
                                        </span>
                                        {invUrl ? (
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                <a
                                                    href={invUrl}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    style={{
                                                        fontSize: '0.72rem',
                                                        fontWeight: 800,
                                                        color: '#0284c7',
                                                        textDecoration: 'none',
                                                        padding: '2px 8px',
                                                        background: '#ffffff',
                                                        borderRadius: '4px',
                                                        border: '1px solid #0284c7',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '3px',
                                                        boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
                                                    }}
                                                    title={`Ver o descargar factura: ${invFileName}`}
                                                >
                                                    <span>📄 Ver Factura</span>
                                                </a>
                                                {(currentUser?.role === 'admin' || currentUser?.role === 'Administrador' || currentUser?.role === 'Gerencial') && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleTriggerInvoiceUpload(asset);
                                                        }}
                                                        style={{
                                                            background: 'none',
                                                            border: 'none',
                                                            cursor: 'pointer',
                                                            fontSize: '0.72rem',
                                                            color: '#0284c7',
                                                            padding: '2px 4px'
                                                        }}
                                                        title="Reemplazar factura"
                                                    >
                                                        ✏️
                                                    </button>
                                                )}
                                            </div>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleTriggerInvoiceUpload(asset);
                                                }}
                                                style={{
                                                    fontSize: '0.7rem',
                                                    fontWeight: 700,
                                                    color: '#0284c7',
                                                    background: '#ffffff',
                                                    border: '1px solid #0284c7',
                                                    borderRadius: '4px',
                                                    padding: '2px 8px',
                                                    cursor: 'pointer',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '3px'
                                                }}
                                            >
                                                + Adjuntar Factura
                                            </button>
                                        )}
                                    </div>
                                );
                            })()}
                            {asset.imei && asset.imei !== '-' && (
                                <div><strong>IMEI:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{asset.imei}</span></div>
                            )}
                            {asset.imei2 && asset.imei2 !== '-' && (
                                <div><strong>IMEI 2:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{asset.imei2}</span></div>
                            )}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <strong>Estado:</strong> 
                                <span style={{ 
                                    padding: '2px 8px', borderRadius: '12px', fontSize: '0.65rem', fontWeight: 800,
                                    backgroundColor: (asset.status || '').toLowerCase().includes('reparac') ? '#f5f3ff' : (['Mantenimiento', 'Dañado'].includes(asset.status) ? '#fff7ed' : (asset.status === 'Asignado' ? '#f0fdf4' : '#eff6ff')),
                                    color: (asset.status || '').toLowerCase().includes('reparac') ? '#7c3aed' : (['Mantenimiento', 'Dañado'].includes(asset.status) ? '#ea580c' : (asset.status === 'Asignado' ? '#16a34a' : '#2563eb')),
                                    border: `1px solid currentColor`
                                }}>
                                    {asset.status} (Verificado)
                                </span>
                            </div>
                            {asset.hardwareSpec && <div><strong>Specs:</strong> {asset.hardwareSpec}</div>}
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', background: 'var(--background-secondary)', padding: '0.6rem', borderRadius: '6px', marginTop: '0.25rem' }}>
                                <div>Mapeado el: {asset.dateMapped ? new Date(asset.dateMapped).toLocaleDateString() : 'N/A'}</div>
                                <div>Por: {asset.updatedBy || 'N/A'}</div>
                                {getDriverForAsset(asset) && (
                                    <div style={{ marginTop: '3px', color: '#1d4ed8', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <Truck size={12} style={{ flexShrink: 0 }} />
                                        <span>Conductor: {getDriverForAsset(asset)}</span>
                                    </div>
                                )}
                            </div>

                            {/* Repair Tracking Info (Repisa Z / En Reparación) */}
                            {(() => {
                                const isRepairTarget = (selectedLocation?.aisle === 'DEP-Z' || (selectedLocation?.id || '').toUpperCase().startsWith('DEP-Z') || (asset.status || '').toLowerCase().includes('reparac') || !!assetRepairs[asset.id] || (asset.serial && !!assetRepairs[asset.serial]));
                                if (!isRepairTarget) return null;
                                const rep = assetRepairs[asset.id] || (asset.serial ? assetRepairs[asset.serial] : null) || {};
                                const calc = calculateRepairTotals(rep);
                                const statusInfo = getRepairApprovalStatus(rep);

                                const bgCard = statusInfo.isApproved ? 'rgba(22,163,74,0.06)' : (statusInfo.isRejected ? 'rgba(220,38,38,0.06)' : 'rgba(245,158,11,0.08)');
                                const borderCard = statusInfo.isApproved ? '#86efac' : (statusInfo.isRejected ? '#fca5a5' : '#fde68a');
                                const headerColor = statusInfo.isApproved ? '#166534' : (statusInfo.isRejected ? '#991b1b' : '#92400e');

                                return (
                                    <div style={{
                                        background: bgCard,
                                        border: `1.5px solid ${borderCard}`,
                                        borderRadius: '8px',
                                        padding: '0.65rem 0.8rem',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '0.45rem',
                                        marginTop: '0.35rem'
                                    }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <span style={{ fontSize: '0.75rem', fontWeight: 800, color: headerColor, textTransform: 'uppercase', letterSpacing: '0.03em', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                {statusInfo.isRejected ? '❌' : (statusInfo.isApproved ? '✅' : '🔧')} Presupuesto Reparación
                                            </span>
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleOpenRepairModal(asset);
                                                    if (isFloating && onClose) onClose();
                                                }}
                                                style={{
                                                    background: 'none',
                                                    border: 'none',
                                                    color: 'var(--primary-color)',
                                                    fontSize: '0.7rem',
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                    textDecoration: 'underline'
                                                }}
                                            >
                                                Editar datos
                                            </button>
                                        </div>

                                        {rep.issueDescription && (
                                            <div style={{ fontSize: '0.7rem', background: 'rgba(0,0,0,0.03)', padding: '4px 8px', borderRadius: '5px', borderLeft: '3px solid #a855f7' }}>
                                                <strong style={{ color: '#6b21a8' }}>Falla / Problema:</strong> {rep.issueDescription}
                                            </div>
                                        )}

                                        {rep.vendorReview && (
                                            <div style={{ fontSize: '0.7rem', background: 'rgba(0,0,0,0.03)', padding: '4px 8px', borderRadius: '5px', borderLeft: '3px solid #3b82f6' }}>
                                                <strong style={{ color: '#1d4ed8' }}>Revisión Proveedor:</strong> {rep.vendorReview}
                                            </div>
                                        )}
                                        
                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', fontSize: '0.73rem' }}>
                                            <div>
                                                <span style={{ color: 'var(--text-secondary)' }}>Empresa:</span>{' '}
                                                <strong style={{ color: 'var(--text-main)' }}>{rep.company || 'Sin asignar'}</strong>
                                            </div>
                                            <div>
                                                <span style={{ color: 'var(--text-secondary)' }}>Valor Rep.:</span>{' '}
                                                <strong style={{ color: 'var(--text-main)' }}>{calc.rCurr} ${calc.rCost.toLocaleString('es-AR')}</strong>
                                            </div>
                                            <div>
                                                <span style={{ color: 'var(--text-secondary)' }}>Gasto Adic.:</span>{' '}
                                                <strong style={{ color: 'var(--text-main)' }}>{calc.aCurr} ${calc.aCost.toLocaleString('es-AR')}</strong>
                                            </div>
                                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                                                    <span style={{ color: 'var(--text-secondary)' }}>Total:</span>{' '}
                                                    <strong style={{ color: statusInfo.isApproved ? '#16a34a' : (statusInfo.isRejected ? '#dc2626' : '#b45309'), fontSize: '0.8rem' }}>USD ${calc.totalUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                                                </div>
                                                <span style={{ fontSize: '0.65rem', color: statusInfo.isApproved ? '#15803d' : (statusInfo.isRejected ? '#991b1b' : '#92400e'), opacity: 0.85 }}>
                                                    ≈ ARS ${Math.round(calc.totalARS).toLocaleString('es-AR')}
                                                </span>
                                            </div>
                                        </div>

                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', paddingTop: '4px', borderTop: '1px dashed var(--border)' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                                    {statusInfo.isApproved && (
                                                        <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#166534', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                            <span style={{ background: '#16a34a', color: 'white', borderRadius: '50%', width: '14px', height: '14px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', fontWeight: 900 }}>✓</span>
                                                            Aprobada
                                                        </span>
                                                    )}
                                                    {statusInfo.isRejected && (
                                                        <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#dc2626', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                            <span style={{ background: '#dc2626', color: 'white', borderRadius: '50%', width: '14px', height: '14px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: 900 }} title="Cruz Roja - NO Aprobada">✕</span>
                                                            NO Aprobada
                                                        </span>
                                                    )}
                                                    {statusInfo.isPending && (
                                                        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#b45309' }}>
                                                            ⏳ Pendiente
                                                        </span>
                                                    )}
                                                </div>

                                                <div style={{ display: 'flex', gap: '4px' }}>
                                                    <button
                                                        type="button"
                                                        onClick={async (e) => {
                                                            e.stopPropagation();
                                                            await updateAssetRepair(asset.id, {
                                                                ...rep,
                                                                isApproved: true,
                                                                approvalStatus: 'approved',
                                                                approvedBy: currentUser?.name || 'Administrador',
                                                                approvedDate: new Date().toISOString(),
                                                                rejectedBy: null,
                                                                rejectedDate: null
                                                            });
                                                        }}
                                                        style={{
                                                            background: statusInfo.isApproved ? '#16a34a' : '#ffffff',
                                                            color: statusInfo.isApproved ? '#ffffff' : '#16a34a',
                                                            border: '1px solid #16a34a',
                                                            borderRadius: '5px',
                                                            padding: '2px 8px',
                                                            fontSize: '0.68rem',
                                                            fontWeight: 800,
                                                            cursor: 'pointer'
                                                        }}
                                                        title="Aprobar presupuesto"
                                                    >
                                                        ✓ Aprobar
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={async (e) => {
                                                            e.stopPropagation();
                                                            await updateAssetRepair(asset.id, {
                                                                ...rep,
                                                                isApproved: false,
                                                                approvalStatus: 'rejected',
                                                                rejectedBy: currentUser?.name || 'Administrador',
                                                                rejectedDate: new Date().toISOString(),
                                                                approvedBy: null,
                                                                approvedDate: null
                                                            });
                                                        }}
                                                        style={{
                                                            background: statusInfo.isRejected ? '#dc2626' : '#ffffff',
                                                            color: statusInfo.isRejected ? '#ffffff' : '#dc2626',
                                                            border: '1px solid #dc2626',
                                                            borderRadius: '5px',
                                                            padding: '2px 8px',
                                                            fontSize: '0.68rem',
                                                            fontWeight: 800,
                                                            cursor: 'pointer'
                                                        }}
                                                        title="Marcar como NO aprobado"
                                                    >
                                                        ✕ No Aprobar
                                                    </button>
                                                </div>
                                            </div>

                                            {(statusInfo.isApproved || statusInfo.isRejected) && (
                                                <div style={{ fontSize: '0.66rem', color: statusInfo.isApproved ? '#166534' : '#991b1b', opacity: 0.9 }}>
                                                    {statusInfo.isApproved ? 'Aprobado por: ' : 'No aprobado por: '}
                                                    <strong>{statusInfo.by}</strong>
                                                    {statusInfo.date ? ` el ${formatApprovalDateTime(statusInfo.date)}` : ''}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })()}
                        </>
                    ) : (
                        <div style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '0.75rem' }}>Esta ubicación está vacía / disponible.</div>
                    )}
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                    {asset && (
                        <Button 
                            variant="outline" 
                            size="sm" 
                            icon={Edit3} 
                            onClick={() => {
                                handleOpenEditAsset(asset);
                                if (isFloating && onClose) onClose();
                            }}
                            style={{ flex: '1 1 calc(50% - 0.25rem)', height: '32px', fontSize: '0.75rem' }}
                        >Editar Equipo</Button>
                    )}
                    <Button 
                        variant="outline" 
                        size="sm" 
                        icon={Edit3} 
                        onClick={() => {
                            setEditLoc({
                                aisle: selectedLocation.aisle,
                                section: selectedLocation.section,
                                level: selectedLocation.level
                            });
                            setEditLocationType(isLocH(selectedLocation.aisle) ? 'H' : 'W');
                            setEditLocManufacturer(detectManufacturer(selectedLocation.aisle, manufacturers));
                            setIsEditLocationModalOpen(true);
                            if (isFloating && onClose) onClose();
                        }}
                        style={{ flex: asset ? '1 1 calc(50% - 0.25rem)' : '1', height: '32px', fontSize: '0.75rem' }}
                    >Editar Ubicación</Button>
                    <Button 
                        variant="outline" 
                        size="sm" 
                        icon={Printer} 
                        onClick={() => handlePrintLocationLabel(selectedLocation)}
                        style={{ flex: '1 1 100%', height: '32px', fontSize: '0.75rem', color: '#0d9488', borderColor: '#0d9488', backgroundColor: 'rgba(13,148,136,0.07)' }}
                    >
                        {isLocCaja(selectedLocation.aisle) || selectedLocation.id.startsWith('CAJA-') ? 'Etiqueta QR' : 'Etiqueta de posición'}
                    </Button>
                    {asset && (
                        <Button 
                            variant="outline" 
                            size="sm" 
                            icon={Printer} 
                            onClick={() => handlePrintAssetLabel(asset)}
                            style={{ flex: '1 1 100%', height: '32px', fontSize: '0.75rem', color: '#7c3aed', borderColor: '#7c3aed', backgroundColor: 'rgba(124,58,237,0.07)' }}
                        >
                            Etiqueta del laptop
                        </Button>
                    )}
                </div>
                {asset && (
                    <Button 
                        variant="primary" 
                        size="sm" 
                        icon={Navigation} 
                        onClick={() => {
                            setMovingAsset(asset);
                            setTargetLocationId('');
                            setIsMoveAssetModalOpen(true);
                            if (isFloating && onClose) onClose();
                        }}
                        style={{ height: '32px', fontSize: '0.75rem', marginTop: '0.25rem', width: '100%' }}
                    >Mover de Grupo / Ubicación</Button>
                )}
                {(!asset && (currentUser?.role === 'admin' || currentUser?.role === 'Gerencial')) && (
                    <Button 
                        variant="ghost" 
                        size="sm" 
                        icon={Trash2} 
                        onClick={() => {
                            handleDeleteLocation(selectedLocation.id);
                            if (isFloating && onClose) onClose();
                        }}
                        style={{ color: '#ef4444', height: '32px', fontSize: '0.75rem', marginTop: '0.25rem' }}
                    >Eliminar Ubicación</Button>
                )}
                {locationAssets.length > 1 && (
                    <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => setSelectedAssetId(null)}
                        style={{ height: '32px', fontSize: '0.75rem', marginTop: '0.25rem' }}
                    >&larr; Ver los otros {locationAssets.length - 1} equipos</Button>
                )}
            </CardContainer>
        );
    };

    const renderCellContent = (loc, assetCount, locationAssets) => {
        if (assetCount > 0) {
            const words = (loc.section || '').split(' ');
            return (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', width: '100%', padding: '2px', textAlign: 'center' }}>
                    {words.slice(0, 3).map((w, idx) => {
                        const size = w.length > 6 ? '0.58rem' : (w.length > 4 ? '0.64rem' : '0.76rem');
                        return (
                            <div key={idx} style={{ fontSize: size, fontWeight: '600', lineHeight: '1.2', letterSpacing: '0.02em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%' }}>{w}</div>
                        );
                    })}
                    {(() => {
                        const levelStr = String(loc.level || '');
                        const size = levelStr.length > 6 ? '0.55rem' : (levelStr.length > 4 ? '0.6rem' : '0.68rem');
                        return (
                            <div style={{ fontSize: size, fontWeight: '600', lineHeight: '1.2', letterSpacing: '0.02em', marginTop: '1.2px', opacity: 0.9, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%' }}>{levelStr}</div>
                        );
                    })()}
                </div>
            );
        } else {
            // Available
            const label = loc.id.split('-').slice(1).join('-');
            const part1 = loc.aisle.includes('COD') ? loc.section : label.split(' ')[0] || loc.level;
            const part2 = label.split(' ')[1];

            const size1 = part1.length > 6 ? '0.6rem' : (part1.length > 4 ? '0.66rem' : '0.78rem');
            
            return (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', width: '100%', padding: '2px', color: 'var(--text-secondary)' }}>
                    <div style={{ fontSize: size1, fontWeight: '600', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%', textAlign: 'center', lineHeight: '1.2', letterSpacing: '0.02em' }}>
                        {part1}
                    </div>
                    {part2 && (() => {
                        const size2 = part2.length > 6 ? '0.55rem' : (part2.length > 4 ? '0.6rem' : '0.68rem');
                        return (
                            <div style={{ fontSize: size2, fontWeight: '600', opacity: 0.85, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%', textAlign: 'center', marginTop: '1.2px', lineHeight: '1.2', letterSpacing: '0.02em' }}>
                                {part2}
                            </div>
                        );
                    })()}
                </div>
            );
        }
    };

    const renderSlotPopover = (locId, isSelected, options = {}) => {
        if (!isSelected || !selectedLocation || !isSameWarehouseLocation(selectedLocation.id, locId)) return null;
        if (typeof window === 'undefined' || typeof document === 'undefined') return null;

        const {
            alignLeft = false,
            offsetX = 14
        } = options;

        const isMobileScreen = window.innerWidth < 640;

        if (isMobileScreen) {
            return createPortal(
                <div
                    ref={popoverCardRef}
                    data-popover-card="true"
                    data-popover-loc-id={selectedLocation.id}
                    onClick={(e) => e.stopPropagation()}
                    style={{
                        position: 'fixed',
                        left: '12px',
                        right: '12px',
                        bottom: '12px',
                        maxHeight: 'min(400px, calc(100vh - 24px))',
                        overflowY: 'auto',
                        background: 'var(--surface, #ffffff)',
                        color: 'var(--text-main)',
                        border: '2px solid var(--primary-color)',
                        borderRadius: '12px',
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.35)',
                        zIndex: 99999,
                        padding: '0.85rem',
                        cursor: 'default',
                        textAlign: 'left',
                        animation: 'none'
                    }}
                >
                    {renderSelectionInfoContent(true, () => setSelectedLocation(null))}
                </div>,
                document.body
            );
        }

        // Compute fixed viewport position (or preserve user's dragged position for the same location)
        const popW = 325;
        const popMaxH = 410;
        let fixedLeft = Math.max(16, (window.innerWidth - popW) / 2);
        let fixedTop = Math.max(16, (window.innerHeight - popMaxH) / 2);

        if (popoverDragPosRef.current.locId === selectedLocation.id && popoverDragPosRef.current.left !== null && popoverDragPosRef.current.top !== null) {
            fixedLeft = popoverDragPosRef.current.left;
            fixedTop = popoverDragPosRef.current.top;
        } else {
            const escapedId = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(locId) : String(locId).replace(/["\\]/g, '\\$&');
            const slotEl = document.querySelector(`[data-slot-id="${escapedId}"]`);
            if (slotEl) {
                const rect = slotEl.getBoundingClientRect();
                if (!alignLeft && rect.right + offsetX + popW <= window.innerWidth - 12) {
                    fixedLeft = rect.right + offsetX;
                } else if (rect.left - offsetX - popW >= 12) {
                    fixedLeft = rect.left - offsetX - popW;
                } else if (rect.right + offsetX + popW <= window.innerWidth - 12) {
                    fixedLeft = rect.right + offsetX;
                } else {
                    fixedLeft = Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left));
                }

                const idealTop = rect.top + (rect.height / 2) - 150;
                fixedTop = Math.max(16, Math.min(window.innerHeight - popMaxH - 16, idealTop));
            }
        }

        return createPortal(
            <div
                ref={popoverCardRef}
                data-popover-card="true"
                data-popover-loc-id={selectedLocation.id}
                onClick={(e) => e.stopPropagation()}
                style={{
                    position: 'fixed',
                    left: `${fixedLeft}px`,
                    top: `${fixedTop}px`,
                    width: `${popW}px`,
                    maxWidth: 'min(340px, 92vw)',
                    maxHeight: 'min(420px, 82vh)',
                    overflowY: 'auto',
                    background: 'var(--surface, #ffffff)',
                    color: 'var(--text-main)',
                    border: '2px solid var(--primary-color)',
                    borderRadius: '12px',
                    boxShadow: '0 22px 30px -5px rgba(0, 0, 0, 0.32), 0 10px 12px -5px rgba(0, 0, 0, 0.18)',
                    zIndex: 99999,
                    padding: '0.85rem',
                    cursor: 'default',
                    textAlign: 'left',
                    animation: 'none'
                }}
            >
                {renderSelectionInfoContent(true, () => setSelectedLocation(null))}
            </div>,
            document.body
        );
    };

    // Calcular el activo más antiguo en los resultados de búsqueda/filtro para sugerir rotación FIFO
    let oldestAssetId = null;
    if (filteredAssets && filteredAssets.length > 0) {
        let oldest = filteredAssets[0];
        for (let i = 1; i < filteredAssets.length; i++) {
            const a = filteredAssets[i];
            if (a.date && oldest.date) {
                if (new Date(a.date) < new Date(oldest.date)) oldest = a;
            } else if (a.date && !oldest.date) {
                oldest = a;
            }
        }
        oldestAssetId = oldest.id;
    }

    return (
        <div style={{ padding: '1rem', maxWidth: '1600px', margin: '0 auto' }}>
            <style jsx global>{`
                @keyframes blink-yellow-border {
                    0% { border-color: rgba(250,204,21,1); box-shadow: 0 0 10px 4px rgba(250,204,21,0.8); }
                    50% { border-color: rgba(250,204,21,0.3); box-shadow: 0 0 4px 1px rgba(250,204,21,0.2); }
                    100% { border-color: rgba(250,204,21,1); box-shadow: 0 0 10px 4px rgba(250,204,21,0.8); }
                }
                .blink-highlight {
                    animation: blink-yellow-border 1.5s infinite !important;
                    border: 3px solid #facc15 !important;
                }
                .wh-drag-source {
                    opacity: 0.32 !important;
                    transform: scale(0.85) !important;
                    border: 2px dashed #0d9488 !important;
                }
                .wh-drag-target-empty {
                    transform: scale(1.38) !important;
                    background: rgba(13, 148, 136, 0.28) !important;
                    border: 2px dashed #0d9488 !important;
                    box-shadow: 0 0 0 4px rgba(13, 148, 136, 0.22) !important;
                    opacity: 1 !important;
                    z-index: 120 !important;
                }
                .wh-drag-target-occupied {
                    transform: scale(1.38) !important;
                    background: rgba(217, 119, 6, 0.35) !important;
                    border: 2px dashed #d97706 !important;
                    box-shadow: 0 0 0 4px rgba(217, 119, 6, 0.25) !important;
                    opacity: 1 !important;
                    z-index: 120 !important;
                }
            `}</style>
            {/* Header / Search Top Bar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                    <h1 style={{ fontSize: '1.8rem', fontWeight: 900, marginBottom: '0.25rem', color: 'var(--text-main)' }}>Mapeo de Depósito - Inventario Consolidado</h1>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Control visual y físico de activos de cliente {countryFilter}.</p>
                </div>
                
                {/* WMS Scanners Command inputs */}
                <div style={{ flex: 1, maxWidth: '380px', minWidth: '260px' }}>
                    <form onSubmit={mappingStep === 1 && isMappingMode ? handleScanAsset : (isMappingMode ? handleLocationSearchSubmit : (e) => {
                        e.preventDefault();
                        const val = searchQuery.trim().toUpperCase();
                        if (val.replace(/[^A-Z0-9]/g, '') === 'CMDTOGGLESCAN') {
                            toggleScanMode();
                            setSearchQuery('');
                            return;
                        }
                        const searchNorm = normalizeId(searchQuery);
                        const loc = warehouseLocations.find(l => normalizeId(l.id) === searchNorm);
                        if (loc) {
                            handleScanLocation(loc.id);
                            setSearchQuery('');
                            return;
                        }
                        const asset = assets.find(a => 
                            normalizeId(a.serial) === searchNorm || 
                            normalizeId(a.id) === searchNorm ||
                            (a.imei && a.imei !== '-' && normalizeId(a.imei) === searchNorm) ||
                            (a.imei2 && a.imei2 !== '-' && normalizeId(a.imei2) === searchNorm)
                        );
                        if (asset) {
                            if (asset.locationId) {
                                handleScanLocation(asset.locationId);
                            } else {
                                alert(`Activo "${asset.name}" (${asset.serial || asset.imei || asset.id}) encontrado pero no tiene ubicación asignada.`);
                            }
                            setSearchQuery('');
                            return;
                        }
                        alert(`No se encontró ubicación ni activo con el código: ${searchQuery}`);
                    })}>
                        <div className="search-box">
                            <ScanLine className="search-icon" size={18} />
                            <input 
                                className="search-input"
                                placeholder="Escanear Código de Barras / Serial / IMEI / Estante..."
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                            />
                        </div>
                    </form>
                </div>

                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <Button
                        variant="outline"
                        icon={Printer}
                        onClick={() => setIsCustomLabelModalOpen(true)}
                        style={{ borderColor: '#0f172a', color: '#0f172a', fontWeight: 700 }}
                        title="Crear e imprimir etiqueta de instrucción o mensaje personalizado (50mm x 25mm)"
                    >
                        Etiqueta Instrucción
                    </Button>
                    <Button
                        variant={isDragMoveMode ? "primary" : "outline"}
                        icon={Move}
                        onClick={() => {
                            const next = !isDragMoveMode;
                            setIsDragMoveMode(next);
                            if (next) {
                                setIsAuditMode(false);
                                setIsMappingMode(false);
                                setAuditLocation(null);
                                setSelectedLocation(null);
                            } else {
                                dragSourceRef.current = null;
                                clearDragHighlights();
                            }
                        }}
                        style={{
                            borderColor: isDragMoveMode ? 'transparent' : '#0d9488',
                            background: isDragMoveMode ? '#0d9488' : undefined,
                            color: isDragMoveMode ? 'white' : '#0d9488',
                            fontWeight: 700
                        }}
                        title="Arrastrá círculos de equipos con el mouse para moverlos o intercambiarlos entre posiciones"
                    >
                        {isDragMoveMode ? "Salir Modo Mover" : "Modo Mover"}
                    </Button>
                    <Button 
                        variant={isAuditMode ? "primary" : "outline"} 
                        icon={ClipboardCheck}
                        onClick={() => {
                            setIsAuditMode(!isAuditMode);
                            setIsMappingMode(false);
                            setIsDragMoveMode(false);
                            dragSourceRef.current = null;
                            clearDragHighlights();
                            setAuditLocation(null);
                        }}
                        style={{ borderColor: isAuditMode ? 'transparent' : '#8b5cf6', color: isAuditMode ? 'white' : '#8b5cf6' }}
                    >
                        {isAuditMode ? "Cancelar Auditoría" : "Modo Auditoría"}
                    </Button>
                    <Button 
                        variant={isMappingMode ? "primary" : "outline"} 
                        icon={ScanLine}
                        onClick={() => {
                            setIsDragMoveMode(false);
                            dragSourceRef.current = null;
                            clearDragHighlights();
                            toggleScanMode();
                        }}
                    >
                        {isMappingMode ? "Cancelar Mapeo" : "Modo Escaneo"}
                    </Button>
                    <Button icon={Plus} onClick={() => {
                        setNewLoc({ id: '', aisle: '', section: '', level: '' });
                        setNewLocationType('W');
                        setNewLocManufacturer(manufacturers[0] || 'NINGUNO');
                        setIsAddLocationModalOpen(true);
                    }}>Nueva Ubicación</Button>
                </div>
            </div>

            {isDragMoveMode && (
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                    padding: '0.7rem 1rem',
                    marginBottom: '1rem',
                    borderRadius: '10px',
                    background: 'rgba(13, 148, 136, 0.08)',
                    border: '1.5px solid rgba(13, 148, 136, 0.35)',
                    color: '#0f766e',
                    fontSize: '0.84rem'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontWeight: 600 }}>
                        <Move size={16} />
                        <span>
                            <strong>Modo Mover activo:</strong> arrastrá cualquier círculo ocupado hacia otra posición (incluso entre distintas repisas). Soltá en un círculo libre para mover o sobre uno ocupado para <strong>intercambiar</strong>.
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            setIsDragMoveMode(false);
                            dragSourceRef.current = null;
                            clearDragHighlights();
                        }}
                        style={{
                            background: '#0d9488',
                            color: '#fff',
                            border: 'none',
                            borderRadius: '6px',
                            padding: '4px 10px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            cursor: 'pointer'
                        }}
                    >
                        Finalizar
                    </button>
                </div>
            )}

            {dragMoveToast && (
                <div style={{
                    position: 'fixed',
                    bottom: '24px',
                    right: '24px',
                    zIndex: 99999,
                    padding: '0.75rem 1.15rem',
                    borderRadius: '10px',
                    background: dragMoveToast.type === 'error' ? '#dc2626' : '#0f766e',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.86rem',
                    boxShadow: '0 10px 25px rgba(0,0,0,0.22)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem'
                }}>
                    {dragMoveToast.text}
                </div>
            )}

            {/* Dashboard grid structure */}
            <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: '1.5rem', alignItems: 'start' }} className="flex-mobile-column">
                
                {/* Left Panel: Search & Selection Info (Sticky) */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', position: 'sticky', top: '1rem', zIndex: 10, maxHeight: 'calc(100vh - 2rem)', overflowY: 'auto' }}>
                    {/* Búsqueda Avanzada - Tarjeta Principal */}
                    <Card style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        {/* Header */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.65rem' }}>
                            <SlidersHorizontal size={16} style={{ color: 'var(--primary-color)' }} />
                            <h3 style={{ fontSize: '0.95rem', fontWeight: 800, margin: 0, flex: 1 }}>Búsqueda Avanzada</h3>
                            {hasActiveSearch && (
                                <button
                                    onClick={() => { setLocationSearch(''); setSelectedBrand('ALL'); setTypeFilter('ALL'); setCpuFilter('ALL'); setRamFilter('ALL'); setStatusFilter('ALL'); setModelFilter('ALL'); setSizeFilter('ALL'); }}
                                    title="Limpiar filtros"
                                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', fontSize: '0.72rem', fontWeight: 700, padding: '2px 6px', borderRadius: '4px', display: 'flex', alignItems: 'center', gap: '4px', lineHeight: 1 }}
                                >
                                    ✕ Limpiar
                                </button>
                            )}
                        </div>

                        {/* Mini status summary strip */}
                        <div style={{ display: 'flex', gap: '0.5rem', background: 'var(--background-secondary)', borderRadius: '8px', padding: '0.5rem 0.75rem', alignItems: 'center' }}>
                            <div style={{
                                width: '36px', height: '36px', borderRadius: '50%', flexShrink: 0,
                                background: `conic-gradient(#10b981 0% ${percentNuevos}%, #3b82f6 ${percentNuevos}% ${percentNuevos + percentReutilizados}%, #8b5cf6 ${percentNuevos + percentReutilizados}% ${percentNuevos + percentReutilizados + percentReparacion}%, #ef4444 ${percentNuevos + percentReutilizados + percentReparacion}% 100%)`,
                                display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: 'inset 0 0 0 8px var(--background-secondary)'
                            }} />
                            <div style={{ display: 'flex', gap: '0.6rem', flex: 1, flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#10b981' }}>● {statusCounts.nuevos} Nuevos</span>
                                <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#3b82f6' }}>● {statusCounts.reutilizados} Reutilizados</span>
                                <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#8b5cf6' }}>● {statusCounts.reparacion || 0} En Reparación</span>
                                <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#ef4444' }}>● {statusCounts.eol} EOL/Dañados</span>
                            </div>
                            <span style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-secondary)' }}>{statusCounts.actualTotal}</span>
                        </div>

                        {/* Search input */}
                        <div className="search-box">
                            <Search className="search-icon" size={16} />
                            <input 
                                className="search-input"
                                placeholder="N/S, IMEI, nombre, ubicación..."
                                value={locationSearch}
                                onChange={e => setLocationSearch(e.target.value)}
                                style={{ padding: '0.5rem 1rem 0.5rem 2.25rem', fontSize: '0.8rem' }}
                            />
                        </div>

                        {/* Filters */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>

                            {/* Type filter */}
                            <div>
                                <label style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', display: 'block', marginBottom: '0.25rem' }}>Tipo de Dispositivo</label>
                                <select 
                                    value={typeFilter} 
                                    onChange={e => setTypeFilter(e.target.value)}
                                    style={{ width: '100%', padding: '0.4rem 0.5rem', borderRadius: '6px', border: `1px solid ${typeFilter !== 'ALL' ? 'var(--primary-color)' : 'var(--border)'}`, backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.8rem', outline: 'none', fontWeight: typeFilter !== 'ALL' ? 700 : 400 }}
                                >
                                    <option value="ALL">Cualquier tipo</option>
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
                                    <option value="Security keys">Security Keys</option>
                                    <option value="Otros">Otros</option>
                                </select>
                            </div>

                            {/* Brand filter */}
                            <div>
                                <label style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', display: 'block', marginBottom: '0.25rem' }}>Marca</label>
                                <select 
                                    value={selectedBrand} 
                                    onChange={e => setSelectedBrand(e.target.value)}
                                    style={{ width: '100%', padding: '0.4rem 0.5rem', borderRadius: '6px', border: `1px solid ${selectedBrand !== 'ALL' ? 'var(--primary-color)' : 'var(--border)'}`, backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.8rem', outline: 'none', fontWeight: selectedBrand !== 'ALL' ? 700 : 400 }}
                                >
                                    <option value="ALL">Todas las marcas</option>
                                    {manufacturers.map(m => (
                                        <option key={m} value={m}>{m}</option>
                                    ))}
                                    <option value="WINDOWS">Solo Windows</option>
                                </select>
                            </div>

                            {/* Model Filter (MBA / MBP) */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                                <div>
                                    <label style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', display: 'block', marginBottom: '0.25rem' }}>Modelo</label>
                                    <select
                                        value={modelFilter}
                                        onChange={e => setModelFilter(e.target.value)}
                                        style={{ width: '100%', padding: '0.4rem 0.5rem', borderRadius: '6px', border: `1px solid ${modelFilter !== 'ALL' ? 'var(--primary-color)' : 'var(--border)'}`, backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.8rem', outline: 'none', fontWeight: modelFilter !== 'ALL' ? 700 : 400 }}
                                    >
                                        <option value="ALL">Todos</option>
                                         {(typeFilter === 'Smartphone' || typeFilter === 'ALL') && uniquePhoneModels.map(m => (
                                             <option key={m} value={m}>📱 {m}</option>
                                         ))}
                                         {(typeFilter === 'Laptop' || typeFilter === 'ALL') && (
                                             <>
                                                 <option value="MBA">✈ MBA (MacBook Air)</option>
                                                 <option value="MBP">💼 MBP (MacBook Pro)</option>
                                             </>
                                         )}
                                     </select>
                                </div>
                                <div>
                                    <label style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', display: 'block', marginBottom: '0.25rem' }}>Pulgadas</label>
                                    <select
                                        value={sizeFilter}
                                        onChange={e => setSizeFilter(e.target.value)}
                                        style={{ width: '100%', padding: '0.4rem 0.5rem', borderRadius: '6px', border: `1px solid ${sizeFilter !== 'ALL' ? 'var(--primary-color)' : 'var(--border)'}`, backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.8rem', outline: 'none', fontWeight: sizeFilter !== 'ALL' ? 700 : 400 }}
                                    >
                                        <option value="ALL">Todas</option>
                                        <option value="13">13"</option>
                                        <option value="14">14"</option>
                                        <option value="15">15"</option>
                                        <option value="16">16"</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', display: 'block', marginBottom: '0.25rem' }}>CPU</label>
                                <select 
                                    value={cpuFilter} 
                                    onChange={e => setCpuFilter(e.target.value)}
                                    style={{ width: '100%', padding: '0.4rem 0.5rem', borderRadius: '6px', border: `1px solid ${cpuFilter !== 'ALL' ? 'var(--primary-color)' : 'var(--border)'}`, backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.8rem', outline: 'none' }}
                                >
                                    <option value="ALL">Cualquier CPU</option>
                                    {uniqueCpus.map(cpu => (
                                        <option key={cpu} value={cpu}>
                                            {cpu.startsWith('M') ? `Apple ${cpu}` : (['ULTRA', 'CORE', 'I3', 'I5', 'I7', 'I9'].includes(cpu) ? `Intel ${cpu}` : cpu)}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', display: 'block', marginBottom: '0.25rem' }}>Memoria RAM</label>
                                <select 
                                    value={ramFilter} 
                                    onChange={e => setRamFilter(e.target.value)}
                                    style={{ width: '100%', padding: '0.4rem 0.5rem', borderRadius: '6px', border: `1px solid ${ramFilter !== 'ALL' ? 'var(--primary-color)' : 'var(--border)'}`, backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.8rem', outline: 'none' }}
                                >
                                    <option value="ALL">Cualquier RAM</option>
                                    {uniqueRams.map(ram => (
                                        <option key={ram} value={ram}>{ram}</option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', display: 'block', marginBottom: '0.25rem' }}>Estado</label>
                                <select 
                                    value={statusFilter} 
                                    onChange={e => setStatusFilter(e.target.value)}
                                    style={{ width: '100%', padding: '0.4rem 0.5rem', borderRadius: '6px', border: `1px solid ${statusFilter !== 'ALL' ? 'var(--primary-color)' : 'var(--border)'}`, backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.8rem', outline: 'none' }}
                                >
                                    <option value="ALL">Cualquier Estado</option>
                                    <option value="Nuevo">Nuevo</option>
                                    <option value="Disponible">Disponible</option>
                                    <option value="Recuperado">Recuperado</option>
                                    <option value="Asignado">Asignado</option>
                                    <option value="Por Recuperar">Por Recuperar</option>
                                    <option value="Verificacion HW">Verificacion HW</option>
                                    <option value="En Reparación">En Reparación</option>
                                    <option value="Dañado">Dañado</option>
                                    <option value="EOL">EOL</option>
                                <option value="No Devuelto">No Devuelto ⚠️</option>
                                </select>
                            </div>
                        </div>

                        {/* Result count */}
                        {hasActiveSearch && (
                            <div style={{ 
                                background: warehouseFilteredAssets.length > 0 ? 'rgba(22,163,74,0.08)' : (filteredAssets.length > 0 ? 'rgba(234,179,8,0.1)' : 'rgba(239,68,68,0.08)'),
                                border: `1px solid ${warehouseFilteredAssets.length > 0 ? 'rgba(22,163,74,0.3)' : (filteredAssets.length > 0 ? 'rgba(234,179,8,0.4)' : 'rgba(239,68,68,0.3)')}`,
                                borderRadius: '8px', padding: '0.65rem 0.85rem', display: 'flex', alignItems: 'flex-start', gap: '0.6rem'
                            }}>
                                <span style={{ fontSize: '1.1rem', marginTop: '1px' }}>{warehouseFilteredAssets.length > 0 ? '📦' : (filteredAssets.length > 0 ? '🔍' : '😶')}</span>
                                <div style={{ flex: 1 }}>
                                    <div style={{ fontSize: '0.85rem', fontWeight: 900, color: warehouseFilteredAssets.length > 0 ? '#15803d' : (filteredAssets.length > 0 ? '#b45309' : '#991b1b') }}>
                                        {warehouseFilteredAssets.length > 0 
                                            ? `${warehouseFilteredAssets.length} en depósito`
                                            : (filteredAssets.length > 0 ? `${filteredAssets.length} encontrado${filteredAssets.length > 1 ? 's' : ''} (sin ubicación en depósito)` : 'Sin resultados')}
                                    </div>
                                    {highlightedLocationIds.size > 0 && (
                                        <div style={{ fontSize: '0.72rem', color: '#166534', fontWeight: 600, marginTop: '2px' }}>
                                            Ubicados en {highlightedLocationIds.size} {highlightedLocationIds.size === 1 ? 'posición' : 'posiciones'} (titilan en el mapa)
                                        </div>
                                    )}
                                    {filteredAssets.length > warehouseFilteredAssets.length && warehouseFilteredAssets.length > 0 && (
                                        <div style={{ fontSize: '0.68rem', color: '#6b7280', marginTop: '3px', borderTop: '1px dashed #d1d5db', paddingTop: '3px' }}>
                                            {filteredAssets.length} en total en el sistema ({filteredAssets.length - warehouseFilteredAssets.length} asignados/fuera de depósito)
                                        </div>
                                    )}
                                    {filteredAssets.length > 0 && warehouseFilteredAssets.length === 0 && (
                                        <div style={{ marginTop: '0.4rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                            {filteredAssets.slice(0, 3).map(a => (
                                                <div 
                                                    key={a.id} 
                                                    onClick={() => handleOpenEditAsset(a)}
                                                    title="Clic para editar o ubicar equipo"
                                                    style={{ 
                                                        background: 'var(--surface)', padding: '0.4rem 0.5rem', borderRadius: '6px', 
                                                        border: '1px solid rgba(234,179,8,0.4)', cursor: 'pointer', fontSize: '0.72rem' 
                                                    }}
                                                >
                                                    <div style={{ fontWeight: 800, color: 'var(--text-main)' }}>{a.name || a.model || 'Equipo'}</div>
                                                    <div style={{ color: 'var(--text-secondary)', fontFamily: 'monospace', fontSize: '0.68rem' }}>
                                                        SN: {a.serial || 'N/A'}{a.imei && a.imei !== '-' ? ` | IMEI: ${a.imei}` : ''}
                                                    </div>
                                                    <div style={{ color: '#b45309', fontWeight: 700, fontSize: '0.65rem', marginTop: '2px' }}>
                                                        Estado: {a.status || 'N/A'} (Clic para ubicar/asignar)
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Brand quick-filter chips */}
                        <div>
                            <h4 style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Acceso Rápido por Marca</h4>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.4rem' }}>
                                <button
                                    onClick={() => setSelectedBrand('ALL')}
                                    style={{
                                        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', padding: '5px',
                                        background: selectedBrand === 'ALL' ? 'var(--primary-color)' : 'var(--background-secondary)',
                                        color: selectedBrand === 'ALL' ? 'white' : 'var(--text-main)',
                                        border: '1px solid var(--border)', borderRadius: '8px', cursor: 'pointer', outline: 'none', transition: 'all 0.15s ease'
                                    }}
                                >
                                    <div style={{ width: '26px', height: '26px', borderRadius: '50%', backgroundColor: selectedBrand === 'ALL' ? 'rgba(255,255,255,0.2)' : '#e2e8f0', color: selectedBrand === 'ALL' ? 'white' : '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', fontWeight: 800 }}>★</div>
                                    <span style={{ fontSize: '0.6rem', fontWeight: 700 }}>Todos</span>
                                </button>
                                {manufacturers.map(m => {
                                    const isSel = selectedBrand === m;
                                    return (
                                        <button key={m} onClick={() => setSelectedBrand(isSel ? 'ALL' : m)} style={{
                                            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', padding: '5px',
                                            background: isSel ? 'var(--primary-color)' : 'var(--background-secondary)',
                                            color: isSel ? 'white' : 'var(--text-main)',
                                            border: `1px solid ${isSel ? 'var(--primary-color)' : 'var(--border)'}`, borderRadius: '8px', cursor: 'pointer', outline: 'none', transition: 'all 0.15s ease'
                                        }}>
                                            <div style={{ width: '26px', height: '26px', borderRadius: '50%', backgroundColor: isSel ? 'rgba(255,255,255,0.2)' : '#e2e8f0', color: isSel ? 'white' : '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.68rem', fontWeight: 800 }}>{m.substring(0, 2)}</div>
                                            <span style={{ fontSize: '0.6rem', fontWeight: 700 }}>{m}</span>
                                        </button>
                                    );
                                })}
                                <button onClick={() => setIsManageManufacturersOpen(true)} style={{
                                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', padding: '5px',
                                    background: 'var(--background-secondary)', border: '1px solid var(--border)', borderRadius: '8px', cursor: 'pointer', outline: 'none'
                                }}>
                                    <div style={{ width: '26px', height: '26px', borderRadius: '50%', backgroundColor: '#e2e8f0', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem', fontWeight: 800 }}>+</div>
                                    <span style={{ fontSize: '0.6rem', fontWeight: 700 }}>Gestionar</span>
                                </button>
                            </div>
                        </div>
                    </Card>
                    {/* Información de Selección */}
                    {(() => {
                        if (selectedGroup) {
                            const groupLocs = warehouseLocations.filter(l => l.aisle === selectedGroup && isCountryMatch(l.country, countryFilter));
                            const groupLocIds = groupLocs.map(l => l.id);
                            const groupAssets = assets.filter(a =>
                                isCountryMatch(a.country, countryFilter) && (
                                    isLocDep(selectedGroup)
                                        ? isAssetInDepAisle(a.locationId, selectedGroup)
                                        : groupLocIds.some(id => isSameWarehouseLocation(a.locationId, id))
                                )
                            );
                            
                            return (
                                <Card style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '500px', overflowY: 'auto' }}>
                                    <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem', position: 'sticky', top: '-1.25rem', backgroundColor: 'var(--surface)', zIndex: 10 }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                            <div>
                                                <span style={{ fontSize: '0.65rem', fontWeight: 800, color: 'var(--primary-color)', textTransform: 'uppercase' }}>Información de Grupo</span>
                                                <h3 style={{ fontSize: '1.05rem', fontWeight: 900, margin: 0, marginTop: '2px' }}>Grupo: {selectedGroup}</h3>
                                                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>Total: {groupAssets.length} equipos</div>
                                            </div>
                                            {groupAssets.length > 0 && (
                                                <Button 
                                                    variant="outline" 
                                                    size="sm" 
                                                    icon={Download} 
                                                    onClick={() => {
                                                        const wb = XLSX.utils.book_new();
                                                        const dataToExport = groupAssets.map(a => ({
                                                            'ID': a.id,
                                                            'Nombre': a.name,
                                                            'Modelo': a.modelNumber || a.hardwareSpec || 'N/A',
                                                            'Número de Serie': a.serial || 'N/A',
                                                            'IMEI': (a.imei && a.imei !== '-') ? a.imei : '',
                                                            'Estado': a.status,
                                                            'Ubicación': a.locationId || 'N/A',
                                                            'Asignado a': a.assignee || 'Almacén',
                                                            'Última Actualización': a.date_last_update ? new Date(a.date_last_update).toLocaleDateString() : 'N/A',
                                                            'Notas': a.notes || ''
                                                        }));
                                                        const ws = XLSX.utils.json_to_sheet(dataToExport);
                                                        XLSX.utils.book_append_sheet(wb, ws, "Equipos");
                                                        XLSX.writeFile(wb, `Equipos_Grupo_${selectedGroup}_${new Date().toISOString().split('T')[0]}.xlsx`);
                                                    }}
                                                    style={{ height: '28px', fontSize: '0.75rem', padding: '0 8px' }}
                                                >
                                                    Exportar
                                                </Button>
                                            )}
                                        </div>
                                    </div>

                                    {groupAssets.length > 0 ? (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                            {groupAssets.map(asset => (
                                                <div 
                                                    key={asset.id} 
                                                    onClick={() => {
                                                        const loc = warehouseLocations.find(l => l.id === asset.locationId);
                                                        if (loc) setSelectedLocation(loc);
                                                        setSelectedGroup(null);
                                                        setSelectedAssetId(asset.id);
                                                    }}
                                                    style={{ fontSize: '0.8rem', padding: '0.6rem', background: 'var(--background-secondary)', borderRadius: '6px', border: '1px solid var(--border)', cursor: 'pointer' }}
                                                >
                                                    <div style={{ fontWeight: 700, marginBottom: '2px' }}>{asset.name}</div>
                                                    {asset.hardwareSpec && <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>{asset.hardwareSpec}</div>}
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                        <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--text-main)' }}>
                                                            {asset.serial ? asset.serial : (asset.imei && asset.imei !== '-' ? `IMEI: ${asset.imei}` : 'N/A')}
                                                            {asset.serial && asset.imei && asset.imei !== '-' ? ` | IMEI: ${asset.imei}` : ''}
                                                        </span>
                                                        <span style={{ 
                                                            padding: '2px 6px', borderRadius: '4px', fontSize: '0.65rem', fontWeight: 800,
                                                            backgroundColor: (asset.status || '').toLowerCase().includes('reparac') ? '#f5f3ff' : (['Mantenimiento', 'Dañado'].includes(asset.status) ? '#fff7ed' : (asset.status === 'Asignado' ? '#f0fdf4' : '#eff6ff')),
                                                            color: (asset.status || '').toLowerCase().includes('reparac') ? '#7c3aed' : (['Mantenimiento', 'Dañado'].includes(asset.status) ? '#ea580c' : (asset.status === 'Asignado' ? '#16a34a' : '#2563eb')),
                                                            border: '1px solid currentColor'
                                                        }}>
                                                            {asset.status}
                                                        </span>
                                                    </div>
                                                    <div style={{ fontSize: '0.65rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                                                        Ubicación: <span style={{ fontWeight: 600 }}>{asset.locationId}</span>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '1rem', fontSize: '0.8rem' }}>No hay equipos en este grupo.</div>
                                    )}
                                </Card>
                            );
                        }

return renderSelectionInfoContent(false);
                    })()}
                </div>

                {/* Right Panel: Mapping Area */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }} className="flex-mobile-column">
                    {renderArmarioCelulares()}

                    {/* LOCACIÓN DEPÓSITO */}
                    <Card style={{ flex: 1, padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', border: '2px solid #d1fae5' }}>
                        <div style={{ borderBottom: '2px solid #a7f3d0', paddingBottom: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                <h2 style={{ fontSize: '1.4rem', fontWeight: 900, letterSpacing: '0.05em', margin: 0, color: '#065f46' }}>DEPÓSITO</h2>
                                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#10b981', backgroundColor: '#ecfdf5', padding: '3px 8px', borderRadius: '12px' }}>
                                    {locationsD.length} Repisas
                                </span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                <Button
                                    variant="ghost" 
                                    size="xs" 
                                    icon={Download}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        const depositoAssets = assets.filter(a => 
                                            isCountryMatch(a.country, countryFilter) &&
                                            a.locationId && (
                                                Boolean(parseDepLocation(a.locationId)) ||
                                                locationsD.some(([aisle]) => isAssetInDepAisle(a.locationId, aisle))
                                            )
                                        );
                                        const wb = XLSX.utils.book_new();
                                        const data = depositoAssets.map(a => {
                                            let dateStr = '-';
                                            if (a.dateMapped) dateStr = new Date(a.dateMapped).toLocaleDateString();
                                            else if (a.dateLastUpdate) dateStr = new Date(a.dateLastUpdate).toLocaleDateString();
                                            else if (a.created_at) dateStr = new Date(a.created_at).toLocaleDateString();
                                            else if (a.date) dateStr = new Date(a.date).toLocaleDateString();
                                            return {
                                                'Ubicación': a.locationId || '-',
                                                'Modelo': a.hardwareSpec || a.model || a.name || '-',
                                                'N/P': a.partNumber || a.part_number || '-',
                                                'SN': a.serial || a.sn || '-',
                                                'Estado': a.status || '-',
                                                'Ingreso (Fecha)': dateStr
                                            };
                                        });
                                        const ws = XLSX.utils.json_to_sheet(data);
                                        XLSX.utils.book_append_sheet(wb, ws, "Deposito");
                                        XLSX.writeFile(wb, `Export_Deposito_${new Date().toISOString().split('T')[0]}.xlsx`);
                                    }}
                                    title="Exportar Depósito Completo (Excel)"
                                    style={{ padding: '4px', color: '#059669', cursor: 'pointer' }}
                                />
                                <span style={{ fontSize: '0.9rem', color: '#065f46', fontWeight: 900, letterSpacing: '0.03em' }}>
                                    {totalAssetsDep} EQUIPOS
                                </span>
                            </div>
                        </div>

                        {/* DEP legend */}
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', fontSize: '0.68rem', color: '#6b7280', fontWeight: 600, alignItems: 'center' }}>
                            <span style={{ background: '#ecfdf5', color: '#059669', padding: '2px 6px', borderRadius: '4px' }}>Formato: Repisa - Estante - Posición</span>
                            <span style={{ background: '#f0fdf4', color: '#16a34a', padding: '2px 6px', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#10b981', display: 'inline-block' }}></span> Nuevo
                            </span>
                            <span style={{ background: '#eff6ff', color: '#2563eb', padding: '2px 6px', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#3b82f6', display: 'inline-block' }}></span> Reutilizado
                            </span>
                            <span style={{ background: '#f5f3ff', color: '#7c3aed', padding: '2px 6px', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', gap: '4px', border: '1px solid #ddd6fe' }}>
                                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#8b5cf6', display: 'inline-block' }}></span> En Reparación
                            </span>
                            <span style={{ background: '#fff7ed', color: '#ea580c', padding: '2px 6px', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#f97316', display: 'inline-block' }}></span> Mantenimiento
                            </span>
                            <span style={{ background: '#fef2f2', color: '#dc2626', padding: '2px 6px', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#ef4444', display: 'inline-block' }}></span> Dañado / EOL
                            </span>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                            {locationsD.length === 0 ? (
                                <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-secondary)' }}>
                                    <Box size={36} style={{ margin: '0 auto 0.75rem', opacity: 0.2, color: '#10b981' }} />
                                    <p style={{ fontSize: '0.85rem' }}>No hay ubicaciones en el Depósito aún.</p>
                                    <p style={{ fontSize: '0.75rem', color: '#10b981', marginTop: '0.5rem' }}>Usá "+ Nueva Ubicación" y seleccioná DEPÓSITO.</p>
                                </div>
                            ) : (
                                locationsD.map(([aisle, locations]) => renderAisle(aisle, locations, locationsD.length, locationsD, false, true))
                            )}
                        </div>
                    </Card>
                </div>

                {/* Right Sidebar - Stats, brand filters, details */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                    
                    {/* WMS Scanners Consoles */}
                    {isMappingMode && (
                        <Card style={{ padding: '1.25rem', border: '2px solid var(--primary-color)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                                <ScanLine size={18} color="var(--primary-color)" />
                                <h3 style={{ fontSize: '0.95rem', fontWeight: 800 }}>Consola de Mapping</h3>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                <div style={{ padding: '0.75rem', background: 'var(--background)', borderRadius: '8px', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                    <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: mappingStep >= 1 ? 'var(--primary-color)' : 'var(--border)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', fontWeight: 800 }}>1</div>
                                    <span style={{ fontSize: '0.8rem', fontWeight: 700, display: 'flex', flexDirection: 'column' }}>
                                        {scannedAsset ? `Activo: ${scannedAsset.id}` : "Escanee el Activo"}
                                        {scannedAsset?.locationId && <span style={{ fontSize: '0.65rem', color: '#f59e0b' }}>En: {scannedAsset.locationId}</span>}
                                    </span>
                                    {scannedAsset && <CheckCircle2 size={14} color="#22c55e" style={{ marginLeft: 'auto' }} />}
                                </div>
                                <div style={{ padding: '0.75rem', background: 'var(--background)', borderRadius: '8px', border: mappingStep === 2 ? '1px solid var(--primary-color)' : '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '0.75rem', opacity: mappingStep === 2 ? 1 : 0.5 }}>
                                    <div style={{ width: '22px', height: '22px', borderRadius: '50%', background: mappingStep >= 2 ? 'var(--primary-color)' : 'var(--border)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', fontWeight: 800 }}>2</div>
                                    <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>Escanee la Ubicación</span>
                                </div>
                                <form onSubmit={mappingStep === 1 ? handleScanAsset : handleLocationSearchSubmit}>
                                    <div className="search-box">
                                        <Scan className="search-icon" size={16} />
                                        <input 
                                            className="search-input"
                                            placeholder={mappingStep === 1 ? "Scan Activo..." : "Scan Ubicación..."}
                                            value={searchQuery}
                                            onChange={e => setSearchQuery(e.target.value)}
                                            autoFocus
                                        />
                                    </div>
                                </form>
                            </div>
                        </Card>
                    )}
                    {/* Middle Row: Revision & Cajas */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }} className="flex-mobile-column">
                    {/* ZONA REVISIÓN / TRANSICIÓN */}
                    <Card style={{ flex: 1, padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', border: '2px solid #bfdbfe' }}>
                        <div style={{ borderBottom: '2px solid #dbeafe', paddingBottom: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                <h2 style={{ fontSize: '1.4rem', fontWeight: 900, letterSpacing: '0.05em', margin: 0, color: '#1e3a8a' }}>ZONA REVISIÓN / TRANSICIÓN</h2>
                                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#1e40af', backgroundColor: '#eff6ff', padding: '3px 8px', borderRadius: '12px' }}>
                                    {depositoConfig?.revisionCount || 40} Posiciones
                                </span>
                            </div>
                            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                                <Button
                                    variant="outline"
                                    size="xs"
                                    icon={Edit3}
                                    onClick={() => {
                                        const count = prompt('Ingrese la cantidad de posiciones de Revisión:', depositoConfig?.revisionCount || 40);
                                        if(count && !isNaN(count)) {
                                            updateDepositoConfig({ ...depositoConfig, revisionCount: parseInt(count) });
                                        }
                                    }}
                                    title="Editar cantidad de posiciones"
                                    style={{ fontSize: '0.7rem', padding: '3px 8px', height: '24px', borderColor: '#bfdbfe', color: '#1e40af' }}
                                >
                                    Editar
                                </Button>
                            </div>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', overflowX: 'auto' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, minmax(28px, 1fr))', gap: '8px', padding: '0.5rem 0' }}>
                                {Array.from({ length: depositoConfig?.revisionCount || 40 }, (_, i) => i + 1).map(revNum => {
                                    const locId = `REV-${revNum}`;
                                    const locationAssets = assets.filter(a => isCountryMatch(a.country, countryFilter) && a.locationId === locId);
                                    const assetCount = locationAssets.length;
                                    const isSelected = selectedLocation?.id === locId || auditLocation?.id === locId;
                                    
                                    const isHighlighted = hasActiveSearch && highlightedLocationIds.has(locId);
                                    const isNotHighlighted = hasActiveSearch && !highlightedLocationIds.has(locId);
                                    
                                    let bgColor = 'transparent';
                                    let borderColor = 'var(--border)';

                                    if (assetCount > 0) {
                                        const colors = getLocationStatusColors(locationAssets);
                                        bgColor = colors.bgColor;
                                        borderColor = colors.borderColor;
                                    }
                                    
                                    if (isAuditMode && auditLocation?.id === locId) {
                                        bgColor = '#ec4899';
                                        borderColor = '#db2777';
                                    }
                                    
                                    const alignLeft = revNum > 5;
                                    return (
                                        <div key={locId} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', position: 'relative', zIndex: isSelected ? 1001 : 1 }}>
                                            <div 
                                                onClick={(e) => handleScanLocation(locId, e)} data-warehouse-slot="true" data-slot-id={locId}
                                                title={buildAssetTooltip(locationAssets, locId)}
                                                className={isHighlighted && !isSelected ? 'blink-highlight search-pulse' : ''}
                                                style={{
                                                    width: '22px', height: '22px', borderRadius: '4px',
                                                    background: isSelected ? '#eab308' : bgColor,
                                                    border: isSelected ? '2px solid #ca8a04' : `1px solid ${borderColor}`,
                                                    boxShadow: isSelected ? '0 0 0 4px rgba(234,179,8,0.3)' : 'none',
                                                    opacity: isNotHighlighted ? 0.2 : (assetCount > 0 ? 1 : 0.4),
                                                    cursor: 'pointer', transition: 'all 0.2s ease',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    position: 'relative',
                                                    zIndex: isSelected ? 1002 : 1
                                                }}
                                            >
                                                {locationAssets.some(a => a.id === oldestAssetId) && (
                                                    <div style={{ position: 'absolute', top: '-6px', right: '-6px', fontSize: '10px', zIndex: 10 }} title="Equipo más antiguo (FIFO)">
                                                        ⏳
                                                    </div>
                                                )}
                                                {assetCount > 0 ? (
                                                    <span style={{ fontSize: '0.65rem', fontWeight: 900, color: 'white', textShadow: '0 1px 2px rgba(0,0,0,0.6)' }}>
                                                        {assetCount}
                                                    </span>
                                                ) : (
                                                    (isSelected || isAuditMode) && <CheckCircle2 size={14} color="white" />
                                                )}
                                                {renderSlotPopover(locId, isSelected, { alignLeft })}
                                            </div>
                                            <span style={{ fontSize: '0.6rem', fontWeight: 700, color: 'var(--text-secondary)' }}>{revNum}</span>
                                        </div>
                                    );
                                })}
                            </div>
                            
                            {/* Pendientes de Revisión */}
                            {assets.filter(a => 
                                isCountryMatch(a.country, countryFilter) &&
                                (a.status === 'Verificacion HW' || a.status === 'Por Recuperar') &&
                                (!a.locationId || !a.locationId.startsWith('REV-'))
                            ).length > 0 && (
                                <div style={{ marginTop: '1rem', borderTop: '1px solid #dbeafe', paddingTop: '1rem' }}>
                                    <h4 style={{ fontSize: '0.8rem', fontWeight: 700, color: '#1e40af', marginBottom: '0.5rem' }}>Pendientes de Revisión (Sin ubicación)</h4>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                        {assets.filter(a => 
                                            isCountryMatch(a.country, countryFilter) &&
                                            (a.status === 'Verificacion HW' || a.status === 'Por Recuperar') &&
                                            (!a.locationId || !a.locationId.startsWith('REV-'))
                                        ).sort((a, b) => {
                                            const rankA = a.status === 'Verificacion HW' ? 0 : 1;
                                            const rankB = b.status === 'Verificacion HW' ? 0 : 1;
                                            if (rankA !== rankB) return rankA - rankB;
                                            if (rankA === 0) {
                                                const parseDMY = (str) => {
                                                    if (!str) return Number.MAX_SAFE_INTEGER;
                                                    const parts = String(str).split('/');
                                                    if (parts.length !== 3) return Number.MAX_SAFE_INTEGER;
                                                    return new Date(`${parts[2]}-${parts[1]}-${parts[0]}T00:00:00`).getTime() || Number.MAX_SAFE_INTEGER;
                                                };
                                                const tA = parseDMY(getPickupDateForAsset(a));
                                                const tB = parseDMY(getPickupDateForAsset(b));
                                                if (tA !== tB) return tA - tB;
                                            }
                                            return 0;
                                        }).map(asset => {
                                            const driverName = getDriverForAsset(asset);
                                            const pickupDate = asset.status === 'Verificacion HW' ? getPickupDateForAsset(asset) : null;
                                            return (
                                                <div 
                                                    key={asset.id} 
                                                    style={{ 
                                                        display: 'flex', 
                                                        justifyContent: 'space-between', 
                                                        alignItems: 'center', 
                                                        padding: '0.6rem 0.75rem', 
                                                        backgroundColor: '#eff6ff', 
                                                        borderRadius: '8px', 
                                                        cursor: 'pointer', 
                                                        border: '1px solid #bfdbfe',
                                                        transition: 'all 0.15s ease'
                                                    }}
                                                    onClick={() => handleOpenEditAsset(asset)}
                                                    title="Clic para editar o ubicar equipo"
                                                >
                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                                                        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#1e3a8a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                            {asset.model || asset.name}
                                                        </span>
                                                        <span style={{ fontSize: '0.7rem', color: '#1e40af' }}>
                                                            {asset.serial ? <>S/N: <strong>{asset.serial}</strong></> : null}
                                                            {asset.serial && asset.imei && asset.imei !== '-' ? ' | ' : null}
                                                            {asset.imei && asset.imei !== '-' ? <>IMEI: <strong>{asset.imei}</strong></> : null}
                                                        </span>
                                                        <div style={{ 
                                                            display: 'flex', 
                                                            alignItems: 'center', 
                                                            gap: '4px', 
                                                            marginTop: '2px', 
                                                            fontSize: '0.68rem', 
                                                            color: driverName ? '#1e40af' : '#64748b' 
                                                        }}>
                                                            <Truck size={12} style={{ flexShrink: 0, color: driverName ? '#2563eb' : '#94a3b8' }} />
                                                            <span>
                                                                Conductor: <strong style={{ color: driverName ? '#0f172a' : '#64748b' }}>{driverName || 'Sin registrar'}</strong>
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <div style={{
                                                        display: 'flex',
                                                        flexDirection: 'column',
                                                        alignItems: 'flex-end',
                                                        gap: '4px',
                                                        marginLeft: '0.5rem',
                                                        alignSelf: 'flex-start',
                                                        flexShrink: 0
                                                    }}>
                                                        <span style={{ 
                                                            fontSize: '0.7rem', 
                                                            fontWeight: 700, 
                                                            padding: '2px 8px', 
                                                            borderRadius: '12px', 
                                                            backgroundColor: asset.status === 'Verificacion HW' ? '#fef08a' : '#bfdbfe',
                                                            color: asset.status === 'Verificacion HW' ? '#854d0e' : '#1e40af',
                                                            whiteSpace: 'nowrap',
                                                            marginTop: '2px'
                                                        }}>
                                                            {asset.status}
                                                        </span>
                                                        {pickupDate && (
                                                            <span
                                                                title={`Fecha de retiro del conductor: ${pickupDate}`}
                                                                style={{
                                                                    fontSize: '0.66rem',
                                                                    fontWeight: 600,
                                                                    color: '#475569',
                                                                    whiteSpace: 'nowrap'
                                                                }}
                                                            >
                                                                Retiro: {pickupDate}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    </Card>
                    {/* ZONA CAJAS */}
                    <Card style={{ flex: 1, padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', border: '2px solid #fde047' }}>
                        <div style={{ borderBottom: '2px solid #fef08a', paddingBottom: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                                <h2 style={{ fontSize: '1.4rem', fontWeight: 900, letterSpacing: '0.05em', margin: 0, color: '#854d0e' }}>ZONA CAJAS</h2>
                                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#a16207', backgroundColor: '#fef9c3', padding: '3px 8px', borderRadius: '12px' }}>
                                    {depositoConfig?.cajasCount || 80} Cajas EOL
                                </span>
                                <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#854d0e', backgroundColor: '#fef08a', padding: '3px 8px', borderRadius: '12px' }}>
                                    {assets.filter(a => isCountryMatch(a.country, countryFilter) && String(a.locationId || '').toUpperCase().startsWith('CAJA-')).length} Equipos
                                </span>
                            </div>
                            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                                <Button
                                    variant="outline"
                                    size="xs"
                                    icon={Download}
                                    onClick={() => handleExportZonaCajasExcel(null)}
                                    title="Exportar Excel completo de Zona Cajas (Detalle de equipos + Resumen por caja)"
                                    style={{ fontSize: '0.7rem', padding: '3px 8px', height: '24px', borderColor: '#86efac', backgroundColor: '#f0fdf4', color: '#15803d', fontWeight: 800 }}
                                >
                                    Exportar Excel
                                </Button>
                                <Button
                                    variant="primary"
                                    size="xs"
                                    icon={Camera}
                                    onClick={() => setIsCameraScannerOpen(true)}
                                    title="Escanear código QR de la caja con la cámara"
                                    style={{ fontSize: '0.7rem', padding: '3px 8px', height: '24px', backgroundColor: '#eab308', borderColor: '#ca8a04', color: '#713f12', fontWeight: 800 }}
                                >
                                    Escanear Caja
                                </Button>
                                <Button
                                    variant="outline"
                                    size="xs"
                                    icon={Printer}
                                    onClick={() => {
                                        if (confirm("¿Desea imprimir las etiquetas QR de todas las cajas con equipos?")) {
                                            handlePrintAllCajasLabels(true);
                                        }
                                    }}
                                    title="Imprimir etiquetas QR de todas las cajas con equipos"
                                    style={{ fontSize: '0.7rem', padding: '3px 8px', height: '24px', borderColor: '#fef08a', color: '#854d0e' }}
                                >
                                    Etiquetas QR
                                </Button>
                                <Button
                                    variant="outline"
                                    size="xs"
                                    icon={Edit3}
                                    onClick={() => {
                                        const count = prompt('Ingrese el número total de cajas EOL:', depositoConfig?.cajasCount || 80);
                                        if(count && !isNaN(count)) {
                                            updateDepositoConfig({ ...depositoConfig, cajasCount: parseInt(count) });
                                        }
                                    }}
                                    title="Editar cantidad de cajas"
                                    style={{ fontSize: '0.7rem', padding: '3px 8px', height: '24px' }}
                                >
                                    Editar
                                </Button>
                            </div>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', overflowX: 'auto' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, minmax(28px, 1fr))', gap: '8px', padding: '0.5rem 0' }}>
                                {Array.from({ length: depositoConfig?.cajasCount || 80 }, (_, i) => i + 1).map(cajaNum => {
                                    const locId = `CAJA-${cajaNum}`;
                                    const locationAssets = assets.filter(a => isCountryMatch(a.country, countryFilter) && a.locationId === locId);
                                    const assetCount = locationAssets.length;
                                    const isSelected = selectedLocation?.id === locId || auditLocation?.id === locId;
                                    const isHighlighted = hasActiveSearch && highlightedLocationIds.has(locId);
                                    const isNotHighlighted = hasActiveSearch && !highlightedLocationIds.has(locId);

                                    let bgColor = 'transparent';
                                    let borderColor = 'var(--border)';

                                    if (assetCount > 0) {
                                        const colors = getLocationStatusColors(locationAssets);
                                        bgColor = colors.bgColor;
                                        borderColor = colors.borderColor;
                                    }
                                    
                                    if (isAuditMode && auditLocation?.id === locId) {
                                        bgColor = '#ec4899';
                                        borderColor = '#db2777';
                                    }
                                    
                                    const alignLeft = cajaNum > 5;
                                    return (
                                        <div key={locId} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', position: 'relative', zIndex: isSelected ? 1001 : 1 }}>
                                            <div 
                                                onClick={(e) => handleScanLocation(locId, e)} data-warehouse-slot="true" data-slot-id={locId}
                                                title={buildAssetTooltip(locationAssets, locId)}
                                                className={isHighlighted && !isSelected ? 'blink-highlight search-pulse' : ''}
                                                style={{
                                                    width: '22px', height: '22px', borderRadius: '4px',
                                                    background: isSelected ? '#eab308' : bgColor,
                                                    border: isSelected ? '2px solid #ca8a04' : `1px solid ${borderColor}`,
                                                    boxShadow: isSelected ? '0 0 0 4px rgba(234,179,8,0.3)' : 'none',
                                                    opacity: isNotHighlighted ? 0.2 : (assetCount > 0 ? 1 : 0.4),
                                                    cursor: 'pointer', transition: 'all 0.2s ease',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    position: 'relative',
                                                    zIndex: isSelected ? 1002 : 1
                                                }}
                                            >
                                                {locationAssets.some(a => a.id === oldestAssetId) && (
                                                    <div style={{ position: 'absolute', top: '-6px', right: '-6px', fontSize: '10px', zIndex: 10 }} title="Equipo más antiguo (FIFO)">
                                                        ⏳
                                                    </div>
                                                )}
                                                {(isSelected || isAuditMode) && <CheckCircle2 size={14} color="white" />}
                                                {renderSlotPopover(locId, isSelected, { alignLeft })}
                                            </div>
                                            <span style={{ fontSize: '0.6rem', fontWeight: 700, color: 'var(--text-secondary)' }}>{cajaNum}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </Card>
                    </div>

                    {/* LOCACIÓN W */}
                    <Card style={{ flex: 1, padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                        <div style={{ borderBottom: '2px solid var(--border)', paddingBottom: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                <h2 style={{ fontSize: '1.4rem', fontWeight: 900, letterSpacing: '0.05em', margin: 0, color: 'var(--text-main)' }}>LOCACIÓN W</h2>
                                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#2563eb', backgroundColor: '#eff6ff', padding: '3px 8px', borderRadius: '12px' }}>
                                    {locationsW.length} Grupos
                                </span>
                            </div>
                            <Button
                                variant="outline"
                                size="xs"
                                icon={ArrowUpDown}
                                onClick={() => sortGroupsAlphabetically(false)}
                                title="Ordenar Grupos W (A-Z)"
                                style={{ fontSize: '0.7rem', padding: '3px 8px', height: '24px' }}
                            >
                                Ordenar A-Z
                            </Button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                            {locationsW.length === 0 ? (
                                <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-secondary)' }}>
                                    <Navigation size={36} style={{ margin: '0 auto 0.75rem', opacity: 0.2 }} />
                                    <p style={{ fontSize: '0.85rem' }}>No hay grupos coincidentes.</p>
                                </div>
                            ) : (
                                groupByBrand ? (
                                    (() => {
                                        const groupedW = getGroupedByBrand(locationsW, manufacturers);
                                        return Object.entries(groupedW).filter(([_, items]) => items.length > 0).map(([brandName, items]) => {
                                            const brandAssetsCount = items.reduce((acc, [_, locations]) => {
                                                const locIds = locations.map(l => l.id);
                                                return acc + assets.filter(a => isCountryMatch(a.country, countryFilter) && locIds.includes(a.locationId)).length;
                                            }, 0);
                                            return (
                                                <div key={brandName} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', border: '1px solid var(--border)', borderRadius: '10px', padding: '0.85rem', background: 'var(--background-secondary)' }}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '0.4rem', marginBottom: '0.25rem' }}>
                                                        <h3 style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-main)', margin: 0, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{brandName}</h3>
                                                        <span style={{ fontSize: '0.65rem', fontWeight: 700, color: '#2563eb', backgroundColor: '#eff6ff', padding: '2px 8px', borderRadius: '10px' }}>
                                                            {items.length} grupos • {brandAssetsCount} equipos
                                                        </span>
                                                    </div>
                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', padding: '0.25rem 0' }}>
                                                        {items.map(([aisle, locations]) => renderAisle(aisle, locations, locationsW.length, locationsW, false))}
                                                    </div>
                                                </div>
                                            );
                                        });
                                    })()
                                ) : (
                                    locationsW.map(([aisle, locations]) => renderAisle(aisle, locations, locationsW.length, locationsW, false))
                                )
                            )}
                        </div>
                    </Card>
                </div>
            </div>

            {/* Modal Mover Activo */}
            <Modal 
                isOpen={isMoveAssetModalOpen} 
                onClose={() => {
                    setIsMoveAssetModalOpen(false);
                    setMovingAsset(null);
                    setTargetLocationId('');
                }} 
                title="Mover Activo de Grupo / Ubicación"
            >
                <form onSubmit={handleMoveAsset}>
                    <div style={{ marginBottom: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        <div style={{ fontSize: '0.85rem' }}>
                            <strong>Activo a mover:</strong> {movingAsset?.name}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                            <strong>Ubicación actual:</strong> {movingAsset?.locationId || 'Ninguna'}
                        </div>
                        {movingAsset?.serial && (
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                <strong>N/S:</strong> {movingAsset.serial}
                            </div>
                        )}
                        {movingAsset?.imei && movingAsset.imei !== '-' && (
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                <strong>IMEI:</strong> {movingAsset.imei}
                            </div>
                        )}
                    </div>

                    <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                        <label className="form-label">Destino (Grupo y Ubicación)</label>
                        <select
                            className="form-input"
                            required
                            value={targetLocationId}
                            onChange={e => setTargetLocationId(e.target.value)}
                            style={{ 
                                width: '100%', 
                                padding: '0.5rem', 
                                borderRadius: '6px', 
                                border: '1px solid var(--border)', 
                                backgroundColor: 'var(--background)', 
                                color: 'var(--text-main)', 
                                fontSize: '0.9rem', 
                                outline: 'none' 
                            }}
                        >
                            <option value="">-- Seleccionar Ubicación Destino --</option>
                            {Object.keys(targetLocationsGrouped).sort().map(aisle => (
                                <optgroup key={aisle} label={`GRUPO: ${getDisplayAisle(aisle)}`}>
                                    {targetLocationsGrouped[aisle].map(loc => {
                                        const locAssetsCount = assets.filter(a => isCountryMatch(a.country, countryFilter) && a.locationId === loc.id).length;
                                        const label = `${loc.id} ${locAssetsCount > 0 ? '(Ocupado)' : '(Disponible)'}`;
                                        const isCurrent = loc.id === movingAsset?.locationId;
                                        
                                        return (
                                            <option 
                                                key={loc.id} 
                                                value={loc.id}
                                                disabled={isCurrent}
                                            >
                                                {label} {isCurrent ? '(Actual)' : ''}
                                            </option>
                                        );
                                    })}
                                </optgroup>
                            ))}
                        </select>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem' }}>
                        <Button 
                            type="button" 
                            variant="ghost" 
                            onClick={() => {
                                setIsMoveAssetModalOpen(false);
                                setMovingAsset(null);
                                setTargetLocationId('');
                            }}
                        >
                            Cancelar
                        </Button>
                        <Button 
                            type="submit" 
                            variant="primary"
                            disabled={!targetLocationId}
                        >
                            Confirmar Movimiento
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Modal Mover Todos los Activos */}
            <Modal 
                isOpen={isMoveAllModalOpen} 
                onClose={() => {
                    setIsMoveAllModalOpen(false);
                    setMovingAllSourceLocation(null);
                    setTargetAllLocationId('');
                }} 
                title="Mover Todos los Activos a otra Ubicación"
            >
                <form onSubmit={handleMoveAllAssets}>
                    <div style={{ marginBottom: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        <div style={{ fontSize: '0.85rem' }}>
                            <strong>Origen:</strong> Ubicación {movingAllSourceLocation?.id}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                            <strong>Cantidad de activos a mover:</strong> {assets.filter(a => isCountryMatch(a.country, countryFilter) && a.locationId === movingAllSourceLocation?.id).length} equipos
                        </div>
                    </div>

                    <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                        <label className="form-label">Ubicación Destino</label>
                        <select
                            className="form-input"
                            required
                            value={targetAllLocationId}
                            onChange={e => setTargetAllLocationId(e.target.value)}
                            style={{ 
                                width: '100%', 
                                padding: '0.5rem', 
                                borderRadius: '6px', 
                                border: '1px solid var(--border)', 
                                backgroundColor: 'var(--background)', 
                                color: 'var(--text-main)', 
                                fontSize: '0.9rem', 
                                outline: 'none' 
                            }}
                        >
                            <option value="">-- Seleccionar Ubicación Destino --</option>
                            {Object.keys(targetLocationsGrouped).sort().map(aisle => (
                                <optgroup key={aisle} label={`GRUPO: ${getDisplayAisle(aisle)}`}>
                                    {targetLocationsGrouped[aisle].map(loc => {
                                        const locAssetsCount = assets.filter(a => isCountryMatch(a.country, countryFilter) && a.locationId === loc.id).length;
                                        const label = `${loc.id} ${locAssetsCount > 0 ? `(${locAssetsCount} equipos - Ocupado)` : '(Disponible)'}`;
                                        const isCurrent = loc.id === movingAllSourceLocation?.id;
                                        
                                        return (
                                            <option 
                                                key={loc.id} 
                                                value={loc.id}
                                                disabled={isCurrent}
                                            >
                                                {label} {isCurrent ? '(Actual)' : ''}
                                            </option>
                                        );
                                    })}
                                </optgroup>
                            ))}
                        </select>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem' }}>
                        <Button 
                            type="button" 
                            variant="ghost" 
                            onClick={() => {
                                setIsMoveAllModalOpen(false);
                                setMovingAllSourceLocation(null);
                                setTargetAllLocationId('');
                            }}
                        >
                            Cancelar
                        </Button>
                        <Button 
                            type="submit" 
                            variant="primary"
                            disabled={!targetAllLocationId}
                        >
                            Confirmar Movimiento Masivo
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Modal Nueva Ubicación */}
            <Modal isOpen={isAddLocationModalOpen} onClose={() => setIsAddLocationModalOpen(false)} title="Agregar Ubicación">
                <form onSubmit={handleAddLocation}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
                        <div className="form-group" style={{ gridColumn: 'span 2' }}>
                            <label className="form-label">Cliente / Entorno</label>
                            <select
                                value={newLocationClient || (countryFilter !== 'Todos' ? countryFilter : '')}
                                onChange={e => setNewLocationClient(e.target.value)}
                                required
                                className="form-input"
                                style={{
                                    width: '100%',
                                    padding: '0.5rem 0.75rem',
                                    borderRadius: '8px',
                                    border: '1.5px solid #93c5fd',
                                    backgroundColor: '#eff6ff',
                                    color: '#1e3a8a',
                                    fontSize: '0.92rem',
                                    fontWeight: 700,
                                    outline: 'none'
                                }}
                            >
                                <option value="" disabled>-- Seleccionar Cliente / Entorno --</option>
                                {(() => {
                                    const baseEntities = entities && entities.length > 0
                                        ? entities.map(e => e.name)
                                        : ['SFDC-Argentina', 'EdPuzzle Inc'];
                                    const currentSelected = newLocationClient || (countryFilter !== 'Todos' ? countryFilter : '');
                                    const allOptions = currentSelected && !baseEntities.includes(currentSelected)
                                        ? [currentSelected, ...baseEntities]
                                        : baseEntities;
                                    return allOptions.map(name => (
                                        <option key={name} value={name}>
                                            {name}{name === countryFilter ? ' (Seleccionado en menú)' : ''}
                                        </option>
                                    ));
                                })()}
                            </select>
                        </div>

                        <div className="form-group" style={{ gridColumn: 'span 2' }}>
                            <label className="form-label">Ubicación Destino (Zona)</label>
                            <select 
                                value={newLocationType} 
                                onChange={e => { setNewLocationType(e.target.value); }}
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                            >
                                <option value="W">LOCACIÓN W (Estándar)</option>
                                <option value="D">🟢 DEPÓSITO (Repisa - Estante - Posición)</option>
                            </select>
                        </div>

                        {newLocationType === 'D' ? (
                            // === DEPÓSITO: Guided dropdowns ===
                            <>
                                {/* Preview */}
                                <div style={{ gridColumn: 'span 2', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '8px', padding: '0.75rem', textAlign: 'center' }}>
                                    <div style={{ fontSize: '0.72rem', color: '#065f46', fontWeight: 700, marginBottom: '4px' }}>
                                        Código que se generará para <strong>{newLocationClient || countryFilter}</strong>
                                    </div>
                                    <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#059669', letterSpacing: '0.1em' }}>DEP-{depRepisa}-{depEstante}-{depPosicion}</div>
                                    <div style={{ fontSize: '0.68rem', color: '#6b7280', marginTop: '2px' }}>Repisa {depRepisa} · Estante {depEstante} ({depEstante === '1' ? 'suelo' : depEstante === '5' ? 'más alto' : `nivel ${depEstante}`}) · Posición {depPosicion} ({depPosicion === '1' ? 'más izq.' : depPosicion === '5' ? 'más der.' : `pos. ${depPosicion}`})</div>
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Repisa (A–Z / AA)</label>
                                    <select value={depRepisa} onChange={e => setDepRepisa(e.target.value)} className="form-input" style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid #a7f3d0', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '1rem', fontWeight: 700 }}>
                                        {[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''), 'AA', 'BB', 'CC', 'DD', 'EE'].map(r => <option key={r} value={r}>Repisa {r}</option>)}
                                    </select>
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Estante (1 = suelo, 5 = alto)</label>
                                    <select value={depEstante} onChange={e => setDepEstante(e.target.value)} className="form-input" style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid #a7f3d0', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '1rem', fontWeight: 700 }}>
                                        {[1,2,3,4,5].map(n => <option key={n} value={String(n)}>Estante {n}{n===1?' (suelo)':n===5?' (más alto)':''}</option>)}
                                    </select>
                                </div>
                                <div className="form-group" style={{ gridColumn: 'span 2' }}>
                                    <label className="form-label">Posición (1 = izquierda, 10 = derecha)</label>
                                    <select value={depPosicion} onChange={e => setDepPosicion(e.target.value)} className="form-input" style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid #a7f3d0', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '1rem', fontWeight: 700 }}>
                                        {[1,2,3,4,5,6,7,8,9,10].map(n => <option key={n} value={String(n)}>Posición {n}{n===1?' (más izquierda)':n===10?' (más derecha)':''}</option>)}
                                    </select>
                                </div>
                            </>
                        ) : (
                            // === W / H: Original fields ===
                            <>
                                {/* Fabricante dropdown */}
                                <div className="form-group" style={{ gridColumn: 'span 2' }}>
                                    <label className="form-label">Fabricante (Pre-agrupación)</label>
                                    <select 
                                        value={newLocManufacturer} 
                                        onChange={e => setNewLocManufacturer(e.target.value)}
                                        className="form-input"
                                        style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                                    >
                                        <option value="NINGUNO">Ninguno (Usar solo Grupo)</option>
                                        {manufacturers.map(m => (
                                            <option key={m} value={m}>{m}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Grupo (Categoría)</label>
                                    <input 
                                        className="form-input" 
                                        placeholder="Ej: B" 
                                        required
                                        value={newLoc.aisle}
                                        onChange={e => setNewLoc({ ...newLoc, aisle: e.target.value.toUpperCase() })}
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Sección (Rack)</label>
                                    <input 
                                        className="form-input" 
                                        placeholder="Ej: 03" 
                                        required
                                        value={newLoc.section}
                                        onChange={e => setNewLoc({ ...newLoc, section: e.target.value })}
                                    />
                                </div>
                                <div className="form-group" style={{ gridColumn: 'span 2' }}>
                                    <label className="form-label">Nivel (Level)</label>
                                    <input 
                                        className="form-input" 
                                        placeholder="Ej: 2" 
                                        required
                                        value={newLoc.level}
                                        onChange={e => setNewLoc({ ...newLoc, level: e.target.value })}
                                    />
                                </div>
                            </>
                        )}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem' }}>
                        <Button type="button" variant="ghost" onClick={() => setIsAddLocationModalOpen(false)} disabled={isSavingLocation}>
                            Cancelar
                        </Button>
                        <Button type="submit" loading={isSavingLocation} style={newLocationType === 'D' ? { backgroundColor: '#10b981', color: 'white' } : {}}>
                            {isSavingLocation ? 'Creando...' : (newLocationType === 'D' ? `Crear DEP-${depRepisa}-${depEstante}-${depPosicion}` : 'Crear Ubicación')}
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Modal Renombrar Grupo */}
            <Modal isOpen={isRenameGroupModalOpen} onClose={() => setIsRenameGroupModalOpen(false)} title={renameGroupType === 'D' ? "Editar Estantería" : "Renombrar Grupo"}>
                <form onSubmit={handleRenameGroup}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
                        <div className="form-group" style={{ gridColumn: 'span 2' }}>
                            <label className="form-label">Ubicación Destino (Zona)</label>
                            <select 
                                value={renameGroupType} 
                                onChange={e => setRenameGroupType(e.target.value)}
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                            >
                                <option value="W">LOCACIÓN W (Estándar)</option>
                                <option value="D">🟢 DEPÓSITO (Repisa - Estante - Posición)</option>
                            </select>
                        </div>
                        {/* Fabricante dropdown */}
                        <div className="form-group" style={{ gridColumn: 'span 2', display: renameGroupType === 'D' ? 'none' : 'block' }}>
                            <label className="form-label">Fabricante (Pre-agrupación)</label>
                            <select 
                                value={renameGroupManufacturer} 
                                onChange={e => setRenameGroupManufacturer(e.target.value)}
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                            >
                                <option value="NINGUNO">Ninguno (Usar solo Grupo)</option>
                                {manufacturers.map(m => (
                                    <option key={m} value={m}>{m}</option>
                                ))}
                            </select>
                        </div>
                        <div className="form-group" style={{ gridColumn: 'span 2' }}>
                            <label className="form-label">{renameGroupType === 'D' ? 'Letra de Repisa' : 'Grupo (Categoría)'}</label>
                            <input
                                type="text"
                                value={renameGroupCategory}
                                onChange={e => setRenameGroupCategory(e.target.value)}
                                className="form-input"
                                placeholder={renameGroupType === 'D' ? "Ej: Z" : "Ej: B, PRECISION 3490"}
                                required
                                autoFocus
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                            />
                        </div>
                        
                        {renameGroupType === 'D' && (
                            <>
                                <div className="form-group">
                                    <label className="form-label">Filas (Estantes)</label>
                                    <input
                                        type="number"
                                        value={renameGroupRows}
                                        onChange={e => setRenameGroupRows(e.target.value)}
                                        className="form-input"
                                        min="1" max="20"
                                        required
                                        style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Columnas (Posiciones)</label>
                                    <input
                                        type="number"
                                        value={renameGroupCols}
                                        onChange={e => setRenameGroupCols(e.target.value)}
                                        className="form-input"
                                        min="1" max="50"
                                        required
                                        style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                                    />
                                </div>
                            </>
                        )}
                    </div>
                    <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end' }}>
                        <Button type="button" variant="ghost" onClick={() => setIsRenameGroupModalOpen(false)}>
                            Cancelar
                        </Button>
                        <Button type="submit" variant="primary">
                            Guardar Cambios
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Modal Editar Ubicación */}
            <Modal isOpen={isEditLocationModalOpen} onClose={() => setIsEditLocationModalOpen(false)} title="Editar Ubicación">
                <form onSubmit={handleEditLocation}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
                        <div className="form-group" style={{ gridColumn: 'span 2' }}>
                            <label className="form-label">Ubicación Destino (Zona)</label>
                            <select 
                                value={editLocationType} 
                                onChange={e => setEditLocationType(e.target.value)}
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                            >
                                <option value="W">LOCACIÓN W (Estándar)</option>
                                <option value="D">🟢 DEPÓSITO (Repisa - Estante - Posición)</option>
                            </select>
                        </div>
                        {/* Fabricante dropdown */}
                        <div className="form-group" style={{ gridColumn: 'span 2' }}>
                            <label className="form-label">Fabricante (Pre-agrupación)</label>
                            <select 
                                value={editLocManufacturer} 
                                onChange={e => setEditLocManufacturer(e.target.value)}
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                            >
                                <option value="NINGUNO">Ninguno (Usar solo Grupo)</option>
                                {manufacturers.map(m => (
                                    <option key={m} value={m}>{m}</option>
                                ))}
                            </select>
                        </div>
                        <div className="form-group">
                            <label className="form-label">Grupo (Categoría)</label>
                            <input 
                                className="form-input" 
                                placeholder="Ej: B" 
                                required
                                value={editLoc.aisle}
                                onChange={e => setEditLoc({ ...editLoc, aisle: e.target.value.toUpperCase() })}
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Sección (Rack)</label>
                            <input 
                                className="form-input" 
                                placeholder="Ej: 03" 
                                required
                                value={editLoc.section}
                                onChange={e => setEditLoc({ ...editLoc, section: e.target.value })}
                            />
                        </div>
                    </div>
                    <div className="form-group" style={{ marginBottom: '2rem' }}>
                        <label className="form-label">Nivel (Level)</label>
                        <input 
                            className="form-input" 
                            placeholder="Ej: 2" 
                            required
                            value={editLoc.level}
                            onChange={e => setEditLoc({ ...editLoc, level: e.target.value })}
                        />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem' }}>
                        <Button type="button" variant="ghost" onClick={() => setIsEditLocationModalOpen(false)} disabled={isSavingEditLocation}>
                            Cancelar
                        </Button>
                        <Button type="submit" loading={isSavingEditLocation}>
                            {isSavingEditLocation ? 'Guardando...' : 'Guardar Cambios'}
                        </Button>
                    </div>
                </form>
            </Modal>
 
            {/* Modal Gestionar Fabricantes */}
            <Modal isOpen={isManageManufacturersOpen} onClose={() => setIsManageManufacturersOpen(false)} title="Gestionar Fabricantes">
                <div>
                    <form onSubmit={(e) => {
                        e.preventDefault();
                        const name = newManufacturerName.trim().toUpperCase();
                        if (!name) return;
                        if (manufacturers.includes(name)) {
                            alert("Este fabricante ya existe.");
                            return;
                        }
                        const updated = [...manufacturers, name];
                        setManufacturers(updated);
                        setNewManufacturerName('');
                    }} style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
                        <input
                            className="form-input"
                            placeholder="Nuevo Fabricante (Ej: ASUS, LENOVO)"
                            value={newManufacturerName}
                            onChange={e => setNewManufacturerName(e.target.value)}
                            style={{ flex: 1, textTransform: 'uppercase', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                            required
                        />
                        <Button type="submit">Agregar</Button>
                    </form>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '300px', overflowY: 'auto' }}>
                        {manufacturers.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '1rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                                No hay fabricantes registrados.
                            </div>
                        ) : (
                            manufacturers.map((m, idx) => (
                                <div key={m} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0.75rem', background: 'var(--background-secondary)', borderRadius: '8px', border: '1px solid var(--border)' }}>
                                    <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>{m}</span>
                                    <div style={{ display: 'flex', gap: '0.25rem' }}>
                                        <Button
                                            variant="ghost"
                                            size="xs"
                                            icon={Edit3}
                                            onClick={() => {
                                                const newName = prompt(`Editar fabricante "${m}":`, m);
                                                if (newName && newName.trim().toUpperCase() !== m) {
                                                    const updatedName = newName.trim().toUpperCase();
                                                    if (manufacturers.includes(updatedName)) {
                                                        alert("Ese fabricante ya existe.");
                                                        return;
                                                    }
                                                    const updated = [...manufacturers];
                                                    updated[idx] = updatedName;
                                                    setManufacturers(updated);
                                                }
                                            }}
                                            style={{ padding: '4px' }}
                                        />
                                        <Button
                                            variant="ghost"
                                            size="xs"
                                            icon={Trash2}
                                            onClick={() => {
                                                if (window.confirm(`¿Está seguro de eliminar el fabricante "${m}"?`)) {
                                                    const updated = manufacturers.filter(item => item !== m);
                                                    setManufacturers(updated);
                                                    if (selectedBrand === m) {
                                                        setSelectedBrand('ALL');
                                                    }
                                                }
                                            }}
                                            style={{ padding: '4px', color: '#ef4444' }}
                                        />
                                    </div>
                                </div>
                            ))
                        )}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
                        <Button onClick={() => setIsManageManufacturersOpen(false)}>Cerrar</Button>
                    </div>
                </div>
            </Modal>

            {/* Modal Escáner de Cámara */}
            <Modal 
                isOpen={isCameraScannerOpen} 
                onClose={() => setIsCameraScannerOpen(false)} 
                title="Escanear Código QR de Caja / Activo"
            >
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}>
                    <div 
                        id="caja-qr-reader" 
                        style={{ 
                            width: '100%', 
                            maxWidth: '320px', 
                            minHeight: '260px', 
                            borderRadius: '12px', 
                            overflow: 'hidden',
                            backgroundColor: '#000',
                            border: '2px solid var(--border)'
                        }}
                    />
                    <div style={{ textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        Apunte la cámara al código QR de la caja para abrir sus equipos al instante.
                    </div>
                    
                    <div style={{ width: '100%', borderTop: '1px solid var(--border)', paddingTop: '0.75rem', marginTop: '0.25rem' }}>
                        <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>
                            O ingrese el número de caja manualmente:
                        </label>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <input 
                                type="number"
                                min="1"
                                max={depositoConfig?.cajasCount || 80}
                                placeholder="Ej: 1"
                                id="manual-caja-input"
                                className="form-input"
                                style={{ flex: 1, padding: '0.4rem 0.6rem', borderRadius: '6px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem' }}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        const val = e.target.value;
                                        if (val) {
                                            handleScanLocation(`CAJA-${val}`);
                                            setIsCameraScannerOpen(false);
                                        }
                                    }
                                }}
                            />
                            <Button
                                size="sm"
                                variant="primary"
                                onClick={() => {
                                    const input = document.getElementById('manual-caja-input');
                                    if (input && input.value) {
                                        handleScanLocation(`CAJA-${input.value}`);
                                        setIsCameraScannerOpen(false);
                                    }
                                }}
                            >
                                Ir a Caja
                            </Button>
                        </div>
                    </div>
                </div>
            </Modal>

            {/* Modal Editar Activo (Mismas opciones que en Inventario) */}
            <Modal
                isOpen={isEditAssetModalOpen}
                onClose={() => setIsEditAssetModalOpen(false)}
                title="Editar Activo"
            >
                <form onSubmit={handleSaveEditAsset} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', paddingTop: '0.5rem', maxHeight: '80vh', overflowY: 'auto', paddingRight: '0.25rem' }}>
                    {editingAssetObj && getDriverForAsset(editingAssetObj) && (
                        <div style={{
                            backgroundColor: '#eff6ff',
                            border: '1px solid #bfdbfe',
                            borderRadius: '8px',
                            padding: '0.6rem 0.8rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            color: '#1e40af',
                            fontSize: '0.82rem'
                        }}>
                            <Truck size={16} color="#2563eb" style={{ flexShrink: 0 }} />
                            <span>Conductor que lo recogió: <strong style={{ color: '#1e3a8a' }}>{getDriverForAsset(editingAssetObj)}</strong></span>
                        </div>
                    )}
                    <div className="form-group">
                        <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>Nombre del Modelo / Descripción</label>
                        <input 
                            type="text" 
                            required
                            value={editAssetForm.name} 
                            onChange={e => setEditAssetForm({ ...editAssetForm, name: e.target.value })}
                            placeholder="Ej: Dell Precision 3490 INTEL ULTRA 5 32GB 256GB"
                            className="form-input"
                            style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                        />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                        <div className="form-group">
                            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>Tipo de Activo</label>
                            <select 
                                value={editAssetForm.type} 
                                onChange={e => setEditAssetForm({ ...editAssetForm, type: e.target.value })}
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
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
                            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>Número de Serie (S/N)</label>
                            <input 
                                type="text" 
                                required
                                value={editAssetForm.serial} 
                                onChange={e => setEditAssetForm({ ...editAssetForm, serial: e.target.value })}
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                            />
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                        <div className="form-group">
                            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>Estado</label>
                            <select 
                                value={editAssetForm.status} 
                                onChange={e => setEditAssetForm({ ...editAssetForm, status: e.target.value })}
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                            >
                                <option value="Nuevo">Nuevo</option>
                                <option value="Asignado">Asignado</option>
                                <option value="Recuperado">Recuperado</option>
                                <option value="Bloqueado">Bloqueado</option>
                                <option value="Disponible">Disponible</option>
                                <option value="Por Recuperar">Por Recuperar</option>
                                <option value="Verificacion HW">Verificacion HW</option>
                                <option value="En Reparación">En Reparación</option>
                                <option value="Mantenimiento">Mantenimiento</option>
                                <option value="Dañado">Dañado</option>
                                <option value="EOL">EOL</option>
                                <option value="No Devuelto">No Devuelto ⚠️</option>
                                <option value="Baja de Equipo">Baja de Equipo</option>
                            </select>
                            {(editAssetForm.status === 'Recuperado' || editAssetForm.status === 'Bloqueado') && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginTop: '0.45rem' }}>
                                    <label
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '0.5rem',
                                            padding: '0.45rem 0.65rem',
                                            borderRadius: '8px',
                                            backgroundColor: editAssetForm.hasCharger ? 'rgba(37, 99, 235, 0.08)' : 'var(--background)',
                                            border: `1px solid ${editAssetForm.hasCharger ? '#3b82f6' : 'var(--border)'}`,
                                            cursor: 'pointer',
                                            fontSize: '0.83rem',
                                            fontWeight: 600,
                                            color: editAssetForm.hasCharger ? '#1d4ed8' : 'var(--text-main)'
                                        }}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={Boolean(editAssetForm.hasCharger)}
                                            onChange={e => setEditAssetForm(prev => ({ ...prev, hasCharger: e.target.checked }))}
                                            style={{ width: '15px', height: '15px', cursor: 'pointer', accentColor: '#2563eb' }}
                                        />
                                        <span>🔌 Incluye cargador</span>
                                    </label>
                                    {editAssetForm.status === 'Recuperado' && (
                                        <label
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '0.5rem',
                                                padding: '0.45rem 0.65rem',
                                                borderRadius: '8px',
                                                backgroundColor: editAssetForm.isFactoryReset ? 'rgba(22, 163, 74, 0.08)' : 'var(--background)',
                                                border: `1px solid ${editAssetForm.isFactoryReset ? '#22c55e' : 'var(--border)'}`,
                                                cursor: 'pointer',
                                                fontSize: '0.83rem',
                                                fontWeight: 600,
                                                color: editAssetForm.isFactoryReset ? '#15803d' : 'var(--text-main)'
                                            }}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={Boolean(editAssetForm.isFactoryReset)}
                                                onChange={e => setEditAssetForm(prev => ({ ...prev, isFactoryReset: e.target.checked }))}
                                                style={{ width: '15px', height: '15px', cursor: 'pointer', accentColor: '#16a34a' }}
                                            />
                                            <span>🧹 Equipo Borrado de Fábrica</span>
                                        </label>
                                    )}
                                </div>
                            )}
                        </div>

                        <div className="form-group">
                            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>Asignado a</label>
                            <select 
                                value={['Almacén', 'Baja de Equipo', 'En Reparación'].includes(editAssetForm.assignee) ? editAssetForm.assignee : (editAssetForm.assignee === '' ? 'Almacén' : 'Asignado')}
                                onChange={e => {
                                    const val = e.target.value;
                                    if (val === 'Asignado') {
                                        setEditAssetForm({ ...editAssetForm, assignee: '' });
                                    } else {
                                        setEditAssetForm({ ...editAssetForm, assignee: val });
                                    }
                                }}
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                            >
                                <option value="Almacén">Almacén</option>
                                <option value="Asignado">Asignado</option>
                                <option value="Baja de Equipo">Baja de Equipo</option>
                                <option value="En Reparación">En Reparación</option>
                            </select>
                            {!['Almacén', 'Baja de Equipo', 'En Reparación'].includes(editAssetForm.assignee) && (
                                <input 
                                    type="text" 
                                    placeholder="Nombre del asignado..." 
                                    value={editAssetForm.assignee} 
                                    onChange={e => setEditAssetForm({ ...editAssetForm, assignee: e.target.value })}
                                    className="form-input"
                                    style={{ width: '100%', padding: '0.5rem 0.75rem', marginTop: '0.4rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                                />
                            )}
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                        <div className="form-group">
                            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>Cliente</label>
                            <select 
                                value={editAssetForm.country} 
                                onChange={e => setEditAssetForm({ ...editAssetForm, country: e.target.value })}
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                            >
                                {(entities && entities.length > 0 ? entities : [{ id: '1', name: 'SFDC-Argentina' }, { id: '2', name: 'Argentina' }]).map(ent => (
                                    <option key={ent.id || ent.name} value={ent.name}>{ent.name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="form-group">
                            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>Fecha de Ingreso</label>
                            <input 
                                type="date" 
                                value={editAssetForm.date} 
                                onChange={e => setEditAssetForm({ ...editAssetForm, date: e.target.value })}
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                            />
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                        <div className="form-group">
                            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>Proveedor</label>
                            <select 
                                value={editAssetForm.vendor} 
                                onChange={e => setEditAssetForm({ ...editAssetForm, vendor: e.target.value })}
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                            >
                                <option value="MacStation">MacStation</option>
                                <option value="Tacco">Tacco</option>
                                <option value="Other">Other</option>
                            </select>
                        </div>

                        <div className="form-group">
                            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>Orden de Compra (PO)</label>
                            <input 
                                type="text" 
                                value={editAssetForm.purchaseOrder} 
                                onChange={e => setEditAssetForm({ ...editAssetForm, purchaseOrder: e.target.value })}
                                placeholder="PO-XXXX"
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                            />
                        </div>

                        <div className="form-group">
                            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>OEM</label>
                            <input 
                                type="text" 
                                value={editAssetForm.oem} 
                                onChange={e => setEditAssetForm({ ...editAssetForm, oem: e.target.value })}
                                placeholder="Ej: DELL / APPLE"
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                            />
                        </div>

                        <div className="form-group">
                            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>CASO</label>
                            <input 
                                type="text" 
                                value={editAssetForm.sfdcCase} 
                                onChange={e => setEditAssetForm({ ...editAssetForm, sfdcCase: e.target.value })}
                                placeholder="Case #..."
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                            />
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                        <div className="form-group">
                            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>IMEI (Solo Smartphones)</label>
                            <input 
                                type="text" 
                                value={editAssetForm.imei} 
                                onChange={e => setEditAssetForm({ ...editAssetForm, imei: e.target.value })}
                                placeholder="358900..."
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                            />
                        </div>

                        <div className="form-group">
                            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>IMEI 2 (Opcional)</label>
                            <input 
                                type="text" 
                                value={editAssetForm.imei2} 
                                onChange={e => setEditAssetForm({ ...editAssetForm, imei2: e.target.value })}
                                placeholder="358900..."
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                            />
                        </div>

                        <div className="form-group">
                            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>Modelo Técnico</label>
                            <input 
                                type="text" 
                                value={editAssetForm.modelNumber} 
                                onChange={e => setEditAssetForm({ ...editAssetForm, modelNumber: e.target.value })}
                                placeholder="Ej: Latitude 3490"
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                            />
                        </div>

                        <div className="form-group">
                            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>Part Number (N/P)</label>
                            <input 
                                type="text" 
                                value={editAssetForm.partNumber} 
                                onChange={e => setEditAssetForm({ ...editAssetForm, partNumber: e.target.value })}
                                placeholder="Part Number..."
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                            />
                        </div>
                    </div>

                    <div className="form-group">
                        <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>Especificaciones (Hardware Specs)</label>
                        <input 
                            type="text" 
                            value={editAssetForm.hardwareSpec} 
                            onChange={e => setEditAssetForm({ ...editAssetForm, hardwareSpec: e.target.value })}
                            placeholder="Ej: M1 Pro / 16GB / 512GB"
                            className="form-input"
                            style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>Notas Adicionales (Historial por Fecha)</label>
                        {(() => {
                            const noteEntries = parseAssetNoteEntries(editAssetForm.notes);
                            const handleAddNoteEntry = () => {
                                const trimmed = editAssetNewNote.trim();
                                if (!trimmed) return;
                                const updated = [...noteEntries, { date: formatTodayShort(), text: trimmed }];
                                setEditAssetForm(prev => ({ ...prev, notes: serializeAssetNoteEntries(updated) }));
                                setEditAssetNewNote('');
                            };
                            const handleRemoveNoteEntry = (idxToRemove) => {
                                const updated = noteEntries.filter((_, i) => i !== idxToRemove);
                                setEditAssetForm(prev => ({ ...prev, notes: serializeAssetNoteEntries(updated) }));
                            };

                            return (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    {noteEntries.length > 0 ? (
                                        <div style={{
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: '0.35rem',
                                            maxHeight: '160px',
                                            overflowY: 'auto',
                                            padding: '0.5rem',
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
                                                        gap: '0.5rem',
                                                        padding: '0.35rem 0.5rem',
                                                        borderRadius: '6px',
                                                        backgroundColor: 'var(--surface)',
                                                        border: '1px solid var(--border)',
                                                        fontSize: '0.82rem'
                                                    }}
                                                >
                                                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.45rem', flex: 1, minWidth: 0 }}>
                                                        <span style={{
                                                            fontWeight: 700,
                                                            fontSize: '0.73rem',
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
                                                            fontSize: '0.78rem',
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
                                            padding: '0.55rem',
                                            borderRadius: '8px',
                                            backgroundColor: 'var(--background)',
                                            border: '1px dashed var(--border)',
                                            color: 'var(--text-secondary)',
                                            fontSize: '0.78rem',
                                            textAlign: 'center'
                                        }}>
                                            No hay comentarios registrados aún.
                                        </div>
                                    )}

                                    <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                                        <input
                                            type="text"
                                            className="form-input"
                                            placeholder={`Escribir comentario (fecha ${formatTodayShort()})...`}
                                            value={editAssetNewNote}
                                            onChange={e => setEditAssetNewNote(e.target.value)}
                                            onKeyDown={e => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    handleAddNoteEntry();
                                                }
                                            }}
                                            style={{ flex: 1, padding: '0.45rem 0.65rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.85rem' }}
                                        />
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={handleAddNoteEntry}
                                            disabled={!editAssetNewNote.trim()}
                                            style={{ whiteSpace: 'nowrap', fontSize: '0.78rem' }}
                                        >
                                            + Agregar Nota
                                        </Button>
                                    </div>
                                </div>
                            );
                        })()}
                    </div>

                    {/* Fotografías del Estado del Dispositivo (Múltiples Fotos) */}
                    <div className="form-group">
                        <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>Fotografías del Estado del Dispositivo (Opcional - Permite varias fotos)</label>
                        <input
                            type="file"
                            accept="image/*"
                            multiple
                            ref={editAssetPhotoInputRef}
                            onChange={handleEditAssetPhotoUpload}
                            style={{ display: 'none' }}
                        />
                        {(() => {
                            const currentPhotos = parseAssetPhotoUrls(editAssetForm.photoUrl, editAssetForm.photoUrls);
                            return (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    {currentPhotos.length > 0 && (
                                        <div style={{
                                            display: 'grid',
                                            gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))',
                                            gap: '0.5rem'
                                        }}>
                                            {currentPhotos.map((url, idx) => (
                                                <div
                                                    key={`${url}-${idx}`}
                                                    style={{
                                                        position: 'relative',
                                                        width: '100%',
                                                        height: '105px',
                                                        borderRadius: '8px',
                                                        border: '1px solid var(--border)',
                                                        overflow: 'hidden',
                                                        backgroundColor: 'var(--background)'
                                                    }}
                                                >
                                                    <a href={url} target="_blank" rel="noreferrer" title="Clic para abrir foto en tamaño completo">
                                                        <img
                                                            src={url}
                                                            alt={`Foto ${idx + 1} del equipo`}
                                                            style={{ width: '100%', height: '100%', objectFit: 'cover', cursor: 'pointer' }}
                                                        />
                                                    </a>
                                                    <span style={{
                                                        position: 'absolute',
                                                        bottom: '5px',
                                                        left: '5px',
                                                        backgroundColor: 'rgba(0,0,0,0.65)',
                                                        color: 'white',
                                                        fontSize: '0.62rem',
                                                        fontWeight: 700,
                                                        padding: '1px 5px',
                                                        borderRadius: '4px'
                                                    }}>
                                                        Foto {idx + 1}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const nextPhotos = currentPhotos.filter((_, i) => i !== idx);
                                                            setEditAssetForm(prev => ({
                                                                ...prev,
                                                                photoUrls: nextPhotos,
                                                                photoUrl: nextPhotos[0] || null
                                                            }));
                                                        }}
                                                        style={{
                                                            position: 'absolute',
                                                            top: '5px',
                                                            right: '5px',
                                                            backgroundColor: '#ef4444',
                                                            color: 'white',
                                                            border: 'none',
                                                            borderRadius: '50%',
                                                            width: '22px',
                                                            height: '22px',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            cursor: 'pointer',
                                                            fontSize: '12px',
                                                            fontWeight: 'bold',
                                                            boxShadow: '0 2px 5px rgba(0,0,0,0.3)'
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
                                        onClick={() => editAssetPhotoInputRef.current?.click()}
                                        disabled={isUploadingEditPhoto}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: '0.5rem',
                                            padding: '0.65rem',
                                            border: '1px dashed var(--border)',
                                            backgroundColor: 'var(--background)',
                                            color: 'var(--text-main)',
                                            borderRadius: '8px',
                                            cursor: 'pointer',
                                            fontWeight: 600,
                                            fontSize: '0.84rem',
                                            width: '100%'
                                        }}
                                    >
                                        <Camera size={16} />
                                        <span>
                                            {isUploadingEditPhoto
                                                ? 'Subiendo fotografía(s)...'
                                                : (currentPhotos.length > 0 ? '+ Agregar Otra Foto del Estado / Daños' : 'Tomar / Subir Fotos del Estado')}
                                        </span>
                                    </button>
                                </div>
                            );
                        })()}
                    </div>

                    {/* SECCIÓN DE PRESUPUESTO Y REPARACIÓN */}
                    <div style={{
                        marginTop: '0.75rem',
                        padding: '0.85rem',
                        background: 'rgba(124, 58, 237, 0.05)',
                        border: '1.5px solid #c4b5fd',
                        borderRadius: '10px'
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem', flexWrap: 'wrap', gap: '6px' }}>
                            <h4 style={{ margin: 0, fontSize: '0.85rem', fontWeight: 800, color: '#6d28d9', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                🔧 Presupuesto y Reparación {editAssetForm.status === 'En Reparación' || (editingAssetObj?.locationId || '').toUpperCase().startsWith('DEP-Z') ? '(Repisa Z)' : ''}
                            </h4>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span style={{
                                    fontSize: '0.72rem',
                                    fontWeight: 800,
                                    padding: '2px 8px',
                                    borderRadius: '12px',
                                    background: repairForm.approvalStatus === 'approved' ? '#dcfce7' : (repairForm.approvalStatus === 'rejected' ? '#fee2e2' : '#fef3c7'),
                                    color: repairForm.approvalStatus === 'approved' ? '#166534' : (repairForm.approvalStatus === 'rejected' ? '#991b1b' : '#92400e'),
                                    border: `1px solid ${repairForm.approvalStatus === 'approved' ? '#86efac' : (repairForm.approvalStatus === 'rejected' ? '#fca5a5' : '#fde68a')}`,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                }}>
                                    {repairForm.approvalStatus === 'approved' && '✓ APROBADA'}
                                    {repairForm.approvalStatus === 'rejected' && '❌ NO APROBADA'}
                                    {repairForm.approvalStatus === 'pending' && '⏳ PENDIENTE'}
                                </span>
                            </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                            <div className="form-group" style={{ margin: 0 }}>
                                <label className="form-label" style={{ fontWeight: 600, fontSize: '0.75rem', marginBottom: '3px' }}>1. Empresa Presupuestada</label>
                                <input 
                                    type="text" 
                                    value={repairForm.company} 
                                    onChange={e => setRepairForm({ ...repairForm, company: e.target.value })}
                                    placeholder="Ej: MacStation, Tacco, Taller..."
                                    className="form-input"
                                    style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: '6px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.85rem' }}
                                />
                            </div>

                            {/* 1) Recuadro de nota que indica la falla o el problema */}
                            <div className="form-group" style={{ margin: 0 }}>
                                <label className="form-label" style={{ fontWeight: 600, fontSize: '0.75rem', marginBottom: '3px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                    <span>⚠️</span> Falla o problema que presenta el equipo
                                </label>
                                <textarea
                                    rows={2}
                                    value={repairForm.issueDescription || ''}
                                    onChange={e => setRepairForm({ ...repairForm, issueDescription: e.target.value })}
                                    placeholder="Describa la falla o problema del equipo (ej: no enciende, pantalla rota, bisagra rota, teclado dañado)..."
                                    className="form-input"
                                    style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: '6px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.82rem', resize: 'vertical' }}
                                />
                            </div>

                            {/* 2) Cuadro que indica la revisión por parte del proveedor */}
                            <div className="form-group" style={{ margin: 0 }}>
                                <label className="form-label" style={{ fontWeight: 600, fontSize: '0.75rem', marginBottom: '3px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                    <span>🔍</span> Revisión / Diagnóstico por parte del proveedor
                                </label>
                                <textarea
                                    rows={2}
                                    value={repairForm.vendorReview || ''}
                                    onChange={e => setRepairForm({ ...repairForm, vendorReview: e.target.value })}
                                    placeholder="Informe o revisión del proveedor (diagnóstico técnico, repuestos requeridos, plazo estimado)..."
                                    className="form-input"
                                    style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: '6px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.82rem', resize: 'vertical' }}
                                />
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.6rem' }}>
                                <div className="form-group" style={{ margin: 0 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                                        <label className="form-label" style={{ fontWeight: 600, fontSize: '0.75rem', margin: 0 }}>2. Valor Reparación</label>
                                        <div style={{ display: 'inline-flex', background: 'var(--background-secondary, #f1f5f9)', borderRadius: '4px', padding: '1px', border: '1px solid var(--border)' }}>
                                            <button
                                                type="button"
                                                onClick={() => setRepairForm(prev => ({ ...prev, repairCurrency: 'USD' }))}
                                                style={{
                                                    padding: '1px 5px',
                                                    fontSize: '0.65rem',
                                                    fontWeight: 800,
                                                    borderRadius: '3px',
                                                    border: 'none',
                                                    cursor: 'pointer',
                                                    background: repairForm.repairCurrency === 'USD' ? '#7c3aed' : 'transparent',
                                                    color: repairForm.repairCurrency === 'USD' ? '#ffffff' : 'var(--text-secondary)'
                                                }}
                                            >
                                                USD
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setRepairForm(prev => ({ ...prev, repairCurrency: 'ARS' }))}
                                                style={{
                                                    padding: '1px 5px',
                                                    fontSize: '0.65rem',
                                                    fontWeight: 800,
                                                    borderRadius: '3px',
                                                    border: 'none',
                                                    cursor: 'pointer',
                                                    background: repairForm.repairCurrency === 'ARS' ? '#10b981' : 'transparent',
                                                    color: repairForm.repairCurrency === 'ARS' ? '#ffffff' : 'var(--text-secondary)'
                                                }}
                                            >
                                                ARS
                                            </button>
                                        </div>
                                    </div>
                                    <div style={{ position: 'relative' }}>
                                        <span style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', fontWeight: 700, fontSize: '0.72rem', color: 'var(--text-secondary)', pointerEvents: 'none' }}>
                                            {repairForm.repairCurrency === 'ARS' ? 'ARS $' : 'USD $'}
                                        </span>
                                        <input 
                                            type="number" 
                                            min="0"
                                            step="any"
                                            value={repairForm.repairCost} 
                                            onChange={e => setRepairForm({ ...repairForm, repairCost: e.target.value })}
                                            placeholder="0.00"
                                            className="form-input"
                                            style={{ width: '100%', padding: '0.45rem 0.6rem 0.45rem 3.8rem', borderRadius: '6px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.85rem' }}
                                        />
                                    </div>
                                </div>

                                <div className="form-group" style={{ margin: 0 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                                        <label className="form-label" style={{ fontWeight: 600, fontSize: '0.75rem', margin: 0 }}>3. Gasto Adicional</label>
                                        <div style={{ display: 'inline-flex', background: 'var(--background-secondary, #f1f5f9)', borderRadius: '4px', padding: '1px', border: '1px solid var(--border)' }}>
                                            <button
                                                type="button"
                                                onClick={() => setRepairForm(prev => ({ ...prev, additionalCurrency: 'USD' }))}
                                                style={{
                                                    padding: '1px 5px',
                                                    fontSize: '0.65rem',
                                                    fontWeight: 800,
                                                    borderRadius: '3px',
                                                    border: 'none',
                                                    cursor: 'pointer',
                                                    background: repairForm.additionalCurrency === 'USD' ? '#7c3aed' : 'transparent',
                                                    color: repairForm.additionalCurrency === 'USD' ? '#ffffff' : 'var(--text-secondary)'
                                                }}
                                            >
                                                USD
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setRepairForm(prev => ({ ...prev, additionalCurrency: 'ARS' }))}
                                                style={{
                                                    padding: '1px 5px',
                                                    fontSize: '0.65rem',
                                                    fontWeight: 800,
                                                    borderRadius: '3px',
                                                    border: 'none',
                                                    cursor: 'pointer',
                                                    background: repairForm.additionalCurrency === 'ARS' ? '#10b981' : 'transparent',
                                                    color: repairForm.additionalCurrency === 'ARS' ? '#ffffff' : 'var(--text-secondary)'
                                                }}
                                            >
                                                ARS
                                            </button>
                                        </div>
                                    </div>
                                    <div style={{ position: 'relative' }}>
                                        <span style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', fontWeight: 700, fontSize: '0.72rem', color: 'var(--text-secondary)', pointerEvents: 'none' }}>
                                            {repairForm.additionalCurrency === 'ARS' ? 'ARS $' : 'USD $'}
                                        </span>
                                        <input 
                                            type="number" 
                                            min="0"
                                            step="any"
                                            value={repairForm.additionalCost} 
                                            onChange={e => setRepairForm({ ...repairForm, additionalCost: e.target.value })}
                                            placeholder="0.00"
                                            className="form-input"
                                            style={{ width: '100%', padding: '0.45rem 0.6rem 0.45rem 3.8rem', borderRadius: '6px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.85rem' }}
                                        />
                                    </div>
                                </div>

                                {(() => {
                                    const calc = calculateRepairTotals(repairForm);
                                    return (
                                        <div className="form-group" style={{ margin: 0 }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                                                <label className="form-label" style={{ fontWeight: 700, fontSize: '0.75rem', color: '#6d28d9', margin: 0 }}>4. Total</label>
                                                <span style={{ fontSize: '0.65rem', color: '#6d28d9', opacity: 0.8 }}>T/C: ${currentExchangeRate.toLocaleString('es-AR')}</span>
                                            </div>
                                            <div style={{
                                                width: '100%',
                                                padding: '0.4rem 0.6rem',
                                                borderRadius: '6px',
                                                border: '1.5px solid #a78bfa',
                                                backgroundColor: 'rgba(124, 58, 237, 0.05)',
                                                color: '#6d28d9',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                justifyContent: 'center',
                                                boxSizing: 'border-box'
                                            }}>
                                                <div style={{ fontSize: '0.95rem', fontWeight: 900, lineHeight: 1.2 }}>
                                                    USD ${calc.totalUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </div>
                                                <div style={{ fontSize: '0.65rem', fontWeight: 600, color: '#7c3aed', opacity: 0.9 }}>
                                                    ≈ ARS ${Math.round(calc.totalARS).toLocaleString('es-AR')}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })()}
                            </div>

                            {/* 5. Estado de Aprobación con Cruz Roja para NO Aprobado */}
                            <div style={{
                                marginTop: '0.25rem',
                                padding: '0.65rem 0.75rem',
                                background: repairForm.approvalStatus === 'approved' ? '#f0fdf4' : (repairForm.approvalStatus === 'rejected' ? '#fef2f2' : '#fffbeb'),
                                border: `1.5px solid ${repairForm.approvalStatus === 'approved' ? '#86efac' : (repairForm.approvalStatus === 'rejected' ? '#fca5a5' : '#fde68a')}`,
                                borderRadius: '8px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '0.5rem'
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        {repairForm.approvalStatus === 'approved' && (
                                            <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: '#16a34a', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px', fontWeight: 900, flexShrink: 0 }}>
                                                ✓
                                            </div>
                                        )}
                                        {repairForm.approvalStatus === 'rejected' && (
                                            <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: '#dc2626', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px', fontWeight: 900, boxShadow: '0 2px 4px rgba(220,38,38,0.3)', flexShrink: 0 }} title="Cruz Roja - NO APROBADO">
                                                ✕
                                            </div>
                                        )}
                                        {repairForm.approvalStatus === 'pending' && (
                                            <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: '#f59e0b', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px', flexShrink: 0 }}>
                                                ⏳
                                            </div>
                                        )}
                                        <div>
                                            <div style={{
                                                fontWeight: 800,
                                                fontSize: '0.8rem',
                                                color: repairForm.approvalStatus === 'approved' ? '#166534' : (repairForm.approvalStatus === 'rejected' ? '#991b1b' : '#92400e')
                                            }}>
                                                5. Estado: {
                                                    repairForm.approvalStatus === 'approved' ? 'APROBADA ✓' :
                                                    repairForm.approvalStatus === 'rejected' ? 'NO APROBADA ✕' : 'PENDIENTE DE AUTORIZACIÓN'
                                                }
                                            </div>
                                            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '1px' }}>
                                                {repairForm.approvalStatus === 'approved' && (
                                                    <span>
                                                        Aprobado por: <strong style={{ color: '#166534' }}>{repairForm.approvedBy || currentUser?.name || 'Administrador'}</strong> {repairForm.approvedDate ? `el ${formatApprovalDateTime(repairForm.approvedDate)}` : ''}
                                                    </span>
                                                )}
                                                {repairForm.approvalStatus === 'rejected' && (
                                                    <span style={{ color: '#991b1b', fontWeight: 600 }}>
                                                        ❌ NO aprobado por: <strong style={{ color: '#7f1d1d' }}>{repairForm.rejectedBy || currentUser?.name || 'Administrador'}</strong> {repairForm.rejectedDate ? `el ${formatApprovalDateTime(repairForm.rejectedDate)}` : ''}
                                                    </span>
                                                )}
                                                {repairForm.approvalStatus === 'pending' && (
                                                    <span>Presupuesto sin decisión registrada</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div style={{ display: 'flex', gap: '5px', alignItems: 'center', flexWrap: 'wrap' }}>
                                        <button
                                            type="button"
                                            onClick={() => setRepairForm(prev => ({
                                                ...prev,
                                                approvalStatus: 'approved',
                                                isApproved: true,
                                                approvedBy: currentUser?.name || 'Administrador',
                                                approvedDate: new Date().toISOString(),
                                                rejectedBy: null,
                                                rejectedDate: null
                                            }))}
                                            style={{
                                                padding: '4px 10px',
                                                borderRadius: '6px',
                                                fontSize: '0.74rem',
                                                fontWeight: 800,
                                                cursor: 'pointer',
                                                background: repairForm.approvalStatus === 'approved' ? '#16a34a' : '#ffffff',
                                                color: repairForm.approvalStatus === 'approved' ? '#ffffff' : '#16a34a',
                                                border: `1.5px solid ${repairForm.approvalStatus === 'approved' ? '#16a34a' : '#86efac'}`,
                                                boxShadow: repairForm.approvalStatus === 'approved' ? '0 1px 3px rgba(22,163,74,0.25)' : 'none',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '4px'
                                            }}
                                        >
                                            <span>✓</span> APROBADO
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => setRepairForm(prev => ({
                                                ...prev,
                                                approvalStatus: 'rejected',
                                                isApproved: false,
                                                rejectedBy: currentUser?.name || 'Administrador',
                                                rejectedDate: new Date().toISOString(),
                                                approvedBy: null,
                                                approvedDate: null
                                            }))}
                                            style={{
                                                padding: '4px 10px',
                                                borderRadius: '6px',
                                                fontSize: '0.74rem',
                                                fontWeight: 800,
                                                cursor: 'pointer',
                                                background: repairForm.approvalStatus === 'rejected' ? '#dc2626' : '#ffffff',
                                                color: repairForm.approvalStatus === 'rejected' ? '#ffffff' : '#dc2626',
                                                border: `1.5px solid ${repairForm.approvalStatus === 'rejected' ? '#dc2626' : '#fca5a5'}`,
                                                boxShadow: repairForm.approvalStatus === 'rejected' ? '0 1px 3px rgba(220,38,38,0.25)' : 'none',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '4px'
                                            }}
                                            title="Marcar como NO Aprobado"
                                        >
                                            <span style={{ fontSize: '13px', fontWeight: 900 }}>✕</span> NO APROBADO
                                        </button>

                                        {repairForm.approvalStatus !== 'pending' && (
                                            <button
                                                type="button"
                                                onClick={() => setRepairForm(prev => ({
                                                    ...prev,
                                                    approvalStatus: 'pending',
                                                    isApproved: false,
                                                    approvedBy: null,
                                                    approvedDate: null,
                                                    rejectedBy: null,
                                                    rejectedDate: null
                                                }))}
                                                style={{
                                                    padding: '4px 8px',
                                                    borderRadius: '6px',
                                                    fontSize: '0.72rem',
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                    background: '#ffffff',
                                                    color: '#92400e',
                                                    border: '1px solid #fde68a'
                                                }}
                                                title="Volver a estado pendiente"
                                            >
                                                ⏳ Pendiente
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Factura de Compra */}
                    {(() => {
                        const targetAsset = editingAssetObj || (editAssetForm?.id ? assets.find(a => a.id === editAssetForm.id) : null);
                        if (!targetAsset) return null;
                        const inv = assetInvoices[targetAsset.id] || (targetAsset.serial ? assetInvoices[targetAsset.serial] : null) || {};
                        const invUrl = targetAsset.invoiceUrl || inv.invoiceUrl || inv.url;
                        const invFileName = targetAsset.invoiceFilename || inv.fileName || inv.invoiceFilename || 'factura_compra.pdf';

                        return (
                            <div style={{ background: 'rgba(2, 132, 199, 0.05)', padding: '0.75rem', borderRadius: '8px', border: '1px solid #bae6fd', display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.5rem' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <label style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0369a1', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <FileText size={16} /> Factura de Compra
                                    </label>
                                    {invUrl && (
                                        <a
                                            href={invUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                            style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0284c7', textDecoration: 'underline' }}
                                        >
                                            Abrir factura ({invFileName})
                                        </a>
                                    )}
                                </div>
                                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        icon={FileText}
                                        onClick={() => handleTriggerInvoiceUpload(targetAsset)}
                                        style={{ fontSize: '0.75rem' }}
                                    >
                                        {invUrl ? 'Reemplazar Factura (PDF/Imagen)' : 'Adjuntar Factura (PDF/Imagen)'}
                                    </Button>
                                    {isUploadingInvoice && <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Subiendo...</span>}
                                </div>
                            </div>
                        );
                    })()}

                    <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', marginTop: '1rem', borderTop: '1px solid var(--border)', paddingTop: '0.75rem' }}>
                        <Button type="button" variant="secondary" onClick={() => setIsEditAssetModalOpen(false)}>
                            Cancelar
                        </Button>
                        <Button type="submit" variant="primary" disabled={isSavingAsset}>
                            {isSavingAsset ? 'Guardando...' : 'Guardar Activo'}
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Modal Rápido de Presupuesto y Reparación (Repisa Z) */}
            <Modal
                isOpen={isRepairModalOpen}
                onClose={() => setIsRepairModalOpen(false)}
                title={`Presupuesto de Reparación - ${repairModalAsset?.name || repairModalAsset?.serial || 'Equipo'}`}
            >
                <form onSubmit={handleSaveRepairModal}>
                    <div style={{ marginBottom: '1rem', background: 'var(--background-secondary)', padding: '0.75rem', borderRadius: '8px', fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        <div><strong>Equipo:</strong> {repairModalAsset?.name}</div>
                        <div><strong>Serial:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{repairModalAsset?.serial || 'N/A'}</span></div>
                        <div><strong>Ubicación:</strong> {repairModalAsset?.locationId || 'Repisa Z'}</div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        <div className="form-group">
                            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>1. Empresa enviada a presupuestar</label>
                            <input
                                type="text"
                                required
                                value={repairForm.company}
                                onChange={e => setRepairForm({ ...repairForm, company: e.target.value })}
                                placeholder="Ej: MacStation, Tacco, Taller Central..."
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem' }}
                            />
                        </div>

                        {/* Falla o problema del equipo */}
                        <div className="form-group">
                            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span>⚠️</span> Falla o problema que presenta el equipo
                            </label>
                            <textarea
                                rows={2}
                                value={repairForm.issueDescription || ''}
                                onChange={e => setRepairForm({ ...repairForm, issueDescription: e.target.value })}
                                placeholder="Describa la falla o motivo por el que se envía a reparar (ej: no enciende, pantalla rota, teclado dañado)..."
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.85rem', resize: 'vertical' }}
                            />
                        </div>

                        {/* Revisión por parte del proveedor */}
                        <div className="form-group">
                            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span>🔍</span> Revisión / Diagnóstico por parte del proveedor
                            </label>
                            <textarea
                                rows={2}
                                value={repairForm.vendorReview || ''}
                                onChange={e => setRepairForm({ ...repairForm, vendorReview: e.target.value })}
                                placeholder="Informe técnico, diagnóstico o detalle de partes que el proveedor indicó que deben repararse o reemplazarse..."
                                className="form-input"
                                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.85rem', resize: 'vertical' }}
                            />
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                            <div className="form-group">
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                                    <label className="form-label" style={{ fontWeight: 600, fontSize: '0.82rem', margin: 0 }}>
                                        2. Valor de la reparación
                                    </label>
                                    <div style={{ display: 'inline-flex', background: 'var(--background-secondary, #f1f5f9)', borderRadius: '6px', padding: '2px', border: '1px solid var(--border)' }}>
                                        <button
                                            type="button"
                                            onClick={() => setRepairForm(prev => ({ ...prev, repairCurrency: 'USD' }))}
                                            style={{
                                                padding: '2px 8px',
                                                fontSize: '0.72rem',
                                                fontWeight: 800,
                                                borderRadius: '4px',
                                                border: 'none',
                                                cursor: 'pointer',
                                                background: repairForm.repairCurrency === 'USD' ? '#7c3aed' : 'transparent',
                                                color: repairForm.repairCurrency === 'USD' ? '#ffffff' : 'var(--text-secondary)'
                                            }}
                                        >
                                            USD
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setRepairForm(prev => ({ ...prev, repairCurrency: 'ARS' }))}
                                            style={{
                                                padding: '2px 8px',
                                                fontSize: '0.72rem',
                                                fontWeight: 800,
                                                borderRadius: '4px',
                                                border: 'none',
                                                cursor: 'pointer',
                                                background: repairForm.repairCurrency === 'ARS' ? '#10b981' : 'transparent',
                                                color: repairForm.repairCurrency === 'ARS' ? '#ffffff' : 'var(--text-secondary)'
                                            }}
                                        >
                                            ARS
                                        </button>
                                    </div>
                                </div>
                                <div style={{ position: 'relative' }}>
                                    <span style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', fontWeight: 700, fontSize: '0.8rem', color: 'var(--text-secondary)', pointerEvents: 'none' }}>
                                        {repairForm.repairCurrency === 'ARS' ? 'ARS $' : 'USD $'}
                                    </span>
                                    <input
                                        type="number"
                                        min="0"
                                        step="any"
                                        value={repairForm.repairCost}
                                        onChange={e => setRepairForm({ ...repairForm, repairCost: e.target.value })}
                                        placeholder="0.00"
                                        className="form-input"
                                        style={{ width: '100%', padding: '0.5rem 0.75rem 0.5rem 4.2rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem' }}
                                    />
                                </div>
                            </div>

                            <div className="form-group">
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                                    <label className="form-label" style={{ fontWeight: 600, fontSize: '0.82rem', margin: 0 }}>
                                        3. Gasto adicional
                                    </label>
                                    <div style={{ display: 'inline-flex', background: 'var(--background-secondary, #f1f5f9)', borderRadius: '6px', padding: '2px', border: '1px solid var(--border)' }}>
                                        <button
                                            type="button"
                                            onClick={() => setRepairForm(prev => ({ ...prev, additionalCurrency: 'USD' }))}
                                            style={{
                                                padding: '2px 8px',
                                                fontSize: '0.72rem',
                                                fontWeight: 800,
                                                borderRadius: '4px',
                                                border: 'none',
                                                cursor: 'pointer',
                                                background: repairForm.additionalCurrency === 'USD' ? '#7c3aed' : 'transparent',
                                                color: repairForm.additionalCurrency === 'USD' ? '#ffffff' : 'var(--text-secondary)'
                                            }}
                                        >
                                            USD
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setRepairForm(prev => ({ ...prev, additionalCurrency: 'ARS' }))}
                                            style={{
                                                padding: '2px 8px',
                                                fontSize: '0.72rem',
                                                fontWeight: 800,
                                                borderRadius: '4px',
                                                border: 'none',
                                                cursor: 'pointer',
                                                background: repairForm.additionalCurrency === 'ARS' ? '#10b981' : 'transparent',
                                                color: repairForm.additionalCurrency === 'ARS' ? '#ffffff' : 'var(--text-secondary)'
                                            }}
                                        >
                                            ARS
                                        </button>
                                    </div>
                                </div>
                                <div style={{ position: 'relative' }}>
                                    <span style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', fontWeight: 700, fontSize: '0.8rem', color: 'var(--text-secondary)', pointerEvents: 'none' }}>
                                        {repairForm.additionalCurrency === 'ARS' ? 'ARS $' : 'USD $'}
                                    </span>
                                    <input
                                        type="number"
                                        min="0"
                                        step="any"
                                        value={repairForm.additionalCost}
                                        onChange={e => setRepairForm({ ...repairForm, additionalCost: e.target.value })}
                                        placeholder="0.00"
                                        className="form-input"
                                        style={{ width: '100%', padding: '0.5rem 0.75rem 0.5rem 4.2rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--text-main)', fontSize: '0.9rem' }}
                                    />
                                </div>
                            </div>
                        </div>

                        {(() => {
                            const calc = calculateRepairTotals(repairForm);
                            return (
                                <div className="form-group">
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                                        <label className="form-label" style={{ fontWeight: 700, fontSize: '0.85rem', color: '#6d28d9', margin: 0 }}>
                                            4. Total Presupuestado
                                        </label>
                                        <span style={{ fontSize: '0.72rem', color: '#6d28d9', background: 'rgba(124, 58, 237, 0.08)', padding: '2px 8px', borderRadius: '12px', border: '1px solid #ddd6fe' }}>
                                            T/C Facturación del mes: <strong>${currentExchangeRate.toLocaleString('es-AR')}</strong>
                                        </span>
                                    </div>
                                    <div style={{
                                        width: '100%',
                                        padding: '0.65rem 0.85rem',
                                        borderRadius: '8px',
                                        border: '2px solid #a78bfa',
                                        backgroundColor: 'rgba(124, 58, 237, 0.05)',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '2px'
                                    }}>
                                        <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#6d28d9' }}>
                                            USD ${calc.totalUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </div>
                                        <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#7c3aed', opacity: 0.9 }}>
                                            ≈ ARS ${Math.round(calc.totalARS).toLocaleString('es-AR')} (al cambio del mes: ${currentExchangeRate.toLocaleString('es-AR')})
                                        </div>
                                    </div>
                                </div>
                            );
                        })()}

                        {/* 5. ¿Fue aprobada la reparación? */}
                        <div className="form-group" style={{ 
                            padding: '0.85rem', 
                            background: repairForm.approvalStatus === 'approved' ? '#f0fdf4' : (repairForm.approvalStatus === 'rejected' ? '#fef2f2' : '#fffbeb'), 
                            border: `1.5px solid ${repairForm.approvalStatus === 'approved' ? '#86efac' : (repairForm.approvalStatus === 'rejected' ? '#fca5a5' : '#fde68a')}`, 
                            borderRadius: '8px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.65rem'
                        }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    {repairForm.approvalStatus === 'approved' && (
                                        <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: '#16a34a', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', fontWeight: 900, boxShadow: '0 2px 4px rgba(22,163,74,0.3)', flexShrink: 0 }}>
                                            ✓
                                        </div>
                                    )}
                                    {repairForm.approvalStatus === 'rejected' && (
                                        <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: '#dc2626', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '19px', fontWeight: 900, boxShadow: '0 2px 4px rgba(220,38,38,0.3)', flexShrink: 0 }} title="Cruz Roja - NO APROBADO">
                                            ✕
                                        </div>
                                    )}
                                    {repairForm.approvalStatus === 'pending' && (
                                        <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: '#f59e0b', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', flexShrink: 0 }}>
                                            ⏳
                                        </div>
                                    )}
                                    <div>
                                        <div style={{ 
                                            fontWeight: 800, 
                                            fontSize: '0.88rem', 
                                            color: repairForm.approvalStatus === 'approved' ? '#166534' : (repairForm.approvalStatus === 'rejected' ? '#991b1b' : '#92400e'),
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '6px'
                                        }}>
                                            5. ¿Fue aprobada la reparación? {
                                                repairForm.approvalStatus === 'approved' ? '— APROBADA ✓' : 
                                                repairForm.approvalStatus === 'rejected' ? '— NO APROBADA ✕' : '— PENDIENTE'
                                            }
                                        </div>
                                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                                            {repairForm.approvalStatus === 'approved' && (
                                                <span>
                                                    Aprobado por: <strong style={{ color: '#166534' }}>{repairForm.approvedBy || currentUser?.name || 'Administrador'}</strong> {repairForm.approvedDate ? `el ${formatApprovalDateTime(repairForm.approvedDate)}` : ''}
                                                </span>
                                            )}
                                            {repairForm.approvalStatus === 'rejected' && (
                                                <span style={{ color: '#991b1b', fontWeight: 600 }}>
                                                    ❌ NO aprobado por: <strong style={{ color: '#7f1d1d' }}>{repairForm.rejectedBy || currentUser?.name || 'Administrador'}</strong> {repairForm.rejectedDate ? `el ${formatApprovalDateTime(repairForm.rejectedDate)}` : ''}
                                                </span>
                                            )}
                                            {repairForm.approvalStatus === 'pending' && (
                                                <span>Pendiente de autorización de presupuesto. Seleccione una opción:</span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                                    <button
                                        type="button"
                                        onClick={() => setRepairForm(prev => ({
                                            ...prev,
                                            approvalStatus: 'approved',
                                            isApproved: true,
                                            approvedBy: currentUser?.name || 'Administrador',
                                            approvedDate: new Date().toISOString(),
                                            rejectedBy: null,
                                            rejectedDate: null
                                        }))}
                                        style={{
                                            padding: '6px 14px',
                                            borderRadius: '6px',
                                            fontSize: '0.8rem',
                                            fontWeight: 800,
                                            cursor: 'pointer',
                                            background: repairForm.approvalStatus === 'approved' ? '#16a34a' : '#ffffff',
                                            color: repairForm.approvalStatus === 'approved' ? '#ffffff' : '#16a34a',
                                            border: `1.5px solid ${repairForm.approvalStatus === 'approved' ? '#16a34a' : '#86efac'}`,
                                            boxShadow: repairForm.approvalStatus === 'approved' ? '0 2px 4px rgba(22,163,74,0.25)' : 'none',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '5px'
                                        }}
                                    >
                                        <span style={{ fontSize: '13px', fontWeight: 900 }}>✓</span> APROBADO
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setRepairForm(prev => ({
                                            ...prev,
                                            approvalStatus: 'rejected',
                                            isApproved: false,
                                            rejectedBy: currentUser?.name || 'Administrador',
                                            rejectedDate: new Date().toISOString(),
                                            approvedBy: null,
                                            approvedDate: null
                                        }))}
                                        style={{
                                            padding: '6px 14px',
                                            borderRadius: '6px',
                                            fontSize: '0.8rem',
                                            fontWeight: 800,
                                            cursor: 'pointer',
                                            background: repairForm.approvalStatus === 'rejected' ? '#dc2626' : '#ffffff',
                                            color: repairForm.approvalStatus === 'rejected' ? '#ffffff' : '#dc2626',
                                            border: `1.5px solid ${repairForm.approvalStatus === 'rejected' ? '#dc2626' : '#fca5a5'}`,
                                            boxShadow: repairForm.approvalStatus === 'rejected' ? '0 2px 4px rgba(220,38,38,0.25)' : 'none',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '5px'
                                        }}
                                        title="Marcar como NO Aprobado"
                                    >
                                        <span style={{ fontSize: '14px', fontWeight: 900 }}>✕</span> NO APROBADO
                                    </button>

                                    {repairForm.approvalStatus !== 'pending' && (
                                        <button
                                            type="button"
                                            onClick={() => setRepairForm(prev => ({
                                                ...prev,
                                                approvalStatus: 'pending',
                                                isApproved: false,
                                                approvedBy: null,
                                                approvedDate: null,
                                                rejectedBy: null,
                                                rejectedDate: null
                                            }))}
                                            style={{
                                                padding: '5px 9px',
                                                borderRadius: '6px',
                                                fontSize: '0.72rem',
                                                fontWeight: 600,
                                                cursor: 'pointer',
                                                background: 'transparent',
                                                color: 'var(--text-secondary)',
                                                border: '1px solid var(--border)'
                                            }}
                                            title="Restablecer a estado Pendiente"
                                        >
                                            ⏳ Pendiente
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', marginTop: '1.25rem', borderTop: '1px solid var(--border)', paddingTop: '0.75rem' }}>
                        <Button type="button" variant="secondary" onClick={() => setIsRepairModalOpen(false)}>
                            Cancelar
                        </Button>
                        <Button type="submit" variant="primary">
                            Guardar Presupuesto
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Modal Etiqueta de Instrucción Personalizada (50mm x 25mm) */}
            <CustomInstructionLabelModal
                isOpen={isCustomLabelModalOpen}
                onClose={() => setIsCustomLabelModalOpen(false)}
            />

            {/* Input oculto para subida de factura de compra */}
            <input
                type="file"
                ref={invoiceFileInputRef}
                onChange={handleInvoiceFileChange}
                accept=".pdf,image/*"
                style={{ display: 'none' }}
            />

            <style jsx>{`
                @keyframes fadeInPop {
                    from {
                        opacity: 0;
                        transform: scale(0.96) translateY(-4px);
                    }
                    to {
                        opacity: 1;
                        transform: scale(1) translateY(0);
                    }
                }
                @keyframes blinkHighlightPulse {
                    0% {
                        transform: scale(1);
                        box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.95), 0 0 14px rgba(239, 68, 68, 0.9);
                        filter: brightness(1.2);
                    }
                    50% {
                        transform: scale(1.65);
                        box-shadow: 0 0 0 14px rgba(239, 68, 68, 0), 0 0 28px rgba(239, 68, 68, 1);
                        filter: brightness(1.8);
                        border-color: #ff0000 !important;
                    }
                    100% {
                        transform: scale(1);
                        box-shadow: 0 0 0 0 rgba(239, 68, 68, 0), 0 0 14px rgba(239, 68, 68, 0.9);
                        filter: brightness(1.2);
                    }
                }
                :global(.blink-highlight), :global(.search-pulse) {
                    animation: blinkHighlightPulse 1.1s infinite ease-in-out !important;
                    z-index: 9999 !important;
                    position: relative !important;
                    outline: 2.5px solid #ef4444 !important;
                }
                :global([data-popover-card="true"]),
                :global([data-selection-card="true"]) {
                    animation: none !important;
                    filter: none !important;
                    outline: none !important;
                }
                .search-box {
                    position: relative;
                    width: 100%;
                }
                .search-icon {
                    position: absolute;
                    left: 12px;
                    top: 50%;
                    transform: translateY(-50%);
                    color: var(--text-secondary);
                }
                .search-input {
                    width: 100%;
                    padding: 0.75rem 1rem 0.75rem 2.5rem;
                    border-radius: 10px;
                    border: 1px solid var(--border);
                    background: var(--background);
                    color: var(--text-main);
                    outline: none;
                    transition: all 0.2s;
                }
                .search-input:focus {
                    border-color: var(--primary-color);
                    box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.1);
                }
            `}</style>
        </div>
    );
}

