import {
  collection,
  doc,
  runTransaction,
  getDocs,
  query,
  where,
  Transaction as FirestoreTransaction,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  AuditActionType,
  ClinicalTreatmentLog,
  ClinicalTreatmentStatus,
  DoctorCommissionLedger,
  DoctorCommissionRule,
  DoctorProfile,
  FeeAdjustment,
  FeeWaiver,
  Invoice,
  InvoiceItem,
  Payment,
  PaymentAuditLog,
  PaymentMethod,
  PaymentVerification,
  Refund,
  TreatmentAmendmentEntry,
  TreatmentFee,
  TreatmentLogAttachment,
  UserProfile,
} from '../types';
import {
  computeFeeFinancials,
  fromPaisa,
  generateDocCode,
  getEffectivePermissions,
  getTodayLocalDate,
  normalizeTxRefKey,
  toPaisa,
} from './clinicalBilling';
import { computeDoctorCommissionBreakdown } from './operationsService';
import { handleFirestoreError, OperationType } from './firestoreError';

function createClientId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

async function logUnauthorizedAttempt(
  actor: UserProfile | null,
  actionDescription: string,
  entityType: string,
  entityId: string
): Promise<void> {
  try {
    const auditId = createClientId('audit');
    const logRef = doc(db, 'payment_audit_logs', auditId);
    const entry: Omit<PaymentAuditLog, 'id'> = {
      actionType: 'UNAUTHORIZED_ATTEMPT',
      entityType,
      entityId,
      actorId: actor?.uid || 'unknown',
      actorName: actor?.name || 'Unknown User',
      actorRole: actor?.role || 'unknown',
      details: `Unauthorized attempt blocked: ${actionDescription}`,
      timestamp: new Date().toISOString(),
    };
    await runTransaction(db, async (tx) => {
      tx.set(logRef, entry);
    });
  } catch (e) {
    console.warn('Could not write unauthorized attempt audit log:', e);
  }
}

function appendAuditInTx(
  tx: FirestoreTransaction,
  params: Omit<PaymentAuditLog, 'id' | 'timestamp'>
): string {
  const auditId = createClientId('audit');
  const auditRef = doc(db, 'payment_audit_logs', auditId);
  const payload: Omit<PaymentAuditLog, 'id'> = {
    ...params,
    timestamp: new Date().toISOString(),
  };
  tx.set(auditRef, payload);
  return auditId;
}

export interface CreateClinicalLogInput {
  patientId: string;
  patientName: string;
  patientPhone?: string;
  treatmentDate: string;
  appointmentId?: string;
  appointmentRef?: string;
  dentistId: string;
  dentistName: string;
  assistantId?: string;
  assistantName?: string;
  toothNumbers: string[];
  treatmentCategory: string;
  treatmentName: string;
  clinicalDiagnosis?: string;
  toothCondition?: string;
  treatmentProcedure?: string;
  materialsUsed?: string;
  anesthesiaDetails?: string;
  clinicalObservations?: string;
  treatmentNotes?: string;
  postTreatmentInstructions?: string;
  followUpDate?: string;
  treatmentStatus: ClinicalTreatmentStatus;
  approveWithSignature?: boolean;
  signatureText?: string;
  // Optional immediate billing linkage
  totalFee?: number;
  discount?: number;
  discountReason?: string;
  dueDate?: string;
  createInvoice?: boolean;
}

