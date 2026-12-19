import React, { useState, useEffect } from 'react';
import axios from 'axios';

const theme = { navy: '#0f172a', textMuted: '#64748b', success: '#10b981', danger: '#ef4444', border: '#e2e8f0' };

function TargetStatusTab() {
  const [stats, setStats] = useState({ total: 0, completed: 0, remaining: 0 });
  const [loading, setLoading] = useState(true);
  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth <= 768 : false);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('authToken');
    const authConfig = { headers: { Authorization: `Token ${token}` } };

    Promise.all([
      axios.get('/api/submissions/', authConfig),
      axios.get('/api/target-shops/', authConfig)
    ])
      .then(([subRes, targetRes]) => {
        const subs = subRes.data;
        const targets = targetRes.data;

        const total = targets.length;
        const completed = subs.length; // actual completed submissions (839)
        const remaining = Math.max(0, total - completed);

        setStats({ total, completed, remaining });
        setLoading(false);
      })
      .catch(err => {
        console.error("Error loading target status:", err);
        setLoading(false);
      });
  }, []);

  if (loading) return <div style={{ padding: '40px', textAlign: 'center', color: theme.textMuted }}>Loading Target Status...</div>;

  return (
    <div style={{ padding: isMobile ? '10px' : '20px', backgroundColor: '#f1f5f9', height: '100%', display: 'flex', justifyContent: 'center', boxSizing: 'border-box', maxWidth: '100vw', overflowX: 'hidden' }}>
      <div style={{ width: '100%', maxWidth: '800px', backgroundColor: 'white', borderRadius: '8px', padding: isMobile ? '16px' : '40px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', textAlign: 'center', marginTop: isMobile ? '0' : '20px', boxSizing: 'border-box' }}>
        <h1 style={{ color: theme.navy, marginBottom: isMobile ? '16px' : '30px', borderBottom: `2px solid ${theme.border}`, paddingBottom: isMobile ? '10px' : '15px', fontSize: isMobile ? '18px' : '32px' }}>Target Status Overview</h1>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(3, 1fr)', gap: isMobile ? '10px' : '20px' }}>
           <div style={{ padding: isMobile ? '14px' : '30px', backgroundColor: '#f8fafc', borderRadius: '8px', border: `1px solid ${theme.border}` }}>
              <h3 style={{ margin: 0, color: theme.textMuted, fontSize: '14px', textTransform: 'uppercase', letterSpacing: '1px' }}>Total Targets</h3>
              <p style={{ margin: isMobile ? '8px 0 0 0' : '15px 0 0 0', fontSize: isMobile ? '26px' : '42px', fontWeight: 'bold', color: theme.navy }}>{stats.total}</p>
              <p style={{ margin: '5px 0 0 0', fontSize: '12px', color: theme.textMuted, fontWeight: 'bold' }}>Google Verified</p>
           </div>
           <div style={{ padding: isMobile ? '14px' : '30px', backgroundColor: '#f0fdf4', borderRadius: '8px', border: '1px solid #bbf7d0' }}>
              <h3 style={{ margin: 0, color: '#166534', fontSize: '14px', textTransform: 'uppercase', letterSpacing: '1px' }}>Completed</h3>
              <p style={{ margin: isMobile ? '8px 0 0 0' : '15px 0 0 0', fontSize: isMobile ? '26px' : '42px', fontWeight: 'bold', color: theme.success }}>{stats.completed}</p>
           </div>
           <div style={{ padding: isMobile ? '14px' : '30px', backgroundColor: '#fef2f2', borderRadius: '8px', border: '1px solid #fecaca' }}>
              <h3 style={{ margin: 0, color: '#991b1b', fontSize: '14px', textTransform: 'uppercase', letterSpacing: '1px' }}>Remaining</h3>
              <p style={{ margin: isMobile ? '8px 0 0 0' : '15px 0 0 0', fontSize: isMobile ? '26px' : '42px', fontWeight: 'bold', color: theme.danger }}>{stats.remaining}</p>
           </div>
        </div>
      </div>
    </div>
  );
}

export default TargetStatusTab;