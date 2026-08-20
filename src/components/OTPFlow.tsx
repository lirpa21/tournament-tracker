'use client';

import { useState, useRef, useEffect } from 'react';
import { Mail, KeyRound, Lock, ArrowRight, Loader2, AlertCircle, CheckCircle } from 'lucide-react';
import { sendOTP, verifyOTP, setPassword } from '@/lib/auth';
import { authFetch } from '@/lib/authFetch';

type Step = 'email' | 'otp' | 'password';
const STEPS: Step[] = ['email', 'otp', 'password'];

interface OTPFlowProps {
  mode: 'register' | 'forgot';
  onComplete: () => void;
}

export default function OTPFlow({ mode, onComplete }: OTPFlowProps) {
  const [step, setStep] = useState<Step>('email');
  const [prevStep, setPrevStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [password, setPasswordVal] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);
  const contentRef = useRef<HTMLDivElement>(null);

  const title = mode === 'register' ? 'Đăng Ký Tài Khoản' : 'Quên Mật Khẩu';
  const subtitle = mode === 'register'
    ? 'Tạo tài khoản để quản lý giải đấu'
    : 'Đặt lại mật khẩu của bạn';

  const currentIdx = STEPS.indexOf(step);
  const prevIdx = STEPS.indexOf(prevStep);

  const goToStep = (newStep: Step) => {
    setPrevStep(step);
    // Small delay for the exit animation
    setTimeout(() => {
      setStep(newStep);
    }, 200);
  };

  // Step 1: Send OTP
  const handleSendOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await sendOTP(email);
      setSuccess('Mã xác nhận đã được gửi đến email của bạn!');
      goToStep('otp');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể gửi mã xác nhận';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Verify OTP
  const handleVerifyOTP = async () => {
    const code = otp.join('');
    if (code.length < 6) return;

    setError('');
    setLoading(true);
    try {
      const verified = await verifyOTP(email, code);
      if (verified) {
        setSuccess('Xác nhận thành công!');
        goToStep('password');
      }
    } catch {
      setError('Mã không đúng. Vui lòng nhập lại.');
      setOtp(['', '', '', '', '', '']);
      otpRefs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };

  // Step 3: Set password
  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      setError('Mật khẩu phải có ít nhất 6 ký tự');
      return;
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp');
      return;
    }

    setError('');
    setLoading(true);
    try {
      await setPassword(password);
      setSuccess(mode === 'register' ? 'Tạo tài khoản thành công!' : 'Đặt lại mật khẩu thành công!');
      // Notify admin of new registration (fire-and-forget)
      if (mode === 'register') {
        authFetch('/api/email/admin-notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'new_user', email }),
        }).catch(() => {}); // Silent fail — don't block user flow
      }
      setTimeout(() => onComplete(), 1000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi đặt mật khẩu';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  // OTP input handling
  const handleOtpChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const newOtp = [...otp];
    newOtp[index] = value.slice(-1);
    setOtp(newOtp);
    setError('');

    if (value && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    const newOtp = [...otp];
    for (let i = 0; i < pasted.length; i++) {
      newOtp[i] = pasted[i];
    }
    setOtp(newOtp);
    if (pasted.length === 6) {
      otpRefs.current[5]?.focus();
    }
  };

  // Auto-submit when all 6 digits entered
  useEffect(() => {
    if (step === 'otp' && otp.every(d => d !== '')) {
      handleVerifyOTP();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otp, step]);

  // Focus first OTP input
  useEffect(() => {
    if (step === 'otp') {
      setTimeout(() => otpRefs.current[0]?.focus(), 500);
    }
  }, [step]);

  // Determine slide direction
  const slideDirection = currentIdx >= prevIdx ? 'left' : 'right';

  // Step indicator with animated progress bar
  const stepIndicator = (
    <div className="flex items-center justify-center gap-0 mb-8">
      {STEPS.map((s, i) => {
        const isActive = i === currentIdx;
        const isCompleted = i < currentIdx;

        return (
          <div key={s} className="flex items-center">
            {/* Circle */}
            <div
              className={`
                w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold
                transition-all duration-500 ease-out relative z-10
                ${isActive
                  ? 'bg-violet-500 text-white scale-110 shadow-lg shadow-violet-500/30'
                  : isCompleted
                  ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20'
                  : 'bg-white/10 text-slate-500'
                }
              `}
            >
              {isCompleted ? (
                <CheckCircle className="w-4 h-4" />
              ) : (
                i + 1
              )}
            </div>

            {/* Connector line */}
            {i < 2 && (
              <div className="w-12 h-1 mx-1 rounded-full bg-white/10 overflow-hidden relative">
                <div
                  className="absolute inset-y-0 left-0 rounded-full transition-all duration-700 ease-out"
                  style={{
                    width: isCompleted ? '100%' : isActive && i < currentIdx ? '100%' : '0%',
                    background: isCompleted
                      ? 'linear-gradient(90deg, #10b981, #10b981)'
                      : 'linear-gradient(90deg, #8b5cf6, #a78bfa)',
                  }}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="w-full max-w-md">
      <div className="text-center mb-6">
        <div className="text-5xl mb-3">🔐</div>
        <h2 className="text-2xl font-bold text-white mb-1">{title}</h2>
        <p className="text-sm text-slate-400">{subtitle}</p>
      </div>

      {stepIndicator}

      <div className="bg-slate-800/50 border border-white/5 rounded-2xl p-8 backdrop-blur-sm overflow-hidden">
        {/* Error / Success messages */}
        {error && (
          <div className="flex items-center gap-2 px-4 py-3 mb-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm animate-fadeIn">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}
        {success && (
          <div className="flex items-center gap-2 px-4 py-3 mb-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm animate-fadeIn">
            <CheckCircle className="w-4 h-4 shrink-0" />
            {success}
          </div>
        )}

        {/* Animated content container */}
        <div ref={contentRef} className="relative">
          <div
            key={step}
            className={`${slideDirection === 'left' ? 'animate-slideInLeft' : 'animate-slideInRight'}`}
          >
            {/* Step 1: Email */}
            {step === 'email' && (
              <form onSubmit={handleSendOTP} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">Email</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="email@example.com"
                      required
                      className="w-full pl-11 pr-4 py-3 bg-slate-900/50 border border-white/10 rounded-xl text-white placeholder-slate-500 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none transition-all"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white font-semibold hover:from-violet-600 hover:to-fuchsia-600 transition-all shadow-lg shadow-violet-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <ArrowRight className="w-5 h-5" />}
                  Gửi mã xác nhận
                </button>
              </form>
            )}

            {/* Step 2: OTP */}
            {step === 'otp' && (
              <div className="space-y-4">
                <div className="text-center">
                  <KeyRound className="w-10 h-10 text-violet-400 mx-auto mb-3" />
                  <p className="text-sm text-slate-400">
                    Nhập mã 6 số đã gửi đến <span className="text-white font-medium">{email}</span>
                  </p>
                </div>
                <div className="flex justify-center gap-2" onPaste={handleOtpPaste}>
                  {otp.map((digit, i) => (
                    <input
                      key={i}
                      ref={el => { otpRefs.current[i] = el; }}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={digit}
                      onChange={e => handleOtpChange(i, e.target.value)}
                      onKeyDown={e => handleOtpKeyDown(i, e)}
                      className="w-12 h-14 text-center text-xl font-bold bg-slate-900/50 border border-white/10 rounded-xl text-white focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none transition-all"
                    />
                  ))}
                </div>
                {loading && (
                  <div className="flex justify-center">
                    <Loader2 className="w-6 h-6 text-violet-400 animate-spin" />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => { goToStep('email'); setOtp(['', '', '', '', '', '']); setError(''); setSuccess(''); }}
                  className="w-full text-center text-sm text-slate-500 hover:text-slate-300 transition-colors"
                >
                  ← Gửi lại mã xác nhận
                </button>
              </div>
            )}

            {/* Step 3: Password */}
            {step === 'password' && (
              <form onSubmit={handleSetPassword} className="space-y-4">
                <div className="text-center mb-2">
                  <Lock className="w-10 h-10 text-emerald-400 mx-auto mb-2" />
                  <p className="text-sm text-slate-400">
                    {mode === 'register' ? 'Đặt mật khẩu cho tài khoản' : 'Nhập mật khẩu mới'}
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">Mật khẩu</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                    <input
                      type="password"
                      value={password}
                      onChange={e => setPasswordVal(e.target.value)}
                      placeholder="Tối thiểu 6 ký tự"
                      required
                      minLength={6}
                      className="w-full pl-11 pr-4 py-3 bg-slate-900/50 border border-white/10 rounded-xl text-white placeholder-slate-500 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none transition-all"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">Xác nhận mật khẩu</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={e => setConfirmPassword(e.target.value)}
                      placeholder="Nhập lại mật khẩu"
                      required
                      minLength={6}
                      className="w-full pl-11 pr-4 py-3 bg-slate-900/50 border border-white/10 rounded-xl text-white placeholder-slate-500 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none transition-all"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-semibold hover:from-emerald-600 hover:to-teal-600 transition-all shadow-lg shadow-emerald-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle className="w-5 h-5" />}
                  {mode === 'register' ? 'Tạo tài khoản' : 'Đặt mật khẩu mới'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
