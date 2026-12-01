import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';
import type {
  CompetitiveAnalysisReport,
  CompetitiveAnalysisSource,
  CompetitorEntry,
  FeatureComparisonRow,
} from '@/frontend/components/startup-dashboard/types';

interface SearchSnippet {
  title: string;
  url: string;
  snippet: string;
  published_at?: string;
  source: string;
}

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

function formatAnalysisDateLabel(date: Date): string {
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchGoogleNewsRss(query: string): Promise<SearchSnippet[]> {
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; Arba360MarketResearch/1.0)',
      },
      signal: AbortSignal.timeout(5500),
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const items = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
    const results: SearchSnippet[] = [];

    for (const item of items.slice(0, 6)) {
      const titleMatch = item.match(/<title>([\s\S]*?)<\/title>/);
      const linkMatch = item.match(/<link>([\s\S]*?)<\/link>/);
      const dateMatch = item.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
      const descMatch = item.match(/<description>([\s\S]*?)<\/description>/);

      const title = titleMatch ? decodeXmlEntities(titleMatch[1]) : '';
      const link = linkMatch ? linkMatch[1].trim() : '';
      const pubDate = dateMatch ? dateMatch[1].trim() : '';
      const desc = descMatch ? decodeXmlEntities(descMatch[1]) : '';

      if (title && link) {
        results.push({
          title,
          url: link,
          snippet: desc || title,
          published_at: pubDate || undefined,
          source: 'Google News',
        });
      }
    }
    return results;
  } catch {
    return [];
  }
}

async function fetchDuckDuckGoHtml(query: string): Promise<SearchSnippet[]> {
  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(5500),
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const html = await res.text();

    const linkRegex = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
    const snippetRegex = /<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;

    const links: Array<{ url: string; title: string }> = [];
    let m: RegExpExecArray | null;
    while ((m = linkRegex.exec(html)) !== null && links.length < 6) {
      let rawUrl = m[1] || '';
      if (rawUrl.includes('uddg=')) {
        try {
          const u = new URL(rawUrl.startsWith('//') ? `https:${rawUrl}` : rawUrl);
          rawUrl = u.searchParams.get('uddg') || rawUrl;
        } catch {
          // keep rawUrl
        }
      } else if (rawUrl.startsWith('//')) {
        rawUrl = `https:${rawUrl}`;
      }
      const title = decodeXmlEntities(m[2] || '');
      if (title && rawUrl.startsWith('http')) {
        links.push({ url: rawUrl, title });
      }
    }

    const snippets: string[] = [];
    while ((m = snippetRegex.exec(html)) !== null && snippets.length < links.length) {
      snippets.push(decodeXmlEntities(m[1] || ''));
    }

    return links.map((l, idx) => ({
      title: l.title,
      url: l.url,
      snippet: snippets[idx] || l.title,
      source: 'Web Search',
    }));
  } catch {
    return [];
  }
}

async function fetchDuckDuckGoInstant(query: string): Promise<SearchSnippet[]> {
  try {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(4000),
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = await res.json();
    const out: SearchSnippet[] = [];

    if (data?.AbstractText && data?.AbstractURL) {
      out.push({
        title: data.Heading || query,
        url: data.AbstractURL,
        snippet: data.AbstractText,
        source: 'DuckDuckGo Instant',
      });
    }

    if (Array.isArray(data?.RelatedTopics)) {
      for (const topic of data.RelatedTopics.slice(0, 4)) {
        if (topic?.Text && topic?.FirstURL) {
          out.push({
            title: topic.Text.split(' - ')[0] || query,
            url: topic.FirstURL,
            snippet: topic.Text,
            source: 'DuckDuckGo Related',
          });
        }
      }
    }
    return out;
  } catch {
    return [];
  }
}

