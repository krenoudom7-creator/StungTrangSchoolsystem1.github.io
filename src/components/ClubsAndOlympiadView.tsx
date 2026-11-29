import React, { useState, useMemo } from 'react';
import {
  Trophy,
  Sparkles,
  Plus,
  Users,
  Medal,
  Trash2,
  UserPlus,
  UserMinus,
  CheckCircle2,
  X,
} from 'lucide-react';
import {
  SchoolClub,
  ClubCategory,
  ClubAchievement,
  CompetitionLevel,
  Student,
  Teacher,
  SchoolClass,
  User,
} from '../types/index.ts';
import { storage } from '../services/storage.ts';
import { getTodayLocalStr } from '../utils/calculations.ts';

interface ClubsAndOlympiadViewProps {
  clubs: SchoolClub[];
  achievements: ClubAchievement[];
  students: Student[];
  teachers: Teacher[];
  classes: SchoolClass[];
  currentUser: User;
  onRefresh: () => void;
}

const CLUB_CATEGORY_LABELS: Record<ClubCategory, string> = {
  stem_olympiad: 'ក្លឹប STEM & សិស្សពូកែ',
  khmer_literature: 'ក្លឹបអក្សរសាស្ត្រខ្មែរ & តស៊ូមតិ',
  sports: 'ក្លឹបកីឡា',
  arts_culture: 'ក្លឹបសិល្បៈ & វប្បធម៌',
  youth_volunteer: 'ក្លឹបយុវជន & កាកបាទក្រហម',
};

const LEVEL_LABELS: Record<CompetitionLevel, string> = {
  school: 'ថ្នាក់សាលា',
  district: 'ថ្នាក់ស្រុក',
  province: 'ថ្នាក់ខេត្ត',
  national: 'ថ្នាក់ជាតិ',
};

