import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Ticket as TicketIcon, ArrowUpRight, RefreshCw, MapPin, X, Download, Smartphone, MoreVertical, ScanBarcode, Navigation, Clock, CheckCircle, XCircle, Calendar, ChevronUp, ChevronDown, CreditCard, Truck } from 'lucide-react';
import { getMapIframeSrc, getDirectionsUrl } from '../utils/mapUtils';
import { toast } from 'react-toastify';
import { QRCodeSVG } from 'qrcode.react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { socket } from '../App';

const CustomBarcodeIcon = ({ size = 24, color = "white" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 7V5a2 2 0 0 1 2-2h2" />
    <path d="M17 3h2a2 2 0 0 1 2 2v2" />
    <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
    <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
    <line x1="7" y1="8" x2="7" y2="16" />
    <line x1="9" y1="8" x2="9" y2="16" />
    <line x1="11" y1="8" x2="11" y2="16" />
    <line x1="13" y1="8" x2="13" y2="16" />
    <line x1="15" y1="8" x2="15" y2="16" />
    <line x1="17" y1="8" x2="17" y2="16" />
  </svg>
);

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000';

// Cutoff timestamp: All existing free-tier tickets up to this point are immediately blurred.
// Newly booked Free-tier tickets will blur after 24 hours.
const EXISTING_FREE_CUTOFF = new Date('2026-10-27T13:30:00+03:00').getTime();

// Returns true if a Free-tier ticket is an existing ticket or older than 24 hours
function isTicketBlurred(ticket, userSubscription, userRole) {
  if (userRole === 'superadmin' || userSubscription !== 'Free') return false;
  const rawDate = ticket?.purchaseDate || ticket?.createdAt;
  if (!rawDate) return true;
  const purchaseTime = new Date(rawDate).getTime();
  if (isNaN(purchaseTime)) return true;
  if (purchaseTime <= EXISTING_FREE_CUTOFF) return true;
  const ageMs = Date.now() - purchaseTime;
  return ageMs > 24 * 60 * 60 * 1000;
}

// Returns ms remaining before Free ticket blurs, or 0 if already blurred/not free
function getFreeCountdownMs(ticket, userSubscription, userRole) {
  if (userRole === 'superadmin' || userSubscription !== 'Free') return 0;
  const rawDate = ticket?.purchaseDate || ticket?.createdAt;
  if (!rawDate) return 0;
  const purchaseTime = new Date(rawDate).getTime();
  if (isNaN(purchaseTime) || purchaseTime <= EXISTING_FREE_CUTOFF) return 0;
  const expiresAt = purchaseTime + 24 * 60 * 60 * 1000;
  return Math.max(0, expiresAt - Date.now());
}

// Format ms into h:mm:ss
function formatCountdown(ms) {
  if (ms <= 0) return null;
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

// Clean Pen A / Pen B / Standing labels from VIP section names
function cleanVipSectionLabel(label) {
  if (!label) return label;
  let cleaned = label
    .replace(/\s*\(Pens?\s*[^)]*\)/gi, '')
    .replace(/\s*\bPen\s*[A-D](\s*&\s*[A-D])?\b/gi, '')
    .replace(/\bVIP\s+STANDING\s+PEN\b/gi, 'VIP')
    .replace(/\bVIP\s+STANDING\b/gi, 'VIP')
    .trim();
  return cleaned || label;
}

// Parse seat string into section/row/seat
function parseSeat(seatString) {
  if (!seatString) return { section: '-', row: '-', seat: '-', type: 'Standard Ticket' };

  if (seatString.includes('General Admission')) {
    const secMatch = seatString.match(/Section:\s*([^,]+)/);
    const tktMatch = seatString.match(/Ticket Number:\s*([^,()]+)/);
    return {
      section: cleanVipSectionLabel(secMatch ? secMatch[1].trim() : 'GA'),
      row: 'GA',
      seat: tktMatch ? tktMatch[1].trim() : '-',
      type: 'General Admission'
    };
  }

  const secMatch = seatString.match(/Section:\s*([^,]+)/);
  const rowMatch = seatString.match(/Row:\s*([^,]+)/);
  const seatMatch = seatString.match(/Seat Number:\s*(\d+)/);

  let sectionName = secMatch ? secMatch[1].trim() : '-';
  if (sectionName.includes('-') && !sectionName.toLowerCase().includes('vip')) {
    sectionName = sectionName.split('-').pop().trim();
  }
  
  if (sectionName.toLowerCase().startsWith('section ')) {
    sectionName = sectionName.replace(/section\s+/i, '').trim();
  }

  if (/\s+\([^)]+\)$/.test(sectionName)) {
    sectionName = sectionName.replace(/\s+\([^)]+\)$/, '').trim();
  }

  sectionName = cleanVipSectionLabel(sectionName);

  return {
    section: sectionName,
    row: rowMatch ? rowMatch[1].trim() : '-',
    seat: seatMatch ? seatMatch[1] : '-',
    type: 'Full Price Ticket'
  };
}

export function generateOrderStr(ticketId, location, orderNumber) {
  if (!ticketId) return '#00-000000VEN';
  let idStr = String(ticketId);
  const orderNum = orderNumber ? orderNumber : (parseInt(idStr.slice(-4), 16) || Math.floor(Math.random() * 9999));
  
  let dateObj = new Date();
  if (idStr.length === 24) {
    const timestamp = parseInt(idStr.slice(0, 8), 16);
    if (!isNaN(timestamp)) {
      dateObj = new Date(timestamp * 1000);
    }
  }
  
  const yy = String(dateObj.getFullYear()).slice(-2);
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getDate()).padStart(2, '0');
  const dateStr = `${yy}${mm}${dd}`;

  let venueStr = "XXX";
  if (location) {
    const letters = location.replace(/[^A-Za-z]/g, '');
    if (letters.length >= 3) venueStr = letters.substring(0, 3).toUpperCase();
  }
  
  return `#${orderNum}-${dateStr}${venueStr}`;
}