export async function createClinicalTreatmentLogTx(
  actor: UserProfile | null,
  input: CreateClinicalLogInput
): Promise<{ logId: string; feeId?: string; invoiceId?: string }> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManageTreatments && !perms.canManagePatients)) {
    await logUnauthorizedAttempt(actor, 'Create clinical treatment log', 'clinical_treatment_logs', 'new');
    throw new Error('Permission denied: You are not authorized to create clinical treatment logs.');
  }

  const nowIso = new Date().toISOString();
  const logId = createClientId('tlog');
  const logNumber = generateDocCode('TL');
  const shouldCreateFee = (input.totalFee ?? 0) > 0;
  const feeId = shouldCreateFee ? createClientId('fee') : undefined;
  const invoiceId = shouldCreateFee && input.createInvoice ? createClientId('inv') : undefined;
  const invoiceNumber = invoiceId ? generateDocCode('INV') : undefined;

  const isDoctorOrAdmin = actor.role === 'doctor' || actor.role === 'admin' || actor.role === 'clinic_admin';
  const approved = Boolean(input.approveWithSignature && isDoctorOrAdmin);

  const logDoc: Omit<ClinicalTreatmentLog, 'id'> = {
    logNumber,
    patientId: input.patientId,
    patientName: input.patientName,
    patientPhone: input.patientPhone || '',
    treatmentDate: input.treatmentDate || getTodayLocalDate(),
    appointmentId: input.appointmentId || '',
    appointmentRef: input.appointmentRef || '',
    dentistId: input.dentistId,
    dentistName: input.dentistName,
    assistantId: input.assistantId || '',
    assistantName: input.assistantName || '',
    toothNumbers: input.toothNumbers,
    toothNumberDisplay: input.toothNumbers.join(', '),
    treatmentCategory: input.treatmentCategory,
    treatmentName: input.treatmentName.trim(),
    clinicalDiagnosis: input.clinicalDiagnosis?.trim() || '',
    toothCondition: input.toothCondition?.trim() || '',
    treatmentProcedure: input.treatmentProcedure?.trim() || '',
    materialsUsed: input.materialsUsed?.trim() || '',
    anesthesiaDetails: input.anesthesiaDetails?.trim() || '',
    clinicalObservations: input.clinicalObservations?.trim() || '',
    treatmentNotes: input.treatmentNotes?.trim() || '',
    postTreatmentInstructions: input.postTreatmentInstructions?.trim() || '',
    followUpDate: input.followUpDate || '',
    treatmentStatus: input.treatmentStatus,
    doctorApproval: approved
      ? {
          approved: true,
          approvedById: actor.uid,
          approvedByName: actor.name,
          signatureText: input.signatureText || actor.name,
          approvedAt: nowIso,
        }
      : { approved: false },
    isFinalized: approved,
    amendmentHistory: [],
    attachmentCount: 0,
    branchId: actor.branchId || 'main',
    createdBy: actor.uid,
    createdByName: actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    await runTransaction(db, async (tx) => {
      tx.set(doc(db, 'clinical_treatment_logs', logId), logDoc);

      appendAuditInTx(tx, {
        actionType: 'TREATMENT_LOG_CREATED',
        entityType: 'clinical_treatment_logs',
        entityId: logId,
        patientId: input.patientId,
        patientName: input.patientName,
        treatmentLogId: logId,
        actorId: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        details: `Created clinical log ${logNumber} for ${input.treatmentName} (Teeth: ${input.toothNumbers.join(', ') || 'General'}, Status: ${input.treatmentStatus})`,
        afterSnapshot: JSON.stringify({ logNumber, treatmentName: input.treatmentName, status: input.treatmentStatus }),
      });

      if (approved) {
        appendAuditInTx(tx, {
          actionType: 'TREATMENT_LOG_FINALIZED',
          entityType: 'clinical_treatment_logs',
          entityId: logId,
          patientId: input.patientId,
          patientName: input.patientName,
          treatmentLogId: logId,
          actorId: actor.uid,
          actorName: actor.name,
          actorRole: actor.role,
          details: `Digitally signed & finalized clinical log ${logNumber} by ${actor.name}`,
        });
      }

      if (shouldCreateFee && feeId) {
        const discountRequested = Number(input.discount || 0);
        const canDiscount = perms.canApproveDiscountsWaivers || discountRequested === 0;
        const effectiveDiscount = canDiscount ? discountRequested : 0;

        const computed = computeFeeFinancials({
          totalFee: Number(input.totalFee || 0),
          discount: effectiveDiscount,
          verifiedPaidAmount: 0,
          pendingVerificationAmount: 0,
          dueDate: input.dueDate,
        });

        const feeNumber = generateDocCode('FEE');
        const feeDoc: Omit<TreatmentFee, 'id'> = {
          feeNumber,
          patientId: input.patientId,
          patientName: input.patientName,
          patientPhone: input.patientPhone || '',
          treatmentLogId: logId,
          treatmentName: input.treatmentName.trim(),
          treatmentCategory: input.treatmentCategory,
          treatmentDate: input.treatmentDate || getTodayLocalDate(),
          dentistId: input.dentistId,
          dentistName: input.dentistName,
          invoiceId: invoiceId || '',
          invoiceNumber: invoiceNumber || '',
          totalFee: computed.totalFee,
          discount: computed.discount,
          discountReason: effectiveDiscount > 0 ? (input.discountReason || 'Approved at billing') : '',
          discountApprovedBy: effectiveDiscount > 0 ? actor.name : '',
          finalPayable: computed.finalPayable,
          verifiedPaidAmount: 0,
          pendingVerificationAmount: 0,
          refundedAmount: 0,
          applicableRefundAdjustment: 0,
          waivedAmount: 0,
          outstandingBalance: computed.outstandingBalance,
          paymentStatus: computed.paymentStatus,
          dueDate: input.dueDate || '',
          verificationStatus: 'Unverified',
          authorizedStaffName: actor.name,
          branchId: actor.branchId || 'main',
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        tx.set(doc(db, 'treatment_fees', feeId), feeDoc);

        appendAuditInTx(tx, {
          actionType: 'FEE_CREATED',
          entityType: 'treatment_fees',
          entityId: feeId,
          patientId: input.patientId,
          patientName: input.patientName,
          treatmentLogId: logId,
          treatmentFeeId: feeId,
          invoiceId: invoiceId || '',
          actorId: actor.uid,
          actorName: actor.name,
          actorRole: actor.role,
          details: `Created fee ${feeNumber}: Total ৳${computed.totalFee}, Discount ৳${computed.discount}, Final Payable ৳${computed.finalPayable}`,
        });

        if (invoiceId && invoiceNumber) {
          const invDoc: Omit<Invoice, 'id'> = {
            invoiceNumber,
            patientId: input.patientId,
            patientName: input.patientName,
            patientPhone: input.patientPhone || '',
            dentistId: input.dentistId,
            dentistName: input.dentistName,
            issueDate: input.treatmentDate || getTodayLocalDate(),
            dueDate: input.dueDate || '',
            subtotal: computed.totalFee,
            discountTotal: computed.discount,
            finalPayable: computed.finalPayable,
            verifiedPaid: 0,
            pendingAmount: 0,
            refundedAmount: 0,
            waivedAmount: 0,
            outstandingBalance: computed.outstandingBalance,
            paymentStatus: computed.paymentStatus,
            isFinalized: true,
            branchId: actor.branchId || 'main',
            createdBy: actor.uid,
            createdByName: actor.name,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          tx.set(doc(db, 'invoices', invoiceId), invDoc);

          const itemId = createClientId('invi');
          const invItem: Omit<InvoiceItem, 'id'> = {
            invoiceId,
            invoiceNumber,
            patientId: input.patientId,
            treatmentLogId: logId,
            treatmentFeeId: feeId,
            description: input.treatmentName.trim(),
            toothNumbers: input.toothNumbers.join(', '),
            unitFee: computed.totalFee,
            discount: computed.discount,
            netAmount: computed.finalPayable,
            createdAt: nowIso,
          };
          tx.set(doc(db, 'invoice_items', itemId), invItem);

          appendAuditInTx(tx, {
            actionType: 'INVOICE_CREATED',
            entityType: 'invoices',
            entityId: invoiceId,
            patientId: input.patientId,
            patientName: input.patientName,
            treatmentLogId: logId,
            treatmentFeeId: feeId,
            invoiceId,
            actorId: actor.uid,
            actorName: actor.name,
            actorRole: actor.role,
            details: `Generated invoice ${invoiceNumber} for ৳${computed.finalPayable}`,
          });
        }
      }
    });

    return { logId, feeId, invoiceId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'clinical_treatment_logs');
  }
}

export async function updateClinicalTreatmentLogTx(
  actor: UserProfile | null,
  logId: string,
  updates: Partial<ClinicalTreatmentLog>,
  amendmentReason?: string
): Promise<void> {
  const perms = getEffectivePermissions(actor);
  if (!actor || !perms.canManageTreatments) {
    await logUnauthorizedAttempt(actor, 'Update clinical treatment log', 'clinical_treatment_logs', logId);
    throw new Error('Permission denied: Only authorized dentists or admins can update clinical logs.');
  }

  const logRef = doc(db, 'clinical_treatment_logs', logId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(logRef);
      if (!snap.exists()) throw new Error('Clinical treatment log not found.');
      const existing = snap.data() as ClinicalTreatmentLog;

      if (existing.isFinalized && !amendmentReason?.trim()) {
        throw new Error('This clinical log is finalized. Please enter an amendment reason to record an auditable correction.');
      }

      const nowIso = new Date().toISOString();
      const history: TreatmentAmendmentEntry[] = Array.isArray(existing.amendmentHistory)
        ? [...existing.amendmentHistory]
        : [];

      const changedKeys = Object.keys(updates).filter(
        (k) => k !== 'updatedAt' && k !== 'amendmentHistory'
      );

      if (existing.isFinalized || amendmentReason?.trim()) {
        history.push({
          amendedAt: nowIso,
          amendedById: actor.uid,
          amendedByName: actor.name,
          reason: amendmentReason?.trim() || 'Clinical update',
          changesSummary: `Updated fields: ${changedKeys.join(', ')}`,
        });
      }

      const nextDoc: Partial<ClinicalTreatmentLog> = {
        ...updates,
        patientId: existing.patientId,
        logNumber: existing.logNumber,
        createdAt: existing.createdAt,
        amendmentHistory: history.slice(-25),
        updatedAt: nowIso,
      };

      tx.update(logRef, nextDoc);

      appendAuditInTx(tx, {
        actionType: updates.isFinalized && !existing.isFinalized ? 'TREATMENT_LOG_FINALIZED' : 'TREATMENT_LOG_UPDATED',
        entityType: 'clinical_treatment_logs',
        entityId: logId,
        patientId: existing.patientId,
        patientName: existing.patientName,
        treatmentLogId: logId,
        actorId: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        details: `${existing.isFinalized ? 'Amended finalized' : 'Updated'} log ${existing.logNumber}${amendmentReason ? ` (Reason: ${amendmentReason})` : ''}`,
        beforeSnapshot: JSON.stringify({ status: existing.treatmentStatus, diagnosis: existing.clinicalDiagnosis }),
        afterSnapshot: JSON.stringify({ status: updates.treatmentStatus ?? existing.treatmentStatus, diagnosis: updates.clinicalDiagnosis ?? existing.clinicalDiagnosis }),
      });
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('finalized') || error.message.includes('not found'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `clinical_treatment_logs/${logId}`);
  }
}

export async function addTreatmentAttachmentTx(
  actor: UserProfile | null,
  input: Omit<TreatmentLogAttachment, 'id' | 'uploadedBy' | 'uploadedByName' | 'createdAt'>
): Promise<string> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManageTreatments && !perms.canManagePatients)) {
    throw new Error('Permission denied: Cannot upload clinical attachments.');
  }
  const attId = createClientId('att');
  const nowIso = new Date().toISOString();
  const logRef = doc(db, 'clinical_treatment_logs', input.treatmentLogId);

  try {
    await runTransaction(db, async (tx) => {
      const logSnap = await tx.get(logRef);
      if (!logSnap.exists()) throw new Error('Linked treatment log does not exist.');
      const logData = logSnap.data() as ClinicalTreatmentLog;

      tx.set(doc(db, 'treatment_log_attachments', attId), {
        ...input,
        uploadedBy: actor.uid,
        uploadedByName: actor.name,
        createdAt: nowIso,
      });

      tx.update(logRef, {
        attachmentCount: (logData.attachmentCount || 0) + 1,
        updatedAt: nowIso,
      });

      appendAuditInTx(tx, {
        actionType: 'ATTACHMENT_ADDED',
        entityType: 'treatment_log_attachments',
        entityId: attId,
        patientId: input.patientId,
        patientName: logData.patientName,
        treatmentLogId: input.treatmentLogId,
        actorId: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        details: `Added ${input.attachmentType} "${input.title}" to log ${logData.logNumber}`,
      });
    });
    return attId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'treatment_log_attachments');
  }
}