function buildSearchQueries(startupContext: Record<string, any>, currentYear: number): string[] {
  const name = String(startupContext.startup_name || '').trim();
  const sector = String(startupContext.sector || '').trim();
  const solution = String(startupContext.solution_description || startupContext.description || '').trim();
  const problem = String(startupContext.problem_statement || '').trim();
  const targetMarket = String(startupContext.target_market || '').trim();

  const shortTopic = (solution || problem || name || sector || 'technology startup')
    .replace(/[^\w\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 7)
    .join(' ');

  const queries = [
    `${sector || shortTopic} top competitors alternatives startups ${currentYear}`.trim(),
    `${shortTopic} market size trends companies ${currentYear}`.trim(),
    targetMarket
      ? `${sector || shortTopic} ${targetMarket.split(/\s+/).slice(0, 4).join(' ')} startups funding ${currentYear}`
      : `${name} ${sector} competitors funding ${currentYear}`,
  ];

  return Array.from(new Set(queries.filter(Boolean)));
}

async function performLiveMarketSearch(
  startupContext: Record<string, any>,
  currentYear: number
): Promise<SearchSnippet[]> {
  const queries = buildSearchQueries(startupContext, currentYear);

  const tasks: Promise<SearchSnippet[]>[] = [];
  queries.forEach((q, idx) => {
    tasks.push(fetchGoogleNewsRss(q));
    if (idx < 2) {
      tasks.push(fetchDuckDuckGoHtml(q));
    }
    if (idx === 0) {
      tasks.push(fetchDuckDuckGoInstant(q));
    }
  });

  const settled = await Promise.allSettled(tasks);
  const dedup = new Map<string, SearchSnippet>();

  for (const r of settled) {
    if (r.status === 'fulfilled' && Array.isArray(r.value)) {
      for (const item of r.value) {
        if (item.url && !dedup.has(item.url)) {
          dedup.set(item.url, item);
        }
      }
    }
  }

  return Array.from(dedup.values()).slice(0, 15);
}

function extractJsonObject(text: string): any | null {
  if (!text) return null;
  const trimmed = text.trim();

  // Direct parse
  try {
    return JSON.parse(trimmed);
  } catch {
    // Strip markdown fences if present
  }

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {
      // continue to brace slicing
    }
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    } catch {
      return null;
    }
  }
  return null;
}

function extractExecutedToolSources(message: any): CompetitiveAnalysisSource[] {
  const sources: CompetitiveAnalysisSource[] = [];
  const tools = message?.executed_tools;
  if (!Array.isArray(tools)) return sources;

  for (const tool of tools) {
    const results = tool?.search_results?.results || tool?.output?.results;
    if (Array.isArray(results)) {
      for (const r of results) {
        if (r?.url) {
          sources.push({
            title: String(r.title || r.url),
            url: String(r.url),
          });
        }
      }
    }
  }
  return sources;
}

async function callGroqChat(
  apiKey: string,
  payload: Record<string, any>
): Promise<{ ok: boolean; data?: any; error?: string }> {
  const res = await fetch(GROQ_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(60000),
  });

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    return {
      ok: false,
      error: json?.error?.message || `Groq API HTTP ${res.status}`,
    };
  }
  return { ok: true, data: json };
}

function buildStartupInputContext(startup: any, linkedApp: any) {
  const formData = linkedApp?.form_data && typeof linkedApp.form_data === 'object' ? linkedApp.form_data : {};

  return {
    startup_name: startup.startup_name || startup.name || formData.startup_name || formData.businessName || 'Startup',
    sector: startup.sector || startup.industry || formData.sector || formData.industry || 'Technology',
    stage: startup.stage || formData.stage || 'Early Stage',
    track: startup.track || formData.track || null,
    tagline: startup.tagline || formData.tagline || '',
    description:
      startup.description ||
      formData.description ||
      formData.startup_description ||
      formData.pitch ||
      '',
    problem_statement:
      startup.problem_statement ||
      formData.problem_statement ||
      formData.problem ||
      '',
    solution_description:
      startup.solution_description ||
      formData.solution_description ||
      formData.solution ||
      formData.innovation ||
      '',
    target_market:
      startup.target_market ||
      formData.target_market ||
      formData.target_customers ||
      '',
    business_model:
      startup.business_model ||
      formData.business_model ||
      '',
    revenue_model:
      startup.revenue_model ||
      formData.revenue_model ||
      '',
    unique_value_proposition:
      formData.unique_value_proposition ||
      formData.uvp ||
      formData.competitive_advantage ||
      '',
    mentioned_competitors:
      formData.competitors ||
      formData.existing_competitors ||
      '',
    website: startup.website || formData.website || '',
    location: startup.location || formData.location || formData.city || '',
    tech_stack: Array.isArray(startup.tech_stack) ? startup.tech_stack : [],
    metrics: {
      funding_raised: Number(startup.funding_raised) || 0,
      mrr: Number(startup.mrr || startup.monthly_revenue) || 0,
      customers: Number(startup.customer_count) || 0,
      team_size: Number(startup.team_size) || 1,
    },
  };
}

