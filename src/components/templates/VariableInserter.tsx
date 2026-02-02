import React from 'react';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Braces, User, Building, MapPin, Calendar } from 'lucide-react';

interface VariableInserterProps {
    onInsert: (variable: string) => void;
}

export function VariableInserter({ onInsert }: VariableInserterProps) {
    const variables = [
        { label: 'First Name', value: '{{firstName}}', icon: User },
        { label: 'Last Name', value: '{{lastName}}', icon: User },
        { label: 'Company Name', value: '{{company}}', icon: Building },
        { label: 'Job Title', value: '{{jobTitle}}', icon: User },
        { label: 'City', value: '{{city}}', icon: MapPin },
        { label: 'Industry', value: '{{industry}}', icon: Building },
        { label: 'Custom 1', value: '{{custom1}}', icon: Braces },
        { label: 'Custom 2', value: '{{custom2}}', icon: Braces },
    ];

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="gap-2 h-8">
                    <Braces className="h-4 w-4 text-orange-500" />
                    Insert Variable
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>Personalization</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {variables.map((v) => (
                    <DropdownMenuItem
                        key={v.value}
                        onClick={() => onInsert(v.value)}
                        className="gap-2 cursor-pointer"
                    >
                        <v.icon className="h-4 w-4 text-gray-500" />
                        <span>{v.label}</span>
                        <span className="ml-auto text-xs text-gray-400 font-mono">{v.value}</span>
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
