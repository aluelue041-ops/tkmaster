// Browser-side seat map image scanner & compressor
// Reads an uploaded/URL seat map image, detects colored seating zones,
// calculates their centroids, and automatically allocates categories & seats.

const DEFAULT_TIERS = [
  { name: 'VIP', price: 388, rows: 10, seats: 24 },
  { name: 'CAT 1', price: 328, rows: 12, seats: 28 },
  { name: 'CAT 2', price: 288, rows: 12, seats: 30 },
  { name: 'CAT 3', price: 238, rows: 14, seats: 35 },
  { name: 'CAT 4', price: 208, rows: 12, seats: 32 },
  { name: 'CAT 5', price: 168, rows: 10, seats: 28 },
  { name: 'CAT 6', price: 148, rows: 8, seats: 24 },
  { name: 'CAT 7', price: 128, rows: 8, seats: 20 }
];

function rgbToHex(r, g, b) {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  );
}

function getSaturationAndLightness(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  return { s, l };
}

function colorDistance(c1, c2) {
  return Math.sqrt(
    Math.pow(c1.r - c2.r, 2) + Math.pow(c1.g - c2.g, 2) + Math.pow(c1.b - c2.b, 2)
  );
}

export function compressImageToDataUrl(file, maxWidth = 1000) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => reject(new Error('Failed to load image file'));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export function scanSeatMapImage(imageSrc) {
  return new Promise((resolve, reject) => {
    if (!imageSrc) {
      reject(new Error('No seat map image provided'));
      return;
    }

    const img = new Image();
    if (!imageSrc.startsWith('data:')) {
      img.crossOrigin = 'Anonymous';
    }

    img.onload = () => {
      try {
        const W = 220;
        const H = Math.max(120, Math.round((img.height / img.width) * W));
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, W, H);

        const { data } = ctx.getImageData(0, 0, W, H);

        // Scan central stadium region (skip top/bottom banners)
        const yStart = Math.floor(H * 0.14);
        const yEnd = Math.floor(H * 0.86);
        const xStart = Math.floor(W * 0.06);
        const xEnd = Math.floor(W * 0.94);

        const clusters = [];

        for (let y = yStart; y < yEnd; y += 2) {
          for (let x = xStart; x < xEnd; x += 2) {
            const idx = (y * W + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const a = data[idx + 3];
            if (a < 180) continue;

            const { s, l } = getSaturationAndLightness(r, g, b);
            // Skip whites, blacks, and neutral greys
            if (s < 0.24 || l < 0.16 || l > 0.92) continue;

            const xPct = (x / W) * 100;
            const yPct = (y / H) * 100;

            let matched = null;
            for (const cl of clusters) {
              if (colorDistance({ r, g, b }, cl) < 58) {
                matched = cl;
                break;
              }
            }

            if (matched) {
              const n = matched.count + 1;
              matched.r = (matched.r * matched.count + r) / n;
              matched.g = (matched.g * matched.count + g) / n;
              matched.b = (matched.b * matched.count + b) / n;
              matched.sumX += xPct;
              matched.sumY += yPct;
              matched.count = n;
            } else {
              clusters.push({ r, g, b, sumX: xPct, sumY: yPct, count: 1 });
            }
          }
        }

        // Keep significant clusters (at least 12 sampled pixels), max 8 zones
        const significant = clusters
          .filter((c) => c.count >= 12)
          .sort((a, b) => b.count - a.count)
          .slice(0, 8)
          .map((c) => {
            const cx = Number((c.sumX / c.count).toFixed(1));
            const cy = Number((c.sumY / c.count).toFixed(1));
            const distFromCenter = Math.hypot(cx - 50, cy - 50);
            return {
              color: rgbToHex(c.r, c.g, c.b),
              x: cx,
              y: cy,
              count: c.count,
              distFromCenter
            };
          })
          // Closest to center stage -> VIP, outer -> higher CAT
          .sort((a, b) => a.distFromCenter - b.distFromCenter);

        if (significant.length === 0) {
          resolve({
            categories: [
              { id: 'vip', name: 'VIP', color: '#d938c7', price: 388, isGA: false, rows: 10, seats: 24, sectionCodesText: '' },
              { id: 'cat1', name: 'CAT 1', color: '#ece34c', price: 328, isGA: false, rows: 12, seats: 28, sectionCodesText: '' },
              { id: 'cat2', name: 'CAT 2', color: '#3b9bd9', price: 288, isGA: false, rows: 12, seats: 30, sectionCodesText: '' }
            ],
            hotspots: [
              { id: 'hs_vip', categoryId: 'vip', label: 'VIP', x: 50, y: 42 },
              { id: 'hs_cat1', categoryId: 'cat1', label: 'CAT 1', x: 50, y: 28 },
              { id: 'hs_cat2', categoryId: 'cat2', label: 'CAT 2', x: 50, y: 16 }
            ]
          });
          return;
        }

        const categories = significant.map((zone, idx) => {
          const tier = DEFAULT_TIERS[idx] || { name: `CAT ${idx}`, price: 120, rows: 10, seats: 24 };
          const id = tier.name.toLowerCase().replace(/\s+/g, '_');
          return {
            id,
            name: tier.name,
            color: zone.color,
            price: tier.price,
            isGA: false,
            rows: tier.rows,
            seats: tier.seats,
            sectionCodesText: ''
          };
        });

        const hotspots = significant.map((zone, idx) => {
          const cat = categories[idx];
          return {
            id: `hs_${cat.id}_${idx}`,
            categoryId: cat.id,
            label: cat.name,
            x: zone.x,
            y: zone.y
          };
        });

        resolve({ categories, hotspots });
      } catch (err) {
        reject(new Error('Could not scan image pixels (CORS or invalid image). Try uploading the image file directly.'));
      }
    };

    img.onerror = () => {
      reject(new Error('Failed to load image for scanning. Try uploading the image file directly.'));
    };

    img.src = imageSrc;
  });
}
