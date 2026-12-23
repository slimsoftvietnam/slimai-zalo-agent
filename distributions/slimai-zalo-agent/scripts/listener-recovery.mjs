// One listener, bounded reconnects only for observed transport failure 1006.
// No account/login/proxy/source changes. Other close codes require review.
export function attachRecovery(listener, { update, finish, schedule = setTimeout, cancel = clearTimeout,
  delays = [2000, 5000, 15000], stableMs = 60000, readinessMs = 30000, windowMs=180000, now = Date.now } = {}) {
  let retryTimer, stableTimer, readyTimer, windowTimer, attempts = 0, disposed = false;
  const clear = () => { for(const timer of [retryTimer,stableTimer,readyTimer,windowTimer])if(timer!==undefined)cancel(timer);retryTimer=stableTimer=readyTimer=windowTimer=undefined; };
  const dispose = () => { disposed = true; clear(); };
  const stop = reason => { dispose(); finish('needs_attention', reason); };
  const armReady=()=>{if(readyTimer!==undefined)cancel(readyTimer);readyTimer=schedule(()=>stop('Hết thời gian chờ Zalo protocol ready; cần rà soát kết nối.'),readinessMs);};
  const startAttempt=()=>{update({status:'connecting',ready:false});armReady();listener.start({retryOnClose:false});};
  const onConnected = () => {
    if (disposed) return;
    if (retryTimer !== undefined) cancel(retryTimer); retryTimer = undefined;
    update({status:'socket_open',ready:false,socketOpenedAt:new Date(now()).toISOString()});
  };
  const onReady = () => {
    if(disposed)return;
    if(readyTimer!==undefined)cancel(readyTimer);readyTimer=undefined;
    if(windowTimer!==undefined)cancel(windowTimer);windowTimer=undefined;
    update({ status: 'connected', ready:true, lastReadyAt:new Date(now()).toISOString(), connectedAt: new Date(now()).toISOString(), reason: null, reconnectAttempts: attempts, reconnectPending: false });
    if (stableTimer !== undefined) cancel(stableTimer);
    stableTimer = schedule(() => { if (!disposed) { attempts = 0; update({ reconnectAttempts: 0 }); } }, stableMs);
  };
  const onDisconnected = code => {
    if (disposed) return;
    if (stableTimer !== undefined) cancel(stableTimer); stableTimer = undefined;
    if(readyTimer!==undefined)cancel(readyTimer);readyTimer=undefined;
    update({ status: 'reconnecting', ready:false, closeCode: code, disconnectedAt: new Date(now()).toISOString() });
  };
  const onClosed = code => {
    if (disposed) return;
    if(readyTimer!==undefined)cancel(readyTimer);readyTimer=undefined;
    if (Number(code) !== 1006) { stop(`Kết nối đóng mã ${code}; không tự nối lại phiên xung đột hoặc lỗi chưa phân loại.`); return; }
    if (retryTimer !== undefined) return;
    if (attempts >= delays.length) { stop('WebSocket 1006 vẫn lỗi sau số lần nối lại cho phép; cần kiểm tra mạng/phiên.'); return; }
    const delay = delays[attempts++];
    if(windowTimer===undefined)windowTimer=schedule(()=>stop('Hết cửa sổ phục hồi kết nối; dừng để kiểm tra.'),windowMs);
    update({ status: 'reconnecting', closeCode: 1006, reconnectAttempts: attempts, reconnectPending: true, reason: 'WebSocket đóng bất thường; đang thử nối lại có giới hạn.' });
    retryTimer = schedule(() => {
      retryTimer = undefined;
      if (disposed) return;
      try { startAttempt(); }
      catch (error) { stop('Không khởi động lại được listener: ' + String(error.message).replace(/\+?\d{8,}/g, '[ẩn]')); }
    }, delay);
  };
  listener.on('connected', onConnected);
  listener.on('cipher_key',onReady);
  listener.on('disconnected', onDisconnected);
  listener.on('closed', onClosed);
  return { dispose, start: () => { if (disposed) throw Error('Recovery controller already disposed'); startAttempt(); } };
}