export async function createFeeForTreatmentLogTx(
  actor: UserProfile | null,
  input: {
    treatmentLogId: string;
    totalFee: number;
    discount?: number;
    discountReason?: string;
    dueDate?: string;
    createInvoice?: boolean;
    paymentNotes?: string;
  }
): Promise<{ feeId: string; invoiceId?: string }> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManageTreatments && !perms.canRecordPayments && !perms.canManageTransactions)) {
    await logUnauthorizedAttempt(actor, 'Create treatment fee', 'treatment_fees', input.treatmentLogId);
    throw new Error('Permission denied: Not authorized to create treatment charges.');
  }

  const feeId = createClientId('fee');
  const invoiceId = input.createInvoice ? createClientId('inv') : undefined;
  const invoiceNumber = invoiceId ? generateDocCode('INV') : undefined;
  const nowIso = new Date().toISOString();

  try {
    await runTransaction(db, async (tx) => {
      const logRef = doc(db, 'clinical_treatment_logs', input.treatmentLogId);
      const logSnap = await tx.get(logRef);
      if (!logSnap.exists()) throw new Error('Clinical treatment log not found.');
      const logData = logSnap.data() as ClinicalTreatmentLog;

      const requestedDiscount = Number(input.discount || 0);
      if (requestedDiscount > 0 && !perms.canApproveDiscountsWaivers) {
        throw new Error('Only Clinic Admin or Super Admin can approve discounts.');
      }

      const computed = computeFeeFinancials({
        totalFee: Number(input.totalFee || 0),
        discount: requestedDiscount,
        verifiedPaidAmount: 0,
        dueDate: input.dueDate,
      });

      const feeNumber = generateDocCode('FEE');
      const feeDoc: Omit<TreatmentFee, 'id'> = {
        feeNumber,
        patientId: logData.patientId,
        patientName: logData.patientName,
        patientPhone: logData.patientPhone || '',
        treatmentLogId: input.treatmentLogId,
        treatmentName: logData.treatmentName,
        treatmentCategory: logData.treatmentCategory,
        treatmentDate: logData.treatmentDate,
        dentistId: logData.dentistId,
        dentistName: logData.dentistName,
        invoiceId: invoiceId || '',
        invoiceNumber: invoiceNumber || '',
        totalFee: computed.totalFee,
        discount: computed.discount,
        discountReason: requestedDiscount > 0 ? (input.discountReason || 'Approved discount') : '',
        discountApprovedBy: requestedDiscount > 0 ? actor.name : '',
        finalPayable: computed.finalPayable,
        verifiedPaidAmount: 0,
        pendingVerificationAmount: 0,
        refundedAmount: 0,
        applicableRefundAdjustment: 0,
        waivedAmount: 0,
        outstandingBalance: computed.outstandingBalance,
        paymentStatus: computed.paymentStatus,
        dueDate: input.dueDate || '',
        verificationStatus: 'Unverified',
        authorizedStaffName: actor.name,
        paymentNotes: input.paymentNotes || '',
        branchId: actor.branchId || 'main',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      tx.set(doc(db, 'treatment_fees', feeId), feeDoc);

      appendAuditInTx(tx, {
        actionType: 'FEE_CREATED',
        entityType: 'treatment_fees',
        entityId: feeId,
        patientId: logData.patientId,
        patientName: logData.patientName,
        treatmentLogId: input.treatmentLogId,
        treatmentFeeId: feeId,
        invoiceId: invoiceId || '',
        actorId: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        details: `Created fee ${feeNumber} for ${logData.treatmentName}: Total ৳${computed.totalFee}, Discount ৳${computed.discount}, Payable ৳${computed.finalPayable}`,
      });

      if (invoiceId && invoiceNumber) {
        const invDoc: Omit<Invoice, 'id'> = {
          invoiceNumber,
          patientId: logData.patientId,
          patientName: logData.patientName,
          patientPhone: logData.patientPhone || '',
          dentistId: logData.dentistId,
          dentistName: logData.dentistName,
          issueDate: getTodayLocalDate(),
          dueDate: input.dueDate || '',
          subtotal: computed.totalFee,
          discountTotal: computed.discount,
          finalPayable: computed.finalPayable,
          verifiedPaid: 0,
          pendingAmount: 0,
          refundedAmount: 0,
          waivedAmount: 0,
          outstandingBalance: computed.outstandingBalance,
          paymentStatus: computed.paymentStatus,
          isFinalized: true,
          branchId: actor.branchId || 'main',
          createdBy: actor.uid,
          createdByName: actor.name,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        tx.set(doc(db, 'invoices', invoiceId), invDoc);

        const itemId = createClientId('invi');
        tx.set(doc(db, 'invoice_items', itemId), {
          invoiceId,
          invoiceNumber,
          patientId: logData.patientId,
          treatmentLogId: input.treatmentLogId,
          treatmentFeeId: feeId,
          description: logData.treatmentName,
          toothNumbers: logData.toothNumberDisplay || '',
          unitFee: computed.totalFee,
          discount: computed.discount,
          netAmount: computed.finalPayable,
          createdAt: nowIso,
        });

        appendAuditInTx(tx, {
          actionType: 'INVOICE_CREATED',
          entityType: 'invoices',
          entityId: invoiceId,
          patientId: logData.patientId,
          patientName: logData.patientName,
          treatmentLogId: input.treatmentLogId,
          treatmentFeeId: feeId,
          invoiceId,
          actorId: actor.uid,
          actorName: actor.name,
          actorRole: actor.role,
          details: `Generated invoice ${invoiceNumber} for fee ${feeNumber}`,
        });
      }
    });
    return { feeId, invoiceId };
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Permission') || error.message.includes('Only Clinic Admin') || error.message.includes('not found'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'treatment_fees');
  }
}

export async function generateInvoiceForFeesTx(
  actor: UserProfile | null,
  params: {
    patientId: string;
    feeIds: string[];
    dueDate?: string;
    notes?: string;
  }
): Promise<string> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canRecordPayments && !perms.canManageTransactions && !perms.canVerifyPayments)) {
    await logUnauthorizedAttempt(actor, 'Generate invoice', 'invoices', 'new');
    throw new Error('Permission denied: Not authorized to generate invoices.');
  }
  if (params.feeIds.length === 0) throw new Error('Select at least one treatment fee to invoice.');

  const invoiceId = createClientId('inv');
  const invoiceNumber = generateDocCode('INV');
  const nowIso = new Date().toISOString();

  try {
    await runTransaction(db, async (tx) => {
      const feeSnaps = await Promise.all(
        params.feeIds.map((fid) => tx.get(doc(db, 'treatment_fees', fid)))
      );

      const fees: TreatmentFee[] = [];
      for (const snap of feeSnaps) {
        if (!snap.exists()) throw new Error('One or more selected treatment fees no longer exist.');
        const data = { id: snap.id, ...snap.data() } as TreatmentFee;
        if (data.patientId !== params.patientId) throw new Error('All invoice items must belong to the same patient.');
        if (data.invoiceId) throw new Error(`Fee ${data.feeNumber} is already linked to invoice ${data.invoiceNumber}.`);
        fees.push(data);
      }

      const subtotalPaisa = fees.reduce((acc, f) => acc + toPaisa(f.totalFee), 0);
      const discountPaisa = fees.reduce((acc, f) => acc + toPaisa(f.discount), 0);
      const verifiedPaisa = fees.reduce((acc, f) => acc + toPaisa(f.verifiedPaidAmount), 0);
      const pendingPaisa = fees.reduce((acc, f) => acc + toPaisa(f.pendingVerificationAmount || 0), 0);
      const refundedPaisa = fees.reduce((acc, f) => acc + toPaisa(f.refundedAmount || 0), 0);
      const refundAdjPaisa = fees.reduce((acc, f) => acc + toPaisa(f.applicableRefundAdjustment || 0), 0);
      const waivedPaisa = fees.reduce((acc, f) => acc + toPaisa(f.waivedAmount || 0), 0);

      const computed = computeFeeFinancials({
        totalFee: fromPaisa(subtotalPaisa),
        discount: fromPaisa(discountPaisa),
        verifiedPaidAmount: fromPaisa(verifiedPaisa),
        pendingVerificationAmount: fromPaisa(pendingPaisa),
        refundedAmount: fromPaisa(refundedPaisa),
        applicableRefundAdjustment: fromPaisa(refundAdjPaisa),
        waivedAmount: fromPaisa(waivedPaisa),
        dueDate: params.dueDate,
      });

      const first = fees[0];
      const invDoc: Omit<Invoice, 'id'> = {
        invoiceNumber,
        patientId: first.patientId,
        patientName: first.patientName,
        patientPhone: first.patientPhone || '',
        dentistId: first.dentistId,
        dentistName: first.dentistName,
        issueDate: getTodayLocalDate(),
        dueDate: params.dueDate || first.dueDate || '',
        subtotal: computed.totalFee,
        discountTotal: computed.discount,
        finalPayable: computed.finalPayable,
        verifiedPaid: computed.verifiedPaidAmount,
        pendingAmount: computed.pendingVerificationAmount,
        refundedAmount: computed.refundedAmount,
        waivedAmount: computed.waivedAmount,
        outstandingBalance: computed.outstandingBalance,
        paymentStatus: computed.paymentStatus,
        clearanceDate: computed.paymentStatus === 'PAID / CLEARED' ? getTodayLocalDate() : '',
        notes: params.notes?.trim() || '',
        isFinalized: true,
        branchId: actor.branchId || 'main',
        createdBy: actor.uid,
        createdByName: actor.name,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      tx.set(doc(db, 'invoices', invoiceId), invDoc);

      for (const f of fees) {
        const itemId = createClientId('invi');
        tx.set(doc(db, 'invoice_items', itemId), {
          invoiceId,
          invoiceNumber,
          patientId: f.patientId,
          treatmentLogId: f.treatmentLogId,
          treatmentFeeId: f.id,
          description: f.treatmentName,
          toothNumbers: '',
          unitFee: f.totalFee,
          discount: f.discount,
          netAmount: f.finalPayable,
          createdAt: nowIso,
        });
        tx.update(doc(db, 'treatment_fees', f.id), {
          invoiceId,
          invoiceNumber,
          updatedAt: nowIso,
        });
      }

      appendAuditInTx(tx, {
        actionType: 'INVOICE_CREATED',
        entityType: 'invoices',
        entityId: invoiceId,
        patientId: first.patientId,
        patientName: first.patientName,
        invoiceId,
        actorId: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        details: `Generated invoice ${invoiceNumber} covering ${fees.length} treatment fee(s) totaling ৳${computed.finalPayable}`,
      });
    });

    return invoiceId;
  } catch (error) {
    if (error instanceof Error && !error.message.startsWith('{')) throw error;
    handleFirestoreError(error, OperationType.WRITE, 'invoices');
  }
}

