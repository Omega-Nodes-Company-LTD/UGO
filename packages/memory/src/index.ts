export { type EmbeddingsClient } from "./embeddings.js";
export { type GenerateOptions, type LocalTextClient } from "./localText.js";
export { type LocalVisionClient } from "./localVision.js";
export { OpenRouterVisionClient } from "./openRouterVision.js";
export { OpenRouterTextClient } from "./openRouterText.js";
export {
  OpenRouterEmbeddingsClient,
  DEFAULT_EMBED_MODEL,
  type OpenRouterEmbeddingsOptions,
} from "./openRouterEmbeddings.js";
export {
  OpenRouterSttClient,
  DEFAULT_STT_MODEL,
  type OpenRouterSttOptions,
  type TranscriptOutcome,
} from "./openRouterStt.js";
export { pcm16ToWav, PCM_SAMPLE_RATE } from "./wav.js";
export { readUsage, recordSpend, type RecordedSpend, type SpendRow } from "./ledger.js";
export {
  CATEGORY_ORDER,
  capReports,
  categoryOf,
  mean,
  median,
  monthOf,
  p90,
  summariseMonths,
  windowStart,
  type CapReport,
  type ConfiguredModels,
  type CostCategory,
  type DaySpend,
  type MonthSummary,
  type SpendByModel,
} from "./costReport.js";
export {
  SUBSCRIPTION_STATUSES,
  WARNING_SCOPES,
  asSubscriptionStatus,
  budgetStatus,
  resolveWarning,
  warningApplies,
  type BudgetState,
  type BudgetStatus,
  type SubscriptionStatus,
  type WarningConfig,
  type WarningScope,
} from "./budgetWarning.js";
export {
  convertDaily,
  daysInMonth,
  houseMargin,
  installationMargin,
  previousMonth,
  type DailyConversion,
  type HouseMargin,
  type InstallationMargin,
  type MarginState,
  type RatePoint,
} from "./margin.js";
export { textCompletionBody, type TextCompletionBody } from "./textRequest.js";
export {
  DEFAULT_VISION_MODEL,
  VISION_PROMPT,
  visionCompletionBody,
  type VisionCompletionBody,
} from "./visionRequest.js";
export {
  OpenRouterTtsClient,
  DEFAULT_TTS_MODEL,
  FALLBACK_USD_PER_CHAR,
  type LocalTtsClient,
  type TtsRequest,
  type TtsSpender,
} from "./ttsClient.js";
export { audioTagFor, taggedText } from "./voiceTags.js";
export {
  rerank,
  recencyFactor,
  RECENCY_TAU_DAYS,
  type RerankCandidate,
  type RankedMemory,
} from "./rerank.js";
export { writeMemory, searchMemories, type WriteMemoryInput } from "./retrieval.js";
export {
  armsAgree,
  canAnswer,
  judgePrompt,
  readVerdict,
  type AnswerableVerdict,
  type CanAnswerDeps,
} from "./abstain.js";
export { asksForAVerdict } from "./reporting.js";
export { searchTranscripts, type RetrievedTranscript } from "./transcripts.js";
export {
  searchCustomerChunks,
  searchCustomerChunksByVector,
  type ChunkSearchOptions,
  type RetrievedCustomerChunk,
} from "./customerChunks.js";
export { searchHouseChunks, type RetrievedHouseChunk } from "./houseChunks.js";
export { type TokenUsage } from "./pricing.js";
export {
  chatCompletionBody,
  chatMessages,
  cachedPrefix,
  DEFAULT_CHAT_MODEL,
  DEFAULT_PROVIDERS,
  OPENROUTER_URL,
  type ChatChannel,
  type ChatMessage,
} from "./chatRequest.js";
export { citedNumbers, verifyCitations, type CitationResult, type SourceBlock } from "./citation.js";
export { monthlyReport, type MonthlyReport, type QuestionEvent, type QuestionOutcome } from "./closedQuestions.js";
export { detectHealthSignals, type HealthSignal } from "./healthGuard.js";
export {
  LlmClient,
  DEGRADED_REPLY,
  HUNGRY_REPLY,
  type LlmClientOptions,
  type LlmChatRequest,
  type ChatLlm,
  type LlmChatResult,
  type LlmHistoryTurn,
} from "./llmClient.js";
export {
  RATE_KEYS,
  centroid,
  cosine,
  embeddingDrift,
  kendallTau,
  markerRates,
  replyMarkers,
  type Drift,
  type MarkerRates,
  type RateKey,
  type ReplyMarkers,
} from "./characterMetrics.js";
export {
  characterVerdict,
  parseThresholdsFile,
  type ArchetypeMeasure,
  type Thresholds,
  type ThresholdsFile,
  type Verdict,
} from "./characterVerdict.js";
export { APPROVED_CHAT_MODEL, isApprovedChatModel } from "./approvedModel.js";
