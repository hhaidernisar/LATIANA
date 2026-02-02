
import { Metadata } from 'next';
import EmailFinderClient from './components/EmailFinderClient';

export const metadata: Metadata = {
    title: 'Email Finder | Cold Email App',
    description: 'Find professional email addresses',
};

export default function EmailFinderPage() {
    return <EmailFinderClient />;
}
