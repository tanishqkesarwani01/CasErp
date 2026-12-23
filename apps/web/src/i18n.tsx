import React, { createContext, useContext, useEffect, useState } from 'react';

export type Lang = 'en' | 'hi';

const dict: Record<Lang, Record<string, string>> = {
  en: {
    brandTitle: 'Centre for Advanced Studies',
    brandSub: 'AKTU, Lucknow · Educational ERP',
    portal: 'Public Portal',
    signIn: 'Sign In',
    signOut: 'Sign Out',
    applyAdmission: 'Apply for Admission',
    trackApplication: 'Track Application',
    verifyDocument: 'Verify Document',
    dashboard: 'Dashboard',
    users: 'Users & Roles',
    rolesMatrix: 'RBAC Matrix',
    circulars: 'Circulars',
    admissions: 'Admissions',
    academics: 'Academic Setup',
    timetable: 'Timetable',
    attendance: 'Attendance',
    fees: 'Fees & Ledger',
    exams: 'Examinations',
    lms: 'Course Notes',
    qrVerify: 'QR Verification',
    reports: 'Reports & Exports',
    auditLogs: 'Audit Log',
    settings: 'Settings',
    profile: 'My Profile',
    overview: 'Overview',
    administration: 'Administration',
    academicOps: 'Academics',
    financeOps: 'Finance & Exams',
    governance: 'Governance',
    save: 'Save',
    cancel: 'Cancel',
    create: 'Create',
    delete: 'Delete',
    edit: 'Edit',
    refresh: 'Refresh',
    search: 'Search',
    exportCsv: 'Export CSV',
    exportPdf: 'Export PDF',
    loading: 'Loading...',
    noRecords: 'No records yet',
    languageToggle: 'हिन्दी',
    setupTitle: 'Initial Institution Setup',
    setupSubtitle: 'Create the first Super Admin account to initialize CAS ERP. No demo data is loaded.',
    loginTitle: 'Portal Sign In',
    loginSubtitle: 'Enter your institutional email and password to continue.',
    email: 'Email Address',
    password: 'Password',
    fullName: 'Full Name',
    phone: 'Phone Number',
    status: 'Status',
    actions: 'Actions',
    present: 'Present',
    absent: 'Absent',
    defaulter: 'Defaulter',
    verified: 'Verified',
    tampered: 'Invalid / Tampered',
  },
  hi: {
    brandTitle: 'सेंटर फॉर एडवांस्ड स्टडीज़',
    brandSub: 'एकेटीयू, लखनऊ · शैक्षणिक ईआरपी',
    portal: 'सार्वजनिक पोर्टल',
    signIn: 'लॉग इन करें',
    signOut: 'लॉग आउट',
    applyAdmission: 'प्रवेश हेतु आवेदन',
    trackApplication: 'आवेदन की स्थिति',
    verifyDocument: 'दस्तावेज़ सत्यापन',
    dashboard: 'डैशबोर्ड',
    users: 'उपयोगकर्ता एवं भूमिकाएँ',
    rolesMatrix: 'अनुमति तालिका',
    circulars: 'परिपत्र एवं सूचनाएँ',
    admissions: 'प्रवेश प्रबंधन',
    academics: 'शैक्षणिक संरचना',
    timetable: 'समय-सारणी',
    attendance: 'उपस्थिति',
    fees: 'शुल्क एवं बहीखाता',
    exams: 'परीक्षाएँ एवं अंक',
    lms: 'पाठ्यक्रम नोट्स',
    qrVerify: 'क्यूआर सत्यापन',
    reports: 'रिपोर्ट एवं निर्यात',
    auditLogs: 'ऑडिट लॉग',
    settings: 'सेटिंग्स',
    profile: 'मेरी प्रोफ़ाइल',
    overview: 'अवलोकन',
    administration: 'प्रशासन',
    academicOps: 'शैक्षणिक कार्य',
    financeOps: 'वित्त एवं परीक्षा',
    governance: 'शासन एवं निगरानी',
    save: 'सहेजें',
    cancel: 'रद्द करें',
    create: 'बनाएँ',
    delete: 'हटाएँ',
    edit: 'संपादित करें',
    refresh: 'ताज़ा करें',
    search: 'खोजें',
    exportCsv: 'CSV निर्यात',
    exportPdf: 'PDF निर्यात',
    loading: 'लोड हो रहा है...',
    noRecords: 'अभी कोई रिकॉर्ड नहीं है',
    languageToggle: 'English',
    setupTitle: 'प्रारंभिक संस्थान सेटअप',
    setupSubtitle: 'CAS ERP शुरू करने के लिए पहला सुपर एडमिन खाता बनाएँ। कोई डेमो डेटा लोड नहीं किया गया है।',
    loginTitle: 'पोर्टल लॉग इन',
    loginSubtitle: 'जारी रखने के लिए अपना संस्थान ईमेल और पासवर्ड दर्ज करें।',
    email: 'ईमेल पता',
    password: 'पासवर्ड',
    fullName: 'पूरा नाम',
    phone: 'फ़ोन नंबर',
    status: 'स्थिति',
    actions: 'कार्रवाई',
    present: 'उपस्थित',
    absent: 'अनुपस्थित',
    defaulter: 'डिफ़ॉल्टर',
    verified: 'सत्यापित',
    tampered: 'अमान्य / छेड़छाड़',
  },
};

interface I18nContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  t: (key: string, fallback?: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = localStorage.getItem('cas_erp_lang');
    return saved === 'hi' ? 'hi' : 'en';
  });

  useEffect(() => {
    localStorage.setItem('cas_erp_lang', lang);
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = (next: Lang) => setLangState(next);
  const toggleLang = () => setLangState((prev) => (prev === 'en' ? 'hi' : 'en'));
  const t = (key: string, fallback?: string) => dict[lang][key] || fallback || dict.en[key] || key;

  return (
    <I18nContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