// Custom Transfer Modal — no browser prompt
function TransferModal({ ticketId, seatString, eventTitle, allSeats, onConfirm, onCancel }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [transferComplete, setTransferComplete] = useState(false);

  const maxQuantity = allSeats ? allSeats.length : 1;

  const handleSubmit = async () => {
    if (!name || !email || !phone) return;
    setSending(true);
    const success = await onConfirm(name, email, phone, quantity, note);
    setSending(false);
    if (success) {
      setTransferComplete(true);
    }
  };

  if (transferComplete) {
    return (
      <div style={{
        position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '24px'
      }}>
        <div style={{
          backgroundColor: 'white', borderRadius: '24px', padding: '32px 24px', textAlign: 'center',
          width: '100%', maxWidth: '380px', boxShadow: '0 20px 60px rgba(0,0,0,0.2)'
        }}>
          <div style={{ width: '60px', height: '60px', borderRadius: '50%', backgroundColor: '#34c759', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <span style={{ color: 'white', fontSize: '28px' }}>{"\u2714"}</span>
          </div>
          <h3 style={{ margin: '0 0 8px', fontSize: '22px', fontWeight: 800 }}>Transfer Complete</h3>
          <p style={{ color: '#666', fontSize: '14px', marginBottom: '24px', lineHeight: 1.5 }}>
            {quantity} ticket(s) securely transferred to <strong>{name}</strong>.
          </p>
          
          <div style={{ padding: '16px', backgroundColor: '#f8f8f8', borderRadius: '16px', marginBottom: '24px', border: '1px solid #eee' }}>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <QRCodeSVG value={`TICKET:${ticketId}`} size={180} />
            </div>
            <p style={{ fontSize: '11px', color: '#888', marginTop: '12px', fontWeight: 600 }}>SCAN TO VERIFY TRANSFER</p>
          </div>

          <button
            onClick={onCancel}
            style={{
              width: '100%', padding: '16px', border: 'none', borderRadius: '12px',
              backgroundColor: '#026cdf', color: 'white', fontSize: '16px', fontWeight: 700, cursor: 'pointer'
            }}
          >
            Done
          </button>
        </div>
      </div>
    );
  }

  const isFormValid = name.trim() && email.trim() && phone.trim();

  return (
    <div style={{
      position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 9999, padding: '24px'
    }}>
      <div style={{
        backgroundColor: 'white', borderRadius: '24px', padding: '32px 24px',
        width: '100%', maxWidth: '380px', boxShadow: '0 20px 60px rgba(0,0,0,0.2)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
          <h3 style={{ margin: 0, fontSize: '20px', fontWeight: 800 }}>Transfer Ticket</h3>
          <button onClick={onCancel} style={{ background: '#f0f0f0', borderRadius: '50%', border: 'none', cursor: 'pointer', padding: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <X size={18} color="#333" />
          </button>
        </div>
        <p style={{ color: '#666', fontSize: '14px', marginBottom: '20px', lineHeight: 1.5 }}>
          Please enter the details of the person receiving this ticket.
        </p>

        {/* Ticket summary */}
        {(() => {
          const p = parseSeat(seatString);
          return (
            <div style={{
              backgroundColor: '#f0f6ff', border: '1px solid #c8def5', borderRadius: '12px',
              padding: '12px 16px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '12px'
            }}>
              <div style={{ fontSize: '28px' }}>🎫</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#111', marginBottom: '2px' }}>
                  {eventTitle || 'Event Ticket'}
                </div>
                <div style={{ fontSize: '12px', color: '#555' }}>
                  Section <strong>{p.section}</strong> &nbsp;Â·&nbsp; Row <strong>{p.row}</strong> &nbsp;Â·&nbsp; Seat <strong>{p.seat}</strong>
                </div>
                <div style={{ fontSize: '11px', color: '#026cdf', fontWeight: 600, marginTop: '4px' }}>{quantity} ticket(s) selected</div>
              </div>
            </div>
          );
        })()}
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '24px' }}>
          {maxQuantity > 1 && (
            <div style={{ display: 'flex', gap: '16px' }}>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#333', marginBottom: '6px', textTransform: 'uppercase' }}>Number of Tickets</label>
                <select
                  value={quantity}
                  onChange={e => setQuantity(Number(e.target.value))}
                  style={{ width: '100%', padding: '14px', borderRadius: '10px', border: '1.5px solid #ddd', fontSize: '15px', outline: 'none', boxSizing: 'border-box', backgroundColor: 'white' }}
                >
                  {Array.from({ length: maxQuantity }).map((_, i) => (
                    <option key={i + 1} value={i + 1}>{i + 1}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#333', marginBottom: '6px', textTransform: 'uppercase' }}>Full Name</label>
            <input
              type="text"
              autoFocus
              placeholder="John Doe"
              value={name}
              onChange={e => setName(e.target.value)}
              style={{ width: '100%', padding: '14px', borderRadius: '10px', border: '1.5px solid #ddd', fontSize: '15px', outline: 'none', boxSizing: 'border-box' }}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#333', marginBottom: '6px', textTransform: 'uppercase' }}>Email Address</label>
            <input
              type="email"
              placeholder="john@example.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              style={{ width: '100%', padding: '14px', borderRadius: '10px', border: '1.5px solid #ddd', fontSize: '15px', outline: 'none', boxSizing: 'border-box' }}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#333', marginBottom: '6px', textTransform: 'uppercase' }}>Phone Number</label>
            <input
              type="tel"
              placeholder="+1 (555) 000-0000"
              value={phone}
              onChange={e => setPhone(e.target.value)}
              style={{ width: '100%', padding: '14px', borderRadius: '10px', border: '1.5px solid #ddd', fontSize: '15px', outline: 'none', boxSizing: 'border-box' }}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#333', marginBottom: '6px', textTransform: 'uppercase' }}>Optional Note</label>
            <textarea
              placeholder="Enjoy the show!"
              value={note}
              onChange={e => setNote(e.target.value)}
              rows="2"
              style={{ width: '100%', padding: '14px', borderRadius: '10px', border: '1.5px solid #ddd', fontSize: '15px', outline: 'none', boxSizing: 'border-box', resize: 'vertical' }}
            />
          </div>
        </div>

        <button
          onClick={handleSubmit}
          disabled={!isFormValid || sending}
          style={{
            width: '100%', padding: '16px', border: 'none', borderRadius: '12px',
            backgroundColor: isFormValid ? '#026cdf' : '#e0e0e0',
            color: isFormValid ? 'white' : '#999', fontSize: '16px', fontWeight: 700, cursor: isFormValid ? 'pointer' : 'not-allowed',
            transition: 'background 0.2s'
          }}
        >
          {sending ? 'Processing...' : 'Transfer Ticket'}
        </button>
      </div>
    </div>
  );
}

// Custom Sell Modal
function SellModal({ ticketId, seatString, eventTitle, allSeats, onConfirm, onCancel }) {
  const [quantity, setQuantity] = useState(1);
  const [resalePrice, setResalePrice] = useState('');
  const [sending, setSending] = useState(false);
  const [sellComplete, setSellComplete] = useState(false);

  const maxQuantity = allSeats ? allSeats.length : 1;

  const handleSubmit = async () => {
    if (!resalePrice) return;
    setSending(true);
    const success = await onConfirm(quantity, Number(resalePrice));
    setSending(false);
    if (success) {
      setSellComplete(true);
    }
  };

  if (sellComplete) {
    return (
      <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '24px' }}>
        <div style={{ backgroundColor: 'white', borderRadius: '24px', padding: '32px 24px', textAlign: 'center', width: '100%', maxWidth: '380px', boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}>
          <div style={{ width: '60px', height: '60px', borderRadius: '50%', backgroundColor: '#34c759', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <span style={{ color: 'white', fontSize: '28px' }}>{"\u2714"}</span>
          </div>
          <h3 style={{ margin: '0 0 8px', fontSize: '22px', fontWeight: 800 }}>Listed for Sale</h3>
          <p style={{ color: '#666', fontSize: '14px', marginBottom: '24px', lineHeight: 1.5 }}>
            {quantity} ticket(s) listed on the marketplace for <strong>${resalePrice}</strong> each.
          </p>
          <button onClick={onCancel} style={{ width: '100%', padding: '16px', border: 'none', borderRadius: '12px', backgroundColor: '#026cdf', color: 'white', fontSize: '16px', fontWeight: 700, cursor: 'pointer' }}>
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '24px' }}>
      <div style={{ backgroundColor: 'white', borderRadius: '24px', padding: '32px 24px', width: '100%', maxWidth: '380px', boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
          <h3 style={{ margin: 0, fontSize: '20px', fontWeight: 800 }}>Sell Ticket</h3>
          <button onClick={onCancel} style={{ background: '#f0f0f0', borderRadius: '50%', border: 'none', cursor: 'pointer', padding: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <X size={18} color="#333" />
          </button>
        </div>
        <p style={{ color: '#666', fontSize: '14px', marginBottom: '20px', lineHeight: 1.5 }}>List your ticket on the marketplace.</p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '24px' }}>
          {maxQuantity > 1 && (
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#333', marginBottom: '6px', textTransform: 'uppercase' }}>Number of Tickets</label>
              <select value={quantity} onChange={e => setQuantity(Number(e.target.value))} style={{ width: '100%', padding: '14px', borderRadius: '10px', border: '1.5px solid #ddd', fontSize: '15px', outline: 'none', boxSizing: 'border-box', backgroundColor: 'white' }}>
                {Array.from({ length: maxQuantity }).map((_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
              </select>
            </div>
          )}
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#333', marginBottom: '6px', textTransform: 'uppercase' }}>Asking Price (per ticket)</label>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: '16px', top: '14px', fontSize: '15px', color: '#555', fontWeight: 600 }}>$</span>
              <input type="number" placeholder="0.00" value={resalePrice} onChange={e => setResalePrice(e.target.value)} style={{ width: '100%', padding: '14px 14px 14px 32px', borderRadius: '10px', border: '1.5px solid #ddd', fontSize: '15px', outline: 'none', boxSizing: 'border-box' }} />
            </div>
          </div>
        </div>

        <button onClick={handleSubmit} disabled={!resalePrice || sending} style={{ width: '100%', padding: '16px', border: 'none', borderRadius: '12px', backgroundColor: resalePrice ? '#026cdf' : '#e0e0e0', color: resalePrice ? 'white' : '#999', fontSize: '16px', fontWeight: 700, cursor: resalePrice ? 'pointer' : 'not-allowed' }}>
          {sending ? 'Processing...' : 'List for Sale'}
        </button>
      </div>
    </div>
  );
}

// Paywall overlay shown over blurred Free-tier tickets
function BlurPaywall({ onUpgrade }) {
  return (
    <div style={{
      position: 'absolute', inset: 0, zIndex: 20,
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      background: 'linear-gradient(135deg, rgba(2,108,223,0.18) 0%, rgba(0,0,0,0.55) 100%)',
      backdropFilter: 'blur(2px)',
      borderRadius: 'inherit',
      padding: '16px',
      textAlign: 'center',
    }}>
      <div style={{
        background: 'rgba(255,255,255,0.97)',
        borderRadius: '18px',
        padding: '20px 22px',
        boxShadow: '0 8px 40px rgba(2,108,223,0.18)',
        maxWidth: '300px',
        width: '100%',
        border: '1.5px solid rgba(2,108,223,0.15)',
      }}>
        <div style={{
          width: '44px', height: '44px', borderRadius: '50%',
          background: 'linear-gradient(135deg, #026cdf, #004aad)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 12px', fontSize: '22px'
        }}>🔒</div>
        <div style={{ fontWeight: 800, fontSize: '15px', color: '#111', marginBottom: '6px', lineHeight: 1.3 }}>
          Free Preview Expired
        </div>
        <div style={{ fontSize: '12px', color: '#666', lineHeight: 1.55, marginBottom: '16px' }}>
          Free-tier tickets are viewable for <strong>24 hours</strong> after purchase.
          Upgrade to keep full access to your tickets anytime.
        </div>
        <button
          onClick={onUpgrade}
          style={{
            width: '100%', padding: '11px 0',
            background: 'linear-gradient(135deg, #026cdf, #004aad)',
            color: 'white', border: 'none', borderRadius: '10px',
            fontWeight: 700, fontSize: '13px', cursor: 'pointer',
            letterSpacing: '0.3px',
            boxShadow: '0 4px 16px rgba(2,108,223,0.35)',
            transition: 'opacity 0.2s',
          }}
          onMouseOver={e => e.currentTarget.style.opacity = '0.88'}
          onMouseOut={e => e.currentTarget.style.opacity = '1'}
        >
          ✨ Upgrade to Unlock
        </button>
      </div>
    </div>
  );
}

function TicketStub({ seatString, ticketId, orderNumber, onTransfer, onSell, eventImage, eventTitle, currency, totalPrice, status, allSeats, ticketType, userSubscription, seatIndex, purchaseDate }) {
  const navigate = useNavigate();
  const blurred = isTicketBlurred({ purchaseDate }, userSubscription);
  const [showActions, setShowActions] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showSellModal, setShowSellModal] = useState(false);
  const parsed = parseSeat(seatString);

  const downloadPDF = async () => {
    if (status === 'Pending') {
      toast.warning('Tickets cannot be downloaded while pending approval.');
      return;
    }
    if (blurred) {
      toast.warning('Free preview expired. Please upgrade to download tickets.');
      navigate('/pricing');
      return;
    }
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a5' });
      const W = 210;
      const H = 148;

              const fetchBase64 = async (url) => {
          // Cloudinary auto-converts formats if we change the extension
          // jsPDF natively supports JPEG, so we enforce it
          const jpgUrl = url.replace(/\.webp$/i, '.jpg');
          
          const loadImg = (src) => new Promise((resolve) => {
            const img = new Image();
            img.crossOrigin = 'Anonymous';
            img.onload = () => {
              const canvas = document.createElement('canvas');
              canvas.width = img.width;
              canvas.height = img.height;
              const ctx = canvas.getContext('2d');
              ctx.drawImage(img, 0, 0);
              resolve(canvas.toDataURL('image/jpeg', 0.9));
            };
            img.onerror = () => resolve(null);
            img.src = src;
          });

          let data = await loadImg(jpgUrl + (jpgUrl.includes('?') ? '&' : '?') + '_cb=' + Date.now());
          if (data) return data;
          
          console.log('Direct image load failed, trying CORS proxy...');
          data = await loadImg('https://api.allorigins.win/raw?url=' + encodeURIComponent(jpgUrl));
          return data;
        };

      let imgData = null;
      if (eventImage) {
        imgData = await fetchBase64(eventImage);
      }

      // Background
      doc.setFillColor(255, 255, 255);
      doc.rect(0, 0, W, H, 'F');

      // Blue Header
      doc.setFillColor(2, 108, 223);
      doc.rect(0, 0, W, 25, 'F');
      
      // Brand
      doc.setFont('helvetica', 'bolditalic');
      doc.setFontSize(22);
      doc.setTextColor(255, 255, 255);
      doc.text('Ticketmaster', 14, 17);
      
      // Status
      const statusLabel = (status || 'Active').toUpperCase();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(W - 46, 7.5, 32, 10, 2, 2, 'F');
      doc.setTextColor(2, 108, 223);
      doc.text(statusLabel, W - 30, 14, { align: 'center' });

      // Ticket Image (Left side)
      if (imgData) {
        doc.addImage(imgData, 'JPEG', 14, 30, 58, 58);
      } else {
        doc.setFillColor(240, 240, 240);
        doc.rect(14, 30, 58, 58, 'F');
        doc.setFontSize(10);
        doc.setTextColor(150, 150, 150);
        doc.text('Ticket Image', 43, 58, { align: 'center' });
      }

      // Event Title
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(20, 20, 20);
      const title = (eventTitle || 'Event').toUpperCase();
      const titleLines = doc.splitTextToSize(title, 92);
      doc.text(titleLines, 96, 34);
      const titleEndY = 34 + titleLines.length * 6;

      // Ticket Type
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 100, 100);
      doc.text(ticketType || parsed.type || 'Standard Ticket', 96, titleEndY + 5);
      const typeEndY = titleEndY + 14;

      // Seats Box
      const boxY = Math.max(typeEndY, 56);
      let mainSec = (parsed.section || '-').trim();
      let subSec = '';
      const parenMatch = mainSec.match(/^(.*?)\s*(\(.*?\))\s*$/);
      if (parenMatch) {
        mainSec = parenMatch[1].trim();
        subSec = parenMatch[2].trim();
      }

      const boxH = subSec ? 30 : 28;
      doc.setFillColor(248, 248, 248);
      doc.setDrawColor(220, 220, 220);
      doc.roundedRect(96, boxY, 99, boxH, 3, 3, 'FD');
      
      doc.setFontSize(7);
      doc.setTextColor(130, 130, 130);
      doc.text('SECTION', 102, boxY + 8);
      doc.text('ROW',     156, boxY + 8);
      doc.text('SEAT',    178, boxY + 8);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(20, 20, 20);
      if (subSec) {
        doc.setFontSize(11);
        doc.text(mainSec, 102, boxY + 16, { maxWidth: 50 });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6);
        doc.setTextColor(80, 80, 80);
        doc.text(subSec, 102, boxY + 22, { maxWidth: 50 });
      } else {
        const secFontSize = mainSec.length > 15 ? 9 : 11;
        doc.setFontSize(secFontSize);
        doc.text(mainSec, 102, boxY + 18, { maxWidth: 50 });
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(20, 20, 20);
      doc.text(String(parsed.row),  156, boxY + 18);
      doc.text(String(parsed.seat), 178, boxY + 18);

      // Order Details
      const orderLabelY = boxY + boxH + 8;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(130, 130, 130);
      doc.text('ORDER ID', 96, orderLabelY);
      doc.text('TOTAL PAID', 148, orderLabelY);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(20, 20, 20);
      doc.text(String(orderNumber || ticketId), 96, orderLabelY + 8, { maxWidth: 48 });
      doc.text(`${currency || '$'}${totalPrice || ''}`, 148, orderLabelY + 8);

      // QR Code
      const rawQrData = `TICKET:${ticketId}`;
      const qrDataUrl = await QRCode.toDataURL(rawQrData, { width: 250, margin: 1 });
      const qrY = 95;
      doc.addImage(qrDataUrl, 'PNG', 14, qrY, 32, 32);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(2, 108, 223);
      doc.text('SCAN AT ENTRANCE', 14, qrY + 36, { maxWidth: 32, align: 'center' });
      doc.setFillColor(250, 250, 250);
      doc.rect(0, H - 12, W, 12, 'F');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(150, 150, 150);
      doc.text('(c) 2026 Ticketmaster - Valid for one entry only. Present this ticket at the venue.', W / 2, H - 4, { align: 'center' });

      doc.save(`ticket-${parsed.section || 'std'}-${parsed.seat || 'seat'}.pdf`);
    } catch (e) {
      console.error('PDF gen err', e);
      toast.error('Failed to create PDF. Please try again.');
    }
  };

  return (
    <div style={{ marginBottom: '0', borderRadius: '0', overflow: 'hidden', borderBottom: '1px solid #e8e8e8', borderLeft: 'none', position: 'relative', borderTop: '0' }}>
      {/* Hidden always-mounted download trigger — used by "Download All" */}
      <button
        id={`stub-dl-btn-${ticketId}-${seatIndex ?? 0}`}
        onClick={downloadPDF}
        style={{ display: 'none' }}
        aria-hidden="true"
      />
      {blurred && (
        <BlurPaywall onUpgrade={() => navigate('/pricing')} />
      )}
      {!blurred && userSubscription === 'Free' && (
        <div style={{ padding: '6px', backgroundColor: '#ffcc00', color: '#111', fontSize: '11px', fontWeight: 700, textAlign: 'center', letterSpacing: '0.5px' }}>
          🚫 SCREEN RECORDING / SCREENSHOTS PROHIBITED ON FREE TIER
        </div>
      )}
      {/* Ticket type header */}
      <div style={{ background: 'linear-gradient(135deg, #1a1a2e, #16213e)', padding: '10px 16px', fontWeight: 700, fontSize: '12px', color: '#cdd6f4', textTransform: 'uppercase', letterSpacing: '1px', display: 'flex', alignItems: 'center', gap: '8px', filter: blurred ? 'blur(4px)' : 'none', userSelect: blurred ? 'none' : 'auto' }}>
        {ticketType || parsed.type}
      </div>

      {/* Section / Row / Seat row */}
      <div
        style={{ backgroundColor: 'white', padding: '16px', display: 'flex', alignItems: 'center', cursor: blurred ? 'default' : 'pointer', position: 'relative', transition: 'all 0.2s', filter: blurred ? 'blur(6px)' : 'none', userSelect: blurred ? 'none' : 'auto' }}
        onClick={() => !blurred && setShowActions(!showActions)}
      >
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: '11px', color: '#888', fontWeight: 700, letterSpacing: '1px', marginBottom: '4px' }}>SECTION</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#111' }}>{parsed.section}</div>
        </div>
        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ fontSize: '11px', color: '#888', fontWeight: 700, letterSpacing: '1px', marginBottom: '4px' }}>ROW</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#111' }}>{parsed.row}</div>
        </div>
        <div style={{ flex: 1, textAlign: 'right' }}>
          <div style={{ fontSize: '11px', color: '#888', fontWeight: 700, letterSpacing: '1px', marginBottom: '4px' }}>SEAT</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#111' }}>{parsed.seat}</div>
        </div>
      </div>
      
      {/* Action buttons - shown on tap */}
      {showActions && (
        <div style={{ backgroundColor: '#fafafa', borderTop: '1px solid #eee', display: 'flex', gap: '12px', padding: '12px 16px', justifyContent: 'center' }}>
          <button
            onClick={() => {
              if (blurred) {
                toast.warning('Upgrade to transfer tickets');
                navigate('/pricing');
                return;
              }
              if (status === 'Pending') {
                toast.warning('Tickets cannot be transferred while pending approval.');
                return;
              }
              setShowTransferModal(true);
              setShowActions(false);
            }}
            style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px',
              backgroundColor: 'white', border: '1px solid #ddd', borderRadius: '12px',
              padding: '14px 20px', cursor: 'pointer', flex: 1, maxWidth: '120px'
            }}
          >
            <ArrowUpRight size={22} color="#333" />
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#333' }}>Transfer</span>
          </button>
          {showTransferModal && (
            <TransferModal
              ticketId={ticketId}
              seatString={seatString}
              eventTitle={eventTitle}
              allSeats={allSeats}
              onConfirm={async (name, email, phone, quantity, note) => { 
                return await onTransfer(ticketId, email, name, phone, quantity, note, seatString); 
              }}
              onCancel={() => setShowTransferModal(false)}
            />
          )}

          <button
            onClick={downloadPDF}
            style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px',
              backgroundColor: 'white', border: '1px solid #ddd', borderRadius: '12px',
              padding: '14px 20px', cursor: 'pointer', flex: 1, maxWidth: '120px'
            }}
          >
            <Download size={22} color="#026cdf" />
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#026cdf' }}>Save PDF</span>
          </button>

          <button
            onClick={() => {
              if (blurred) {
                toast.warning('Upgrade to add tickets to wallet');
                navigate('/pricing');
                return;
              }
              if (status === 'Pending') {
                toast.warning('Tickets cannot be saved to wallet while pending approval.');
                return;
              }
              toast.success('Ticket added to Wallet!');
              setShowActions(false);
            }}
            style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px',
              backgroundColor: 'black', border: 'none', borderRadius: '12px',
              padding: '14px 20px', cursor: 'pointer', flex: 1, maxWidth: '120px'
            }}
          >
            <Smartphone size={22} color="white" />
            <span style={{ fontSize: '12px', fontWeight: 600, color: 'white' }}>Wallet</span>
          </button>

          <button
            onClick={() => {
              if (blurred) {
                toast.warning('Upgrade to sell tickets');
                navigate('/pricing');
                return;
              }
              if (status === 'Pending') {
                toast.warning('Tickets cannot be listed for resale while pending approval.');
                return;
              }
              setShowSellModal(true);
              setShowActions(false);
            }}
            style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px',
              backgroundColor: 'white', border: '1px solid #ddd', borderRadius: '12px',
              padding: '14px 20px', cursor: 'pointer', flex: 1, maxWidth: '120px'
            }}
          >
            <RefreshCw size={22} color="#333" />
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#333' }}>Sell</span>
          </button>
          {showSellModal && (
            <SellModal
              ticketId={ticketId}
              seatString={seatString}
              eventTitle={eventTitle}
              allSeats={allSeats}
              onConfirm={async (quantity, resalePrice) => {
                return await onSell(ticketId, quantity, resalePrice, seatString);
              }}
              onCancel={() => setShowSellModal(false)}
            />
          )}
        </div>
      )}
    </div>
  );
}

