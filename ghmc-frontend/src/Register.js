import React, { useState } from 'react';
import axios from 'axios';
import logoPwa from './images/pwa-512x512.png';

const SUPERVISORS = ["Mohammed Nazeem", "K. Murali Mohan", "V. Kranthi Kumar", "Other"];
const ENUMERATORS = ["nagaraju1234", "sirishareindia", "mounika_shareindia", "mohdsiraj", "haadi_uddin20", "manish_india", "kaajpash", "oyemahira00", "bhavani5566", "rathalavathsanthosh", "priyashareindia", "esther_india", "sujithshareindia", "azeemuddin", "ranjith123", "sampath06", "sai_ganesh", "bharath13", "Other"];

function Register({ onRegisterSuccess }) {
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    role: 'ENUMERATOR',
    display_name: ''
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      // Calls the Django registration endpoint
      await axios.post('/api/auth/register/', formData);
      setSuccess('Registration successful! Please wait for Admin approval before logging in.');
      setLoading(false);

      // Optional: Redirect to login after 3 seconds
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
            <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#64748b', display: 'block', marginBottom: '4px' }}>Email Address</label>
            <input type="email" name="email" required onChange={handleChange} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' }} />
          </div>

          <div>
            <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#64748b', display: 'block', marginBottom: '4px' }}>Password</label>
            <input type="password" name="password" required onChange={handleChange} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' }} />
          </div>

          <div>
            <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#64748b', display: 'block', marginBottom: '4px' }}>Role</label>
            <select name="role" onChange={handleChange} value={formData.role} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' }}>
              <option value="ENUMERATOR">Enumerator</option>
              <option value="SUPERVISOR">Supervisor</option>
              <option value="MANAGER">Manager</option>
            </select>
          </div>

          {/* Show Supervisor Dropdown */}
          {formData.role === 'SUPERVISOR' && (
            <div>
              <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#64748b', display: 'block', marginBottom: '4px' }}>Select Your Name</label>
              <select name="display_name" required onChange={handleChange} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' }}>
                <option value="">-- Select --</option>
                {SUPERVISORS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          )}

          {/* Show Enumerator Dropdown */}
          {formData.role === 'ENUMERATOR' && (
            <div>
              <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#64748b', display: 'block', marginBottom: '4px' }}>Select Your Name</label>
              <select name="display_name" required onChange={handleChange} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' }}>
                <option value="">-- Select --</option>
                {ENUMERATORS.map(e => <option key={e} value={e}>{e}</option>)}
              </select>
            </div>
          )}

          <button type="submit" disabled={loading} style={{ marginTop: '15px', padding: '12px', backgroundColor: loading ? '#94a3b8' : '#10b981', color: 'white', border: 'none', borderRadius: '6px', fontSize: '15px', fontWeight: 'bold', cursor: loading ? 'not-allowed' : 'pointer' }}>
            {loading ? 'Registering...' : 'Request Registration'}
          </button>
        </form>

        <div style={{ marginTop: '20px', textAlign: 'center', fontSize: '12px', color: '#64748b' }}>
          Already have an account? <span style={{ color: '#2563eb', cursor: 'pointer', fontWeight: 'bold' }} onClick={onRegisterSuccess}>Log In</span>
        </div>
      </div>
    </div>
  );
}

export default Register;