export async function recordTreatmentPaymentTx(
  actor: UserProfile | null,
  input: {
    treatmentFeeId: string;
    amount: number;
    paymentMethod: PaymentMethod;
    transactionReference: string;
    paymentDate?: string;
    paymentNotes?: string;
    isAdvance?: boolean;
  }
): Promise<{ paymentId: string; receiptNumber: string }> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canRecordPayments && !perms.canManageTransactions && !perms.canVerifyPayments)) {
    await logUnauthorizedAttempt(actor, 'Record treatment payment', 'payments', input.treatmentFeeId);
    throw new Error('Permission denied: You are not authorized to record payments.');
  }

  const amountPaisa = toPaisa(input.amount);
  if (amountPaisa <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }

  const cleanTxRef = input.transactionReference.trim();
  if (!cleanTxRef) {
    throw new Error('Transaction reference or voucher number is required to prevent duplicate entries.');
  }

  const refKey = normalizeTxRefKey(cleanTxRef);
  if (!refKey) {
    throw new Error('Transaction reference must contain alphanumeric characters.');
  }

  // Pre-check payments collection for duplicate non-rejected references
  const dupSnap = await getDocs(
    query(collection(db, 'payments'), where('transactionReference', '==', cleanTxRef))
  );
  const activeDup = dupSnap.docs.find((d) => d.data().verificationStatus !== 'Rejected');
  if (activeDup) {
    throw new Error(`Duplicate transaction reference detected: "${cleanTxRef}" already exists on receipt ${activeDup.data().receiptNumber}.`);
  }

  const paymentId = createClientId('pay');
  const receiptNumber = generateDocCode('RCP');
  const nowIso = new Date().toISOString();
  const payDate = input.paymentDate || getTodayLocalDate();

  try {
    await runTransaction(db, async (tx) => {
      const lockRef = doc(db, 'payment_ref_locks', refKey);
      const lockSnap = await tx.get(lockRef);
      if (lockSnap.exists()) {
        throw new Error(`Duplicate transaction reference blocked: "${cleanTxRef}" has already been used.`);
      }

      const feeRef = doc(db, 'treatment_fees', input.treatmentFeeId);
      const feeSnap = await tx.get(feeRef);
      if (!feeSnap.exists()) throw new Error('Treatment fee record not found.');
      const fee = { id: feeSnap.id, ...feeSnap.data() } as TreatmentFee;

      if (fee.paymentStatus === 'WAIVED') {
        throw new Error('This fee has already been waived.');
      }

      const maxAllowedPaisa = Math.max(
        0,
        toPaisa(fee.outstandingBalance) - toPaisa(fee.pendingVerificationAmount || 0)
      );
      if (amountPaisa > maxAllowedPaisa && maxAllowedPaisa > 0) {
        throw new Error(
          `Amount exceeds remaining unsubmitted balance (৳${fromPaisa(maxAllowedPaisa).toLocaleString()}).`
        );
      }

      let invSnap = null as any;
      if (fee.invoiceId) {
        invSnap = await tx.get(doc(db, 'invoices', fee.invoiceId));
      }

      // CRITICAL: Payment starts as 'Pending Verification'. Fee is NEVER marked 'PAID / CLEARED' yet!
      const paymentDoc: Omit<Payment, 'id'> = {
        receiptNumber,
        patientId: fee.patientId,
        patientName: fee.patientName,
        treatmentLogId: fee.treatmentLogId,
        treatmentFeeId: fee.id,
        invoiceId: fee.invoiceId || '',
        invoiceNumber: fee.invoiceNumber || '',
        amount: fromPaisa(amountPaisa),
        paymentMethod: input.paymentMethod,
        transactionReference: cleanTxRef,
        paymentDate: payDate,
        paymentNotes: input.paymentNotes?.trim() || '',
        verificationStatus: 'Pending Verification',
        isAdvance: Boolean(input.isAdvance),
        recordedById: actor.uid,
        recordedByName: actor.name,
        branchId: actor.branchId || 'main',
        createdAt: nowIso,
      };

      tx.set(doc(db, 'payments', paymentId), paymentDoc);
      tx.set(lockRef, {
        paymentId,
        transactionReference: cleanTxRef,
        createdAt: nowIso,
      });

      const nextPendingPaisa = toPaisa(fee.pendingVerificationAmount || 0) + amountPaisa;
      const recomputed = computeFeeFinancials({
        totalFee: fee.totalFee,
        discount: fee.discount,
        verifiedPaidAmount: fee.verifiedPaidAmount,
        pendingVerificationAmount: fromPaisa(nextPendingPaisa),
        refundedAmount: fee.refundedAmount || 0,
        applicableRefundAdjustment: fee.applicableRefundAdjustment || 0,
        waivedAmount: fee.waivedAmount || 0,
        dueDate: fee.dueDate,
      });

      tx.update(feeRef, {
        pendingVerificationAmount: recomputed.pendingVerificationAmount,
        paymentStatus: recomputed.paymentStatus,
        verificationStatus: recomputed.verificationStatus,
        lastPaymentMethod: input.paymentMethod,
        lastTransactionRef: cleanTxRef,
        lastPaymentDate: payDate,
        updatedAt: nowIso,
      });

      if (invSnap && invSnap.exists()) {
        const inv = invSnap.data() as Invoice;
        const invNextPending = fromPaisa(toPaisa(inv.pendingAmount || 0) + amountPaisa);
        const invComputed = computeFeeFinancials({
          totalFee: inv.subtotal,
          discount: inv.discountTotal,
          verifiedPaidAmount: inv.verifiedPaid,
          pendingVerificationAmount: invNextPending,
          refundedAmount: inv.refundedAmount || 0,
          waivedAmount: inv.waivedAmount || 0,
          dueDate: inv.dueDate,
        });
        tx.update(doc(db, 'invoices', fee.invoiceId!), {
          pendingAmount: invComputed.pendingVerificationAmount,
          paymentStatus: invComputed.paymentStatus,
          updatedAt: nowIso,
        });
      }

      appendAuditInTx(tx, {
        actionType: 'PAYMENT_RECORDED',
        entityType: 'payments',
        entityId: paymentId,
        patientId: fee.patientId,
        patientName: fee.patientName,
        treatmentLogId: fee.treatmentLogId,
        treatmentFeeId: fee.id,
        invoiceId: fee.invoiceId || '',
        paymentId,
        actorId: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        details: `Recorded payment ${receiptNumber} of ৳${fromPaisa(amountPaisa)} via ${input.paymentMethod} (Ref: ${cleanTxRef}) as Pending Verification`,
      });
    });

    return { paymentId, receiptNumber };
  } catch (error) {
    if (error instanceof Error && !error.message.startsWith('{')) throw error;
    handleFirestoreError(error, OperationType.WRITE, 'payments');
  }
}

