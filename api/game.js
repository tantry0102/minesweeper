import { neon } from '@neondatabase/serverless';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const hash = (pass, salt) => scryptSync(pass, salt, 32).toString('hex');

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const sql = neon(process.env.DATABASE_URL);
  const { action, name, pass, token, money, hints, unlocked } = req.body || {};

  if (action === 'save') {
    if (typeof token !== 'string' || ![money, hints, unlocked].every(n => Number.isInteger(n) && n >= 0 && n < 1e9))
      return res.status(400).json({ error: 'Invalid data.' });
    const rows = await sql`update players set money=${money}, hints=${hints}, unlocked=${unlocked}
      where token=${token} returning name`;
    return res.status(rows.length ? 200 : 401).json({});
  }

  if (action !== 'login' || typeof name !== 'string' || typeof pass !== 'string'
      || !name.trim() || name.length > 12 || pass.length < 4 || pass.length > 100)
    return res.status(400).json({ error: 'Invalid name or password.' });

  const user = name.trim();
  const salt = randomBytes(16).toString('hex');
  // tabel dibuat otomatis kalau belum ada
  await sql`create table if not exists players (
    name text primary key, salt text not null, pass text not null, token text,
    money int not null default 500, hints int not null default 0, unlocked int not null default 1
  )`;
  // nama baru langsung didaftarkan
  await sql`insert into players (name, salt, pass) values (${user}, ${salt}, ${hash(pass, salt)})
    on conflict (name) do nothing`;
  const [p] = await sql`select * from players where name=${user}`;
  if (!timingSafeEqual(Buffer.from(p.pass, 'hex'), Buffer.from(hash(pass, p.salt), 'hex')))
    return res.status(401).json({ error: 'Wrong name or password.' });

  const newToken = randomBytes(24).toString('hex');
  await sql`update players set token=${newToken} where name=${user}`;
  res.json({ token: newToken, name: user, money: p.money, hints: p.hints, unlocked: p.unlocked });
}
