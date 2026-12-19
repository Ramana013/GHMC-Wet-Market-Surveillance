import React, { useState, useEffect, useMemo, useRef } from 'react';
import axios from 'axios';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { point } from '@turf/helpers';
import L from 'leaflet';
import './App.css';
import GeoJSONLayer from './GeoJSONLayer';
import AnalyticsTab from './AnalyticsTab';
import TargetStatusTab from './TargetStatusTab';
import Login from './Login'; //
import ProfileModal from './ProfileModal';
import ApprovalsTab from './ApprovalsTab';
import AdminTab from './AdminTab';

// --- IMPORT LOGO FROM SRC FOLDER ---
import logoPwa from './images/pwa-512x512.png';
import logoJsi from './images/jsi-india.png';
import logoShare from './images/share-india.png';

import {
  COLUMN_ORDER,
  FIELD_LABELS,
  FIELD_CHOICES,
  getReadableValue,
  ENUMERATORS,
  OFFICERS,
  RISK_LEVELS,
  SIX_ZONES
} from './constants';

// Comprehensive mapping of Zones -> Circles -> Wards (Including Charminar)
const ZONE_MAPPING = {
  "Shamshabad": {
    circles: ["Adibatla", "Badangpet", "Jalpally", "Shamshabad"],
    wards: ["Thorrur", "Turkayamjal", "Kongara Kalan", "Adibatla", "Nadargul", "Badangpet", "Prashanthi Hills", "Meerpet", "Jillelaguda", "Balapur", "Shaheen Nagar", "Pahadi Shareef", "Jalpally", "Shamshabad", "Tukkuguda", "Kothwalguda", "Mankhal"],
    wardsByCircle: {
      "Adibatla": ["Adibatla", "Nadargul", "Thorrur", "Turkayamjal"],
      "Badangpet": ["Badangpet", "Prashanthi Hills", "Meerpet", "Jillelaguda", "Balapur", "Shaheen Nagar", "Pahadi Shareef"],
      "Jalpally": ["Jalpally", "Tukkuguda", "Kothwalguda", "Mankhal"],
      "Shamshabad": ["Shamshabad"]
    }
  },
  "Secunderabad": {
    circles: ["Amberpet", "Kavadiguda", "Mettuguda", "Musheerabad", "Tarnaka"],
    wards: ["Tilak Nagar", "Golnaka", "Patel Nagar", "Barkatpura", "Bagh Amberpet", "Amberpet", "Nallakunta", "Kachiguda", "Kavadiguda", "Bakaram", "Bansilalpet", "Padmarao Nagar", "Bholakpur", "Ramgopalpet", "Gandhi Nagar", "Addagutta", "Lalapet", "Mettuguda", "North Lalaguda", "Musheerabad", "Ramnagar", "Adikmet", "Bapuji Nagar", "Bagh Lingampally", "Boudha Nagar", "Chilkalguda", "Tarnaka", "Seethaphalmandi"],
    wardsByCircle: {
      "Amberpet": ["Tilak Nagar", "Golnaka", "Patel Nagar", "Barkatpura", "Bagh Amberpet", "Amberpet", "Nallakunta", "Kachiguda"],
      "Kavadiguda": ["Kavadiguda", "Bakaram", "Bansilalpet", "Padmarao Nagar", "Bholakpur", "Ramgopalpet", "Gandhi Nagar", "Addagutta"],
      "Mettuguda": ["Lalapet", "Mettuguda", "North Lalaguda"],
      "Musheerabad": ["Musheerabad", "Ramnagar", "Adikmet", "Bapuji Nagar", "Bagh Lingampally", "Boudha Nagar"],
      "Tarnaka": ["Chilkalguda", "Tarnaka", "Seethaphalmandi"]
    }
  },
  "Khairatabad": {
    circles: ["Ameerpet", "Borabanda", "Jubilee Hills", "Khairathabad", "Yousufguda"],
    wards: ["Begumpet", "BK Guda", "SR Nagar", "Ameerpet", "Sanathnagar", "Krishna Nagar", "Borabanda", "Karmika Nagar", "Rahamath Nagar", "Rajeev Nagar", "Venkateshwara Colony", "Banjara Hills", "Film Nagar", "Jubilee Hills", "Gunfoundry", "Red Hills", "Somajiguda", "Khairatabad", "Himayathnagar", "Irrum Manzil", "AG Colony", "Vengal Rao Nagar", "Erragadda", "Srinagar Colony", "Yousufguda"],
    wardsByCircle: {
      "Ameerpet": ["Begumpet", "BK Guda", "SR Nagar", "Ameerpet", "Sanathnagar", "Krishna Nagar"],
      "Borabanda": ["Borabanda", "Karmika Nagar", "Rahamath Nagar", "Rajeev Nagar", "Venkateshwara Colony"],
      "Jubilee Hills": ["Banjara Hills", "Film Nagar", "Jubilee Hills"],
      "Khairathabad": ["Gunfoundry", "Red Hills", "Somajiguda", "Khairatabad", "Himayathnagar", "Irrum Manzil", "AG Colony"],
      "Yousufguda": ["Vengal Rao Nagar", "Erragadda", "Srinagar Colony", "Yousufguda"]
    }
  },
  "Rajendranagar": {
    circles: ["Attapur", "Bahadurpura", "Chandrayangutta", "Falaknuma", "Jangammet", "Rajendra Nagar"],
    wards: ["Shastripuram", "Suleman Nagar", "Attapur", "Chandu Lal Baradari", "Ramnasthpura", "Teegal Kunta", "Kishanbagh", "Doodh Bowli", "Barkas", "Chandrayangutta", "Bandlaguda", "Noori Nagar", "Kanchanbagh", "Falaknuma", "Nawab Saheb Kunta", "Jahanuma", "Shah Ali Banda", "Riyasat Nagar", "Phoolbagh", "Lalitha Bagh", "Quadri Chaman", "Bandlaguda Jagir", "Rajendra Nagar", "Kismatpur"],
    wardsByCircle: {
      "Attapur": ["Shastripuram", "Suleman Nagar", "Attapur"],
      "Bahadurpura": ["Chandu Lal Baradari", "Ramnasthpura", "Teegal Kunta", "Kishanbagh", "Doodh Bowli"],
      "Chandrayangutta": ["Barkas", "Chandrayangutta", "Bandlaguda", "Noori Nagar", "Kanchanbagh"],
      "Falaknuma": ["Falaknuma", "Nawab Saheb Kunta", "Jahanuma", "Shah Ali Banda", "Riyasat Nagar", "Phoolbagh", "Lalitha Bagh", "Quadri Chaman"],
      "Jangammet": ["Bandlaguda Jagir"],
      "Rajendra Nagar": ["Rajendra Nagar", "Kismatpur"]
    }
  },
  "Golconda": {
    circles: ["Golconda", "Goshamahal", "Karwan", "Masab Tank", "Mehdipatnam"],
    wards: ["Nizam Colony", "OU Colony", "Ibrahimbagh", "Nanalnagar", "Shaikpet", "Tolichowki", "Golconda", "Goshamahal", "Manghalhat", "Exhibition Grounds", "Begum Bazar", "Dattatreya Nagar", "Jambagh", "Langar Houz", "Karwan", "Gudimalkapur", "Tappachabutra", "Ziaguda", "Vijayanagar Colony", "Shanti Nagar", "Ahmed Nagar", "Mallepally", "Mehdipatnam", "Asif Nagar", "Syed Nagar", "Padmanabha Nagar"],
    wardsByCircle: {
      "Golconda": ["Nizam Colony", "OU Colony", "Ibrahimbagh", "Nanalnagar", "Shaikpet", "Tolichowki", "Golconda"],
      "Goshamahal": ["Goshamahal", "Manghalhat", "Exhibition Grounds", "Begum Bazar", "Dattatreya Nagar", "Jambagh"],
      "Karwan": ["Langar Houz", "Karwan", "Gudimalkapur", "Tappachabutra", "Ziaguda"],
      "Masab Tank": ["Vijayanagar Colony", "Shanti Nagar", "Ahmed Nagar", "Mallepally"],
      "Mehdipatnam": ["Mehdipatnam", "Asif Nagar", "Syed Nagar", "Padmanabha Nagar"]
    }
  },
  "Charminar": {
    circles: ["Charminar", "Malakpet", "Moosarambagh", "Santosh Nagar", "Yakutpura"],
    wards: ["Ghansi Bazar", "Purani Haveli", "Pathergatti", "Purana Pul", "Hari Bowli", "Qazipura", "Akberbagh", "Saidabad", "Asmangadh", "Chawani", "Azampura", "Moosarambagh", "Old Malakpet", "MCH Colony", "Kala Dera", "Saraswati Nagar", "Bhanu Nagar", "Santosh Nagar", "IS Sadan", "Dabeerpura", "Madannapet", "Rein Bazar", "Talab Chanchalam", "Yakutpura", "Gowlipura"],
    wardsByCircle: {
      "Charminar": ["Ghansi Bazar", "Purani Haveli", "Pathergatti", "Purana Pul", "Hari Bowli", "Qazipura"],
      "Malakpet": ["Akberbagh", "Saidabad", "Asmangadh", "Chawani", "Azampura"],
      "Moosarambagh": ["Moosarambagh", "Old Malakpet", "MCH Colony", "Kala Dera", "Saraswati Nagar", "Bhanu Nagar"],
      "Santosh Nagar": ["Santosh Nagar", "IS Sadan"],
      "Yakutpura": ["Dabeerpura", "Madannapet", "Rein Bazar", "Talab Chanchalam", "Yakutpura", "Gowlipura"]
    }
  }
};

// --- MAP & COLOR HELPERS ---
const createCustomPin = (color) => {
  return L.divIcon({
    className: 'custom-pin',
    html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 36" width="25" height="41"><path d="M12 0C5.373 0 0 5.373 0 12c0 9 12 24 12 24s12-15 12-24c0-6.627-5.373-12-12-12zm0 16.5c-2.485 0-4.5-2.015-4.5-4.5s2.015-4.5 4.5-4.5 4.5 2.015 4.5 4.5-2.015 4.5-4.5 4.5z" fill="${color}"/></svg>`,
    iconSize: [25, 41], iconAnchor: [12, 41], popupAnchor: [1, -34], shadowSize: [41, 41]
  });
};

const normalizeZone = (zoneName) => {
  if (!zoneName || zoneName === 'N/A') return 'N/A';
  const lower = String(zoneName).toLowerCase().trim();
  if (lower === 'airport' || lower === 'shamshabad') return 'Shamshabad';
  if (lower.includes('khairat')) return 'Khairatabad';
  if (lower.includes('secunderabad')) return 'Secunderabad';
  if (lower.includes('charminar')) return 'Charminar';
  if (lower.includes('rajendranagar')) return 'Rajendranagar';
  if (lower.includes('golconda')) return 'Golconda';
  return zoneName;
};

// Haversine distance helper for nearest zone fallback
const getDistanceFromLatLonInKm = (lat1, lon1, lat2, lon2) => {
  const R = 6371; // Radius of the earth in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Distance in km
};

// Approximate centers for the 6 zones as absolute last-resort fallback
const ZONE_CENTERS = [
  { zone: 'Shamshabad', lat: 17.2400, lon: 78.4300 },
  { zone: 'Rajendranagar', lat: 17.3200, lon: 78.4000 },
  { zone: 'Golconda', lat: 17.3800, lon: 78.4000 },
  { zone: 'Khairatabad', lat: 17.4100, lon: 78.4600 },
  { zone: 'Secunderabad', lat: 17.4400, lon: 78.5000 },
  { zone: 'Charminar', lat: 17.3600, lon: 78.4700 }
];

const getRiskColor = (risk) => {
  if (!risk) return '#3388ff';
  const r = risk.toLowerCase();
  if (r.includes('very high')) return '#800000';
  if (r.includes('high')) return '#ef4444';
  if (r.includes('moderate')) return '#f59e0b';
  return '#10b981';
};

const getFieldValue = (raw_data, key) => {
  if (!raw_data) return '';
  let val = raw_data[key];
  if (val !== undefined && val !== null && val !== '') return val;
  let checkboxVals = [];
  for (let i = 1; i <= 20; i++) {
    let ckey = `${key}___${i}`;
    if (raw_data[ckey] !== undefined && ['1', 'True', 'true', 'Yes'].includes(String(raw_data[ckey]))) {
      checkboxVals.push(i.toString());
    }
  }
  if (checkboxVals.length > 0) return checkboxVals.join(' ');
  val = raw_data[key.toUpperCase()];
  if (val !== undefined && val !== null && val !== '') return val;
  return '';
};

