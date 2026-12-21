require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Resend } = require('resend');
const cloudinary = require('cloudinary').v2;
const multer = require('multer');

const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const crypto = require('crypto');
const cron = require('node-cron');

const User = require('./models/User');
const Ticket = require('./models/Ticket');
const Event = require('./models/Event');
const Notification = require('./models/Notification');
const Setting = require('./models/Setting');
const CryptoPayment = require('./models/CryptoPayment');
const FailedEmail = require('./models/FailedEmail');
const { generateTicketPDF } = require('./utils/pdfGenerator');


// Resend setup
const resend = new Resend(process.env.RESEND_API_KEY);
const FROM_EMAIL = process.env.FROM_EMAIL || 'noreply@ticketmaster.app';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@ticketmaster.app';

// Cloudinary setup
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

// Multer â€” store upload in memory, then stream to Cloudinary
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG, PNG, WebP, and GIF images are allowed.'));
    }
  }
});

// Email Helpers

/** Save a failed send so the retry cron can pick it up later */
async function recordFailedEmail(type, to, payload, errMsg) {
  try {
    const MAX_RETRIES = 5;
    await FailedEmail.create({ type, to, payload, lastError: String(errMsg), status: 'pending', nextRetryAt: new Date() });
  } catch (e) {
    console.error('Could not persist failed email record:', e.message);
  }
}

async function sendWelcomeEmail(toEmail) {
  try {
    await resend.emails.send({
      to: toEmail,
      from: FROM_EMAIL,
      subject: 'Welcome to Ticketmaster!',
      html: `
        <div style="font-family:Inter,sans-serif;max-width:600px;margin:auto;background:#f9f9f9;border-radius:12px;overflow:hidden">
          <div style="background:#026cdf;padding:32px;text-align:center">
            <h1 style="color:white;font-style:italic;margin:0;font-size:32px">Ticketmaster</h1>
          </div>
          <div style="padding:32px">
            <h2 style="color:#1a1a1a">Welcome aboard!</h2>
            <p style="color:#555;line-height:1.6">Your account has been created successfully. Start discovering and booking tickets for the best live events near you.</p>
            <a href="https://tkmaster.onrender.com" style="display:inline-block;margin-top:16px;padding:12px 28px;background:#026cdf;color:white;border-radius:8px;text-decoration:none;font-weight:bold">Browse Events</a>
          </div>
          <div style="padding:16px 32px;background:#eee;font-size:12px;color:#999;text-align:center">
            &copy; 2026 Ticketmaster. All rights reserved.
          </div>
        </div>
      `
    });
  } catch (err) {
    console.error('Resend welcome email error:', err.message);
    await recordFailedEmail('welcome', toEmail, {}, err.message);
  }
}

function formatSeatsForEmail(seats) {
  return seats.map(s => {
    return s.replace(/Section:\s*Section/i, 'Section').replace(/Seat Number:/i, 'Seat:');
  }).join('<br/>');
}

async function sendBookingConfirmationEmail(toEmail, ticket) {
  try {



    const formattedSeats = formatSeatsForEmail(ticket.seats);
    // Fetch Event Image (check ticket.eventImage first, or query Event document)
    let eventImage = ticket.eventImage || null;
    if (!eventImage && ticket.eventId && ticket.eventId !== 'trending' && mongoose.Types.ObjectId.isValid(ticket.eventId)) {
      try {
        const eventDoc = await Event.findById(ticket.eventId);
        if (eventDoc && eventDoc.image) eventImage = eventDoc.image;
      } catch (_) {}
    }

    // Prepare banner image for HTML email
    const appBaseUrl = process.env.APP_URL || '';
    let emailBannerUrl = null;
    if (eventImage) {
      if (eventImage.startsWith('http://') || eventImage.startsWith('https://')) {
        emailBannerUrl = eventImage;
      } else if (appBaseUrl && (eventImage.startsWith('/') || eventImage.startsWith('images/'))) {
        emailBannerUrl = `${appBaseUrl.replace(/\/$/, '')}/${eventImage.replace(/^\//, '')}`;
      }
    }

    const bannerHtml = emailBannerUrl ? `
      <div style="width:100%;max-height:240px;overflow:hidden;background:#111;">
        <img src="${emailBannerUrl}" alt="${ticket.eventTitle}" style="width:100%;height:auto;max-height:240px;object-fit:cover;display:block;" />
      </div>
    ` : '';

    const attachments = [];

    // Generate PDF for each seat
    const approxPrice = (ticket.totalPrice / (ticket.seats.length || 1));
    for (let i = 0; i < (ticket.seats || []).length; i++) {
      const seat = ticket.seats[i];
      try {
        const pdfBuffer = await generateTicketPDF({
          ticketId: ticket._id,
          eventTitle: ticket.eventTitle,
          eventImage,
          seatString: seat,
          orderNumber: ticket.orderNumber,
          currency: ticket.currency,
          totalPrice: approxPrice,
          status: 'Active',
          ticketType: ticket.ticketType
        });
        attachments.push({
          content: pdfBuffer.toString('base64'),
          filename: `Ticket-${i+1}.pdf`,
          content_type: 'application/pdf'
        });
      } catch (pdfErr) {
        console.error('Failed to generate PDF for booking email:', pdfErr);
      }
    }

    await resend.emails.send({
      to: toEmail,
      from: FROM_EMAIL,
      subject: `Booking Confirmed: ${ticket.eventTitle}`,
      html: `
        <div style="font-family:Inter,sans-serif;max-width:600px;margin:auto;background:#f9f9f9;border-radius:12px;overflow:hidden;border:1px solid #e5e5e5">
          <div style="background:#026cdf;padding:24px 32px;text-align:center">
            <h1 style="color:white;font-style:italic;margin:0;font-size:32px">Ticketmaster</h1>
          </div>
          ${bannerHtml}
          <div style="padding:32px;background:white">
            <h2 style="color:#1a1a1a;margin-top:0">Booking Confirmed! ✅</h2>
            <p style="color:#555">Here are your booking details:</p>
            <div style="background:#f9f9f9;border-radius:8px;padding:20px;margin:16px 0;border:1px solid #e5e5e5">
              <p style="margin:0 0 8px"><strong>Event:</strong> ${ticket.eventTitle}</p>
              <p style="margin:0 0 8px"><strong>Total Paid:</strong> <span style="color:#026cdf;font-size:18px">${ticket.currency || '$'}${ticket.totalPrice}</span></p>
              <p style="margin:0 0 8px"><strong>Seats:</strong></p>
              <p style="margin:0;color:#333;line-height:1.6">${formattedSeats}</p>
            </div>
            
            <p style="color:#888;font-size:13px">Booking ID: <code>${ticket._id}</code></p>
            <p style="color:#666;font-size:13px;margin-top:16px;"><strong>Note:</strong> We have attached your official PDF tickets to this email!</p>
          </div>
          <div style="padding:16px 32px;background:#eee;font-size:12px;color:#999;text-align:center">
            &copy; 2026 Ticketmaster. All rights reserved.
          </div>
        </div>
      `,
      attachments: attachments
    });
  } catch (err) {
    console.error('Resend booking email error:', err.message);
    await recordFailedEmail('booking', toEmail, { ticketId: ticket._id, eventTitle: ticket.eventTitle, seats: ticket.seats, totalPrice: ticket.totalPrice, currency: ticket.currency }, err.message);
  }
}


const app = express();
app.set('trust proxy', 1); // Required for express-rate-limit behind Render/proxies
const http = require('http');
const { Server } = require('socket.io');

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.APP_URL || "*",
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: true
  }
});

app.set('io', io);

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);
  
  socket.on('join', (userId) => {
    socket.join(userId);
    console.log(`User ${userId} joined room`);
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
  });
});

// --- Rate Limiters ---
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Too many attempts. Please try again after 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false }
});

const forgotPasswordLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: { error: 'Too many password reset requests. Please wait an hour before trying again.' },
  validate: { xForwardedForHeader: false }
});

const ticketActionLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 30,
  message: { error: 'Too many ticketing actions. Please slow down.' },
  validate: { xForwardedForHeader: false },
  skip: (req) => req.user && req.user.role === 'superadmin'
});

// Input Validation Middleware
const validateAuth = (req, res, next) => {
  const { email, password } = req.body;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || !emailRegex.test(email)) return res.status(400).json({ error: 'A valid email is required' });
  if (!password || password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  next();
};

// --- Security Middleware ---
// 1. Helmet for secure HTTP headers with strict CSP
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "blob:", "https://res.cloudinary.com"],
      connectSrc: ["'self'", process.env.APP_URL || "*"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      frameSrc: ["'self'", "https://www.google.com", "https://maps.google.com", "https://*.google.com", "https://*.openstreetmap.org"],
    }
  }
}));

// 2. CORS configuration (Restricted to known origins)
app.use(cors({
  origin: process.env.APP_URL || '*', // Restrict to frontend URL in production
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true
}));

// 3. Body parsers with limits
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ limit: '5mb', extended: true }));

// 4. Prevent NoSQL Injection (Safe implementation for Express 5)
app.use((req, res, next) => {
  if (req.body) mongoSanitize.sanitize(req.body, { replaceWith: '_' });
  if (req.params) mongoSanitize.sanitize(req.params, { replaceWith: '_' });
  // Note: req.query is skipped due to Express 5 getter constraints
  next();
});


// Database Connection
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('MongoDB Connected'))
  .catch(err => console.error('MongoDB Connection Error:', err));

