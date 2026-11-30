import { useState, useEffect } from 'react';
import { NavTab } from '../components/Sidebar.tsx';

export const ANDROID_ALLOWED_TABS: NavTab[] = [
  'attendance',
  'attendance_reports',
  'students',
];

export function checkIsAndroidPhone(): boolean {
  if (typeof window === 'undefined') return false;
  const isSmallViewport = window.matchMedia('(max-width: 767px)').matches;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isAndroidPhoneUA = /Android/i.test(ua) && /Mobile/i.test(ua);
  return isSmallViewport || isAndroidPhoneUA;
}

export function useIsAndroidPhone(): boolean {
  const [isAndroidPhone, setIsAndroidPhone] = useState<boolean>(() =>
    checkIsAndroidPhone()
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setIsAndroidPhone(checkIsAndroidPhone());

    update();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', update);
    } else {
      mq.addListener(update);
    }
    window.addEventListener('resize', update);

    return () => {
      if (typeof mq.removeEventListener === 'function') {
        mq.removeEventListener('change', update);
      } else {
        mq.removeListener(update);
      }
      window.removeEventListener('resize', update);
    };
  }, []);

  return isAndroidPhone;
}
