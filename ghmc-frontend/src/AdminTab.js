import React, { useEffect, useState, useMemo } from 'react';
import axios from 'axios';

const theme = {
  navy: '#0f172a', blue: '#2563eb', bg: '#f1f5f9', cardBg: '#ffffff',
  border: '#e2e8f0', textMain: '#1e293b', textMuted: '#64748b',
  success: '#10b981', warning: '#f59e0b', danger: '#ef4444'
};

const ROLE_GROUPS = [
  { key: 'ADMINS', label: 'Admins' },
  { key: 'MANAGER', label: 'Managers' },
  { key: 'SUPERVISOR', label: 'Supervisors (Zonal Officers)' },
  { key: 'ENUMERATOR', label: 'Enumerators' },
];

// Parse IST string "DD-MM-YYYY HH:MM:SS IST" to a comparable timestamp
const parseIST = (str) => {
  if (!str) return 0;
  const m = String(str).match(/^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/);
  if (!m) return 0;
  const [, dd, mm, yyyy, hh, mi, ss] = m;
  // Build as IST date (UTC+5:30): subtract 5h30m from UTC representation
  const utcMs = Date.UTC(+yyyy, +mm - 1, +dd, +hh, +mi, +ss) - (5 * 60 + 30) * 60 * 1000;
  return utcMs;
};

const toISTDateOnly = (str) => {
  if (!str) return '';
  const m = String(str).match(/^(\d{2})-(\d{2})-(\d{4})/);
  if (!m) return '';
  const [, dd, mm, yyyy] = m;
  return `${yyyy}-${mm}-${dd}`; // matches <input type="date"> value
};

