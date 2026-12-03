'use client';

import { User, Calendar, Tag, Hash, Layers } from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import { CopyButton } from '@/app/components/ui/CopyButton';

export default function TicketInfoGrid({ 
    ticket, 
    editedData, 
    setEditedData, 
    editMode, 
    setEditMode,
    unifiedTasks = [],
    currentUser
}) {
    return (
        <div className="grid-mobile-single" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ color: 'var(--text-secondary)' }}><User size={18} /></div>
                <div>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: 0 }}>Solicitante</p>
                    {editMode ? (
                        <input
                            className="form-input"
                            style={{ padding: '0.2rem', marginTop: '2px', fontSize: '1rem', fontWeight: 600, width: '100%' }}
                            value={editedData.requester}
                            onChange={e => setEditedData({ ...editedData, requester: e.target.value })}
                        />
                    ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <p style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0, color: 'var(--text-main)' }}>{ticket.requester}</p>
                            {ticket.requester && <CopyButton text={ticket.requester} />}
                        </div>
                    )}
                </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ color: 'var(--text-secondary)' }}><Calendar size={18} /></div>
                <div>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: 0 }}>Fecha de creación</p>
                    {editMode ? (
                        <input
                            type="date"
                            className="form-input"
                            style={{ padding: '0.2rem', marginTop: '2px', fontSize: '0.9rem', width: '100%' }}
                            value={editedData.date || ''}
                            onChange={e => setEditedData({ ...editedData, date: e.target.value })}
                        />
                    ) : (
                        <p style={{ fontWeight: 500, margin: 0 }}>{ticket.date}</p>
                    )}
                </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ color: 'var(--text-secondary)' }}><Tag size={18} /></div>
                <div>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: 0 }}>Prioridad</p>
                    {editMode ? (
                        <select
                            className="form-select"
                            style={{ padding: '0.2rem', marginTop: '2px' }}
                            value={editedData.priority}
                            onChange={e => setEditedData({ ...editedData, priority: e.target.value })}
                        >
                            <option value="Baja">Baja</option>
                            <option value="Media">Media</option>
                            <option value="Alta">Alta</option>
                            <option value="Crítica">Crítica</option>
                        </select>
                    ) : (
                        <p style={{ fontWeight: 500, margin: 0 }}>{ticket.priority}</p>
                    )}
                </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ color: 'var(--text-secondary)' }}><Layers size={18} /></div>
                <div>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: 0 }}>Tipo de Servicio</p>
                    {editMode ? (
                        <select
                            className="form-select"
                            style={{ padding: '0.2rem', marginTop: '2px' }}
                            value={editedData.logistics?.type || editedData.type || 'Entrega'}
                            onChange={e => {
                                const val = e.target.value;
                                setEditedData({ 
                                    ...editedData, 
                                    type: val,
                                    logistics: {
                                        ...(editedData.logistics || {}),
                                        type: val
                                    }
                                });
                            }}
                        >
                            <option value="Entrega">Entrega (ENT)</option>
                            <option value="Retiro">Retiro / Recolección (REC)</option>
                            <option value="Reemplazo">Reemplazo (REE)</option>
                            <option value="Garantía">Garantía (GAR)</option>
                        </select>
                    ) : (
                        <p style={{ fontWeight: 500, margin: 0 }}>
                            {editedData.logistics?.type || editedData.type || ticket.logistics?.type || ticket.type || 'Entrega'}
                        </p>
                    )}
                </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ color: 'var(--text-secondary)' }}><Hash size={18} /></div>
                <div>
                    {(() => {
                        const isSFDC = /SFDC/i.test(ticket?.client || '');
                        const caseMatch = isSFDC 
                            ? (editedData.subject || '').match(/\[(SFDC-[^\]]+)\]/i)
                            : (editedData.subject || '').match(/^\[([^\]]+)\]/);
                        const subjectWithoutCase = caseMatch 
                            ? (editedData.subject || '').replace(caseMatch[0], '').trim() 
                            : (editedData.subject || '');

                        if (isSFDC) {
                            const normalizeSfdcNum = (val) => String(val || '').trim().replace(/^SFDC-/i, '').trim();
                            const associatedList = editedData.associatedCases?.length
                                ? editedData.associatedCases
                                : (ticket.associatedCases || []);
                            const firstAssociated = associatedList.find(c => {
                                const num = String(c?.caseNumber || c?.case_number || '').trim();
                                return num && num !== 'Caso Principal';
                            });
                            const firstTaskCase = (unifiedTasks || []).find(t => {
                                const num = String(t?.caseNumber || t?.case_number || '').trim();
                                return num && num !== 'Caso Principal';
                            });
                            const fallbackNum =
                                (caseMatch ? normalizeSfdcNum(caseMatch[1]) : '') ||
                                normalizeSfdcNum(firstAssociated?.caseNumber || firstAssociated?.case_number) ||
                                normalizeSfdcNum(firstTaskCase?.caseNumber || firstTaskCase?.case_number) ||
                                '';

                            const hasExplicitEdit = editedData.salesforceCase !== null && editedData.salesforceCase !== undefined;
                            const displayNum =
                                normalizeSfdcNum(ticket.salesforceCase) ||
                                normalizeSfdcNum(editedData.salesforceCase) ||
                                fallbackNum;
                            const displayPrefix = displayNum ? `SFDC-${displayNum}` : '';
                            const editValue = hasExplicitEdit
                                ? String(editedData.salesforceCase)
                                : (normalizeSfdcNum(ticket.salesforceCase) || fallbackNum);

                            return (
                                <>
                                    <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: 0 }}>
                                        Caso Principal SFDC
                                    </p>
                                    {editMode ? (
                                        <input
                                            className="form-input"
                                            style={{ padding: '0.2rem', marginTop: '2px', fontSize: '0.9rem', width: '100%' }}
                                            placeholder="Ej: 00788253"
                                            value={editValue}
                                            onChange={e => {
                                                const cleanVal = e.target.value.trim().replace(/^SFDC-/i, '');
                                                setEditedData({
                                                    ...editedData,
                                                    salesforceCase: cleanVal,
                                                    subject: caseMatch ? subjectWithoutCase : editedData.subject
                                                });
                                            }}
                                        />
                                    ) : (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <p style={{ fontWeight: 500, margin: 0, fontFamily: 'monospace', letterSpacing: '0.02em' }}>
                                                {displayPrefix || <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', fontStyle: 'italic' }}>Sin asignar</span>}
                                            </p>
                                            {displayPrefix && <CopyButton text={displayPrefix} />}
                                        </div>
                                    )}
                                </>
                            );
                        }

                        let casePrefix = caseMatch ? caseMatch[1] : '';

                        return (
                            <>
                                <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: 0 }}>
                                    Caso Principal
                                </p>
                                {editMode ? (
                                    <input
                                        className="form-input"
                                        style={{ padding: '0.2rem', marginTop: '2px', fontSize: '0.9rem', width: '100%' }}
                                        placeholder="Ej: CAS-00123456"
                                        value={casePrefix}
                                        onChange={e => {
                                            const rawVal = e.target.value.trim();
                                            const newSubject = rawVal ? `[${rawVal}] ${subjectWithoutCase}` : subjectWithoutCase;
                                            setEditedData({ ...editedData, subject: newSubject });
                                        }}
                                    />
                                ) : (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <p style={{ fontWeight: 500, margin: 0, fontFamily: 'monospace', letterSpacing: '0.02em' }}>
                                            {casePrefix || <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', fontStyle: 'italic' }}>Sin asignar</span>}
                                        </p>
                                        {casePrefix && <CopyButton text={casePrefix} />}
                                    </div>
                                )}
                            </>
                        );
                    })()}
                </div>
            </div>
        </div>
    );
}
