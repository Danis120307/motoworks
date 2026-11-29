import 'dotenv/config';
import { spawn } from 'node:child_process';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

// Dev tool: ambil screenshot asli aplikasi untuk landing page.
// Jalankan dengan DATABASE_URL ke database demo dan server di PORT 3100.
const PORT = Number(process.env.CAPTURE_PORT || 3100);
const BASE = `http://localhost:${PORT}`;
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUT_DIR = path.join(process.cwd(), 'public', 'img', 'landing');
const PROFILE = path.join(process.env.TEMP || '.', `motoworks-chrome-${Date.now()}`);

const prisma = new PrismaClient();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForServer() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`${BASE}/login`);
      if (res.ok) return;
    } catch {
      // server belum siap
    }
    await sleep(500);
  }
  throw new Error('Server tidak siap.');
}

async function loginToken() {
  const res = await fetch(`${BASE}/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      email: process.env.SEED_OWNER_EMAIL || 'owner@motoworks.local',
      password: process.env.SEED_OWNER_PASSWORD || 'owner123',
    }),
    redirect: 'manual',
  });

  const cookies = res.headers.getSetCookie?.() ?? [];
  const token = cookies.map((c) => /(?:^|;\s*)token=([^;]+)/.exec(c)?.[1]).find(Boolean);
  if (!token) throw new Error(`Login gagal (status ${res.status}).`);
  return token;
}

async function waitForDebugger() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch('http://127.0.0.1:9222/json/list');
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page');
      if (page) return page;
    } catch {
      // Chrome belum siap
    }
    await sleep(300);
  }
  throw new Error('Chrome debugger tidak siap.');
}

function cdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  const pending = new Map();
  const listeners = new Map();
  let nextId = 1;

  const ready = new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error('WebSocket CDP gagal.'));
  });

  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
      return;
    }
    if (!msg.method) return;
    const queue = listeners.get(msg.method);
    if (!queue?.length) return;
    queue.shift()(msg.params);
  };

  return {
    ready,
    send(method, params = {}) {
      const id = nextId;
      nextId += 1;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    },
    once(method) {
      return new Promise((resolve) => {
        const queue = listeners.get(method) ?? [];
        queue.push(resolve);
        listeners.set(method, queue);
      });
    },
    close() {
      ws.close();
    },
  };
}

async function main() {
  await waitForServer();
  const token = await loginToken();

  const order = await prisma.serviceOrder.findFirst({
    where: { bengkelId: 1, statusOrder: 'dibayar' },
    orderBy: { tanggalMasuk: 'desc' },
    include: { items: true },
  });
  if (!order) throw new Error('Tidak ada order dibayar untuk screenshot.');

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.rmSync(PROFILE, { recursive: true, force: true });

  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      '--remote-debugging-port=9222',
      '--remote-allow-origins=*',
      `--user-data-dir=${PROFILE}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  let client;
  try {
    const target = await waitForDebugger();
    client = cdpClient(target.webSocketDebuggerUrl);
    await client.ready;

    await client.send('Page.enable');
    await client.send('Network.enable');
    await client.send('Network.setCookie', {
      name: 'token',
      value: token,
      url: `${BASE}/`,
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    });

    const shots = [
      { file: 'dashboard.webp', url: '/', width: 1440, height: 900 },
      { file: 'stock.webp', url: '/stock', width: 1440, height: 900 },
      { file: 'order.webp', url: `/orders/${order.id}`, width: 1440, height: 900 },
      { file: 'laba-rugi.webp', url: '/reports/laba-rugi', width: 1440, height: 1000 },
      { file: 'invoice.webp', url: `/orders/${order.id}/invoice`, width: 900, height: 920, hide: '.no-print' },
    ];

    for (const shot of shots) {
      await client.send('Emulation.setDeviceMetricsOverride', {
        width: shot.width,
        height: shot.height,
        deviceScaleFactor: 1,
        mobile: false,
      });

      const loaded = client.once('Page.loadEventFired');
      await client.send('Page.navigate', { url: `${BASE}${shot.url}` });
      await loaded;
      await sleep(1400);

      if (shot.hide) {
        await client.send('Runtime.evaluate', {
          expression: `document.querySelector('${shot.hide}')?.remove()`,
        });
        await sleep(200);
      }

      const { data } = await client.send('Page.captureScreenshot', {
        format: 'webp',
        quality: 84,
        fromSurface: true,
        captureBeyondViewport: false,
      });

      fs.writeFileSync(path.join(OUT_DIR, shot.file), Buffer.from(data, 'base64'));
      console.log(`ok ${shot.file}`);
    }
  } finally {
    client?.close();
    try {
      execFileSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' });
    } catch {
      chrome.kill();
    }
    await sleep(1200);
    try {
      fs.rmSync(PROFILE, { recursive: true, force: true });
    } catch {
      // Chrome kadang masih memegang folder profil sebentar; abaikan.
    }
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
