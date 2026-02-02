'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
    ArrowLeft,
    Play,
    Pause,
    MoreHorizontal,
    Stethoscope,
    Share2,
    Settings,
    ChevronDown,
    TrendingUp,
    Eye,
    MousePointerClick,
    DollarSign,
    Target,
    AlertCircle,
    Plus,
    Trash2,
    Clock,
    Mail,
    Users,
    Calendar,
    RefreshCw,
    Sparkles,
    LayoutTemplate,
    Variable,
    Type,
    Paperclip,
    Link2,
    Image,
    Code,
    Send,
    CheckCircle,
    Bold,
    Italic,
    Underline,
    Strikethrough,
    List,
    ListOrdered,
    AlignLeft,
    AlignCenter,
    AlignRight,
    Highlighter,
    Subscript,
    Superscript,
    Eraser,
    Copy,
    X,
    HelpCircle,
    ArrowRight, // Added for Next button navigation
    Info,
    BarChart3
} from 'lucide-react';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip"
import { useSocket } from '@/providers/SocketProvider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from "@/components/ui/skeleton";
import { History } from 'lucide-react'; // Added for Activity History
import { RevenueChart } from '@/components/analytics/RevenueChart';
import { ABTestResults } from '@/components/analytics/ABTestResults';
import { DeliverabilityGauge } from '@/components/analytics/DeliverabilityGauge';
import { TimeHeatmap } from '@/components/analytics/TimeHeatmap';
import { LinkHeatmap } from '@/components/analytics/LinkHeatmap';
import { StepAnalyticsTable } from '@/components/analytics/StepAnalyticsTable';
import { Card, CardContent } from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { AbTestTab } from '@/components/analytics/AbTestTab';
import { useSession } from 'next-auth/react';
import { toast } from '@/lib/toast';
import { Campaign, Contact } from '@/types';
import ContactsDataTable from '@/components/contacts/ContactsDataTable';
import ContactSidebar from '@/components/contacts/ContactSidebar';

type Tab = 'analytics' | 'sequences' | 'schedule' | 'options' | 'leads' | 'ab-tests';

// Variant type for A/B testing (Matches CampaignSequence row)
interface StepVariant {
    id?: string; // Optional for new variants
    variantLetter: string; // A, B, C...
    subject: string;
    body: string;
}

// Logical Step (Group of variants sharing a stepNumber)
interface ExtendedStep {
    stepNumber: number;
    waitDays: number;
    waitHours: number;
    waitMinutes: number;
    delayUnit: 'days' | 'hours' | 'minutes'; // Kept for compat/logic
    variants: StepVariant[];
}

// Analytics Data Interface
interface AnalyticsData {
    overview: {
        totalContacts: number;
        totalSent: number;
        totalOpened: number;
        totalClicked: number;
        totalReplied: number;
        totalBounced: number;
        openRate: number;
        clickRate: number;
        replyRate: number;
        bounceRate: number;
    };
    emailTrend: Array<{ date: string; sent: number; opened: number; clicked: number; replied: number }>;
    revenue?: {
        total: number;
        count: number;
        currency: string;
    };
    abTests?: Array<{
        variant: string;
        sent: number;
        opens: number;
        clicks: number;
        replies: number;
        openRate: number;
        clickRate: number;
        replyRate: number;
        significance?: 'better' | 'worse' | 'neutral' | null;
    }>;
    stepProgress?: Array<{
        step: number;
        sent: number;
        opens: number;
        clicks: number;
        replies: number;
        openRate: number;
        replyRate: number;
    }>;
    deliverability?: {
        totalBounces: number;
        breakdown: Array<{ reason: string; count: number }>;
    };
    timeAnalysis?: Record<string, number>;
    linkHeatmap?: Array<{ url: string; count: number }>;

    recentActivity: Array<{ type: string; contactEmail: string; contactName: string; timestamp: string }>;
}

// Email account type
interface EmailAccount {
    id: string;
    email: string;
    name?: string;
    displayName?: string;
    provider: string;
    connectionStatus?: string;
    currentlyUsedInCampaignId?: string | null; // For locking UI
}

// Contact for variables
interface ContactField {
    key: string;
    label: string;
    example: string;
}

// Premium metric card component with glassmorphism
const MetricCard: React.FC<{
    title: string;
    value: string | number;
    subValue?: string;
    icon: React.ReactNode;
    onClick?: () => void;
}> = ({ title, value, subValue, icon, onClick }) => {
    // Determine gradient colors based on title
    const getGradient = () => {
        if (title.includes('Sent')) return 'from-blue-500 to-cyan-500';
        if (title.includes('Open')) return 'from-purple-500 to-violet-500';
        if (title.includes('Click')) return 'from-indigo-500 to-blue-500';
        if (title.includes('Repl')) return 'from-emerald-500 to-teal-500';
        if (title.includes('Opportunit')) return 'from-amber-500 to-orange-500';
        if (title.includes('Bounce')) return 'from-red-500 to-rose-500';
        return 'from-gray-500 to-gray-600';
    };

    const getShadowColor = () => {
        if (title.includes('Sent')) return 'shadow-blue-500/20 hover:shadow-blue-500/30';
        if (title.includes('Open')) return 'shadow-purple-500/20 hover:shadow-purple-500/30';
        if (title.includes('Click')) return 'shadow-indigo-500/20 hover:shadow-indigo-500/30';
        if (title.includes('Repl')) return 'shadow-emerald-500/20 hover:shadow-emerald-500/30';
        if (title.includes('Opportunit')) return 'shadow-amber-500/20 hover:shadow-amber-500/30';
        if (title.includes('Bounce')) return 'shadow-red-500/20 hover:shadow-red-500/30';
        return 'shadow-gray-500/20 hover:shadow-gray-500/30';
    };

    return (
        <div
            className={`group relative overflow-hidden bg-white/80 backdrop-blur-sm border border-gray-200/50 rounded-2xl p-5 flex flex-col shadow-lg ${getShadowColor()} hover:shadow-2xl transition-all duration-300 hover:-translate-y-1 ${onClick ? 'cursor-pointer active:scale-95' : ''}`}
            onClick={onClick}
        >
            {/* Decorative background circle */}
            <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-white/10 to-transparent rounded-full -mr-12 -mt-12 group-hover:scale-150 transition-transform duration-500"></div>

            <div className="relative z-10">
                <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-semibold text-gray-600 uppercase tracking-wider">{title}</span>
                    <div className={`h-10 w-10 rounded-xl bg-gradient-to-br ${getGradient()} flex items-center justify-center shadow-lg transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3`}>
                        <span className="text-white [&>svg]:h-5 [&>svg]:w-5">{icon}</span>
                    </div>
                </div>
                <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-bold text-gray-900">{value}</span>
                    {subValue && <span className="text-sm text-gray-500">| {subValue}</span>}
                </div>
            </div>
        </div>
    );
}

// -----------------------------------------------------------------------------
// Activity History Modal Component
// -----------------------------------------------------------------------------

