// Browser-side seat map image scanner & compressor
// Reads an uploaded/URL seat map image, detects colored seating zones + spatial blocks,
// runs OCR (Tesseract.js) to extract real section names/numbers, and allocates categories & seats.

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

const IGNORE_WORDS = new Set([
  'STAGE', 'MAIN', 'MIX', 'FOH', 'SOUND', 'LIGHT', 'LIGHTS', 'AUDIO', 'VIDEO',
  'EXIT', 'ENTRANCE', 'ENTRY', 'GATE', 'DOOR', 'DOORS', 'WC', 'TOILET', 'RESTROOM',
  'BAR', 'FOOD', 'MERCH', 'INFO', 'FIRST', 'AID', 'MEDICAL', 'SECURITY',
  'SEATING', 'CHART', 'MAP', 'LAYOUT', 'PLAN', 'STADIUM', 'ARENA', 'VENUE',
  'TICKET', 'TICKETS', 'PRICE', 'PRICES', 'LEGEND', 'KEY', 'NORTH', 'SOUTH',
  'EAST', 'WEST', 'SCREEN', 'CATWALK', 'THRUST', 'RUNWAY', 'B-STAGE', 'BACKSTAGE',
  'WHEELCHAIR', 'ACCESSIBLE', 'ADA', 'CAMERA', 'TECH', 'CONTROL', 'BOOTH'
]);

const CATEGORY_KEYWORDS = [
  'VVIP', 'VIP', 'PLATINUM', 'DIAMOND', 'GOLD', 'SILVER', 'BRONZE',
  'PIT', 'FLOOR', 'GA', 'LAWN', 'STANDING', 'GENERAL',
  'ORCHESTRA', 'ORCH', 'MEZZANINE', 'MEZZ', 'BALCONY', 'BALC',
  'CLUB', 'SUITE', 'SUITES', 'BOX', 'LOGE', 'TERRACE',
  'LOWER', 'UPPER', 'FIELD', 'PREMIER', 'FRONT', 'REAR'
];

const GA_KEYWORDS = ['GA', 'GENERAL', 'STANDING', 'PIT', 'LAWN', 'FESTIVAL'];

let tesseractLoadPromise = null;

function loadTesseract() {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (tesseractLoadPromise) return tesseractLoadPromise;

  tesseractLoadPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
    script.async = true;
    const timeout = setTimeout(() => resolve(null), 10000);
    script.onload = () => {
      clearTimeout(timeout);
      resolve(window.Tesseract || null);
    };
    script.onerror = () => {
      clearTimeout(timeout);
      resolve(null);
    };
    document.head.appendChild(script);
  });

  return tesseractLoadPromise;
}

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

function naturalSort(a, b) {
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

function isLikelyCategoryWord(text) {
  if (!text) return false;
  if (/^CAT\s*[1-9]\d?$/i.test(text) || /^CATEGORY\s*[1-9]\d?$/i.test(text)) return true;
  if (/^TIER\s*[1-9]\d?$/i.test(text) || /^ZONE\s*[A-Z0-9]+$/i.test(text)) return true;
  return CATEGORY_KEYWORDS.includes(text.toUpperCase());
}

function isLikelySectionCode(text) {
  if (!text || text.length > 7) return false;
  if (IGNORE_WORDS.has(text.toUpperCase())) return false;
  // Numbers 1-9999 (e.g., 101, 204, 312, 1, 2)
  if (/^\d{1,4}$/.test(text)) {
    const num = parseInt(text, 10);
    // Avoid years or prices like 2026 or 0
    if (num === 0 || (num >= 1990 && num <= 2035)) return false;
    return true;
  }
  // Alphanumeric section codes: PA1, PB3, A1, B12, S4, SEC101, 101A, 204R
  if (/^[A-Z]{1,3}\d{1,3}[A-Z]?$/i.test(text)) return true;
  if (/^\d{1,3}[A-Z]{1,2}$/i.test(text)) return true;
  // Single or double uppercase letter blocks (e.g., A, B, C, AA, BB)
  if (/^[A-Z]{1,2}$/.test(text) && !['IN', 'ON', 'AT', 'TO', 'OF', 'OR', 'BY', 'NO', 'OK'].includes(text)) {
    return true;
  }
  return false;
}

function cleanToken(raw) {
  return String(raw || '')
    .trim()
    .replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '')
    .toUpperCase();
}

/**
 * Sample the underlying colored zone around a word's bounding box,
 * ignoring black/white text pixels themselves.
 */
