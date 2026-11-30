const statusBadge = document.getElementById('status-badge');
const loadAny = (urls, name) => new Promise(async (resolve, reject) => {
  for (const src of urls) {
    try {
      await new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = src;
        s.onload = res;
        s.onerror = rej;
        document.head.appendChild(s);
      });
      return resolve();
    } catch (e) {}
  }
  reject(new Error(`${name} 失敗`));
});

(async () => {
  try {
    const jsd = 'https://' + 'cdn.jsdelivr' + '.net', gst = 'https://' + 'www.gstatic' + '.com';
    await loadAny([jsd + '/npm/lightweight-charts@4.2.0/dist/lightweight-charts.standalone.production.js', 'https://' + 'unpkg' + '.com/lightweight-charts@4.2.0/dist/lightweight-charts.standalone.production.js'], '圖表');
    await loadAny([gst + '/firebasejs/10.12.2/firebase-app-compat.js', jsd + '/npm/firebase@10.12.2/firebase-app-compat.js'], 'Firebase');
    await loadAny([gst + '/firebasejs/10.12.2/firebase-firestore-compat.js', jsd + '/npm/firebase@10.12.2/firebase-firestore-compat.js'], 'Firestore');
    initApp();
  } catch (e) {
    statusBadge.style.color = '#ef5350';
    statusBadge.textContent = `❌ ${e.message}`;
  }
})();

