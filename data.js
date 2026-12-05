window.MarketAPI = (() => {
  const nameCache = {
    '2330.TW': '台積電',
    '2317.TW': '鴻海',
    '2454.TW': '聯發科',
    '2412.TW': '中華電',
    '2881.TW': '富邦金',
    '2882.TW': '國泰金',
    '2886.TW': '兆豐金',
    '2891.TW': '中信金',
    '0050.TW': '元大台灣50',
    '0056.TW': '元大高股息',
    '00878.TW': '國泰永續高股息',
    '00919.TW': '群益台灣精選高息',
    '5347.TWO': '世界',
    '6488.TWO': '環球晶',
    '8069.TWO': '元太',
    '3293.TWO': '鈊象',
    '6147.TWO': '頎邦',
    '5425.TWO': '台半',
    'MSFT': '微軟 Microsoft',
    'AAPL': '蘋果 Apple',
    'NVDA': '輝達 NVIDIA',
    'GOOGL': 'Google Alphabet',
    'AMZN': '亞馬遜 Amazon',
    'META': 'Meta Platforms',
    'ORCL': '甲骨文 Oracle',
    'INTC': '英特爾 Intel',
    'TSLA': '特斯拉 Tesla',
    'SPCX': 'SpaceX',
    'TSM': '台積電 ADR',
    'MU': '美光 Micron',
    'AMD': '超微 AMD',
    'ANT': 'Anthropic',
    'BTC-USD': '比特幣 BTC',
    'ETH-USD': '以太幣 ETH',
    'SOL-USD': 'Solana SOL',
    'BNB-USD': '幣安幣 BNB',
    'XRP-USD': '瑞波幣 XRP',
    'DOGE-USD': '狗狗幣 DOGE',
    'ADA-USD': '艾達幣 ADA',
    'AVAX-USD': '雪崩幣 AVAX',
    'LINK-USD': '鏈環 LINK',
    'DOT-USD': '波卡 DOT',
    '^TWII': '加權指數',
    '^TWOII': '櫃買指數',
    '^DJI': '道瓊工業指數',
    '^GSPC': '標普500指數',
    '^IXIC': '那斯達克指數',
    '^SOX': '費城半導體指數',
    '^N225': '日經225指數',
    '^HSI': '恆生指數',
    'GC=F': '黃金期貨',
    'BZ=F': '布蘭特原油期貨',
    'TWD=X': '美元/台幣',
    'JPY=X': '美元/日圓',
    'TWDJPY=X': '台幣/日圓'
  };

  // 快取已透過搜尋自動解析過的輸入字串 -> 實際 Yahoo 代號（避免重複搜尋）
  const resolvedSymbolCache = new Map();

  const PROXIES = [
    u => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
    u => `https://corsproxy.io/?${encodeURIComponent(u)}`,
    u => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`
  ];

  const US_EXCHANGES = new Set(['NMS', 'NGM', 'NCM', 'NAS', 'NYQ', 'ASE', 'PCX', 'BTS', 'PNK', 'OBB', 'OPR']);

  function normalizeTickerAlias(raw) {
    let s = String(raw || '').trim().toUpperCase();
    if (!s) return '';
    if (resolvedSymbolCache.has(s)) return resolvedSymbolCache.get(s);
    if (/^\d{4,6}$/.test(s)) s += '.TW';
    return s;
  }

  function getYahooParams(intv, isIncremental) {
    if (isIncremental) {
      if (intv === '60m') return { interval: '60m', range: '5d' };
      if (intv === '1d') return { interval: '1d', range: '1mo' };
      if (intv === '1wk') return { interval: '1wk', range: '3mo' };
      return { interval: '1mo', range: '6mo' };
    }
    if (intv === '60m') return { interval: '60m', range: '2y' };
    if (intv === '1d') return { interval: '1d', range: '2y' };
    if (intv === '1wk') return { interval: '1wk', range: '10y' };
    return { interval: '1mo', range: 'max' };
  }

  async function fetchWithProxy(targetUrl) {
    let lastErr = new Error('連線逾時');
    for (const makeUrl of PROXIES) {
      const controller = new AbortController();
      const tid = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(makeUrl(targetUrl), { signal: controller.signal, cache: 'no-store' });
        clearTimeout(tid);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        if (!text || text.trim().startsWith('<')) throw new Error('非 JSON 回應');
        return JSON.parse(text);
      } catch (e) {
        clearTimeout(tid);
        lastErr = e;
      }
    }
    throw lastErr;
  }

  async function fetchYahooChart(sym, intv, isIncremental) {
    const { interval, range } = getYahooParams(intv, isIncremental);
    const cacheBuster = `&_=${Date.now()}`;
    const yUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=${interval}&range=${range}&includePrePost=false${cacheBuster}`;
    const json = await fetchWithProxy(yUrl);
    const result = json?.chart?.result?.[0];
    if (!result || !Array.isArray(result.timestamp) || !result.timestamp.length) {
      throw new Error(`查無 ${sym} 資料`);
    }

    const q = result.indicators?.quote?.[0] || {};
    const isIntraday = intv === '60m';
    const seen = new Map();

    result.timestamp.forEach((ts, idx) => {
      const o = q.open?.[idx];
      const h = q.high?.[idx];
      const l = q.low?.[idx];
      const c = q.close?.[idx];
      const v = q.volume?.[idx] ?? 0;
      if ([o, h, l, c].some(x => x === null || x === undefined || Number.isNaN(Number(x)))) return;

      const d = new Date(ts * 1000);
      const time = isIntraday
        ? Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()) / 1000)
        : Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 1000);

      seen.set(time, {
        time,
        open: Number(Number(o).toFixed(2)),
        high: Number(Number(h).toFixed(2)),
        low: Number(Number(l).toFixed(2)),
        close: Number(Number(c).toFixed(2)),
        volume: Number(v) || 0
      });
    });

    const data = Array.from(seen.values()).sort((a, b) => a.time - b.time);
    if (!data.length) throw new Error(`${sym} 無有效 K 線`);
    return { sym, data, meta: result.meta || {} };
  }

  function scoreSearchQuote(q, upperQuery) {
    const sym = String(q.symbol || '').toUpperCase();
    const qType = String(q.quoteType || '').toUpperCase();
    const exch = String(q.exchange || '').toUpperCase();
    const name = `${q.shortname || ''} ${q.longname || ''}`.toUpperCase();
    let score = 0;

    if (sym === upperQuery) score += 100;
    else if (sym.startsWith(upperQuery)) score += 60;
    else if (sym.includes(upperQuery)) score += 30;

    if (name.startsWith(upperQuery)) score += 45;
    else if (name.includes(upperQuery)) score += 20;

    if (qType === 'EQUITY' || qType === 'ETF') score += 35;
    else if (['INDEX', 'CRYPTOCURRENCY', 'FUTURE', 'CURRENCY'].includes(qType)) score += 15;

    if (US_EXCHANGES.has(exch) || (!sym.includes('.') && !sym.includes('='))) score += 25;
    if (typeof q.score === 'number') score += Math.min(20, Math.log10(Math.max(1, q.score)) * 4);

    return score;
  }

  async function searchYahooSymbolMeta(rawQuery) {
    const cleaned = String(rawQuery || '').trim();
    if (!cleaned) return null;
    const upper = cleaned.toUpperCase();
    try {
      const sUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(cleaned)}"esCount=12&newsCount=0`;
      const sJson = await fetchWithProxy(sUrl);
      const quotes = Array.isArray(sJson?.quotes) ? sJson.quotes.filter(q => q && q.symbol) : [];
      if (!quotes.length) return null;

      const ranked = [...quotes].sort((a, b) => scoreSearchQuote(b, upper) - scoreSearchQuote(a, upper));
      const pick = ranked[0];
      const resolvedSymbol = String(pick.symbol).trim().toUpperCase();
      const resolvedName = String(pick.longname || pick.shortname || pick.name || '').trim();
      const exch = String(pick.exchange || pick.exchDisp || '').toUpperCase();
      const market = resolvedSymbol.endsWith('.TWO') || exch.includes('TWO') || exch.includes('OTC')
        ? 'OTC上櫃'
        : (resolvedSymbol.endsWith('.TW') || exch.includes('TAI') || exch.includes('TWSE') ? 'TWSE上市' : (pick.exchDisp || ''));

      return { symbol: resolvedSymbol, name: resolvedName, market, candidates: ranked.map(r => String(r.symbol).trim().toUpperCase()) };
    } catch (e) {
      return null;
    }
  }

  function normalizeCandlesForInterval(candles, intv) {
    if (!Array.isArray(candles) || !candles.length) return [];
    const sorted = [...candles]
      .filter(d => d && d.time != null && [d.open, d.high, d.low, d.close].every(x => x !== null && x !== undefined && !Number.isNaN(Number(x))))
      .sort((a, b) => a.time - b.time);

    const dedupMap = new Map();
    sorted.forEach(d => dedupMap.set(d.time, d));
    const unique = Array.from(dedupMap.values());

    if (intv === '60m' || intv === '1d') return unique;

    const buckets = new Map();
    unique.forEach(bar => {
      const dt = new Date(bar.time * 1000);
      let bucketTime;
      if (intv === '1wk') {
        const day = dt.getUTCDay();
        const diffToMon = (day + 6) % 7;
        bucketTime = Math.floor(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate() - diffToMon) / 1000);
      } else {
        bucketTime = Math.floor(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), 1) / 1000);
      }

      const cur = buckets.get(bucketTime);
      if (!cur) {
        buckets.set(bucketTime, {
          time: bucketTime,
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
          volume: Number(bar.volume) || 0
        });
      } else {
        cur.high = Math.max(cur.high, bar.high);
        cur.low = Math.min(cur.low, bar.low);
        cur.close = bar.close;
        cur.volume += Number(bar.volume) || 0;
      }
    });

    return Array.from(buckets.values()).sort((a, b) => a.time - b.time);
  }

  async function fetchCandles(rawSym, intv = '1d', isIncremental = false) {
    const rawTrim = String(rawSym || '').trim();
    const upperRaw = rawTrim.toUpperCase();
    const cachedTarget = resolvedSymbolCache.get(upperRaw) || upperRaw;

    // 1. 純數字 4~6 碼（台股上市／上櫃）
    if (/^\d{4,6}$/.test(cachedTarget)) {
      const candidates = [`${cachedTarget}.TW`, `${cachedTarget}.TWO`];
      let lastErr = null;
      for (const c of candidates) {
        try {
          const res = await fetchYahooChart(c, intv, isIncremental);
          resolvedSymbolCache.set(upperRaw, res.sym);
          return res;
        } catch (e) {
          lastErr = e;
        }
      }
      throw new Error(`查無 ${cachedTarget} 或連線逾時 (${lastErr?.message || ''})`);
    }

    // 2. 先直接嘗試以輸入代號抓 K 線
    try {
      return await fetchYahooChart(cachedTarget, intv, isIncremental);
    } catch (firstErr) {
      // 3. 查無資料時，自動透過 Yahoo Search API 比對正確代碼（如 MKS -> MKSI、或輸入公司名稱）
      const canAutoSearch = !cachedTarget.endsWith('.TW') && !cachedTarget.endsWith('.TWO') && cachedTarget.length >= 2;
      if (canAutoSearch) {
        const searched = await searchYahooSymbolMeta(rawTrim);
        if (searched && Array.isArray(searched.candidates)) {
          for (const candSym of searched.candidates.slice(0, 3)) {
            if (!candSym || candSym === cachedTarget) continue;
            try {
              const res = await fetchYahooChart(candSym, intv, isIncremental);
              resolvedSymbolCache.set(upperRaw, candSym);
              if (searched.symbol === candSym && searched.name && !nameCache[candSym]) {
                nameCache[candSym] = searched.name;
              }
              return res;
            } catch (e) {}
          }
        }
      }
      throw new Error(`查無 ${cachedTarget} 或連線逾時 (${firstErr?.message || ''})`);
    }
  }

  function findNameFromSelect(sym, selectEl) {
    if (!selectEl) return '';
    const opt = [...selectEl.options].find(o => o.value === sym);
    if (!opt) return '';
    const txt = opt.textContent.trim();
    const m = txt.match(/^(.+?)\s*\(/);
    return m ? m[1].trim() : txt;
  }

  async function lookupSymbolNameWithMeta(rawSym, selectEl = null, favMap = {}) {
    const rawTrim = String(rawSym || '').trim();
    const upperRaw = rawTrim.toUpperCase();
    const effectiveUpper = resolvedSymbolCache.get(upperRaw) || upperRaw;
    const isNumeric = /^\d{4,6}$/.test(effectiveUpper);
    const candidates = isNumeric ? [`${effectiveUpper}.TW`, `${effectiveUpper}.TWO`] : [effectiveUpper];

    for (const c of candidates) {
      if (nameCache[c]) return { symbol: c, name: nameCache[c], market: c.endsWith('.TWO') ? 'OTC上櫃' : (c.endsWith('.TW') ? 'TWSE上市' : '') };
      if (favMap && favMap[c]) return { symbol: c, name: favMap[c], market: '' };
      const fromSel = findNameFromSelect(c, selectEl);
      if (fromSel) return { symbol: c, name: fromSel, market: '' };
    }

    const searched = await searchYahooSymbolMeta(rawTrim);
    if (searched && searched.symbol) {
      resolvedSymbolCache.set(upperRaw, searched.symbol);
      if (searched.name) {
        nameCache[searched.symbol] = searched.name;
        if (isNumeric) nameCache[effectiveUpper] = searched.name;
      }
      return { symbol: searched.symbol, name: searched.name, market: searched.market || '' };
    }

    return { symbol: candidates[0], name: '', market: '' };
  }

  async function fetchChineseName(sym, selectEl = null, favMap = {}) {
    const meta = await lookupSymbolNameWithMeta(sym, selectEl, favMap);
    return meta.name || sym;
  }

  function computeIndicators(candles) {
    const maPeriods = [3, 6, 18, 60, 120, 240];
    const volMaPeriods = [5, 10];
    const bbPeriod = 20, bbMult = 2;

    const maSeries = {};
    maPeriods.forEach(p => { maSeries[p] = []; });

    const volMaSeries = {};
    volMaPeriods.forEach(p => { volMaSeries[p] = []; });

    const bbUpper = [], bbMid = [], bbLower = [];
    const byTime = new Map();

    const closes = candles.map(d => d.close);
    const vols = candles.map(d => d.volume || 0);

    for (let i = 0; i < candles.length; i++) {
      const t = candles[i].time;
      const entry = { ma: {}, volMa: {}, bb: null };

      maPeriods.forEach(p => {
        if (i + 1 >= p) {
          let sum = 0;
          for (let j = i - p + 1; j <= i; j++) sum += closes[j];
          const val = Number((sum / p).toFixed(2));
          maSeries[p].push({ time: t, value: val });
          entry.ma[p] = val;
        }
      });

      volMaPeriods.forEach(p => {
        if (i + 1 >= p) {
          let sum = 0;
          for (let j = i - p + 1; j <= i; j++) sum += vols[j];
          const val = Math.round(sum / p);
          volMaSeries[p].push({ time: t, value: val });
          entry.volMa[p] = val;
        }
      });

      if (i + 1 >= bbPeriod) {
        let sum = 0;
        for (let j = i - bbPeriod + 1; j <= i; j++) sum += closes[j];
        const mean = sum / bbPeriod;
        let sqSum = 0;
        for (let j = i - bbPeriod + 1; j <= i; j++) {
          const diff = closes[j] - mean;
          sqSum += diff * diff;
        }
        const std = Math.sqrt(sqSum / bbPeriod);
        const up = Number((mean + bbMult * std).toFixed(2));
        const mid = Number(mean.toFixed(2));
        const low = Number((mean - bbMult * std).toFixed(2));
        bbUpper.push({ time: t, value: up });
        bbMid.push({ time: t, value: mid });
        bbLower.push({ time: t, value: low });
        entry.bb = { up, mid, low };
      }

      byTime.set(t, entry);
    }

    return { maSeries, volMaSeries, bbUpper, bbMid, bbLower, byTime };
  }

  return {
    nameCache,
    normalizeTickerAlias,
    fetchCandles,
    normalizeCandlesForInterval,
    lookupSymbolNameWithMeta,
    fetchChineseName,
    computeIndicators
  };
})();
