// Fetch one game's full RAWG record without exposing the API key.
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=1200');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Method not allowed' }); }
  const apiKey = process.env.RAWG_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'RAWG API key is not configured.' });
  const id = String(req.query.id || '').trim();
  if (!/^\d+$/.test(id)) return res.status(400).json({ error: 'Invalid game id.' });
  try {
    const url = new URL(`https://api.rawg.io/api/games/${id}`);
    url.searchParams.set('key', apiKey);
    const upstream = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!upstream.ok) return res.status(502).json({ error: 'ゲーム詳細を取得できませんでした。' });
    const g = await upstream.json();
    return res.status(200).json({
      id: g.id, name: g.name, description: g.description_raw || '', released: g.released || '',
      background_image: g.background_image || '', website: g.website || '', rating: g.rating || 0,
      metacritic: g.metacritic || null,
      genres: (g.genres || []).map(x => x.name),
      platforms: (g.platforms || []).map(x => x.platform && x.platform.name).filter(Boolean),
      developers: (g.developers || []).map(x => x.name),
      publishers: (g.publishers || []).map(x => x.name),
      playtime: g.playtime || null
    });
  } catch (error) { return res.status(500).json({ error: '詳細情報の取得中にエラーが発生しました。' }); }
};
