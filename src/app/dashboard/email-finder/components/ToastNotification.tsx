'use client';

import { useEffect } from 'react';
import styles from '../email-finder.module.css';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
    id: string;
    message: string;
    type: ToastType;
    duration?: number;
}

interface ToastNotificationProps {
    toasts: Toast[];
    onDismiss: (id: string) => void;
}

export default function ToastNotification({ toasts, onDismiss }: ToastNotificationProps) {
    useEffect(() => {
        toasts.forEach((toast) => {
            const duration = toast.duration || 4000;
            const timer = setTimeout(() => {
                onDismiss(toast.id);
            }, duration);

            return () => clearTimeout(timer);
        });
    }, [toasts, onDismiss]);

    if (toasts.length === 0) return null;

    const getToastIcon = (type: ToastType) => {
        switch (type) {
            case 'success':
                return '✓';
            case 'error':
                return '✗';
            case 'warning':
                return '⚠';
            case 'info':
                return 'ℹ';
            default:
                return '';
        }
    };

    const getToastClass = (type: ToastType) => {
        switch (type) {
            case 'success':
                return styles.toastSuccess;
            case 'error':
                return styles.toastError;
            case 'warning':
                return styles.toastWarning;
            case 'info':
                return styles.toastInfo;
            default:
                return '';
        }
    };

    return (
        <div className={styles.toastContainer}>
            {toasts.map((toast) => (
                <div
                    key={toast.id}
                    className={`${styles.toast} ${getToastClass(toast.type)}`}
                    onClick={() => onDismiss(toast.id)}
                >
                    <div className={styles.toastIcon}>
                        {getToastIcon(toast.type)}
                    </div>
                    <div className={styles.toastMessage}>
                        {toast.message}
                    </div>
                    <button
                        className={styles.toastClose}
                        onClick={(e) => {
                            e.stopPropagation();
                            onDismiss(toast.id);
                        }}
                        aria-label="Dismiss"
                    >
                        ×
                    </button>
                </div>
            ))}
        </div>
    );
}
