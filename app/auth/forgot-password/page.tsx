'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import OTPFlow from '@/components/OTPFlow';

export default function ForgotPasswordPage() {
  const router = useRouter();

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        <OTPFlow mode="forgot" onComplete={() => router.push('/dashboard')} />
        <div className="mt-6 text-center text-sm text-slate-500">
          Nhớ mật khẩu rồi?{' '}
          <Link href="/auth/login" className="text-violet-400 hover:text-violet-300 font-medium transition-colors">
            Đăng nhập
          </Link>
        </div>
      </div>
    </div>
  );
}