export default function MyTickets() {
  const [activeTab, setActiveTab] = useState('Tickets');
  const [tickets, setTickets] = useState([]);
  const [events, setEvents] = useState([]);
  const [userSubscription, setUserSubscription] = useState('Free');
  const [currentUserRole, setCurrentUserRole] = useState('user');
  const isSuperAdmin = currentUserRole === 'superadmin';
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [sgShowDetails, setSgShowDetails] = useState(true);
  const [sgShowMobileTicket, setSgShowMobileTicket] = useState(false);
  const [sgShowMoreMenu, setSgShowMoreMenu] = useState(false);
  const [sgShowTransferModal, setSgShowTransferModal] = useState(false);
  const [sgShowSellModal, setSgShowSellModal] = useState(false);
  const [ticketingStyleOverride, setTicketingStyleOverride] = useState(null);
  const [retryPhone, setRetryPhone] = useState('');
  const [retryLoading, setRetryLoading] = useState(false);
  const [stkCooldown, setStkCooldown] = useState(0); // seconds remaining in STK cooldown
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [celebration, setCelebration] = useState(null); // { eventTitle }
  const [verifyResult, setVerifyResult] = useState(null); // { found: bool, message: string } after "I Have Paid"
  const [now, setNow] = useState(Date.now()); // for live countdown
  const navigate = useNavigate();

  // Tick every second to keep countdown live
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // STK cooldown countdown
  useEffect(() => {
    if (stkCooldown <= 0) return;
    const t = setTimeout(() => setStkCooldown(c => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [stkCooldown]);

  // Socket.io — listen for ticket approval events and show celebration
  useEffect(() => {
    const handler = (data) => {
      const title = data?.eventTitle || selectedOrder?.eventTitle || '';
      setCelebration({ eventTitle: title, message: data?.message });
      toast.success(data?.message || '🎉 Your tickets are approved!');
      // Refresh tickets
      const token = localStorage.getItem('token');
      if (token) {
        fetch(`${API}/api/tickets/my-tickets`, { headers: { 'Authorization': `Bearer ${token}` } })
          .then(r => r.json())
          .then(list => {
            setTickets(list);
            const current = list.find(t => t._id === data?.ticketId || t._id === selectedOrder?._id);
            if (current) setSelectedOrder(current);
          })
          .catch(() => {});
      }
    };
    socket.on('ticket_approved', handler);
    return () => socket.off('ticket_approved', handler);
  }, [selectedOrder]);

  const handlePayPendingExtra = async (ticketId, surchargeFee) => {
    if (stkCooldown > 0) {
      toast.warning(`Please wait ${stkCooldown}s before sending another M-Pesa prompt.`);
      return;
    }
    const phone = retryPhone.trim().replace(/[\s+-]/g, '');
    if (!phone || phone.length < 9) {
      toast.error('Please enter a valid M-Pesa phone number (e.g. 0712345678)');
      return;
    }
    const token = localStorage.getItem('token');
    setRetryLoading(true);
    try {
      const res = await fetch(`${API}/api/tickets/${ticketId}/pay-extra-stk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ phoneNumber: phone })
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429 && data.cooldownRemaining) {
          setStkCooldown(data.cooldownRemaining);
        }
        throw new Error(data.error || 'Failed to send STK push');
      }
      setStkCooldown(60); // start 60s cooldown
      toast.info(`✅ STK Push sent to ${phone}. Enter your M-Pesa PIN!`);

      const interval = setInterval(async () => {
        try {
          const sRes = await fetch(`${API}/api/tickets/${ticketId}/payment-status`, {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          const sData = await sRes.json();
          if (sData && (sData.status === 'Approved' || sData.paymentStatus === 'Paid')) {
            clearInterval(interval);
            toast.success('M-Pesa payment confirmed! Tickets approved! 🎉');
            const updated = await fetch(`${API}/api/tickets/my-tickets`, { headers: { 'Authorization': `Bearer ${token}` } });
            const list = await updated.json();
            setTickets(list);
            const current = list.find(t => t._id === ticketId);
            if (current) setSelectedOrder(current);
            setRetryLoading(false);
          }
        } catch (_) {}
      }, 2000);

      setTimeout(() => clearInterval(interval), 60000);
    } catch (err) {
      setRetryLoading(false);
      toast.error(err.message);
    }
  };

  const handleVerifyPayment = async (ticketId) => {
    const token = localStorage.getItem('token');
    setVerifyLoading(true);
    setVerifyResult(null); // clear previous result
    try {
      const res = await fetch(`${API}/api/tickets/${ticketId}/verify-payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.approved) {
        toast.success('✅ Payment verified! Your tickets are now approved.');
        const updated = await fetch(`${API}/api/tickets/my-tickets`, { headers: { 'Authorization': `Bearer ${token}` } });
        const list = await updated.json();
        setTickets(list);
        const current = list.find(t => t._id === ticketId);
        if (current) setSelectedOrder(current);
        setVerifyResult(null);
      } else {
        // Show persistent inline feedback — payment not yet found
        setVerifyResult({ found: false, message: data.message });
      }
    } catch (err) {
      setVerifyResult({ found: false, message: 'Could not reach server. Check your connection and try again.' });
    } finally {
      setVerifyLoading(false);
    }
  };

  const handleCancelReservation = async (ticketId) => {
    if (!window.confirm('Cancel this reservation? Your seats will be released and the order cannot be recovered.')) return;
    const token = localStorage.getItem('token');
    setCancelLoading(true);
    try {
      const res = await fetch(`${API}/api/tickets/${ticketId}/cancel`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        toast.success('Reservation cancelled. Seats released.');
        const updated = await fetch(`${API}/api/tickets/my-tickets`, { headers: { 'Authorization': `Bearer ${token}` } });
        const list = await updated.json();
        setTickets(list);
        setSelectedOrder(null);
      } else {
        toast.error(data.error || 'Failed to cancel reservation.');
      }
    } catch (err) {
      toast.error('Failed to cancel. Please try again.');
    } finally {
      setCancelLoading(false);
    }
  };

  useEffect(() => {
    const token = localStorage.getItem('token');
    const fetchData = async () => {
      try {
        const [ticketRes, eventRes, userRes] = await Promise.all([
          token ? fetch(`${API}/api/tickets/my-tickets`, { headers: { 'Authorization': `Bearer ${token}` } }) : Promise.resolve({ ok: false }),
          fetch(`${API}/api/events`),
          token ? fetch(`${API}/api/auth/me`, { headers: { 'Authorization': `Bearer ${token}` } }) : Promise.resolve({ ok: false })
        ]);
        if (ticketRes.ok) {
          const tData = await ticketRes.json();
          setTickets(tData);
        }
        if (eventRes.ok) {
          const eData = await eventRes.json();
          setEvents(eData);
        }
        if (userRes.ok) {
          const uData = await userRes.json();
          if (uData.role) setCurrentUserRole(uData.role);
          if (uData.role === 'superadmin') {
            setUserSubscription('VIP');
          } else {
            setUserSubscription(uData.subscription || 'Free');
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const fallbackEvents = [
    {
      title: "Benson Boone",
      date: "Fri, Sep 19 • 7:00 PM",
      location: "Madison Square Garden • New York, NY",
      image: "/images/benson_boone.png",
      category: "Concerts"
    },
    {
      title: "The Weeknd: After Hours Tour",
      date: "Sat, Oct 12 • 8:00 PM",
      location: "MetLife Stadium • East Rutherford, NJ",
      image: "/images/weeknd.png",
      category: "Concerts"
    },
    {
      title: "New York Knicks vs. Boston Celtics",
      date: "Wed, Nov 5 • 7:30 PM",
      location: "Madison Square Garden • New York, NY",
      image: "https://images.unsplash.com/photo-1504450758481-7338eba7524a?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80",
      category: "Sports"
    },
    {
      title: "Summer Music Festival",
      date: "Sat, Oct 12 • 8:00 PM",
      location: "Various Artists • City Park",
      image: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80",
      category: "Concerts"
    }
  ];

  const getEventImage = (ticket) => {
    // Use the image stored directly on the ticket first (survives transfers)
    if (ticket?.eventImage) return ticket.eventImage;
    const eventId = ticket?.eventId;
    const safeTitle = ticket?.eventTitle ? ticket.eventTitle.toLowerCase().trim() : '';
    let match = null;
    if (eventId) match = events.find(e => e._id === eventId);
    if (!match) match = events.find(e => e.title?.toLowerCase().trim() === safeTitle);
    if (!match) match = fallbackEvents.find(e => e.title?.toLowerCase().trim() === safeTitle);
    return match?.image || null;
  };

  const getEventMeta = (ticket) => {
    const eventId = ticket?.eventId;
    const safeTitle = ticket?.eventTitle ? ticket.eventTitle.toLowerCase().trim() : '';
    let match = null;
    if (eventId) match = events.find(e => e._id === eventId);
    if (!match) match = events.find(e => e.title?.toLowerCase().trim() === safeTitle);
    if (!match) match = fallbackEvents.find(e => e.title?.toLowerCase().trim() === safeTitle);
    return match || null;
  };

  const handleTransfer = async (ticketId, newEmail, name, phone, quantity, note, selectedSeat) => {
    if (!newEmail) return false;
    const token = localStorage.getItem('token');
    try {
      const res = await fetch(`${API}/api/tickets/${ticketId}/transfer-to`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ newEmail, name, phone, quantity, note, selectedSeat })
      });
      const data = await res.json();
      if (res.ok) {
        setTickets(prev => prev.filter(t => t._id !== ticketId));
        return true;
      } else {
        toast.error(`âŒ ${data.error}`);
        return false;
      }
    } catch (err) {
      toast.error('Transfer failed. Please try again.');
      return false;
    }
  };

  const handleSell = async (ticketId, quantity, resalePrice, selectedSeat) => {
    const token = localStorage.getItem('token');
    try {
      const res = await fetch(`${API}/api/tickets/${ticketId}/sell`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ quantity, resalePrice, selectedSeat })
      });
      if (res.ok) {
        // Refresh tickets
        fetch(`${API}/api/tickets/my-tickets`, { headers: { 'Authorization': `Bearer ${token}` } })
          .then(r => r.json())
          .then(setTickets);
        return true;
      }
      return false;
    } catch (err) {
      console.error(err);
      return false;
    }
  };

  const downloadOrderPdf = async (order, eventMeta, image) => {
    if (!order || !order.seats?.length) return;
    toast.info('Generating your tickets... Please wait.');
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a5' });
      const W = 210;
      const H = 148;

      const fetchBase64 = async (url) => {
        if (!url) return null;
        const jpgUrl = url.replace(/\.webp$/i, '.jpg');
        const loadImg = (src) => new Promise((resolve) => {
          const img = new Image();
          img.crossOrigin = 'Anonymous';
          img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0);
            resolve(canvas.toDataURL('image/jpeg', 0.9));
          };
          img.onerror = () => resolve(null);
          img.src = src;
        });
        let data = await loadImg(jpgUrl + (jpgUrl.includes('?') ? '&' : '?') + '_cb=' + Date.now());
        if (data) return data;
        return await loadImg('https://api.allorigins.win/raw?url=' + encodeURIComponent(jpgUrl));
      };

      const imgData = await fetchBase64(image);

      for (let i = 0; i < order.seats.length; i++) {
        if (i > 0) doc.addPage();
        const seatStr = order.seats[i];
        const parsed = parseSeat(seatStr);
        const tId = order._id;
        const oNum = generateOrderStr(tId, eventMeta?.location, order.orderNumber);

        doc.setFillColor(255, 255, 255);
        doc.rect(0, 0, W, H, 'F');

        doc.setFillColor(2, 108, 223);
        doc.rect(0, 0, W, 25, 'F');

        doc.setFont('helvetica', 'bolditalic');
        doc.setFontSize(22);
        doc.setTextColor(255, 255, 255);
        doc.text('Ticketmaster', 14, 17);

        const statusLabel = (order.status || 'Active').toUpperCase();
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setFillColor(255, 255, 255);
        doc.roundedRect(W - 46, 7.5, 32, 10, 2, 2, 'F');
        doc.setTextColor(2, 108, 223);
        doc.text(statusLabel, W - 30, 14, { align: 'center' });

        if (imgData) {
          doc.addImage(imgData, 'JPEG', 14, 30, 58, 58);
        } else {
          doc.setFillColor(240, 240, 240);
          doc.rect(14, 30, 58, 58, 'F');
          doc.setFontSize(10);
          doc.setTextColor(150, 150, 150);
          doc.text('Ticket Image', 43, 58, { align: 'center' });
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.setTextColor(20, 20, 20);
        const title = (order.eventTitle || 'Event').toUpperCase();
        const titleLines = doc.splitTextToSize(title, 92);
        doc.text(titleLines, 96, 34);
        const titleEndY = 34 + titleLines.length * 6;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(100, 100, 100);
        doc.text(order.ticketType || parsed.type || 'Standard Ticket', 96, titleEndY + 5);
        const typeEndY = titleEndY + 14;

        const boxY = Math.max(typeEndY, 56);
        const boxH = 26;
        doc.setFillColor(248, 248, 248);
        doc.setDrawColor(220, 220, 220);
        doc.roundedRect(96, boxY, 99, boxH, 3, 3, 'FD');

        doc.setFontSize(7);
        doc.setTextColor(130, 130, 130);
        doc.text('SECTION', 102, boxY + 8);
        doc.text('ROW', 156, boxY + 8);
        doc.text('SEAT', 178, boxY + 8);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(20, 20, 20);
        const secLines = doc.splitTextToSize(String(parsed.section), 48);
        doc.text(secLines.slice(0, 2), 102, boxY + 16);
        doc.setFontSize(11);
        doc.text(String(parsed.row), 156, boxY + 18);
        doc.text(String(parsed.seat), 178, boxY + 18);

        const orderLabelY = boxY + boxH + 8;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(130, 130, 130);
        doc.text('ORDER ID', 96, orderLabelY);
        doc.text('TOTAL PAID', 148, orderLabelY);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(20, 20, 20);
        doc.text(String(oNum), 96, orderLabelY + 8, { maxWidth: 48 });
        doc.text(`${order.currency || '$'}${order.totalPrice || ''}`, 148, orderLabelY + 8);

        const rawQrData = `TICKET:${tId}`;
        const qrDataUrl = await QRCode.toDataURL(rawQrData, { width: 250, margin: 1 });
        const qrY = 95;
        doc.addImage(qrDataUrl, 'PNG', 14, qrY, 32, 32);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(2, 108, 223);
        doc.text('SCAN AT ENTRANCE', 14, qrY + 36, { maxWidth: 32, align: 'center' });

        doc.setFillColor(250, 250, 250);
        doc.rect(0, H - 12, W, 12, 'F');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(150, 150, 150);
        doc.text('(c) 2026 Ticketmaster - Valid for one entry only. Present this ticket at the venue.', W / 2, H - 4, { align: 'center' });
      }

      doc.save(`order-${order.orderNumber || order._id}.pdf`);
      toast.success('Tickets downloaded successfully!');
    } catch (e) {
      console.error('PDF gen err', e);
      toast.error('Failed to generate tickets. Please try again.');
    }
  };

  // Detailed ticket order view
  if (selectedOrder) {
    if (isTicketBlurred(selectedOrder, userSubscription)) {
      setSelectedOrder(null);
      return null;
    }
    const eventMeta = getEventMeta(selectedOrder);
    const image = getEventImage(selectedOrder);

    const isSgDefault =
      eventMeta?.ticketingStyle === 'ticketmaster-sg' ||
      eventMeta?.venueLayout === 'national-360' ||
      eventMeta?.location?.toLowerCase().includes('singapore') ||
      selectedOrder?.eventTitle?.toLowerCase().includes('singapore');
    const activeTicketingStyle = ticketingStyleOverride || (isSgDefault ? 'ticketmaster-sg' : 'ticketmaster-us');

    if (activeTicketingStyle === 'ticketmaster-sg') {
      const seatsList = selectedOrder.seats || [];
      const qty = selectedOrder.seatsOriginalCount || seatsList.length || 1;
      const currency = selectedOrder.currency || '$';
      const totalAmt = Number(selectedOrder.totalPrice || 0);
      const bookingFee = totalAmt > 20 ? 20 : 0;
      const ticketUnitPrice = qty > 0 ? Math.max(0, (totalAmt - bookingFee) / qty) : totalAmt;
      const firstParsed = parseSeat(seatsList[0]);
      const tierLabel = selectedOrder.ticketType || (firstParsed.section?.toUpperCase().startsWith('P') ? 'VIP' : firstParsed.type) || 'VIP';
      const saleTypeLabel = eventMeta?.saleType || 'Weverse Presale';
      const shortHash = String(selectedOrder._id || '11f6c1a').slice(-7);
      const isPending = selectedOrder.status === 'Pending';

      return (
        <div className="sg-fullscreen-view" style={{ color: '#1f2937', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif' }}>
          {/* Purchase Information Container */}
          <div style={{ maxWidth: '540px', margin: '0 auto', padding: '16px 20px 92px' }}>
            <div style={{ fontSize: '12px', color: '#9ca3af', fontWeight: 500, marginBottom: '6px' }}>
              Purchase Information
            </div>

            <h1 style={{ fontSize: '17px', fontWeight: 600, color: '#1f2937', margin: '0 0 14px', textTransform: 'uppercase', lineHeight: 1.35, letterSpacing: '0.2px' }}>
              {selectedOrder.eventTitle}
            </h1>

            {/* Payment & Mobile Ticket rows */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', color: '#374151' }}>
                <CreditCard size={16} color="#374151" />
                <span>Payment</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', color: '#1d5ba1', fontWeight: 500 }}>
                <Truck size={16} color="#1f2937" />
                <span>Mobile Ticket</span>
              </div>
            </div>

            {/* View Mobile Ticket Button */}
            {isPending ? (
              <div style={{ padding: '12px 16px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '4px', color: '#b45309', fontSize: '13px', fontWeight: 600, marginBottom: '20px' }}>
                ⏳ Pending Approval — Mobile Ticket will unlock once confirmed
              </div>
            ) : (
              <button
                onClick={() => setSgShowMobileTicket(true)}
                style={{
                  backgroundColor: '#0256b6',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '4px',
                  padding: '10px 20px',
                  fontSize: '14px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  marginBottom: '22px',
                  boxShadow: '0 1px 3px rgba(2,86,182,0.25)'
                }}
              >
                View Mobile Ticket
              </button>
            )}

            {/* Order Status Bar with TICKET PROOF watermark */}
            <div style={{
              backgroundColor: '#f3f4f6',
              padding: '7px 10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '10px'
            }}>
              <span style={{ fontSize: '13px', color: '#4b5563', fontWeight: 500 }}>Order Status</span>
              <span style={{ fontSize: '12px', color: '#d1d5db', fontWeight: 600, letterSpacing: '2px', userSelect: 'none' }}>TICKET PROOF</span>
            </div>

            <div style={{ fontSize: '15px', color: isPending ? '#b45309' : '#1f2937', fontWeight: 500, paddingLeft: '10px', marginBottom: '22px' }}>
              {isPending ? 'Pending Approval' : 'Order Confirmed'}
            </div>

            {/* Hide / Show Details Toggle Button */}
            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
              <button
                onClick={() => setSgShowDetails(prev => !prev)}
                style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #93b4d7',
                  borderRadius: '4px',
                  padding: '8px 24px',
                  fontSize: '14px',
                  fontWeight: 500,
                  color: '#1d5ba1',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                <span>{sgShowDetails ? 'Hide Details' : 'Show Details'}</span>
                {sgShowDetails ? <ChevronUp size={15} color="#1d5ba1" /> : <ChevronDown size={15} color="#1d5ba1" />}
              </button>
            </div>

            {/* Collapsible Details Card */}
            {sgShowDetails && (
              <div style={{ border: '1px solid #d1d5db', backgroundColor: '#ffffff' }}>
                <div style={{ padding: '16px 16px 18px', position: 'relative' }}>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: '#111827', textTransform: 'uppercase', marginBottom: '8px' }}>
                    {selectedOrder.eventTitle}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '13px', color: '#6b7280', marginBottom: '4px' }}>
                    <Calendar size={14} color="#9ca3af" />
                    <span>{eventMeta?.date || '19 Dec 2026 (Sat.) 07:00 pm'}</span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '13px', color: '#6b7280', marginBottom: '18px' }}>
                    <MapPin size={14} color="#9ca3af" />
                    <span>{eventMeta?.location || 'Singapore Indoor Stadium'}</span>
                  </div>

                  {/* Seat Info */}
                  <div style={{ marginBottom: '16px' }}>
                    <div style={{ fontSize: '14px', fontWeight: 600, color: '#1d5ba1', marginBottom: '4px' }}>
                      Seat Info
                    </div>
                    {seatsList.map((seatStr, idx) => {
                      const p = parseSeat(seatStr);
                      return (
                        <div key={idx} style={{ marginBottom: idx < seatsList.length - 1 ? '8px' : 0 }}>
                          <div style={{ fontSize: '14px', color: '#111827' }}>{p.section}</div>
                          <div style={{ fontSize: '14px', fontWeight: 700, color: '#111827' }}>
                            {p.row === 'GA' ? `General Admission , ${p.seat}` : `Row ${p.row} , Seat ${p.seat}`}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Ticket Info */}
                  <div style={{ marginBottom: '14px', position: 'relative' }}>
                    <div style={{ fontSize: '14px', fontWeight: 600, color: '#1d5ba1', marginBottom: '4px' }}>
                      Ticket Info
                    </div>
                    <div style={{ fontSize: '14px', color: '#111827', marginBottom: '2px' }}>{tierLabel}</div>
                    <div style={{ fontSize: '14px', color: '#111827' }}>
                      {saleTypeLabel} - {tierLabel} {currency}{ticketUnitPrice.toFixed(2)}
                    </div>
                  </div>

                  {/* Subtle TICKET PROOF watermark above Booking Fee */}
                  <div style={{ fontSize: '12px', color: '#e5e7eb', fontWeight: 600, letterSpacing: '2px', textAlign: 'center', marginBottom: '-4px', userSelect: 'none' }}>
                    TICKET PROOF
                  </div>

                  {/* Booking Fee & Subtotal */}
                  <div style={{ fontSize: '14px', marginBottom: '12px' }}>
                    <span style={{ color: '#1d5ba1', fontWeight: 600 }}>Booking Fee: </span>
                    <span style={{ color: '#111827' }}>{currency}{bookingFee.toFixed(2)}</span>
                  </div>
                  <div style={{ fontSize: '14px' }}>
                    <span style={{ color: '#1d5ba1', fontWeight: 600 }}>Subtotal: </span>
                    <span style={{ color: '#111827' }}>{currency}{totalAmt.toFixed(2)}</span>
                  </div>
                </div>

                {/* Grey Footer: Ticket Qty. */}
                <div style={{
                  backgroundColor: '#f3f4f6',
                  borderTop: '1px solid #d1d5db',
                  padding: '12px 16px',
                  textAlign: 'center',
                  position: 'relative'
                }}>
                  <span style={{ position: 'absolute', top: '6px', left: '10px', fontSize: '10px', color: '#9ca3af' }}>
                    {shortHash}
                  </span>
                  <div style={{ fontSize: '13px', color: '#4b5563', marginBottom: '4px' }}>Ticket Qty.</div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: '#1d5ba1' }}>{qty} ticket(s)</div>
                </div>

                {/* Grey Footer: Total */}
                <div style={{
                  backgroundColor: '#f3f4f6',
                  borderTop: '1px solid #d1d5db',
                  padding: '12px 16px',
                  textAlign: 'center'
                }}>
                  <div style={{ fontSize: '13px', color: '#4b5563', marginBottom: '4px' }}>Total</div>
                  <div style={{ fontSize: '15px', fontWeight: 700, color: '#b91c1c' }}>{currency}{totalAmt.toFixed(2)}</div>
                </div>
              </div>
            )}
          </div>

          {/* Mobile Browser-Style Bottom Bar */}
          <div style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: 30,
            backgroundColor: 'rgba(255,255,255,0.96)',
            backdropFilter: 'blur(12px)',
            borderTop: '1px solid #e2e8f0',
            padding: '10px 16px calc(10px + env(safe-area-inset-bottom, 0px))',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <button
              onClick={() => {
                setSelectedOrder(null);
                setTicketingStyleOverride(null);
                setSgShowMobileTicket(false);
              }}
              aria-label="Back to My Tickets"
              style={{ width: '36px', height: '36px', borderRadius: '50%', border: 'none', backgroundColor: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
            >
              <ChevronLeft size={18} color="#1f2937" />
            </button>
            <div style={{
              flex: 1,
              backgroundColor: '#f1f5f9',
              borderRadius: '999px',
              padding: '8px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px'
            }}>
              <span style={{ fontSize: '13px', fontWeight: 600, color: '#334155', margin: '0 auto' }}>ticketmaster.sg</span>
              <button
                onClick={() => setSgShowDetails(prev => !prev)}
                aria-label="Toggle order details"
                style={{ background: 'none', border: 'none', padding: 0, display: 'flex', alignItems: 'center', cursor: 'pointer' }}
              >
                <RefreshCw size={14} color="#475569" />
              </button>
            </div>
            <button
              onClick={() => setSgShowMoreMenu(prev => !prev)}
              aria-label="Ticket actions"
              style={{ width: '36px', height: '36px', borderRadius: '50%', border: 'none', backgroundColor: sgShowMoreMenu ? '#e2e8f0' : '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
            >
              <MoreVertical size={17} color="#1f2937" />
            </button>
          </div>

          {/* 3-Dots Action Menu (Transfer, Save PDF, Wallet, Sell) */}
          {sgShowMoreMenu && (
            <>
              <div
                onClick={() => setSgShowMoreMenu(false)}
                style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.25)', zIndex: 35 }}
              />
              <div style={{
                position: 'fixed',
                right: '16px',
                bottom: 'calc(64px + env(safe-area-inset-bottom, 0px))',
                width: '210px',
                backgroundColor: '#ffffff',
                borderRadius: '14px',
                boxShadow: '0 12px 32px rgba(15,23,42,0.22)',
                border: '1px solid #e2e8f0',
                overflow: 'hidden',
                zIndex: 40
              }}>
                {[
                  {
                    label: 'Transfer',
                    icon: <ArrowUpRight size={17} color="#1f2937" />,
                    onClick: () => {
                      setSgShowMoreMenu(false);
                      setSgShowTransferModal(true);
                    }
                  },
                  {
                    label: 'Save PDF',
                    icon: <Download size={17} color="#026cdf" />,
                    color: '#026cdf',
                    onClick: () => {
                      setSgShowMoreMenu(false);
                      downloadOrderPdf(selectedOrder, eventMeta, image);
                    }
                  },
                  {
                    label: 'Wallet',
                    icon: <Smartphone size={17} color="#1f2937" />,
                    onClick: () => {
                      setSgShowMoreMenu(false);
                      toast.success('Ticket added to Wallet!');
                    }
                  },
                  {
                    label: 'Sell',
                    icon: <RefreshCw size={17} color="#1f2937" />,
                    onClick: () => {
                      setSgShowMoreMenu(false);
                      setSgShowSellModal(true);
                    }
                  }
                ].map((item, idx) => (
                  <button
                    key={item.label}
                    onClick={item.onClick}
                    style={{
                      width: '100%',
                      padding: '13px 16px',
                      backgroundColor: '#ffffff',
                      border: 'none',
                      borderBottom: idx < 3 ? '1px solid #f1f5f9' : '1px solid #e2e8f0',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      fontSize: '14px',
                      fontWeight: 600,
                      color: item.color || '#1f2937',
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
                <button
                  onClick={() => {
                    setSgShowMoreMenu(false);
                    setTicketingStyleOverride('ticketmaster-us');
                  }}
                  style={{
                    width: '100%',
                    padding: '11px 16px',
                    backgroundColor: '#f8fafc',
                    border: 'none',
                    fontSize: '12px',
                    fontWeight: 600,
                    color: '#64748b',
                    cursor: 'pointer',
                    textAlign: 'left'
                  }}
                >
                  Switch to US Style
                </button>
              </div>
            </>
          )}

          {sgShowTransferModal && (
            <TransferModal
              ticketId={selectedOrder._id}
              seatString={seatsList[0] || ''}
              eventTitle={selectedOrder.eventTitle}
              allSeats={selectedOrder.seats}
              onConfirm={async (name, email, phone, quantity, note) => {
                return await handleTransfer(selectedOrder._id, email, name, phone, quantity, note, seatsList[0] || '');
              }}
              onCancel={() => setSgShowTransferModal(false)}
            />
          )}

          {sgShowSellModal && (
            <SellModal
              ticketId={selectedOrder._id}
              seatString={seatsList[0] || ''}
              eventTitle={selectedOrder.eventTitle}
              allSeats={selectedOrder.seats}
              onConfirm={async (quantity, resalePrice) => {
                return await handleSell(selectedOrder._id, quantity, resalePrice, seatsList[0] || '');
              }}
              onCancel={() => setSgShowSellModal(false)}
            />
          )}

          {/* Mobile Ticket Modal when "View Mobile Ticket" is clicked */}
          {sgShowMobileTicket && (
            <div className="sg-mobile-ticket-overlay">
              <div className="sg-mobile-ticket-card">
                <div className="sg-mobile-ticket-header">
                  <span style={{ fontWeight: 700, fontSize: '15px' }}>Mobile Ticket • {selectedOrder.eventTitle}</span>
                  <button onClick={() => setSgShowMobileTicket(false)} style={{ background: 'none', border: 'none', color: '#ffffff', cursor: 'pointer', display: 'flex' }}>
                    <X size={20} />
                  </button>
                </div>
                <div className="sg-mobile-ticket-body">
                  {/* Event Banner (full-screen mobile view) */}
                  <div className="sg-mobile-ticket-banner">
                    <div className="ticket-image-container" style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
                      {image ? (
                        <img
                          src={image}
                          alt={selectedOrder.eventTitle}
                          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                          onError={(e) => { e.target.onerror = null; e.target.src = "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80"; }}
                        />
                      ) : (
                        <div style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', background: 'linear-gradient(135deg, #0f172a, #1e293b)' }} />
                      )}
                    </div>

                    <button
                      onClick={() => setSgShowMobileTicket(false)}
                      style={{ position: 'absolute', top: '16px', left: '16px', width: '40px', height: '40px', borderRadius: '50%', backgroundColor: 'rgba(0,0,0,0.6)', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 10 }}
                    >
                      <ChevronLeft size={24} color="white" />
                    </button>

                    <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 10 }}>
                      <div style={{ display: 'inline-block', background: '#111', color: '#ffffff', padding: '8px 16px', borderRadius: '10px 10px 0 0', fontSize: '12px', fontWeight: 800, letterSpacing: '1.5px', textTransform: 'uppercase' }}>
                        {eventMeta?.date || 'Upcoming Event'}
                      </div>
                      <div style={{ backgroundColor: '#282828', padding: '16px' }}>
                        <h2 style={{ fontSize: '20px', fontWeight: 900, margin: '0 0 10px', textTransform: 'uppercase', lineHeight: 1.2, color: 'white' }}>{selectedOrder.eventTitle}</h2>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div style={{ color: '#fff', fontSize: '14px' }}>
                            {eventMeta?.location || 'Venue'}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'white', fontSize: '16px', fontWeight: 800 }}>
                            <TicketIcon size={18} color="white" />
                            <span>x{seatsList.length}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {seatsList.map((seatStr, idx) => (
                    <TicketStub
                      key={idx}
                      seatIndex={idx}
                      seatString={seatStr}
                      ticketId={selectedOrder._id}
                      orderNumber={generateOrderStr(selectedOrder._id, eventMeta?.location, selectedOrder.orderNumber)}
                      onTransfer={handleTransfer}
                      onSell={handleSell}
                      eventImage={image}
                      eventTitle={selectedOrder.eventTitle}
                      currency={selectedOrder.currency}
                      totalPrice={selectedOrder.totalPrice}
                      status={selectedOrder.status}
                      allSeats={selectedOrder.seats}
                      ticketType={selectedOrder.ticketType}
                      userSubscription={userSubscription}
                      purchaseDate={selectedOrder.purchaseDate}
                    />
                  ))}

                  {/* Map & Directions */}
                  <div style={{ border: '1px solid #eee', borderRadius: '12px', overflow: 'hidden', backgroundColor: 'white', margin: '16px' }}>
                    <iframe
                      width="100%"
                      height="220"
                      frameBorder="0"
                      style={{ border: 0, display: 'block' }}
                      src={getMapIframeSrc(eventMeta?.location, eventMeta?.mapLink)}
                      allowFullScreen
                      title="Event Location"
                    ></iframe>
                    <button
                      className="interactive-btn"
                      onClick={() => window.open(getDirectionsUrl(eventMeta?.location, eventMeta?.mapLink), '_blank')}
                      style={{ width: '100%', padding: '16px', border: 'none', backgroundColor: '#f0f0f0', color: '#111', fontSize: '16px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                      onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#e0e0e0'}
                      onMouseOut={(e) => e.currentTarget.style.backgroundColor = '#f0f0f0'}
                    >
                      <Navigation size={18} color="#111" />
                      Get Directions
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="premium-gradient-bg ticket-order-detail" style={{ minHeight: "100vh" }}>
        {/* Banner Container */}
        <div style={{ position: 'relative', minHeight: '380px' }}>
          {/* Background Image */}
          <div className="ticket-image-container" style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>{image ? <img src={image} alt={selectedOrder.eventTitle} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} onError={(e) => { e.target.onerror = null; e.target.src = "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80"; }} />
            : <div style={{ position: "absolute", inset: 0, width: "100%", height: "100%", background: "linear-gradient(135deg, #0f172a, #1e293b)" }} />
          }</div>
          
          {/* Back button */}
          <button
            onClick={() => { setSelectedOrder(null); setTicketingStyleOverride(null); }}
            style={{ position: 'absolute', top: '24px', left: '16px', width: '40px', height: '40px', borderRadius: '50%', backgroundColor: 'rgba(0,0,0,0.6)', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 10 }}
          >
            <ChevronLeft size={24} color="white" />
          </button>
          <div style={{ position: 'absolute', top: '24px', right: '16px', display: 'flex', gap: '8px', zIndex: 10 }}>
            <button
              onClick={() => setTicketingStyleOverride('ticketmaster-sg')}
              style={{ backgroundColor: 'rgba(2,86,182,0.85)', borderRadius: '24px', padding: '8px 14px', border: '1px solid rgba(255,255,255,0.25)', color: 'white', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
            >
              SG Style
            </button>
            <button style={{ backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: '24px', padding: '8px 20px', border: 'none', color: 'white', fontSize: '15px', fontWeight: 600, cursor: 'pointer' }}>Help</button>
          </div>

          {/* Floating Event Info Card */}
          <div style={{ position: 'absolute', bottom: '0', left: '0', right: '0', zIndex: 10 }}>
            {/* Date Tab */}
            <div style={{ display: 'inline-block', background: "#111", color: "#ffffff", padding: "10px 20px", borderRadius: "10px 10px 0 0", fontSize: '12px', fontWeight: 800, letterSpacing: '1.5px', textTransform: 'uppercase' }}>
              {eventMeta?.date || 'Upcoming Event'}
            </div>
            
            {/* Event Info (Dark section) */}
            <div style={{ backgroundColor: '#282828', padding: '20px' }}>
              <h2 style={{ fontSize: '24px', fontWeight: 900, margin: '0 0 16px', textTransform: 'uppercase', lineHeight: 1.2, color: 'white' }}>{selectedOrder.eventTitle}</h2>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ color: '#fff', fontSize: '15px' }}>
                  {eventMeta?.location || 'Venue'}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'white', fontSize: '18px', fontWeight: 800 }}>
                  <TicketIcon size={20} color="white" />
                  <span>x{selectedOrder.seatsOriginalCount || selectedOrder.seats?.length || 1}</span>
                </div>
              </div>
            </div>

            {/* View Tickets button or Pending indicator */}
            {selectedOrder.status === 'Pending' ? (
              <div style={{
                width: '100%', backgroundColor: '#fff8e1', color: '#b45309',
                border: 'none', margin: 0, padding: '16px', fontSize: '15px',
                fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center',
                gap: '8px', boxSizing: 'border-box', borderTop: '2px solid #ffe082'
              }}>
                <span>⏳</span>
                <span>Pending Approval — Tickets Hidden</span>
              </div>
            ) : (
              <button className="interactive-btn" style={{ width: '100%', backgroundColor: '#026cdf', color: 'white', border: 'none', margin: 0, padding: '16px', fontSize: '16px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', boxSizing: 'border-box' }}>
                <CustomBarcodeIcon size={24} color="white" />
                View Tickets
              </button>
            )}
          </div>
        </div>


        {/* White background section below */}
        <div style={{ backgroundColor: 'white' }}>
          {/* Tabs */}
          <div style={{ display: 'flex', borderBottom: '1px solid #eee' }}>
            {['Tickets', 'Extras'].map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                style={{
                  flex: 1, padding: '16px', border: 'none', background: 'none', cursor: 'pointer',
                  fontSize: '15px', fontWeight: 700,
                  color: activeTab === tab ? '#111' : '#aaa',
                  borderBottom: activeTab === tab ? '3px solid #111' : '3px solid transparent',
                  transition: 'all 0.2s'
                }}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* Order ID & Tickets List */}
          <div style={{ padding: '12px 0 16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', padding: '0 16px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>Order {generateOrderStr(selectedOrder._id, eventMeta?.location, selectedOrder.orderNumber)}</h3>
              <MoreVertical size={20} color="#333" />
            </div>
            <p style={{ color: '#888', fontSize: '13px', margin: '0 0 8px', padding: '0 16px' }}>x{selectedOrder.seatsOriginalCount || selectedOrder.seats?.length || 1} Tickets</p>

            {/* Download All button for multi-seat approved orders */}
            {(selectedOrder.seats?.length || 0) > 1 && ['Approved', 'Active'].includes(selectedOrder.status) && !isTicketBlurred(selectedOrder, userSubscription) && (
              <button
                onClick={async () => {
                  toast.info('Generating your tickets... Please wait.');
                  try {
                    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a5' });
                    const W = 210;
                    const H = 148;

                    const fetchBase64 = async (url) => {
                      if (!url) return null;
                      const jpgUrl = url.replace(/\.webp$/i, '.jpg');
                      const loadImg = (src) => new Promise((resolve) => {
                        const img = new Image();
                        img.crossOrigin = 'Anonymous';
                        img.onload = () => {
                          const canvas = document.createElement('canvas');
                          canvas.width = img.width;
                          canvas.height = img.height;
                          const ctx = canvas.getContext('2d');
                          ctx.drawImage(img, 0, 0);
                          resolve(canvas.toDataURL('image/jpeg', 0.9));
                        };
                        img.onerror = () => resolve(null);
                        img.src = src;
                      });
                      let data = await loadImg(jpgUrl + (jpgUrl.includes('?') ? '&' : '?') + '_cb=' + Date.now());
                      if (data) return data;
                      return await loadImg('https://api.allorigins.win/raw?url=' + encodeURIComponent(jpgUrl));
                    };

                    const imgData = await fetchBase64(image);

                    for (let i = 0; i < selectedOrder.seats.length; i++) {
                      if (i > 0) doc.addPage();
                      
                      const seatStr = selectedOrder.seats[i];
                      const parsed = parseSeat(seatStr);
                      const tId = selectedOrder._id;
                      const oNum = generateOrderStr(tId, eventMeta?.location, selectedOrder.orderNumber);

                      // Background
                      doc.setFillColor(255, 255, 255);
                      doc.rect(0, 0, W, H, 'F');

                      // Blue Header
                      doc.setFillColor(2, 108, 223);
                      doc.rect(0, 0, W, 25, 'F');
                      
                      // Brand
                      doc.setFont('helvetica', 'bolditalic');
                      doc.setFontSize(22);
                      doc.setTextColor(255, 255, 255);
                      doc.text('Ticketmaster', 14, 17);
                      
                      // Status
                      const statusLabel = (selectedOrder.status || 'Active').toUpperCase();
                      doc.setFont('helvetica', 'bold');
                      doc.setFontSize(8);
                      doc.setFillColor(255, 255, 255);
                      doc.roundedRect(W - 46, 7.5, 32, 10, 2, 2, 'F');
                      doc.setTextColor(2, 108, 223);
                      doc.text(statusLabel, W - 30, 14, { align: 'center' });

                      // Ticket Image
                      if (imgData) {
                        doc.addImage(imgData, 'JPEG', 14, 30, 58, 58);
                      } else {
                        doc.setFillColor(240, 240, 240);
                        doc.rect(14, 30, 58, 58, 'F');
                        doc.setFontSize(10);
                        doc.setTextColor(150, 150, 150);
                        doc.text('Ticket Image', 43, 58, { align: 'center' });
                      }

                      // Event Title
                      doc.setFont('helvetica', 'bold');
                      doc.setFontSize(13);
                      doc.setTextColor(20, 20, 20);
                      const title = (selectedOrder.eventTitle || 'Event').toUpperCase();
                      const titleLines = doc.splitTextToSize(title, 92);
                      doc.text(titleLines, 96, 34);
                      const titleEndY = 34 + titleLines.length * 6;

                      // Ticket Type
                      doc.setFont('helvetica', 'normal');
                      doc.setFontSize(9);
                      doc.setTextColor(100, 100, 100);
                      doc.text(selectedOrder.ticketType || parsed.type || 'Standard Ticket', 96, titleEndY + 5);
                      const typeEndY = titleEndY + 14;

                      // Seats Box
                      const boxY = Math.max(typeEndY, 56);
                      let mainSec = (parsed.section || '-').trim();
                      let subSec = '';
                      const parenMatch = mainSec.match(/^(.*?)\s*(\(.*?\))\s*$/);
                      if (parenMatch) {
                        mainSec = parenMatch[1].trim();
                        subSec = parenMatch[2].trim();
                      }

                      const boxH = subSec ? 30 : 28;
                      doc.setFillColor(248, 248, 248);
                      doc.setDrawColor(220, 220, 220);
                      doc.roundedRect(96, boxY, 99, boxH, 3, 3, 'FD');
                      
                      doc.setFontSize(7);
                      doc.setTextColor(130, 130, 130);
                      doc.text('SECTION', 102, boxY + 8);
                      doc.text('ROW',     156, boxY + 8);
                      doc.text('SEAT',    178, boxY + 8);

                      doc.setFont('helvetica', 'bold');
                      doc.setTextColor(20, 20, 20);
                      if (subSec) {
                        doc.setFontSize(11);
                        doc.text(mainSec, 102, boxY + 16, { maxWidth: 50 });
                        doc.setFont('helvetica', 'normal');
                        doc.setFontSize(6);
                        doc.setTextColor(80, 80, 80);
                        doc.text(subSec, 102, boxY + 22, { maxWidth: 50 });
                      } else {
                        const secFontSize = mainSec.length > 15 ? 9 : 11;
                        doc.setFontSize(secFontSize);
                        doc.text(mainSec, 102, boxY + 18, { maxWidth: 50 });
                      }

                      doc.setFont('helvetica', 'bold');
                      doc.setFontSize(11);
                      doc.setTextColor(20, 20, 20);
                      doc.text(String(parsed.row),  156, boxY + 18);
                      doc.text(String(parsed.seat), 178, boxY + 18);

                      // Order Details
                      const orderLabelY = boxY + boxH + 8;
                      doc.setFont('helvetica', 'normal');
                      doc.setFontSize(7);
                      doc.setTextColor(130, 130, 130);
                      doc.text('ORDER ID', 96, orderLabelY);
                      doc.text('TOTAL PAID', 148, orderLabelY);

                      doc.setFont('helvetica', 'bold');
                      doc.setFontSize(11);
                      doc.setTextColor(20, 20, 20);
                      doc.text(String(oNum), 96, orderLabelY + 8, { maxWidth: 48 });
                      doc.text(`${selectedOrder.currency || '$'}${selectedOrder.totalPrice || ''}`, 148, orderLabelY + 8);

                      // QR Code
                      const rawQrData = `TICKET:${tId}`;
                      const qrDataUrl = await QRCode.toDataURL(rawQrData, { width: 250, margin: 1 });
                      const qrY = 95;
                      doc.addImage(qrDataUrl, 'PNG', 14, qrY, 32, 32);

                      doc.setFont('helvetica', 'bold');
                      doc.setFontSize(7);
                      doc.setTextColor(2, 108, 223);
                      doc.text('SCAN AT ENTRANCE', 14, qrY + 36, { maxWidth: 32, align: 'center' });
                      
                      doc.setFillColor(250, 250, 250);
                      doc.rect(0, H - 12, W, 12, 'F');
                      doc.setFont('helvetica', 'normal');
                      doc.setFontSize(7);
                      doc.setTextColor(150, 150, 150);
                      doc.text('(c) 2026 Ticketmaster - Valid for one entry only. Present this ticket at the venue.', W / 2, H - 4, { align: 'center' });
                    }
                    
                    doc.save(`order-${selectedOrder.orderNumber || selectedOrder._id}.pdf`);
                    toast.success('Tickets downloaded successfully!');
                  } catch (e) {
                    console.error('PDF gen err', e);
                    toast.error('Failed to generate tickets. Please try again.');
                  }
                }}
                style={{
                  width: '100%', padding: '14px', border: '2px solid #026cdf',
                  borderRadius: '12px', backgroundColor: '#f0f6ff',
                  color: '#026cdf', fontSize: '15px', fontWeight: 700,
                  cursor: 'pointer', display: 'none', alignItems: 'center',
                  justifyContent: 'center', gap: '8px', marginBottom: '16px',
                  transition: 'all 0.2s ease'
                }}
                onMouseOver={e => { e.currentTarget.style.backgroundColor = '#026cdf'; e.currentTarget.style.color = 'white'; }}
                onMouseOut={e => { e.currentTarget.style.backgroundColor = '#f0f6ff'; e.currentTarget.style.color = '#026cdf'; }}
              >
                <Download size={18} />
                Download All {selectedOrder.seats.length} Tickets
              </button>
            )}

          {activeTab === 'Tickets' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
              <div>
                {['Approved', 'Active', 'Transferred'].includes(selectedOrder.status) ? (
                  selectedOrder.seats.map((seatStr, idx) => (
                    <TicketStub
                      key={idx}
                      seatIndex={idx}
                      seatString={seatStr}
                      ticketId={selectedOrder._id}
                      orderNumber={generateOrderStr(selectedOrder._id, eventMeta?.location, selectedOrder.orderNumber)}
                      onTransfer={handleTransfer}
                      onSell={handleSell}
                      eventImage={image}
                      eventTitle={selectedOrder.eventTitle}
                      currency={selectedOrder.currency}
                      totalPrice={selectedOrder.totalPrice}
                      status={selectedOrder.status}
                      allSeats={selectedOrder.seats}
                      ticketType={selectedOrder.ticketType}
                      userSubscription={userSubscription}
                      purchaseDate={selectedOrder.purchaseDate}
                    />
                  ))
                ) : (
                  <div style={{ padding: '28px 20px', backgroundColor: '#fffdf5', borderRadius: '16px', border: '1.5px solid #ffe082', margin: '16px 0', textAlign: 'center' }}>
                    <div style={{
                      width: '60px', height: '60px', borderRadius: '50%',
                      backgroundColor: '#fff8e1', display: 'flex', alignItems: 'center',
                      justifyContent: 'center', margin: '0 auto 12px', fontSize: '28px'
                    }}>
                      ⏳
                    </div>
                    <h3 style={{ margin: '0 0 8px', fontSize: '19px', fontWeight: 800, color: '#b45309' }}>
                      {selectedOrder.surchargeFee > 0 && selectedOrder.paymentStatus !== 'Paid' 
                        ? 'M-Pesa Payment Required to Reveal Tickets' 
                        : 'Tickets Pending Approval'}
                    </h3>
                    <p style={{ margin: '0 0 16px', color: '#666', fontSize: '13px', lineHeight: 1.6, maxWidth: '420px', marginLeft: 'auto', marginRight: 'auto' }}>
                      {selectedOrder.surchargeFee > 0 && selectedOrder.paymentStatus !== 'Paid'
                        ? `This order includes ${selectedOrder.extraTickets || 0} extra ticket(s). Tickets, barcodes, and entry QR codes remain hidden until the KES ${selectedOrder.surchargeFee} surcharge is paid.`
                        : 'Tickets, seat allocations, barcodes, and QR codes are hidden until your order is reviewed and approved. Once approved, full ticket access will appear here.'}
                    </p>

                    {/* ⏱ 15-minute hold timer warning */}
                    {selectedOrder.paymentStatus === 'Pending' && selectedOrder.purchaseDate && (() => {
                      const holdExpiresAt = new Date(selectedOrder.purchaseDate).getTime() + 15 * 60 * 1000;
                      const holdRemainingMs = Math.max(0, holdExpiresAt - now);
                      const holdMin = Math.floor(holdRemainingMs / 60000);
                      const holdSec = Math.floor((holdRemainingMs % 60000) / 1000);
                      return holdRemainingMs > 0 ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'center', marginBottom: '14px', backgroundColor: '#fff3e0', padding: '8px 16px', borderRadius: '8px', border: '1px solid #ffcc80' }}>
                          <Clock size={14} color="#f57c00" />
                          <span style={{ fontSize: '12px', fontWeight: 700, color: '#e65100' }}>
                            Seat hold expires in {holdMin}:{String(holdSec).padStart(2, '0')} — complete payment to secure seats
                          </span>
                        </div>
                      ) : null;
                    })()}

                    {selectedOrder.surchargeFee > 0 && selectedOrder.paymentStatus !== 'Paid' && (
                      <div style={{ maxWidth: '360px', margin: '0 auto', textAlign: 'left', backgroundColor: 'white', padding: '18px', borderRadius: '14px', border: '1px solid #ffd54f', boxShadow: '0 4px 12px rgba(245,158,11,0.1)' }}>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#333', marginBottom: '6px', textTransform: 'uppercase' }}>
                          M-Pesa Mobile Number
                        </label>
                        <input
                          type="tel"
                          placeholder="e.g. 0712345678"
                          value={retryPhone}
                          onChange={e => setRetryPhone(e.target.value)}
                          style={{
                            width: '100%', padding: '12px 14px', borderRadius: '8px',
                            border: '1.5px solid #cbd5e1', fontSize: '15px', outline: 'none',
                            marginBottom: '10px', boxSizing: 'border-box'
                          }}
                        />
                        {/* Pay via M-Pesa button with cooldown */}
                        <button
                          onClick={() => handlePayPendingExtra(selectedOrder._id, selectedOrder.surchargeFee)}
                          disabled={retryLoading || stkCooldown > 0}
                          style={{
                            width: '100%', padding: '14px', borderRadius: '8px', border: 'none',
                            backgroundColor: (retryLoading || stkCooldown > 0) ? '#9e9e9e' : '#00843d',
                            color: 'white', fontSize: '15px', fontWeight: 800,
                            cursor: (retryLoading || stkCooldown > 0) ? 'not-allowed' : 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                            boxShadow: '0 4px 12px rgba(0,132,61,0.25)', marginBottom: '8px'
                          }}
                        >
                          {retryLoading
                            ? 'Sending STK Push...'
                            : stkCooldown > 0
                              ? `⏱ Resend available in ${stkCooldown}s`
                              : `Pay KES ${selectedOrder.surchargeFee} via M-Pesa`}
                        </button>
                        {/* "I Have Paid" / Verify Payment button */}
                        <button
                          onClick={() => handleVerifyPayment(selectedOrder._id)}
                          disabled={verifyLoading}
                          style={{
                            width: '100%', padding: '12px', borderRadius: '8px',
                            border: '2px solid #026cdf', backgroundColor: 'white',
                            color: '#026cdf', fontSize: '14px', fontWeight: 700,
                            cursor: verifyLoading ? 'not-allowed' : 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
                          }}
                        >
                          <CheckCircle size={16} />
                          {verifyLoading ? 'Checking with M-Pesa...' : 'I Have Paid — Check Status'}
                        </button>

                        {/* Inline result panel when payment not yet found */}
                        {verifyResult && !verifyResult.found && (
                          <div style={{
                            marginTop: '12px', backgroundColor: '#fff8f0', border: '1.5px solid #fca044',
                            borderRadius: '10px', padding: '14px 16px', textAlign: 'left'
                          }}>
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                              <span style={{ fontSize: '20px', flexShrink: 0 }}>⚠️</span>
                              <div style={{ flex: 1 }}>
                                <p style={{ margin: '0 0 8px', fontSize: '13px', fontWeight: 700, color: '#92400e' }}>
                                  Payment not yet confirmed
                                </p>
                                <p style={{ margin: '0 0 10px', fontSize: '12px', color: '#78350f', lineHeight: 1.5 }}>
                                  {verifyResult.message || 'We couldn\'t find a completed M-Pesa payment yet.'}
                                </p>
                                <p style={{ margin: '0 0 4px', fontSize: '12px', color: '#78350f', fontWeight: 600 }}>
                                  What to do:
                                </p>
                                <ul style={{ margin: '0 0 10px', paddingLeft: '18px', fontSize: '12px', color: '#78350f', lineHeight: 1.7 }}>
                                  <li>Check your phone — you may have a pending M-Pesa PIN prompt</li>
                                  <li>If the STK push didn't arrive, enter your number above and tap <strong>Pay via M-Pesa</strong></li>
                                  <li>If you already paid, wait 30 seconds then click <strong>Check Status</strong> again</li>
                                  <li>If money was deducted but no confirmation, contact <strong>M-Pesa support (234)</strong></li>
                                </ul>
                                <button
                                  onClick={() => setVerifyResult(null)}
                                  style={{
                                    background: 'none', border: 'none', color: '#b45309', fontSize: '12px',
                                    fontWeight: 700, cursor: 'pointer', padding: 0, textDecoration: 'underline'
                                  }}
                                >
                                  Dismiss
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Cancel Reservation button */}
                    <div style={{ marginTop: '16px' }}>
                      <button
                        onClick={() => handleCancelReservation(selectedOrder._id)}
                        disabled={cancelLoading}
                        style={{
                          background: 'none', border: 'none', color: '#ef4444', fontSize: '13px',
                          fontWeight: 700, cursor: cancelLoading ? 'not-allowed' : 'pointer',
                          display: 'flex', alignItems: 'center', gap: '6px', margin: '0 auto',
                          opacity: cancelLoading ? 0.6 : 1
                        }}
                      >
                        <XCircle size={15} />
                        {cancelLoading ? 'Cancelling...' : 'Cancel Reservation & Release Seats'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Map & Directions */}
              <div style={{ border: '1px solid #eee', borderRadius: '12px', overflow: 'hidden', backgroundColor: 'white' }}>
                <iframe
                  width="100%"
                  height="220"
                  frameBorder="0"
                  style={{ border: 0, display: 'block' }}
                  src={getMapIframeSrc(eventMeta?.location, eventMeta?.mapLink)}
                  allowFullScreen
                  title="Event Location"
                ></iframe>
                <button 
                  className="interactive-btn"
                  onClick={() => window.open(getDirectionsUrl(eventMeta?.location, eventMeta?.mapLink), '_blank')}
                  style={{ width: '100%', padding: '16px', border: 'none', backgroundColor: '#f0f0f0', color: '#111', fontSize: '16px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                  onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#e0e0e0'}
                  onMouseOut={(e) => e.currentTarget.style.backgroundColor = '#f0f0f0'}
                >
                  <Navigation size={18} color="white" />
                  Get Directions
                </button>
              </div>



              {/* Promotion Banner */}
              <div style={{ border: '1px solid #eee', borderRadius: '12px', overflow: 'hidden', backgroundColor: 'white' }}>
                <div style={{ display: 'flex', backgroundColor: '#111', color: 'white', minHeight: '160px' }}>
                   {/* Left side: Image and details */}
                   <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
                     {image ? (
                       <img src={image} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.4 }} onError={(e) => { e.target.onerror = null; e.target.src = "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80"; }} />
                     ) : (
                       <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(135deg, #026cdf, #004aad)', opacity: 0.4 }}></div>
                     )}
                     <div style={{ position: 'relative', zIndex: 1, padding: '20px 16px', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', background: 'linear-gradient(to top, rgba(0,0,0,0.8) 0%, transparent 100%)', boxSizing: 'border-box' }}>
                        <div style={{ fontSize: '10px', fontWeight: 700, color: '#ccc', marginBottom: '6px', letterSpacing: '0.5px' }}>{eventMeta?.date?.toUpperCase() || 'UPCOMING EVENT'}</div>
                        <div style={{ fontSize: '15px', fontWeight: 800, lineHeight: 1.3, marginBottom: '6px', textTransform: 'uppercase' }}>{selectedOrder.eventTitle}</div>
                        <div style={{ fontSize: '11px', color: '#aaa' }}>{eventMeta?.location || 'Venue'}</div>
                     </div>
                   </div>
                   {/* Right side: YOU GOT TICKETS! */}
                   <div style={{ flex: '0 0 140px', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', backgroundColor: '#1a1a1a', borderLeft: '1px solid #333' }}>
                     <div style={{ textAlign: 'center', letterSpacing: '0.5px' }}>
                        {selectedOrder.status === 'Pending' ? (
                          <>
                            <div style={{ fontSize: '14px', fontWeight: 800, lineHeight: 1.4, color: '#f59e0b' }}>AWAITING</div>
                            <div style={{ fontSize: '14px', fontWeight: 800, lineHeight: 1.4, borderBottom: "3px solid #f59e0b", paddingBottom: "4px", display: 'inline-block', color: '#f59e0b' }}>APPROVAL</div>
                          </>
                        ) : (
                          <>
                            <div style={{ fontSize: '18px', fontWeight: 800, lineHeight: 1.4 }}>YOU GOT</div>
                            <div style={{ fontSize: '18px', fontWeight: 800, lineHeight: 1.4, borderBottom: "3px solid #026cdf", paddingBottom: "4px", display: 'inline-block' }}>TICKETS!</div>
                          </>
                        )}
                      </div>
                     </div>
                   </div>
                <div style={{ padding: '20px 16px', backgroundColor: '#f0f0f0' }}>
                  <h4 style={{ margin: '0 0 8px', fontSize: '16px', fontWeight: 800, color: '#111' }}>Post on Social Media</h4>
                  <p style={{ margin: 0, color: '#666', fontSize: '14px', lineHeight: 1.5 }}>
                    Build hype for the event, and share that you got tickets with your friends and family
                  </p>
                </div>
              </div>
            </div>
          )}
          {activeTab === 'Extras' && (
            <div style={{ textAlign: 'center', padding: '40px 0', color: '#aaa' }}>No extras available for this order.</div>
          )}
          </div>
        </div>
      </div>
    );
  }

  // Orders list view
  const FREE_LIFETIME_LIMIT = 2;
  const isVIP = isSuperAdmin || userSubscription === 'VIP';
  const isFree = !isSuperAdmin && userSubscription === 'Free';

  // Free: count all tickets ever purchased (lifetime)
  const lifetimeUsed = tickets.reduce((total, ticket) => {
    return total + (ticket.seatsOriginalCount || (ticket.seats ? ticket.seats.length : 1));
  }, 0);

  const usagePercent = isFree ? Math.min(100, (lifetimeUsed / FREE_LIFETIME_LIMIT) * 100) : 0;

  return (
    <div className="page my-tickets-page premium-gradient-bg" style={{ minHeight: "100vh" }}>
      <div style={{ backgroundColor: 'white', padding: '20px 16px', borderBottom: '1px solid #eee' }}>
        <h1 style={{ fontSize: '24px', fontWeight: 800, margin: '0 0 16px' }}>My Tickets</h1>
        
        {/* Usage Progress */}
        <div className="glass-panel" style={{ padding: "20px" }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '8px' }}>
            <div>
              <div style={{ fontSize: '13px', fontWeight: 700, color: '#666', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                {isSuperAdmin ? 'Admin Access' : isFree ? 'Lifetime Free Usage' : 'Subscription Plan'}
              </div>
              <div style={{ fontSize: '15px', fontWeight: 800, color: '#111', marginTop: '2px' }}>
                {isSuperAdmin ? 'Super Admin (Unlimited Access)' : isVIP ? `${lifetimeUsed} Tickets (VIP Plan)` : `${lifetimeUsed} of ${FREE_LIFETIME_LIMIT} Lifetime Tickets`}
              </div>
            </div>
            {!isVIP && (
              <button 
                onClick={() => navigate('/pricing')}
                style={{ background: 'none', border: 'none', color: '#026cdf', fontSize: '13px', fontWeight: 700, padding: 0, cursor: 'pointer', textDecoration: 'underline' }}
              >
                Upgrade Plan
              </button>
            )}
          </div>
          {!isVIP && (
            <div style={{ width: '100%', height: '8px', backgroundColor: '#e0e0e0', borderRadius: '4px', overflow: 'hidden' }}>
              <div style={{ width: `${usagePercent}%`, height: '100%', backgroundColor: usagePercent >= 100 ? '#ef4444' : usagePercent >= 80 ? '#f59e0b' : '#026cdf', transition: 'width 0.3s' }}></div>
            </div>
          )}
          {!isVIP && FREE_LIFETIME_LIMIT - lifetimeUsed === 1 && (
            <p style={{ margin: '8px 0 0', fontSize: '12px', color: '#f59e0b', fontWeight: 600 }}>⚠️ Only 1 free ticket left for your account!</p>
          )}
          {!isVIP && FREE_LIFETIME_LIMIT - lifetimeUsed <= 0 && (
            <p style={{ margin: '8px 0 0', fontSize: '12px', color: '#ef4444', fontWeight: 600 }}>⚠️ You have reached your 2 free lifetime tickets limit. Upgrade to VIP to book more.</p>
          )}
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px', color: '#aaa' }}>Loading tickets...</div>
      ) : tickets.length > 0 ? (
        <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {tickets.map(ticket => {
            const image = getEventImage(ticket);
            const meta = getEventMeta(ticket);
            const blurred = isTicketBlurred(ticket, userSubscription);
            return (
              <div
                key={ticket._id}
                onClick={() => !blurred && setSelectedOrder(ticket)}
                className="ticket-card-premium"
                style={{ position: 'relative', cursor: blurred ? 'default' : 'pointer' }}
              >
                {/* Blur paywall overlay for Free-tier expired tickets */}
                {blurred && (
                  <BlurPaywall onUpgrade={() => navigate('/pricing')} />
                )}

                {/* Event Banner */}
                <div className="ticket-image-container" style={{ position: 'relative', width: '100%', height: '140px', overflow: 'hidden', filter: blurred ? 'blur(5px)' : 'none' }}>{image ? <img src={image} alt={ticket.eventTitle} style={{ width: '100%', height: '140px', objectFit: 'cover', display: 'block' }} onError={(e) => { e.target.onerror = null; e.target.src = "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80"; }} />
                  : <div style={{ width: '100%', height: '140px', background: 'linear-gradient(135deg, #026cdf, #004aad)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <TicketIcon size={48} color="rgba(255,255,255,0.4)" /></div>}</div>

                {/* Order Info */}
                <div style={{ padding: '14px 16px', filter: blurred ? 'blur(5px)' : 'none', userSelect: blurred ? 'none' : 'auto' }}>
                  {meta?.date && <p style={{ color: '#026cdf', fontSize: '12px', fontWeight: 600, margin: '0 0 4px' }}>{meta.date}</p>}
                  <h3 style={{ fontSize: "18px", fontWeight: 900, margin: "0 0 8px", letterSpacing: "0.5px" }}>{ticket.eventTitle}</h3>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: ticket.status === 'Pending' ? '#b45309' : '#666', fontSize: '13px', fontWeight: ticket.status === 'Pending' ? 700 : 400 }}>
                      {ticket.status === 'Pending' ? '🔒 Tickets hidden until approved' : (meta?.location || 'View Order')}
                    </span>
                    <span style={{ color: '#333', fontSize: '13px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <TicketIcon size={14} /> x{ticket.seatsOriginalCount || ticket.seats?.length || 1}
                    </span>
                  </div>
              {/* 24h Free countdown banner */}
                {!blurred && userSubscription === 'Free' && ticket.status !== 'Pending' && (() => {
                  const ms = getFreeCountdownMs(ticket, userSubscription);
                  const label = formatCountdown(ms);
                  if (!label) return null;
                  return (
                    <div style={{ backgroundColor: '#fff3e0', borderTop: '1px solid #ffcc80', padding: '6px 16px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Clock size={12} color="#f57c00" />
                      <span style={{ fontSize: '11px', fontWeight: 700, color: '#e65100' }}>
                        Free preview expires in {label} — Upgrade to keep access
                      </span>
                    </div>
                  );
                })()}
                {/* Status badge */}
                <div style={{ padding: '0 16px 14px', filter: blurred ? 'blur(5px)' : 'none', userSelect: blurred ? 'none' : 'auto' }}>
                  <span style={{
                    display: 'inline-block', padding: '4px 12px', borderRadius: '20px', fontSize: '11px', fontWeight: 700,
                    backgroundColor:
                      ticket.status === 'Active' ? '#e8f5e9' :
                      ticket.status === 'Approved' ? '#e8f5e9' :
                      ticket.status === 'Transferred' ? '#e3f2fd' :
                      ticket.status === 'Expired' ? '#f3f3f3' :
                      ticket.status === 'Rejected' ? '#fce4ec' :
                      ticket.status === 'Cancelled' ? '#f3f4f6' : '#fff8e1',
                    color:
                      ticket.status === 'Active' ? '#2e7d32' :
                      ticket.status === 'Approved' ? '#2e7d32' :
                      ticket.status === 'Transferred' ? '#1565c0' :
                      ticket.status === 'Expired' ? '#9e9e9e' :
                      ticket.status === 'Rejected' ? '#c62828' :
                      ticket.status === 'Cancelled' ? '#6b7280' : '#f57f17'
                  }}>
                    {ticket.status === 'Pending' && ticket.surchargeFee > 0 && ticket.paymentStatus !== 'Paid'
                      ? 'Pending M-Pesa Payment'
                      : (ticket.status || 'Active')}
                  </span>
                </div>
              </div>
            </div>
          );
          })}
        </div>
      ) : (
        <div style={{ textAlign: 'center', padding: '80px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ width: '80px', height: '80px', backgroundColor: '#f0f5ff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '24px' }}>
            <TicketIcon size={40} color="#026cdf" />
          </div>
          <h2 style={{ fontSize: '20px', fontWeight: 700, marginBottom: '8px' }}>No tickets yet</h2>
          <p style={{ color: '#888', marginBottom: '32px' }}>When you buy tickets, they'll show up here.</p>
          <button className="btn-primary" style={{ maxWidth: '200px' }} onClick={() => navigate('/')}>Find Tickets</button>
        </div>
      )}

      {/* 🎉 Approval Celebration Modal */}
      {celebration && (
        <div style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.75)', zIndex: 9999,
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px'
        }}>
          <div style={{
            background: 'linear-gradient(135deg, #026cdf, #004aad)', borderRadius: '24px',
            padding: '40px 32px', maxWidth: '340px', width: '100%', textAlign: 'center',
            boxShadow: '0 24px 64px rgba(2,108,223,0.5)', color: 'white', position: 'relative'
          }}>
            <div style={{ fontSize: '56px', marginBottom: '12px' }}>🎉</div>
            <h2 style={{ fontSize: '24px', fontWeight: 900, margin: '0 0 10px' }}>Tickets Approved!</h2>
            {celebration.eventTitle ? (
              <p style={{ fontSize: '15px', opacity: 0.85, margin: '0 0 6px' }}>
                <strong>{celebration.eventTitle}</strong>
              </p>
            ) : null}
            <p style={{ fontSize: '13px', opacity: 0.7, margin: '0 0 24px', lineHeight: 1.5 }}>
              Your M-Pesa payment was confirmed. Your seats are now secured — download your tickets!
            </p>
            <button
              onClick={() => { setCelebration(null); navigate('/mytickets'); }}
              style={{
                width: '100%', padding: '14px', backgroundColor: 'white', color: '#026cdf',
                border: 'none', borderRadius: '12px', fontSize: '15px', fontWeight: 800, cursor: 'pointer'
              }}
            >
              View My Tickets
            </button>
            <button
              onClick={() => setCelebration(null)}
              style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.6)', fontSize: '13px', cursor: 'pointer', marginTop: '12px' }}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
