// AI 上架：看商品照片，填好名稱、分類、狀況和描述。只有登入的管理員能用。
const CATEGORIES = ['外套', '上衣', '褲裙', '鞋', '包與配件', '其他'];

const PROMPT = `你是二手與過季服飾選物店的上架助理。看這些商品照片（同一件商品），用繁體中文（台灣用語）填寫下面的 JSON，只回 JSON。
{
  "title": "商品名稱，20 字以內，看得出品牌就寫品牌，例如：Levi's 501 直筒牛仔褲",
  "type": "二手 或 過季新品（有吊牌、全新就填過季新品，否則二手）",
  "category": "${CATEGORIES.join(' / ')} 其中一個",
  "size": "看得到尺寸標就填，看不到填空字串",
  "material": "看得到成分標就填，看不到填空字串",
  "condition": "新舊程度，例如：全新吊牌未拆、九成新、八成新有使用痕跡。有看到瑕疵要寫出來",
  "description": "2 到 3 句，口吻親切自然，說明款式、版型和適合怎麼穿。不要誇大，不要寫看不出來的事"
}`;

async function isAdmin(env, token) {
  if (!token) return false;
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/admins?select=user_id`, {
    headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return false;
  const rows = await res.json();
  return Array.isArray(rows) && rows.length > 0;
}

export async function onRequestPost({ request, env }) {
  if (!env.GEMINI_API_KEY) {
    return Response.json({ error: '還沒設定 GEMINI_API_KEY，請到 Cloudflare 專案的環境變數加上。' }, { status: 500 });
  }
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '');
  if (!(await isAdmin(env, token))) {
    return Response.json({ error: '請先登入後台。' }, { status: 401 });
  }

  const { images } = await request.json();
  if (!Array.isArray(images) || images.length === 0) {
    return Response.json({ error: '至少要一張照片。' }, { status: 400 });
  }

  const parts = [{ text: PROMPT }];
  for (const dataUrl of images.slice(0, 3)) {
    const [, mime, data] = /^data:(image\/[a-z]+);base64,(.+)$/.exec(dataUrl) || [];
    if (data) parts.push({ inline_data: { mime_type: mime, data } });
  }

  const model = env.GEMINI_MODEL || 'gemini-flash-latest';
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.4 },
    }),
  });

  if (res.status === 429) {
    return Response.json({ error: '今天的免費 AI 額度用完了，請稍後再試，或先手動填寫。' }, { status: 429 });
  }
  if (!res.ok) {
    return Response.json({ error: `AI 服務回傳錯誤（${res.status}），請手動填寫。` }, { status: 502 });
  }

  const out = await res.json();
  const text = out?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  try {
    const json = JSON.parse(text.replace(/^```json\s*|\s*```$/g, ''));
    if (!CATEGORIES.includes(json.category)) json.category = '其他';
    if (!['二手', '過季新品'].includes(json.type)) json.type = '二手';
    return Response.json(json);
  } catch {
    return Response.json({ error: 'AI 回覆看不懂，請再按一次或手動填寫。' }, { status: 502 });
  }
}