// Auth Middleware
const authMiddleware = (req, res, next) => {
  const token = req.header('Authorization');
  if (!token) return res.status(401).json({ error: 'No token, authorization denied' });
  
  try {
    const decoded = jwt.verify(token.replace('Bearer ', ''), process.env.JWT_SECRET);
    req.user = decoded.user;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Token is not valid' });
  }
};

const adminMiddleware = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user || (user.role !== 'admin' && user.role !== 'superadmin')) {
      return res.status(403).json({ error: 'Admin access denied' });
    }
    next();
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
};

const superAdminMiddleware = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user || user.role !== 'superadmin') {
      return res.status(403).json({ error: 'Super Admin access denied' });
    }
    next();
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
};

const eventManagerMiddleware = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user || !['admin', 'superadmin', 'event_manager'].includes(user.role)) {
      return res.status(403).json({ error: 'Event Manager access denied' });
    }
    next();
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
};

// --- ROUTES ---

// 1. Register
app.post('/api/auth/register', authLimiter, validateAuth, async (req, res) => {
  try {
    const { email, password } = req.body;
    let user = await User.findOne({ email });
    if (user) return res.status(400).json({ error: 'User already exists' });

    user = new User({ email, password });
    await user.save();

    const payload = { user: { id: user.id } };
    const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1d' });

    // Send welcome email
    sendWelcomeEmail(email);

    res.json({ token, user: { id: user.id, email: user.email, role: user.role } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Lightweight health check for fast cold-start wakeups
app.get('/api/health', (req, res) => res.json({ ok: true }));

// 2. Login
app.post('/api/auth/login', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ error: 'Invalid credentials' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ error: 'Invalid credentials' });

    if (user.banned) {
      const isMultiDevice = user.bannedReason && user.bannedReason.toLowerCase().includes('multi-device');
      if (isMultiDevice) {
        const waMsg = encodeURIComponent(`Hello Admin, I am trying to log in to my account (${user.email}) from a different device. Please assist.`);
        return res.status(403).json({
          error: `Login from a different device detected. Please contact the administrator on WhatsApp at +254108441326 to authorize this device.`,
          contactAdmin: true,
          whatsapp: '+254108441326',
          whatsappLink: `https://wa.me/254108441326?text=${waMsg}`
        });
      }
      const reason = user.bannedReason ? ` Reason: ${user.bannedReason}` : '';
      return res.status(403).json({ error: `Your account has been banned.${reason}` });
    }

    // ── Device tracking + auto-ban on multi-device login ─────────────────────
    const ua = req.headers['user-agent'] || 'Unknown';
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const deviceId = crypto.createHash('sha256').update(ua + ip).digest('hex').slice(0, 16);

    // Build a human-readable label from the user-agent string
    const getBrowserLabel = (uaStr) => {
      let browser = 'Unknown Browser';
      let os = 'Unknown OS';
      if (/Edg\//.test(uaStr)) browser = 'Edge';
      else if (/OPR\/|Opera/.test(uaStr)) browser = 'Opera';
      else if (/Chrome\//.test(uaStr)) browser = 'Chrome';
      else if (/Firefox\//.test(uaStr)) browser = 'Firefox';
      else if (/Safari\//.test(uaStr)) browser = 'Safari';
      if (/Windows NT/.test(uaStr)) os = 'Windows';
      else if (/Mac OS X/.test(uaStr)) os = 'macOS';
      else if (/Android/.test(uaStr)) os = 'Android';
      else if (/iPhone|iPad/.test(uaStr)) os = 'iOS';
      else if (/Linux/.test(uaStr)) os = 'Linux';
      return `${browser} on ${os}`;
    };

    const label = getBrowserLabel(ua);
    const isKnownDevice = user.devices.some(d => d.deviceId === deviceId);
    const hasExistingDevices = user.devices.length > 0;
    const isPrivilegedRole = ['admin', 'superadmin', 'event_manager'].includes(user.role);

    // ── Auto-ban: new device detected on account that already has a known device ──
    if (!isKnownDevice && hasExistingDevices && !isPrivilegedRole) {
      // Record the new (suspicious) device before banning so admins can see both
      user.devices.push({ deviceId, label, ip, lastSeen: new Date() });
      user.banned = true;
      user.bannedReason = `Multi-device login detected. Original device: "${user.devices[0].label}". New login from: "${label}" (IP: ${ip}).`;
      await user.save();
      const waMsg = encodeURIComponent(`Hello Admin, I am trying to log in to my account (${user.email}) from a different device (${label}). Please authorize my device.`);
      return res.status(403).json({
        error: `Login from a different device detected. Please contact the administrator on WhatsApp at +254108441326 to authorize this device.`,
        contactAdmin: true,
        whatsapp: '+254108441326',
        whatsappLink: `https://wa.me/254108441326?text=${waMsg}`
      });
    }

    // Update lastSeen for known device, or add new device entry (for privileged accounts)
    const existingIdx = user.devices.findIndex(d => d.deviceId === deviceId);
    if (existingIdx >= 0) {
      user.devices[existingIdx].lastSeen = new Date();
    } else {
      user.devices.push({ deviceId, label, ip, lastSeen: new Date() });
      if (user.devices.length > 10) {
        user.devices.sort((a, b) => b.lastSeen - a.lastSeen);
        user.devices = user.devices.slice(0, 10);
      }
    }
    await User.updateOne({ _id: user._id }, { $set: { devices: user.devices } });
    // ─────────────────────────────────────────────────────────────────────────

    const payload = { user: { id: user.id, role: user.role } };
    const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1d' });

    res.json({ token, user: { id: user.id, email: user.email, role: user.role } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});



// 3. Get User Profile
app.get('/api/auth/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    res.json(user);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// 3b. Forgot Password â€” sends reset link via email
app.post('/api/auth/forgot-password', forgotPasswordLimiter, async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ error: 'No account with that email exists.' });

    // Generate a secure random token
    const crypto = require('crypto');
    const resetToken = crypto.randomBytes(32).toString('hex');
    
    // Hash token before saving to DB
    const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');
    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpires = Date.now() + 3600000; // 1 hour
    await user.save();

    const APP_URL = process.env.APP_URL || 'https://tkmaster.onrender.com';
    // Send the UNHASHED token via email
    const resetUrl = `${APP_URL}/reset-password?token=${resetToken}&email=${encodeURIComponent(email)}`;

    try {
      await resend.emails.send({
        to: email,
        from: FROM_EMAIL,
        subject: 'Reset your Ticketmaster password ðŸ”‘',
        html: `
          <div style="font-family:Inter,sans-serif;max-width:600px;margin:auto;background:#f9f9f9;border-radius:12px;overflow:hidden">
            <div style="background:#026cdf;padding:32px;text-align:center">
              <h1 style="color:white;font-style:italic;margin:0;font-size:32px">Ticketmaster</h1>
            </div>
            <div style="padding:32px;background:white">
              <h2 style="color:#1a1a1a">Reset your password</h2>
              <p style="color:#555;line-height:1.6">You requested a password reset. Click the button below to set a new password. This link expires in 1 hour.</p>
              <a href="${resetUrl}" style="display:inline-block;margin-top:16px;padding:14px 32px;background:#026cdf;color:white;border-radius:8px;text-decoration:none;font-weight:bold;font-size:16px">Reset Password</a>
              <p style="color:#aaa;font-size:12px;margin-top:24px">If you didn't request this, you can safely ignore this email.</p>
            </div>
            <div style="padding:16px 32px;background:#eee;font-size:12px;color:#999;text-align:center">
              &copy; 2026 Ticketmaster. All rights reserved.
            </div>
          </div>
        `
      });
    } catch (emailErr) {
      console.error('Forgot password email error:', emailErr.message);
      await recordFailedEmail('reset', email, { resetUrl }, emailErr.message);
    }

    res.json({ success: true, message: 'Password reset email sent!' });
  } catch (err) {
    console.error('Forgot password error:', err.message);
    res.status(500).json({ error: 'Failed to send reset email.' });
  }
});

// 3c. Reset Password â€” validates token and saves new password
app.post('/api/auth/reset-password', async (req, res) => {
  try {
    const { email, token, newPassword } = req.body;
    
    // Hash the incoming token to compare with DB
    const crypto = require('crypto');
    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

    const user = await User.findOne({
      email,
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: Date.now() }
    });

    if (!user) return res.status(400).json({ error: 'Invalid or expired reset link. Please request a new one.' });


    user.password = newPassword;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    res.json({ success: true, message: 'Password reset successfully! You can now sign in.' });
  } catch (err) {
    console.error('Reset password error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});



// Reusable PayHero M-Pesa STK Push helper
async function sendPayHeroSTKPush({ phoneNumber, amount, reference }) {
  const apiUser = process.env.PAYHERO_API_USER;
  const apiPass = process.env.PAYHERO_API_PASS;
  const channelId = process.env.PAYHERO_CHANNEL_ID;

  let formattedPhone = String(phoneNumber).trim().replace(/[\s+-]/g, '');
  if (formattedPhone.startsWith('0')) {
    formattedPhone = '254' + formattedPhone.slice(1);
  }

  if (!apiUser || !apiPass || !channelId) {
    console.log(`[Demo STK Push] PayHero credentials missing. Ref: ${reference}, Phone: ${formattedPhone}, Amount: ${amount}`);
    return { success: true, isDemo: true, message: 'STK Push sent! Please check your phone and enter your M-Pesa PIN.', reference };
  }

  const payheroAuth = Buffer.from(`${apiUser}:${apiPass}`).toString('base64');
  const response = await fetch('https://backend.payhero.co.ke/api/v2/payments', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Basic ${payheroAuth}`
    },
    body: JSON.stringify({
      amount: Number(amount),
      phone_number: formattedPhone,
      channel_id: Number(channelId) || channelId,
      provider: 'm-pesa',
      external_reference: reference,
      callback_url: `${process.env.APP_URL || 'https://tkmaster.onrender.com'}/api/payhero/callback`
    })
  });

  const data = await response.json();
  if (response.ok && (data.success !== false)) {
    return { success: true, message: 'STK Push sent! Please check your phone and enter your M-Pesa PIN.', reference };
  } else {
    throw new Error(data.message || 'Payment initiation failed. Please check your phone number.');
  }
}

// 4. Book Tickets
app.post('/api/tickets/book', authMiddleware, ticketActionLimiter, async (req, res) => {
  try {
    const { eventId, eventTitle, seats, totalPrice, currency, eventImage, extraTickets, surchargeFee } = req.body;

    // Auto-increment order number
    const orderCount = await Ticket.countDocuments();
    const orderNumber = orderCount + 1;

    // Check user subscription for auto-approval and limits
    const user = await User.findById(req.user.id);
    const isSuperAdmin = user && user.role === 'superadmin';

    // Check if subscription has expired → revert to Free
    let subscription = user ? (user.subscription || 'Free') : 'Free';
    if (subscription !== 'Free' && user.subscriptionExpiresAt && new Date() > user.subscriptionExpiresAt) {
      subscription = 'Free';
      await User.findByIdAndUpdate(req.user.id, { subscription: 'Free', subscriptionExpiresAt: null });
    }
    const isPaidPlan = isSuperAdmin || subscription !== 'Free';
    const autoApprove = isPaidPlan;
    const numSeatsRequested = seats ? seats.length : 1;

    // 1. FREE USERS: Allowed only 2 tickets lifetime (total ever booked across all events)
    if (!isSuperAdmin && !isPaidPlan) {
      const allUserTickets = await Ticket.find({
        user: req.user.id,
        status: { $nin: ['Cancelled', 'Rejected'] }
      });

      let lifetimeTicketsCount = 0;
      allUserTickets.forEach(t => {
        lifetimeTicketsCount += (t.seats && t.seats.length > 0 ? t.seats.length : 1);
      });

      if (lifetimeTicketsCount + numSeatsRequested > 2) {
        return res.status(400).json({ 
          error: `Free plan limit reached: You are allowed a maximum of 2 tickets lifetime. You have already booked ${lifetimeTicketsCount} ticket(s). Upgrade to VIP to book more tickets.`,
          limitExceeded: true,
          limitType: 'free_lifetime_limit',
          lifetimeTicketsCount
        });
      }
    }

    // 2. PAID USERS: 2 tickets per event included; each extra ticket for the event costs KES 50 (Super Admin bypassed)
    let calculatedExtraTickets = 0;
    let calculatedSurchargeFee = 0;

    if (isPaidPlan && !isSuperAdmin) {
      const eventQueries = [];
      if (eventId && eventId !== 'trending') {
        eventQueries.push({ eventId: String(eventId) });
      }
      if (eventTitle) {
        eventQueries.push({ eventTitle: eventTitle });
      }

      const existingEventTickets = await Ticket.find({
        user: req.user.id,
        $or: eventQueries.length > 0 ? eventQueries : [{ eventTitle }],
        status: { $nin: ['Cancelled', 'Rejected'] }
      });

      let seatsBoughtForEvent = 0;
      existingEventTickets.forEach(t => {
        seatsBoughtForEvent += (t.seats && t.seats.length > 0 ? t.seats.length : 1);
      });

      const totalEventTickets = seatsBoughtForEvent + numSeatsRequested;
      calculatedExtraTickets = Math.max(0, totalEventTickets - 2);
      calculatedSurchargeFee = calculatedExtraTickets * 50; // KES 50 per extra ticket for this event
    }

    let finalEventImage = eventImage || null;
    if (!finalEventImage && eventId && eventId !== 'trending' && mongoose.Types.ObjectId.isValid(eventId)) {
      try {
        const ev = await Event.findById(eventId);
        if (ev && ev.image) finalEventImage = ev.image;
      } catch (_) {}
    }

    // Concurrency collision check: ensure requested reserved seats haven't already been taken by another guest
    if (eventId && eventId !== 'trending' && mongoose.Types.ObjectId.isValid(eventId) && Array.isArray(seats) && seats.length > 0) {
      try {
        const evCheck = await Event.findById(eventId);
        if (evCheck && Array.isArray(evCheck.bookedSeats)) {
          // Reserved seats have specific Row/Seat numbers; GA tickets are open-floor general admission
          const reservedSeatsToCheck = seats.filter(s => !s.includes('(General Admission)'));
          const collisions = reservedSeatsToCheck.filter(s => evCheck.bookedSeats.includes(s));
          if (collisions.length > 0) {
            return res.status(409).json({
              error: `Seat(s) ${collisions.join(', ')} were just selected by another guest. Please choose different seats.`
            });
          }
        }
      } catch (checkErr) {
        console.error('Seat collision check error:', checkErr.message);
      }
    }

    // Surcharge payment requirement:
    // If extra tickets are requested beyond the 2 included per event, payment via M-Pesa STK push is required before approval.
    // Super Admin accounts bypass surcharge and are immediately Approved and Paid.
    const requiresPayment = !isSuperAdmin && calculatedSurchargeFee > 0;
    const initialStatus = (isSuperAdmin || (isPaidPlan && !requiresPayment)) ? 'Approved' : 'Pending';
    const initialPaymentStatus = (isSuperAdmin || !requiresPayment) ? 'Paid' : 'Pending';

    const newTicket = new Ticket({
      user: req.user.id,
      eventId,
      eventTitle,
      eventImage: finalEventImage,
      seats,
      totalPrice,
      currency: currency || '$',
      status: initialStatus,
      paymentStatus: initialPaymentStatus,
      extraTickets: calculatedExtraTickets || extraTickets || 0,
      surchargeFee: calculatedSurchargeFee || surchargeFee || 0,
      mpesaPhone: req.body.phoneNumber || null,
      orderNumber
    });

    await newTicket.save();

    // Mark seats as booked on the event document for real-time availability using $addToSet to prevent duplicates
    if (eventId && eventId !== 'trending' && mongoose.Types.ObjectId.isValid(eventId)) {
      try {
        await Event.findByIdAndUpdate(eventId, {
          $addToSet: { bookedSeats: { $each: seats } }
        });
      } catch (e) { console.error('Seat tracking error:', e.message); }
    }

    // If payment is required and phone number is provided, trigger STK Push immediately
    let stkResult = null;
    if (requiresPayment && req.body.phoneNumber) {
      const reference = `EXTRA_${newTicket._id}_${req.user.id}_${Date.now()}`;
      newTicket.mpesaReference = reference;
      newTicket.lastStkPushAt = new Date();
      await newTicket.save();

      try {
        stkResult = await sendPayHeroSTKPush({
          phoneNumber: req.body.phoneNumber,
          amount: calculatedSurchargeFee,
          reference
        });

        // In demo mode (missing PayHero credentials), simulate approval after 4 seconds
        if (stkResult.isDemo) {
          setTimeout(async () => {
            try {
              const t = await Ticket.findById(newTicket._id);
              if (t && t.status === 'Pending') {
                t.status = 'Approved';
                t.paymentStatus = 'Paid';
                await t.save();
                console.log(`[Demo] Ticket ${newTicket._id} extra fee simulated paid. Approved!`);
                const emailUser = await User.findById(t.user).select('email');
                if (emailUser) sendBookingConfirmationEmail(emailUser.email, t);
              }
            } catch (_) {}
          }, 4000);
        }
      } catch (stkErr) {
        console.error('STK Push initiation error:', stkErr.message);
        stkResult = { success: false, error: stkErr.message };
      }
    }

    // Only send booking confirmation email if ticket is already approved
    if (initialStatus === 'Approved') {
      const emailUser = await User.findById(req.user.id).select('email');
      if (emailUser) sendBookingConfirmationEmail(emailUser.email, newTicket);
    }

    const ticketObj = newTicket.toObject();
    if (initialStatus === 'Pending') {
      ticketObj.seatsOriginalCount = ticketObj.seats ? ticketObj.seats.length : 0;
      ticketObj.seats = [];
      ticketObj.seatsHidden = true;
    }

    res.json({
      ...ticketObj,
      extraTickets: calculatedExtraTickets || extraTickets || 0,
      surchargeFee: calculatedSurchargeFee || surchargeFee || 0,
      requiresPayment,
      stkResult
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// 5. Get User Tickets
app.get('/api/tickets/my-tickets', authMiddleware, async (req, res) => {
  try {
    const tickets = await Ticket.find({ user: req.user.id }).sort({ purchaseDate: -1 });
    // Sanitize pending tickets so seat allocations and barcodes are not exposed until approved
    const sanitizedTickets = tickets.map(t => {
      const obj = t.toObject();
      if (obj.status === 'Pending') {
        obj.seatsOriginalCount = obj.seats ? obj.seats.length : 0;
        obj.seats = [];
        obj.seatsHidden = true;
      }
      return obj;
    });
    res.json(sanitizedTickets);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Check payment & approval status for a specific ticket
app.get('/api/tickets/:id/payment-status', authMiddleware, async (req, res) => {
  try {
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
    if (ticket.user && ticket.user.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Unauthorized' });
    }
    res.json({
      ticketId: ticket._id,
      status: ticket.status,
      paymentStatus: ticket.paymentStatus,
      isApproved: ticket.status === 'Approved'
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Re-initiate STK push for extra tickets fee with 60s cooldown
app.post('/api/tickets/:id/pay-extra-stk', authMiddleware, ticketActionLimiter, async (req, res) => {
  try {
    const { phoneNumber } = req.body;
    if (!phoneNumber) return res.status(400).json({ error: 'Please enter a valid M-Pesa phone number.' });

    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
    if (ticket.user && ticket.user.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Unauthorized' });
    }
    if (ticket.paymentStatus === 'Paid') {
      return res.status(400).json({ error: 'Extra ticket fee is already paid and approved.' });
    }

    // 60-second cooldown per ticket to prevent STK push flooding
    if (ticket.lastStkPushAt) {
      const elapsedMs = Date.now() - new Date(ticket.lastStkPushAt).getTime();
      if (elapsedMs < 60 * 1000) {
        const remainingSec = Math.ceil((60 * 1000 - elapsedMs) / 1000);
        return res.status(429).json({
          error: `Please wait ${remainingSec}s before requesting another M-Pesa prompt.`,
          cooldownRemaining: remainingSec
        });
      }
    }
    ticket.lastStkPushAt = new Date();

    const reference = `EXTRA_${ticket._id}_${req.user.id}_${Date.now()}`;
    ticket.mpesaReference = reference;
    ticket.mpesaPhone = phoneNumber;
    await ticket.save();

    const stkRes = await sendPayHeroSTKPush({
      phoneNumber,
      amount: ticket.surchargeFee || 50,
      reference
    });

    if (stkRes.isDemo) {
      setTimeout(async () => {
        try {
          const t = await Ticket.findById(ticket._id);
          if (t && t.status === 'Pending') {
            t.status = 'Approved';
            t.paymentStatus = 'Paid';
            await t.save();
            const emailUser = await User.findById(t.user).select('email');
            if (emailUser) sendBookingConfirmationEmail(emailUser.email, t);

            const io = req.app.get('io');
            if (io) {
              io.to(req.user.id).emit('ticket_approved', {
                ticketId: t._id,
                status: 'Approved',
                message: 'M-Pesa payment confirmed! Your extra tickets are Approved. 🎉'
              });
            }
          }
        } catch (_) {}
      }, 4000);
    }

    res.json({ success: true, message: stkRes.message, reference });
  } catch (err) {
    console.error('Pay extra error:', err);
    res.status(500).json({ error: err.message || 'Failed to initiate STK push' });
  }
});

// 5a-2. User Cancel Own Pending Unpaid Ticket
app.put('/api/tickets/:id/cancel', authMiddleware, async (req, res) => {
  try {
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
    if (ticket.user && ticket.user.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Unauthorized' });
    }
    if (ticket.status !== 'Pending') {
      return res.status(400).json({ error: 'Only pending orders can be cancelled.' });
    }
    if (ticket.paymentStatus === 'Paid') {
      return res.status(400).json({ error: 'Paid tickets cannot be self-cancelled. Please contact support.' });
    }

    ticket.status = 'Cancelled';
    await ticket.save();

    // Release seats immediately
    if (ticket.eventId && Array.isArray(ticket.seats) && ticket.seats.length > 0 && mongoose.Types.ObjectId.isValid(ticket.eventId)) {
      try {
        await Event.findByIdAndUpdate(ticket.eventId, {
          $pull: { bookedSeats: { $in: ticket.seats } }
        });
      } catch (pullErr) {
        console.error('Failed to release seats on user cancellation:', pullErr.message);
      }
    }

    res.json({ success: true, message: 'Reservation cancelled and seats released.' });
  } catch (err) {
    console.error('Cancel ticket error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// 5a-3. Manual verification / query of M-Pesa payment status
app.post('/api/tickets/:id/verify-payment', authMiddleware, ticketActionLimiter, async (req, res) => {
  try {
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
    if (ticket.user && ticket.user.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    if (ticket.paymentStatus === 'Paid' || ticket.status === 'Approved') {
      return res.json({ approved: true, status: ticket.status, paymentStatus: ticket.paymentStatus });
    }

    if (ticket.mpesaReference) {
      const payHeroConfigured = process.env.PAYHERO_API_USERNAME && process.env.PAYHERO_API_PASSWORD;
      if (!payHeroConfigured) {
        // Demo environment auto-verification
        ticket.status = 'Approved';
        ticket.paymentStatus = 'Paid';
        await ticket.save();

        const emailUser = await User.findById(ticket.user).select('email');
        if (emailUser) sendBookingConfirmationEmail(emailUser.email, ticket);

        const io = req.app.get('io');
        if (io) {
          io.to(req.user.id).emit('ticket_approved', {
            ticketId: ticket._id,
            status: 'Approved',
            message: 'M-Pesa payment confirmed! Your extra tickets are Approved. 🎉'
          });
        }

        return res.json({ approved: true, status: 'Approved', paymentStatus: 'Paid', message: 'Payment confirmed! Tickets approved.' });
      }
    }

    res.json({
      approved: false,
      status: ticket.status,
      paymentStatus: ticket.paymentStatus,
      message: 'Payment is still being processed by Safaricom M-Pesa. Please allow up to 1 minute or enter your M-Pesa PIN.'
    });
  } catch (err) {
    console.error('Verify payment error:', err);
    res.status(500).json({ error: 'Failed to verify payment status.' });
  }
});

// 5b. Transfer Own Ticket (Client)
app.put('/api/tickets/:id/transfer-to', authMiddleware, ticketActionLimiter, async (req, res) => {
  try {
    const { newEmail, name, phone, quantity, note, selectedSeat } = req.body;
    const ticket = await Ticket.findById(req.params.id).populate('user', 'email');
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

    // Only the ticket owner can transfer
    if (ticket.user && ticket.user._id.toString() !== req.user.id) {
      return res.status(403).json({ error: 'You do not own this ticket' });
    }

    if (!['Active', 'Approved'].includes(ticket.status) || ticket.paymentStatus === 'Pending') {
      return res.status(400).json({ error: 'Only approved, active tickets can be transferred' });
    }

    const senderEmail = ticket.user ? ticket.user.email : 'A user';
    let newUser = await User.findOne({ email: newEmail });

    let numToTransfer = parseInt(quantity) || 1;
    if (numToTransfer > ticket.seats.length) numToTransfer = ticket.seats.length;

    let transferredSeats = [];
    if (numToTransfer === ticket.seats.length) {
      // Transfer the entire ticket
      transferredSeats = [...ticket.seats];
      if (newUser) {
        ticket.user = newUser._id;
        ticket.guestEmail = undefined;
        ticket.guestName = undefined;
      } else {
        ticket.user = null; // Remove ownership from original user
        ticket.guestEmail = newEmail;
        ticket.guestName = name;
      }
      ticket.status = 'Transferred';
      await ticket.save();
    } else {
      // Partial transfer: split the ticket
      let seatsCopy = [...ticket.seats];
      let selIdx = seatsCopy.indexOf(selectedSeat);
      if (selIdx !== -1) {
        transferredSeats.push(seatsCopy.splice(selIdx, 1)[0]);
      }
      while (transferredSeats.length < numToTransfer && seatsCopy.length > 0) {
        transferredSeats.push(seatsCopy.shift());
      }
      
      const unitPrice = ticket.totalPrice / ticket.seats.length;
      const transferredPrice = unitPrice * transferredSeats.length;
      
      // Update original ticket
      ticket.seats = seatsCopy;
      ticket.totalPrice = ticket.totalPrice - transferredPrice;
      await ticket.save();
      
      // Create new ticket for recipient
      const newTicket = new Ticket({
        user: newUser ? newUser._id : null,
        guestEmail: newUser ? undefined : newEmail,
        guestName: newUser ? undefined : name,
        eventId: ticket.eventId,
        eventTitle: ticket.eventTitle,
        eventImage: ticket.eventImage || null,
        seats: transferredSeats,
        totalPrice: transferredPrice,
        currency: ticket.currency,
        status: 'Transferred'
      });
      await newTicket.save();
    }

    // Send email notification to recipient with QR code and PDFs
    try {
      const cleanSeats = transferredSeats.map(s => s.replace(/Section:\s*Section/i, 'Section').replace(/Seat Number:/i, 'Seat:'));
      const seatString = cleanSeats.length > 0 ? cleanSeats.join('<br/>') : 'General Admission';
      




      // Fetch Event Image for PDF
      let eventImage = ticket.eventImage || null;
      if (!eventImage && ticket.eventId && ticket.eventId !== 'trending' && mongoose.Types.ObjectId.isValid(ticket.eventId)) {
        try {
          const eventDoc = await Event.findById(ticket.eventId);
          if (eventDoc && eventDoc.image) eventImage = eventDoc.image;
        } catch (_) {}
      }

      const appBaseUrl = process.env.APP_URL || '';
      let emailBannerUrl = null;
      if (eventImage) {
        if (eventImage.startsWith('http://') || eventImage.startsWith('https://')) {
          emailBannerUrl = eventImage;
        } else if (appBaseUrl && (eventImage.startsWith('/') || eventImage.startsWith('images/'))) {
          emailBannerUrl = `${appBaseUrl.replace(/\/$/, '')}/${eventImage.replace(/^\//, '')}`;
        }
      }

      const bannerHtml = emailBannerUrl ? `
        <div style="width:100%;max-height:220px;overflow:hidden;background:#1a1a1a;">
          <img src="${emailBannerUrl}" alt="${ticket.eventTitle}" style="width:100%;height:auto;max-height:220px;object-fit:cover;display:block;" />
        </div>
      ` : '';

      const attachments = [];

      // Generate PDF for each transferred seat
      const approxPrice = (ticket.totalPrice / ticket.seats.length) || ticket.totalPrice;
      for (let i = 0; i < transferredSeats.length; i++) {
        const seat = transferredSeats[i];
        try {
          const pdfBuffer = await generateTicketPDF({
            ticketId: ticket._id,
            eventTitle: ticket.eventTitle,
            eventImage,
            seatString: seat,
            orderNumber: ticket.orderNumber,
            currency: ticket.currency,
            totalPrice: approxPrice,
            status: 'Active', // they are receiving it active
            ticketType: ticket.ticketType
          });
          
          attachments.push({
            content: pdfBuffer.toString('base64'),
            filename: `Ticket-${i+1}.pdf`,
            content_type: 'application/pdf'
          });
        } catch (pdfErr) {
          console.error('Failed to generate PDF attachment:', pdfErr);
        }
      }

      const noteHtml = note ? `<div style="background:#fff3cd;padding:16px;border-radius:8px;margin:16px 0;border:1px solid #ffeeba"><p style="margin:0;color:#856404;font-size:14px"><strong>Note from sender:</strong><br/>${note}</p></div>` : '';

      let emailHtml = `<div style="font-family:Inter,sans-serif;max-width:600px;margin:auto;border:1px solid #eaeaea;border-radius:12px;overflow:hidden;">
        <div style="background:#026cdf;padding:24px;text-align:center"><h1 style="color:white;font-style:italic;margin:0">Ticketmaster</h1></div>
        ${bannerHtml}
        <div style="padding:32px 24px;background:white;text-align:center;">
          <h2 style="margin-top:0;">Hi ${name || 'there'}, you've received ${transferredSeats.length} ticket(s)!</h2>
          <p style="color:#555;font-size:16px;"><strong>${senderEmail}</strong> has transferred their ticket(s) for <strong>${ticket.eventTitle}</strong> to you.</p>
          ${noteHtml}
          
          <div style="background:#f8f8f8;padding:24px;border-radius:16px;margin:32px 0;border:1px solid #eee;display:inline-block;">
            
            
            <p style="font-size:13px;color:#333;margin:16px 0 0;font-weight:600;">Seats: ${seatString}</p>
            <p style="font-size:12px;color:#888;margin:8px 0 0;">Booking ID: <code>${ticket._id}</code></p>
          </div>

          <p style="color:#666;font-size:14px;line-height:1.5;">Please find your official PDF tickets attached to this email.</p>
          <p style="color:#666;font-size:14px;line-height:1.5;">Please present your attached PDF ticket at the entrance.<br/>You don't need to create an account to use this ticket!</p>
        </div>
      </div>`;

      await resend.emails.send({
        to: newEmail,
        from: FROM_EMAIL,
        subject: `You received ${transferredSeats.length} ticket(s) for ${ticket.eventTitle}!`,
        html: emailHtml,
        attachments: attachments
      });
    } catch(e) {
      console.error('Email error during transfer:', e.message);
      await recordFailedEmail('transfer', newEmail, { emailHtml, eventTitle: ticket.eventTitle, length: transferredSeats.length }, e.message);
    }

    if (newUser) {
      io.to(newUser._id.toString()).emit('ticket_received', { message: `You received ${transferredSeats.length} ticket(s) for ${ticket.eventTitle} from ${senderEmail}!` });
    }

    res.json({ success: true, transferredTo: newEmail });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// 5c. Sell Ticket (Client)
app.put('/api/tickets/:id/sell', authMiddleware, ticketActionLimiter, async (req, res) => {
  try {
    const { quantity, resalePrice, selectedSeat } = req.body;
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

    if (ticket.user && ticket.user._id.toString() !== req.user.id) {
      return res.status(403).json({ error: 'You do not own this ticket' });
    }

    if (!['Active', 'Approved'].includes(ticket.status) || ticket.paymentStatus === 'Pending') {
      return res.status(400).json({ error: 'Only approved, active tickets can be listed for resale' });
    }

    let numToSell = parseInt(quantity) || 1;
    if (numToSell > ticket.seats.length) numToSell = ticket.seats.length;

    let soldSeats = [];
    if (numToSell === ticket.seats.length) {
      // Sell the entire ticket
      ticket.status = 'For Sale';
      ticket.resalePrice = resalePrice;
      await ticket.save();
    } else {
      // Partial sell: split the ticket
      let seatsCopy = [...ticket.seats];
      let selIdx = seatsCopy.indexOf(selectedSeat);
      if (selIdx !== -1) {
        soldSeats.push(seatsCopy.splice(selIdx, 1)[0]);
      }
      while (soldSeats.length < numToSell && seatsCopy.length > 0) {
        soldSeats.push(seatsCopy.shift());
      }
      
      const unitPrice = ticket.totalPrice / ticket.seats.length;
      const soldPrice = unitPrice * soldSeats.length;
      
      // Update original ticket
      ticket.seats = seatsCopy;
      ticket.totalPrice = ticket.totalPrice - soldPrice;
      await ticket.save();
      
      // Create new ticket for sale
      const newTicket = new Ticket({
        user: ticket.user,
        eventId: ticket.eventId,
        eventTitle: ticket.eventTitle,
        seats: soldSeats,
        totalPrice: soldPrice,
        currency: ticket.currency,
        status: 'For Sale',
        resalePrice: resalePrice
      });
      await newTicket.save();
    }

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// 5d. Buy Resale Ticket (Client)
app.post('/api/tickets/:id/buy-resale', authMiddleware, ticketActionLimiter, async (req, res) => {
  try {
    const ticket = await Ticket.findById(req.params.id).populate('user', 'email');
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
    if (ticket.status !== 'For Sale') return res.status(400).json({ error: 'Ticket is not for sale' });
    
    const sellerId = ticket.user ? ticket.user._id.toString() : null;

    // Check if buyer is super admin
    const buyer = await User.findById(req.user.id);
    const isSuperAdmin = buyer && buyer.role === 'superadmin';

    if (!isSuperAdmin) {
      const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const eventQueries = [];
      if (ticket.eventId && ticket.eventId !== 'trending') {
        eventQueries.push({ eventId: String(ticket.eventId) });
      }
      if (ticket.eventTitle) {
        eventQueries.push({ eventTitle: ticket.eventTitle });
      }

      const existingEventTickets24h = await Ticket.find({
        user: req.user.id,
        $or: eventQueries.length > 0 ? eventQueries : [{ eventTitle: ticket.eventTitle }],
        purchaseDate: { $gte: twentyFourHoursAgo },
        status: { $nin: ['Cancelled', 'Rejected'] }
      });

      let seatsBoughtLast24h = 0;
      existingEventTickets24h.forEach(t => {
        seatsBoughtLast24h += (t.seats && t.seats.length > 0 ? t.seats.length : 1);
      });

      const ticketSeats = ticket.seats && ticket.seats.length > 0 ? ticket.seats.length : 1;
      if (seatsBoughtLast24h + ticketSeats > 2) {
        return res.status(400).json({
          error: `Daily limit reached: Maximum 2 tickets allowed per event every 24 hours. You have already booked ${seatsBoughtLast24h} ticket(s) for this event in the past 24 hours.`,
          limitExceeded: true,
          limitType: 'daily_event_limit'
        });
      }
    }
    
    ticket.user = req.user.id;
    ticket.status = 'Active';
    ticket.totalPrice = ticket.resalePrice * ticket.seats.length;
    ticket.resalePrice = undefined;
    await ticket.save();

    // Notify seller
    if (sellerId) {
      io.to(sellerId).emit('ticket_sold', { message: `Your resale ticket for ${ticket.eventTitle} has been sold!` });
    }
    // Notify buyer
    io.to(req.user.id).emit('ticket_bought', { message: `You successfully bought a resale ticket for ${ticket.eventTitle}!` });

    res.json(ticket);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// --- ADMIN & EVENT ROUTES ---

// Upload image to Cloudinary
app.post('/api/upload', authMiddleware, eventManagerMiddleware, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file provided' });

    // Stream buffer to Cloudinary
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: 'ticketmaster/events', resource_type: 'image' },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        }
      );
      stream.end(req.file.buffer);
    });

    res.json({ url: result.secure_url });
  } catch (err) {
    console.error('Cloudinary upload error:', err);
    res.status(500).json({ error: 'Image upload failed' });
  }
});

// 6. Get All Events (Public) - excludes expired events
app.get('/api/events', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 100;
    const skip = (page - 1) * limit;
    
    const now = new Date();
    const includeImages = req.query.includeImages === '1';
    // Exclude heavy customLayout.image from list responses unless explicitly requested
    const query = Event.find().sort({ createdAt: -1 }).skip(skip).limit(limit);
    if (!includeImages) {
      query.select('-customLayout.image');
    }
    const events = await query;
    const active = events.filter(ev => {
      if (ev.eventDate && ev.eventDate < now) return false;
      return true;
    });
    res.json(active);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// 6a. Get Single Event (Public) - includes full customLayout.image for SeatSelection
app.get('/api/events/:id', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ error: 'Event not found' });
    }
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ error: 'Event not found' });
    res.json(event);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// 6b. Get booked seats for an event
app.get('/api/events/:id/booked-seats', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.json([]);
    }
    const event = await Event.findById(req.params.id).select('bookedSeats');
    if (!event) return res.status(404).json({ error: 'Event not found' });
    res.json(event.bookedSeats || []);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// 6c. Get resale tickets for an event
app.get('/api/events/:id/resale-tickets', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.json([]);
    }
    const tickets = await Ticket.find({ eventId: req.params.id, status: 'For Sale' }).populate('user', 'email');
    res.json(tickets);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Helper to resolve shortened Google Maps links (e.g. maps.app.goo.gl)
const resolveMapUrl = async (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;
  const trimmed = rawUrl.trim();
  const shortHosts = ['maps.app.goo.gl', 'goo.gl', 'g.co', 'bit.ly', 'tinyurl.com'];
  try {
    const parsed = new URL(trimmed);
    if (shortHosts.some(h => parsed.hostname === h || parsed.hostname.endsWith('.' + h))) {
      // Follow HTTP redirects on the server side (not restricted by CORS)
      const res = await fetch(trimmed, { method: 'HEAD', redirect: 'follow' });
      if (res && res.url && res.url !== trimmed) {
        return res.url;
      }
    }
  } catch (_) {
    try {
      const res = await fetch(trimmed, { method: 'GET', redirect: 'follow' });
      if (res && res.url && res.url !== trimmed) return res.url;
    } catch (_) {}
  }
  return trimmed;
};

// API to resolve map URLs on demand
app.get('/api/resolve-map', async (req, res) => {
  try {
    const { url } = req.query;
    if (!url) return res.status(400).json({ error: 'URL is required' });
    const resolvedUrl = await resolveMapUrl(url);
    res.json({ resolvedUrl });
  } catch (err) {
    res.status(500).json({ error: 'Failed to resolve URL' });
  }
});

// 7. Create Event (Admin / Event Manager)
app.post('/api/events', authMiddleware, eventManagerMiddleware, async (req, res) => {
  try {
    if (req.body.mapLink) {
      req.body.mapLink = await resolveMapUrl(req.body.mapLink);
    }
    const newEvent = new Event(req.body);
    await newEvent.save();

    // Create a global notification for all users
    const notification = new Notification({
      userId: null, // null = global (all users)
      type: 'new_event',
      title: '\uD83C\uDFAB New Event Posted!',
      message: `${newEvent.title} - ${newEvent.date} at ${newEvent.location}`,
      eventId: newEvent._id.toString(),
      eventImage: newEvent.image || null
    });
    await notification.save();

    // Broadcast to all connected clients in real-time
    io.emit('new_event', {
      _id: notification._id,
      title: notification.title,
      message: notification.message,
      eventId: newEvent._id,
      eventImage: newEvent.image || null,
      createdAt: notification.createdAt
    });

    res.json(newEvent);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// 7b. Update Event (Admin / Event Manager)
app.put('/api/events/:id', authMiddleware, eventManagerMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ error: 'Event not found' });
    if (req.body.mapLink) {
      req.body.mapLink = await resolveMapUrl(req.body.mapLink);
    }
    const updatedEvent = await Event.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!updatedEvent) return res.status(404).json({ error: 'Event not found' });
    res.json(updatedEvent);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// 8. Delete Event (Admin / Event Manager)
app.delete('/api/events/:id', authMiddleware, eventManagerMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ error: 'Event not found' });
    await Event.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// --- NOTIFICATION ROUTES ---

// Get notifications for logged-in user (global + personal)
app.get('/api/notifications', authMiddleware, async (req, res) => {
  try {
    const notifications = await Notification.find({
      $or: [{ userId: null }, { userId: req.user.id }]
    }).sort({ createdAt: -1 }).limit(30);
    res.json(notifications);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Mark a notification as read
app.put('/api/notifications/:id/read', authMiddleware, async (req, res) => {
  try {
    await Notification.findByIdAndUpdate(req.params.id, { read: true });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Mark all notifications as read for the user
app.put('/api/notifications/read-all', authMiddleware, async (req, res) => {
  try {
    await Notification.updateMany(
      { $or: [{ userId: null }, { userId: req.user.id }], read: false },
      { read: true }
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// 9. Get All Users (Admin)
app.get('/api/users', authMiddleware, superAdminMiddleware, async (req, res) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    res.json(users); // devices array is included by default (not excluded)
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// 9e. Remove a device from a user (Admin)
app.delete('/api/users/:id/devices/:deviceId', authMiddleware, superAdminMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    user.devices = user.devices.filter(d => d.deviceId !== req.params.deviceId);
    if (user.banned && user.bannedReason && user.bannedReason.toLowerCase().includes('multi-device')) {
      user.banned = false;
      user.bannedReason = undefined;
    }
    await user.save();
    res.json({ success: true, devices: user.devices });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});



// 9b. Update User Subscription (Admin)
app.put('/api/users/:id/subscription', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { subscription } = req.body;
    const expiresAt = subscription === 'Free' || subscription === 'None'
      ? null
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days from now
    const updatedUser = await User.findByIdAndUpdate(
      req.params.id,
      { subscription, subscriptionExpiresAt: expiresAt },
      { new: true }
    ).select('-password');

    if (!updatedUser) return res.status(404).json({ error: 'User not found' });

    const io = req.app.get('io');
    if (io) {
      io.to(req.params.id).emit('subscription_success', {
        message: `Your subscription has been updated to ${subscription} by an admin.`
      });
    }

    res.json(updatedUser);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// 9c. Update User Role (Super Admin only)
app.put('/api/users/:id/role', authMiddleware, superAdminMiddleware, async (req, res) => {
  try {
    const { role } = req.body;
    if (!['user', 'admin', 'event_manager', 'superadmin'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }
    const updatedUser = await User.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true }
    ).select('-password');

    if (!updatedUser) return res.status(404).json({ error: 'User not found' });
    res.json(updatedUser);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// 9d. Ban / Unban User (Super Admin only)
app.put('/api/users/:id/ban', authMiddleware, superAdminMiddleware, async (req, res) => {
  try {
    const { banned, bannedReason } = req.body;
    const updatedUser = await User.findByIdAndUpdate(
      req.params.id,
      { banned: !!banned, bannedReason: banned ? (bannedReason || '') : '' },
      { new: true }
    ).select('-password');
    if (!updatedUser) return res.status(404).json({ error: 'User not found' });
    res.json(updatedUser);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// TEMPORARY PROMOTION ENDPOINT
app.get('/api/temp-promote', async (req, res) => {
  try {
    const { email } = req.query;
    if (!email) return res.status(400).json({ error: 'Email required' });
    const user = await User.findOneAndUpdate(
      { email },
      { role: 'superadmin' },
      { new: true }
    );
    res.json({ message: 'User promoted successfully', user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 10. Get All Tickets (Admin)
app.get('/api/tickets', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 200;
    const skip = (page - 1) * limit;

    const tickets = await Ticket.find().populate('user', 'email').sort({ purchaseDate: -1 }).skip(skip).limit(limit);
    res.json(tickets);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// 11. Approve Ticket (Admin)
app.put('/api/tickets/:id/approve', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
    ticket.status = 'Approved';
    ticket.paymentStatus = 'Paid';
    if (req.body && req.body.ticketType) {
      ticket.ticketType = req.body.ticketType;
    }
    await ticket.save();
    const updatedTicket = await Ticket.findById(ticket._id).populate('user', 'email');

    // Notify user by email
    if (updatedTicket.user?.email) {
      try {
        await resend.emails.send({
          to: updatedTicket.user.email,
          from: FROM_EMAIL,
          subject: `Your ticket for "${ticket.eventTitle}" has been approved!`,
          html: `<div style="font-family:Inter,sans-serif;max-width:600px;margin:auto">
            <div style="background:#026cdf;padding:24px;text-align:center"><h1 style="color:white;font-style:italic;margin:0">Ticketmaster</h1></div>
            <div style="padding:24px">
              <h2>Your booking is approved!</h2>
              <p>Your ticket(s) for <strong>${ticket.eventTitle}</strong> have been approved by the admin.</p>
              <p>You can view your tickets in the app under <strong>My Tickets</strong>.</p>
            </div>
          </div>`
        });
      } catch(e) {
        console.error('Email error:', e.message);
        await recordFailedEmail('approved', updatedTicket.user.email, { eventTitle: ticket.eventTitle }, e.message);
      }
    }

    if (updatedTicket.user) {
      io.to(updatedTicket.user._id.toString()).emit('ticket_approved', { message: `Your ticket for ${ticket.eventTitle} has been approved!` });
    }

    res.json(updatedTicket);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// 11b. Reject Ticket (Admin)
app.put('/api/tickets/:id/reject', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
    ticket.status = 'Rejected';
    await ticket.save();

    // Release booked seats back to the event
    if (ticket.eventId && Array.isArray(ticket.seats) && ticket.seats.length > 0 && mongoose.Types.ObjectId.isValid(ticket.eventId)) {
      try {
        await Event.findByIdAndUpdate(ticket.eventId, {
          $pull: { bookedSeats: { $in: ticket.seats } }
        });
      } catch (pullErr) {
        console.error('Failed to release seats on rejection:', pullErr.message);
      }
    }

    const updatedTicket = await Ticket.findById(ticket._id).populate('user', 'email');

    // Notify user by email
    if (updatedTicket.user?.email) {
      try {
        await resend.emails.send({
          to: updatedTicket.user.email,
          from: FROM_EMAIL,
          subject: `Your ticket for "${ticket.eventTitle}" was not approved âŒ`,
          html: `<div style="font-family:Inter,sans-serif;max-width:600px;margin:auto">
            <div style="background:#026cdf;padding:24px;text-align:center"><h1 style="color:white;font-style:italic;margin:0">Ticketmaster</h1></div>
            <div style="padding:24px">
              <h2>Booking Update</h2>
              <p>Unfortunately, your booking for <strong>${ticket.eventTitle}</strong> could not be approved at this time.</p>
              <p>Please contact support or try booking again.</p>
            </div>
          </div>`
        });
      } catch(e) {
        console.error('Email error:', e.message);
        await recordFailedEmail('rejected', updatedTicket.user.email, { eventTitle: ticket.eventTitle }, e.message);
      }
    }

    if (updatedTicket.user) {
      io.to(updatedTicket.user._id.toString()).emit('ticket_rejected', { message: `Your ticket for ${ticket.eventTitle} has been rejected.` });
    }

    res.json(updatedTicket);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// 12. Transfer Ticket (Admin)
app.put('/api/tickets/:id/transfer', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { newEmail } = req.body;
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

    const newUser = await User.findOne({ email: newEmail });
    if (!newUser) return res.status(404).json({ error: 'User with that email does not exist' });

    ticket.user = newUser._id;
    await ticket.save();

    const updatedTicket = await Ticket.findById(ticket._id).populate('user', 'email');

    // Email notification would go here if needed...
    res.json(updatedTicket);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// --- ADMIN CRYPTO & SETTINGS ---

app.get('/api/admin/crypto-payments', authMiddleware, superAdminMiddleware, async (req, res) => {
  try {
    const payments = await CryptoPayment.find().populate('user', 'email').sort({ createdAt: -1 });
    res.json(payments);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/admin/crypto-payments/:id/approve', authMiddleware, superAdminMiddleware, async (req, res) => {
  try {
    const payment = await CryptoPayment.findById(req.params.id);
    if (!payment) return res.status(404).json({ error: 'Payment not found' });
    if (payment.status !== 'pending') return res.status(400).json({ error: 'Payment is not pending' });

    payment.status = 'approved';
    await payment.save();

    await User.findByIdAndUpdate(payment.user, { 
      subscription: payment.plan, 
      subscriptionExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) 
    });

    const io = req.app.get('io');
    if (io) {
      io.to(payment.user.toString()).emit('subscription_success', {
        message: `Your Crypto payment was approved! Subscription upgraded to ${payment.plan}.`
      });
    }

    res.json(payment);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/admin/crypto-payments/:id/reject', authMiddleware, superAdminMiddleware, async (req, res) => {
  try {
    const payment = await CryptoPayment.findById(req.params.id);
    if (!payment) return res.status(404).json({ error: 'Payment not found' });
    if (payment.status !== 'pending') return res.status(400).json({ error: 'Payment is not pending' });

    payment.status = 'rejected';
    await payment.save();

    const io = req.app.get('io');
    if (io) {
      io.to(payment.user.toString()).emit('subscription_failed', {
        message: `Your Crypto payment was rejected.`
      });
    }

    res.json(payment);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/settings/crypto', async (req, res) => {
  try {
    const trc20Setting    = await Setting.findOne({ key: 'usdtTrc20Address' });
    const erc20Setting    = await Setting.findOne({ key: 'usdtErc20Address' });
    const btcSetting      = await Setting.findOne({ key: 'btcAddress' });
    const mpesaEnabled    = await Setting.findOne({ key: 'mpesaEnabled' });
    const cryptoEnabled   = await Setting.findOne({ key: 'cryptoEnabled' });
    res.json({
      usdtTrc20Address: trc20Setting  ? trc20Setting.value  : '',
      usdtErc20Address: erc20Setting  ? erc20Setting.value  : '',
      btcAddress:       btcSetting    ? btcSetting.value    : '',
      mpesaEnabled:     mpesaEnabled  ? mpesaEnabled.value !== 'false'  : true,
      cryptoEnabled:    cryptoEnabled ? cryptoEnabled.value !== 'false' : true
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/settings/crypto', authMiddleware, superAdminMiddleware, async (req, res) => {
  try {
    const { usdtTrc20Address, usdtErc20Address, btcAddress, mpesaEnabled, cryptoEnabled } = req.body;
    if (usdtTrc20Address !== undefined) {
      await Setting.findOneAndUpdate({ key: 'usdtTrc20Address' }, { value: usdtTrc20Address }, { upsert: true, new: true });
    }
    if (usdtErc20Address !== undefined) {
      await Setting.findOneAndUpdate({ key: 'usdtErc20Address' }, { value: usdtErc20Address }, { upsert: true, new: true });
    }
    if (btcAddress !== undefined) {
      await Setting.findOneAndUpdate({ key: 'btcAddress' }, { value: btcAddress }, { upsert: true, new: true });
    }
    if (mpesaEnabled !== undefined) {
      await Setting.findOneAndUpdate({ key: 'mpesaEnabled' }, { value: String(mpesaEnabled) }, { upsert: true, new: true });
    }
    if (cryptoEnabled !== undefined) {
      await Setting.findOneAndUpdate({ key: 'cryptoEnabled' }, { value: String(cryptoEnabled) }, { upsert: true, new: true });
    }
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// --- PAYHERO M-PESA & CRYPTO INTEGRATION ---

app.post('/api/crypto/pay', authMiddleware, async (req, res) => {
  try {
    const { amount, plan, currency, txHash } = req.body;
    if (!amount || !plan) {
      return res.status(400).json({ error: 'Missing required payment details' });
    }
    if (!txHash || !txHash.trim()) {
      return res.status(400).json({ error: 'Transaction hash (TX ID) is required.' });
    }
    const newPayment = new CryptoPayment({
      user: req.user.id,
      amount,
      plan,
      currency: currency || 'USDT-TRC20',
      txHash: txHash.trim(),
      status: 'pending'
    });
    await newPayment.save();

    console.log(`[Crypto] Payment requested (${amount} ${currency}). TX: ${txHash}`);

    return res.json({ success: true, message: `Payment submitted! Admin will verify your ${currency} transaction shortly.` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Initiate STK Push
app.post('/api/payhero/stk-push', authMiddleware, async (req, res) => {
  try {
    const { phoneNumber, amount, plan } = req.body;
    
    if (!phoneNumber || !amount || !plan) {
      return res.status(400).json({ error: 'Missing required payment details' });
    }

    // Encode plan name in the reference so the callback can reliably resolve it
    // Format: SUB_{userId}_{plan}_{timestamp}
    const reference = `SUB_${req.user.id}_${plan}_${Date.now()}`;

    const apiUser = process.env.PAYHERO_API_USER;
    const apiPass = process.env.PAYHERO_API_PASS;
    const channelId = process.env.PAYHERO_CHANNEL_ID;
    
    if (!apiUser || !apiPass || !channelId) {
      // No credentials â€” do NOT auto-upgrade in production. Log and return pending.
      console.log(`[Demo] PayHero credentials missing. Reference: ${reference}`);
      return res.json({ success: true, message: 'STK Push sent! Please check your phone and enter your M-Pesa PIN.' });
    }

    // Base64 encode credentials for Basic Auth
    const payheroAuth = Buffer.from(`${apiUser}:${apiPass}`).toString('base64');

    const response = await fetch('https://backend.payhero.co.ke/api/v2/payments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Basic ${payheroAuth}`
      },
      body: JSON.stringify({
        amount: amount,
        phone_number: phoneNumber,
        channel_id: channelId,
        provider: 'm-pesa',
        external_reference: reference,
        callback_url: `${process.env.APP_URL || 'https://tkmaster.onrender.com'}/api/payhero/callback`
      })
    });

    const data = await response.json();
    if (response.ok && (data.success !== false)) {
      res.json({ success: true, message: 'STK Push sent! Please check your phone and enter your M-Pesa PIN.', reference });
    } else {
      res.status(400).json({ error: data.message || 'Payment initiation failed. Please try again.' });
    }
  } catch (err) {
    console.error('PayHero error:', err);
    res.status(500).json({ error: 'Failed to initiate M-Pesa STK Push' });
  }
});

// PayHero Webhook Callback
app.post('/api/payhero/callback', async (req, res) => {
  try {
    const callbackData = req.body;
    console.log('PayHero Callback Received:', JSON.stringify(callbackData));

    // Only act on confirmed successful payments
    if (callbackData && callbackData.status === 'Success') {
      const extRef = callbackData.external_reference; // Format: SUB_{userId}_{plan}_{timestamp} or EXTRA_{ticketId}_{userId}_{timestamp}

      if (extRef && extRef.startsWith('EXTRA_')) {
        const parts = extRef.split('_');
        // parts[0] = 'EXTRA', parts[1] = ticketId, parts[2] = userId, parts[3] = timestamp
        const ticketId = parts[1];
        const userId = parts[2];
        const ticket = await Ticket.findById(ticketId);
        if (ticket) {
          // Verify external reference matches ticket's stored reference if set
          if (ticket.mpesaReference && ticket.mpesaReference !== extRef) {
            console.warn(`[PayHero Callback] Ticket ${ticketId} reference mismatch: expected ${ticket.mpesaReference}, got ${extRef}`);
            return res.status(200).send('OK');
          }

          // Verify amount paid is >= surchargeFee
          const paidAmount = parseFloat(callbackData.amount);
          if (ticket.surchargeFee && !isNaN(paidAmount) && paidAmount < ticket.surchargeFee) {
            console.warn(`[PayHero Callback] Ticket ${ticketId} paid amount (${paidAmount}) less than required surchargeFee (${ticket.surchargeFee})`);
            return res.status(200).send('OK');
          }

          ticket.status = 'Approved';
          ticket.paymentStatus = 'Paid';
          await ticket.save();
          console.log(`[PayHero Callback] Ticket ${ticketId} extra surcharge verified & paid. Status set to Approved.`);

          const emailUser = await User.findById(userId || ticket.user).select('email');
          if (emailUser) sendBookingConfirmationEmail(emailUser.email, ticket);

          const io = req.app.get('io');
          if (io) {
            io.to(userId).emit('ticket_approved', {
              ticketId: ticket._id,
              status: 'Approved',
              message: 'M-Pesa payment confirmed! Your extra tickets are Approved. 🎉'
            });
          }
        }
      }

      if (extRef && extRef.startsWith('SUB_')) {
        const parts = extRef.split('_');
        // parts[0] = 'SUB', parts[1] = userId, parts[2] = planName, parts[3] = timestamp
        const userId = parts[1];
        // Read plan directly from reference — no amount guessing
        const validPlans = ['VIP', 'Premium', 'Basic'];
        const plan = validPlans.includes(parts[2]) ? parts[2] : null;

        if (!userId || !plan) {
          console.warn(`[PayHero Callback] Could not resolve userId or plan from reference: ${extRef}`);
          return res.status(200).send('OK');
        }

        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
        await User.findByIdAndUpdate(userId, { subscription: plan, subscriptionExpiresAt: expiresAt });
        console.log(`[PayHero] User ${userId} upgraded to ${plan}. Expires: ${expiresAt}`);

        const io = req.app.get('io');
        if (io) {
          io.to(userId).emit('subscription_success', {
            message: `Your M-Pesa payment was confirmed! Subscription upgraded to ${plan}. 🎉`
          });
        }
      }
    } else if (callbackData && (callbackData.status === 'Failed' || callbackData.status === 'Cancelled')) {
      const extRef = callbackData.external_reference;
      if (extRef && extRef.startsWith('EXTRA_')) {
        const ticketId = extRef.split('_')[1];
        const ticket = await Ticket.findById(ticketId);
        if (ticket && ticket.paymentStatus === 'Pending') {
          ticket.paymentStatus = 'Failed';
          await ticket.save();
          console.log(`[PayHero Callback] Ticket ${ticketId} payment marked as Failed.`);
        }
      }
    } else {
      console.log(`[PayHero Callback] Non-success status: ${callbackData?.status}`);
    }

    res.status(200).send('OK');
  } catch (err) {
    console.error('Webhook processing error:', err);
    res.status(500).send('Error');
  }
});

// --- REJECT TICKET (ADMIN) ---
// --- CRON: Reset expired subscriptions daily at midnight ---
cron.schedule('0 0 * * *', async () => {
  try {
    const now = new Date();
    const result = await User.updateMany(
      { subscription: { $nin: ['Free', 'None'] }, subscriptionExpiresAt: { $lt: now } },
      { $set: { subscription: 'Free', subscriptionExpiresAt: null } }
    );
    if (result.modifiedCount > 0) {
      console.log(`[CRON] Reset ${result.modifiedCount} expired subscription(s) to Free.`);
    }
  } catch (err) {
    console.error('[CRON] Subscription reset error:', err.message);
  }
});

// --- CRON: Auto-expire unpaid pending tickets after 15 minutes and release reserved seats ---
cron.schedule('*/2 * * * *', async () => {
  try {
    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
    const expiredPendingTickets = await Ticket.find({
      status: 'Pending',
      paymentStatus: 'Pending',
      purchaseDate: { $lte: fifteenMinutesAgo }
    });

    for (const t of expiredPendingTickets) {
      t.status = 'Expired';
      t.paymentStatus = 'Failed';
      await t.save();

      if (t.eventId && Array.isArray(t.seats) && t.seats.length > 0 && mongoose.Types.ObjectId.isValid(t.eventId)) {
        try {
          await Event.findByIdAndUpdate(t.eventId, {
            $pull: { bookedSeats: { $in: t.seats } }
          });
          console.log(`[CRON] Expired unpaid reservation ${t._id}. Released ${t.seats.length} seat(s).`);
        } catch (pullErr) {
          console.error('[CRON] Seat release error:', pullErr.message);
        }
      }
    }
  } catch (err) {
    console.error('[CRON] Unpaid reservation auto-release error:', err.message);
  }
});

// --- CRON: Retry Failed Emails Every 10 Minutes ---
cron.schedule('*/10 * * * *', async () => {
  try {
    const now = new Date();
    const failed = await FailedEmail.find({ status: 'pending', nextRetryAt: { $lte: now } });
    if (failed.length === 0) return;

    console.log(`[CRON] Retrying ${failed.length} failed email(s)...`);

    for (const record of failed) {
      try {
        let sent = false;
        
        // Re-construct the email based on type
        if (record.type === 'welcome') {
          await sendWelcomeEmail(record.to);
          sent = true;
        } else if (record.type === 'booking') {
          // Re-construct ticket object from payload
          const ticket = {
            _id: record.payload.ticketId,
            eventTitle: record.payload.eventTitle,
            seats: record.payload.seats || [],
            totalPrice: record.payload.totalPrice,
            currency: record.payload.currency
          };
          await sendBookingConfirmationEmail(record.to, ticket);
          sent = true;
        } else if (record.type === 'reset') {
          await resend.emails.send({
            to: record.to,
            from: FROM_EMAIL,
            subject: 'Reset your Ticketmaster password ðŸ”‘',
            html: `<div style="font-family:Inter,sans-serif;max-width:600px;margin:auto;background:#f9f9f9;border-radius:12px;overflow:hidden">
                    <div style="background:#026cdf;padding:32px;text-align:center"><h1 style="color:white;font-style:italic;margin:0;font-size:32px">Ticketmaster</h1></div>
                    <div style="padding:32px;background:white">
                      <h2 style="color:#1a1a1a">Reset your password</h2>
                      <p style="color:#555;line-height:1.6">You requested a password reset. Click the button below to set a new password. This link expires in 1 hour.</p>
                      <a href="${record.payload.resetUrl}" style="display:inline-block;margin-top:16px;padding:14px 32px;background:#026cdf;color:white;border-radius:8px;text-decoration:none;font-weight:bold;font-size:16px">Reset Password</a>
                      <p style="color:#aaa;font-size:12px;margin-top:24px">If you didn't request this, you can safely ignore this email.</p>
                    </div>
                  </div>`
          });
          sent = true;
        } else if (record.type === 'transfer') {
          await resend.emails.send({
            to: record.to,
            from: FROM_EMAIL,
            subject: `You received ${record.payload.length} ticket(s) for ${record.payload.eventTitle}!`,
            html: record.payload.emailHtml,
            attachments: []
          });
          sent = true;
        } else if (record.type === 'approved') {
          await resend.emails.send({
            to: record.to,
            from: FROM_EMAIL,
            subject: `Your ticket for "${record.payload.eventTitle}" has been approved âœ…`,
            html: `<div style="font-family:Inter,sans-serif;max-width:600px;margin:auto">
              <div style="background:#026cdf;padding:24px;text-align:center"><h1 style="color:white;font-style:italic;margin:0">Ticketmaster</h1></div>
              <div style="padding:24px">
                <h2>Your booking is approved!</h2>
                <p>Your ticket(s) for <strong>${record.payload.eventTitle}</strong> have been approved by the admin.</p>
                <p>You can view your tickets in the app under <strong>My Tickets</strong>.</p>
              </div>
            </div>`
          });
          sent = true;
        } else if (record.type === 'rejected') {
          await resend.emails.send({
            to: record.to,
            from: FROM_EMAIL,
            subject: `Your ticket for "${record.payload.eventTitle}" was not approved âŒ`,
            html: `<div style="font-family:Inter,sans-serif;max-width:600px;margin:auto">
              <div style="background:#026cdf;padding:24px;text-align:center"><h1 style="color:white;font-style:italic;margin:0">Ticketmaster</h1></div>
              <div style="padding:24px">
                <h2>Booking Update</h2>
                <p>Unfortunately, your booking for <strong>${record.payload.eventTitle}</strong> could not be approved at this time.</p>
                <p>Please contact support or try booking again.</p>
              </div>
            </div>`
          });
          sent = true;
        }

        if (sent) {
          record.status = 'sent';
          await record.save();
        }
      } catch (innerErr) {
        record.retries += 1;
        record.lastError = innerErr.message;
        if (record.retries >= 5) {
          record.status = 'dead';
        } else {
          // Exponential backoff: 10 minutes, 20 mins, 30 mins...
          record.nextRetryAt = new Date(Date.now() + (record.retries * 10 * 60 * 1000));
        }
        await record.save();
      }
    }
  } catch (err) {
    console.error('[CRON] Failed emails retry error:', err.message);
  }
});

// --- ADMIN: Failed Emails API ---
app.get('/api/admin/failed-emails', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const emails = await FailedEmail.find().sort({ createdAt: -1 }).limit(100);
    res.json(emails);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/admin/failed-emails/:id/resend', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const record = await FailedEmail.findById(req.params.id);
    if (!record) return res.status(404).json({ error: 'Record not found' });
    
    // reset retries and trigger next run instantly
    record.status = 'pending';
    record.retries = 0;
    record.nextRetryAt = new Date();
    await record.save();
    
    res.json({ success: true, message: 'Email queued for retry. It will be sent on the next cron cycle.' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
