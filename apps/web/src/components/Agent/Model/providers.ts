// Where each model provider's logo comes from (its site's favicon), and the colour of its letters when the logo is missing
export const PROVIDERS: Record<string, { domain: string; color?: string }> = {
  anthropic: { domain: "anthropic.com", color: "#d97706" },
  openai: { domain: "openai.com", color: "#10b981" },
  google: { domain: "google.com", color: "#3b82f6" },
  "meta-llama": { domain: "meta.com", color: "#8b5cf6" },
  mistralai: { domain: "mistral.ai", color: "#f43f5e" },
  deepseek: { domain: "deepseek.com", color: "#06b6d4" },
  "x-ai": { domain: "x.ai", color: "#64748b" },
  qwen: { domain: "qwen.ai", color: "#f97316" },
  openrouter: { domain: "openrouter.ai", color: "#6366f1" },
  moonshotai: { domain: "moonshot.cn", color: "#ec4899" },
  nvidia: { domain: "nvidia.com", color: "#22c55e" },
  minimax: { domain: "minimax.io", color: "#a855f7" },
  cohere: { domain: "cohere.com" },
  perplexity: { domain: "perplexity.ai" },
  amazon: { domain: "amazonaws.com" },
  microsoft: { domain: "microsoft.com" },
  bytedance: { domain: "bytedance.com", color: "#1d4ed8" },
  "bytedance-seed": { domain: "bytedance.com", color: "#1d4ed8" },
  deepcogito: { domain: "deepcogito.com", color: "#0891b2" },
  inception: { domain: "inceptionlabs.ai", color: "#7c3aed" },
  liquid: { domain: "liquid.ai", color: "#0d9488" },
  liquidai: { domain: "liquid.ai" },
  morph: { domain: "morphllm.com", color: "#dc2626" },
  switchpoint: { domain: "switchpoint.dev", color: "#ea580c" },
  upstage: { domain: "upstage.ai", color: "#4f46e5" },
  "arcee-ai": { domain: "arcee.ai", color: "#be185d" },
  allenai: { domain: "allenai.org", color: "#15803d" },
  "z-ai": { domain: "zhipuai.cn", color: "#1e40af" },
  nousresearch: { domain: "nousresearch.com" },
  writer: { domain: "writer.com" },
  baidu: { domain: "baidu.com" },
  tencent: { domain: "tencent.com" },
};

export const FALLBACK_PROVIDER_COLOR = "#6366f1";

// The list shows these first, each with the reason to pick it
export const RECOMMENDED_MODELS: Record<string, string> = {
  "anthropic/claude-sonnet-4.5": "Best for complex research",
  "anthropic/claude-haiku-4.5": "Fast & cost-efficient",
  "openai/gpt-4.1": "Strong tool calling",
  "openai/gpt-4.1-mini": "Balanced speed + quality",
  "google/gemini-2.5-flash": "Long context, multimodal",
  "google/gemini-2.5-pro": "Top reasoning",
  "deepseek/deepseek-v3.2": "Cheap, highly capable",
  "deepseek/deepseek-r1": "Best open reasoning model",
  "qwen/qwen3-coder": "Optimized for code gen",
  "meta-llama/llama-3.3-70b-instruct:free": "Free tier",
  "mistralai/devstral-small": "Code agent specialist",
  "minimax/minimax-m1": "1M token context window",
};

// The quick menu offers these when the person has not picked enough models of their own yet
export const QUICK_MODEL_IDS = [
  "anthropic/claude-sonnet-4.5",
  "openai/gpt-4.1-mini",
  "google/gemini-2.5-flash",
  "deepseek/deepseek-v3.2",
];
