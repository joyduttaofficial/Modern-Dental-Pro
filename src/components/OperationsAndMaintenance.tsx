import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  ClinicBranch,
  ClinicEquipment,
  ClinicRoom,
  DentalChair,
  EquipmentCategory,
  EquipmentCondition,
  MaintenanceTicket,
  MaintenanceTicketStatus,
  ResourceAvailabilityStatus,
  RoomType,
  TechnicianProfile
} from '../types';
import {
  Armchair,
  Building2,
  CheckCircle2,
  AlertCircle,
  Plus,
  Wrench,
  DoorOpen,
  Users,
  X,
  AlertTriangle
} from 'lucide-react';
import { ModalPortal } from './ModalPortal';
import { formatBDT, getEffectivePermissions, getTodayLocalDate } from '../utils/clinicalBilling';

type OpsTab = 'tickets' | 'equipment' | 'roomsChairs' | 'technicians' | 'branches';

const EQUIP_CATEGORIES: EquipmentCategory[] = [
  'Dental Chair',
  'X-ray Machine',
  'Autoclave',
  'Air Compressor',
  'Suction System',
  'Ultrasonic Scaler',
  'Dental Handpiece',
  'Sterilization Equipment',
  'Computer & Printer',
  'Networking',
  'Air Conditioning',
  'Generator',
  'Other'
];