function sampleColorAroundBBox(data, W, H, bbox, imgW, imgH, clusters) {
  const scaleX = W / imgW;
  const scaleY = H / imgH;
  const x0 = Math.max(0, Math.floor(bbox.x0 * scaleX) - 4);
  const y0 = Math.max(0, Math.floor(bbox.y0 * scaleY) - 4);
  const x1 = Math.min(W - 1, Math.ceil(bbox.x1 * scaleX) + 4);
  const y1 = Math.min(H - 1, Math.ceil(bbox.y1 * scaleY) + 4);

  const counts = new Array(clusters.length).fill(0);
  let bestClusterIdx = -1;
  let bestCount = 0;

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const idx = (y * W + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];
      if (a < 180) continue;
      const { s, l } = getSaturationAndLightness(r, g, b);
      if (s < 0.2 || l < 0.14 || l > 0.92) continue;

      let minD = Infinity;
      let minIdx = -1;
      for (let i = 0; i < clusters.length; i++) {
        const d = colorDistance({ r, g, b }, clusters[i]);
        if (d < minD) {
          minD = d;
          minIdx = i;
        }
      }
      if (minIdx !== -1 && minD < 68) {
        counts[minIdx]++;
        if (counts[minIdx] > bestCount) {
          bestCount = counts[minIdx];
          bestClusterIdx = minIdx;
        }
      }
    }
  }

  return bestCount >= 2 ? bestClusterIdx : -1;
}

/**
 * Find spatially disconnected sub-regions for a given color cluster
 * so left/right or multi-block zones get separate centroids instead of averaging to (50, 50).
 */
function findSpatialBlocks(grid, gridW, gridH, clusterIdx) {
  const visited = new Uint8Array(gridW * gridH);
  const blocks = [];

  for (let gy = 0; gy < gridH; gy++) {
    for (let gx = 0; gx < gridW; gx++) {
      const pos = gy * gridW + gx;
      if (visited[pos] || grid[pos] !== clusterIdx) continue;

      const queue = [pos];
      visited[pos] = 1;
      let sumX = 0;
      let sumY = 0;
      let count = 0;

      while (queue.length > 0) {
        const curr = queue.pop();
        const cx = curr % gridW;
        const cy = Math.floor(curr / gridW);
        sumX += ((cx + 0.5) / gridW) * 100;
        sumY += ((cy + 0.5) / gridH) * 100;
        count++;

        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx < 0 || nx >= gridW || ny < 0 || ny >= gridH) continue;
            const nPos = ny * gridW + nx;
            if (!visited[nPos] && grid[nPos] === clusterIdx) {
              visited[nPos] = 1;
              queue.push(nPos);
            }
          }
        }
      }

      if (count >= 4) {
        blocks.push({
          x: Number((sumX / count).toFixed(1)),
          y: Number((sumY / count).toFixed(1)),
          count
        });
      }
    }
  }

  return blocks.sort((a, b) => b.count - a.count);
}

async function runOcrOnImage(img) {
  const Tesseract = await loadTesseract();
  if (!Tesseract) return [];

  try {
    // Upscale small images so OCR reads small section numbers cleanly
    const targetW = Math.max(img.width, 1200);
    const scale = targetW / img.width;
    const targetH = Math.round(img.height * scale);

    const ocrCanvas = document.createElement('canvas');
    ocrCanvas.width = targetW;
    ocrCanvas.height = targetH;
    const octx = ocrCanvas.getContext('2d');
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(img, 0, 0, targetW, targetH);

    const result = await Tesseract.recognize(ocrCanvas, 'eng', {
      logger: () => {}
    });

    const words = result?.data?.words || [];
    return words
      .filter((w) => (w.confidence || 0) >= 35 && w.bbox)
      .map((w) => ({
        raw: w.text,
        text: cleanToken(w.text),
        confidence: w.confidence,
        // Normalize bbox back to original image coordinates
        bbox: {
          x0: w.bbox.x0 / scale,
          y0: w.bbox.y0 / scale,
          x1: w.bbox.x1 / scale,
          y1: w.bbox.y1 / scale
        }
      }))
      .filter((w) => w.text.length > 0);
  } catch {
    return [];
  }
}