export async function verifyOrRejectPaymentTx(
  actor: UserProfile | null,
  params: {
    paymentId: string;
    decision: 'Verified' | 'Rejected';
    verificationNotes?: string;
  }
): Promise<{ cleared: boolean }> {
  const perms = getEffectivePermissions(actor);
  if (!actor || !perms.canVerifyPayments) {
    await logUnauthorizedAttempt(actor, `${params.decision} payment`, 'payments', params.paymentId);
    throw new Error('Permission denied: Only authorized Accountants, Clinic Admins, or Super Admins can verify payments.');
  }

  let becameCleared = false;
  const nowIso = new Date().toISOString();
  const todayStr = getTodayLocalDate();

  // Pre-fetch doctors and active commission rules outside runTransaction (Firestore transactions require DocumentReference gets)
  let doctorsList: DoctorProfile[] = [];
  let activeRules: DoctorCommissionRule[] = [];
  if (params.decision === 'Verified') {
    try {
      const [docSnap, ruleSnap] = await Promise.all([
        getDocs(collection(db, 'doctors')),
        getDocs(query(collection(db, 'doctor_commission_rules'), where('isActive', '==', true))),
      ]);
      doctorsList = docSnap.docs.map((d) => ({ id: d.id, ...d.data() } as DoctorProfile));
      activeRules = ruleSnap.docs.map((r) => ({ id: r.id, ...r.data() } as DoctorCommissionRule));
    } catch (e) {
      console.warn('Commission rule pre-fetch skipped:', e);
    }
  }

  try {
    await runTransaction(db, async (tx) => {
      const payRef = doc(db, 'payments', params.paymentId);
      const paySnap = await tx.get(payRef);
      if (!paySnap.exists()) throw new Error('Payment record not found.');
      const payment = { id: paySnap.id, ...paySnap.data() } as Payment;

      if (payment.verificationStatus !== 'Pending Verification') {
        throw new Error(`Payment ${payment.receiptNumber} has already been ${payment.verificationStatus}.`);
      }

      const feeRef = doc(db, 'treatment_fees', payment.treatmentFeeId);
      const feeSnap = await tx.get(feeRef);
      if (!feeSnap.exists()) throw new Error('Linked treatment fee record not found.');
      const fee = { id: feeSnap.id, ...feeSnap.data() } as TreatmentFee;

      let invSnap = null as any;
      if (fee.invoiceId) {
        invSnap = await tx.get(doc(db, 'invoices', fee.invoiceId));
      }

      const matchedDoctor = doctorsList.find((d) => d.id === fee.dentistId || d.userId === fee.dentistId);
      const matchedRule = matchedDoctor
        ? activeRules
            .filter((r) => r.doctorId === matchedDoctor.id && r.isActive && (r.effectiveDate || '') <= todayStr)
            .sort((a, b) => `${b.effectiveDate}${b.createdAt}`.localeCompare(`${a.effectiveDate}${a.createdAt}`))[0]
        : undefined;

      const commLockRef = doc(db, 'commission_locks', `pay_${payment.id}`);
      const commLockSnap = params.decision === 'Verified' ? await tx.get(commLockRef) : null;

      const payPaisa = toPaisa(payment.amount);
      const currentPendingPaisa = Math.max(0, toPaisa(fee.pendingVerificationAmount || 0) - payPaisa);

      const verId = createClientId('ver');
      const verDoc: Omit<PaymentVerification, 'id'> = {
        paymentId: payment.id,
        treatmentFeeId: fee.id,
        invoiceId: fee.invoiceId || '',
        patientId: payment.patientId,
        patientName: payment.patientName,
        amount: payment.amount,
        paymentMethod: payment.paymentMethod,
        transactionReference: payment.transactionReference,
        status: params.decision,
        verifiedById: actor.uid,
        verifiedByName: actor.name,
        verificationNotes: params.verificationNotes?.trim() || '',
        verifiedAt: nowIso,
      };
      tx.set(doc(db, 'payment_verifications', verId), verDoc);

      if (params.decision === 'Verified') {
        const nextVerifiedPaisa = toPaisa(fee.verifiedPaidAmount) + payPaisa;
        const computed = computeFeeFinancials({
          totalFee: fee.totalFee,
          discount: fee.discount,
          verifiedPaidAmount: fromPaisa(nextVerifiedPaisa),
          pendingVerificationAmount: fromPaisa(currentPendingPaisa),
          refundedAmount: fee.refundedAmount || 0,
          applicableRefundAdjustment: fee.applicableRefundAdjustment || 0,
          waivedAmount: fee.waivedAmount || 0,
          dueDate: fee.dueDate,
          todayStr,
        });

        becameCleared = computed.paymentStatus === 'PAID / CLEARED';
        const clearanceDate = becameCleared ? (fee.clearanceDate || todayStr) : fee.clearanceDate || '';

        tx.update(payRef, {
          verificationStatus: 'Verified',
          verifiedById: actor.uid,
          verifiedByName: actor.name,
          verifiedAt: nowIso,
        });

        tx.update(feeRef, {
          verifiedPaidAmount: computed.verifiedPaidAmount,
          pendingVerificationAmount: computed.pendingVerificationAmount,
          outstandingBalance: computed.outstandingBalance,
          paymentStatus: computed.paymentStatus,
          verificationStatus: computed.verificationStatus,
          clearanceDate,
          clearedById: becameCleared ? actor.uid : (fee.clearedById || ''),
          clearedByName: becameCleared ? actor.name : (fee.clearedByName || ''),
          authorizedStaffName: actor.name,
          lastPaymentMethod: payment.paymentMethod,
          lastTransactionRef: payment.transactionReference,
          lastPaymentDate: payment.paymentDate,
          updatedAt: nowIso,
        });

        if (invSnap && invSnap.exists()) {
          const inv = invSnap.data() as Invoice;
          const invVerifiedPaisa = toPaisa(inv.verifiedPaid) + payPaisa;
          const invPendingPaisa = Math.max(0, toPaisa(inv.pendingAmount || 0) - payPaisa);
          const invComputed = computeFeeFinancials({
            totalFee: inv.subtotal,
            discount: inv.discountTotal,
            verifiedPaidAmount: fromPaisa(invVerifiedPaisa),
            pendingVerificationAmount: fromPaisa(invPendingPaisa),
            refundedAmount: inv.refundedAmount || 0,
            waivedAmount: inv.waivedAmount || 0,
            dueDate: inv.dueDate,
            todayStr,
          });
          tx.update(doc(db, 'invoices', fee.invoiceId!), {
            verifiedPaid: invComputed.verifiedPaidAmount,
            pendingAmount: invComputed.pendingVerificationAmount,
            outstandingBalance: invComputed.outstandingBalance,
            paymentStatus: invComputed.paymentStatus,
            clearanceDate: invComputed.paymentStatus === 'PAID / CLEARED' ? todayStr : (inv.clearanceDate || ''),
            updatedAt: nowIso,
          });
        }

        // Sync verified collection into Clinic Financial Ledger (transactions collection)
        const txId = createClientId('tx');
        tx.set(doc(db, 'transactions', txId), {
          type: 'income',
          amount: payment.amount,
          category: 'Treatment Fee (Verified)',
          date: payment.paymentDate || todayStr,
          description: `Verified ${payment.paymentMethod} payment (${payment.receiptNumber}) for ${fee.treatmentName} - ${fee.patientName}`,
          relatedId: fee.id,
          patientName: fee.patientName,
          branchId: fee.branchId || '',
          doctorId: matchedDoctor?.id || fee.dentistId || '',
          recordedBy: actor.uid,
          recordedByName: actor.name,
          createdAt: nowIso,
        });

        // Auto-accrue doctor commission when payment is verified and rule uses verified_collection
        if (
          matchedDoctor &&
          matchedRule &&
          matchedRule.eligibleOn === 'verified_collection' &&
          commLockSnap &&
          !commLockSnap.exists()
        ) {
          const breakdown = computeDoctorCommissionBreakdown({
            grossAmount: payment.amount,
            treatmentCategory: fee.treatmentCategory,
            rule: matchedRule,
          });
          if (breakdown.doctorShare > 0) {
            const comId = createClientId('com');
            const ledgerDoc: Omit<DoctorCommissionLedger, 'id'> = {
              ledgerCode: generateDocCode('COM'),
              doctorId: matchedDoctor.id,
              doctorName: matchedDoctor.fullName,
              ruleId: matchedRule.id,
              entryType:
                fee.treatmentCategory === 'General Consultation'
                  ? 'consultation_fee'
                  : 'treatment_commission',
              patientId: fee.patientId,
              patientName: fee.patientName,
              treatmentLogId: fee.treatmentLogId,
              treatmentFeeId: fee.id,
              paymentId: payment.id,
              branchId: fee.branchId || matchedDoctor.primaryBranchId || '',
              grossAmount: breakdown.grossAmount,
              commissionRatePercent: breakdown.ratePercent,
              doctorShare: breakdown.doctorShare,
              clinicShare: breakdown.clinicShare,
              status: 'Earned',
              periodMonth: (payment.paymentDate || todayStr).slice(0, 7),
              notes: `Auto commission on verified payment ${payment.receiptNumber} (${fee.treatmentName})`,
              createdById: actor.uid,
              createdByName: actor.name,
              createdAt: nowIso,
            };
            tx.set(commLockRef, { ledgerId: comId, createdAt: nowIso });
            tx.set(doc(db, 'doctor_commission_ledger', comId), ledgerDoc);
          }
        }

        appendAuditInTx(tx, {
          actionType: 'PAYMENT_VERIFIED',
          entityType: 'payments',
          entityId: payment.id,
          patientId: fee.patientId,
          patientName: fee.patientName,
          treatmentLogId: fee.treatmentLogId,
          treatmentFeeId: fee.id,
          invoiceId: fee.invoiceId || '',
          paymentId: payment.id,
          actorId: actor.uid,
          actorName: actor.name,
          actorRole: actor.role,
          details: `Verified payment ${payment.receiptNumber} (৳${payment.amount}, Ref: ${payment.transactionReference})`,
        });

        if (becameCleared) {
          appendAuditInTx(tx, {
            actionType: 'FEE_CLEARED',
            entityType: 'treatment_fees',
            entityId: fee.id,
            patientId: fee.patientId,
            patientName: fee.patientName,
            treatmentLogId: fee.treatmentLogId,
            treatmentFeeId: fee.id,
            invoiceId: fee.invoiceId || '',
            paymentId: payment.id,
            actorId: actor.uid,
            actorName: actor.name,
            actorRole: actor.role,
            details: `Fee ${fee.feeNumber} marked PAID / CLEARED (Verified Total: ৳${computed.verifiedPaidAmount})`,
          });
        }
      } else {
        // Rejected
        const computed = computeFeeFinancials({
          totalFee: fee.totalFee,
          discount: fee.discount,
          verifiedPaidAmount: fee.verifiedPaidAmount,
          pendingVerificationAmount: fromPaisa(currentPendingPaisa),
          refundedAmount: fee.refundedAmount || 0,
          applicableRefundAdjustment: fee.applicableRefundAdjustment || 0,
          waivedAmount: fee.waivedAmount || 0,
          dueDate: fee.dueDate,
          todayStr,
          allPaymentsRejected: fee.verifiedPaidAmount === 0 && currentPendingPaisa === 0,
        });

        tx.update(payRef, {
          verificationStatus: 'Rejected',
          verifiedById: actor.uid,
          verifiedByName: actor.name,
          verifiedAt: nowIso,
          rejectedReason: params.verificationNotes?.trim() || 'Rejected during verification',
        });

        // Release ref lock on rejection so legitimate corrections can be submitted
        const refKey = normalizeTxRefKey(payment.transactionReference);
        if (refKey) {
          tx.delete(doc(db, 'payment_ref_locks', refKey));
        }

        tx.update(feeRef, {
          pendingVerificationAmount: computed.pendingVerificationAmount,
          paymentStatus: computed.paymentStatus,
          verificationStatus: computed.verificationStatus,
          updatedAt: nowIso,
        });

        if (invSnap && invSnap.exists()) {
          const inv = invSnap.data() as Invoice;
          const invPendingPaisa = Math.max(0, toPaisa(inv.pendingAmount || 0) - payPaisa);
          const invComputed = computeFeeFinancials({
            totalFee: inv.subtotal,
            discount: inv.discountTotal,
            verifiedPaidAmount: inv.verifiedPaid,
            pendingVerificationAmount: fromPaisa(invPendingPaisa),
            refundedAmount: inv.refundedAmount || 0,
            waivedAmount: inv.waivedAmount || 0,
            dueDate: inv.dueDate,
            todayStr,
          });
          tx.update(doc(db, 'invoices', fee.invoiceId!), {
            pendingAmount: invComputed.pendingVerificationAmount,
            paymentStatus: invComputed.paymentStatus,
            updatedAt: nowIso,
          });
        }

        appendAuditInTx(tx, {
          actionType: 'PAYMENT_REJECTED',
          entityType: 'payments',
          entityId: payment.id,
          patientId: fee.patientId,
          patientName: fee.patientName,
          treatmentLogId: fee.treatmentLogId,
          treatmentFeeId: fee.id,
          invoiceId: fee.invoiceId || '',
          paymentId: payment.id,
          actorId: actor.uid,
          actorName: actor.name,
          actorRole: actor.role,
          details: `Rejected payment ${payment.receiptNumber} (৳${payment.amount}): ${params.verificationNotes || 'Verification failed'}`,
        });
      }
    });

    return { cleared: becameCleared };
  } catch (error) {
    if (error instanceof Error && !error.message.startsWith('{')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, 'payments');
  }
}

