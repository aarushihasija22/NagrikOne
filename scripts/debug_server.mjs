import { spawn } from 'child_process';

const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', '3008'], {
  stdio: 'inherit',
  shell: false,
  env: process.env,
});

async function run() {
  console.log('Waiting for Next.js server to be fully ready...');
  let ready = false;
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 500));
    try {
      const res = await fetch('http://localhost:3008/api/issues?limit=1');
      console.log(`[Attempt ${i}] Ping status:`, res.status);
      console.log(`[Attempt ${i}] Ping body:`, await res.text());
      server.kill();
      process.exit(0);
    } catch (e) {
      if (i % 5 === 0) console.log(`[Attempt ${i}] Ping err:`, e.message);
    }
  }

  if (!ready) {
    console.error('Server timed out waiting for readiness.');
  } else {
    const offRes = await fetch('http://localhost:3008/officer');
    console.log('Officer HTTP status:', offRes.status);
    const html = await offRes.text();
    console.log('Officer HTML snippet:', html.slice(0, 150));
  }

  server.kill();
  process.exit(0);
}

run();
