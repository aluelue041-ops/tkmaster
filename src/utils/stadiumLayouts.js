// Configuration and presets for different stadium & arena concert layouts
// Based on real-world venue layouts (Singapore National Stadium, Singapore Indoor Stadium, APEX @ EXPO)

export const STADIUM_LAYOUTS = {
  'indoor-runway': {
    id: 'indoor-runway',
    name: 'Singapore Indoor Stadium — Runway & Catwalk',
    subtitle: 'Stray Kids <RUN IT> Style',
    venueName: 'Singapore Indoor Stadium',
    badge: 'End-Stage + Runway',
    image: '/images/stadiums/straykids-indoor-runway.jpg',
    description: 'End stage with long thrust catwalk extending into standing pens A & B, surrounded by a tiered horseshoe arena bowl.',
    categories: [
      { id: 'vip_standing', name: 'VIP', color: '#ec4899', isGA: false, multiplier: 4.6, defaultPrice: 368 },
      { id: 'vip_seated', name: 'VIP SEATED (Lower Bowl)', color: '#06b6d4', isGA: false, multiplier: 4.7, defaultPrice: 378 },
      { id: 'cat1_standing', name: 'CAT 1 STANDING', color: '#eab308', isGA: true, multiplier: 3.7, defaultPrice: 298 },
      { id: 'cat2', name: 'CAT 2 (Mid Bowl)', color: '#3b82f6', isGA: false, multiplier: 3.8, defaultPrice: 308 },
      { id: 'cat3', name: 'CAT 3 (Upper Bowl)', color: '#ef4444', isGA: false, multiplier: 3.2, defaultPrice: 258 },
      { id: 'cat4', name: 'CAT 4 (Upper Outer)', color: '#22c55e', isGA: false, multiplier: 2.3, defaultPrice: 188 },
      { id: 'cat5', name: 'CAT 5 (Restricted View)', color: '#f97316', isGA: false, multiplier: 3.2, defaultPrice: 258 },
      { id: 'cat6', name: 'CAT 6 (Restricted View Corner)', color: '#a855f7', isGA: false, multiplier: 2.1, defaultPrice: 168 }
    ],
    defaultSeatConfig: {
      vip_standing: { rows: 0, seats: 0, enabled: true },
      vip_seated: { rows: 10, seats: 24, enabled: true },
      cat1_standing: { rows: 0, seats: 0, enabled: true },
      cat2: { rows: 12, seats: 30, enabled: true },
      cat3: { rows: 12, seats: 35, enabled: true },
      cat4: { rows: 10, seats: 30, enabled: true },
      cat5: { rows: 8, seats: 20, enabled: true },
      cat6: { rows: 6, seats: 15, enabled: true }
    }
  },

  'national-360': {
    id: 'national-360',
    name: 'Singapore National Stadium — 360° Central Stage',
    subtitle: 'BTS World Tour Arirang Style',
    venueName: 'Singapore National Stadium',
    badge: '360° In-the-Round',
    image: '/images/stadiums/bts-national-360.jpg',
    ticketingStyle: 'ticketmaster-sg',
    description: 'Full 360-degree oval stadium with central stage and 4-way diagonal X catwalks, surrounded by VIP floor pens (PA/PB/PC/PD) and multi-tier concentric bowls (100s, 400s, 600s).',
    categories: [
      {
        id: 'vip',
        name: 'VIP',
        shortLabel: 'VIP',
        color: '#d938c7',
        isGA: false,
        multiplier: 4.85,
        defaultPrice: 388,
        sectionCodes: [
          'PA1','PA2','PA3','PA4','PA5','PA6','PA7',
          'PB1','PB2','PB3','PB4','PB5','PB6','PB7',
          'PC1','PC2','PC3','PC4','PC5','PC6','PC7',
          'PD1','PD2','PD3','PD4','PD5','PD6','PD7'
        ]
      },
      {
        id: 'cat1',
        name: 'CAT 1',
        shortLabel: 'CAT 1',
        color: '#ece34c',
        isGA: false,
        multiplier: 4.1,
        defaultPrice: 328,
        sectionCodes: [
          'PA8','PA9','PA10','PA11','PA12','PA13','PA14',
          'PB8','PB9','PB10',
          'PC8','PC9','PC10','PC11','PC12','PC13','PC14',
          'PD8','PD10','PD12',
          '112','113','114','137','138','139'
        ]
      },
      {
        id: 'cat2',
        name: 'CAT 2',
        shortLabel: 'CAT 2',
        color: '#3b9bd9',
        isGA: false,
        multiplier: 3.6,
        defaultPrice: 288,
        sectionCodes: [
          'PB11','PB12','PB13','PD9','PD11','PD13',
          '109','110','111','115','116','117',
          '134','135','136','140','141','142'
        ]
      },
      {
        id: 'cat3',
        name: 'CAT 3',
        shortLabel: 'CAT 3',
        color: '#e05252',
        isGA: false,
        multiplier: 2.975,
        defaultPrice: 238,
        sectionCodes: [
          '101','102','103','104','105','106','107A','107B',
          '119A','119B','120','121','122','123','124','125','126','127','128','129','130','131','132A','132B',
          '144A','144B','145','146','147','148','149','150',
          '408','409','410','411','412','413','414','415','416','417','418',
          '433','434','435','436','437','438','439','440','441','442','443'
        ]
      },
      {
        id: 'cat4',
        name: 'CAT 4',
        shortLabel: 'CAT 4',
        color: '#66b84d',
        isGA: false,
        multiplier: 2.6,
        defaultPrice: 208,
        sectionCodes: [
          '405','406','407',
          '419','420','421','422','423','424','425','426','427','428','429','430','431','432',
          '444','445','446'
        ]
      },
      {
        id: 'cat5',
        name: 'CAT 5',
        shortLabel: 'CAT 5',
        color: '#d98d32',
        isGA: false,
        multiplier: 2.1,
        defaultPrice: 168,
        sectionCodes: [
          '608','609','610','611','612','613','614','615','616','617','618',
          '633','634','635','636','637','638','639','640','641','642','643'
        ]
      },
      {
        id: 'cat6',
        name: 'CAT 6',
        shortLabel: 'CAT 6',
        color: '#a370d6',
        isGA: false,
        multiplier: 1.85,
        defaultPrice: 148,
        sectionCodes: ['606','607','619','620','631','632','644','645']
      }
    ],
    defaultSeatConfig: {
      vip: { rows: 12, seats: 25, enabled: true },
      cat1: { rows: 12, seats: 30, enabled: true },
      cat2: { rows: 14, seats: 32, enabled: true },
      cat3: { rows: 16, seats: 40, enabled: true },
      cat4: { rows: 14, seats: 35, enabled: true },
      cat5: { rows: 12, seats: 30, enabled: true },
      cat6: { rows: 8, seats: 20, enabled: true }
    }
  },

  'indoor-diamond': {
    id: 'indoor-diamond',
    name: 'Singapore Indoor Stadium — Diamond Center Stage',
    subtitle: 'BOYNEXTDOOR Vol. 2 Style (SGD Price-Led)',
    venueName: 'Singapore Indoor Stadium',
    badge: 'Diamond Stage (SGD Price-Led)',
    image: '/images/stadiums/boynextdoor-indoor-diamond.jpg',
    defaultCurrency: 'SGD',
    pricingStyle: 'sgd-price',
    description: 'End stage with runway connecting to a central Diamond satellite stage, 4 Standing Pens (A, B, C, D), FOH booth, and tiered stands labeled by SGD price tiers.',
    categories: [
      { id: 'vip_standing', name: 'VIP', priceLabel: 'SGD 328', color: '#ec4899', isGA: false, multiplier: 4.1, defaultPrice: 328 },
      { id: 'vip_seated', name: 'VIP SEATED (210-231)', priceLabel: 'SGD 328', color: '#06b6d4', isGA: false, multiplier: 4.1, defaultPrice: 328 },
      { id: 'cat1', name: 'Tier 1 Seated', priceLabel: 'SGD 288', color: '#eab308', isGA: false, multiplier: 3.6, defaultPrice: 288 },
      { id: 'cat2', name: 'Tier 2 Seated (216-225)', priceLabel: 'SGD 258', color: '#3b82f6', isGA: false, multiplier: 3.2, defaultPrice: 258 },
      { id: 'cat3', name: 'Tier 3 Upper (312-330)', priceLabel: 'SGD 228', color: '#ef4444', isGA: false, multiplier: 2.8, defaultPrice: 228 },
      { id: 'cat4', name: 'Restricted View (311, 331)', priceLabel: 'SGD 188', color: '#22c55e', isGA: false, multiplier: 2.3, defaultPrice: 188 }
    ],
    defaultSeatConfig: {
      vip_standing: { rows: 0, seats: 0, enabled: true },
      vip_seated: { rows: 10, seats: 26, enabled: true },
      cat1: { rows: 12, seats: 30, enabled: true },
      cat2: { rows: 12, seats: 32, enabled: true },
      cat3: { rows: 10, seats: 28, enabled: true },
      cat4: { rows: 8, seats: 20, enabled: true }
    }
  },

  'indoor-tstage': {
    id: 'indoor-tstage',
    name: 'Singapore Indoor Stadium — T-Thrust & Seated Floor',
    subtitle: 'BABYMONSTER CHOOM Style',
    venueName: 'Singapore Indoor Stadium',
    badge: 'T-Stage + Seated Floor',
    image: '/images/stadiums/babymonster-indoor-tstage.jpg',
    description: 'End stage with T-thrust catwalk, VIP Standing Pens + Reserved Floor Seating blocks (PA1, PA2, PA3), FOH console, and horseshoe bowl.',
    categories: [
      { id: 'vip_seated', name: 'VIP SEATED (Floor PA1, PA2, PA3)', color: '#06b6d4', isGA: false, multiplier: 4.5, defaultPrice: 358 },
      { id: 'vip_standing', name: 'VIP', color: '#ec4899', isGA: false, multiplier: 4.3, defaultPrice: 348 },
      { id: 'cat1_standing', name: 'CAT 1 STANDING', color: '#eab308', isGA: true, multiplier: 3.7, defaultPrice: 298 },
      { id: 'cat2', name: 'CAT 2 (Mid Bowl)', color: '#3b82f6', isGA: false, multiplier: 3.8, defaultPrice: 308 },
      { id: 'cat3', name: 'CAT 3 (Lower Bowl Red)', color: '#ef4444', isGA: false, multiplier: 3.7, defaultPrice: 298 },
      { id: 'cat4', name: 'CAT 4 (Upper Bowl Green)', color: '#22c55e', isGA: false, multiplier: 3.2, defaultPrice: 258 },
      { id: 'cat5', name: 'CAT 5 (Orange Restricted)', color: '#f97316', isGA: false, multiplier: 2.8, defaultPrice: 228 },
      { id: 'cat6', name: 'CAT 6 (Violet Restricted)', color: '#a855f7', isGA: false, multiplier: 2.3, defaultPrice: 188 }
    ],
    defaultSeatConfig: {
      vip_seated: { rows: 10, seats: 25, enabled: true },
      vip_standing: { rows: 0, seats: 0, enabled: true },
      cat1_standing: { rows: 0, seats: 0, enabled: true },
      cat2: { rows: 12, seats: 30, enabled: true },
      cat3: { rows: 12, seats: 35, enabled: true },
      cat4: { rows: 10, seats: 28, enabled: true },
      cat5: { rows: 8, seats: 22, enabled: true },
      cat6: { rows: 6, seats: 18, enabled: true }
    }
  },

  'expo-hall': {
    id: 'expo-hall',
    name: 'APEX @ EXPO — Exhibition Arena Hall',
    subtitle: 'LE SSERAFIM PUREFLOW Style',
    venueName: 'APEX @ EXPO',
    badge: 'Exhibition Arena + Satellite',
    image: '/images/stadiums/lesserafim-expo-hall.jpg',
    description: 'Wide main stage with thrust catwalk into hexagonal satellite stage, Standing Pens A, B, C, FOH console, and surrounding tiered bleachers.',
    categories: [
      { id: 'vip_standing', name: 'VIP', color: '#06b6d4', isGA: false, multiplier: 4.3, defaultPrice: 348 },
      { id: 'vip_seated', name: 'VIP SEATED (Front Bleachers)', color: '#ec4899', isGA: false, multiplier: 4.3, defaultPrice: 348 },
      { id: 'cat1_standing', name: 'CAT 1 STANDING (Pen C)', color: '#eab308', isGA: true, multiplier: 3.8, defaultPrice: 308 },
      { id: 'cat2', name: 'CAT 2 (Mid Bleachers)', color: '#3b82f6', isGA: false, multiplier: 3.7, defaultPrice: 298 },
      { id: 'cat3', name: 'CAT 3 (Rear Bleachers)', color: '#ef4444', isGA: false, multiplier: 3.3, defaultPrice: 268 },
      { id: 'cat4', name: 'CAT 4 (Upper Outer)', color: '#22c55e', isGA: false, multiplier: 2.9, defaultPrice: 238 },
      { id: 'cat5', name: 'CAT 5 (Restricted View)', color: '#f97316', isGA: false, multiplier: 2.4, defaultPrice: 198 }
    ],
    defaultSeatConfig: {
      vip_standing: { rows: 0, seats: 0, enabled: true },
      vip_seated: { rows: 10, seats: 24, enabled: true },
      cat1_standing: { rows: 0, seats: 0, enabled: true },
      cat2: { rows: 12, seats: 30, enabled: true },
      cat3: { rows: 12, seats: 35, enabled: true },
      cat4: { rows: 10, seats: 25, enabled: true },
      cat5: { rows: 8, seats: 20, enabled: true }
    }
  },

  'concert-oval': {
    id: 'concert-oval',
    name: 'Standard Concert Oval Stadium',
    subtitle: 'Classic Oval Arena',
    venueName: 'Concert Stadium',
    badge: 'Classic Oval',
    image: '/images/stadiums/bts-national-360.jpg',
    description: 'Traditional oval concert layout with end stage, catwalk, VIP standing pens, and concentric CAT 1-6 tiered rings.',
    categories: [
      { id: 'vip_standing', name: 'VIP', color: '#e040fb', isGA: false, multiplier: 4.6, defaultPrice: 368 },
      { id: 'vip_seated', name: 'VIP Seated', color: '#06b6d4', isGA: false, multiplier: 4.7, defaultPrice: 378 },
      { id: 'cat1', name: 'CAT 1', color: '#fdd835', isGA: false, multiplier: 3.7, defaultPrice: 298 },
      { id: 'cat2', name: 'CAT 2', color: '#42a5f5', isGA: false, multiplier: 3.8, defaultPrice: 308 },
      { id: 'cat3', name: 'CAT 3', color: '#ef5350', isGA: false, multiplier: 3.2, defaultPrice: 258 },
      { id: 'cat4', name: 'CAT 4', color: '#66bb6a', isGA: false, multiplier: 2.3, defaultPrice: 188 },
      { id: 'cat5', name: 'CAT 5 (Restricted)', color: '#ff9800', isGA: false, multiplier: 3.2, defaultPrice: 258 },
      { id: 'cat6', name: 'CAT 6 (Restricted)', color: '#ab47bc', isGA: false, multiplier: 2.1, defaultPrice: 168 }
    ],
    defaultSeatConfig: {
      vipStanding: { rows: 0, seats: 0, enabled: true },
      vipSeated: { rows: 8, seats: 20, enabled: true },
      cat1: { rows: 10, seats: 30, enabled: true },
      cat2: { rows: 12, seats: 35, enabled: true },
      cat3: { rows: 13, seats: 40, enabled: true },
      cat4: { rows: 13, seats: 35, enabled: true },
      cat5: { rows: 10, seats: 30, enabled: true },
      cat6: { rows: 8, seats: 25, enabled: false }
    }
  }
};

