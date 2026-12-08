import React, { useMemo } from 'react';

function Analytics({ data }) {
  // 1. Calculate Zone Stats
  const zoneStats = useMemo(() => {
    const stats = {};
    data.forEach(sub => {
      // Keep all zones, but fallback safely if empty
      const zone = sub.calculatedZone || sub.raw_data?.x6 || "Unassigned";
      if (zone && zone.trim() !== "") {
        stats[zone] = (stats[zone] || 0) + 1;
      }
    });
    return Object.entries(stats).sort((a, b) => b[1] - a[1]);
  }, [data]);

  // 2. Calculate Officer Stats (Total)
  const officerStats = useMemo(() => {
    const stats = {};
    data.forEach(sub => {
      // Only add if the officer name exists and is not empty
      const officer = sub.zonal_officer_name;
      if (officer && officer.trim() !== "" && officer !== "Unknown Officer") {
        stats[officer] = (stats[officer] || 0) + 1;
      }
    });
    return Object.entries(stats).sort((a, b) => b[1] - a[1]);
  }, [data]);

  // 3. Calculate Enumerator Stats (Total)
  const enumeratorStats = useMemo(() => {
    const stats = {};
    data.forEach(sub => {
      // Only add if the enumerator name exists and is not empty
      const enumerator = sub.submitted_by;
      if (enumerator && enumerator.trim() !== "" && enumerator !== "Unknown Enumerator") {
        stats[enumerator] = (stats[enumerator] || 0) + 1;
      }
    });
    return Object.entries(stats).sort((a, b) => b[1] - a[1]);
  }, [data]);

  // 4. Calculate Daily Stats per Officer
  const dailyOfficerStats = useMemo(() => {
    const stats = {};
    data.forEach(sub => {
      const officer = sub.zonal_officer_name;
      const rawDate = sub.date_of_assessment;

      // Only add if both officer and date exist and are valid
      if (officer && officer.trim() !== "" && officer !== "Unknown Officer" && rawDate) {
        const date = rawDate.includes('T') ? rawDate.split('T')[0] : rawDate;

        const key = `${officer}|${date}`;
        if (!stats[key]) {
          stats[key] = { officer, date, count: 0 };
        }
        stats[key].count += 1;
      }
    });

    return Object.values(stats).sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return a.officer.localeCompare(b.officer);
    });
  }, [data]);

  // 5. Calculate Daily Stats per Enumerator (Person)
  const dailyPersonStats = useMemo(() => {
    const stats = {};
    data.forEach(sub => {
      const person = sub.submitted_by;
      const rawDate = sub.date_of_assessment;

      // Only add if both enumerator and date exist and are valid
      if (person && person.trim() !== "" && person !== "Unknown Enumerator" && rawDate) {
        const date = rawDate.includes('T') ? rawDate.split('T')[0] : rawDate;

        const key = `${person}|${date}`;
        if (!stats[key]) {
          stats[key] = { person, date, count: 0 };
        }
        stats[key].count += 1;
      }
    });

    return Object.values(stats).sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return a.person.localeCompare(b.person);
    });
  }, [data]);

  // --- WORKING DAYS CALCULATION LOGIC ---
  const workingDaysStats = useMemo(() => {
    // 1. Calculate total expected working days (Static)
    let expectedWorkingDays = 0;
    let currentDate = new Date(2026, 10, 25); // Nov 25, 2026
    const endDate = new Date(2026, 11, 31); // Dec 31, 2026

    // Define Festival Holidays
    const holidayDates = [
      '2026-12-25', // Christmas
    ];

    while (currentDate <= endDate) {
      const dayOfWeek = currentDate.getDay(); // 5 = Friday, 6 = Saturday
      const dateString = currentDate.toISOString().split('T')[0];

      const isWeekend = dayOfWeek === 5 || dayOfWeek === 6;
      const isFestival = holidayDates.includes(dateString);

      if (!isWeekend && !isFestival) {
        expectedWorkingDays++;
      }
      currentDate.setDate(currentDate.getDate() + 1);
    }

    // 2. Calculate Days Worked (Dynamic from Data)
    const uniqueWorkedDates = new Set();
    data.forEach(sub => {
      const rawDate = sub.date_of_assessment;
      if (rawDate) {
        const dateStr = rawDate.includes('T') ? rawDate.split('T')[0] : rawDate;
        const d = new Date(dateStr);
        const dayOfWeek = d.getDay();
        // Only count as "worked" if it's not a Friday or Saturday
        if (dayOfWeek !== 5 && dayOfWeek !== 6) {
          uniqueWorkedDates.add(dateStr);
        }
      }
    });

    return {
      expected: expectedWorkingDays,
      worked: uniqueWorkedDates.size
    };
  }, [data]);

  const maxZoneCount = Math.max(...zoneStats.map(s => s[1]), 1);
  const maxOfficerCount = Math.max(...officerStats.map(s => s[1]), 1);
  const maxEnumeratorCount = Math.max(...enumeratorStats.map(s => s[1]), 1);

  // Reusable styles for the cards
  const cardStyle = {
    backgroundColor: 'white',
    borderRadius: '8px',
    padding: '20px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
    display: 'flex',
    flexDirection: 'column',
  };

  const tableContainerStyle = {
    maxHeight: '350px',
    overflowY: 'auto',
    marginTop: '15px',
    border: '1px solid #e2e8f0',
    borderRadius: '4px'
  };

  const tableRowStyle = (index) => ({
    borderBottom: '1px solid #e2e8f0',
    backgroundColor: index % 2 === 0 ? 'white' : '#fcfcfc'
  });

  const badgeStyle = {
    backgroundColor: '#ebf8ff',
    color: '#2b6cb0',
    padding: '4px 8px',
    borderRadius: '12px',
    fontWeight: 'bold',
    fontSize: '12px',
    display: 'inline-block'
  };

  return (
    <div style={{ paddingBottom: '20px' }}>
      <h2 style={{ marginTop: 0, color: '#2c3e50', marginBottom: '20px' }}>Dashboard Analytics</h2>

      {/* WORKING DAYS SECTION */}
      <div style={{ display: 'flex', gap: '20px', marginBottom: '20px' }}>
        <div style={{ flex: 1, backgroundColor: 'white', borderRadius: '8px', padding: '15px 20px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', borderLeft: '4px solid #3b82f6', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <p style={{ margin: 0, fontSize: '13px', color: '#64748b', fontWeight: 'bold' }}>Expected Working Days</p>
            <p style={{ margin: '5px 0 0 0', fontSize: '12px', color: '#94a3b8' }}>Nov 25, 2026 - Dec 31, 2026</p>
          </div>
          <div style={{ fontSize: '32px', fontWeight: 'bold', color: '#3b82f6' }}>{workingDaysStats.expected}</div>
        </div>

        <div style={{ flex: 1, backgroundColor: 'white', borderRadius: '8px', padding: '15px 20px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', borderLeft: '4px solid #10b981', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <p style={{ margin: 0, fontSize: '13px', color: '#64748b', fontWeight: 'bold' }}>Days Worked Till Date</p>
            <p style={{ margin: '5px 0 0 0', fontSize: '12px', color: '#94a3b8' }}>Based on submitted surveys</p>
          </div>
          <div style={{ fontSize: '32px', fontWeight: 'bold', color: '#10b981' }}>{workingDaysStats.worked}</div>
        </div>
      </div>

      {/* GRID LAYOUT FOR CHARTS */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '20px', alignContent: 'start' }}>

        {/* ZONE WISE BAR CHART */}
        <div style={cardStyle}>
          <h3 style={{ borderBottom: '2px solid #e2e8f0', paddingBottom: '10px', margin: 0, color: '#1e293b' }}>Zone-Wise Completed Sites</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '15px', overflowY: 'auto' }}>
            {zoneStats.map(([zone, count]) => (
              <div key={zone} style={{ display: 'flex', alignItems: 'center', fontSize: '13px' }}>
                <div style={{ width: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 'bold' }} title={zone}>{zone}</div>
                <div style={{ flex: 1, backgroundColor: '#e2e8f0', height: '20px', borderRadius: '4px', overflow: 'hidden', margin: '0 10px' }}>
                  <div style={{ width: `${(count / maxZoneCount) * 100}%`, backgroundColor: '#3498db', height: '100%' }}></div>
                </div>
                <div style={{ width: '40px', textAlign: 'right', fontWeight: 'bold' }}>{count}</div>
              </div>
            ))}
          </div>
        </div>

        {/* OFFICER WISE BAR CHART */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #e2e8f0', paddingBottom: '10px' }}>
            <h3 style={{ margin: 0, color: '#1e293b' }}>Zonal Officer-Wise Completed Sites</h3>
            <span style={{ backgroundColor: '#f1f5f9', padding: '4px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', color: '#334155' }}>
                            Total Zonal Officers: {officerStats.length}
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '15px', overflowY: 'auto', maxHeight: '260px', paddingRight: '5px' }}>
            {officerStats.map(([officer, count]) => (
              <div key={officer} style={{ display: 'flex', alignItems: 'center', fontSize: '13px' }}>
                <div style={{ width: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 'bold' }} title={officer}>{officer}</div>
                <div style={{ flex: 1, backgroundColor: '#e2e8f0', height: '20px', borderRadius: '4px', overflow: 'hidden', margin: '0 10px' }}>
                  <div style={{ width: `${(count / maxOfficerCount) * 100}%`, backgroundColor: '#2ecc71', height: '100%' }}></div>
                </div>
                <div style={{ width: '40px', textAlign: 'right', fontWeight: 'bold' }}>{count}</div>
              </div>
            ))}
          </div>
        </div>

        {/* ENUMERATOR WISE BAR CHART */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #e2e8f0', paddingBottom: '10px' }}>
            <h3 style={{ margin: 0, color: '#1e293b' }}>Enumerator-Wise Completed Sites</h3>
            <span style={{ backgroundColor: '#f1f5f9', padding: '4px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', color: '#334155' }}>
             Total Enumerators: {enumeratorStats.length}
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '15px', overflowY: 'auto', maxHeight: '260px', paddingRight: '5px' }}>
            {enumeratorStats.map(([enumerator, count]) => (
              <div key={enumerator} style={{ display: 'flex', alignItems: 'center', fontSize: '13px' }}>
                <div style={{ width: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 'bold' }} title={enumerator}>{enumerator}</div>
                <div style={{ flex: 1, backgroundColor: '#e2e8f0', height: '20px', borderRadius: '4px', overflow: 'hidden', margin: '0 10px' }}>
                  <div style={{ width: `${(count / maxEnumeratorCount) * 100}%`, backgroundColor: '#9b59b6', height: '100%' }}></div>
                </div>
                <div style={{ width: '40px', textAlign: 'right', fontWeight: 'bold' }}>{count}</div>
              </div>
            ))}
          </div>
        </div>

        {/* DAILY PERFORMANCE BY OFFICER TABLE */}
        <div style={cardStyle}>
          <h3 style={{ borderBottom: '2px solid #e2e8f0', paddingBottom: '10px', margin: 0, color: '#1e293b' }}>Sites Completed Daily - Zonal Officer</h3>
          <div style={tableContainerStyle}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
              <thead style={{ position: 'sticky', top: 0, backgroundColor: '#f8f9fa', zIndex: 1 }}>
                <tr>
                  <th style={{ padding: '10px', borderBottom: '2px solid #cbd5e1' }}>Date</th>
                  <th style={{ padding: '10px', borderBottom: '2px solid #cbd5e1' }}>Officer Name</th>
                  <th style={{ padding: '10px', borderBottom: '2px solid #cbd5e1', textAlign: 'center' }}>Surveys</th>
                </tr>
              </thead>
              <tbody>
                {dailyOfficerStats.map((stat, index) => (
                  <tr key={`officer-${index}`} style={tableRowStyle(index)}>
                    <td style={{ padding: '8px 10px', fontWeight: 'bold', color: '#4a5568' }}>{stat.date}</td>
                    <td style={{ padding: '8px 10px' }}>{stat.officer}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                      <span style={badgeStyle}>{stat.count}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* DAILY PERFORMANCE BY ENUMERATOR (PERSON) TABLE */}
        <div style={cardStyle}>
          <h3 style={{ borderBottom: '2px solid #e2e8f0', paddingBottom: '10px', margin: 0, color: '#1e293b' }}>Sites Completed Daily - Enumerator</h3>
          <div style={tableContainerStyle}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
              <thead style={{ position: 'sticky', top: 0, backgroundColor: '#f8f9fa', zIndex: 1 }}>
                <tr>
                  <th style={{ padding: '10px', borderBottom: '2px solid #cbd5e1' }}>Date</th>
                  <th style={{ padding: '10px', borderBottom: '2px solid #cbd5e1' }}>Enumerator (Submitted By)</th>
                  <th style={{ padding: '10px', borderBottom: '2px solid #cbd5e1', textAlign: 'center' }}>Surveys</th>
                </tr>
              </thead>
              <tbody>
                {dailyPersonStats.map((stat, index) => (
                  <tr key={`person-${index}`} style={tableRowStyle(index)}>
                    <td style={{ padding: '8px 10px', fontWeight: 'bold', color: '#4a5568' }}>{stat.date}</td>
                    <td style={{ padding: '8px 10px' }}>{stat.person}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                      <span style={{...badgeStyle, backgroundColor: '#e6fffa', color: '#319795'}}>{stat.count}</span>
                    </td>
                  </tr>
                ))}
                {dailyPersonStats.length === 0 && (
                  <tr>
                    <td colSpan="3" style={{ padding: '20px', textAlign: 'center', color: '#a0aec0' }}>No data available</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  );
}

export default Analytics;