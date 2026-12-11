'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import TicketActionButtons from './components/TicketActionButtons';
import TicketHeader from './components/TicketHeader';
import AssociatedCasesCard from './components/AssociatedCasesCard';
import HistoryPanel from './components/HistoryPanel';
import ManagementStatusCard from './components/ManagementStatusCard';
import ScheduleCoordinationCard from './components/ScheduleCoordinationCard';
import ProcessChecklistCard from './components/ProcessChecklistCard';
import DangerZoneCard from './components/DangerZoneCard';
import CaseConfigModal from './components/CaseConfigModal';
import InventorySelectorModal from './components/InventorySelectorModal';
import InstructionsCard from './components/InstructionsCard';
import DriverDetailView from './components/DriverDetailView';
import TicketContentSummaryCard from './components/TicketContentSummaryCard';
import { useTicketDetail } from './hooks/useTicketDetail';
import { getStatusVariant } from '../constants';
import { FinancialsSummary } from '../../components/billing/FinancialsSummary';

export default function TicketDetailPage() {
    const router = useRouter();
    const {
        ticket, editedData, setEditedData,
        editMode, setEditMode,
        editLogistics,
        editSchedule, setEditSchedule,
        editContact, setEditContact,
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
        isSmartSearchOpen, setIsSmartSearchOpen,
        validateAddress,
        handleUpdate,
        handleUpdateTask,
        handleDelete,
        handleUnlinkCase,
        handleAssetSearch,
        handleCreateAsset,
        updateTicket,
        assets,
        consumables,
        yubikeys,
        users,
        currentUser,
        sfdcCases,
        ticketTasks,
        unifiedTasks,
        showAutoCases,
        setShowAutoCases,
        addLogisticsTask,
        updateLogisticsTask,
        deleteLogisticsTask,
        updateAsset,
        updateConsumableStock
    } = useTicketDetail();

    const resetSearchStates = () => {
        setIsSmartSearchOpen(false);
        setAssetSearchResult(null);
        setSerialQuery('');
    };

    if (!ticket) {
        return (
            <div style={{ padding: '2rem', textAlign: 'center' }}>
                <p style={{ color: 'var(--text-secondary)' }}>Cargando ticket...</p>
            </div>
        );
    }

    return (
        <div style={{ maxWidth: '1000px', margin: '0 auto', paddingBottom: '4rem', padding: '1rem' }}>
            
            {/* VISTA CONDICIONAL SEGUN ROL */}
            {currentUser?.role === 'Conductor' ? (
                /* VISTA CONDUCTOR (Simplificada y Mobile-first) */
                <DriverDetailView 
                    ticket={ticket}
                    editedData={editedData}
                    setEditedData={setEditedData}
                    updateTicket={updateTicket}
                    currentUser={currentUser}
                    unifiedTasks={unifiedTasks}
                    updateLogisticsTask={updateLogisticsTask}
                    addLogisticsTask={addLogisticsTask}
                    updateAsset={updateAsset}
                />
            ) : currentUser?.role === 'user' ? (
                /* VISTA CLIENTE (Solo datos de contacto editables + instrucciones y notas) */
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center' }}>
                        <Button variant="secondary" icon={ArrowLeft} onClick={() => router.push('/dashboard/tickets')}>
                            Volver a la lista
                        </Button>
                    </div>

                    {/* Header del ticket — solo contacto editable */}
                    <TicketHeader 
                        ticket={ticket}
                        editedData={editedData}
                        setEditedData={setEditedData}
                        editMode={false}
                        setEditMode={() => {}}
                        editContact={editContact}
                        setEditContact={setEditContact}
                        handleUpdate={handleUpdate}
                        addressStatus={addressStatus}
                        setAddressStatus={setAddressStatus}
                        validateAddress={validateAddress}
                        isLoaded={isLoaded}
                        unifiedTasks={unifiedTasks}
                        handleUnlinkCase={() => {}}
                        currentUser={currentUser}
                    />

                    {/* Resumen de contenido (Activos a entregar / recuperar) */}
                    <TicketContentSummaryCard 
                        ticket={ticket}
                        unifiedTasks={unifiedTasks}
                        assets={assets}
                    />

                    {/* Instrucciones y Notas Especiales — chat interactivo */}
                    <InstructionsCard
                        ticket={ticket}
                        editedData={editedData}
                        setEditedData={setEditedData}
                        updateTicket={updateTicket}
                        currentUser={currentUser}
                    />
                </div>
            ) : (
                /* VISTA ADMINISTRADOR (Completa) */
                <>
                    <TicketActionButtons
                        editMode={editMode}
                        setEditMode={setEditMode}
                        editedData={editedData}
                        setEditedData={setEditedData}
                        handleUpdate={handleUpdate}
                        ticket={ticket}
                        unifiedTasks={unifiedTasks}
                        assets={assets}
                        sfdcCases={sfdcCases}
                        updateTicket={updateTicket}
                        currentUser={currentUser}
                    />

                    <div className="grid-mobile-single" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '2rem', alignItems: 'start' }}>
                        {/* Main Detail area */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                            <TicketHeader 
                                ticket={ticket}
                                editedData={editedData}
                                setEditedData={setEditedData}
                                editMode={editMode}
                                setEditMode={setEditMode}
                                editContact={editContact}
                                setEditContact={setEditContact}
                                handleUpdate={handleUpdate}
                                addressStatus={addressStatus}
                                setAddressStatus={setAddressStatus}
                                validateAddress={validateAddress}
                                isLoaded={isLoaded}
                                unifiedTasks={unifiedTasks}
                                handleUnlinkCase={handleUnlinkCase}
                                currentUser={currentUser}
                                updateTicket={updateTicket}
                            />

                            <AssociatedCasesCard 
                                ticket={ticket}
                                editedData={editedData}
                                setEditedData={setEditedData}
                                updateTicket={updateTicket}
                                sfdcCases={sfdcCases}
                                selectedCaseIndex={selectedCaseIndex}
                                setSelectedCaseIndex={setSelectedCaseIndex}
                                resetSearchStates={resetSearchStates}
                                ticketTasks={ticketTasks}
                                unifiedTasks={unifiedTasks}
                                addLogisticsTask={addLogisticsTask}
                                deleteLogisticsTask={deleteLogisticsTask}
                                showAutoCases={showAutoCases}
                                setShowAutoCases={setShowAutoCases}
                                handleUnlinkCase={handleUnlinkCase}
                            />

                            <InstructionsCard
                                ticket={ticket}
                                editedData={editedData}
                                setEditedData={setEditedData}
                                updateTicket={updateTicket}
                                currentUser={currentUser}
                            />

                            <HistoryPanel 
                                ticket={ticket} 
                                editedData={editedData} 
                                setEditedData={setEditedData} 
                                updateTicket={updateTicket} 
                                currentUser={currentUser} 
                            />
                        </div>

                        {/* Sidebar area */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                            <FinancialsSummary ticket={ticket} />
                            <ManagementStatusCard
                                editedData={editedData}
                                ticket={ticket}
                                editMode={editMode}
                                setEditedData={setEditedData}
                                updateTicket={updateTicket}
                            />

                            <ProcessChecklistCard
                                editedData={editedData}
                                ticket={ticket}
                                setEditedData={setEditedData}
                                updateTicket={updateTicket}
                            />

                            <DangerZoneCard
                                currentUser={currentUser}
                                handleDelete={handleDelete}
                            />
                        </div>
                    </div>
                </>
            )}

            {/* MODALS (Solo para Administradores — no renderizar para Conductores ni USER) */}
            {currentUser?.role !== 'Conductor' && currentUser?.role !== 'user' && <CaseConfigModal 
                ticket={ticket}
                editedData={editedData}
                setEditedData={setEditedData}
                handleUpdate={handleUpdate}
                selectedCaseIndex={selectedCaseIndex}
                setSelectedCaseIndex={setSelectedCaseIndex}
                handleAssetSearch={handleAssetSearch}
                assetSearchResult={assetSearchResult}
                isSmartSearchOpen={isSmartSearchOpen}
                setIsSmartSearchOpen={setIsSmartSearchOpen}
                serialQuery={serialQuery}
                setSerialQuery={setSerialQuery}
                setAssetSearchResult={setAssetSearchResult}
                assets={assets}
                consumables={consumables}
                yubikeys={yubikeys}
                users={users}
                setIsInventorySelectorOpen={setIsInventorySelectorOpen}
                isAssetModalOpen={isAssetModalOpen}
                setIsAssetModalOpen={setIsAssetModalOpen}
                handleCreateAsset={handleCreateAsset}
                newAsset={newAsset}
                setNewAsset={setNewAsset}
                verifyDeliveryModal={verifyDeliveryModal}
                setVerifyDeliveryModal={setVerifyDeliveryModal}
                unifiedTasks={unifiedTasks}
                deleteLogisticsTask={deleteLogisticsTask}
                handleUpdateTask={handleUpdateTask}
                updateAsset={updateAsset}
                updateConsumableStock={updateConsumableStock}
                currentUser={currentUser}
            />}
            
            {currentUser?.role !== 'Conductor' && currentUser?.role !== 'user' && <InventorySelectorModal
                isOpen={isInventorySelectorOpen}
                onClose={() => {
                    setIsInventorySelectorOpen(false);
                    setInventorySearchQuery('');
                }}
                inventorySearchQuery={inventorySearchQuery}
                setInventorySearchQuery={setInventorySearchQuery}
                assets={assets.filter(a => {
                    const ticketCountry = ticket?.logistics?.country;
                    return !ticketCountry || a.country === ticketCountry;
                })}
                task={(selectedCaseIndex !== null && unifiedTasks[selectedCaseIndex]) || null}
                onUpdateTask={handleUpdateTask}
            />}
        </div>
    );
}
