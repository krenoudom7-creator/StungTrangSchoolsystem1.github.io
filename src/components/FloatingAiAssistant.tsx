import React, { useState } from 'react';
import { Bot, X } from 'lucide-react';
import { User } from '../types/index.ts';
import { NavTab } from './Sidebar.tsx';
import { SchoolAiChatPanel } from './SchoolAiChatPanel.tsx';

interface FloatingAiAssistantProps {
  currentUser: User;
  hidden?: boolean;
  onRequireServerAuth?: () => void;
  onNavigate?: (tab: NavTab) => void;
}

export const FloatingAiAssistant: React.FC<FloatingAiAssistantProps> = ({
  currentUser,
  hidden = false,
  onRequireServerAuth,
  onNavigate,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  if (hidden) return null;

  return (
    <div className="no-print">
      {/* Floating Launcher Button */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          title="សួរជំនួយការ AI ប្រចាំសាលា"
          className="fixed bottom-16 md:bottom-6 right-4 md:right-6 z-40 px-4 py-3 bg-blue-950 hover:bg-blue-900 text-white rounded-2xl shadow-xl border border-amber-400/60 flex items-center gap-2 text-xs font-bold whitespace-nowrap cursor-pointer transition-transform hover:scale-[1.02]"
        >
          <Bot className="w-4 h-4 text-amber-400 shrink-0" />
          <span>សួរ AI សាលា</span>
        </button>
      )}

      {/* Slide-Over Global AI Drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 font-khmer">
          <div className="flex-1" onClick={() => setIsOpen(false)} />
          <div className="w-full max-w-lg bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="px-4 py-3.5 bg-blue-950 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">
                    ជំនួយការ AI ប្រចាំសាលារៀន
                  </div>
                  <div className="text-[10px] text-amber-200 truncate">
                    បឋមសិក្សា និង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-200 cursor-pointer"
                aria-label="បិទ"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 flex flex-col">
              <SchoolAiChatPanel
                currentUser={currentUser}
                variant="drawer"
                onRequireServerAuth={onRequireServerAuth}
                onNavigate={(tab) => {
                  onNavigate?.(tab);
                  setIsOpen(false);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