function normalizeReport(
  raw: any,
  meta: {
    startupId: string;
    startupName: string;
    sector: string;
    analyzedAt: string;
    analysisDateLabel: string;
    marketYear: number;
    sources: CompetitiveAnalysisSource[];
    modelUsed: string;
    searchPowered: boolean;
  }
): CompetitiveAnalysisReport {
  const competitorsRaw = Array.isArray(raw?.competitors) ? raw.competitors : [];
  const competitors: CompetitorEntry[] = competitorsRaw.map((c: any) => ({
    name: String(c?.name || 'Competitor'),
    website: c?.website ? String(c.website) : undefined,
    type: String(c?.type || 'Direct'),
    hq_or_region: String(c?.hq_or_region || c?.region || 'Global'),
    founded_or_stage: String(c?.founded_or_stage || c?.stage || 'Active'),
    target_segment: String(c?.target_segment || 'General Market'),
    core_offering: String(c?.core_offering || c?.offering || 'Comparable product/service'),
    pricing_or_model: String(c?.pricing_or_model || c?.pricing || 'Undisclosed / Custom'),
    estimated_scale_or_funding: String(c?.estimated_scale_or_funding || c?.funding || 'N/A'),
    strengths: Array.isArray(c?.strengths) ? c.strengths.map(String).slice(0, 4) : [],
    weaknesses: Array.isArray(c?.weaknesses) ? c.weaknesses.map(String).slice(0, 4) : [],
    our_advantage: String(c?.our_advantage || 'Tailored differentiation and agility'),
  }));

  const matrixRaw = Array.isArray(raw?.feature_matrix) ? raw.feature_matrix : [];
  const feature_matrix: FeatureComparisonRow[] = matrixRaw.map((row: any) => ({
    dimension: String(row?.dimension || 'Capability'),
    startup_status: String(row?.startup_status || 'Yes'),
    startup_note: String(row?.startup_note || ''),
    competitor_assessments: Array.isArray(row?.competitor_assessments)
      ? row.competitor_assessments.map((ca: any) => ({
          competitor_name: String(ca?.competitor_name || ''),
          status: String(ca?.status || 'Partial'),
          note: ca?.note ? String(ca.note) : undefined,
        }))
      : [],
  }));

  // Merge LLM-reported sources with retrieved live search URLs
  const sourceMap = new Map<string, CompetitiveAnalysisSource>();
  const llmSources = Array.isArray(raw?.sources) ? raw.sources : [];
  for (const s of [...llmSources, ...meta.sources]) {
    const url = String(s?.url || '').trim();
    if (url.startsWith('http') && !sourceMap.has(url)) {
      sourceMap.set(url, {
        title: String(s?.title || url).slice(0, 140),
        url,
        published_at: s?.published_at ? String(s.published_at) : undefined,
      });
    }
  }

  const rawScore = Number(raw?.competitive_moat_score);
  const competitive_moat_score = Number.isFinite(rawScore)
    ? Math.max(10, Math.min(100, Math.round(rawScore)))
    : 74;

  return {
    startup_id: meta.startupId,
    startup_name: meta.startupName,
    analyzed_at: meta.analyzedAt,
    analysis_date_label: meta.analysisDateLabel,
    market_year: meta.marketYear,
    executive_summary: String(
      raw?.executive_summary ||
        `Competitive market landscape analysis for ${meta.startupName} in the ${meta.sector} space as of ${meta.analysisDateLabel}.`
    ),
    market_landscape: {
      sector: String(raw?.market_landscape?.sector || meta.sector),
      market_size_or_growth: String(
        raw?.market_landscape?.market_size_or_growth || `Active ${meta.marketYear} market demand`
      ),
      key_trends: Array.isArray(raw?.market_landscape?.key_trends)
        ? raw.market_landscape.key_trends.map(String).slice(0, 6)
        : [],
      white_space_opportunity: String(
        raw?.market_landscape?.white_space_opportunity ||
          'Underserved niche and faster execution relative to legacy incumbents.'
      ),
    },
    competitive_moat_score,
    competitors,
    feature_matrix,
    strategic_recommendations: Array.isArray(raw?.strategic_recommendations)
      ? raw.strategic_recommendations.map(String).slice(0, 6)
      : [],
    market_risks: Array.isArray(raw?.market_risks) ? raw.market_risks.map(String).slice(0, 6) : [],
    sources: Array.from(sourceMap.values()).slice(0, 10),
    model_used: meta.modelUsed,
    search_powered: meta.searchPowered,
  };
}

