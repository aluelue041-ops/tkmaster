import React, { useState } from 'react';
import { STADIUM_LAYOUTS, getLayoutById, getEffectiveCategories } from '../utils/stadiumLayouts';

/**
 * VenueSeatMap - Renders vector interactive stadium layouts matching real-world concert venues:
 * 1. Singapore Indoor Stadium - Runway & Catwalk (Stray Kids style)
 * 2. Singapore National Stadium - 360° Central Stage (BTS style)
 * 3. Singapore Indoor Stadium - Diamond Center Stage (BOYNEXTDOOR style)
 * 4. Singapore Indoor Stadium - T-Stage & Seated Floor (BABYMONSTER style)
 * 5. APEX @ EXPO - Exhibition Arena (LE SSERAFIM style)
 * 6. Standard Concert Oval
 */
export default function VenueSeatMap({
  layout = 'indoor-runway',
  activeZone = 'All',
  onZoneClick = () => {},
  interactive = true,
  seatConfig = null,
  customLayout = null,
  onMapClick = null,
  onHotspotClick = null,
  onHotspotRemove = null,
  showLegend = true,
  basePrice = 80,
  currency = '$',
  style = {}
}) {
  const [hoveredZone, setHoveredZone] = useState(null);
  const [viewType, setViewType] = useState('real'); // 'real' for real stadium poster layout, 'schematic' for vector
  const [isZoomed, setIsZoomed] = useState(false);
  const isCustom = layout === 'custom' || Boolean(customLayout?.image);
  const layoutData = getLayoutById(layout);
  const effectiveCategories = getEffectiveCategories(layout, customLayout);
  const activeImage = isCustom ? customLayout?.image : layoutData.image;

  const getZoneOpacity = (zoneId) => {
    if (activeZone === 'All' && !hoveredZone) return 1;
    if (hoveredZone && hoveredZone === zoneId) return 1;
    if (activeZone !== 'All') {
      return activeZone === zoneId ? 1 : 0.22;
    }
    return hoveredZone ? 0.35 : 1;
  };

  const handleZoneClick = (zoneId) => {
    if (!interactive) return;
    if (activeZone === zoneId) {
      onZoneClick('All');
    } else {
      onZoneClick(zoneId);
    }
  };

  // Render SVG based on layout
  const renderLayoutSvg = () => {
    switch (layout) {
      case 'national-360':
        return renderNational360();
      case 'indoor-diamond':
        return renderIndoorDiamond();
      case 'indoor-tstage':
        return renderIndoorTStage();
      case 'expo-hall':
        return renderExpoHall();
      case 'concert-oval':
        return renderConcertOval();
      case 'indoor-runway':
      default:
        return renderIndoorRunway();
    }
  };

  // 1. Singapore Indoor Stadium — Runway & Catwalk (Stray Kids Style)
  const renderIndoorRunway = () => (
    <svg viewBox="0 0 540 380" style={{ width: '100%', height: 'auto', display: 'block' }}>
      <defs>
        <radialGradient id="stadiumGlow1" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#0f172a" />
        </radialGradient>
      </defs>
      {/* Background Arena Shell */}
      <rect x="0" y="0" width="540" height="380" rx="16" fill="url(#stadiumGlow1)" />

      {/* Arena Orientation Labels */}
      <text x="270" y="24" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="700" letterSpacing="3">NORTH</text>
      <text x="35" y="195" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="700" letterSpacing="3" transform="rotate(-90, 35, 195)">WEST</text>
      <text x="505" y="195" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="700" letterSpacing="3" transform="rotate(90, 505, 195)">EAST</text>

      {/* 🏟️ MAIN STAGE & EXTENDED RUNWAY */}
      <g>
        {/* Main Stage Base */}
        <polygon points="170,335 370,335 390,290 150,290" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />
        <text x="270" y="318" textAnchor="middle" fill="#0f172a" fontSize="14" fontWeight="900" letterSpacing="3">STAGE</text>

        {/* Extended Catwalk Runway */}
        <rect x="250" y="165" width="40" height="125" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />
        {/* Satellite Stage Platform at Runway Tip */}
        <polygon points="270,135 305,165 235,165" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />
      </g>

      {/* VIP STANDING PEN A (East of Runway - Magenta) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('vip_standing')}
        onClick={() => handleZoneClick('vip_standing')}
        onMouseEnter={() => setHoveredZone('vip_standing')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <polygon points="298,172 375,172 360,285 298,285" fill="#ec4899" stroke="#be185d" strokeWidth="1.5" />
        <text x="334" y="225" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="800">STANDING</text>
        <text x="334" y="238" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="800">PEN A</text>
      </g>

      {/* VIP STANDING PEN B (West of Runway - Magenta) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('vip_standing')}
        onClick={() => handleZoneClick('vip_standing')}
        onMouseEnter={() => setHoveredZone('vip_standing')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <polygon points="165,172 242,172 242,285 180,285" fill="#ec4899" stroke="#be185d" strokeWidth="1.5" />
        <text x="206" y="225" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="800">STANDING</text>
        <text x="206" y="238" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="800">PEN B</text>
      </g>

      {/* CAT 1 STANDING (Front/Surrounding Strip - Yellow) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat1_standing')}
        onClick={() => handleZoneClick('cat1_standing')}
        onMouseEnter={() => setHoveredZone('cat1_standing')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <polygon points="298,168 382,168 392,142 308,142" fill="#eab308" stroke="#ca8a04" strokeWidth="1.2" />
        <polygon points="242,168 158,168 148,142 232,142" fill="#eab308" stroke="#ca8a04" strokeWidth="1.2" />
        <text x="350" y="157" textAnchor="middle" fill="#713f12" fontSize="8" fontWeight="800">CAT 1</text>
        <text x="190" y="157" textAnchor="middle" fill="#713f12" fontSize="8" fontWeight="800">CAT 1</text>
      </g>

      {/* FOH SOUND & LIGHT MIXER BOOTH */}
      <rect x="245" y="85" width="50" height="26" rx="4" fill="#334155" stroke="#475569" strokeWidth="1.5" />
      <text x="270" y="102" textAnchor="middle" fill="#f1f5f9" fontSize="8" fontWeight="800" letterSpacing="1">FOH</text>

      {/* VIP SEATED (Inner Horseshoe Blocks - Cyan) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('vip_seated')}
        onClick={() => handleZoneClick('vip_seated')}
        onMouseEnter={() => setHoveredZone('vip_seated')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        {/* West inner blocks 228-231 */}
        <polygon points="120,165 142,130 185,130 155,175" fill="#06b6d4" stroke="#0891b2" strokeWidth="1.2" />
        <polygon points="145,128 178,88 220,95 188,128" fill="#06b6d4" stroke="#0891b2" strokeWidth="1.2" />
        {/* East inner blocks 218-221 */}
        <polygon points="385,175 355,130 398,130 420,165" fill="#06b6d4" stroke="#0891b2" strokeWidth="1.2" />
        <polygon points="352,128 320,95 362,88 395,128" fill="#06b6d4" stroke="#0891b2" strokeWidth="1.2" />
        <text x="160" y="112" textAnchor="middle" fill="#ffffff" fontSize="8" fontWeight="700">VIP 229</text>
        <text x="380" y="112" textAnchor="middle" fill="#ffffff" fontSize="8" fontWeight="700">VIP 219</text>
      </g>

      {/* CAT 2 (Mid Horseshoe Bowl - Blue) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat2')}
        onClick={() => handleZoneClick('cat2')}
        onMouseEnter={() => setHoveredZone('cat2')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        {/* North curve blocks */}
        <rect x="225" y="48" width="42" height="28" rx="3" fill="#3b82f6" stroke="#2563eb" strokeWidth="1.2" />
        <rect x="273" y="48" width="42" height="28" rx="3" fill="#3b82f6" stroke="#2563eb" strokeWidth="1.2" />
        {/* East mid curve */}
        <polygon points="405,132 445,170 422,175 385,135" fill="#3b82f6" stroke="#2563eb" strokeWidth="1.2" />
        <polygon points="425,175 460,215 440,220 405,180" fill="#3b82f6" stroke="#2563eb" strokeWidth="1.2" />
        {/* West mid curve */}
        <polygon points="135,132 155,135 118,175 95,170" fill="#3b82f6" stroke="#2563eb" strokeWidth="1.2" />
        <polygon points="115,180 80,220 100,220 135,175" fill="#3b82f6" stroke="#2563eb" strokeWidth="1.2" />
        <text x="246" y="65" textAnchor="middle" fill="#ffffff" fontSize="8" fontWeight="700">222</text>
        <text x="294" y="65" textAnchor="middle" fill="#ffffff" fontSize="8" fontWeight="700">221</text>
      </g>

      {/* CAT 3 (North Upper Tier - Red) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat3')}
        onClick={() => handleZoneClick('cat3')}
        onMouseEnter={() => setHoveredZone('cat3')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <rect x="180" y="32" width="40" height="26" rx="3" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" />
        <rect x="320" y="32" width="40" height="26" rx="3" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" />
        <polygon points="440,225 478,265 455,270 420,230" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" />
        <polygon points="100,225 120,230 85,270 62,265" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" />
        <text x="200" y="48" textAnchor="middle" fill="#ffffff" fontSize="8" fontWeight="700">CAT 3</text>
        <text x="340" y="48" textAnchor="middle" fill="#ffffff" fontSize="8" fontWeight="700">CAT 3</text>
      </g>

      {/* CAT 4 (Outer Horseshoe Tier 300s - Green) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat4')}
        onClick={() => handleZoneClick('cat4')}
        onMouseEnter={() => setHoveredZone('cat4')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <rect x="135" y="38" width="40" height="24" rx="3" fill="#22c55e" stroke="#16a34a" strokeWidth="1.2" />
        <rect x="365" y="38" width="40" height="24" rx="3" fill="#22c55e" stroke="#16a34a" strokeWidth="1.2" />
        <polygon points="480,268 495,295 470,300 455,273" fill="#22c55e" stroke="#16a34a" strokeWidth="1.2" />
        <polygon points="60,268 85,273 70,300 45,295" fill="#22c55e" stroke="#16a34a" strokeWidth="1.2" />
        <text x="155" y="53" textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="700">328</text>
        <text x="385" y="53" textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="700">314</text>
      </g>

      {/* CAT 5 & CAT 6 (Side & Corner Restricted Views - Orange & Purple) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat5')}
        onClick={() => handleZoneClick('cat5')}
        onMouseEnter={() => setHoveredZone('cat5')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <polygon points="440,305 475,325 450,340 420,315" fill="#f97316" stroke="#ea580c" strokeWidth="1.2" />
        <polygon points="100,305 120,315 90,340 65,325" fill="#f97316" stroke="#ea580c" strokeWidth="1.2" />
        <text x="450" y="325" textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="700">CAT 5</text>
        <text x="90" y="325" textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="700">CAT 5</text>
      </g>

      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat6')}
        onClick={() => handleZoneClick('cat6')}
        onMouseEnter={() => setHoveredZone('cat6')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <polygon points="475,328 495,340 475,355 455,342" fill="#a855f7" stroke="#9333ea" strokeWidth="1.2" />
        <polygon points="65,328 85,342 65,355 45,340" fill="#a855f7" stroke="#9333ea" strokeWidth="1.2" />
        <text x="475" y="344" textAnchor="middle" fill="#ffffff" fontSize="6.5" fontWeight="700">CAT 6</text>
        <text x="65" y="344" textAnchor="middle" fill="#ffffff" fontSize="6.5" fontWeight="700">CAT 6</text>
      </g>
    </svg>
  );

  // 2. Singapore National Stadium — 360° Central Stage (BTS Style)
  // 2. Singapore National Stadium — 360° Central Stage (BTS World Tour 'ARIRANG' Style)
  const renderNational360 = () => {
    const cx = 320;
    const cy = 240;

    // Helper to build an elliptical arc wedge polygon
    const arcWedge = (rx1, ry1, rx2, ry2, a1Deg, a2Deg) => {
      const toRad = (d) => (d * Math.PI) / 180;
      const r1 = toRad(a1Deg);
      const r2 = toRad(a2Deg);
      const x1o = cx + rx2 * Math.cos(r1);
      const y1o = cy + ry2 * Math.sin(r1);
      const x2o = cx + rx2 * Math.cos(r2);
      const y2o = cy + ry2 * Math.sin(r2);
      const x2i = cx + rx1 * Math.cos(r2);
      const y2i = cy + ry1 * Math.sin(r2);
      const x1i = cx + rx1 * Math.cos(r1);
      const y1i = cy + ry1 * Math.sin(r1);
      return `${x1o.toFixed(1)},${y1o.toFixed(1)} ${x2o.toFixed(1)},${y2o.toFixed(1)} ${x2i.toFixed(1)},${y2i.toFixed(1)} ${x1i.toFixed(1)},${y1i.toFixed(1)}`;
    };

    const labelPos = (rx, ry, aDeg) => {
      const r = (aDeg * Math.PI) / 180;
      return { x: cx + rx * Math.cos(r), y: cy + ry * Math.sin(r) };
    };

    const zoneProps = (zoneId) => ({
      cursor: interactive ? 'pointer' : 'default',
      opacity: getZoneOpacity(zoneId),
      onClick: () => handleZoneClick(zoneId),
      onMouseEnter: () => setHoveredZone(zoneId),
      onMouseLeave: () => setHoveredZone(null),
      style: { transition: 'opacity 0.15s ease' }
    });

    // 600s North: 645..631 (angles 216° to 324°, step 7.2°)
    const north600 = [645, 644, 643, 642, 641, 640, 639, 638, 637, 636, 635, 634, 633, 632, 631];
    // 600s South: 606..620 (angles 144° down to 36°, step -7.2°)
    const south600 = [606, 607, 608, 609, 610, 611, 612, 613, 614, 615, 616, 617, 618, 619, 620];

    // 400s North+East+South: 446..405 (42 sections around oval, leaving West gap or full)
    // Top: 446..430 (208° to 332°), East: 429..421 (-28° to 28°), Bottom: 420..405 (28° to 152°)
    const north400 = [446, 445, 444, 443, 442, 441, 440, 439, 438, 437, 436, 435, 434, 433, 432, 431, 430];
    const east400 = [429, 428, 427, 426, 425, 424, 423, 422, 421];
    const south400 = [405, 406, 407, 408, 409, 410, 411, 412, 413, 414, 415, 416, 417, 418, 419, 420];

    // 100s West & East arcs (CAT 3 red)
    const west100Top = ['144B', '145', '146', '147', '148', '149', '150'];
    const west100Bot = ['101', '102', '103', '104', '105', '106', '107A'];
    const east100Top = ['132A', '131', '130', '129', '128', '127', '126'];
    const east100Bot = ['125', '124', '123', '122', '121', '120', '119B'];

    return (
      <svg viewBox="0 0 640 480" style={{ width: '100%', height: 'auto', display: 'block', background: '#f8fafc' }}>
        {/* Clean Stadium Poster Background */}
        <rect x="0" y="0" width="640" height="480" rx="14" fill="#ffffff" />

        {/* Top BTS Arirang Header Strip */}
        <rect x="0" y="0" width="640" height="32" fill="#dc143c" />
        <text x="320" y="21" textAnchor="middle" fill="#0f172a" fontSize="15" fontWeight="900" letterSpacing="3">
          BTS WORLD TOUR ARIRANG • SEATMAP
        </text>

        {/* Compass Labels */}
        <text x="320" y="168" textAnchor="middle" fill="#475569" fontSize="9" fontWeight="800">N</text>
        <text x="320" y="319" textAnchor="middle" fill="#475569" fontSize="9" fontWeight="800">S</text>
        <text x="148" y="243" textAnchor="middle" fill="#475569" fontSize="9" fontWeight="800">W</text>
        <text x="492" y="243" textAnchor="middle" fill="#475569" fontSize="9" fontWeight="800">E</text>

        {/* WEST ZONE Exposed to weather elements */}
        <text x="58" y="240" textAnchor="middle" fill="#334155" fontSize="8" fontWeight="800" transform="rotate(-90, 58, 240)">
          WEST ZONE
        </text>
        <text x="70" y="240" textAnchor="middle" fill="#64748b" fontSize="6.5" fontWeight="600" transform="rotate(-90, 70, 240)">
          Exposed to weather elements
        </text>
        <polyline points="74,95 110,122 104,129 148,162" fill="none" stroke="#1e293b" strokeWidth="1.2" />
        <polyline points="74,385 110,358 104,351 148,318" fill="none" stroke="#1e293b" strokeWidth="1.2" />

        {/* ── 600s UPPER BOWL (CAT 5 Orange & CAT 6 Purple) ── */}
        {north600.map((num, idx) => {
          const isCat6 = num === 645 || num === 644 || num === 632 || num === 631;
          const zone = isCat6 ? 'cat6' : 'cat5';
          const a1 = 216 + idx * 7.2 + 0.5;
          const a2 = 216 + (idx + 1) * 7.2 - 0.5;
          const lp = labelPos(252, 187, (a1 + a2) / 2);
          return (
            <g key={num} {...zoneProps(zone)}>
              <polygon
                points={arcWedge(238, 174, 266, 200, a1, a2)}
                fill={isCat6 ? '#a370d6' : '#d98d32'}
                stroke="#ffffff"
                strokeWidth="1"
              />
              <text x={lp.x} y={lp.y + 2.5} textAnchor="middle" fill="#ffffff" fontSize="6.5" fontWeight="700">{num}</text>
            </g>
          );
        })}

        {south600.map((num, idx) => {
          const isCat6 = num === 606 || num === 607 || num === 619 || num === 620;
          const zone = isCat6 ? 'cat6' : 'cat5';
          const a1 = 144 - idx * 7.2 - 0.5;
          const a2 = 144 - (idx + 1) * 7.2 + 0.5;
          const lp = labelPos(252, 187, (a1 + a2) / 2);
          return (
            <g key={num} {...zoneProps(zone)}>
              <polygon
                points={arcWedge(238, 174, 266, 200, a2, a1)}
                fill={isCat6 ? '#a370d6' : '#d98d32'}
                stroke="#ffffff"
                strokeWidth="1"
              />
              <text x={lp.x} y={lp.y + 2.5} textAnchor="middle" fill="#ffffff" fontSize="6.5" fontWeight="700">{num}</text>
            </g>
          );
        })}

        {/* ── 400s MID BOWL (CAT 4 Green & CAT 3 Red) ── */}
        {north400.map((num, idx) => {
          const isCat4 = num >= 444 || num <= 432;
          const zone = isCat4 ? 'cat4' : 'cat3';
          const step = 124 / north400.length;
          const a1 = 208 + idx * step + 0.5;
          const a2 = 208 + (idx + 1) * step - 0.5;
          const lp = labelPos(221, 159, (a1 + a2) / 2);
          return (
            <g key={num} {...zoneProps(zone)}>
              <polygon
                points={arcWedge(208, 147, 234, 171, a1, a2)}
                fill={isCat4 ? '#66b84d' : '#e05252'}
                stroke="#ffffff"
                strokeWidth="1"
              />
              <text x={lp.x} y={lp.y + 2.5} textAnchor="middle" fill="#ffffff" fontSize="6" fontWeight="700">{num}</text>
            </g>
          );
        })}

        {east400.map((num, idx) => {
          const step = 56 / east400.length;
          const a1 = -28 + idx * step + 0.5;
          const a2 = -28 + (idx + 1) * step - 0.5;
          const lp = labelPos(228, 162, (a1 + a2) / 2);
          return (
            <g key={num} {...zoneProps('cat4')}>
              <polygon
                points={arcWedge(214, 148, 242, 176, a1, a2)}
                fill="#66b84d"
                stroke="#ffffff"
                strokeWidth="1"
              />
              <text x={lp.x} y={lp.y + 2.5} textAnchor="middle" fill="#ffffff" fontSize="6" fontWeight="700">{num}</text>
            </g>
          );
        })}

        {south400.map((num, idx) => {
          const isCat4 = num <= 407 || num >= 419;
          const zone = isCat4 ? 'cat4' : 'cat3';
          const step = 124 / south400.length;
          const a1 = 152 - idx * step - 0.5;
          const a2 = 152 - (idx + 1) * step + 0.5;
          const lp = labelPos(221, 159, (a1 + a2) / 2);
          return (
            <g key={num} {...zoneProps(zone)}>
              <polygon
                points={arcWedge(208, 147, 234, 171, a2, a1)}
                fill={isCat4 ? '#66b84d' : '#e05252'}
                stroke="#ffffff"
                strokeWidth="1"
              />
              <text x={lp.x} y={lp.y + 2.5} textAnchor="middle" fill="#ffffff" fontSize="6" fontWeight="700">{num}</text>
            </g>
          );
        })}

        {/* ── 100s LOWER BOWL ── */}
        {/* North 142-134 (CAT 2 Blue & CAT 1 Yellow) */}
        {[142, 141, 140, 139, 138, 137, 136, 135, 134].map((num, idx) => {
          const isCat1 = num >= 137 && num <= 139;
          const zone = isCat1 ? 'cat1' : 'cat2';
          const x = 224 + idx * 21.5;
          return (
            <g key={num} {...zoneProps(zone)}>
              <rect x={x} y="122" width="19.5" height="24" rx="2" fill={isCat1 ? '#ece34c' : '#3b9bd9'} stroke="#ffffff" strokeWidth="1" />
              <text x={x + 9.75} y="137" textAnchor="middle" fill={isCat1 ? '#334155' : '#ffffff'} fontSize="6.5" fontWeight="800">{num}</text>
            </g>
          );
        })}

        {/* South 109-117 (CAT 2 Blue & CAT 1 Yellow) */}
        {[109, 110, 111, 112, 113, 114, 115, 116, 117].map((num, idx) => {
          const isCat1 = num >= 112 && num <= 114;
          const zone = isCat1 ? 'cat1' : 'cat2';
          const x = 224 + idx * 21.5;
          return (
            <g key={num} {...zoneProps(zone)}>
              <rect x={x} y="334" width="19.5" height="24" rx="2" fill={isCat1 ? '#ece34c' : '#3b9bd9'} stroke="#ffffff" strokeWidth="1" />
              <text x={x + 9.75} y="349" textAnchor="middle" fill={isCat1 ? '#334155' : '#ffffff'} fontSize="6.5" fontWeight="800">{num}</text>
            </g>
          );
        })}

        {/* West 100s (CAT 3 Red) */}
        {west100Top.map((num, idx) => {
          const step = 42 / west100Top.length;
          const a1 = 228 - idx * step;
          const a2 = a1 - step + 0.8;
          const lp = labelPos(183, 127, (a1 + a2) / 2);
          return (
            <g key={num} {...zoneProps('cat3')}>
              <polygon points={arcWedge(166, 115, 200, 140, a2, a1)} fill="#e05252" stroke="#ffffff" strokeWidth="1" />
              <text x={lp.x} y={lp.y + 2} textAnchor="middle" fill="#ffffff" fontSize="5.8" fontWeight="700">{num}</text>
            </g>
          );
        })}
        {west100Bot.map((num, idx) => {
          const step = 42 / west100Bot.length;
          const a1 = 176 - idx * step;
          const a2 = a1 - step + 0.8;
          const lp = labelPos(183, 127, (a1 + a2) / 2);
          return (
            <g key={num} {...zoneProps('cat3')}>
              <polygon points={arcWedge(166, 115, 200, 140, a2, a1)} fill="#e05252" stroke="#ffffff" strokeWidth="1" />
              <text x={lp.x} y={lp.y + 2} textAnchor="middle" fill="#ffffff" fontSize="5.8" fontWeight="700">{num}</text>
            </g>
          );
        })}

        {/* East 100s (CAT 3 Red) */}
        {east100Top.map((num, idx) => {
          const step = 42 / east100Top.length;
          const a1 = -48 + idx * step;
          const a2 = a1 + step - 0.8;
          const lp = labelPos(183, 127, (a1 + a2) / 2);
          return (
            <g key={num} {...zoneProps('cat3')}>
              <polygon points={arcWedge(166, 115, 200, 140, a1, a2)} fill="#e05252" stroke="#ffffff" strokeWidth="1" />
              <text x={lp.x} y={lp.y + 2} textAnchor="middle" fill="#ffffff" fontSize="5.8" fontWeight="700">{num}</text>
            </g>
          );
        })}
        {east100Bot.map((num, idx) => {
          const step = 42 / east100Bot.length;
          const a1 = 6 + idx * step;
          const a2 = a1 + step - 0.8;
          const lp = labelPos(183, 127, (a1 + a2) / 2);
          return (
            <g key={num} {...zoneProps('cat3')}>
              <polygon points={arcWedge(166, 115, 200, 140, a1, a2)} fill="#e05252" stroke="#ffffff" strokeWidth="1" />
              <text x={lp.x} y={lp.y + 2} textAnchor="middle" fill="#ffffff" fontSize="5.8" fontWeight="700">{num}</text>
            </g>
          );
        })}

        {/* Corner 100s tabs (144A, 132B, 107B, 119A) */}
        {[
          { label: '144A', x: 192, y: 126 },
          { label: '132B', x: 432, y: 126 },
          { label: '107B', x: 192, y: 344 },
          { label: '119A', x: 432, y: 344 }
        ].map((t) => (
          <g key={t.label} {...zoneProps('cat3')}>
            <rect x={t.x} y={t.y} width="18" height="10" rx="2" fill="#e05252" stroke="#ffffff" strokeWidth="0.8" />
            <text x={t.x + 9} y={t.y + 7.5} textAnchor="middle" fill="#ffffff" fontSize="5.2" fontWeight="800">{t.label}</text>
          </g>
        ))}

        {/* FOH Booths */}
        {[
          { x: 162, y: 212 }, { x: 162, y: 252 },
          { x: 464, y: 212 }, { x: 464, y: 252 }
        ].map((f, i) => (
          <g key={i}>
            <rect x={f.x} y={f.y} width="14" height="18" rx="2" fill="#0f172a" />
            <text x={f.x + 7} y={f.y + 11.5} textAnchor="middle" fill="#ffffff" fontSize="5.5" fontWeight="800">FOH</text>
          </g>
        ))}

        {/* ── FLOOR QUADRANTS: PA (North), PB (East), PC (South), PD (West) ── */}
        {/* PA Outer (PA14..PA8 - CAT 1 Yellow) */}
        {['PA14', 'PA13', 'PA12', 'PA11', 'PA10', 'PA9', 'PA8'].map((sec, idx) => {
          const x = 236 + idx * 24;
          return (
            <g key={sec} {...zoneProps('cat1')}>
              <rect x={x} y="172" width="22" height="16" rx="2" fill="#ece34c" stroke="#ffffff" strokeWidth="0.8" />
              <text x={x + 11} y="182.5" textAnchor="middle" fill="#334155" fontSize="6" fontWeight="800">{sec}</text>
            </g>
          );
        })}
        {/* PA Inner (PA7..PA1 - VIP Magenta) */}
        {['PA7', 'PA6', 'PA5', 'PA4', 'PA3', 'PA2', 'PA1'].map((sec, idx) => {
          const x = 236 + idx * 24;
          return (
            <g key={sec} {...zoneProps('vip')}>
              <rect x={x} y="191" width="22" height="16" rx="2" fill="#d938c7" stroke="#ffffff" strokeWidth="0.8" />
              <text x={x + 11} y="201.5" textAnchor="middle" fill="#ffffff" fontSize="6" fontWeight="800">{sec}</text>
            </g>
          );
        })}

        {/* PC Inner (PC1..PC7 - VIP Magenta) */}
        {['PC1', 'PC2', 'PC3', 'PC4', 'PC5', 'PC6', 'PC7'].map((sec, idx) => {
          const x = 236 + idx * 24;
          return (
            <g key={sec} {...zoneProps('vip')}>
              <rect x={x} y="273" width="22" height="16" rx="2" fill="#d938c7" stroke="#ffffff" strokeWidth="0.8" />
              <text x={x + 11} y="283.5" textAnchor="middle" fill="#ffffff" fontSize="6" fontWeight="800">{sec}</text>
            </g>
          );
        })}
        {/* PC Outer (PC8..PC14 - CAT 1 Yellow) */}
        {['PC8', 'PC9', 'PC10', 'PC11', 'PC12', 'PC13', 'PC14'].map((sec, idx) => {
          const x = 236 + idx * 24;
          return (
            <g key={sec} {...zoneProps('cat1')}>
              <rect x={x} y="292" width="22" height="16" rx="2" fill="#ece34c" stroke="#ffffff" strokeWidth="0.8" />
              <text x={x + 11} y="302.5" textAnchor="middle" fill="#334155" fontSize="6" fontWeight="800">{sec}</text>
            </g>
          );
        })}

        {/* PD West Floor: Inner VIP (PD1..PD7), Mid CAT 1 (PD8,10,12), Outer CAT 2 (PD9,11,13) */}
        {['PD4', 'PD5', 'PD6', 'PD7'].map((sec, idx) => {
          const y = 212 + idx * 14.5;
          return (
            <g key={sec} {...zoneProps('vip')}>
              <rect x="220" y={y} width="20" height="12.5" rx="2" fill="#d938c7" stroke="#ffffff" strokeWidth="0.8" />
              <text x="230" y={y + 8.5} textAnchor="middle" fill="#ffffff" fontSize="5.5" fontWeight="800">{sec}</text>
            </g>
          );
        })}
        {['PD1', 'PD2', 'PD3'].map((sec, idx) => {
          const y = 218 + idx * 15;
          return (
            <g key={sec} {...zoneProps('vip')}>
              <rect x="243" y={y} width="18" height="13" rx="2" fill="#d938c7" stroke="#ffffff" strokeWidth="0.8" />
              <text x="252" y={y + 8.5} textAnchor="middle" fill="#ffffff" fontSize="5.5" fontWeight="800">{sec}</text>
            </g>
          );
        })}
        {['PD9', 'PD10', 'PD11', 'PD12', 'PD13'].map((sec, idx) => {
          const y = 198 + idx * 17;
          return (
            <g key={sec} {...zoneProps('cat1')}>
              <rect x="198" y={y} width="18" height="15" rx="2" fill="#ece34c" stroke="#ffffff" strokeWidth="0.8" />
              <text x="207" y={y + 10} textAnchor="middle" fill="#334155" fontSize="5.5" fontWeight="800">{sec}</text>
            </g>
          );
        })}
        {['PD9', 'PD11', 'PD13'].map((sec, idx) => {
          const y = 204 + idx * 24;
          return (
            <g key={`${sec}-b`} {...zoneProps('cat2')}>
              <rect x="180" y={y} width="16" height="21" rx="2" fill="#3b9bd9" stroke="#ffffff" strokeWidth="0.8" />
              <text x="188" y={y + 13} textAnchor="middle" fill="#ffffff" fontSize="5.2" fontWeight="800">{sec}</text>
            </g>
          );
        })}

        {/* PB East Floor: Inner VIP (PB1..PB7), Mid CAT 1 (PB8..PB10), Outer CAT 2 (PB11..PB13) */}
        {['PB1', 'PB2', 'PB3'].map((sec, idx) => {
          const y = 218 + idx * 15;
          return (
            <g key={sec} {...zoneProps('vip')}>
              <rect x="379" y={y} width="18" height="13" rx="2" fill="#d938c7" stroke="#ffffff" strokeWidth="0.8" />
              <text x="388" y={y + 8.5} textAnchor="middle" fill="#ffffff" fontSize="5.5" fontWeight="800">{sec}</text>
            </g>
          );
        })}
        {['PB4', 'PB5', 'PB6', 'PB7'].map((sec, idx) => {
          const y = 212 + idx * 14.5;
          return (
            <g key={sec} {...zoneProps('vip')}>
              <rect x="400" y={y} width="20" height="12.5" rx="2" fill="#d938c7" stroke="#ffffff" strokeWidth="0.8" />
              <text x="410" y={y + 8.5} textAnchor="middle" fill="#ffffff" fontSize="5.5" fontWeight="800">{sec}</text>
            </g>
          );
        })}
        {['PB8', 'PB9', 'PB10'].map((sec, idx) => {
          const y = 204 + idx * 24;
          return (
            <g key={sec} {...zoneProps('cat1')}>
              <rect x="424" y={y} width="16" height="21" rx="2" fill="#ece34c" stroke="#ffffff" strokeWidth="0.8" />
              <text x="432" y={y + 13} textAnchor="middle" fill="#334155" fontSize="5.2" fontWeight="800">{sec}</text>
            </g>
          );
        })}
        {['PB11', 'PB12', 'PB13'].map((sec, idx) => {
          const y = 204 + idx * 24;
          return (
            <g key={sec} {...zoneProps('cat2')}>
              <rect x="442" y={y} width="16" height="21" rx="2" fill="#3b9bd9" stroke="#ffffff" strokeWidth="0.8" />
              <text x={450} y={y + 13} textAnchor="middle" fill="#ffffff" fontSize="5.2" fontWeight="800">{sec}</text>
            </g>
          );
        })}

        {/* ── 360° CENTER STAGE & X-SHAPED CATWALKS ── */}
        <g>
          {/* 4 Diagonal X Catwalks */}
          <line x1="296" y1="226" x2="225" y2="195" stroke="#0f172a" strokeWidth="7" strokeLinecap="round" />
          <line x1="296" y1="226" x2="225" y2="195" stroke="#ffffff" strokeWidth="4.5" strokeLinecap="round" />
          <line x1="344" y1="226" x2="415" y2="195" stroke="#0f172a" strokeWidth="7" strokeLinecap="round" />
          <line x1="344" y1="226" x2="415" y2="195" stroke="#ffffff" strokeWidth="4.5" strokeLinecap="round" />
          <line x1="296" y1="254" x2="225" y2="285" stroke="#0f172a" strokeWidth="7" strokeLinecap="round" />
          <line x1="296" y1="254" x2="225" y2="285" stroke="#ffffff" strokeWidth="4.5" strokeLinecap="round" />
          <line x1="344" y1="254" x2="415" y2="285" stroke="#0f172a" strokeWidth="7" strokeLinecap="round" />
          <line x1="344" y1="254" x2="415" y2="285" stroke="#ffffff" strokeWidth="4.5" strokeLinecap="round" />

          {/* Center Stage Circle */}
          <circle cx="320" cy="240" r="30" fill="#ffffff" stroke="#0f172a" strokeWidth="2.5" />
          <text x="320" y="244" textAnchor="middle" fill="#0f172a" fontSize="11" fontWeight="900" letterSpacing="1.5">STAGE</text>
        </g>

        {/* Bottom Note */}
        <text x="320" y="466" textAnchor="middle" fill="#64748b" fontSize="7" fontWeight="600">
          Seat plan is not drawn to scale | Colour indicates price category | Ticket prices exclude booking fees
        </text>
      </svg>
    );
  };

  // 3. Singapore Indoor Stadium — Diamond Center Stage (BOYNEXTDOOR Style)
  const renderIndoorDiamond = () => (
    <svg viewBox="0 0 540 380" style={{ width: '100%', height: 'auto', display: 'block' }}>
      <defs>
        <radialGradient id="stadiumGlow3" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#090d16" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="540" height="380" rx="16" fill="url(#stadiumGlow3)" />

      <text x="270" y="24" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="700" letterSpacing="3">NORTH</text>
      <text x="35" y="195" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="700" letterSpacing="3" transform="rotate(-90, 35, 195)">WEST</text>
      <text x="505" y="195" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="700" letterSpacing="3" transform="rotate(90, 505, 195)">EAST</text>

      {/* MAIN END STAGE AT BOTTOM */}
      <polygon points="180,338 360,338 375,300 165,300" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />
      <text x="270" y="324" textAnchor="middle" fill="#0f172a" fontSize="13" fontWeight="900" letterSpacing="3">STAGE</text>

      {/* Runway Connecting to Diamond Stage */}
      <rect x="256" y="240" width="28" height="60" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
      {/* Central Diamond Stage */}
      <polygon points="270,165 315,210 270,255 225,210" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2.5" />

      {/* STANDING PENS A & B (Lower flanking pens) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('vip_standing')}
        onClick={() => handleZoneClick('vip_standing')}
        onMouseEnter={() => setHoveredZone('vip_standing')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <polygon points="185,235 240,245 240,288 185,288" fill="#ec4899" stroke="#be185d" strokeWidth="1.2" />
        <polygon points="300,245 355,235 355,288 300,288" fill="#ec4899" stroke="#be185d" strokeWidth="1.2" />
        <text x="212" y="265" textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="800">PEN B</text>
        <text x="328" y="265" textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="800">PEN A</text>

        {/* STANDING PENS C & D (Upper flanking pens) */}
        <polygon points="185,165 245,175 245,225 195,225" fill="#ec4899" stroke="#be185d" strokeWidth="1.2" />
        <polygon points="295,175 355,165 345,225 295,225" fill="#ec4899" stroke="#be185d" strokeWidth="1.2" />
        <text x="215" y="198" textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="800">PEN D</text>
        <text x="325" y="198" textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="800">PEN C</text>
      </g>

      {/* FOH SOUND MIXER BOOTH */}
      <rect x="235" y="125" width="70" height="24" rx="4" fill="#334155" stroke="#475569" strokeWidth="1.5" />
      <text x="270" y="141" textAnchor="middle" fill="#f1f5f9" fontSize="9" fontWeight="800">FOH</text>

      {/* VIP SEATED (Inner Horseshoe lower bowl - Cyan) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('vip_seated')}
        onClick={() => handleZoneClick('vip_seated')}
        onMouseEnter={() => setHoveredZone('vip_seated')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <rect x="220" y="80" width="32" height="28" rx="3" fill="#06b6d4" stroke="#0891b2" strokeWidth="1.2" />
        <rect x="254" y="80" width="32" height="28" rx="3" fill="#06b6d4" stroke="#0891b2" strokeWidth="1.2" />
        <rect x="288" y="80" width="32" height="28" rx="3" fill="#06b6d4" stroke="#0891b2" strokeWidth="1.2" />
        {/* Flanking blocks */}
        <polygon points="140,190 175,190 175,235 140,240" fill="#06b6d4" stroke="#0891b2" strokeWidth="1.2" />
        <polygon points="365,190 400,190 400,240 365,235" fill="#06b6d4" stroke="#0891b2" strokeWidth="1.2" />
        <text x="270" y="97" textAnchor="middle" fill="#ffffff" fontSize="8" fontWeight="800">VIP SEATED 220</text>
      </g>

      {/* CAT 1 (Yellow Corners) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat1')}
        onClick={() => handleZoneClick('cat1')}
        onMouseEnter={() => setHoveredZone('cat1')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <polygon points="180,75 215,80 215,108 170,105" fill="#eab308" stroke="#ca8a04" strokeWidth="1.2" />
        <polygon points="325,80 360,75 370,105 325,108" fill="#eab308" stroke="#ca8a04" strokeWidth="1.2" />
        <polygon points="145,150 180,155 175,185 140,185" fill="#eab308" stroke="#ca8a04" strokeWidth="1.2" />
        <polygon points="360,155 395,150 400,185 365,185" fill="#eab308" stroke="#ca8a04" strokeWidth="1.2" />
        <text x="195" y="95" textAnchor="middle" fill="#713f12" fontSize="7" fontWeight="800">224</text>
        <text x="345" y="95" textAnchor="middle" fill="#713f12" fontSize="7" fontWeight="800">218</text>
      </g>

      {/* CAT 2 (Mid Tiers 216-225 - Blue) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat2')}
        onClick={() => handleZoneClick('cat2')}
        onMouseEnter={() => setHoveredZone('cat2')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <polygon points="135,105 170,110 160,140 120,135" fill="#3b82f6" stroke="#2563eb" strokeWidth="1.2" />
        <polygon points="370,110 405,105 420,135 380,140" fill="#3b82f6" stroke="#2563eb" strokeWidth="1.2" />
        <text x="145" y="125" textAnchor="middle" fill="#ffffff" fontSize="7.5" fontWeight="700">225</text>
        <text x="395" y="125" textAnchor="middle" fill="#ffffff" fontSize="7.5" fontWeight="700">217</text>
      </g>

      {/* CAT 3 (Upper Tier 300s - Red) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat3')}
        onClick={() => handleZoneClick('cat3')}
        onMouseEnter={() => setHoveredZone('cat3')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <rect x="185" y="45" width="28" height="25" rx="3" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" />
        <rect x="216" y="45" width="28" height="25" rx="3" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" />
        <rect x="247" y="45" width="28" height="25" rx="3" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" />
        <rect x="278" y="45" width="28" height="25" rx="3" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" />
        <rect x="309" y="45" width="28" height="25" rx="3" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" />
        <text x="270" y="60" textAnchor="middle" fill="#ffffff" fontSize="8" fontWeight="800">CAT 3 (318 - 324)</text>
      </g>

      {/* CAT 4 (Restricted View - Green) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat4')}
        onClick={() => handleZoneClick('cat4')}
        onMouseEnter={() => setHoveredZone('cat4')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <polygon points="100,285 130,285 130,305 90,305" fill="#22c55e" stroke="#16a34a" strokeWidth="1.2" />
        <polygon points="410,285 440,285 450,305 410,305" fill="#22c55e" stroke="#16a34a" strokeWidth="1.2" />
        <text x="110" y="298" textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="700">331</text>
        <text x="430" y="298" textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="700">311</text>
      </g>
    </svg>
  );

  // 4. Singapore Indoor Stadium — T-Stage & Seated Floor (BABYMONSTER Style)
  const renderIndoorTStage = () => (
    <svg viewBox="0 0 540 380" style={{ width: '100%', height: 'auto', display: 'block' }}>
      <defs>
        <radialGradient id="stadiumGlow4" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#0b0f19" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="540" height="380" rx="16" fill="url(#stadiumGlow4)" />

      <text x="270" y="24" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="700" letterSpacing="3">NORTH</text>
      <text x="35" y="195" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="700" letterSpacing="3" transform="rotate(-90, 35, 195)">WEST</text>
      <text x="505" y="195" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="700" letterSpacing="3" transform="rotate(90, 505, 195)">EAST</text>

      {/* MAIN END STAGE AT BOTTOM */}
      <polygon points="175,340 365,340 385,295 155,295" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />
      <text x="270" y="322" textAnchor="middle" fill="#0f172a" fontSize="14" fontWeight="900" letterSpacing="3">STAGE</text>

      {/* T-THRUST CATWALK & HEAD */}
      <rect x="254" y="210" width="32" height="85" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />
      <rect x="210" y="192" width="120" height="24" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />

      {/* VIP STANDING PENS A & B (Flanking T-Catwalk - Magenta) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('vip_standing')}
        onClick={() => handleZoneClick('vip_standing')}
        onMouseEnter={() => setHoveredZone('vip_standing')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <polygon points="170,225 240,225 240,285 180,285" fill="#ec4899" stroke="#be185d" strokeWidth="1.2" />
        <polygon points="300,225 370,225 360,285 300,285" fill="#ec4899" stroke="#be185d" strokeWidth="1.2" />
        <text x="205" y="258" textAnchor="middle" fill="#ffffff" fontSize="8" fontWeight="800">PEN B</text>
        <text x="335" y="258" textAnchor="middle" fill="#ffffff" fontSize="8" fontWeight="800">PEN A</text>
      </g>

      {/* CAT 1 STANDING (Yellow strip) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat1_standing')}
        onClick={() => handleZoneClick('cat1_standing')}
        onMouseEnter={() => setHoveredZone('cat1_standing')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <rect x="170" y="195" width="36" height="24" rx="3" fill="#eab308" stroke="#ca8a04" strokeWidth="1" />
        <rect x="334" y="195" width="36" height="24" rx="3" fill="#eab308" stroke="#ca8a04" strokeWidth="1" />
        <text x="188" y="210" textAnchor="middle" fill="#713f12" fontSize="7" fontWeight="800">CAT 1</text>
        <text x="352" y="210" textAnchor="middle" fill="#713f12" fontSize="7" fontWeight="800">CAT 1</text>
      </g>

      {/* VIP SEATED (Floor PA1, PA2, PA3 Blocks - Cyan) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('vip_seated')}
        onClick={() => handleZoneClick('vip_seated')}
        onMouseEnter={() => setHoveredZone('vip_seated')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <rect x="210" y="135" width="38" height="50" rx="3" fill="#06b6d4" stroke="#0891b2" strokeWidth="1.2" />
        <rect x="252" y="135" width="36" height="50" rx="3" fill="#06b6d4" stroke="#0891b2" strokeWidth="1.2" />
        <rect x="292" y="135" width="38" height="50" rx="3" fill="#06b6d4" stroke="#0891b2" strokeWidth="1.2" />
        <text x="229" y="162" textAnchor="middle" fill="#ffffff" fontSize="7.5" fontWeight="800">PA3</text>
        <text x="270" y="162" textAnchor="middle" fill="#ffffff" fontSize="7.5" fontWeight="800">PA2</text>
        <text x="311" y="162" textAnchor="middle" fill="#ffffff" fontSize="7.5" fontWeight="800">PA1</text>
      </g>

      {/* FOH SOUND BOOTH */}
      <rect x="235" y="98" width="70" height="24" rx="4" fill="#334155" stroke="#475569" strokeWidth="1.5" />
      <text x="270" y="114" textAnchor="middle" fill="#f1f5f9" fontSize="9" fontWeight="800">FOH</text>

      {/* CAT 3 (Lower Bowl Tiers - Red) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat3')}
        onClick={() => handleZoneClick('cat3')}
        onMouseEnter={() => setHoveredZone('cat3')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <polygon points="120,160 160,160 145,230 110,225" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" />
        <polygon points="380,160 420,160 430,225 395,230" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" />
        <rect x="220" y="60" width="48" height="28" rx="3" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" />
        <rect x="272" y="60" width="48" height="28" rx="3" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" />
        <text x="270" y="77" textAnchor="middle" fill="#ffffff" fontSize="8" fontWeight="800">CAT 3</text>
      </g>

      {/* CAT 2 (Mid Curve Tiers - Blue) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat2')}
        onClick={() => handleZoneClick('cat2')}
        onMouseEnter={() => setHoveredZone('cat2')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <polygon points="140,110 180,115 170,150 130,145" fill="#3b82f6" stroke="#2563eb" strokeWidth="1.2" />
        <polygon points="360,115 400,110 410,145 370,150" fill="#3b82f6" stroke="#2563eb" strokeWidth="1.2" />
        <text x="155" y="132" textAnchor="middle" fill="#ffffff" fontSize="7.5" fontWeight="700">CAT 2</text>
        <text x="385" y="132" textAnchor="middle" fill="#ffffff" fontSize="7.5" fontWeight="700">CAT 2</text>
      </g>

      {/* CAT 4 (Outer Tier - Green) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat4')}
        onClick={() => handleZoneClick('cat4')}
        onMouseEnter={() => setHoveredZone('cat4')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <rect x="175" y="35" width="42" height="25" rx="3" fill="#22c55e" stroke="#16a34a" strokeWidth="1.2" />
        <rect x="323" y="35" width="42" height="25" rx="3" fill="#22c55e" stroke="#16a34a" strokeWidth="1.2" />
        <text x="196" y="51" textAnchor="middle" fill="#ffffff" fontSize="7.5" fontWeight="700">CAT 4</text>
        <text x="344" y="51" textAnchor="middle" fill="#ffffff" fontSize="7.5" fontWeight="700">CAT 4</text>
      </g>
    </svg>
  );

  // 5. APEX @ EXPO — Exhibition Arena Hall (LE SSERAFIM Style)
  const renderExpoHall = () => (
    <svg viewBox="0 0 540 380" style={{ width: '100%', height: 'auto', display: 'block' }}>
      <defs>
        <radialGradient id="stadiumGlow5" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#080c14" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="540" height="380" rx="16" fill="url(#stadiumGlow5)" />

      {/* Arena Title Badge */}
      <text x="270" y="24" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="700" letterSpacing="3">APEX @ EXPO ARENA</text>

      {/* MAIN STAGE AT TOP */}
      <polygon points="170,40 370,40 350,85 190,85" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />
      <text x="270" y="66" textAnchor="middle" fill="#0f172a" fontSize="14" fontWeight="900" letterSpacing="3">STAGE</text>

      {/* Thrust Catwalk to Hexagonal Satellite Stage */}
      <rect x="256" y="85" width="28" height="35" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
      {/* Hexagonal Satellite Stage */}
      <polygon points="270,120 295,135 295,160 270,175 245,160 245,135" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />

      {/* VIP STANDING PEN A & B (Flanking runway - Cyan) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('vip_standing')}
        onClick={() => handleZoneClick('vip_standing')}
        onMouseEnter={() => setHoveredZone('vip_standing')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <rect x="155" y="95" width="80" height="60" rx="4" fill="#06b6d4" stroke="#0891b2" strokeWidth="1.2" />
        <rect x="305" y="95" width="80" height="60" rx="4" fill="#06b6d4" stroke="#0891b2" strokeWidth="1.2" />
        <text x="195" y="128" textAnchor="middle" fill="#ffffff" fontSize="8" fontWeight="800">STANDING PEN A</text>
        <text x="345" y="128" textAnchor="middle" fill="#ffffff" fontSize="8" fontWeight="800">STANDING PEN B</text>
      </g>

      {/* CAT 1 STANDING (Pen C - Yellow strip behind) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat1_standing')}
        onClick={() => handleZoneClick('cat1_standing')}
        onMouseEnter={() => setHoveredZone('cat1_standing')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <rect x="155" y="165" width="230" height="45" rx="4" fill="#06b6d4" stroke="#0891b2" strokeWidth="1.2" />
        <rect x="155" y="196" width="230" height="14" rx="2" fill="#eab308" stroke="#ca8a04" strokeWidth="1" />
        <text x="270" y="184" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="800">STANDING PEN C</text>
        <text x="270" y="206" textAnchor="middle" fill="#713f12" fontSize="7.5" fontWeight="800">CAT 1 STANDING</text>
      </g>

      {/* FOH SOUND CONSOLE */}
      <rect x="245" y="230" width="50" height="55" rx="4" fill="#334155" stroke="#475569" strokeWidth="1.5" />
      <text x="270" y="262" textAnchor="middle" fill="#f1f5f9" fontSize="9" fontWeight="800">FOH</text>

      {/* VIP SEATED (Side Bleachers & Rear Front - Magenta) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('vip_seated')}
        onClick={() => handleZoneClick('vip_seated')}
        onMouseEnter={() => setHoveredZone('vip_seated')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <rect x="100" y="100" width="40" height="25" rx="3" fill="#ec4899" stroke="#be185d" strokeWidth="1.2" />
        <rect x="400" y="100" width="40" height="25" rx="3" fill="#ec4899" stroke="#be185d" strokeWidth="1.2" />
        <rect x="190" y="230" width="45" height="28" rx="3" fill="#ec4899" stroke="#be185d" strokeWidth="1.2" />
        <rect x="305" y="230" width="45" height="28" rx="3" fill="#ec4899" stroke="#be185d" strokeWidth="1.2" />
        <text x="120" y="115" textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="800">VIP 216</text>
        <text x="420" y="115" textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="800">VIP 203</text>
      </g>

      {/* CAT 2 (Mid Bleachers - Blue) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat2')}
        onClick={() => handleZoneClick('cat2')}
        onMouseEnter={() => setHoveredZone('cat2')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <rect x="100" y="130" width="40" height="25" rx="3" fill="#3b82f6" stroke="#2563eb" strokeWidth="1.2" />
        <rect x="400" y="130" width="40" height="25" rx="3" fill="#3b82f6" stroke="#2563eb" strokeWidth="1.2" />
        <rect x="190" y="262" width="45" height="28" rx="3" fill="#3b82f6" stroke="#2563eb" strokeWidth="1.2" />
        <rect x="305" y="262" width="45" height="28" rx="3" fill="#3b82f6" stroke="#2563eb" strokeWidth="1.2" />
        <text x="120" y="145" textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="700">CAT 2</text>
        <text x="420" y="145" textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="700">CAT 2</text>
      </g>

      {/* CAT 3 (Rear Bleachers - Red) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat3')}
        onClick={() => handleZoneClick('cat3')}
        onMouseEnter={() => setHoveredZone('cat3')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <rect x="100" y="160" width="40" height="25" rx="3" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" />
        <rect x="400" y="160" width="40" height="25" rx="3" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" />
        <rect x="90" y="230" width="45" height="30" rx="3" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" />
        <rect x="140" y="230" width="45" height="30" rx="3" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" />
        <rect x="355" y="230" width="45" height="30" rx="3" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" />
        <rect x="405" y="230" width="45" height="30" rx="3" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" />
        <text x="120" y="175" textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="700">CAT 3</text>
        <text x="420" y="175" textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="700">CAT 3</text>
      </g>

      {/* CAT 4 & CAT 5 (Green & Orange Bleacher ends) */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat4')}
        onClick={() => handleZoneClick('cat4')}
        onMouseEnter={() => setHoveredZone('cat4')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <rect x="100" y="70" width="40" height="25" rx="3" fill="#22c55e" stroke="#16a34a" strokeWidth="1.2" />
        <rect x="400" y="70" width="40" height="25" rx="3" fill="#22c55e" stroke="#16a34a" strokeWidth="1.2" />
        <text x="120" y="85" textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="700">CAT 4</text>
        <text x="420" y="85" textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="700">CAT 4</text>
      </g>
    </svg>
  );

  // 6. Classic Concert Oval
  const renderConcertOval = () => (
    <svg viewBox="0 0 480 310" style={{ width: '100%', height: 'auto', display: 'block' }}>
      <ellipse cx="240" cy="155" rx="225" ry="140" fill="#1e1e2e" stroke="#444" strokeWidth="1.5" />
      <text x="240" y="16" textAnchor="middle" fill="#666" fontSize="9" fontWeight="700" letterSpacing="2">NORTH</text>
      <text x="240" y="304" textAnchor="middle" fill="#666" fontSize="9" fontWeight="700" letterSpacing="2">SOUTH</text>
      <text x="11" y="159" textAnchor="middle" fill="#666" fontSize="9" fontWeight="700" letterSpacing="2" transform="rotate(-90,11,159)">WEST</text>
      <text x="469" y="159" textAnchor="middle" fill="#666" fontSize="9" fontWeight="700" letterSpacing="2" transform="rotate(90,469,159)">EAST</text>

      {/* STAGE */}
      <rect x="62" y="122" width="100" height="62" rx="4" fill="#f0f0f0" />
      <rect x="162" y="137" width="130" height="32" rx="3" fill="#f0f0f0" />
      <text x="112" y="157" textAnchor="middle" fill="#333" fontSize="10" fontWeight="900" letterSpacing="1.5">STAGE</text>

      {/* VIP STANDING PEN */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('vip_standing')}
        onClick={() => handleZoneClick('vip_standing')}
        onMouseEnter={() => setHoveredZone('vip_standing')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <rect x="296" y="133" width="38" height="46" rx="4" fill="#e040fb" stroke="#e040fb" strokeWidth="1.5" />
        <rect x="174" y="107" width="32" height="28" rx="3" fill="#e040fb" stroke="#e040fb" strokeWidth="1.5" />
        <rect x="174" y="175" width="32" height="28" rx="3" fill="#e040fb" stroke="#e040fb" strokeWidth="1.5" />
        <text x="315" y="153" textAnchor="middle" fill="#fff" fontSize="6.5" fontWeight="700">PEN A</text>
        <text x="190" y="120" textAnchor="middle" fill="#fff" fontSize="5.5" fontWeight="700">PEN B</text>
      </g>

      {/* CAT 1 */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat1')}
        onClick={() => handleZoneClick('cat1')}
        onMouseEnter={() => setHoveredZone('cat1')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <rect x="174" y="90" width="162" height="16" rx="3" fill="#fdd835" stroke="#fdd835" strokeWidth="1.2" />
        <rect x="174" y="204" width="162" height="16" rx="3" fill="#fdd835" stroke="#fdd835" strokeWidth="1.2" />
        <text x="255" y="101" textAnchor="middle" fill="#333" fontSize="6" fontWeight="700">CAT 1</text>
      </g>

      {/* CAT 2 */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat2')}
        onClick={() => handleZoneClick('cat2')}
        onMouseEnter={() => setHoveredZone('cat2')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <rect x="160" y="71" width="180" height="17" rx="3" fill="#42a5f5" stroke="#42a5f5" strokeWidth="1.2" />
        <rect x="160" y="222" width="180" height="17" rx="3" fill="#42a5f5" stroke="#42a5f5" strokeWidth="1.2" />
        <text x="250" y="83" textAnchor="middle" fill="#fff" fontSize="6" fontWeight="700">CAT 2</text>
      </g>

      {/* CAT 3 */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat3')}
        onClick={() => handleZoneClick('cat3')}
        onMouseEnter={() => setHoveredZone('cat3')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <rect x="144" y="51" width="198" height="18" rx="3" fill="#ef5350" stroke="#ef5350" strokeWidth="1.2" />
        <rect x="144" y="241" width="198" height="18" rx="3" fill="#ef5350" stroke="#ef5350" strokeWidth="1.2" />
        <text x="240" y="63" textAnchor="middle" fill="#fff" fontSize="6" fontWeight="700">CAT 3</text>
      </g>

      {/* CAT 4 */}
      <g
        cursor={interactive ? 'pointer' : 'default'}
        opacity={getZoneOpacity('cat4')}
        onClick={() => handleZoneClick('cat4')}
        onMouseEnter={() => setHoveredZone('cat4')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <rect x="54" y="100" width="88" height="30" rx="4" fill="#66bb6a" stroke="#66bb6a" strokeWidth="1.2" />
        <rect x="346" y="100" width="78" height="30" rx="4" fill="#66bb6a" stroke="#66bb6a" strokeWidth="1.2" />
        <text x="98" y="118" textAnchor="middle" fill="#fff" fontSize="7" fontWeight="700">CAT 4</text>
        <text x="385" y="118" textAnchor="middle" fill="#fff" fontSize="7" fontWeight="700">CAT 4</text>
      </g>
    </svg>
  );

  return (
    <div style={{ width: '100%', position: 'relative', ...style }}>
      {/* Venue Header & View Mode Switcher */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
        <div>
          <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: '#6366f1', letterSpacing: '1px' }}>
            {isCustom ? 'Custom Venue Seat Map' : layoutData.venueName}
          </span>
          <div style={{ fontSize: '14px', fontWeight: 700, color: '#f8fafc' }}>
            {isCustom ? (customLayout?.title || 'Interactive Custom Seat Map') : layoutData.name}
          </div>
        </div>

        {/* View Mode Toggle: Real Stadium Layout vs Vector Blueprint */}
        {!isCustom && (
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => setViewType('real')}
            style={{
              display: 'flex', alignItems: 'center', gap: '4px',
              padding: '6px 12px', borderRadius: '8px', fontSize: '11px', fontWeight: 700,
              border: viewType === 'real' ? '1px solid #6366f1' : '1px solid rgba(255,255,255,0.1)',
              background: viewType === 'real' ? '#6366f1' : 'rgba(255,255,255,0.05)',
              color: 'white', cursor: 'pointer', transition: 'all 0.15s ease'
            }}
          >
            🏟️ Real Stadium Layout
          </button>
          <button
            type="button"
            onClick={() => setViewType('schematic')}
            style={{
              display: 'flex', alignItems: 'center', gap: '4px',
              padding: '6px 12px', borderRadius: '8px', fontSize: '11px', fontWeight: 700,
              border: viewType === 'schematic' ? '1px solid #6366f1' : '1px solid rgba(255,255,255,0.1)',
              background: viewType === 'schematic' ? '#6366f1' : 'rgba(255,255,255,0.05)',
              color: 'white', cursor: 'pointer', transition: 'all 0.15s ease'
            }}
          >
            📐 Blueprint
          </button>
          </div>
        )}
      </div>

      {/* Main Display Container */}
      <div style={{ 
        position: 'relative', borderRadius: '12px', overflow: 'hidden', 
        border: '1px solid rgba(255,255,255,0.12)', background: '#05070e',
        boxShadow: '0 8px 30px rgba(0,0,0,0.5)'
      }}>
        {isCustom ? (
          activeImage ? (
            <div style={{ position: 'relative', textAlign: 'center', padding: '12px', background: '#04060c' }}>
              <div
                style={{ position: 'relative', display: 'inline-block', width: '100%' }}
                onClick={(e) => {
                  if (!onMapClick) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = Number((((e.clientX - rect.left) / rect.width) * 100).toFixed(1));
                  const y = Number((((e.clientY - rect.top) / rect.height) * 100).toFixed(1));
                  onMapClick({ x, y });
                }}
              >
                <img
                  src={activeImage}
                  alt="Custom Seat Map"
                  style={{
                    width: '100%',
                    maxHeight: '480px',
                    objectFit: 'contain',
                    display: 'block',
                    margin: '0 auto',
                    borderRadius: '8px',
                    cursor: onMapClick ? 'crosshair' : 'zoom-in'
                  }}
                  onClick={() => { if (!onMapClick) setIsZoomed(true); }}
                />
                {/* Interactive Hotspot Pins */}
                {(customLayout?.hotspots || []).map((hs) => {
                  const cat = effectiveCategories.find((c) => c.id === hs.categoryId);
                  const isActive = activeZone === 'All' || activeZone === hs.categoryId;
                  return (
                    <button
                      key={hs.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onHotspotClick) {
                          onHotspotClick(hs);
                        } else {
                          handleZoneClick(hs.categoryId);
                        }
                      }}
                      onMouseEnter={() => setHoveredZone(hs.categoryId)}
                      onMouseLeave={() => setHoveredZone(null)}
                      style={{
                        position: 'absolute',
                        left: `${hs.x}%`,
                        top: `${hs.y}%`,
                        transform: 'translate(-50%, -50%)',
                        backgroundColor: cat?.color || '#6366f1',
                        color: '#ffffff',
                        border: activeZone === hs.categoryId ? '2px solid #ffffff' : '1.5px solid rgba(15,23,42,0.85)',
                        borderRadius: '999px',
                        padding: '4px 10px',
                        fontSize: '11px',
                        fontWeight: 800,
                        cursor: interactive ? 'pointer' : 'default',
                        opacity: isActive ? 1 : 0.35,
                        boxShadow: '0 4px 12px rgba(0,0,0,0.45)',
                        whiteSpace: 'nowrap',
                        zIndex: 5,
                        transition: 'all 0.15s ease',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <span>{hs.label || cat?.name || 'Zone'}</span>
                      {onHotspotRemove && (
                        <span
                          role="button"
                          title="Remove pin"
                          onClick={(e) => {
                            e.stopPropagation();
                            onHotspotRemove(hs.id);
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '14px',
                            height: '14px',
                            borderRadius: '50%',
                            background: 'rgba(0,0,0,0.45)',
                            color: '#fff',
                            fontSize: '10px',
                            lineHeight: 1,
                            marginLeft: '2px',
                            cursor: 'pointer'
                          }}
                        >
                          ×
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {!onMapClick && (
                <div
                  onClick={() => setIsZoomed(true)}
                  style={{
                    position: 'absolute', bottom: '16px', right: '16px',
                    background: 'rgba(15, 23, 42, 0.85)', color: '#f8fafc',
                    padding: '6px 14px', borderRadius: '20px', fontSize: '11px', fontWeight: 700,
                    cursor: 'pointer', border: '1px solid rgba(255,255,255,0.2)',
                    backdropFilter: 'blur(8px)', boxShadow: '0 4px 12px rgba(0,0,0,0.4)',
                    display: 'flex', alignItems: 'center', gap: '6px'
                  }}
                >
                  <span>🔍 Click to View Full Resolution</span>
                </div>
              )}
            </div>
          ) : (
            <div style={{ padding: '48px 20px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>
              Upload or paste a seat map image above and click <strong>Auto-Scan Seat Map</strong> to detect zones and allocate seats.
            </div>
          )
        ) : viewType === 'real' && activeImage ? (
          /* 📸 REAL OFFICIAL STADIUM POSTER LAYOUT */
          <div style={{ position: 'relative', textAlign: 'center', padding: '12px', background: '#04060c' }}>
            <img
              src={activeImage}
              alt={layoutData.name}
              style={{
                width: '100%',
                maxHeight: '480px',
                objectFit: 'contain',
                display: 'block',
                margin: '0 auto',
                borderRadius: '8px',
                cursor: 'zoom-in',
                filter: 'drop-shadow(0 4px 16px rgba(0,0,0,0.6))'
              }}
              onClick={() => setIsZoomed(true)}
            />
            {/* Floating Zoom Action Badge */}
            <div 
              onClick={() => setIsZoomed(true)}
              style={{
                position: 'absolute', bottom: '16px', right: '16px',
                background: 'rgba(15, 23, 42, 0.85)', color: '#f8fafc',
                padding: '6px 14px', borderRadius: '20px', fontSize: '11px', fontWeight: 700,
                cursor: 'pointer', border: '1px solid rgba(255,255,255,0.2)',
                backdropFilter: 'blur(8px)', boxShadow: '0 4px 12px rgba(0,0,0,0.4)',
                display: 'flex', alignItems: 'center', gap: '6px'
              }}
            >
              <span>🔍 Click to View Full Resolution</span>
            </div>
          </div>
        ) : (
          /* 📐 INTERACTIVE SCHEMATIC BLUEPRINT */
          <div>
            {renderLayoutSvg()}
          </div>
        )}
      </div>

      {/* Fullscreen Zoom Modal */}
      {isZoomed && activeImage && (
        <div 
          onClick={() => setIsZoomed(false)}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0, 0, 0, 0.94)', zIndex: 999999,
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            padding: '20px', cursor: 'zoom-out', backdropFilter: 'blur(8px)'
          }}
        >
          <div style={{ position: 'relative', maxWidth: '96vw', maxHeight: '92vh', textAlign: 'center' }}>
            <img 
              src={activeImage} 
              alt={isCustom ? 'Custom Seat Map' : layoutData.name} 
              style={{ maxWidth: '100%', maxHeight: '86vh', objectFit: 'contain', borderRadius: '12px', boxShadow: '0 12px 48px rgba(0,0,0,0.9)' }} 
            />
            <div style={{ marginTop: '12px', color: '#cbd5e1', fontSize: '13px', fontWeight: 600 }}>
              {isCustom ? 'Custom Seat Map' : layoutData.name} • <span style={{ color: '#94a3b8' }}>Click anywhere to close full screen view</span>
            </div>
          </div>
        </div>
      )}

      {/* Color Legend & Category List */}
      {showLegend && effectiveCategories.length > 0 && (
        <div style={{ 
          display: 'flex', flexWrap: 'wrap', gap: '8px 14px', justifyContent: 'center', 
          marginTop: '14px', padding: '10px 12px', background: 'rgba(255,255,255,0.03)', borderRadius: '10px' 
        }}>
          {effectiveCategories.map((cat) => {
            const isSelected = activeZone === cat.id;
            const price = cat.price !== undefined ? Number(cat.price) : Math.round((Number(basePrice) || 80) * (cat.multiplier || 1));
            const formattedPrice = cat.priceLabel ? `${currency}${cat.priceLabel}` : `${currency}${price}`;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleZoneClick(cat.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: 600,
                  padding: '4px 8px', borderRadius: '6px', border: isSelected ? '1px solid #6366f1' : '1px solid transparent',
                  background: isSelected ? 'rgba(99, 102, 241, 0.25)' : 'transparent',
                  color: isSelected ? '#ffffff' : '#cbd5e1', cursor: interactive ? 'pointer' : 'default',
                  transition: 'all 0.15s ease'
                }}
              >
                <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: cat.color }} />
                <span>{cat.name}</span>
                <span style={{ color: '#94a3b8', fontSize: '10px' }}>• {formattedPrice}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