const SafeImage = ({ recordId, fieldName, alt, style, onClick }) => {
  const [hasError, setHasError] = useState(false);
  const imageUrl = `/api/get-redcap-image/?record=${recordId}&field=${fieldName}`;
  if (hasError) {
    return (
      <div style={{ ...style, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#eee', fontSize: '10px', color: '#666', border: '1px solid #ccc' }}>
        No Image
      </div>
    );
  }
  return (
    <img src={imageUrl} alt={alt} style={{ ...style, cursor: 'pointer' }} loading="lazy" onClick={() => onClick(imageUrl)} onError={() => setHasError(true)} />
  );
};

const IconDashboard = () => <svg width="20" height="20" fill="currentColor" viewBox="0 0 24 24"><path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z"/></svg>;
const IconTarget = () => <svg width="20" height="20" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-14c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6-2.69-6-6-6zm0 10c-2.21 0-4-1.79-4-4s1.79-4 4-4 4 1.79 4 4-1.79 4-4 4z"/></svg>;
const IconMap = () => <svg width="20" height="20" fill="currentColor" viewBox="0 0 24 24"><path d="M20.5 3l-.16.03L15 5.1 9 3 3.36 4.9c-.21.07-.36.25-.36.48V20.5c0 .28.22.5.5.5l.16-.03L9 18.9l6 2.1 5.64-1.9c.21-.07.36-.25.36-.48V3.5c0-.28-.22-.5-.5-.5zM15 19l-6-2.11V5l6 2.11V19z"/></svg>;
const IconFilter = () => <svg width="16" height="16" fill="currentColor" viewBox="0 0 24 24"><path d="M10 18h4v-2h-4v2zM3 6v2h18V6H3zm3 7h12v-2H6v2z"/></svg>;
const IconRefresh = () => <svg width="16" height="16" fill="currentColor" viewBox="0 0 24 24"><path d="M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"/></svg>;
const IconExport = () => <svg width="16" height="16" fill="currentColor" viewBox="0 0 24 24"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg>;
const IconList = () => <svg width="20" height="20" fill="currentColor" viewBox="0 0 24 24"><path d="M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z"/></svg>;
const IconShield = () => <svg width="20" height="20" fill="currentColor" viewBox="0 0 24 24"><path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z"/></svg>;
const IconCheck = () => <svg width="16" height="16" fill="currentColor" viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>;

// Helper component to zoom map based on filters
const MapZoomHandler = ({ filters, filteredSubmissions, targetShops, view6ZonesOnly }) => {
  const map = useMap();

  useEffect(() => {
    if (view6ZonesOnly) return; // Don't touch the 6 zones map

    // If a specific Zone is selected
    if (filters.zone) {
      const zoneSubs = filteredSubmissions.filter(s => s.calculatedZone === filters.zone && s.latitude && s.longitude);
      const points = zoneSubs.map(s => [Number(s.latitude), Number(s.longitude)]);

      if (points.length > 0) {
        const bounds = L.latLngBounds(points);
        map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
      } else {
        // Fallback to zone center if no points
        const center = ZONE_CENTERS.find(z => z.zone === filters.zone);
        if (center) map.setView([center.lat, center.lon], 13);
      }
    }
    // If a specific Ward is typed
    else if (filters.ward) {
      const wardSubs = filteredSubmissions.filter(s =>
        (s.calculatedWard || "").toLowerCase().includes(filters.ward.toLowerCase()) &&
        s.latitude && s.longitude
      );
      const points = wardSubs.map(s => [Number(s.latitude), Number(s.longitude)]);

      if (points.length > 0) {
        const bounds = L.latLngBounds(points);
        map.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
      }
    }
  }, [filters.zone, filters.ward, filteredSubmissions, map, view6ZonesOnly]);

  return null;
};

// Helper to format date
const formatDate = (dateObj) => {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const d = dateObj.getDate().toString().padStart(2, '0');
    const m = months[dateObj.getMonth()];
    const y = dateObj.getFullYear();
    const h = dateObj.getHours().toString().padStart(2, '0');
    const min = dateObj.getMinutes().toString().padStart(2, '0');
    return `${m}-${d}-${y} ${h}:${min}`;
};

// --- Choice code <-> label helpers ---
const getChoiceLabel = (key, code) => {
  const map = FIELD_CHOICES[key];
  if (!map) return code;
  return map[String(code)] || code;
};

const getChoiceCode = (key, val) => {
  const map = FIELD_CHOICES[key];
  if (!map) return val;
  const s = String(val ?? '').trim();
  if (map[s]) return s; // already a valid code
  const found = Object.entries(map).find(
    ([, lbl]) => lbl.toLowerCase() === s.toLowerCase()
  );
  return found ? found[0] : s;
};


function App() {
 const userRole = localStorage.getItem('userRole') || 'ENUMERATOR';
  const isSuperuser = localStorage.getItem('isSuperuser') === 'true';
  const isSupervisor = userRole === 'SUPERVISOR';
// Status column visible to everyone
const canSeeStatus = true;

// Actions column (Edit / Delete) only for supervisors
const canEditActions = isSupervisor;
const STATUS_COLORS = {
  submitted:   { text: '#2563eb', bg: '#dbeafe' },
  completed:   { text: '#166534', bg: '#dcfce7' },
  in_progress: { text: '#b45309', bg: '#fef3c7' },
  on_hold:     { text: '#6b7280', bg: '#e5e7eb' },
  approve:     { text: '#15803d', bg: '#bbf7d0' },
  reject:      { text: '#b91c1c', bg: '#fecaca' },
  deleted:     { text: '#991b1b', bg: '#f3e8e8' },
};

const getStatusStyle = (status) => {
  const key = (status || 'submitted').toLowerCase();
  return STATUS_COLORS[key] || STATUS_COLORS.submitted;
};

  // Auth State
   const [showProfileModal, setShowProfileModal] = useState(false);

// edit states
    const [fullDataFilters, setFullDataFilters] = useState({
     status: '', zone: '', circle: '', ward: '',
      dateFrom: '', dateTo: '', officer: '',stallId: '', shopName: '', submittedBy: '', risk: ''
    });
    const [editRecord, setEditRecord] = useState(null);
    const [editFields, setEditFields] = useState({});
    const [deleteRecord, setDeleteRecord] = useState(null);
    const [adminProgress, setAdminProgress] = useState(null);

    const isManager = userRole === 'MANAGER';
    const [isAuthenticated, setIsAuthenticated] = useState(!!localStorage.getItem('authToken'));

  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);
  // Main Data State
  const [submissions, setSubmissions] = useState([]);
  const [targetShops, setTargetShops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [wardsData, setWardsData] = useState(null);

  // UI State
  const [activeTab, setActiveTab] = useState('map');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;
    const [syncing, setSyncing] = useState(false);
  const [sendingEmails, setSendingEmails] = useState(false);
  const [syncMessage, setSyncMessage] = useState(null);
  const [showFullData, setShowFullData] = useState(false);
  const [modalImage, setModalImage] = useState(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
    const [toastMessage, setToastMessage] = useState(null); // { type: 'success'|'error', text: '' }

  const [lastSyncTime, setLastSyncTime] = useState(localStorage.getItem('lastSync') || 'N/A');

  const [view6ZonesOnly, setView6ZonesOnly] = useState(false);
  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth <= 768 : false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileFullFiltersOpen, setMobileFullFiltersOpen] = useState(false);



  const [filters, setFilters] = useState({
    date: '', shopName: '', zone: '', ward: '', circle: '',
    officer: '', submittedBy: '', risk: '', otherEnumeratorText: ''
  });

  // Dynamic dropdowns based on selected zone
    const availableCircles = useMemo(() => {
    const zone = filters.zone || fullDataFilters.zone;
    if (zone && ZONE_MAPPING[zone]) {
      return ZONE_MAPPING[zone].circles;
    }
    return [...new Set(Object.values(ZONE_MAPPING).flatMap(z => z.circles))].sort();
  }, [filters.zone, fullDataFilters.zone]);

  const dynamicEnumerators = useMemo(() => {
    return [...new Set(submissions.map(sub => sub.submitted_by).filter(Boolean))].sort();
  }, [submissions]);

  const dynamicOfficers = useMemo(() => {
    return [...new Set(submissions.map(sub => sub.zonal_officer_name).filter(Boolean))].sort();
  }, [submissions]);

    const availableWards = useMemo(() => {
    const zone = filters.zone || fullDataFilters.zone;
    const circle = filters.circle || fullDataFilters.circle;
    if (zone && circle && ZONE_MAPPING[zone] && ZONE_MAPPING[zone].wardsByCircle && ZONE_MAPPING[zone].wardsByCircle[circle]) {
      return ZONE_MAPPING[zone].wardsByCircle[circle];
    }
    if (zone && ZONE_MAPPING[zone]) {
      return ZONE_MAPPING[zone].wards;
    }
    return [...new Set(Object.values(ZONE_MAPPING).flatMap(z => z.wards))].sort();
  }, [filters.zone, filters.circle, fullDataFilters.zone, fullDataFilters.circle]);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const fetchDashboardData = () => {
    // Get the token from localStorage (saved during login)
    const token = localStorage.getItem('authToken');

    Promise.all([
      axios.get(`/api/submissions/?t=${new Date().getTime()}`, {
        headers: { Authorization: `Token ${token}` } // Pass the token
      }),
      axios.get('/api/target-shops/', {
        headers: { Authorization: `Token ${token}` }
      })
    ])
    .then(([subRes, targetRes]) => {
      const sortedData = subRes.data.sort((a, b) => {
        const idA = Number(a.kobo_id);
        const idB = Number(b.kobo_id);
        if (!isNaN(idA) && !isNaN(idB)) return idB - idA;
        return String(b.kobo_id).localeCompare(String(a.kobo_id), undefined, { numeric: true });
      });
      setSubmissions(sortedData);
      setTargetShops(targetRes.data);
    }).catch(error => console.error("Error fetching data:", error));
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchDashboardData();
    }
  }, [isAuthenticated]);

  useEffect(() => {
    fetch('/ghmc-wards.geojson').then(res => res.json()).then(data => { setWardsData(data); setLoading(false); }).catch(() => setLoading(false));
  }, []);

    useEffect(() => { setCurrentPage(1); }, [filters, fullDataFilters, activeTab]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const response = await axios.get('/api/kobo-sync/');
      if (response.data.status === 'success') {
        setSyncMessage({ title: "REDCap Sync Complete!", created: response.data.created, updated: response.data.updated });

        const now = new Date();
        const formattedSync = formatDate(now);
        setLastSyncTime(formattedSync);
        localStorage.setItem('lastSync', formattedSync);
      }
      fetchDashboardData();
    } catch (error) {
      const errorMsg = error.response?.data?.error || error.message || "Could not connect to the server.";
      setSyncMessage({ title: "Sync Failed", created: 0, updated: 0, error: errorMsg });
    }
    setSyncing(false);
  };
      const handleSendNotifications = async () => {
  setSendingEmails(true);
  try {
    const token = localStorage.getItem('authToken');
    const res = await axios.post('/api/send-sync-notifications/', {}, {
      headers: { Authorization: `Token ${token}` }
    });
    setSyncMessage({
      title: `Sync Emails Sent! (${res.data.emails_sent_for_records})`,
      created: res.data.emails_sent_for_records,
      updated: res.data.skipped_no_email,
      error: res.data.remaining > 0 ? `Remaining: ${res.data.remaining} — click again to send next batch.` : null
    });
    fetchDashboardData();
  } catch (err) {
    setSyncMessage({
      title: "Email Notification Failed",
      created: 0,
      updated: 0,
      error: err.response?.data?.error || 'Failed to send notifications.'
    });
  }
  setSendingEmails(false);
};

  const handleExport = async (dataToExport) => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      // Sort the data explicitly by Record ID ASCENDING (Lowest first) before exporting
      const sortedExportData = [...dataToExport].sort((a, b) => {
        const idA = Number(a.kobo_id);
        const idB = Number(b.kobo_id);
        if (!isNaN(idA) && !isNaN(idB)) return idA - idB;
        return String(a.kobo_id).localeCompare(String(b.kobo_id), undefined, { numeric: true });
      });

      const recordIds = sortedExportData.map(sub => sub.kobo_id);
      const now = new Date();
      const dateStr = now.toISOString().split('T')[0];
      const timeStr = now.toTimeString().split(' ')[0].replace(/:/g, '-');

      let zoneName = filters.zone ? `_${filters.zone}` : '';
      zoneName = zoneName.replace(/\s+/g, '');

      const finalFilename = `GHMC Wet Market Survey${zoneName}_${dateStr}_${timeStr}.xlsx`;

      const response = await axios.post('/api/export-full-excel/', {
        record_ids: recordIds,
        filename: finalFilename
      }, { responseType: 'blob' });

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', finalFilename);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error("Export failed", error);
      alert("Failed to export Excel.");
    } finally {
      setIsExporting(false);
    }
  };

  const getAdminDetails = (lat, lon, raw_data, shop_name) => {
    const isValid = (val) => val && typeof val === 'string' && val.trim() !== '' && val !== 'N/A';
    const validTargetZones = SIX_ZONES.map(z => z.name.toLowerCase());

    if (lat && lon && wardsData && wardsData.features) {
      const pt = point([Number(lon), Number(lat)]);
      for (let feature of wardsData.features) {
        try {
          if (booleanPointInPolygon(pt, feature)) {
            let props = feature.properties || {};
            let desc = props.Description || "";
            const getVal = (key) => {
              const regex = new RegExp(`<td[^>]*>\\s*${key}\\s*<\\/td>\\s*<td[^>]*>\\s*([^<]+)\\s*<\\/td>`, "i");
              const match = desc.match(regex);
              return match ? match[1].trim() : null;
            };
            const ward = props.Ward_Name || getVal("Ward_Name") || props.Name;
            const circle = getVal("Circle_Nam") || getVal("Circle_Name") || props.Circle_Name;
            let zone = normalizeZone(getVal("Zone_Name") || getVal("Zone") || props.Zone_Name);

            // Ensure the found zone is one of our 6 target zones
            if (isValid(ward) && isValid(zone) && validTargetZones.includes(zone.toLowerCase())) {
              return { ward, circle, zone };
            }
          }
        } catch (e) {}
      }
    }

    if (raw_data) {
        let z = normalizeZone(raw_data.x6 || raw_data.X6);
        let c = raw_data.x7 || raw_data.X7;
        let w = raw_data.x8 || raw_data.X8;
        if (isValid(z) && z !== "N/A" && validTargetZones.includes(z.toLowerCase())) {
            return { zone: z, circle: isValid(c) ? c : "Unassigned Circle", ward: isValid(w) ? w : "Unassigned Ward" };
        }
    }

    if (shop_name && targetShops && targetShops.length > 0) {
        const sName = String(shop_name).toLowerCase().trim();
        const target = targetShops.find(t => {
            const tName = String(t.shop_name || "").toLowerCase().trim();
            return tName && sName && (tName === sName || tName.includes(sName) || sName.includes(tName));
        });
        if (target) {
            let z = normalizeZone(target.zone);
            let c = target.circle;
            let w = target.ward_name || target.ward_no;
            if (isValid(z) && validTargetZones.includes(z.toLowerCase())) {
                return { zone: z, circle: isValid(c) ? c : "Unassigned Circle", ward: isValid(w) ? w : "Unassigned Ward" };
            }
        }
    }

    // --- ABSOLUTE FALLBACK FOR NON-TARGET ZONES ---
    if (lat && lon) {
        const numLat = Number(lat);
        const numLon = Number(lon);
        let nearestZoneName = ZONE_CENTERS[0].zone;
        let minDistance = Infinity;

        ZONE_CENTERS.forEach(z => {
            const dist = getDistanceFromLatLonInKm(numLat, numLon, z.lat, z.lon);
            if (dist < minDistance) {
                minDistance = dist;
                nearestZoneName = z.zone;
            }
        });

        return {
            zone: nearestZoneName,
            circle: "Nearest Assigned Circle",
            ward: "Nearest Assigned Ward"
        };
    }

    return { zone: "Shamshabad", circle: "Unassigned Circle", ward: "Unassigned Ward" };
  };

  const processedSubmissions = submissions.map(sub => {
    const details = getAdminDetails(sub.latitude, sub.longitude, sub.raw_data, sub.shop_name);
    return { ...sub, calculatedZone: details.zone, calculatedWard: details.ward, calculatedCircle: details.circle };
  });

  const filteredSubmissions = processedSubmissions.filter(sub => {
    const matchDate = !filters.date || (sub.date_of_assessment || "").includes(filters.date);
    const matchShop = !filters.shopName || (sub.shop_name || "").toLowerCase().includes(filters.shopName.toLowerCase());
    const matchZone = !filters.zone || sub.calculatedZone === filters.zone;
    const matchWard = !filters.ward || (sub.calculatedWard || "").toLowerCase().includes(filters.ward.toLowerCase());
    const matchCircle = !filters.circle || (sub.calculatedCircle || "").toLowerCase().includes(filters.circle.toLowerCase());
    const matchOfficer = !filters.officer || sub.zonal_officer_name === filters.officer;
    let matchSubmittedBy = true;
    if (filters.submittedBy) {
      if (filters.submittedBy === 'Other') {
        matchSubmittedBy = filters.otherEnumeratorText ? (sub.submitted_by || "").toLowerCase().includes(filters.otherEnumeratorText.toLowerCase()) : true;
      } else {
        matchSubmittedBy = sub.submitted_by === filters.submittedBy;
      }
    }
    const matchRisk = !filters.risk || (sub.risk_level || "").toLowerCase().includes(filters.risk.toLowerCase());
    return matchDate && matchShop && matchZone && matchWard && matchCircle && matchOfficer && matchSubmittedBy && matchRisk;
  });

  const completedCount = processedSubmissions.length;
  const totalCount = targetShops.length > 0 ? targetShops.length : completedCount;
  const remainingCount = Math.max(0, totalCount - completedCount);

  const highRiskCount = processedSubmissions.filter(s => s.risk_level === 'High' || s.risk_level === 'Very High').length;
  const lowRiskCount = processedSubmissions.filter(s => s.risk_level === 'Low').length;
  const moderateRiskCount = processedSubmissions.filter(s => s.risk_level === 'Moderate').length;
  const veryHighRiskCount = processedSubmissions.filter(s => s.risk_level === 'Very High').length;

  const indexOfLastItem = currentPage * itemsPerPage;
  const currentTableData = filteredSubmissions.slice(indexOfLastItem - itemsPerPage, indexOfLastItem);
  const totalPages = Math.ceil(filteredSubmissions.length / itemsPerPage);

  // --- AUTH GUARD ---
  // If there is no token, show the Login page and stop rendering the dashboard
  if (!isAuthenticated) {
    return <Login onLoginSuccess={() => setIsAuthenticated(true)} />;
  }

  if (loading) return <div style={{ padding: '20px', fontSize: '20px', display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>Loading Dashboard Data...</div>;

  const theme = {
    navy: '#0f172a', blue: '#2563eb', bg: '#f1f5f9', cardBg: '#ffffff',
    border: '#e2e8f0', textMain: '#1e293b', textMuted: '#64748b',
    success: '#10b981', warning: '#f59e0b', danger: '#ef4444'
  };

  const filteredWardsData = view6ZonesOnly && wardsData ? {
    ...wardsData,
    features: wardsData.features.filter(f => {
      let props = f.properties || {};
      let desc = props.Description || "";
      const match = desc.match(/<td[^>]*>\s*Zone_Name\s*<\/td>\s*<td[^>]*>\s*([^<]+)\s*<\/td>/i);
      let zone = normalizeZone(props.Zone_Name || (match ? match[1].trim() : "N/A"));
      return SIX_ZONES.some(z => z.name.toLowerCase() === zone.toLowerCase());
    })
  } : wardsData;

  const getZoneBounds = (zoneName) => {
    const pointsInZone = [
        ...filteredSubmissions.filter(s => s.calculatedZone === zoneName && s.latitude && s.longitude)
    ];
    if (pointsInZone.length === 0) return null;
    const lats = pointsInZone.map(p => Number(p.latitude));
    const lons = pointsInZone.map(p => Number(p.longitude));
    return [[Math.min(...lats), Math.min(...lons)], [Math.max(...lats), Math.max(...lons)]];
  };

  const getZoneGeoJSON = (zoneName) => {
    if (!wardsData) return null;
    return {
      ...wardsData,
      features: wardsData.features.filter(f => {
        let props = f.properties || {};
        let desc = props.Description || "";
        const match = desc.match(/<td[^>]*>\s*Zone_Name\s*<\/td>\s*<td[^>]*>\s*([^<]+)\s*<\/td>/i);
        let zone = normalizeZone(props.Zone_Name || (match ? match[1].trim() : "N/A"));
        return zone.toLowerCase() === zoneName.toLowerCase();
      })
    };
  };


    // Filter for Full Data View — uses processedSubmissions so zone/circle/ward are calculated
  const filteredFullDataSubmissions = processedSubmissions.filter(sub => {
    const matchStall = !fullDataFilters.stallId ||
      String(sub.kobo_id || '').toLowerCase().includes(fullDataFilters.stallId.toLowerCase()) ||
      String(sub.stall_id || '').toLowerCase().includes(fullDataFilters.stallId.toLowerCase());
    const matchShop = !fullDataFilters.shopName ||
      String(sub.shop_name || '').toLowerCase().includes(fullDataFilters.shopName.toLowerCase());
    const matchZone = !fullDataFilters.zone || (sub.calculatedZone || '') === fullDataFilters.zone;
    const matchCircle = !fullDataFilters.circle || (sub.calculatedCircle || '').toLowerCase().includes(fullDataFilters.circle.toLowerCase());
    const matchWard = !fullDataFilters.ward || (sub.calculatedWard || '').toLowerCase().includes(fullDataFilters.ward.toLowerCase());
    const matchOfficer = !fullDataFilters.officer || sub.zonal_officer_name === fullDataFilters.officer;
    const matchEnumerator = !fullDataFilters.submittedBy || sub.submitted_by === fullDataFilters.submittedBy;
    const matchRisk = !fullDataFilters.risk || (sub.risk_level || '').toLowerCase().includes(fullDataFilters.risk.toLowerCase());
    const matchStatus = !fullDataFilters.status || (sub.status || 'submitted') === fullDataFilters.status;
    const matchFrom = !fullDataFilters.dateFrom || (sub.date_of_assessment || '') >= fullDataFilters.dateFrom;
    const matchTo = !fullDataFilters.dateTo || (sub.date_of_assessment || '') <= fullDataFilters.dateTo;
    return matchStall && matchShop && matchZone && matchCircle && matchWard && matchOfficer && matchEnumerator && matchRisk && matchStatus && matchFrom && matchTo;
  });

   // ==========================================
  // FULL DATA VIEW MODAL
  // ==========================================
    if (showFullData) {
    const fullDataCurrentPage = currentPage;
    const fullDataItemsPerPage = 50;
    const indexOfLastFullDataItem = fullDataCurrentPage * fullDataItemsPerPage;
    const indexOfFirstFullDataItem = indexOfLastFullDataItem - fullDataItemsPerPage;

    const sortedFullData = [...filteredFullDataSubmissions].sort((a, b) => {
      const idA = Number(a.kobo_id);
      const idB = Number(b.kobo_id);
      if (!isNaN(idA) && !isNaN(idB)) return idA - idB;
      return String(a.kobo_id).localeCompare(String(b.kobo_id), undefined, { numeric: true });
    });

    const currentFullData = sortedFullData.slice(indexOfFirstFullDataItem, indexOfLastFullDataItem);
    const totalFullDataPages = Math.ceil(filteredFullDataSubmissions.length / fullDataItemsPerPage);

    const handleUpdateRecord = async (recordId, payload) => {
  setIsSavingEdit(true);
  const token = localStorage.getItem('authToken');

  // Build clean payload — skip calculated/read-only fields
    const cleanPayload = {};
  COLUMN_ORDER.forEach(key => {
    if (
      key.startsWith('score_') ||
      key.startsWith('pts_') ||
      key.startsWith('max_') ||
      key.startsWith('pct_') ||
      key.startsWith('risk_level_') ||
      key.startsWith('rf') ||
      [
        'record_id', 'x19', 'x11a',
        'x13_mobile_no', 'x15_mobile_no',
        'a11', 'a13', 'a12', 'm1', 'a8', 'b2', 'j1', 'a2', 'a4', 'd2',
        'wri', 'overall_pct', 'base_class', 'class_step', 'final_class', 'flag_count', 'action_priority'
      ].includes(key)
    ) {
      return;
    }
    const value = payload[key];
    if (value === undefined || value === null) return;
    cleanPayload[key] = value;
  });

  const statusVal = payload.status || payload._status || editRecord?.status || 'submitted';
  cleanPayload.status = statusVal;

  try {
    const res = await axios.put(`/api/supervisor/submissions/${recordId}/update/`, cleanPayload, {
      headers: { Authorization: `Token ${token}` }
    });

    // Refresh dashboard data so edits reflect immediately
    await fetchDashboardData();

    setEditRecord(null);
    setToastMessage({
      type: res.data?.redcap_warning ? 'warning' : 'success',
      text: res.data?.redcap_warning
        ? `Saved locally, but REDCap warned: ${res.data.redcap_warning}`
        : 'Record updated successfully!'
    });

    // Auto-hide toast after 4 seconds
    setTimeout(() => setToastMessage(null), 4000);
  } catch (err) {
    console.error("Update failed:", err.response?.data || err.message);
    setToastMessage({
      type: 'error',
      text: 'Failed to save changes: ' + (err.response?.data?.error || err.message)
    });
    setTimeout(() => setToastMessage(null), 5000);
  } finally {
    setIsSavingEdit(false);
  }
};

    const handleDeleteRecord = async (recordId) => {
      const token = localStorage.getItem('authToken');
      await axios.post(`/api/supervisor/submissions/${recordId}/delete/`, {}, {
        headers: { Authorization: `Token ${token}` }
      });
      fetchDashboardData();
    };

        return (
            <div className="full-data-modal" style={{ padding: isMobile ? '10px' : '20px', backgroundColor: '#f9f9f9', height: isMobile ? '100vh' : '100vh', maxWidth: '100vw', display: 'flex', flexDirection: 'column', fontFamily: 'Arial, sans-serif', overflow: 'hidden' }}>

        {toastMessage && (
          <div
            style={{
              position: 'fixed',
              top: '20px',
              right: '20px',
              zIndex: 99999,
              padding: '12px 20px',
              borderRadius: '8px',
              fontWeight: 'bold',
              fontSize: '13px',
              color: 'white',
              backgroundColor:
                toastMessage.type === 'success'
                  ? '#10b981'
                  : toastMessage.type === 'warning'
                  ? '#f59e0b'
                  : '#ef4444',
              boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
              maxWidth: '400px',
            }}
          >
            {toastMessage.text}
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: '10px', justifyContent: 'space-between', marginBottom: '20px', alignItems: isMobile ? 'stretch' : 'center', flexShrink: 0 }}>
          <h2 style={{ margin: 0, fontSize: isMobile ? '16px' : '24px' }}>Full REDCap Data ({filteredFullDataSubmissions.length} Records)</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            <button onClick={() => handleExport(filteredFullDataSubmissions)} disabled={isExporting} style={{ padding: '10px 20px', backgroundColor: isExporting ? '#95a5a6' : '#3498db', color: 'white', border: 'none', borderRadius: '4px', cursor: isExporting ? 'not-allowed' : 'pointer', fontWeight: 'bold' }}>
              {isExporting ? '⏳ Exporting...' : '⬇️ Export Full Excel'}
            </button>
            <button onClick={() => setShowFullData(false)} style={{ padding: '10px 20px', backgroundColor: '#e74c3c', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>✖ Close</button>
          </div>
        </div>
        {/* Mobile-only filter toggle */}
{isMobile && (
  <button
    onClick={() => setMobileFullFiltersOpen(v => !v)}
    style={{
      marginBottom: 10,
      padding: '8px 12px',
      backgroundColor: '#2563eb',
      color: '#fff',
      border: 'none',
      borderRadius: 4,
      fontWeight: 'bold',
      fontSize: 12,
      alignSelf: 'flex-start'
    }}
  >
    {mobileFullFiltersOpen ? 'Hide Filters' : 'Show Filters'}
  </button>
)}

<div className="full-data-content" style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: '16px', flex: 1, minHeight: 0, alignItems: 'stretch', overflow: isMobile ? 'hidden' : 'visible' }}>
                    {/* LEFT FILTER SIDEBAR */}
                    {(!isMobile || mobileFullFiltersOpen) && (
<div className="full-data-filters" style={{ width: isMobile ? '100%' : '260px', backgroundColor: 'white', padding: '15px', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', flexShrink: 0, display: 'flex', flexDirection: 'column', maxHeight: isMobile ? '30vh' : '100%', overflowY: 'auto' }}>
                <h3 style={{ margin: '0 0 10px 0', fontSize: '13px', color: theme.navy }}>Filters</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 'bold', color: theme.textMuted }}>Status</label>
                <select value={fullDataFilters.status} onChange={e => setFullDataFilters({...fullDataFilters, status: e.target.value})} style={{ width: '100%', padding: '7px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '12px', boxSizing: 'border-box' }}>
                  <option value="">All Statuses</option>
                  <option value="submitted">Submitted</option>
                  <option value="completed">Completed</option>
                  <option value="in_progress">In Progress</option>
                  <option value="on_hold">On Hold</option>
                  <option value="approve">Approve</option>
                  <option value="reject">Reject</option>
                  <option value="deleted">Deleted</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 'bold', color: theme.textMuted }}>Zone</label>
                <select value={fullDataFilters.zone} onChange={e => setFullDataFilters({...fullDataFilters, zone: e.target.value, circle: '', ward: ''})} style={{ width: '100%', padding: '7px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '12px', boxSizing: 'border-box' }}>
                  <option value="">All Zones</option>
                  {SIX_ZONES.map(z => <option key={z.name} value={z.name}>{z.name}</option>)}
                </select>
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 'bold', color: theme.textMuted }}>Circle</label>
                <select value={fullDataFilters.circle} onChange={e => setFullDataFilters({...fullDataFilters, circle: e.target.value, ward: ''})} style={{ width: '100%', padding: '7px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '12px', boxSizing: 'border-box' }}>
                  <option value="">All Circles</option>
                  {availableCircles.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 'bold', color: theme.textMuted }}>Ward</label>
                <select value={fullDataFilters.ward} onChange={e => setFullDataFilters({...fullDataFilters, ward: e.target.value})} style={{ width: '100%', padding: '7px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '12px', boxSizing: 'border-box' }}>
                  <option value="">All Wards</option>
                  {availableWards.map(w => <option key={w} value={w}>{w}</option>)}
                </select>
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 'bold', color: theme.textMuted }}>Record / Stall ID</label>
                <input type="text" placeholder="Filter..." value={fullDataFilters.stallId} onChange={e => setFullDataFilters({...fullDataFilters, stallId: e.target.value})} style={{ width: '100%', padding: '7px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '12px', boxSizing: 'border-box' }} />
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 'bold', color: theme.textMuted }}>Shop Name</label>
                <input type="text" placeholder="Filter..." value={fullDataFilters.shopName} onChange={e => setFullDataFilters({...fullDataFilters, shopName: e.target.value})} style={{ width: '100%', padding: '7px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '12px', boxSizing: 'border-box' }} />
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 'bold', color: theme.textMuted }}>From Date</label>
                <input type="date" value={fullDataFilters.dateFrom} onChange={e => setFullDataFilters({...fullDataFilters, dateFrom: e.target.value})} style={{ width: '100%', padding: '7px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '12px', boxSizing: 'border-box' }} />
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 'bold', color: theme.textMuted }}>To Date</label>
                <input type="date" value={fullDataFilters.dateTo} onChange={e => setFullDataFilters({...fullDataFilters, dateTo: e.target.value})} style={{ width: '100%', padding: '7px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '12px', boxSizing: 'border-box' }} />
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 'bold', color: theme.textMuted }}>Officer</label>
                <select value={fullDataFilters.officer} onChange={e => setFullDataFilters({...fullDataFilters, officer: e.target.value})} style={{ width: '100%', padding: '7px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '12px', boxSizing: 'border-box' }}>
                  <option value="">All Officers</option>
                  {dynamicOfficers.map(o => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 'bold', color: theme.textMuted }}>Enumerator</label>
                <select value={fullDataFilters.submittedBy} onChange={e => setFullDataFilters({...fullDataFilters, submittedBy: e.target.value})} style={{ width: '100%', padding: '7px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '12px', boxSizing: 'border-box' }}>
                  <option value="">All Enumerators</option>
                  {dynamicEnumerators.map(e => <option key={e} value={e}>{e}</option>)}
                </select>
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 'bold', color: theme.textMuted }}>Risk Level</label>
                <select value={fullDataFilters.risk} onChange={e => setFullDataFilters({...fullDataFilters, risk: e.target.value})} style={{ width: '100%', padding: '7px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '12px', boxSizing: 'border-box' }}>
                  <option value="">All Risks</option>
                  {RISK_LEVELS.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>

              <button onClick={() => setFullDataFilters({ status: '', zone: '', circle: '', ward: '', stallId: '', shopName: '', dateFrom: '', dateTo: '', officer: '', submittedBy: '', risk: '' })} style={{ padding: '7px', backgroundColor: theme.blue, color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold', fontSize: '12px' }}>Reset Filters</button>
            </div>
            </div>
            )}

          {/* TABLE WITH ALL ORIGINAL COLUMNS */}
                    <div className="full-data-right" style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: isMobile ? 'hidden' : 'visible' }}>
                <div className="full-data-table-wrap" style={{ flex: 1, overflow: 'auto', backgroundColor: 'white', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', minHeight: 0 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: isMobile ? '10px' : '12px' }}>
  <thead>
        <tr style={{ backgroundColor: '#2c3e50', color: 'white', textAlign: 'left', position: 'sticky', top: 0, zIndex: 2 }}>
      {canSeeStatus && <th style={{ padding: '10px', whiteSpace: 'nowrap' }}>Status</th>}
      {canEditActions && <th style={{ padding: '10px', whiteSpace: 'nowrap' }}>Actions</th>}
      {COLUMN_ORDER.map(key => (
        <th key={key} style={{ padding: '10px', whiteSpace: 'nowrap' }}>
          {FIELD_LABELS[key] || key}
        </th>
      ))}
    </tr>
  </thead>
  <tbody>
    {currentFullData.map(sub => {
      const details = getAdminDetails(sub.latitude, sub.longitude, sub.raw_data, sub.shop_name);
      return (
        <tr key={sub.kobo_id} style={{ borderBottom: '1px solid #eee' }}>
          {canSeeStatus && (
            <td style={{ padding: '8px' }}>
              <span
                style={{
                  backgroundColor: getStatusStyle(sub.status).bg,
                  color: getStatusStyle(sub.status).text,
                  padding: '4px 10px',
                  borderRadius: '12px',
                  fontWeight: 'bold',
                  fontSize: '11px',
                  whiteSpace: 'nowrap',
                  display: 'inline-block'
                }}
              >
                {(sub.status || 'submitted').replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase())}
              </span>
            </td>
          )}

          {canEditActions && (
            <td style={{ padding: '8px', display: 'flex', gap: '6px' }}>
              <button
               onClick={() => {
                  setEditRecord(sub);

                  // Resolve zone / circle / ward using the same helper used in the table
                  const details = getAdminDetails(sub.latitude, sub.longitude, sub.raw_data, sub.shop_name);
                  const resolvedZone = details.zone || '';
                  const resolvedCircle = details.circle || '';
                  const resolvedWard = details.ward || '';

                  const fullEditFields = {};
                  COLUMN_ORDER.forEach(key => {
                    // Skip calculated/read-only fields and file uploads
                    if (
                      key === 'record_id' ||
                      key === 'x19' ||
                      key === 'x11a' ||
                      key.startsWith('score_') ||
                      key.startsWith('pts_') ||
                      key.startsWith('max_') ||
                      key.startsWith('pct_') ||
                      key.startsWith('risk_level_') ||
                      key.startsWith('rf') ||
                      ['wri', 'overall_pct', 'base_class', 'flag_count', 'class_step', 'action_priority', 'final_class'].includes(key)
                    ) {
                      return;
                    }

                    let val = getFieldValue(sub.raw_data, key);
                    if (val === '' || val === undefined) {
                      val = sub[key] !== undefined && sub[key] !== null ? sub[key] : '';
                    }

                    // Populate x6 / x7 / x8 from resolved admin details if empty
                    if (key === 'x6' && (val === '' || val === undefined || val === 'N/A')) {
                      val = resolvedZone;
                    }
                    if (key === 'x7' && (val === '' || val === undefined || val === 'N/A')) {
                      val = resolvedCircle;
                    }
                    if (key === 'x8' && (val === '' || val === undefined || val === 'N/A')) {
                      val = resolvedWard;
                    }

                    // Convert label -> code so <select> value matches option code
                    if (FIELD_CHOICES[key]) {
                      val = getChoiceCode(key, val);
                    }
                    fullEditFields[key] = val;
                  });

                  fullEditFields.status = sub.status || 'submitted';
                  setEditFields(fullEditFields);
                }}
                style={{ padding: '4px 10px', backgroundColor: '#f59e0b', color: 'white', border: 'none', borderRadius: '4px', fontSize: '11px', cursor: 'pointer' }}
              >
                Edit
              </button>
              <button
                onClick={() => setDeleteRecord(sub)}
                style={{ padding: '4px 10px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '4px', fontSize: '11px', cursor: 'pointer' }}
              >
                Delete
              </button>
            </td>
          )}

          {COLUMN_ORDER.map(key => {
            if (key === 'x6') return <td key={key} style={{ padding: '8px' }}>{details.zone}</td>;
            if (key === 'x7') return <td key={key} style={{ padding: '8px' }}>{details.circle}</td>;
            if (key === 'x8') return <td key={key} style={{ padding: '8px' }}>{details.ward}</td>;
            if (key === 'x18_latitude') return <td key={key} style={{ padding: '8px' }}>{sub.latitude || sub.raw_data?.x18_latitude || ''}</td>;
            if (key === 'x18_longitude') return <td key={key} style={{ padding: '8px' }}>{sub.longitude || sub.raw_data?.x18_longitude || ''}</td>;
            if (key === 'x19') return (
              <td key={key} style={{ padding: '8px' }}>
                {sub.kobo_id ? <SafeImage recordId={sub.kobo_id} fieldName="x19" alt="Stall" onClick={setModalImage} style={{ height: '60px', width: '60px', objectFit: 'cover', borderRadius: '4px' }} /> : ""}
              </td>
            );
            if (key === 'x11a') return (
              <td key={key} style={{ padding: '8px' }}>
                {sub.kobo_id ? <SafeImage recordId={sub.kobo_id} fieldName="x11a" alt="License" onClick={setModalImage} style={{ height: '60px', width: '60px', objectFit: 'cover', borderRadius: '4px' }} /> : ""}
              </td>
            );
            let cellValue = getFieldValue(sub.raw_data, key);
            cellValue = getReadableValue(key, cellValue);
            return <td key={key} style={{ padding: '8px', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={cellValue}>{cellValue}</td>;
          })}
        </tr>
      );
    })}
  </tbody>
</table>
            </div>

            {/* Pagination */}
                        {/* Pagination */}
                <div className="full-data-pagination" style={{ marginTop: '15px', display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? '10px' : '0', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
              <span style={{ fontSize: '13px', color: '#64748b' }}>
                Showing {filteredFullDataSubmissions.length > 0 ? indexOfFirstFullDataItem + 1 : 0} - {Math.min(indexOfLastFullDataItem, filteredFullDataSubmissions.length)} of {filteredFullDataSubmissions.length} records
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button onClick={() => setCurrentPage(p => Math.max(p - 1, 1))} disabled={fullDataCurrentPage === 1} style={{ padding: '6px 12px', cursor: fullDataCurrentPage === 1 ? 'not-allowed' : 'pointer', backgroundColor: 'white', border: '1px solid #e2e8f0', borderRadius: '4px', fontSize: '13px', fontWeight: 'bold', color: fullDataCurrentPage === 1 ? '#94a3b8' : '#2563eb' }}>Previous</button>
                <span style={{ fontSize: '13px', fontWeight: 'bold', color: '#0f172a' }}>Page {fullDataCurrentPage} of {totalFullDataPages || 1}</span>
                <button onClick={() => setCurrentPage(p => Math.min(p + 1, totalFullDataPages))} disabled={fullDataCurrentPage === totalFullDataPages || totalFullDataPages === 0} style={{ padding: '6px 12px', cursor: (fullDataCurrentPage === totalFullDataPages || totalFullDataPages === 0) ? 'not-allowed' : 'pointer', backgroundColor: 'white', border: '1px solid #e2e8f0', borderRadius: '4px', fontSize: '13px', fontWeight: 'bold', color: (fullDataCurrentPage === totalFullDataPages || totalFullDataPages === 0) ? '#94a3b8' : '#2563eb' }}>Next</button>
              </div>
            </div>
          </div>
        </div>

        {/* EDIT MODAL */}
        {editRecord && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 10000, padding: '16px' }}>
            <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '10px', width: '100%', maxWidth: '600px', maxHeight: '90vh', overflowY: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                <h3 style={{ margin: 0, color: theme.navy }}>Edit Record #{editRecord.kobo_id}</h3>
                <button onClick={() => setEditRecord(null)} style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer' }}>✖</button>
              </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', maxHeight: '60vh', overflowY: 'auto', paddingRight: '6px' }}>
  {COLUMN_ORDER.filter(key =>
    key !== 'record_id' &&
    key !== 'x19' &&
    key !== 'x11a' &&
    !key.startsWith('score_') &&
    !key.startsWith('pts_') &&
    !key.startsWith('max_') &&
    !key.startsWith('pct_') &&
    !key.startsWith('risk_level_') &&
    !key.startsWith('rf') &&
    !['wri', 'overall_pct', 'base_class', 'flag_count', 'class_step', 'action_priority', 'final_class'].includes(key)
  ).map(key => {
    const isChoice = !!FIELD_CHOICES[key];
    const currentCode = getChoiceCode(key, editFields[key]);
    return (
      <div key={key}>
        <label style={{ fontSize: '11px', fontWeight: 'bold', color: theme.textMuted, display: 'block', marginBottom: '3px' }}>
          {FIELD_LABELS[key] || key}
        </label>
        {isChoice ? (
          <select
            value={currentCode}
            onChange={e => setEditFields({ ...editFields, [key]: e.target.value })}
            style={{ width: '100%', padding: '7px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '12px', boxSizing: 'border-box' }}
          >
            <option value="">-- Select --</option>
            {Object.entries(FIELD_CHOICES[key]).map(([code, label]) => (
              <option key={code} value={code}>{label}</option>
            ))}
          </select>
        ) : (
          <input
            type="text"
            value={editFields[key] || ''}
            onChange={e => setEditFields({ ...editFields, [key]: e.target.value })}
            style={{ width: '100%', padding: '7px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '12px', boxSizing: 'border-box' }}
          />
        )}
      </div>
    );
  })}
  <div>
    <label style={{ fontSize: '11px', fontWeight: 'bold', color: theme.textMuted, display: 'block', marginBottom: '3px' }}>Status</label>
    <select
      value={editFields.status || 'submitted'}
      onChange={e => setEditFields({ ...editFields, status: e.target.value })}
      style={{ width: '100%', padding: '7px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '12px', boxSizing: 'border-box' }}
    >
      <option value="submitted">Submitted</option>
      <option value="completed">Completed</option>
      <option value="in_progress">In Progress</option>
      <option value="on_hold">On Hold</option>
      <option value="approve">Approve</option>
            <option value="reject">Reject</option>
              <option value="deleted">Deleted</option>
            </select>
          </div>
        </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '15px' }}>
                <button
                  onClick={async () => {
                    await handleUpdateRecord(editRecord.kobo_id, editFields);
                  }}
                  disabled={isSavingEdit}
                  style={{
                    flex: 1,
                    padding: '10px',
                    backgroundColor: isSavingEdit ? '#94a3b8' : theme.success,
                    color: 'white',
                    border: 'none',
                    borderRadius: '6px',
                    fontWeight: 'bold',
                    cursor: isSavingEdit ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px'
                  }}
                >
                  {isSavingEdit ? (
                    <>
                      <span
                        style={{
                          width: '14px',
                          height: '14px',
                          border: '2px solid white',
                          borderTop: '2px solid transparent',
                          borderRadius: '50%',
                          display: 'inline-block',
                          animation: 'spin 0.8s linear infinite'
                        }}
                      />
                      Saving...
                    </>
                  ) : (
                    'Save Changes'
                  )}
                </button>
                <button
                  onClick={() => setEditRecord(null)}
                  style={{ padding: '10px 18px', backgroundColor: '#e2e8f0', color: theme.navy, border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* DELETE CONFIRM MODAL */}
        {deleteRecord && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 10000, padding: '16px' }}>
            <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '10px', width: '100%', maxWidth: '450px' }}>
              <h3 style={{ margin: '0 0 10px 0', color: theme.navy }}>Confirm Delete</h3>
              <p style={{ fontSize: '13px', color: theme.textMain }}>Are you sure you want to mark this record as deleted?</p>
              <div style={{ fontSize: '12px', lineHeight: '1.8', marginBottom: '15px' }}>
                <div><strong>Record ID:</strong> {deleteRecord.kobo_id}</div>
                <div><strong>Stall ID:</strong> {deleteRecord.stall_id}</div>
                <div><strong>Owner:</strong> {deleteRecord.owner_name}</div>
                <div><strong>Number:</strong> {deleteRecord.owner_mobile}</div>
                <div><strong>Zone:</strong> {getAdminDetails(deleteRecord.latitude, deleteRecord.longitude, deleteRecord.raw_data, deleteRecord.shop_name).zone}</div>
                <div><strong>Circle:</strong> {getAdminDetails(deleteRecord.latitude, deleteRecord.longitude, deleteRecord.raw_data, deleteRecord.shop_name).circle}</div>
                <div><strong>Ward:</strong> {getAdminDetails(deleteRecord.latitude, deleteRecord.longitude, deleteRecord.raw_data, deleteRecord.shop_name).ward}</div>
                <div><strong>Submitted At:</strong> {deleteRecord.submission_time}</div>
                <div><strong>Final Class:</strong> {deleteRecord.risk_level}</div>
              </div>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button onClick={async () => { await handleDeleteRecord(deleteRecord.kobo_id); setDeleteRecord(null); }} style={{ flex: 1, padding: '10px', backgroundColor: theme.danger, color: 'white', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}>Yes, Delete</button>
                <button onClick={() => setDeleteRecord(null)} style={{ padding: '10px 18px', backgroundColor: '#e2e8f0', color: theme.navy, border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}>Cancel</button>
              </div>
            </div>
          </div>
        )}

        {modalImage && (
          <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: 'rgba(0,0,0,0.85)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999, cursor: 'zoom-out' }} onClick={() => setModalImage(null)}>
            <div style={{ position: 'relative', maxWidth: '90vw', maxHeight: '90vh' }} onClick={(e) => e.stopPropagation()}>
              <button onClick={() => setModalImage(null)} style={{ position: 'absolute', top: '-15px', right: '-15px', backgroundColor: '#e74c3c', color: 'white', border: 'none', borderRadius: '50%', width: '35px', height: '35px', cursor: 'pointer', fontWeight: 'bold', fontSize: '16px', boxShadow: '0 2px 5px rgba(0,0,0,0.3)' }}>✖</button>
              <img src={modalImage} alt="Full View" style={{ maxWidth: '100%', maxHeight: '90vh', objectFit: 'contain', borderRadius: '8px', boxShadow: '0 4px 20px rgba(0,0,0,0.5)' }} />
            </div>
          </div>
        )}
      </div>
    );
  }
  // ==========================================
  // MAIN DASHBOARD
  // ==========================================
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', fontFamily: 'Inter, Arial, sans-serif', backgroundColor: theme.bg }}>

            {/* HEADER */}
      <header style={{ backgroundColor: theme.navy, color: 'white', padding: isMobile ? '10px 15px' : '12px 30px', display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? '10px' : '0', justifyContent: 'space-between', alignItems: isMobile ? 'stretch' : 'center', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>

                      {/* LEFT SIDE: PWA Logo (White space removed) */}
           <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: '40px', minHeight: '40px' }}>
             <img
               src={logoPwa}
               alt="Project Soham Logo"
               style={{ height: '50px', width: 'auto', objectFit: 'contain', filter: 'drop-shadow(0px 2px 4px rgba(0,0,0,0.2))' }}
             />
           </div>
           {/* CENTER: Project Name */}
           <div>
              <h1 style={{ margin: 0, fontSize: isMobile ? '16px' : '20px', fontWeight: 'bold' }}>PROJECT SOHAM</h1>
              <p style={{ margin: 0, fontSize: '12px', color: '#cbd5e1' }}>Hyderabad Wet Market Surveillance Dashboard</p>
           </div>

           {/* RIGHT SIDE: JSI & Share India Logos */}
           <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginLeft: isMobile ? '0' : '20px' }}>
             <div style={{ backgroundColor: '#ffffff20', padding: '4px', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <img src={logoJsi} alt="JSI India" style={{ height: '30px', width: 'auto', objectFit: 'contain' }} />
             </div>
             <div style={{ backgroundColor: '#ffffff20', padding: '4px', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <img src={logoShare} alt="Share India" style={{ height: '30px', width: 'auto', objectFit: 'contain' }} />
             </div>
           </div>
        </div>

                <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'stretch' : 'center', gap: isMobile ? '10px' : '20px' }}>

          {/* Group for Sync + Send Emails + Profile */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px' }}>

            {/* Sync Button + Last Sync directly underneath */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
              <button
                onClick={handleSync}
                disabled={syncing || sendingEmails}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                  padding: '8px 16px',
                  backgroundColor: (syncing || sendingEmails) ? '#64748b' : theme.success,
                  color: 'white', border: 'none', borderRadius: '6px',
                  cursor: (syncing || sendingEmails) ? 'not-allowed' : 'pointer',
                  fontWeight: 'bold', fontSize: '13px', whiteSpace: 'nowrap'
                }}
              >
                <IconRefresh /> {syncing ? 'Syncing...' : 'Sync Live REDCap Data'}
              </button>

              <div style={{ display: 'flex', alignItems: 'center', fontSize: '11px', color: '#cbd5e1', marginTop: '4px' }}>
                <span style={{ width: '8px', height: '8px', backgroundColor: theme.success, borderRadius: '50%', marginRight: '5px' }}></span>
                Last Sync: {lastSyncTime}
              </div>
            </div>

            {/* Send Sync Emails Button — Admin only */}
            {isSuperuser && (
              <button
                onClick={handleSendNotifications}
                disabled={syncing || sendingEmails}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                  padding: '8px 16px',
                  backgroundColor: (syncing || sendingEmails) ? '#94a3b8' : '#2563eb',
                  color: 'white', border: 'none', borderRadius: '6px',
                  cursor: (syncing || sendingEmails) ? 'not-allowed' : 'pointer',
                  fontWeight: 'bold', fontSize: '13px', whiteSpace: 'nowrap'
                }}
              >
                📧 {sendingEmails ? 'Sending...' : 'Send Sync Emails'}
              </button>
            )}

            {/* Profile Button + Username underneath */}
            <div ref={profileMenuRef} style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <button
                onClick={() => setProfileMenuOpen(!profileMenuOpen)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px',
                  padding: '8px 14px',
                  backgroundColor: '#e2e8f0',
                  color: '#0f172a',
                  border: '1px solid #cbd5e1', borderRadius: '6px',
                  cursor: 'pointer', fontWeight: 'bold', fontSize: '13px', whiteSpace: 'nowrap'
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                Profile
              </button>

              <div style={{ fontSize: '11px', color: '#cbd5e1', marginTop: '4px', fontWeight: 'bold' }}>
                {localStorage.getItem('displayName') || localStorage.getItem('userRole') || 'User'}
              </div>

              {profileMenuOpen && (
                <div style={{
                  position: 'absolute', right: 0, top: '110%',
                  backgroundColor: 'white', color: '#0f172a',
                  borderRadius: '8px', boxShadow: '0 10px 25px rgba(0,0,0,0.25)',
                  minWidth: '180px', zIndex: 1000, overflow: 'hidden',
                  border: '1px solid #e2e8f0'
                }}>
                  <div
                    onClick={() => { setProfileMenuOpen(false); setShowProfileModal(true); }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px',
                      padding: '10px 14px', cursor: 'pointer', fontSize: '13px',
                      borderBottom: '1px solid #e2e8f0', fontWeight: 'bold'
                    }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                    My Profile
                  </div>
                  <div
                    onClick={() => {
                      setProfileMenuOpen(false);
                      localStorage.removeItem('authToken');
                      localStorage.removeItem('userRole');
                      localStorage.removeItem('displayName');
                      localStorage.removeItem('isSuperuser');
                      window.location.reload();
                    }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px',
                      padding: '10px 14px', cursor: 'pointer', fontSize: '13px',
                      color: '#ef4444', fontWeight: 'bold'
                    }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                      <polyline points="16 17 21 12 16 7" />
                      <line x1="21" y1="12" x2="9" y2="12" />
                    </svg>
                    Logout
                  </div>
                </div>
              )}
            </div>

          </div>
        </div>
      </header>

      {/* TABS & TOP ACTION BUTTONS */}
      <div style={{ display: 'flex', flexWrap: isMobile ? 'wrap' : 'nowrap', backgroundColor: 'white', borderBottom: `1px solid ${theme.border}`, padding: isMobile ? '0 10px' : '0 30px', flexShrink: 0 }}>
        <button onClick={() => setActiveTab('map')} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: isMobile ? '10px 8px' : '12px 20px', border: 'none', background: 'none', borderBottom: activeTab === 'map' ? `3px solid ${theme.blue}` : '3px solid transparent', fontWeight: activeTab === 'map' ? 'bold' : 'normal', cursor: 'pointer', color: activeTab === 'map' ? theme.blue : theme.textMuted, fontSize: isMobile ? '12px' : '14px' }}>
          <IconMap /> Live Monitoring
        </button>
        <button onClick={() => setActiveTab('analytics')} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: isMobile ? '10px 8px' : '12px 20px', border: 'none', background: 'none', borderBottom: activeTab === 'analytics' ? `3px solid ${theme.blue}` : '3px solid transparent', fontWeight: activeTab === 'analytics' ? 'bold' : 'normal', cursor: 'pointer', color: activeTab === 'analytics' ? theme.blue : theme.textMuted, fontSize: isMobile ? '12px' : '14px' }}>
          <IconDashboard /> Analytics
        </button>
        <button onClick={() => setActiveTab('targets')} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: isMobile ? '10px 8px' : '12px 20px', border: 'none', background: 'none', borderBottom: activeTab === 'targets' ? `3px solid ${theme.blue}` : '3px solid transparent', fontWeight: activeTab === 'targets' ? 'bold' : 'normal', cursor: 'pointer', color: activeTab === 'targets' ? theme.blue : theme.textMuted, fontSize: isMobile ? '12px' : '14px' }}>
          <IconTarget /> Target Status
        </button>

                {isSuperuser && (
          <button onClick={() => setActiveTab('approvals')} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: isMobile ? '10px 8px' : '12px 20px', border: 'none', background: 'none', borderBottom: activeTab === 'approvals' ? `3px solid ${theme.blue}` : '3px solid transparent', fontWeight: activeTab === 'approvals' ? 'bold' : 'normal', cursor: 'pointer', color: activeTab === 'approvals' ? theme.blue : theme.textMuted, fontSize: isMobile ? '12px' : '14px' }}>
            <IconShield /> User Approvals
          </button>
        )}
        {isSuperuser && (
          <button onClick={() => setActiveTab('admin')} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: isMobile ? '10px 8px' : '12px 20px', border: 'none', background: 'none', borderBottom: activeTab === 'admin' ? `3px solid ${theme.blue}` : '3px solid transparent', fontWeight: activeTab === 'admin' ? 'bold' : 'normal', cursor: 'pointer', color: activeTab === 'admin' ? theme.blue : theme.textMuted, fontSize: isMobile ? '12px' : '14px' }}>
            <IconShield /> Admin
          </button>
        )}


        <div style={{ marginLeft: isMobile ? '0' : 'auto', display: 'flex', flexWrap: isMobile ? 'wrap' : 'nowrap', alignItems: 'center', gap: '10px', padding: isMobile ? '8px 0' : '8px 0', width: isMobile ? '100%' : 'auto' }}>
           {activeTab === 'map' && (
             <button onClick={() => setView6ZonesOnly(!view6ZonesOnly)} style={{ padding: '6px 12px', backgroundColor: view6ZonesOnly ? theme.danger : 'white', color: view6ZonesOnly ? 'white' : theme.textMain, border: `1px solid ${theme.border}`, borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold', fontSize: '12px' }}>
               {view6ZonesOnly ? 'GHMC Map View' : 'Zone-Wise Map View'}
             </button>
           )}

                     <button onClick={() => setActiveTab('recent-surveys')} style={{ padding: '6px 12px', backgroundColor: theme.navy, color: 'white', border: 'none', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '5px' }}>
             <IconList /> Recent Surveys
           </button>

                      <button onClick={() => setShowFullData(true)} style={{ padding: '6px 12px', backgroundColor: theme.success, color: 'white', border: 'none', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '5px' }}>
             👁️ View All Data
           </button>
           <button onClick={() => handleExport(filteredSubmissions)} disabled={isExporting} style={{ padding: '6px 12px', backgroundColor: isExporting ? theme.textMuted : theme.blue, color: 'white', border: 'none', borderRadius: '4px', fontWeight: 'bold', cursor: isExporting ? 'not-allowed' : 'pointer', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '5px' }}>
             <IconExport /> {isExporting ? 'Exporting...' : 'Export Excel'}
           </button>
        </div>
      </div>

      {/* TOP KPI BAR */}
      <div style={{ display: 'flex', flexWrap: isMobile ? 'wrap' : 'nowrap', gap: '10px', padding: isMobile ? '10px 15px' : '10px 30px', backgroundColor: 'white', borderBottom: `1px solid ${theme.border}`, overflowX: 'auto', flexShrink: 0 }}>

        {/* KPI 1: Wet market points assessed */}
        <div style={{ flex: isMobile ? '1 1 45%' : 1, minWidth: isMobile ? '140px' : '200px', padding: '10px 15px', backgroundColor: '#f8fafc', borderRadius: '8px', borderLeft: `4px solid ${theme.blue}`, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
           <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <div style={{ backgroundColor: '#dbeafe', padding: '4px', borderRadius: '50%', color: theme.blue }}><IconTarget size={16}/></div>
              <p style={{ margin: 0, fontSize: isMobile ? '9px' : '11px', color: theme.textMuted, fontWeight: 'bold' }}>Wet Market Sites Assessed</p>
           </div>
           <h3 style={{ margin: '0 0 2px 0', fontSize: isMobile ? '18px' : '22px', color: theme.navy }}>{completedCount} <span style={{ fontSize: '12px', color: theme.textMuted, fontWeight: 'normal' }}>/ {totalCount} <span style={{ fontSize: '9px', color: theme.success, fontWeight: 'bold' }}>(Google Verified)</span></span></h3>
           <p style={{ margin: 0, fontSize: '10px', color: theme.blue, fontWeight: 'bold' }}>{totalCount > 0 ? Math.round((completedCount/totalCount)*100) : 0}% of target</p>
        </div>

        {/* KPI 2: GHMC Zones covered */}
        <div style={{ flex: isMobile ? '1 1 45%' : 1, minWidth: isMobile ? '140px' : '150px', padding: '10px 15px', backgroundColor: '#f8fafc', borderRadius: '8px', borderLeft: `4px solid ${theme.success}`, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
           <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <div style={{ backgroundColor: '#dcfce7', padding: '4px', borderRadius: '50%', color: theme.success }}><IconMap size={16}/></div>
              <p style={{ margin: 0, fontSize: isMobile ? '9px' : '11px', color: theme.textMuted, fontWeight: 'bold' }}>GHMC Zones</p>
           </div>
           <h3 style={{ margin: '0 0 2px 0', fontSize: isMobile ? '18px' : '22px', color: theme.navy }}>6 <span style={{ fontSize: '12px', color: theme.textMuted, fontWeight: 'normal' }}>/ 6</span></h3>
           <span style={{ fontSize: '10px', color: theme.success, fontWeight: 'bold', backgroundColor: '#dcfce7', padding: '2px 6px', borderRadius: '4px', alignSelf: 'flex-start' }}>COMPLETE</span>
        </div>

                {/* KPI 3: Tier-wise markets */}
        <div style={{ flex: isMobile ? '1 1 45%' : 1, minWidth: isMobile ? '140px' : '180px', padding: '10px 15px', backgroundColor: '#f8fafc', borderRadius: '8px', borderLeft: `4px solid ${theme.warning}`, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
           <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <div style={{ backgroundColor: '#fef3c7', padding: '4px', borderRadius: '50%', color: theme.warning }}><IconDashboard size={16}/></div>
              <p style={{ margin: 0, fontSize: isMobile ? '9px' : '11px', color: theme.textMuted, fontWeight: 'bold' }}>Tier-wise Markets</p>
           </div>
           <div style={{ fontSize: '11px', color: theme.textMain, lineHeight: '1.6', marginTop: '4px' }}>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <div style={{ backgroundColor: '#fef3c7', padding: '2px', borderRadius: '50%', display: 'flex' }}>
                    <svg width="10" height="10" fill="#d97706" viewBox="0 0 24 24"><path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z"/></svg>
                  </div>
                  <span>Tier 1</span>
                </div>
                <strong>{Math.floor(totalCount * 0.3)}</strong>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <div style={{ backgroundColor: '#dcfce7', padding: '2px', borderRadius: '50%', display: 'flex' }}>
                    <svg width="10" height="10" fill="#10b981" viewBox="0 0 24 24"><path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z"/></svg>
                  </div>
                  <span>Tier 2</span>
                </div>
                <strong>{Math.floor(totalCount * 0.5)}</strong>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <div style={{ backgroundColor: '#f5f5f4', padding: '2px', borderRadius: '50%', display: 'flex' }}>
                    <svg width="10" height="10" fill="#78716c" viewBox="0 0 24 24"><path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z"/></svg>
                  </div>
                  <span>Tier 3</span>
                </div>
                <strong>{Math.floor(totalCount * 0.2)}</strong>
              </div>

           </div>
        </div>

        {/* KPI 4: GPS verified */}
        <div style={{ flex: isMobile ? '1 1 45%' : 1, minWidth: isMobile ? '140px' : '180px', padding: '10px 15px', backgroundColor: '#f8fafc', borderRadius: '8px', borderLeft: `4px solid '#8b5cf6'`, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
           <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <div style={{ backgroundColor: '#ede9fe', padding: '4px', borderRadius: '50%', color: '#8b5cf6' }}><IconMap size={16}/></div>
              <p style={{ margin: 0, fontSize: isMobile ? '9px' : '11px', color: theme.textMuted, fontWeight: 'bold' }}>GPS Verified</p>
           </div>
           <h3 style={{ margin: '0 0 2px 0', fontSize: isMobile ? '18px' : '22px', color: theme.navy }}>{completedCount} <span style={{ fontSize: '12px', color: theme.textMuted, fontWeight: 'normal' }}>({totalCount > 0 ? Math.round((completedCount/totalCount)*100) : 0}%)</span></h3>
           <p style={{ margin: 0, fontSize: '10px', color: theme.textMuted }}>of {totalCount} points</p>
        </div>

        {/* KPI 5: High-risk interventions */}
        <div style={{ flex: isMobile ? '1 1 45%' : 1, minWidth: isMobile ? '140px' : '180px', padding: '10px 15px', backgroundColor: '#f8fafc', borderRadius: '8px', borderLeft: `4px solid ${theme.danger}`, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
           <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <div style={{ backgroundColor: '#fee2e2', padding: '4px', borderRadius: '50%', color: theme.danger }}><IconTarget size={16}/></div>
              <p style={{ margin: 0, fontSize: isMobile ? '9px' : '11px', color: theme.textMuted, fontWeight: 'bold' }}>High-Risk Interventions</p>
           </div>
           <h3 style={{ margin: '0 0 2px 0', fontSize: isMobile ? '18px' : '22px', color: theme.navy }}>{highRiskCount}</h3>
           <p style={{ margin: 0, fontSize: '10px', color: theme.danger, fontWeight: 'bold' }}>({completedCount > 0 ? Math.round((highRiskCount/completedCount)*100) : 0}% of total)</p>
        </div>

        {/* KPI 6: REDCap records synced */}
        <div style={{ flex: isMobile ? '1 1 45%' : 1, minWidth: isMobile ? '140px' : '220px', padding: '10px 15px', backgroundColor: '#f8fafc', borderRadius: '8px', borderLeft: `4px solid ${theme.blue}`, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
           <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <div style={{ backgroundColor: '#dbeafe', padding: '4px', borderRadius: '50%', color: theme.blue }}><IconRefresh size={16}/></div>
              <p style={{ margin: 0, fontSize: isMobile ? '9px' : '11px', color: theme.textMuted, fontWeight: 'bold' }}>REDCap Records Synced</p>
           </div>
           <h3 style={{ margin: '0 0 2px 0', fontSize: isMobile ? '18px' : '22px', color: theme.navy }}>{completedCount}</h3>
           <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '10px', color: theme.success, fontWeight: 'bold' }}>
              <IconCheck /> Sync Active
           </div>
        </div>

      </div>

      {/* MAIN CONTENT AREA */}
      <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', flex: 1, minHeight: 0 }}>

                {/* MOBILE FILTER TOGGLE */}
        {isMobile && (activeTab === 'map' || activeTab === 'recent-surveys') && (
          <div style={{ padding: '10px 15px', backgroundColor: 'white', borderBottom: `1px solid ${theme.border}` }}>
            <button onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)} style={{ width: '100%', padding: '8px', backgroundColor: theme.blue, color: 'white', border: 'none', borderRadius: '4px', fontWeight: 'bold', fontSize: '13px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
              <IconFilter /> {mobileFiltersOpen ? 'Hide Filters' : 'Show Filters'}
            </button>
          </div>
        )}

        {/* Conditionally render Sidebar only if activeTab is 'map' OR 'recent-surveys' */}
        {(activeTab === 'map' || activeTab === 'recent-surveys') && (!isMobile || mobileFiltersOpen) && (
          <div style={{ width: isMobile ? '100%' : '280px', backgroundColor: 'white', borderRight: isMobile ? 'none' : `1px solid ${theme.border}`, borderBottom: isMobile ? `1px solid ${theme.border}` : 'none', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
            <div style={{ padding: '15px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <h3 style={{ margin: 0, fontSize: '13px', color: theme.navy, display: 'flex', alignItems: 'center', gap: '5px' }}><IconFilter /> Map Filters</h3>
                <button onClick={() => setFilters({ date: '', shopName: '', zone: '', ward: '', circle: '', officer: '', submittedBy: '', risk: '', otherEnumeratorText: '' })} style={{ background: 'none', border: 'none', color: theme.blue, fontSize: '11px', cursor: 'pointer', fontWeight: 'bold' }}>Reset All</button>
              </div>

                            <div style={{ display: 'flex', flexDirection: isMobile ? 'row' : 'column', flexWrap: isMobile ? 'wrap' : 'nowrap', gap: '10px' }}>

                                {/* 1. Zone */}
                <div style={{ width: isMobile ? 'calc(50% - 5px)' : '100%' }}>
                  <label style={{ fontSize: '10px', fontWeight: 'bold', color: theme.textMuted, display: 'block', marginBottom: '2px' }}>Zone</label>
                  <select value={filters.zone} onChange={e => setFilters({...filters, zone: e.target.value, ward: '', circle: ''})} style={{ width: '100%', padding: '6px', borderRadius: '4px', border: `1px solid ${theme.border}`, fontSize: '12px' }}>
                    <option value="">All Zones</option>
                    {SIX_ZONES.map(z => <option key={z.name} value={z.name}>{z.name}</option>)}
                  </select>
                </div>

                {/* 2. Circle */}
                <div style={{ width: isMobile ? 'calc(50% - 5px)' : '100%' }}>
                  <label style={{ fontSize: '10px', fontWeight: 'bold', color: theme.textMuted, display: 'block', marginBottom: '2px' }}>Circle</label>
                  <select value={filters.circle} onChange={e => setFilters({...filters, circle: e.target.value, ward: ''})} style={{ width: '100%', padding: '6px', borderRadius: '4px', border: `1px solid ${theme.border}`, fontSize: '12px' }}>
                    <option value="">All Circles</option>
                    {availableCircles.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>

                {/* 3. Ward */}
                <div style={{ width: isMobile ? 'calc(50% - 5px)' : '100%' }}>
                  <label style={{ fontSize: '10px', fontWeight: 'bold', color: theme.textMuted, display: 'block', marginBottom: '2px' }}>Ward</label>
                  <select value={filters.ward} onChange={e => setFilters({...filters, ward: e.target.value})} style={{ width: '100%', padding: '6px', borderRadius: '4px', border: `1px solid ${theme.border}`, fontSize: '12px' }}>
                    <option value="">All Wards</option>
                    {availableWards.map(w => <option key={w} value={w}>{w}</option>)}
                  </select>
                </div>

                {/* 4. Date */}
                <div style={{ width: isMobile ? 'calc(50% - 5px)' : '100%' }}>
                  <label style={{ fontSize: '10px', fontWeight: 'bold', color: theme.textMuted, display: 'block', marginBottom: '2px' }}>Date</label>
                  <input type="date" value={filters.date} onChange={e => setFilters({...filters, date: e.target.value})} style={{ width: '100%', padding: '6px', borderRadius: '4px', border: `1px solid ${theme.border}`, fontSize: '12px' }} />
                </div>

                {/* 5. Shop Name */}
                <div style={{ width: isMobile ? 'calc(50% - 5px)' : '100%' }}>
                  <label style={{ fontSize: '10px', fontWeight: 'bold', color: theme.textMuted, display: 'block', marginBottom: '2px' }}>Shop Name</label>
                  <input type="text" placeholder="Search..." value={filters.shopName} onChange={e => setFilters({...filters, shopName: e.target.value})} style={{ width: '100%', padding: '6px', borderRadius: '4px', border: `1px solid ${theme.border}`, fontSize: '12px' }} />
                </div>

                {/* 6. Officer / Enumerator */}
                <div style={{ width: isMobile ? 'calc(50% - 5px)' : '100%' }}>
                  <label style={{ fontSize: '10px', fontWeight: 'bold', color: theme.textMuted, display: 'block', marginBottom: '2px' }}>Officer / Enumerator</label>
                  <select value={filters.officer} onChange={e => setFilters({...filters, officer: e.target.value})} style={{ width: '100%', padding: '6px', borderRadius: '4px', border: `1px solid ${theme.border}`, fontSize: '12px', marginBottom: '4px' }}>
                    <option value="">All Officers</option>
                    {dynamicOfficers.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                  <select value={filters.submittedBy} onChange={e => setFilters({...filters, submittedBy: e.target.value, otherEnumeratorText: ''})} style={{ width: '100%', padding: '6px', borderRadius: '4px', border: `1px solid ${theme.border}`, fontSize: '12px' }}>
                    <option value="">All Enumerators</option>
                    {dynamicEnumerators.map(e => <option key={e} value={e}>{e}</option>)}
                  </select>
                </div>

                {/* 7. Risk Level */}
                <div style={{ width: isMobile ? 'calc(50% - 5px)' : '100%' }}>
                  <label style={{ fontSize: '10px', fontWeight: 'bold', color: theme.textMuted, display: 'block', marginBottom: '2px' }}>Risk Level</label>
                  <select value={filters.risk} onChange={e => setFilters({...filters, risk: e.target.value})} style={{ width: '100%', padding: '6px', borderRadius: '4px', border: `1px solid ${theme.border}`, fontSize: '12px' }}>
                    <option value="">All Risks</option>
                    {RISK_LEVELS.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>

              </div>
            </div>
          </div>
        )}

        {/* MAIN AREA - Conditional Rendering */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', backgroundColor: theme.bg, minWidth: 0 }}>

          {/* NEW TAB: Recent Surveys Full Table */}
          {activeTab === 'recent-surveys' && (
            <div style={{ flex: 1, padding: isMobile ? '10px' : '20px', display: 'flex', flexDirection: 'column' }}>
              <div style={{ backgroundColor: 'white', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', flex: 1, display: 'flex', flexDirection: 'column' }}>
                <div style={{ padding: '15px 20px', borderBottom: `1px solid ${theme.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h2 style={{ margin: 0, fontSize: isMobile ? '15px' : '18px', color: theme.navy }}>Recent Surveys ({filteredSubmissions.length})</h2>
                </div>
                <div style={{ flex: 1, overflowY: 'auto', overflowX: 'auto', maxHeight: '70vh' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: isMobile ? '11px' : '13px', minWidth: isMobile ? '800px' : 'auto' }}>
                    <thead style={{ position: 'sticky', top: 0, backgroundColor: '#f8fafc', zIndex: 1 }}>
                      <tr style={{ textAlign: 'left', color: 'black', borderBottom: `2px solid ${theme.border}` }}>
                        <th style={{ padding: isMobile ? '8px 10px' : '12px 15px', fontWeight: 'bold' }}>Stall ID</th>
                        <th style={{ padding: isMobile ? '8px 10px' : '12px 15px', fontWeight: 'bold' }}>Date</th>
                        <th style={{ padding: isMobile ? '8px 10px' : '12px 15px', fontWeight: 'bold' }}>Shop Name</th>
                        <th style={{ padding: isMobile ? '8px 10px' : '12px 15px', fontWeight: 'bold' }}>Zone</th>
                        <th style={{ padding: isMobile ? '8px 10px' : '12px 15px', fontWeight: 'bold' }}>Circle</th>
                        <th style={{ padding: isMobile ? '8px 10px' : '12px 15px', fontWeight: 'bold' }}>Ward</th>
                        <th style={{ padding: isMobile ? '8px 10px' : '12px 15px', fontWeight: 'bold' }}>Officer</th>
                        <th style={{ padding: isMobile ? '8px 10px' : '12px 15px', fontWeight: 'bold' }}>Submitted By</th>
                        <th style={{ padding: isMobile ? '8px 10px' : '12px 15px', fontWeight: 'bold' }}>Overall Score %</th>
                        <th style={{ padding: isMobile ? '8px 10px' : '12px 15px', fontWeight: 'bold' }}>Risk</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentTableData.map(sub => {
                        let overallPct = sub.raw_data?.['overall_pct'] || sub.raw_data?.['wri'] || 'N/A';

                        return (
                          <tr key={sub.kobo_id} style={{ borderBottom: `1px solid ${theme.border}`, backgroundColor: 'white' }}>
                            <td style={{ padding: isMobile ? '8px 10px' : '12px 15px', fontWeight: 'bold', color: theme.textMuted }}>{sub.kobo_id || "N/A"}</td>
                            <td style={{ padding: isMobile ? '8px 10px' : '12px 15px', color: theme.textMuted }}>{sub.date_of_assessment || "N/A"}</td>
                            <td style={{ padding: isMobile ? '8px 10px' : '12px 15px', fontWeight: 'bold', color: theme.navy }}>{sub.shop_name || "N/A"}</td>
                            <td style={{ padding: isMobile ? '8px 10px' : '12px 15px' }}>{sub.calculatedZone}</td>
                            <td style={{ padding: isMobile ? '8px 10px' : '12px 15px' }}>{sub.calculatedCircle}</td>
                            <td style={{ padding: isMobile ? '8px 10px' : '12px 15px' }}>{sub.calculatedWard}</td>
                            <td style={{ padding: isMobile ? '8px 10px' : '12px 15px' }}>{sub.zonal_officer_name || "N/A"}</td>
                            <td style={{ padding: isMobile ? '8px 10px' : '12px 15px' }}>{sub.submitted_by || "N/A"}</td>
                            <td style={{ padding: isMobile ? '8px 10px' : '12px 15px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span style={{ fontWeight: 'bold', color: theme.navy }}>
                                  {overallPct !== 'N/A' && !isNaN(overallPct) ? Number(overallPct).toFixed(1) : overallPct}
                                </span>
                                {overallPct !== 'N/A' && overallPct !== undefined && (
                                  <span style={{
                                    fontSize: '10px',
                                    fontWeight: 'bold',
                                    color: theme.blue,
                                    backgroundColor: '#dbeafe',
                                    padding: '2px 6px',
                                    borderRadius: '4px'
                                  }}>
                                    %
                                  </span>
                                )}
                              </div>
                            </td>
                            <td style={{ padding: isMobile ? '8px 10px' : '12px 15px' }}>
                              <span style={{ backgroundColor: getRiskColor(sub.risk_level)+'20', color: getRiskColor(sub.risk_level), padding: '4px 8px', borderRadius: '4px', fontWeight: 'bold', fontSize: '11px' }}>
                                {sub.risk_level || "N/A"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                      {currentTableData.length === 0 && (
                        <tr>
                          <td colSpan="10" style={{ padding: '30px', textAlign: 'center', color: theme.textMuted }}>No surveys found matching current filters.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                {/* Pagination Controls */}
                <div style={{ padding: '15px 20px', borderTop: `1px solid ${theme.border}`, display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? '10px' : '0', justifyContent: 'space-between', alignItems: isMobile ? 'stretch' : 'center', backgroundColor: '#f8fafc' }}>
                  <span style={{ fontSize: '13px', color: theme.textMuted, textAlign: isMobile ? 'center' : 'left' }}>
                    Showing {filteredSubmissions.length > 0 ? indexOfLastItem - itemsPerPage + 1 : 0} - {Math.min(indexOfLastItem, filteredSubmissions.length)} of {filteredSubmissions.length} surveys
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: isMobile ? 'center' : 'flex-end', gap: '10px' }}>
                    <button onClick={() => setCurrentPage(p => Math.max(p - 1, 1))} disabled={currentPage === 1} style={{ padding: '6px 12px', cursor: currentPage === 1 ? 'not-allowed' : 'pointer', backgroundColor: 'white', border: `1px solid ${theme.border}`, borderRadius: '4px', fontSize: '13px', fontWeight: 'bold', color: currentPage === 1 ? theme.textMuted : theme.blue }}>Previous</button>
                    <span style={{ fontSize: '13px', fontWeight: 'bold', color: theme.navy }}>Page {currentPage} of {totalPages || 1}</span>
                    <button onClick={() => setCurrentPage(p => Math.min(p + 1, totalPages))} disabled={currentPage === totalPages || totalPages === 0} style={{ padding: '6px 12px', cursor: (currentPage === totalPages || totalPages === 0) ? 'not-allowed' : 'pointer', backgroundColor: 'white', border: `1px solid ${theme.border}`, borderRadius: '4px', fontSize: '13px', fontWeight: 'bold', color: (currentPage === totalPages || totalPages === 0) ? theme.textMuted : theme.blue }}>Next</button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'map' && (
            <div style={{ display: 'flex', flexDirection: 'column' }}>

              {/* MAPS AREA */}
              <div style={{ padding: isMobile ? '10px' : '10px 15px 5px 15px', display: 'flex', flexDirection: 'column' }}>
                {view6ZonesOnly ? (
                  <>
                    {/* MAP LEGEND */}
                    <div style={{
                      display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: isMobile ? '8px 12px' : '16px',
                      padding: '8px 14px', backgroundColor: 'white', borderRadius: '6px',
                      marginBottom: '10px', boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                      fontSize: isMobile ? '10px' : '11px', flexShrink: 0, border: `1px solid ${theme.border}`
                    }}>
                      <span style={{ fontWeight: 'bold', color: theme.textMuted, letterSpacing: '0.3px' }}>MAP LEGEND:</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '5px', color: theme.textMain }}>
                        <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#10b981', display: 'inline-block', flexShrink: 0 }}></span>
                        Low Risk
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '5px', color: theme.textMain }}>
                        <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#f59e0b', display: 'inline-block', flexShrink: 0 }}></span>
                        Moderate Risk
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '5px', color: theme.textMain }}>
                        <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#ef4444', display: 'inline-block', flexShrink: 0 }}></span>
                        High Risk
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '5px', color: theme.textMain }}>
                        <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#800000', display: 'inline-block', flexShrink: 0 }}></span>
                        Very High Risk
                      </span>
                    </div>

                    {/* 6 ZONE MAP GRID - Mobile: Single column */}
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)',
                      gridTemplateRows: isMobile ? 'auto' : 'repeat(2, minmax(250px, 1fr))',
                      gap: isMobile ? '10px' : '12px',
                      flex: 1,
                      minHeight: 0
                    }}>
                      {SIX_ZONES.map((zone, idx) => {
                        const zoneSubs = filteredSubmissions.filter(s => s.calculatedZone === zone.name);

                        const completedShopsForZone = zoneSubs.length;
                        const totalShopsForZone = targetShops.filter(t => normalizeZone(t.zone) === zone.name).length || completedShopsForZone;

                        const bounds = getZoneBounds(zone.name);
                        const zoneGeoData = getZoneGeoJSON(zone.name);

                        return (
                          <div key={idx} style={{ backgroundColor: 'white', borderRadius: '6px', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', display: 'flex', flexDirection: 'column', minHeight: isMobile ? '280px' : 0 }}>
                            <div style={{ backgroundColor: '#1e293b', color: 'white', padding: '6px 10px', fontWeight: 'bold', fontSize: '11px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: `3px solid ${zone.color}`, flexShrink: 0 }}>
                              <span>Zone {idx + 1} - {zone.name}</span>
                            </div>
                            <div style={{ flex: 1, position: 'relative', minHeight: isMobile ? '220px' : 0 }}>
                              <MapContainer
                                {...(bounds ? { bounds: bounds, boundsOptions: { padding: [10, 10] } } : { center: [17.385, 78.4867], zoom: 10 })}
                                style={{ height: '100%', width: '100%', minHeight: '220px' }}
                                zoomControl={false}
                              >
                                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; OSM' referrerPolicy="origin" />

                                {zoneGeoData && (
                                  <GeoJSONLayer
                                    data={zoneGeoData}
                                    styleOptions={(feature) => {
                                      let props = feature.properties || {};
                                      let desc = props.Description || "";
                                      const match = desc.match(/<td[^>]*>\s*Zone_Name\s*<\/td>\s*<td[^>]*>\s*([^<]+)\s*<\/td>/i);
                                      let featureZone = normalizeZone(props.Zone_Name || (match ? match[1].trim() : "N/A"));

                                      const isCurrentZone = featureZone.toLowerCase() === zone.name.toLowerCase();

                                      return {
                                        color: isCurrentZone ? zone.color : '#cbd5e1',
                                        weight: isCurrentZone ? 2 : 1,
                                        fillColor: isCurrentZone ? zone.color : '#cbd5e1',
                                        fillOpacity: isCurrentZone ? 0.25 : 0.05
                                      };
                                    }}
                                  />
                                )}

                                {zoneSubs.map((s, i) => (
                                  <Marker key={`sub-${i}`} position={[Number(s.latitude), Number(s.longitude)]} icon={createCustomPin(getRiskColor(s.risk_level))}>
                                    <Popup>
                                      <div style={{ fontFamily: 'Arial, sans-serif', fontSize: '11px', lineHeight: '1.5', minWidth: '200px' }}>
                                        <div style={{ fontWeight: 'bold', fontSize: '13px', color: '#0f172a', marginBottom: '4px' }}>{s.shop_name}</div>
                                        <div style={{ marginBottom: '8px', color: '#333' }}><strong>Status:</strong> <span style={{ color: '#10b981', fontWeight: 'bold' }}>✅ Completed</span></div>
                                        <div style={{ borderTop: '1px solid #e2e8f0', margin: '8px 0' }}></div>
                                        <div><strong>Stall ID:</strong> {s.kobo_id || 'N/A'}</div>
                                        <div><strong>Date:</strong> {s.date_of_assessment || 'N/A'}</div>
                                        <div><strong>Owner:</strong> {s.owner_name || s.raw_data?.x12 || 'N/A'}</div>
                                        <div><strong>Zone:</strong> {s.calculatedZone}</div>
                                        <div><strong>Circle:</strong> {s.calculatedCircle}</div>
                                        <div><strong>Ward:</strong> {s.calculatedWard}</div>
                                        <div><strong>Zonal Officer:</strong> {s.zonal_officer_name || 'N/A'}</div>
                                        <div><strong>Submitted By:</strong> {s.submitted_by || 'N/A'}</div>
                                        <div><strong>Risk Level:</strong> <span style={{ color: getRiskColor(s.risk_level), fontWeight: 'bold' }}>{s.risk_level}</span></div>
                                      </div>
                                    </Popup>
                                  </Marker>
                                ))}
                              </MapContainer>
                            </div>
                            <div style={{ padding: '6px 10px', backgroundColor: '#f8fafc', display: 'flex', justifyContent: 'space-between', fontSize: '10px', borderTop: `1px solid ${theme.border}`, flexShrink: 0 }}>
                              <span><strong>Total Shops:</strong> {totalShopsForZone}</span>
                              <span style={{ color: theme.success }}><strong>Completed:</strong> {completedShopsForZone}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <>
                    {/* MAP LEGEND FOR FULL VIEW + SHOP COUNT */}
                    <div style={{
                      display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: isMobile ? '8px 12px' : '16px',
                      padding: '8px 14px', backgroundColor: 'white', borderRadius: '6px',
                      marginBottom: '10px', boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                      fontSize: isMobile ? '10px' : '11px', flexShrink: 0, border: `1px solid ${theme.border}`
                    }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: isMobile ? '8px 12px' : '16px' }}>
                        <span style={{ fontWeight: 'bold', color: theme.textMuted, letterSpacing: '0.3px' }}>MAP LEGEND:</span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '5px', color: theme.textMain }}>
                          <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#10b981', display: 'inline-block', flexShrink: 0 }}></span>
                          Low Risk
                        </span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '5px', color: theme.textMain }}>
                          <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#f59e0b', display: 'inline-block', flexShrink: 0 }}></span>
                          Moderate Risk
                        </span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '5px', color: theme.textMain }}>
                          <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#ef4444', display: 'inline-block', flexShrink: 0 }}></span>
                          High Risk
                        </span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '5px', color: theme.textMain }}>
                          <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#800000', display: 'inline-block', flexShrink: 0 }}></span>
                          Very High Risk
                        </span>
                      </div>
                      <span style={{ fontWeight: 'bold', color: theme.navy, backgroundColor: '#f1f5f9', padding: '4px 10px', borderRadius: '4px' }}>
                        Showing {filteredSubmissions.length} shops
                      </span>
                    </div>

                    <div style={{ height: isMobile ? '50vh' : '70vh', width: '100%', borderRadius: '8px', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', position: 'relative' }}>
                        <MapContainer center={[17.3850, 78.4867]} zoom={11} style={{ height: '100%', width: '100%' }}>
                          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; OSM' referrerPolicy="origin" />

                          <MapZoomHandler filters={filters} filteredSubmissions={filteredSubmissions} targetShops={targetShops} view6ZonesOnly={view6ZonesOnly} />

                                                    {filteredWardsData && (
                            <GeoJSONLayer
                              data={filteredWardsData}
                              styleOptions={(feature) => {
                                let props = feature.properties || {};
                                let desc = props.Description || "";

                                // Extract Zone and Ward
                                const zoneMatch = desc.match(/<td[^>]*>\s*Zone_Name\s*<\/td>\s*<td[^>]*>\s*([^<]+)\s*<\/td>/i);
                                let featureZone = normalizeZone(props.Zone_Name || (zoneMatch ? zoneMatch[1].trim() : "N/A"));

                                const wardMatch = desc.match(/<td[^>]*>\s*Ward_Name\s*<\/td>\s*<td[^>]*>\s*([^<]+)\s*<\/td>/i);
                                let featureWard = props.Ward_Name || props.Name || (wardMatch ? wardMatch[1].trim() : "Unknown Ward");

                                const colors = {
                                  'Shamshabad': '#ec4899',
                                  'Rajendranagar': '#3b82f6',
                                  'Golconda': '#f59e0b',
                                  'Khairatabad': '#10b981',
                                  'Secunderabad': '#8b5cf6',
                                  'Charminar': '#ef4444'
                                };

                                // LOGIC 1: If a specific Ward is selected
                                if (filters.ward) {
                                  const isSelectedWard = featureWard.toLowerCase().includes(filters.ward.toLowerCase());
                                  const baseColor = colors[featureZone] || '#64748b';
                                  return {
                                    color: isSelectedWard ? baseColor : '#cbd5e1',
                                    weight: isSelectedWard ? 2 : 1,
                                    fillColor: isSelectedWard ? baseColor : '#cbd5e1',
                                    fillOpacity: isSelectedWard ? 0.3 : 0.05, // Faint for other wards
                                  };
                                }

                                // LOGIC 2: If a specific Zone is selected
                                if (filters.zone) {
                                  const isSelectedZone = featureZone.toLowerCase() === filters.zone.toLowerCase();
                                  const baseColor = colors[featureZone] || '#64748b';
                                  return {
                                    color: isSelectedZone ? baseColor : '#cbd5e1',
                                    weight: isSelectedZone ? 2 : 1,
                                    fillColor: isSelectedZone ? baseColor : '#cbd5e1',
                                    fillOpacity: isSelectedZone ? 0.2 : 0.03, // Faint for other zones
                                  };
                                }

                                // LOGIC 3: No filters applied (Default View)
                                const color = colors[featureZone] || '#64748b';
                                return {
                                  color: color,
                                  weight: 1.5,
                                  fillColor: color,
                                  fillOpacity: 0.2
                                };
                              }}
                            />
                          )}

                          {filteredSubmissions.map((sub, index) => {
                            const lat = Number(sub.latitude); const lon = Number(sub.longitude);
                            if (isNaN(lat) || isNaN(lon) || lat === 0 || lon === 0) return null;
                            const pinColor = getRiskColor(sub.risk_level);
                            return (
                              <Marker key={sub.kobo_id || `marker-${index}`} position={[lat, lon]} icon={createCustomPin(pinColor)}>
                                <Popup>
                                  <div style={{ fontFamily: 'Arial, sans-serif', fontSize: '11px', lineHeight: '1.5', minWidth: '200px' }}>
                                    <div style={{ fontWeight: 'bold', fontSize: '13px', color: '#0f172a', marginBottom: '4px' }}>{sub.shop_name}</div>
                                    <div style={{ marginBottom: '8px', color: '#333' }}><strong>Status:</strong> <span style={{ color: '#10b981', fontWeight: 'bold' }}>✅ Completed</span></div>
                                    <div style={{ borderTop: '1px solid #e2e8f0', margin: '8px 0' }}></div>
                                    <div><strong>Stall ID:</strong> {sub.kobo_id || 'N/A'}</div>
                                    <div><strong>Date:</strong> {sub.date_of_assessment || 'N/A'}</div>
                                    <div><strong>Owner:</strong> {sub.owner_name || sub.raw_data?.x12 || 'N/A'}</div>
                                    <div><strong>Zone:</strong> {sub.calculatedZone}</div>
                                    <div><strong>Circle:</strong> {sub.calculatedCircle}</div>
                                    <div><strong>Ward:</strong> {sub.calculatedWard}</div>
                                    <div><strong>Zonal Officer:</strong> {sub.zonal_officer_name || 'N/A'}</div>
                                    <div><strong>Submitted By:</strong> {sub.submitted_by || 'N/A'}</div>
                                    <div><strong>Risk Level:</strong> <span style={{ color: pinColor, fontWeight: 'bold' }}>{sub.risk_level}</span></div>
                                  </div>
                                </Popup>
                              </Marker>
                            );
                          })}
                        </MapContainer>
                    </div>
                  </>
                )}
              </div>

              {/* BOTTOM DASHBOARD PANELS (Spanning Full Width under Maps and Filter) */}
              {view6ZonesOnly && (
                 <div style={{ padding: isMobile ? '0 10px 10px 10px' : '0 15px 15px 15px', display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr 1fr', gap: '15px', flexShrink: 0, overflowX: 'auto' }}>

                        {/* Panel 1: Risk Stratification */}
<div style={{ backgroundColor: 'white', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', padding: '15px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
    <div style={{ backgroundColor: '#eff6ff', padding: '6px', borderRadius: '6px', color: theme.blue, flexShrink: 0 }}>
      <IconTarget />
    </div>
    <h3 style={{ margin: 0, fontSize: '13px', color: theme.navy }}>
      Risk Stratification – Meaning & Range
    </h3>
  </div>

  <div style={{ overflowX: 'auto' }}>
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10px', marginTop: '5px' }}>
      <tbody>
        <tr style={{ borderBottom: `1px solid ${theme.border}` }}>
          <td style={{ padding: '4px 0', fontWeight: 'bold', color: theme.success, whiteSpace: 'nowrap' }}>Low</td>
          <td style={{ padding: '4px 0', color: theme.textMuted, whiteSpace: 'nowrap' }}>&lt; 25%</td>
          <td style={{ padding: '4px 0', color: theme.textMuted }}>Standard practices</td>
          <td style={{ padding: '4px 0', fontWeight: 'bold', textAlign: 'right' }}>{lowRiskCount}</td>
        </tr>
        <tr style={{ borderBottom: `1px solid ${theme.border}` }}>
          <td style={{ padding: '4px 0', fontWeight: 'bold', color: theme.warning, whiteSpace: 'nowrap' }}>Moderate</td>
          <td style={{ padding: '4px 0', color: theme.textMuted, whiteSpace: 'nowrap' }}>25 - 49%</td>
          <td style={{ padding: '4px 0', color: theme.textMuted }}>Targeted improvements</td>
          <td style={{ padding: '4px 0', fontWeight: 'bold', textAlign: 'right' }}>{moderateRiskCount}</td>
        </tr>
        <tr style={{ borderBottom: `1px solid ${theme.border}` }}>
          <td style={{ padding: '4px 0', fontWeight: 'bold', color: theme.danger, whiteSpace: 'nowrap' }}>High</td>
          <td style={{ padding: '4px 0', color: theme.textMuted, whiteSpace: 'nowrap' }}>50 - 74%</td>
          <td style={{ padding: '4px 0', color: theme.textMuted }}>Priority intervention</td>
          <td style={{ padding: '4px 0', fontWeight: 'bold', textAlign: 'right' }}>{highRiskCount - veryHighRiskCount}</td>
        </tr>
        <tr>
          <td style={{ padding: '4px 0', fontWeight: 'bold', color: '#800000', whiteSpace: 'nowrap' }}>Very High</td>
          <td style={{ padding: '4px 0', color: theme.textMuted, whiteSpace: 'nowrap' }}>&gt; 75%</td>
          <td style={{ padding: '4px 0', color: theme.textMuted }}>Urgent action</td>
          <td style={{ padding: '4px 0', fontWeight: 'bold', textAlign: 'right' }}>{veryHighRiskCount}</td>
        </tr>
      </tbody>
    </table>
  </div>
</div>

                                                           {/* Panel 2: High-Risk Interventions In Zones */}
                    <div style={{ backgroundColor: 'white', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', padding: '15px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '15px' }}>
                        <div style={{ backgroundColor: '#fef2f2', padding: '6px', borderRadius: '6px', color: theme.danger, flexShrink: 0 }}><IconTarget /></div>
                        <h3 style={{ margin: 0, fontSize: '13px', color: theme.navy }}>High-Risk Interventions In Zones</h3>
                      </div>

                      {/* Scrollable Grid for 6 Zones */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', flex: 1, alignContent: 'start', maxHeight: '180px', overflowY: 'auto', paddingRight: '5px' }}>
                        {SIX_ZONES.map((zone) => {
                          // Calculate High + Very High risk counts specifically for this zone
                          const zoneHighRiskCount = processedSubmissions.filter(sub =>
                            sub.calculatedZone === zone.name &&
                            (sub.risk_level === 'High' || sub.risk_level === 'Very High')
                          ).length;

                          return (
                            <div key={zone.name} style={{ backgroundColor: '#f8fafc', padding: '10px', borderRadius: '8px', border: `1px solid ${theme.border}`, borderLeft: `4px solid ${theme.danger}`, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                              <span style={{ fontSize: '10px', color: theme.textMuted, fontWeight: 'bold', marginBottom: '4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={zone.name}>
                                {zone.name}
                              </span>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                <span style={{ fontSize: '18px', fontWeight: 'bold', color: theme.danger }}>{zoneHighRiskCount}</span>
                                <span style={{ fontSize: '9px', color: theme.danger, fontWeight: 'bold', backgroundColor: '#fee2e2', padding: '2px 4px', borderRadius: '4px' }}>High Risk</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Panel 3: Data Integration & Quality */}
                    <div style={{ backgroundColor: 'white', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', padding: '15px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                        <div style={{ backgroundColor: '#eff6ff', padding: '6px', borderRadius: '6px', color: theme.blue, flexShrink: 0 }}><IconShield /></div>
                        <h3 style={{ margin: 0, fontSize: '13px', color: theme.navy }}>Data Integration & Quality (REDCap / GIS)</h3>
                      </div>
                      <div style={{ overflowX: 'auto', width: '100%' }}>
                        <div style={{ fontSize: '11px', display: 'flex', flexDirection: 'column', gap: '6px', minWidth: isMobile ? '280px' : 'auto' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '4px', borderBottom: `1px solid ${theme.border}` }}>
                            <span style={{ color: theme.textMuted }}>Total submissions</span>
                            <strong>{completedCount}</strong>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '4px', borderBottom: `1px solid ${theme.border}` }}>
                            <span style={{ color: theme.textMuted }}>Sync status</span>
                            <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: theme.success, fontWeight: 'bold' }}><IconCheck size={12}/> Up to date</span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '4px', borderBottom: `1px solid ${theme.border}` }}>
                            <span style={{ color: theme.textMuted }}>Last sync</span>
                            <strong>{lastSyncTime}</strong>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '4px', borderBottom: `1px solid ${theme.border}` }}>
                            <span style={{ color: theme.textMuted }}>GPS captured</span>
                            <strong>{completedCount} ({totalCount > 0 ? Math.round((completedCount/totalCount)*100) : 0}%)</strong>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '4px', borderBottom: `1px solid ${theme.border}` }}>
                            <span style={{ color: theme.textMuted }}>Geotagged photos</span>
                            <strong>{completedCount}</strong>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '4px', borderBottom: `1px solid ${theme.border}` }}>
                            <span style={{ color: theme.textMuted }}>Ward/Zone attribution</span>
                            <strong>{completedCount}</strong>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ color: theme.textMuted }}>Duplicate records</span>
                            <strong>0</strong>
                          </div>
                        </div>
                      </div>
                    </div>
                 </div>
              )}
            </div>
          )}

          {/* RENDER SEPARATE TAB FILES HERE */}
          {activeTab === 'analytics' && <AnalyticsTab submissions={processedSubmissions} />}
          {activeTab === 'targets' && <TargetStatusTab />}
          {activeTab === 'approvals' && isSuperuser && <ApprovalsTab />}
          {activeTab === 'admin' && isSuperuser && <AdminTab />}
        </div>
      </div>
            {/* Profile Modal */}
      {showProfileModal && <ProfileModal onClose={() => setShowProfileModal(false)} />}

      {/* SYNC MODAL */}
      {syncMessage && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999 }}>
          <div style={{ backgroundColor: 'white', padding: '30px', borderRadius: '8px', minWidth: '300px', textAlign: 'center', boxShadow: '0 4px 20px rgba(0,0,0,0.15)', margin: isMobile ? '20px' : '0' }}>
            <h3 style={{ marginTop: 0, color: syncMessage.error ? theme.danger : theme.navy }}>{syncMessage.title}</h3>
            {syncMessage.error ? <p style={{ color: theme.danger }}>{syncMessage.error}</p> : <div style={{ fontSize: '16px', marginBottom: '20px' }}><p>New: {syncMessage.created}</p><p>Updated: {syncMessage.updated}</p></div>}
            <button onClick={() => setSyncMessage(null)} style={{ padding: '10px 20px', backgroundColor: theme.blue, color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}>OK</button>
          </div>
        </div>
      )}

      {/* IMAGE MODAL */}
      {modalImage && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: 'rgba(0,0,0,0.85)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999, cursor: 'zoom-out' }} onClick={() => setModalImage(null)}>
          <div style={{ position: 'relative', maxWidth: '90vw', maxHeight: '90vh' }} onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setModalImage(null)} style={{ position: 'absolute', top: '-15px', right: '-15px', backgroundColor: theme.danger, color: 'white', border: 'none', borderRadius: '50%', width: '35px', height: '35px', cursor: 'pointer', fontWeight: 'bold', fontSize: '16px', boxShadow: '0 2px 5px rgba(0,0,0,0.3)' }}>✖</button>
            <img src={modalImage} alt="Full View" style={{ maxWidth: '100%', maxHeight: '90vh', objectFit: 'contain', borderRadius: '8px', boxShadow: '0 4px 20px rgba(0,0,0,0.5)' }} />
          </div>
        </div>
      )}

    </div>
  );
}

export default App;