import React, { useMemo, useState } from 'react';
import { Appointment } from '../types';
import {
  Calendar,
  Clock,
  Check,
  Lock,
  Plus,
  RotateCcw,
  Sparkles,
  UserCheck,
  X,
  AlertCircle
} from 'lucide-react';

export interface TimeSlotSelection {
  date: string;
  time: string;
}

export interface ChamberSession {
  id: 'morning' | 'afternoon' | 'evening';
  labelBn: string;
  labelEn: string;
  times: string[];
}

export const CHAMBER_SESSIONS: ChamberSession[] = [
  {
    id: 'morning',
    labelBn: 'সকাল সেশন (৯:০০ AM – ১২:৩০ PM)',
    labelEn: 'Morning (9:00 AM – 12:30 PM)',
    times: ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30']
  },
  {
    id: 'afternoon',
    labelBn: 'দুপুর সেশন (১:০০ PM – ৪:৩০ PM)',
    labelEn: 'Afternoon (1:00 PM – 4:30 PM)',
    times: ['13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30']
  },
  {
    id: 'evening',
    labelBn: 'বিকাল ও সন্ধ্যা (৫:০০ PM – ৯:৩০ PM)',
    labelEn: 'Evening (5:00 PM – 9:30 PM)',
    times: ['17:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00', '21:30']
  }
];

export const ALL_CHAMBER_TIMES: string[] = CHAMBER_SESSIONS.flatMap((s) => s.times);

