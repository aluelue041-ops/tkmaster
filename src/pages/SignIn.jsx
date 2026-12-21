import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, Eye, EyeOff } from 'lucide-react';

export default function SignIn() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [isLogin, setIsLogin] = useState(searchParams.get('mode') !== 'register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [slowNotice, setSlowNotice] = useState(false);
  const [serverReady, setServerReady] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotMsg, setForgotMsg] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [deviceLockInfo, setDeviceLockInfo] = useState(null);

  const [toastMessage, setToastMessage] = useState('');
  const API = import.meta.env.VITE_API_URL || 'http://localhost:5000';

  // Lightweight ping on page load to wake Render without downloading heavy event payloads
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    fetch(`${API}/api/health`, { signal: controller.signal })
      .then(() => setServerReady(true))
      .catch(() => setServerReady(true))
      .finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [API]);

  const fetchWithTimeoutRetry = async (url, options, timeoutMs = 12000, retries = 1) => {
    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const currentTimeout = attempt === 0 ? timeoutMs : Math.round(timeoutMs * 1.25);
      const timer = setTimeout(() => controller.abort(), currentTimeout);
      try {
        const res = await fetch(url, { ...options, signal: controller.signal });
        clearTimeout(timer);
        return res;
      } catch (err) {
        clearTimeout(timer);
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
        if (err?.name === 'AbortError') {
          throw new Error('Connection timed out on this network. Please check your Wi-Fi or try again.');
        }
        if (err?.message === 'Failed to fetch') {
          throw new Error('Unable to reach server (restarting or blocked on this Wi-Fi). Wait a few seconds and try again.');
        }
        throw err;
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setDeviceLockInfo(null);

    if (!isLogin) {
      // Strong password validation
      const strongRegex = new RegExp("^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[!@#\\$%\\^&\\*])(?=.{8,})");
      if (!strongRegex.test(password)) {
        setError('Password must be at least 8 characters long and contain at least one uppercase letter, one lowercase letter, one number, and one special character.');
        return;
      }
    }

    setLoading(true);
    setSlowNotice(false);
    const slowTimer = setTimeout(() => setSlowNotice(true), 4000);
    
    const endpoint = isLogin ? '/api/auth/login' : '/api/auth/register';
    
    try {
      const res = await fetchWithTimeoutRetry(`${API}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      
      const data = await res.json();
      
      if (!res.ok) {
        if (data.contactAdmin || (data.error && (data.error.includes('+254108441326') || data.error.includes('+254107692553') || data.error.toLowerCase().includes('different device') || data.error.toLowerCase().includes('multi-device')))) {
          setDeviceLockInfo({
            message: data.error,
            whatsappLink: data.whatsappLink || `https://wa.me/254108441326?text=${encodeURIComponent(`Hello Admin, I am trying to log in to my account (${email}) from a different device. Please authorize my device.`)}`
          });
        }
        throw new Error(data.error || 'Something went wrong');
      }
      
      // Save JWT token
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      
      setToastMessage(isLogin ? 'Successfully signed in!' : 'Account created successfully!');
      setTimeout(() => {
        navigate('/account');
      }, 1500);
    } catch (err) {
      setError(err.message);
    } finally {
      clearTimeout(slowTimer);
      setSlowNotice(false);
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    setForgotLoading(true);
    setForgotMsg('');
    try {
      const res = await fetch(`${API}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail })
      });
      const data = await res.json();
      if (res.ok) {
        setForgotMsg('✅ Reset link sent! Check your email inbox.');
      } else {
        setForgotMsg(`❌ ${data.error}`);
      }
    } catch {
      setForgotMsg('❌ Failed to send reset email. Please try again.');
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div className="page auth-page" style={{ paddingBottom: '80px', backgroundColor: 'var(--bg-color)', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <div style={{ backgroundColor: 'white', padding: '16px', display: 'flex', alignItems: 'center', gap: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' }}>
        <button 
          onClick={() => showForgot ? setShowForgot(false) : navigate(-1)}
          style={{ width: '40px', height: '40px', borderRadius: '50%', border: '1px solid #eaeaea', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'white', cursor: 'pointer' }}
        >
          <ChevronLeft size={24} color="#333" />
        </button>
        <h2 style={{ fontSize: '18px', fontWeight: 700 }}>{showForgot ? 'Forgot Password' : isLogin ? 'Sign In' : 'Create Account'}</h2>
      </div>

      <div style={{ flex: 1, padding: '32px 24px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <div style={{ backgroundColor: 'white', padding: '32px', borderRadius: '24px', boxShadow: '0 4px 12px rgba(0,0,0,0.05)' }}>

          {/* Forgot Password View */}
          {showForgot ? (
            <>
              <h1 style={{ fontSize: '22px', fontWeight: 800, marginBottom: '8px', textAlign: 'center' }}>Reset Password</h1>
              <p style={{ color: 'var(--text-secondary)', textAlign: 'center', marginBottom: '28px', fontSize: '14px' }}>Enter your email and we'll send you a reset link.</p>
              <form onSubmit={handleForgotPassword} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', fontWeight: 600, fontSize: '14px' }}>Email</label>
                  <input
                    type="email"
                    value={forgotEmail}
                    onChange={e => setForgotEmail(e.target.value)}
                    required
                    style={{ width: '100%', padding: '12px 16px', borderRadius: '8px', border: '1px solid #ccc', fontSize: '16px', boxSizing: 'border-box' }}
                    placeholder="Enter your email"
                  />
                </div>
                {forgotMsg && (
                  <div style={{ padding: '12px', borderRadius: '8px', fontSize: '14px', textAlign: 'center', backgroundColor: forgotMsg.startsWith('✅') ? '#e8f5e9' : '#ffebee', color: forgotMsg.startsWith('✅') ? '#2e7d32' : '#c62828' }}>
                    {forgotMsg}
                  </div>
                )}
                <button type="submit" className="btn-primary" disabled={forgotLoading} style={{ width: '100%', opacity: forgotLoading ? 0.8 : 1 }}>
                  {forgotLoading ? 'Sending...' : 'Send Reset Link'}
                </button>
              </form>
              <div style={{ marginTop: '20px', textAlign: 'center' }}>
                <button onClick={() => setShowForgot(false)} style={{ background: 'none', border: 'none', color: 'var(--primary-color)', fontWeight: 600, cursor: 'pointer', fontSize: '14px' }}>Back to Sign In</button>
              </div>
            </>
          ) : (
          <>
          <h1 style={{ fontSize: '24px', fontWeight: 800, marginBottom: '8px', textAlign: 'center' }}>
            {isLogin ? 'Welcome Back' : 'Join Us'}
          </h1>
          <p style={{ color: 'var(--text-secondary)', textAlign: 'center', marginBottom: '32px' }}>
            {isLogin ? 'Enter your credentials to continue.' : 'Sign up to get personalized event recommendations.'}
          </p>

          {error && (
            deviceLockInfo ? (
              <div style={{
                backgroundColor: '#fffbeb',
                border: '1.5px solid #f59e0b',
                borderRadius: '16px',
                padding: '20px',
                marginBottom: '24px',
                textAlign: 'center',
                boxShadow: '0 4px 12px rgba(245, 158, 11, 0.12)'
              }}>
                <div style={{ fontSize: '30px', marginBottom: '8px' }}>📱🔒</div>
                <h3 style={{ margin: '0 0 8px', fontSize: '17px', color: '#92400e', fontWeight: 800 }}>Different Device Detected</h3>
                <p style={{ margin: '0 0 16px', fontSize: '14px', color: '#78350f', lineHeight: 1.5 }}>
                  {deviceLockInfo.message}
                </p>
                <a
                  href={deviceLockInfo.whatsappLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '10px',
                    backgroundColor: '#25D366',
                    color: 'white',
                    padding: '14px 20px',
                    borderRadius: '10px',
                    fontWeight: 700,
                    fontSize: '15px',
                    textDecoration: 'none',
                    boxShadow: '0 4px 14px rgba(37, 211, 102, 0.35)',
                    width: '100%',
                    boxSizing: 'border-box'
                  }}
                  onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#20ba5a'}
                  onMouseOut={(e) => e.currentTarget.style.backgroundColor = '#25D366'}
                >
                  <span style={{ fontSize: '20px' }}>💬</span> Contact Admin on WhatsApp (+254108441326)
                </a>
                <a
                  href="https://chat.whatsapp.com/CAtsNr2G49E1OHbPKZAafG?s=cl&p=a&mlu=4&ilr=4&iam=2"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    backgroundColor: '#128C7E',
                    color: 'white',
                    padding: '12px 20px',
                    borderRadius: '10px',
                    fontWeight: 700,
                    fontSize: '14px',
                    textDecoration: 'none',
                    boxShadow: '0 4px 14px rgba(18, 140, 126, 0.3)',
                    width: '100%',
                    boxSizing: 'border-box'
                  }}
                  onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#0e6d62'}
                  onMouseOut={(e) => e.currentTarget.style.backgroundColor = '#128C7E'}
                >
                  <span style={{ fontSize: '18px' }}>👥</span> Join Official WhatsApp Group
                </a>
              </div>
            ) : (
              <div style={{ backgroundColor: '#ffebee', color: '#c62828', padding: '12px', borderRadius: '8px', marginBottom: '24px', fontSize: '14px', textAlign: 'center' }}>
                {error}
              </div>
            )
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: 600, fontSize: '14px' }}>Email</label>
              <input 
                type="email" 
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                style={{ width: '100%', padding: '12px 16px', borderRadius: '8px', border: '1px solid #ccc', fontSize: '16px' }}
                placeholder="Enter your email"
              />
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <label style={{ fontWeight: 600, fontSize: '14px' }}>Password</label>
                {isLogin && (
                  <button type="button" onClick={() => setShowForgot(true)} style={{ background: 'none', border: 'none', color: 'var(--primary-color)', fontSize: '13px', fontWeight: 600, cursor: 'pointer', padding: 0 }}>Forgot password?</button>
                )}
              </div>
              <div style={{ position: 'relative' }}>
                <input 
                  type={showPassword ? "text" : "password"} 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  style={{ width: '100%', padding: '12px 40px 12px 16px', borderRadius: '8px', border: '1px solid #ccc', fontSize: '16px', boxSizing: 'border-box' }}
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}
                >
                  {showPassword ? <EyeOff size={20} color="#666" /> : <Eye size={20} color="#666" />}
                </button>
              </div>
            </div>

            <button 
              type="submit" 
              className="btn-primary" 
              disabled={loading}
              style={{ marginTop: '16px', width: '100%', opacity: loading ? 0.8 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}
            >
              {loading && (
                <span style={{
                  width: '18px', height: '18px', border: '2px solid rgba(255,255,255,0.4)',
                  borderTop: '2px solid white', borderRadius: '50%',
                  display: 'inline-block', animation: 'spin 0.8s linear infinite'
                }} />
              )}
              {loading ? (isLogin ? 'Signing In...' : 'Creating Account...') : (isLogin ? 'Sign In' : 'Sign Up')}
            </button>
            {loading && slowNotice && (
              <p style={{ textAlign: 'center', fontSize: '12px', color: '#666', marginTop: '8px' }}>
                ⏳ Still connecting — your Wi-Fi or server cold start is taking a bit longer...
              </p>
            )}
            {!serverReady && (
              <p style={{ textAlign: 'center', fontSize: '12px', color: '#aaa', marginTop: '8px' }}>⏳ Waking up server, first load may take ~30s...
              </p>
            )}
          </form>

          <div style={{ marginTop: '24px', textAlign: 'center' }}>
              <span style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
                {isLogin ? "Don't have an account? " : "Already have an account? "}
              </span>
              <button 
                onClick={() => setIsLogin(!isLogin)} 
                style={{ background: 'none', border: 'none', color: 'var(--primary-color)', fontWeight: 600, cursor: 'pointer', fontSize: '14px' }}
              >
                {isLogin ? 'Create one' : 'Sign in'}
              </button>
            </div>

            <div style={{ marginTop: '24px', paddingTop: '16px', borderTop: '1px solid #f0f0f0', display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' }}>
              <a
                href="https://wa.me/254108441326?text=Hello%20Admin,%20I%20need%20assistance%20with%20my%20Ticketmaster%20account."
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  color: '#128c7e',
                  fontSize: '13px',
                  fontWeight: 600,
                  textDecoration: 'none'
                }}
              >
                <span>💬</span> Need help? Chat with Admin on WhatsApp (+254108441326)
              </a>
              <a
                href="https://chat.whatsapp.com/CAtsNr2G49E1OHbPKZAafG?s=cl&p=a&mlu=4&ilr=4&iam=2"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  color: '#026cdf',
                  fontSize: '12px',
                  fontWeight: 600,
                  textDecoration: 'none'
                }}
              >
                <span>👥</span> Join Official WhatsApp Community Group
              </a>
            </div>
          </>
          )}
        </div>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div style={{
          position: 'fixed',
          top: '24px',
          left: '50%',
          transform: 'translateX(-50%)',
          backgroundColor: '#323232',
          color: 'white',
          padding: '12px 24px',
          borderRadius: '24px',
          fontSize: '14px',
          fontWeight: 500,
          zIndex: 1000,
          boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
          animation: 'fadeIn 0.3s'
        }}>
          {toastMessage}
        </div>
      )}
    </div>
  );
}
