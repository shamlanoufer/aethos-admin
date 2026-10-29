// React entry point. Renders the admin console shell (Dashboard) for every authenticated view and
// swaps to SignIn when the demo is on the sign-in screen; App only picks which top-level screen shows.
// Every screen is reached through the console's own sidebar, so no demo switcher ships with the app.
import React, { useState } from 'react';
import Dashboard from './components/Dashboard';
import SignIn from './components/SignIn';

/** Root component: renders the SignIn screen or the Dashboard shell. */
export default function App() {
  // Session flag; starts signed in so the console is the first screen. Signing out swaps to SignIn, which swaps back on success.
  const [signedIn, setSignedIn] = useState(true);

  return (
    <div className="min-h-screen bg-[#F5F5F4] font-['Inter',sans-serif]">
      {signedIn ? (
        <Dashboard initialNav="Dashboard" onSignOut={() => setSignedIn(false)} />
      ) : (
        <SignIn onSignInSuccess={() => setSignedIn(true)} />
      )}
    </div>
  );
}
