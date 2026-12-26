/* 离线演示数据。所有阈值、变化幅度及恢复速度仅用于模拟。 */
(() => {
  'use strict';

  const rules = {
    do:   { title: '溶解氧偏低', device: 'aerator', fault: 3.8, step: 0.25, normal: n => n >= 5 },
    temp: { title: '水温偏高', device: 'pump', fault: 32, step: -0.4, normal: n => n <= 30 }
  };
  const devices = { aerator: '增氧机', feeder: '投饵机', pump: '水泵' };
  const receipt = (device, on) => devices[device] + (on ? '已开启' : '已关闭');
  const feedbackDelay = 1500;

  function seed() {
    const now = Date.now();
    const ago = minutes => now - minutes * 60000;
    const ponds = [
      ['A01', '加州鲈',    8.6, 86, 6.82, 26.5, 7.6, 0.12, true,  false, false],
      ['A02', '草鱼',     10.2, 92, 6.46, 27.1, 7.8, 0.10, false, true,  true ],
      ['A03', '加州鲈',    8.4, 79, 6.32, 32.0, 7.5, 0.13, true,  false, false],
      ['B01', '南美白对虾', 6.5, 53, 6.71, 27.2, 7.9, 0.09, true,  false, true ],
      ['B02', '南美白对虾', 6.8, 48, 3.80, 26.9, 7.8, 0.15, false, false, false],
      ['B03', '罗氏沼虾',   7.5, 61, 6.58, 27.3, 7.7, 0.11, true,  true,  true ]
    ].map(([id, species, area, days, oxygen, temp, ph, nh3, aerator, pump, auto]) => ({
      id, species, area, days, metrics: { do: oxygen, temp, ph, nh3 },
      devices: { aerator, feeder: false, pump }, auto
    }));
    const alerts = [
      ['B02', 'do',   3.8,   3, null],
      ['A03', 'temp', 32,   12, null],
      ['B01', 'do',   4.2,  43,  35],
      ['A02', 'temp', 31,   86,  72],
      ['A01', 'do',   4.6, 130, 124]
    ].map(([pondId, key, value, start, end], i) => ({
      id: 'a' + i, pondId, key, value, title: rules[key].title, at: ago(start),
      status: end ? 'resolved' : 'open', resolvedAt: end ? ago(end) : null
    }));
    const logs = [
      ['A02', 'feeder',  false, '定时',   8],
      ['A02', 'feeder',  true,  '定时',  15],
      ['B01', 'aerator', true,  '联动',  43],
      ['A02', 'pump',    true,  '联动',  86],
      ['A01', 'aerator', true,  '手动', 128]
    ].map(([pondId, device, on, source, mins], i) => ({
      id: 'l' + i, pondId, device, on, source, at: ago(mins), status: 'done',
      finishedAt: ago(mins) + feedbackDelay, detail: receipt(device, on)
    }));
    return { ponds, alerts, logs, faults: [], seq: 10 };
  }

  const storageKey = 'aquafarm.sim.v1';
  const subscribers = new Set();
  const timers = new Set();
  let state = restore();
  const pond = id => state.ponds.find(p => p.id === id);
  const busy = (pondId, device) => state.logs.find(l =>
    l.status === 'pending' && l.pondId === pondId && l.device === device);
  const openFault = (pondId, device) => state.faults.find(f =>
    f.pondId === pondId && f.device === device && f.repairedAt === null);
  const isFault = (pondId, device) => Boolean(openFault(pondId, device));

  function restore() {
    try {
      const saved = JSON.parse((window.FarmStore || localStorage).getItem(storageKey));
      if (saved?.ponds?.length === 6 && Array.isArray(saved.logs) &&
          Array.isArray(saved.alerts) && Number.isInteger(saved.seq)) {
        // 保留旧演示存档，按当时的模拟延时补全回执时间。
        if (!Array.isArray(saved.faults)) saved.faults = [];
        for (const log of saved.logs) {
          log.finishedAt ??= log.status === 'pending' ? null : log.at + feedbackDelay;
        }
        return saved;
      }
    } catch { /* 禁用存储时仍可在当前页面操作。 */ }
    return seed();
  }

  function publish() {
    try { (window.FarmStore || localStorage).setItem(storageKey, JSON.stringify(state)); } catch {}
    for (const callback of subscribers) callback();
  }

  function subscribe(callback) {
    subscribers.add(callback);
    return () => subscribers.delete(callback);
  }

  function reset() {
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    state = seed();
    publish();
  }

  function ack(id) {
    const alert = state.alerts.find(a => a.id === id);
    if (alert?.status !== 'open') return false;
    alert.status = 'ack';
    publish();
    return true;
  }

  function fault(pondId, device) {
    const p = pond(pondId);
    if (!p || !Object.hasOwn(devices, device) || isFault(pondId, device)) return false;
    const event = { id: 'f' + ++state.seq, pondId, device, at: Date.now(), repairedAt: null };
    state.faults.unshift(event);
    p.devices[device] = false;
    // 拒动可能发生在下发与反馈之间。检修完成不能使旧指令变成成功。
    const pending = busy(pondId, device);
    if (pending?.on) pending.faultId ??= event.id;
    relink(p, device);
    publish();
    return true;
  }

  function repair(pondId, device) {
    const event = openFault(pondId, device);
    if (!event) return false;
    event.repairedAt = Date.now();
    relink(pond(pondId), device);
    publish();
    return true;
  }

  // 下发只代表请求，收到运行反馈才更新设备状态。刷新按原下发时间补足等待时长。
  function waitForReceipt(log) {
    const timer = setTimeout(() => {
      timers.delete(timer);
      const p = pond(log.pondId);
      log.finishedAt = Date.now();
      if (log.faultId) {
        log.status = 'failed';
        log.detail = devices[log.device] + '启动失败，未收到运行反馈';
        relink(p, log.device);
      } else {
        p.devices[log.device] = log.on;
        log.status = 'done';
        log.detail = receipt(log.device, log.on);
      }
      publish();
    }, Math.max(0, log.at + feedbackDelay - Date.now()));
    timers.add(timer);
  }

  function dispatch(pondId, device, on, source) {
    const p = pond(pondId);
    const log = { id: 'l' + ++state.seq, pondId, device, on, source, at: Date.now() };
    const reject = detail => ({ ...log, status: 'failed', finishedAt: log.at, detail });
    if (!p || !Object.hasOwn(devices, device) || typeof on !== 'boolean' ||
        !['手动', '定时', '联动'].includes(source)) return reject('指令参数无效');
    if (busy(pondId, device)) return reject('已有指令等待回执');
    if (p.devices[device] === on) return reject(receipt(device, on));
    const incident = on && openFault(pondId, device);
    if (incident) log.faultId = incident.id;
    log.status = 'pending';
    log.finishedAt = null;
    log.detail = '已下发，等待设备回执';
    state.logs.unshift(log);
    waitForReceipt(log);
    return log;
  }

  function control(pondId, device, on, source = '手动') {
    const log = dispatch(pondId, device, on, source);
    if (log.status === 'pending') publish();
    return log;
  }

  const current = (id, key) => state.alerts.find(a =>
    a.pondId === id && a.key === key && a.status !== 'resolved');

  function link(p, device) {
    if (!p.auto || p.devices[device] || busy(p.id, device)) return;
    const incident = openFault(p.id, device);
    // 同一故障已有一次启动失败，等待检修后再联动。
    if (incident && state.logs.some(l => l.faultId === incident.id)) return;
    dispatch(p.id, device, true, '联动');
  }

  function relink(p, device) {
    const key = Object.keys(rules).find(k => rules[k].device === device);
    if (key && current(p.id, key)) link(p, device);
  }

  function setAuto(id, enabled) {
    const p = pond(id);
    if (!p || typeof enabled !== 'boolean') return false;
    p.auto = enabled;
    for (const key of Object.keys(rules)) {
      if (current(id, key)) link(p, rules[key].device);
    }
    publish();
    return true;
  }

  function trigger(pondId, key) {
    const p = pond(pondId);
    if (!p || !Object.hasOwn(rules, key) || current(pondId, key)) return false;
    const { device, fault, title } = rules[key];
    if (busy(pondId, device)) return false;
    p.devices[device] = false;
    p.metrics[key] = fault;
    state.alerts.unshift({
      id: 'a' + ++state.seq, pondId, key, title, value: fault, at: Date.now(),
      status: 'open', resolvedAt: null
    });
    link(p, device);
    publish();
    return true;
  }

  function drift(n, min, max, step) {
    const direction = n < min ? 1 : n > max ? -1 : Math.round(Math.random() * 2) - 1;
    return +(n + direction * step).toFixed(2);
  }

  // 外部每 2 秒采样一次。正常值小幅波动，异常值仅在设备生效后逐步恢复。
  function tick() {
    for (const p of state.ponds) {
      const m = p.metrics;
      for (const [key, rule] of Object.entries(rules)) {
        const alert = current(p.id, key);
        if (!alert) {
          if (key === 'do') m.do = drift(m.do, 6.2, 7.2, m.do < 6 ? 0.08 : 0.02);
          else if (m.temp > 28 || Math.random() < 0.12) m.temp = drift(m.temp, 26, 28, 0.1);
          continue;
        }
        link(p, rule.device);
        if (!p.devices[rule.device]) continue;
        m[key] = +(m[key] + rule.step).toFixed(2);
        if (rule.normal(m[key])) {
          alert.status = 'resolved';
          alert.resolvedAt = Date.now();
        }
      }
      if (Math.random() < 0.04) m.ph = drift(m.ph, 7.5, 7.9, 0.1);
      if (Math.random() < 0.06) m.nh3 = drift(m.nh3, 0.10, 0.14, 0.01);
    }
    publish();
  }

  window.Sim = {
    get ponds() { return state.ponds; },
    get alerts() { return state.alerts; },
    get logs() { return state.logs; },
    get faults() { return state.faults; },
    subscribe, reset, ack, control, setAuto, trigger, tick, fault, isFault, repair
  };
  state.logs.filter(l => l.status === 'pending').forEach(waitForReceipt);
  publish();
})();
