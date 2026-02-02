"use client";

import { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { useSession } from 'next-auth/react';

interface SocketContextType {
    socket: Socket | null;
    isConnected: boolean;
}

const SocketContext = createContext<SocketContextType>({
    socket: null,
    isConnected: false,
});

export const useSocket = () => useContext(SocketContext);

export const SocketProvider = ({ children }: { children: React.ReactNode }) => {
    const [socket, setSocket] = useState<Socket | null>(null);
    const [isConnected, setIsConnected] = useState(false);
    const { data: session } = useSession();

    useEffect(() => {
        // Connect to same host/port. If custom server is on 3000, and Next is on 3000, it works.
        const socketInstance = io({
            path: '/socket.io',
            // add auth queries if needed
        });

        socketInstance.on('connect', () => {
            setIsConnected(true);
            console.log('Connected to socket server');

            // Join rooms if session exists
            if (session?.user?.id) {
                socketInstance.emit('join-user', session.user.id);
                if ((session.user as any).workspaceId) {
                    socketInstance.emit('join-workspace', (session.user as any).workspaceId);
                }
            }
        });

        socketInstance.on('disconnect', () => {
            setIsConnected(false);
        });

        setSocket(socketInstance);

        return () => {
            socketInstance.disconnect();
        };
    }, [session]);

    return (
        <SocketContext.Provider value={{ socket, isConnected }}>
            {children}
        </SocketContext.Provider>
    );
};
