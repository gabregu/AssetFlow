'use client';

import React from 'react';
import { ArrowLeft, Save, Tag, Check } from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import { useRouter } from 'next/navigation';

export default function TicketActionButtons({
    ticket,
    editMode,
    setEditMode,
    editedData,
    setEditedData,
    handleUpdate,
    handleCreateTask,
    isLoaded,
    unifiedTasks = [],
    assets: inventoryAssets = [],
    sfdcCases = [],
    updateTicket,
    currentUser
}) {
    const router = useRouter();
    const [isSaving, setIsSaving] = React.useState(false);
    const [localSycompSent, setLocalSycompSent] = React.useState(null);
    React.useEffect(() => {
        setLocalSycompSent(null);
    }, [ticket?.id]);

    const sycompSentAt = localSycompSent?.at || ticket?.deliveryDetails?.sycompEmailSentAt || null;
    const sycompSentBy = localSycompSent?.by || ticket?.deliveryDetails?.sycompEmailSentBy || '';
    const isSycompEmailSent = Boolean(sycompSentAt);

    const sycompSentTooltip = React.useMemo(() => {
        if (!sycompSentAt) return 'Generar y abrir correo para SYCOMP';
        let formatted = '';
        try {
            const d = new Date(sycompSentAt);
            if (!isNaN(d.getTime())) {
                formatted = d.toLocaleString('es-AR', {
                    day: '2-digit',
                    month: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false
                });
            }
        } catch (_) {}
        const byPart = sycompSentBy ? ` por ${sycompSentBy}` : '';
        const atPart = formatted ? ` el ${formatted}` : '';
        return `Correo SYCOMP ya generado${byPart}${atPart}. Clic para volver a abrir.`;
    }, [sycompSentAt, sycompSentBy]);

    const isAssigned = ticket?.status === 'Asignado' || ticket?.status === 'Finalizado';

    const handleOpenSycompEmail = () => {
        const isSFDC = /SFDC/i.test(ticket?.client || '');
        const stripSfdc = (val) => String(val || '').trim().replace(/^SFDC-/i, '').trim();

        // 1. Código de país para el asunto (ej: ARG, CHI, COL, CRI, URU)
        const countrySource = `${ticket?.client || ''} ${editedData?.logistics?.country || ''} ${editedData?.logistics?.address || ''}`.toLowerCase();
        let countryCode = 'ARG';
        if (countrySource.includes('chile')) countryCode = 'CHI';
        else if (countrySource.includes('colombia')) countryCode = 'COL';
        else if (countrySource.includes('costa rica')) countryCode = 'CRI';
        else if (countrySource.includes('uruguay')) countryCode = 'URU';
        else if (countrySource.includes('argentina')) countryCode = 'ARG';
        else if (!isSFDC && ticket?.client) countryCode = String(ticket.client).trim().slice(0, 3).toUpperCase();

        // 2. Resolver Caso Principal SFDC (salesforceCase -> [SFDC-...] en subject -> 1° Caso Asociado -> 1ª tarea)
        const rawSubject = ticket?.subject || (isSFDC ? 'Soporte SFDC' : 'Soporte');
        const subjectSfdcMatch = rawSubject.match(/\[(SFDC-[^\]]+)\]/i) || rawSubject.match(/SFDC-([A-Z0-9]+)/i);
        const subjectBracketMatch = rawSubject.match(/^\[([^\]]+)\]/);
        const cleanDescription = rawSubject
            .replace(/\[SFDC-[^\]]+\]\s*/gi, '')
            .replace(/^\[[^\]]+\]\s*/g, '')
            .trim() || rawSubject;

        const associatedList = editedData?.associatedCases?.length
            ? editedData.associatedCases
            : (ticket?.associatedCases || []);
        const firstAssociated = associatedList.find(c => {
            const num = String(c?.caseNumber || c?.case_number || '').trim();
            return num && num !== 'Caso Principal';
        });
        const firstTaskCase = (unifiedTasks || []).find(t => {
            const num = String(t?.caseNumber || t?.case_number || '').trim();
            return num && num !== 'Caso Principal';
        });

        let caseNumDisplay = '';
        if (isSFDC) {
            caseNumDisplay =
                stripSfdc(editedData?.salesforceCase || ticket?.salesforceCase) ||
                (subjectSfdcMatch ? stripSfdc(subjectSfdcMatch[1] || subjectSfdcMatch[0]) : '') ||
                stripSfdc(firstAssociated?.caseNumber || firstAssociated?.case_number) ||
                stripSfdc(firstTaskCase?.caseNumber || firstTaskCase?.case_number) ||
                ticket?.id ||
                '';
        } else {
            caseNumDisplay =
                stripSfdc(editedData?.salesforceCase || ticket?.salesforceCase) ||
                (subjectBracketMatch ? subjectBracketMatch[1] : '') ||
                String(firstAssociated?.caseNumber || firstAssociated?.case_number || '').trim() ||
                ticket?.id ||
                '';
        }

        const sycompCase = String(editedData?.logistics?.sycompCase || ticket?.logistics?.sycompCase || '').trim();

        // Buscar caso SFDC en catálogo importado para Employment Type / Date Opened si existen
        const normNoZeros = (v) => stripSfdc(v).replace(/^0+/, '');
        const matchedSfdc = (sfdcCases || []).find(c => {
            const cn = String(c?.caseNumber || c?.case_number || '').trim();
            return cn && (stripSfdc(cn) === caseNumDisplay || normNoZeros(cn) === normNoZeros(caseNumDisplay));
        });

        const requester = String(editedData?.requester || ticket?.requester || '').trim();
        const employmentType = matchedSfdc?.employmentType || matchedSfdc?.employment_type || matchedSfdc?.raw_data?.['Employment Type'] || 'Regular Employee';
        const phone = String(editedData?.logistics?.phone || ticket?.logistics?.phone || '').trim();
        const baseAddress = String(editedData?.logistics?.address || ticket?.logistics?.address || '').trim();
        const floorDept = String(editedData?.logistics?.floorDept || ticket?.logistics?.floorDept || '').trim();
        const address = (floorDept && floorDept !== '-' && !baseAddress.toLowerCase().includes(floorDept.toLowerCase()))
            ? `${baseAddress}${baseAddress ? ', ' : ''}${floorDept}`
            : baseAddress;
        const email = String(editedData?.logistics?.email || ticket?.logistics?.email || '').trim();
        const creationDate = String(matchedSfdc?.dateOpened || editedData?.logistics?.entryDate || ticket?.date || '').trim();

        // 3. Clasificar equipos en DELIVERY DEVICES vs RECOVERY DEVICES consultando el inventario global
        const deliveryBucket = { laptops: [], mobiles: [], yubikeys: [], others: [], seen: new Set() };
        const recoveryBucket = { laptops: [], mobiles: [], yubikeys: [], others: [], seen: new Set() };
        let hasBackpack = false;
        let hasScreenProtect = false;

        const isTicketRecoveryDefault = /collection|recovery|recupero|recolecci[oó]n|retiro|baja|offboarding/i.test(
            `${rawSubject} ${ticket?.logistics?.type || ''} ${ticket?.type || ''}`
        );

        const isTaskRecovery = (task) => {
            if (!task) return isTicketRecoveryDefault;
            const cType = String(task.caseType || task.case_type || '').toLowerCase();
            if (cType === 'recoleccion') return true;
            if (cType === 'entrega') return false;
            if (String(task.method || '').toLowerCase() === 'recupero') return true;
            if (task.assignee === 'Baja de Equipo') return true;
            const subj = String(task.subject || '').toLowerCase();
            if (/collection|recovery|recupero|recolecci[oó]n|retiro|baja|offboarding/i.test(subj)) return true;
            if (/provisioning|onboarding|delivery|entrega|new hire|replacement|swap/i.test(subj)) return false;
            return isTicketRecoveryDefault;
        };

        const resolveAssetInfo = (rawAsset) => {
            const serial = String(typeof rawAsset === 'string' ? rawAsset : (rawAsset?.serial || '')).trim();
            const inv = serial
                ? (inventoryAssets || []).find(a => String(a?.serial || '').trim().toLowerCase() === serial.toLowerCase())
                : null;

            const assetObj = (typeof rawAsset === 'object' && rawAsset !== null) ? rawAsset : {};
            const actionHint = String(assetObj.type || assetObj.action || assetObj.movementType || '').toLowerCase();

            // Determinar categoría real de hardware (no el tipo de movimiento Entrega/Recupero)
            const hwCandidates = [
                inv?.type,
                assetObj.hardware_type,
                assetObj.hardwareType,
                assetObj.deviceType,
                // Solo usar assetObj.type si no es Entrega/Recupero
                (!/^(entrega|recupero|retiro|delivery|recovery)$/i.test(assetObj.type || '') ? assetObj.type : ''),
                inv?.name,
                inv?.model,
                assetObj.name,
                assetObj.model,
                assetObj.modelNumber,
                assetObj.hardwareSpec
            ].filter(Boolean).join(' ').toLowerCase();

            let category = 'other';
            if (/yubikey|security\s*key|llave/i.test(hwCandidates)) {
                category = 'yubikey';
            } else if (/smartphone|celular|mobile|iphone|galaxy|samsung\s*s|pixel|moto|xiaomi|phone/i.test(hwCandidates)) {
                category = 'mobile';
            } else if (/laptop|notebook|macbook|mbp|thinkpad|latitude|elitebook|probook|xps|surface|chromebook|imac|\bmac\b/i.test(hwCandidates)) {
                category = 'laptop';
            }

            const modelName = String(
                inv?.name ||
                inv?.model ||
                inv?.modelNumber ||
                inv?.hardwareSpec ||
                assetObj.name ||
                assetObj.model ||
                assetObj.modelNumber ||
                assetObj.hardwareSpec ||
                inv?.type ||
                assetObj.hardware_type ||
                ''
            ).trim();

            return { serial, model: modelName, category, actionHint };
        };

        const addToBucket = (bucket, info) => {
            const key = `${info.category}:${(info.serial || info.model).toLowerCase()}`;
            if (!info.serial && !info.model) return;
            if (bucket.seen.has(key)) return;
            bucket.seen.add(key);

            if (info.category === 'laptop') bucket.laptops.push(info);
            else if (info.category === 'mobile') bucket.mobiles.push(info);
            else if (info.category === 'yubikey') bucket.yubikeys.push(info);
            else bucket.others.push(info);
        };

        const checkAccessoriesObj = (acc) => {
            if (!acc) return;
            if (Array.isArray(acc)) {
                acc.forEach(item => {
                    const name = String(item?.name || item?.model || item || '').toLowerCase();
                    if (name.includes('backpack') || name.includes('mochila')) hasBackpack = true;
                    if (name.includes('screen') || name.includes('filter') || name.includes('filtro') || name.includes('privacidad')) hasScreenProtect = true;
                });
            } else if (typeof acc === 'object') {
                if (acc.backpack === true || acc.backpack === 'true') hasBackpack = true;
                if (acc.screenFilter === true || acc.screenFilter === 'true' || acc.screenProtect === true || acc.screenProtect === 'true') {
                    hasScreenProtect = true;
                }
            }
        };

        const tasksList = Array.isArray(unifiedTasks) ? unifiedTasks : [];
        tasksList.forEach(task => {
            if (!task) return;
            const taskRec = isTaskRecovery(task);

            // Equipos de la tarea
            const tAssets = Array.isArray(task.assets) ? task.assets : [];
            tAssets.forEach(rawAsset => {
                const info = resolveAssetInfo(rawAsset);
                let isRec = taskRec;
                if (/recupero|retiro|recovery|collection/i.test(info.actionHint)) isRec = true;
                else if (/entrega|delivery/i.test(info.actionHint)) isRec = false;
                addToBucket(isRec ? recoveryBucket : deliveryBucket, info);
            });

            // YubiKeys de la tarea
            const tYubis = Array.isArray(task.yubikeys) ? task.yubikeys : [];
            tYubis.forEach(y => {
                const ySerial = String(typeof y === 'string' ? y : (y?.serial || '')).trim();
                if (ySerial) {
                    addToBucket(taskRec ? recoveryBucket : deliveryBucket, {
                        serial: ySerial,
                        model: 'YubiKey',
                        category: 'yubikey',
                        actionHint: ''
                    });
                }
            });

            // Accesorios (Mochila / Filtro)
            if (!taskRec) {
                checkAccessoriesObj(task.accessories);
            }
        });

        // Fallbacks legacy en el ticket principal (si no estaban ya en unifiedTasks)
        const legacyAssets = [
            ...(Array.isArray(ticket?.associatedAssets) ? ticket.associatedAssets : []),
            ...(ticket?.associatedAssetSerial ? [ticket.associatedAssetSerial] : [])
        ];
        legacyAssets.forEach(rawAsset => {
            const info = resolveAssetInfo(rawAsset);
            let isRec = isTicketRecoveryDefault;
            if (/recupero|retiro|recovery|collection/i.test(info.actionHint)) isRec = true;
            else if (/entrega|delivery/i.test(info.actionHint)) isRec = false;
            addToBucket(isRec ? recoveryBucket : deliveryBucket, info);
        });

        if (Array.isArray(ticket?.yubikeys)) {
            ticket.yubikeys.forEach(y => {
                const ySerial = String(typeof y === 'string' ? y : (y?.serial || '')).trim();
                if (ySerial) {
                    addToBucket(isTicketRecoveryDefault ? recoveryBucket : deliveryBucket, {
                        serial: ySerial,
                        model: 'YubiKey',
                        category: 'yubikey',
                        actionHint: ''
                    });
                }
            });
        }
        checkAccessoriesObj(editedData?.accessories || ticket?.accessories);

        const formatDeviceSection = (bucket, includeAccessories = false) => {
            const laptopLine = bucket.laptops.length > 0
                ? `LAPTOP:${bucket.laptops.map(x => x.model).filter(Boolean).join(' / ')} / Serial:${bucket.laptops.map(x => x.serial).filter(Boolean).join(' / ')}`
                : 'LAPTOP: / Serial:';
            const mobileLine = bucket.mobiles.length > 0
                ? `MOBILE:${bucket.mobiles.map(x => x.model).filter(Boolean).join(' / ')} / Serial:${bucket.mobiles.map(x => x.serial).filter(Boolean).join(' / ')}`
                : 'MOBILE: / Serial:';
            const yubiLine = bucket.yubikeys.length > 0
                ? `YUBIKEY_Serial:${bucket.yubikeys.map(x => x.serial).filter(Boolean).join(' / ')}`
                : 'YUBIKEY_Serial:';

            const lines = [laptopLine, mobileLine, yubiLine];
            if (bucket.others.length > 0) {
                lines.push(`OTHER:${bucket.others.map(x => x.model).filter(Boolean).join(' / ')} / Serial:${bucket.others.map(x => x.serial).filter(Boolean).join(' / ')}`);
            }
            if (includeAccessories) {
                lines.push(`BACKPACK :${hasBackpack ? 'true' : 'false'}`);
                lines.push(`SCREENPROTECT :${hasScreenProtect ? 'true' : 'false'}`);
            }
            return lines.join('\n');
        };

        // 4. Datos de entrega / recupero si el caso ya fue entregado o tiene datos de recepción
        const isOwnDriverMethod = (methodVal) => /propio|repartidor/i.test(String(methodVal || '').trim());
        const deliveryEntries = [];
        tasksList.forEach(task => {
            if (!task) return;
            const di = task.deliveryInfo || task.delivery_info || {};
            const isDone = ['Entregado', 'Finalizado', 'Recuperado'].includes(task.status);
            const hasRecipientData = Boolean(di.receivedBy || di.dni || di.deliveredDate || di.deliveredAt);
            if (isDone || hasRecipientData) {
                const rawDate = di.deliveredDate || (di.deliveredAt ? String(di.deliveredAt).substring(0, 10) : '') || task.date || '';
                const timeStr = di.actualTime ? ` ${di.actualTime}` : '';
                deliveryEntries.push({
                    label: task.caseNumber && task.caseNumber !== 'Caso Principal' ? `#${task.caseNumber} - ${task.subject || ''}`.trim() : (task.subject || ''),
                    status: task.status || 'Entregado',
                    receivedBy: di.receivedBy || '',
                    dni: di.dni || '',
                    date: `${rawDate}${timeStr}`.trim(),
                    driver: task.deliveryPerson || task.delivery_person || task.method || '',
                    tracking: isOwnDriverMethod(task.method) ? '' : (task.trackingNumber || task.tracking_number || ''),
                    notes: di.notes || ''
                });
            }
        });

        // Fallback de entrega en ticket padre si no había tareas con info
        if (deliveryEntries.length === 0) {
            const ticketDi = ticket?.logistics?.deliveryInfo || ticket?.deliveryDetails || {};
            const ticketDone = ['Resuelto', 'Cerrado', 'Entregado', 'Finalizado'].includes(ticket?.status) ||
                ['Entregado', 'Finalizado'].includes(ticket?.deliveryStatus);
            const hasTicketRecipient = Boolean(ticketDi.receivedBy || ticketDi.dni || ticketDi.deliveredDate || ticket?.deliveryCompletedDate);
            if (ticketDone && hasTicketRecipient) {
                deliveryEntries.push({
                    label: '',
                    status: ticket?.deliveryStatus || ticket?.status || 'Entregado',
                    receivedBy: ticketDi.receivedBy || '',
                    dni: ticketDi.dni || '',
                    date: ticketDi.deliveredDate || ticket?.deliveryCompletedDate || '',
                    driver: ticket?.logistics?.deliveryPerson || ticket?.logistics?.method || '',
                    tracking: isOwnDriverMethod(ticket?.logistics?.method) ? '' : (ticket?.logistics?.trackingNumber || ticket?.logistics?.tracking_number || ''),
                    notes: ticketDi.notes || ''
                });
            }
        }

        let deliveryDetailsBlock = '';
        if (deliveryEntries.length > 0) {
            const formattedEntries = deliveryEntries.map(entry => {
                const lines = [];
                if (deliveryEntries.length > 1 && entry.label) lines.push(`Case: ${entry.label}`);
                lines.push(`Status: ${entry.status}`);
                if (entry.receivedBy) lines.push(`Received by: ${entry.receivedBy}`);
                if (entry.dni) lines.push(`DNI / ID: ${entry.dni}`);
                if (entry.date) lines.push(`Delivery / Recovery Date: ${entry.date}`);
                if (entry.tracking) lines.push(`Tracking Number: ${entry.tracking}`);
                if (entry.notes) lines.push(`Notes: ${entry.notes}`);
                return lines.join('\n');
            }).join('\n\n');

            deliveryDetailsBlock = `\nDELIVERY / RECOVERY CONFIRMATION :\n${formattedEntries}\n------------------`;
        }

        // 5. Armado final exacto del asunto y cuerpo (incluyendo SYCOMP Case en asunto y junto a SFDC Case Number)
        const emailSubject = sycompCase
            ? `${countryCode} -${requester} :${cleanDescription} [${sycompCase}]`
            : `${countryCode} -${requester} :${cleanDescription}`;

        const caseNumberLine = isSFDC
            ? (sycompCase ? `SFDC Case Number:${caseNumDisplay}\nSYCOMP Case:${sycompCase}` : `SFDC Case Number:${caseNumDisplay}`)
            : (sycompCase ? `Case Number:${caseNumDisplay}\nSYCOMP Case:${sycompCase}` : `Case Number:${caseNumDisplay}`);

        const body = [
            `Hello,Dear ${isSFDC ? 'SFDC' : 'SYCOMP'} Support,`,
            '',
            '',
            'Case information:',
            caseNumberLine,
            `Name:${requester}`,
            `Employment Type: ${employmentType}`,
            `Phone:${phone}`,
            `Shipping address: ${address}`,
            `Email:${email}`,
            `Case Creation Date:${creationDate ? ` ${creationDate}` : ''}`,
            `Description: ${cleanDescription}`,
            '------------------',
            'DELIVERY DEVICES :',
            formatDeviceSection(deliveryBucket, true),
            '------------------',
            'RECOVERY DEVICES :',
            formatDeviceSection(recoveryBucket, false),
            '------------------'
        ].join('\n') + deliveryDetailsBlock;

        // 6. Destinatario según tipo de hardware (Laptop vs Mobile)
        const hasLaptop = deliveryBucket.laptops.length > 0 || recoveryBucket.laptops.length > 0;
        const hasMobile = deliveryBucket.mobiles.length > 0 || recoveryBucket.mobiles.length > 0;
        const toEmail = (hasMobile && !hasLaptop) ? 'sfdcmobsupport@sycomp.com' : 'sfdc_lsupport@sycomp.com';

        const mailtoUrl = `mailto:${toEmail}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(body)}`;

        // Marcar visualmente y persistir en el ticket que ya se generó el correo SYCOMP
        const nowIso = new Date().toISOString();
        const senderName = currentUser?.name || '';
        setLocalSycompSent({ at: nowIso, by: senderName });
        if (updateTicket && ticket?.id) {
            try {
                updateTicket(ticket.id, {
                    deliveryDetails: {
                        ...(ticket?.deliveryDetails || {}),
                        sycompEmailSentAt: nowIso,
                        sycompEmailSentBy: senderName
                    }
                });
            } catch (err) {
                console.warn('No se pudo persistir el estado de Email SYCOMP:', err);
            }
        }

        // Usar location.href es más compatible en Mac/Safari que window.open
        window.location.href = mailtoUrl;
    };

    return (
        <div className="flex-mobile-column" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', gap: '1rem' }}>
            <Button variant="secondary" icon={ArrowLeft} onClick={() => router.back()}>
                Volver a la lista
            </Button>
            <div className="flex-mobile-column" style={{ display: 'flex', gap: '1rem' }}>
                {editMode ? (
                    <>
                        <Button variant="ghost" onClick={() => {
                            setEditMode(false);
                            setEditedData(ticket); // Reset
                        }}>Cancelar</Button>
                        <div className="flex-mobile-column" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                            <Button icon={Save} disabled={isSaving} onClick={async () => {
                                setIsSaving(true);
                                const result = await handleUpdate();
                                setIsSaving(false);
                                if (result && result.error) {
                                    const errSpan = document.getElementById('save-error-msg-main');
                                    if (errSpan) {
                                        errSpan.textContent = result.error;
                                        errSpan.style.display = 'block';
                                        setTimeout(() => { if(errSpan) errSpan.style.display = 'none'; }, 5000);
                                    } else {
                                        alert("Error al guardar: " + result.error);
                                    }
                                }
                            }}>{isSaving ? 'Guardando...' : 'Guardar Cambios'}</Button>
                            <span id="save-error-msg-main" style={{ display: 'none', color: 'var(--danger)', fontSize: '0.8rem', fontWeight: 500, maxWidth: '200px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}></span>
                        </div>
                    </>
                ) : (
                    <>
                        <Button 
                            variant="primary"
                            icon={isSycompEmailSent ? Check : undefined}
                            title={sycompSentTooltip}
                            style={isSycompEmailSent
                                ? { background: '#e2e8f0', color: '#475569', borderColor: '#cbd5e1', fontWeight: 600 }
                                : { background: '#0369a1', color: 'white', borderColor: '#0369a1' }
                            }
                            onClick={handleOpenSycompEmail}
                        >
                            {isSycompEmailSent ? 'Email SYCOMP (Enviado)' : 'Email SYCOMP'}
                        </Button>
                        <Button variant="ghost" icon={Tag} onClick={() => setEditMode(true)}>Editar Detalles</Button>
                    </>
                )}
            </div>
        </div>
    );
}
