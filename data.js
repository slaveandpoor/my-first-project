window.MarketAPI = {
  worker: 'https://' + 'yahoo-proxy.slaveandpoor' + '.workers.dev/?url=',
  nameCache: {},

  normalizeCandlesForInterval(list, intv) {
    if (!Array.isArray(list) || !list.length) return [];

    const dedupByTime = new Map();
    for (const bar of list) {
      if (!bar || typeof bar.time !== 'number' || Number.isNaN(bar.time)) continue;
      let t = bar.time;

      if (intv === '1wk') {
        const d = new Date(t * 1000);
        const utcDay = d.getUTCDay();
        const diffToMon = utcDay === 0 ? -6 : 1 - utcDay;
        const mon = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + diffToMon, 0, 0, 0));
        t = Math.floor(mon.getTime() / 1000);
      } else if (intv === '1mo') {
        const d = new Date(t * 1000);
        const firstOfMonth = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1, 0, 0, 0));
        t = Math.floor(firstOfMonth.getTime() / 1000);
      }

      const existing = dedupByTime.get(t);
      if (!existing) {
        dedupByTime.set(t, { ...bar, time: t });
      } else {
        dedupByTime.set(t, {
          time: t,
          open: existing.open,
          high: Math.max(existing.high, bar.high),
          low: Math.min(existing.low, bar.low),
          close: bar.close,
          volume: Math.max(existing.volume || 0, bar.volume || 0)
        });
      }
    }

    return Array.from(dedupByTime.values()).sort((a, b) => a.time - b.time);
  },

  isDownsampledWeekly(candles) {
    if (!Array.isArray(candles) || candles.length < 30) return false;
    const sampleCount = Math.min(20, candles.length - 1);
    const spanSec = candles[sampleCount].time - candles[0].time;
    const avgDays = spanSec / sampleCount / 86400;
    return avgDays > 14;
  },

  async fetchWithTimeout(url, opts = {}, timeoutMs = 4500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, {
        cache: 'no-store',
        ...opts,
        signal: controller.signal
      });
    } finally {
      clearTimeout(timer);
    }
  },

  async resolveTaiwanExchangeSymbol(rawSym) {
    const cleanRaw = String(rawSym || '').trim().toUpperCase();
    if (!cleanRaw) return '';
    if (!/^[0-9]{4,6}[A-Z]?$/.test(cleanRaw)) return cleanRaw;

    const candidates = [`${cleanRaw}.TWO`, `${cleanRaw}.TW`];
    for (const cSym of candidates) {
      const data = await this.queryYahoo(cSym, '1d', '5d');
      if (Array.isArray(data) && data.length > 0) {
        return cSym;
      }
    }
    return `${cleanRaw}.TW`;
  },

  rankSearchQuotes(quotes, rawQuery) {
    if (!Array.isArray(quotes) || !quotes.length) return [];
    const qLower = String(rawQuery || '').trim().toLowerCase();
    const qUpper = qLower.toUpperCase();
    const usExch = new Set(['NMS', 'NGM', 'NCM', 'NAS', 'NYQ', 'ASE', 'PCX', 'BTS', 'PNK', 'OBB']);

    const scoreQuote = q => {
      const sym = String(q?.symbol || '').trim().toUpperCase();
      if (!sym) return -999;
      const qType = String(q?.quoteType || '').toUpperCase();
      const exch = String(q?.exchange || q?.exchDisp || '').toUpperCase();
      const nameRaw = `${q?.shortname || ''} ${q?.longname || ''} ${q?.name || ''}`;
      const nameLower = nameRaw.toLowerCase();
      let s = 0;

      const isStandardUsTicker = /^[A-Z]{1,5}(\.[A-Z])?$/.test(sym);
      const isNonUsOrSpecial = sym.includes('.') || sym.includes('=') || sym.includes('-') || sym.startsWith('^');

      if (qType === 'EQUITY' || qType === 'ETF') s += 45;
      if (usExch.has(exch) || (!isNonUsOrSpecial && isStandardUsTicker)) s += 40;
      if (isStandardUsTicker) s += 25;
      if (qLower && nameLower.includes(qLower)) s += 35;
      if (sym === qUpper) s += 20;
      if (isNonUsOrSpecial) s -= 20;

      return s;
    };

    return quotes
      .filter(q => q && q.symbol)
      .sort((a, b) => scoreQuote(b) - scoreQuote(a));
  },

  async searchCandidates(rawQuery) {
    const cleaned = String(rawQuery || '').trim();
    if (!cleaned) return [];

    try {
      const sUrl = 'https://' + 'query1.finance.yahoo' + `.com/v1/finance/search?q=${encodeURIComponent(cleaned)}"esCount=12&newsCount=0`;
      const res = await this.fetchWithTimeout(this.worker + encodeURIComponent(sUrl), {}, 4500);
      if (!res.ok) return [];
      const json = await res.json();
      const ranked = this.rankSearchQuotes(json?.quotes || [], cleaned);

      return ranked.map(q => {
        const symbol = String(q.symbol).trim().toUpperCase();
        const name = String(q.longname || q.shortname || q.name || '').trim();
        if (symbol && name && !this.nameCache[symbol]) {
          this.nameCache[symbol] = name;
        }
        return { symbol, name };
      });
    } catch (e) {
      return [];
    }
  },

  async resolveQuerySymbol(rawSym, intv = '1d', customRange = null) {
    const cleanSym = String(rawSym || '').trim().toUpperCase();
    if (!cleanSym) return null;

    if (/^[0-9]{4,6}[A-Z]?$/.test(cleanSym)) {
      const candidates = [`${cleanSym}.TW`, `${cleanSym}.TWO`];
      for (const cSym of candidates) {
        const data = await this.queryYahoo(cSym, intv, customRange);
        if (Array.isArray(data) && data.length > 0) {
          return { sym: cSym, data };
        }
      }
      return null;
    }

    const directData = await this.queryYahoo(cleanSym, intv, customRange);
    if (Array.isArray(directData) && directData.length > 0) {
      return { sym: cleanSym, data: directData };
    }

    if (!cleanSym.endsWith('.TW') && !cleanSym.endsWith('.TWO')) {
      const candidates = await this.searchCandidates(rawSym);
      for (const item of candidates.slice(0, 6)) {
        if (!item?.symbol) continue;
        const altData = await this.queryYahoo(item.symbol, intv, customRange);
        if (Array.isArray(altData) && altData.length > 0) {
          return { sym: item.symbol, data: altData, name: item.name || '' };
        }
      }
    }

    return null;
  },

  async lookupSymbolNameWithMeta(rawSym, selectEl, favMap) {
    const cleanRaw = String(rawSym || '').trim().toUpperCase();
    if (!cleanRaw) return { symbol: '', name: '' };

    const isCodeOnly = /^[0-9]{4,6}[A-Z]?$/.test(cleanRaw);
    let resolvedSymbol = isCodeOnly
      ? await this.resolveTaiwanExchangeSymbol(cleanRaw)
      : cleanRaw;

    const candidates = isCodeOnly
      ? Array.from(new Set([resolvedSymbol, `${cleanRaw}.TWO`, `${cleanRaw}.TW`]))
      : [cleanRaw];

    for (const sym of candidates) {
      if (this.nameCache[sym]) {
        return { symbol: sym, name: this.nameCache[sym] };
      }
      if (selectEl) {
        const opt = [...selectEl.options].find(o => o.value === sym);
        if (opt) {
          const name = opt.textContent.replace(/^⭐\s*/, '').split(' (')[0].trim();
          this.nameCache[sym] = name;
          return { symbol: sym, name };
        }
      }
      if (favMap && favMap[sym] && favMap[sym] !== sym) {
        this.nameCache[sym] = favMap[sym];
        return { symbol: sym, name: favMap[sym] };
      }
    }

    for (const sym of candidates) {
      if (sym.endsWith('.TW') || sym.endsWith('.TWO')) {
        try {
          const twUrl = `https://tw.stock.yahoo.com/quote/${encodeURIComponent(sym)}`;
          const res = await this.fetchWithTimeout(this.worker + encodeURIComponent(twUrl));
          if (res.ok) {
            const html = await res.text();
            const titleMatch = html.match(/<title[^>]*>([^<(（]+)/i);
            if (titleMatch && titleMatch[1]) {
              const cleaned = titleMatch[1].trim();
              if (cleaned && cleaned !== 'Yahoo奇摩股市') {
                this.nameCache[sym] = cleaned;
                return { symbol: sym, name: cleaned };
              }
            }
          }
        } catch (e) {}
      }
    }

    if (!isCodeOnly && !cleanRaw.endsWith('.TW') && !cleanRaw.endsWith('.TWO')) {
      const searchedList = await this.searchCandidates(rawSym);
      for (const item of searchedList.slice(0, 6)) {
        if (!item?.symbol) continue;
        const chartCheck = await this.queryYahoo(item.symbol, '1d', '5d');
        if (Array.isArray(chartCheck) && chartCheck.length > 0) {
          const finalName = item.name || this.nameCache[item.symbol] || '';
          if (finalName) this.nameCache[item.symbol] = finalName;
          return { symbol: item.symbol, name: finalName };
        }
      }
      if (searchedList[0]?.symbol) {
        return { symbol: searchedList[0].symbol, name: searchedList[0].name || '' };
      }
    }

    for (const sym of candidates) {
      try {
        const sUrl = 'https://' + 'query1.finance.yahoo' + `.com/v1/finance/search?q=${encodeURIComponent(sym)}&lang=zh-Hant-TW®ion=TW"esCount=1`;
        const res = await this.fetchWithTimeout(this.worker + encodeURIComponent(sUrl));
        const q = (await res.json()).quotes?.at(0);
        const foundName = q?.shortname || q?.longname;
        if (foundName) {
          this.nameCache[sym] = foundName;
          return { symbol: sym, name: foundName };
        }
      } catch (e) {}
    }

    return { symbol: resolvedSymbol, name: '' };
  },

  async lookupSymbolName(rawSym, selectEl, favMap) {
    const info = await this.lookupSymbolNameWithMeta(rawSym, selectEl, favMap);
    return info.name || '';
  },

  async fetchChineseName(sym, selectEl, favMap) {
    const found = await this.lookupSymbolName(sym, selectEl, favMap);
    return found || sym;
  },

  parseYahoo(raw, intv = '1d') {
    const json = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const r = json?.chart?.result?.at(0);
    const q = r?.indicators?.quote?.at(0);
    if (!r?.timestamp || !q) throw new Error('empty');

    const metaPrice = Number(r?.meta?.regularMarketPrice);
    const metaTime = Number(r?.meta?.regularMarketTime);

    const rawList = r.timestamp.map((t, i) => ({
      time: t,
      open: Number(q.open.at(i)?.toFixed(2)),
      high: Number(q.high.at(i)?.toFixed(2)),
      low: Number(q.low.at(i)?.toFixed(2)),
      close: Number(q.close.at(i)?.toFixed(2)),
      volume: q.volume ? (q.volume.at(i) || 0) : 0
    })).filter(c => !isNaN(c.open) && !isNaN(c.close));

    const list = this.normalizeCandlesForInterval(rawList, intv);
    if (!list.length) throw new Error('empty');

    if (!Number.isNaN(metaPrice) && metaPrice > 0) {
      const lastBar = list[list.length - 1];
      const roundedMeta = Number(metaPrice.toFixed(2));
      const barSpanSec = intv === '60m' ? 3600 : (intv === '1d' ? 86400 : 0);
      if (barSpanSec > 0 && !Number.isNaN(metaTime) && metaTime > lastBar.time + barSpanSec) {
        const bucketTime = intv === '60m'
          ? Math.floor(metaTime / 3600) * 3600
          : Math.floor((metaTime + 8 * 3600) / 86400) * 86400 - 8 * 3600;
        list.push({
          time: bucketTime,
          open: lastBar.close,
          high: Math.max(lastBar.close, roundedMeta),
          low: Math.min(lastBar.close, roundedMeta),
          close: roundedMeta,
          volume: 0
        });
      } else {
        lastBar.close = roundedMeta;
        lastBar.high = Math.max(lastBar.high, roundedMeta);
        lastBar.low = Math.min(lastBar.low, roundedMeta);
      }
    }

    return list;
  },

  async queryYahooHost(host, sym, intv, range) {
    const bust = `&_=${Date.now()}`;
    const queryStr = `interval=${intv}&range=${range}&includePrePost=true${bust}`;
    const yUrl = `https://${host}/v8/finance/chart/${encodeURIComponent(sym)}?${queryStr}`;
    const res = await this.fetchWithTimeout(this.worker + encodeURIComponent(yUrl));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return this.parseYahoo(await res.text(), intv);
  },

  async queryYahoo(sym, intv, customRange = null) {
    const rangeMap = { '60m': '730d', '1d': '2y', '1wk': '5y', '1mo': 'max' };
    const range = customRange || rangeMap[intv] || '2y';
    const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];

    for (const host of hosts) {
      try {
        const parsed = await this.queryYahooHost(host, sym, intv, range);
        if (intv === '1wk' && !customRange && this.isDownsampledWeekly(parsed)) {
          return await this.queryYahoo(sym, intv, '2y');
        }
        return parsed;
      } catch (e) {}
    }
    return null;
  },

  async fetchLatestBinancePrice(sym, intv, baseList) {
    try {
      const res = await this.fetchWithTimeout(
        `https://api.binance.com/api/v3/ticker/price?symbol=${encodeURIComponent(sym)}&_=${Date.now()}`,
        {},
        2500
      );
      if (!res.ok) return baseList;
      const json = await res.json();
      const livePrice = Number(json?.price);
      if (Number.isNaN(livePrice) || livePrice <= 0 || !Array.isArray(baseList) || !baseList.length) {
        return baseList;
      }

      const nowSec = Math.floor(Date.now() / 1000);
      const stepSec = intv === '60m' ? 3600 : (intv === '1d' ? 86400 : 0);
      const nextList = baseList.map(b => ({ ...b }));
      const last = nextList[nextList.length - 1];

      if (stepSec > 0 && nowSec >= last.time + stepSec) {
        const newTime = intv === '60m'
          ? Math.floor(nowSec / 3600) * 3600
          : Math.floor(nowSec / 86400) * 86400;
        if (newTime > last.time) {
          nextList.push({
            time: newTime,
            open: last.close,
            high: Math.max(last.close, livePrice),
            low: Math.min(last.close, livePrice),
            close: livePrice,
            volume: 0
          });
          return this.normalizeCandlesForInterval(nextList, intv);
        }
      }

      last.close = livePrice;
      last.high = Math.max(last.high, livePrice);
      last.low = Math.min(last.low, livePrice);
      return nextList;
    } catch (e) {
      return baseList;
    }
  },

  async fetchCandles(rawSym, intv, isIncremental = false) {
    const cleanSym = String(rawSym || '').trim().toUpperCase();
    if (!cleanSym) throw new Error('請輸入股票代號');

    if (cleanSym.endsWith('USDT')) {
      const bMap = { '60m': '1h', '1d': '1d', '1wk': '1w', '1mo': '1M' };
      const limit = isIncremental ? 10 : 1000;
      const res = await this.fetchWithTimeout(
        `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(cleanSym)}&interval=${bMap[intv] || '1d'}&limit=${limit}&_=${Date.now()}`
      );
      const mapped = (await res.json()).map(d => ({
        time: Number(d.at(0)) / 1000,
        open: Number(d.at(1)),
        high: Number(d.at(2)),
        low: Number(d.at(3)),
        close: Number(d.at(4)),
        volume: Number(d.at(5))
      }));
      const normalized = this.normalizeCandlesForInterval(mapped, intv);
      const withLive = await this.fetchLatestBinancePrice(cleanSym, intv, normalized);
      return {
        sym: cleanSym,
        data: withLive
      };
    }

    const quickRange = isIncremental ? (intv === '60m' ? '2d' : '1mo') : null;
    const resolved = await this.resolveQuerySymbol(rawSym, intv, quickRange);
    if (resolved && Array.isArray(resolved.data) && resolved.data.length > 0) {
      if (resolved.name && !this.nameCache[resolved.sym]) {
        this.nameCache[resolved.sym] = resolved.name;
      }
      return {
        sym: resolved.sym,
        data: resolved.data
      };
    }

    throw new Error(`查無 ${cleanSym} 或連線逾時`);
  },

  computeIndicators(candles) {
    const maPeriods = [3, 6, 18, 60, 120, 240];
    const volPeriods = [5, 10];
    const maSeries = Object.fromEntries(maPeriods.map(p => [p, []]));
    const volMaSeries = Object.fromEntries(volPeriods.map(p => [p, []]));
    const bbUpper = [], bbMid = [], bbLower = [];
    const byTime = new Map();

    const prefixClose = [0];
    const prefixVol = [0];
    for (let i = 0; i < candles.length; i++) {
      prefixClose.push(prefixClose[i] + candles[i].close);
      prefixVol.push(prefixVol[i] + (candles[i].volume || 0));
    }

    for (let i = 0; i < candles.length; i++) {
      const t = candles[i].time;
      const info = { ma: {}, volMa: {}, bb: null };

      for (const p of maPeriods) {
        if (i >= p - 1) {
          const val = Number(((prefixClose[i + 1] - prefixClose[i + 1 - p]) / p).toFixed(2));
          maSeries[p].push({ time: t, value: val });
          info.ma[p] = val;
        }
      }

      for (const p of volPeriods) {
        if (i >= p - 1) {
          const val = Math.round((prefixVol[i + 1] - prefixVol[i + 1 - p]) / p);
          volMaSeries[p].push({ time: t, value: val });
          info.volMa[p] = val;
        }
      }

      if (i >= 19) {
        const mean = (prefixClose[i + 1] - prefixClose[i - 19]) / 20;
        let sqDiffSum = 0;
        for (let j = i - 19; j <= i; j++) {
          const diff = candles[j].close - mean;
          sqDiffSum += diff * diff;
        }
        const std = Math.sqrt(sqDiffSum / 20);
        const mid = Number(mean.toFixed(2));
        const up = Number((mean + 2 * std).toFixed(2));
        const low = Number((mean - 2 * std).toFixed(2));
        bbMid.push({ time: t, value: mid });
        bbUpper.push({ time: t, value: up });
        bbLower.push({ time: t, value: low });
        info.bb = { up, mid, low };
      }

      byTime.set(t, info);
    }

    return { maSeries, volMaSeries, bbUpper, bbMid, bbLower, byTime };
  }
};
