'use client';

import React, { useCallback, useState } from 'react';
import {
    ReactFlow,
    MiniMap,
    Controls,
    Background,
    useNodesState,
    useEdgesState,
    addEdge,
    Connection,
    Edge,
    Node,
    BackgroundVariant,
    Panel,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { EmailNode, DelayNode, ConditionNode, ActionNode, TriggerNode } from './NodeComponents';
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';

const nodeTypes = {
    email: EmailNode,
    delay: DelayNode,
    condition: ConditionNode,
    action: ActionNode,
    trigger: TriggerNode,
};

const initialNodes: Node[] = [
    { id: 'start', type: 'trigger', position: { x: 250, y: 0 }, data: { label: 'Start' } },
];

const initialEdges: Edge[] = [];

export default function WorkflowEditor() {
    const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
    const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

    const onConnect = useCallback(
        (params: Connection) => setEdges((eds) => addEdge(params, eds)),
        [setEdges],
    );

    const addNode = (type: string) => {
        const id = `${type}-${Date.now()}`;
        const newNode: Node = {
            id,
            type,
            position: { x: Math.random() * 400, y: Math.random() * 400 },
            data: { label: `New ${type}` },
        };
        setNodes((nds) => [...nds, newNode]);
    };

    return (
        <div className="w-full h-[600px] border border-gray-200 rounded-lg bg-gray-50 flex flex-col">
            <div className="h-full w-full">
                <ReactFlow
                    nodes={nodes}
                    edges={edges}
                    onNodesChange={onNodesChange}
                    onEdgesChange={onEdgesChange}
                    onConnect={onConnect}
                    nodeTypes={nodeTypes}
                    fitView
                >
                    <Controls />
                    <MiniMap />
                    <Background variant={BackgroundVariant.Dots} gap={12} size={1} />

                    <Panel position="top-left" className="bg-white p-2 rounded-lg shadow-md border border-gray-100 flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => addNode('email')}>
                            <Plus className="w-4 h-4 mr-1" /> Email
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => addNode('delay')}>
                            <Plus className="w-4 h-4 mr-1" /> Delay
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => addNode('condition')}>
                            <Plus className="w-4 h-4 mr-1" /> Condition
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => addNode('action')}>
                            <Plus className="w-4 h-4 mr-1" /> Action
                        </Button>
                    </Panel>
                </ReactFlow>
            </div>
        </div>
    );
}