export const ClubsAndOlympiadView: React.FC<ClubsAndOlympiadViewProps> = ({
  clubs,
  achievements,
  students,
  teachers,
  classes,
  currentUser,
  onRefresh,
}) => {
  const isStaff =
    currentUser.role === 'admin' ||
    currentUser.role === 'director' ||
    currentUser.role === 'teacher';

  const [subTab, setSubTab] = useState<'clubs' | 'achievements'>('clubs');
  const [catFilter, setCatFilter] = useState<ClubCategory | 'all'>('all');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Create Club Form
  const [showClubForm, setShowClubForm] = useState(false);
  const [clubName, setClubName] = useState('');
  const [clubCategory, setClubCategory] = useState<ClubCategory>('stem_olympiad');
  const [advisorTeacherId, setAdvisorTeacherId] = useState(teachers[0]?.id || '');
  const [advisorTeacherName, setAdvisorTeacherName] = useState(teachers[0]?.name || '');
  const [scheduleText, setScheduleText] = useState('រៀងរាល់ថ្ងៃសៅរ៍ ម៉ោង ១៤:០០-១៦:០០');
  const [roomOrLocation, setRoomOrLocation] = useState('បន្ទប់វិទ្យាសាស្ត្រ');
  const [description, setDescription] = useState('');

  // Roster Manager
  const [managingClubId, setManagingClubId] = useState<string | null>(null);
  const [memberSearch, setMemberSearch] = useState('');

  // Achievement Form
  const [showAchForm, setShowAchForm] = useState(false);
  const [achClubId, setAchClubId] = useState(clubs[0]?.id || '');
  const [achStudentId, setAchStudentId] = useState(students[0]?.id || '');
  const [achCompetitionName, setAchCompetitionName] = useState('');
  const [achLevel, setAchLevel] = useState<CompetitionLevel>('province');
  const [achAwardRank, setAchAwardRank] = useState('មេដាយមាស / ចំណាត់ថ្នាក់លេខ ១');
  const [achDate, setAchDate] = useState(() => getTodayLocalStr());
  const [achNotes, setAchNotes] = useState('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const filteredClubs = useMemo(() => {
    if (catFilter === 'all') return clubs;
    return clubs.filter((c) => c.category === catFilter);
  }, [clubs, catFilter]);

  const managingClub = clubs.find((c) => c.id === managingClubId) || null;

  const filteredStudentsForRoster = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (!q) return true;
      return (
        s.khmerName.toLowerCase().includes(q) ||
        s.studentId.toLowerCase().includes(q)
      );
    });
  }, [students, memberSearch]);

  const achStats = useMemo(() => {
    return {
      total: achievements.length,
      national: achievements.filter((a) => a.level === 'national').length,
      province: achievements.filter((a) => a.level === 'province').length,
      districtOrSchool: achievements.filter((a) => a.level === 'district' || a.level === 'school').length,
    };
  }, [achievements]);

  const handleCreateClub = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clubName.trim() || !scheduleText.trim()) return;
    const tch = teachers.find((t) => t.id === advisorTeacherId);
    storage.saveClub(
      {
        name: clubName.trim(),
        category: clubCategory,
        advisorTeacherId: tch?.id,
        advisorTeacherName: tch?.name || advisorTeacherName.trim() || 'គ្រូដឹកនាំក្លឹប',
        scheduleText: scheduleText.trim(),
        roomOrLocation: roomOrLocation.trim() || undefined,
        description: description.trim() || undefined,
        memberStudentIds: [],
      },
      currentUser.name
    );
    onRefresh();
    setClubName('');
    setDescription('');
    setShowClubForm(false);
    showToast('បានបង្កើតក្លឹបសិក្សាថ្មីរួចរាល់');
  };

  const handleSaveAchievement = (e: React.FormEvent) => {
    e.preventDefault();
    const club = clubs.find((c) => c.id === achClubId);
    const stu = students.find((s) => s.id === achStudentId);
    if (!achCompetitionName.trim() || !achAwardRank.trim()) return;

    storage.saveClubAchievement(
      {
        clubId: club?.id || 'general',
        clubName: club?.name || 'ក្រុមសិស្សពូកែសាលា',
        studentId: stu?.id,
        studentName: stu?.khmerName || 'ក្រុមតំណាងសាលា',
        competitionName: achCompetitionName.trim(),
        level: achLevel,
        awardRank: achAwardRank.trim(),
        date: achDate,
        notes: achNotes.trim() || undefined,
      },
      currentUser.name
    );

    onRefresh();
    setAchCompetitionName('');
    setAchNotes('');
    setShowAchForm(false);
    showToast('បានកត់ត្រាស្នាដៃ និងមេដាយរួចរាល់');
  };

  return (
    <div className="space-y-6 font-khmer">
      {/* Header */}
      <div className="bg-gradient-to-r from-slate-950 via-blue-950 to-slate-900 text-white rounded-2xl p-5 sm:p-6 border border-amber-400/35 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-base sm:text-xl font-bold font-moul text-white flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
            <span>ក្លឹបសិក្សា ក្រុមសិស្សពូកែ & សកម្មភាពក្រៅម៉ោង</span>
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            គ្រប់គ្រងក្រុមសិស្សពូកែ STEM កីឡា សិល្បៈ យុវជន និងកំណត់ត្រាមេដាយកិត្តិយសរបស់សាលា
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-700 rounded-xl self-start lg:self-center">
          <button
            type="button"
            onClick={() => setSubTab('clubs')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              subTab === 'clubs' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>ក្លឹបសិក្សា ({clubs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('achievements')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              subTab === 'achievements'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Medal className="w-4 h-4" />
            <span>ស្នាដៃ & មេដាយ ({achievements.length})</span>
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* TAB 1: CLUBS & OLYMPIAD TEAMS */}
      {subTab === 'clubs' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {(['all', 'stem_olympiad', 'khmer_literature', 'sports', 'arts_culture', 'youth_volunteer'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCatFilter(cat)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    catFilter === cat
                      ? 'bg-white text-slate-950 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat === 'all' ? 'គ្រប់ផ្នែក' : CLUB_CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>

            {isStaff && (
              <button
                type="button"
                onClick={() => setShowClubForm(!showClubForm)}
                className="px-4 py-2 bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 self-start lg:self-center"
              >
                <Plus className="w-4 h-4 text-amber-300" />
                <span>{showClubForm ? 'បិទទម្រង់' : 'បង្កើតក្លឹបថ្មី'}</span>
              </button>
            )}
          </div>

          {isStaff && showClubForm && (
            <form
              onSubmit={handleCreateClub}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                <h2 className="text-sm font-bold text-slate-900">បង្កើតក្លឹបសិក្សា ឬក្រុមសិស្សពូកែ</h2>
                <button
                  type="button"
                  onClick={() => setShowClubForm(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">ឈ្មោះក្លឹប *</label>
                  <input
                    type="text"
                    required
                    value={clubName}
                    onChange={(e) => setClubName(e.target.value)}
                    placeholder="ឧ. ក្រុមសិស្សពូកែគណិតវិទ្យា និងរូបវិទ្យា"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">ប្រភេទក្លឹប</label>
                  <select
                    value={clubCategory}
                    onChange={(e) => setClubCategory(e.target.value as ClubCategory)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  >
                    {Object.entries(CLUB_CATEGORY_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">គ្រូដឹកនាំ / ទីប្រឹក្សា</label>
                  {teachers.length > 0 ? (
                    <select
                      value={advisorTeacherId}
                      onChange={(e) => setAdvisorTeacherId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                    >
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={advisorTeacherName}
                      onChange={(e) => setAdvisorTeacherName(e.target.value)}
                      placeholder="ឈ្មោះគ្រូដឹកនាំ"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                    />
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">ម៉ោងហ្វឹកហាត់ / ប្រជុំក្លឹប *</label>
                  <input
                    type="text"
                    required
                    value={scheduleText}
                    onChange={(e) => setScheduleText(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">ទីតាំង / បន្ទប់</label>
                  <input
                    type="text"
                    value={roomOrLocation}
                    onChange={(e) => setRoomOrLocation(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">គោលបំណងសង្ខេប</label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="បំប៉នត្រៀមប្រឡងសិស្សពូកែ..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowClubForm(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer"
                >
                  បោះបង់
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-950 hover:bg-blue-900 text-white rounded-xl font-bold cursor-pointer"
                >
                  បង្កើតក្លឹប
                </button>
              </div>
            </form>
          )}

          {/* Clubs Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredClubs.map((club) => {
              const memberObjs = club.memberStudentIds
                .map((id) => students.find((s) => s.id === id))
                .filter((s): s is Student => Boolean(s));
              const currentStudentJoined =
                currentUser.associatedId &&
                club.memberStudentIds.includes(currentUser.associatedId);

              return (
                <div
                  key={club.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm sm:text-base font-bold text-slate-900">{club.name}</h3>
                        <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-blue-900">
                            {CLUB_CATEGORY_LABELS[club.category]}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>គ្រូដឹកនាំ៖ {club.advisorTeacherName}</span>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-slate-900 tabular-nums shrink-0">
                        {club.memberStudentIds.length} នាក់
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-2">
                      <span>ពេលវេលា៖ {club.scheduleText}</span>
                      {club.roomOrLocation && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>ទីតាំង៖ {club.roomOrLocation}</span>
                        </>
                      )}
                    </div>

                    {club.description && (
                      <p className="text-xs text-slate-700 leading-relaxed">{club.description}</p>
                    )}

                    {memberObjs.length > 0 && (
                      <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-600">
                        <strong className="text-slate-800">សមាជិក៖ </strong>
                        {memberObjs
                          .slice(0, 6)
                          .map((m) => m.khmerName)
                          .join(', ')}
                        {memberObjs.length > 6 ? ` និង ${memberObjs.length - 6} នាក់ទៀត` : ''}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs">
                    {isStaff ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setManagingClubId(managingClubId === club.id ? null : club.id)
                          }
                          className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-900 font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>គ្រប់គ្រងសមាជិក ({club.memberStudentIds.length})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            storage.deleteClub(club.id, currentUser.name);
                            onRefresh();
                            showToast('បានលុបក្លឹប');
                          }}
                          className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                          title="លុបក្លឹប"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      currentUser.associatedId && (
                        <button
                          type="button"
                          onClick={() => {
                            storage.toggleClubMember(
                              club.id,
                              currentUser.associatedId!,
                              currentUser.name
                            );
                            onRefresh();
                          }}
                          className={`px-3.5 py-1.5 rounded-xl font-bold cursor-pointer ${
                            currentStudentJoined
                              ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                              : 'bg-blue-950 text-white hover:bg-blue-900'
                          }`}
                        >
                          {currentStudentJoined ? 'ដកឈ្មោះចេញពីក្លឹប' : 'ចុះឈ្មោះចូលរួមក្លឹប'}
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {filteredClubs.length === 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
              <Sparkles className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-600">
                មិនទាន់មានក្លឹបសិក្សា ឬក្រុមសិស្សពូកែនៅឡើយទេ
              </p>
              {isStaff && (
                <button
                  type="button"
                  onClick={() => setShowClubForm(true)}
                  className="px-4 py-2 bg-blue-950 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  បង្កើតក្លឹបដំបូង
                </button>
              )}
            </div>
          )}

          {/* Roster Drawer/Panel when managingClub is active */}
          {isStaff && managingClub && (
            <div className="bg-white rounded-2xl border border-amber-300 p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    ជ្រើសរើសសមាជិកសម្រាប់ «{managingClub.name}»
                  </h3>
                  <p className="text-xs text-slate-500">
                    សមាជិកបច្ចុប្បន្ន៖ {managingClub.memberStudentIds.length} នាក់
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setManagingClubId(null)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
                >
                  រួចរាល់
                </button>
              </div>

              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="ស្វែងរកសិស្សតាមឈ្មោះ ឬអត្តលេខ..."
                className="w-full md:w-80 px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto">
                {filteredStudentsForRoster.map((stu) => {
                  const isMember = managingClub.memberStudentIds.includes(stu.id);
                  const cls = classes.find((c) => c.id === stu.classId);
                  return (
                    <button
                      key={stu.id}
                      type="button"
                      onClick={() => {
                        storage.toggleClubMember(managingClub.id, stu.id, currentUser.name);
                        onRefresh();
                      }}
                      className={`p-2.5 rounded-xl border text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        isMember
                          ? 'bg-blue-950 text-white border-blue-950'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold truncate">{stu.khmerName}</div>
                        <div
                          className={`text-[10px] truncate ${
                            isMember ? 'text-amber-300' : 'text-slate-500'
                          }`}
                        >
                          {stu.studentId} · {cls?.name || ''}
                        </div>
                      </div>
                      {isMember ? (
                        <UserMinus className="w-4 h-4 text-amber-300 shrink-0" />
                      ) : (
                        <UserPlus className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ACHIEVEMENTS & MEDALS */}
      {subTab === 'achievements' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">ស្នាដៃសរុប</div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{achStats.total}</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">ជ័យលាភីថ្នាក់ជាតិ</div>
              <div className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">{achStats.national}</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">ជ័យលាភីថ្នាក់ខេត្ត</div>
              <div className="text-2xl font-bold text-blue-900 mt-1 tabular-nums">{achStats.province}</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">ថ្នាក់ស្រុក & សាលា</div>
              <div className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">{achStats.districtOrSchool}</div>
            </div>
          </div>

          {isStaff && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowAchForm(!showAchForm)}
                className="px-4 py-2 bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4 text-amber-300" />
                <span>{showAchForm ? 'បិទទម្រង់' : 'កត់ត្រាស្នាដៃ / មេដាយថ្មី'}</span>
              </button>
            </div>
          )}

          {isStaff && showAchForm && (
            <form
              onSubmit={handleSaveAchievement}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">ក្លឹប / ក្រុមតំណាង</label>
                  <select
                    value={achClubId}
                    onChange={(e) => setAchClubId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  >
                    <option value="general">ក្រុមសិស្សពូកែវិទ្យាល័យ</option>
                    {clubs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">សិស្សជ័យលាភី</label>
                  <select
                    value={achStudentId}
                    onChange={(e) => setAchStudentId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  >
                    <option value="">តំណាងក្រុមសាលា</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.khmerName} ({s.studentId})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">កម្រិតប្រកួត</label>
                  <select
                    value={achLevel}
                    onChange={(e) => setAchLevel(e.target.value as CompetitionLevel)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  >
                    {Object.entries(LEVEL_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">ឈ្មោះកម្មវិធីប្រកួត *</label>
                  <input
                    type="text"
                    required
                    value={achCompetitionName}
                    onChange={(e) => setAchCompetitionName(e.target.value)}
                    placeholder="ឧ. ប្រឡងសិស្សពូកែទូទាំងខេត្ត មុខវិជ្ជាគណិតវិទ្យា"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">ចំណាត់ថ្នាក់ / មេដាយ *</label>
                  <input
                    type="text"
                    required
                    value={achAwardRank}
                    onChange={(e) => setAchAwardRank(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">កាលបរិច្ឆេទ</label>
                  <input
                    type="date"
                    value={achDate}
                    onChange={(e) => setAchDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl tabular-nums"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">កំណត់សម្គាល់</label>
                  <input
                    type="text"
                    value={achNotes}
                    onChange={(e) => setAchNotes(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAchForm(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl font-semibold cursor-pointer"
                >
                  បោះបង់
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-950 text-white rounded-xl font-bold cursor-pointer"
                >
                  រក្សាទុកស្នាដៃ
                </button>
              </div>
            </form>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100/80 text-slate-700 border-b border-slate-200">
                    <th className="py-3 px-3 font-bold text-center w-12">ល.រ</th>
                    <th className="py-3 px-3.5 font-bold">សិស្ស / ក្រុម</th>
                    <th className="py-3 px-3.5 font-bold">កម្មវិធីប្រកួត & ក្លឹប</th>
                    <th className="py-3 px-3.5 font-bold">កម្រិត</th>
                    <th className="py-3 px-3.5 font-bold">លទ្ធផល / មេដាយ</th>
                    <th className="py-3 px-3.5 font-bold">កាលបរិច្ឆេទ</th>
                    {isStaff && <th className="py-3 px-3.5 font-bold text-right">លុប</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {achievements.map((a, idx) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="py-3 px-3 text-center font-english tabular-nums text-black">
                        {String(idx + 1).padStart(3, '0')}
                      </td>
                      <td className="py-3 px-3.5 font-bold text-slate-900">{a.studentName}</td>
                      <td className="py-3 px-3.5">
                        <div className="font-semibold text-blue-950">{a.competitionName}</div>
                        <div className="text-[11px] text-slate-500">{a.clubName}</div>
                      </td>
                      <td className="py-3 px-3.5 font-semibold text-slate-700">
                        {LEVEL_LABELS[a.level]}
                      </td>
                      <td className="py-3 px-3.5 font-bold text-amber-700">{a.awardRank}</td>
                      <td className="py-3 px-3.5 tabular-nums text-slate-600 whitespace-nowrap">{a.date}</td>
                      {isStaff && (
                        <td className="py-3 px-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              storage.deleteClubAchievement(a.id, currentUser.name);
                              onRefresh();
                            }}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {achievements.length === 0 && (
                    <tr>
                      <td colSpan={isStaff ? 7 : 6} className="py-10 text-center text-slate-400 text-xs">
                        មិនទាន់មានកំណត់ត្រាស្នាដៃ និងមេដាយនៅឡើយទេ
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
