import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import App from './App';
import AnalyticsPage from './AnalyticsPage';
import TargetStatusPage from './TargetStatusPage';

function AppRouter() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/targets" element={<TargetStatusPage />} />
      </Routes>
    </Router>
  );
}

export default AppRouter;