export const OperationsAndMaintenance: React.FC = () => {
  const {
    currentUser,
    branches,
    doctors,
    rooms,
    dentalChairs,
    equipment,
    technicians,
    maintenanceTickets,
    maintenanceExpenses,
    activeBranchId,
    saveBranch,
    saveRoom,
    saveDentalChair,
    saveEquipment,
    saveTechnician,
    createMaintenanceTicket,
    updateMaintenanceTicket
  } = useApp();

  const effPerms = getEffectivePermissions(currentUser);
  const canManageOps = effPerms.canManageEquipmentMaintenance;
  const canManageRooms = effPerms.canManageRoomsChairs;
  const canManageBranches = effPerms.canManageBranches;

  const [activeSubTab, setActiveSubTab] = useState<OpsTab>('tickets');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Modals
  const [isBranchModalOpen, setIsBranchModalOpen] = useState(false);
  const [branchForm, setBranchForm] = useState({
    id: '',
    branchCode: '',
    name: '',
    address: '',
    phone: '',
    email: '',
    isMain: false,
    isActive: true
  });

  const [isRoomModalOpen, setIsRoomModalOpen] = useState(false);
  const [roomForm, setRoomForm] = useState<{
    id: string;
    assetCode: string;
    name: string;
    roomType: RoomType;
    location: string;
    branchId: string;
    availabilityStatus: ResourceAvailabilityStatus;
    maintenanceNotes: string;
  }>({
    id: '',
    assetCode: '',
    name: '',
    roomType: 'Dental Treatment Room',
    location: 'Floor 1',
    branchId: activeBranchId !== 'all' ? activeBranchId : branches[0]?.id || 'branch_main',
    availabilityStatus: 'Available',
    maintenanceNotes: ''
  });

  const [isChairModalOpen, setIsChairModalOpen] = useState(false);
  const [chairForm, setChairForm] = useState<{
    id: string;
    assetCode: string;
    name: string;
    roomId: string;
    branchId: string;
    assignedDoctorId: string;
    availabilityStatus: ResourceAvailabilityStatus;
    maintenanceStatus: DentalChair['maintenanceStatus'];
    equipmentNotes: string;
  }>({
    id: '',
    assetCode: '',
    name: '',
    roomId: '',
    branchId: activeBranchId !== 'all' ? activeBranchId : branches[0]?.id || 'branch_main',
    assignedDoctorId: '',
    availabilityStatus: 'Available',
    maintenanceStatus: 'Operational',
    equipmentNotes: ''
  });

  const [isEquipModalOpen, setIsEquipModalOpen] = useState(false);
  const [equipForm, setEquipForm] = useState<{
    id: string;
    assetId: string;
    name: string;
    category: EquipmentCategory;
    brand: string;
    model: string;
    serialNumber: string;
    purchaseDate: string;
    purchaseCost: string;
    warrantyExpiryDate: string;
    supplierName: string;
    supplierPhone: string;
    branchId: string;
    roomId: string;
    chairId: string;
    condition: EquipmentCondition;
    maintenanceIntervalDays: string;
    nextServiceDate: string;
    blocksBookingWhenDown: boolean;
    notes: string;
  }>({
    id: '',
    assetId: '',
    name: '',
    category: 'Dental Chair',
    brand: '',
    model: '',
    serialNumber: '',
    purchaseDate: getTodayLocalDate(),
    purchaseCost: '0',
    warrantyExpiryDate: '',
    supplierName: '',
    supplierPhone: '',
    branchId: activeBranchId !== 'all' ? activeBranchId : branches[0]?.id || 'branch_main',
    roomId: '',
    chairId: '',
    condition: 'Good',
    maintenanceIntervalDays: '90',
    nextServiceDate: '',
    blocksBookingWhenDown: true,
    notes: ''
  });

  const [isTechModalOpen, setIsTechModalOpen] = useState(false);
  const [techForm, setTechForm] = useState({
    id: '',
    name: '',
    phone: '',
    email: '',
    specialty: 'Dental Chair & Compressor',
    companyName: '',
    isActive: true
  });

  const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);
  const [ticketForm, setTicketForm] = useState<{
    equipmentId: string;
    maintenanceType: MaintenanceTicket['maintenanceType'];
    priority: MaintenanceTicket['priority'];
    issueDescription: string;
    assignedTechnicianId: string;
    scheduledDate: string;
    takeEquipmentOffline: boolean;
  }>({
    equipmentId: '',
    maintenanceType: 'Repair',
    priority: 'High',
    issueDescription: '',
    assignedTechnicianId: '',
    scheduledDate: getTodayLocalDate(),
    takeEquipmentOffline: true
  });

  const [activeTicketUpdate, setActiveTicketUpdate] = useState<MaintenanceTicket | null>(null);
  const [ticketUpdateForm, setTicketUpdateForm] = useState<{
    status: MaintenanceTicketStatus;
    assignedTechnicianId: string;
    workNotes: string;
    sparePartsUsed: string;
    repairCost: string;
    downtimeHours: string;
    nextServiceDate: string;
  }>({
    status: 'In Progress',
    assignedTechnicianId: '',
    workNotes: '',
    sparePartsUsed: '',
    repairCost: '0',
    downtimeHours: '0',
    nextServiceDate: ''
  });

  const showMsg = (type: 'success' | 'error', msg: string) => {
    setNotice({ type, msg });
    setTimeout(() => setNotice(null), 4000);
  };

  const today = getTodayLocalDate();
  const filteredRooms = useMemo(
    () => rooms.filter((r) => activeBranchId === 'all' || r.branchId === activeBranchId),
    [rooms, activeBranchId]
  );
  const filteredChairs = useMemo(
    () => dentalChairs.filter((c) => activeBranchId === 'all' || c.branchId === activeBranchId),
    [dentalChairs, activeBranchId]
  );
  const filteredEquip = useMemo(
    () => equipment.filter((e) => activeBranchId === 'all' || e.branchId === activeBranchId),
    [equipment, activeBranchId]
  );
  const filteredTickets = useMemo(
    () => maintenanceTickets.filter((t) => activeBranchId === 'all' || t.branchId === activeBranchId),
    [maintenanceTickets, activeBranchId]
  );

  const openTicketCount = filteredTickets.filter(
    (t) => t.status !== 'Completed' && t.status !== 'Cancelled'
  ).length;
  const totalRepairExpense = maintenanceExpenses
    .filter((e) => activeBranchId === 'all' || e.branchId === activeBranchId)
    .reduce((s, e) => s + (e.amount || 0), 0);
  const downEquipCount = filteredEquip.filter(
    (e) => e.condition === 'Under Maintenance' || e.condition === 'Out of Service'
  ).length;

  return (
    <div className="space-y-6 font-sans">
      {/* Header & Summary */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <Wrench className="w-5 h-5 text-blue-600" />
              <span>Clinic Operations, Rooms, Equipment & Maintenance</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Manage multi-branch rooms, dental chairs, biomedical equipment assets, and 8-step repair tickets
            </p>
          </div>
          {notice && (
            <div
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border ${
                notice.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}
            >
              {notice.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{notice.msg}</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
            <span className="text-[10px] font-bold uppercase text-slate-500 block">Rooms & Chairs</span>
            <p className="text-xl font-black text-slate-800 mt-1 tabular-nums">
              {filteredRooms.length} / {filteredChairs.length}
            </p>
          </div>
          <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-3.5">
            <span className="text-[10px] font-bold uppercase text-blue-700 block">Equipment Assets</span>
            <p className="text-xl font-black text-blue-900 mt-1 tabular-nums">{filteredEquip.length}</p>
          </div>
          <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-3.5">
            <span className="text-[10px] font-bold uppercase text-amber-800 block">Open Tickets / Down</span>
            <p className="text-xl font-black text-amber-900 mt-1 tabular-nums">
              {openTicketCount} / {downEquipCount}
            </p>
          </div>
          <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-3.5">
            <span className="text-[10px] font-bold uppercase text-emerald-800 block">Maintenance Cost</span>
            <p className="text-xl font-black text-emerald-900 mt-1 tabular-nums">
              {formatBDT(totalRepairExpense)}
            </p>
          </div>
        </div>

        {/* Sub-navigation */}
        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-4">
          {(
            [
              { id: 'tickets', label: `Maintenance Tickets (${filteredTickets.length})`, icon: Wrench },
              { id: 'equipment', label: `Equipment Registry (${filteredEquip.length})`, icon: Armchair },
              { id: 'roomsChairs', label: `Rooms & Chairs (${filteredRooms.length}/${filteredChairs.length})`, icon: DoorOpen },
              { id: 'technicians', label: `Technicians (${technicians.length})`, icon: Users },
              { id: 'branches', label: `Branches (${branches.length})`, icon: Building2 }
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition ${
                  activeSubTab === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: MAINTENANCE TICKETS */}
      {activeSubTab === 'tickets' && (
        <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <h3 className="text-sm font-extrabold text-slate-800">Maintenance & Repair Tickets</h3>
            {canManageOps && filteredEquip.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setTicketForm({
                    equipmentId: filteredEquip[0]?.id || '',
                    maintenanceType: 'Repair',
                    priority: 'High',
                    issueDescription: '',
                    assignedTechnicianId: technicians[0]?.id || '',
                    scheduledDate: today,
                    takeEquipmentOffline: true
                  });
                  setIsTicketModalOpen(true);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Log Maintenance Ticket</span>
              </button>
            )}
          </div>

          {filteredTickets.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center border border-dashed border-slate-200 rounded-2xl">
              No maintenance tickets recorded. Add equipment assets first to log repair or preventive tickets.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-left border-collapse text-xs min-w-[820px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                    <th className="px-4 py-3">Ticket #</th>
                    <th className="px-4 py-3">Equipment / Asset</th>
                    <th className="px-4 py-3">Issue & Type</th>
                    <th className="px-4 py-3">Technician</th>
                    <th className="px-4 py-3">Priority & Status</th>
                    <th className="px-4 py-3 text-right">Repair Cost</th>
                    {canManageOps && <th className="px-4 py-3 text-right">Workflow</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTickets.map((tk) => (
                    <tr key={tk.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-bold text-blue-700">{tk.ticketNumber}</td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-800">{tk.equipmentName}</div>
                        <div className="text-[10px] font-mono text-slate-500">{tk.assetId}</div>
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <div className="font-semibold text-slate-700">{tk.issueDescription}</div>
                        <div className="text-[10px] text-slate-400">{tk.maintenanceType} · {tk.scheduledDate}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700 font-semibold">
                        {tk.assignedTechnicianName || 'Unassigned'}
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-bold text-[10px] mr-1">
                          {tk.priority}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                            tk.status === 'Completed'
                              ? 'bg-emerald-50 text-emerald-700'
                              : tk.status === 'Cancelled'
                              ? 'bg-slate-100 text-slate-500'
                              : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          {tk.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums">{formatBDT(tk.repairCost || 0)}</td>
                      {canManageOps && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTicketUpdate(tk);
                              setTicketUpdateForm({
                                status: tk.status === 'Reported' ? 'Assigned' : tk.status === 'Assigned' ? 'In Progress' : 'Completed',
                                assignedTechnicianId: tk.assignedTechnicianId || '',
                                workNotes: tk.workNotes || '',
                                sparePartsUsed: tk.sparePartsUsed || '',
                                repairCost: String(tk.repairCost || 0),
                                downtimeHours: String(tk.downtimeHours || 0),
                                nextServiceDate: tk.nextServiceDate || ''
                              });
                            }}
                            className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                          >
                            Update Status
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: EQUIPMENT REGISTRY */}
      {activeSubTab === 'equipment' && (
        <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <h3 className="text-sm font-extrabold text-slate-800">Biomedical Equipment & Clinic Assets</h3>
            {canManageOps && (
              <button
                type="button"
                onClick={() => {
                  setEquipForm({
                    id: '',
                    assetId: '',
                    name: '',
                    category: 'Dental Chair',
                    brand: '',
                    model: '',
                    serialNumber: '',
                    purchaseDate: today,
                    purchaseCost: '0',
                    warrantyExpiryDate: '',
                    supplierName: '',
                    supplierPhone: '',
                    branchId: activeBranchId !== 'all' ? activeBranchId : branches[0]?.id || 'branch_main',
                    roomId: '',
                    chairId: '',
                    condition: 'Good',
                    maintenanceIntervalDays: '90',
                    nextServiceDate: '',
                    blocksBookingWhenDown: true,
                    notes: ''
                  });
                  setIsEquipModalOpen(true);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Equipment</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredEquip.map((eq) => {
              const serviceDue = eq.nextServiceDate && eq.nextServiceDate <= today;
              const warrantyExpired = eq.warrantyExpiryDate && eq.warrantyExpiryDate <= today;
              return (
                <div key={eq.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5 text-xs">
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <span className="text-[10px] font-mono font-bold text-blue-700">{eq.assetId}</span>
                      <h4 className="font-extrabold text-slate-900 text-sm">{eq.name}</h4>
                      <p className="text-[11px] text-slate-500">
                        {eq.category} · {eq.brand} {eq.model}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                        eq.condition === 'Under Maintenance' || eq.condition === 'Out of Service'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {eq.condition}
                    </span>
                  </div>

                  <div className="text-[11px] text-slate-600 space-y-0.5">
                    <div>Serial: {eq.serialNumber || 'N/A'}</div>
                    <div>Location: {eq.roomName || 'Clinic General'}</div>
                    {eq.nextServiceDate && (
                      <div className={serviceDue ? 'text-rose-700 font-bold' : ''}>
                        Next Service: {eq.nextServiceDate} {serviceDue ? '(OVERDUE)' : ''}
                      </div>
                    )}
                    {eq.warrantyExpiryDate && (
                      <div className={warrantyExpired ? 'text-amber-700 font-bold' : ''}>
                        Warranty Ends: {eq.warrantyExpiryDate}
                      </div>
                    )}
                  </div>

                  {canManageOps && (
                    <div className="flex justify-between pt-2 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={() => {
                          setEquipForm({
                            id: eq.id,
                            assetId: eq.assetId,
                            name: eq.name,
                            category: eq.category,
                            brand: eq.brand,
                            model: eq.model,
                            serialNumber: eq.serialNumber,
                            purchaseDate: eq.purchaseDate,
                            purchaseCost: String(eq.purchaseCost || 0),
                            warrantyExpiryDate: eq.warrantyExpiryDate || '',
                            supplierName: eq.supplierName || '',
                            supplierPhone: eq.supplierPhone || '',
                            branchId: eq.branchId,
                            roomId: eq.roomId || '',
                            chairId: eq.chairId || '',
                            condition: eq.condition,
                            maintenanceIntervalDays: String(eq.maintenanceIntervalDays || 90),
                            nextServiceDate: eq.nextServiceDate || '',
                            blocksBookingWhenDown: eq.blocksBookingWhenDown,
                            notes: eq.notes || ''
                          });
                          setIsEquipModalOpen(true);
                        }}
                        className="text-blue-700 font-bold hover:underline cursor-pointer"
                      >
                        Edit Asset
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTicketForm({
                            equipmentId: eq.id,
                            maintenanceType: 'Repair',
                            priority: 'High',
                            issueDescription: '',
                            assignedTechnicianId: technicians[0]?.id || '',
                            scheduledDate: today,
                            takeEquipmentOffline: true
                          });
                          setIsTicketModalOpen(true);
                        }}
                        className="text-amber-700 font-bold hover:underline cursor-pointer"
                      >
                        + Report Fault
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: ROOMS & DENTAL CHAIRS */}
      {activeSubTab === 'roomsChairs' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Rooms */}
          <div className="bg-white border border-slate-200 rounded-3xl p-5 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-extrabold text-slate-800">Clinic Rooms</h3>
              {canManageRooms && (
                <button
                  type="button"
                  onClick={() => {
                    setRoomForm({
                      id: '',
                      assetCode: '',
                      name: '',
                      roomType: 'Dental Treatment Room',
                      location: 'Floor 1',
                      branchId: activeBranchId !== 'all' ? activeBranchId : branches[0]?.id || 'branch_main',
                      availabilityStatus: 'Available',
                      maintenanceNotes: ''
                    });
                    setIsRoomModalOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
                >
                  + Add Room
                </button>
              )}
            </div>
            <div className="space-y-2.5">
              {filteredRooms.map((r) => (
                <div key={r.id} className="p-3 rounded-2xl border border-slate-200 bg-slate-50 flex justify-between items-center text-xs">
                  <div>
                    <div className="font-bold text-slate-800">
                      <span className="font-mono text-blue-700 mr-1.5">{r.assetCode}</span>
                      {r.name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {r.roomType} · {r.location}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        r.availabilityStatus === 'Available'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {r.availabilityStatus}
                    </span>
                    {canManageRooms && (
                      <button
                        type="button"
                        onClick={() => {
                          setRoomForm({
                            id: r.id,
                            assetCode: r.assetCode,
                            name: r.name,
                            roomType: r.roomType,
                            location: r.location,
                            branchId: r.branchId,
                            availabilityStatus: r.availabilityStatus,
                            maintenanceNotes: r.maintenanceNotes || ''
                          });
                          setIsRoomModalOpen(true);
                        }}
                        className="text-blue-700 font-bold cursor-pointer"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Dental Chairs */}
          <div className="bg-white border border-slate-200 rounded-3xl p-5 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-extrabold text-slate-800">Dental Chairs</h3>
              {canManageRooms && (
                <button
                  type="button"
                  onClick={() => {
                    setChairForm({
                      id: '',
                      assetCode: '',
                      name: '',
                      roomId: filteredRooms[0]?.id || '',
                      branchId: activeBranchId !== 'all' ? activeBranchId : branches[0]?.id || 'branch_main',
                      assignedDoctorId: '',
                      availabilityStatus: 'Available',
                      maintenanceStatus: 'Operational',
                      equipmentNotes: ''
                    });
                    setIsChairModalOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-teal-600 text-white text-xs font-bold cursor-pointer"
                >
                  + Add Chair
                </button>
              )}
            </div>
            <div className="space-y-2.5">
              {filteredChairs.map((c) => (
                <div key={c.id} className="p-3 rounded-2xl border border-slate-200 bg-slate-50 flex justify-between items-center text-xs">
                  <div>
                    <div className="font-bold text-slate-800">
                      <span className="font-mono text-teal-700 mr-1.5">{c.assetCode}</span>
                      {c.name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {c.roomName || 'Unassigned Room'}
                      {c.assignedDoctorName ? ` · Dr. ${c.assignedDoctorName.replace(/^Dr\.\s*/i, '')}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        c.availabilityStatus === 'Available'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {c.availabilityStatus}
                    </span>
                    {canManageRooms && (
                      <button
                        type="button"
                        onClick={() => {
                          setChairForm({
                            id: c.id,
                            assetCode: c.assetCode,
                            name: c.name,
                            roomId: c.roomId,
                            branchId: c.branchId,
                            assignedDoctorId: c.assignedDoctorId || '',
                            availabilityStatus: c.availabilityStatus,
                            maintenanceStatus: c.maintenanceStatus,
                            equipmentNotes: c.equipmentNotes || ''
                          });
                          setIsChairModalOpen(true);
                        }}
                        className="text-blue-700 font-bold cursor-pointer"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: TECHNICIANS */}
      {activeSubTab === 'technicians' && (
        <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-extrabold text-slate-800">Biomedical Engineers & Technicians</h3>
            {canManageOps && (
              <button
                type="button"
                onClick={() => {
                  setTechForm({
                    id: '',
                    name: '',
                    phone: '',
                    email: '',
                    specialty: 'Dental Chair & Compressor',
                    companyName: '',
                    isActive: true
                  });
                  setIsTechModalOpen(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
              >
                + Add Technician
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {technicians.map((tk) => (
              <div key={tk.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50 text-xs space-y-1.5">
                <div className="font-extrabold text-slate-900">{tk.name}</div>
                <div className="text-slate-600">{tk.specialty}</div>
                <div className="font-mono text-slate-700">{tk.phone}</div>
                {tk.companyName && <div className="text-slate-500">{tk.companyName}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: BRANCHES */}
      {activeSubTab === 'branches' && (
        <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-extrabold text-slate-800">Clinic Branches</h3>
            {canManageBranches && (
              <button
                type="button"
                onClick={() => {
                  setBranchForm({
                    id: '',
                    branchCode: '',
                    name: '',
                    address: '',
                    phone: '',
                    email: '',
                    isMain: false,
                    isActive: true
                  });
                  setIsBranchModalOpen(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
              >
                + Add Branch
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {branches.map((b) => (
              <div key={b.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50 text-xs space-y-1.5">
                <div className="flex justify-between items-center">
                  <span className="font-mono font-bold text-blue-700">{b.branchCode}</span>
                  {b.isMain && (
                    <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold text-[10px]">
                      Main Clinic
                    </span>
                  )}
                </div>
                <div className="font-extrabold text-slate-900 text-sm">{b.name}</div>
                <div className="text-slate-600">{b.address || 'Address not set'}</div>
                <div className="font-mono text-slate-700">{b.phone}</div>
                {canManageBranches && (
                  <button
                    type="button"
                    onClick={() => {
                      setBranchForm({
                        id: b.id,
                        branchCode: b.branchCode,
                        name: b.name,
                        address: b.address,
                        phone: b.phone,
                        email: b.email || '',
                        isMain: Boolean(b.isMain),
                        isActive: b.isActive
                      });
                      setIsBranchModalOpen(true);
                    }}
                    className="text-blue-700 font-bold hover:underline cursor-pointer pt-1"
                  >
                    Edit Branch
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODALS */}
      {isBranchModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setIsBranchModalOpen(false)}>
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  await saveBranch(branchForm);
                  setIsBranchModalOpen(false);
                  showMsg('success', 'Branch saved successfully.');
                } catch (err: any) {
                  showMsg('error', err?.message || 'Could not save branch.');
                } finally {
                  setBusy(false);
                }
              }}
              className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 text-xs"
            >
              <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                <h4 className="font-extrabold text-sm text-slate-800">Clinic Branch</h4>
                <button type="button" onClick={() => setIsBranchModalOpen(false)}><X className="w-4 h-4" /></button>
              </div>
              <input required placeholder="Branch Code (e.g. BR-DHANMONDI)" value={branchForm.branchCode} onChange={(e) => setBranchForm({ ...branchForm, branchCode: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
              <input required placeholder="Branch Name *" value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
              <input placeholder="Address" value={branchForm.address} onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
              <input placeholder="Phone" value={branchForm.phone} onChange={(e) => setBranchForm({ ...branchForm, phone: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
              <button disabled={busy} type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white font-bold cursor-pointer">Save Branch</button>
            </form>
          </div>
        </ModalPortal>
      )}

      {isRoomModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setIsRoomModalOpen(false)}>
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  await saveRoom(roomForm);
                  setIsRoomModalOpen(false);
                  showMsg('success', 'Room saved.');
                } catch (err: any) {
                  showMsg('error', err?.message || 'Error saving room.');
                } finally {
                  setBusy(false);
                }
              }}
              className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 text-xs"
            >
              <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                <h4 className="font-extrabold text-sm text-slate-800">Clinic Room</h4>
                <button type="button" onClick={() => setIsRoomModalOpen(false)}><X className="w-4 h-4" /></button>
              </div>
              <input required placeholder="Room Name * (e.g. Suite 101)" value={roomForm.name} onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
              <select value={roomForm.roomType} onChange={(e) => setRoomForm({ ...roomForm, roomType: e.target.value as RoomType })} className="w-full border border-slate-200 rounded-xl px-3 py-2">
                {(['Consultation Room', 'Dental Treatment Room', 'X-ray Room', 'Sterilization Area', 'Laboratory Area'] as RoomType[]).map((rt) => <option key={rt} value={rt}>{rt}</option>)}
              </select>
              <select value={roomForm.branchId} onChange={(e) => setRoomForm({ ...roomForm, branchId: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2">
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <select value={roomForm.availabilityStatus} onChange={(e) => setRoomForm({ ...roomForm, availabilityStatus: e.target.value as ResourceAvailabilityStatus })} className="w-full border border-slate-200 rounded-xl px-3 py-2">
                {(['Available', 'Occupied', 'Reserved', 'Under Maintenance'] as ResourceAvailabilityStatus[]).map((st) => <option key={st} value={st}>{st}</option>)}
              </select>
              <input placeholder="Floor / Wing" value={roomForm.location} onChange={(e) => setRoomForm({ ...roomForm, location: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
              <button disabled={busy} type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white font-bold cursor-pointer">Save Room</button>
            </form>
          </div>
        </ModalPortal>
      )}

      {isChairModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setIsChairModalOpen(false)}>
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  const rm = rooms.find((r) => r.id === chairForm.roomId);
                  const dc = doctors.find((d) => d.id === chairForm.assignedDoctorId);
                  await saveDentalChair({
                    ...chairForm,
                    roomName: rm?.name || 'General Suite',
                    assignedDoctorName: dc?.fullName || ''
                  });
                  setIsChairModalOpen(false);
                  showMsg('success', 'Dental Chair saved.');
                } catch (err: any) {
                  showMsg('error', err?.message || 'Error saving chair.');
                } finally {
                  setBusy(false);
                }
              }}
              className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 text-xs"
            >
              <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                <h4 className="font-extrabold text-sm text-slate-800">Dental Chair</h4>
                <button type="button" onClick={() => setIsChairModalOpen(false)}><X className="w-4 h-4" /></button>
              </div>
              <input required placeholder="Chair Name * (e.g. Chair A)" value={chairForm.name} onChange={(e) => setChairForm({ ...chairForm, name: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
              <select value={chairForm.branchId} onChange={(e) => setChairForm({ ...chairForm, branchId: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2">
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <select value={chairForm.roomId} onChange={(e) => setChairForm({ ...chairForm, roomId: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2">
                <option value="">-- Select Room --</option>
                {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
              <select value={chairForm.assignedDoctorId} onChange={(e) => setChairForm({ ...chairForm, assignedDoctorId: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2">
                <option value="">-- Unassigned Doctor --</option>
                {doctors.map((d) => <option key={d.id} value={d.id}>Dr. {d.fullName}</option>)}
              </select>
              <select value={chairForm.availabilityStatus} onChange={(e) => setChairForm({ ...chairForm, availabilityStatus: e.target.value as ResourceAvailabilityStatus })} className="w-full border border-slate-200 rounded-xl px-3 py-2">
                {(['Available', 'Occupied', 'Reserved', 'Under Maintenance'] as ResourceAvailabilityStatus[]).map((st) => <option key={st} value={st}>{st}</option>)}
              </select>
              <button disabled={busy} type="submit" className="w-full py-2.5 rounded-xl bg-teal-600 text-white font-bold cursor-pointer">Save Dental Chair</button>
            </form>
          </div>
        </ModalPortal>
      )}

      {isEquipModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto" onClick={() => setIsEquipModalOpen(false)}>
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  const rm = rooms.find((r) => r.id === equipForm.roomId);
                  await saveEquipment({
                    id: equipForm.id || undefined,
                    assetId: equipForm.assetId,
                    name: equipForm.name,
                    category: equipForm.category,
                    brand: equipForm.brand,
                    model: equipForm.model,
                    serialNumber: equipForm.serialNumber,
                    purchaseDate: equipForm.purchaseDate,
                    purchaseCost: Number(equipForm.purchaseCost || 0),
                    warrantyExpiryDate: equipForm.warrantyExpiryDate,
                    supplierName: equipForm.supplierName,
                    supplierPhone: equipForm.supplierPhone,
                    branchId: equipForm.branchId,
                    roomId: equipForm.roomId,
                    roomName: rm?.name || '',
                    chairId: equipForm.chairId,
                    condition: equipForm.condition,
                    maintenanceIntervalDays: Number(equipForm.maintenanceIntervalDays || 90),
                    nextServiceDate: equipForm.nextServiceDate,
                    blocksBookingWhenDown: equipForm.blocksBookingWhenDown,
                    notes: equipForm.notes
                  });
                  setIsEquipModalOpen(false);
                  showMsg('success', 'Equipment saved.');
                } catch (err: any) {
                  showMsg('error', err?.message || 'Error saving equipment.');
                } finally {
                  setBusy(false);
                }
              }}
              className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-3 text-xs my-auto"
            >
              <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                <h4 className="font-extrabold text-sm text-slate-800">Equipment Asset</h4>
                <button type="button" onClick={() => setIsEquipModalOpen(false)}><X className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <input required placeholder="Equipment Name *" value={equipForm.name} onChange={(e) => setEquipForm({ ...equipForm, name: e.target.value })} className="border border-slate-200 rounded-xl px-3 py-2" />
                <select value={equipForm.category} onChange={(e) => setEquipForm({ ...equipForm, category: e.target.value as EquipmentCategory })} className="border border-slate-200 rounded-xl px-3 py-2">
                  {EQUIP_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <input placeholder="Brand" value={equipForm.brand} onChange={(e) => setEquipForm({ ...equipForm, brand: e.target.value })} className="border border-slate-200 rounded-xl px-3 py-2" />
                <input placeholder="Model / Serial" value={equipForm.serialNumber} onChange={(e) => setEquipForm({ ...equipForm, serialNumber: e.target.value })} className="border border-slate-200 rounded-xl px-3 py-2" />
                <select value={equipForm.branchId} onChange={(e) => setEquipForm({ ...equipForm, branchId: e.target.value })} className="border border-slate-200 rounded-xl px-3 py-2">
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
                <select value={equipForm.chairId} onChange={(e) => setEquipForm({ ...equipForm, chairId: e.target.value })} className="border border-slate-200 rounded-xl px-3 py-2">
                  <option value="">-- Linked Dental Chair --</option>
                  {dentalChairs.map((ch) => <option key={ch.id} value={ch.id}>{ch.name}</option>)}
                </select>
                <div>
                  <label className="text-[10px] font-bold text-slate-400">Next Service Date</label>
                  <input type="date" value={equipForm.nextServiceDate} onChange={(e) => setEquipForm({ ...equipForm, nextServiceDate: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-1.5" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400">Warranty Expiry</label>
                  <input type="date" value={equipForm.warrantyExpiryDate} onChange={(e) => setEquipForm({ ...equipForm, warrantyExpiryDate: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-1.5" />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input type="checkbox" checked={equipForm.blocksBookingWhenDown} onChange={(e) => setEquipForm({ ...equipForm, blocksBookingWhenDown: e.target.checked })} />
                <span>Automatically block linked chair appointments when Under Maintenance</span>
              </label>
              <button disabled={busy} type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white font-bold cursor-pointer">Save Equipment</button>
            </form>
          </div>
        </ModalPortal>
      )}

      {isTechModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setIsTechModalOpen(false)}>
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  await saveTechnician(techForm);
                  setIsTechModalOpen(false);
                  showMsg('success', 'Technician saved.');
                } catch (err: any) {
                  showMsg('error', err?.message || 'Error saving technician.');
                } finally {
                  setBusy(false);
                }
              }}
              className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 text-xs"
            >
              <h4 className="font-extrabold text-sm text-slate-800">Add Technician</h4>
              <input required placeholder="Technician Name *" value={techForm.name} onChange={(e) => setTechForm({ ...techForm, name: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
              <input required placeholder="Phone *" value={techForm.phone} onChange={(e) => setTechForm({ ...techForm, phone: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
              <input placeholder="Specialty" value={techForm.specialty} onChange={(e) => setTechForm({ ...techForm, specialty: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
              <input placeholder="Vendor / Company" value={techForm.companyName} onChange={(e) => setTechForm({ ...techForm, companyName: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
              <button disabled={busy} type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white font-bold cursor-pointer">Save Technician</button>
            </form>
          </div>
        </ModalPortal>
      )}

      {isTicketModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setIsTicketModalOpen(false)}>
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={async (e) => {
                e.preventDefault();
                const eq = equipment.find((x) => x.id === ticketForm.equipmentId);
                if (!eq) return;
                const tech = technicians.find((t) => t.id === ticketForm.assignedTechnicianId);
                setBusy(true);
                try {
                  await createMaintenanceTicket({
                    equipment: eq,
                    maintenanceType: ticketForm.maintenanceType,
                    priority: ticketForm.priority,
                    issueDescription: ticketForm.issueDescription,
                    assignedTechnicianId: tech?.id,
                    assignedTechnicianName: tech?.name,
                    scheduledDate: ticketForm.scheduledDate,
                    takeEquipmentOffline: ticketForm.takeEquipmentOffline
                  });
                  setIsTicketModalOpen(false);
                  showMsg('success', 'Maintenance ticket logged.');
                } catch (err: any) {
                  showMsg('error', err?.message || 'Error creating ticket.');
                } finally {
                  setBusy(false);
                }
              }}
              className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 text-xs"
            >
              <h4 className="font-extrabold text-sm text-slate-800">Log Maintenance Ticket</h4>
              <select value={ticketForm.equipmentId} onChange={(e) => setTicketForm({ ...ticketForm, equipmentId: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2">
                {equipment.map((eq) => <option key={eq.id} value={eq.id}>{eq.assetId} — {eq.name}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select value={ticketForm.maintenanceType} onChange={(e) => setTicketForm({ ...ticketForm, maintenanceType: e.target.value as any })} className="border border-slate-200 rounded-xl px-3 py-2">
                  <option value="Repair">Repair</option>
                  <option value="Emergency Repair">Emergency Repair</option>
                  <option value="Preventive">Preventive</option>
                  <option value="Routine Inspection">Routine Inspection</option>
                </select>
                <select value={ticketForm.priority} onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value as any })} className="border border-slate-200 rounded-xl px-3 py-2">
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Critical">Critical</option>
                </select>
              </div>
              <textarea required rows={2} placeholder="Issue / fault description *" value={ticketForm.issueDescription} onChange={(e) => setTicketForm({ ...ticketForm, issueDescription: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
              <select value={ticketForm.assignedTechnicianId} onChange={(e) => setTicketForm({ ...ticketForm, assignedTechnicianId: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2">
                <option value="">-- Assign Technician Later --</option>
                {technicians.map((tk) => <option key={tk.id} value={tk.id}>{tk.name} ({tk.specialty})</option>)}
              </select>
              <label className="inline-flex items-center gap-2 font-bold text-rose-700 cursor-pointer">
                <input type="checkbox" checked={ticketForm.takeEquipmentOffline} onChange={(e) => setTicketForm({ ...ticketForm, takeEquipmentOffline: e.target.checked })} />
                <span>Take equipment & linked dental chair offline immediately</span>
              </label>
              <button disabled={busy} type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white font-bold cursor-pointer">Submit Ticket</button>
            </form>
          </div>
        </ModalPortal>
      )}

      {activeTicketUpdate && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setActiveTicketUpdate(null)}>
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={async (e) => {
                e.preventDefault();
                const tech = technicians.find((t) => t.id === ticketUpdateForm.assignedTechnicianId);
                setBusy(true);
                try {
                  await updateMaintenanceTicket(activeTicketUpdate, {
                    status: ticketUpdateForm.status,
                    assignedTechnicianId: tech?.id || activeTicketUpdate.assignedTechnicianId,
                    assignedTechnicianName: tech?.name || activeTicketUpdate.assignedTechnicianName,
                    workNotes: ticketUpdateForm.workNotes,
                    sparePartsUsed: ticketUpdateForm.sparePartsUsed,
                    repairCost: Number(ticketUpdateForm.repairCost || 0),
                    downtimeHours: Number(ticketUpdateForm.downtimeHours || 0),
                    nextServiceDate: ticketUpdateForm.nextServiceDate
                  });
                  setActiveTicketUpdate(null);
                  showMsg('success', 'Ticket updated.');
                } catch (err: any) {
                  showMsg('error', err?.message || 'Error updating ticket.');
                } finally {
                  setBusy(false);
                }
              }}
              className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 text-xs"
            >
              <h4 className="font-extrabold text-sm text-slate-800">
                Update {activeTicketUpdate.ticketNumber} ({activeTicketUpdate.equipmentName})
              </h4>
              <select value={ticketUpdateForm.status} onChange={(e) => setTicketUpdateForm({ ...ticketUpdateForm, status: e.target.value as MaintenanceTicketStatus })} className="w-full border border-slate-200 rounded-xl px-3 py-2 font-bold">
                {(['Reported', 'Assigned', 'In Progress', 'Awaiting Verification', 'Completed', 'Cancelled'] as MaintenanceTicketStatus[]).map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
              <input placeholder="Spare parts replaced" value={ticketUpdateForm.sparePartsUsed} onChange={(e) => setTicketUpdateForm({ ...ticketUpdateForm, sparePartsUsed: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-slate-400">Repair Cost (৳)</label>
                  <input type="number" min="0" value={ticketUpdateForm.repairCost} onChange={(e) => setTicketUpdateForm({ ...ticketUpdateForm, repairCost: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400">Downtime (Hrs)</label>
                  <input type="number" min="0" value={ticketUpdateForm.downtimeHours} onChange={(e) => setTicketUpdateForm({ ...ticketUpdateForm, downtimeHours: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
                </div>
              </div>
              <textarea rows={2} placeholder="Technician work notes..." value={ticketUpdateForm.workNotes} onChange={(e) => setTicketUpdateForm({ ...ticketUpdateForm, workNotes: e.target.value })} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
              <button disabled={busy} type="submit" className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer">
                Save Ticket Update
              </button>
            </form>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
