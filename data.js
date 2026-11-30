window.MarketAPI = {
  worker: 'https://' + 'yahoo-proxy.slaveandpoor' + '.workers.dev/?url=',
  nameCache: {},

  parseIntervalMode(intv = '1d') {
    const raw = String(intv || '1d');
    const isAdj = raw.endsWith('_adj');
    const baseInterval = isAdj ? raw.slice(0, -4) : raw;
    return {
      mode: raw,
      baseInterval,
      isAdjusted: isAdj
    };
  },

  normalizeCandlesForInterval(list, intv) {
    if (!Array.isArray(list) || !list.length) return [];
    const { baseInterval } = this.parseIntervalMode(intv);

    const dedupByTime = new Map();
    for (const bar of list) {
      if (!bar || typeof bar.time !== 'number' || Number.isNaN(bar.time)) continue;
      let t = bar.time;

      if (baseInterval === '1wk') {
        const d = new Date(t * 1000);
        const utcDay = d.getUTCDay(); // 0=Sun, 1=Mon...
        const diffToMon = utcDay === 0 ? -6 : 1 - utcDay;
        const mon = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + diffToMon, 0, 0, 0));
        t = Math.floor(mon.getTime() / 1000);
      } else if (baseInterval === '1mo') {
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

  async lookupSymbolName(rawSym, selectEl, favMap) {
    const cleanRaw = String(rawSym || '').trim().toUpperCase();
    if (!cleanRaw) return '';

    const candidates = /^[0-9]{4,6}[A-Z]?$/.test(cleanRaw)
      ? [`${cleanRaw}.TW`, `${cleanRaw}.TWO`]
      : [cleanRaw];

    for (const sym of candidates) {
      if (this.nameCache[sym]) {
        return this.nameCache[sym];
      }
      if (selectEl) {
        const opt = [...selectEl.options].find(o => o.value === sym);
        if (opt) {
          const name = opt.textContent.replace(/^⭐\s*/, '').split(' (')[0].trim();
          this.nameCache[sym] = name;
          return name;
        }
      }
      if (favMap && favMap[sym] && favMap[sym] !== sym) {
        this.nameCache[sym] = favMap[sym];
        return favMap[sym];
      }
    }

    for (const sym of candidates) {
      if (sym.endsWith('.TW') || sym.endsWith('.TWO')) {
        try {
          const twUrl = `https://tw.stock.yahoo.com/quote/${encodeURIComponent(sym)}`;
          const res = await fetch(this.worker + encodeURIComponent(twUrl));
          if (res.ok) {
            const html = await res.text();
            const titleMatch = html.match(/<title[^>]*>([^<(（]+)/i);
            if (titleMatch && titleMatch[1]) {
              const cleaned = titleMatch[1].trim();
              if (cleaned && cleaned !== 'Yahoo奇摩股市') {
                this.nameCache[sym] = cleaned;
                return cleaned;
              }
            }
          }
        } catch (e) {}
      }
    }

    for (const sym of candidates) {
      try {
        const sUrl = 'https://' + 'query1.finance.yahoo' + `.com/v1/finance/search?q=${encodeURIComponent(sym)}&lang=zh-Hant-TW®ion=TW"esCount=1`;
        const res = await fetch(this.worker + encodeURIComponent(sUrl));
        const q = (await res.json()).quotes?.at(0);
        const foundName = q?.shortname || q?.longname;
        if (foundName) {
          this.nameCache[sym] = foundName;
          return foundName;
        }
      } catch (e) {}
    }

    return '';
  },

  async fetchChineseName(sym, selectEl, favMap) {
    const found = await this.lookupSymbolName(sym, selectEl, favMap);
    return found || sym;
  },

  parseYahoo(raw, intv = '1d') {
    const { isAdjusted } = this.parseIntervalMode(intv);
    const json = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const r = json.chart.result.at(0);
    const q = r.indicators.quote.at(0);
    const adjList = isAdjusted ? r.indicators?.adjclose?.at(0)?.adjclose : null;

    const rawList = r.timestamp.map((t, i) => {
      const rawOpen = q.open?.at(i);
      const rawHigh = q.high?.at(i);
      const rawLow = q.low?.at(i);
      const rawClose = q.close?.at(i);
      if (rawOpen == null || rawClose == null || Number.isNaN(rawOpen) || Number.isNaN(rawClose)) {
        return null;
      }

      let factor = 1;
      if (isAdjusted && Array.isArray(adjList)) {
        const adjClose = adjList.at(i);
        if (typeof adjClose === 'number' && !Number.isNaN(adjClose) && rawClose !== 0) {
          factor = adjClose / rawClose;
        }
      }

      const hVal = rawHigh != null && !Number.isNaN(rawHigh) ? rawHigh : Math.max(rawOpen, rawClose);
      const lVal = rawLow != null && !Number.isNaN(rawLow) ? rawLow : Math.min(rawOpen, rawClose);

      return {
        time: t,
        open: Number((rawOpen * factor).toFixed(2)),
        high: Number((hVal * factor).toFixed(2)),
        low: Number((lVal * factor).toFixed(2)),
        close: Number((rawClose * factor).toFixed(2)),
        volume: q.volume ? (q.volume.at(i) || 0) : 0
      };
    }).filter(Boolean);

    const list = this.normalizeCandlesForInterval(rawList, intv);
    if (!list.length) throw new Error('empty');
    return list;
  },

  async queryYahoo(sym, intv, customRange = null) {
    const { baseInterval } = this.parseIntervalMode(intv);
    const rangeMap = { '60m': '2y', '1d': '2y', '1wk': '5y', '1mo': 'max' };
    const range = customRange || rangeMap[baseInterval] || '2y';
    const yUrl = 'https://' + 'query1.finance.yahoo' + `.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=${baseInterval}&range=${range}`;
    try {
      const res = await fetch(this.worker + encodeURIComponent(yUrl));
      if (res.ok) {
        const parsed = this.parseYahoo(await res.text(), intv);
        if (baseInterval === '1wk' && !customRange && this.isDownsampledWeekly(parsed)) {
          return await this.queryYahoo(sym, intv, '2y');
        }
        return parsed;
      }
    } catch (e) {}
    return null;
  },

  async fetchCandles(rawSym, intv, isIncremental = false) {
    const { baseInterval } = this.parseIntervalMode(intv);

    if (rawSym.endsWith('USDT')) {
      const bMap = { '60m': '1h', '1d': '1d', '1wk': '1w', '1mo': '1M' };
      const limit = isIncremental ? 5 : 1000;
      const res = await fetch('https://' + 'api.binance' + `.com/api/v3/klines?symbol=${rawSym}&interval=${bMap[baseInterval] || '1d'}&limit=${limit}`);
      const mapped = (await res.json()).map(d => ({
        time: Number(d.at(0)) / 1000,
        open: Number(d.at(1)),
        high: Number(d.at(2)),
        low: Number(d.at(3)),
        close: Number(d.at(4)),
        volume: Number(d.at(5))
      }));
      return {
        sym: rawSym,
        data: this.normalizeCandlesForInterval(mapped, intv)
      };
    }

    const candidates = /^[0-9]{4,6}[A-Z]?$/.test(rawSym) ? [`${rawSym}.TW`, `${rawSym}.TWO`] : [rawSym];
    const quickRange = isIncremental ? (baseInterval === '60m' ? '5d' : '3mo') : null;

    for (const cSym of candidates) {
      const data = await this.queryYahoo(cSym, intv, quickRange);
      if (data) return { sym: cSym, data };
    }
    throw new Error(`查無 ${rawSym} 或連線逾時`);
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
