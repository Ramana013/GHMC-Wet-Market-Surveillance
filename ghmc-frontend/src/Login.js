import React, { useState } from 'react';
import axios from 'axios';
import logoPwa from './images/pwa-512x512.png';

// These lists MUST exactly match the names in your REDCap / Kobo data
const SUPERVISORS = ["Mohammed Nazeem", "K. Murali Mohan", "V. Kranthi Kumar", "Other"];
const ENUMERATORS = [
  "nagaraju1234", "sirishareindia", "mounika_shareindia", "mohdsiraj",
  "haadi_uddin20", "manish_india", "kaajpash", "oyemahira00", "bhavani5566",
  "rathalavathsanthosh", "priyashareindia", "esther_india", "sujithshareindia",
  "azeemuddin", "ranjith123", "sampath06", "sai_ganesh", "bharath13", "Other"
];
const MANAGERS = [
  "GHMC - R V KARNAN",
  "GHMC - N. RAVI KIRAN",
  "GHMC - Dr. AMAR SINGH NAIK",
  "GHMC - Dr. ABDUL WAHIL",
  "GHMC - Dr. NISHITHA",
  "ShareIndia - Dr Ramesh Reddy Allam",
  "ShareIndia - Dr Yeswanth Naidu",
  "ShareIndia - Bhaskar Tiwary",
  "ShareIndia - Dr. Upendar Kasam",
  "Other",
];

const MOBILE_REGEX = /^[6-9]\d{9}$/;

