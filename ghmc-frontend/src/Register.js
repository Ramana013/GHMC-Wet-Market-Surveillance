import React, { useState } from 'react';
import axios from 'axios';
import logoPwa from './images/pwa-512x512.png';

const SUPERVISORS = ["Mohammed Nazeem", "K. Murali Mohan", "V. Kranthi Kumar", "Other"];
const ENUMERATORS = ["nagaraju1234", "sirishareindia", "mounika_shareindia", "mohdsiraj", "haadi_uddin20", "manish_india", "kaajpash", "oyemahira00", "bhavani5566", "rathalavathsanthosh", "priyashareindia", "esther_india", "sujithshareindia", "azeemuddin", "ranjith123", "sampath06", "sai_ganesh", "bharath13", "Other"];

const MOBILE_REGEX = /^[6-9]\d{9}$/;

function Register({ onRegisterSuccess }) {
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    mobile_number: '',
    password: '',
    role: 'ENUMERATOR',
    display_name: ''
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    // For mobile: strip spaces and non-digits so only digits can be typed
    if (name === 'mobile_number') {
      setFormData({ ...formData, mobile_number: value.replace(/\D/g, '').slice(0, 10) });
    } else {
      setFormData({ ...formData, [name]: value });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    const cleanMobile = formData.mobile_number.replace(/\s+/g, '');

    if (!MOBILE_REGEX.test(cleanMobile)) {
      setError('Enter a valid 10-digit Indian mobile number starting with 6-9 (no spaces).');
      setLoading(false);
      return;
    }

    try {
      await axios.post('/api/auth/register/', {
        ...formData,
        mobile_number: cleanMobile,
      });
      setSuccess('Registration successful! Please wait for Admin approval before logging in.');
      setLoading(false);

      setTimeout(() => {
        if (onRegisterSuccess) onRegisterSuccess();
      }, 3000);

    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed. Username might already exist.');
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#0f172a', padding: '20px' }}>
      <div style={{ backgroundColor: 'white', padding: '40px', borderRadius: '12px', boxShadow: '0 10px 25px rgba(0,0,0,0.5)', width: '100%', maxWidth: '500px' }}>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '20px' }}>
          <img src={logoPwa} alt="Project Soham Logo" style={{ height: '50px', width: 'auto', objectFit: 'contain', marginBottom: '10px' }} />
          <h2 style={{ margin: 0, color: '#0f172a', fontSize: '22px', fontWeight: 'bold' }}>Create an Account</h2>
          <p style={{ margin: '5px 0 0 0', color: '#64748b', fontSize: '13px' }}>Request access to the dashboard</p>
        </div>

        {error && <div style={{ backgroundColor: '#fee2e2', color: '#ef4444', padding: '10px', borderRadius: '6px', fontSize: '13px', marginBottom: '15px', textAlign: 'center', fontWeight: 'bold' }}>{error}</div>}
        {success && <div style={{ backgroundColor: '#dcfce7', color: '#10b981', padding: '10px', borderRadius: '6px', fontSize: '13px', marginBottom: '15px', textAlign: 'center', fontWeight: 'bold' }}>{success}</div>}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>

          <div>
            <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#64748b', display: 'block', marginBottom: '4px' }}>Username</label>
            <input type="text" name="username" required onChange={handleChange} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' }} />
          </div>

          <div>
            <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#64748b', display: 'block', marginBottom: '4px' }}>Email</label>
            <input type="email" name="email" required onChange={handleChange} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' }} />
          </div>

          <div>
            <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#64748b', display: 'block', marginBottom: '4px' }}>Mobile Number</label>
            <input
              type="tel"
              name="mobile_number"
              required
              value={formData.mobile_number}
              onChange={handleChange}
              placeholder="10-digit number (starts with 6-9)"
              maxLength={10}
              inputMode="numeric"
              pattern="[6-9][0-9]{9}"
              title="10-digit Indian mobile number starting with 6-9"
              style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' }}
            />
          </div>

          <div>
            <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#64748b', display: 'block', marginBottom: '4px' }}>Role</label>
            <select name="role" onChange={handleChange} value={formData.role} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' }}>
              <option value="MANAGER">Manager</option>
              <option value="ENUMERATOR">Enumerator</option>
              <option value="SUPERVISOR">Supervisor</option>
            </select>
          </div>

          {formData.role === 'SUPERVISOR' && (
            <div>
              <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#64748b', display: 'block', marginBottom: '4px' }}>Select Your Name</label>
              <select name="display_name" required onChange={handleChange} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' }}>
                <option value="">-- Select --</option>
                {SUPERVISORS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          )}

          {formData.role === 'ENUMERATOR' && (
            <div>
              <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#64748b', display: 'block', marginBottom: '4px' }}>Select Your Name</label>
              <select name="display_name" required onChange={handleChange} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' }}>
                <option value="">-- Select --</option>
                {ENUMERATORS.map(e => <option key={e} value={e}>{e}</option>)}
              </select>
            </div>
          )}

          <div>
            <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#64748b', display: 'block', marginBottom: '4px' }}>Password</label>
            <input type="password" name="password" required onChange={handleChange} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' }} />
          </div>

          <button type="submit" disabled={loading} style={{ marginTop: '15px', padding: '12px', backgroundColor: loading ? '#94a3b8' : '#10b981', color: 'white', border: 'none', borderRadius: '6px', fontSize: '15px', fontWeight: 'bold', cursor: loading ? 'not-allowed' : 'pointer' }}>
            {loading ? 'Registering...' : 'Register'}
          </button>
        </form>

        <div style={{ marginTop: '20px', textAlign: 'center', fontSize: '12px', color: '#64748b' }}>
          Have an account? <span style={{ color: '#2563eb', cursor: 'pointer', fontWeight: 'bold' }} onClick={onRegisterSuccess}>Log in</span>
        </div>
      </div>
    </div>
  );
}

export default Register;