import { defineAgent } from "eve";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

// DeepSeek 官方 API（OpenAI 兼容协议）。模型：deepseek-flash（V4.1 Flash 最新）。
const deepseek = createOpenAICompatible({
  name: "deepseek",
  baseURL: process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com/v1",
  apiKey: process.env.DEEPSEEK_API_KEY,
  includeUsage: true,
});

export default defineAgent({
  model: deepseek(process.env.DEEPSEEK_MODEL || "deepseek-flash"),
  modelContextWindowTokens: 128_000,
  reasoning: "low", // 降低默认推理强度：之前走 provider 默认（偏高），每一步思考很久，一问就是 1-2 分钟
  compaction: { threshold: 0.55 }, // 更早压缩上下文（默认 0.9），避免模型调用越滚越慢
  limits: { sessionTimeoutMs: 12 * 60 * 60 * 1000 }, // 12 小时空闲自动结束会话（默认 30 天），避免陈旧会话/上下文长期堆积
  defaultTools: false,
});
