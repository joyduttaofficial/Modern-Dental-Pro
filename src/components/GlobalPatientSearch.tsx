import React, { useState, useEffect, useRef } from 'react';
import { Search, User, Phone, CornerDownLeft, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Patient } from '../types';

interface GlobalPatientSearchProps {
  setSelectedPatientId: (id: string | undefined) => void;
  setActiveTab: (tab: string) => void;
  placeholderClassName?: string;
}

export const GlobalPatientSearch: React.FC<GlobalPatientSearchProps> = ({
  setSelectedPatientId,
  setActiveTab,
}) => {
  const { patients, language } = useApp();
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Close search dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Filter patients based on query (name or phone)
  const trimmedQuery = query.trim().toLowerCase();
  const filteredPatients = trimmedQuery
    ? patients.filter(
        (patient) =>
          patient.name.toLowerCase().includes(trimmedQuery) ||
          patient.phone.toLowerCase().includes(trimmedQuery)
      )
    : [];

  const handleSelectPatient = (patient: Patient) => {
    setSelectedPatientId(patient.id);
    setActiveTab('patients');
    setQuery('');
    setIsOpen(false);
    setSelectedIndex(-1);
    if (inputRef.current) {
      inputRef.current.blur();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || filteredPatients.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < filteredPatients.length - 1 ? prev + 1 : prev));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : prev));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedIndex >= 0 && selectedIndex < filteredPatients.length) {
        handleSelectPatient(filteredPatients[selectedIndex]);
      } else if (filteredPatients.length === 1) {
        handleSelectPatient(filteredPatients[0]);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setSelectedIndex(-1);
    }
  };

  const clearSearch = () => {
    setQuery('');
    setSelectedIndex(-1);
    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  return (
    <div ref={containerRef} className="relative w-full max-w-xs sm:max-w-sm md:max-w-md">
      {/* Search Bar Container */}
      <div className="relative flex items-center">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
        
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
            setSelectedIndex(-1);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={
            language === 'bn'
              ? 'রোগীর নাম বা মোবাইল নম্বর দিয়ে খুঁজুন...'
              : 'Search patients by name or phone...'
          }
          className="w-full bg-slate-50 hover:bg-slate-100/75 focus:bg-white text-slate-800 text-xs font-medium pl-9 pr-8 py-2 rounded-2xl border border-slate-200/60 focus:border-blue-500/60 focus:ring-2 focus:ring-blue-500/10 outline-none shadow-2xs transition-all duration-200"
        />

        {query && (
          <button
            onClick={clearSearch}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-md hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Floating Dropdown Results */}
      {isOpen && query && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-white/95 backdrop-blur-md border border-slate-200/80 rounded-2xl shadow-xl z-50 overflow-hidden max-h-80 flex flex-col animate-in fade-in slide-in-from-top-1 duration-150">
          
          {/* Header */}
          <div className="px-4 py-2 bg-slate-50/50 border-b border-slate-100 flex items-center justify-between">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">
              {language === 'bn' ? `ফলাফল (${filteredPatients.length} জন)` : `Results (${filteredPatients.length} found)`}
            </span>
            <span className="text-[9px] text-slate-400 font-semibold flex items-center">
              <CornerDownLeft className="w-3 h-3 mr-0.5" /> Enter to select
            </span>
          </div>

          <div className="overflow-y-auto flex-1 divide-y divide-slate-100">
            {filteredPatients.length > 0 ? (
              filteredPatients.map((patient, index) => {
                const isSelected = index === selectedIndex;
                
                // Highlight matches in name or phone
                const highlightText = (text: string, search: string) => {
                  if (!search) return text;
                  const parts = text.split(new RegExp(`(${search})`, 'gi'));
                  return (
                    <span>
                      {parts.map((part, i) =>
                        part.toLowerCase() === search.toLowerCase() ? (
                          <mark key={i} className="bg-yellow-100 text-yellow-900 font-bold px-0.5 rounded-sm">
                            {part}
                          </mark>
                        ) : (
                          part
                        )
                      )}
                    </span>
                  );
                };

                return (
                  <button
                    key={patient.id}
                    onClick={() => handleSelectPatient(patient)}
                    onMouseEnter={() => setSelectedIndex(index)}
                    className={`w-full px-4 py-3 flex items-center justify-between text-left transition duration-150 ${
                      isSelected 
                        ? 'bg-blue-50/80 text-blue-900' 
                        : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        isSelected 
                          ? 'bg-blue-100 text-blue-700' 
                          : 'bg-slate-100 text-slate-500'
                      } transition`}>
                        <User className="w-4 h-4" />
                      </div>
                      
                      <div className="min-w-0">
                        <div className="font-bold text-xs truncate">
                          {highlightText(patient.name, query)}
                        </div>
                        <div className="flex items-center text-[10px] text-slate-500 font-medium mt-0.5 space-x-2">
                          <span className="flex items-center">
                            <Phone className="w-2.5 h-2.5 mr-0.5" />
                            {highlightText(patient.phone, query)}
                          </span>
                          <span>•</span>
                          <span>
                            {patient.age} {language === 'bn' ? 'বছর' : 'years'} • {patient.gender === 'male' ? (language === 'bn' ? 'পুরুষ' : 'Male') : patient.gender === 'female' ? (language === 'bn' ? 'মহিলা' : 'Female') : (language === 'bn' ? 'অন্যান্য' : 'Other')}
                          </span>
                        </div>
                      </div>
                    </div>

                    {isSelected && (
                      <span className="text-[10px] text-blue-600 font-extrabold uppercase tracking-widest shrink-0 bg-blue-50 px-2 py-1 rounded-lg">
                        {language === 'bn' ? 'প্রোফাইল' : 'Profile'}
                      </span>
                    )}
                  </button>
                );
              })
            ) : (
              <div className="p-8 text-center">
                <div className="w-10 h-10 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto mb-2">
                  <Search className="w-5 h-5" />
                </div>
                <p className="text-xs font-bold text-slate-500">
                  {language === 'bn' ? 'কোনো রোগী পাওয়া যায়নি' : 'No patient matched your query'}
                </p>
                <p className="text-[10px] text-slate-400 mt-1">
                  {language === 'bn'
                    ? 'অনুগ্রহ করে রোগীর নাম বা পুরো ফোন নম্বর চেক করুন।'
                    : 'Check spelling or try using phone number.'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
