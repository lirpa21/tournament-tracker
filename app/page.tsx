'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Trophy, Users, Zap, Shield, BarChart3, Share2,
  ArrowRight, Check, Sparkles, Globe
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';

export default function LandingPage() {
  const router = useRouter();
  const { user, loading } = useAuth();

  // If already logged in, redirect to dashboard
  useEffect(() => {
    if (!loading && user) {
      router.push('/dashboard');
    }
  }, [user, loading, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-12 h-12 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (user) return null; // Redirecting...

  const features = [
    {
      icon: <Trophy className="w-6 h-6" />,
      title: 'Đa dạng thể thức',
      desc: 'Vòng bảng + Loại trực tiếp, Loại trực tiếp, hoặc League. Tuỳ chỉnh linh hoạt theo nhu cầu.',
      color: 'from-amber-500 to-orange-500',
      bg: 'bg-amber-500/10',
    },
    {
      icon: <BarChart3 className="w-6 h-6" />,
      title: 'Bảng xếp hạng tự động',
      desc: 'Tính điểm, hiệu số, xếp hạng tự động theo thời gian thực sau mỗi trận đấu.',
      color: 'from-violet-500 to-purple-500',
      bg: 'bg-violet-500/10',
    },
    {
      icon: <Zap className="w-6 h-6" />,
      title: 'Sơ đồ knockout trực quan',
      desc: 'Hiển thị nhánh đấu đẹp mắt, tự động cập nhật kết quả qua từng vòng.',
      color: 'from-cyan-500 to-blue-500',
      bg: 'bg-cyan-500/10',
    },
    {
      icon: <Users className="w-6 h-6" />,
      title: 'Phân quyền cộng tác',
      desc: 'Mời tối đa 5 cộng tác viên cùng cập nhật kết quả cho mỗi giải đấu.',
      color: 'from-emerald-500 to-teal-500',
      bg: 'bg-emerald-500/10',
    },
    {
      icon: <Share2 className="w-6 h-6" />,
      title: 'Chia sẻ link xem',
      desc: 'Bất kỳ ai có link đều có thể theo dõi kết quả trực tiếp, không cần đăng nhập.',
      color: 'from-pink-500 to-rose-500',
      bg: 'bg-pink-500/10',
    },
    {
      icon: <Shield className="w-6 h-6" />,
      title: 'Bảo mật & an toàn',
      desc: 'Đăng nhập OTP, Google OAuth. Chỉ chủ giải đấu mới có quyền quản lý.',
      color: 'from-indigo-500 to-violet-500',
      bg: 'bg-indigo-500/10',
    },
  ];

  const sports = [
    { emoji: '⚽', name: 'Bóng đá' },
    { emoji: '🏓', name: 'Pickleball' },
    { emoji: '🏸', name: 'Cầu lông' },
    { emoji: '🏓', name: 'Bóng bàn' },
    { emoji: '🎾', name: 'Tennis' },
    { emoji: '🏐', name: 'Bóng chuyền' },
    { emoji: '🏀', name: 'Bóng rổ' },
  ];

  return (
    <div className="min-h-screen bg-[#0a0a1a] overflow-hidden">
      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 backdrop-blur-xl bg-[#0a0a1a]/80 border-b border-white/5">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-gradient-to-br from-amber-400 to-orange-500 rounded-xl flex items-center justify-center">
              <Trophy className="w-5 h-5 text-white" />
            </div>
            <span className="text-lg font-bold text-white">Giải Đấu</span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/auth/login"
              className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white transition-colors"
            >
              Đăng nhập
            </Link>
            <Link
              href="/auth/register"
              className="px-5 py-2.5 text-sm font-semibold rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white hover:from-violet-600 hover:to-fuchsia-600 transition-all shadow-lg shadow-violet-500/20"
            >
              Bắt đầu miễn phí
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative pt-32 pb-20 px-6">
        {/* Background effects */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-20 left-1/4 w-[500px] h-[500px] bg-violet-500/8 rounded-full blur-[120px]" />
          <div className="absolute top-40 right-1/4 w-[400px] h-[400px] bg-fuchsia-500/8 rounded-full blur-[120px]" />
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-amber-500/5 rounded-full blur-[100px]" />
        </div>

        <div className="relative max-w-[1200px] mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-violet-500/10 border border-violet-500/20 text-violet-400 text-sm font-medium mb-8 animate-fadeIn">
            <Sparkles className="w-4 h-4" />
            Miễn phí • Không giới hạn giải đấu
          </div>

          <h1 className="text-5xl md:text-7xl font-extrabold text-white leading-tight mb-6 animate-fadeIn" style={{ animationDelay: '100ms' }}>
            Quản lý giải đấu
            <br />
            <span className="bg-gradient-to-r from-violet-400 via-fuchsia-400 to-amber-400 bg-clip-text text-transparent">
              đơn giản & chuyên nghiệp
            </span>
          </h1>

          <p className="text-lg md:text-xl text-slate-400 max-w-2xl mx-auto mb-10 animate-fadeIn" style={{ animationDelay: '200ms' }}>
            Tạo giải đấu, nhập đội, cập nhật kết quả — mọi thứ tự động tính toán.
            Chia sẻ link để mọi người theo dõi trực tiếp.
          </p>

          <div className="flex items-center justify-center gap-4 animate-fadeIn" style={{ animationDelay: '300ms' }}>
            <Link
              href="/auth/register"
              className="group flex items-center gap-2 px-8 py-4 rounded-2xl bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white font-bold text-lg hover:from-violet-600 hover:to-fuchsia-600 transition-all shadow-2xl shadow-violet-500/25 hover:shadow-violet-500/40 hover:scale-[1.02]"
            >
              Tạo giải đấu ngay
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>

          {/* Supported sports */}
          <div className="flex flex-wrap items-center justify-center gap-2 mt-12 px-4 animate-fadeIn" style={{ animationDelay: '400ms' }}>
            {sports.map((s, i) => (
              <div
                key={i}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800/50 border border-white/5 text-base"
              >
                <span>{s.emoji}</span>
                <span className="text-slate-400">{s.name}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="relative py-24 px-6">
        <div className="max-w-[1200px] mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-extrabold text-white mb-4">
              Mọi thứ bạn cần cho một giải đấu
            </h2>
            <p className="text-slate-400 text-lg max-w-xl mx-auto">
              Từ thiết lập đội, quản lý vòng bảng đến sơ đồ knockout — tất cả trong một nền tảng.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((f, i) => (
              <div
                key={i}
                className="group p-6 rounded-2xl bg-slate-800/30 border border-white/5 hover:border-white/10 transition-all duration-300 hover:shadow-lg animate-fadeIn"
                style={{ animationDelay: `${i * 80}ms`, animationFillMode: 'both' }}
              >
                <div className={`w-12 h-12 rounded-xl ${f.bg} flex items-center justify-center mb-4 text-white/80`}>
                  {f.icon}
                </div>
                <h3 className="text-lg font-bold text-white mb-2">{f.title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="relative py-24 px-6">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/2 left-0 w-[400px] h-[400px] bg-emerald-500/5 rounded-full blur-[120px]" />
        </div>

        <div className="relative max-w-[1200px] mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-extrabold text-white mb-4">
              Chỉ 3 bước đơn giản
            </h2>
            <p className="text-slate-400 text-lg">
              Bắt đầu giải đấu trong vòng chưa đến 2 phút
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              {
                step: '01',
                title: 'Tạo giải đấu',
                desc: 'Đặt tên, chọn thể thức (vòng bảng, loại trực tiếp, league), nhập danh sách đội.',
                color: 'text-violet-400',
                border: 'border-violet-500/20',
              },
              {
                step: '02',
                title: 'Cập nhật kết quả',
                desc: 'Bấm vào trận đấu, nhập tỉ số. Bảng xếp hạng và nhánh đấu tự động cập nhật.',
                color: 'text-fuchsia-400',
                border: 'border-fuchsia-500/20',
              },
              {
                step: '03',
                title: 'Chia sẻ & theo dõi',
                desc: 'Gửi link cho mọi người. Ai cũng có thể theo dõi kết quả trực tiếp.',
                color: 'text-amber-400',
                border: 'border-amber-500/20',
              },
            ].map((item, i) => (
              <div
                key={i}
                className={`relative p-8 rounded-2xl bg-slate-800/20 border ${item.border} text-center animate-fadeIn`}
                style={{ animationDelay: `${i * 120}ms`, animationFillMode: 'both' }}
              >
                <div className={`text-5xl font-black ${item.color} opacity-20 mb-4`}>{item.step}</div>
                <h3 className="text-xl font-bold text-white mb-3">{item.title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="relative py-24 px-6">
        <div className="max-w-[700px] mx-auto text-center">
          <div className="p-12 rounded-3xl bg-gradient-to-br from-violet-500/10 to-fuchsia-500/10 border border-violet-500/20">
            <Globe className="w-12 h-12 text-violet-400 mx-auto mb-6" />
            <h2 className="text-3xl md:text-4xl font-extrabold text-white mb-4">
              Sẵn sàng bắt đầu?
            </h2>
            <p className="text-slate-400 text-lg mb-8">
              Tạo giải đấu đầu tiên miễn phí ngay hôm nay
            </p>
            <Link
              href="/auth/register"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-2xl bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white font-bold text-lg hover:from-violet-600 hover:to-fuchsia-600 transition-all shadow-2xl shadow-violet-500/25 hover:shadow-violet-500/40 hover:scale-[1.02]"
            >
              Tạo tài khoản miễn phí
              <ArrowRight className="w-5 h-5" />
            </Link>
            <div className="flex items-center justify-center gap-6 mt-6 text-sm text-slate-500">
              <span className="flex items-center gap-1.5"><Check className="w-4 h-4 text-emerald-500" /> Miễn phí</span>
              <span className="flex items-center gap-1.5"><Check className="w-4 h-4 text-emerald-500" /> Không giới hạn</span>
              <span className="flex items-center gap-1.5"><Check className="w-4 h-4 text-emerald-500" /> Không quảng cáo</span>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/5 py-8 px-6">
        <div className="max-w-[1200px] mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2 text-slate-500 text-sm">
            <Trophy className="w-4 h-4" />
            <span>giaidau.io.vn</span>
          </div>
          <p className="text-xs text-slate-600">
            © {new Date().getFullYear()} Giải Đấu. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
