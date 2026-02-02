import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Progress } from '@/components/ui/progress';
import { Settings } from 'lucide-react';
import { EmailAccount } from '@/types';
import { motion } from 'framer-motion';

interface WarmupAccountRowProps {
    account: EmailAccount;
    onToggle: (account: EmailAccount) => void;
    onSettingsClick: (account: EmailAccount) => void;
}

export function WarmupAccountRow({ account, onToggle, onSettingsClick }: WarmupAccountRowProps) {
    const getWarmupProgress = (dayCount: number) => {
        const targetDays = 21;
        const safeDayCount = dayCount || 0;
        return Math.min(100, Math.round((safeDayCount / targetDays) * 100));
    };

    const getHealthScore = (account: EmailAccount) => {
        const sent = account.warmingEmailsSent || 0;
        if (sent > 200) return 'good';
        if (sent > 50) return 'average';
        return 'new';
    };

    const getHealthBadge = (score: string) => {
        switch (score) {
            case 'good':
                return <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-200 hover:bg-emerald-500/20">Great Reputation</Badge>;
            case 'average':
                return <Badge className="bg-blue-500/10 text-blue-600 border-blue-200 hover:bg-blue-500/20">Building Trust</Badge>;
            case 'new':
            default:
                return <Badge variant="outline" className="text-gray-500 border-gray-300">New Account</Badge>;
        }
    };

    const getWarmupVolume = (dayCount: number) => {
        const safeDayCount = dayCount || 0;
        return Math.min(50, 5 + safeDayCount * 3);
    };

    const health = getHealthScore(account);
    const progress = getWarmupProgress(account.warmupDayCount);
    const currentVolume = getWarmupVolume(account.warmupDayCount);

    return (
        <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.2 }}
        >
            <Card className={`overflow-hidden border-0 shadow-md transition-all duration-300 hover:shadow-xl ${account.isWarming ? 'ring-2 ring-orange-500/20' : ''}`}>
                <div className={`h-1 w-full bg-gradient-to-r ${account.isWarming ? 'from-orange-500 via-red-500 to-yellow-500' : 'from-gray-300 to-gray-400'}`}></div>
                <CardContent className="p-6">
                    <div className="flex justify-between items-start mb-6">
                        <div className="flex gap-4">
                            <div className="h-12 w-12 rounded-full bg-gradient-to-br from-indigo-500 to-blue-500 flex items-center justify-center text-white font-bold text-xl shadow-lg shadow-indigo-500/20">
                                {account.email[0].toUpperCase()}
                            </div>
                            <div>
                                <h3 className="font-bold text-gray-900 text-lg">{account.displayName}</h3>
                                <p className="text-gray-500 text-sm">{account.email}</p>
                            </div>
                        </div>
                        {getHealthBadge(health)}
                    </div>

                    <div className="space-y-5">
                        <div>
                            <div className="flex justify-between text-sm mb-2">
                                <span className="font-medium text-gray-700">Warmup Progress</span>
                                <span className={`${progress === 100 ? 'text-emerald-600 font-bold' : 'text-orange-600 font-medium'}`}>
                                    {progress}% Ready
                                </span>
                            </div>
                            <Progress value={progress} className="h-2.5 bg-gray-100" indicatorClassName={account.isWarming ? 'bg-gradient-to-r from-orange-500 to-red-500' : 'bg-gray-400'} />
                        </div>

                        <div className="grid grid-cols-3 gap-4 pt-2">
                            <div className="bg-gray-50 p-3 rounded-xl text-center border border-gray-100">
                                <p className="text-2xl font-bold text-gray-900">{currentVolume}</p>
                                <p className="text-xs text-gray-500 uppercase tracking-wide font-medium mt-1">Daily Limit</p>
                            </div>
                            <div className="bg-gray-50 p-3 rounded-xl text-center border border-gray-100">
                                <p className="text-2xl font-bold text-gray-900">{account.warmingEmailsSent || 0}</p>
                                <p className="text-xs text-gray-500 uppercase tracking-wide font-medium mt-1">Total Sent</p>
                            </div>
                            <div className="bg-gray-50 p-3 rounded-xl text-center border border-gray-100">
                                <p className="text-2xl font-bold text-gray-900">Day {account.warmupDayCount || 0}</p>
                                <p className="text-xs text-gray-500 uppercase tracking-wide font-medium mt-1">Current Day</p>
                            </div>
                        </div>

                        <div className="flex items-center justify-between pt-4 border-t border-gray-100">
                            <div className="flex items-center gap-3">
                                <Switch
                                    checked={account.isWarming}
                                    onCheckedChange={() => onToggle(account)}
                                    className="data-[state=checked]:bg-orange-500"
                                />
                                <span className={`text-sm font-medium ${account.isWarming ? 'text-orange-600' : 'text-gray-500'}`}>
                                    {account.isWarming ? 'Warming Active' : 'Paused'}
                                </span>
                            </div>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => onSettingsClick(account)}
                                className="hover:bg-gray-100"
                            >
                                <Settings className="h-4 w-4 text-gray-500 mr-2" />
                                Settings
                            </Button>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </motion.div>
    );
}
