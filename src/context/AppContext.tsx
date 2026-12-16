import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  collection, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  setDoc,
  getDoc,
  getDocs,
  where,
  deleteField,
  query,
  orderBy
} from 'firebase/firestore';
import { db } from '../firebase';
import { hashPassword, verifyPassword } from '../utils/authCrypto';
import { 
  Language, 
  UserProfile, 
  Patient, 
  Treatment, 
  Appointment, 
  Prescription,
  UserPermissions,
  ClinicSettings,
  Transaction
} from '../types';
import { translations } from '../dictionary';

interface AppContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  currentUser: UserProfile | null;
  setCurrentUser: (user: UserProfile | null) => void;
  patients: Patient[];
  appointments: Appointment[];
  treatments: Treatment[];
  prescriptions: Prescription[];
  staffUsers: UserProfile[];
  transactions: Transaction[];
  clinicSettings: ClinicSettings | null;
  loading: boolean;
  hasSuperAdmin: boolean;
  
  // Translation Helper
  t: (key: string) => string;
  
  // Actions
  addPatient: (patient: Omit<Patient, 'id' | 'registeredAt'>) => Promise<string>;
  updatePatient: (id: string, patient: Partial<Patient>) => Promise<void>;
  deletePatient: (id: string) => Promise<void>;
  
  addAppointment: (appointment: Omit<Appointment, 'id'>) => Promise<string>;
  updateAppointment: (id: string, appointment: Partial<Appointment>) => Promise<void>;
  deleteAppointment: (id: string) => Promise<void>;
  
  addTreatment: (treatment: Omit<Treatment, 'id' | 'date'>) => Promise<string>;
  updateTreatment: (id: string, treatment: Partial<Treatment>) => Promise<void>;
  deleteTreatment: (id: string) => Promise<void>;
  
  addPrescription: (prescription: Omit<Prescription, 'id' | 'date'>) => Promise<string>;
  updatePrescription: (id: string, prescription: Partial<Prescription>) => Promise<void>;
  deletePrescription: (id: string) => Promise<void>;
  
  addStaffUser: (user: Omit<UserProfile, 'createdAt'> & { password?: string }) => Promise<void>;
  updateStaffUser: (id: string, user: Partial<UserProfile & { password?: string }>) => Promise<void>;
  deleteStaffUser: (id: string) => Promise<void>;
  
  addTransaction: (transaction: Omit<Transaction, 'id' | 'createdAt'>) => Promise<string>;
  deleteTransaction: (id: string) => Promise<void>;
  
  updateClinicSettings: (updates: Partial<ClinicSettings>) => Promise<void>;
  
  loginUser: (email: string, password: string, portal?: 'admin' | 'staff') => Promise<UserProfile>;
  registerDoctor: (name: string, email: string, password: string, clinicName?: string) => Promise<UserProfile>;
  changeOwnPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  logoutUser: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    return (localStorage.getItem('dental_lang') as Language) || 'bn';
  });
  
  const [currentUser, setCurrentUserState] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem('dental_user');
    return saved ? JSON.parse(saved) : null;
  });

  const [patients, setPatients] = useState<Patient[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [staffUsers, setStaffUsers] = useState<UserProfile[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [clinicSettings, setClinicSettings] = useState<ClinicSettings | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [staffLoaded, setStaffLoaded] = useState<boolean>(false);

  const hasSuperAdmin = staffUsers.some(u => u.role === 'admin');

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('dental_lang', lang);
  };

  const setCurrentUser = (user: UserProfile | null) => {
    setCurrentUserState(user);
    if (user) {
      localStorage.setItem('dental_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('dental_user');
    }
  };

  const t = (key: string): string => {
    if (translations[key]) {
      return translations[key][language];
    }
    return key;
  };

  // Set up real-time firebase synchronizations
  useEffect(() => {
    setLoading(true);

    // Queries
    const patientsQuery = query(collection(db, 'patients'));
    const appointmentsQuery = query(collection(db, 'appointments'), orderBy('date', 'asc'));
    const treatmentsQuery = query(collection(db, 'treatments'), orderBy('date', 'desc'));
    const prescriptionsQuery = query(collection(db, 'prescriptions'), orderBy('date', 'desc'));
    const staffQuery = query(collection(db, 'users'));
    const transactionsQuery = query(collection(db, 'transactions'), orderBy('createdAt', 'desc'));

    // Listeners
    const unsubPatients = onSnapshot(patientsQuery, (snapshot) => {
      const items: Patient[] = [];
      snapshot.forEach((doc) => {
        items.push({ id: doc.id, ...doc.data() } as Patient);
      });
      setPatients(items);
    }, (err) => console.error("Patients snapshot error", err));

    const unsubAppointments = onSnapshot(appointmentsQuery, (snapshot) => {
      const items: Appointment[] = [];
      snapshot.forEach((doc) => {
        items.push({ id: doc.id, ...doc.data() } as Appointment);
      });
      setAppointments(items);
    }, (err) => console.error("Appointments snapshot error", err));

    const unsubTreatments = onSnapshot(treatmentsQuery, (snapshot) => {
      const items: Treatment[] = [];
      snapshot.forEach((doc) => {
        items.push({ id: doc.id, ...doc.data() } as Treatment);
      });
      setTreatments(items);
    }, (err) => console.error("Treatments snapshot error", err));

    const unsubPrescriptions = onSnapshot(prescriptionsQuery, (snapshot) => {
      const items: Prescription[] = [];
      snapshot.forEach((doc) => {
        items.push({ id: doc.id, ...doc.data() } as Prescription);
      });
      setPrescriptions(items);
    }, (err) => console.error("Prescriptions snapshot error", err));

    const unsubStaff = onSnapshot(staffQuery, (snapshot) => {
      const items: UserProfile[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        items.push({
          uid: docSnap.id,
          name: data.name,
          email: data.email,
          role: data.role,
          designation: data.designation || '',
          isActive: data.isActive !== false,
          mustChangePassword: Boolean(data.mustChangePassword),
          createdBy: data.createdBy || '',
          lastLoginAt: data.lastLoginAt || '',
          permissions: data.permissions,
          createdAt: data.createdAt
        } as UserProfile);
      });
      items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      setStaffUsers(items);
      setStaffLoaded(true);
      setLoading(false);
    }, (err) => {
      console.error("Staff snapshot error", err);
      setStaffLoaded(true);
      setLoading(false);
    });

    const unsubTransactions = onSnapshot(transactionsQuery, (snapshot) => {
      const items: Transaction[] = [];
      snapshot.forEach((doc) => {
        items.push({ id: doc.id, ...doc.data() } as Transaction);
      });
      setTransactions(items);
    }, (err) => {
      console.error("Transactions snapshot error", err);
    });

    const settingsDocRef = doc(db, 'settings', 'global');
    const unsubSettings = onSnapshot(settingsDocRef, async (docSnap) => {
      if (docSnap.exists()) {
        setClinicSettings({ id: docSnap.id, ...docSnap.data() } as ClinicSettings);
      } else {
        const defaultSettings: ClinicSettings = {
          doctorName: "Dr. Ashraful Islam",
          doctorDegree: "BDS (Dhaka University)",
          doctorSpeciality: "Oral & Dental Surgeon • Dental Specialist",
          doctorReg: "12589",
          clinicName: "Hasimukh Dental Clinic",
          clinicAddress: "Dhanmondi-32, Dhaka, Bangladesh",
          clinicPhone: "+8801700000000",
          doctorSignature: "Dr. Ashraful Islam",
          drugCategories: [
            "অ্যান্টিবায়োটিক (Antibiotic)",
            "ব্যথানাশক (Pain Killer)",
            "মাউথওয়াশ (Mouthwash)",
            "ক্যালসিয়াম (Calcium)",
            "পেস্টিসাইড / অন্যান্য (Others)"
          ],
          presetSymptoms: [
            "প্রবল দাঁত ব্যথা (Severe Tooth Pain)",
            "মাড়ি থেকে রক্ত পড়া (Bleeding Gums)",
            "দাঁত শিরশির করা (Teeth Sensitivity)",
            "মাড়ি ফোলা (Gum Swelling)"
          ],
          presetDiagnosis: [
            "ইররিভার্সিবল পালপাইটিস (Irreversible Pulpitis)",
            "ডেন্টাল ক্যারিস (Dental Caries)",
            "জিনজিভাইটিস (Gingivitis)",
            "পেরিওডন্টাইটিস (Periodontitis)"
          ],
          presetMedicines: [
            { name: "Tab. Ace 500mg", dosage: "1+0+1", duration: "5 days", instructions: "খাওয়ার পর", category: "ব্যথানাশক (Pain Killer)" },
            { name: "Tab. Napa Extend 665mg", dosage: "1+1+1", duration: "3 days", instructions: "খাওয়ার পর", category: "ব্যথানাশক (Pain Killer)" },
            { name: "Capsule Moxacil 500mg", dosage: "1+1+1", duration: "7 days", instructions: "খাওয়ার পর", category: "অ্যান্টিবায়োটিক (Antibiotic)" }
          ],
          presetAdvices: [
            "কুসুম গরম পানিতে লবণ দিয়ে গড়গড়া করবেন",
            "শক্ত ও আঁশযুক্ত খাবার চিবিয়ে খাবেন না",
            "প্রতিদিন দুইবার খাওয়ার পর দাঁত ব্রাশ করবেন"
          ],
          expenseCategories: [
            "Dental Materials / ডেন্টাল সামগ্রী",
            "Rent / চেম্বার ভাড়া",
            "Staff Salary / স্টাফ বেতন",
            "Utilities / ইউটিলিটি বিল",
            "Marketing / প্রচার ও বিজ্ঞাপন",
            "Office Expense / অফিস খরচ",
            "Others / অন্যান্য"
          ],
          defaultVisitFee: 500,
          softwareName: "ডেন্টাল ম্যানেজার PRO",
          softwareSubtitle: "Dental Care Hub",
          softwareLogoType: "Stethoscope",
          softwareLogoImage: "",
          logoColor: "blue",
          loginTitleBn: "ডেন্টাল ক্লিনিক লগইন পোর্টাল",
          loginTitleEn: "Dental Practice Login Portal",
          loginSubtitleBn: "ডিজিটাল পেশেন্ট ও প্রেসক্রিপশন ম্যানেজমেন্ট সিস্টেম",
          loginSubtitleEn: "Digital Patient, Prescription & Staff Assistant Hub",
          prescriptionThemeColor: "emerald",
          prescriptionFooterBn: "পুনরায় আসার সময় এই প্রেসক্রিপশনটি সাথে নিয়ে আসবেন। যেকোনো সমস্যায় যোগাযোগ করুন।",
          prescriptionFooterEn: "Please bring this prescription on your next visit. In case of emergency, contact doctor.",
          showPoweredBy: true,
          poweredByName: "",
          poweredByLogo: "",
          poweredByUrl: ""
        };
        try {
          await setDoc(settingsDocRef, defaultSettings);
          setClinicSettings(defaultSettings);
        } catch (e) {
          console.error("Error setting default settings doc: ", e);
        }
      }
    }, (err) => console.error("Settings snapshot error", err));

    return () => {
      unsubPatients();
      unsubAppointments();
      unsubTreatments();
      unsubPrescriptions();
      unsubStaff();
      unsubTransactions();
      unsubSettings();
    };
  }, []);

  // Keep currently logged-in user synchronized with Firestore role, permissions, and active status
  useEffect(() => {
    if (!staffLoaded || !currentUser) return;

    const matched = staffUsers.find((u) => u.uid === currentUser.uid);
    if (!matched || matched.isActive === false) {
      setCurrentUser(null);
      return;
    }

    const permsChanged = JSON.stringify(matched.permissions) !== JSON.stringify(currentUser.permissions);
    if (
      matched.name !== currentUser.name ||
      matched.email !== currentUser.email ||
      matched.role !== currentUser.role ||
      (matched.designation || '') !== (currentUser.designation || '') ||
      Boolean(matched.mustChangePassword) !== Boolean(currentUser.mustChangePassword) ||
      permsChanged
    ) {
      setCurrentUser(matched);
    }
  }, [staffUsers, staffLoaded, currentUser]);
  // Patients Actions
  const addPatient = async (patient: Omit<Patient, 'id' | 'registeredAt'>) => {
    const docRef = await addDoc(collection(db, 'patients'), {
      ...patient,
      registeredAt: new Date().toISOString().split('T')[0],
      createdBy: currentUser?.uid || 'anonymous',
      createdByName: currentUser?.name || 'Doctor'
    });
    return docRef.id;
  };

  const updatePatient = async (id: string, patient: Partial<Patient>) => {
    const docRef = doc(db, 'patients', id);
    await updateDoc(docRef, patient);
  };

  const deletePatient = async (id: string) => {
    await deleteDoc(doc(db, 'patients', id));
  };

  // Appointments Actions
  const addAppointment = async (appointment: Omit<Appointment, 'id'>) => {
    const docRef = await addDoc(collection(db, 'appointments'), appointment);
    return docRef.id;
  };

  const updateAppointment = async (id: string, appointment: Partial<Appointment>) => {
    const docRef = doc(db, 'appointments', id);
    await updateDoc(docRef, appointment);
  };

  const deleteAppointment = async (id: string) => {
    await deleteDoc(doc(db, 'appointments', id));
  };

  // Treatments Actions
  const addTreatment = async (treatment: Omit<Treatment, 'id' | 'date'>) => {
    const docRef = await addDoc(collection(db, 'treatments'), {
      ...treatment,
      date: new Date().toISOString().split('T')[0],
      performedBy: currentUser?.uid || 'anonymous',
      performedByName: currentUser?.name || 'Doctor'
    });
    return docRef.id;
  };

  const updateTreatment = async (id: string, treatment: Partial<Treatment>) => {
    const docRef = doc(db, 'treatments', id);
    await updateDoc(docRef, treatment);
  };

  const deleteTreatment = async (id: string) => {
    await deleteDoc(doc(db, 'treatments', id));
  };

  // Prescriptions Actions
  const addPrescription = async (prescription: Omit<Prescription, 'id' | 'date'>) => {
    const docRef = await addDoc(collection(db, 'prescriptions'), {
      ...prescription,
      date: new Date().toISOString().split('T')[0],
      doctorName: currentUser?.name || 'Doctor'
    });
    return docRef.id;
  };

  const updatePrescription = async (id: string, prescription: Partial<Prescription>) => {
    const docRef = doc(db, 'prescriptions', id);
    await updateDoc(docRef, prescription);
  };

  const deletePrescription = async (id: string) => {
    await deleteDoc(doc(db, 'prescriptions', id));
  };

  // Staff / Assistants / Other Users Management (Created by Super Admin)
  const addStaffUser = async (user: Omit<UserProfile, 'createdAt'> & { password?: string }) => {
    const cleanEmail = user.email.toLowerCase().trim();
    const existingSnap = await getDocs(query(collection(db, 'users'), where('email', '==', cleanEmail)));
    if (!existingSnap.empty) {
      throw new Error(
        language === 'bn'
          ? 'এই ইমেইল দিয়ে ইতিমধ্যেই একটি অ্যাকাউন্ট তৈরি করা হয়েছে!'
          : 'An account with this email address already exists!'
      );
    }

    const cleanUid = user.uid || `staff_${Date.now()}`;
    const passwordHash = await hashPassword(user.password || '123456');

    await setDoc(doc(db, 'users', cleanUid), {
      uid: cleanUid,
      name: user.name.trim(),
      email: cleanEmail,
      passwordHash,
      role: user.role,
      designation: user.designation?.trim() || '',
      isActive: user.isActive !== false,
      mustChangePassword: Boolean(user.mustChangePassword),
      createdBy: currentUser?.name || currentUser?.uid || 'Super Admin',
      permissions: user.permissions,
      createdAt: new Date().toISOString()
    });
  };

  const updateStaffUser = async (id: string, user: Partial<UserProfile & { password?: string }>) => {
    const docRef = doc(db, 'users', id);
    const updates: any = { ...user };
    if (user.email) {
      const cleanEmail = user.email.toLowerCase().trim();
      const existingSnap = await getDocs(query(collection(db, 'users'), where('email', '==', cleanEmail)));
      const conflict = existingSnap.docs.find((d) => d.id !== id);
      if (conflict) {
        throw new Error(
          language === 'bn'
            ? 'এই ইমেইলটি অন্য একজন ইউজার ব্যবহার করছেন!'
            : 'This email is already assigned to another user!'
        );
      }
      updates.email = cleanEmail;
    }
    if (user.password && user.password.trim() !== '') {
      updates.passwordHash = await hashPassword(user.password);
      updates.password = deleteField();
    } else {
      delete updates.password;
    }
    await updateDoc(docRef, updates);
  };

  const deleteStaffUser = async (id: string) => {
    await deleteDoc(doc(db, 'users', id));
  };

  // Authenticate Super Admin or Super Admin-created Users against Firestore users collection
  const loginUser = async (email: string, password: string, portal: 'admin' | 'staff' = 'staff'): Promise<UserProfile> => {
    const lowerEmail = email.toLowerCase().trim();
    const userQuery = query(collection(db, 'users'), where('email', '==', lowerEmail));
    const snapshot = await getDocs(userQuery);

    if (snapshot.empty) {
      throw new Error(
        language === 'bn'
          ? 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়!'
          : 'Incorrect email or password!'
      );
    }

    let matchedDoc: { id: string; data: any } | null = null;
    for (const docSnap of snapshot.docs) {
      const data = docSnap.data();
      const verification = await verifyPassword(password, data.passwordHash, data.password);
      if (verification.valid) {
        matchedDoc = { id: docSnap.id, data: { ...data, _needsMigration: verification.needsMigration } };
        break;
      }
    }

    if (!matchedDoc) {
      throw new Error(
        language === 'bn'
          ? 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়!'
          : 'Incorrect email or password!'
      );
    }

    const foundUser = matchedDoc.data;

    if (foundUser.isActive === false) {
      throw new Error(
        language === 'bn'
          ? 'আপনার অ্যাকাউন্টটি সুপার অ্যাডমিন দ্বারা স্থগিত (Suspended) করা হয়েছে। অনুগ্রহ করে সুপার অ্যাডমিনের সাথে যোগাযোগ করুন।'
          : 'Your account has been suspended by the Super Admin. Please contact your administrator.'
      );
    }

    if (portal === 'admin' && foundUser.role !== 'admin') {
      const err: any = new Error(
        language === 'bn'
          ? 'এই অ্যাকাউন্টটি সুপার অ্যাডমিন কর্তৃক তৈরি স্টাফ/ডক্টর অ্যাকাউন্ট। অনুগ্রহ করে "ইউজার / স্টাফ লগইন" পোর্টাল থেকে লগইন করুন।'
          : 'This account was created by the Super Admin. Please sign in through the "Staff / User Login" portal.'
      );
      err.code = 'USE_STAFF_PORTAL';
      throw err;
    }

    const loginTimestamp = new Date().toISOString();
    try {
      const updatePayload: any = { lastLoginAt: loginTimestamp };
      if (foundUser._needsMigration) {
        updatePayload.passwordHash = await hashPassword(password);
        updatePayload.password = deleteField();
      }
      await updateDoc(doc(db, 'users', matchedDoc.id), updatePayload);
    } catch (e) {
      console.warn('Could not update login metadata:', e);
    }

    const profile: UserProfile = {
      uid: matchedDoc.id,
      name: foundUser.name,
      email: foundUser.email,
      role: foundUser.role,
      designation: foundUser.designation || '',
      isActive: foundUser.isActive !== false,
      mustChangePassword: Boolean(foundUser.mustChangePassword),
      createdBy: foundUser.createdBy || '',
      lastLoginAt: loginTimestamp,
      permissions: foundUser.permissions,
      createdAt: foundUser.createdAt
    };

    setCurrentUser(profile);
    return profile;
  };

  // First-time Super Admin registration (locked once a Super Admin exists)
  const registerDoctor = async (name: string, email: string, password: string, clinicName?: string): Promise<UserProfile> => {
    const existingAdminSnap = await getDocs(query(collection(db, 'users'), where('role', '==', 'admin')));
    if (!existingAdminSnap.empty) {
      throw new Error(
        language === 'bn'
          ? 'সুপার অ্যাডমিন অ্যাকাউন্ট ইতিমধ্যেই তৈরি করা আছে! নতুন স্টাফ বা ডক্টর অ্যাকাউন্ট শুধুমাত্র সুপার অ্যাডমিন ভেতর থেকে তৈরি করতে পারবেন।'
          : 'A Super Admin account is already configured. New staff/user accounts must be created by the Super Admin inside Staff Management.'
      );
    }

    const cleanEmail = email.toLowerCase().trim();
    const existingEmailSnap = await getDocs(query(collection(db, 'users'), where('email', '==', cleanEmail)));
    if (!existingEmailSnap.empty) {
      throw new Error(
        language === 'bn'
          ? 'এই ইমেইল দিয়ে ইতিমধ্যেই একটি অ্যাকাউন্ট রয়েছে!'
          : 'An account with this email already exists!'
      );
    }

    const cleanUid = `admin_${Date.now()}`;
    const passwordHash = await hashPassword(password);
    const createdAt = new Date().toISOString();

    const profile: UserProfile = {
      uid: cleanUid,
      name: name.trim(),
      email: cleanEmail,
      role: 'admin',
      designation: 'Super Admin',
      isActive: true,
      mustChangePassword: false,
      createdBy: 'Self Setup',
      lastLoginAt: createdAt,
      permissions: {
        canManagePatients: true,
        canManageAppointments: true,
        canManageTreatments: true,
        canManagePrescriptions: true,
        canManageStaff: true,
        canManageTransactions: true,
        canManageSettings: true
      },
      createdAt
    };

    await setDoc(doc(db, 'users', cleanUid), {
      ...profile,
      passwordHash
    });

    if (clinicName && clinicName.trim()) {
      try {
        await setDoc(doc(db, 'settings', 'global'), {
          clinicName: clinicName.trim(),
          doctorName: name.trim()
        }, { merge: true });
      } catch (e) {
        console.warn('Could not sync clinicName on setup:', e);
      }
    }

    setCurrentUser(profile);
    return profile;
  };

  const changeOwnPassword = async (currentPassword: string, newPassword: string): Promise<void> => {
    if (!currentUser) {
      throw new Error(language === 'bn' ? 'আপনি লগইন অবস্থায় নেই!' : 'You are not signed in.');
    }
    const userDocRef = doc(db, 'users', currentUser.uid);
    const userSnap = await getDoc(userDocRef);
    if (!userSnap.exists()) {
      throw new Error(language === 'bn' ? 'ইউজার প্রোফাইল পাওয়া যায়নি!' : 'User profile not found.');
    }

    const data = userSnap.data();
    const verification = await verifyPassword(currentPassword, data.passwordHash, data.password);
    if (!verification.valid) {
      throw new Error(
        language === 'bn' ? 'বর্তমান পাসওয়ার্ড সঠিক নয়!' : 'Current password is incorrect!'
      );
    }

    const newHash = await hashPassword(newPassword);
    await updateDoc(userDocRef, {
      passwordHash: newHash,
      password: deleteField(),
      mustChangePassword: false
    });

    setCurrentUser({
      ...currentUser,
      mustChangePassword: false
    });
  };

  const updateClinicSettings = async (updates: Partial<ClinicSettings>) => {
    const docRef = doc(db, 'settings', 'global');
    await setDoc(docRef, updates, { merge: true });
  };

  const addTransaction = async (tx: Omit<Transaction, 'id' | 'createdAt'>) => {
    const cleanId = `tx_${Date.now()}`;
    await setDoc(doc(db, 'transactions', cleanId), {
      ...tx,
      createdAt: new Date().toISOString()
    });
    return cleanId;
  };

  const deleteTransaction = async (id: string) => {
    await deleteDoc(doc(db, 'transactions', id));
  };

  const logoutUser = () => {
    setCurrentUser(null);
  };

  return (
    <AppContext.Provider value={{
      language,
      setLanguage,
      currentUser,
      setCurrentUser,
      patients,
      appointments,
      treatments,
      prescriptions,
      staffUsers,
      transactions,
      clinicSettings,
      loading,
      hasSuperAdmin,
      t,
      addPatient,
      updatePatient,
      deletePatient,
      addAppointment,
      updateAppointment,
      deleteAppointment,
      addTreatment,
      updateTreatment,
      deleteTreatment,
      addPrescription,
      updatePrescription,
      deletePrescription,
      addStaffUser,
      updateStaffUser,
      deleteStaffUser,
      addTransaction,
      deleteTransaction,
      updateClinicSettings,
      loginUser,
      registerDoctor,
      changeOwnPassword,
      logoutUser
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