function Login({ onLoginSuccess }) {
  const [mode, setMode] = useState('login');       // 'login' | 'register'
  const [username, setUsername] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [password, setPassword] = useState('');

  // Registration States
  const [role, setRole] = useState('SUPERVISOR'); // Default to supervisor
  const [displayName, setDisplayName] = useState('');
  const [otherName, setOtherName] = useState(''); // If they select "Other"

  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true); setError(''); setMsg('');
    try {
      const res = await axios.post('/api/auth/login/', { username, password });

      localStorage.setItem('authToken', res.data.token);
      localStorage.setItem('userRole', res.data.role || 'ENUMERATOR');
      localStorage.setItem('displayName', res.data.display_name || username);
      localStorage.setItem('isSuperuser', res.data.is_superuser ? 'true' : 'false');

      onLoginSuccess();
    } catch (err) {
      console.log("Login Error Response:", err.response?.data);

      if (err.response?.status === 403 || err.response?.data?.error === 'Pending Approval') {
        setError('Your account is pending approval. Please wait for a Manager to approve your registration.');
      } else {
        setError('Invalid username or password. Please try again.');
      }
    } finally { setLoading(false); }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setLoading(true); setError(''); setMsg('');

    // Strict Indian mobile validation (10 digits, starts 6-9, no spaces)
    const cleanMobile = mobileNumber.replace(/\D/g, '');
    if (!MOBILE_REGEX.test(cleanMobile)) {
      setError('Enter a valid 10-digit Indian mobile number starting with 6-9 (no spaces).');
      setLoading(false);
      return;
    }

    // Determine the final display name based on role and dropdown
    let finalDisplayName = username;
    if (['MANAGER', 'SUPERVISOR', 'ENUMERATOR'].includes(role)) {
      finalDisplayName = displayName === 'Other' ? otherName : displayName;
    }

    if (['MANAGER', 'SUPERVISOR', 'ENUMERATOR'].includes(role) && !finalDisplayName) {
      setError('Please select or enter your name.');
      setLoading(false);
      return;
    }

    try {
      await axios.post('/api/auth/register/', {
        username,
        email,
        password,
        role,
        display_name: finalDisplayName,
        mobile_number: cleanMobile,
      });
      setMsg('Registered! Wait for admin approval, then log in.');
      setMode('login');
      setPassword('');
      setMobileNumber('');
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed.');
    } finally { setLoading(false); }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#0f172a' }}>
      <div style={{ backgroundColor: 'white', padding: '20px 24px', borderRadius: '12px', width: '100%', maxWidth: '420px' }}>
        <div style={{ textAlign: 'center', marginBottom: '20px' }}>
          <img src={logoPwa} alt="logo" style={{ height: '60px' }} />
          <h2 style={{ margin: '10px 0 0', color: '#0f172a' }}>
            {mode === 'login' ? 'PROJECT SOHAM' : 'Create Account'}
          </h2>
          <p style={{ margin: 0, color: '#64748b', fontSize: '13px' }}>
            {mode === 'login' ? 'Sign in to continue' : 'Register (manager will be approved by admin)'}
          </p>
        </div>

        {error && <div style={{ background: '#fee2e2', color: '#ef4444', padding: '10px', borderRadius: '6px', marginBottom: '15px', fontSize: '13px' }}>{error}</div>}
        {msg   && <div style={{ background: '#dcfce7', color: '#166534', padding: '10px', borderRadius: '6px', marginBottom: '15px', fontSize: '13px' }}>{msg}</div>}

        <form onSubmit={mode === 'login' ? handleLogin : handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <label>Username
            <input value={username} onChange={e => setUsername(e.target.value)} required
                   style={{ width: '100%', padding: '10px', marginTop: '4px', borderRadius: '6px', border: '1px solid #cbd5e1' }} />
          </label>

          {mode === 'register' && (
            <>
              <label>Email
                <input type="email" value={email} onChange={e => setEmail(e.target.value)} required
                       style={{ width: '100%', padding: '10px', marginTop: '4px', borderRadius: '6px', border: '1px solid #cbd5e1' }} />
              </label>

              {/* Mobile Number (10 digits, starts 6-9, digits only) */}
              <label>Mobile Number
                <input
                  type="tel"
                  value={mobileNumber}
                  onChange={e => setMobileNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  required
                  placeholder="10-digit number (starts with 6-9)"
                  maxLength={10}
                  inputMode="numeric"
                  pattern="[6-9][0-9]{9}"
                  title="10-digit Indian mobile number starting with 6-9"
                  style={{ width: '100%', padding: '10px', marginTop: '4px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                />
              </label>

              <label>Role
                <select value={role} onChange={e => { setRole(e.target.value); setDisplayName(''); setOtherName(''); }}
                        style={{ width: '100%', padding: '10px', marginTop: '4px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                  <option value="SUPERVISOR">Supervisor</option>
                  <option value="ENUMERATOR">Enumerator</option>
                  <option value="MANAGER">Manager</option>
                </select>
              </label>

              {/* Show name dropdown ONLY if Supervisor or Enumerator */}
              {['MANAGER', 'SUPERVISOR', 'ENUMERATOR'].includes(role) && (
                  <label>Select Your Name
                    <select
                      value={displayName}
                      onChange={e => setDisplayName(e.target.value)}
                      required
                      style={{ width: '100%', padding: '10px', marginTop: '4px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                    >
                      <option value="">-- Select your name --</option>
                      {role === 'MANAGER' && MANAGERS.map(m => <option key={m} value={m}>{m}</option>)}
                      {role === 'SUPERVISOR' && SUPERVISORS.map(s => <option key={s} value={s}>{s}</option>)}
                      {role === 'ENUMERATOR' && ENUMERATORS.map(en => <option key={en} value={en}>{en}</option>)}
                    </select>
                  </label>
                )}

              {/* Show text input if they select "Other" */}
              {displayName === 'Other' && (
                <label>Type your exact name
                  <input value={otherName} onChange={e => setOtherName(e.target.value)} required
                         style={{ width: '100%', padding: '10px', marginTop: '4px', borderRadius: '6px', border: '1px solid #cbd5e1' }} />
                </label>
              )}
            </>
          )}

          <label>Password
            <div style={{ position: 'relative', marginTop: '4px' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '10px 40px 10px 10px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '14px'
                }}
              />
              <span
                onClick={() => setShowPassword(!showPassword)}
                style={{
                  position: 'absolute',
                  right: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  cursor: 'pointer',
                  color: '#64748b',
                  fontSize: '16px',
                  userSelect: 'none',
                  display: 'flex',
                  alignItems: 'center'
                }}
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? '🙈' : '👁️'}
              </span>
            </div>
          </label>

          <button type="submit" disabled={loading}
                  style={{ padding: '12px', background: loading ? '#94a3b8' : (mode === 'login' ? '#2563eb' : '#10b981'),
                           color: 'white', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: loading ? 'not-allowed' : 'pointer' }}>
            {loading ? 'Please wait…' : (mode === 'login' ? 'Sign In' : 'Register')}
          </button>
        </form>

        <div style={{ textAlign: 'center', marginTop: '15px', fontSize: '13px', color: '#64748b' }}>
          {mode === 'login' ? (
            <>No account? <span onClick={() => { setMode('register'); setError(''); setMsg(''); }} style={{ color: '#2563eb', cursor: 'pointer', fontWeight: 'bold' }}>Register</span></>
          ) : (
            <>Have an account? <span onClick={() => { setMode('login'); setError(''); setMsg(''); }} style={{ color: '#2563eb', cursor: 'pointer', fontWeight: 'bold' }}>Log in</span></>
          )}
        </div>
      </div>
    </div>
  );
}

export default Login;