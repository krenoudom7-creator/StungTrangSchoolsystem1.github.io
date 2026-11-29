import React, { useState, useMemo } from 'react';
import {
  Library,
  BookOpen,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Edit3,
  X,
} from 'lucide-react';
import {
  Student,
  Teacher,
  SchoolClass,
  LibraryBook,
  LibraryItemCategory,
  BorrowRecord,
} from '../types/index.ts';
import { storage } from '../services/storage.ts';
import { getTodayLocalStr } from '../utils/calculations.ts';

interface LibraryViewProps {
  students: Student[];
  teachers: Teacher[];
  classes: SchoolClass[];
  onRefresh: () => void;
}

const CATEGORY_LABELS: Record<LibraryItemCategory, string> = {
  textbook: 'សៀវភៅពុម្ពក្រសួង',
  reference: 'ឯកសារយោង / វចនានុក្រម',
  literature: 'អក្សរសិល្ប៍ខ្មែរ',
  science: 'វិទ្យាសាស្ត្រ / គណិត',
  equipment: 'សម្ភារៈពិសោធន៍ / កីឡា',
};

export const LibraryView: React.FC<LibraryViewProps> = ({
  students,
  teachers,
  classes,
  onRefresh,
}) => {
  const [activeTab, setActiveTab] = useState<'borrows' | 'catalog'>('borrows');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | LibraryItemCategory>('all');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Issue borrow modal
  const [isBorrowModalOpen, setIsBorrowModalOpen] = useState(false);
  const [borrowBookId, setBorrowBookId] = useState('');
  const [borrowerType, setBorrowerType] = useState<'student' | 'teacher'>('student');
  const [borrowerId, setBorrowerId] = useState(students[0]?.id || '');
  const [borrowQty, setBorrowQty] = useState(1);
  const [borrowDate, setBorrowDate] = useState(() => getTodayLocalStr());
  const [dueDate, setDueDate] = useState(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + 14);
    return dt.toISOString().split('T')[0];
  });
  const [borrowNotes, setBorrowNotes] = useState('');

  // Book CRUD modal
  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<LibraryBook | null>(null);
  const [bookForm, setBookForm] = useState({
    code: '',
    title: '',
    author: 'ក្រសួងអប់រំ យុវជន និងកីឡា',
    category: 'textbook' as LibraryItemCategory,
    gradeLevel: 'ថ្នាក់ទី ១០',
    totalCopies: 30,
    shelfLocation: 'ធ្នើរ A-01',
  });

  const books = storage.getLibraryBooks();
  const borrowRecords = storage.getBorrowRecords();
  const todayStr = getTodayLocalStr();

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const openBorrowModal = () => {
    const firstAvail = books.find((b) => b.availableCopies > 0);
    setBorrowBookId(firstAvail?.id || books[0]?.id || '');
    setBorrowerType('student');
    setBorrowerId(students[0]?.id || '');
    setBorrowQty(1);
    setBorrowNotes('');
    setIsBorrowModalOpen(true);
  };

  const handleIssueBorrow = (e: React.FormEvent) => {
    e.preventDefault();
    const book = books.find((b) => b.id === borrowBookId);
    if (!book) return;

    let borrowerName = '';
    let className = '';
    if (borrowerType === 'student') {
      const stu = students.find((s) => s.id === borrowerId);
      if (!stu) return;
      borrowerName = stu.khmerName;
      className = classes.find((c) => c.id === stu.classId)?.name || stu.classId;
    } else {
      const tch = teachers.find((t) => t.id === borrowerId);
      if (!tch) return;
      borrowerName = tch.name;
      className = 'គ្រូបង្រៀន';
    }

    const res = storage.issueBorrowRecord({
      bookId: book.id,
      bookTitle: book.title,
      borrowerType,
      borrowerId,
      borrowerName,
      className,
      borrowDate,
      dueDate,
      quantity: borrowQty,
      notes: borrowNotes.trim(),
    });

    if (!res) {
      showToast('បរាជ័យ៖ ចំនួនសៀវភៅ/សម្ភារៈនៅសល់ក្នុងឃ្លាំងមិនគ្រប់គ្រាន់ទេ!');
      return;
    }

    setIsBorrowModalOpen(false);
    onRefresh();
    showToast(`បានកត់ត្រាការខ្ចី "${book.title}" ដោយ ${borrowerName} រួចរាល់!`);
  };

  const handleOpenBookModal = (book?: LibraryBook) => {
    if (book) {
      setEditingBook(book);
      setBookForm({
        code: book.code,
        title: book.title,
        author: book.author,
        category: book.category,
        gradeLevel: book.gradeLevel || 'គ្រប់កម្រិត',
        totalCopies: book.totalCopies,
        shelfLocation: book.shelfLocation || '',
      });
    } else {
      setEditingBook(null);
      setBookForm({
        code: `LIB-${Math.floor(100 + Math.random() * 899)}`,
        title: '',
        author: 'ក្រសួងអប់រំ យុវជន និងកីឡា',
        category: 'textbook',
        gradeLevel: 'ថ្នាក់ទី ១០',
        totalCopies: 30,
        shelfLocation: 'ធ្នើរ A-01',
      });
    }
    setIsBookModalOpen(true);
  };

  const handleSaveBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookForm.title.trim()) return;
    if (editingBook) {
      const diff = bookForm.totalCopies - editingBook.totalCopies;
      storage.updateLibraryBook(editingBook.id, {
        ...bookForm,
        availableCopies: Math.max(0, editingBook.availableCopies + diff),
      });
      showToast(`បានកែប្រែព័ត៌មាន "${bookForm.title}" រួចរាល់!`);
    } else {
      storage.addLibraryBook({
        ...bookForm,
        availableCopies: bookForm.totalCopies,
      });
      showToast(`បានបន្ថែម "${bookForm.title}" ទៅក្នុងបណ្ណាល័យរួចរាល់!`);
    }
    setIsBookModalOpen(false);
    onRefresh();
  };

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books.filter((b) => {
      if (categoryFilter !== 'all' && b.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q)
      );
    });
  }, [books, searchQuery, categoryFilter]);

  const filteredBorrows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return borrowRecords.filter((r) => {
      if (!q) return true;
      return (
        r.bookTitle.toLowerCase().includes(q) ||
        r.borrowerName.toLowerCase().includes(q) ||
        (r.className || '').toLowerCase().includes(q)
      );
    });
  }, [borrowRecords, searchQuery]);

  const totalCopies = books.reduce((acc, b) => acc + b.totalCopies, 0);
  const availableCopies = books.reduce((acc, b) => acc + b.availableCopies, 0);
  const activeBorrowsCount = borrowRecords.filter((r) => r.status === 'borrowed').length;
  const overdueCount = borrowRecords.filter(
    (r) => r.status === 'borrowed' && r.dueDate < todayStr
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Library className="w-5 h-5 text-blue-900 shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold font-moul text-slate-900">
                ការគ្រប់គ្រងបណ្ណាល័យ និងសៀវភៅពុម្ព (Library & Textbook Lending)
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              គ្រប់គ្រងស្ដុកសៀវភៅពុម្ពក្រសួង ឯកសារយោង សម្ភារៈពិសោធន៍ និងតាមដានការខ្ចី-សង
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openBorrowModal}
              className="px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>កត់ត្រាការខ្ចីថ្មី</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenBookModal()}
              className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>បន្ថែមសៀវភៅ/សម្ភារៈ</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-slate-100">
          <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100">
            <div className="text-[11px] text-blue-800 font-medium">ចំនួនច្បាប់សរុប</div>
            <div className="text-xl font-bold text-blue-950 mt-0.5">{totalCopies}</div>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100">
            <div className="text-[11px] text-emerald-800 font-medium">នៅសល់ក្នុងឃ្លាំង</div>
            <div className="text-xl font-bold text-emerald-700 mt-0.5">{availableCopies}</div>
          </div>
          <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-100">
            <div className="text-[11px] text-amber-800 font-medium">កំពុងខ្ចី</div>
            <div className="text-xl font-bold text-amber-700 mt-0.5">{activeBorrowsCount} ប្រតិបត្តិការ</div>
          </div>
          <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-100">
            <div className="text-[11px] text-rose-800 font-medium">ហួសកាលកំណត់សង</div>
            <div className="text-xl font-bold text-rose-700 mt-0.5">{overdueCount} ប្រតិបត្តិការ</div>
          </div>
        </div>
      </div>

      {toastMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Tabs + Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('borrows')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
              activeTab === 'borrows' ? 'bg-blue-900 text-white shadow-xs' : 'text-slate-600'
            }`}
          >
            បញ្ជីការខ្ចី-សង ({borrowRecords.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
              activeTab === 'catalog' ? 'bg-blue-900 text-white shadow-xs' : 'text-slate-600'
            }`}
          >
            ឃ្លាំងសៀវភៅ និងសម្ភារៈ ({books.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'catalog' && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as any)}
              className="text-xs px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl font-medium"
            >
              <option value="all">គ្រប់ប្រភេទ</option>
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          )}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ស្វែងរក..."
              className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl w-48 sm:w-64"
            />
          </div>
        </div>
      </div>

      {activeTab === 'borrows' ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-3 font-bold text-center w-12">ល.រ</th>
                  <th className="py-3 px-4 font-semibold">អ្នកខ្ចី</th>
                  <th className="py-3 px-4 font-semibold">ឈ្មោះសៀវភៅ / សម្ភារៈ</th>
                  <th className="py-3 px-3 font-semibold text-center">ចំនួន</th>
                  <th className="py-3 px-4 font-semibold">ថ្ងៃខ្ចី → ថ្ងៃកំណត់សង</th>
                  <th className="py-3 px-4 font-semibold">ស្ថានភាព</th>
                  <th className="py-3 px-4 font-semibold text-right">សកម្មភាព</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBorrows.map((rec: BorrowRecord, idx: number) => {
                  const isOverdue = rec.status === 'borrowed' && rec.dueDate < todayStr;
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3 text-center font-english tabular-nums text-black">
                        {String(idx + 1).padStart(3, '0')}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{rec.borrowerName}</div>
                        <div className="text-[10px] text-slate-500">
                          {rec.borrowerType === 'student' ? 'សិស្ស' : 'គ្រូ'} · {rec.className}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-semibold text-blue-900">{rec.bookTitle}</td>
                      <td className="py-3 px-3 text-center font-bold">{rec.quantity}</td>
                      <td className="py-3 px-4 text-slate-600">
                        {rec.borrowDate} → <strong className={isOverdue ? 'text-rose-700' : ''}>{rec.dueDate}</strong>
                      </td>
                      <td className="py-3 px-4">
                        {rec.status === 'returned' ? (
                          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-100 text-emerald-800">
                            បានសងរួច ({rec.returnDate})
                          </span>
                        ) : isOverdue ? (
                          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-rose-100 text-rose-800 inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" /> ហួសកំណត់
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-100 text-amber-800">
                            កំពុងខ្ចី
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5">
                        {rec.status !== 'returned' && (
                          <button
                            type="button"
                            onClick={() => {
                              storage.returnBorrowRecord(rec.id);
                              onRefresh();
                              showToast(`បានកត់ត្រាការសង "${rec.bookTitle}" ដោយជោគជ័យ!`);
                            }}
                            className="px-2.5 py-1 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>សងរួច</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            storage.deleteBorrowRecord(rec.id);
                            onRefresh();
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer inline-flex align-middle"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredBorrows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-xs text-slate-400">
                      មិនទាន់មានកំណត់ត្រាខ្ចី-សងសៀវភៅនៅឡើយទេ
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredBooks.map((book) => (
            <div
              key={book.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-blue-50 text-blue-800 border border-blue-200">
                    {CATEGORY_LABELS[book.category]}
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">{book.code}</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900 mt-2">{book.title}</h3>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  អ្នកនិពន្ធ៖ {book.author} {book.gradeLevel ? `· ${book.gradeLevel}` : ''}
                </div>
                {book.shelfLocation && (
                  <div className="text-[11px] text-slate-500 mt-0.5">ទីតាំង៖ {book.shelfLocation}</div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <div className="text-xs">
                  នៅសល់៖{' '}
                  <strong className={book.availableCopies > 0 ? 'text-emerald-700' : 'text-rose-600'}>
                    {book.availableCopies}
                  </strong>{' '}
                  / {book.totalCopies}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleOpenBookModal(book)}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-900 cursor-pointer"
                    title="កែប្រែ"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      storage.deleteLibraryBook(book.id);
                      onRefresh();
                    }}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 cursor-pointer"
                    title="លុប"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Borrow Issue Modal */}
      {isBorrowModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold font-moul text-slate-900">កត់ត្រាការខ្ចីសៀវភៅ / សម្ភារៈ</h3>
              <button
                type="button"
                onClick={() => setIsBorrowModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleIssueBorrow} className="space-y-3 mt-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">សៀវភៅ / សម្ភារៈ *</label>
                <select
                  required
                  value={borrowBookId}
                  onChange={(e) => setBorrowBookId(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
                >
                  {books.map((b) => (
                    <option key={b.id} value={b.id} disabled={b.availableCopies <= 0}>
                      {b.title} (នៅសល់ {b.availableCopies}/{b.totalCopies})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBorrowerType('student');
                    setBorrowerId(students[0]?.id || '');
                  }}
                  className={`py-2 text-xs font-bold rounded-lg border cursor-pointer ${
                    borrowerType === 'student'
                      ? 'bg-blue-900 text-white border-blue-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  សិស្ស
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBorrowerType('teacher');
                    setBorrowerId(teachers[0]?.id || '');
                  }}
                  className={`py-2 text-xs font-bold rounded-lg border cursor-pointer ${
                    borrowerType === 'teacher'
                      ? 'bg-blue-900 text-white border-blue-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  គ្រូបង្រៀន
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">អ្នកខ្ចី *</label>
                <select
                  required
                  value={borrowerId}
                  onChange={(e) => setBorrowerId(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
                >
                  {borrowerType === 'student'
                    ? students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.khmerName} ({s.studentId})
                        </option>
                      ))
                    : teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.teacherId})
                        </option>
                      ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ចំនួន</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={borrowQty}
                    onChange={(e) => setBorrowQty(Number(e.target.value) || 1)}
                    className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ថ្ងៃខ្ចី</label>
                  <input
                    type="date"
                    value={borrowDate}
                    onChange={(e) => setBorrowDate(e.target.value)}
                    className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ថ្ងៃសង</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">កំណត់ចំណាំ</label>
                <input
                  type="text"
                  value={borrowNotes}
                  onChange={(e) => setBorrowNotes(e.target.value)}
                  placeholder="ចំណាំសភាពសៀវភៅ..."
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsBorrowModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-xl cursor-pointer"
                >
                  បោះបង់
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl cursor-pointer"
                >
                  អនុញ្ញាតឱ្យខ្ចី
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Book Add/Edit Modal */}
      {isBookModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold font-moul text-slate-900">
                {editingBook ? 'កែប្រែព័ត៌មានសៀវភៅ' : 'បន្ថែមសៀវភៅ / សម្ភារៈថ្មី'}
              </h3>
              <button
                type="button"
                onClick={() => setIsBookModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveBook} className="space-y-3 mt-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">កូដសៀវភៅ</label>
                  <input
                    type="text"
                    required
                    value={bookForm.code}
                    onChange={(e) => setBookForm({ ...bookForm, code: e.target.value })}
                    className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ប្រភេទ</label>
                  <select
                    value={bookForm.category}
                    onChange={(e) =>
                      setBookForm({ ...bookForm, category: e.target.value as LibraryItemCategory })
                    }
                    className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
                  >
                    {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ចំណងជើងសៀវភៅ / សម្ភារៈ *</label>
                <input
                  type="text"
                  required
                  value={bookForm.title}
                  onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">អ្នកនិពន្ធ / ប្រភព</label>
                  <input
                    type="text"
                    value={bookForm.author}
                    onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })}
                    className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">កម្រិតថ្នាក់</label>
                  <input
                    type="text"
                    value={bookForm.gradeLevel}
                    onChange={(e) => setBookForm({ ...bookForm, gradeLevel: e.target.value })}
                    className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ចំនួនសរុប</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={bookForm.totalCopies}
                    onChange={(e) =>
                      setBookForm({ ...bookForm, totalCopies: Number(e.target.value) || 1 })
                    }
                    className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ទីតាំងធ្នើរ</label>
                  <input
                    type="text"
                    value={bookForm.shelfLocation}
                    onChange={(e) => setBookForm({ ...bookForm, shelfLocation: e.target.value })}
                    className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsBookModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-xl cursor-pointer"
                >
                  បោះបង់
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer"
                >
                  រក្សាទុក
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