export const getLayoutById = (layoutId) => {
  return STADIUM_LAYOUTS[layoutId] || STADIUM_LAYOUTS['indoor-runway'];
};

export const getEffectiveCategories = (layoutId, customLayout) => {
  if ((layoutId === 'custom' || customLayout?.categories?.length > 0) && customLayout?.categories) {
    return customLayout.categories.map((cat) => ({
      ...cat,
      priceLabel: cat.price !== undefined ? `${cat.price}` : undefined
    }));
  }
  return getLayoutById(layoutId).categories || [];
};

export const generateSectionsForLayout = (layoutId, basePrice, seatConfig, customLayout = null) => {
  if ((layoutId === 'custom' || customLayout?.categories?.length > 0) && customLayout?.categories) {
    const list = [];
    customLayout.categories.forEach((cat) => {
      const price = Number(cat.price) || Number(basePrice) || 80;
      const codes = (cat.sectionCodesText || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      if (codes.length > 0) {
        codes.forEach((code) => {
          list.push({
            id: `${cat.id}_${code}`,
            zoneId: cat.id,
            name: `${code} (${cat.name})`,
            ticketName: code,
            ticketType: cat.name,
            price,
            color: cat.color || '#6366f1',
            isGA: !!cat.isGA,
            config: {
              rows: cat.isGA ? 0 : (Number(cat.rows) || 10),
              seats: cat.isGA ? 0 : (Number(cat.seats) || 24)
            }
          });
        });
      } else {
        list.push({
          id: cat.id,
          zoneId: cat.id,
          name: cat.name,
          ticketName: cat.name,
          ticketType: cat.name,
          price,
          color: cat.color || '#6366f1',
          isGA: !!cat.isGA,
          config: {
            rows: cat.isGA ? 0 : (Number(cat.rows) || 10),
            seats: cat.isGA ? 0 : (Number(cat.seats) || 24)
          }
        });
      }
    });
    return list;
  }

  const layout = getLayoutById(layoutId);
  const base = Number(basePrice) || 80;
  const list = [];

  layout.categories.forEach(cat => {
    // Check if category is enabled in custom seatConfig
    const cfg = (seatConfig && seatConfig[cat.id]) || (seatConfig && seatConfig[cat.id.replace('_', '')]) || { enabled: true, rows: 10, seats: 30 };
    if (cfg.enabled !== false) {
      const price = Math.round(base * (cat.multiplier || 1));
      if (Array.isArray(cat.sectionCodes) && cat.sectionCodes.length > 0) {
        cat.sectionCodes.forEach(code => {
          list.push({
            id: `${cat.id}_${code}`,
            zoneId: cat.id,
            name: `${code} (${cat.shortLabel || cat.name})`,
            ticketName: code,
            ticketType: cat.shortLabel || cat.name,
            price: price,
            color: cat.color,
            isGA: false,
            config: {
              rows: cfg.rows || 10,
              seats: cfg.seats || 30
            }
          });
        });
      } else {
        list.push({
          id: cat.id,
          zoneId: cat.id,
          name: cat.name,
          ticketName: cat.name,
          ticketType: cat.shortLabel || cat.name,
          price: price,
          color: cat.color,
          isGA: !!cat.isGA,
          config: {
            rows: cat.isGA ? 0 : (cfg.rows || 10),
            seats: cat.isGA ? 0 : (cfg.seats || 30)
          }
        });
      }
    }
  });

  return list;
};
