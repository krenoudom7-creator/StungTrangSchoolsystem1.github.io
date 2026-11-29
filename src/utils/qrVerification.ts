import { VerificationDocType } from '../types/index.ts';

const KHMER_TO_ASCII_DIGITS: Record<string, string> = {
  '០': '0',
  '១': '1',
  '២': '2',
  '៣': '3',
  '៤': '4',
  '៥': '5',
  '៦': '6',
  '៧': '7',
  '៨': '8',
  '៩': '9',
};

export function toAsciiDigits(input: string): string {
  return String(input || '').replace(/[០-៩]/g, (ch) => KHMER_TO_ASCII_DIGITS[ch] ?? ch);
}

export function sanitizeCodeSegment(raw: string, maxLen = 40): string {
  const ascii = toAsciiDigits(raw)
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toUpperCase();
  return ascii.slice(0, maxLen) || 'DOC';
}

export function buildVerificationCode(
  docType: VerificationDocType,
  subjectCode: string,
  suffix?: string
): string {
  const cleanSubject = sanitizeCodeSegment(subjectCode, 32);
  const cleanSuffix = suffix ? sanitizeCodeSegment(suffix, 24) : '';

  switch (docType) {
    case 'student_id':
      return `STHS-ID-STU-${cleanSubject}`.slice(0, 80);
    case 'teacher_id':
      return `STHS-ID-TCH-${cleanSubject}`.slice(0, 80);
    case 'study_certificate':
      return `STHS-STUDY-${cleanSubject}${cleanSuffix ? `-${cleanSuffix}` : ''}`.slice(0, 80);
    case 'transfer_certificate':
      return `STHS-TRN-${cleanSubject}${cleanSuffix ? `-${cleanSuffix}` : ''}`.slice(0, 80);
    case 'honor_certificate':
      return `STHS-HONOR-${cleanSubject}${cleanSuffix ? `-${cleanSuffix}` : ''}`.slice(0, 80);
    default:
      return `STHS-DOC-${cleanSubject}`.slice(0, 80);
  }
}

export function buildVerificationUrl(verifyCode: string, originOverride?: string): string {
  const origin =
    originOverride ||
    (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '');
  const cleanCode = sanitizeCodeSegment(verifyCode, 80);
  if (!origin || origin === 'null') {
    return `?verify=${encodeURIComponent(cleanCode)}`;
  }
  return `${origin}/?verify=${encodeURIComponent(cleanCode)}`;
}

export interface ParsedQrVerificationInput {
  verifyCode: string | null;
  candidates: string[];
  displayCode: string;
}