export async function applyFeeDiscountOrAdjustmentTx(
  actor: UserProfile | null,
  params: {
    treatmentFeeId: string;
    newDiscount?: number;
    newTotalFee?: number;
    newDueDate?: string;
    reason: string;
  }
): Promise<void> {
  const perms = getEffectivePermissions(actor);
  if (!actor || !perms.canApproveDiscountsWaivers) {
    await logUnauthorizedAttempt(actor, 'Approve discount or fee adjustment', 'treatment_fees', params.treatmentFeeId);
    throw new Error('Permission denied: Only Clinic Admin or Super Admin can approve discounts or fee adjustments.');
  }
  if (!params.reason.trim()) {
    throw new Error('An authorization reason is required for fee adjustments or discounts.');
  }

  const nowIso = new Date().toISOString();
  const todayStr = getTodayLocalDate();

  try {
    await runTransaction(db, async (tx) => {
      const feeRef = doc(db, 'treatment_fees', params.treatmentFeeId);
      const feeSnap = await tx.get(feeRef);
      if (!feeSnap.exists()) throw new Error('Treatment fee not found.');
      const fee = { id: feeSnap.id, ...feeSnap.data() } as TreatmentFee;

      let invSnap = null as any;
      if (fee.invoiceId) {
        invSnap = await tx.get(doc(db, 'invoices', fee.invoiceId));
      }

      const nextTotal = params.newTotalFee !== undefined ? params.newTotalFee : fee.totalFee;
      const nextDiscount = params.newDiscount !== undefined ? params.newDiscount : fee.discount;
      const nextDueDate = params.newDueDate !== undefined ? params.newDueDate : (fee.dueDate || '');

      const computed = computeFeeFinancials({
        totalFee: nextTotal,
        discount: nextDiscount,
        verifiedPaidAmount: fee.verifiedPaidAmount,
        pendingVerificationAmount: fee.pendingVerificationAmount || 0,
        refundedAmount: fee.refundedAmount || 0,
        applicableRefundAdjustment: fee.applicableRefundAdjustment || 0,
        waivedAmount: fee.waivedAmount || 0,
        dueDate: nextDueDate,
        todayStr,
      });

      const adjId = createClientId('adj');
      const isDiscountChange = toPaisa(nextDiscount) !== toPaisa(fee.discount);
      const adjType = isDiscountChange
        ? 'discount'
        : toPaisa(nextTotal) !== toPaisa(fee.totalFee)
        ? 'fee_correction'
        : 'due_date_extension';

      const adjDoc: Omit<FeeAdjustment, 'id'> = {
        treatmentFeeId: fee.id,
        invoiceId: fee.invoiceId || '',
        patientId: fee.patientId,
        adjustmentType: adjType,
        previousValue: `Fee: ৳${fee.totalFee}, Disc: ৳${fee.discount}, Due: ${fee.dueDate || '-'}`,
        newValue: `Fee: ৳${computed.totalFee}, Disc: ৳${computed.discount}, Due: ${nextDueDate || '-'}`,
        amountDelta: fromPaisa(toPaisa(computed.finalPayable) - toPaisa(fee.finalPayable)),
        reason: params.reason.trim(),
        approvedById: actor.uid,
        approvedByName: actor.name,
        createdAt: nowIso,
      };
      tx.set(doc(db, 'fee_adjustments', adjId), adjDoc);

      const becameCleared = computed.paymentStatus === 'PAID / CLEARED' && fee.paymentStatus !== 'PAID / CLEARED';
      tx.update(feeRef, {
        totalFee: computed.totalFee,
        discount: computed.discount,
        discountReason: params.reason.trim(),
        discountApprovedBy: actor.name,
        finalPayable: computed.finalPayable,
        outstandingBalance: computed.outstandingBalance,
        paymentStatus: computed.paymentStatus,
        dueDate: nextDueDate,
        clearanceDate: becameCleared ? todayStr : (fee.clearanceDate || ''),
        clearedById: becameCleared ? actor.uid : (fee.clearedById || ''),
        clearedByName: becameCleared ? actor.name : (fee.clearedByName || ''),
        updatedAt: nowIso,
      });

      if (invSnap && invSnap.exists()) {
        const inv = invSnap.data() as Invoice;
        const deltaSubtotalPaisa = toPaisa(computed.totalFee) - toPaisa(fee.totalFee);
        const deltaDiscountPaisa = toPaisa(computed.discount) - toPaisa(fee.discount);
        const nextInvSub = fromPaisa(Math.max(0, toPaisa(inv.subtotal) + deltaSubtotalPaisa));
        const nextInvDisc = fromPaisa(Math.max(0, toPaisa(inv.discountTotal) + deltaDiscountPaisa));
        const invComputed = computeFeeFinancials({
          totalFee: nextInvSub,
          discount: nextInvDisc,
          verifiedPaidAmount: inv.verifiedPaid,
          pendingVerificationAmount: inv.pendingAmount || 0,
          refundedAmount: inv.refundedAmount || 0,
          waivedAmount: inv.waivedAmount || 0,
          dueDate: nextDueDate || inv.dueDate,
          todayStr,
        });
        tx.update(doc(db, 'invoices', fee.invoiceId!), {
          subtotal: invComputed.totalFee,
          discountTotal: invComputed.discount,
          finalPayable: invComputed.finalPayable,
          outstandingBalance: invComputed.outstandingBalance,
          paymentStatus: invComputed.paymentStatus,
          dueDate: nextDueDate || inv.dueDate || '',
          clearanceDate: invComputed.paymentStatus === 'PAID / CLEARED' ? todayStr : (inv.clearanceDate || ''),
          updatedAt: nowIso,
        });

        appendAuditInTx(tx, {
          actionType: 'INVOICE_MODIFIED',
          entityType: 'invoices',
          entityId: fee.invoiceId!,
          patientId: fee.patientId,
          patientName: fee.patientName,
          treatmentFeeId: fee.id,
          invoiceId: fee.invoiceId!,
          actorId: actor.uid,
          actorName: actor.name,
          actorRole: actor.role,
          details: `Updated invoice ${fee.invoiceNumber} totals after ${adjType}`,
        });
      }

      appendAuditInTx(tx, {
        actionType: isDiscountChange ? 'DISCOUNT_APPROVED' : 'ADJUSTMENT_LOGGED',
        entityType: 'treatment_fees',
        entityId: fee.id,
        patientId: fee.patientId,
        patientName: fee.patientName,
        treatmentLogId: fee.treatmentLogId,
        treatmentFeeId: fee.id,
        invoiceId: fee.invoiceId || '',
        actorId: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        details: `${isDiscountChange ? 'Approved discount' : 'Logged adjustment'} on ${fee.feeNumber}: ${adjDoc.newValue} (${params.reason.trim()})`,
      });
    });
  } catch (error) {
    if (error instanceof Error && !error.message.startsWith('{')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, 'treatment_fees');
  }
}

