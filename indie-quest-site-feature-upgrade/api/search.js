// Vercel serverless function: keeps the RAWG API key on the server.
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Method not allowed' }); }
  const apiKey = process.env.RAWG_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'RAWG API key is not configured.' });
  const query = String(req.query.q || '').trim().slice(0, 100);
  const page = Math.max(1, Math.min(100, Number.parseInt(req.query.page || '1', 10) || 1));
  const genre = String(req.query.genre || '').trim().slice(0, 50);
  const orderingAllowed = ['-added', '-rating', '-released', 'name'];
  const ordering = orderingAllowed.includes(String(req.query.ordering)) ? String(req.query.ordering) : '-added';
  // Empty query is allowed for genre browsing and ranking pages.
  const url = new URL('https://api.rawg.io/api/games');
  url.searchParams.set('key', apiKey);
  if (query.length >= 2) url.searchParams.set('search', query);
  if (genre) url.searchParams.set('genres', genre);
  url.searchParams.set('ordering', ordering);
  url.searchParams.set('page', String(page));
  url.searchParams.set('page_size', '12');
  try {
    const upstream = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!upstream.ok) return res.status(502).json({ error: 'ゲームデータベースへの接続に失敗しました。' });
    const data = await upstream.json();
    const results = (data.results || []).map(game => ({
      id: game.id, slug: game.slug, name: game.name, released: game.released,
      background_image: game.background_image, rating: game.rating, ratings_count: game.ratings_count,
      added: game.added, metacritic: game.metacritic,
      genres: (game.genres || []).map(g => ({ name: g.name, slug: g.slug })),
      platforms: (game.platforms || []).map(item => ({ platform: { name: item.platform && item.platform.name } }))
    }));
    return res.status(200).json({ count: data.count || 0, next: Boolean(data.next), results });
  } catch (error) { return res.status(500).json({ error: '検索中にエラーが発生しました。' }); }
};
