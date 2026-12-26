// 仅在演示页面打开期间执行。设备状态与执行回执统一来自 Sim。
(() => {
  'use strict';
  const { Sim } = window;
  const key = 'aquafarm.plans.v1';
  const list = [];
  const remote = () => window.FarmStore?.remote === true;
  let commands = {}, snapshot = null;

  // 一起读取计划与在途指令编号，以便别页继续跟踪原来的启停回执。
  function pull() {
    try {
      const raw = (window.FarmStore || localStorage).getItem(key) ?? null;
      if (raw === snapshot) return false;
      const saved = raw === null ? { list: [], commands: {} } : JSON.parse(raw);
      if (!Array.isArray(saved?.list) || !saved.commands) return false;
      list.splice(0, list.length, ...saved.list);
      commands = saved.commands;
      snapshot = raw;
      return true;
    } catch { return false; }
  }

  function save() {
    if (remote()) return;
    try {
      const raw = JSON.stringify({ list, commands });
      (window.FarmStore || localStorage).setItem(key, raw);
      snapshot = raw;
    } catch { /* 无存储权限时仍可运行本次演示。 */ }
  }

  const pond = id => Sim.ponds.find(p => p.id === id);
  const active = p => p.status === 'waiting' || p.status === 'running';
  const reject = detail => ({ ok: false, detail });

  function add(pondId, device, at, until) {
    if (remote()) return reject('请通过管理端创建计划');
    pull();
    if (typeof device !== 'string' || !Object.hasOwn(pond(pondId)?.devices || {}, device))
      return reject('请选择有效的塘口和设备');
    if (![at, until].every(Number.isSafeInteger) || at < Date.now() || until <= at || until > 8.64e15)
      return reject('开始时间不能早于当前时间，结束时间须晚于开始时间');
    // 为 1.5 秒的关机回执预留时间，避免下一个计划抢占同一设备。
    if (list.some(p => active(p) && p.pondId === pondId && p.device === device &&
      at < p.until + 2000 && p.at < until + 2000))
      return reject('该设备已有计划，时间请至少间隔 2 秒');
    const id = 'p' + Date.now() + '-' + list.length;
    list.unshift({ id, pondId, device, at, until, status: 'waiting', detail: '等待开始' });
    save();
    return { ok: true, detail: '计划已创建' };
  }

  function cancel(id) {
    if (remote()) return false;
    pull();
    const p = list.find(item => item.id === id);
    if (p?.status !== 'waiting') return false;
    p.status = 'cancelled';
    p.detail = '已取消执行';
    save();
    return true;
  }

  function update(p, status, detail) {
    if (p.status === status && p.detail === detail) return false;
    Object.assign(p, { status, detail });
    if (!active(p)) delete commands[p.id];
    return true;
  }

  function send(p, on) {
    const log = Sim.control(p.pondId, p.device, on, '定时');
    if (log.status === 'failed') return update(p, 'failed', log.detail);
    commands[p.id] = log.id;
    return update(p, 'running', on ? '等待开启回执' : '等待关闭回执');
  }

  function step(p, now) {
    const isOn = pond(p.pondId)?.devices[p.device];
    if (p.status === 'waiting') {
      if (now < p.at) return false;
      if (now >= p.until) return update(p, 'failed', '已错过执行时段，未启动设备');
      if (isOn) return update(p, 'failed', '设备已开启，跳过本次计划');
      return send(p, true);
    }
    // 对照指令 ID，避免把其他人后来重新开启的设备关掉。
    const log = Sim.logs.find(l => l.id === commands[p.id]);
    if (!log) return update(p, 'failed', '未找到指令记录，计划已中止');
    if (log.status === 'pending') return false;
    if (log.status === 'failed') return update(p, 'failed', log.detail);
    if (!log.on) return update(p, 'done', '已按计划启停');
    const latest = Sim.logs.find(l => l.pondId === p.pondId && l.device === p.device);
    if (latest !== log || !isOn) return update(p, 'failed', '设备状态已变更，计划已中止');
    return now >= p.until ? send(p, false) : update(p, 'running', '设备运行中');
  }

  function tick() {
    if (remote()) return false;
    Sim.pull();
    const refreshed = pull();
    const now = Date.now();
    let changed = false;
    for (const p of list) if (active(p) && step(p, now)) changed = true;
    if (changed) save();
    return changed || refreshed;
  }

  function reset() {
    if (remote()) return false;
    pull();
    list.length = 0;
    commands = {};
    save();
  }

  pull();
  window.Plans = { list, add, cancel, tick, reset, pull };
})();
