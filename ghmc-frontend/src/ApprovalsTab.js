import React, { useState, useEffect } from 'react';
import axios from 'axios';

const theme = { navy: '#0f172a', textMuted: '#64748b', success: '#10b981', danger: '#ef4444', border: '#e2e8f0', blue: '#2563eb' };

function ApprovalsTab() {
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const token = localStorage.getItem('authToken');
  const authConfig = { headers: { Authorization: `Token ${token}` } };

  const loadPending = () => {
    setLoading(true);
    setError('');
    axios.get('/api/auth/pending-users/', authConfig)
      .then(res => {
        setPending(res.data);
        setLoading(false);
      })
      .catch(err => {
        setError(err.response?.data?.error || 'Failed to load pending users.');
        setLoading(false);
      });
  };

  useEffect(() => {
    loadPending();
  }, []);

  const handleApprove = async (id, username) => {
    setMessage(''); setError('');
    try {
      await axios.post(`/api/auth/approve/${id}/`, {}, authConfig);
      setMessage(`Successfully approved ${username}`);
      loadPending();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to approve user.');
    }
  };

  const handleReject = async (id, username) => {
    if (!window.confirm(`Are you sure you want to reject and DELETE the account "${username}"?`)) return;
    setMessage(''); setError('');
    try {
      await axios.post(`/api/auth/reject/${id}/`, {}, authConfig);
      setMessage(`Successfully rejected and deleted ${username}`);
      loadPending();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to reject user.');
    }
  };

  if (loading) return <div style={{ padding: '40px', textAlign: 'center', color: theme.textMuted }}>Loading pending users...</div>;

  return (
    <div style={{ padding: '20px', backgroundColor: '#f1f5f9', minHeight: '100%' }}>
      <div style={{ maxWidth: '900px', margin: '0 auto', backgroundColor: 'white', borderRadius: '8px', padding: '25px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h2 style={{ margin: 0, color: theme.navy }}>Pending Approvals ({pending.length})</h2>
          <button onClick={loadPending} style={{ padding: '8px 16px', backgroundColor: theme.blue, color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>
            Refresh List
          </button>
        </div>

        {message && <div style={{ backgroundColor: '#dcfce7', color: '#166534', padding: '10px', borderRadius: '6px', marginBottom: '15px', fontSize: '13px', fontWeight: 'bold' }}>{message}</div>}
        {error && <div style={{ backgroundColor: '#fee2e2', color: theme.danger, padding: '10px', borderRadius: '6px', marginBottom: '15px', fontSize: '13px', fontWeight: 'bold' }}>{error}</div>}

        {pending.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px', color: theme.textMuted }}>
            <p style={{ fontSize: '16px' }}>No pending registrations.</p>
            <p style={{ fontSize: '13px' }}>When new users register, they will appear here for approval.</p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: `2px solid ${theme.border}`, color: theme.textMuted, backgroundColor: '#f8fafc' }}>
                  <th style={{ padding: '12px' }}>Username</th>
                  <th style={{ padding: '12px' }}>Email</th>
                  <th style={{ padding: '12px' }}>Role</th>
                  <th style={{ padding: '12px' }}>Display Name</th>
                  <th style={{ padding: '12px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pending.map(u => (
                  <tr key={u.id} style={{ borderBottom: `1px solid ${theme.border}` }}>
                    <td style={{ padding: '12px', fontWeight: 'bold', color: theme.navy }}>{u.username}</td>
                    <td style={{ padding: '12px' }}>{u.email}</td>
                    <td style={{ padding: '12px' }}>
                      <span style={{ backgroundColor: '#e2e8f0', padding: '4px 8px', borderRadius: '4px', fontWeight: 'bold', fontSize: '11px' }}>
                        {u.role}
                      </span>
                    </td>
                    <td style={{ padding: '12px' }}>{u.display_name}</td>
                    <td style={{ padding: '12px', display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                      <button
                        onClick={() => handleApprove(u.id, u.username)}
                        style={{ padding: '6px 12px', backgroundColor: theme.success, color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold', fontSize: '12px' }}
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => handleReject(u.id, u.username)}
                        style={{ padding: '6px 12px', backgroundColor: theme.danger, color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold', fontSize: '12px' }}
                      >
                        Reject
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default ApprovalsTab;