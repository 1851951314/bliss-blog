/**
 * 系统性能探针后台采样服务
 * 每 5 秒在后台采样一次主机运行时间、CPU 占用率、系统内存与 Node.js 进程内存并存入内存快照；
 * API 请求直接读取快照，零阻塞、零额外系统调用风暴。
 * 兼容 Linux（优先解析 /proc/stat）与非 Linux 本地开发环境（自动回退 os.cpus()）。
 */
import fs from 'fs';
import os from 'os';
import { getOnlineCount } from './sseHub';

/** 探针快照数据结构 */
export interface SystemStatsSnapshot {
  sampledAt: string;
  platform: string;
  release: string;
  arch: string;
  hostname: string;
  cpuModel: string;
  cpuCores: number;
  cpuUsagePercent: number;
  loadAvg: [number, number, number];
  uptimeSeconds: number;
  memory: {
    totalBytes: number;
    freeBytes: number;
    usedBytes: number;
    usagePercent: number;
  };
  processMemory: {
    rssBytes: number;
    heapUsedBytes: number;
    heapTotalBytes: number;
    externalBytes: number;
  };
  onlineCount: number;
}

interface CpuTotals {
  idle: number;
  total: number;
}

/**
 * 读取 CPU 累计时间片（Linux 优先读取 /proc/stat，其他平台回退 os.cpus()）
 */
function readCpuTotals(): CpuTotals {
  if (process.platform === 'linux') {
    try {
      const content = fs.readFileSync('/proc/stat', 'utf8');
      const firstLine = content.split('\n')[0];
      const parts = firstLine.trim().split(/\s+/).slice(1).map(Number);
      if (parts.length >= 4 && parts.every((n) => Number.isFinite(n))) {
        const idle = (parts[3] || 0) + (parts[4] || 0); // idle + iowait
        const total = parts.reduce((sum, n) => sum + n, 0);
        return { idle, total };
      }
    } catch {
      // 权限受限或读取失败时平滑回退到 os.cpus()
    }
  }

  let idle = 0;
  let total = 0;
  for (const cpu of os.cpus()) {
    idle += cpu.times.idle;
    total +=
      cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.idle + cpu.times.irq;
  }
  return { idle, total };
}

let prevCpu: CpuTotals | null = null;
let cachedSnapshot: SystemStatsSnapshot | null = null;
let sampleTimer: NodeJS.Timeout | null = null;

/**
 * 采集一次最新系统快照并更新内存缓存
 */
function collectSample(): void {
  const currentCpu = readCpuTotals();
  let cpuUsagePercent = 0;

  if (prevCpu) {
    const totalDiff = currentCpu.total - prevCpu.total;
    const idleDiff = currentCpu.idle - prevCpu.idle;
    if (totalDiff > 0) {
      cpuUsagePercent = Math.max(
        0,
        Math.min(100, Number((((totalDiff - idleDiff) / totalDiff) * 100).toFixed(1)))
      );
    }
  }
  prevCpu = currentCpu;

  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  const usedBytes = Math.max(0, totalBytes - freeBytes);
  const usagePercent = totalBytes > 0 ? Number(((usedBytes / totalBytes) * 100).toFixed(1)) : 0;

  const procMem = process.memoryUsage();
  const cpus = os.cpus();
  const load = os.loadavg();

  cachedSnapshot = {
    sampledAt: new Date().toISOString(),
    platform: os.platform(),
    release: os.release(),
    arch: os.arch(),
    hostname: os.hostname(),
    cpuModel: cpus[0]?.model || 'Generic CPU',
    cpuCores: cpus.length || 1,
    cpuUsagePercent,
    loadAvg: [
      Number((load[0] || 0).toFixed(2)),
      Number((load[1] || 0).toFixed(2)),
      Number((load[2] || 0).toFixed(2))
    ],
    uptimeSeconds: Math.floor(os.uptime()),
    memory: {
      totalBytes,
      freeBytes,
      usedBytes,
      usagePercent
    },
    processMemory: {
      rssBytes: procMem.rss,
      heapUsedBytes: procMem.heapUsed,
      heapTotalBytes: procMem.heapTotal,
      externalBytes: procMem.external
    },
    onlineCount: getOnlineCount()
  };
}

/**
 * 启动 5 秒周期后台探针采样定时器
 */
export function startSystemStatsSampler(): void {
  if (sampleTimer) return;
  collectSample();
  sampleTimer = setInterval(collectSample, 5000);
  sampleTimer.unref();
}

/**
 * 停止后台探针定时器
 */
export function stopSystemStatsSampler(): void {
  if (sampleTimer) {
    clearInterval(sampleTimer);
    sampleTimer = null;
  }
}

/**
 * 获取当前内存缓存的系统探针快照（在线人数实时附加最新值）
 */
export function getSystemStats(): SystemStatsSnapshot {
  if (!cachedSnapshot) {
    collectSample();
  }
  return {
    ...(cachedSnapshot as SystemStatsSnapshot),
    onlineCount: getOnlineCount()
  };
}