function AdminTab() {
  const token = localStorage.getItem('authToken');
  const authConfig = { headers: { Authorization: `Token ${token}` } };

  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth <= 768 : false);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteErr, setDeleteErr] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [progress, setProgress] = useState(null);
  const [progressLoading, setProgressLoading] = useState(true);

  // Supervisor modal state
  const [selectedSupervisor, setSelectedSupervisor] = useState(null);
  const [supDateFrom, setSupDateFrom] = useState('');
  const [supDateTo, setSupDateTo] = useState('');

  // Modals / states
  const [viewUser, setViewUser] = useState(null);
  const [editingUser, setEditingUser] = useState(null);
  const [editForm, setEditForm] = useState({
    username: '', email: '', password: '', display_name: '', mobile_number: '', role: '', is_approved: true, is_superuser: false
  });
  const [editErr, setEditErr] = useState('');
  const [editMsg, setEditMsg] = useState('');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createMode, setCreateMode] = useState('existing');
  const [createForm, setCreateForm] = useState({
    username: '', email: '', password: '', display_name: '', mobile_number: ''
  });
  const [createMsg, setCreateMsg] = useState('');
  const [createErr, setCreateErr] = useState('');
  const [existingUsername, setExistingUsername] = useState('');

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const fetchUsers = () => {
    setLoading(true);
    axios.get('/api/admin/users/', authConfig)
      .then(res => { setUsers(res.data); setLoading(false); })
      .catch(err => { setError(err.response?.data?.error || 'Failed to load users.'); setLoading(false); });
  };

  useEffect(() => { fetchUsers(); }, []);

  useEffect(() => {
    setProgressLoading(true);
    axios.get('/api/admin/supervisor-progress/', authConfig)
      .then(res => { setProgress(res.data); setProgressLoading(false); })
      .catch(() => setProgressLoading(false));
  }, []);

  const openEdit = (u) => {
    setEditingUser(u);
    setEditForm({
      username: u.username,
      email: u.email || '',
      password: '',
      display_name: u.display_name || '',
      mobile_number: u.mobile_number || '',
      role: u.role || 'ENUMERATOR',
      is_approved: !!u.is_approved,
      is_superuser: !!u.is_superuser,
    });
    setEditErr(''); setEditMsg('');
  };

  const handleUpdateUser = async (e) => {
    e.preventDefault();
    setEditErr(''); setEditMsg('');
    try {
      const payload = {
        username: editForm.username,
        email: editForm.email,
        display_name: editForm.display_name,
        mobile_number: editForm.mobile_number,
        role: editForm.role,
        is_approved: editForm.is_approved,
        is_superuser: editForm.is_superuser,
      };
      if (editForm.password) payload.password = editForm.password;

      await axios.put(`/api/admin/users/${editingUser.id}/update/`, payload, authConfig);
      setEditMsg('User updated successfully.');
      setEditingUser(null);
      fetchUsers();
    } catch (err) {
      setEditErr(err.response?.data?.error || 'Failed to update user.');
    }
  };

  const confirmDeleteUser = (u) => {
    setDeleteTarget(u);
    setDeleteErr('');
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    try {
      await axios.delete(`/api/admin/users/${deleteTarget.id}/delete/`, authConfig);
      setDeleteTarget(null);
      fetchUsers();
    } catch (err) {
      setDeleteErr(err.response?.data?.error || 'Failed to delete user.');
    }
  };

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    setCreateMsg(''); setCreateErr('');

    let payload;
    if (createMode === 'existing') {
      const found = users.find(u => u.username === existingUsername);
      if (!found) { setCreateErr('Select an existing user.'); return; }
      payload = {
        username: found.username,
        email: found.email,
        password: createForm.password,
        display_name: found.display_name,
        mobile_number: found.mobile_number,
      };
    } else {
      payload = { ...createForm };
    }

    try {
      const res = await axios.post('/api/admin/create-admin/', payload, authConfig);
      setCreateMsg(res.data.message || 'Admin created.');
      setShowCreateModal(false);
      setCreateForm({ username: '', email: '', password: '', display_name: '', mobile_number: '' });
      setExistingUsername('');
      fetchUsers();
    } catch (err) {
      setCreateErr(err.response?.data?.error || 'Failed to create admin.');
    }
  };

  const grouped = ROLE_GROUPS.map(g => ({
    ...g,
    users: users.filter(u => {
      if (g.key === 'ADMINS') {
        return u.is_superuser === true;
      }
      return u.role === g.key && !u.is_superuser;
    }),
  }));

  // Filtered logs for the selected supervisor (for the modal)
  const supervisorLogs = useMemo(() => {
    if (!progress || !progress.logs || !selectedSupervisor) return [];
    const fromTs = supDateFrom ? parseIST(`${supDateFrom.split('-')[2]}-${supDateFrom.split('-')[1]}-${supDateFrom.split('-')[0]} 00:00:00 IST`) : null;
    const toTs = supDateTo ? parseIST(`${supDateTo.split('-')[2]}-${supDateTo.split('-')[1]}-${supDateTo.split('-')[0]} 23:59:59 IST`) + 999 : null;

    return progress.logs.filter(log => {
      if (log.supervisor !== selectedSupervisor.name) return false;
      const ts = parseIST(log.timestamp_ist);
      if (fromTs !== null && ts < fromTs) return false;
      if (toTs !== null && ts > toTs) return false;
      return true;
    });
  }, [progress, selectedSupervisor, supDateFrom, supDateTo]);

  if (loading) return <div style={{ padding: '20px', color: theme.textMuted }}>Loading admin data...</div>;
  if (error) return <div style={{ padding: '20px', color: theme.danger }}>{error}</div>;

  return (
    <div style={{ padding: isMobile ? '12px' : '20px', backgroundColor: theme.bg, minHeight: '100%' }}>

      {/* HEADER */}
      <div style={{
        display: 'flex',
        flexDirection: isMobile ? 'column' : 'row',
        gap: isMobile ? '12px' : '0',
        justifyContent: 'space-between',
        alignItems: isMobile ? 'stretch' : 'center',
        marginBottom: '20px'
      }}>
        <h2 style={{ margin: 0, color: theme.navy, fontSize: isMobile ? '20px' : '24px' }}>Admin Panel</h2>
        <button
          onClick={() => { setShowCreateModal(true); setCreateMode('existing'); setCreateErr(''); setCreateMsg(''); }}
          style={{
            width: isMobile ? '100%' : 'auto',
            padding: '10px 20px',
            backgroundColor: theme.blue,
            color: 'white',
            border: 'none',
            borderRadius: '6px',
            fontWeight: 'bold',
            cursor: 'pointer',
            fontSize: '13px'
          }}
        >
          + Add New Admin
        </button>
      </div>

      {/* GROUPED SECTIONS */}
      {grouped.map(group => (
        <div key={group.key} style={{
          backgroundColor: 'white',
          borderRadius: '8px',
          padding: isMobile ? '12px' : '16px',
          marginBottom: '20px',
          boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
        }}>
          <h3 style={{ marginTop: 0, color: theme.navy, fontSize: isMobile ? '15px' : '16px', borderBottom: `2px solid ${theme.border}`, paddingBottom: '8px' }}>
            {group.label} ({group.users.length})
          </h3>

          {group.users.length === 0 ? (
            <p style={{ color: theme.textMuted, fontSize: '13px' }}>No users in this category.</p>
          ) : isMobile ? (
            /* MOBILE CARD VIEW */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {group.users.map(u => (
                <div key={u.id} style={{ border: `1px solid ${theme.border}`, borderRadius: '8px', padding: '12px', backgroundColor: '#f8fafc' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '6px' }}>
                    <div>
                      <div style={{ fontWeight: 'bold', fontSize: '14px', color: theme.navy }}>{u.display_name}</div>
                      <div style={{ fontSize: '12px', color: theme.textMuted }}>@{u.username}</div>
                    </div>
                    <span style={{
                      padding: '2px 8px', borderRadius: '4px', fontSize: '10px', fontWeight: 'bold',
                      backgroundColor: u.is_approved ? '#dcfce7' : '#fee2e2',
                      color: u.is_approved ? '#166534' : theme.danger,
                      flexShrink: 0
                    }}>
                      {u.is_approved ? 'Approved' : 'Pending'}
                    </span>
                  </div>
                  <div style={{ fontSize: '12px', color: theme.textMain, lineHeight: '1.6', marginBottom: '8px' }}>
                    <div><strong>Email:</strong> {u.email || '—'}</div>
                    <div><strong>Mobile:</strong> {u.mobile_number || '—'}</div>
                    <div><strong>Registered:</strong> {u.registered_at}</div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button
                      onClick={() => setViewUser(u)}
                      style={{ flex: '1 1 30%', padding: '8px', backgroundColor: theme.blue, color: 'white', border: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' }}
                    >
                      View All
                    </button>
                    <button
                      onClick={() => openEdit(u)}
                      style={{ flex: '1 1 30%', padding: '8px', backgroundColor: theme.warning, color: 'white', border: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' }}
                    >
                      Update
                    </button>
                    <button
                      onClick={() => confirmDeleteUser(u)}
                      style={{ flex: '1 1 30%', padding: '8px', backgroundColor: theme.danger, color: 'white', border: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* DESKTOP TABLE VIEW */
            <div style={{ overflowX: 'auto', width: '100%' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', minWidth: '700px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8fafc', textAlign: 'left', color: theme.textMuted }}>
                    <th style={{ padding: '8px' }}>Name</th>
                    <th style={{ padding: '8px' }}>Username</th>
                    <th style={{ padding: '8px' }}>Email</th>
                    <th style={{ padding: '8px' }}>Mobile</th>
                    <th style={{ padding: '8px' }}>Registered At (IST)</th>
                    <th style={{ padding: '8px' }}>Status</th>
                    <th style={{ padding: '8px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {group.users.map(u => (
                    <tr key={u.id} style={{ borderBottom: `1px solid ${theme.border}` }}>
                      <td style={{ padding: '8px', fontWeight: 'bold' }}>{u.display_name}</td>
                      <td style={{ padding: '8px' }}>{u.username}</td>
                      <td style={{ padding: '8px' }}>{u.email || '—'}</td>
                      <td style={{ padding: '8px' }}>{u.mobile_number || '—'}</td>
                      <td style={{ padding: '8px' }}>{u.registered_at}</td>
                      <td style={{ padding: '8px' }}>
                        <span style={{
                          padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: 'bold',
                          backgroundColor: u.is_approved ? '#dcfce7' : '#fee2e2',
                          color: u.is_approved ? '#166534' : theme.danger
                        }}>
                          {u.is_approved ? 'Approved' : 'Pending'}
                        </span>
                      </td>
                      <td style={{ padding: '8px' }}>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            onClick={() => setViewUser(u)}
                            style={{ padding: '4px 10px', backgroundColor: theme.blue, color: 'white', border: 'none', borderRadius: '4px', fontSize: '12px', cursor: 'pointer' }}
                          >
                            View All
                          </button>
                          <button
                            onClick={() => openEdit(u)}
                            style={{ padding: '4px 10px', backgroundColor: theme.warning, color: 'white', border: 'none', borderRadius: '4px', fontSize: '12px', cursor: 'pointer' }}
                          >
                            Update
                          </button>
                          <button
                            onClick={() => confirmDeleteUser(u)}
                            style={{ padding: '4px 10px', backgroundColor: theme.danger, color: 'white', border: 'none', borderRadius: '4px', fontSize: '12px', cursor: 'pointer' }}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ))}

      {/* SUPERVISOR ACTIVITY LOG */}
      <div style={{
        backgroundColor: 'white',
        borderRadius: '8px',
        padding: isMobile ? '12px' : '16px',
        marginBottom: '20px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
      }}>
        <h3 style={{
          marginTop: 0, color: theme.navy,
          fontSize: isMobile ? '15px' : '16px',
          borderBottom: `2px solid ${theme.border}`,
          paddingBottom: '8px'
        }}>
          Supervisor Activity
        </h3>

        {progressLoading ? (
          <p style={{ color: theme.textMuted, fontSize: '13px' }}>Loading activity...</p>
        ) : !progress ? (
          <p style={{ color: theme.textMuted, fontSize: '13px' }}>No activity data available.</p>
        ) : (
          <>
            {/* Summary cards */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
              <div style={{ flex: '1 1 150px', padding: '10px 14px', backgroundColor: '#f8fafc', borderRadius: '6px', borderLeft: `4px solid ${theme.blue}` }}>
                <div style={{ fontSize: '11px', color: theme.textMuted, fontWeight: 'bold' }}>Total Edits</div>
                <div style={{ fontSize: '20px', fontWeight: 'bold', color: theme.navy }}>{progress.total_edits}</div>
              </div>
              <div style={{ flex: '1 1 150px', padding: '10px 14px', backgroundColor: '#f8fafc', borderRadius: '6px', borderLeft: `4px solid ${theme.warning}` }}>
                <div style={{ fontSize: '11px', color: theme.textMuted, fontWeight: 'bold' }}>Status Changes</div>
                <div style={{ fontSize: '20px', fontWeight: 'bold', color: theme.navy }}>{progress.total_status_changes}</div>
              </div>
              <div style={{ flex: '1 1 150px', padding: '10px 14px', backgroundColor: '#f8fafc', borderRadius: '6px', borderLeft: `4px solid ${theme.danger}` }}>
                <div style={{ fontSize: '11px', color: theme.textMuted, fontWeight: 'bold' }}>Deletes</div>
                <div style={{ fontSize: '20px', fontWeight: 'bold', color: theme.navy }}>{progress.total_deletes}</div>
              </div>
            </div>

            {/* Per-supervisor cards (clickable) */}
            {progress.supervisor_stats && progress.supervisor_stats.length > 0 && (
              <div style={{ marginBottom: '4px' }}>
                <div style={{ fontSize: '12px', fontWeight: 'bold', color: theme.textMuted, marginBottom: '8px' }}>
                  Supervisor-wise Breakdown (click a card to view full report)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(220px, 1fr))', gap: '10px' }}>
                  {progress.supervisor_stats.map((sup, idx) => (
                    <div
                      key={idx}
                      onClick={() => {
                        setSelectedSupervisor(sup);
                        setSupDateFrom('');
                        setSupDateTo('');
                      }}
                      style={{
                        padding: '12px 14px',
                        backgroundColor: '#f8fafc',
                        borderRadius: '8px',
                        borderLeft: `4px solid ${theme.navy}`,
                        boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                        cursor: 'pointer',
                        transition: 'transform 0.12s, box-shadow 0.12s'
                      }}
                      onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 4px 10px rgba(0,0,0,0.12)'; }}
                      onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 1px 2px rgba(0,0,0,0.05)'; }}
                    >
                      <div style={{ fontSize: '13px', fontWeight: 'bold', color: theme.navy, marginBottom: '8px' }}>
                        {sup.name || 'Unknown'}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: theme.textMuted }}>Edits</span>
                          <strong style={{ color: theme.blue }}>{sup.edits}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: theme.textMuted }}>Status Changes</span>
                          <strong style={{ color: theme.warning }}>{sup.status_changes}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: theme.textMuted }}>Deletes</span>
                          <strong style={{ color: theme.danger }}>{sup.deletes}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: `1px solid ${theme.border}`, paddingTop: '4px', marginTop: '4px' }}>
                          <span style={{ color: theme.textMuted }}>Total</span>
                          <strong style={{ color: theme.navy }}>{sup.edits + sup.status_changes + sup.deletes}</strong>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* SELECTED SUPERVISOR ACTIVITY MODAL */}
      {selectedSupervisor && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex',
          justifyContent: 'center', alignItems: 'center', zIndex: 10000, padding: '16px'
        }}>
          <div style={{
            backgroundColor: 'white',
            padding: isMobile ? '16px' : '24px',
            borderRadius: '10px',
            width: '100%',
            maxWidth: '1100px',
            maxHeight: '90vh',
            overflowY: 'auto',
            boxShadow: '0 10px 30px rgba(0,0,0,0.3)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, color: theme.navy }}>
                {selectedSupervisor.name || 'Unknown'} — Activity Report
              </h3>
              <button onClick={() => setSelectedSupervisor(null)} style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: theme.textMuted }}>✖</button>
            </div>

            {/* Supervisor mini summary */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
              <div style={{ flex: '1 1 120px', padding: '8px 12px', backgroundColor: '#f8fafc', borderRadius: '6px', borderLeft: `4px solid ${theme.blue}` }}>
                <div style={{ fontSize: '11px', color: theme.textMuted, fontWeight: 'bold' }}>Edits</div>
                <div style={{ fontSize: '18px', fontWeight: 'bold', color: theme.navy }}>{selectedSupervisor.edits}</div>
              </div>
              <div style={{ flex: '1 1 120px', padding: '8px 12px', backgroundColor: '#f8fafc', borderRadius: '6px', borderLeft: `4px solid ${theme.warning}` }}>
                <div style={{ fontSize: '11px', color: theme.textMuted, fontWeight: 'bold' }}>Status Changes</div>
                <div style={{ fontSize: '18px', fontWeight: 'bold', color: theme.navy }}>{selectedSupervisor.status_changes}</div>
              </div>
              <div style={{ flex: '1 1 120px', padding: '8px 12px', backgroundColor: '#f8fafc', borderRadius: '6px', borderLeft: `4px solid ${theme.danger}` }}>
                <div style={{ fontSize: '11px', color: theme.textMuted, fontWeight: 'bold' }}>Deletes</div>
                <div style={{ fontSize: '18px', fontWeight: 'bold', color: theme.navy }}>{selectedSupervisor.deletes}</div>
              </div>
            </div>

            {/* Date filters */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '14px', alignItems: 'flex-end' }}>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 'bold', color: theme.textMuted, display: 'block', marginBottom: '2px' }}>From Date</label>
                <input
                  type="date"
                  value={supDateFrom}
                  onChange={e => setSupDateFrom(e.target.value)}
                  style={{ padding: '6px 8px', borderRadius: '4px', border: `1px solid ${theme.border}`, fontSize: '12px' }}
                />
              </div>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 'bold', color: theme.textMuted, display: 'block', marginBottom: '2px' }}>To Date</label>
                <input
                  type="date"
                  value={supDateTo}
                  onChange={e => setSupDateTo(e.target.value)}
                  style={{ padding: '6px 8px', borderRadius: '4px', border: `1px solid ${theme.border}`, fontSize: '12px' }}
                />
              </div>
              <button
                onClick={() => { setSupDateFrom(''); setSupDateTo(''); }}
                style={{ padding: '6px 12px', backgroundColor: theme.blue, color: 'white', border: 'none', borderRadius: '4px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' }}
              >
                Clear Dates
              </button>
            </div>

            {/* Logs table */}
            {supervisorLogs.length > 0 ? (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', minWidth: '700px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', textAlign: 'left', color: theme.textMuted }}>
                      <th style={{ padding: '8px' }}>Date / Time (IST)</th>
                      <th style={{ padding: '8px' }}>Record</th>
                      <th style={{ padding: '8px' }}>Action</th>
                      <th style={{ padding: '8px' }}>Status Change</th>
                      <th style={{ padding: '8px' }}>Fields Changed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {supervisorLogs.map(log => (
                      <tr key={log.id} style={{ borderBottom: `1px solid ${theme.border}` }}>
                        <td style={{ padding: '8px', whiteSpace: 'nowrap' }}>{log.timestamp_ist}</td>
                        <td style={{ padding: '8px' }}>
                          #{log.record_id} {log.shop_name ? `— ${log.shop_name}` : ''}
                        </td>
                        <td style={{ padding: '8px' }}>
                          <span style={{
                            padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: 'bold',
                            backgroundColor:
                              log.action_type === 'delete' ? '#fee2e2'
                              : log.action_type === 'status_change' ? '#fef3c7'
                              : '#dbeafe',
                            color:
                              log.action_type === 'delete' ? theme.danger
                              : log.action_type === 'status_change' ? '#b45309'
                              : theme.blue
                          }}>
                            {log.action_type === 'status_change' ? 'Status Change'
                              : log.action_type === 'delete' ? 'Delete'
                              : 'Edit'}
                          </span>
                        </td>
                        <td style={{ padding: '8px' }}>
                          {log.old_status || log.new_status
                            ? `${log.old_status || '—'} → ${log.new_status || '—'}`
                            : '—'}
                        </td>
                        <td style={{ padding: '8px', maxWidth: '300px' }}>
                          {log.fields_changed && Object.keys(log.fields_changed).length > 0 ? (
                            Object.entries(log.fields_changed).map(([field, change]) => (
                              <div key={field} style={{ marginBottom: '2px' }}>
                                <strong>{field}</strong>: {String(change.old ?? '')} → {String(change.new ?? '')}
                              </div>
                            ))
                          ) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p style={{ color: theme.textMuted, fontSize: '13px' }}>No activity in the selected date range.</p>
            )}
          </div>
        </div>
      )}

      {/* VIEW ALL MODAL */}
      {viewUser && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 10000, padding: '16px' }}>
          <div style={{ backgroundColor: 'white', padding: isMobile ? '16px' : '24px', borderRadius: '10px', width: '100%', maxWidth: '480px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, color: theme.navy }}>User Details</h3>
              <button onClick={() => setViewUser(null)} style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer', color: theme.textMuted }}>✖</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
              <div><strong>Name:</strong> {viewUser.display_name}</div>
              <div><strong>Username:</strong> {viewUser.username}</div>
              <div><strong>Email:</strong> {viewUser.email || '—'}</div>
              <div><strong>Mobile:</strong> {viewUser.mobile_number || '—'}</div>
              <div><strong>Role:</strong> {viewUser.role}</div>
              <div><strong>Approved:</strong> {viewUser.is_approved ? 'Yes' : 'No'}</div>
              <div><strong>Superuser (Admin):</strong> {viewUser.is_superuser ? 'Yes' : 'No'}</div>
              <div><strong>Registered At (IST):</strong> {viewUser.registered_at}</div>
            </div>
          </div>
        </div>
      )}

      {/* EDIT USER MODAL */}
      {editingUser && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 10000, padding: '16px' }}>
          <div style={{ backgroundColor: 'white', padding: isMobile ? '16px' : '24px', borderRadius: '10px', width: '100%', maxWidth: '480px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, color: theme.navy }}>Update User</h3>
              <button onClick={() => setEditingUser(null)} style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer', color: theme.textMuted }}>✖</button>
            </div>

            {editErr && <div style={{ backgroundColor: '#fee2e2', color: theme.danger, padding: '10px', borderRadius: '6px', fontSize: '13px', marginBottom: '12px' }}>{editErr}</div>}
            {editMsg && <div style={{ backgroundColor: '#dcfce7', color: '#166534', padding: '10px', borderRadius: '6px', fontSize: '13px', marginBottom: '12px' }}>{editMsg}</div>}

            <form onSubmit={handleUpdateUser} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <label style={{ fontSize: '12px', fontWeight: 'bold', color: theme.textMuted }}>
                Username
                <input type="text" value={editForm.username} onChange={e => setEditForm({ ...editForm, username: e.target.value })} required
                       style={{ width: '100%', padding: '8px', borderRadius: '6px', border: `1px solid ${theme.border}`, marginTop: '4px', fontSize: '13px', boxSizing: 'border-box' }} />
              </label>
              <label style={{ fontSize: '12px', fontWeight: 'bold', color: theme.textMuted }}>
                Email
                <input type="email" value={editForm.email} onChange={e => setEditForm({ ...editForm, email: e.target.value })}
                       style={{ width: '100%', padding: '8px', borderRadius: '6px', border: `1px solid ${theme.border}`, marginTop: '4px', fontSize: '13px', boxSizing: 'border-box' }} />
              </label>
              <label style={{ fontSize: '12px', fontWeight: 'bold', color: theme.textMuted }}>
                Display Name
                <input type="text" value={editForm.display_name} onChange={e => setEditForm({ ...editForm, display_name: e.target.value })}
                       style={{ width: '100%', padding: '8px', borderRadius: '6px', border: `1px solid ${theme.border}`, marginTop: '4px', fontSize: '13px', boxSizing: 'border-box' }} />
              </label>
              <label style={{ fontSize: '12px', fontWeight: 'bold', color: theme.textMuted }}>
                Mobile Number
                <input type="tel" value={editForm.mobile_number} onChange={e => setEditForm({ ...editForm, mobile_number: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                       style={{ width: '100%', padding: '8px', borderRadius: '6px', border: `1px solid ${theme.border}`, marginTop: '4px', fontSize: '13px', boxSizing: 'border-box' }} />
              </label>
              <label style={{ fontSize: '12px', fontWeight: 'bold', color: theme.textMuted }}>
                Role
                <select value={editForm.role} onChange={e => setEditForm({ ...editForm, role: e.target.value })}
                        style={{ width: '100%', padding: '8px', borderRadius: '6px', border: `1px solid ${theme.border}`, marginTop: '4px', fontSize: '13px', boxSizing: 'border-box' }}>
                  <option value="MANAGER">Manager</option>
                  <option value="SUPERVISOR">Supervisor</option>
                  <option value="ENUMERATOR">Enumerator</option>
                </select>
              </label>
              <label style={{ fontSize: '12px', fontWeight: 'bold', color: theme.textMuted }}>
                  New Password (leave blank to keep current)
                  <div style={{ position: 'relative', marginTop: '4px' }}>
                    <input
                      type={showEditPassword ? 'text' : 'password'}
                      value={editForm.password}
                      onChange={e => setEditForm({ ...editForm, password: e.target.value })}
                      style={{ width: '100%', padding: '8px 36px 8px 8px', borderRadius: '6px', border: `1px solid ${theme.border}`, fontSize: '13px', boxSizing: 'border-box' }}
                    />
                    <span
                      onClick={() => setShowEditPassword(!showEditPassword)}
                      style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', cursor: 'pointer', color: '#64748b', fontSize: '15px', userSelect: 'none' }}
                    >
                      {showEditPassword ? '🙈' : '👁️'}
                    </span>
                  </div>
                </label>
              <div style={{ display: 'flex', gap: '16px', fontSize: '13px', alignItems: 'center' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <input type="checkbox" checked={editForm.is_approved} onChange={e => setEditForm({ ...editForm, is_approved: e.target.checked })} />
                  Approved
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <input type="checkbox" checked={editForm.is_superuser} onChange={e => setEditForm({ ...editForm, is_superuser: e.target.checked })} />
                  Superuser (Admin)
                </label>
              </div>

              <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: '10px', marginTop: '10px' }}>
                <button type="submit" style={{ flex: 1, padding: '10px', backgroundColor: theme.success, color: 'white', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}>Save Changes</button>
                <button type="button" onClick={() => setEditingUser(null)} style={{ padding: '10px 18px', backgroundColor: '#e2e8f0', color: theme.navy, border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex',
          justifyContent: 'center', alignItems: 'center', zIndex: 10000, padding: '16px'
        }}>
          <div style={{
            backgroundColor: 'white', padding: isMobile ? '16px' : '24px',
            borderRadius: '10px', width: '100%', maxWidth: '400px',
            boxShadow: '0 10px 30px rgba(0,0,0,0.3)'
          }}>
            <h3 style={{ margin: '0 0 10px 0', color: theme.navy }}>Delete User</h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '14px', color: theme.textMain, lineHeight: '1.5' }}>
              Are you sure you want to delete <strong>{deleteTarget.display_name || deleteTarget.username}</strong>? This action cannot be undone.
            </p>

            {deleteErr && (
              <div style={{ backgroundColor: '#fee2e2', color: theme.danger, padding: '10px', borderRadius: '6px', fontSize: '13px', marginBottom: '12px' }}>
                {deleteErr}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                style={{
                  padding: '8px 16px', backgroundColor: '#e2e8f0', color: theme.navy,
                  border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px'
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteUser}
                style={{
                  padding: '8px 16px', backgroundColor: theme.danger, color: 'white',
                  border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px'
                }}
              >
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE ADMIN MODAL */}
      {showCreateModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 10000, padding: '16px' }}>
          <div style={{ backgroundColor: 'white', padding: isMobile ? '16px' : '24px', borderRadius: '10px', width: '100%', maxWidth: '480px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, color: theme.navy }}>Add New Admin</h3>
              <button onClick={() => setShowCreateModal(false)} style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer', color: theme.textMuted }}>✖</button>
            </div>

            {createErr && <div style={{ backgroundColor: '#fee2e2', color: theme.danger, padding: '10px', borderRadius: '6px', fontSize: '13px', marginBottom: '12px' }}>{createErr}</div>}
            {createMsg && <div style={{ backgroundColor: '#dcfce7', color: '#166534', padding: '10px', borderRadius: '6px', fontSize: '13px', marginBottom: '12px' }}>{createMsg}</div>}

            <div style={{ marginBottom: '14px' }}>
              <label style={{ fontSize: '12px', fontWeight: 'bold', color: theme.textMuted, display: 'block', marginBottom: '6px' }}>Choose Option</label>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button type="button" onClick={() => setCreateMode('existing')} style={{ flex: 1, padding: '8px', backgroundColor: createMode === 'existing' ? theme.blue : '#e2e8f0', color: createMode === 'existing' ? 'white' : theme.navy, border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', fontSize: '12px' }}>Existing User</button>
                <button type="button" onClick={() => setCreateMode('other')} style={{ flex: 1, padding: '8px', backgroundColor: createMode === 'other' ? theme.blue : '#e2e8f0', color: createMode === 'other' ? 'white' : theme.navy, border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', fontSize: '12px' }}>Other (New)</button>
              </div>
            </div>

            <form onSubmit={handleCreateAdmin} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {createMode === 'existing' ? (
                <>
                  <label style={{ fontSize: '12px', fontWeight: 'bold', color: theme.textMuted }}>
                    Select Existing User
                    <select value={existingUsername} onChange={e => setExistingUsername(e.target.value)} required
                            style={{ width: '100%', padding: '8px', borderRadius: '6px', border: `1px solid ${theme.border}`, marginTop: '4px', fontSize: '13px', boxSizing: 'border-box' }}>
                      <option value="">-- Select User --</option>
                      {users.map(u => (
                        <option key={u.id} value={u.username}>{u.username} ({u.display_name})</option>
                      ))}
                    </select>
                  </label>
                  <label style={{ fontSize: '12px', fontWeight: 'bold', color: theme.textMuted }}>
                    Set New Password
                    <input type="password" value={createForm.password} onChange={e => setCreateForm({ ...createForm, password: e.target.value })} required
                           style={{ width: '100%', padding: '8px', borderRadius: '6px', border: `1px solid ${theme.border}`, marginTop: '4px', fontSize: '13px', boxSizing: 'border-box' }} />
                  </label>
                </>
              ) : (
                <>
                  <label style={{ fontSize: '12px', fontWeight: 'bold', color: theme.textMuted }}>
                    Username
                    <input type="text" value={createForm.username} onChange={e => setCreateForm({ ...createForm, username: e.target.value })} required
                           style={{ width: '100%', padding: '8px', borderRadius: '6px', border: `1px solid ${theme.border}`, marginTop: '4px', fontSize: '13px', boxSizing: 'border-box' }} />
                  </label>
                  <label style={{ fontSize: '12px', fontWeight: 'bold', color: theme.textMuted }}>
                    Email
                    <input type="email" value={createForm.email} onChange={e => setCreateForm({ ...createForm, email: e.target.value })} required
                           style={{ width: '100%', padding: '8px', borderRadius: '6px', border: `1px solid ${theme.border}`, marginTop: '4px', fontSize: '13px', boxSizing: 'border-box' }} />
                  </label>
                  <label style={{ fontSize: '12px', fontWeight: 'bold', color: theme.textMuted }}>
                    Display Name
                    <input type="text" value={createForm.display_name} onChange={e => setCreateForm({ ...createForm, display_name: e.target.value })} required
                           style={{ width: '100%', padding: '8px', borderRadius: '6px', border: `1px solid ${theme.border}`, marginTop: '4px', fontSize: '13px', boxSizing: 'border-box' }} />
                  </label>
                  <label style={{ fontSize: '12px', fontWeight: 'bold', color: theme.textMuted }}>
                    Mobile Number (10 digits, starts 6-9)
                    <input type="tel" value={createForm.mobile_number} onChange={e => setCreateForm({ ...createForm, mobile_number: e.target.value.replace(/\D/g, '').slice(0, 10) })} required
                           style={{ width: '100%', padding: '8px', borderRadius: '6px', border: `1px solid ${theme.border}`, marginTop: '4px', fontSize: '13px', boxSizing: 'border-box' }} />
                  </label>
                  <label style={{ fontSize: '12px', fontWeight: 'bold', color: theme.textMuted }}>
                    Password
                    <input type="password" value={createForm.password} onChange={e => setCreateForm({ ...createForm, password: e.target.value })} required
                           style={{ width: '100%', padding: '8px', borderRadius: '6px', border: `1px solid ${theme.border}`, marginTop: '4px', fontSize: '13px', boxSizing: 'border-box' }} />
                  </label>
                </>
              )}

              <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: '10px', marginTop: '10px' }}>
                <button type="submit" style={{ flex: 1, padding: '10px', backgroundColor: theme.success, color: 'white', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}>Create Admin</button>
                <button type="button" onClick={() => setShowCreateModal(false)} style={{ padding: '10px 18px', backgroundColor: '#e2e8f0', color: theme.navy, border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminTab;