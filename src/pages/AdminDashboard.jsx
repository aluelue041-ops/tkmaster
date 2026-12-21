import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Ticket, Calendar, Trash2, Plus, Eye, Layers } from 'lucide-react';
import { toast } from 'react-toastify';
import { getMapIframeSrc } from '../utils/mapUtils';
import { STADIUM_LAYOUTS, getLayoutById } from '../utils/stadiumLayouts';
import { scanSeatMapImage, compressImageToDataUrl, mergeScannedWithExisting } from '../utils/seatMapScanner';
import VenueSeatMap from '../components/VenueSeatMap';

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [events, setEvents] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [activeTab, setActiveTab] = useState('events'); // events, users, tickets
  const DEFAULT_EVENT = {
    title: '', date: '', eventDate: '', location: '', image: '',
    category: 'Concerts', currency: '$', basePrice: 80, mapLink: '', rowLabelType: 'numbers',
    saleType: 'Weverse Presale',
    venueLayout: 'national-360',
    ticketingStyle: 'ticketmaster-sg',
    seatConfig: STADIUM_LAYOUTS['national-360'].defaultSeatConfig,
    customLayout: null
  };
  const [newEvent, setNewEvent] = useState(DEFAULT_EVENT);
  const [editingEventId, setEditingEventId] = useState(null);
  const [previewActiveZone, setPreviewActiveZone] = useState('All');
  const [showLayoutConfig, setShowLayoutConfig] = useState(false);
  const [scanningMap, setScanningMap] = useState(false);
  const [placingHotspotCatId, setPlacingHotspotCatId] = useState(null);
  const [loading, setLoading] = useState(true);

  // Search & Filter States
  const [userSearchTerm, setUserSearchTerm] = useState('');
  const [ticketSearchTerm, setTicketSearchTerm] = useState('');
  const [ticketFilter, setTicketFilter] = useState('All');
  const [newPassword, setNewPassword] = useState('');
  const [expandedDeviceUserId, setExpandedDeviceUserId] = useState(null);
  
  const [cryptoPayments, setCryptoPayments] = useState([]);
  const [cryptoSettings, setCryptoSettings] = useState({ usdtTrc20Address: '', usdtErc20Address: '', btcAddress: '', mpesaEnabled: true, cryptoEnabled: true });
  
  const API = import.meta.env.VITE_API_URL || 'http://localhost:5000';

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/signin');
      return;
    }

    const fetchData = async () => {
      try {
        const meRes = await fetch(`${API}/api/auth/me`, { headers: { 'Authorization': `Bearer ${token}` } });
        const meData = await meRes.json();

        if (!meRes.ok || !['admin', 'superadmin', 'event_manager'].includes(meData.role)) {
          toast.error('Admin access denied!');
          navigate('/');
          return;
        }

        setCurrentUser(meData);

        const isEventManagerOnly = meData.role === 'event_manager';

        const [usersRes, ticketsRes, eventsRes] = await Promise.all([
          meData.role === 'superadmin'
            ? fetch(`${API}/api/users`, { headers: { 'Authorization': `Bearer ${token}` } })
            : Promise.resolve({ ok: false }),
          !isEventManagerOnly
            ? fetch(`${API}/api/tickets`, { headers: { 'Authorization': `Bearer ${token}` } })
            : Promise.resolve({ ok: false }),
          fetch(`${API}/api/events?includeImages=1`)
        ]);

        const eventsData = await eventsRes.json();

        let usersData = [];
        if (usersRes.ok) usersData = await usersRes.json();

        let ticketsData = [];
        if (ticketsRes.ok) ticketsData = await ticketsRes.json();
        
        let cryptoData = [];
        if (meData.role === 'superadmin') {
          const cryptoRes = await fetch(`${API}/api/admin/crypto-payments`, { headers: { 'Authorization': `Bearer ${token}` } });
          if (cryptoRes.ok) cryptoData = await cryptoRes.json();
          
          const settingsRes = await fetch(`${API}/api/settings/crypto`);
          if (settingsRes.ok) {
            const settingsData = await settingsRes.json();
            setCryptoSettings(settingsData);
          }
        }

        setUsers(usersData);
        setTickets(ticketsData);
        setEvents(eventsData);
        setCryptoPayments(cryptoData);
        setLoading(false);
      } catch (err) {
        console.error(err);
        setLoading(false);
      }
    };

    fetchData();
  }, [navigate, API]);

  const getEventMeta = (title) => events.find(e => e.title === title) || null;

  const filteredUsers = users.filter(u => u.email.toLowerCase().includes(userSearchTerm.toLowerCase()));

  const filteredTickets = tickets.filter(t => {
    const term = ticketSearchTerm.toLowerCase();
    const userStr = t.user?.email || t.guestEmail || '';
    const matchesSearch = 
      t.eventTitle.toLowerCase().includes(term) || 
      userStr.toLowerCase().includes(term) ||
      t._id.toLowerCase().includes(term);
      
    const currentStatus = t.status || 'Pending';
    const matchesFilter = ticketFilter === 'All' || currentStatus === ticketFilter;
    
    return matchesSearch && matchesFilter;
  });

  const [uploading, setUploading] = useState(false);

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size must be less than 10MB.');
      return;
    }
    setUploading(true);
    const token = localStorage.getItem('token');
    const formData = new FormData();
    formData.append('image', file);
    try {
      const res = await fetch(`${API}/api/upload`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
        body: formData
      });
      const data = await res.json();
      if (res.ok) {
        setNewEvent(prev => ({ ...prev, image: data.url }));
      } else {
        toast.error(data.error || 'Upload failed');
      }
    } catch (err) {
      toast.error('Upload failed. Please try a URL instead.');
    } finally {
      setUploading(false);
    }
  };

  const handleApproveCrypto = async (id) => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API}/api/admin/crypto-payments/${id}/approve`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        toast.success('Crypto payment approved! User subscription upgraded.');
        setCryptoPayments(prev => prev.map(p => p._id === id ? { ...p, status: 'approved' } : p));
      } else {
        const data = await res.json();
        toast.error(data.error || 'Failed to approve payment');
      }
    } catch (e) {
      toast.error('Network error');
    }
  };

  const handleRejectCrypto = async (id) => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API}/api/admin/crypto-payments/${id}/reject`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        toast.success('Crypto payment rejected.');
        setCryptoPayments(prev => prev.map(p => p._id === id ? { ...p, status: 'rejected' } : p));
      } else {
        const data = await res.json();
        toast.error(data.error || 'Failed to reject payment');
      }
    } catch (e) {
      toast.error('Network error');
    }
  };

  const handleSaveCryptoSettings = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API}/api/settings/crypto`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(cryptoSettings)
      });
      if (res.ok) {
        toast.success('Payment settings saved successfully.');
      } else {
        toast.error('Failed to save settings.');
      }
    } catch (e) {
      toast.error('Network error');
    }
  };

  const handleAddEvent = async (e) => {
    e.preventDefault();
    const token = localStorage.getItem('token');
    try {
      const isEditing = !!editingEventId;
      const url = isEditing ? `${API}/api/events/${editingEventId}` : `${API}/api/events`;
      const method = isEditing ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method: method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(newEvent)
      });
      const data = await res.json();
      if (res.ok) {
        if (isEditing) {
          setEvents(events.map(ev => ev._id === editingEventId ? data : ev));
          toast.success('Event updated successfully!');
        } else {
          setEvents([data, ...events]);
          toast.success('Event created successfully!');
        }
        setNewEvent(DEFAULT_EVENT);
        setEditingEventId(null);
      } else {
        toast.error(data.error);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleEditClick = (event) => {
    setEditingEventId(event._id);
    setNewEvent({
      title: event.title || '',
      date: event.date || '',
      eventDate: event.eventDate ? new Date(event.eventDate).toISOString().slice(0, 16) : '',
      location: event.location || '',
      image: event.image || '',
      category: event.category || 'Concerts',
      currency: event.currency || '$',
      basePrice: event.basePrice || 80,
      mapLink: event.mapLink || '',
      rowLabelType: event.rowLabelType || 'numbers',
      saleType: event.saleType || 'General Public Onsale',
      venueLayout: event.venueLayout || 'concert-oval',
      ticketingStyle: event.ticketingStyle || 'ticketmaster-us',
      seatConfig: event.seatConfig || DEFAULT_EVENT.seatConfig,
      customLayout: event.customLayout || null,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });

    const cl = event.customLayout;
    if (cl?.image && (!cl.categories?.length || !cl.categories.some(c => c.sectionCodesText?.trim()))) {
      setScanningMap(true);
      scanSeatMapImage(cl.image)
        .then((scanned) => {
          const merged = mergeScannedWithExisting(scanned, cl);
          setNewEvent((prev) => ({
            ...prev,
            customLayout: {
              ...(prev.customLayout || {}),
              image: cl.image,
              categories: merged.categories,
              hotspots: merged.hotspots
            }
          }));
        })
        .catch(() => {})
        .finally(() => setScanningMap(false));
    }
  };

  const handleDeleteEvent = async (id) => {
    if (!window.confirm('Are you sure you want to delete this event?')) return;
    const token = localStorage.getItem('token');
    try {
      const res = await fetch(`${API}/api/events/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setEvents(events.filter(e => e._id !== id));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleApproveTicket = async (id) => {
    const ticketType = window.prompt(
      "Enter Ticket Type for Approval (e.g., Verified Fan Presale, ARMY MEMBERSHIP PRESALE):",
      "Verified Fan Presale"
    );
    if (ticketType === null) return; // cancelled

    const token = localStorage.getItem('token');
    try {
      const res = await fetch(`${API}/api/tickets/${id}/approve`, {
        method: 'PUT',
        headers: { 
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ ticketType })
      });
      if (res.ok) {
        const updated = await res.json();
        setTickets(tickets.map(t => t._id === id ? updated : t));
        toast.success('✅ Ticket approved! Client has been notified by email.');
      } else {
        const data = await res.json();
        toast.error(data.error);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleRejectTicket = async (id) => {
    if (!window.confirm('Are you sure you want to reject this ticket booking?')) return;
    const token = localStorage.getItem('token');
    try {
      const res = await fetch(`${API}/api/tickets/${id}/reject`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const updated = await res.json();
        setTickets(tickets.map(t => t._id === id ? updated : t));
        toast.success('❌ Ticket rejected. Client has been notified by email.');
      } else {
        const data = await res.json();
        toast.error(data.error);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleTransferTicket = async (id) => {
    const newEmail = window.prompt("Enter the email address of the user to transfer this ticket to:");
    if (!newEmail) return;

    const token = localStorage.getItem('token');
    try {
      const res = await fetch(`${API}/api/tickets/${id}/transfer`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ newEmail })
      });
      if (res.ok) {
        const updated = await res.json();
        setTickets(tickets.map(t => t._id === id ? updated : t));
        toast.success(`Ticket successfully transferred to ${newEmail}!`);
      } else {
        const data = await res.json();
        toast.error(data.error);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleUpdateSubscription = async (userId, newSubscription) => {
    const token = localStorage.getItem('token');
    try {
      const res = await fetch(`${API}/api/users/${userId}/subscription`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ subscription: newSubscription })
      });
      if (res.ok) {
        const updatedUser = await res.json();
        setUsers(users.map(u => u._id === userId ? updatedUser : u));
        toast.success(`Subscription updated to ${newSubscription}!`);
      } else {
        const data = await res.json();
        toast.error(data.error);
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to update subscription');
    }
  };

  const handleUpdateRole = async (userId, newRole) => {
    const token = localStorage.getItem('token');
    try {
      const res = await fetch(`${API}/api/users/${userId}/role`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ role: newRole })
      });
      if (res.ok) {
        const updatedUser = await res.json();
        setUsers(users.map(u => u._id === userId ? updatedUser : u));
        toast.success(`Role updated to ${newRole}!`);
      } else {
        const data = await res.json();
        toast.error(data.error);
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to update role');
    }
  };

  const handleBanUser = async (userId, isBanned) => {
    const token = localStorage.getItem('token');
    let bannedReason = '';
    if (!isBanned) {
      bannedReason = window.prompt('Enter a reason for banning this user (optional):') || '';
      if (bannedReason === null) return; // cancelled
    } else {
      if (!window.confirm('Are you sure you want to unban this user?')) return;
    }
    try {
      const res = await fetch(`${API}/api/users/${userId}/ban`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ banned: !isBanned, bannedReason })
      });
      if (res.ok) {
        const updatedUser = await res.json();
        setUsers(users.map(u => u._id === userId ? updatedUser : u));
        toast.success(isBanned ? '✅ User unbanned!' : '🚫 User banned!');
      } else {
        const data = await res.json();
        toast.error(data.error);
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to update ban status');
    }
  };

  const handleRemoveDevice = async (userId, deviceId) => {
    if (!window.confirm('Remove this device from the user\'s account?')) return;
    const token = localStorage.getItem('token');
    try {
      const res = await fetch(`${API}/api/users/${userId}/devices/${deviceId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setUsers(users.map(u => u._id === userId ? { ...u, devices: data.devices } : u));
        toast.success('Device removed.');
      } else {
        const data = await res.json();
        toast.error(data.error || 'Failed to remove device');
      }
    } catch (err) {
      toast.error('Network error');
    }
  };

  if (loading) return <div style={{ padding: '40px', textAlign: 'center', color: 'white' }}>Loading Dashboard...</div>;

  const tabFadeStyle = {
    animation: 'adminTabFadeIn 0.25s ease forwards',
  };

  // Inject keyframes once
  if (typeof document !== 'undefined' && !document.getElementById('admin-tab-anim')) {
    const s = document.createElement('style');
    s.id = 'admin-tab-anim';
    s.textContent = `@keyframes adminTabFadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }`;
    document.head.appendChild(s);
  }

  return (
    <div className="page admin-dashboard dark-mode" style={{ minHeight: '100vh', backgroundColor: 'var(--bg-color)' }}>
      <div className="header" style={{ backgroundColor: 'var(--dark-bg)' }}>
        <h1 className="header-title" style={{ color: 'white', fontSize: '18px' }}>Admin Dashboard</h1>
      </div>

      <div style={{ display: 'flex', gap: '16px', padding: '16px', overflowX: 'auto' }}>
        <div style={{ flex: 1, minWidth: '120px', backgroundColor: '#323232', padding: '16px', borderRadius: '16px', textAlign: 'center' }}>
          <Calendar color="var(--primary-color)" size={24} style={{ marginBottom: '8px' }} />
          <h3 style={{ fontSize: '24px', margin: 0, color: 'white' }}>{events.length}</h3>
          <p style={{ margin: 0, fontSize: '12px', color: '#aaa' }}>Events</p>
        </div>
        {currentUser?.role === 'superadmin' && (
          <div style={{ flex: 1, minWidth: '120px', backgroundColor: '#323232', padding: '16px', borderRadius: '16px', textAlign: 'center' }}>
            <Users color="#00c853" size={24} style={{ marginBottom: '8px' }} />
            <h3 style={{ fontSize: '24px', margin: 0, color: 'white' }}>{users.length}</h3>
            <p style={{ margin: 0, fontSize: '12px', color: '#aaa' }}>Users</p>
          </div>
        )}
        {currentUser?.role !== 'event_manager' && (
          <div style={{ flex: 1, minWidth: '120px', backgroundColor: '#323232', padding: '16px', borderRadius: '16px', textAlign: 'center' }}>
            <Ticket color="#ff9800" size={24} style={{ marginBottom: '8px' }} />
            <h3 style={{ fontSize: '24px', margin: 0, color: 'white' }}>{tickets.length}</h3>
            <p style={{ margin: 0, fontSize: '12px', color: '#aaa' }}>Tickets Sold</p>
          </div>
        )}
      </div>

      <div style={{ padding: '0 16px 16px', display: 'flex', gap: '8px' }}>
        {[['events','Events'], ...(currentUser?.role === 'superadmin' ? [['users','Users']] : []), ...(currentUser?.role !== 'event_manager' ? [['tickets','Tickets']] : []), ...(currentUser?.role === 'superadmin' ? [['crypto','Payments']] : [])].map(([tab, label]) => (
          <button key={tab} onClick={() => setActiveTab(tab)} style={{
            flex: 1, padding: '10px', borderRadius: '8px', border: 'none',
            background: activeTab === tab ? 'var(--primary-color)' : '#323232',
            color: 'white', fontWeight: 600, cursor: 'pointer',
            transition: 'background 0.2s ease, transform 0.15s ease, box-shadow 0.2s ease',
            transform: activeTab === tab ? 'translateY(-1px)' : 'translateY(0)',
            boxShadow: activeTab === tab ? '0 4px 12px rgba(2,108,223,0.35)' : 'none',
          }}>{label}</button>
        ))}
      </div>

      <div style={{ padding: '16px' }}>
        {activeTab === 'events' && (
          <div key="events" style={tabFadeStyle}>
            <div style={{ backgroundColor: '#323232', padding: '16px', borderRadius: '16px', marginBottom: '24px' }}>
              <h3 style={{ color: 'white', marginTop: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Plus size={20} /> {editingEventId ? 'Edit Event' : 'Add New Event'}
              </h3>
              <div style={{ display: 'flex', gap: '24px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                <form onSubmit={handleAddEvent} style={{ flex: '1 1 500px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <input type="text" placeholder="Event Title" value={newEvent.title} onChange={e => setNewEvent({...newEvent, title: e.target.value})} required style={{ padding: '10px', borderRadius: '8px', border: 'none' }} />
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input type="text" placeholder="Display Date (e.g. Fri, Sep 19 • 7:00 PM)" value={newEvent.date} onChange={e => setNewEvent({...newEvent, date: e.target.value})} required style={{ flex: 2, padding: '10px', borderRadius: '8px', border: 'none' }} />
                  <input type="datetime-local" title="Event date/time for expiry" value={newEvent.eventDate} onChange={e => setNewEvent({...newEvent, eventDate: e.target.value})} style={{ flex: 1, padding: '10px', borderRadius: '8px', border: 'none' }} />
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <div style={{ flex: 1 }}>
                    <input type="text" placeholder="Currency (e.g. $, SGD, £, €)" value={newEvent.currency} onChange={e => setNewEvent({...newEvent, currency: e.target.value})} required style={{ width: '100%', padding: '10px', borderRadius: '8px', border: 'none', boxSizing: 'border-box' }} />
                    <div style={{ display: 'flex', gap: '4px', marginTop: '4px' }}>
                      {['SGD', '$', 'USD', 'MYR', '£', '€'].map(curr => (
                        <button
                          key={curr}
                          type="button"
                          onClick={() => setNewEvent(prev => ({ ...prev, currency: curr }))}
                          style={{
                            padding: '2px 6px', fontSize: '10px', borderRadius: '4px',
                            border: newEvent.currency === curr ? '1px solid #6366f1' : '1px solid #444',
                            background: newEvent.currency === curr ? 'rgba(99, 102, 241, 0.3)' : '#222',
                            color: newEvent.currency === curr ? '#a5b4fc' : '#aaa',
                            cursor: 'pointer'
                          }}
                        >
                          {curr}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input type="number" placeholder="Base Price (e.g. 80)" value={newEvent.basePrice} onChange={e => setNewEvent({...newEvent, basePrice: Number(e.target.value)})} required style={{ flex: 1, padding: '10px', borderRadius: '8px', border: 'none', height: '40px' }} />
                  <input type="text" placeholder="Location" value={newEvent.location} onChange={e => setNewEvent({...newEvent, location: e.target.value})} required style={{ flex: 2, padding: '10px', borderRadius: '8px', border: 'none', height: '40px' }} />
                </div>
                <input 
                  type="text" 
                  placeholder="Live Location URL (Google Maps link, venue name, or embed code)" 
                  value={newEvent.mapLink} 
                  onChange={e => setNewEvent({...newEvent, mapLink: e.target.value})} 
                  onBlur={async () => {
                    const link = (newEvent.mapLink || '').trim();
                    if (link.includes('maps.app.goo.gl') || link.includes('goo.gl') || link.includes('g.co')) {
                      try {
                        const res = await fetch(`${API}/api/resolve-map?url=${encodeURIComponent(link)}`);
                        const data = await res.json();
                        if (data.resolvedUrl && data.resolvedUrl !== link) {
                          setNewEvent(prev => ({ ...prev, mapLink: data.resolvedUrl }));
                          toast.info('Google Maps link expanded successfully!');
                        }
                      } catch (_) {}
                    }
                  }}
                  style={{ padding: '10px', borderRadius: '8px', border: 'none' }} 
                />
                {(newEvent.location || newEvent.mapLink) && (
                  <div style={{ marginTop: '2px', marginBottom: '4px' }}>
                    <div style={{ fontSize: '11px', color: '#aaa', marginBottom: '4px' }}>Live Map Preview:</div>
                    <iframe
                      width="100%"
                      height="120"
                      frameBorder="0"
                      style={{ border: '1px solid #444', borderRadius: '8px', display: 'block' }}
                      src={getMapIframeSrc(newEvent.location, newEvent.mapLink)}
                      title="Map Preview"
                    />
                  </div>
                )}
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <input
                    type="text"
                    placeholder="Image URL (or upload →)"
                    value={newEvent.image.startsWith('data:') ? '📎 File uploaded (Base64)' : newEvent.image}
                    onChange={e => setNewEvent({...newEvent, image: e.target.value})}
                    required
                    style={{ flex: 1, padding: '10px', borderRadius: '8px', border: 'none' }}
                  />
                  <input type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} id="banner-upload" />
                  <label htmlFor="banner-upload" style={{
                    padding: '10px 16px', borderRadius: '8px',
                    backgroundColor: uploading ? '#666' : '#444',
                    color: 'white', cursor: uploading ? 'not-allowed' : 'pointer',
                    fontWeight: 600, fontSize: '14px', whiteSpace: 'nowrap'
                  }}>
                    {uploading ? 'Uploading...' : 'Upload Image'}
                  </label>
                  {newEvent.image && !newEvent.image.startsWith('data:') && (
                    <img src={newEvent.image} alt="preview" style={{ width: '40px', height: '40px', borderRadius: '6px', objectFit: 'cover' }} />
                  )}
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <select value={newEvent.category} onChange={e => setNewEvent({...newEvent, category: e.target.value})} style={{ flex: 1, padding: '10px', borderRadius: '8px', border: 'none' }}>
                    <option value="Concerts">Concerts</option>
                    <option value="Sports">Sports</option>
                    <option value="Arts & Theater">Arts & Theater</option>
                    <option value="Family">Family</option>
                  </select>
                  <select value={newEvent.rowLabelType} onChange={e => setNewEvent({...newEvent, rowLabelType: e.target.value})} style={{ flex: 1, padding: '10px', borderRadius: '8px', border: 'none' }}>
                    <option value="numbers">Rows: Numbers (1, 2, 3...)</option>
                    <option value="letters">Rows: Letters (A, B, C...)</option>
                  </select>
                  <select value={newEvent.saleType || 'General Public Onsale'} onChange={e => setNewEvent({...newEvent, saleType: e.target.value})} style={{ flex: 1, padding: '10px', borderRadius: '8px', border: 'none' }}>
                    <option value="ARMY Membership Presale">ARMY Membership Presale</option>
                    <option value="Weverse Presale">Weverse Presale</option>
                    <option value="ARMY Presale">ARMY Presale</option>
                    <option value="General Public Onsale">General Public Onsale</option>
                    <option value="VIP Presale">VIP Presale</option>
                    <option value="Official Platinum">Official Platinum</option>
                    <option value="Verified Fun Presale">Verified Fun Presale</option>
                    <option value="General">General</option>
                  </select>
                  <select value={newEvent.ticketingStyle || 'ticketmaster-us'} onChange={e => setNewEvent({...newEvent, ticketingStyle: e.target.value})} style={{ flex: 1, padding: '10px', borderRadius: '8px', border: 'none' }}>
                    <option value="ticketmaster-us">Ticketing: Ticketmaster US</option>
                    <option value="ticketmaster-sg">Ticketing: Ticketmaster SG (Purchase Info)</option>
                  </select>
                </div>
                <div style={{ marginTop: '20px', marginBottom: '20px', background: 'rgba(255,255,255,0.03)', padding: '16px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <div>
                      <h3 style={{ fontSize: '15px', fontWeight: 700, margin: 0, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Layers size={18} color="#6366f1" /> Stadium & Stage Layout Presets
                      </h3>
                      <p style={{ fontSize: '12px', color: '#94a3b8', margin: '4px 0 0' }}>
                        Switch between real concert venue layouts and preview the interactive seat map live.
                      </p>
                    </div>
                    <span style={{ fontSize: '11px', fontWeight: 600, padding: '4px 8px', borderRadius: '6px', background: 'rgba(99,102,241,0.2)', color: '#818cf8' }}>
                      {Object.keys(STADIUM_LAYOUTS).length} Layouts Available
                    </span>
                  </div>
                  
                  {/* Visual Stadium Layout Selector Cards */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', marginBottom: '16px' }}>
                    {Object.values(STADIUM_LAYOUTS).map((item) => {
                      const isSelected = newEvent.venueLayout === item.id;
                      return (
                        <div
                          key={item.id}
                          onClick={() => {
                            setNewEvent(prev => ({
                              ...prev,
                              venueLayout: item.id,
                              currency: item.defaultCurrency || prev.currency,
                              ticketingStyle: item.ticketingStyle || prev.ticketingStyle || 'ticketmaster-us',
                              seatConfig: item.defaultSeatConfig
                            }));
                            setPreviewActiveZone('All');
                          }}
                          style={{
                            padding: '12px',
                            borderRadius: '10px',
                            cursor: 'pointer',
                            border: isSelected ? '2px solid #6366f1' : '1px solid rgba(255,255,255,0.08)',
                            background: isSelected ? 'rgba(99, 102, 241, 0.15)' : 'rgba(0,0,0,0.3)',
                            boxShadow: isSelected ? '0 4px 16px rgba(99, 102, 241, 0.25)' : 'none',
                            transition: 'all 0.2s ease',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <span style={{ fontSize: '11px', fontWeight: 700, color: isSelected ? '#a5b4fc' : '#94a3b8' }}>
                              {item.badge}
                            </span>
                            {isSelected && (
                              <span style={{ fontSize: '10px', fontWeight: 700, padding: '2px 6px', borderRadius: '4px', background: '#6366f1', color: 'white' }}>
                                Active
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginTop: '4px' }}>
                            {item.image && (
                              <img
                                src={item.image}
                                alt={item.name}
                                style={{ width: '46px', height: '46px', objectFit: 'cover', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.15)', flexShrink: 0 }}
                              />
                            )}
                            <div>
                              <div style={{ fontSize: '13px', fontWeight: 700, color: '#f8fafc', lineHeight: 1.3 }}>
                                {item.name}
                              </div>
                              <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                                {item.subtitle}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Custom Seat Map (Auto-Scan) Card */}
                    <div
                      onClick={() => {
                        setNewEvent(prev => ({
                          ...prev,
                          venueLayout: 'custom',
                          customLayout: prev.customLayout || {
                            image: '',
                            categories: [],
                            hotspots: []
                          }
                        }));
                        setPreviewActiveZone('All');
                      }}
                      style={{
                        padding: '12px',
                        borderRadius: '10px',
                        cursor: 'pointer',
                        border: newEvent.venueLayout === 'custom' ? '2px solid #10b981' : '1px dashed rgba(16,185,129,0.45)',
                        background: newEvent.venueLayout === 'custom' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(0,0,0,0.3)',
                        transition: 'all 0.2s ease',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <span style={{ fontSize: '11px', fontWeight: 700, color: '#34d399' }}>
                          Auto-Scan & Allocate
                        </span>
                        {newEvent.venueLayout === 'custom' && (
                          <span style={{ fontSize: '10px', fontWeight: 700, padding: '2px 6px', borderRadius: '4px', background: '#10b981', color: 'white' }}>
                            Active
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '13px', fontWeight: 700, color: '#f8fafc', marginTop: '4px' }}>
                        🔍 Custom Seat Map
                      </div>
                      <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                        Upload any seat map to auto-detect zones & allocate seats
                      </div>
                    </div>
                  </div>

                  {/* Custom Seat Map Auto-Scanner & Builder */}
                  {newEvent.venueLayout === 'custom' && (
                    <div style={{ background: 'rgba(16, 185, 129, 0.07)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: '12px', padding: '14px', marginBottom: '16px' }}>
                      <div style={{ fontSize: '13px', fontWeight: 700, color: '#34d399', marginBottom: '4px' }}>
                        🔍 Custom Seat Map Auto-Scanner & Seat Allocator
                      </div>
                      <div style={{ fontSize: '11px', color: '#9ca3af', marginBottom: '10px' }}>
                        Tip: Use <strong>📁 Upload Map</strong> for best OCR accuracy (external URLs may block pixel scanning due to CORS).
                      </div>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                        <input
                          type="text"
                          placeholder="Paste seat map image URL or upload file..."
                          value={newEvent.customLayout?.image || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNewEvent(prev => ({
                              ...prev,
                              customLayout: { ...(prev.customLayout || { categories: [], hotspots: [] }), image: val }
                            }));
                          }}
                          style={{ flex: 2, minWidth: '220px', padding: '10px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(0,0,0,0.4)', color: 'white', fontSize: '12px' }}
                        />
                        <label style={{ padding: '10px 14px', borderRadius: '8px', background: 'rgba(255,255,255,0.1)', color: 'white', fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}>
                          📁 Upload Map
                          <input
                            type="file"
                            accept="image/*"
                            style={{ display: 'none' }}
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              setScanningMap(true);
                              try {
                                const dataUrl = await compressImageToDataUrl(file);
                                const scanned = await scanSeatMapImage(dataUrl);
                                const sectionCount = scanned.categories.reduce(
                                  (sum, c) => sum + (c.sectionCodesText ? c.sectionCodesText.split(',').filter(Boolean).length : 0),
                                  0
                                );
                                setNewEvent(prev => ({
                                  ...prev,
                                  customLayout: {
                                    ...(prev.customLayout || {}),
                                    image: dataUrl,
                                    categories: scanned.categories,
                                    hotspots: scanned.hotspots
                                  }
                                }));
                                toast.success(
                                  sectionCount > 0
                                    ? `Scanned ${scanned.categories.length} zones & ${sectionCount} section numbers!`
                                    : `Scanned ${scanned.categories.length} seating zones & allocated seats!`
                                );
                              } catch (err) {
                                toast.error(err.message);
                              } finally {
                                setScanningMap(false);
                              }
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          disabled={scanningMap || !newEvent.customLayout?.image}
                          onClick={async () => {
                            setScanningMap(true);
                            try {
                              const scanned = await scanSeatMapImage(newEvent.customLayout.image);
                              const sectionCount = scanned.categories.reduce(
                                (sum, c) => sum + (c.sectionCodesText ? c.sectionCodesText.split(',').filter(Boolean).length : 0),
                                0
                              );
                              setNewEvent(prev => ({
                                ...prev,
                                customLayout: {
                                  ...(prev.customLayout || {}),
                                  categories: scanned.categories,
                                  hotspots: scanned.hotspots
                                }
                              }));
                              toast.success(
                                sectionCount > 0
                                  ? `Auto-detected ${scanned.categories.length} zones & ${sectionCount} section numbers!`
                                  : `Auto-detected ${scanned.categories.length} zones and allocated seats!`
                              );
                            } catch (err) {
                              toast.error(err.message);
                            } finally {
                              setScanningMap(false);
                            }
                          }}
                          style={{
                            padding: '10px 16px', borderRadius: '8px', border: 'none',
                            background: '#10b981', color: 'white', fontSize: '12px', fontWeight: 700,
                            cursor: scanningMap || !newEvent.customLayout?.image ? 'not-allowed' : 'pointer',
                            opacity: scanningMap || !newEvent.customLayout?.image ? 0.6 : 1
                          }}
                        >
                          {scanningMap ? 'Scanning...' : '✨ Auto-Scan Seat Map'}
                        </button>
                      </div>

                      {placingHotspotCatId && (
                        <div style={{ marginBottom: '10px', padding: '8px 12px', borderRadius: '8px', background: 'rgba(99,102,241,0.2)', border: '1px solid #6366f1', fontSize: '12px', color: '#c7d2fe', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span>📍 Click anywhere on the seat map preview below to place the hotspot for <strong>{newEvent.customLayout?.categories?.find(c => c.id === placingHotspotCatId)?.name}</strong></span>
                          <button type="button" onClick={() => setPlacingHotspotCatId(null)} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', fontWeight: 700 }}>Cancel</button>
                        </div>
                      )}

                      {/* Detected Categories & Seat Allocation Editor */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {(newEvent.customLayout?.categories || []).map((cat, idx) => (
                          <div key={cat.id} style={{ display: 'grid', gridTemplateColumns: '32px 1.2fr 90px 1.6fr 70px 70px auto auto', gap: '6px', alignItems: 'center', background: 'rgba(0,0,0,0.35)', padding: '8px', borderRadius: '8px' }}>
                            <input
                              type="color"
                              value={cat.color || '#6366f1'}
                              onChange={(e) => {
                                const val = e.target.value;
                                setNewEvent(prev => {
                                  const cats = [...(prev.customLayout?.categories || [])];
                                  cats[idx] = { ...cats[idx], color: val };
                                  return { ...prev, customLayout: { ...prev.customLayout, categories: cats } };
                                });
                              }}
                              style={{ width: '28px', height: '28px', border: 'none', background: 'none', cursor: 'pointer' }}
                            />
                            <input
                              type="text"
                              placeholder="Zone Name"
                              value={cat.name}
                              onChange={(e) => {
                                const val = e.target.value;
                                setNewEvent(prev => {
                                  const cats = [...(prev.customLayout?.categories || [])];
                                  cats[idx] = { ...cats[idx], name: val };
                                  const hs = (prev.customLayout?.hotspots || []).map(h => h.categoryId === cat.id ? { ...h, label: val } : h);
                                  return { ...prev, customLayout: { ...prev.customLayout, categories: cats, hotspots: hs } };
                                });
                              }}
                              style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.06)', color: 'white', fontSize: '12px' }}
                            />
                            <input
                              type="number"
                              placeholder="Price"
                              value={cat.price}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setNewEvent(prev => {
                                  const cats = [...(prev.customLayout?.categories || [])];
                                  cats[idx] = { ...cats[idx], price: val };
                                  return { ...prev, customLayout: { ...prev.customLayout, categories: cats } };
                                });
                              }}
                              style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.06)', color: 'white', fontSize: '12px' }}
                            />
                            <input
                              type="text"
                              placeholder="Sections (e.g. PA1, PA2, PA3)"
                              value={cat.sectionCodesText || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setNewEvent(prev => {
                                  const cats = [...(prev.customLayout?.categories || [])];
                                  cats[idx] = { ...cats[idx], sectionCodesText: val };
                                  return { ...prev, customLayout: { ...prev.customLayout, categories: cats } };
                                });
                              }}
                              style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.06)', color: 'white', fontSize: '12px' }}
                            />
                            <input
                              type="number"
                              title="Rows"
                              placeholder="Rows"
                              value={cat.rows}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setNewEvent(prev => {
                                  const cats = [...(prev.customLayout?.categories || [])];
                                  cats[idx] = { ...cats[idx], rows: val };
                                  return { ...prev, customLayout: { ...prev.customLayout, categories: cats } };
                                });
                              }}
                              style={{ padding: '6px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.06)', color: 'white', fontSize: '12px' }}
                            />
                            <input
                              type="number"
                              title="Seats per row"
                              placeholder="Seats"
                              value={cat.seats}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setNewEvent(prev => {
                                  const cats = [...(prev.customLayout?.categories || [])];
                                  cats[idx] = { ...cats[idx], seats: val };
                                  return { ...prev, customLayout: { ...prev.customLayout, categories: cats } };
                                });
                              }}
                              style={{ padding: '6px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.06)', color: 'white', fontSize: '12px' }}
                            />
                            <button
                              type="button"
                              onClick={() => setPlacingHotspotCatId(cat.id)}
                              style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid rgba(99,102,241,0.5)', background: placingHotspotCatId === cat.id ? '#6366f1' : 'rgba(99,102,241,0.15)', color: 'white', fontSize: '11px', cursor: 'pointer' }}
                            >
                              📍 Pin
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setNewEvent(prev => ({
                                  ...prev,
                                  customLayout: {
                                    ...prev.customLayout,
                                    categories: (prev.customLayout?.categories || []).filter(c => c.id !== cat.id),
                                    hotspots: (prev.customLayout?.hotspots || []).filter(h => h.categoryId !== cat.id)
                                  }
                                }));
                              }}
                              style={{ padding: '6px 8px', borderRadius: '6px', border: 'none', background: 'rgba(239,68,68,0.2)', color: '#fca5a5', fontSize: '11px', cursor: 'pointer' }}
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            const id = `zone_${Date.now()}`;
                            setNewEvent(prev => ({
                              ...prev,
                              customLayout: {
                                ...(prev.customLayout || { image: '', hotspots: [] }),
                                categories: [
                                  ...(prev.customLayout?.categories || []),
                                  { id, name: `CAT ${(prev.customLayout?.categories?.length || 0) + 1}`, color: '#6366f1', price: 188, isGA: false, rows: 10, seats: 24, sectionCodesText: '' }
                                ]
                              }
                            }));
                          }}
                          style={{ alignSelf: 'flex-start', padding: '6px 12px', borderRadius: '6px', border: '1px dashed rgba(255,255,255,0.25)', background: 'transparent', color: '#cbd5e1', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                        >
                          + Add Zone / Category
                        </button>
                      </div>
                    </div>
                  )}

                  {/* 🏟️ LIVE INTERACTIVE STADIUM MAP PREVIEW */}
                  <div style={{ background: '#0b1120', padding: '16px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.1)', marginBottom: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 700, color: '#f8fafc' }}>
                        <Eye size={16} color="#38bdf8" /> Live Stadium Map Preview
                        <span style={{ fontSize: '11px', fontWeight: 500, color: '#94a3b8' }}>
                          (Click any section to preview zone highlighting)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowLayoutConfig(!showLayoutConfig)}
                        style={{
                          fontSize: '11px', fontWeight: 600, padding: '5px 10px', borderRadius: '6px',
                          border: '1px solid rgba(255,255,255,0.15)', background: showLayoutConfig ? '#6366f1' : 'rgba(255,255,255,0.06)',
                          color: 'white', cursor: 'pointer'
                        }}
                      >
                        {showLayoutConfig ? 'Hide Category Config' : 'Customize Category Rows & Seats'}
                      </button>
                    </div>

                    <VenueSeatMap
                      layout={newEvent.venueLayout}
                      basePrice={newEvent.basePrice}
                      currency={newEvent.currency}
                      seatConfig={newEvent.seatConfig}
                      customLayout={newEvent.customLayout}
                      onHotspotRemove={(hsId) => {
                        setNewEvent(prev => ({
                          ...prev,
                          customLayout: {
                            ...prev.customLayout,
                            hotspots: (prev.customLayout?.hotspots || []).filter(h => h.id !== hsId)
                          }
                        }));
                      }}
                      onMapClick={placingHotspotCatId ? ({ x, y }) => {
                        setNewEvent(prev => {
                          const cat = prev.customLayout?.categories?.find(c => c.id === placingHotspotCatId);
                          const existing = prev.customLayout?.hotspots || [];
                          const filtered = existing.filter(h => h.categoryId !== placingHotspotCatId);
                          return {
                            ...prev,
                            customLayout: {
                              ...prev.customLayout,
                              hotspots: [
                                ...filtered,
                                { id: `hs_${placingHotspotCatId}`, categoryId: placingHotspotCatId, label: cat?.name || 'Zone', x, y }
                              ]
                            }
                          };
                        });
                        setPlacingHotspotCatId(null);
                      } : null}
                      activeZone={previewActiveZone}
                      onZoneClick={setPreviewActiveZone}
                      interactive={true}
                      showLegend={true}
                    />
                  </div>
                  
                  {/* Collapsible Category Rows & Seats Configuration */}
                  {showLayoutConfig && newEvent.seatConfig && (
                    <div style={{ background: 'rgba(0,0,0,0.3)', padding: '16px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.08)' }}>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: '#94a3b8', marginBottom: '12px' }}>
                        FINE-TUNE CATEGORY CAPACITY & ROWS FOR CURRENT LAYOUT
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                        {Object.keys(newEvent.seatConfig).map((cat) => (
                          <div key={cat} style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: 'rgba(255,255,255,0.03)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
                            <label style={{ fontSize: '12px', fontWeight: 'bold', textTransform: 'capitalize', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span>{cat.replace(/_/g, ' ')}</span>
                              <input 
                                type="checkbox" 
                                title="Enable Zone"
                                checked={newEvent.seatConfig[cat].enabled}
                                onChange={(e) => setNewEvent(prev => ({
                                  ...prev, 
                                  seatConfig: { 
                                    ...prev.seatConfig, 
                                    [cat]: { ...prev.seatConfig[cat], enabled: e.target.checked }
                                  }
                                }))}
                                style={{ cursor: 'pointer' }}
                              />
                            </label>
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <div style={{ flex: 1 }}>
                                <label style={{ fontSize: '10px', color: '#999' }}>Rows</label>
                                <input 
                                  type="number" 
                                  title="Rows" 
                                  value={newEvent.seatConfig[cat].rows} 
                                  onChange={(e) => setNewEvent(prev => ({
                                    ...prev, 
                                    seatConfig: { ...prev.seatConfig, [cat]: { ...prev.seatConfig[cat], rows: Number(e.target.value) } }
                                  }))} 
                                  style={{ width: '100%', padding: '6px', borderRadius: '4px', border: '1px solid #444', background: '#222', color: 'white', fontSize: '12px' }} 
                                  disabled={!newEvent.seatConfig[cat].enabled} 
                                />
                              </div>
                              <div style={{ flex: 1 }}>
                                <label style={{ fontSize: '10px', color: '#999' }}>Seats/Row</label>
                                <input 
                                  type="number" 
                                  title="Seats per row" 
                                  value={newEvent.seatConfig[cat].seats} 
                                  onChange={(e) => setNewEvent(prev => ({
                                    ...prev, 
                                    seatConfig: { ...prev.seatConfig, [cat]: { ...prev.seatConfig[cat], seats: Number(e.target.value) } }
                                  }))} 
                                  style={{ width: '100%', padding: '6px', borderRadius: '4px', border: '1px solid #444', background: '#222', color: 'white', fontSize: '12px' }} 
                                  disabled={!newEvent.seatConfig[cat].enabled} 
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button type="submit" style={{ flex: 1, padding: '12px', borderRadius: '8px', border: 'none', background: 'var(--primary-color)', color: 'white', fontWeight: 600, cursor: 'pointer' }}>
                    {editingEventId ? 'Update Event' : 'Add Event'}
                  </button>
                  {editingEventId && (
                    <button type="button" onClick={() => {
                      setEditingEventId(null);
                      setNewEvent(DEFAULT_EVENT);
                    }} style={{ flex: 1, padding: '12px', borderRadius: '8px', border: 'none', background: '#555', color: 'white', fontWeight: 600, cursor: 'pointer' }}>
                      Cancel
                    </button>
                  )}
                </div>
              </form>
              
              <div style={{ flex: '1 1 300px', position: 'sticky', top: '20px', background: 'var(--dark-bg, #222)', borderRadius: '16px', overflow: 'hidden', border: '1px solid #444', transition: 'all 0.3s ease' }}>
                <div style={{ height: '180px', background: newEvent.image ? `url(${newEvent.image}) center/cover` : '#333', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {!newEvent.image && <span style={{ color: '#666', fontSize: '14px' }}>Image Preview</span>}
                </div>
                <div style={{ padding: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                    <h4 style={{ color: 'white', margin: 0, fontSize: '18px', lineHeight: 1.2 }}>{newEvent.title || 'Event Title Preview'}</h4>
                    <span style={{ background: '#333', padding: '4px 8px', borderRadius: '4px', fontSize: '10px', color: '#fff', whiteSpace: 'nowrap', marginLeft: '12px' }}>
                      {newEvent.saleType || 'General Public Onsale'}
                    </span>
                  </div>
                  <p style={{ color: '#aaa', fontSize: '12px', margin: '0 0 8px 0', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={12} /> {newEvent.date || 'Event Display Date'}
                  </p>
                  <p style={{ color: '#aaa', fontSize: '12px', margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    📍 {newEvent.location || 'Event Location'}
                  </p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #333', paddingTop: '12px' }}>
                    <div>
                      <span style={{ color: '#888', fontSize: '10px', display: 'block' }}>Starting from</span>
                      <span style={{ color: 'var(--primary-color, #026cdf)', fontWeight: 'bold', fontSize: '18px' }}>
                        {newEvent.currency || '$'}{newEvent.basePrice || '0'}
                      </span>
                    </div>
                    <button type="button" disabled style={{ background: 'var(--primary-color, #026cdf)', color: 'white', border: 'none', padding: '8px 16px', borderRadius: '8px', opacity: 0.5 }}>
                      Get Tickets
                    </button>
                  </div>
                </div>
              </div>
            </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '12px', flexWrap: 'wrap' }}>
              <h3 style={{ color: 'white', margin: 0 }}>Live Events</h3>
              {events.some(ev => ev.customLayout?.image) && (
                <button
                  type="button"
                  disabled={scanningMap}
                  onClick={async () => {
                    const customEvents = events.filter(ev => ev.customLayout?.image);
                    if (customEvents.length === 0) return;
                    setScanningMap(true);
                    const token = localStorage.getItem('token');
                    let updatedCount = 0;
                    try {
                      for (const ev of customEvents) {
                        try {
                          const scanned = await scanSeatMapImage(ev.customLayout.image);
                          const merged = mergeScannedWithExisting(scanned, ev.customLayout);
                          const nextCustomLayout = {
                            ...ev.customLayout,
                            categories: merged.categories,
                            hotspots: merged.hotspots
                          };
                          const res = await fetch(`${API}/api/events/${ev._id}`, {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                            body: JSON.stringify({ ...ev, customLayout: nextCustomLayout })
                          });
                          if (res.ok) {
                            const updatedEv = await res.json();
                            setEvents(prev => prev.map(item => item._id === ev._id ? updatedEv : item));
                            updatedCount++;
                          }
                        } catch {}
                      }
                      toast.success(`Re-scanned & saved ${updatedCount} custom stadium map(s)!`);
                    } finally {
                      setScanningMap(false);
                    }
                  }}
                  style={{
                    padding: '8px 14px', borderRadius: '8px', border: '1px solid rgba(16,185,129,0.5)',
                    background: 'rgba(16,185,129,0.15)', color: '#34d399', fontSize: '12px', fontWeight: 700,
                    cursor: scanningMap ? 'not-allowed' : 'pointer', opacity: scanningMap ? 0.6 : 1
                  }}
                >
                  {scanningMap ? 'Scanning Maps...' : '🔄 Re-Scan & Save Custom Maps'}
                </button>
              )}
            </div>
            {events.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 20px', background: '#323232', borderRadius: '16px', border: '1px dashed #555' }}>
                <span style={{ fontSize: '48px', display: 'block', marginBottom: '16px' }}>🎟️</span>
                <h4 style={{ color: 'white', margin: '0 0 8px 0', fontSize: '18px' }}>No Events Yet</h4>
                <p style={{ color: '#aaa', margin: 0, fontSize: '14px' }}>Get started by creating your first event above.</p>
              </div>
            ) : (
              events.map(event => (
                <div key={event._id} style={{ display: 'flex', alignItems: 'center', gap: '16px', backgroundColor: '#323232', padding: '12px', borderRadius: '12px', marginBottom: '12px' }}>
                  <img src={event.image} alt="" style={{ width: '60px', height: '60px', borderRadius: '8px', objectFit: 'cover' }} />
                  <div style={{ flex: 1 }}>
                    <h4 style={{ margin: '0 0 4px', color: 'white', fontSize: '16px' }}>{event.title}</h4>
                    <p style={{ margin: 0, fontSize: '12px', color: '#aaa' }}>{event.date}</p>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button onClick={() => handleEditClick(event)} style={{ background: '#026cdf22', border: 'none', padding: '8px', borderRadius: '8px', cursor: 'pointer' }}>
                      <span style={{ fontSize: '16px' }}>✏️</span>
                    </button>
                    <button onClick={() => handleDeleteEvent(event._id)} style={{ background: '#ff3b3022', border: 'none', padding: '8px', borderRadius: '8px', cursor: 'pointer' }}>
                      <Trash2 color="#ff3b30" size={20} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'users' && (
          <div key="users" style={tabFadeStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
              <h3 style={{ color: 'white', margin: 0 }}>Registered Users</h3>
              <input 
                type="text" 
                placeholder="Search email..." 
                value={userSearchTerm}
                onChange={e => setUserSearchTerm(e.target.value)}
                style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #444', backgroundColor: '#222', color: 'white', width: '250px' }}
              />
            </div>
            {filteredUsers.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 20px', background: '#323232', borderRadius: '16px', border: '1px dashed #555' }}>
                <span style={{ fontSize: '48px', display: 'block', marginBottom: '16px' }}>👥</span>
                <h4 style={{ color: 'white', margin: '0 0 8px 0', fontSize: '18px' }}>No Users Found</h4>
                <p style={{ color: '#aaa', margin: 0, fontSize: '14px' }}>It looks like there are no users matching your search.</p>
              </div>
            ) : (
              filteredUsers.map(user => {
                const deviceCount = user.devices?.length || 0;
                const isExpanded = expandedDeviceUserId === user._id;
                return (
                <div key={user._id} style={{ backgroundColor: user.banned ? '#3a1a1a' : '#323232', padding: '16px', borderRadius: '12px', marginBottom: '12px', border: user.banned ? '1px solid #ff3b3044' : 'none' }}>
                  {/* Top row */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <p style={{ margin: 0, color: user.banned ? '#ff6b6b' : 'white', fontWeight: 600 }}>{user.email}</p>
                        {user.banned && <span style={{ background: '#ff3b30', color: 'white', fontSize: '10px', fontWeight: 700, padding: '2px 8px', borderRadius: '20px' }}>BANNED</span>}
                        {/* Device badge */}
                        <button
                          onClick={() => setExpandedDeviceUserId(isExpanded ? null : user._id)}
                          title={deviceCount === 0 ? 'No devices recorded yet' : `${deviceCount} device(s) — click to ${isExpanded ? 'hide' : 'view'}`}
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: '4px',
                            padding: '2px 9px', borderRadius: '20px', border: 'none', cursor: deviceCount > 0 ? 'pointer' : 'default',
                            fontSize: '11px', fontWeight: 700,
                            backgroundColor: deviceCount === 0 ? 'rgba(255,255,255,0.06)' : isExpanded ? 'rgba(2,108,223,0.35)' : 'rgba(2,108,223,0.18)',
                            color: deviceCount === 0 ? '#666' : '#60aaff',
                            transition: 'all 0.2s'
                          }}
                        >
                          📱 {deviceCount} {deviceCount === 1 ? 'device' : 'devices'}
                          {deviceCount > 0 && <span style={{ fontSize: '9px', opacity: 0.7 }}>{isExpanded ? '▲' : '▼'}</span>}
                        </button>
                      </div>
                      <p style={{ margin: '4px 0 0', color: '#aaa', fontSize: '12px' }}>Role: {user.role} • Joined: {new Date(user.createdAt).toLocaleDateString()}</p>
                      {user.banned && user.bannedReason && (
                        <p style={{ margin: '4px 0 0', color: '#ff6b6b', fontSize: '11px' }}>Reason: {user.bannedReason}</p>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginRight: '8px' }}>
                        <span style={{ color: '#aaa', fontSize: '13px' }}>Role:</span>
                        <select
                          value={user.role || 'user'}
                          onChange={(e) => handleUpdateRole(user._id, e.target.value)}
                          style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid #444', backgroundColor: '#222', color: 'white', outline: 'none' }}
                          disabled={currentUser?.role !== 'superadmin' || user._id === (currentUser?._id || currentUser?.id)}
                        >
                          <option value="user">User</option>
                          <option value="event_manager">Event Manager</option>
                          <option value="admin">Admin</option>
                          <option value="superadmin">Super Admin</option>
                        </select>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ color: '#aaa', fontSize: '13px' }}>Package:</span>
                        <select
                          value={user.subscription || 'Free'}
                          onChange={(e) => handleUpdateSubscription(user._id, e.target.value)}
                          style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid #444', backgroundColor: '#222', color: 'white', outline: 'none' }}
                        >
                          <option value="Free">Free (2 tickets)</option>
                          <option value="VIP">VIP (Unlimited)</option>
                        </select>
                      </div>
                      {user._id !== (currentUser?._id || currentUser?.id) && (
                        <button
                          onClick={() => handleBanUser(user._id, user.banned)}
                          style={{
                            padding: '6px 14px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: '13px',
                            backgroundColor: user.banned ? '#34c75922' : '#ff3b3022',
                            color: user.banned ? '#34c759' : '#ff3b30'
                          }}
                        >
                          {user.banned ? '✅ Unban' : '🚫 Ban'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expanded device list */}
                  {isExpanded && deviceCount > 0 && (
                    <div style={{
                      marginTop: '12px', borderTop: '1px solid rgba(255,255,255,0.08)',
                      paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px',
                      animation: 'adminTabFadeIn 0.2s ease forwards'
                    }}>
                      <p style={{ margin: '0 0 6px', fontSize: '12px', color: '#aaa', fontWeight: 600, letterSpacing: '0.5px', textTransform: 'uppercase' }}>Connected Devices</p>
                      {user.devices.map((device) => (
                        <div key={device.deviceId} style={{
                          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                          background: 'rgba(255,255,255,0.04)', borderRadius: '8px', padding: '8px 12px',
                          gap: '8px', flexWrap: 'wrap'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                            <span style={{ fontSize: '20px', flexShrink: 0 }}>
                              {/Android|iPhone|iPad/i.test(device.label) ? '📱' : /Mac|iOS/i.test(device.label) ? '🍎' : '💻'}
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <p style={{ margin: 0, color: 'white', fontWeight: 600, fontSize: '13px' }}>{device.label || 'Unknown Device'}</p>
                              <p style={{ margin: '2px 0 0', color: '#888', fontSize: '11px' }}>
                                IP: {device.ip || 'N/A'} &nbsp;•&nbsp; Last seen: {device.lastSeen ? new Date(device.lastSeen).toLocaleString() : 'N/A'}
                              </p>
                            </div>
                          </div>
                          <button
                            onClick={() => handleRemoveDevice(user._id, device.deviceId)}
                            title="Remove this device"
                            style={{
                              padding: '4px 10px', borderRadius: '6px', border: 'none', cursor: 'pointer',
                              backgroundColor: 'rgba(255,59,48,0.15)', color: '#ff3b30',
                              fontSize: '11px', fontWeight: 700, flexShrink: 0
                            }}
                          >
                            ✕ Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {isExpanded && deviceCount === 0 && (
                    <p style={{ margin: '10px 0 0', color: '#555', fontSize: '12px', textAlign: 'center' }}>No devices recorded for this account yet.</p>
                  )}
                </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'tickets' && (
          <div key="tickets" style={tabFadeStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
              <h3 style={{ color: 'white', margin: 0 }}>All Tickets Sold</h3>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <input 
                  type="text" 
                  placeholder="Event, Email, Order ID..." 
                  value={ticketSearchTerm}
                  onChange={e => setTicketSearchTerm(e.target.value)}
                  style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #444', backgroundColor: '#222', color: 'white', minWidth: '220px' }}
                />
                <select 
                  value={ticketFilter}
                  onChange={e => setTicketFilter(e.target.value)}
                  style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #444', backgroundColor: '#222', color: 'white' }}
                >
                  <option value="All">All Statuses</option>
                  <option value="Pending">Pending</option>
                  <option value="Approved">Approved</option>
                  <option value="Rejected">Rejected</option>
                  <option value="Active">Active</option>
                  <option value="For Sale">For Sale</option>
                  <option value="Transferred">Transferred</option>
                </select>
              </div>
            </div>
            {filteredTickets.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 20px', background: '#323232', borderRadius: '16px', border: '1px dashed #555' }}>
                <span style={{ fontSize: '48px', display: 'block', marginBottom: '16px' }}>🎫</span>
                <h4 style={{ color: 'white', margin: '0 0 8px 0', fontSize: '18px' }}>No Tickets Found</h4>
                <p style={{ color: '#aaa', margin: 0, fontSize: '14px' }}>Try adjusting your search or filters to find what you're looking for.</p>
              </div>
            ) : (
              filteredTickets.map(ticket => {
                const meta = getEventMeta(ticket.eventTitle);
                return (
                <div key={ticket._id} style={{ backgroundColor: '#323232', borderRadius: '12px', marginBottom: '12px', overflow: 'hidden' }}>
                  {/* Event Banner */}
                  {meta?.image
                    ? <img src={meta.image} alt={ticket.eventTitle} style={{ width: '100%', height: '120px', objectFit: 'cover', display: 'block' }} />
                    : <div style={{ width: '100%', height: '80px', background: 'linear-gradient(135deg, #026cdf, #004aad)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span style={{ color: 'rgba(255,255,255,0.6)', fontSize: '13px', fontWeight: 600 }}>{ticket.eventTitle}</span>
                      </div>
                  }
                  <div style={{ padding: '14px 16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ margin: 0, color: 'white', fontWeight: 600, fontSize: '15px' }}>{ticket.eventTitle}</p>
                      <p style={{ margin: '4px 0', color: 'var(--primary-color)', fontSize: '13px' }}>👤 {ticket.user?.email || ticket.guestEmail || 'Unknown'}</p>
                      <p style={{ margin: '2px 0', color: '#aaa', fontSize: '12px' }}>🎟️ {ticket.seats?.length} seat(s) • {ticket.currency || '$'}{ticket.totalPrice}</p>
                      <p style={{ margin: '2px 0 0', color: '#aaa', fontSize: '11px', wordBreak: 'break-all' }}>{ticket.seats?.join(' | ')}</p>
                      {/* Status badge */}
                      <span style={{
                        display: 'inline-block', marginTop: '8px', padding: '3px 10px', borderRadius: '20px', fontSize: '11px', fontWeight: 700,
                        backgroundColor:
                          ticket.status === 'Approved' ? 'rgba(52,199,89,0.15)' :
                          ticket.status === 'Rejected' ? 'rgba(255,59,48,0.15)' :
                          'rgba(255,149,0,0.15)',
                        color:
                          ticket.status === 'Approved' ? '#34c759' :
                          ticket.status === 'Rejected' ? '#ff3b30' :
                          '#ff9500'
                      }}>
                        {ticket.status === 'Approved' ? '✅ Approved' : ticket.status === 'Rejected' ? '❌ Rejected' : '⏳ Pending'}
                      </span>
                      {ticket.surchargeFee > 0 && (
                        <span style={{
                          display: 'inline-block', marginTop: '8px', marginLeft: '6px', padding: '3px 10px', borderRadius: '20px', fontSize: '11px', fontWeight: 700,
                          backgroundColor: ticket.paymentStatus === 'Paid' ? 'rgba(52,199,89,0.2)' : 'rgba(245,158,11,0.2)',
                          color: ticket.paymentStatus === 'Paid' ? '#34c759' : '#f59e0b',
                          border: ticket.paymentStatus === 'Paid' ? '1px solid rgba(52,199,89,0.4)' : '1px solid rgba(245,158,11,0.4)'
                        }}>
                          {ticket.paymentStatus === 'Paid' ? `KES ${ticket.surchargeFee} Surcharge Paid` : `KES ${ticket.surchargeFee} Surcharge Pending`}
                        </span>
                      )}
                    </div>

                    {/* Action buttons */}
                    {(!ticket.status || ['Pending', 'Active', 'Transferred'].includes(ticket.status)) && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flexShrink: 0 }}>
                        <button
                          onClick={() => handleApproveTicket(ticket._id)}
                          style={{ padding: '8px 16px', backgroundColor: '#34c759', color: 'white', border: 'none', borderRadius: '8px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
                        >
                          ✅ Approve
                        </button>
                        <button
                          onClick={() => handleRejectTicket(ticket._id)}
                          style={{ padding: '8px 16px', backgroundColor: '#ff3b30', color: 'white', border: 'none', borderRadius: '8px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
                        >
                          ❌ Reject
                        </button>
                      </div>
                    )}

                    {/* Transfer button always visible */}
                    {ticket.status === 'Approved' && (
                      <button
                        onClick={() => handleTransferTicket(ticket._id)}
                        style={{ padding: '8px 16px', backgroundColor: '#026cdf', color: 'white', border: 'none', borderRadius: '8px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}
                      >
                        🔄 Transfer
                      </button>
                    )}
                  </div>
                </div>
                </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'crypto' && currentUser?.role === 'superadmin' && (
          <div>

            {/* Payment Method Toggles */}
            <div style={{ backgroundColor: '#323232', padding: '16px', borderRadius: '16px', marginBottom: '24px' }}>
              <h2 style={{ fontSize: '18px', fontWeight: 800, color: 'white', margin: '0 0 4px' }}>Payment Method Availability</h2>
              <p style={{ fontSize: '13px', color: '#aaa', margin: '0 0 20px' }}>Toggle a payment method off when it is unavailable or under maintenance. Users will see a maintenance notice instead.</p>
              
              {/* M-Pesa Toggle */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#222', padding: '14px 16px', borderRadius: '12px', marginBottom: '12px' }}>
                <div>
                  <div style={{ color: 'white', fontWeight: 700, fontSize: '15px' }}>📱 M-Pesa</div>
                  <div style={{ color: '#aaa', fontSize: '12px', marginTop: '2px' }}>{cryptoSettings.mpesaEnabled ? '✅ Active — users can pay via M-Pesa' : '🔧 Under Maintenance — hidden from users'}</div>
                </div>
                <div
                  onClick={() => setCryptoSettings({ ...cryptoSettings, mpesaEnabled: !cryptoSettings.mpesaEnabled })}
                  style={{
                    width: '52px', height: '28px', borderRadius: '14px', cursor: 'pointer', transition: 'background 0.3s',
                    backgroundColor: cryptoSettings.mpesaEnabled ? '#34c759' : '#555', position: 'relative', flexShrink: 0
                  }}
                >
                  <div style={{
                    position: 'absolute', top: '4px', transition: 'left 0.3s',
                    left: cryptoSettings.mpesaEnabled ? '28px' : '4px',
                    width: '20px', height: '20px', borderRadius: '50%', backgroundColor: 'white'
                  }} />
                </div>
              </div>

              {/* Crypto Toggle */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#222', padding: '14px 16px', borderRadius: '12px', marginBottom: '20px' }}>
                <div>
                  <div style={{ color: 'white', fontWeight: 700, fontSize: '15px' }}>₿ Crypto / USDT</div>
                  <div style={{ color: '#aaa', fontSize: '12px', marginTop: '2px' }}>{cryptoSettings.cryptoEnabled ? '✅ Active — users can pay via Crypto' : '🔧 Under Maintenance — hidden from users'}</div>
                </div>
                <div
                  onClick={() => setCryptoSettings({ ...cryptoSettings, cryptoEnabled: !cryptoSettings.cryptoEnabled })}
                  style={{
                    width: '52px', height: '28px', borderRadius: '14px', cursor: 'pointer', transition: 'background 0.3s',
                    backgroundColor: cryptoSettings.cryptoEnabled ? '#34c759' : '#555', position: 'relative', flexShrink: 0
                  }}
                >
                  <div style={{
                    position: 'absolute', top: '4px', transition: 'left 0.3s',
                    left: cryptoSettings.cryptoEnabled ? '28px' : '4px',
                    width: '20px', height: '20px', borderRadius: '50%', backgroundColor: 'white'
                  }} />
                </div>
              </div>

              <button
                onClick={handleSaveCryptoSettings}
                style={{ alignSelf: 'flex-start', padding: '10px 24px', backgroundColor: '#026cdf', color: 'white', border: 'none', borderRadius: '8px', fontWeight: 700, cursor: 'pointer' }}
              >
                Save Availability Settings
              </button>
            </div>

            {/* Crypto Addresses Card */}
            <div style={{ backgroundColor: '#323232', padding: '16px', borderRadius: '16px', marginBottom: '24px' }}>
              <h2 style={{ fontSize: '18px', fontWeight: 800, color: 'white', margin: '0 0 16px' }}>Crypto Addresses</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#aaa', marginBottom: '8px' }}>USDT Address — TRC20 (Tron)</label>
                  <input
                    type="text"
                    placeholder="USDT TRC20 wallet address"
                    value={cryptoSettings.usdtTrc20Address}
                    onChange={e => setCryptoSettings({ ...cryptoSettings, usdtTrc20Address: e.target.value })}
                    style={{ width: '100%', padding: '12px', borderRadius: '8px', border: 'none', backgroundColor: '#222', color: 'white', outline: 'none', boxSizing: 'border-box' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#aaa', marginBottom: '8px' }}>USDT Address — ERC20 (Ethereum)</label>
                  <input
                    type="text"
                    placeholder="USDT ERC20 wallet address"
                    value={cryptoSettings.usdtErc20Address}
                    onChange={e => setCryptoSettings({ ...cryptoSettings, usdtErc20Address: e.target.value })}
                    style={{ width: '100%', padding: '12px', borderRadius: '8px', border: 'none', backgroundColor: '#222', color: 'white', outline: 'none', boxSizing: 'border-box' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#aaa', marginBottom: '8px' }}>Bitcoin (BTC) Address</label>
                  <input
                    type="text"
                    placeholder="BTC wallet address"
                    value={cryptoSettings.btcAddress}
                    onChange={e => setCryptoSettings({ ...cryptoSettings, btcAddress: e.target.value })}
                    style={{ width: '100%', padding: '12px', borderRadius: '8px', border: 'none', backgroundColor: '#222', color: 'white', outline: 'none', boxSizing: 'border-box' }}
                  />
                </div>
                <button
                  onClick={handleSaveCryptoSettings}
                  style={{ alignSelf: 'flex-start', padding: '10px 24px', backgroundColor: '#34c759', color: 'white', border: 'none', borderRadius: '8px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Save Addresses
                </button>
              </div>
            </div>

            <h2 style={{ fontSize: '18px', fontWeight: 800, color: 'white', margin: '0 0 16px' }}>Pending Crypto Payments</h2>
            {cryptoPayments.filter(p => p.status === 'pending').length === 0 ? (
              <p style={{ color: '#aaa' }}>No pending crypto payments.</p>
            ) : (
              cryptoPayments.filter(p => p.status === 'pending').map(payment => (
                <div key={payment._id} style={{ backgroundColor: '#323232', padding: '16px', borderRadius: '16px', marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ flex: 1 }}>
                    <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'white', margin: '0 0 4px' }}>{payment.user?.email || 'Unknown User'}</h3>
                    <p style={{ margin: 0, fontSize: '13px', color: '#ccc', lineHeight: 1.7 }}>
                      Plan: <span style={{ color: '#026cdf', fontWeight: 'bold' }}>{payment.plan}</span>
                      <br />
                      Amount: <strong style={{ color: '#34c759' }}>{payment.amount} {payment.currency || 'USDT'}</strong>
                      <br />
                      TX Hash:{' '}
                      {payment.txHash && payment.txHash !== 'N/A' ? (
                        <a
                          href={
                            payment.currency === 'BTC'
                              ? `https://www.blockchain.com/explorer/transactions/btc/${payment.txHash}`
                              : `https://tronscan.org/#/transaction/${payment.txHash}`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: '#f0b429', fontSize: '11px', wordBreak: 'break-all', fontFamily: 'monospace' }}
                        >
                          {payment.txHash} 🔍
                        </a>
                      ) : (
                        <span style={{ color: '#aaa', fontSize: '11px' }}>{payment.txHash || 'N/A'}</span>
                      )}
                      <br />
                      <span style={{ color: '#888', fontSize: '11px' }}>{new Date(payment.createdAt).toLocaleString()}</span>
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      onClick={() => handleApproveCrypto(payment._id)}
                      style={{ padding: '8px 16px', backgroundColor: '#34c759', color: 'white', border: 'none', borderRadius: '8px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => handleRejectCrypto(payment._id)}
                      style={{ padding: '8px 16px', backgroundColor: '#ff3b30', color: 'white', border: 'none', borderRadius: '8px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))
            )}

            <h2 style={{ fontSize: '18px', fontWeight: 800, color: 'white', margin: '32px 0 16px' }}>Payment History</h2>
            {cryptoPayments.filter(p => p.status !== 'pending').length === 0 ? (
              <p style={{ color: '#aaa' }}>No history found.</p>
            ) : (
              cryptoPayments.filter(p => p.status !== 'pending').map(payment => (
                <div key={payment._id} style={{ backgroundColor: '#323232', padding: '16px', borderRadius: '16px', marginBottom: '16px' }}>
                  <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'white', margin: '0 0 4px' }}>{payment.user?.email || 'Unknown User'}</h3>
                  <p style={{ margin: 0, fontSize: '13px', color: '#ccc', lineHeight: 1.7 }}>
                    Plan: <strong>{payment.plan}</strong> | Amount: <strong style={{ color: '#34c759' }}>{payment.amount} {payment.currency || 'USDT'}</strong>
                    <br />
                    TX Hash:{' '}
                    {payment.txHash ? (
                      <a
                        href={
                          payment.currency === 'BTC'
                            ? `https://www.blockchain.com/explorer/transactions/btc/${payment.txHash}`
                            : `https://tronscan.org/#/transaction/${payment.txHash}`
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: '#f0b429', fontSize: '11px', fontFamily: 'monospace', wordBreak: 'break-all' }}
                      >
                        {payment.txHash} 🔍
                      </a>
                    ) : <span style={{ color: '#888' }}>N/A</span>}
                  </p>
                  <p style={{ margin: '6px 0 0', fontSize: '13px', fontWeight: 700, color: payment.status === 'approved' ? '#34c759' : '#ff3b30' }}>
                    Status: {payment.status.toUpperCase()}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
