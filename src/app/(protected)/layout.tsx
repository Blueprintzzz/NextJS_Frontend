import { AuthBootstrap } from '@/features/auth';
import { FeatureSidebar } from '@/features/sidebar';
import { AssistantWidget } from '@/features/assistant';

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthBootstrap>
      <div className="flex h-screen overflow-hidden bg-gray-50">
        <FeatureSidebar />
        <main className="flex-1 min-w-0 overflow-auto">
          {children}
        </main>
      </div>
      <AssistantWidget />
    </AuthBootstrap>
  );
}
