window.MarketAPI = {
  worker: 'https://' + 'yahoo-proxy.slaveandpoor' + '.workers.dev/?url=',
  nameCache: {},

  async lookupSymbolName(rawSym, selectEl, favMap) {
    const cleanRaw = String(rawSym || '').trim().toUpperCase();
    if (!cleanRaw) return '';

    const candidates = /^[0-9]{4,6}[A-Z]?$/.test(cleanRaw)
      ? Array.of(`${cleanRaw}.TW`, `${cleanRaw}.TWO`)
      : Array.of(cleanRaw);

    for (const sym of candidates) {
      if (this.nameCache[sym]) {
        return this.nameCache[sym];
      }
      if (selectEl) {
        const opt = [...selectEl.options].find(o => o.value === sym);
        if (opt) {
          const name = opt.textContent.replace(/^⭐\s*/, '').split(' (').at(0).trim();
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
          const twUrl = `https://yahoo.com{encodeURIComponent(sym)}`;
          const res = await fetch(this.worker + encodeURIComponent(twUrl));
          if (res.ok) {
            const html = await res.text();
            const titleMatch = html.match(/<title[^>]*>([^<(（]+)/i);
            if (titleMatch && titleMatch.at(1)) {
              const cleaned = titleMatch.at(1).trim();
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
        const sUrl = 'https://' + 'query1.finance.yahoo' + `.com/v1/finance/search?q=${encodeURIComponent(sym)}&lang=zh-Hant-TW&region=TW&quotesCount=1`;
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

  parseYahoo(raw) {
    const json = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const r = json?.chart?.result?.at(0);
    const q = r?.indicators?.quote?.at(0);
    if (!r || !q || !Array.isArray(r.timestamp)) {
      throw new Error('empty');
    }
    const list = r.timestamp.map((t, i) => ({
      time: t,
      open: Number(q.open?.at(i)?.toFixed(2)),
      high: Number(q.high?.at(i)?.toFixed(2)),
      low: Number(q.low?.at(i)?.toFixed(2)),
      close: Number(q.close?.at(i)?.toFixed(2)),
      volume: q.volume ? (q.volume.at(i) || 0) : 0
    })).filter(c => !isNaN(c.open) && !isNaN(c.close));
    if (!list.length) throw new Error('empty');
    return list;
  },

  async queryYahoo(sym, intv, customRange = null) {
    const queryList = [];

    if (customRange) {
      queryList.push(`interval=${intv}&range=${customRange}`);
    } else if (intv === '1wk') {
      // 避免 Yahoo Finance 在 interval=1wk 搭配 range=max 時將歷史資料自動降頻為月線
      const nowSec = Math.floor(Date.now() / 1000);
      const fifteenYearsAgoSec = nowSec - 15 * 365 * 24 * 60 * 60;
      queryList.push(`interval=1wk&period1=${fifteenYearsAgoSec}&period2=${nowSec}`);
      queryList.push(`interval=1wk&range=10y`);
      queryList.push(`interval=1wk&range=5y`);
    } else {
      const rangeMap = { '60m': '2y', '1d': '2y', '1mo': 'max' };
      const range = rangeMap[intv] || '2y';
      queryList.push(`interval=${intv}&range=${range}`);
    }

    for (const params of queryList) {
      const yUrl = 'https://' + 'query1.finance.yahoo' + `.com/v8/finance/chart/${encodeURIComponent(sym)}?${params}`;
      try {
        const res = await fetch(this.worker + encodeURIComponent(yUrl));
        if (res.ok) {
          const parsed = this.parseYahoo(await res.text());
          if (parsed && parsed.length) return parsed;
        }
      } catch (e) {}
    }
    return null;
  },

  async fetchCandles(rawSym, intv, isIncremental = false) {
    if (rawSym.endsWith('USDT')) {
      const bMap = { '60m': '1h', '1d': '1d', '1wk': '1w', '1mo': '1M' };
      const limit = isIncremental ? 5 : 1000;
      const res = await fetch('https://' + 'api.binance' + `.com/api/v3/klines?symbol=${rawSym}&interval=${bMap[intv] || '1d'}&limit=${limit}`);
      return {
        sym: rawSym,
        data: (await res.json()).map(d => ({
          time: Number(d.at(0)) / 1000,
          open: Number(d.at(1)),
          high: Number(d.at(2)),
          low: Number(d.at(3)),
          close: Number(d.at(4)),
          volume: Number(d.at(5))
        }))
      };
    }

    const candidates = /^[0-9]{4,6}[A-Z]?$/.test(rawSym)
      ? Array.of(`${rawSym}.TW`, `${rawSym}.TWO`)
      : Array.of(rawSym);
    const quickRange = isIncremental ? (intv === '60m' ? '5d' : '1mo') : null;

    for (const cSym of candidates) {
      const data = await this.queryYahoo(cSym, intv, quickRange);
      if (data) return { sym: cSym, data };
    }
    throw new Error(`查無 ${rawSym} 或連線逾時`);
  },

  computeIndicators(candles) {
    const maPeriods = Array.of(3, 6, 18, 60, 120, 240);
    const volPeriods = Array.of(5, 10);
    const maSeries = Object.fromEntries(maPeriods.map(p => Array.of(p, [])));
    const volMaSeries = Object.fromEntries(volPeriods.map(p => Array.of(p, [])));
    const bbUpper = [], bbMid = [], bbLower = [];
    const byTime = new Map();

    const prefixClose = Array.of(0);
    const prefixVol = Array.of(0);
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