export function parseVerificationInput(rawInput: string): ParsedQrVerificationInput {
  const clean = (rawInput || '').trim();
  const candidates: string[] = [];
  let verifyCode: string | null = null;
  let displayCode = clean;

  if (!clean) {
    return { verifyCode: null, candidates: [], displayCode: '' };
  }

  // 1. Check URL formats (https://.../?verify=..., /?verify=..., #/verify?verify=..., ?doc=...)
  if (clean.includes('verify=') || clean.includes('doc=') || /^https?:\/\//i.test(clean)) {
    try {
      const urlObj = /^https?:\/\//i.test(clean)
        ? new URL(clean)
        : new URL(clean.startsWith('?') ? `https://sths.local/${clean}` : `https://sths.local/${clean.replace(/^\/+/, '')}`);
      const hashQueryIdx = urlObj.hash.indexOf('?');
      const hashParams =
        hashQueryIdx >= 0 ? new URLSearchParams(urlObj.hash.slice(hashQueryIdx + 1)) : null;

      const vParam =
        urlObj.searchParams.get('verify') ||
        urlObj.searchParams.get('doc') ||
        hashParams?.get('verify') ||
        hashParams?.get('doc');

      if (vParam && vParam.trim()) {
        verifyCode = vParam.trim().toUpperCase();
        displayCode = verifyCode;
        candidates.push(verifyCode);
      }
      const codeParam = urlObj.searchParams.get('code') || urlObj.searchParams.get('studentId');
      if (codeParam) candidates.push(codeParam.trim());
      const idParam = urlObj.searchParams.get('id');
      if (idParam) candidates.push(idParam.trim());
    } catch {
      const m = clean.match(/[?&#](?:verify|doc)=([^&#\s]+)/i);
      if (m && m[1]) {
        verifyCode = decodeURIComponent(m[1]).trim().toUpperCase();
        displayCode = verifyCode;
        candidates.push(verifyCode);
      }
    }
  }

  // 2. Check legacy JSON QR format: {"school":"STHS","id":...,"studentId":...,"code":...,"name":...,"type":...}
  if (clean.startsWith('{') && clean.endsWith('}')) {
    try {
      const parsed = JSON.parse(clean);
      if (parsed.verifyCode) {
        verifyCode = String(parsed.verifyCode).trim().toUpperCase();
        candidates.push(verifyCode);
      }
      if (parsed.code) candidates.push(String(parsed.code).trim());
      if (parsed.studentId) candidates.push(String(parsed.studentId).trim());
      if (parsed.id) candidates.push(String(parsed.id).trim());
      if (parsed.teacherId) candidates.push(String(parsed.teacherId).trim());
      if (parsed.name) candidates.push(String(parsed.name).trim());
      if (parsed.khmerName) candidates.push(String(parsed.khmerName).trim());
      if (parsed.latinName) candidates.push(String(parsed.latinName).trim());

      if (!verifyCode && (parsed.code || parsed.studentId || parsed.teacherId)) {
        const subjectCode = String(parsed.code || parsed.studentId || parsed.teacherId);
        const inferredType: VerificationDocType =
          parsed.type === 'teacher' ? 'teacher_id' : 'student_id';
        verifyCode = buildVerificationCode(inferredType, subjectCode);
      }
      displayCode = verifyCode || parsed.code || parsed.studentId || parsed.id || parsed.name || clean;
    } catch {
      // ignore malformed JSON
    }
  }

  // 3. Direct STHS verification code input
  if (!verifyCode) {
    const sthsVerifyMatch = clean.match(/(STHS-(?:ID-STU|ID-TCH|STUDY|TRN|HONOR|DOC)-[A-Z0-9_-]+)/i);
    if (sthsVerifyMatch && sthsVerifyMatch[1]) {
      verifyCode = sthsVerifyMatch[1].trim().toUpperCase();
      displayCode = verifyCode;
      candidates.push(verifyCode);
    }
  }

  // 4. Extract student/teacher identifier from STHS-ID-STU-... or STHS-ID-TCH-...
  if (verifyCode) {
    if (verifyCode.startsWith('STHS-ID-STU-')) {
      const extracted = verifyCode.slice('STHS-ID-STU-'.length);
      if (extracted) candidates.push(extracted);
    } else if (verifyCode.startsWith('STHS-ID-TCH-')) {
      const extracted = verifyCode.slice('STHS-ID-TCH-'.length);
      if (extracted) candidates.push(extracted);
    }
  }

  // 5. General fallback matches (STHS-XXX, STU-XXXX, TCH-XXXX)
  const idRegexMatch = clean.match(/(STHS-\d+|STU-[A-Z0-9-]+|TCH-[A-Z0-9-]+|stu-[A-Z0-9-]+)/i);
  if (idRegexMatch && idRegexMatch[1]) {
    candidates.push(idRegexMatch[1].trim());
  }

  candidates.push(clean);

  return {
    verifyCode,
    candidates: Array.from(new Set(candidates.filter(Boolean))),
    displayCode,
  };
}

export function getDocTypeLabelKm(docType: VerificationDocType): string {
  switch (docType) {
    case 'student_id':
      return 'កាតសម្គាល់ខ្លួនសិស្ស (Student ID Card)';
    case 'teacher_id':
      return 'កាតសម្គាល់ខ្លួនគ្រូបង្រៀន (Staff ID Card)';
    case 'study_certificate':
      return 'លិខិតបញ្ជាក់ការសិក្សា (Study Certificate)';
    case 'transfer_certificate':
      return 'លិខិតផ្ទេរការសិក្សា (Transfer Certificate)';
    case 'honor_certificate':
      return 'ប័ណ្ណសរសើរសិស្សពូកែ (Honor Certificate)';
    default:
      return 'ឯកសារផ្លូវការសាលា';
  }
}