export class CompetitiveAnalysisService {
  /**
   * Fetch existing one-time analysis from Supabase (checks dedicated table, startups column, and fallback activity storage).
   */
  static async getStoredAnalysis(startupId: string): Promise<CompetitiveAnalysisReport | null> {
    // 1. Primary: startup_competitive_analyses table
    try {
      const { data, error } = await supabaseAdmin
        .from('startup_competitive_analyses')
        .select('*')
        .eq('startup_id', startupId)
        .maybeSingle();

      if (!error && data?.analysis_data) {
        return data.analysis_data as CompetitiveAnalysisReport;
      }
    } catch {
      // Table may not exist yet — continue to fallbacks
    }

    // 2. Fallback: startups.competitive_analysis column
    try {
      const { data: stRow, error: stErr } = await supabaseAdmin
        .from('startups')
        .select('competitive_analysis')
        .eq('id', startupId)
        .maybeSingle();

      if (!stErr && stRow?.competitive_analysis) {
        return stRow.competitive_analysis as CompetitiveAnalysisReport;
      }
    } catch {
      // Column may not exist yet — continue to fallback 3
    }

    // 3. Fallback: startup_activity hidden record (guaranteed table from 20261108 migration)
    try {
      const { data: actRow, error: actErr } = await supabaseAdmin
        .from('startup_activity')
        .select('body, created_at')
        .eq('startup_id', startupId)
        .eq('type', 'competitive_analysis')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!actErr && actRow?.body) {
        const parsed = JSON.parse(actRow.body);
        if (parsed && Array.isArray(parsed.competitors)) {
          return parsed as CompetitiveAnalysisReport;
        }
      }
    } catch {
      // Ignore parse errors
    }

