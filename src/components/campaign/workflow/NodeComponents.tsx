import React, { memo } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import { Mail, Clock, Split, Zap, AlertCircle } from 'lucide-react';

const NodeWrapper = ({ children, title, icon: Icon, colorClass, selected }: any) => (
    <div className={`w-[250px] bg-white rounded-lg shadow-md border-2 transition-all ${selected ? 'border-blue-500 ring-2 ring-blue-200' : 'border-gray-200 hover:border-gray-300'}`}>
        <div className={`p-3 border-b border-gray-100 flex items-center gap-2 rounded-t-lg ${colorClass}`}>
            <Icon size={16} className="text-white" />
            <span className="font-semibold text-sm text-white">{title}</span>
        </div>
        <div className="p-3 text-sm text-gray-600">
            {children}
        </div>
    </div>
);

export const EmailNode = memo(({ data, selected }: NodeProps) => {
    return (
        <div className="relative">
            <Handle type="target" position={Position.Top} className="!bg-blue-500 !w-3 !h-3" />
            <NodeWrapper title="Send Email" icon={Mail} colorClass="bg-blue-500" selected={selected}>
                <div className="flex flex-col gap-1">
                    <p className="font-medium text-gray-900 truncate">Subject Placeholder</p>
                    <p className="text-xs text-gray-400">Variant A</p>
                </div>
            </NodeWrapper>
            <Handle type="source" position={Position.Bottom} className="!bg-blue-500 !w-3 !h-3" />
        </div>
    );
});

export const DelayNode = memo(({ data, selected }: NodeProps) => {
    return (
        <div className="relative">
            <Handle type="target" position={Position.Top} className="!bg-amber-500 !w-3 !h-3" />
            <NodeWrapper title="Wait / Delay" icon={Clock} colorClass="bg-amber-500" selected={selected}>
                <p className="font-medium text-gray-900">Wait Days Placeholder</p>
            </NodeWrapper>
            <Handle type="source" position={Position.Bottom} className="!bg-amber-500 !w-3 !h-3" />
        </div>
    );
});

export const ConditionNode = memo(({ data, selected }: NodeProps) => {
    return (
        <div className="relative">
            <Handle type="target" position={Position.Top} className="!bg-purple-500 !w-3 !h-3" />
            <NodeWrapper title="Check Condition" icon={Split} colorClass="bg-purple-500" selected={selected}>
                <p className="font-medium text-gray-900 mb-2">Condition Placeholder</p>
                <div className="flex justify-between text-xs font-bold px-2">
                    <span className="text-green-600">YES</span>
                    <span className="text-red-600">NO</span>
                </div>
            </NodeWrapper>
            <Handle
                type="source"
                position={Position.Bottom}
                id="true"
                style={{ left: '25%' }}
                className="!bg-green-500 !w-3 !h-3"
            />
            <Handle
                type="source"
                position={Position.Bottom}
                id="false"
                style={{ left: '75%' }}
                className="!bg-red-500 !w-3 !h-3"
            />
        </div>
    );
});

export const ActionNode = memo(({ data, selected }: NodeProps) => {
    return (
        <div className="relative">
            <Handle type="target" position={Position.Top} className="!bg-gray-600 !w-3 !h-3" />
            <NodeWrapper title="Perform Action" icon={Zap} colorClass="bg-gray-600" selected={selected}>
                <p className="font-medium text-gray-900">Action Placeholder</p>
            </NodeWrapper>
            <Handle type="source" position={Position.Bottom} className="!bg-gray-600 !w-3 !h-3" />
        </div>
    );
});

export const TriggerNode = memo(({ data, selected }: NodeProps) => {
    return (
        <div className="relative">
            <NodeWrapper title="Start Campaign" icon={AlertCircle} colorClass="bg-green-600" selected={selected}>
                <p className="font-medium text-gray-900">Variables Loaded</p>
            </NodeWrapper>
            <Handle type="source" position={Position.Bottom} className="!bg-green-600 !w-3 !h-3" />
        </div>
    );
});

