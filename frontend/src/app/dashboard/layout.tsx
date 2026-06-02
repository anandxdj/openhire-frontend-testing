"use client";
import { ProtectedRoute } from '@/features/auth/components/protected-route';
import { DashboardNavigation } from '@/features/dashboard/components/dashboard-navigation';

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <ProtectedRoute>
            <div className="min-h-screen bg-gray-50">
                <DashboardNavigation />
                <main>
                    {children}
                </main>
            </div>
        </ProtectedRoute>
    )
}