export async function approveFeeWaiverTx(
  actor: UserProfile | null,
  params: {
    treatmentFeeId: string;
    waivedAmount: number;
    reason: string;
  }
): Promise<void> {
  const perms = getEffectivePermissions(actor);
  if (!actor || !perms.canApproveDiscountsWaivers) {
    await logUnauthorizedAttempt(actor, 'Approve fee waiver', 'fee_waivers', params.treatmentFeeId);
    throw new Error('Permission denied: Only Clinic Admin or Super Admin can approve fee waivers.');
  }
  const waiverPaisa = toPaisa(params.waivedAmount);
  if (waiverPaisa <= 0) throw new Error('Waiver amount must be greater than zero.');
  if (!params.reason.trim()) throw new Error('Waiver reason is required.');

  const nowIso = new Date().toISOString();
  const todayStr = getTodayLocalDate();

  try {
    await runTransaction(db, async (tx) => {
      const feeRef = doc(db, 'treatment_fees', params.treatmentFeeId);
      const feeSnap = await tx.get(feeRef);
      if (!feeSnap.exists()) throw new Error('Treatment fee not found.');
      const fee = { id: feeSnap.id, ...feeSnap.data() } as TreatmentFee;

      const outstandingPaisa = toPaisa(fee.outstandingBalance);
      if (waiverPaisa > outstandingPaisa) {
        throw new Error(`Waiver cannot exceed outstanding balance (৳${fee.outstandingBalance.toLocaleString()}).`);
      }

      let invSnap = null as any;
      if (fee.invoiceId) {
        invSnap = await tx.get(doc(db, 'invoices', fee.invoiceId));
      }

      const waiverId = createClientId('waiv');
      const waiverCode = generateDocCode('WVR');
      const waiverDoc: Omit<FeeWaiver, 'id'> = {
        waiverCode,
        patientId: fee.patientId,
        patientName: fee.patientName,
        treatmentFeeId: fee.id,
        treatmentLogId: fee.treatmentLogId,
        invoiceId: fee.invoiceId || '',
        waivedAmount: fromPaisa(waiverPaisa),
        reason: params.reason.trim(),
        approvedById: actor.uid,
        approvedByName: actor.name,
        approvedAt: nowIso,
      };
      tx.set(doc(db, 'fee_waivers', waiverId), waiverDoc);

      const nextWaivedPaisa = toPaisa(fee.waivedAmount || 0) + waiverPaisa;
      const computed = computeFeeFinancials({
        totalFee: fee.totalFee,
        discount: fee.discount,
        verifiedPaidAmount: fee.verifiedPaidAmount,
        pendingVerificationAmount: fee.pendingVerificationAmount || 0,
        refundedAmount: fee.refundedAmount || 0,
        applicableRefundAdjustment: fee.applicableRefundAdjustment || 0,
        waivedAmount: fromPaisa(nextWaivedPaisa),
        dueDate: fee.dueDate,
        todayStr,
      });

      tx.update(feeRef, {
        waivedAmount: computed.waivedAmount,
        outstandingBalance: computed.outstandingBalance,
        paymentStatus: computed.paymentStatus,
        clearanceDate: computed.paymentStatus === 'WAIVED' ? todayStr : (fee.clearanceDate || ''),
        clearedById: actor.uid,
        clearedByName: actor.name,
        updatedAt: nowIso,
      });

      if (invSnap && invSnap.exists()) {
        const inv = invSnap.data() as Invoice;
        const nextInvWaived = fromPaisa(toPaisa(inv.waivedAmount || 0) + waiverPaisa);
        const invComputed = computeFeeFinancials({
          totalFee: inv.subtotal,
          discount: inv.discountTotal,
          verifiedPaidAmount: inv.verifiedPaid,
          pendingVerificationAmount: inv.pendingAmount || 0,
          refundedAmount: inv.refundedAmount || 0,
          waivedAmount: nextInvWaived,
          dueDate: inv.dueDate,
          todayStr,
        });
        tx.update(doc(db, 'invoices', fee.invoiceId!), {
          waivedAmount: invComputed.waivedAmount,
          outstandingBalance: invComputed.outstandingBalance,
          paymentStatus: invComputed.paymentStatus,
          updatedAt: nowIso,
        });
      }

      appendAuditInTx(tx, {
        actionType: 'FEE_WAIVED',
        entityType: 'fee_waivers',
        entityId: waiverId,
        patientId: fee.patientId,
        patientName: fee.patientName,
        treatmentLogId: fee.treatmentLogId,
        treatmentFeeId: fee.id,
        invoiceId: fee.invoiceId || '',
        actorId: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        details: `Approved fee waiver ${waiverCode} of ৳${fromPaisa(waiverPaisa)} on ${fee.feeNumber} (${params.reason.trim()})`,
      });
    });
  } catch (error) {
    if (error instanceof Error && !error.message.startsWith('{')) throw error;
    handleFirestoreError(error, OperationType.WRITE, 'fee_waivers');
  }
}

