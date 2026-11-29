import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  DoorOpen,
  Printer,
  Trash2,
  Users,
  Sparkles,
  CheckCircle2,
  X,
  Tag,
  ClipboardList,
  UserCheck,
} from 'lucide-react';
import {
  Exam,
  SchoolClass,
  Student,
  Teacher,
  User,
  ExamRoomPlan,
} from '../types/index.ts';
import { storage } from '../services/storage.ts';
import { formatKhmerDate, toKhmerNum } from '../utils/calculations.ts';
import { SCHOOL_LOGO_URL } from '../utils/schoolLogo.ts';

interface ExamRoomsViewProps {
  exams: Exam[];
  classes: SchoolClass[];
  students: Student[];
  teachers: Teacher[];
  currentUser: User;
  onRefresh: () => void;
}

export const ExamRoomsView: React.FC<ExamRoomsViewProps> = ({
  exams,
  classes,
  students,
  teachers,
  currentUser,
  onRefresh,
}) => {
  const [selectedExamId, setSelectedExamId] = useState<string>(exams[0]?.id || '');
  const [selectedGrade, setSelectedGrade] = useState<string>('ទាំងអស់');
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [seatsPerRoom, setSeatsPerRoom] = useState<number>(25);
  const [sortBy, setSortBy] = useState<'name' | 'studentId' | 'class'>('name');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [printModal, setPrintModal] = useState<{
    isOpen: boolean;
    mode: 'roster' | 'labels';
    rooms: ExamRoomPlan[];
  }>({
    isOpen: false,
    mode: 'roster',
    rooms: [],
  });

  useEffect(() => {
    if (printModal.isOpen) {
      document.body.classList.add('modal-print-active');
    } else {
      document.body.classList.remove('modal-print-active');
    }
    return () => {
      document.body.classList.remove('modal-print-active');
    };
  }, [printModal.isOpen]);

  const gradeLevels = useMemo(() => {
    const set = new Set<string>();
    classes.forEach((c) => {
      if (c.gradeLevel) set.add(c.gradeLevel);
    });
    return ['ទាំងអស់', ...Array.from(set)];
  }, [classes]);

  const filteredClassesForGrade = useMemo(() => {
    if (selectedGrade === 'ទាំងអស់') return classes;
    return classes.filter((c) => c.gradeLevel === selectedGrade);
  }, [classes, selectedGrade]);

  const effectiveClassIds = useMemo(() => {
    if (selectedClassIds.length > 0) return selectedClassIds;
    return filteredClassesForGrade.map((c) => c.id);
  }, [selectedClassIds, filteredClassesForGrade]);

  const candidateCount = useMemo(() => {
    const cSet = new Set(effectiveClassIds);
    return students.filter((s) => s.status === 'កំពុងសិក្សា' && cSet.has(s.classId)).length;
  }, [students, effectiveClassIds]);

  const roomPlans = useMemo(() => {
    return storage.getExamRooms(selectedExamId);
  }, [selectedExamId, students, classes, exams]);

  const handleToggleClass = (id: string) => {
    setSelectedClassIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleGenerate = () => {
    if (!selectedExamId) return;
    if (candidateCount === 0) {
      setToastMsg('មិនមានសិស្សកំពុងសិក្សានៅក្នុងថ្នាក់ដែលបានជ្រើសរើសទេ!');
      setTimeout(() => setToastMsg(null), 3500);
      return;
    }

    const created = storage.generateExamRooms(
      {
        examId: selectedExamId,
        gradeLevel: selectedGrade,
        classIds: effectiveClassIds,
        seatsPerRoom,
        sortBy,
      },
      currentUser.name
    );
    onRefresh();
    setToastMsg(
      `បានបង្កើតបន្ទប់ប្រឡងចំនួន ${created.length} បន្ទប់ និងលេខតុបេក្ខជនសរុប ${candidateCount} នាក់ដោយជោគជ័យ!`
    );
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleProctorChange = (room: ExamRoomPlan, slotIdx: 0 | 1, teacherName: string) => {
    const next = [...(room.proctorNames || [])];
    next[slotIdx] = teacherName;
    storage.updateExamRoomProctors(room.id, next, currentUser.name);
    onRefresh();
  };

  const handleDeleteRoom = (room: ExamRoomPlan) => {
    storage.deleteExamRoom(room.id, currentUser.name);
    onRefresh();
  };

  const openPrint = (mode: 'roster' | 'labels', roomsToPrint: ExamRoomPlan[]) => {
    setPrintModal({
      isOpen: true,
      mode,
      rooms: roomsToPrint,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold font-moul text-blue-950 flex items-center gap-2">
            <DoorOpen className="w-5 h-5 text-amber-600" />
            <span>ការគ្រប់គ្រងបន្ទប់ប្រឡង និងលេខតុបេក្ខជន</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            បែងចែកបេក្ខជនតាមបន្ទប់ រត់លេខតុស្វ័យប្រវត្តិ (001, 002...) ចាត់តាំងគ្រូអនុរក្ស និងបោះពុម្ពបញ្ជីបិទមុខបន្ទប់
          </p>
        </div>
        {roomPlans.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openPrint('roster', roomPlans)}
              className="px-3.5 py-2 text-xs font-bold bg-blue-950 hover:bg-blue-900 text-white rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Printer className="w-4 h-4 text-amber-400" />
              <span>បោះពុម្ពបញ្ជីបិទមុខបន្ទប់ទាំងអស់</span>
            </button>
            <button
              type="button"
              onClick={() => openPrint('labels', roomPlans)}
              className="px-3.5 py-2 text-xs font-bold bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <Tag className="w-4 h-4 text-amber-700" />
              <span>បោះពុម្ពស្លាកលេខតុទាំងអស់</span>
            </button>
          </div>
        )}
      </div>

      {toastMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Room Generator Panel */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
          <Sparkles className="w-4 h-4 text-amber-600" />
          <h3 className="text-sm font-bold text-slate-900">
            បង្កើតផែនការបន្ទប់ប្រឡង និងលេខតុស្វ័យប្រវត្តិ
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              សម័យប្រឡង
            </label>
            <select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-800"
            >
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title} ({ex.date})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              កម្រិតថ្នាក់
            </label>
            <select
              value={selectedGrade}
              onChange={(e) => {
                setSelectedGrade(e.target.value);
                setSelectedClassIds([]);
              }}
              className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-800"
            >
              {gradeLevels.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              ចំនួនបេក្ខជនក្នុង ១ បន្ទប់ (តុ)
            </label>
            <input
              type="number"
              min={5}
              max={60}
              value={seatsPerRoom}
              onChange={(e) => setSeatsPerRoom(Math.max(5, Math.min(60, Number(e.target.value) || 25)))}
              className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              លំដាប់រៀបលេខតុបេក្ខជន
            </label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'name' | 'studentId' | 'class')}
              className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-800"
            >
              <option value="name">តាមអក្ខរក្រមឈ្មោះសិស្ស</option>
              <option value="studentId">តាមអត្តលេខសិស្ស</option>
              <option value="class">តាមថ្នាក់រៀន</option>
            </select>
          </div>
        </div>

        {/* Class checkboxes */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-bold text-slate-700">
              ជ្រើសរើសថ្នាក់រៀនចូលរួមប្រឡង (បើមិនគូស = ជ្រើសគ្រប់ថ្នាក់ក្នុងកម្រិតនេះ)៖
            </span>
            <span className="text-[11px] font-bold text-blue-900">
              បេក្ខជនសរុប៖ {candidateCount} នាក់ (~{Math.max(1, Math.ceil(candidateCount / seatsPerRoom))} បន្ទប់)
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {filteredClassesForGrade.map((cls) => {
              const checked = selectedClassIds.includes(cls.id);
              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => handleToggleClass(cls.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                    checked
                      ? 'bg-blue-950 text-white border-blue-950 shadow-2xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {cls.name} ({students.filter((s) => s.classId === cls.id && s.status === 'កំពុងសិក្សា').length})
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={handleGenerate}
            className="px-5 py-2.5 bg-gradient-to-r from-blue-900 to-indigo-900 hover:from-blue-800 hover:to-indigo-800 text-white text-xs font-bold rounded-xl shadow-md flex items-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>បង្កើតបន្ទប់ប្រឡង & លេខតុឥឡូវនេះ</span>
          </button>
        </div>
      </div>

      {/* Generated Room Cards */}
      {roomPlans.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {roomPlans.map((room) => (
            <div
              key={room.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4"
            >
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 text-xs font-bold bg-blue-950 text-amber-300 rounded-lg">
                      {room.roomName}
                    </span>
                    <span className="text-xs font-bold text-slate-700">{room.gradeLevel}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {room.examTitle} · កាលបរិច្ឆេទ៖ {formatKhmerDate(room.examDate)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="px-2.5 py-1 text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    {room.seats.length} នាក់
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteRoom(room)}
                    title="លុបបន្ទប់នេះ"
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Proctors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1 mb-1">
                    <UserCheck className="w-3.5 h-3.5 text-blue-800" />
                    <span>គ្រូអនុរក្សទី ១</span>
                  </label>
                  <select
                    value={room.proctorNames?.[0] || ''}
                    onChange={(e) => handleProctorChange(room, 0, e.target.value)}
                    className="w-full text-xs p-2 bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="">-- ជ្រើសរើសគ្រូអនុរក្ស --</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.name}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1 mb-1">
                    <UserCheck className="w-3.5 h-3.5 text-blue-800" />
                    <span>គ្រូអនុរក្សទី ២</span>
                  </label>
                  <select
                    value={room.proctorNames?.[1] || ''}
                    onChange={(e) => handleProctorChange(room, 1, e.target.value)}
                    className="w-full text-xs p-2 bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="">-- ជ្រើសរើសគ្រូអនុរក្ស --</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.name}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Preview Table */}
              <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 text-slate-700 sticky top-0">
                    <tr>
                      <th className="py-2 px-2 text-center w-12">ល.រ</th>
                      <th className="py-2 px-2.5 text-center w-16">លេខតុ</th>
                      <th className="py-2 px-2.5">អត្តលេខ</th>
                      <th className="py-2 px-2.5">ឈ្មោះបេក្ខជន</th>
                      <th className="py-2 px-2.5 text-center">ភេទ</th>
                      <th className="py-2 px-2.5">ថ្នាក់</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {room.seats.map((seat, idx) => (
                      <tr key={seat.studentId} className="hover:bg-slate-50">
                        <td className="py-1.5 px-2 text-center font-english tabular-nums text-black">
                          {String(idx + 1).padStart(3, '0')}
                        </td>
                        <td className="py-1.5 px-2.5 text-center font-mono font-bold text-blue-950">
                          {seat.seatLabel}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono text-slate-600">{seat.studentCode}</td>
                        <td className="py-1.5 px-2.5 font-semibold text-slate-900">{seat.khmerName}</td>
                        <td className="py-1.5 px-2.5 text-center">{seat.gender}</td>
                        <td className="py-1.5 px-2.5 text-slate-600">{seat.className}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Per-Room Print Buttons */}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => openPrint('roster', [room])}
                  className="flex-1 py-2 px-3 bg-blue-50 hover:bg-blue-100 text-blue-950 border border-blue-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  <span>បញ្ជីបិទមុខបន្ទប់ (A4)</span>
                </button>
                <button
                  type="button"
                  onClick={() => openPrint('labels', [room])}
                  className="flex-1 py-2 px-3 bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Tag className="w-3.5 h-3.5" />
                  <span>ស្លាកលេខតុបេក្ខជន</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
          មិនទាន់មានផែនការបន្ទប់ប្រឡងសម្រាប់សម័យប្រឡងនេះទេ។ សូមជ្រើសរើសថ្នាក់រៀន និងចុច «បង្កើតបន្ទប់ប្រឡង & លេខតុ» ខាងលើ។
        </div>
      )}

      {/* Official A4 Print Portal Modal */}
      {printModal.isOpen &&
        createPortal(
          <div
            id="official-print-modal-overlay"
            className="fixed inset-0 bg-slate-900/75 z-50 flex items-start justify-center p-2 sm:p-4 overflow-y-auto print:p-0 print:bg-white print:static"
          >
            <div
              id="official-print-modal-card"
              className="bg-white rounded-2xl max-w-4xl w-full p-4 sm:p-8 shadow-2xl my-4 print:shadow-none print:p-0 print:my-0 print:max-w-none"
            >
              <div className="no-print flex items-center justify-between pb-4 mb-5 border-b border-slate-200 gap-3 flex-wrap">
                <h3 className="text-sm font-bold font-moul text-slate-900">
                  {printModal.mode === 'roster'
                    ? 'បញ្ជីឈ្មោះបេក្ខជនប្រឡងបិទមុខបន្ទប់ (A4)'
                    : 'ស្លាកលេខតុបេក្ខជនប្រឡង (កាត់បិទលើតុ)'}
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-4 py-2 bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-amber-400" />
                    <span>បោះពុម្ព (Print A4)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintModal({ isOpen: false, mode: 'roster', rooms: [] })}
                    className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div id="official-print-sheet" className="space-y-8 font-khmer text-slate-900">
                {printModal.mode === 'roster' ? (
                  printModal.rooms.map((room, rIdx) => (
                    <div
                      key={room.id}
                      className={rIdx > 0 ? 'pt-6 border-t-2 border-dashed border-slate-300 break-before-page' : ''}
                    >
                      {/* MoEYS Official Header */}
                      <div className="flex items-start justify-between text-xs pb-3 border-b-2 border-slate-900 mb-4">
                        <div className="space-y-0.5">
                          <div className="font-moul text-[11px]">ក្រសួងអប់រំ យុវជន និងកីឡា</div>
                          <div>មន្ទីរអប់រំ យុវជន និងកីឡា ខេត្តកំពង់ចាម</div>
                          <div className="font-moul text-[11px] text-blue-950">
                            វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់
                          </div>
                        </div>
                        <img
                          src={SCHOOL_LOGO_URL}
                          alt="School Logo"
                          className="w-14 h-14 object-contain rounded-full border border-amber-400"
                        />
                        <div className="text-center space-y-0.5">
                          <div className="font-moul text-[11px]">ព្រះរាជាណាចក្រកម្ពុជា</div>
                          <div className="font-moul text-[11px]">ជាតិ សាសនា ព្រះមហាក្សត្រ</div>
                          <div className="text-amber-600 font-bold">❖ ❖ ❖</div>
                        </div>
                      </div>

                      <div className="text-center mb-4">
                        <h4 className="font-moul text-sm text-blue-950">
                          បញ្ជីឈ្មោះបេក្ខជនប្រឡង — {room.roomName}
                        </h4>
                        <div className="text-xs text-slate-700 mt-1">
                          សម័យប្រឡង៖ <strong>{room.examTitle}</strong> · កម្រិត៖{' '}
                          <strong>{room.gradeLevel}</strong> · កាលបរិច្ឆេទ៖{' '}
                          <strong>{formatKhmerDate(room.examDate)}</strong>
                        </div>
                        <div className="text-xs text-slate-700 mt-0.5">
                          គ្រូអនុរក្ស៖{' '}
                          <strong>
                            {room.proctorNames && room.proctorNames.filter(Boolean).length > 0
                              ? room.proctorNames.filter(Boolean).join(' និង ')
                              : '................................................'}
                          </strong>
                        </div>
                      </div>

                      <table className="w-full border-collapse border border-black text-xs text-black bg-white">
                        <thead>
                          <tr className="bg-[#ffff00]">
                            <th className="border border-black py-1.5 px-2 text-center w-12 font-bold">ល.រ</th>
                            <th className="border border-black py-1.5 px-2 text-center w-20 font-bold">លេខតុ</th>
                            <th className="border border-black py-1.5 px-2 text-left font-bold">អត្តលេខ</th>
                            <th className="border border-black py-1.5 px-2 text-left font-bold">គោត្តនាម និងនាម</th>
                            <th className="border border-black py-1.5 px-2 text-center w-14 font-bold">ភេទ</th>
                            <th className="border border-black py-1.5 px-2 text-left font-bold">ថ្នាក់</th>
                            <th className="border border-black py-1.5 px-2 text-center w-28 font-bold">ហត្ថលេខា/ផ្សេងៗ</th>
                          </tr>
                        </thead>
                        <tbody>
                          {room.seats.map((seat, idx) => (
                            <tr key={seat.studentId}>
                              <td className="border border-black py-1.5 px-2 text-center font-english tabular-nums">
                                {String(idx + 1).padStart(3, '0')}
                              </td>
                              <td className="border border-black py-1.5 px-2 text-center font-mono font-bold">
                                {seat.seatLabel}
                              </td>
                              <td className="border border-black py-1.5 px-2 font-mono">
                                {seat.studentCode}
                              </td>
                              <td className="border border-black py-1.5 px-2 font-semibold">
                                {seat.khmerName}
                              </td>
                              <td className="border border-black py-1.5 px-2 text-center">
                                {seat.gender}
                              </td>
                              <td className="border border-black py-1.5 px-2">{seat.className}</td>
                              <td className="border border-black py-1.5 px-2"></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      <div className="mt-5 flex justify-between text-xs px-4 signature-block">
                        <div className="text-center">
                          <div>បានឃើញ និងឯកភាព</div>
                          <div className="font-moul text-[11px] mt-1">នាយកវិទ្យាល័យ</div>
                        </div>
                        <div className="text-center">
                          <div>ស្ទឹងត្រង់, {formatKhmerDate(room.examDate)}</div>
                          <div className="font-moul text-[11px] mt-1">ប្រធានមណ្ឌលប្រឡង / គ្រូអនុរក្ស</div>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  /* Cuttable Desk Seat Labels */
                  printModal.rooms.map((room, rIdx) => (
                    <div key={room.id} className={rIdx > 0 ? 'pt-6 break-before-page' : ''}>
                      <div className="text-center font-moul text-xs text-blue-950 mb-3">
                        ស្លាកលេខតុបេក្ខជន — {room.roomName} ({room.examTitle})
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 print-card-grid-portrait">
                        {room.seats.map((seat) => (
                          <div
                            key={seat.studentId}
                            className="border-2 border-dashed border-slate-700 rounded-xl p-3 text-center bg-white print-card-item space-y-1"
                          >
                            <div className="text-[10px] font-bold text-slate-600">
                              វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់
                            </div>
                            <div className="text-[11px] font-semibold text-blue-950">
                              {room.roomName} · {room.examTitle}
                            </div>
                            <div className="my-1.5 py-1.5 px-3 bg-slate-900 text-amber-300 rounded-lg font-mono text-2xl font-black tracking-wider">
                              តុលេខ {seat.seatLabel}
                            </div>
                            <div className="text-xs font-bold text-slate-900">{seat.khmerName}</div>
                            <div className="text-[11px] text-slate-600">
                              អត្តលេខ៖ <span className="font-mono font-bold">{seat.studentCode}</span> · {seat.className}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
