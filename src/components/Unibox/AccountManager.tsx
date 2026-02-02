import React, { useState } from 'react';
import SignatureSettings from './SignatureSettings';
import { EmailAccount } from '../../types';
import {
  Inbox,
  Send,
  Search,
  Mail,
  Plus,
  CalendarCheck,
  Smile,
  Frown,
  X,
  Zap,
  Bell,
  FileClock,
  PenSquare,
  RefreshCw,
  FileText,
  Settings,
  HelpCircle,
  LogOut
} from 'lucide-react';

interface AccountManagerProps {
  accounts: EmailAccount[];
  selectedAccountId: string | 'all';
  onSelectAccount: (id: string | 'all') => void;
  onAddAccount: (emailHint?: string) => void;
  currentView: string;
  onSelectView: (view: string) => void;
  onRemoveAccount: (id: string) => void;
  onUpdateAccount: (account: EmailAccount) => void;
  onCompose: () => void;
}

const AccountManager: React.FC<AccountManagerProps> = ({
  accounts,
  selectedAccountId,
  onSelectAccount,
  onAddAccount,
  currentView,
  onSelectView,
  onRemoveAccount,
  onUpdateAccount,
  onCompose
}) => {
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);

  const NavItem = ({ icon: Icon, label, view, badge }: { icon: any, label: string, view: string, badge?: number }) => (
    <div
      onClick={() => onSelectView(view)}
      className={`flex items-center gap-3 px-4 py-2.5 rounded-xl cursor-pointer text-sm font-medium transition-all duration-200 ${currentView === view
          ? 'bg-primary text-white shadow-md'
          : 'text-secondary hover:bg-gray-100 hover:text-text'
        }`}
    >
      <Icon size={18} strokeWidth={currentView === view ? 2.5 : 2} />
      <span className="flex-1">{label}</span>
      {badge && (
        <span className="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[20px] text-center">{badge}</span>
      )}
    </div>
  );

  return (
    <div className="flex flex-col h-full bg-surface border-r border-border w-64 flex-shrink-0 shadow-card">

      {/* Logo */}
      <div className="h-16 flex items-center px-5 border-b border-border">
        <div className="flex items-center gap-2.5 text-accent font-bold text-xl tracking-tight">
          <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
            <Zap className="text-white" size={18} />
          </div>
          <span>UniBox</span>
        </div>
      </div>

      {/* Compose */}
      <div className="p-4">
        <button
          onClick={onCompose}
          className="w-full flex items-center justify-center gap-2 bg-primary hover:bg-primaryDark text-white py-3 rounded-xl font-semibold transition-all shadow-soft hover:shadow-lg"
        >
          <PenSquare size={18} />
          Compose
        </button>
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto px-3 space-y-6 pb-4">

        {/* MENU Section */}
        <div>
          <h3 className="text-[11px] font-semibold text-secondary uppercase tracking-wider mb-2 px-4">Menu</h3>
          <div className="space-y-1">
            <NavItem icon={Inbox} label="Inbox" view="inbox" />
            <NavItem icon={Send} label="Sent" view="sent" />
            <NavItem icon={Mail} label="Unread" view="unread" />
            <NavItem icon={Bell} label="Reminders" view="reminders" />
            <NavItem icon={FileClock} label="Scheduled" view="scheduled" />
            <NavItem icon={FileText} label="Drafts" view="drafts" />
          </div>
        </div>

        {/* Lead Status */}
        <div>
          <h3 className="text-[11px] font-semibold text-secondary uppercase tracking-wider mb-2 px-4">Lead Status</h3>
          <div className="space-y-1">
            <div
              onClick={() => onSelectView('interested')}
              className={`flex items-center gap-3 px-4 py-2.5 rounded-xl cursor-pointer text-sm font-medium transition-all ${currentView === 'interested'
                  ? 'bg-green-100 text-green-700 border border-green-200'
                  : 'text-secondary hover:bg-gray-100'
                }`}
            >
              <Smile size={18} />
              Interested
            </div>
            <div
              onClick={() => onSelectView('meeting')}
              className={`flex items-center gap-3 px-4 py-2.5 rounded-xl cursor-pointer text-sm font-medium transition-all ${currentView === 'meeting'
                  ? 'bg-purple-100 text-purple-700 border border-purple-200'
                  : 'text-secondary hover:bg-gray-100'
                }`}
            >
              <CalendarCheck size={18} />
              Meeting Booked
            </div>
            <div
              onClick={() => onSelectView('not_interested')}
              className={`flex items-center gap-3 px-4 py-2.5 rounded-xl cursor-pointer text-sm font-medium transition-all ${currentView === 'not_interested'
                  ? 'bg-red-100 text-red-700 border border-red-200'
                  : 'text-secondary hover:bg-gray-100'
                }`}
            >
              <Frown size={18} />
              Not Interested
            </div>
          </div>
        </div>

        {/* Accounts */}
        <div>
          <div className="flex items-center justify-between px-4 mb-2">
            <h3 className="text-[11px] font-semibold text-secondary uppercase tracking-wider">Accounts</h3>
            <button onClick={() => onAddAccount()} className="text-primary hover:text-primaryDark transition-colors">
              <Plus size={16} />
            </button>
          </div>

          <div className="relative mb-3 px-2">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-secondary" size={14} />
            <input
              type="text"
              placeholder="Search accounts..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-gray-50 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
            />
          </div>

          <div className="space-y-1 px-2">
            <div
              onClick={() => onSelectAccount('all')}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer text-xs font-medium transition-all ${selectedAccountId === 'all'
                  ? 'bg-primaryLight text-primary'
                  : 'text-secondary hover:bg-gray-100'
                }`}
            >
              <div className="w-6 h-6 rounded-full bg-gradient-to-br from-primary to-primaryDark flex items-center justify-center">
                <Mail size={12} className="text-white" />
              </div>
              All Accounts
            </div>

            {accounts.map(acc => (
              <div
                key={acc.id}
                className={`group flex items-center justify-between px-3 py-2 rounded-lg cursor-pointer text-xs font-medium transition-all ${selectedAccountId === acc.id
                    ? 'bg-primaryLight text-primary border-l-2 border-primary'
                    : 'text-secondary hover:bg-gray-100'
                  }`}
                onClick={() => onSelectAccount(acc.id)}
              >
                <div className="flex items-center gap-3 overflow-hidden">
                  <div className="relative">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white ${acc.requiresReconnect ? 'bg-orange-500' : 'bg-gradient-to-br from-primary to-primaryDark'
                      }`}>
                      {acc.email.charAt(0).toUpperCase()}
                    </div>
                    {acc.requiresReconnect && (
                      <div className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-orange-500 border-2 border-white rounded-full"></div>
                    )}
                  </div>
                  <div className="flex flex-col truncate">
                    <span className={`truncate ${acc.requiresReconnect ? 'text-orange-600' : ''}`}>{acc.email}</span>
                    {acc.requiresReconnect && <span className="text-[9px] text-orange-500 font-bold">Reconnect →</span>}
                  </div>
                </div>

                <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity gap-1">
                  {acc.requiresReconnect && (
                    <button
                      onClick={(e) => { e.stopPropagation(); onAddAccount(acc.email); }}
                      className="p-1 text-orange-500 hover:bg-orange-100 rounded"
                      title="Reconnect"
                    >
                      <RefreshCw size={12} />
                    </button>
                  )}
                  <button
                    onClick={(e) => { e.stopPropagation(); onRemoveAccount(acc.id); }}
                    className="p-1 text-red-400 hover:bg-red-100 rounded"
                    title="Remove"
                  >
                    <X size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Footer / General */}
      <div className="border-t border-border p-3 space-y-1 bg-muted/50">
        <h3 className="text-[10px] font-semibold text-secondary uppercase tracking-wider px-3 mb-1">General</h3>
        <button
          onClick={() => setIsSignatureModalOpen(true)}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-secondary hover:bg-gray-100 text-sm font-medium transition-all"
        >
          <Settings size={16} />
          Settings
        </button>
        <button className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-secondary hover:bg-gray-100 text-sm font-medium transition-all">
          <HelpCircle size={16} />
          Help
        </button>
      </div>

      <SignatureSettings
        isOpen={isSignatureModalOpen}
        onClose={() => setIsSignatureModalOpen(false)}
        accounts={accounts}
        onUpdateAccount={onUpdateAccount}
      />
    </div>
  );
};

export default AccountManager;