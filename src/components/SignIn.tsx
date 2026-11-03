// Sign-in screen of the Aethos admin console mock: App.tsx renders it instead of the Dashboard shell when the
// session is signed out, and passes onSignInSuccess so an accepted attempt flips the app back to the dashboard.
// MOCK AUTH ONLY - any non-empty email plus any non-empty password "succeeds" after a 600ms timer. There is no
// credential check, no token and no session storage, so this gate provides no real security of any kind.
import React, { useState } from 'react';
import { Eye, EyeOff, Shield, Loader2, AlertCircle } from 'lucide-react';
import { OPERATOR } from './operator';

// ------------------------------------------------------------------ component contract

interface SignInProps {
  /** Fires when the mock check passes or from the demo shortcut; App then mounts the Dashboard shell instead of this screen. */
  onSignInSuccess: () => void;
}

export default function SignIn({ onSignInSuccess }: SignInProps) {
  // ------------------------------------------------------------------ form state

  // Both fields ship pre-filled so a single click clears the mock check during demos - with the same
  // identity every audit row is written under, so signing in and signing out name one operator.
  const [emailOrUsername, setEmailOrUsername] = useState<string>(OPERATOR.email);
  const [password, setPassword] = useState('password');
  const [showPassword, setShowPassword] = useState(false);
  // Toggled by the checkbox but never read: no session or cookie is persisted anywhere in this mock.
  const [rememberMe, setRememberMe] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  // Doubles as the error and the notice channel; editing a field does not clear it, only the demo toggle below does.
  const [error, setError] = useState<string | null>(null);

  // ------------------------------------------------------------------ submit: mock credential check

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    // Simulate authentication
    // Fixed 600ms delay standing in for a round trip, with no cleanup: the closure still runs if the screen
    // unmounts first, its state writes then simply land on nothing.
    setTimeout(() => {
      setIsLoading(false);
      // The gate is a presence test, not a credential match: the username is trimmed first, the password is not.
      // Valid if emailOrUsername has input
      if (emailOrUsername.trim().length > 0 && password.length > 0) {
        onSignInSuccess();
      } else {
        setError('Invalid credentials, please try again.');
      }
    }, 600);
  };

  // ------------------------------------------------------------------ render: two fixed-size panels
  // App boots on 'dashboard', so this screen surfaces only after a sign-out or via the demo view pill in App.tsx.

  return (
    <div className="min-h-screen bg-[#F5F5F4] font-['Inter',sans-serif] flex flex-col items-center justify-center p-3 sm:p-6 md:p-8">
      {/* 
        Main Card Container
        Dimensions: Each panel is exactly W: 514.78px, H: 728.25px (Total desktop layout W: 1029.56px, H: 728.25px)
      */}
      <div 
        className="w-full max-w-[1029.56px] min-h-[728.25px] md:h-[728.25px] bg-white rounded-2xl md:rounded-[24px] shadow-[0_20px_60px_-15px_rgba(0,0,0,0.07),0_2px_8px_rgba(0,0,0,0.04)] overflow-hidden flex flex-col md:flex-row"
      >
        
        {/* ------------------------------------------------------------------ branding panel: purely decorative, holds no state */}
        {/* Left Column (Brand & Pitch) - W: 514.78px, H: 728.25px */}
        <div 
          className="relative bg-[#094777] text-white w-full md:w-[514.78px] h-auto md:h-[728.25px] p-8 sm:p-10 md:p-12 lg:px-12 lg:py-12 flex flex-col justify-between overflow-hidden select-none shrink-0"
        >
          {/* Exact geometric concentric circles matching Figma design */}
          {/* The viewBox repeats the panel's Figma size, and preserveAspectRatio="none" lets the circles stretch with the column. */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            <svg
              className="absolute inset-0 w-full h-full"
              viewBox="0 0 514.78 728.25"
              preserveAspectRatio="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              {/* Base background */}
              <rect width="514.78" height="728.25" fill="#094777" />

              {/* Circle 1 - Outer curved tone */}
              <circle
                cx="436.5"
                cy="624"
                r="404"
                fill="#114d7b"
              />

              {/* Circle 2 - Inner curved tone */}
              <circle
                cx="500"
                cy="628"
                r="311"
                fill="#1d5682"
              />
            </svg>
          </div>

          {/* Top Wordmark */}
          <div className="relative z-10 flex items-center gap-3">
            <div className="w-5 h-5 rounded-full bg-[#f49320] shadow-[0_2px_8px_rgba(244,147,32,0.35)] shrink-0" />
            <span className="text-xl font-bold tracking-tight text-white font-['Inter',sans-serif]">
              Aéthos
            </span>
          </div>

          {/* Middle Pitch */}
          <div className="relative z-10 my-12 md:my-auto">
            <h1 className="text-3xl sm:text-4xl lg:text-[38px] font-bold text-white tracking-tight leading-[1.2]">
              Welcome back to<br />
              your shop, all in one<br />
              place.
            </h1>
            <p className="mt-5 text-[#9abdd6] text-sm sm:text-base leading-relaxed max-w-sm font-normal">
              Manage your store, track orders, and keep your products organized.
            </p>
          </div>

          {/* Bottom Security & Guarantee Strip */}
          {/* Static marketing figures copied from the design; nothing on this screen encrypts or transmits. */}
          <div className="relative z-10 border-t border-white/20 pt-6 mt-8 md:mt-0">
            <div className="grid grid-cols-3 gap-3 sm:gap-4">
              <div>
                <div className="text-sm font-bold text-white tracking-tight">
                  256-bit
                </div>
                <div className="text-xs text-[#9abdd6] mt-0.5 leading-snug">
                  Encrypted checkout
                </div>
              </div>
              <div>
                <div className="text-sm font-bold text-white tracking-tight">
                  PayHere
                </div>
                <div className="text-xs text-[#9abdd6] mt-0.5 leading-snug">
                  Secure payments
                </div>
              </div>
              <div>
                <div className="text-sm font-bold text-white tracking-tight">
                  24/7
                </div>
                <div className="text-xs text-[#9abdd6] mt-0.5 leading-snug">
                  Order support
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ------------------------------------------------------------------ credential panel: the only interactive half */}
        {/* Right Column (Sign in Form) - W: 514.78px, H: 728.25px */}
        <div 
          className="bg-white w-full md:w-[514.78px] h-auto md:h-[728.25px] p-8 sm:p-10 md:p-12 lg:px-14 lg:py-12 flex flex-col justify-between shrink-0"
        >
          <div className="max-w-[360px] w-full mx-auto md:mx-0 my-auto">
            {/* Header */}
            <div className="mb-6">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-800 mb-1.5 font-['Inter',sans-serif]">
                ACCOUNT
              </span>
              <h2 className="text-3xl sm:text-[32px] font-bold text-slate-900 tracking-tight leading-none mb-2 font-['Inter',sans-serif]">
                Sign in
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Enter your details to access your account.
              </p>
            </div>

            {/* One shared banner: it flags submit failures and the forgot-password notice alike, and while set it tints both inputs. */}
            {/* Error Banner matching image_e813cb3f.png */}
            {error && (
              <div className="mb-5 relative flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-[#fef2f2] overflow-hidden border border-red-100/50">
                {/* Left vertical red accent pill */}
                <div className="absolute left-0 top-1.5 bottom-1.5 w-[3.5px] bg-[#f05454] rounded-r-full" />
                
                {/* Alert icon */}
                <AlertCircle className="w-4 h-4 text-[#e04f4f] shrink-0 ml-1.5" strokeWidth={1.8} />
                
                {/* Error message text */}
                <span className="text-[13px] text-[#e04f4f] font-normal leading-tight">
                  {error}
                </span>
              </div>
            )}

            {/* ------------------------------------------------------------------ credential fields */}
            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Email or username */}
              <div>
                <label
                  htmlFor="emailOrUsername"
                  className="block text-xs font-semibold text-slate-800 mb-1.5"
                >
                  Email or username
                </label>
                <input
                  id="emailOrUsername"
                  type="text"
                  value={emailOrUsername}
                  onChange={(e) => setEmailOrUsername(e.target.value)}
                  placeholder="you@example.com"
                  className={`w-full px-3.5 py-2.5 rounded-lg bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-all ${
                    error
                      ? 'border border-[#fca5a5] focus:border-[#ef4444] focus:ring-2 focus:ring-[#ef4444]/15'
                      : 'border border-slate-200 focus:border-[#094777] focus:ring-2 focus:ring-[#094777]/20'
                  }`}
                />
              </div>

              {/* Password */}
              <div>
                <label
                  htmlFor="password"
                  className="block text-xs font-semibold text-slate-800 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className={`w-full px-3.5 py-2.5 pr-10 rounded-lg bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-all ${
                      error
                        ? 'border border-[#fca5a5] focus:border-[#ef4444] focus:ring-2 focus:ring-[#ef4444]/15'
                        : 'border border-slate-200 focus:border-[#094777] focus:ring-2 focus:ring-[#094777]/20'
                    }`}
                  />
                  {/* type="button" keeps the reveal toggle from submitting the form and firing the mock check */}
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors p-1 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" strokeWidth={1.75} />
                    ) : (
                      <Eye className="w-4 h-4" strokeWidth={1.75} />
                    )}
                  </button>
                </div>
              </div>

              {/* No reset service sits behind this link; it only writes the notice into the banner above */}
              {/* Options Row: Forgot password? on Left, Remember me on Right */}
              <div className="flex items-center justify-between pt-1 pb-1">
                <button
                  type="button"
                  onClick={() => setError('A password reset link has been sent to your registered email.')}
                  className="text-xs font-semibold text-[#094777] hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
                <div className="flex items-center gap-2">
                  <input
                    id="rememberMe"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-[#094777] focus:ring-[#094777]/30 focus:ring-offset-0 cursor-pointer accent-[#094777]"
                  />
                  <label
                    htmlFor="rememberMe"
                    className="text-xs text-slate-600 font-medium cursor-pointer select-none"
                  >
                    Remember me
                  </label>
                </div>
              </div>

              {/* Submit Button */}
              {/* Blocked while the fake round trip runs, so two attempts cannot overlap and both call the callback */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 px-4 rounded-lg bg-[#094777] hover:bg-[#07395f] active:bg-[#052b47] text-white text-sm font-semibold tracking-normal transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  'Sign in'
                )}
              </button>
            </form>

            {/* ------------------------------------------------------------------ demo-only controls and footer */}
            {/* Quick Actions */}
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
              {/* Present so a reviewer can force the error banner's markup without failing the mock check */}
              <button
                type="button"
                onClick={() => setError(error ? null : 'Invalid credentials, please try again.')}
                className="hover:text-slate-600 underline cursor-pointer"
              >
                {error ? 'Clear error' : 'Show error state'}
              </button>
              {/* Enters the shell directly, bypassing both the field guard and the 600ms delay */}
              <button
                type="button"
                onClick={onSignInSuccess}
                className="text-[#094777] font-semibold hover:underline cursor-pointer"
              >
                Direct to Dashboard →
              </button>
            </div>
          </div>

          {/* Security guarantee footer */}
          <div className="mt-10 sm:mt-12 flex items-center justify-center gap-1.5 text-[11px] sm:text-xs text-slate-400 select-none">
            <Shield className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={1.5} />
            <span>Your information is protected and never shared.</span>
          </div>
        </div>

      </div>
    </div>
  );
}