function initApp() {
  firebase.initializeApp({
    apiKey: "AIzaSyCuVx7WNM4P6FA38p7iWHDnY4s1lz7lnRI",
    authDomain: "my-trading-chart" + ".firebaseapp.com",
    projectId: "my-trading-chart",
    storageBucket: "my-trading-chart" + ".firebasestorage.app",
    messagingSenderId: "465125050422",
    appId: "1:465125050422:web:4c2b050ab549c675767097"
  });
  const db = firebase.firestore();
  const chartsWrapper = document.getElementById('charts-wrapper');
  const chartContainer = document.getElementById('chart-container');
  const volumeContainer = document.getElementById('volume-container');
  const subIndicatorContainer = document.getElementById('sub-indicator-container');
  const resizerMainVol = document.getElementById('resizer-main-vol');
  const resizerVolSub = document.getElementById('resizer-vol-sub');
  const drawCanvas = document.getElementById('draw-canvas');
  const drawCtx = drawCanvas.getContext('2d');
  const ohlcLegend = document.getElementById('ohlc-legend');
  const volLegend = document.getElementById('vol-legend');
  const subLegend = document.getElementById('sub-legend');
  const symbolSelect = document.getElementById('symbol-select');
  const intervalSelect = document.getElementById('interval-select'), customInput = document.getElementById('custom-symbol'), searchBtn = document.getElementById('search-btn');
  const favBtn = document.getElementById('fav-btn'), manageFavBtn = document.getElementById('manage-fav-btn');
  const watchlistBackdrop = document.getElementById('watchlist-modal-backdrop');
  const watchlistModal = document.getElementById('watchlist-modal');
  const closeWlBtn = document.getElementById('close-wl-btn');
  const wlNewGroupInput = document.getElementById('wl-new-group-input');
  const wlAddGroupBtn = document.getElementById('wl-add-group-btn');
  const wlAddSymInput = document.getElementById('wl-add-sym-input');
  const wlLookupNameBtn = document.getElementById('wl-lookup-name-btn');
  const wlAddNameInput = document.getElementById('wl-add-name-input');
  const wlTargetGroupSelect = document.getElementById('wl-target-group-select');
  const wlAddItemBtn = document.getElementById('wl-add-item-btn');
  const wlLookupHint = document.getElementById('wl-lookup-hint');
  const wlGroupsContainer = document.getElementById('watchlist-groups-container');

  // ===== 動態建立「群組快速切換列」 =====
  let groupSwitcherStyleEl = document.getElementById('group-switcher-style');
  if (!groupSwitcherStyleEl) {
    groupSwitcherStyleEl = document.createElement('style');
    groupSwitcherStyleEl.id = 'group-switcher-style';
    groupSwitcherStyleEl.textContent = `
      #group-switcher-bar {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 6px 10px;
        background: #171c28;
        border-bottom: 1px solid #2a2e39;
        font-size: 12px;
        z-index: 20;
        flex-wrap: nowrap;
        overflow-x: auto;
        overflow-y: hidden;
        scrollbar-width: thin;
        scrollbar-color: #4b556e #171c28;
      }
      #group-switcher-bar::-webkit-scrollbar { height: 7px; }
      #group-switcher-bar::-webkit-scrollbar-track { background: #171c28; }
      #group-switcher-bar::-webkit-scrollbar-thumb { background: #4b556e; border-radius: 4px; }
      #group-switcher-bar::-webkit-scrollbar-thumb:hover { background: #637091; }
      #group-switcher-bar .gs-label {
        color: #9598a1;
        font-weight: 600;
        flex: 0 0 auto;
        white-space: nowrap;
      }
      #group-switcher-bar .gs-btn {
        flex: 0 0 auto;
        white-space: nowrap;
        border-radius: 5px;
        padding: 4px 9px;
        font-size: 12px;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      @media (max-width: 768px) {
        #group-switcher-bar {
          padding: 5px 8px;
          gap: 5px;
          font-size: 11px;
          -webkit-overflow-scrolling: touch;
          scrollbar-width: none;
        }
        #group-switcher-bar::-webkit-scrollbar { display: none; height: 0; }
        #group-switcher-bar .gs-btn { padding: 4px 8px; font-size: 11px; }
      }
    `;
    document.head.appendChild(groupSwitcherStyleEl);
  }

  let groupSwitcherBar = document.getElementById('group-switcher-bar');
  if (!groupSwitcherBar && chartsWrapper) {
    groupSwitcherBar = document.createElement('div');
    groupSwitcherBar.id = 'group-switcher-bar';
    chartsWrapper.parentElement?.insertBefore(groupSwitcherBar, chartsWrapper);
  }

  let wlInsertAfterSelect = document.getElementById('wl-insert-after-select');
  let wlCancelInsertBtn = document.getElementById('wl-cancel-insert-btn');
  let pendingInsertAfterIndex = null;

  if (!wlInsertAfterSelect && wlTargetGroupSelect && wlTargetGroupSelect.parentElement) {
    wlInsertAfterSelect = document.createElement('select');
    wlInsertAfterSelect.id = 'wl-insert-after-select';
    wlInsertAfterSelect.title = '選擇插入位置';
    Object.assign(wlInsertAfterSelect.style, {
      background: '#131722',
      color: '#e0e3eb',
      border: '1px solid #363c4e',
      borderRadius: '6px',
      padding: '6px 8px',
      fontSize: '12px',
      maxWidth: '210px'
    });
    wlTargetGroupSelect.insertAdjacentElement('afterend', wlInsertAfterSelect);
  }

  if (!wlCancelInsertBtn && wlAddItemBtn && wlAddItemBtn.parentElement) {
    wlCancelInsertBtn = document.createElement('button');
    wlCancelInsertBtn.id = 'wl-cancel-insert-btn';
    wlCancelInsertBtn.type = 'button';
    wlCancelInsertBtn.textContent = '取消插入';
    wlCancelInsertBtn.style.display = 'none';
    Object.assign(wlCancelInsertBtn.style, {
      background: '#2b303c',
      color: '#cfd8dc',
      border: '1px solid #454d63',
      borderRadius: '6px',
      padding: '6px 10px',
      fontSize: '12px',
      cursor: 'pointer'
    });
    wlAddItemBtn.insertAdjacentElement('afterend', wlCancelInsertBtn);
  }

  const colorSelect = document.getElementById('color-select'), customColorInput = document.getElementById('custom-color');
  const lineWidthSelect = document.getElementById('line-width-select');
  const drawToolSelect = document.getElementById('draw-tool-select'), drawBtn = document.getElementById('draw-btn');
  const rectRatiosInput = document.getElementById('rect-ratios');
  const deleteSelectedBtn = document.getElementById('delete-selected-btn'), manageListBtn = document.getElementById('manage-list-btn'), clearBtn = document.getElementById('clear-lines-btn');
  const drawingsPanel = document.getElementById('drawings-panel'), closePanelBtn = document.getElementById('close-panel-btn');
  const drawingsListEl = document.getElementById('drawings-list'), delCheckedBtn = document.getElementById('del-checked-btn');
  const toggleMa = document.getElementById('toggle-ma'), toggleBb = document.getElementById('toggle-bb'), toggleDeduct = document.getElementById('toggle-deduct');
  const textModalBackdrop = document.getElementById('text-modal-backdrop');
  const textModalTitle = document.getElementById('text-modal-title');
  const noteTextarea = document.getElementById('note-textarea');
  const noteCancelBtn = document.getElementById('note-cancel-btn');
  const noteConfirmBtn = document.getElementById('note-confirm-btn');

  let callLabelBtn = document.getElementById('call-label-btn');
  if (!callLabelBtn && delCheckedBtn && delCheckedBtn.parentElement) {
    callLabelBtn = document.createElement('button');
    callLabelBtn.id = 'call-label-btn';
    callLabelBtn.type = 'button';
    callLabelBtn.textContent = '🏷️ 呼叫標籤/數值';
    callLabelBtn.title = '針對目前選取的線圖或四方形倍數線個別呼叫/切換顯示數值或標籤';
    Object.assign(callLabelBtn.style, {
      fontSize: '12px',
      background: '#26324d',
      color: '#ffeb3b',
      border: '1px solid #3f527d',
      borderRadius: '4px',
      padding: '3px 7px',
      cursor: 'pointer'
    });
    delCheckedBtn.insertAdjacentElement('afterend', callLabelBtn);
  }

  let resetViewBtn = document.getElementById('reset-view-btn');
  const restoreLabelsBtn = document.getElementById('restore-labels-btn');
  if (!resetViewBtn && chartsWrapper) {
    resetViewBtn = document.createElement('button');
    resetViewBtn.id = 'reset-view-btn';
    resetViewBtn.type = 'button';
    resetViewBtn.textContent = '↺ 標準視角';
    resetViewBtn.title = '一鍵回到標準位置與大小';
    Object.assign(resetViewBtn.style, {
      position: 'fixed',
      right: '88px',
      bottom: '34px',
      zIndex: '35',
      background: 'rgba(26, 31, 46, 0.92)',
      color: '#e0e3eb',
      border: '1px solid #363c4e',
      borderRadius: '6px',
      padding: '5px 10px',
      fontSize: '12px',
      fontWeight: '600',
      cursor: 'pointer',
      boxShadow: '0 2px 8px rgba(0,0,0,0.35)'
    });
    document.body.appendChild(resetViewBtn);
  }

  let mobileCycleBar = document.getElementById('mobile-cycle-bar');
  let prevStockBtn = document.getElementById('mobile-prev-stock-btn');
  let nextStockBtn = document.getElementById('mobile-next-stock-btn');
  if (!mobileCycleBar) {
    mobileCycleBar = document.createElement('div');
    mobileCycleBar.id = 'mobile-cycle-bar';
    Object.assign(mobileCycleBar.style, {
      position: 'fixed',
      left: '12px',
      bottom: '34px',
      zIndex: '36',
      display: 'none',
      gap: '6px',
      alignItems: 'center'
    });

    const cycleBtnStyle = {
      background: 'rgba(26, 31, 46, 0.94)',
      color: '#e0e3eb',
      border: '1px solid #3c455c',
      borderRadius: '6px',
      padding: '6px 10px',
      fontSize: '12px',
      fontWeight: '700',
      cursor: 'pointer',
      boxShadow: '0 2px 8px rgba(0,0,0,0.4)',
      lineHeight: '1.2',
      touchAction: 'manipulation'
    };

    prevStockBtn = document.createElement('button');
    prevStockBtn.id = 'mobile-prev-stock-btn';
    prevStockBtn.type = 'button';
    prevStockBtn.textContent = '↑ 上一檔';
    prevStockBtn.title = '上一檔股票或指數（目前群組內）';
    Object.assign(prevStockBtn.style, cycleBtnStyle);

    nextStockBtn = document.createElement('button');
    nextStockBtn.id = 'mobile-next-stock-btn';
    nextStockBtn.type = 'button';
    nextStockBtn.textContent = '↓ 下一檔';
    nextStockBtn.title = '下一檔股票或指數（目前群組內）';
    Object.assign(nextStockBtn.style, cycleBtnStyle);

    mobileCycleBar.append(prevStockBtn, nextStockBtn);
    document.body.appendChild(mobileCycleBar);
  }

  // ===== K 棒顏色規則：收 > 開 紅、收 < 開 綠、收 = 開 白 =====
  const COLOR_UP = '#ef5350';
  const COLOR_DOWN = '#26a69a';
  const COLOR_FLAT = '#ffffff';

  function getCandleColor(bar) {
    if (!bar) return COLOR_FLAT;
    if (bar.close > bar.open) return COLOR_UP;
    if (bar.close < bar.open) return COLOR_DOWN;
    return COLOR_FLAT;
  }

  function getVolColor(bar) {
    if (!bar) return 'rgba(255, 255, 255, 0.85)';
    if (bar.close > bar.open) return 'rgba(239, 83, 80, 0.85)';
    if (bar.close < bar.open) return 'rgba(38, 166, 154, 0.85)';
    return 'rgba(255, 255, 255, 0.85)';
  }

  // ===== 日期格式化：游標與資訊列維持 yyyy/mm/dd；垂直線最下方附圖日期顯示 mm/dd =====
  function formatYmd(timestampSec) {
    const d = new Date(timestampSec * 1000);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}/${mm}/${dd}`;
  }

  function formatMmDd(timestampSec) {
    const d = new Date(timestampSec * 1000);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${mm}/${dd}`;
  }

  function formatAxisTick(time) {
    if (typeof time === 'number') {
      if (currentInterval === '1mo') {
        const d = new Date(time * 1000);
        return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}`;
      }
      return formatYmd(time);
    }
    if (time && typeof time === 'object' && 'year' in time) {
      const mm = String(time.month).padStart(2, '0');
      if (currentInterval === '1mo') return `${time.year}/${mm}`;
      const dd = String(time.day).padStart(2, '0');
      return `${time.year}/${mm}/${dd}`;
    }
    return String(time ?? '');
  }

  function formatVlineBottomDate(pt) {
    let ts = pt?.time;
    if ((ts == null || Number.isNaN(Number(ts))) && pt?.logical != null && lastCandles.length) {
      const idx = Math.max(0, Math.min(lastCandles.length - 1, Math.round(pt.logical)));
      ts = lastCandles[idx]?.time;
    }
    if (ts == null || Number.isNaN(Number(ts))) return '';
    if (currentInterval === '1mo') {
      const d = new Date(Number(ts) * 1000);
      return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}`;
    }
    return formatMmDd(Number(ts));
  }

  const TF_ORDER = ['1mo', '1wk', '1d', '60m'];
  const TF_NAMES = {
    '1mo': '月線',
    '1wk': '週線',
    '1d': '日線',
    '60m': '60分線'
  };

  const getDrawDocRef = (sym = currentSymbol, intv = currentInterval) =>
    db.collection('chart_drawings').doc(`${encodeURIComponent(sym)}__${intv}`);

  const normalizeRawDrawings = (data, intv) => {
    const rawLines = Array.isArray(data?.lines) ? data.lines : [];
    const rawShapes = Array.isArray(data?.shapes) ? data.shapes : [];
    const lines = rawLines.filter(item => !item.interval || item.interval === intv);
    const shapes = rawShapes.filter(item => !item.interval || item.interval === intv);
    const markerLabels = (data?.markerLabels && typeof data.markerLabels === 'object')
      ? JSON.parse(JSON.stringify(data.markerLabels))
      : {};
    return { lines, shapes, markerLabels };
  };

  function createSolidPriceLine(item, isHighlighted = false) {
    const baseWidth = Number(item.lineWidth) || 2;
    return candleSeries.createPriceLine({
      price: item.price,
      color: item.color || '#2962ff',
      lineWidth: isHighlighted ? Math.min(4, baseWidth + 1.5) : Math.min(4, baseWidth),
      lineStyle: LightweightCharts.LineStyle.Solid,
      axisLabelVisible: true,
      title: isHighlighted ? '★已選取' : '雲端線'
    });
  }

  let undoStack = [];
  let markerLabelsState = {};
  let lastRenderedMarkerRects = { high: null, low: null, current: null };

  function getDefaultMarkerLabels() {
    return {
      high: { hidden: false, pos: null },
      low: { hidden: false, pos: null },
      current: { hidden: false, pos: null }
    };
  }

  function getMarkerCfg(key) {
    const def = getDefaultMarkerLabels()[key];
    const cur = markerLabelsState?.[key] || {};
    return {
      hidden: Boolean(cur.hidden),
      pos: cur.pos && cur.pos.price != null ? { ...cur.pos } : null,
      ...def,
      ...(cur.hidden !== undefined ? { hidden: Boolean(cur.hidden) } : {}),
      ...(cur.pos && cur.pos.price != null ? { pos: { ...cur.pos } } : {})
    };
  }

  function captureSnapshot() {
    return {
      lines: JSON.parse(JSON.stringify(cloudLines)),
      shapes: JSON.parse(JSON.stringify(cloudShapes)),
      markerLabels: JSON.parse(JSON.stringify(markerLabelsState || {}))
    };
  }

  function pushUndoSnapshot() {
    undoStack.push(captureSnapshot());
    if (undoStack.length > 30) undoStack.shift();
  }

  async function persistCurrentDrawingsAndLabels() {
    const docRef = getDrawDocRef(currentSymbol, currentInterval);
    await docRef.set({
      interval: currentInterval,
      lines: cloudLines,
      shapes: cloudShapes,
      markerLabels: markerLabelsState
    }, { merge: true });
  }

  async function undoLastAction() {
    if (!undoStack.length) {
      statusBadge.style.color = '#90caf9';
      statusBadge.textContent = 'ℹ️ 目前沒有可回復的操作紀錄';
      return;
    }
    const snap = undoStack.pop();
    cloudLines = JSON.parse(JSON.stringify(snap.lines || []));
    cloudShapes = JSON.parse(JSON.stringify(snap.shapes || []));
    markerLabelsState = JSON.parse(JSON.stringify(snap.markerLabels || {}));
    selectedTarget = null;
    hoveredTarget = null;
    mobileArmedTarget = null;
    deleteSelectedBtn.disabled = true;

    priceLines.forEach(l => candleSeries.removePriceLine(l));
    priceLines = [];
    cloudLines.forEach(item => priceLines.push(createSolidPriceLine(item, false)));
    syncPriceLinesStyle();
    renderDrawings();
    renderDrawingsList();
    updateStatusText();
    await persistCurrentDrawingsAndLabels();
    statusBadge.style.color = '#90caf9';
    statusBadge.textContent = '↩️ 已回復上一步操作';
  }

  async function restoreAllPriceLabelsAndParts() {
    pushUndoSnapshot();
    markerLabelsState = getDefaultMarkerLabels();
    cloudShapes = cloudShapes.map(s => {
      const copy = JSON.parse(JSON.stringify(s));
      copy.interval = currentInterval;
      delete copy.p1LabelPos;
      delete copy.p2LabelPos;
      delete copy.labelPos;
      delete copy.midPricePos;
      if (copy.type === 'trend' || copy.type === 'ray' || copy.type === 'rect' || copy.type === 'measure') {
        copy.p1LabelHidden = true;
        copy.p2LabelHidden = true;
      }
      if (copy.type === 'measure') {
        copy.labelHidden = true;
      }
      if (copy.type === 'box') {
        copy.showMidLine = true;
      }
      if (copy.type === 'rect') {
        ensureRectRatioConfigs(copy);
        copy.ratioConfigs.forEach(cfg => {
          cfg.showLine = true;
          cfg.showLabel = false;
          cfg.labelPos = null;
        });
      }
      return copy;
    });
    selectedTarget = null;
    hoveredTarget = null;
    mobileArmedTarget = null;
    deleteSelectedBtn.disabled = true;
    renderDrawings();
    renderDrawingsList();
    updateStatusText();
    await persistCurrentDrawingsAndLabels();
    statusBadge.style.color = '#ffeb3b';
    statusBadge.textContent = '🏷️ 已回復主圖高低/現價標籤，線圖數值維持待個別呼叫狀態';
  }

  async function callOrToggleSelectedLabels(target = selectedTarget) {
    if (!target || target.kind !== 'shape') {
      statusBadge.style.color = '#ffeb3b';
      statusBadge.textContent = 'ℹ️ 請先點選線圖、量測線、四方形或清單項目，再按「呼叫標籤/數值」';
      return;
    }
    const shape = cloudShapes[target.index];
    if (!shape) return;

    if (shape.type === 'textBox' || shape.type === 'vline' || shape.type === 'ellipse') {
      statusBadge.style.color = '#90caf9';
      statusBadge.textContent = `ℹ️ ${SHAPE_LABELS[shape.type] || shape.type} 無數值標籤可呼叫`;
      return;
    }

    pushUndoSnapshot();
    const copy = JSON.parse(JSON.stringify(shape));
    copy.interval = currentInterval;

    if (copy.type === 'rect') {
      ensureRectRatioConfigs(copy);
      if (target.subPart === 'ratioLine' || target.subPart === 'ratioLabel') {
        const cfg = copy.ratioConfigs[target.ratioIdx];
        if (cfg) {
          cfg.showLine = true;
          cfg.showLabel = !cfg.showLabel;
        }
      } else if (target.subPart === 'p1Label') {
        copy.p1LabelHidden = !copy.p1LabelHidden;
      } else if (target.subPart === 'p2Label') {
        copy.p2LabelHidden = !copy.p2LabelHidden;
      } else {
        const anyLabelShown = copy.ratioConfigs.some(c => c.showLabel !== false) || !copy.p1LabelHidden || !copy.p2LabelHidden;
        const nextShow = !anyLabelShown;
        copy.ratioConfigs.forEach(c => {
          c.showLine = true;
          c.showLabel = nextShow;
        });
        copy.p1LabelHidden = !nextShow;
        copy.p2LabelHidden = !nextShow;
      }
    } else if (copy.type === 'trend' || copy.type === 'ray') {
      if (target.subPart === 'p1Label') {
        copy.p1LabelHidden = !copy.p1LabelHidden;
      } else if (target.subPart === 'p2Label') {
        copy.p2LabelHidden = !copy.p2LabelHidden;
      } else {
        const anyShown = !copy.p1LabelHidden || !copy.p2LabelHidden;
        copy.p1LabelHidden = anyShown;
        copy.p2LabelHidden = anyShown;
      }
    } else if (copy.type === 'measure') {
      if (target.subPart === 'p1Label') {
        copy.p1LabelHidden = !copy.p1LabelHidden;
      } else if (target.subPart === 'p2Label') {
        copy.p2LabelHidden = !copy.p2LabelHidden;
      } else if (target.subPart === 'measureLabel') {
        copy.labelHidden = !copy.labelHidden;
      } else {
        const anyShown = !copy.p1LabelHidden || !copy.p2LabelHidden || !copy.labelHidden;
        copy.p1LabelHidden = anyShown;
        copy.p2LabelHidden = anyShown;
        copy.labelHidden = anyShown;
      }
    } else if (copy.type === 'box') {
      copy.showMidLine = true;
      delete copy.midPricePos;
    }

    cloudShapes[target.index] = copy;
    renderDrawings();
    renderDrawingsList();
    updateStatusText();
    await persistCurrentDrawingsAndLabels();
    statusBadge.style.color = '#ffeb3b';
    statusBadge.textContent = '🏷️ 已更新所選線圖的數值/標籤顯示';
  }

  if (callLabelBtn) {
    callLabelBtn.onclick = () => callOrToggleSelectedLabels(selectedTarget);
  }

  // ===== 自訂分類族群管理 =====
  const BUILTIN_GROUP_ID = 'grp_builtin_market';
  const DEFAULT_WATCHLIST_GROUPS = [
    {
      id: 'grp_us_giants',
      name: '🇺🇸 美國巨頭',
      items: [
        { symbol: 'MSFT', label: '微軟 Microsoft' },
        { symbol: 'AAPL', label: '蘋果 Apple' },
        { symbol: 'NVDA', label: '輝達 NVIDIA' },
        { symbol: 'GOOGL', label: 'Google Alphabet' },
        { symbol: 'AMZN', label: '亞馬遜 Amazon' },
        { symbol: 'META', label: 'Meta Platforms' },
        { symbol: 'ORCL', label: '甲骨文 Oracle' },
        { symbol: 'INTC', label: '英特爾 Intel' },
        { symbol: 'TSLA', label: '特斯拉 Tesla' },
        { symbol: 'SPCX', label: 'SpaceX' },
        { symbol: 'TSM', label: '台積電 ADR' },
        { symbol: 'MU', label: '美光 Micron' },
        { symbol: 'AMD', label: '超微 AMD' },
        { symbol: 'ANT', label: 'Anthropic' }
      ]
    }
  ];
  const WL_LOCAL_KEY = 'market_watchlist_groups_v1';
  let watchlistGroups = [];
  let builtinMarketGroup = { id: BUILTIN_GROUP_ID, name: '📊 內建市場標的', isBuiltin: true, items: [] };
  let activeGroupId = null;
  let watchlistInitialized = false;
  let lookupSeq = 0;

  const cloneDefaultWatchlist = () => JSON.parse(JSON.stringify(DEFAULT_WATCHLIST_GROUPS));
  const normalizeSymbolCode = raw => {
    let s = String(raw || '').trim().toUpperCase();
    if (/^\d{4,6}$/.test(s)) s += '.TW';
    return s;
  };

  function buildBuiltinMarketGroup() {
    const items = [];
    const seen = new Set();

    if (symbolSelect) {
      symbolSelect.querySelectorAll('optgroup').forEach(og => {
        if (og.dataset.customWl === '1' || og.id === 'fav-group') return;
        const subCategory = og.label || '市場標的';
        og.querySelectorAll('option').forEach(opt => {
          if (!opt.value) return;
          const sym = normalizeSymbolCode(opt.value);
          if (!sym || seen.has(sym)) return;
          seen.add(sym);
          items.push({ symbol: sym, label: opt.textContent || sym, category: subCategory });
        });
      });

      symbolSelect.querySelectorAll('option').forEach(opt => {
        if (!opt.value) return;
        const parentOg = opt.parentElement?.tagName === 'OPTGROUP' ? opt.parentElement : null;
        if (parentOg?.dataset.customWl === '1' || parentOg?.id === 'fav-group') return;
        const sym = normalizeSymbolCode(opt.value);
        if (!sym || seen.has(sym)) return;
        seen.add(sym);
        items.push({ symbol: sym, label: opt.textContent || sym, category: parentOg?.label || '市場標的' });
      });
    }

    builtinMarketGroup = { id: BUILTIN_GROUP_ID, name: '📊 內建市場標的', isBuiltin: true, items };
  }

  function getAllGroupsIncludingBuiltin() {
    return [builtinMarketGroup, ...watchlistGroups];
  }

  function ensureActiveGroupValid() {
    const allGroups = getAllGroupsIncludingBuiltin();
    if (!activeGroupId || !allGroups.some(g => g.id === activeGroupId)) {
      const matched = findWatchlistItem(currentSymbol);
      activeGroupId = matched ? matched.group.id : BUILTIN_GROUP_ID;
    }
  }

  function renderGroupSwitcherBar() {
    if (!groupSwitcherBar) return;
    ensureActiveGroupValid();
    const allGroups = getAllGroupsIncludingBuiltin();

    groupSwitcherBar.innerHTML = '';
    const titleSpan = document.createElement('span');
    titleSpan.className = 'gs-label';
    titleSpan.textContent = '群組畫面：';
    groupSwitcherBar.appendChild(titleSpan);

    allGroups.forEach(grp => {
      const isActive = grp.id === activeGroupId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gs-btn';
      btn.textContent = `${grp.name} (${(grp.items || []).length})`;
      btn.title = `切換到「${grp.name}」並跳至第 1 檔股票`;
      Object.assign(btn.style, {
        background: isActive ? '#2962ff' : '#222838',
        color: isActive ? '#ffffff' : '#d1d4dc',
        border: isActive ? '1px solid #4d7cff' : '1px solid #363c4e',
        fontWeight: isActive ? '700' : '500'
      });
      btn.onclick = () => switchToGroupFirstStock(grp.id);
      groupSwitcherBar.appendChild(btn);
    });
  }

  function switchToGroupFirstStock(groupId) {
    const allGroups = getAllGroupsIncludingBuiltin();
    const targetGrp = allGroups.find(g => g.id === groupId);
    if (!targetGrp) return;

    activeGroupId = targetGrp.id;
    renderGroupSwitcherBar();

    const firstItem = (targetGrp.items || [])[0];
    if (!firstItem || !firstItem.symbol) {
      statusBadge.style.color = '#ffeb3b';
      statusBadge.textContent = `⚠️ 群組「${targetGrp.name}」目前沒有任何股票`;
      return;
    }

    const firstSym = normalizeSymbolCode(firstItem.symbol);
    statusBadge.style.color = '#90caf9';
    statusBadge.textContent = `📂 群組「${targetGrp.name}」→ 第 1 檔 ${firstItem.label || firstSym} (${firstSym})`;
    switchSymbol(firstSym);
  }

  function syncInsertControls() {
    if (!wlTargetGroupSelect) return;
    const grp = watchlistGroups.find(g => g.id === wlTargetGroupSelect.value) || watchlistGroups[0];
    const items = grp?.items || [];

    if (pendingInsertAfterIndex !== null && (pendingInsertAfterIndex < 0 || pendingInsertAfterIndex >= items.length)) {
      pendingInsertAfterIndex = null;
    }

    if (wlInsertAfterSelect) {
      wlInsertAfterSelect.innerHTML = '';
      const endOpt = document.createElement('option');
      endOpt.value = '';
      endOpt.textContent = `位置：加在最後面（共 ${items.length} 檔）`;
      wlInsertAfterSelect.appendChild(endOpt);

      items.forEach((it, idx) => {
        const opt = document.createElement('option');
        opt.value = String(idx);
        opt.textContent = `插在第 ${idx + 1} 檔「${it.label || it.symbol}」下方`;
        wlInsertAfterSelect.appendChild(opt);
      });

      wlInsertAfterSelect.value = pendingInsertAfterIndex !== null ? String(pendingInsertAfterIndex) : '';
    }

    if (wlCancelInsertBtn) {
      wlCancelInsertBtn.style.display = pendingInsertAfterIndex !== null ? 'inline-block' : 'none';
    }

    if (wlAddItemBtn) {
      if (pendingInsertAfterIndex !== null && items[pendingInsertAfterIndex]) {
        const anchor = items[pendingInsertAfterIndex];
        wlAddItemBtn.textContent = `📥 確認插入「${anchor.label || anchor.symbol}」下方`;
      } else {
        wlAddItemBtn.textContent = '加入自選';
      }
    }
  }

  function startInsertAfterStock(groupId, afterIndex) {
    const grp = watchlistGroups.find(g => g.id === groupId);
    if (!grp || !Array.isArray(grp.items) || !grp.items[afterIndex]) return;
    if (wlTargetGroupSelect) wlTargetGroupSelect.value = grp.id;
    pendingInsertAfterIndex = afterIndex;
    syncInsertControls();
    renderWatchlistManagerModal();
    if (wlLookupHint) {
      const anchor = grp.items[afterIndex];
      wlLookupHint.textContent = `📍 插入模式：將在「${grp.name}」第 ${afterIndex + 1} 檔「${anchor.label || anchor.symbol} (${anchor.symbol})」下方插入股票`;
    }
    if (wlAddSymInput) {
      wlAddSymInput.focus();
      wlAddSymInput.select();
    }
    if (watchlistModal) {
      watchlistModal.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  async function autoPreviewSymbolName(forceRefresh = false) {
    if (!wlAddSymInput || !wlAddNameInput) return '';
    const raw = wlAddSymInput.value.trim();
    if (!raw) {
      if (wlLookupHint) wlLookupHint.textContent = '';
      return '';
    }
    const seq = ++lookupSeq;
    const normSym = normalizeSymbolCode(raw);
    if (forceRefresh) {
      delete window.MarketAPI.nameCache[normSym];
      delete window.MarketAPI.nameCache[raw.toUpperCase()];
    }
    if (wlLookupHint) wlLookupHint.textContent = `⏳ 正在查詢 ${normSym} 名稱...`;

    const foundName = await window.MarketAPI.lookupSymbolName(raw, symbolSelect, favMap);
    if (seq !== lookupSeq) return foundName;

    if (foundName) {
      wlAddNameInput.value = foundName;
      if (wlLookupHint) {
        wlLookupHint.textContent = `✅ 查詢結果：${foundName}（${normSym}）— 不改名可直接按「${wlAddItemBtn?.textContent || '加入自選'}」，或自行修改上方名稱後再加入`;
      }
    } else {
      if (wlLookupHint) {
        wlLookupHint.textContent = `⚠️ 查無「${normSym}」名稱，可手動輸入顯示名稱後再按「${wlAddItemBtn?.textContent || '加入自選'}」`;
      }
    }
    return foundName;
  }

  function getFlatFavMap() {
    const map = {};
    watchlistGroups.forEach(g => {
      (g.items || []).forEach(it => {
        if (it.symbol && !map[it.symbol]) map[it.symbol] = it.label || it.symbol;
      });
    });
    return map;
  }

  function getCurrentGroupCycleSymbols() {
    ensureActiveGroupValid();
    const allGroups = getAllGroupsIncludingBuiltin();
    const activeGrp = allGroups.find(g => g.id === activeGroupId) || builtinMarketGroup;
    const list = [];
    const seen = new Set();

    (activeGrp.items || []).forEach(it => {
      const sym = normalizeSymbolCode(it.symbol);
      if (!sym || seen.has(sym)) return;
      seen.add(sym);
      list.push({ symbol: sym, label: it.label || sym, category: it.category || activeGrp.name });
    });

    return { group: activeGrp, list };
  }

  function cycleTimeframe(delta) {
    let idx = TF_ORDER.indexOf(currentInterval);
    if (idx === -1) idx = 2;
    const nextIdx = Math.max(0, Math.min(TF_ORDER.length - 1, idx + delta));
    const nextTf = TF_ORDER[nextIdx];
    if (nextTf === currentInterval) return;

    currentInterval = nextTf;
    if (intervalSelect) intervalSelect.value = nextTf;

    statusBadge.style.color = '#90caf9';
    statusBadge.textContent = `⏱️ ${currentName} → ${TF_NAMES[nextTf] || nextTf}`;
    switchSymbol(currentSymbol);
  }

  function cycleWatchlistSymbol(delta) {
    const { group: activeGrp, list: cycleList } = getCurrentGroupCycleSymbols();
    if (!cycleList.length) {
      statusBadge.style.color = '#ffeb3b';
      statusBadge.textContent = `⚠️ 群組「${activeGrp.name}」目前沒有可循環切換的股票`;
      return;
    }

    const curNorm = normalizeSymbolCode(currentSymbol);
    let idx = cycleList.findIndex(item => item.symbol === curNorm);
    if (idx === -1) idx = 0;

    const nextIdx = (idx + delta + cycleList.length) % cycleList.length;
    const nextItem = cycleList[nextIdx];
    const dirLabel = delta > 0 ? '下一檔' : '上一檔';

    statusBadge.style.color = '#90caf9';
    statusBadge.textContent = `[${activeGrp.name}] ${dirLabel} [${nextIdx + 1}/${cycleList.length}] ${nextItem.label} (${TF_NAMES[currentInterval] || currentInterval})`;
    switchSymbol(nextItem.symbol);
  }

  if (prevStockBtn) {
    prevStockBtn.onclick = e => {
      e.preventDefault();
      e.stopPropagation();
      cycleWatchlistSymbol(-1);
    };
  }
  if (nextStockBtn) {
    nextStockBtn.onclick = e => {
      e.preventDefault();
      e.stopPropagation();
      cycleWatchlistSymbol(1);
    };
  }

  function findWatchlistItem(symbol, groupId = null) {
    const target = normalizeSymbolCode(symbol);
    for (let gIdx = 0; gIdx < watchlistGroups.length; gIdx++) {
      const grp = watchlistGroups[gIdx];
      if (groupId && grp.id !== groupId) continue;
      const items = grp.items || [];
      const iIdx = items.findIndex(it => normalizeSymbolCode(it.symbol) === target);
      if (iIdx !== -1) return { gIdx, iIdx, group: grp, item: items[iIdx] };
    }
    return null;
  }

  function saveLocalWatchlist() {
    try {
      localStorage.setItem(WL_LOCAL_KEY, JSON.stringify(watchlistGroups));
    } catch (e) {}
  }

  async function saveWatchlistGroups() {
    favMap = getFlatFavMap();
    saveLocalWatchlist();
    renderWatchlistDropdown();
    renderGroupSwitcherBar();
    if (watchlistBackdrop?.classList.contains('open')) {
      renderWatchlistManagerModal();
    }
    try {
      await db.collection('user_settings').doc('watchlist_groups_v1').set({
        groups: watchlistGroups,
        updatedAt: Date.now()
      }, { merge: true });
    } catch (e) {
      console.warn('同步自選分類失敗:', e);
    }
  }

  function updateFavButtonState() {
    if (!favBtn) return;
    const found = findWatchlistItem(currentSymbol);
    if (found) {
      favBtn.classList.add('active');
      favBtn.textContent = '★ 已自選';
    } else {
      favBtn.classList.remove('active');
      favBtn.textContent = '⭐ 自選';
    }
  }

  function renderWatchlistDropdown() {
    const prevVal = symbolSelect.value;
    const legacyFavGroup = document.getElementById('fav-group');
    if (legacyFavGroup) legacyFavGroup.remove();

    symbolSelect.querySelectorAll('optgroup[data-custom-wl="1"]').forEach(el => el.remove());

    const firstGroup = symbolSelect.querySelector('optgroup');
    watchlistGroups.forEach(grp => {
      const og = document.createElement('optgroup');
      og.label = `⭐ ${grp.name}`;
      og.dataset.customWl = '1';
      (grp.items || []).forEach(it => {
        const opt = document.createElement('option');
        opt.value = it.symbol;
        opt.textContent = it.label ? `${it.label} (${it.symbol})` : it.symbol;
        og.appendChild(opt);
      });
      if (firstGroup) symbolSelect.insertBefore(og, firstGroup);
      else symbolSelect.appendChild(og);
    });

    if (prevVal) symbolSelect.value = prevVal;
    updateFavButtonState();
  }

  function renderWatchlistManagerModal() {
    if (!wlGroupsContainer || !wlTargetGroupSelect) return;
    const prevScrollTop = watchlistModal ? watchlistModal.scrollTop : 0;
    const prevTarget = wlTargetGroupSelect.value;
    wlTargetGroupSelect.innerHTML = '';
    watchlistGroups.forEach(grp => {
      const opt = document.createElement('option');
      opt.value = grp.id;
      opt.textContent = grp.name;
      wlTargetGroupSelect.appendChild(opt);
    });
    if (prevTarget && watchlistGroups.some(g => g.id === prevTarget)) {
      wlTargetGroupSelect.value = prevTarget;
    }
    syncInsertControls();

    wlGroupsContainer.innerHTML = '';

    const builtinCard = document.createElement('div');
    builtinCard.className = 'wl-group-card';
    const bHead = document.createElement('div');
    bHead.className = 'wl-group-head';
    const bTitle = document.createElement('div');
    bTitle.className = 'wl-group-title';
    bTitle.textContent = `${builtinMarketGroup.name}（固定內建 · ${(builtinMarketGroup.items || []).length}）`;
    const bSwitchBtn = document.createElement('button');
    bSwitchBtn.className = 'wl-mini-btn';
    bSwitchBtn.textContent = '▶ 切至此群組第1檔';
    bSwitchBtn.onclick = () => {
      watchlistBackdrop.classList.remove('open');
      switchToGroupFirstStock(BUILTIN_GROUP_ID);
    };
    bHead.append(bTitle, bSwitchBtn);
    builtinCard.appendChild(bHead);

    const bItemsWrap = document.createElement('div');
    bItemsWrap.className = 'wl-items';
    (builtinMarketGroup.items || []).forEach((it, iIdx) => {
      const row = document.createElement('div');
      row.className = 'wl-item-row';
      const left = document.createElement('div');
      left.className = 'wl-item-left';
      const badge = document.createElement('span');
      badge.className = 'wl-sym-badge';
      badge.textContent = `${iIdx + 1}. ${it.symbol}`;
      badge.onclick = () => {
        activeGroupId = BUILTIN_GROUP_ID;
        renderGroupSwitcherBar();
        watchlistBackdrop.classList.remove('open');
        switchSymbol(it.symbol);
      };
      const nameSpan = document.createElement('span');
      nameSpan.className = 'wl-name-text';
      nameSpan.textContent = `${it.label || it.symbol}  [${it.category || '市場標的'}]`;
      left.append(badge, nameSpan);
      row.appendChild(left);
      bItemsWrap.appendChild(row);
    });
    builtinCard.appendChild(bItemsWrap);
    wlGroupsContainer.appendChild(builtinCard);

    watchlistGroups.forEach((grp, gIdx) => {
      const card = document.createElement('div');
      card.className = 'wl-group-card';

      const head = document.createElement('div');
      head.className = 'wl-group-head';

      const titleBox = document.createElement('div');
      titleBox.className = 'wl-group-title';
      titleBox.textContent = `${grp.name}（${(grp.items || []).length}）`;

      const actions = document.createElement('div');
      actions.className = 'wl-group-actions';

      const btnSwitchGrp = document.createElement('button');
      btnSwitchGrp.className = 'wl-mini-btn';
      btnSwitchGrp.textContent = '▶ 切至此群組第1檔';
      btnSwitchGrp.onclick = () => {
        watchlistBackdrop.classList.remove('open');
        switchToGroupFirstStock(grp.id);
      };

      const btnUpGrp = document.createElement('button');
      btnUpGrp.className = 'wl-mini-btn';
      btnUpGrp.textContent = '↑ 族群上移';
      btnUpGrp.disabled = gIdx === 0;
      btnUpGrp.onclick = async () => {
        [watchlistGroups[gIdx - 1], watchlistGroups[gIdx]] = [watchlistGroups[gIdx], watchlistGroups[gIdx - 1]];
        await saveWatchlistGroups();
      };

      const btnDownGrp = document.createElement('button');
      btnDownGrp.className = 'wl-mini-btn';
      btnDownGrp.textContent = '↓ 族群下移';
      btnDownGrp.disabled = gIdx === watchlistGroups.length - 1;
      btnDownGrp.onclick = async () => {
        [watchlistGroups[gIdx + 1], watchlistGroups[gIdx]] = [watchlistGroups[gIdx], watchlistGroups[gIdx + 1]];
        await saveWatchlistGroups();
      };

      const btnRenameGrp = document.createElement('button');
      btnRenameGrp.className = 'wl-mini-btn';
      btnRenameGrp.textContent = '✏️ 改族群名';
      btnRenameGrp.onclick = async () => {
        const nextName = prompt('請輸入新的族群名稱：', grp.name);
        if (!nextName || !nextName.trim()) return;
        grp.name = nextName.trim();
        await saveWatchlistGroups();
      };

      const btnDelGrp = document.createElement('button');
      btnDelGrp.className = 'wl-mini-btn danger';
      btnDelGrp.textContent = '🗑️ 刪族群';
      btnDelGrp.onclick = async () => {
        if (!confirm(`確定要刪除整個「${grp.name}」族群及其內部清單嗎？`)) return;
        watchlistGroups.splice(gIdx, 1);
        if (watchlistGroups.length === 0) {
          watchlistGroups.push({ id: 'grp_' + Date.now(), name: '預設自選', items: [] });
        }
        if (activeGroupId === grp.id) activeGroupId = BUILTIN_GROUP_ID;
        pendingInsertAfterIndex = null;
        await saveWatchlistGroups();
      };

      actions.append(btnSwitchGrp, btnUpGrp, btnDownGrp, btnRenameGrp, btnDelGrp);
      head.append(titleBox, actions);
      card.appendChild(head);

      const itemsWrap = document.createElement('div');
      itemsWrap.className = 'wl-items';

      if (!grp.items || grp.items.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'wl-empty-tip';
        empty.textContent = '此族群目前尚無股票，可從上方輸入代號查詢後加入，或由其他族群移動過來。';
        itemsWrap.appendChild(empty);
      } else {
        grp.items.forEach((it, iIdx) => {
          const isAnchor = wlTargetGroupSelect.value === grp.id && pendingInsertAfterIndex === iIdx;
          const row = document.createElement('div');
          row.className = 'wl-item-row';
          if (isAnchor) {
            row.style.outline = '1px solid #ffeb3b';
            row.style.background = 'rgba(255, 235, 59, 0.08)';
          }

          const left = document.createElement('div');
          left.className = 'wl-item-left';

          const badge = document.createElement('span');
          badge.className = 'wl-sym-badge';
          badge.textContent = `${iIdx + 1}. ${it.symbol}`;
          badge.title = '點擊立即切換看盤到此標的';
          badge.onclick = () => {
            activeGroupId = grp.id;
            renderGroupSwitcherBar();
            watchlistBackdrop.classList.remove('open');
            switchSymbol(it.symbol);
          };

          const nameSpan = document.createElement('span');
          nameSpan.className = 'wl-name-text';
          nameSpan.textContent = it.label || it.symbol;
          nameSpan.title = '點擊修改顯示名稱';
          nameSpan.onclick = async () => {
            const nextLabel = prompt(`修改 ${it.symbol} 的顯示名稱：`, it.label || it.symbol);
            if (nextLabel === null) return;
            it.label = nextLabel.trim() || it.symbol;
            if (normalizeSymbolCode(currentSymbol) === normalizeSymbolCode(it.symbol)) {
              currentName = it.label;
              if (lastCandles.length) updateLegends(lastCandles.at(-1));
              updateStatusText();
            }
            await saveWatchlistGroups();
          };

          left.append(badge, nameSpan);

          const btns = document.createElement('div');
          btns.className = 'wl-item-btns';

          const btnInsertBelow = document.createElement('button');
          btnInsertBelow.className = 'wl-mini-btn';
          btnInsertBelow.textContent = isAnchor ? '📍 插入此處下方中' : '＋往下插入';
          btnInsertBelow.title = `在此檔「${it.label || it.symbol}」下方插入新股票`;
          if (isAnchor) {
            btnInsertBelow.style.borderColor = '#ffeb3b';
            btnInsertBelow.style.color = '#ffeb3b';
          }
          btnInsertBelow.onclick = () => startInsertAfterStock(grp.id, iIdx);

          const btnUp = document.createElement('button');
          btnUp.className = 'wl-mini-btn';
          btnUp.textContent = '↑';
          btnUp.title = '上移';
          btnUp.disabled = iIdx === 0;
          btnUp.onclick = async () => {
            [grp.items[iIdx - 1], grp.items[iIdx]] = [grp.items[iIdx], grp.items[iIdx - 1]];
            if (wlTargetGroupSelect.value === grp.id && pendingInsertAfterIndex !== null) {
              if (pendingInsertAfterIndex === iIdx) pendingInsertAfterIndex = iIdx - 1;
              else if (pendingInsertAfterIndex === iIdx - 1) pendingInsertAfterIndex = iIdx;
            }
            await saveWatchlistGroups();
          };

          const btnDown = document.createElement('button');
          btnDown.className = 'wl-mini-btn';
          btnDown.textContent = '↓';
          btnDown.title = '下移';
          btnDown.disabled = iIdx === grp.items.length - 1;
          btnDown.onclick = async () => {
            [grp.items[iIdx + 1], grp.items[iIdx]] = [grp.items[iIdx], grp.items[iIdx + 1]];
            if (wlTargetGroupSelect.value === grp.id && pendingInsertAfterIndex !== null) {
              if (pendingInsertAfterIndex === iIdx) pendingInsertAfterIndex = iIdx + 1;
              else if (pendingInsertAfterIndex === iIdx + 1) pendingInsertAfterIndex = iIdx;
            }
            await saveWatchlistGroups();
          };

          const btnRename = document.createElement('button');
          btnRename.className = 'wl-mini-btn';
          btnRename.textContent = '改名';
          btnRename.onclick = async () => {
            const nextLabel = prompt(`修改 ${it.symbol} 的顯示名稱：`, it.label || it.symbol);
            if (nextLabel === null) return;
            it.label = nextLabel.trim() || it.symbol;
            if (normalizeSymbolCode(currentSymbol) === normalizeSymbolCode(it.symbol)) {
              currentName = it.label;
              if (lastCandles.length) updateLegends(lastCandles.at(-1));
              updateStatusText();
            }
            await saveWatchlistGroups();
          };

          if (watchlistGroups.length > 1) {
            const moveSelect = document.createElement('select');
            moveSelect.className = 'wl-mini-btn';
            moveSelect.title = '移動到其他族群';
            watchlistGroups.forEach(targetG => {
              const opt = document.createElement('option');
              opt.value = targetG.id;
              opt.textContent = targetG.id === grp.id ? `移至...` : `→ ${targetG.name}`;
              if (targetG.id === grp.id) opt.selected = true;
              moveSelect.appendChild(opt);
            });
            moveSelect.onchange = async () => {
              const destId = moveSelect.value;
              if (!destId || destId === grp.id) return;
              const destGrp = watchlistGroups.find(x => x.id === destId);
              if (!destGrp) return;
              const [moved] = grp.items.splice(iIdx, 1);
              destGrp.items = destGrp.items || [];
              if (!destGrp.items.some(x => normalizeSymbolCode(x.symbol) === normalizeSymbolCode(moved.symbol))) {
                destGrp.items.push(moved);
              }
              if (wlTargetGroupSelect.value === grp.id) pendingInsertAfterIndex = null;
              await saveWatchlistGroups();
            };
            btns.appendChild(moveSelect);
          }

          const btnDel = document.createElement('button');
          btnDel.className = 'wl-mini-btn danger';
          btnDel.textContent = '刪除';
          btnDel.onclick = async () => {
            grp.items.splice(iIdx, 1);
            if (wlTargetGroupSelect.value === grp.id && pendingInsertAfterIndex !== null) {
              if (pendingInsertAfterIndex === iIdx) pendingInsertAfterIndex = null;
              else if (pendingInsertAfterIndex > iIdx) pendingInsertAfterIndex -= 1;
            }
            await saveWatchlistGroups();
          };

          btns.append(btnInsertBelow, btnUp, btnDown, btnRename, btnDel);
          row.append(left, btns);
          itemsWrap.appendChild(row);
        });
      }

      card.appendChild(itemsWrap);
      wlGroupsContainer.appendChild(card);
    });

    if (watchlistModal) {
      watchlistModal.scrollTop = prevScrollTop;
    }
  }

  async function initWatchlistGroups() {
    if (watchlistInitialized) return;
    watchlistInitialized = true;
    buildBuiltinMarketGroup();
    let loadedGroups = null;
    try {
      const snap = await db.collection('user_settings').doc('watchlist_groups_v1').get();
      if (snap.exists && Array.isArray(snap.data()?.groups)) {
        loadedGroups = snap.data().groups;
      }
    } catch (e) {}

    if (!loadedGroups) {
      try {
        const rawLocal = localStorage.getItem(WL_LOCAL_KEY);
        if (rawLocal) {
          const parsed = JSON.parse(rawLocal);
          if (Array.isArray(parsed)) loadedGroups = parsed;
        }
      } catch (e) {}
    }

    if (!loadedGroups || loadedGroups.length === 0) {
      try {
        const legacySnap = await db.collection('user_settings').doc('favorites').get();
        const legacyFavs = legacySnap.exists && legacySnap.data()?.items ? legacySnap.data().items : {};
        const entries = Object.entries(legacyFavs);
        if (entries.length > 0) {
          loadedGroups = [{
            id: 'grp_default',
            name: '我的自選',
            items: entries.map(([sym, lbl]) => ({ symbol: sym, label: lbl || sym }))
          }];
        }
      } catch (e) {}
    }

    watchlistGroups = (loadedGroups && loadedGroups.length > 0) ? loadedGroups : cloneDefaultWatchlist();
    favMap = getFlatFavMap();
    saveLocalWatchlist();
    renderWatchlistDropdown();
    renderGroupSwitcherBar();
  }

  wlNewGroupInput.onkeydown = e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      wlAddGroupBtn.click();
    }
  };

  wlAddGroupBtn.onclick = async () => {
    const name = (wlNewGroupInput.value || '').trim();
    if (!name) return;
    const newGrp = { id: 'grp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), name, items: [] };
    watchlistGroups.push(newGrp);
    wlNewGroupInput.value = '';
    wlTargetGroupSelect.value = newGrp.id;
    pendingInsertAfterIndex = null;
    await saveWatchlistGroups();
  };

  if (wlTargetGroupSelect) {
    wlTargetGroupSelect.onchange = () => {
      pendingInsertAfterIndex = null;
      syncInsertControls();
      renderWatchlistManagerModal();
    };
  }

  if (wlInsertAfterSelect) {
    wlInsertAfterSelect.onchange = () => {
      const val = wlInsertAfterSelect.value;
      pendingInsertAfterIndex = val === '' ? null : Number(val);
      syncInsertControls();
      renderWatchlistManagerModal();
    };
  }

  if (wlCancelInsertBtn) {
    wlCancelInsertBtn.onclick = () => {
      pendingInsertAfterIndex = null;
      syncInsertControls();
      renderWatchlistManagerModal();
      if (wlLookupHint) wlLookupHint.textContent = '已取消插入位置指定，將加在族群最後面。';
    };
  }

  let autoLookupTimer = null;
  wlAddSymInput.oninput = () => {
    clearTimeout(autoLookupTimer);
    const raw = wlAddSymInput.value.trim();
    if (!raw) {
      wlAddNameInput.value = '';
      if (wlLookupHint) wlLookupHint.textContent = '';
      return;
    }
    autoLookupTimer = setTimeout(() => {
      autoPreviewSymbolName(false);
    }, 280);
  };

  wlAddSymInput.onkeydown = e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      clearTimeout(autoLookupTimer);
      wlAddItemBtn.click();
    }
  };

  wlAddNameInput.onkeydown = e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      wlAddItemBtn.click();
    }
  };

  wlLookupNameBtn.onclick = async () => {
    clearTimeout(autoLookupTimer);
    await autoPreviewSymbolName(true);
  };

  wlAddItemBtn.onclick = async () => {
    clearTimeout(autoLookupTimer);
    const rawSym = (wlAddSymInput.value || '').trim();
    if (!rawSym) return;
    const sym = normalizeSymbolCode(rawSym);
    const grpId = wlTargetGroupSelect.value || watchlistGroups[0]?.id;
    const grp = watchlistGroups.find(g => g.id === grpId);
    if (!grp) return;

    let label = (wlAddNameInput.value || '').trim();
    if (!label) {
      label = (await autoPreviewSymbolName(false)) || sym;
    }

    grp.items = grp.items || [];
    const existingIdx = grp.items.findIndex(x => normalizeSymbolCode(x.symbol) === sym);

    if (existingIdx !== -1) {
      grp.items[existingIdx].label = label;
      if (pendingInsertAfterIndex !== null && pendingInsertAfterIndex !== existingIdx) {
        const [moved] = grp.items.splice(existingIdx, 1);
        let insertAt = pendingInsertAfterIndex + 1;
        if (existingIdx < insertAt) insertAt -= 1;
        insertAt = Math.max(0, Math.min(grp.items.length, insertAt));
        grp.items.splice(insertAt, 0, moved);
      }
      if (wlLookupHint) wlLookupHint.textContent = `ℹ️ ${sym} 已更新名稱為「${label}」`;
    } else {
      const newItem = { symbol: sym, label };
      if (pendingInsertAfterIndex !== null && pendingInsertAfterIndex >= 0 && pendingInsertAfterIndex < grp.items.length) {
        const insertAt = pendingInsertAfterIndex + 1;
        grp.items.splice(insertAt, 0, newItem);
        if (wlLookupHint) wlLookupHint.textContent = `✅ 已於第 ${insertAt + 1} 筆插入 ${label} (${sym})`;
      } else {
        grp.items.push(newItem);
        if (wlLookupHint) wlLookupHint.textContent = `✅ 已加入 ${label} (${sym}) 至「${grp.name}」`;
      }
    }

    pendingInsertAfterIndex = null;
    wlAddSymInput.value = '';
    wlAddNameInput.value = '';
    await saveWatchlistGroups();
  };

  manageFavBtn.onclick = async () => {
    await initWatchlistGroups();
    renderWatchlistManagerModal();
    watchlistBackdrop.classList.add('open');
  };

  closeWlBtn.onclick = () => watchlistBackdrop.classList.remove('open');
  watchlistBackdrop.onclick = e => {
    if (e.target === watchlistBackdrop) watchlistBackdrop.classList.remove('open');
  };

  favBtn.onclick = async () => {
    await initWatchlistGroups();
    const normSym = normalizeSymbolCode(currentSymbol);
    const existing = findWatchlistItem(normSym);
    if (existing) {
      existing.group.items.splice(existing.iIdx, 1);
      await saveWatchlistGroups();
      statusBadge.style.color = '#ffeb3b';
      statusBadge.textContent = `☆ 已從「${existing.group.name}」移除 ${currentName}`;
    } else {
      const targetGrp = watchlistGroups.find(g => g.id === activeGroupId) || watchlistGroups[0];
      if (!targetGrp) return;
      targetGrp.items = targetGrp.items || [];
      const foundLabel = currentName && currentName !== normSym
        ? currentName
        : (await window.MarketAPI.lookupSymbolName(normSym, symbolSelect, favMap)) || normSym;
      targetGrp.items.push({ symbol: normSym, label: foundLabel });
      await saveWatchlistGroups();
      statusBadge.style.color = '#ffeb3b';
      statusBadge.textContent = `★ 已加入「${targetGrp.name}」：${foundLabel}`;
    }
  };

  // ===== 建立主圖、成交量附圖、技術指標附圖 =====
  const createChartOpts = (height, showTimeScale = false) => ({
    width: chartContainer.clientWidth || 800,
    height,
    layout: { background: { type: 'solid', color: '#131722' }, textColor: '#d1d4dc' },
    grid: { vertLines: { color: 'rgba(42, 46, 57, 0.55)' }, horzLines: { color: 'rgba(42, 46, 57, 0.55)' } },
    crosshair: {
      mode: LightweightCharts.CrosshairMode.Normal,
      vertLine: { color: '#758696', width: 1, style: LightweightCharts.LineStyle.Dashed, labelBackgroundColor: '#2a2e39' },
      horzLine: { color: '#758696', width: 1, style: LightweightCharts.LineStyle.Dashed, labelBackgroundColor: '#2a2e39' }
    },
    localization: { timeFormatter: formatAxisTick },
    rightPriceScale: { borderColor: '#2a2e39', minimumWidth: 78 },
    timeScale: {
      borderColor: '#2a2e39',
      visible: showTimeScale,
      timeVisible: true,
      secondsVisible: false,
      tickMarkFormatter: formatAxisTick
    },
    handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
    handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true }
  });

  const mainChart = LightweightCharts.createChart(chartContainer, createChartOpts(chartContainer.clientHeight || 420, false));
  const volumeChart = LightweightCharts.createChart(volumeContainer, createChartOpts(volumeContainer.clientHeight || 115, false));
  const subChart = LightweightCharts.createChart(subIndicatorContainer, createChartOpts(subIndicatorContainer.clientHeight || 135, true));

  const candleSeries = mainChart.addCandlestickSeries({
    upColor: COLOR_UP,
    downColor: COLOR_DOWN,
    borderVisible: false,
    wickUpColor: COLOR_UP,
    wickDownColor: COLOR_DOWN
  });
  const ma5Series = mainChart.addLineSeries({ color: '#ffeb3b', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
  const ma10Series = mainChart.addLineSeries({ color: '#ff5252', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
  const ma20Series = mainChart.addLineSeries({ color: '#e040fb', lineWidth: 1.8, priceLineVisible: false, lastValueVisible: false });
  const ma60Series = mainChart.addLineSeries({ color: '#26a69a', lineWidth: 1.8, priceLineVisible: false, lastValueVisible: false });
  const ma240Series = mainChart.addLineSeries({ color: '#42a5f5', lineWidth: 2, priceLineVisible: false, lastValueVisible: false });
  const bbUpperSeries = mainChart.addLineSeries({ color: 'rgba(255, 183, 77, 0.85)', lineWidth: 1.2, lineStyle: LightweightCharts.LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false });
  const bbMidSeries = mainChart.addLineSeries({ color: 'rgba(255, 183, 77, 0.95)', lineWidth: 1.2, priceLineVisible: false, lastValueVisible: false });
  const bbLowerSeries = mainChart.addLineSeries({ color: 'rgba(255, 183, 77, 0.85)', lineWidth: 1.2, lineStyle: LightweightCharts.LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false });

  const volumeSeries = volumeChart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceLineVisible: false, lastValueVisible: false });
  const subLine1Series = subChart.addLineSeries({ color: '#29b6f6', lineWidth: 1.6, priceLineVisible: false, lastValueVisible: false });
  const subLine2Series = subChart.addLineSeries({ color: '#ffb74d', lineWidth: 1.6, priceLineVisible: false, lastValueVisible: false });
  const subLine3Series = subChart.addLineSeries({ color: '#ce93d8', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
  const subHistSeries = subChart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });

  // ===== 動態建立「附圖指標切換列」與「分頁／單圖模式」 =====
  const subBar = document.createElement('div');
  subBar.style.cssText = 'position:absolute;top:4px;right:86px;z-index:15;display:flex;gap:4px;align-items:center;background:rgba(19,23,34,0.85);padding:2px 6px;border-radius:4px;border:1px solid #2a2e39;';
  const SUB_MODES = [
    { id: 'kd', label: 'KD(9,3,3)' },
    { id: 'macd', label: 'MACD' },
    { id: 'rsi', label: 'RSI(14)' },
    { id: 'vol_ma', label: '量MA5/20' }
  ];
  let currentSubMode = 'kd';
  let isSingleChartMode = false;
  let isSubCollapsed = false;

  const subModeBtns = {};
  SUB_MODES.forEach(m => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = m.label;
    b.style.cssText = 'font-size:11px;padding:1px 6px;border-radius:3px;border:1px solid #363c4e;background:#1e222d;color:#d1d4dc;cursor:pointer;';
    b.onclick = () => {
      currentSubMode = m.id;
      syncSubModeButtons();
      if (lastCandles.length) updateSubIndicator(lastCandles);
    };
    subModeBtns[m.id] = b;
    subBar.appendChild(b);
  });

  const toggleSubCollapseBtn = document.createElement('button');
  toggleSubCollapseBtn.type = 'button';
  toggleSubCollapseBtn.textContent = '收合附圖';
  toggleSubCollapseBtn.style.cssText = 'font-size:11px;padding:1px 6px;border-radius:3px;border:1px solid #363c4e;background:#262b38;color:#ffeb3b;cursor:pointer;';
  toggleSubCollapseBtn.onclick = () => {
    isSubCollapsed = !isSubCollapsed;
    subIndicatorContainer.style.display = isSubCollapsed ? 'none' : 'block';
    if (resizerVolSub) resizerVolSub.style.display = isSubCollapsed ? 'none' : '';
    toggleSubCollapseBtn.textContent = isSubCollapsed ? '展開附圖' : '收合附圖';
    resizeAllCharts();
  };
  subBar.appendChild(toggleSubCollapseBtn);

  const toggleSingleChartBtn = document.createElement('button');
  toggleSingleChartBtn.type = 'button';
  toggleSingleChartBtn.textContent = '單圖/分頁';
  toggleSingleChartBtn.title = '切換「單一全版主圖」或「主圖+量+附圖分頁」';
  toggleSingleChartBtn.style.cssText = 'font-size:11px;padding:1px 6px;border-radius:3px;border:1px solid #363c4e;background:#26324d;color:#90caf9;cursor:pointer;';
  subBar.appendChild(toggleSingleChartBtn);

  subIndicatorContainer.appendChild(subBar);

  function syncSubModeButtons() {
    SUB_MODES.forEach(m => {
      const active = m.id === currentSubMode;
      subModeBtns[m.id].style.background = active ? '#2962ff' : '#1e222d';
      subModeBtns[m.id].style.color = active ? '#ffffff' : '#d1d4dc';
      subModeBtns[m.id].style.borderColor = active ? '#2962ff' : '#363c4e';
    });
  }
  syncSubModeButtons();

  // ===== 支援主圖、成交量、附圖三區自由拖曳調整高度，並支援「一鍵回標準視角」 =====
  let savedPaneHeights = null;

  function applyStandardChartLayout() {
    isSingleChartMode = false;
    isSubCollapsed = false;
    savedPaneHeights = null;
    chartContainer.style.display = '';
    chartContainer.style.flex = '1 1 auto';
    chartContainer.style.height = '';
    volumeContainer.style.display = '';
    volumeContainer.style.flex = '0 0 auto';
    volumeContainer.style.height = '115px';
    subIndicatorContainer.style.display = 'block';
    subIndicatorContainer.style.flex = '0 0 auto';
    subIndicatorContainer.style.height = '135px';
    if (resizerMainVol) resizerMainVol.style.display = '';
    if (resizerVolSub) resizerVolSub.style.display = '';
    toggleSubCollapseBtn.textContent = '收合附圖';
    toggleSingleChartBtn.textContent = '單圖/分頁';
  }

  function applySingleChartLayout() {
    isSingleChartMode = true;
    chartContainer.style.display = '';
    chartContainer.style.flex = '1 1 auto';
    chartContainer.style.height = '';
    volumeContainer.style.display = 'none';
    subIndicatorContainer.style.display = 'none';
    if (resizerMainVol) resizerMainVol.style.display = 'none';
    if (resizerVolSub) resizerVolSub.style.display = 'none';
    toggleSingleChartBtn.textContent = '還原三區';
  }

  toggleSingleChartBtn.onclick = () => {
    if (!isSingleChartMode) {
      savedPaneHeights = {
        volH: volumeContainer.clientHeight || 115,
        subH: subIndicatorContainer.clientHeight || 135,
        collapsed: isSubCollapsed
      };
      applySingleChartLayout();
    } else {
      applyStandardChartLayout();
      if (savedPaneHeights) {
        isSubCollapsed = savedPaneHeights.collapsed;
        volumeContainer.style.height = `${savedPaneHeights.volH}px`;
        subIndicatorContainer.style.height = `${savedPaneHeights.subH}px`;
        subIndicatorContainer.style.display = isSubCollapsed ? 'none' : 'block';
        if (resizerVolSub) resizerVolSub.style.display = isSubCollapsed ? 'none' : '';
        toggleSubCollapseBtn.textContent = isSubCollapsed ? '展開附圖' : '收合附圖';
      }
    }
    resizeAllCharts();
  };

  function resetToStandardView() {
    applyStandardChartLayout();
    resizeAllCharts();
    if (lastCandles.length) {
      mainChart.timeScale().fitContent();
      const total = lastCandles.length;
      const barsToShow = Math.min(total, 130);
      mainChart.timeScale().setVisibleLogicalRange({
        from: Math.max(0, total - barsToShow),
        to: total + 6
      });
    }
    statusBadge.style.color = '#90caf9';
    statusBadge.textContent = `↺ 已回到標準位置與大小（${currentName} · ${TF_NAMES[currentInterval] || currentInterval}）`;
  }

  if (resetViewBtn) {
    resetViewBtn.onclick = resetToStandardView;
  }

  function initPaneResizers() {
    const bindResizer = (resizerEl, onMove) => {
      if (!resizerEl) return;
      let dragging = false, startY = 0, startVolH = 0, startSubH = 0;
      const onStart = e => {
        if (isSingleChartMode) return;
        dragging = true;
        startY = e.touches ? e.touches[0].clientY : e.clientY;
        startVolH = volumeContainer.clientHeight || 115;
        startSubH = (subIndicatorContainer.style.display === 'none') ? 0 : (subIndicatorContainer.clientHeight || 135);
        document.body.style.cursor = 'row-resize';
        e.preventDefault();
      };
      const onStep = e => {
        if (!dragging) return;
        const y = e.touches ? e.touches[0].clientY : e.clientY;
        const dy = y - startY;
        onMove(dy, startVolH, startSubH);
        resizeAllCharts();
      };
      const onEnd = () => {
        if (!dragging) return;
        dragging = false;
        document.body.style.cursor = '';
      };
      resizerEl.addEventListener('mousedown', onStart);
      resizerEl.addEventListener('touchstart', onStart, { passive: false });
      window.addEventListener('mousemove', onStep);
      window.addEventListener('touchmove', onStep, { passive: false });
      window.addEventListener('mouseup', onEnd);
      window.addEventListener('touchend', onEnd);
    };

    bindResizer(resizerMainVol, (dy, startVolH) => {
      const totalH = chartsWrapper.clientHeight || 650;
      const subH = (subIndicatorContainer.style.display === 'none') ? 0 : (subIndicatorContainer.clientHeight || 135);
      const nextVolH = Math.max(55, Math.min(totalH - subH - 150, startVolH - dy));
      volumeContainer.style.flex = '0 0 auto';
      volumeContainer.style.height = `${nextVolH}px`;
    });

    bindResizer(resizerVolSub, (dy, _startVolH, startSubH) => {
      if (subIndicatorContainer.style.display === 'none') return;
      const totalH = chartsWrapper.clientHeight || 650;
      const volH = volumeContainer.clientHeight || 115;
      const nextSubH = Math.max(65, Math.min(totalH - volH - 150, startSubH - dy));
      subIndicatorContainer.style.flex = '0 0 auto';
      subIndicatorContainer.style.height = `${nextSubH}px`;
    });
  }
  initPaneResizers();

  let currentSymbol = '2330.TW', currentName = '台積電', currentInterval = '1d';
  let lastCandles = [], lastMa20 = [], lastMa60 = [];
  let favMap = {};
  let cloudLines = [], priceLines = [], cloudShapes = [];
  let isDrawingMode = false, activeTool = 'trend', isDraggingPoint = false, dragMode = null;
  let tempPoints = [], currentPointer = null, selectedTarget = null, hoveredTarget = null;
  let mobileArmedTarget = null, lastMobileTapTime = 0, lastMobileTapKey = '';
  let pendingTextPoint = null, editingTextIndex = null;
  let isSyncingRange = false, isSyncingCrosshair = false;

  const SHAPE_LABELS = {
    trend: '趨勢線',
    ray: '射線',
    hline: '水平線段',
    vline: '垂直線',
    box: '箱型區間',
    rect: '四方形倍數線',
    ellipse: '橢圓形',
    measure: '量測線',
    textBox: '文字方塊'
  };

  const DEFAULT_RECT_RATIOS = [0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.272, 1.382, 1.5, 1.618, 2, 2.618];

  function parseRectRatios(raw) {
    const parts = String(raw || '').split(/[\s,]+/).map(s => Number(s.trim())).filter(n => Number.isFinite(n) && n > 0 && n <= 20);
    return parts.length ? parts : [...DEFAULT_RECT_RATIOS];
  }

  function ensureRectRatioConfigs(shape) {
    const baseRatios = Array.isArray(shape.ratios) && shape.ratios.length ? shape.ratios : parseRectRatios(rectRatiosInput?.value);
    const prevMap = new Map();
    (shape.ratioConfigs || []).forEach(cfg => {
      if (cfg && Number.isFinite(Number(cfg.ratio))) {
        prevMap.set(Number(cfg.ratio), { ...cfg });
      }
    });
    shape.ratios = [...baseRatios];
    shape.ratioConfigs = baseRatios.map(r => {
      const old = prevMap.get(Number(r));
      return {
        ratio: Number(r),
        showLine: old?.showLine !== undefined ? Boolean(old.showLine) : true,
        showLabel: old?.showLabel !== undefined ? Boolean(old.showLabel) : false,
        labelPos: old?.labelPos && old.labelPos.price != null ? { ...old.labelPos } : null
      };
    });
    return shape.ratioConfigs;
  }

  function syncDrawToolUI() {
    activeTool = drawToolSelect.value || 'trend';
    if (rectRatiosInput) {
      rectRatiosInput.style.display = activeTool === 'rect' ? 'inline-block' : 'none';
    }
    if (isDrawingMode) {
      drawBtn.textContent = `✏️ 畫${SHAPE_LABELS[activeTool] || '圖'}中(ESC取消)`;
    }
  }
  drawToolSelect.onchange = syncDrawToolUI;
  syncDrawToolUI();

  function syncMobileUI() {
    const isMobile = window.innerWidth <= 768;
    if (mobileCycleBar) {
      mobileCycleBar.style.display = isMobile ? 'flex' : 'none';
    }
    if (resetViewBtn) {
      resetViewBtn.style.right = isMobile ? '12px' : '88px';
      resetViewBtn.style.bottom = isMobile ? '70px' : '34px';
    }
  }
  syncMobileUI();

  function getActiveColor() {
    return colorSelect.value === 'custom' ? (customColorInput.value || '#2962ff') : colorSelect.value;
  }
  colorSelect.onchange = () => {
    customColorInput.style.display = colorSelect.value === 'custom' ? 'inline-block' : 'none';
  };

  function getActiveLineWidth() {
    return Math.max(1, Math.min(8, Number(lineWidthSelect?.value) || 2));
  }

  function resizeAllCharts() {
    const w = chartContainer.clientWidth || 800;
    const hMain = Math.max(120, chartContainer.clientHeight || 420);
    const hVol = Math.max(45, volumeContainer.clientHeight || 115);
    const hSub = (subIndicatorContainer.style.display === 'none') ? 0 : Math.max(55, subIndicatorContainer.clientHeight || 135);

    mainChart.resize(w, hMain);
    volumeChart.resize(w, hVol);
    if (!isSingleChartMode && subIndicatorContainer.style.display !== 'none') {
      subChart.resize(w, hSub);
    }

    const dpr = window.devicePixelRatio || 1;
    const cw = chartsWrapper.clientWidth || w;
    const ch = chartsWrapper.clientHeight || (hMain + hVol + hSub);
    drawCanvas.width = Math.round(cw * dpr);
    drawCanvas.height = Math.round(ch * dpr);
    drawCanvas.style.width = `${cw}px`;
    drawCanvas.style.height = `${ch}px`;
    drawCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderDrawings();
  }

  function syncPriceLinesStyle() {
    const selIdx = selectedTarget?.kind === 'priceLine' ? selectedTarget.index : -1;
    const hovIdx = hoveredTarget?.kind === 'priceLine' ? hoveredTarget.index : -1;
    priceLines.forEach((pl, idx) => {
      const item = cloudLines[idx];
      if (!item) return;
      const isSel = idx === selIdx;
      const isHov = idx === hovIdx;
      const baseW = Number(item.lineWidth) || 2;
      pl.applyOptions({
        color: item.color || '#2962ff',
        lineWidth: isSel ? Math.min(4, baseW + 1.5) : (isHov ? Math.min(4, baseW + 1) : Math.min(4, baseW)),
        lineStyle: LightweightCharts.LineStyle.Solid,
        axisLabelVisible: true,
        title: isSel ? '★已選取' : (isHov ? '點擊選取' : '雲端線')
      });
    });
  }

  function setSelectedTarget(target) {
    selectedTarget = target;
    mobileArmedTarget = null;
    deleteSelectedBtn.disabled = !selectedTarget;
    syncPriceLinesStyle();
    renderDrawings();
    renderDrawingsList();
  }

  function getTargetKey(t) {
    if (!t) return '';
    return `${t.kind}:${t.index}:${t.subPart || ''}:${t.ratioIdx ?? ''}`;
  }

  // ===== 時間與價格座標換算 =====
  function pointToChart(pt) {
    if (!pt) return null;
    let x = null;
    if (pt.time != null && !Number.isNaN(Number(pt.time))) {
      x = mainChart.timeScale().timeToCoordinate(Number(pt.time));
    }
    if ((x === null || x === undefined) && pt.logical != null && !Number.isNaN(Number(pt.logical))) {
      x = mainChart.timeScale().logicalToCoordinate(Number(pt.logical));
    }
    const y = (pt.price != null && !Number.isNaN(Number(pt.price)))
      ? candleSeries.priceToCoordinate(Number(pt.price))
      : null;
    if (x === null || x === undefined || y === null || y === undefined) return null;
    return { x, y };
  }

  function chartToPoint(x, y) {
    const logical = mainChart.timeScale().coordinateToLogical(x);
    let time = mainChart.timeScale().coordinateToTime(x);
    if ((time === null || time === undefined) && logical != null && lastCandles.length) {
      const idx = Math.max(0, Math.min(lastCandles.length - 1, Math.round(logical)));
      time = lastCandles[idx]?.time ?? null;
    }
    const price = candleSeries.coordinateToPrice(y);
    return {
      time: time != null ? Number(time) : null,
      logical: logical != null ? Number(logical) : null,
      price: price != null && Number.isFinite(Number(price)) ? Number(price) : null
    };
  }

  function getVerticalExtentY() {
    const wrapperH = chartsWrapper.clientHeight || drawCanvas.clientHeight || 600;
    if (isSingleChartMode) {
      return {
        topY: 0,
        bottomY: Math.max(60, chartContainer.clientHeight || wrapperH),
        labelBottomY: Math.max(44, (chartContainer.clientHeight || wrapperH) - 6)
      };
    }
    const subVisible = subIndicatorContainer.style.display !== 'none' && (subIndicatorContainer.clientHeight || 0) > 20;
    const bottomEl = subVisible ? subIndicatorContainer : volumeContainer;
    const topRect = chartContainer.getBoundingClientRect();
    const botRect = bottomEl.getBoundingClientRect();
    const wrapRect = chartsWrapper.getBoundingClientRect();

    let bottomY = botRect.bottom - wrapRect.top;
    if (!Number.isFinite(bottomY) || bottomY <= 40) {
      bottomY = wrapperH - (subVisible ? 26 : 6);
    }
    bottomY = Math.max(60, Math.min(wrapperH - 2, bottomY));
    return {
      topY: Math.max(0, topRect.top - wrapRect.top),
      bottomY,
      labelBottomY: Math.max(40, bottomY - 4)
    };
  }

  function getRayEndPixel(p1, p2) {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const w = chartContainer.clientWidth || 800;
    const h = chartContainer.clientHeight || 420;
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return { x: w, y: p1.y };
    let tMax = 1e6;
    if (dx > 1e-6) tMax = Math.min(tMax, (w - p1.x) / dx);
    else if (dx < -1e-6) tMax = Math.min(tMax, -p1.x / dx);
    if (dy > 1e-6) tMax = Math.min(tMax, (h - p1.y) / dy);
    else if (dy < -1e-6) tMax = Math.min(tMax, -p1.y / dy);
    tMax = Math.max(0, tMax);
    return { x: p1.x + dx * tMax, y: p1.y + dy * tMax };
  }

  function distToSegment(px, py, x1, y1, x2, y2) {
    const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
    if (l2 === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
  }

  function fmtPrice(p) {
    if (p === null || p === undefined || Number.isNaN(Number(p))) return '';
    const v = Number(p);
    return Math.abs(v) >= 100 ? v.toFixed(1) : v.toFixed(2);
  }

  function fmtDiffPct(p1, p2) {
    if (p1 == null || p2 == null || Number(p1) === 0) return '';
    const diff = Number(p2) - Number(p1);
    const pct = (diff / Number(p1)) * 100;
    const sign = diff >= 0 ? '+' : '';
    return `${sign}${fmtPrice(diff)} (${sign}${pct.toFixed(2)}%)`;
  }

  function drawPriceTag(ctx, x, y, text, color, isSelected = false, alignRight = false, extraBg = null) {
    if (!text) return null;
    ctx.save();
    ctx.font = 'bold 11px -apple-system, BlinkMacSystemFont, sans-serif';
    const padX = 6, h = 18;
    const w = ctx.measureText(text).width + padX * 2;
    const maxW = chartContainer.clientWidth || 800;
    let bx = alignRight ? x - w - 6 : x + 6;
    if (bx + w > maxW - 82) bx = Math.max(4, x - w - 6);
    if (bx < 4) bx = 4;
    const by = Math.max(4, Math.min((chartContainer.clientHeight || 420) - h - 4, y - h / 2));

    ctx.fillStyle = extraBg || (isSelected ? 'rgba(255, 235, 59, 0.24)' : 'rgba(19, 23, 34, 0.90)');
    ctx.strokeStyle = isSelected ? '#ffeb3b' : color;
    ctx.lineWidth = isSelected ? 1.6 : 1;
    ctx.beginPath();
    ctx.roundRect(bx, by, w, h, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isSelected ? '#fff59d' : '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + padX, by + h / 2 + 0.5);
    ctx.restore();
    return { x: bx, y: by, w, h };
  }

  function drawBottomDateBadge(ctx, x, bottomY, dateText, color, isSelected = false) {
    if (!dateText || x == null || Number.isNaN(x)) return null;
    const maxW = chartContainer.clientWidth || 800;
    if (x < -20 || x > maxW + 20) return null;
    ctx.save();
    ctx.font = 'bold 11px -apple-system, BlinkMacSystemFont, sans-serif';
    const padX = 6, h = 18;
    const w = ctx.measureText(dateText).width + padX * 2;
    let bx = x - w / 2;
    bx = Math.max(4, Math.min(maxW - w - 82, bx));
    const by = Math.max(24, bottomY - h);

    ctx.fillStyle = isSelected ? '#ffeb3b' : (color || '#2962ff');
    ctx.strokeStyle = isSelected ? '#ffffff' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = isSelected ? 1.5 : 1;
    ctx.beginPath();
    ctx.roundRect(bx, by, w, h, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isSelected ? '#131722' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(dateText, bx + w / 2, by + h / 2 + 0.5);
    ctx.restore();
    return { x: bx, y: by, w, h };
  }

  function pointInRect(px, py, r) {
    return !!r && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  function drawHandle(ctx, x, y, color, isSelected) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, isSelected ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fillStyle = isSelected ? '#ffeb3b' : '#ffffff';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.restore();
  }

  function getShapeScreenGeometry(shape) {
    const color = shape.color || '#2962ff';
    const lw = Number(shape.lineWidth) || 2;
    const p1 = pointToChart(shape.p1);
    const p2 = shape.p2 ? pointToChart(shape.p2) : null;
    const vExt = getVerticalExtentY();

    if (shape.type === 'vline') {
      if (!p1) return null;
      return {
        type: 'vline',
        color,
        lw,
        x: p1.x,
        y: p1.y,
        topY: vExt.topY,
        bottomY: vExt.bottomY,
        labelBottomY: vExt.labelBottomY,
        dateLabel: formatVlineBottomDate(shape.p1)
      };
    }

    if (shape.type === 'textBox') {
      if (!p1) return null;
      const text = shape.text || '文字註記';
      drawCtx.save();
      drawCtx.font = 'bold 12px -apple-system, BlinkMacSystemFont, sans-serif';
      const lines = String(text).split('\n');
      const maxLineW = Math.max(40, ...lines.map(l => drawCtx.measureText(l).width));
      drawCtx.restore();
      const boxW = maxLineW + 16;
      const boxH = lines.length * 16 + 10;
      return { type: 'textBox', color, lw, x: p1.x, y: p1.y, w: boxW, h: boxH, lines };
    }

    if (!p1 || !p2) return null;

    if (shape.type === 'trend') {
      return { type: 'trend', color, lw, p1, p2 };
    }
    if (shape.type === 'ray') {
      const end = getRayEndPixel(p1, p2);
      return { type: 'ray', color, lw, p1, p2, end };
    }
    if (shape.type === 'hline') {
      return { type: 'hline', color, lw, p1, p2: { x: p2.x, y: p1.y } };
    }
    if (shape.type === 'box') {
      const left = Math.min(p1.x, p2.x), right = Math.max(p1.x, p2.x);
      const top = Math.min(p1.y, p2.y), bot = Math.max(p1.y, p2.y);
      return { type: 'box', color, lw, p1, p2, left, right, top, bot, w: right - left, h: bot - top };
    }
    if (shape.type === 'rect') {
      ensureRectRatioConfigs(shape);
      const yTop = p1.y, yBot = p2.y;
      const dy = yBot - yTop;
      const x1 = Math.min(p1.x, p2.x), x2 = Math.max(p1.x, p2.x);
      const basePrice = shape.p1?.price, targetPrice = shape.p2?.price;
      const priceSpan = (basePrice != null && targetPrice != null) ? (Number(targetPrice) - Number(basePrice)) : null;

      const levels = shape.ratioConfigs.map((cfg, rIdx) => {
        const r = Number(cfg.ratio);
        const yLevel = yTop + dy * r;
        const levelPrice = priceSpan != null ? Number(basePrice) + priceSpan * r : null;
        const customPos = cfg.labelPos ? pointToChart(cfg.labelPos) : null;
        return {
          rIdx,
          ratio: r,
          showLine: cfg.showLine !== false,
          showLabel: Boolean(cfg.showLabel),
          yLevel,
          levelPrice,
          customPos,
          labelRect: null
        };
      });

      return { type: 'rect', color, lw, p1, p2, x1, x2, yTop, yBot, levels };
    }
    if (shape.type === 'ellipse') {
      const cx = (p1.x + p2.x) / 2, cy = (p1.y + p2.y) / 2;
      const rx = Math.max(8, Math.abs(p2.x - p1.x) / 2);
      const ry = Math.max(8, Math.abs(p2.y - p1.y) / 2);
      return { type: 'ellipse', color, lw, p1, p2, cx, cy, rx, ry };
    }
    if (shape.type === 'measure') {
      return { type: 'measure', color, lw, p1, p2 };
    }
    return null;
  }

  function renderShapeItem(ctx, shape, idx) {
    const g = getShapeScreenGeometry(shape);
    if (!g) return;
    const isSel = selectedTarget?.kind === 'shape' && selectedTarget.index === idx;
    const isHov = hoveredTarget?.kind === 'shape' && hoveredTarget.index === idx;
    const isArmed = mobileArmedTarget?.kind === 'shape' && mobileArmedTarget.index === idx;
    const active = isSel || isHov || isArmed;
    const strokeW = isSel ? g.lw + 1.5 : (active ? g.lw + 1 : g.lw);

    ctx.save();
    ctx.strokeStyle = g.color;
    ctx.fillStyle = g.color;
    ctx.lineWidth = strokeW;

    if (active) {
      ctx.shadowColor = isSel ? '#ffeb3b' : g.color;
      ctx.shadowBlur = isSel ? 8 : 5;
    }

    if (g.type === 'vline') {
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(g.x, g.topY);
      ctx.lineTo(g.x, g.bottomY);
      ctx.stroke();
      ctx.setLineDash([]);
      g.bottomBadgeRect = drawBottomDateBadge(ctx, g.x, g.labelBottomY, g.dateLabel, g.color, isSel);
      if (active) drawHandle(ctx, g.x, g.y, g.color, isSel);
    } else if (g.type === 'textBox') {
      ctx.fillStyle = 'rgba(20, 25, 38, 0.92)';
      ctx.strokeStyle = isSel ? '#ffeb3b' : g.color;
      ctx.lineWidth = isSel ? 2 : 1.2;
      ctx.beginPath();
      ctx.roundRect(g.x, g.y, g.w, g.h, 6);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = isSel ? '#fff59d' : '#ffffff';
      ctx.font = 'bold 12px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      g.lines.forEach((line, i) => ctx.fillText(line, g.x + 8, g.y + 5 + i * 16));
      if (active) drawHandle(ctx, g.x, g.y, g.color, isSel);
    } else if (g.type === 'trend') {
      ctx.beginPath();
      ctx.moveTo(g.p1.x, g.p1.y);
      ctx.lineTo(g.p2.x, g.p2.y);
      ctx.stroke();
      ctx.shadowBlur = 0;
      const p1Custom = shape.p1LabelPos ? pointToChart(shape.p1LabelPos) : null;
      const p2Custom = shape.p2LabelPos ? pointToChart(shape.p2LabelPos) : null;
      if (!shape.p1LabelHidden && shape.p1?.price != null) {
        g.p1LabelRect = drawPriceTag(ctx, p1Custom ? p1Custom.x : g.p1.x, p1Custom ? p1Custom.y : g.p1.y, fmtPrice(shape.p1.price), g.color, isSel && selectedTarget?.subPart === 'p1Label', true);
      }
      if (!shape.p2LabelHidden && shape.p2?.price != null) {
        g.p2LabelRect = drawPriceTag(ctx, p2Custom ? p2Custom.x : g.p2.x, p2Custom ? p2Custom.y : g.p2.y, fmtPrice(shape.p2.price), g.color, isSel && selectedTarget?.subPart === 'p2Label', false);
      }
      if (active) {
        drawHandle(ctx, g.p1.x, g.p1.y, g.color, isSel);
        drawHandle(ctx, g.p2.x, g.p2.y, g.color, isSel);
      }
    } else if (g.type === 'ray') {
      ctx.beginPath();
      ctx.moveTo(g.p1.x, g.p1.y);
      ctx.lineTo(g.end.x, g.end.y);
      ctx.stroke();
      ctx.shadowBlur = 0;
      const p1Custom = shape.p1LabelPos ? pointToChart(shape.p1LabelPos) : null;
      const p2Custom = shape.p2LabelPos ? pointToChart(shape.p2LabelPos) : null;
      if (!shape.p1LabelHidden && shape.p1?.price != null) {
        g.p1LabelRect = drawPriceTag(ctx, p1Custom ? p1Custom.x : g.p1.x, p1Custom ? p1Custom.y : g.p1.y, fmtPrice(shape.p1.price), g.color, isSel && selectedTarget?.subPart === 'p1Label', true);
      }
      if (!shape.p2LabelHidden && shape.p2?.price != null) {
        g.p2LabelRect = drawPriceTag(ctx, p2Custom ? p2Custom.x : g.p2.x, p2Custom ? p2Custom.y : g.p2.y, fmtPrice(shape.p2.price), g.color, isSel && selectedTarget?.subPart === 'p2Label', false);
      }
      if (active) {
        drawHandle(ctx, g.p1.x, g.p1.y, g.color, isSel);
        drawHandle(ctx, g.p2.x, g.p2.y, g.color, isSel);
      }
    } else if (g.type === 'hline') {
      ctx.beginPath();
      ctx.moveTo(g.p1.x, g.p1.y);
      ctx.lineTo(g.p2.x, g.p1.y);
      ctx.stroke();
      ctx.shadowBlur = 0;
      if (active) {
        drawHandle(ctx, g.p1.x, g.p1.y, g.color, isSel);
        drawHandle(ctx, g.p2.x, g.p1.y, g.color, isSel);
      }
    } else if (g.type === 'box') {
      ctx.fillStyle = g.color + '22';
      ctx.fillRect(g.left, g.top, g.w, g.h);
      ctx.strokeRect(g.left, g.top, g.w, g.h);
      if (shape.showMidLine !== false) {
        const midY = (g.top + g.bot) / 2;
        const midPrice = (shape.p1?.price != null && shape.p2?.price != null)
          ? (Number(shape.p1.price) + Number(shape.p2.price)) / 2 : null;
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(g.left, midY);
        ctx.lineTo(g.right, midY);
        ctx.stroke();
        ctx.restore();
        ctx.shadowBlur = 0;
        if (midPrice != null) {
          const midCustom = shape.midPricePos ? pointToChart(shape.midPricePos) : null;
          g.midLabelRect = drawPriceTag(ctx, midCustom ? midCustom.x : g.right, midCustom ? midCustom.y : midY, `中 ${fmtPrice(midPrice)}`, g.color, isSel && selectedTarget?.subPart === 'midLabel', false);
        }
      }
      ctx.shadowBlur = 0;
      if (active) {
        drawHandle(ctx, g.p1.x, g.p1.y, g.color, isSel);
        drawHandle(ctx, g.p2.x, g.p2.y, g.color, isSel);
      }
    } else if (g.type === 'rect') {
      ctx.save();
      ctx.strokeStyle = isSel ? '#ffeb3b' : g.color;
      ctx.lineWidth = Math.max(1.2, strokeW * 0.85);
      ctx.strokeRect(g.x1, Math.min(g.yTop, g.yBot), Math.max(2, g.x2 - g.x1), Math.max(2, Math.abs(g.yBot - g.yTop)));
      ctx.restore();

      const maxW = chartContainer.clientWidth || 800;
      g.levels.forEach(lv => {
        if (!lv.showLine) return;
        const isLvSel = isSel && selectedTarget?.ratioIdx === lv.rIdx;
        ctx.save();
        ctx.strokeStyle = isLvSel ? '#ffeb3b' : g.color;
        ctx.lineWidth = isLvSel ? 2.2 : (lv.ratio === 1 ? 1.8 : 1.2);
        ctx.setLineDash(lv.ratio === 1 ? [] : [5, 3]);
        ctx.beginPath();
        ctx.moveTo(g.x1, lv.yLevel);
        ctx.lineTo(Math.min(maxW - 82, Math.max(g.x2, g.x1 + 80)), lv.yLevel);
        ctx.stroke();
        ctx.restore();

        if (lv.showLabel) {
          const priceStr = lv.levelPrice != null ? ` (${fmtPrice(lv.levelPrice)})` : '';
          const txt = `${lv.ratio}x${priceStr}`;
          const lx = lv.customPos ? lv.customPos.x : Math.min(maxW - 140, Math.max(g.x2, g.x1 + 40));
          const ly = lv.customPos ? lv.customPos.y : lv.yLevel;
          ctx.shadowBlur = 0;
          lv.labelRect = drawPriceTag(ctx, lx, ly, txt, g.color, isLvSel && selectedTarget?.subPart === 'ratioLabel', false);
        }
      });

      ctx.shadowBlur = 0;
      const p1Custom = shape.p1LabelPos ? pointToChart(shape.p1LabelPos) : null;
      const p2Custom = shape.p2LabelPos ? pointToChart(shape.p2LabelPos) : null;
      if (!shape.p1LabelHidden && shape.p1?.price != null) {
        g.p1LabelRect = drawPriceTag(ctx, p1Custom ? p1Custom.x : g.p1.x, p1Custom ? p1Custom.y : g.p1.y, `起 ${fmtPrice(shape.p1.price)}`, g.color, isSel && selectedTarget?.subPart === 'p1Label', true);
      }
      if (!shape.p2LabelHidden && shape.p2?.price != null) {
        g.p2LabelRect = drawPriceTag(ctx, p2Custom ? p2Custom.x : g.p2.x, p2Custom ? p2Custom.y : g.p2.y, `終 ${fmtPrice(shape.p2.price)}`, g.color, isSel && selectedTarget?.subPart === 'p2Label', false);
      }
      if (active) {
        drawHandle(ctx, g.p1.x, g.p1.y, g.color, isSel);
        drawHandle(ctx, g.p2.x, g.p2.y, g.color, isSel);
      }
    } else if (g.type === 'ellipse') {
      ctx.fillStyle = g.color + '1c';
      ctx.beginPath();
      ctx.ellipse(g.cx, g.cy, g.rx, g.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      if (active) {
        drawHandle(ctx, g.p1.x, g.p1.y, g.color, isSel);
        drawHandle(ctx, g.p2.x, g.p2.y, g.color, isSel);
      }
    } else if (g.type === 'measure') {
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(g.p1.x, g.p1.y);
      ctx.lineTo(g.p2.x, g.p2.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.shadowBlur = 0;

      const p1Custom = shape.p1LabelPos ? pointToChart(shape.p1LabelPos) : null;
      const p2Custom = shape.p2LabelPos ? pointToChart(shape.p2LabelPos) : null;
      if (!shape.p1LabelHidden && shape.p1?.price != null) {
        g.p1LabelRect = drawPriceTag(ctx, p1Custom ? p1Custom.x : g.p1.x, p1Custom ? p1Custom.y : g.p1.y, fmtPrice(shape.p1.price), g.color, isSel && selectedTarget?.subPart === 'p1Label', true);
      }
      if (!shape.p2LabelHidden && shape.p2?.price != null) {
        g.p2LabelRect = drawPriceTag(ctx, p2Custom ? p2Custom.x : g.p2.x, p2Custom ? p2Custom.y : g.p2.y, fmtPrice(shape.p2.price), g.color, isSel && selectedTarget?.subPart === 'p2Label', false);
      }

      if (!shape.labelHidden) {
        const diffStr = fmtDiffPct(shape.p1?.price, shape.p2?.price);
        const barsCount = (shape.p1?.logical != null && shape.p2?.logical != null)
          ? Math.abs(Math.round(Number(shape.p2.logical) - Number(shape.p1.logical))) : null;
        const infoText = [diffStr, barsCount != null ? `${barsCount}K` : ''].filter(Boolean).join(' · ');
        if (infoText) {
          const customPos = shape.labelPos ? pointToChart(shape.labelPos) : null;
          const mx = customPos ? customPos.x : (g.p1.x + g.p2.x) / 2;
          const my = customPos ? customPos.y : (g.p1.y + g.p2.y) / 2 - 14;
          g.measureLabelRect = drawPriceTag(ctx, mx, my, infoText, g.color, isSel && selectedTarget?.subPart === 'measureLabel', false, 'rgba(22, 28, 44, 0.94)');
        }
      }
      if (active) {
        drawHandle(ctx, g.p1.x, g.p1.y, g.color, isSel);
        drawHandle(ctx, g.p2.x, g.p2.y, g.color, isSel);
      }
    }

    ctx.restore();
    shape._lastGeom = g;
  }

  function renderMainPriceMarkers(ctx) {
    lastRenderedMarkerRects = { high: null, low: null, current: null };
    if (!lastCandles.length) return;

    const visibleRange = mainChart.timeScale().getVisibleLogicalRange();
    const startIdx = visibleRange ? Math.max(0, Math.floor(visibleRange.from)) : 0;
    const endIdx = visibleRange ? Math.min(lastCandles.length - 1, Math.ceil(visibleRange.to)) : lastCandles.length - 1;
    if (startIdx > endIdx) return;

    let highBar = lastCandles[startIdx];
    let lowBar = lastCandles[startIdx];
    for (let i = startIdx; i <= endIdx; i++) {
      const b = lastCandles[i];
      if (b.high > highBar.high) highBar = b;
      if (b.low < lowBar.low) lowBar = b;
    }
    const lastBar = lastCandles[lastCandles.length - 1];

    const renderSingle = (key, bar, priceVal, prefix, color, isDefaultRight) => {
      const cfg = getMarkerCfg(key);
      if (cfg.hidden || priceVal == null || !bar) return;
      let pt = null;
      if (cfg.pos && cfg.pos.price != null) {
        pt = pointToChart(cfg.pos);
      }
      if (!pt) {
        const x = mainChart.timeScale().timeToCoordinate(bar.time);
        const y = candleSeries.priceToCoordinate(priceVal);
        if (x == null || y == null) return;
        pt = { x, y };
      }
      const isSel = selectedTarget?.kind === 'marker' && selectedTarget.markerKey === key;
      const rect = drawPriceTag(ctx, pt.x, pt.y, `${prefix} ${fmtPrice(priceVal)}`, color, isSel, isDefaultRight);
      lastRenderedMarkerRects[key] = rect;
    };

    renderSingle('high', highBar, highBar.high, '高', '#ef5350', false);
    renderSingle('low', lowBar, lowBar.low, '低', '#26a69a', false);
    if (lastBar) {
      renderSingle('current', lastBar, lastBar.close, '現', getCandleColor(lastBar), false);
    }
  }

  function renderDrawings() {
    const w = drawCanvas.clientWidth || chartsWrapper.clientWidth || 800;
    const h = drawCanvas.clientHeight || chartsWrapper.clientHeight || 600;
    drawCtx.clearRect(0, 0, w, h);

    cloudShapes.forEach((shape, idx) => renderShapeItem(drawCtx, shape, idx));
    renderMainPriceMarkers(drawCtx);

    if (isDrawingMode && tempPoints.length > 0 && currentPointer) {
      const color = getActiveColor();
      const lw = getActiveLineWidth();
      const p1 = pointToChart(tempPoints[0]);
      const p2 = pointToChart(currentPointer);
      if (p1 && p2) {
        drawCtx.save();
        drawCtx.strokeStyle = color;
        drawCtx.fillStyle = color;
        drawCtx.lineWidth = lw;
        drawCtx.setLineDash([5, 4]);

        if (activeTool === 'trend' || activeTool === 'measure') {
          drawCtx.beginPath();
          drawCtx.moveTo(p1.x, p1.y);
          drawCtx.lineTo(p2.x, p2.y);
          drawCtx.stroke();
        } else if (activeTool === 'ray') {
          const end = getRayEndPixel(p1, p2);
          drawCtx.beginPath();
          drawCtx.moveTo(p1.x, p1.y);
          drawCtx.lineTo(end.x, end.y);
          drawCtx.stroke();
        } else if (activeTool === 'hline') {
          drawCtx.beginPath();
          drawCtx.moveTo(p1.x, p1.y);
          drawCtx.lineTo(p2.x, p1.y);
          drawCtx.stroke();
        } else if (activeTool === 'box') {
          drawCtx.fillStyle = color + '22';
          drawCtx.fillRect(Math.min(p1.x, p2.x), Math.min(p1.y, p2.y), Math.abs(p2.x - p1.x), Math.abs(p2.y - p1.y));
          drawCtx.strokeRect(Math.min(p1.x, p2.x), Math.min(p1.y, p2.y), Math.abs(p2.x - p1.x), Math.abs(p2.y - p1.y));
        } else if (activeTool === 'rect') {
          const ratios = parseRectRatios(rectRatiosInput?.value);
          const dy = p2.y - p1.y;
          const maxW = chartContainer.clientWidth || 800;
          ratios.forEach(r => {
            const yL = p1.y + dy * r;
            drawCtx.beginPath();
            drawCtx.moveTo(Math.min(p1.x, p2.x), yL);
            drawCtx.lineTo(Math.min(maxW - 82, Math.max(p2.x, p1.x + 80)), yL);
            drawCtx.stroke();
          });
        } else if (activeTool === 'ellipse') {
          drawCtx.beginPath();
          drawCtx.ellipse((p1.x + p2.x) / 2, (p1.y + p2.y) / 2, Math.max(8, Math.abs(p2.x - p1.x) / 2), Math.max(8, Math.abs(p2.y - p1.y) / 2), 0, 0, Math.PI * 2);
          drawCtx.stroke();
        }
        drawCtx.restore();
      }
    }
  }

  function hitTest(x, y) {
    for (const key of ['current', 'high', 'low']) {
      const r = lastRenderedMarkerRects[key];
      if (pointInRect(x, y, r)) {
        return { kind: 'marker', markerKey: key };
      }
    }

    for (let i = cloudShapes.length - 1; i >= 0; i--) {
      const s = cloudShapes[i];
      const g = s._lastGeom || getShapeScreenGeometry(s);
      if (!g) continue;

      if (g.bottomBadgeRect && pointInRect(x, y, g.bottomBadgeRect)) {
        return { kind: 'shape', index: i, subPart: 'bottomDate' };
      }
      if (g.p1LabelRect && pointInRect(x, y, g.p1LabelRect)) {
        return { kind: 'shape', index: i, subPart: 'p1Label' };
      }
      if (g.p2LabelRect && pointInRect(x, y, g.p2LabelRect)) {
        return { kind: 'shape', index: i, subPart: 'p2Label' };
      }
      if (g.midLabelRect && pointInRect(x, y, g.midLabelRect)) {
        return { kind: 'shape', index: i, subPart: 'midLabel' };
      }
      if (g.measureLabelRect && pointInRect(x, y, g.measureLabelRect)) {
        return { kind: 'shape', index: i, subPart: 'measureLabel' };
      }
      if (g.levels) {
        for (let l = g.levels.length - 1; l >= 0; l--) {
          const lv = g.levels[l];
          if (lv.labelRect && pointInRect(x, y, lv.labelRect)) {
            return { kind: 'shape', index: i, subPart: 'ratioLabel', ratioIdx: lv.rIdx };
          }
        }
      }

      if (g.type === 'vline') {
        if (Math.hypot(x - g.x, y - g.y) <= 10) return { kind: 'shape', index: i, subPart: 'p1' };
        if (Math.abs(x - g.x) <= 7 && y >= g.topY && y <= g.bottomY) return { kind: 'shape', index: i, subPart: 'body' };
      } else if (g.type === 'textBox') {
        if (x >= g.x - 4 && x <= g.x + g.w + 4 && y >= g.y - 4 && y <= g.y + g.h + 4) {
          return { kind: 'shape', index: i, subPart: 'body' };
        }
      } else if (g.type === 'trend' || g.type === 'measure') {
        if (Math.hypot(x - g.p1.x, y - g.p1.y) <= 10) return { kind: 'shape', index: i, subPart: 'p1' };
        if (Math.hypot(x - g.p2.x, y - g.p2.y) <= 10) return { kind: 'shape', index: i, subPart: 'p2' };
        if (distToSegment(x, y, g.p1.x, g.p1.y, g.p2.x, g.p2.y) <= 7) return { kind: 'shape', index: i, subPart: 'body' };
      } else if (g.type === 'ray') {
        if (Math.hypot(x - g.p1.x, y - g.p1.y) <= 10) return { kind: 'shape', index: i, subPart: 'p1' };
        if (Math.hypot(x - g.p2.x, y - g.p2.y) <= 10) return { kind: 'shape', index: i, subPart: 'p2' };
        if (distToSegment(x, y, g.p1.x, g.p1.y, g.end.x, g.end.y) <= 7) return { kind: 'shape', index: i, subPart: 'body' };
      } else if (g.type === 'hline') {
        if (Math.hypot(x - g.p1.x, y - g.p1.y) <= 10) return { kind: 'shape', index: i, subPart: 'p1' };
        if (Math.hypot(x - g.p2.x, y - g.p1.y) <= 10) return { kind: 'shape', index: i, subPart: 'p2' };
        if (distToSegment(x, y, g.p1.x, g.p1.y, g.p2.x, g.p1.y) <= 7) return { kind: 'shape', index: i, subPart: 'body' };
      } else if (g.type === 'box') {
        if (Math.hypot(x - g.p1.x, y - g.p1.y) <= 10) return { kind: 'shape', index: i, subPart: 'p1' };
        if (Math.hypot(x - g.p2.x, y - g.p2.y) <= 10) return { kind: 'shape', index: i, subPart: 'p2' };
        const onEdge = (x >= g.left - 6 && x <= g.right + 6 && (Math.abs(y - g.top) <= 6 || Math.abs(y - g.bot) <= 6))
          || (y >= g.top - 6 && y <= g.bot + 6 && (Math.abs(x - g.left) <= 6 || Math.abs(x - g.right) <= 6));
        if (onEdge) return { kind: 'shape', index: i, subPart: 'body' };
      } else if (g.type === 'rect') {
        if (Math.hypot(x - g.p1.x, y - g.p1.y) <= 10) return { kind: 'shape', index: i, subPart: 'p1' };
        if (Math.hypot(x - g.p2.x, y - g.p2.y) <= 10) return { kind: 'shape', index: i, subPart: 'p2' };
        for (let l = g.levels.length - 1; l >= 0; l--) {
          const lv = g.levels[l];
          if (lv.showLine && x >= g.x1 - 6 && x <= Math.max(g.x2, g.x1 + 80) + 6 && Math.abs(y - lv.yLevel) <= 6) {
            return { kind: 'shape', index: i, subPart: 'ratioLine', ratioIdx: lv.rIdx };
          }
        }
      } else if (g.type === 'ellipse') {
        if (Math.hypot(x - g.p1.x, y - g.p1.y) <= 10) return { kind: 'shape', index: i, subPart: 'p1' };
        if (Math.hypot(x - g.p2.x, y - g.p2.y) <= 10) return { kind: 'shape', index: i, subPart: 'p2' };
        const norm = ((x - g.cx) / g.rx) ** 2 + ((y - g.cy) / g.ry) ** 2;
        if (Math.abs(Math.sqrt(norm) - 1) <= 0.18) return { kind: 'shape', index: i, subPart: 'body' };
      }
    }

    const priceAtY = candleSeries.coordinateToPrice(y);
    if (priceAtY != null && cloudLines.length) {
      let bestIdx = -1, bestDistPx = Infinity;
      cloudLines.forEach((item, idx) => {
        const py = candleSeries.priceToCoordinate(item.price);
        if (py == null) return;
        const d = Math.abs(y - py);
        if (d <= 8 && d < bestDistPx) {
          bestDistPx = d;
          bestIdx = idx;
        }
      });
      if (bestIdx !== -1) return { kind: 'priceLine', index: bestIdx };
    }

    return null;
  }

  function openTextModal(point, editIdx = null) {
    pendingTextPoint = point;
    editingTextIndex = editIdx;
    textModalTitle.textContent = editIdx !== null ? '編輯文字方塊' : '新增文字方塊';
    noteTextarea.value = editIdx !== null ? (cloudShapes[editIdx]?.text || '') : '';
    textModalBackdrop.classList.add('open');
    setTimeout(() => noteTextarea.focus(), 30);
  }

  function closeTextModal() {
    textModalBackdrop.classList.remove('open');
    pendingTextPoint = null;
    editingTextIndex = null;
  }

  noteCancelBtn.onclick = closeTextModal;
  textModalBackdrop.onclick = e => {
    if (e.target === textModalBackdrop) closeTextModal();
  };

  noteConfirmBtn.onclick = async () => {
    const txt = (noteTextarea.value || '').trim();
    const pt = pendingTextPoint;
    const idx = editingTextIndex;
    closeTextModal();
    if (!txt) return;

    pushUndoSnapshot();
    if (idx !== null && cloudShapes[idx]) {
      cloudShapes[idx] = { ...cloudShapes[idx], text: txt, color: getActiveColor(), interval: currentInterval };
    } else if (pt) {
      cloudShapes.push({
        type: 'textBox',
        p1: pt,
        text: txt,
        color: getActiveColor(),
        lineWidth: getActiveLineWidth(),
        interval: currentInterval
      });
    }
    renderDrawings();
    renderDrawingsList();
    updateStatusText();
    await persistCurrentDrawingsAndLabels();
  };

  drawBtn.onclick = () => {
    isDrawingMode = !isDrawingMode;
    tempPoints = [];
    currentPointer = null;
    if (isDrawingMode) {
      selectedTarget = null;
      hoveredTarget = null;
      mobileArmedTarget = null;
      deleteSelectedBtn.disabled = true;
      syncPriceLinesStyle();
      drawBtn.classList.add('active');
      syncDrawToolUI();
      drawCanvas.classList.add('drawing-active');
      statusBadge.style.color = '#ffeb3b';
      statusBadge.textContent = `✏️ 畫${SHAPE_LABELS[activeTool] || '圖'}模式：${activeTool === 'vline' || activeTool === 'textBox' ? '點一下即完成' : '點起點 → 點終點'}`;
    } else {
      drawBtn.classList.remove('active');
      drawBtn.textContent = '✏️ 畫線工具';
      drawCanvas.classList.remove('drawing-active');
      updateStatusText();
    }
    renderDrawings();
  };

  let dragStartPoint = null;
  let dragOrigShape = null;
  let dragOrigPrice = null;
  let dragOrigMarker = null;

  function applyShapeMove(orig, dxPt, dyPt, subPart, ratioIdx) {
    const s = JSON.parse(JSON.stringify(orig));
    s.interval = currentInterval;
    const movePt = pt => {
      if (!pt) return pt;
      return {
        time: pt.time != null ? Number(pt.time) + dxPt.dt : null,
        logical: pt.logical != null ? Number(pt.logical) + dxPt.dl : null,
        price: pt.price != null ? Number(pt.price) + dyPt : null
      };
    };

    if (subPart === 'p1') {
      s.p1 = { ...s.p1, time: dxPt.curPt.time ?? s.p1.time, logical: dxPt.curPt.logical ?? s.p1.logical, price: dxPt.curPt.price ?? s.p1.price };
      if (s.type === 'hline' && s.p2) s.p2.price = s.p1.price;
    } else if (subPart === 'p2') {
      s.p2 = { ...s.p2, time: dxPt.curPt.time ?? s.p2.time, logical: dxPt.curPt.logical ?? s.p2.logical, price: dxPt.curPt.price ?? s.p2.price };
      if (s.type === 'hline' && s.p1) s.p1.price = s.p2.price;
    } else if (subPart === 'p1Label') {
      const base = orig.p1LabelPos || orig.p1;
      s.p1LabelPos = movePt(base);
    } else if (subPart === 'p2Label') {
      const base = orig.p2LabelPos || orig.p2;
      s.p2LabelPos = movePt(base);
    } else if (subPart === 'midLabel') {
      const midPrice = (orig.p1?.price != null && orig.p2?.price != null) ? (Number(orig.p1.price) + Number(orig.p2.price)) / 2 : orig.p1?.price;
      const base = orig.midPricePos || { time: orig.p2?.time ?? orig.p1?.time, logical: orig.p2?.logical ?? orig.p1?.logical, price: midPrice };
      s.midPricePos = movePt(base);
    } else if (subPart === 'measureLabel') {
      const midPrice = (orig.p1?.price != null && orig.p2?.price != null) ? (Number(orig.p1.price) + Number(orig.p2.price)) / 2 : orig.p1?.price;
      const midL = (orig.p1?.logical != null && orig.p2?.logical != null) ? (Number(orig.p1.logical) + Number(orig.p2.logical)) / 2 : orig.p1?.logical;
      const base = orig.labelPos || { time: orig.p2?.time ?? orig.p1?.time, logical: midL, price: midPrice };
      s.labelPos = movePt(base);
    } else if (subPart === 'ratioLabel' && s.ratioConfigs?.[ratioIdx]) {
      const cfg = s.ratioConfigs[ratioIdx];
      const basePrice = orig.p1?.price;
      const span = (orig.p1?.price != null && orig.p2?.price != null) ? (Number(orig.p2.price) - Number(orig.p1.price)) : 0;
      const base = cfg.labelPos || { time: orig.p2?.time ?? orig.p1?.time, logical: orig.p2?.logical ?? orig.p1?.logical, price: basePrice != null ? Number(basePrice) + span * Number(cfg.ratio) : null };
      cfg.labelPos = movePt(base);
    } else {
      if (s.p1) s.p1 = movePt(s.p1);
      if (s.p2) s.p2 = movePt(s.p2);
      if (s.p1LabelPos) s.p1LabelPos = movePt(s.p1LabelPos);
      if (s.p2LabelPos) s.p2LabelPos = movePt(s.p2LabelPos);
      if (s.labelPos) s.labelPos = movePt(s.labelPos);
      if (s.midPricePos) s.midPricePos = movePt(s.midPricePos);
      if (Array.isArray(s.ratioConfigs)) {
        s.ratioConfigs.forEach(c => {
          if (c.labelPos) c.labelPos = movePt(c.labelPos);
        });
      }
    }
    return s;
  }

  function handleCanvasPointerDown(clientX, clientY, isTouch = false) {
    const rect = drawCanvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const pt = chartToPoint(x, y);

    if (isDrawingMode) {
      if (activeTool === 'vline') {
        pushUndoSnapshot();
        cloudShapes.push({
          type: 'vline',
          p1: pt,
          color: getActiveColor(),
          lineWidth: getActiveLineWidth(),
          interval: currentInterval
        });
        isDrawingMode = false;
        tempPoints = [];
        currentPointer = null;
        drawBtn.classList.remove('active');
        drawBtn.textContent = '✏️ 畫線工具';
        drawCanvas.classList.remove('drawing-active');
        renderDrawings();
        renderDrawingsList();
        updateStatusText();
        persistCurrentDrawingsAndLabels();
        return true;
      }

      if (activeTool === 'textBox') {
        isDrawingMode = false;
        tempPoints = [];
        currentPointer = null;
        drawBtn.classList.remove('active');
        drawBtn.textContent = '✏️ 畫線工具';
        drawCanvas.classList.remove('drawing-active');
        renderDrawings();
        openTextModal(pt, null);
        return true;
      }

      if (tempPoints.length === 0) {
        tempPoints = [pt];
        currentPointer = pt;
        renderDrawings();
        return true;
      } else {
        pushUndoSnapshot();
        const newShape = {
          type: activeTool,
          p1: tempPoints[0],
          p2: pt,
          color: getActiveColor(),
          lineWidth: getActiveLineWidth(),
          interval: currentInterval
        };
        if (activeTool === 'hline' && newShape.p2) {
          newShape.p2.price = newShape.p1.price;
        }
        if (activeTool === 'rect') {
          newShape.ratios = parseRectRatios(rectRatiosInput?.value);
          ensureRectRatioConfigs(newShape);
          newShape.p1LabelHidden = true;
          newShape.p2LabelHidden = true;
        }
        if (activeTool === 'trend' || activeTool === 'ray') {
          newShape.p1LabelHidden = true;
          newShape.p2LabelHidden = true;
        }
        if (activeTool === 'measure') {
          newShape.p1LabelHidden = true;
          newShape.p2LabelHidden = true;
          newShape.labelHidden = true;
        }
        cloudShapes.push(newShape);
        isDrawingMode = false;
        tempPoints = [];
        currentPointer = null;
        drawBtn.classList.remove('active');
        drawBtn.textContent = '✏️ 畫線工具';
        drawCanvas.classList.remove('drawing-active');
        renderDrawings();
        renderDrawingsList();
        updateStatusText();
        persistCurrentDrawingsAndLabels();
        return true;
      }
    }

    const hit = hitTest(x, y);
    if (!hit) {
      if (selectedTarget) setSelectedTarget(null);
      return false;
    }

    const now = Date.now();
    const hKey = getTargetKey(hit);
    const isDoubleTap = !isTouch ? false : (hKey === lastMobileTapKey && (now - lastMobileTapTime) < 360);
    lastMobileTapKey = hKey;
    lastMobileTapTime = now;

    if (hit.kind === 'shape' && cloudShapes[hit.index]?.type === 'textBox' && isDoubleTap) {
      openTextModal(cloudShapes[hit.index].p1, hit.index);
      return true;
    }

    if (isTouch) {
      const alreadySelected = selectedTarget && getTargetKey(selectedTarget) === hKey;
      const alreadyArmed = mobileArmedTarget && getTargetKey(mobileArmedTarget) === hKey;
      if (!alreadySelected && !alreadyArmed) {
        selectedTarget = hit;
        mobileArmedTarget = hit;
        deleteSelectedBtn.disabled = !selectedTarget;
        syncPriceLinesStyle();
        renderDrawings();
        renderDrawingsList();
        return false;
      }
      mobileArmedTarget = hit;
    }

    setSelectedTarget(hit);
    isDraggingPoint = true;
    dragStartPoint = pt;

    if (hit.kind === 'shape') {
      dragMode = 'shape';
      dragOrigShape = JSON.parse(JSON.stringify(cloudShapes[hit.index]));
      pushUndoSnapshot();
    } else if (hit.kind === 'priceLine') {
      dragMode = 'priceLine';
      dragOrigPrice = cloudLines[hit.index]?.price;
      pushUndoSnapshot();
    } else if (hit.kind === 'marker') {
      dragMode = 'marker';
      dragOrigMarker = getMarkerCfg(hit.markerKey);
      pushUndoSnapshot();
    }
    return true;
  }

  function handleCanvasPointerMove(clientX, clientY) {
    const rect = drawCanvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const pt = chartToPoint(x, y);

    if (isDrawingMode && tempPoints.length > 0) {
      currentPointer = pt;
      renderDrawings();
      return true;
    }

    if (isDraggingPoint && selectedTarget && dragStartPoint) {
      const dxPt = {
        dt: (pt.time != null && dragStartPoint.time != null) ? (Number(pt.time) - Number(dragStartPoint.time)) : 0,
        dl: (pt.logical != null && dragStartPoint.logical != null) ? (Number(pt.logical) - Number(dragStartPoint.logical)) : 0,
        curPt: pt
      };
      const dyPt = (pt.price != null && dragStartPoint.price != null) ? (Number(pt.price) - Number(dragStartPoint.price)) : 0;

      if (dragMode === 'shape' && dragOrigShape && cloudShapes[selectedTarget.index]) {
        cloudShapes[selectedTarget.index] = applyShapeMove(dragOrigShape, dxPt, dyPt, selectedTarget.subPart, selectedTarget.ratioIdx);
        renderDrawings();
        return true;
      } else if (dragMode === 'priceLine' && dragOrigPrice != null && cloudLines[selectedTarget.index]) {
        const nextPrice = Number((Number(dragOrigPrice) + dyPt).toFixed(4));
        cloudLines[selectedTarget.index].price = nextPrice;
        if (priceLines[selectedTarget.index]) {
          priceLines[selectedTarget.index].applyOptions({ price: nextPrice });
        }
        renderDrawingsList();
        return true;
      } else if (dragMode === 'marker' && selectedTarget.markerKey) {
        const base = dragOrigMarker?.pos || pt;
        markerLabelsState[selectedTarget.markerKey] = {
          ...getMarkerCfg(selectedTarget.markerKey),
          pos: {
            time: base.time != null ? Number(base.time) + dxPt.dt : pt.time,
            logical: base.logical != null ? Number(base.logical) + dxPt.dl : pt.logical,
            price: pt.price != null ? Number(pt.price) : base.price
          }
        };
        renderDrawings();
        return true;
      }
    }

    const hov = hitTest(x, y);
    const prevKey = getTargetKey(hoveredTarget);
    const nextKey = getTargetKey(hov);
    if (prevKey !== nextKey) {
      hoveredTarget = hov;
      drawCanvas.style.cursor = hov ? 'grab' : (isDrawingMode ? 'crosshair' : 'default');
      syncPriceLinesStyle();
      renderDrawings();
    }
    return false;
  }

  async function handleCanvasPointerUp() {
    if (!isDraggingPoint) return;
    isDraggingPoint = false;
    const mode = dragMode;
    dragMode = null;
    dragStartPoint = null;
    dragOrigShape = null;
    dragOrigPrice = null;
    dragOrigMarker = null;

    if (mode === 'shape' || mode === 'priceLine' || mode === 'marker') {
      renderDrawings();
      renderDrawingsList();
      updateStatusText();
      await persistCurrentDrawingsAndLabels();
    }
  }

  drawCanvas.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    if (handleCanvasPointerDown(e.clientX, e.clientY, false)) {
      e.preventDefault();
      e.stopPropagation();
    }
  });
  window.addEventListener('mousemove', e => handleCanvasPointerMove(e.clientX, e.clientY));
  window.addEventListener('mouseup', () => handleCanvasPointerUp());

  drawCanvas.addEventListener('dblclick', e => {
    const rect = drawCanvas.getBoundingClientRect();
    const hit = hitTest(e.clientX - rect.left, e.clientY - rect.top);
    if (hit?.kind === 'shape' && cloudShapes[hit.index]?.type === 'textBox') {
      e.preventDefault();
      e.stopPropagation();
      openTextModal(cloudShapes[hit.index].p1, hit.index);
    }
  });

  drawCanvas.addEventListener('touchstart', e => {
    if (!e.touches || e.touches.length !== 1) return;
    const t = e.touches[0];
    if (handleCanvasPointerDown(t.clientX, t.clientY, true)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, { passive: false });
  window.addEventListener('touchmove', e => {
    if (!isDraggingPoint && !(isDrawingMode && tempPoints.length > 0)) return;
    if (!e.touches || e.touches.length !== 1) return;
    const t = e.touches[0];
    if (handleCanvasPointerMove(t.clientX, t.clientY)) {
      e.preventDefault();
    }
  }, { passive: false });
  window.addEventListener('touchend', () => handleCanvasPointerUp());

  async function deleteTargetItem(target) {
    if (!target) return;
    pushUndoSnapshot();

    if (target.kind === 'priceLine') {
      const idx = target.index;
      if (cloudLines[idx]) {
        if (priceLines[idx]) candleSeries.removePriceLine(priceLines[idx]);
        cloudLines.splice(idx, 1);
        priceLines.splice(idx, 1);
      }
    } else if (target.kind === 'shape') {
      const idx = target.index;
      const shape = cloudShapes[idx];
      if (!shape) return;

      if (target.subPart === 'p1Label') {
        shape.p1LabelHidden = true;
        delete shape.p1LabelPos;
      } else if (target.subPart === 'p2Label') {
        shape.p2LabelHidden = true;
        delete shape.p2LabelPos;
      } else if (target.subPart === 'midLabel') {
        shape.showMidLine = false;
        delete shape.midPricePos;
      } else if (target.subPart === 'measureLabel') {
        shape.labelHidden = true;
        delete shape.labelPos;
      } else if ((target.subPart === 'ratioLine' || target.subPart === 'ratioLabel') && target.ratioIdx != null) {
        ensureRectRatioConfigs(shape);
        const cfg = shape.ratioConfigs[target.ratioIdx];
        if (cfg) {
          if (target.subPart === 'ratioLabel') {
            cfg.showLabel = false;
            cfg.labelPos = null;
          } else {
            cfg.showLine = false;
            cfg.showLabel = false;
            cfg.labelPos = null;
          }
        }
      } else {
        cloudShapes.splice(idx, 1);
      }
    } else if (target.kind === 'marker' && target.markerKey) {
      markerLabelsState[target.markerKey] = {
        ...getMarkerCfg(target.markerKey),
        hidden: true
      };
    }

    selectedTarget = null;
    hoveredTarget = null;
    mobileArmedTarget = null;
    deleteSelectedBtn.disabled = true;
    syncPriceLinesStyle();
    renderDrawings();
    renderDrawingsList();
    updateStatusText();
    await persistCurrentDrawingsAndLabels();
  }

  deleteSelectedBtn.onclick = () => deleteTargetItem(selectedTarget);

  if (restoreLabelsBtn) {
    restoreLabelsBtn.onclick = restoreAllPriceLabelsAndParts;
  }

  clearBtn.onclick = async () => {
    if (!confirm(`確定要清除「${currentName} (${TF_NAMES[currentInterval] || currentInterval})」此週期所有線圖與水平線嗎？`)) return;
    pushUndoSnapshot();
    priceLines.forEach(l => candleSeries.removePriceLine(l));
    priceLines = [];
    cloudLines = [];
    cloudShapes = [];
    selectedTarget = null;
    hoveredTarget = null;
    mobileArmedTarget = null;
    deleteSelectedBtn.disabled = true;
    renderDrawings();
    renderDrawingsList();
    updateStatusText();
    await persistCurrentDrawingsAndLabels();
  };

  manageListBtn.onclick = () => {
    drawingsPanel.classList.toggle('open');
    renderDrawingsList();
  };
  closePanelBtn.onclick = () => drawingsPanel.classList.remove('open');

  function renderDrawingsList() {
    if (!drawingsListEl) return;
    drawingsListEl.innerHTML = '';

    const entries = [];
    cloudShapes.forEach((s, idx) => {
      const title = s.type === 'textBox'
        ? `文字：${(s.text || '').slice(0, 12)}`
        : (SHAPE_LABELS[s.type] || s.type);
      const sub = s.type === 'vline'
        ? formatVlineBottomDate(s.p1)
        : (s.p1?.price != null ? fmtPrice(s.p1.price) : '');
      entries.push({ kind: 'shape', index: idx, title, sub, color: s.color || '#2962ff' });
    });
    cloudLines.forEach((l, idx) => {
      entries.push({ kind: 'priceLine', index: idx, title: '水平線', sub: fmtPrice(l.price), color: l.color || '#2962ff' });
    });

    if (!entries.length) {
      drawingsListEl.innerHTML = '<div style="color:#9598a1;font-size:12px;padding:8px;">此週期尚無繪圖項目</div>';
      return;
    }

    entries.forEach(ent => {
      const row = document.createElement('div');
      row.className = 'drawing-item';
      const isSel = selectedTarget?.kind === ent.kind && selectedTarget?.index === ent.index;
      if (isSel) {
        row.style.background = 'rgba(255, 235, 59, 0.12)';
        row.style.borderColor = '#ffeb3b';
      }

      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.dataset.kind = ent.kind;
      chk.dataset.index = String(ent.index);

      const dot = document.createElement('span');
      dot.style.cssText = `display:inline-block;width:10px;height:10px;border-radius:50%;background:${ent.color};`;

      const lbl = document.createElement('span');
      lbl.style.cssText = 'flex:1;cursor:pointer;font-size:12px;color:#e0e3eb;';
      lbl.textContent = `${ent.title} ${ent.sub ? `(${ent.sub})` : ''}`;
      lbl.onclick = () => {
        setSelectedTarget({ kind: ent.kind, index: ent.index });
        const targetObj = ent.kind === 'shape' ? cloudShapes[ent.index] : cloudLines[ent.index];
        const pt = targetObj?.p1 || (targetObj?.price != null ? { price: targetObj.price, logical: lastCandles.length - 1 } : null);
        if (pt?.logical != null) {
          mainChart.timeScale().scrollToPosition(Math.max(0, lastCandles.length - 1 - Number(pt.logical)), true);
        }
      };

      row.append(chk, dot, lbl);
      drawingsListEl.appendChild(row);
    });
  }

  delCheckedBtn.onclick = async () => {
    const checked = Array.from(drawingsListEl.querySelectorAll('input[type="checkbox"]:checked'));
    if (!checked.length) return;
    pushUndoSnapshot();

    const delShapeIdxs = new Set(checked.filter(c => c.dataset.kind === 'shape').map(c => Number(c.dataset.index)));
    const delLineIdxs = new Set(checked.filter(c => c.dataset.kind === 'priceLine').map(c => Number(c.dataset.index)));

    if (delShapeIdxs.size) {
      cloudShapes = cloudShapes.filter((_, i) => !delShapeIdxs.has(i));
    }
    if (delLineIdxs.size) {
      cloudLines = cloudLines.filter((_, i) => {
        if (delLineIdxs.has(i) && priceLines[i]) candleSeries.removePriceLine(priceLines[i]);
        return !delLineIdxs.has(i);
      });
      priceLines = [];
      cloudLines.forEach(item => priceLines.push(createSolidPriceLine(item, false)));
    }
    selectedTarget = null;
    deleteSelectedBtn.disabled = true;
    syncPriceLinesStyle();
    renderDrawings();
    renderDrawingsList();
    updateStatusText();
    await persistCurrentDrawingsAndLabels();
  };

  // ===== 指標計算與更新 =====
  function calcSMA(data, period) {
    const res = [];
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      sum += data[i].close;
      if (i >= period) sum -= data[i - period].close;
      if (i >= period - 1) res.push({ time: data[i].time, value: sum / period });
    }
    return res;
  }

  function calcBB(data, period = 20, mult = 2) {
    const upper = [], mid = [], lower = [];
    for (let i = period - 1; i < data.length; i++) {
      let sum = 0;
      for (let j = i - period + 1; j <= i; j++) sum += data[j].close;
      const mean = sum / period;
      let sq = 0;
      for (let j = i - period + 1; j <= i; j++) sq += (data[j].close - mean) ** 2;
      const sd = Math.sqrt(sq / period);
      upper.push({ time: data[i].time, value: mean + mult * sd });
      mid.push({ time: data[i].time, value: mean });
      lower.push({ time: data[i].time, value: mean - mult * sd });
    }
    return { upper, mid, lower };
  }

  function updateSubIndicator(candles) {
    subLine1Series.setData([]);
    subLine2Series.setData([]);
    subLine3Series.setData([]);
    subHistSeries.setData([]);

    if (!candles.length) return;

    if (currentSubMode === 'kd') {
      const kData = [], dData = [];
      let prevK = 50, prevD = 50;
      for (let i = 0; i < candles.length; i++) {
        const start = Math.max(0, i - 8);
        let low9 = Infinity, high9 = -Infinity;
        for (let j = start; j <= i; j++) {
          if (candles[j].low < low9) low9 = candles[j].low;
          if (candles[j].high > high9) high9 = candles[j].high;
        }
        const rsv = high9 === low9 ? 50 : ((candles[i].close - low9) / (high9 - low9)) * 100;
        const k = prevK * (2 / 3) + rsv * (1 / 3);
        const d = prevD * (2 / 3) + k * (1 / 3);
        prevK = k;
        prevD = d;
        kData.push({ time: candles[i].time, value: k });
        dData.push({ time: candles[i].time, value: d });
      }
      subLine1Series.setData(kData);
      subLine2Series.setData(dData);
    } else if (currentSubMode === 'macd') {
      const ema = (arr, p) => {
        const k = 2 / (p + 1);
        let prev = arr[0].close;
        return arr.map((b, idx) => {
          prev = idx === 0 ? b.close : b.close * k + prev * (1 - k);
          return { time: b.time, value: prev };
        });
      };
      const e12 = ema(candles, 12), e26 = ema(candles, 26);
      const dif = e12.map((d, i) => ({ time: d.time, value: d.value - e26[i].value }));
      const k = 2 / 10;
      let prevDea = dif[0].value;
      const dea = dif.map((d, i) => {
        prevDea = i === 0 ? d.value : d.value * k + prevDea * (1 - k);
        return { time: d.time, value: prevDea };
      });
      const osc = dif.map((d, i) => {
        const v = (d.value - dea[i].value) * 2;
        return { time: d.time, value: v, color: v >= 0 ? 'rgba(239,83,80,0.75)' : 'rgba(38,166,154,0.75)' };
      });
      subLine1Series.setData(dif);
      subLine2Series.setData(dea);
      subHistSeries.setData(osc);
    } else if (currentSubMode === 'rsi') {
      const rsi = [];
      let avgGain = 0, avgLoss = 0;
      for (let i = 1; i < candles.length; i++) {
        const chg = candles[i].close - candles[i - 1].close;
        const gain = Math.max(0, chg), loss = Math.max(0, -chg);
        if (i <= 14) {
          avgGain += gain / 14;
          avgLoss += loss / 14;
          if (i === 14) {
            const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
            rsi.push({ time: candles[i].time, value: 100 - 100 / (1 + rs) });
          }
        } else {
          avgGain = (avgGain * 13 + gain) / 14;
          avgLoss = (avgLoss * 13 + loss) / 14;
          const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
          rsi.push({ time: candles[i].time, value: 100 - 100 / (1 + rs) });
        }
      }
      subLine1Series.setData(rsi);
    } else if (currentSubMode === 'vol_ma') {
      const v5 = [], v20 = [];
      let s5 = 0, s20 = 0;
      for (let i = 0; i < candles.length; i++) {
        const vol = candles[i].volume || 0;
        s5 += vol; if (i >= 5) s5 -= (candles[i - 5].volume || 0);
        s20 += vol; if (i >= 20) s20 -= (candles[i - 20].volume || 0);
        if (i >= 4) v5.push({ time: candles[i].time, value: s5 / 5 });
        if (i >= 19) v20.push({ time: candles[i].time, value: s20 / 20 });
      }
      subLine1Series.setData(v5);
      subLine2Series.setData(v20);
    }
  }

  function updateLegends(bar, hoverTime = null) {
    if (!bar) return;
    const col = getCandleColor(bar);
    const ts = hoverTime || bar.time;
    let dateStr = '';
    if (typeof ts === 'number') {
      dateStr = currentInterval === '60m'
        ? `${formatYmd(ts)} ${String(new Date(ts * 1000).getHours()).padStart(2, '0')}:00`
        : formatYmd(ts);
    }
    ohlcLegend.innerHTML = `<span style="color:#fff;font-weight:700;">${currentName}</span> <span style="color:#9598a1;">${dateStr}</span> ` +
      `<span style="color:${col};">開 ${fmtPrice(bar.open)} 高 ${fmtPrice(bar.high)} 低 ${fmtPrice(bar.low)} 收 ${fmtPrice(bar.close)}</span>`;
    volLegend.innerHTML = `<span style="color:${getVolColor(bar)};">量 ${Math.round(bar.volume || 0).toLocaleString()}</span>`;
    subLegend.innerHTML = `<span style="color:#90caf9;">附圖：${SUB_MODES.find(m => m.id === currentSubMode)?.label || currentSubMode}</span>`;
  }

  function updateStatusText() {
    const tfName = TF_NAMES[currentInterval] || currentInterval;
    const totalDrawings = cloudShapes.length + cloudLines.length;
    statusBadge.style.color = '#90caf9';
    statusBadge.textContent = `✅ ${currentName} (${currentSymbol}) · ${tfName} · 繪圖 ${totalDrawings} 筆`;
  }

  // ===== 同步主圖、成交量、附圖的時間軸與十字游標 =====
  mainChart.timeScale().subscribeVisibleLogicalRangeChange(range => {
    if (!range || isSyncingRange) return;
    isSyncingRange = true;
    try {
      volumeChart.timeScale().setVisibleLogicalRange(range);
      if (!isSingleChartMode && subIndicatorContainer.style.display !== 'none') {
        subChart.timeScale().setVisibleLogicalRange(range);
      }
    } catch (e) {}
    isSyncingRange = false;
    renderDrawings();
  });

  volumeChart.timeScale().subscribeVisibleLogicalRangeChange(range => {
    if (!range || isSyncingRange) return;
    isSyncingRange = true;
    try {
      mainChart.timeScale().setVisibleLogicalRange(range);
      if (!isSingleChartMode && subIndicatorContainer.style.display !== 'none') {
        subChart.timeScale().setVisibleLogicalRange(range);
      }
    } catch (e) {}
    isSyncingRange = false;
    renderDrawings();
  });

  subChart.timeScale().subscribeVisibleLogicalRangeChange(range => {
    if (!range || isSyncingRange) return;
    isSyncingRange = true;
    try {
      mainChart.timeScale().setVisibleLogicalRange(range);
      volumeChart.timeScale().setVisibleLogicalRange(range);
    } catch (e) {}
    isSyncingRange = false;
    renderDrawings();
  });

  mainChart.subscribeCrosshairMove(param => {
    if (!param || !param.time) {
      if (lastCandles.length) updateLegends(lastCandles.at(-1));
      if (!isSyncingCrosshair) {
        isSyncingCrosshair = true;
        try {
          volumeChart.clearCrosshairPosition();
          subChart.clearCrosshairPosition();
        } catch (e) {}
        isSyncingCrosshair = false;
      }
      return;
    }
    const bar = param.seriesData?.get(candleSeries) || lastCandles.find(c => c.time === param.time);
    if (bar) updateLegends(bar, param.time);
    if (!isSyncingCrosshair) {
      isSyncingCrosshair = true;
      try {
        const vBar = lastCandles.find(c => c.time === param.time);
        if (vBar) {
          volumeChart.setCrosshairPosition(vBar.volume || 0, param.time, volumeSeries);
          subChart.setCrosshairPosition(vBar.close, param.time, subLine1Series);
        }
      } catch (e) {}
      isSyncingCrosshair = false;
    }
  });

  // ===== 載入股票資料與雲端繪圖 =====
  async function loadDrawingsForCurrent() {
    priceLines.forEach(l => candleSeries.removePriceLine(l));
    priceLines = [];
    cloudLines = [];
    cloudShapes = [];
    markerLabelsState = getDefaultMarkerLabels();
    selectedTarget = null;
    hoveredTarget = null;
    mobileArmedTarget = null;
    deleteSelectedBtn.disabled = true;

    try {
      const snap = await getDrawDocRef(currentSymbol, currentInterval).get();
      if (snap.exists) {
        const norm = normalizeRawDrawings(snap.data(), currentInterval);
        cloudLines = norm.lines;
        cloudShapes = norm.shapes;
        markerLabelsState = { ...getDefaultMarkerLabels(), ...norm.markerLabels };
        cloudLines.forEach(item => priceLines.push(createSolidPriceLine(item, false)));
      }
    } catch (e) {
      console.warn('讀取雲端繪圖失敗:', e);
    }

    syncPriceLinesStyle();
    renderDrawings();
    renderDrawingsList();
  }

  async function switchSymbol(rawSym) {
    const sym = normalizeSymbolCode(rawSym || currentSymbol);
    currentSymbol = sym;
    currentInterval = intervalSelect.value || '1d';

    await initWatchlistGroups();
    const matchedWl = findWatchlistItem(sym);
    if (matchedWl) {
      activeGroupId = matchedWl.group.id;
      currentName = matchedWl.item.label || sym;
    } else {
      const opt = Array.from(symbolSelect.options).find(o => normalizeSymbolCode(o.value) === sym);
      currentName = opt ? (opt.textContent || sym).replace(/\s*\([^)]+\)\s*$/, '') : ((await window.MarketAPI.lookupSymbolName(sym, symbolSelect, favMap)) || sym);
    }

    if (Array.from(symbolSelect.options).some(o => o.value === sym)) {
      symbolSelect.value = sym;
    }
    updateFavButtonState();
    renderGroupSwitcherBar();

    statusBadge.style.color = '#ffeb3b';
    statusBadge.textContent = `⏳ 載入 ${currentName} (${sym})...`;

    try {
      const candles = await window.MarketAPI.fetchCandles(sym, currentInterval);
      if (!candles || !candles.length) throw new Error('無歷史K棒資料');
      lastCandles = candles;

      candleSeries.setData(candles.map(c => ({
        time: c.time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        color: getCandleColor(c),
        wickColor: getCandleColor(c),
        borderColor: getCandleColor(c)
      })));

      volumeSeries.setData(candles.map(c => ({
        time: c.time,
        value: c.volume || 0,
        color: getVolColor(c)
      })));

      const ma5 = toggleMa.checked ? calcSMA(candles, 5) : [];
      const ma10 = toggleMa.checked ? calcSMA(candles, 10) : [];
      const ma20 = toggleMa.checked ? calcSMA(candles, 20) : [];
      const ma60 = toggleMa.checked ? calcSMA(candles, 60) : [];
      const ma240 = toggleMa.checked ? calcSMA(candles, 240) : [];
      lastMa20 = ma20;
      lastMa60 = ma60;

      ma5Series.setData(ma5);
      ma10Series.setData(ma10);
      ma20Series.setData(ma20);
      ma60Series.setData(ma60);
      ma240Series.setData(ma240);

      if (toggleBb.checked) {
        const bb = calcBB(candles, 20, 2);
        bbUpperSeries.setData(bb.upper);
        bbMidSeries.setData(bb.mid);
        bbLowerSeries.setData(bb.lower);
      } else {
        bbUpperSeries.setData([]);
        bbMidSeries.setData([]);
        bbLowerSeries.setData([]);
      }

      updateSubIndicator(candles);
      updateLegends(candles.at(-1));
      await loadDrawingsForCurrent();
      updateStatusText();

      const total = candles.length;
      const barsToShow = Math.min(total, 130);
      mainChart.timeScale().setVisibleLogicalRange({
        from: Math.max(0, total - barsToShow),
        to: total + 6
      });
      resizeAllCharts();
    } catch (e) {
      statusBadge.style.color = '#ef5350';
      statusBadge.textContent = `❌ ${currentName} 載入失敗：${e.message}`;
    }
  }

  symbolSelect.onchange = () => {
    if (symbolSelect.value) switchSymbol(symbolSelect.value);
  };
  intervalSelect.onchange = () => {
    currentInterval = intervalSelect.value;
    switchSymbol(currentSymbol);
  };
  searchBtn.onclick = () => {
    const val = (customInput.value || '').trim();
    if (val) switchSymbol(val);
  };
  customInput.onkeydown = e => {
    if (e.key === 'Enter') searchBtn.click();
  };

  toggleMa.onchange = () => switchSymbol(currentSymbol);
  toggleBb.onchange = () => switchSymbol(currentSymbol);
  if (toggleDeduct) toggleDeduct.onchange = () => renderDrawings();

  window.addEventListener('keydown', e => {
    const tag = document.activeElement?.tagName?.toLowerCase();
    const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';

    if (e.key === 'Escape') {
      if (textModalBackdrop?.classList.contains('open')) {
        closeTextModal();
        return;
      }
      if (watchlistBackdrop?.classList.contains('open')) {
        watchlistBackdrop.classList.remove('open');
        return;
      }
      if (isDrawingMode) {
        isDrawingMode = false;
        tempPoints = [];
        currentPointer = null;
        drawBtn.classList.remove('active');
        drawBtn.textContent = '✏️ 畫線工具';
        drawCanvas.classList.remove('drawing-active');
        updateStatusText();
        renderDrawings();
        return;
      }
      if (selectedTarget) {
        setSelectedTarget(null);
      }
      return;
    }

    if (isTyping) return;

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undoLastAction();
      return;
    }

    if (e.key === 'Backspace' || e.key === 'Delete') {
      if (selectedTarget) {
        e.preventDefault();
        deleteTargetItem(selectedTarget);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      cycleWatchlistSymbol(-1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      cycleWatchlistSymbol(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      cycleTimeframe(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      cycleTimeframe(1);
    }
  });

  window.addEventListener('resize', () => {
    syncMobileUI();
    resizeAllCharts();
  });

  initWatchlistGroups().then(() => {
    applyStandardChartLayout();
    switchSymbol(currentSymbol);
  });
}