export function getLocalDateStr(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatTime12h(time24: string): string {
  if (!time24 || !time24.includes(':')) return time24;
  const [hStr, mStr] = time24.split(':');
  const h = parseInt(hStr, 10);
  if (Number.isNaN(h)) return time24;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${period}`;
}

export function getActiveAppointmentForSlot(
  appointments: Appointment[],
  date: string,
  time: string,
  doctorId?: string
): Appointment | undefined {
  return appointments.find((app) => {
    if (app.date !== date || app.time !== time) return false;
    if (app.status === 'Cancelled' || app.status === 'Waitlist') return false;
    if (doctorId) {
      return app.doctorId === doctorId || !app.doctorId;
    }
    return true;
  });
}

interface AppointmentSlotPickerProps {
  appointments: Appointment[];
  selectedSlots: TimeSlotSelection[];
  onChangeSlots: (slots: TimeSlotSelection[]) => void;
  language: 'bn' | 'en';
  onReleaseSlot?: (app: Appointment) => Promise<void> | void;
  initialBrowseDate?: string;
  selectedDoctorId?: string;
}

export const AppointmentSlotPicker: React.FC<AppointmentSlotPickerProps> = ({
  appointments,
  selectedSlots,
  onChangeSlots,
  language,
  onReleaseSlot,
  initialBrowseDate,
  selectedDoctorId
}) => {
  const todayStr = getLocalDateStr(0);
  const tomorrowStr = getLocalDateStr(1);
  const dayAfterStr = getLocalDateStr(2);

  const [browseDate, setBrowseDate] = useState<string>(
    initialBrowseDate || selectedSlots[0]?.date || todayStr
  );
  const [multiMode, setMultiMode] = useState<boolean>(selectedSlots.length > 1);
  const [customTime, setCustomTime] = useState<string>('10:15');
  const [customError, setCustomError] = useState<string>('');
  const [confirmReleaseApp, setConfirmReleaseApp] = useState<Appointment | null>(null);
  const [releasingId, setReleasingId] = useState<string | null>(null);

  const activeBookingsForDate = useMemo(() => {
    return appointments
      .filter((a) => {
        if (a.date !== browseDate || a.status === 'Cancelled' || a.status === 'Waitlist') return false;
        if (selectedDoctorId) {
          return a.doctorId === selectedDoctorId || !a.doctorId;
        }
        return true;
      })
      .sort((a, b) => a.time.localeCompare(b.time));
  }, [appointments, browseDate, selectedDoctorId]);

  const bookedTimeMap = useMemo(() => {
    const map = new Map<string, Appointment>();
    for (const app of activeBookingsForDate) {
      if (!map.has(app.time)) {
        map.set(app.time, app);
      }
    }
    return map;
  }, [activeBookingsForDate]);

  const offGridBookings = useMemo(() => {
    return activeBookingsForDate.filter((a) => !ALL_CHAMBER_TIMES.includes(a.time));
  }, [activeBookingsForDate]);

  const freeTimesForDate = useMemo(() => {
    return ALL_CHAMBER_TIMES.filter((t) => !bookedTimeMap.has(t));
  }, [bookedTimeMap]);

  const nextFreeTime = freeTimesForDate[0] || null;

  const isSelected = (date: string, time: string) =>
    selectedSlots.some((s) => s.date === date && s.time === time);

  const handleToggleSlot = (time: string) => {
    setCustomError('');
    if (bookedTimeMap.has(time)) return;

    if (!multiMode) {
      // Single appointment quick-select: replaces selection cleanly
      onChangeSlots([{ date: browseDate, time }]);
      return;
    }

    // Multi-visit mode: toggle slot
    if (isSelected(browseDate, time)) {
      const remaining = selectedSlots.filter(
        (s) => !(s.date === browseDate && s.time === time)
      );
      onChangeSlots(remaining);
    } else {
      const next = [...selectedSlots, { date: browseDate, time }].sort(
        (a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)
      );
      onChangeSlots(next);
    }
  };

  const handleUseCustomTime = () => {
    setCustomError('');
    if (!customTime) return;
    const conflict = bookedTimeMap.get(customTime);
    if (conflict) {
      setCustomError(
        language === 'bn'
          ? `${formatTime12h(customTime)} সময়ে ইতোমধ্যে "${conflict.patientName}" এর অ্যাপয়েন্টমেন্ট রয়েছে!`
          : `${formatTime12h(customTime)} is already booked for ${conflict.patientName}!`
      );
      return;
    }

    if (!multiMode) {
      onChangeSlots([{ date: browseDate, time: customTime }]);
    } else if (!isSelected(browseDate, customTime)) {
      onChangeSlots(
        [...selectedSlots, { date: browseDate, time: customTime }].sort(
          (a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)
        )
      );
    }
  };

  const handleConfirmRelease = async (app: Appointment) => {
    if (!onReleaseSlot) return;
    setReleasingId(app.id);
    try {
      await onReleaseSlot(app);
      setConfirmReleaseApp(null);
      // Automatically pre-select the newly freed slot for easy re-booking
      if (!multiMode) {
        onChangeSlots([{ date: app.date, time: app.time }]);
      }
    } finally {
      setReleasingId(null);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* 1. Date Bar & Multi-Visit Mode Toggle */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
            <span>
              {language === 'bn'
                ? 'তারিখ ও ডক্টরের ফাঁকা সময় নির্বাচন করুন'
                : 'Select Date & Available Chamber Slot'}
            </span>
          </span>

          <button
            type="button"
            onClick={() => setMultiMode(!multiMode)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1 ${
              multiMode
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300 hover:text-blue-700'
            }`}
          >
            <Plus className="w-3 h-3" />
            <span>
              {multiMode
                ? language === 'bn'
                  ? 'একাধিক স্লট চালু'
                  : 'Multi-Slot On'
                : language === 'bn'
                ? 'একাধিক ভিজিট যোগ'
                : 'Multi-Visit'}
            </span>
          </button>
        </div>

        {/* Quick Date Chips + Date Input */}
        <div className="flex flex-wrap items-center gap-2">
          {[
            { date: todayStr, labelBn: 'আজ', labelEn: 'Today' },
            { date: tomorrowStr, labelBn: 'আগামীকাল', labelEn: 'Tomorrow' },
            { date: dayAfterStr, labelBn: 'পরশু', labelEn: 'In 2 Days' }
          ].map((item) => {
            const active = browseDate === item.date;
            return (
              <button
                key={item.date}
                type="button"
                onClick={() => {
                  setBrowseDate(item.date);
                  setCustomError('');
                  setConfirmReleaseApp(null);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {language === 'bn' ? item.labelBn : item.labelEn}
              </button>
            );
          })}

          <input
            type="date"
            value={browseDate}
            onChange={(e) => {
              if (e.target.value) {
                setBrowseDate(e.target.value);
                setCustomError('');
                setConfirmReleaseApp(null);
              }
            }}
            className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-700 focus:ring-2 focus:ring-blue-500 outline-none tabular-nums"
          />
        </div>

        {/* Real-time Availability Summary & Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 text-[11px]">
          <div className="flex flex-wrap items-center gap-3 font-semibold text-slate-600 tabular-nums">
            <span className="flex items-center gap-1.5 text-emerald-700 font-bold">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
              {language === 'bn'
                ? `ফাঁকা আছে: ${freeTimesForDate.length} টি`
                : `Free: ${freeTimesForDate.length}`}
            </span>
            <span className="text-slate-300">·</span>
            <span className="flex items-center gap-1.5 text-rose-700 font-bold">
              <span className="w-2.5 h-2.5 rounded-sm bg-rose-400 inline-block" />
              {language === 'bn'
                ? `বুকড: ${activeBookingsForDate.length} টি`
                : `Booked: ${activeBookingsForDate.length}`}
            </span>
          </div>

          {nextFreeTime && (
            <button
              type="button"
              onClick={() => handleToggleSlot(nextFreeTime)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3 h-3" />
              <span>
                {language === 'bn'
                  ? `পরবর্তী ফাঁকা: ${formatTime12h(nextFreeTime)}`
                  : `Next Free: ${formatTime12h(nextFreeTime)}`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Release Confirmation Banner if receptionist clicked a Booked slot */}
      {confirmReleaseApp && onReleaseSlot && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-extrabold text-amber-900">
                {language === 'bn'
                  ? `${formatTime12h(confirmReleaseApp.time)} এর রোগী "${confirmReleaseApp.patientName}" কি আসতে পারবেন না?`
                  : `Cannot "${confirmReleaseApp.patientName}" attend at ${formatTime12h(confirmReleaseApp.time)}?`}
              </p>
              <p className="text-[11px] text-amber-800 mt-0.5">
                {language === 'bn'
                  ? 'নিশ্চিত করলে এই অ্যাপয়েন্টমেন্টটি বাতিল হবে এবং এই সময়টি সাথে সাথে নতুন রোগীর জন্য ফাঁকা হয়ে যাবে।'
                  : 'Releasing this booking marks it absent/cancelled and immediately frees the time slot.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmReleaseApp(null)}
              className="text-amber-700 hover:text-amber-900 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmReleaseApp(null)}
              className="px-3 py-1.5 rounded-lg bg-white border border-amber-200 text-amber-900 font-bold text-[11px] cursor-pointer hover:bg-amber-100/60"
            >
              {language === 'bn' ? 'না, বহাল রাখুন' : 'Keep Booked'}
            </button>
            <button
              type="button"
              disabled={releasingId === confirmReleaseApp.id}
              onClick={() => handleConfirmRelease(confirmReleaseApp)}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] cursor-pointer flex items-center gap-1 disabled:opacity-60"
            >
              <RotateCcw className="w-3 h-3" />
              <span>
                {releasingId === confirmReleaseApp.id
                  ? language === 'bn'
                    ? 'ফ্রি হচ্ছে...'
                    : 'Releasing...'
                  : language === 'bn'
                  ? 'হ্যাঁ, সময়টি ফ্রি করুন'
                  : 'Yes, Release Slot'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* 2. Chamber Sessions Visual Slot Grid */}
      <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
        {CHAMBER_SESSIONS.map((session) => (
          <div key={session.id} className="space-y-1.5">
            <p className="text-[11px] font-bold text-slate-500">
              {language === 'bn' ? session.labelBn : session.labelEn}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {session.times.map((time) => {
                const bookedApp = bookedTimeMap.get(time);
                const selected = isSelected(browseDate, time);

                if (bookedApp) {
                  return (
                    <div
                      key={time}
                      className="rounded-xl border border-rose-200 bg-rose-50/70 px-2.5 py-2 flex flex-col justify-between text-left"
                      title={
                        language === 'bn'
                          ? `বুকড: ${bookedApp.patientName}`
                          : `Booked by ${bookedApp.patientName}`
                      }
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-extrabold text-rose-800 font-mono tabular-nums">
                          {formatTime12h(time)}
                        </span>
                        <Lock className="w-3 h-3 text-rose-500 shrink-0" />
                      </div>
                      <p className="text-[10px] font-bold text-rose-700 truncate mt-0.5">
                        {bookedApp.patientName}
                      </p>
                      <div className="flex items-center justify-between mt-1 gap-1">
                        <span className="text-[9px] font-bold text-rose-600">
                          {bookedApp.status === 'Completed'
                            ? language === 'bn'
                              ? 'সম্পন্ন'
                              : 'Done'
                            : language === 'bn'
                            ? 'বুকড'
                            : 'Booked'}
                        </span>
                        {onReleaseSlot && bookedApp.status === 'Scheduled' && (
                          <button
                            type="button"
                            onClick={() => setConfirmReleaseApp(bookedApp)}
                            className="text-[9px] font-extrabold text-rose-700 hover:text-rose-950 underline cursor-pointer"
                          >
                            {language === 'bn' ? 'আসবে না?' : 'Release'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                }

                return (
                  <button
                    key={time}
                    type="button"
                    onClick={() => handleToggleSlot(time)}
                    className={`rounded-xl border px-2.5 py-2 text-left transition cursor-pointer flex flex-col justify-between ${
                      selected
                        ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                        : 'bg-white border-emerald-200 hover:border-emerald-500 hover:bg-emerald-50/50 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-[11px] font-extrabold font-mono tabular-nums ${
                          selected ? 'text-white' : 'text-slate-800'
                        }`}
                      >
                        {formatTime12h(time)}
                      </span>
                      {selected ? (
                        <Check className="w-3.5 h-3.5 text-white shrink-0" />
                      ) : (
                        <Clock className="w-3 h-3 text-emerald-600 shrink-0" />
                      )}
                    </div>
                    <span
                      className={`text-[10px] font-bold mt-1 ${
                        selected ? 'text-blue-100' : 'text-emerald-700'
                      }`}
                    >
                      {selected
                        ? language === 'bn'
                          ? 'নির্বাচিত'
                          : 'Selected'
                        : language === 'bn'
                        ? 'ফাঁকা'
                        : 'Available'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {/* Any existing bookings at custom (non-30-min) times */}
        {offGridBookings.length > 0 && (
          <div className="pt-2 border-t border-slate-200/70 space-y-1.5">
            <p className="text-[11px] font-bold text-slate-500">
              {language === 'bn'
                ? 'কাস্টম সময়ের বুকিং:'
                : 'Other Custom-Time Bookings:'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {offGridBookings.map((app) => (
                <div
                  key={app.id}
                  className="rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-rose-900 truncate">
                      {formatTime12h(app.time)} · {app.patientName}
                    </p>
                  </div>
                  {onReleaseSlot && app.status === 'Scheduled' && (
                    <button
                      type="button"
                      onClick={() => setConfirmReleaseApp(app)}
                      className="text-[10px] font-extrabold text-rose-700 hover:text-rose-950 underline shrink-0 cursor-pointer"
                    >
                      {language === 'bn' ? 'আসবে না?' : 'Release'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 3. Custom Exact Time Fallback */}
      <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-slate-600">
            {language === 'bn'
              ? 'কাস্টম সময় দিতে চাইলে:'
              : 'Need an exact custom time?'}
          </span>
          <div className="flex items-center gap-2">
            <input
              type="time"
              value={customTime}
              onChange={(e) => {
                setCustomTime(e.target.value);
                setCustomError('');
              }}
              className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 outline-none focus:ring-1 focus:ring-blue-500 tabular-nums"
            />
            <button
              type="button"
              onClick={handleUseCustomTime}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-bold transition cursor-pointer whitespace-nowrap"
            >
              {language === 'bn' ? 'সময় সেট করুন' : 'Use Time'}
            </button>
          </div>
        </div>
        {customError && (
          <div className="text-[11px] font-bold text-rose-700 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{customError}</span>
          </div>
        )}
      </div>

      {/* 4. Selected Slots Summary */}
      <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-extrabold text-blue-900">
          <span className="flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-blue-600" />
            {language === 'bn'
              ? `নির্বাচিত সময় (${selectedSlots.length} টি):`
              : `Selected Slot(s) (${selectedSlots.length}):`}
          </span>
          {selectedSlots.length === 0 && (
            <span className="text-rose-600 font-bold">
              {language === 'bn'
                ? 'উপর থেকে একটি ফাঁকা সময় বেছে নিন'
                : 'Pick an available time above'}
            </span>
          )}
        </div>
        {selectedSlots.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {selectedSlots.map((slot) => {
              const conflict = getActiveAppointmentForSlot(
                appointments,
                slot.date,
                slot.time,
                selectedDoctorId
              );
              return (
                <div
                  key={`${slot.date}-${slot.time}`}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border tabular-nums ${
                    conflict
                      ? 'bg-rose-50 border-rose-300 text-rose-800'
                      : 'bg-white border-blue-200 text-blue-900'
                  }`}
                >
                  <span>
                    {slot.date} · {formatTime12h(slot.time)}
                  </span>
                  {conflict && (
                    <span className="text-[10px] text-rose-600 font-extrabold">
                      ({language === 'bn' ? 'বুকড!' : 'Clash!'})
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onChangeSlots(
                        selectedSlots.filter(
                          (s) => !(s.date === slot.date && s.time === slot.time)
                        )
                      )
                    }
                    className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    title={language === 'bn' ? 'সরান' : 'Remove'}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