    return null;
  }

  /**
   * Persist one-time analysis into Supabase.
   */
  static async saveAnalysis(
    startup: any,
    report: CompetitiveAnalysisReport,
    userId?: string | null
  ): Promise<{ storage: string }> {
    // 1. Try primary dedicated table
    try {
      const { error } = await supabaseAdmin
        .from('startup_competitive_analyses')
        .upsert(
          {
            startup_id: startup.id,
            organization_id: startup.organization_id || null,
            analysis_data: report,
            model_used: report.model_used || 'groq',
            search_powered: Boolean(report.search_powered),
            analyzed_at: report.analyzed_at,
            created_by: userId || null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'startup_id' }
        );

      if (!error) {
        // Also mirror to startups.competitive_analysis if column exists (non-blocking)
        try {
          await supabaseAdmin
            .from('startups')
            .update({ competitive_analysis: report })
            .eq('id', startup.id);
        } catch {
          // ignore
        }
        return { storage: 'startup_competitive_analyses' };
      }
    } catch {
      // Fall through to fallbacks
    }

    // 2. Try startups.competitive_analysis column
    try {
      const { error } = await supabaseAdmin
        .from('startups')
        .update({ competitive_analysis: report })
        .eq('id', startup.id);

      if (!error) {
        return { storage: 'startups.competitive_analysis' };
      }
    } catch {
      // Fall through to fallback 3
    }

    // 3. Guaranteed fallback using existing startup_activity table (filtered out of activity log)
    const { error: actErr } = await supabaseAdmin.from('startup_activity').insert({
      startup_id: startup.id,
      author_id: userId || null,
      author_name: 'Arba360 Market Agent',
      author_role: 'System',
      type: 'competitive_analysis',
      title: `Competitive Analysis (${report.analysis_date_label})`,
      body: JSON.stringify(report),
      scores: { competitive_moat_score: report.competitive_moat_score },
    });

    if (actErr) {
      throw new Error(`Failed to persist competitive analysis in Supabase: ${actErr.message}`);
    }

    return { storage: 'startup_activity' };
  }

  /**
   * Runs live web research + Groq LLM agent to generate and persist a one-time Competitive Analysis.
   */
  static async generateAndSave(
    startup: any,
    userId?: string | null
  ): Promise<{ report: CompetitiveAnalysisReport; alreadyExisted: boolean; storage: string }> {
    // 1. Strict one-time guard
    const existing = await this.getStoredAnalysis(startup.id);
    if (existing) {
      return { report: existing, alreadyExisted: true, storage: 'cached' };
    }

    const groqApiKey = (process.env.GROQ_API_KEY || '').trim();
    if (!groqApiKey) {
      throw new Error(
        'GROQ_API_KEY is not configured. Please add GROQ_API_KEY in your .env or .env.local file and restart the server.'
      );
    }

    // 2. Fetch linked application for complete startup input data
    let linkedApp: any = null;
    try {
      if (startup.application_id) {
        const { data } = await supabaseAdmin
          .from('applications')
          .select('*')
          .eq('id', startup.application_id)
          .maybeSingle();
        linkedApp = data;
      }
      if (!linkedApp) {
        const { data } = await supabaseAdmin
          .from('applications')
          .select('*')
          .eq('startup_id', startup.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        linkedApp = data;
      }
      if (!linkedApp && startup.founder_email) {
        const { data } = await supabaseAdmin
          .from('applications')
          .select('*')
          .ilike('applicant_email', startup.founder_email.trim().toLowerCase())
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        linkedApp = data;
      }
    } catch {
      // Optional enrichment
    }

    const now = new Date();
    const currentYear = now.getFullYear();
    const analyzedAt = now.toISOString();
    const analysisDateLabel = formatAnalysisDateLabel(now);
    const startupContext = buildStartupInputContext(startup, linkedApp);

    // 2B. Server-side mandatory startup field validation
    const mandatoryChecks: Array<{ label: string; value: any }> = [
      { label: 'Startup Name', value: startupContext.startup_name && startupContext.startup_name !== 'Startup' ? startupContext.startup_name : '' },
      { label: 'Industry Sector', value: startupContext.sector },
      { label: 'Development Stage', value: startupContext.stage },
      { label: 'Tagline / Description', value: startupContext.description || startupContext.tagline },
      { label: 'Problem Statement', value: startupContext.problem_statement },
      { label: 'Solution Description', value: startupContext.solution_description },
      { label: 'Target Market', value: startupContext.target_market },
      { label: 'Business Model', value: startupContext.business_model },
      { label: 'Revenue Model', value: startupContext.revenue_model },
    ];
    const missingFields = mandatoryChecks
      .filter((f) => !String(f.value || '').trim())
      .map((f) => f.label);

    if (missingFields.length > 0) {
      throw new Error(
        `Please fill all mandatory startup fields before running Competitive Analysis: ${missingFields.join(', ')}.`
      );
    }

    // 3. Server-side live web search
    const liveSnippets = await performLiveMarketSearch(startupContext, currentYear);

    const searchContextText =
      liveSnippets.length > 0
        ? liveSnippets
            .map(
              (s, i) =>
                `[${i + 1}] (${s.source}${s.published_at ? `, ${s.published_at}` : ''}) ${s.title}\nURL: ${s.url}\nSnippet: ${s.snippet}`
            )
            .join('\n\n')
        : 'No external RSS/HTML snippets returned; use live web search tool to verify current competitors and market trends.';

    const schemaInstruction = `Return ONLY valid JSON matching this exact schema (no markdown commentary outside the JSON):
{
  "executive_summary": "3-4 sentence crisp market positioning summary reflecting ${currentYear} reality.",
  "competitive_moat_score": 75,
  "market_landscape": {
    "sector": "${startupContext.sector}",
    "market_size_or_growth": "Current ${currentYear} market size/growth figure or qualitative momentum",
    "key_trends": ["Trend 1 in ${currentYear}", "Trend 2 in ${currentYear}", "Trend 3"],
    "white_space_opportunity": "Specific gap the startup can capture right now"
  },
  "competitors": [
    {
      "name": "Real Competitor Name",
      "website": "https://example.com",
      "type": "Direct | Indirect | Emerging",
      "hq_or_region": "Country / Region",
      "founded_or_stage": "e.g. Series B / Public / Bootstrapped",
      "target_segment": "Who they serve",
      "core_offering": "Concise summary of their product/service",
      "pricing_or_model": "Pricing tiers or business model",
      "estimated_scale_or_funding": "Latest known funding, ARR, or user scale as of ${currentYear}",
      "strengths": ["Strength 1", "Strength 2"],
      "weaknesses": ["Weakness 1", "Weakness 2"],
      "our_advantage": "How ${startupContext.startup_name} differentiates against them"
    }
  ],
  "feature_matrix": [
    {
      "dimension": "Capability / Dimension name",
      "startup_status": "Yes | Partial | Planned",
      "startup_note": "Short 2-5 word note",
      "competitor_assessments": [
        { "competitor_name": "Exact Competitor Name 1", "status": "Yes | Partial | No", "note": "Short note" }
      ]
    }
  ],
  "strategic_recommendations": ["Actionable move 1", "Actionable move 2", "Actionable move 3", "Actionable move 4"],
  "market_risks": ["Current risk 1", "Current risk 2", "Current risk 3"],
  "sources": [{ "title": "Source title", "url": "https://..." }]
}

Requirements:
- Include 5 real, currently active competitors (mix of Direct, Indirect, and Emerging players operating in ${currentYear}) tailored specifically to ${startupContext.startup_name}'s sector, problem, solution, and target market.
- Ensure every competitor listed in "competitors" appears consistently in each row's "competitor_assessments" in "feature_matrix" (include 5-6 meaningful dimensions).
- Ground claims in ${currentYear} current market reality; do not invent funding figures — mark "Undisclosed" if unknown.`;

    const userPrompt = `Today's Date: ${analysisDateLabel} (Year: ${currentYear}).

Startup Input Data:
${JSON.stringify(startupContext, null, 2)}

Live Web Search Context Retrieved Today (${analysisDateLabel}):
${searchContextText}

${schemaInstruction}`;

    const collectedSources: CompetitiveAnalysisSource[] = liveSnippets.map((s) => ({
      title: s.title,
      url: s.url,
      published_at: s.published_at,
    }));

    let parsedJson: any = null;
    let modelUsed = 'groq/compound';
    let searchPowered = liveSnippets.length > 0;
    let compoundRawText = '';

    // 4A. Try Groq's web-search-enabled Compound model first
    const compoundAttempt = await callGroqChat(groqApiKey, {
      model: 'groq/compound',
      temperature: 0.25,
      max_tokens: 4096,
      messages: [
        {
          role: 'system',
          content: `You are an expert Venture Capital & Startup Competitive Intelligence Analyst. Use real-time web search to inspect the current ${currentYear} market landscape as of ${analysisDateLabel}. Always return clean, accurate, structured JSON.`,
        },
        { role: 'user', content: userPrompt },
      ],
    });

    if (compoundAttempt.ok && compoundAttempt.data?.choices?.[0]?.message) {
      const msg = compoundAttempt.data.choices[0].message;
      const toolSources = extractExecutedToolSources(msg);
      if (toolSources.length > 0) {
        collectedSources.unshift(...toolSources);
        searchPowered = true;
      }
      compoundRawText = String(msg.content || '');
      const candidate = extractJsonObject(compoundRawText);
      if (candidate && Array.isArray(candidate.competitors) && candidate.competitors.length > 0) {
        parsedJson = candidate;
        modelUsed = compoundAttempt.data.model || 'groq/compound';
      }
    }

    // 4B. If groq/compound didn't yield strict JSON (or unavailable), synthesize with openai/gpt-oss-120b JSON mode
    if (!parsedJson) {
      modelUsed = 'openai/gpt-oss-120b';
      const fallbackPrompt = compoundRawText
        ? `Convert and enrich the following current ${currentYear} market research into the strict JSON schema below.\n\nResearch Notes:\n${compoundRawText}\n\n${userPrompt}`
        : userPrompt;

      const fallbackAttempt = await callGroqChat(groqApiKey, {
        model: 'openai/gpt-oss-120b',
        temperature: 0.25,
        max_tokens: 4096,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `You are an expert Venture Capital & Startup Competitive Intelligence Analyst operating on ${analysisDateLabel}. Output ONLY a valid JSON object matching the user's schema.`,
          },
          { role: 'user', content: fallbackPrompt },
        ],
      });

      if (!fallbackAttempt.ok) {
        throw new Error(
          fallbackAttempt.error || compoundAttempt.error || 'Groq LLM competitive analysis request failed'
        );
      }

      const content = String(fallbackAttempt.data?.choices?.[0]?.message?.content || '');
      parsedJson = extractJsonObject(content);
      if (!parsedJson || !Array.isArray(parsedJson.competitors)) {
        throw new Error('Failed to parse structured competitive analysis from LLM response.');
      }
      modelUsed = compoundRawText
        ? `groq/compound + ${fallbackAttempt.data?.model || 'openai/gpt-oss-120b'}`
        : fallbackAttempt.data?.model || 'openai/gpt-oss-120b';
    }

    const report = normalizeReport(parsedJson, {
      startupId: startup.id,
      startupName: startupContext.startup_name,
      sector: startupContext.sector,
      analyzedAt,
      analysisDateLabel,
      marketYear: currentYear,
      sources: collectedSources,
      modelUsed,
      searchPowered,
    });

    const { storage } = await this.saveAnalysis(startup, report, userId);

    return { report, alreadyExisted: false, storage };
  }
}