export function compressImageToDataUrl(file, maxWidth = 1400) {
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
        resolve(canvas.toDataURL('image/jpeg', 0.88));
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

    img.onload = async () => {
      try {
        const W = 360;
        const H = Math.max(180, Math.round((img.height / img.width) * W));
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, W, H);

        const { data } = ctx.getImageData(0, 0, W, H);

        // Scan 4%..96% of image so outer upper-bowl sections are included
        const yStart = Math.floor(H * 0.04);
        const yEnd = Math.floor(H * 0.96);
        const xStart = Math.floor(W * 0.04);
        const xEnd = Math.floor(W * 0.96);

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
            // Skip pure whites, blacks, and neutral greys
            if (s < 0.22 || l < 0.14 || l > 0.92) continue;

            const xPct = (x / W) * 100;
            const yPct = (y / H) * 100;

            let matched = null;
            for (const cl of clusters) {
              if (colorDistance({ r, g, b }, cl) < 44) {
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

        // Keep significant color clusters (at least 20 sampled pixels), max 8 zones
        const topClusters = clusters
          .filter((c) => c.count >= 20)
          .sort((a, b) => b.count - a.count)
          .slice(0, 8)
          .map((c) => {
            const cx = Number((c.sumX / c.count).toFixed(1));
            const cy = Number((c.sumY / c.count).toFixed(1));
            return {
              ...c,
              color: rgbToHex(c.r, c.g, c.b),
              x: cx,
              y: cy,
              distFromCenter: Math.hypot(cx - 50, cy - 50)
            };
          })
          .sort((a, b) => a.distFromCenter - b.distFromCenter);

        if (topClusters.length === 0) {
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

        // Build coarse grid for spatial connected-component detection
        const gridW = 90;
        const gridH = Math.max(45, Math.round((H / W) * gridW));
        const grid = new Int16Array(gridW * gridH).fill(-1);

        for (let gy = 0; gy < gridH; gy++) {
          const py = Math.min(H - 1, Math.floor(((gy + 0.5) / gridH) * H));
          for (let gx = 0; gx < gridW; gx++) {
            const px = Math.min(W - 1, Math.floor(((gx + 0.5) / gridW) * W));
            const idx = (py * W + px) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const a = data[idx + 3];
            if (a < 180) continue;
            const { s, l } = getSaturationAndLightness(r, g, b);
            if (s < 0.22 || l < 0.14 || l > 0.92) continue;

            let bestIdx = -1;
            let bestDist = Infinity;
            for (let ci = 0; ci < topClusters.length; ci++) {
              const d = colorDistance({ r, g, b }, topClusters[ci]);
              if (d < bestDist) {
                bestDist = d;
                bestIdx = ci;
              }
            }
            if (bestIdx !== -1 && bestDist < 55) {
              grid[gy * gridW + gx] = bestIdx;
            }
          }
        }

        // Run OCR in parallel / after color clustering
        const ocrWords = await runOcrOnImage(img);

        // Merge multi-word category labels like "CAT 1", "CATEGORY 2", "LOWER BOWL"
        const mergedTokens = [];
        for (let i = 0; i < ocrWords.length; i++) {
          const curr = ocrWords[i];
          const next = ocrWords[i + 1];
          if (
            next &&
            Math.abs(curr.bbox.y0 - next.bbox.y0) < 16 &&
            next.bbox.x0 - curr.bbox.x1 < 22 &&
            /^(CAT|CATEGORY|TIER|ZONE|SEC|SECTION|BLK|BLOCK|LOWER|UPPER|GENERAL)$/i.test(curr.text)
          ) {
            mergedTokens.push({
              text: `${curr.text} ${next.text}`,
              shortCode: /^(SEC|SECTION|BLK|BLOCK)$/i.test(curr.text) ? next.text : null,
              bbox: {
                x0: Math.min(curr.bbox.x0, next.bbox.x0),
                y0: Math.min(curr.bbox.y0, next.bbox.y0),
                x1: Math.max(curr.bbox.x1, next.bbox.x1),
                y1: Math.max(curr.bbox.y1, next.bbox.y1)
              }
            });
            i++;
          } else {
            mergedTokens.push({
              text: curr.text,
              shortCode: null,
              bbox: curr.bbox
            });
          }
        }

        // Associate OCR tokens with color clusters
        const clusterCategoryNames = topClusters.map(() => []);
        const clusterSectionCodes = topClusters.map(() => new Map()); // code -> { x, y }

        for (const tok of mergedTokens) {
          const text = tok.shortCode || tok.text;
          if (IGNORE_WORDS.has(text)) continue;

          const cIdx = sampleColorAroundBBox(data, W, H, tok.bbox, img.width, img.height, topClusters);
          if (cIdx === -1) continue;

          const cx = Number((((tok.bbox.x0 + tok.bbox.x1) / 2 / img.width) * 100).toFixed(1));
          const cy = Number((((tok.bbox.y0 + tok.bbox.y1) / 2 / img.height) * 100).toFixed(1));

          if (isLikelyCategoryWord(tok.text)) {
            clusterCategoryNames[cIdx].push(tok.text);
          } else if (isLikelySectionCode(text)) {
            if (!clusterSectionCodes[cIdx].has(text)) {
              clusterSectionCodes[cIdx].set(text, { x: cx, y: cy });
            }
          }
        }

        // Build categories with OCR-detected names & section codes
        const usedNames = new Set();
        const categories = topClusters.map((zone, idx) => {
          const fallbackTier = DEFAULT_TIERS[idx] || { name: `CAT ${idx}`, price: 120, rows: 10, seats: 24 };

          // Pick the most frequent OCR category name for this cluster, if any
          let detectedName = null;
          if (clusterCategoryNames[idx].length > 0) {
            const freq = {};
            clusterCategoryNames[idx].forEach((n) => {
              freq[n] = (freq[n] || 0) + 1;
            });
            detectedName = Object.entries(freq).sort((a, b) => b[1] - a[1])[0][0];
          }

          let name = detectedName || fallbackTier.name;
          if (usedNames.has(name)) {
            name = `${name} (${idx + 1})`;
          }
          usedNames.add(name);

          const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || `zone_${idx}`;
          const codes = Array.from(clusterSectionCodes[idx].keys()).sort(naturalSort);
          const isGA = GA_KEYWORDS.some((kw) => name.toUpperCase().includes(kw));

          return {
            id,
            name,
            color: zone.color,
            price: fallbackTier.price,
            isGA,
            rows: isGA ? 0 : fallbackTier.rows,
            seats: isGA ? 0 : fallbackTier.seats,
            sectionCodesText: codes.join(', ')
          };
        });

        // Build hotspots: prefer OCR-detected section positions, fallback to spatial blocks
        const hotspots = [];
        topClusters.forEach((zone, idx) => {
          const cat = categories[idx];
          const sectionMap = clusterSectionCodes[idx];

          if (sectionMap.size > 0) {
            const entries = Array.from(sectionMap.entries()).sort((a, b) => naturalSort(a[0], b[0]));
            entries.slice(0, 8).forEach(([code, pos], sIdx) => {
              hotspots.push({
                id: `hs_${cat.id}_${code}_${sIdx}`,
                categoryId: cat.id,
                label: code,
                x: pos.x,
                y: pos.y
              });
            });
          } else {
            const blocks = findSpatialBlocks(grid, gridW, gridH, idx);
            const chosenBlocks = blocks.length > 0 ? blocks.slice(0, 3) : [{ x: zone.x, y: zone.y }];
            chosenBlocks.forEach((blk, bIdx) => {
              hotspots.push({
                id: `hs_${cat.id}_${idx}_${bIdx}`,
                categoryId: cat.id,
                label: cat.name,
                x: blk.x,
                y: blk.y
              });
            });
          }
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

function hexToRgb(hex) {
  if (!hex || typeof hex !== 'string') return null;
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return null;
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return null;
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

/**
 * Merge newly scanned OCR categories/hotspots with an existing event's customLayout
 * while preserving admin-configured prices, row/seat counts, and custom names.
 */
export function mergeScannedWithExisting(scanned, existingCustomLayout) {
  if (!existingCustomLayout?.categories?.length) {
    return scanned;
  }

  const existingCats = existingCustomLayout.categories;
  const scannedCats = scanned.categories || [];
  const scannedHotspots = scanned.hotspots || [];

  const scannedToExistingId = new Map();
  const usedScannedIdx = new Set();

  const mergedCategories = existingCats.map((exCat, idx) => {
    const exRgb = hexToRgb(exCat.color);
    let bestIdx = -1;
    let bestDist = Infinity;

    if (exRgb) {
      scannedCats.forEach((scCat, sIdx) => {
        if (usedScannedIdx.has(sIdx)) return;
        const scRgb = hexToRgb(scCat.color);
        if (!scRgb) return;
        const d = colorDistance(exRgb, scRgb);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = sIdx;
        }
      });
    }

    if (bestIdx === -1 && idx < scannedCats.length && !usedScannedIdx.has(idx)) {
      bestIdx = idx;
    }

    if (bestIdx !== -1) {
      usedScannedIdx.add(bestIdx);
      const match = scannedCats[bestIdx];
      scannedToExistingId.set(match.id, exCat.id);
      return {
        ...exCat,
        sectionCodesText: exCat.sectionCodesText?.trim() ? exCat.sectionCodesText : (match.sectionCodesText || '')
      };
    }

    return exCat;
  });

  // Remap scanned hotspots to existing category IDs when section codes were found
  const hasScannedSections = scannedCats.some((c) => c.sectionCodesText?.trim());
  const mergedHotspots = hasScannedSections && scannedHotspots.length > 0
    ? scannedHotspots
        .map((hs) => ({
          ...hs,
          categoryId: scannedToExistingId.get(hs.categoryId) || hs.categoryId
        }))
        .filter((hs) => mergedCategories.some((c) => c.id === hs.categoryId))
    : (existingCustomLayout.hotspots?.length ? existingCustomLayout.hotspots : scannedHotspots);

  return {
    categories: mergedCategories,
    hotspots: mergedHotspots
  };
}

