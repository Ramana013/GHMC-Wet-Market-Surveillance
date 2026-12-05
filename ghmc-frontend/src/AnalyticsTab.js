import React, { useState, useEffect } from 'react';
import axios from 'axios';
import Analytics from './Analytics';

// We receive submissions from App.js to ensure proper zone calculation
// (the previous version was fetching raw data and failing to map zones correctly)
function AnalyticsTab({ submissions }) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // If submissions are passed from parent, use them directly
    if (submissions && submissions.length > 0) {
      setData(submissions);
      setLoading(false);
    } else {
      // Fallback in case the tab is opened directly without parent data
      axios.get('/api/submissions/')
        .then(res => {
          const processed = res.data.map(sub => ({
             ...sub,
             calculatedZone: sub.raw_data?.x6 || "Unknown Zone"
          }));
          setData(processed);
          setLoading(false);
        })
        .catch(err => {
          console.error("Error loading analytics:", err);
          setLoading(false);
        });
    }
  }, [submissions]);

  if (loading) return <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Loading Analytics Data...</div>;

  return (
    <div style={{ padding: '20px', backgroundColor: '#f1f5f9', height: '100%', overflowY: 'auto' }}>
      <div style={{ maxWidth: '100%', margin: '0 auto' }}>
        <Analytics data={data} />
      </div>
    </div>
  );
}

export default AnalyticsTab;