function ActivityHistoryModal({ open, onOpenChange, campaignId, filterType }: { open: boolean; onOpenChange: (open: boolean) => void; campaignId: string; filterType?: string }) {
    const { data: session } = useSession();
    const user = session?.user;
    const [activities, setActivities] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const pageSize = 20;

    const fetchActivity = useCallback(async (pageNum: number) => {
        if (!user || !campaignId) return;
        setLoading(true);
        try {
            let url = `/api/campaigns/${campaignId}/activity?page=${pageNum}&pageSize=${pageSize}`;
            if (filterType) {
                url += `&type=${filterType}`;
            }
            const res = await fetch(url);
            const data = await res.json();
            if (data.success) {
                setActivities(data.data);
                setTotalPages(data.pagination.totalPages);
                setPage(pageNum);
            }
        } catch (error) {
            console.error('Error fetching activity:', error);
            toast.error('Error', 'Failed to load activity history');
        } finally {
            setLoading(false);
        }
    }, [user, campaignId, filterType]);

    useEffect(() => {
        if (open) {
            fetchActivity(1);
        }
    }, [open, fetchActivity]);

    const getTitle = () => {
        switch (filterType) {
            case 'opened': return 'Opened Emails';
            case 'clicked': return 'Clicked Links';
            case 'replied': return 'Replies Received';
            case 'bounced': return 'Bounced Emails';
            default: return 'Activity History';
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-3xl max-h-[80vh] flex flex-col">
                <DialogHeader>
                    <DialogTitle>{getTitle()}</DialogTitle>
                </DialogHeader>

                <div className="flex-1 overflow-y-auto min-h-[300px] border rounded-md p-4 bg-gray-50/50">
                    {loading ? (
                        <div className="space-y-4">
                            {[1, 2, 3, 4, 5].map(i => (
                                <div key={i} className="flex items-center justify-between p-3 bg-white rounded-lg border border-gray-100">
                                    <div className="flex gap-4">
                                        <Skeleton className="h-8 w-8 rounded-full" />
                                        <div className="space-y-2">
                                            <Skeleton className="h-4 w-32" />
                                            <Skeleton className="h-3 w-24" />
                                        </div>
                                    </div>
                                    <Skeleton className="h-4 w-24" />
                                </div>
                            ))}
                        </div>
                    ) : activities.length > 0 ? (
                        <div className="space-y-3">
                            {activities.map((activity) => (
                                <div key={activity.id} className="flex items-center justify-between p-3 bg-white hover:bg-gray-50 rounded-lg border border-gray-200 transition-colors shadow-sm">
                                    <div className="flex items-center gap-4">
                                        <div className={`
                                            p-2 rounded-full 
                                            ${activity.type === 'replied' ? 'bg-emerald-100 text-emerald-600' :
                                                activity.type === 'clicked' ? 'bg-amber-100 text-amber-600' :
                                                    activity.type === 'opened' ? 'bg-blue-100 text-blue-600' :
                                                        activity.type === 'bounced' ? 'bg-red-100 text-red-600' :
                                                            'bg-gray-100 text-gray-500'}
                                        `}>
                                            {activity.type === 'replied' ? <Target className="h-4 w-4" /> :
                                                activity.type === 'clicked' ? <MousePointerClick className="h-4 w-4" /> :
                                                    activity.type === 'opened' ? <Eye className="h-4 w-4" /> :
                                                        activity.type === 'bounced' ? <AlertCircle className="h-4 w-4" /> :
                                                            <Send className="h-4 w-4" />}
                                        </div>
                                        <div>
                                            <div className="font-medium text-gray-900">
                                                {activity.contact.name !== 'Unknown' ? activity.contact.name : activity.contact.email}
                                            </div>
                                            <div className="text-xs text-gray-500 capitalize">
                                                {activity.type} • Step {activity.stepNumber || 1}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <div className="text-xs text-gray-900 font-medium">
                                            {new Date(activity.timestamp).toLocaleDateString()}
                                        </div>
                                        <div className="text-xs text-gray-500">
                                            {new Date(activity.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="flex flex-col items-center justify-center h-full text-gray-400">
                            <History className="h-12 w-12 mb-3 opacity-20" />
                            <p>No activity recorded yet</p>
                        </div>
                    )}
                </div>

                <DialogFooter className="flex items-center justify-between sm:justify-between w-full border-t pt-4">
                    <Button
                        variant="ghost"
                        size="sm"
                        disabled={page <= 1 || loading}
                        onClick={() => fetchActivity(page - 1)}
                    >
                        <ArrowLeft className="h-4 w-4 mr-2" /> Previous
                    </Button>
                    <span className="text-sm text-gray-500">
                        Page {page} of {totalPages}
                    </span>
                    <Button
                        variant="ghost"
                        size="sm"
                        disabled={page >= totalPages || loading}
                        onClick={() => fetchActivity(page + 1)}
                    >
                        Next <ArrowRight className="h-4 w-4 ml-2" />
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

// Default contact fields for variables
const defaultContactFields: ContactField[] = [
    { key: 'firstName', label: 'First Name', example: 'John' },
    { key: 'lastName', label: 'Last Name', example: 'Doe' },
    { key: 'email', label: 'Email', example: 'john@example.com' },
    { key: 'company', label: 'Company', example: 'Acme Inc' },
    { key: 'position', label: 'Position', example: 'CEO' },
    { key: 'phone', label: 'Phone', example: '+1234567890' },
    { key: 'website', label: 'Website', example: 'acme.com' },
    { key: 'linkedIn', label: 'LinkedIn', example: 'linkedin.com/in/johndoe' },
    { key: 'location', label: 'Location', example: 'New York, USA' },
    { key: 'industry', label: 'Industry', example: 'Technology' },
    { key: 'yourEmailName', label: 'Your Email Name', example: 'John from BBrandify' },
];

export default function CampaignDetailPage() {
    const params = useParams();
    const router = useRouter();
    const searchParams = useSearchParams();
    const { data: session } = useSession();
    const user = session?.user;
    const campaignId = params.id as string;

    // Read initial tab from URL query param (default to 'analytics')
    const initialTab = (searchParams.get('tab') as Tab) || 'analytics';

    const [campaign, setCampaign] = useState<Campaign | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [sending, setSending] = useState(false); // For test email
    const [processing, setProcessing] = useState(false); // For manual campaign processing
    const [firstContact, setFirstContact] = useState<any>(null); // First contact for test
    const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
    const autoSaveTimerRef = useRef<NodeJS.Timeout | null>(null);
    const [activeTab, setActiveTab] = useState<Tab>(initialTab);
    const [timeFilter, setTimeFilter] = useState('Last 4 weeks');
    const [timeDropdownOpen, setTimeDropdownOpen] = useState(false);

    // Table state
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(50);
    const [totalPages, setTotalPages] = useState(1);
    const [selectedContacts, setSelectedContacts] = useState<Set<string>>(new Set());
    const [editingContact, setEditingContact] = useState<Contact | null>(null);
    const [isContactSidebarOpen, setIsContactSidebarOpen] = useState(false);

    // Email accounts from API
    const [emailAccounts, setEmailAccounts] = useState<EmailAccount[]>([]);

    // Custom fields from contact lists
    const [customFields, setCustomFields] = useState<ContactField[]>([]);
    const [allVariables, setAllVariables] = useState<ContactField[]>([...defaultContactFields]);

    // Sequences state with variants
    const [steps, setSteps] = useState<ExtendedStep[]>([]);
    const stepsRef = useRef<ExtendedStep[]>([]); // Ref to always have latest steps for async callbacks
    // Active selection for editing
    const [activeStepNumber, setActiveStepNumber] = useState<number | null>(null);
    const [activeVariantLetter, setActiveVariantLetter] = useState<string | null>(null);

    // Dropdowns
    const [variablesDropdownOpen, setVariablesDropdownOpen] = useState(false);
    const [templatesDropdownOpen, setTemplatesDropdownOpen] = useState(false);
    const [aiToolsDropdownOpen, setAiToolsDropdownOpen] = useState(false);
    const variablesRef = useRef<HTMLDivElement>(null);

    // Editor state
    const [showCodeView, setShowCodeView] = useState(false);
    const editorRef = useRef<HTMLTextAreaElement>(null);

    // Preview modal
    const [isPreviewOpen, setIsPreviewOpen] = useState(false);
    const [previewEmail, setPreviewEmail] = useState('');
    const [selectedEmailAccounts, setSelectedEmailAccounts] = useState<string[]>([]);
    const [testEmailSender, setTestEmailSender] = useState('');
    const [selectedLead, setSelectedLead] = useState('');
    const [sendingTest, setSendingTest] = useState(false);
    const [checkingDeliverability, setCheckingDeliverability] = useState(false);

    // Insert Link modal
    const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
    const [linkUrl, setLinkUrl] = useState('');
    const [linkText, setLinkText] = useState('');

    // Schedule state
    const [schedule, setSchedule] = useState({
        timezone: 'UTC',
        sendDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
        startTime: '09:00',
        endTime: '17:00',
        minInterval: 60,  // Seconds between emails
        dailyLimit: 0,
        sendRate: 1,
        // New Schedule Fields
        skipHolidays: false,
        holidayRegion: 'US',
        customHolidays: [] as string[],
        rampUpEnabled: false,
        rampUpStart: 10,
        rampUpIncrement: 10,
        rampUpMax: 50
    });
    const scheduleRef = useRef(schedule); // Ref for stale closure fix

    // Options state
    const [options, setOptions] = useState<{
        trackOpens: boolean;
        trackClicks: boolean;
        stopOnReply: boolean;
        autoPauseOnOoo: boolean;
        includeUnsubscribe: boolean;
        useCustomDomain: boolean;
        warmupEnabled: boolean;
        evergreen: boolean;
        ccRecipients?: string;
        bccRecipients?: string;
        naturalTiming: boolean;
        minTimeGap: number;
        unsubscribeOffer: string;
        optimizeDelivery: boolean;
        ccEmail: string;
        bccEmail: string;
        oneTimeUnsubscribe: boolean;
        rotatingIps: boolean;
        optimizeDeliveryFirstOnly: boolean;
        oneTimeUnsubscribeTitle: string;
        oneTimeUnsubscribeSubtitle: string;
        oneTimeUnsubscribeButtonText: string;
        oneTimeUnsubscribeButtonText: string;
        oneTimeUnsubscribeButtonUrl: string;
        // New Fields
        stopOnClick: boolean;
        stopOnUnsubscribe: boolean;
        fromName: string;
        replyTo: string;
    }>({
        trackOpens: true,
        trackClicks: true,
        stopOnReply: true,
        autoPauseOnOoo: true,
        includeUnsubscribe: true,
        useCustomDomain: false,
        warmupEnabled: false,
        evergreen: false,
        naturalTiming: false,
        minTimeGap: 0,
        unsubscribeOffer: '',
        oneTimeUnsubscribeTitle: '',
        oneTimeUnsubscribeSubtitle: '',
        oneTimeUnsubscribeButtonText: '',
        oneTimeUnsubscribeButtonUrl: '',
        rotatingIps: true,
        optimizeDeliveryFirstOnly: true,
        optimizeDelivery: true,
        ccEmail: '',
        bccEmail: '',
        oneTimeUnsubscribe: false,
        ccRecipients: '', // Legacy field, kept for compatibility if needed
        bccRecipients: '', // Legacy field
        // New Fields Init
        stopOnClick: false,
        stopOnUnsubscribe: true,
        fromName: '',
        replyTo: ''
    });
    const optionsRef = useRef(options); // Ref for stale closure fix for options

    // Track unsaved changes (visual only, since we auto-save)
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

    // Detailed view state
    const [isActivityModalOpen, setIsActivityModalOpen] = useState(false);
    const [activityFilter, setActivityFilter] = useState<string | undefined>(undefined);
    const [isSyncing, setIsSyncing] = useState(false);

    // Campaign analytics with real data
    const [analyticsData, setAnalyticsData] = useState<AnalyticsData | null>(null);

    // Leads for preview (populated from campaign contacts)
    const [leads, setLeads] = useState<Array<{
        id: string;
        email: string;
        firstName?: string;
        lastName?: string;
        company?: string;
        position?: string;
        phone?: string;
        website?: string;
    }>>([]);

    // Contact lists state
    const [contactLists, setContactLists] = useState<Array<{ id: string; name: string; contactCount: number }>>([]);
    const [selectedListId, setSelectedListId] = useState('');
    const [addingList, setAddingList] = useState(false);
    const [removingList, setRemovingList] = useState<string | null>(null);
    const [campaignContacts, setCampaignContacts] = useState<Array<{
        id: string;
        email: string;
        firstName?: string;
        lastName?: string;
        company?: string;
        campaignStatus: string;
        currentStep: number;
    }>>([]);
    const [totalCampaignContacts, setTotalCampaignContacts] = useState(0);
    const [linkedLists, setLinkedLists] = useState<Array<{ id: string; name: string; contactCount: number }>>([]);
    const [isCreateListModalOpen, setIsCreateListModalOpen] = useState(false);
    const [newListName, setNewListName] = useState('');

    // Templates state
    const [templates, setTemplates] = useState<Array<{ id: string; name: string; subject: string; body: string; category: string }>>([]);
    const [isTemplateBrowserOpen, setIsTemplateBrowserOpen] = useState(false);
    const [templateSearchQuery, setTemplateSearchQuery] = useState('');

    // Test email modal state
    const [isTestEmailOpen, setIsTestEmailOpen] = useState(false);
    const [testRecipientEmail, setTestRecipientEmail] = useState('');
    const [selectedContactForTest, setSelectedContactForTest] = useState<string>('');

    // Keep stepsRef in sync with steps state for async callbacks
    useEffect(() => {
        stepsRef.current = steps;
        console.log('[Sync] stepsRef updated with', steps.length, 'steps');
    }, [steps]);

    // Keep scheduleRef in sync with schedule state for async callbacks
    useEffect(() => {
        scheduleRef.current = schedule;
        console.log('[Sync] scheduleRef updated:', schedule.timezone);
    }, [schedule]);

    // Keep optionsRef in sync with options state for async callbacks
    useEffect(() => {
        optionsRef.current = options;
        console.log('[Sync] optionsRef updated:', options.trackOpens, options.trackClicks, options.stopOnReply);
    }, [options]);

    // Close dropdown on outside click
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (variablesRef.current && !variablesRef.current.contains(e.target as Node)) {
                setVariablesDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // REAL-TIME UPDATES
    const { socket } = useSocket();

    useEffect(() => {
        if (!socket || !campaignId) return;

        const handleSent = (data: any) => {
            if (data.campaignId !== campaignId) return;
            setAnalyticsData(prev => {
                if (!prev) return null;
                return {
                    ...prev,
                    overview: {
                        ...prev.overview,
                        totalSent: prev.overview.totalSent + 1,
                    },
                    recentActivity: [
                        { type: 'sent', contactEmail: '', contactName: 'Contact', timestamp: data.timestamp },
                        ...prev.recentActivity
                    ].slice(0, 10)
                };
            });
            setCampaignContacts(prev => prev.map(c =>
                c.id === data.contactId ? { ...c, campaignStatus: 'sent', currentStep: c.currentStep + 1 } : c
            ));
        };

        const handleBatchEvents = (data: any) => {
            if (data.campaignId !== campaignId) return;
            const events = data.events || [];
            if (events.length === 0) return;

            let sentCount = 0;
            const processedIds = new Set<string>();
            const newActivity: any[] = [];

            events.forEach((evt: any) => {
                if (evt.type === 'sent') {
                    sentCount++;
                    processedIds.add(evt.contactId);
                    newActivity.push({ type: 'sent', contactEmail: '', contactName: 'Contact', timestamp: evt.timestamp });
                }
            });

            if (sentCount > 0) {
                setAnalyticsData(prev => {
                    if (!prev) return null;
                    return {
                        ...prev,
                        overview: { ...prev.overview, totalSent: prev.overview.totalSent + sentCount },
                        recentActivity: [...newActivity, ...prev.recentActivity].slice(0, 10)
                    };
                });
                setCampaignContacts(prev => prev.map(c =>
                    processedIds.has(c.id) ? { ...c, campaignStatus: 'sent', currentStep: c.currentStep + 1 } : c
                ));
            }
        };

        const handleOpened = (data: any) => {
            if (data.campaignId !== campaignId) return;
            setAnalyticsData(prev => {
                if (!prev) return null;
                return {
                    ...prev,
                    overview: {
                        ...prev.overview,
                        totalOpened: prev.overview.totalOpened + 1,
                        openRate: ((prev.overview.totalOpened + 1) / (prev.overview.totalSent || 1)) * 100
                    },
                    recentActivity: [
                        { type: 'opened', contactEmail: '', contactName: 'Contact', timestamp: data.timestamp },
                        ...prev.recentActivity
                    ].slice(0, 10)
                };
            });
        };

        const handleClicked = (data: any) => {
            if (data.campaignId !== campaignId) return;
            setAnalyticsData(prev => {
                if (!prev) return null;
                return {
                    ...prev,
                    overview: {
                        ...prev.overview,
                        totalClicked: prev.overview.totalClicked + 1,
                        clickRate: ((prev.overview.totalClicked + 1) / (prev.overview.totalSent || 1)) * 100
                    },
                    recentActivity: [
                        { type: 'clicked', contactEmail: '', contactName: 'Contact', timestamp: data.timestamp },
                        ...prev.recentActivity
                    ].slice(0, 10)
                };
            });
        };

        const handleReplied = (data: any) => {
            if (data.campaignId !== campaignId) return;
            setAnalyticsData(prev => {
                if (!prev) return null;
                return {
                    ...prev,
                    overview: {
                        ...prev.overview,
                        totalReplied: prev.overview.totalReplied + 1,
                        replyRate: ((prev.overview.totalReplied + 1) / (prev.overview.totalSent || 1)) * 100
                    },
                    recentActivity: [
                        { type: 'replied', contactEmail: '', contactName: 'Contact', timestamp: data.timestamp },
                        ...prev.recentActivity
                    ].slice(0, 10)
                };
            });
            setCampaignContacts(prev => prev.map(c =>
                c.id === data.contactId ? { ...c, campaignStatus: 'replied' } : c
            ));
            toast.success('New Reply', 'A contact has replied to this campaign!');
        };

        const handleBounced = (data: any) => {
            // Bounce might not have campaignId if hard bounce on contact globally?
            // But if we emit from BounceService with context or naive emit?
            // BounceService emit has { contactId, email, type }. 
            // It doesn't restrict to campaignId. So we should check if contact is in this campaign?
            // OR we iterate all campaign contacts.
            // For efficiency, maybe we just ignore unless we know it's this campaign.
            // But Hard Bounce affects ALL campaigns. So we should update if contact found.

            setCampaignContacts(prev => prev.map(c => {
                // c.id is CampaignContact ID usually, but we need Contact ID. 
                // CampaignContact usually has contactId? 
                // Wait, setCampaignContacts definition: { id: string, email: string ... }
                // id is usually CampaignContact.id. email is contact.email.
                // So we match by email.
                if (c.email === data.email) {
                    setAnalyticsData(prev => {
                        if (!prev) return null;
                        return {
                            ...prev,
                            overview: {
                                ...prev.overview,
                                totalBounced: prev.overview.totalBounced + 1,
                                bounceRate: ((prev.overview.totalBounced + 1) / (prev.overview.totalSent || 1)) * 100
                            }
                        };
                    });
                    return { ...c, campaignStatus: 'bounced' };
                }
                return c;
            }));
        };

        socket.on('campaign:sent', handleSent);
        socket.on('campaign:internal:batch-events', handleBatchEvents);
        socket.on('campaign:opened', handleOpened);
        socket.on('campaign:clicked', handleClicked);
        socket.on('campaign:replied', handleReplied);
        socket.on('campaign:bounced', handleBounced);

        return () => {
            socket.off('campaign:sent', handleSent);
            socket.off('campaign:internal:batch-events', handleBatchEvents);
            socket.off('campaign:opened', handleOpened);
            socket.off('campaign:clicked', handleClicked);
            socket.off('campaign:replied', handleReplied);
            socket.off('campaign:bounced', handleBounced);
        };
    }, [socket, campaignId]);

    // Fetch email accounts
    const fetchEmailAccounts = useCallback(async () => {
        if (!user) return;
        try {
            const response = await fetch(`/api/email-accounts?workspaceId=${user.id}`, {
            });
            const data = await response.json();
            // API returns direct array
            const accounts = Array.isArray(data) ? data : (data.data || []);
            setEmailAccounts(accounts);
        } catch (error) {
            console.error('Error fetching email accounts:', error);
        }
    }, [user]);

    // Force sync analytics
    const handleSyncAnalytics = async () => {
        if (!user || !campaignId) return;
        setIsSyncing(true);
        try {
            const res = await fetch(`/api/campaigns/${campaignId}/analytics/sync`, {
                method: 'POST',
            });
            const data = await res.json();
            if (data.success) {
                toast.success('Analytics synced', 'Metrics have been recalculated from raw data');
                fetchAnalytics(); // Refresh view
            } else {
                toast.error('Sync failed', data.error);
            }
        } catch (error) {
            console.error('Error syncing analytics:', error);
            toast.error('Error', 'Failed to sync analytics');
        } finally {
            setIsSyncing(false);
        }
    };

    // Open detailed view
    const openActivityDetail = (type?: string) => {
        setActivityFilter(type);
        setIsActivityModalOpen(true);
    };

    // Fetch contact custom fields
    const fetchContactFields = useCallback(async () => {
        if (!user) return;
        try {
            const response = await fetch('/api/contact-lists', {
            });
            const data = await response.json();
            if (data.success && data.data) {
                // Extract unique custom fields from all lists
                const customFieldsSet = new Set<string>();
                data.data.forEach((list: { customFields?: string[] }) => {
                    if (list.customFields) {
                        list.customFields.forEach((field: string) => customFieldsSet.add(field));
                    }
                });
                const customFieldsList: ContactField[] = Array.from(customFieldsSet).map(field => ({
                    key: field,
                    label: field.charAt(0).toUpperCase() + field.slice(1).replace(/([A-Z])/g, ' $1'),
                    example: `{{${field}}}`,
                }));
                setCustomFields(customFieldsList);
                setAllVariables([...defaultContactFields, ...customFieldsList]);
            }
        } catch (error) {
            console.error('Error fetching contact fields:', error);
        }
    }, [user]);

    // State for data fetching filters
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [isExporting, setIsExporting] = useState(false);

    // =================================================================
    // DATA FETCHING
    // =================================================================
    // Fetch campaign
    const fetchCampaign = useCallback(async () => {
        if (!user || !campaignId) return;

        try {
            setLoading(true);

            const [campaignRes, sequencesRes, assignedAccountsRes, settingsRes, allAccountsRes] = await Promise.all([
                fetch(`/api/campaigns/${campaignId}`),
                fetch(`/api/campaigns/${campaignId}/sequences`),
                fetch(`/api/campaigns/${campaignId}/email-accounts`),
                fetch(`/api/campaigns/${campaignId}/settings`),
                fetch(`/api/email-accounts?workspaceId=${user.id}`)
            ]);

            if (!campaignRes.ok) {
                const errText = await campaignRes.text();
                throw new Error(`Failed to fetch campaign: ${campaignRes.status} ${campaignRes.statusText} - ${errText.substring(0, 100)}`);
            }

            const campaignData = await campaignRes.json();
            setCampaign(campaignData.data);

            // Populate linked lists (Fix for disappearing remove button)
            if (campaignData.data && Array.isArray(campaignData.data.contactLists)) {
                setLinkedLists(campaignData.data.contactLists.map((l: any) => ({
                    id: l.list ? l.list.id : l.listId, // Handle both nested and flat just in case
                    name: l.list ? l.list.name : 'Unknown List',
                    contactCount: l.list ? l.list.contactCount : 0
                })));
            }

            // Process Sequences
            if (sequencesRes.ok) {
                const responseJson = await sequencesRes.json();
                const rawSequences = responseJson.sequences || responseJson.data || [];
                console.log('[Sequences] Raw API response:', responseJson);
                const sequences = Array.isArray(rawSequences) ? rawSequences : [];
                console.log('[Sequences] Extracted sequences array:', sequences);

                // Group by stepNumber
                const stepMap = new Map<number, ExtendedStep>();

                sequences.forEach((seq: any) => {
                    if (!seq) return; // safety check
                    if (!stepMap.has(seq.stepNumber)) {
                        stepMap.set(seq.stepNumber, {
                            stepNumber: seq.stepNumber,
                            waitDays: seq.waitDays,
                            waitHours: seq.waitHours || 0,
                            waitMinutes: seq.waitMinutes || 0,
                            delayUnit: seq.delayUnit || 'days',
                            variants: []
                        });
                    }
                    stepMap.get(seq.stepNumber)?.variants.push({
                        id: seq.id,
                        variantLetter: seq.variantLetter,
                        subject: seq.subject,
                        body: seq.body
                    });
                });

                // Convert map to array and sort
                const sortedSteps = Array.from(stepMap.values()).sort((a, b) => a.stepNumber - b.stepNumber);

                // Ensure default Step 1 exists if empty
                if (sortedSteps.length === 0) {
                    sortedSteps.push({
                        stepNumber: 1,
                        waitDays: 0,
                        waitHours: 0,
                        waitMinutes: 0,
                        delayUnit: 'days',
                        variants: [{
                            variantLetter: 'A',
                            subject: '',
                            body: ''
                        }]
                    });
                }

                console.log('[Sequences] Processed steps:', sortedSteps);
                setSteps(sortedSteps);

                if (sortedSteps.length > 0) {
                    setActiveStepNumber(sortedSteps[0].stepNumber);
                    setActiveVariantLetter(sortedSteps[0].variants[0]?.variantLetter || 'A');
                }
            } else {
                console.error('[Sequences] Failed to load sequences:', sequencesRes.status);
            }

            // Process Email Accounts
            // Process Email Accounts
            let allAccountsData: any[] = [];
            if (allAccountsRes.ok) {
                const json = await allAccountsRes.json();
                // API returns direct array
                allAccountsData = Array.isArray(json) ? json : (json.data || []);
                setEmailAccounts(allAccountsData);
            }

            if (assignedAccountsRes.ok) {
                const json = await assignedAccountsRes.json();
                // API returns direct array, handle both cases just to be safe
                const assigned = Array.isArray(json) ? json : (json.data || []);
                console.log('[EmailAccounts] Assigned:', assigned);

                if (Array.isArray(assigned)) {
                    const assignedIds = assigned.map((a: any) => a.id);
                    setSelectedEmailAccounts(assignedIds);
                    if (assignedIds.length > 0) {
                        setTestEmailSender(assignedIds[0]);
                    } else if (allAccountsData.length > 0) {
                        // Default to first available if none assigned
                        setTestEmailSender(allAccountsData[0].id);
                    }
                } else {
                    console.error('[EmailAccounts] Expected array for assigned accounts but got:', assigned);
                    setSelectedEmailAccounts([]);
                }
            }

            // Fetch first contact for test button
            try {
                const contactsRes = await fetch(`/api/campaigns/${campaignId}/contacts`, {
                });
                if (contactsRes.ok) {
                    const { data: contacts } = await contactsRes.json();
                    if (contacts && contacts.length > 0) {
                        setFirstContact(contacts[0]);
                    }
                }
            } catch (err) {
                console.error('Error fetching contacts:', err);
            }

            // Process Settings
            if (settingsRes.ok) {
                const { data: settings } = await settingsRes.json();
                if (settings) {
                    setOptions({
                        stopOnReply: settings.stopOnReply ?? true,
                        evergreen: settings.evergreen ?? false,
                        trackClicks: settings.trackClicks ?? true,
                        trackOpens: settings.trackOpens ?? true,
                        optimizeDelivery: settings.optimizeDelivery ?? false,
                        naturalTiming: settings.naturalTiming ?? false,
                        ccEmail: settings.ccEmail || '',
                        bccEmail: settings.bccEmail || '',
                        oneTimeUnsubscribe: settings.oneTimeUnsubscribe ?? false,
                        minTimeGap: settings.minTimeGap || 0,
                        unsubscribeOffer: settings.oneTimeUnsubscribeText || '', // Map backend text field to frontend offer field
                        oneTimeUnsubscribeTitle: settings.oneTimeUnsubscribeTitle || '',
                        oneTimeUnsubscribeSubtitle: settings.oneTimeUnsubscribeSubtitle || '',
                        oneTimeUnsubscribeButtonText: settings.oneTimeUnsubscribeButtonText || '',
                        oneTimeUnsubscribeButtonUrl: settings.oneTimeUnsubscribeButtonUrl || '',
                        rotatingIps: settings.rotatingIps ?? true,
                        optimizeDeliveryFirstOnly: settings.optimizeDeliveryFirstOnly ?? false,
                        // New Fields
                        stopOnClick: settings.stopOnClick ?? false,
                        stopOnUnsubscribe: settings.stopOnUnsubscribe ?? true,
                        fromName: settings.fromName || '',
                        replyTo: settings.replyTo || '',
                        ccRecipients: settings.ccEmail || '',
                        bccRecipients: settings.bccEmail || '',
                        useCustomDomain: settings.useCustomDomain ?? false,
                        autoPauseOnOoo: settings.autoPauseOnOoo ?? false,
                        includeUnsubscribe: settings.includeUnsubscribe ?? true,
                        warmupEnabled: settings.warmupMode ?? false,
                    });

                    if (settings.scheduleTimezone) {
                        setSchedule(prev => ({
                            ...prev,
                            timezone: settings.scheduleTimezone,
                            startTime: settings.scheduleStart,
                            endTime: settings.scheduleEnd,
                            minInterval: settings.minInterval || 60,
                            // Convert number days [1,2,3,4,5] to string names
                            sendDays: settings.scheduleDays ? settings.scheduleDays.map((d: number) => {
                                const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
                                return dayNames[d] || 'monday';
                            }) : ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
                        }));
                    }
                }
            }

            // Fetch real analytics data
            try {
                const analyticsRes = await fetch(`/api/analytics/campaign/${campaignId}`, {
                });
                if (analyticsRes.ok) {
                    const { data } = await analyticsRes.json();
                    setAnalyticsData(data);
                }
            } catch (err) {
                console.error('Error fetching analytics:', err);
            }

        } catch (error) {
            console.error('Error fetching campaign:', error);
            setError(error instanceof Error ? error.message : 'An unknown error occurred');
        } finally {
            setLoading(false);
        }
    }, [user, campaignId]);

    // Independent analytics fetch for polling
    const fetchAnalytics = useCallback(async () => {
        if (!user || !campaignId) return;
        try {
            const analyticsRes = await fetch(`/api/analytics/campaign/${campaignId}`, {
            });
            if (analyticsRes.ok) {
                const { data } = await analyticsRes.json();
                setAnalyticsData(data);
            }
        } catch (err) {
            console.error('Error fetching analytics:', err);
        }
    }, [user, campaignId]);

    // Auto-refresh analytics when on analytics tab
    useEffect(() => {
        if (activeTab === 'analytics' && campaign?.status !== 'draft') {
            const interval = setInterval(fetchAnalytics, 10000); // 10s polling
            return () => clearInterval(interval);
        }
    }, [activeTab, campaign?.status, fetchAnalytics]);



    // Fetch contact lists for dropdown
    const fetchContactLists = useCallback(async () => {
        if (!user) return;
        try {
            const response = await fetch('/api/contact-lists?pageSize=100', {
            });
            const data = await response.json();
            if (data.success && data.data) {
                setContactLists(data.data);
            }
        } catch (error) {
            console.error('Error fetching contact lists:', error);
        }
    }, [user]);

    // Fetch templates for sequences
    const fetchTemplates = useCallback(async () => {
        if (!user) return;
        try {
            const response = await fetch('/api/templates', {
            });
            const data = await response.json();
            if (data.success && data.data) {
                setTemplates(data.data);
            }
        } catch (error) {
            console.error('Error fetching templates:', error);
        }
    }, [user]);

    // Fetch campaign contacts
    const fetchCampaignContacts = useCallback(async () => {
        if (!user || !campaignId) return;
        try {
            const response = await fetch(`/api/campaigns/contacts?campaignId=${campaignId}&page=${page}&pageSize=${pageSize}&search=${encodeURIComponent(searchQuery)}&status=${statusFilter.join(',')}`, {
            });
            const data = await response.json();
            if (data.success) {
                // Only update if data changed (simple length check or deep compare if needed)
                // For now, just setting it is fine as React handles diffing
                setCampaignContacts(data.data || []);
                setTotalCampaignContacts(data.total || 0);
                setTotalPages(data.totalPages || 1);
                // Also populate leads for preview modal
                setLeads(data.data || []);
            }
        } catch (error) {
            console.error('Error fetching campaign contacts:', error);
        }
    }, [user, campaignId, page, pageSize, searchQuery, statusFilter]);

    // Poll for real-time lead updates when on leads tab
    useEffect(() => {
        if (activeTab === 'leads' && campaign?.status !== 'draft') {
            const interval = setInterval(() => {
                fetchCampaignContacts();
            }, 5000); // 5 seconds polling
            return () => clearInterval(interval);
        }
    }, [activeTab, campaign?.status, fetchCampaignContacts]);



    // Add contacts from list to campaign
    const handleAddListToCampaign = async () => {
        if (!selectedListId || !user || !campaignId) return;

        try {

            // Check for duplicate list usage first
            const checkRes = await fetch(`/api/campaigns/${campaignId}/check-duplicate-list`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ listId: selectedListId }),
            });

            const { isDuplicate, campaigns } = await checkRes.json();

            // Show warning if list is already in other campaigns
            if (isDuplicate && campaigns.length > 0) {
                const campaignNames = campaigns.map((c: { name: string }) => c.name).join(', ');
                const confirmed = window.confirm(
                    `⚠️ Duplicate List Detected\n\nThis list is already used in:\n• ${campaignNames}\n\nContacts from this list will receive emails from multiple campaigns. Do you want to add it anyway?`
                );
                if (!confirmed) return;
            }

            // Proceed with adding list
            setAddingList(true);
            const response = await fetch('/api/campaigns/contacts', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    campaignId,
                    listId: selectedListId,
                }),
            });
            const data = await response.json();
            if (data.success) {
                toast.success('Contacts added successfully', `Added ${data.addedCount} contacts to campaign`);
                setTotalCampaignContacts(data.totalContacts || 0);
                fetchCampaignContacts();
                // Add to linked lists
                const selectedList = contactLists.find(l => l.id === selectedListId);
                if (selectedList && !linkedLists.find(l => l.id === selectedListId)) {
                    setLinkedLists([...linkedLists, {
                        id: selectedList.id,
                        name: selectedList.name,
                        contactCount: selectedList.contactCount
                    }]);
                }
                setSelectedListId('');
            } else {
                toast.error(data.error || 'Failed to add contacts');
            }
        } catch (error) {
            console.error('Error adding list to campaign:', error);
            toast.error('Failed to add contacts');
        } finally {
            setAddingList(false);
        }
    };

    // Remove list from campaign
    const handleRemoveListFromCampaign = async (listId: string) => {
        if (!user || !campaignId) return;
        setRemovingList(listId);
        try {
            const response = await fetch(`/api/campaigns/contacts?campaignId=${campaignId}&listId=${listId}`, {
                method: 'DELETE',
            });
            const data = await response.json();
            if (data.success) {
                toast.success('Contact list removed', data.message || 'List removed from campaign');
                setLinkedLists(linkedLists.filter(l => l.id !== listId));
                fetchCampaignContacts();
            }
        } catch (error) {
            console.error('Error removing list:', error);
        } finally {
            setRemovingList(null);
        }
    };

    // Manual campaign processing
    const handleProcessCampaign = async () => {
        if (!user || !campaignId) return;
        setProcessing(true);
        try {
            const response = await fetch(`/api/campaigns/${campaignId}/process`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ maxEmailsToSend: 10, forceImmediate: true })
            });
            const data = await response.json();
            if (data.success) {
                toast.success(`✅ Sent ${data.sent} emails!`);
                fetchCampaign(); // Refresh campaign data
            } else {
                toast.error(data.error || 'Failed to process campaign');
            }
        } catch (error) {
            console.error('Error processing campaign:', error);
            toast.error('Failed to process campaign');
        } finally {
            setProcessing(false);
        }
    };

    // Sync contacts from linked lists
    const [syncingContacts, setSyncingContacts] = useState(false);
    const handleSyncContacts = async () => {
        if (!user || !campaignId) return;
        setSyncingContacts(true);
        try {
            const response = await fetch(`/api/campaigns/${campaignId}/sync-contacts`, {
                method: 'POST',
            });
            const data = await response.json();
            if (data.success) {
                if (data.addedCount > 0) {
                    toast.success(`Synced ${data.addedCount} new new contacts`);
                    setTotalCampaignContacts(data.totalContacts);
                    fetchCampaignContacts();
                } else {
                    toast.success('Campaign is up to date');
                }
            } else {
                toast.error('Sync failed', data.error);
            }
        } catch (error) {
            console.error('Error syncing contacts:', error);
            toast.error('Failed to sync contacts');
        } finally {
            setSyncingContacts(false);
        }
    };

    // Table handlers
    const handleSelectContact = (id: string) => {
        const newSelected = new Set(selectedContacts);
        if (newSelected.has(id)) newSelected.delete(id);
        else newSelected.add(id);
        setSelectedContacts(newSelected);
    };

    const handleSelectAll = () => {
        if (selectedContacts.size === campaignContacts.length) {
            setSelectedContacts(new Set());
        } else {
            setSelectedContacts(new Set(campaignContacts.map(c => c.id)));
        }
    };

    const handleSaveContact = async () => {
        if (!user || !editingContact) return;
        try {

            // Reconstruct custom fields for API
            // The API expects inline fields like firstName, LastName, AND a customFields object.
            // ContactSidebar already prepares 'editingContact' correctly with parsed customFields.

            const response = await fetch('/api/contacts', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(editingContact)
            });

            if (response.ok) {
                toast.success('Contact updated');
                fetchCampaignContacts();
                setIsContactSidebarOpen(false);
            } else {
                toast.error('Failed to update contact');
            }
        } catch (error) {
            console.error('Error saving contact:', error);
            toast.error('Failed to update contact');
        }
    };

    // Update contact status
    const handleStatusUpdate = async (contactId: string, newStatus: string) => {
        if (!user || !campaignId) return;

        // Optimistic update
        const originalContacts = [...campaignContacts];
        setCampaignContacts(prev => prev.map(c =>
            c.id === contactId
                ? { ...c, campaignStatus: newStatus }
                : c
        ));

        try {
            const body: any = {
                campaignId,
                contactId,
                status: newStatus
            };

            // Identify global status updates
            if (newStatus === 'unsubscribed' || newStatus === 'bounced') {
                if (confirm(`Are you sure you want to mark this contact as ${newStatus}? This will update their global status and stop all campaigns.`)) {
                    body.globalStatus = newStatus;
                } else {
                    // Revert if cancelled
                    setCampaignContacts(originalContacts);
                    return;
                }
            }

            const response = await fetch('/api/campaigns/contacts', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(body)
            });

            const data = await response.json();
            if (data.success) {
                toast.success('Status updated');
            } else {
                setCampaignContacts(originalContacts);
                toast.error('Failed to update status', data.error);
            }
        } catch (error) {
            console.error('Error updating status:', error);
            setCampaignContacts(originalContacts);
            toast.error('Failed to update status');
        }
    };

    // Create new list
    const handleCreateNewList = async () => {
        if (!newListName.trim() || !user) return;
        try {
            const response = await fetch('/api/contact-lists', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ name: newListName }),
            });
            const data = await response.json();
            if (data.success) {
                toast.success('List created successfully', 'You can now add contacts to it');
                setIsCreateListModalOpen(false);
                setNewListName('');
                fetchContactLists();
                // Navigate to the new list
                router.push(`/dashboard/contacts/lists/${data.data.id}`);
            }
        } catch (error) {
            console.error('Error creating list:', error);
        }
    };



    // Initial data fetch - Fetch all necessary data on mount
    useEffect(() => {
        fetchCampaign();
        fetchEmailAccounts();
        fetchContactFields();
        fetchContactLists();
        fetchCampaignContacts();
        fetchTemplates(); // Fetch templates for dropdown
    }, [fetchCampaign, fetchEmailAccounts, fetchContactFields, fetchContactLists, fetchCampaignContacts, fetchTemplates]);

    // Get active step and variant
    const activeStep = steps.find(s => s.stepNumber === activeStepNumber);
    const activeVariant = activeStep?.variants.find(v => v.variantLetter === activeVariantLetter);

    // Add new step
    const handleAddStep = async () => {
        // First save current steps before adding new one
        if (hasUnsavedChanges && user) {
            try {
                await saveSequencesNow();
            } catch (error) {
                console.error('Error saving before adding step:', error);
            }
        }

        const nextStepNumber = steps.length > 0 ? Math.max(...steps.map(s => s.stepNumber)) + 1 : 1;

        const newStep: ExtendedStep = {
            stepNumber: nextStepNumber,
            waitDays: nextStepNumber === 1 ? 0 : 1, // Step 1 = 0 days, others = 1 day default
            waitHours: 0,
            waitMinutes: 0,
            delayUnit: 'days',
            variants: [{
                variantLetter: 'A',
                subject: '',
                body: ''
            }]
        };

        setSteps(prev => [...prev, newStep]);
        setActiveStepNumber(nextStepNumber);
        setActiveVariantLetter('A');
        setHasUnsavedChanges(true);
        triggerAutoSave();
    };

    // Add variant to step
    const handleAddVariant = (stepNumber: number) => {
        setSteps(prev => prev.map(step => {
            if (step.stepNumber === stepNumber) {
                const nextLetter = String.fromCharCode(65 + step.variants.length);
                const newVariant: StepVariant = {
                    variantLetter: nextLetter,
                    subject: '',
                    body: ''
                };
                setActiveVariantLetter(nextLetter);
                return {
                    ...step,
                    variants: [...step.variants, newVariant]
                };
            }
            return step;
        }));
        setHasUnsavedChanges(true);
        triggerAutoSave();
    };

    // Update variant content
    const handleUpdateVariant = (stepNumber: number, variantLetter: string, field: 'subject' | 'body', value: string) => {
        setHasUnsavedChanges(true);
        setSteps(prev => prev.map(step => {
            if (step.stepNumber === stepNumber) {
                return {
                    ...step,
                    variants: step.variants.map(v =>
                        v.variantLetter === variantLetter ? { ...v, [field]: value } : v
                    )
                };
            }
            return step;
        }));
        triggerAutoSave();
    };

    // Update step timing
    const handleUpdateStepTiming = (stepNumber: number, field: 'waitDays' | 'waitHours' | 'waitMinutes', value: number) => {
        setHasUnsavedChanges(true);
        setSteps(prev => prev.map(step =>
            step.stepNumber === stepNumber ? { ...step, [field]: Math.max(0, value) } : step
        ));
        triggerAutoSave();
    };

    // Remove step
    const handleRemoveStep = async (stepNumber: number) => {
        const stepToRemove = steps.find(s => s.stepNumber === stepNumber);

        // Optimistic update
        const newSteps = steps.filter(s => s.stepNumber !== stepNumber)
            .map((s, i) => ({ ...s, stepNumber: i + 1 })); // Reorder ? Or keep gaps?
        // If we reorder, we need to update ALL subsequent steps in DB.
        // For simplicity, let's just remove logic from UI and rely on refresh?
        // No, user expects immediate feedback.
        // Let's reorder in UI.

        setSteps(newSteps);

        if (newSteps.length === 0) {
            setActiveStepNumber(null);
            setActiveVariantLetter(null);
        } else if (activeStepNumber === stepNumber) {
            setActiveStepNumber(newSteps[0].stepNumber);
            setActiveVariantLetter(newSteps[0].variants[0]?.variantLetter || 'A');
        }

        // Api Call
        if (user) {
            try {
                await fetch(`/api/campaigns/${campaignId}/sequences?step=${stepNumber}`, {
                    method: 'DELETE',
                });
            } catch (e) {
                console.error("Failed to delete step", e);
            }
        }
    };

    // Remove variant
    const handleRemoveVariant = async (stepNumber: number, variantLetter: string) => {
        const step = steps.find(s => s.stepNumber === stepNumber);
        if (!step || step.variants.length <= 1) return; // Don't remove last variant

        const newVariants = step.variants.filter(v => v.variantLetter !== variantLetter);

        setSteps(steps.map(s => {
            if (s.stepNumber === stepNumber) {
                return { ...s, variants: newVariants };
            }
            return s;
        }));

        if (activeVariantLetter === variantLetter) {
            setActiveVariantLetter(newVariants[0].variantLetter);
        }

        // Api Call
        if (user) {
            try {
                await fetch(`/api/campaigns/${campaignId}/sequences?step=${stepNumber}&variant=${variantLetter}`, {
                    method: 'DELETE',
                });
            } catch (e) { console.error(e); }
        }
    };

    // Insert variable at cursor
    const insertVariable = (variableKey: string) => {
        if (!activeStep || !activeVariant || !editorRef.current) return;
        const variable = `{{${variableKey}}}`;
        const textarea = editorRef.current;
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const currentValue = activeVariant.body;
        const newValue = currentValue.substring(0, start) + variable + currentValue.substring(end);

        handleUpdateVariant(activeStep.stepNumber, activeVariant.variantLetter, 'body', newValue);
        setVariablesDropdownOpen(false);
        // Restore focus
        setTimeout(() => {
            textarea.focus();
            textarea.setSelectionRange(start + variable.length, start + variable.length);
        }, 0);
    };

    // Insert link
    const insertLink = () => {
        if (!activeStep || !activeVariant || !linkUrl) return;

        // Ensure URL has protocol
        let url = linkUrl.trim();
        if (!url.startsWith('http://') && !url.startsWith('https://')) {
            url = 'https://' + url;
        }

        // Use link text or default to "Click here"
        const displayText = linkText.trim() || 'Click here';

        // Generate proper HTML link with blue styling, opens in new tab
        const linkHtml = `<a href="${url}" target="_blank" rel="noopener noreferrer" style="color: #2563eb; text-decoration: underline;">${displayText}</a>`;

        const newValue = activeVariant.body + linkHtml;
        handleUpdateVariant(activeStep.stepNumber, activeVariant.variantLetter, 'body', newValue);
        setIsLinkModalOpen(false);
        setLinkUrl('');
        setLinkText('');
    };

    // Clean HTML
    const cleanHtml = () => {
        if (!activeStep || !activeVariant) return;
        const cleanedText = activeVariant.body.replace(/<[^>]*>/g, '');
        handleUpdateVariant(activeStep.stepNumber, activeVariant.variantLetter, 'body', cleanedText);
    };

    // Text formatting
    const applyFormatting = (tag: string) => {
        if (!activeStep || !activeVariant || !editorRef.current) return;
        const textarea = editorRef.current;
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const selectedText = activeVariant.body.substring(start, end);
        if (selectedText) {
            const formattedText = `<${tag}>${selectedText}</${tag}>`;
            const newValue = activeVariant.body.substring(0, start) + formattedText + activeVariant.body.substring(end);
            handleUpdateVariant(activeStep.stepNumber, activeVariant.variantLetter, 'body', newValue);
        }
    };

    // Toggle Email Account Assignment
    const handleAccountToggle = async (accountId: string, currentlySelected: boolean) => {
        if (!campaign || !user) return;

        // Calculate new list
        let newSelectedIds: string[];
        if (currentlySelected) {
            newSelectedIds = selectedEmailAccounts.filter(id => id !== accountId);
        } else {
            newSelectedIds = [...selectedEmailAccounts, accountId];
        }

        // Optimistic update
        setSelectedEmailAccounts(newSelectedIds);

        // Update test sender if needed
        if (currentlySelected && testEmailSender === accountId) {
            // If we removed the current test sender, pick another one or clear
            setTestEmailSender(newSelectedIds.length > 0 ? newSelectedIds[0] : '');
        } else if (!currentlySelected && !testEmailSender) {
            // If we added one and had none, set it
            setTestEmailSender(accountId);
        }

        try {
            // Send FULL list to backend to replace existing assignments
            const res = await loggedFetch(`/api/campaigns/${campaignId}/email-accounts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ emailAccountIds: newSelectedIds })
            });

            if (!res.success) {
                // loggedFetch throws on error if configured, but checking just in case
                toast.error('Failed to assign email account');
                // Revert
                setSelectedEmailAccounts(selectedEmailAccounts);
            }
        } catch (error) {
            console.error('Error toggling account:', error);
            toast.error('Failed to save email account selection');
            // Revert
            setSelectedEmailAccounts(selectedEmailAccounts);
        }
    };

    // Handle campaign status change
    // Handle campaign status change
    // Handle campaign status change
    const handleStatusChange = async (newStatus: 'active' | 'paused') => {
        if (!campaign || !user) return;
        setSaving(true);
        try {
            const res = await fetch(`/api/campaigns/${campaignId}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ status: newStatus }),
            });

            if (res.ok) {
                setCampaign({ ...campaign, status: newStatus });
                if (newStatus === 'active') {
                    toast.success('Campaign Launched', 'Your campaign is now active and will start sending emails according to schedule.');
                } else {
                    toast.success('Campaign Paused', 'Sending has been paused.');
                }
            } else {
                const data = await res.json();
                toast.error('Failed to update status', data.error || 'Please try again');
            }
        } catch (error) {
            console.error('Error updating status:', error);
            toast.error('Failed to update status', 'Network error or server unavailable');
        } finally {
            setSaving(false);
        }
    };

    const handleExport = async () => {
        if (!user || !campaignId) return;
        setIsExporting(true);
        try {
            const response = await fetch(`/api/campaigns/${campaignId}/export?search=${encodeURIComponent(searchQuery)}&status=${statusFilter.join(',')}`, {
            });

            if (response.ok) {
                const blob = await response.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `campaign-${campaignId}-contacts.csv`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.URL.revokeObjectURL(url);
                toast.success('Export downloaded');
            } else {
                toast.error('Failed to export contacts');
            }
        } catch (error) {
            console.error('Export error:', error);
            toast.error('Failed to export contacts');
        } finally {
            setIsExporting(false);
        }
    };

    // Save campaign (Auto-save handler)
    const handleSave = async () => {
        if (!campaign || !user) return;
        setSaving(true);
        try {

            // 1. Save Campaign Settings & Schedule
            const settingsPromise = fetch(`/api/campaigns/${campaignId}/settings`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    trackOpens: optionsRef.current.trackOpens,
                    trackClicks: optionsRef.current.trackClicks,
                    stopOnReply: optionsRef.current.stopOnReply,
                    autoPauseOnOoo: optionsRef.current.autoPauseOnOoo,
                    includeUnsubscribe: optionsRef.current.includeUnsubscribe,
                    useCustomDomain: optionsRef.current.useCustomDomain,
                    warmupMode: optionsRef.current.warmupEnabled,
                    scheduleTimezone: scheduleRef.current.timezone,
                    scheduleStart: scheduleRef.current.startTime,
                    scheduleEnd: scheduleRef.current.endTime,
                    // Convert day names to ISO day numbers (0=Sunday, 1=Monday, etc.)
                    scheduleDays: scheduleRef.current.sendDays.map(d => ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].indexOf(d)),
                    dailyLimit: scheduleRef.current.dailyLimit,
                    sendRate: scheduleRef.current.sendRate,
                    minInterval: scheduleRef.current.minInterval || 60,
                    optimizeDelivery: optionsRef.current.optimizeDelivery,
                    naturalTiming: optionsRef.current.naturalTiming,
                    evergreen: optionsRef.current.evergreen,
                    ccEmail: optionsRef.current.ccEmail,
                    bccEmail: optionsRef.current.bccEmail,
                    oneTimeUnsubscribe: optionsRef.current.oneTimeUnsubscribe,
                    oneTimeUnsubscribeText: optionsRef.current.unsubscribeOffer,
                    oneTimeUnsubscribeTitle: optionsRef.current.oneTimeUnsubscribeTitle,
                    oneTimeUnsubscribeSubtitle: optionsRef.current.oneTimeUnsubscribeSubtitle,
                    oneTimeUnsubscribeButtonText: optionsRef.current.oneTimeUnsubscribeButtonText,
                    oneTimeUnsubscribeButtonUrl: optionsRef.current.oneTimeUnsubscribeButtonUrl,
                    rotatingIps: optionsRef.current.rotatingIps,
                    optimizeDeliveryFirstOnly: optionsRef.current.optimizeDeliveryFirstOnly,
                    minTimeGap: optionsRef.current.minTimeGap || 0,
                    // New Fields
                    stopOnClick: optionsRef.current.stopOnClick,
                    stopOnUnsubscribe: optionsRef.current.stopOnUnsubscribe,
                    fromName: optionsRef.current.fromName,
                    replyTo: optionsRef.current.replyTo
                })
            });

            // 2. Save Active Step (if any) or All Sequences?
            // Since this is debounced auto-save, we can try to save all dirty steps, or just all steps.
            // For now, let's just loop and save all steps to be safe.
            const sequencePromises = steps.map(step =>
                step.variants.map(variant =>
                    fetch(`/api/campaigns/${campaignId}/sequences`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            stepNumber: step.stepNumber,
                            variantLetter: variant.variantLetter,
                            subject: variant.subject,
                            body: variant.body,
                            waitDays: step.waitDays,
                            waitHours: step.waitHours,
                            waitMinutes: step.waitMinutes
                        })
                    })
                )
            ).flat();

            await Promise.all([settingsPromise, ...sequencePromises]);

            setHasUnsavedChanges(false);
            setAutoSaveStatus('saved');
            setTimeout(() => setAutoSaveStatus('idle'), 3000);

        } catch (error) {
            console.error('Error saving campaign:', error);
            setAutoSaveStatus('error');
        } finally {
            setSaving(false);
        }
    };

    // Helper for safe fetching with logging
    const loggedFetch = async (url: string, options: RequestInit) => {
        try {
            console.log('[AutoSave] Sending request to:', url);
            // safe log body
            if (options.body) {
                try {
                    console.log('[AutoSave] Payload:', JSON.parse(options.body as string));
                } catch (e) { /* ignore */ }
            }

            const response = await fetch(url, options);

            if (!response.ok) {
                const errorText = await response.text();
                console.error(`[AutoSave] API Error (${response.status}):`, errorText);
                throw new Error(`API Error: ${response.status} ${errorText}`);
            }

            const data = await response.json();
            console.log('[AutoSave] Success:', url, data);
            return data;
        } catch (error) {
            console.error('[AutoSave] Network/Logic Error:', error);
            throw error;
        }
    };

    // Trigger auto-save with debounce
    const triggerAutoSave = useCallback(() => {
        if (autoSaveTimerRef.current) {
            clearTimeout(autoSaveTimerRef.current);
        }
        setAutoSaveStatus('saving');
        autoSaveTimerRef.current = setTimeout(async () => {
            // Inline save logic to avoid hoisting issues
            if (!campaign || !user) return;
            setSaving(true);
            try {

                const settingsPromise = loggedFetch(`/api/campaigns/${campaignId}/settings`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        // Use optionsRef.current to get latest options state (avoids stale closure)
                        trackOpens: optionsRef.current.trackOpens,
                        trackClicks: optionsRef.current.trackClicks,
                        stopOnReply: optionsRef.current.stopOnReply,
                        evergreen: optionsRef.current.evergreen,
                        autoPauseOnOoo: true,
                        includeUnsubscribe: true,
                        useCustomDomain: false,
                        warmupMode: false,
                        // Use scheduleRef.current to get latest schedule state (avoids stale closure)
                        scheduleTimezone: scheduleRef.current.timezone,
                        scheduleStart: scheduleRef.current.startTime,
                        scheduleEnd: scheduleRef.current.endTime,
                        // Convert day names to ISO day numbers (0=Sunday, 1=Monday, etc.)
                        scheduleDays: scheduleRef.current.sendDays.map(d => ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].indexOf(d)),
                        dailyLimit: scheduleRef.current.dailyLimit,
                        sendRate: scheduleRef.current.sendRate,
                        minInterval: scheduleRef.current.minInterval || 60,
                        optimizeDelivery: optionsRef.current.optimizeDelivery,
                        naturalTiming: optionsRef.current.naturalTiming,
                        ccEmail: optionsRef.current.ccEmail || optionsRef.current.ccRecipients,
                        bccEmail: optionsRef.current.bccEmail || optionsRef.current.bccRecipients,
                        oneTimeUnsubscribe: optionsRef.current.oneTimeUnsubscribe,
                        oneTimeUnsubscribeText: optionsRef.current.unsubscribeOffer,
                        oneTimeUnsubscribeTitle: optionsRef.current.oneTimeUnsubscribeTitle,
                        oneTimeUnsubscribeSubtitle: optionsRef.current.oneTimeUnsubscribeSubtitle,
                        oneTimeUnsubscribeButtonText: optionsRef.current.oneTimeUnsubscribeButtonText,
                        oneTimeUnsubscribeButtonUrl: optionsRef.current.oneTimeUnsubscribeButtonUrl,
                        rotatingIps: optionsRef.current.rotatingIps,
                        optimizeDeliveryFirstOnly: optionsRef.current.optimizeDeliveryFirstOnly,
                        minTimeGap: optionsRef.current.minTimeGap || 0,
                        skipHolidays: scheduleRef.current.skipHolidays,
                        holidayRegion: scheduleRef.current.holidayRegion,
                        customHolidays: scheduleRef.current.customHolidays,
                        rampUpEnabled: scheduleRef.current.rampUpEnabled,
                        rampUpStart: scheduleRef.current.rampUpStart,
                        rampUpIncrement: scheduleRef.current.rampUpIncrement,
                        rampUpMax: scheduleRef.current.rampUpMax
                    })
                });

                // Use stepsRef.current to get latest state (avoids stale closure)
                const currentSteps = stepsRef.current;
                console.log('[AutoSave] Saving', currentSteps.length, 'steps');

                const sequencePromises = currentSteps.map(step =>
                    step.variants.map(variant =>
                        loggedFetch(`/api/campaigns/${campaignId}/sequences`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                stepNumber: step.stepNumber,
                                variantLetter: variant.variantLetter,
                                subject: variant.subject,
                                body: variant.body,
                                waitDays: step.waitDays,
                                waitHours: step.waitHours,
                                waitMinutes: step.waitMinutes,
                                delayUnit: step.delayUnit || 'days'
                            })
                        })
                    )
                ).flat();

                await Promise.all([settingsPromise, ...sequencePromises]);

                setHasUnsavedChanges(false);
                setAutoSaveStatus('saved');
                setTimeout(() => setAutoSaveStatus('idle'), 3000);

            } catch (error) {
                console.error('Error saving campaign:', error);
                setAutoSaveStatus('error');
            } finally {
                setSaving(false);
            }
        }, 1000);
    }, [campaign, user, campaignId, options, schedule, steps]);

    // Immediate save function (no debounce) - used before launching campaign
    const saveSequencesNow = useCallback(async () => {
        // Use stepsRef.current to get latest state
        const currentSteps = stepsRef.current;
        if (!campaign || !user || currentSteps.length === 0) return;

        try {
            console.log('[SaveNow] Saving', currentSteps.length, 'steps');

            const sequencePromises = currentSteps.map(step =>
                step.variants.map(variant =>
                    loggedFetch(`/api/campaigns/${campaignId}/sequences`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            stepNumber: step.stepNumber,
                            variantLetter: variant.variantLetter,
                            subject: variant.subject,
                            body: variant.body,
                            waitDays: step.waitDays,
                            waitHours: step.waitHours,
                            waitMinutes: step.waitMinutes,
                            delayUnit: step.delayUnit || 'days'
                        })
                    })
                )
            ).flat();

            await Promise.all(sequencePromises);
            console.log('[SaveNow] All sequences saved successfully');
            setHasUnsavedChanges(false);
        } catch (error) {
            console.error('[SaveNow] Error saving sequences:', error);
            throw error;
        }
    }, [campaign, user, campaignId, steps]);

    // Handle Resume Contact
    const handleResumeContact = async (contactId: string) => {
        try {
            const response = await fetch(`/api/campaigns/${campaignId}/contacts/resume`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ contactIds: [contactId] })
            });

            if (response.ok) {
                toast.success('Contact resumed', 'The contact has been set to pending.');
                // Optimistically update UI or refresh
                setCampaignContacts(prev => prev.map(c =>
                    c.id === contactId ? { ...c, campaignStatus: 'pending' } : c
                ));
            } else {
                toast.error('Failed to resume contact');
            }
        } catch (error) {
            console.error('Error resuming contact:', error);
            toast.error('Error resuming contact');
        }
    };


    // Send test email
    const handleSendTestEmail = async () => {
        if (!previewEmail || !testEmailSender) {
            toast.warning('Missing information', 'Please select an email account and enter a recipient email');
            return;
        }
        if (!activeVariant) {
            toast.warning('No email content', 'Please create an email sequence first');
            return;
        }
        setSendingTest(true);
        try {
            // Token check removed

            // Get the rendered preview with variables replaced
            const { subject, body } = getRenderedPreview();

            const response = await fetch('/api/email-accounts/test', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    accountId: testEmailSender,
                    sendTestEmail: true,
                    testEmailTo: previewEmail,
                    subject: subject || 'Test Email',
                    body: body || 'This is a test email.',
                }),
            });
            const data = await response.json();
            if (data.success) {
                toast.success('Test email sent!', `Preview email successfully sent to ${previewEmail}`);
            } else {
                toast.error('Failed to send test email', data.error || 'Unknown error');
            }
        } catch (error) {
            console.error('Error sending test email:', error);
            toast.error('Failed to send test email', 'Please check your email account configuration');
        } finally {
            setSendingTest(false);
        }
    };

    // Check deliverability
    const handleCheckDeliverability = async () => {
        if (!activeVariant) {
            toast.warning('No email sequence', 'Please create an email sequence first');
            return;
        }
        setCheckingDeliverability(true);
        try {
            const response = await fetch('/api/campaigns/deliverability', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    subject: activeVariant.subject,
                    body: activeVariant.body,
                }),
            });
            const data = await response.json();
            if (data.success) {
                const issuesList = data.issues.length > 0
                    ? `\n\nIssues Found:\n${data.issues.map((issue: string, i: number) => `${i + 1}. ${issue}`).join('\n')}`
                    : '';
                const recommendationsList = data.recommendations.length > 0
                    ? `\n\nRecommendations:\n${data.recommendations.map((rec: string, i: number) => `${i + 1}. ${rec}`).join('\n')}`
                    : '';
                const message = `Score: ${data.score}/100 (${data.rating})`;
                const description = data.issues.length > 0
                    ? `${data.issues.length} issue${data.issues.length > 1 ? 's' : ''} found. Check console for details.`
                    : 'Looks great!';
                toast.success(message, description);
                if (data.issues.length > 0 || data.recommendations.length > 0) {
                    console.log('📊 Deliverability Report:', { issues: data.issues, recommendations: data.recommendations });
                }
            } else {
                toast.error('Failed to check deliverability', data.error);
            }
        } catch (error) {
            console.error('Error checking deliverability:', error);
            toast.error('Failed to check deliverability', 'Please try again');
        } finally {
            setCheckingDeliverability(false);
        }
    };

    // Get rendered preview with variables replaced
    const getRenderedPreview = () => {
        if (!activeVariant) return { subject: '', body: '' };
        let subject = activeVariant.subject;
        let body = activeVariant.body;

        // If a lead is selected, use their actual data
        const selectedLeadData = leads.find(l => l.id === selectedLead);

        // Always get the sender name from currently selected email account
        const selectedAccount = emailAccounts.find(a => a.id === testEmailSender);
        const senderDisplayName = selectedAccount?.displayName || selectedAccount?.name || selectedAccount?.email?.split('@')[0] || '';

        if (selectedLeadData) {
            // Replace with actual lead data - hide variable if no value
            const leadVariables: Record<string, string> = {
                firstName: selectedLeadData.firstName || '',
                lastName: selectedLeadData.lastName || '',
                email: selectedLeadData.email || '',
                company: selectedLeadData.company || '',
                position: selectedLeadData.position || '',
                phone: selectedLeadData.phone || '',
                website: selectedLeadData.website || '',
                yourEmailName: senderDisplayName,
            };

            Object.entries(leadVariables).forEach(([key, value]) => {
                const regex = new RegExp(`{{${key}}}`, 'gi');
                // If value exists, show it; otherwise show nothing (not the variable)
                subject = subject.replace(regex, value || '');
                body = body.replace(regex, value || '');
            });
        } else {
            // Replace variables with example values when no lead selected
            // But still use real sender name for yourEmailName
            allVariables.forEach(field => {
                const regex = new RegExp(`{{${field.key}}}`, 'gi');
                if (field.key === 'yourEmailName') {
                    // Use actual sender name instead of example
                    subject = subject.replace(regex, senderDisplayName);
                    body = body.replace(regex, senderDisplayName);
                } else {
                    subject = subject.replace(regex, field.example);
                    body = body.replace(regex, field.example);
                }
            });
        }

        return { subject, body };
    };

    // Manual Trigger Dialog State
    const [manualTriggerOpen, setManualTriggerOpen] = useState(false);

    const [pendingTrigger, setPendingTrigger] = useState<{ stepNumber: number, variantLetter: string } | null>(null);
    const [dontAskAgain, setDontAskAgain] = useState(false);

    // Mark as Won State
    const [isMarkWonOpen, setIsMarkWonOpen] = useState(false);
    const [markWonContactId, setMarkWonContactId] = useState<string | null>(null);
    const [markWonAmount, setMarkWonAmount] = useState('');

    const handleMarkWonClick = (id: string) => {
        setMarkWonContactId(id);
        setMarkWonAmount('');
        setIsMarkWonOpen(true);
    };

    const submitMarkWon = async () => {
        if (!markWonContactId || !user || !campaignId) return;
        try {
            const res = await fetch(`/api/campaigns/${campaignId}/revenue`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ contactId: markWonContactId, amount: parseFloat(markWonAmount) || 0 })
            });
            if (res.ok) {
                toast.success('Deal recorded!', 'Revenue updated and contact marks as won.');
                fetchAnalytics();
                fetchCampaignContacts();
                setIsMarkWonOpen(false);
            } else {
                toast.error('Failed to record deal');
            }
        } catch (e) {
            console.error(e);
            toast.error('Error recording deal');
        }
    };


    // Manual Trigger Click Handler
    const handleManualTriggerClick = (stepNumber: number, variantLetter: string) => {
        // Check local storage preference
        const skipConfirm = localStorage.getItem('skip_manual_trigger_confirm') === 'true';

        if (skipConfirm) {
            executeManualTrigger(stepNumber, variantLetter);
        } else {
            setPendingTrigger({ stepNumber, variantLetter });
            setManualTriggerOpen(true);
            setDontAskAgain(false); // Reset checkbox
        }
    };

    // Execute the actual API call
    const executeManualTrigger = async (stepNumber: number, variantLetter: string) => {
        if (!campaign || !user) return;

        try {
            toast.info('Sending test email...', 'Check "Sent" folder for results shortly');
            const response = await fetch(`/api/campaigns/${campaignId}/test-send`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ stepNumber, variantLetter })
            });

            const data = await response.json();

            if (data.success) {
                toast.success('Test Email Sent', `Sent to ${data.contactEmail}`);
                fetchCampaign(); // Refresh stats/logs
                fetchCampaignContacts(); // Refresh lead status
            } else {
                toast.error('Failed to send', data.error);
            }
        } catch (error) {
            console.error('Manual trigger error:', error);
            toast.error('Error', 'Failed to trigger test email');
        }
    };

    // Confirm Action from Dialog
    const confirmManualTrigger = () => {
        if (pendingTrigger) {
            if (dontAskAgain) {
                localStorage.setItem('skip_manual_trigger_confirm', 'true');
            }
            executeManualTrigger(pendingTrigger.stepNumber, pendingTrigger.variantLetter);
            setManualTriggerOpen(false);
            setPendingTrigger(null);
        }
    };

    // Status badge
    const getStatusBadge = () => {
        const status = campaign?.status || 'draft';
        switch (status) {
            case 'active':
                return <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 text-xs rounded font-medium">Active</span>;
            case 'paused':
                return <span className="px-2 py-0.5 bg-amber-100 text-amber-700 text-xs rounded font-medium">Paused</span>;
            default:
                return <span className="px-2 py-0.5 bg-gray-200 text-gray-700 text-xs rounded font-medium">Draft</span>;
        }
    };

    const progress = campaign?.totalContacts
        ? Math.round(((campaign.sentCount || 0) / campaign.totalContacts) * 100)
        : 0;

    if (loading) {
        return (
            <div className="space-y-6">
                {/* Header Skeleton */}
                <div className="flex items-center justify-between">
                    <div className="space-y-2">
                        <Skeleton className="h-8 w-64" />
                        <Skeleton className="h-4 w-32" />
                    </div>
                    <div className="flex gap-2">
                        <Skeleton className="h-10 w-24" />
                        <Skeleton className="h-10 w-32" />
                    </div>
                </div>

                {/* Tabs Skeleton */}
                <div className="border-b border-gray-200">
                    <div className="flex gap-6 pb-2">
                        {[1, 2, 3, 4, 5].map((i) => (
                            <Skeleton key={i} className="h-6 w-24" />
                        ))}
                    </div>
                </div>

                {/* Content Skeleton - mimics Metric Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                    {[1, 2, 3, 4, 5].map((i) => (
                        <Skeleton key={i} className="h-24 rounded-lg" />
                    ))}
                </div>

                {/* Main Content Skeleton */}
                <Skeleton className="h-96 w-full rounded-lg" />
            </div>
        );
    }

    if (!campaign) {
        return (
            <div className="flex flex-col items-center justify-center h-64">
                <AlertCircle className="h-12 w-12 text-red-500 mb-4" />
                <h3 className="text-lg font-medium text-gray-900">Unable to load campaign</h3>
                <p className="text-gray-500 mt-1 mb-4">{error || 'Campaign not found'}</p>
                <div className="flex gap-4">
                    <Button variant="outline" onClick={() => router.push('/dashboard/campaigns')}>
                        <ArrowLeft className="h-4 w-4 mr-2" />
                        Back to Campaigns
                    </Button>
                    <Button onClick={() => window.location.reload()}>
                        <RefreshCw className="h-4 w-4 mr-2" />
                        Retry
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* Tab Navigation - Enhanced */}
            <div className="welcome-banner rounded-2xl p-4 sm:p-6 stagger-animate stagger-animate-1">
                <div className="flex flex-col gap-4">
                    {/* Campaign Name & Status */}
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <button
                                onClick={() => router.push('/dashboard/campaigns')}
                                className="p-2 hover:bg-white/50 rounded-lg transition-colors"
                            >
                                <ArrowLeft className="h-5 w-5 text-gray-600" />
                            </button>
                            <div>
                                <h1 className="text-xl sm:text-2xl font-bold text-gray-900">{campaign.name}</h1>
                                <div className="flex items-center gap-2 mt-1">
                                    {getStatusBadge()}
                                    {campaign.totalContacts && (
                                        <span className="text-sm text-gray-500">
                                            {campaign.totalContacts} contacts
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            {autoSaveStatus === 'saving' && (
                                <span className="text-xs text-gray-400 flex items-center gap-1">
                                    <RefreshCw className="h-3 w-3 animate-spin" />
                                    Saving...
                                </span>
                            )}
                            {autoSaveStatus === 'saved' && (
                                <span className="text-xs text-emerald-500 flex items-center gap-1">
                                    <CheckCircle className="h-3 w-3" />
                                    Saved
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Tabs Row */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-2 border-t border-gray-100/50">
                        <div className="flex items-center gap-1 sm:gap-2 bg-white/50 backdrop-blur-sm rounded-xl p-1">
                            {(['analytics', 'leads', 'sequences', 'schedule', 'options', 'ab-tests'] as Tab[]).map((tab) => (
                                <button
                                    key={tab}
                                    onClick={() => {
                                        setActiveTab(tab);
                                        router.replace(`/dashboard/campaigns/${campaignId}?tab=${tab}`, { scroll: false });
                                    }}
                                    className={`px-3 sm:px-4 py-2 text-sm font-medium capitalize rounded-lg transition-all duration-200 ${activeTab === tab
                                        ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-md shadow-orange-500/25'
                                        : 'text-gray-600 hover:bg-white hover:text-gray-900'
                                        }`}
                                >
                                    {tab}
                                </button>
                            ))}
                        </div>

                        {/* Actions Group (Right Side) */}
                        <div className="flex items-center gap-2">
                            {/* Pause button shows on all tabs when campaign is active */}
                            {campaign.status === 'active' && (
                                <Button
                                    variant="outline"
                                    onClick={() => handleStatusChange('paused')}
                                    disabled={saving}
                                    className="border-amber-300 text-amber-600 hover:bg-amber-50"
                                >
                                    <Pause className="h-4 w-4" />
                                    Pause campaign
                                </Button>
                            )}
                            {/* Start/Resume button only shows on Options tab */}
                            {activeTab === 'options' && campaign.status !== 'active' && (
                                <Button
                                    onClick={async () => {
                                        // Validate required steps before starting
                                        const missingSteps = [];
                                        if (totalCampaignContacts === 0) {
                                            missingSteps.push('• Add contacts from the Contacts page');
                                        }
                                        if (!steps[0]?.variants[0]?.subject || !steps[0]?.variants[0]?.body) {
                                            missingSteps.push('• Add email subject and body in Sequences tab');
                                        }
                                        if (selectedEmailAccounts.length === 0) {
                                            missingSteps.push('• Select at least one email account in Schedule tab');
                                        }

                                        if (missingSteps.length > 0) {
                                            toast.error('Campaign incomplete', `Please complete: ${missingSteps.join(', ')}`);
                                            return;
                                        }

                                        // Save all sequences before launching
                                        toast.info('Saving sequences...', 'Preparing campaign for launch');
                                        try {
                                            await saveSequencesNow();
                                            handleStatusChange('active');
                                        } catch (error) {
                                            toast.error('Save failed', 'Could not save sequences. Please try again.');
                                        }
                                    }}
                                    disabled={saving}
                                    className="bg-emerald-600 hover:bg-emerald-700"
                                >
                                    <Play className="h-4 w-4" />
                                    {campaign.status === 'paused' ? 'Resume campaign' : 'Start campaign'}
                                </Button>
                            )}
                            {/* 3 Dots Menu - Manual Triggers & Options */}
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" size="icon">
                                        <MoreHorizontal className="h-5 w-5 text-gray-400" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-56">
                                    <DropdownMenuItem onClick={() => router.push(`/dashboard/campaigns/${campaignId}/edit`)}>
                                        <Settings className="mr-2 h-4 w-4" />
                                        <span>Settings</span>
                                    </DropdownMenuItem>

                                    {/* Manual Trigger Section */}
                                    {steps.length > 0 && (
                                        <>
                                            <div className="px-2 py-1.5 text-xs font-semibold text-gray-400 border-t border-gray-100 mt-1 pt-2">
                                                Test & Debug (Send to First Contact)
                                            </div>
                                            {steps.map((step) => {
                                                // If single variant, show one item
                                                if (step.variants.length <= 1) {
                                                    return (
                                                        <DropdownMenuItem
                                                            key={step.stepNumber}
                                                            onClick={() => handleManualTriggerClick(step.stepNumber, 'A')}
                                                        >
                                                            <Mail className="mr-2 h-4 w-4 text-gray-500" />
                                                            <span>{step.stepNumber === 1 ? 'Send Initial Email' : `Send Follow-up ${step.stepNumber - 1}`}</span>
                                                        </DropdownMenuItem>
                                                    );
                                                }
                                                // If multiple variants, show submenu-like items (simplified as flat list for now or could use SubMenu if supported by UI component)
                                                // Since shadcn dropdown supports submenus, let's try to keep it simple first:
                                                return step.variants.map(variant => (
                                                    <DropdownMenuItem
                                                        key={`${step.stepNumber}-${variant.variantLetter}`}
                                                        onClick={() => handleManualTriggerClick(step.stepNumber, variant.variantLetter)}
                                                    >
                                                        <Variable className="mr-2 h-4 w-4 text-gray-500" />
                                                        <span>
                                                            {step.stepNumber === 1 ? 'Initial' : `Follow-up ${step.stepNumber - 1}`} (Var {variant.variantLetter})
                                                        </span>
                                                    </DropdownMenuItem>
                                                ));
                                            })}
                                        </>
                                    )}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>
                </div>
            </div>

            {/* Sequences Tab */}
            {activeTab === 'sequences' && (
                <div className="flex flex-col">
                    {/* Main content row */}
                    <div className="flex gap-4 min-h-[600px]">
                        {/* Left Sidebar - Steps & Variants */}
                        <div className="w-56 flex-shrink-0 space-y-3">
                            {steps.map((step, stepIndex) => (
                                <div key={step.stepNumber}>
                                    {/* Delay indicator between steps */}
                                    {stepIndex > 0 && (
                                        <div className="flex flex-col items-start gap-1 px-2 py-2 text-sm text-gray-500 bg-gray-50 rounded-md border border-gray-100 mx-1">
                                            <div className="flex items-center gap-2">
                                                <Clock className="h-3 w-3" />
                                                <span className="text-xs font-medium">Wait for:</span>
                                            </div>
                                            <div className="flex items-center gap-1 bg-white border border-gray-200 rounded-md p-1 shadow-sm">
                                                <div className="flex items-center gap-1">
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        value={step.waitDays}
                                                        onChange={(e) => handleUpdateStepTiming(step.stepNumber, 'waitDays', parseInt(e.target.value) || 0)}
                                                        className="w-10 h-6 px-1 text-center border-none bg-transparent text-sm focus:ring-0"
                                                        placeholder="0"
                                                    />
                                                    <span className="text-xs text-gray-500 mr-1">d</span>
                                                </div>
                                                <div className="w-px h-4 bg-gray-200"></div>
                                                <div className="flex items-center gap-1">
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        max={23}
                                                        value={step.waitHours}
                                                        onChange={(e) => handleUpdateStepTiming(step.stepNumber, 'waitHours', parseInt(e.target.value) || 0)}
                                                        className="w-10 h-6 px-1 text-center border-none bg-transparent text-sm focus:ring-0"
                                                        placeholder="0"
                                                    />
                                                    <span className="text-xs text-gray-500 mr-1">h</span>
                                                </div>
                                                <div className="w-px h-4 bg-gray-200"></div>
                                                <div className="flex items-center gap-1">
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        max={59}
                                                        value={step.waitMinutes}
                                                        onChange={(e) => handleUpdateStepTiming(step.stepNumber, 'waitMinutes', parseInt(e.target.value) || 0)}
                                                        className="w-10 h-6 px-1 text-center border-none bg-transparent text-sm focus:ring-0"
                                                        placeholder="0"
                                                    />
                                                    <span className="text-xs text-gray-500 mr-1">m</span>
                                                </div>
                                            </div>
                                        </div>
                                    )}



                                    {/* Minimum Interval */}
                                    <div>
                                        {/* Step Header */}
                                        <div
                                            className={`px-4 py-3 border-b border-gray-100 cursor-pointer flex items-center justify-between ${activeStepNumber === step.stepNumber ? 'bg-indigo-50' : ''}`}
                                            onClick={() => {
                                                setActiveStepNumber(step.stepNumber);
                                                setActiveVariantLetter(step.variants[0]?.variantLetter || 'A');
                                            }}
                                        >
                                            <span className="font-medium text-gray-900">Step {step.stepNumber}</span>
                                            <button
                                                onClick={(e) => { e.stopPropagation(); handleRemoveStep(step.stepNumber); }}
                                                className="text-gray-400 hover:text-red-500 p-1"
                                                title="Delete step"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </div>

                                        {/* Modals */}
                                        <ActivityHistoryModal
                                            open={isActivityModalOpen}
                                            onOpenChange={setIsActivityModalOpen}
                                            campaignId={campaignId}
                                            filterType={activityFilter}
                                        />
                                        {/* ... other modals ... */}
                                        {/* Variants */}
                                        <div className="p-2 space-y-1">
                                            {step.variants.map((variant) => (
                                                <div
                                                    key={variant.variantLetter}
                                                    className={`group flex items-center justify-between px-3 py-2 rounded text-sm transition-colors cursor-pointer ${activeVariantLetter === variant.variantLetter && activeStepNumber === step.stepNumber
                                                        ? 'bg-indigo-100 text-indigo-700'
                                                        : 'text-gray-600 hover:bg-gray-50'
                                                        }`}
                                                    onClick={() => {
                                                        setActiveStepNumber(step.stepNumber);
                                                        setActiveVariantLetter(variant.variantLetter);
                                                    }}
                                                >
                                                    <span className="truncate flex-1">
                                                        <span className="font-bold mr-2">{variant.variantLetter}</span>
                                                        {variant.subject || '<Empty subject>'}
                                                    </span>
                                                    {step.variants.length > 1 && (
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleRemoveVariant(step.stepNumber, variant.variantLetter);
                                                            }}
                                                            className="text-gray-400 hover:text-red-500 opacity-0 group-hover:opacity-100 ml-2"
                                                            title="Delete variant"
                                                        >
                                                            <X className="h-3 w-3" />
                                                        </button>
                                                    )}
                                                </div>
                                            ))}
                                        </div>

                                        {/* Add Variant */}
                                        <button
                                            onClick={() => handleAddVariant(step.stepNumber)}
                                            className="flex items-center gap-2 w-full px-4 py-2 text-sm text-indigo-600 hover:bg-indigo-50 border-t border-gray-100"
                                        >
                                            <Plus className="h-4 w-4" />
                                            Add variant
                                        </button>
                                    </div>
                                </div>
                            ))}

                            {/* Add Step */}
                            <button
                                onClick={handleAddStep}
                                className="flex items-center justify-center gap-2 w-full px-4 py-3 text-sm text-indigo-600 bg-white border-2 border-dashed border-indigo-300 rounded-lg hover:bg-indigo-50 hover:border-indigo-400"
                            >
                                <Plus className="h-4 w-4" />
                                Add step
                            </button>
                        </div>

                        {/* Right Content - Email Editor */}
                        < div className="flex-1 bg-white border border-gray-200 rounded-lg shadow-sm flex flex-col" >
                            {activeStep && activeVariant ? (
                                <>
                                    {/* Editor Header */}
                                    <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
                                        <div className="flex items-center gap-2 flex-1">
                                            <span className="text-sm text-gray-500">Subject</span>
                                            <Input
                                                value={activeVariant.subject}
                                                onChange={(e) => handleUpdateVariant(activeStep.stepNumber, activeVariant.variantLetter, 'subject', e.target.value)}
                                                placeholder="{{firstName}} - quick question"
                                                className="flex-1 border-none shadow-none focus-visible:ring-0 text-gray-900"
                                            />
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => setIsPreviewOpen(true)}
                                            >
                                                <Eye className="h-4 w-4" />
                                                Preview
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => setShowCodeView(!showCodeView)}
                                                className={showCodeView ? 'bg-gray-100' : ''}
                                                title="Toggle code view"
                                            >
                                                <Code className="h-4 w-4 text-gray-400" />
                                            </Button>
                                        </div>
                                    </div>

                                    {/* Editor Body */}
                                    <div className="flex-1 p-4">
                                        {showCodeView ? (
                                            <pre className="w-full h-full min-h-[400px] p-4 bg-gray-900 text-green-400 rounded-lg overflow-auto text-sm font-mono">
                                                {activeVariant.body || '// Email content will appear here as HTML/Text'}
                                            </pre>
                                        ) : (
                                            <textarea
                                                ref={editorRef}
                                                value={activeVariant.body}
                                                onChange={(e) => handleUpdateVariant(activeStep.stepNumber, activeVariant.variantLetter, 'body', e.target.value)}
                                                placeholder={`Hi {{firstName}},

I came across your profile and was impressed by your work at {{company}}.

We help companies like yours scale their outreach and book more meetings.

Are you free for a quick chat next Tuesday?

Best,
{{yourName}}` }
                                                className="w-full h-full min-h-[400px] border-none outline-none resize-none text-gray-700"
                                            />
                                        )}
                                    </div>

                                    {/* Editor Toolbar */}
                                    <div className="border-t border-gray-200 bg-gray-50">
                                        {/* Formatting Row */}
                                        <div className="flex items-center gap-1 px-4 py-2 border-b border-gray-200">
                                            <button onClick={() => applyFormatting('b')} className="p-2 hover:bg-gray-200 rounded" title="Bold">
                                                <Bold className="h-4 w-4 text-gray-600" />
                                            </button>
                                            <button onClick={() => applyFormatting('i')} className="p-2 hover:bg-gray-200 rounded" title="Italic">
                                                <Italic className="h-4 w-4 text-gray-600" />
                                            </button>
                                            <button onClick={() => applyFormatting('u')} className="p-2 hover:bg-gray-200 rounded" title="Underline">
                                                <Underline className="h-4 w-4 text-gray-600" />
                                            </button>
                                            <button onClick={() => applyFormatting('s')} className="p-2 hover:bg-gray-200 rounded" title="Strikethrough">
                                                <Strikethrough className="h-4 w-4 text-gray-600" />
                                            </button>
                                            <div className="w-px h-5 bg-gray-300 mx-1" />
                                            <button className="p-2 hover:bg-gray-200 rounded flex items-center gap-1 text-sm text-gray-600">
                                                <Type className="h-4 w-4" />
                                                <span>16</span>
                                                <ChevronDown className="h-3 w-3" />
                                            </button>
                                            <button className="p-2 hover:bg-gray-200 rounded" title="Text color">
                                                <Highlighter className="h-4 w-4 text-amber-500" />
                                            </button>
                                            <div className="w-px h-5 bg-gray-300 mx-1" />
                                            <button onClick={() => setIsLinkModalOpen(true)} className="p-2 hover:bg-gray-200 rounded" title="Insert Link">
                                                <Link2 className="h-4 w-4 text-gray-600" />
                                            </button>
                                            <button onClick={() => applyFormatting('ul')} className="p-2 hover:bg-gray-200 rounded" title="Bullet List">
                                                <List className="h-4 w-4 text-gray-600" />
                                            </button>
                                            <button onClick={() => applyFormatting('ol')} className="p-2 hover:bg-gray-200 rounded" title="Numbered List">
                                                <ListOrdered className="h-4 w-4 text-gray-600" />
                                            </button>
                                            <div className="w-px h-5 bg-gray-300 mx-1" />
                                            <span className="px-2 py-1 text-sm text-gray-500">More Text</span>
                                            <button onClick={() => applyFormatting('sub')} className="p-2 hover:bg-gray-200 rounded" title="Subscript">
                                                <Subscript className="h-4 w-4 text-gray-600" />
                                            </button>
                                            <button onClick={() => applyFormatting('sup')} className="p-2 hover:bg-gray-200 rounded" title="Superscript">
                                                <Superscript className="h-4 w-4 text-gray-600" />
                                            </button>
                                            <div className="w-px h-5 bg-gray-300 mx-1" />
                                            <button className="p-2 hover:bg-gray-200 rounded" title="Align Left">
                                                <AlignLeft className="h-4 w-4 text-gray-600" />
                                            </button>
                                            <button className="p-2 hover:bg-gray-200 rounded" title="Align Center">
                                                <AlignCenter className="h-4 w-4 text-gray-600" />
                                            </button>
                                            <button className="p-2 hover:bg-gray-200 rounded" title="Align Right">
                                                <AlignRight className="h-4 w-4 text-gray-600" />
                                            </button>
                                        </div>

                                        {/* Actions Row */}
                                        <div className="flex items-center gap-2 px-4 py-3">
                                            {/* Auto-save Status Indicator */}
                                            <div className="flex items-center gap-2 min-w-[120px]">
                                                {autoSaveStatus === 'saving' && (
                                                    <span className="flex items-center gap-1 text-sm text-blue-600">
                                                        <RefreshCw className="h-3 w-3 animate-spin" />
                                                        Saving...
                                                    </span>
                                                )}
                                                {autoSaveStatus === 'saved' && (
                                                    <span className="flex items-center gap-1 text-sm text-emerald-600">
                                                        <CheckCircle className="h-3 w-3" />
                                                        Auto-saved
                                                    </span>
                                                )}
                                                {autoSaveStatus === 'error' && (
                                                    <span className="flex items-center gap-1 text-sm text-red-600">
                                                        <AlertCircle className="h-3 w-3" />
                                                        Save failed
                                                    </span>
                                                )}
                                                {autoSaveStatus === 'idle' && hasUnsavedChanges && (
                                                    <span className="text-sm text-gray-400">
                                                        Unsaved changes
                                                    </span>
                                                )}
                                                {autoSaveStatus === 'idle' && !hasUnsavedChanges && steps[0]?.variants[0]?.subject && (
                                                    <span className="flex items-center gap-1 text-sm text-emerald-600">
                                                        <CheckCircle className="h-3 w-3" />
                                                        All changes saved
                                                    </span>
                                                )}
                                            </div>
                                            <div className="h-5 w-px bg-gray-300 mx-2" />

                                            {/* AI Tools Dropdown */}
                                            <div className="relative">
                                                <Button variant="ghost" size="sm" onClick={() => setAiToolsDropdownOpen(!aiToolsDropdownOpen)}>
                                                    <Sparkles className="h-4 w-4" />
                                                    AI Tools
                                                </Button>
                                                {aiToolsDropdownOpen && (
                                                    <div className="absolute bottom-full left-0 mb-1 w-48 bg-white border border-gray-200 rounded-lg shadow-xl z-20 py-1">
                                                        <button className="block w-full px-4 py-2 text-sm text-left text-gray-700 hover:bg-gray-50">
                                                            ✨ Improve writing
                                                        </button>
                                                        <button className="block w-full px-4 py-2 text-sm text-left text-gray-700 hover:bg-gray-50">
                                                            📧 Generate follow-up
                                                        </button>
                                                        <button className="block w-full px-4 py-2 text-sm text-left text-gray-700 hover:bg-gray-50">
                                                            🎯 Make it shorter
                                                        </button>
                                                        <button className="block w-full px-4 py-2 text-sm text-left text-gray-700 hover:bg-gray-50">
                                                            📝 Fix grammar
                                                        </button>
                                                    </div>
                                                )}
                                            </div>

                                            {/* Templates Dropdown */}
                                            <div className="relative">
                                                <Button variant="ghost" size="sm" onClick={() => setTemplatesDropdownOpen(!templatesDropdownOpen)}>
                                                    <LayoutTemplate className="h-4 w-4" />
                                                    Templates
                                                </Button>
                                                {templatesDropdownOpen && (
                                                    <div className="absolute bottom-full left-0 mb-1 w-56 bg-white border border-gray-200 rounded-lg shadow-xl z-20 py-1 max-h-80 overflow-y-auto">
                                                        <div className="px-3 py-2 text-xs text-gray-500 uppercase">Your Templates</div>
                                                        {templates.length > 0 ? (
                                                            templates.map((template) => (
                                                                <button
                                                                    key={template.id}
                                                                    onClick={() => {
                                                                        if (activeStep && activeVariant) {
                                                                            handleUpdateVariant(activeStep.stepNumber, activeVariant.variantLetter, 'subject', template.subject);
                                                                            handleUpdateVariant(activeStep.stepNumber, activeVariant.variantLetter, 'body', template.body);
                                                                            toast.success('Template applied', `Applied "${template.name}"`);
                                                                            setTemplatesDropdownOpen(false);
                                                                        } else {
                                                                            toast.error('No active email variant', 'Please select an email step first');
                                                                        }
                                                                    }}
                                                                    className="block w-full px-4 py-2 text-sm text-left text-gray-700 hover:bg-gray-50"
                                                                >
                                                                    {template.name}
                                                                </button>
                                                            ))
                                                        ) : (
                                                            <div className="px-4 py-2 text-sm text-gray-500">
                                                                No templates yet. Create one in the Templates section.
                                                            </div>
                                                        )}
                                                        <div className="border-t border-gray-100 mt-1 pt-1">
                                                            <button
                                                                onClick={() => {
                                                                    // Navigate to templates page
                                                                    router.push('/dashboard/templates');
                                                                }}
                                                                className="block w-full px-4 py-2 text-sm text-left text-[rgb(234,88,12)] hover:bg-gray-50"
                                                            >
                                                                + Create new template
                                                            </button>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>

                                            {/* Variables Dropdown */}
                                            <div className="relative" ref={variablesRef}>
                                                <Button variant="ghost" size="sm" onClick={() => setVariablesDropdownOpen(!variablesDropdownOpen)}>
                                                    <Variable className="h-4 w-4" />
                                                    Variables
                                                </Button>
                                                {variablesDropdownOpen && (
                                                    <div className="absolute bottom-full left-0 mb-1 w-64 bg-white border border-gray-200 rounded-lg shadow-xl z-20 py-1 max-h-80 overflow-y-auto">
                                                        <div className="px-3 py-2 text-xs text-gray-500 uppercase">Contact Fields</div>
                                                        {allVariables.map((field) => (
                                                            <button
                                                                key={field.key}
                                                                onClick={() => insertVariable(field.key)}
                                                                className="flex items-center justify-between w-full px-4 py-2 text-sm hover:bg-gray-50"
                                                            >
                                                                <span className="text-gray-700">{field.label}</span>
                                                                <code className="text-xs text-indigo-600 bg-indigo-50 px-1 rounded">
                                                                    {`{{${field.key}}}`}
                                                                </code>
                                                            </button>
                                                        ))}
                                                        <div className="px-4 py-2 mt-2 bg-indigo-50 border-t border-indigo-100 text-xs text-indigo-700">
                                                            <div className="font-semibold mb-1 flex items-center gap-1">
                                                                <Sparkles className="h-3 w-3" />
                                                                Spintax Supported
                                                            </div>
                                                            Use <code className="bg-white px-1 rounded border border-indigo-200">{"{{Hi|Hello}}"}</code> to randomly vary text. Helps avoid spam filters.
                                                        </div>
                                                    </div>
                                                )}
                                            </div>

                                            <div className="h-5 w-px bg-gray-300 mx-2" />

                                            <Button variant="ghost" size="icon" className="h-8 w-8" title="Attach file">
                                                <Paperclip className="h-4 w-4" />
                                            </Button>
                                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setIsLinkModalOpen(true)} title="Insert Link">
                                                <Link2 className="h-4 w-4" />
                                            </Button>
                                            <Button variant="ghost" size="icon" className="h-8 w-8" title="Insert image">
                                                <Image className="h-4 w-4" />
                                            </Button>
                                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={cleanHtml} title="Clean HTML">
                                                <Eraser className="h-4 w-4" />
                                            </Button>
                                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setShowCodeView(!showCodeView)} title="Code view">
                                                <Code className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </div>
                                </>
                            ) : (
                                <div className="flex-1 flex flex-col items-center justify-center text-gray-400">
                                    <Mail className="h-12 w-12 mb-4" />
                                    <p>No email steps yet. Add your first step to start the sequence.</p>
                                    <Button onClick={handleAddStep} className="mt-4">
                                        <Plus className="h-4 w-4" />
                                        Add First Step
                                    </Button>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Next button with validation - outside the flex row, at bottom of flex-col */}
                    <div className="flex justify-end pt-6 mt-4 border-t border-gray-200">
                        <Button
                            onClick={() => {
                                if (!steps[0]?.variants[0]?.subject || !steps[0]?.variants[0]?.body) {
                                    toast.warning('Incomplete sequence', 'Please fill in the subject and email body before continuing');
                                    return;
                                }
                                setActiveTab('schedule');
                                router.replace(`/dashboard/campaigns/${campaignId}?tab=schedule`, { scroll: false });
                            }}
                            disabled={!steps[0]?.variants[0]?.subject || !steps[0]?.variants[0]?.body}
                            className="bg-[rgb(234,88,12)] hover:bg-[rgb(214,68,0)] text-white shadow-lg shadow-orange-500/25 hover:shadow-orange-500/40 px-8 py-3 disabled:opacity-50"
                        >
                            Next
                            <ArrowRight className="h-4 w-4 ml-2" />
                        </Button>
                    </div>
                </div>
            )}

            {/* Leads Tab */}
            {activeTab === 'leads' && (
                <div className="space-y-6">
                    {/* Total contacts counter */}
                    <div className="bg-white border border-gray-200 rounded-lg p-4 flex items-center gap-3 shadow-sm">
                        <Users className="h-5 w-5 text-indigo-500" />
                        <span className="text-gray-700">
                            Total contacts in your campaign: <span className="font-semibold text-indigo-600">{totalCampaignContacts}</span>
                        </span>
                    </div>

                    {/* Choose a Contact List */}
                    <div className="bg-white border border-gray-200 rounded-lg p-6 shadow-sm space-y-4">
                        <h3 className="text-lg font-semibold text-gray-900">Choose a Contact List or Segment to Start</h3>

                        {/* List selection dropdown */}
                        <div className="relative">
                            <select
                                value={selectedListId}
                                onChange={(e) => setSelectedListId(e.target.value)}
                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-lg text-gray-700 appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                            >
                                <option value="">Select List</option>
                                {contactLists.map(list => {
                                    const isAdded = linkedLists.some(l => l.id === list.id);
                                    return (
                                        <option key={list.id} value={list.id} disabled={isAdded}>
                                            {list.name} ({list.contactCount} contacts) {isAdded ? '(Added)' : ''}
                                        </option>
                                    );
                                })}
                            </select>
                            <ChevronDown className="absolute right-3 top-1/2 transform -trangray-y-1/2 h-5 w-5 text-gray-400 pointer-events-none" />
                        </div>

                        <p className="text-sm text-gray-500">
                            Select a contact list from the dropdown to associate it with your campaign. If a list is already selected, click "Remove List from Campaign" to disassociate it. You can also create a new list or proceed without selecting a list to prepare your emails.
                        </p>


                        {/* Action buttons */}
                        <div className="flex items-center gap-3">
                            <Button
                                onClick={handleAddListToCampaign}
                                disabled={!selectedListId || addingList}
                                className="bg-[rgb(234,88,12)] hover:bg-[rgb(214,68,0)] text-white shadow-md shadow-orange-500/20 px-6 py-2"
                            >
                                {addingList ? (
                                    <><RefreshCw className="h-4 w-4 animate-spin mr-2" /> Adding List...</>
                                ) : (
                                    'Add List to Campaign'
                                )}
                            </Button>
                            <span className="text-gray-400">or</span>
                            <Button variant="outline" onClick={() => setIsCreateListModalOpen(true)}>
                                Create a new list
                            </Button>
                        </div>

                        {/* Linked lists */}
                        {linkedLists.length > 0 && (
                            <div className="pt-4 border-t border-gray-200">
                                <div className="flex items-center gap-2 mb-3">
                                    <h4 className="text-sm font-medium text-gray-700">Linked Lists:</h4>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={handleSyncContacts}
                                        disabled={syncingContacts}
                                        className="h-6 px-2 text-xs text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50"
                                        title="Sync new leads from linked lists"
                                    >
                                        <RefreshCw className={`h-3 w-3 mr-1 ${syncingContacts ? 'animate-spin' : ''}`} />
                                        {syncingContacts ? 'Syncing...' : 'Sync New Leads'}
                                    </Button>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {linkedLists.map(list => (
                                        <div key={list.id} className="flex items-center gap-2 bg-indigo-50 border border-indigo-100 px-3 py-2 rounded-lg text-sm text-indigo-900">
                                            <span className="font-medium">{list.name}</span>
                                            <span className="text-indigo-400 text-xs">({list.contactCount})</span>
                                            <div className="h-4 w-px bg-indigo-200 mx-1"></div>
                                            <button
                                                onClick={() => {
                                                    if (confirm(`Remove "${list.name}" from campaign?`)) {
                                                        handleRemoveListFromCampaign(list.id);
                                                    }
                                                }}
                                                disabled={removingList === list.id}
                                                className="text-indigo-400 hover:text-red-500 transition-colors p-1 rounded-full hover:bg-red-50"
                                                title="Remove List"
                                            >
                                                {removingList === list.id ? (
                                                    <RefreshCw className="h-3 w-3 animate-spin" />
                                                ) : (
                                                    <Trash2 className="h-4 w-4" />
                                                )}
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Contact preview table */}
                    {campaignContacts.length > 0 ? (
                        <div className="space-y-4">


                            <ContactsDataTable
                                contacts={campaignContacts as unknown as Contact[]}
                                selectedContacts={selectedContacts}
                                onSelectContact={handleSelectContact}
                                onSelectAll={handleSelectAll}
                                onRowClick={(contact) => {
                                    setEditingContact(contact);
                                    setIsContactSidebarOpen(true);
                                }}
                                page={page}
                                pageSize={pageSize}
                                total={totalCampaignContacts}
                                totalPages={totalPages}
                                onPageChange={setPage}
                                onPageSizeChange={setPageSize}
                                onMarkWon={handleMarkWonClick}
                                onResume={handleResumeContact}
                                searchQuery={searchQuery}
                                onSearchChange={(q) => { setSearchQuery(q); setPage(1); }}
                                statusFilter={statusFilter}
                                onStatusFilterChange={(s) => { setStatusFilter(s); setPage(1); }}
                                onExport={handleExport}
                                isExporting={isExporting}
                            />
                        </div>
                    ) : (
                        <div className="text-center py-10 bg-gray-50 rounded-lg border border-gray-200">
                            <Users className="h-10 w-10 mx-auto text-gray-300 mb-2" />
                            <p className="text-gray-500">No contacts in this campaign yet.</p>
                        </div>
                    )}

                    {isContactSidebarOpen && (
                        <ContactSidebar
                            contact={editingContact}
                            editingContact={editingContact}
                            onChange={(updated) => setEditingContact(updated)}
                            onClose={() => setIsContactSidebarOpen(false)}
                            onSave={handleSaveContact}
                            isSaving={saving}
                            campaignId={campaignId}
                        />
                    )}

                    {/* Next button */}
                    <div className="flex justify-end pt-4">
                        <Button
                            onClick={() => setActiveTab('sequences')}
                            className="bg-[rgb(234,88,12)] hover:bg-[rgb(214,68,0)] text-white shadow-lg shadow-orange-500/25 hover:shadow-orange-500/40 px-8 py-3"
                        >
                            Next
                            <ArrowRight className="h-4 w-4 ml-2" />
                        </Button>
                    </div>
                </div>
            )}

            {/* Analytics Tab */}
            {activeTab === 'analytics' && (
                <div className="space-y-6">
                    {/* Header with Sync Button */}
                    <div className="flex items-center justify-between">
                        <h2 className="text-lg font-medium text-gray-900">Campaign Performance</h2>
                        <div className="flex gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    window.open(`/api/analytics/export?campaignId=${campaignId}`, '_blank');
                                }}
                                className="text-gray-600 hover:text-gray-900"
                            >
                                <Share2 className="h-4 w-4 mr-2" />
                                Export CSV
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={handleSyncAnalytics}
                                disabled={isSyncing}
                                className="text-gray-600 hover:text-gray-900"
                            >
                                <RefreshCw className={`h-4 w-4 mr-2 ${isSyncing ? 'animate-spin' : ''}`} />
                                {isSyncing ? 'Syncing...' : 'Recalculate Analytics'}
                            </Button>
                        </div>
                    </div>

                    {/* Overview Metrics */}
                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                        <MetricCard
                            title="Emails Sent"
                            value={analyticsData?.overview?.totalSent || 0}
                            icon={<TrendingUp className="h-5 w-5 text-white" />}
                        />
                        <MetricCard
                            title="Open Rate"
                            value={`${analyticsData?.overview?.openRate || 0}%`}
                            subValue={`${analyticsData?.overview?.totalOpened || 0} opened`}
                            icon={<Eye className="h-5 w-5 text-white" />}
                            onClick={() => openActivityDetail('opened')}
                        />
                        <MetricCard
                            title="Click Rate"
                            value={`${analyticsData?.overview?.clickRate || 0}%`}
                            subValue={`${analyticsData?.overview?.totalClicked || 0} clicked`}
                            icon={<MousePointerClick className="h-5 w-5 text-white" />}
                            onClick={() => openActivityDetail('clicked')}
                        />
                        <MetricCard
                            title="Reply Rate"
                            value={`${analyticsData?.overview?.replyRate || 0}%`}
                            subValue={`${analyticsData?.overview?.totalReplied || 0} replied`}
                            icon={<Target className="h-5 w-5 text-white" />}
                            onClick={() => openActivityDetail('replied')}
                        />
                        <MetricCard
                            title="Bounced"
                            value={`${analyticsData?.overview?.bounceRate || 0}%`}
                            subValue={`${analyticsData?.overview?.totalBounced || 0} bounced`}
                            icon={<AlertCircle className="h-5 w-5 text-white" />}
                            onClick={() => openActivityDetail('bounced')}
                        />
                    </div>

                    {/* Revenue & A/B Testing Grid */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <RevenueChart
                            totalRevenue={analyticsData?.revenue?.total || 0}
                            count={analyticsData?.revenue?.count || 0}
                            currency={analyticsData?.revenue?.currency || 'USD'}
                        />
                        <StepAnalyticsTable steps={analyticsData?.stepProgress || []} />
                    </div>

                    {/* Heatmaps & Deliverability grid */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <div className="lg:col-span-2">
                            <TimeHeatmap data={analyticsData?.timeAnalysis || {}} />
                        </div>
                        <div className="space-y-6">
                            <DeliverabilityGauge
                                totalBounces={analyticsData?.deliverability?.totalBounces || 0}
                                bounceRate={analyticsData?.overview?.bounceRate || 0}
                                breakdown={analyticsData?.deliverability?.breakdown || []}
                            />
                            <LinkHeatmap data={analyticsData?.linkHeatmap || []} />
                        </div>
                    </div>

                    {/* Recent Activity */}
                    <div className="bg-white border border-gray-200 rounded-lg p-6 shadow-sm">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-sm font-medium text-gray-700">Recent Activity</h3>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setIsActivityModalOpen(true)}
                                className="text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 h-8"
                            >
                                <History className="h-4 w-4 mr-2" />
                                View All
                            </Button>
                        </div>
                        {analyticsData?.recentActivity && analyticsData.recentActivity.length > 0 ? (
                            <div className="space-y-3">
                                {analyticsData.recentActivity.slice(0, 5).map((activity, i) => (
                                    <div key={i} className="flex items-center justify-between text-sm">
                                        <div className="flex items-center gap-3">
                                            <span className={`px-2 py-1 rounded text-xs font-medium ${activity.type === 'replied' ? 'bg-emerald-100 text-emerald-700' :
                                                activity.type === 'clicked' ? 'bg-amber-100 text-amber-700' :
                                                    activity.type === 'opened' ? 'bg-blue-100 text-blue-700' :
                                                        'bg-gray-100 text-gray-700'
                                                }`}>
                                                {activity.type}
                                            </span>
                                            <span className="text-gray-700">{activity.contactName || activity.contactEmail}</span>
                                        </div>
                                        <span className="text-gray-400 text-xs">
                                            {new Date(activity.timestamp).toLocaleString()}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-gray-400 text-center py-4">No activity yet.</p>
                        )}
                    </div>
                </div>
            )}



            {/* A/B Tests Tab */}
            {activeTab === 'ab-tests' && <AbTestTab campaignId={campaignId} />}

            {/* Schedule Tab */}
            {activeTab === 'schedule' && (
                <div className="space-y-6">
                    <div className="flex items-center gap-2">
                        <h2 className="text-lg font-semibold text-gray-900">Sending Schedule & Email Accounts</h2>
                        <TooltipProvider delayDuration={300}>
                            <Tooltip>
                                <TooltipTrigger>
                                    <Info className="h-4 w-4 text-gray-400" />
                                </TooltipTrigger>
                                <TooltipContent>
                                    <p>Emails only send during these windows (in client timezone).</p>
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                    </div>

                    {/* Email Account Selection - Required */}
                    <Card className="border-2 border-indigo-200 bg-indigo-50/50">
                        <CardContent className="p-5 space-y-4">
                            <div className="flex items-center gap-2">
                                <Mail className="h-5 w-5 text-indigo-600" />
                                <h3 className="font-semibold text-gray-900">Select Email Account <span className="text-red-500">*</span></h3>
                            </div>
                            <p className="text-sm text-gray-600">Choose which email account(s) to use for sending emails. Each account can only be used in one active campaign.</p>

                            {emailAccounts.length === 0 ? (
                                <div className="text-center py-4 text-gray-500">
                                    <Mail className="h-8 w-8 mx-auto mb-2 text-gray-400" />
                                    <p>No email accounts connected</p>
                                    <Button variant="outline" className="mt-2" onClick={() => router.push('/dashboard/email-accounts')}>
                                        <Plus className="h-4 w-4 mr-1" /> Add Email Account
                                    </Button>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {emailAccounts.map(account => {
                                        // ALLOW MULTI-USE: Don't lock accounts anymore
                                        // const isLocked = account.currentlyUsedInCampaignId && account.currentlyUsedInCampaignId !== campaignId;
                                        const isLocked = false;
                                        const isSelected = selectedEmailAccounts.includes(account.id);
                                        return (
                                            <label key={account.id} className={`flex items-center gap-3 p-3 border rounded-lg transition-colors border-gray-200 hover:bg-gray-50 cursor-pointer ${isSelected ? 'bg-indigo-50 border-indigo-200' : ''}`}>
                                                <input
                                                    type="checkbox"
                                                    checked={isSelected}
                                                    onChange={() => handleAccountToggle(account.id, isSelected)}
                                                    className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500"
                                                />
                                                <div className="flex-1">
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-medium text-gray-900">{account.email}</span>
                                                    </div>
                                                    <span className="text-sm text-gray-500">{account.displayName}</span>
                                                </div>
                                                <span className={`text-xs px-2 py-0.5 rounded-full ${account.connectionStatus === 'connected' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                                    {account.connectionStatus || 'unknown'}
                                                </span>
                                            </label>
                                        );
                                    })}
                                </div>
                            )}

                            {selectedEmailAccounts.length === 0 && (
                                <div className="flex items-center gap-2 text-amber-600 bg-amber-50 p-3 rounded-lg text-sm">
                                    <AlertCircle className="h-4 w-4" />
                                    You must select at least one email account before launching the campaign
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <div className="grid gap-6 md:grid-cols-2">
                        <Card>
                            <CardContent className="p-4 space-y-4">
                                <h3 className="font-medium text-gray-900">Timezone</h3>
                                <select value={schedule.timezone} onChange={(e) => { setSchedule({ ...schedule, timezone: e.target.value }); triggerAutoSave(); }} className="w-full px-3 py-2 bg-white border border-gray-200 rounded-md text-gray-700">
                                    <option value="UTC">UTC</option>
                                    <option value="America/New_York">Eastern Time (ET)</option>
                                    <option value="America/Chicago">Central Time (CT)</option>
                                    <option value="America/Los_Angeles">Pacific Time (PT)</option>
                                </select>
                            </CardContent>
                        </Card>



                        {!options.naturalTiming && (
                            <Card>
                                <CardContent className="p-4 space-y-4">
                                    <h3 className="font-medium text-gray-900">Email Interval</h3>
                                    <Input type="number" min={30} max={600} value={schedule.minInterval} onChange={(e) => { setSchedule({ ...schedule, minInterval: parseInt(e.target.value) || 60 }); triggerAutoSave(); }} />
                                    <p className="text-sm text-gray-500">Seconds between emails (30-600)</p>
                                </CardContent>
                            </Card>
                        )}
                        <Card>
                            <CardContent className="p-4 space-y-4">
                                <h3 className="font-medium text-gray-900">Sending Hours</h3>
                                <div className="flex items-center gap-4">
                                    <div><label className="text-sm text-gray-500">Start</label><Input type="time" value={schedule.startTime} onChange={(e) => { setSchedule({ ...schedule, startTime: e.target.value }); triggerAutoSave(); }} /></div>
                                    <div><label className="text-sm text-gray-500">End</label><Input type="time" value={schedule.endTime} onChange={(e) => { setSchedule({ ...schedule, endTime: e.target.value }); triggerAutoSave(); }} /></div>
                                </div>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="p-4 space-y-4">
                                <h3 className="font-medium text-gray-900">Send Days</h3>
                                <div className="flex flex-wrap gap-2">
                                    {['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map((day) => (
                                        <button key={day} onClick={() => { const newDays = schedule.sendDays.includes(day) ? schedule.sendDays.filter(d => d !== day) : [...schedule.sendDays, day]; setSchedule({ ...schedule, sendDays: newDays }); triggerAutoSave(); }} className={`px-3 py-1 rounded text-sm font-medium transition-colors ${schedule.sendDays.includes(day) ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>{day.slice(0, 3).toUpperCase()}</button>
                                    ))}
                                </div>
                            </CardContent>
                        </Card>

                        {/* Holiday Management */}
                        <Card>
                            <CardContent className="p-4 space-y-4">
                                <h3 className="font-medium text-gray-900">Holiday Scheduling</h3>
                                <div className="space-y-3">
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="checkbox"
                                            checked={schedule.skipHolidays}
                                            onChange={(e) => {
                                                setSchedule({ ...schedule, skipHolidays: e.target.checked });
                                                triggerAutoSave();
                                            }}
                                            className="w-4 h-4 text-indigo-600 rounded"
                                        />
                                        <span className="text-sm text-gray-700">Skip sending on public holidays</span>
                                    </div>

                                    {schedule.skipHolidays && (
                                        <div className="pl-6 space-y-2">
                                            <label className="block text-xs font-medium text-gray-500">Holiday Region</label>
                                            <select
                                                value={schedule.holidayRegion}
                                                onChange={(e) => {
                                                    setSchedule({ ...schedule, holidayRegion: e.target.value });
                                                    triggerAutoSave();
                                                }}
                                                className="w-full px-3 py-2 text-sm bg-white border border-gray-200 rounded-md"
                                            >
                                                <option value="US">United States</option>
                                                <option value="UK">United Kingdom</option>
                                                <option value="EU">Europe (Generic)</option>
                                                <option value="CA">Canada</option>
                                                <option value="AU">Australia</option>
                                            </select>
                                        </div>
                                    )}
                                </div>
                            </CardContent>
                        </Card>

                        {/* Ramp-up Configuration */}
                        <Card className="md:col-span-2">
                            <CardContent className="p-4 space-y-4">
                                <div className="flex items-center justify-between">
                                    <h3 className="font-medium text-gray-900">Warm-up / Ramp-up Mode</h3>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="checkbox"
                                            checked={schedule.rampUpEnabled}
                                            onChange={(e) => {
                                                setSchedule({ ...schedule, rampUpEnabled: e.target.checked });
                                                triggerAutoSave();
                                            }}
                                            className="toggle-checkbox"
                                            id="rampUpToggle"
                                        />
                                        <label htmlFor="rampUpToggle" className="text-sm text-gray-500 cursor-pointer">
                                            {schedule.rampUpEnabled ? 'Enabled' : 'Disabled'}
                                        </label>
                                    </div>
                                </div>
                                <p className="text-sm text-gray-500">Gradually increase sending volume to protect domain reputation.</p>

                                {schedule.rampUpEnabled && (
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
                                        <div className="bg-gray-50 p-3 rounded-lg border border-gray-100">
                                            <div className="text-xs text-gray-500 mb-1">Start Limit (Day 1)</div>
                                            <div className="flex items-center gap-2">
                                                <Input
                                                    type="number"
                                                    min={1}
                                                    className="h-8 bg-white"
                                                    value={schedule.rampUpStart}
                                                    onChange={(e) => {
                                                        setSchedule({ ...schedule, rampUpStart: parseInt(e.target.value) || 10 });
                                                        triggerAutoSave();
                                                    }}
                                                />
                                                <span className="text-xs text-gray-400">emails</span>
                                            </div>
                                        </div>
                                        <div className="bg-gray-50 p-3 rounded-lg border border-gray-100">
                                            <div className="text-xs text-gray-500 mb-1">Daily Increment</div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-sm font-bold text-indigo-500">+</span>
                                                <Input
                                                    type="number"
                                                    min={1}
                                                    className="h-8 bg-white"
                                                    value={schedule.rampUpIncrement}
                                                    onChange={(e) => {
                                                        setSchedule({ ...schedule, rampUpIncrement: parseInt(e.target.value) || 5 });
                                                        triggerAutoSave();
                                                    }}
                                                />
                                                <span className="text-xs text-gray-400">/ day</span>
                                            </div>
                                        </div>
                                        <div className="bg-gray-50 p-3 rounded-lg border border-gray-100">
                                            <div className="text-xs text-gray-500 mb-1">Max Daily Limit</div>
                                            <div className="flex items-center gap-2">
                                                <Input
                                                    type="number"
                                                    min={1}
                                                    className="h-8 bg-white"
                                                    value={schedule.rampUpMax}
                                                    onChange={(e) => {
                                                        setSchedule({ ...schedule, rampUpMax: parseInt(e.target.value) || 50 });
                                                        triggerAutoSave();
                                                    }}
                                                />
                                                <span className="text-xs text-gray-400">emails</span>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>

                    {/* Next Button */}
                    <div className="flex justify-end pt-4">
                        <Button
                            onClick={() => setActiveTab('options')}
                            className="bg-[rgb(234,88,12)] hover:bg-[rgb(214,68,0)] text-white shadow-lg shadow-orange-500/25 hover:shadow-orange-500/40 px-8 py-3"
                        >
                            Next
                            <ArrowRight className="h-4 w-4 ml-2" />
                        </Button>
                    </div>
                </div>
            )
            }

            {/* Options Tab */}
            {
                activeTab === 'options' && (
                    <div className="grid lg:grid-cols-2 gap-6">
                        {/* Campaign Settings - Left Column */}
                        <div className="space-y-6">
                            <div className="flex items-center gap-2">
                                <h2 className="text-lg font-semibold text-gray-900">Campaign Settings</h2>
                            </div>

                            <Card className="shadow-lg bg-white/90 backdrop-blur-sm border-gray-200/50">
                                <CardContent className="p-5 space-y-5">
                                    {/* Stop on Reply */}
                                    <div className="flex items-start justify-between gap-4">
                                        <div className="flex items-start gap-3">
                                            <input
                                                type="checkbox"
                                                checked={options.stopOnReply}
                                                onChange={() => { setOptions({ ...options, stopOnReply: !options.stopOnReply }); setHasUnsavedChanges(true); triggerAutoSave(); }}
                                                className="w-4 h-4 mt-1 text-indigo-600 rounded"
                                            />
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <h3 className="font-medium text-gray-900">Stop on Reply</h3>
                                                    <TooltipProvider delayDuration={300}>
                                                        <Tooltip>
                                                            <TooltipTrigger>
                                                                <Info className="h-4 w-4 text-gray-400" />
                                                            </TooltipTrigger>
                                                            <TooltipContent>
                                                                <p>Automatically pauses the sequence for a contact if they reply.</p>
                                                            </TooltipContent>
                                                        </Tooltip>
                                                    </TooltipProvider>
                                                </div>
                                                <p className="text-sm text-gray-500">Stop sending emails once a contact replies</p>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-start justify-between gap-4">
                                        <div className="flex items-start gap-3">
                                            <input
                                                type="checkbox"
                                                checked={options.stopOnClick}
                                                onChange={() => { setOptions({ ...options, stopOnClick: !options.stopOnClick }); setHasUnsavedChanges(true); triggerAutoSave(); }}
                                                className="w-4 h-4 mt-1 text-indigo-600 rounded"
                                            />
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <h3 className="font-medium text-gray-900">Stop on Click</h3>
                                                    <TooltipProvider delayDuration={300}>
                                                        <Tooltip>
                                                            <TooltipTrigger>
                                                                <Info className="h-4 w-4 text-gray-400" />
                                                            </TooltipTrigger>
                                                            <TooltipContent>
                                                                <p>Automatically pauses the sequence if a contact clicks a link.</p>
                                                            </TooltipContent>
                                                        </Tooltip>
                                                    </TooltipProvider>
                                                </div>
                                                <p className="text-sm text-gray-500">Stop sending when a link is clicked</p>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-start justify-between gap-4">
                                        <div className="flex items-start gap-3">
                                            <input
                                                type="checkbox"
                                                checked={options.stopOnUnsubscribe}
                                                onChange={() => { setOptions({ ...options, stopOnUnsubscribe: !options.stopOnUnsubscribe }); setHasUnsavedChanges(true); triggerAutoSave(); }}
                                                className="w-4 h-4 mt-1 text-indigo-600 rounded"
                                            />
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <h3 className="font-medium text-gray-900">Stop on Unsubscribe</h3>
                                                    <TooltipProvider delayDuration={300}>
                                                        <Tooltip>
                                                            <TooltipTrigger>
                                                                <Info className="h-4 w-4 text-gray-400" />
                                                            </TooltipTrigger>
                                                            <TooltipContent>
                                                                <p>Automatically pauses the sequence if a contact unsubscribes (Recommended).</p>
                                                            </TooltipContent>
                                                        </Tooltip>
                                                    </TooltipProvider>
                                                </div>
                                                <p className="text-sm text-gray-500">Stop sending when a contact unsubscribes</p>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Evergreen Campaign */}
                                    <div className="flex items-start justify-between gap-4">
                                        <div className="flex items-start gap-3">
                                            <input
                                                type="checkbox"
                                                checked={options.evergreen || false}
                                                onChange={() => { setOptions({ ...options, evergreen: !options.evergreen }); setHasUnsavedChanges(true); triggerAutoSave(); }}
                                                className="w-4 h-4 mt-1 text-indigo-600 rounded"
                                            />
                                            <div>
                                                <h3 className="font-medium text-gray-900">Evergreen Campaign <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full ml-2">Beta</span></h3>
                                                <p className="text-sm text-gray-500">Keep campaign open to continuously add new leads</p>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Link Tracking */}
                                    <div className="flex items-start justify-between gap-4">
                                        <div className="flex items-start gap-3">
                                            <input
                                                type="checkbox"
                                                checked={options.trackClicks}
                                                onChange={() => { setOptions({ ...options, trackClicks: !options.trackClicks }); setHasUnsavedChanges(true); triggerAutoSave(); }}
                                                className="w-4 h-4 mt-1 text-indigo-600 rounded"
                                            />
                                            <div>
                                                <h3 className="font-medium text-gray-900">Link Tracking</h3>
                                                <p className="text-sm text-gray-500">Track clicks on links in your emails</p>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Open Tracking */}
                                    <div className="flex items-start justify-between gap-4">
                                        <div className="flex items-start gap-3">
                                            <input
                                                type="checkbox"
                                                checked={options.trackOpens}
                                                onChange={() => { setOptions({ ...options, trackOpens: !options.trackOpens }); setHasUnsavedChanges(true); triggerAutoSave(); }}
                                                className="w-4 h-4 mt-1 text-indigo-600 rounded"
                                            />
                                            <div>
                                                <h3 className="font-medium text-gray-900">Open Tracking</h3>
                                                <p className="text-sm text-gray-500">Track when recipients open your emails</p>
                                            </div>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>

                            <Card className="shadow-lg bg-gradient-to-br from-indigo-50/50 via-white to-purple-50/30 backdrop-blur-sm border-indigo-200/30">
                                <CardContent className="p-5 space-y-5">
                                    {/* Rotating IPs */}
                                    <div className="flex items-start gap-3">
                                        <input type="checkbox" className="w-4 h-4 mt-1 text-gray-300 rounded cursor-not-allowed" readOnly checked={options.rotatingIps} />
                                        <div>
                                            <h3 className="font-medium text-gray-900">Rotating IPs <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full ml-2">+40% Deliverability</span></h3>
                                            <p className="text-sm text-gray-500">Automatically rotate between multiple IP addresses (Enabled by default)</p>
                                        </div>
                                    </div>

                                    {/* Delivery Optimization */}
                                    <div className="space-y-3">
                                        <div className="flex items-start gap-3">
                                            <input
                                                type="checkbox"
                                                checked={options.optimizeDelivery}
                                                onChange={() => { setOptions({ ...options, optimizeDelivery: !options.optimizeDelivery }); setHasUnsavedChanges(true); triggerAutoSave(); }}
                                                className="w-4 h-4 mt-1 text-indigo-600 rounded"
                                            />
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <h3 className="font-medium text-gray-900">Delivery Optimization <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full ml-2">Recommended</span></h3>
                                                </div>
                                                <p className="text-sm text-gray-500">Send plain text emails that look personal and bypass spam filters.</p>
                                            </div>
                                        </div>

                                        <div className="flex items-start gap-3 ml-6">
                                            <input
                                                type="checkbox"
                                                checked={options.optimizeDeliveryFirstOnly}
                                                onChange={() => { setOptions({ ...options, optimizeDeliveryFirstOnly: !options.optimizeDeliveryFirstOnly }); setHasUnsavedChanges(true); triggerAutoSave(); }}
                                                className="w-4 h-4 mt-1 text-purple-600 rounded"
                                            />
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <h3 className="font-medium text-gray-900">First Email Optimization Only <span className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full ml-2">Smart Strategy</span></h3>
                                                </div>
                                                <p className="text-sm text-gray-500">Apply plain text optimization only to your first email for maximum initial engagement, then use HTML for follow-ups.</p>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Natural Timing */}
                                    <div className="border-t border-gray-200 pt-4">
                                        <div className="flex items-start gap-3 mb-4">
                                            <input
                                                type="checkbox"
                                                checked={options.naturalTiming}
                                                onChange={() => { setOptions({ ...options, naturalTiming: !options.naturalTiming }); setHasUnsavedChanges(true); triggerAutoSave(); }}
                                                className="w-4 h-4 mt-1 text-emerald-600 rounded"
                                            />
                                            <div className="flex-1">
                                                <h3 className="font-medium text-gray-900">Natural Timing (Premium) <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full ml-2">+40% Better Deliverability</span></h3>
                                                <p className="text-sm text-gray-600 mt-1">Smart spacing with random variation to avoid spam filters</p>
                                                <p className="text-xs font-medium text-gray-500 mt-1">💡 Unchecked = Simple even distribution throughout the day</p>
                                            </div>
                                        </div>

                                        {/* Time Gap Settings */}
                                        {options.naturalTiming && (
                                            <div className="p-4 bg-gradient-to-br from-emerald-50 to-blue-50 rounded-lg border border-emerald-200 ml-7">
                                                <div className="flex items-center mb-3">
                                                    <h4 className="text-sm font-medium text-emerald-900">🎯 Natural Timing Configuration</h4>
                                                </div>
                                                <div className="space-y-4">
                                                    <div>
                                                        <label className="block mb-2 text-sm font-medium text-gray-900">
                                                            Minimum Time Gap Between Emails
                                                        </label>
                                                        <div className="flex items-center space-x-3">
                                                            <input
                                                                type="range"
                                                                min="2"
                                                                max="15"
                                                                step="1"
                                                                value={options.minTimeGap || 9}
                                                                onChange={(e) => { setOptions({ ...options, minTimeGap: parseInt(e.target.value) }); setHasUnsavedChanges(true); triggerAutoSave(); }}
                                                                className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-emerald-600"
                                                            />
                                                            <span className="min-w-[3rem] text-sm font-medium text-gray-900">{options.minTimeGap || 9} min</span>
                                                        </div>
                                                        <p className="mt-2 text-xs text-gray-600">
                                                            Set the minimum time between emails. Our algorithm adds random variation (0-15 minutes) on top of this base gap.
                                                        </p>
                                                    </div>

                                                    <div className="p-3 bg-blue-50/50 rounded border border-blue-100">
                                                        <h4 className="mb-2 text-xs font-bold text-blue-900">How Time Gap Scheduling Works</h4>
                                                        <div className="space-y-1 text-xs text-blue-800">
                                                            <p>• Smart Distribution: Emails are spaced with your minimum gap + random 0-15 minutes</p>
                                                            <p>• High Volume Handling: For large campaigns, gaps automatically reduce to fit schedule</p>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>


                                </CardContent>
                            </Card>

                            {/* Sender Configuration */}
                            <Card className="shadow-lg bg-white/90 backdrop-blur-sm border-gray-200/50">
                                <CardContent className="p-5 space-y-4">
                                    <h3 className="font-medium text-gray-900 mb-2">Sender Configuration</h3>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-2">From Name (Optional)</label>
                                            <Input
                                                value={options.fromName || ''}
                                                onChange={(e) => { setOptions({ ...options, fromName: e.target.value }); setHasUnsavedChanges(true); triggerAutoSave(); }}
                                                onBlur={() => triggerAutoSave()}
                                                placeholder="John Doe"
                                            />
                                            <p className="text-xs text-gray-500 mt-1">Override the default name on the email account.</p>
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-2">Reply-To Email (Optional)</label>
                                            <Input
                                                value={options.replyTo || ''}
                                                onChange={(e) => { setOptions({ ...options, replyTo: e.target.value }); setHasUnsavedChanges(true); triggerAutoSave(); }}
                                                onBlur={() => triggerAutoSave()}
                                                placeholder="john@example.com"
                                            />
                                            <p className="text-xs text-gray-500 mt-1">Override where replies are sent.</p>
                                        </div>
                                    </div>
                                    <div className="h-px bg-gray-200 my-4"></div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">CC Recipients</label>
                                        <Input
                                            value={options.ccEmail || ''}
                                            onChange={(e) => { setOptions({ ...options, ccEmail: e.target.value }); setHasUnsavedChanges(true); triggerAutoSave(); }}
                                            onBlur={() => triggerAutoSave()}
                                            placeholder="email1@example.com, email2@example.com"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">BCC Recipients</label>
                                        <Input
                                            value={options.bccEmail || ''}
                                            onChange={(e) => { setOptions({ ...options, bccEmail: e.target.value }); setHasUnsavedChanges(true); triggerAutoSave(); }}
                                            onBlur={() => triggerAutoSave()}
                                            placeholder="admin@example.com, email2@example.com"
                                        />
                                    </div>
                                </CardContent>
                            </Card>


                        </div>


                    </div>
                )
            }

            {/* Email Preview Modal */}
            <Dialog open={isPreviewOpen} onOpenChange={setIsPreviewOpen}>
                <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                    <DialogTitle className="sr-only">Email Preview</DialogTitle>
                    <div className="flex gap-6">
                        {/* Left Panel - Test Email */}
                        <div className="w-56 flex-shrink-0 space-y-4">
                            <div className="flex items-center gap-2 text-gray-700 font-medium">
                                <Send className="h-5 w-5" />
                                Test Email
                            </div>

                            <div>
                                <label className="block text-sm text-gray-500 mb-1">Send from:</label>
                                <select
                                    value={testEmailSender}
                                    onChange={(e) => setTestEmailSender(e.target.value)}
                                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-md text-sm"
                                >
                                    <option value="">Select...</option>
                                    {emailAccounts.map((account) => (
                                        <option key={account.id} value={account.id}>
                                            {account.email}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="block text-sm text-gray-500 mb-1">Load data for lead:</label>
                                <select
                                    value={selectedLead}
                                    onChange={(e) => setSelectedLead(e.target.value)}
                                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-md text-sm"
                                >
                                    <option value="">Select a lead...</option>
                                    {leads.map((lead) => (
                                        <option key={lead.id} value={lead.id}>
                                            {[lead.firstName, lead.lastName].filter(Boolean).join(' ') || 'No name'} ({lead.email})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {/* Right Panel - Email Preview */}
                        <div className="flex-1 space-y-4">
                            <div className="flex items-center gap-2 text-gray-700 font-medium">
                                <Eye className="h-5 w-5" />
                                Email Preview
                            </div>

                            <div>
                                <label className="block text-sm text-gray-500 mb-1">Send to:</label>
                                <Input
                                    value={previewEmail}
                                    onChange={(e) => setPreviewEmail(e.target.value)}
                                    placeholder="Enter email address"
                                />
                            </div>

                            {/* Preview Content */}
                            <div className="border border-gray-200 rounded-lg p-4 min-h-[300px] bg-gray-50">
                                {activeVariant ? (
                                    <>
                                        <div className="font-medium text-gray-900 mb-2 pb-2 border-b border-gray-200">
                                            Subject: {getRenderedPreview().subject || '(No subject)'}
                                        </div>
                                        <div
                                            className="text-gray-600 whitespace-pre-wrap"
                                            dangerouslySetInnerHTML={{ __html: getRenderedPreview().body || '(No content)' }}
                                        />
                                    </>
                                ) : (
                                    <p className="text-gray-400 text-center py-8">No email content to preview</p>
                                )}
                            </div>

                            {/* Actions */}
                            <div className="flex justify-end gap-3">
                                <Button variant="outline" onClick={handleCheckDeliverability} disabled={checkingDeliverability}>
                                    {checkingDeliverability ? <><RefreshCw className="h-4 w-4 animate-spin" /> Checking...</> : <><CheckCircle className="h-4 w-4" /> Check Deliverability Score</>}
                                </Button>
                                <Button onClick={handleSendTestEmail} disabled={sendingTest}>
                                    {sendingTest ? <><RefreshCw className="h-4 w-4 animate-spin" /> Sending...</> : <><Send className="h-4 w-4" /> Send test email</>}
                                </Button>
                            </div>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Manual Trigger Confirmation Dialog */}
            <Dialog open={manualTriggerOpen} onOpenChange={setManualTriggerOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Confirm Manual Send</DialogTitle>
                    </DialogHeader>
                    <div className="py-4">
                        <p className="text-sm text-gray-500 mb-4">
                            Are you sure you want to send <strong>Step {pendingTrigger?.stepNumber} (Variant {pendingTrigger?.variantLetter})</strong> to the <strong>FIRST</strong> contact in the list immediately?
                        </p>
                        <div className="flex items-center space-x-2">
                            <input
                                type="checkbox"
                                id="dontAsk"
                                className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                                checked={dontAskAgain}
                                onChange={(e) => setDontAskAgain(e.target.checked)}
                            />
                            <label htmlFor="dontAsk" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 text-gray-700">
                                Don't ask again
                            </label>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setManualTriggerOpen(false)}>Cancel</Button>
                        <Button onClick={confirmManualTrigger}>Send Email</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Insert Link Modal */}
            <Dialog open={isLinkModalOpen} onOpenChange={setIsLinkModalOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Insert Link</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">URL</label>
                            <Input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://example.com" />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Link Text (optional)</label>
                            <Input value={linkText} onChange={(e) => setLinkText(e.target.value)} placeholder="Click here" />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsLinkModalOpen(false)}>Cancel</Button>
                        <Button onClick={insertLink} disabled={!linkUrl}>Insert Link</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Create List Modal */}
            <Dialog open={isCreateListModalOpen} onOpenChange={setIsCreateListModalOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Create New Contact List</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">List Name</label>
                            <Input
                                value={newListName}
                                onChange={(e) => setNewListName(e.target.value)}
                                placeholder="e.g. Tech CEOs, Marketing Leads"
                            />
                        </div>
                        <p className="text-sm text-gray-500">
                            After creating the list, you'll be redirected to add contacts to it.
                        </p>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsCreateListModalOpen(false)}>Cancel</Button>
                        <Button onClick={handleCreateNewList} disabled={!newListName.trim()}>Create List</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            {/* Activity History Modal */}
            <ActivityHistoryModal
                open={isActivityModalOpen}
                onOpenChange={setIsActivityModalOpen}
                campaignId={campaignId as string}
            />

            {/* Mark Won Dialog */}
            <Dialog open={isMarkWonOpen} onOpenChange={setIsMarkWonOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Mark Deal as Won</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <p className="text-sm text-gray-500">Enter the revenue value of this deal.</p>
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Deal Value</label>
                            <Input
                                type="number"
                                placeholder="0.00"
                                value={markWonAmount}
                                onChange={(e) => setMarkWonAmount(e.target.value)}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsMarkWonOpen(false)}>Cancel</Button>
                        <Button onClick={submitMarkWon} className="bg-emerald-600 hover:bg-emerald-700">Record Deal</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div >
    );
}