export async function approvePaymentRefundTx(
  actor: UserProfile | null,
  params: {
    treatmentFeeId: string;
    paymentId?: string;
    refundAmount: number;
    refundMethod: PaymentMethod;
    reason: string;
    restoreBalance: boolean;
  }
): Promise<string> {
  const perms = getEffectivePermissions(actor);
  if (!actor || !perms.canManageRefunds) {
    await logUnauthorizedAttempt(actor, 'Approve payment refund', 'refunds', params.treatmentFeeId);
    throw new Error('Permission denied: Only authorized Accountants, Clinic Admins, or Super Admins can process refunds.');
  }

  const refundPaisa = toPaisa(params.refundAmount);
  if (refundPaisa <= 0) throw new Error('Refund amount must be greater than zero.');
  if (!params.reason.trim()) throw new Error('Refund reason is required.');

  const nowIso = new Date().toISOString();
  const todayStr = getTodayLocalDate();
  const refundId = createClientId('ref');
  const refundReference = generateDocCode('RFN');

  // Pre-fetch any commission ledger entries tied to this treatment fee for automatic reversal
  let existingFeeLedgers: DoctorCommissionLedger[] = [];
  try {
    const ledSnap = await getDocs(
      query(collection(db, 'doctor_commission_ledger'), where('treatmentFeeId', '==', params.treatmentFeeId))
    );
    existingFeeLedgers = ledSnap.docs.map((d) => ({ id: d.id, ...d.data() } as DoctorCommissionLedger));
  } catch (e) {
    console.warn('Could not pre-fetch commission ledgers for refund reversal:', e);
  }

  try {
    await runTransaction(db, async (tx) => {
      const feeRef = doc(db, 'treatment_fees', params.treatmentFeeId);
      const feeSnap = await tx.get(feeRef);
      if (!feeSnap.exists()) throw new Error('Treatment fee record not found.');
      const fee = { id: feeSnap.id, ...feeSnap.data() } as TreatmentFee;

      const refundablePaisa = toPaisa(fee.verifiedPaidAmount) - toPaisa(fee.refundedAmount || 0);
      if (refundPaisa > refundablePaisa) {
        throw new Error(`Refund exceeds net verified collected amount (৳${fromPaisa(refundablePaisa).toLocaleString()}).`);
      }

      let invSnap = null as any;
      if (fee.invoiceId) {
        invSnap = await tx.get(doc(db, 'invoices', fee.invoiceId));
      }

      const refundDoc: Omit<Refund, 'id'> = {
        refundReference,
        patientId: fee.patientId,
        patientName: fee.patientName,
        treatmentFeeId: fee.id,
        treatmentLogId: fee.treatmentLogId,
        invoiceId: fee.invoiceId || '',
        paymentId: params.paymentId || '',
        refundAmount: fromPaisa(refundPaisa),
        refundMethod: params.refundMethod,
        reason: params.reason.trim(),
        restoreBalance: params.restoreBalance,
        approvedById: actor.uid,
        approvedByName: actor.name,
        refundDate: todayStr,
        createdAt: nowIso,
      };
      tx.set(doc(db, 'refunds', refundId), refundDoc);

      const nextRefundedPaisa = toPaisa(fee.refundedAmount || 0) + refundPaisa;
      const nextRefundAdjPaisa =
        toPaisa(fee.applicableRefundAdjustment || 0) + (params.restoreBalance ? refundPaisa : 0);

      const computed = computeFeeFinancials({
        totalFee: fee.totalFee,
        discount: fee.discount,
        verifiedPaidAmount: fee.verifiedPaidAmount,
        pendingVerificationAmount: fee.pendingVerificationAmount || 0,
        refundedAmount: fromPaisa(nextRefundedPaisa),
        applicableRefundAdjustment: fromPaisa(nextRefundAdjPaisa),
        waivedAmount: fee.waivedAmount || 0,
        dueDate: fee.dueDate,
        todayStr,
      });

      tx.update(feeRef, {
        refundedAmount: computed.refundedAmount,
        applicableRefundAdjustment: computed.applicableRefundAdjustment,
        outstandingBalance: computed.outstandingBalance,
        paymentStatus: computed.paymentStatus,
        clearanceDate: computed.paymentStatus === 'PAID / CLEARED' ? (fee.clearanceDate || todayStr) : '',
        updatedAt: nowIso,
      });

      if (invSnap && invSnap.exists()) {
        const inv = invSnap.data() as Invoice;
        const nextInvRef = fromPaisa(toPaisa(inv.refundedAmount || 0) + refundPaisa);
        const invComputed = computeFeeFinancials({
          totalFee: inv.subtotal,
          discount: inv.discountTotal,
          verifiedPaidAmount: inv.verifiedPaid,
          pendingVerificationAmount: inv.pendingAmount || 0,
          refundedAmount: nextInvRef,
          applicableRefundAdjustment: params.restoreBalance ? nextInvRef : 0,
          waivedAmount: inv.waivedAmount || 0,
          dueDate: inv.dueDate,
          todayStr,
        });
        tx.update(doc(db, 'invoices', fee.invoiceId!), {
          refundedAmount: invComputed.refundedAmount,
          outstandingBalance: invComputed.outstandingBalance,
          paymentStatus: invComputed.paymentStatus,
          updatedAt: nowIso,
        });
      }

      // Log refund payout as expense/reversal in clinic financial ledger
      const txId = createClientId('tx');
      tx.set(doc(db, 'transactions', txId), {
        type: 'expense',
        amount: fromPaisa(refundPaisa),
        category: 'Patient Fee Refund',
        date: todayStr,
        description: `Refund ${refundReference} for ${fee.treatmentName} - ${fee.patientName} (${params.reason.trim()})`,
        relatedId: fee.id,
        patientName: fee.patientName,
        branchId: fee.branchId || '',
        doctorId: fee.dentistId || '',
        recordedBy: actor.uid,
        recordedByName: actor.name,
        createdAt: nowIso,
      });

      // Automatically reverse doctor commission earned on this treatment fee
      const earnedEntries = existingFeeLedgers.filter(
        (e) => e.entryType === 'treatment_commission' || e.entryType === 'consultation_fee'
      );
      if (earnedEntries.length > 0) {
        const earnedPaisa = earnedEntries.reduce((sum, e) => sum + toPaisa(e.doctorShare), 0);
        const grossPaisa = earnedEntries.reduce((sum, e) => sum + toPaisa(e.grossAmount), 0);
        const alreadyReversedPaisa = existingFeeLedgers
          .filter((e) => e.entryType === 'refund_reversal')
          .reduce((sum, e) => sum + Math.abs(toPaisa(e.doctorShare)), 0);
        const reversiblePaisa = Math.max(0, earnedPaisa - alreadyReversedPaisa);
        const rateRatio = grossPaisa > 0 ? earnedPaisa / grossPaisa : 0;
        const docReversalPaisa = Math.min(reversiblePaisa, Math.round(refundPaisa * rateRatio));
        if (docReversalPaisa > 0) {
          const revComId = createClientId('com');
          const primaryEntry = earnedEntries[0];
          const revLedgerDoc: Omit<DoctorCommissionLedger, 'id'> = {
            ledgerCode: generateDocCode('REV'),
            doctorId: primaryEntry.doctorId,
            doctorName: primaryEntry.doctorName,
            ruleId: primaryEntry.ruleId || '',
            entryType: 'refund_reversal',
            patientId: fee.patientId,
            patientName: fee.patientName,
            treatmentLogId: fee.treatmentLogId,
            treatmentFeeId: fee.id,
            paymentId: params.paymentId || '',
            branchId: fee.branchId || primaryEntry.branchId || '',
            grossAmount: fromPaisa(refundPaisa),
            commissionRatePercent: Math.round(rateRatio * 10000) / 100,
            doctorShare: -fromPaisa(docReversalPaisa),
            clinicShare: -fromPaisa(Math.max(0, refundPaisa - docReversalPaisa)),
            status: 'Reversed',
            periodMonth: todayStr.slice(0, 7),
            notes: `Auto commission reversal for refund ${refundReference} (${params.reason.trim()})`,
            createdById: actor.uid,
            createdByName: actor.name,
            createdAt: nowIso,
          };
          tx.set(doc(db, 'doctor_commission_ledger', revComId), revLedgerDoc);
        }
      }

      appendAuditInTx(tx, {
        actionType: 'REFUND_APPROVED',
        entityType: 'refunds',
        entityId: refundId,
        patientId: fee.patientId,
        patientName: fee.patientName,
        treatmentLogId: fee.treatmentLogId,
        treatmentFeeId: fee.id,
        invoiceId: fee.invoiceId || '',
        paymentId: params.paymentId || '',
        actorId: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        details: `Approved refund ${refundReference} of ৳${fromPaisa(refundPaisa)} via ${params.refundMethod} (Reason: ${params.reason.trim()})`,
      });
    });

    return refundReference;
  } catch (error) {
    if (error instanceof Error && !error.message.startsWith('{')) throw error;
    handleFirestoreError(error, OperationType.WRITE, 'refunds');
  }
}
