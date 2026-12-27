import type { LLMProvider } from '@ikp/processing';
import { createLLMProvider, isLLMConfigured } from '@ikp/processing';

import type { DbPool } from '../../infrastructure/db/db-pool.js';
import {
  extractCitedIndices,
  isUnsupportedAnswer,
  UNSUPPORTED_ANSWER,
  type Citation,
} from './citation.js';
import { findQuote, numbersAreSupported } from './quote-answer.js';
import { ContextBuilderService } from './context-builder.service.js';
import {
  PermissionAwareRetrievalService,
  type RetrievalActor,
} from '../search/permission-aware-retrieval.service.js';

export interface RagAnswer {
  answer: string;
  grounded: boolean;
  confidence: 'high' | 'medium' | 'low';
  /** Whether a model wrote the answer, or it is quoted word for word from the document. */
  source: 'model' | 'quote';
  citations: Citation[];
}

export interface RagAnswerOptions {
  limit?: number;
  maxTokens?: number;
  maxChunks?: number;
  departmentId?: string;
  documentType?: string;
}

/**
 * RAG answer service (P8-006) + Citation contract (P8-007) + Unsupported behavior (P8-008).
 * Pipeline: question → permission-aware retrieval → context builder → prompt → LLM → citation validation.
 * No post-generation filtering of restricted content — filtering is done in retrieval (P8-004).
 * Citations are contract-validated (P8-007) and unsupported answers use canonical sentence (P8-008).
 */
export class RagAnswerService {
  private readonly retrieval: PermissionAwareRetrievalService;
  private readonly contextBuilder: ContextBuilderService;
  private readonly llm: LLMProvider | null;

  constructor(
    pool: DbPool,
    options?: {
      retrievalService?: PermissionAwareRetrievalService;
      contextBuilder?: ContextBuilderService;
      llmProvider?: LLMProvider;
    },
  ) {
    this.retrieval = options?.retrievalService ?? new PermissionAwareRetrievalService(pool);
    this.contextBuilder = options?.contextBuilder ?? new ContextBuilderService();
    this.llm = options?.llmProvider ?? (isLLMConfigured() ? createLLMProvider() : null);
  }

  async answer(
    actor: RetrievalActor,
    question: string,
    options: RagAnswerOptions = {},
  ): Promise<RagAnswer> {
    const q = question?.trim();
    if (!q) {
      throw new Error('question must be a non-empty string');
    }

    const retrieved = await this.retrieval.retrieve(actor, q, {
      limit: options.limit ?? 5,
      departmentId: options.departmentId,
      documentType: options.documentType,
    });

    const built = this.contextBuilder.build(q, retrieved, {
      maxTokens: options.maxTokens,
      maxChunks: options.maxChunks,
    });

    const unsupported: RagAnswer = {
      answer: UNSUPPORTED_ANSWER,
      grounded: false,
      confidence: 'low',
      source: 'quote',
      citations: [],
    };
    if (built.citations.length === 0) return unsupported;

    const text = await this.generate(built.systemPrompt, built.userPrompt);
    if (text === null) {
      const found = findQuote(q, retrieved);
      const citation = found && built.citations[found.index];
      if (!citation) return unsupported;
      return {
        answer: found.quote,
        grounded: true,
        confidence: 'medium',
        source: 'quote',
        citations: [citation],
      };
    }
    // A date or amount that isn't in the documents was invented, whatever it cites.
    if (isUnsupportedAnswer(text) || !numbersAreSupported(text, built.userPrompt)) {
      return { ...unsupported, source: 'model' };
    }

    const citedIndices = extractCitedIndices(text, built.citations.length);

    const finalCitations =
      citedIndices.length > 0
        ? citedIndices.map((idx) => built.citations[idx - 1]!).filter(Boolean)
        : [...built.citations];

    // P8-007: ensure citation contract — enrich with legacy aliases for backward compat
    // and validate (throws if version_id missing, etc.)
    const enriched: Citation[] = finalCitations.map((c) => ({
      document_id: c.document_id,
      document_title: c.document_title,
      version_id: c.version_id,
      page: c.page,
      chunk_id: c.chunk_id,
      // legacy aliases — keep tests that check `title`/`page_number` passing
      title: (c as unknown as { title?: string }).title ?? c.document_title,
      page_number: (c as unknown as { page_number?: number | null }).page_number ?? c.page,
    }));

    // Contract validation — fail closed if any citation is malformed (prevents hallucinated IDs)
    for (const c of enriched) {
      if (!c.version_id || !c.document_id || !c.document_title) {
        // Treat malformed as unsupported to avoid leaking bad provenance
        return { ...unsupported, source: 'model' };
      }
    }

    return {
      answer: text,
      grounded: true,
      // Without a [n] marker we can't tell which document the model relied on.
      confidence: citedIndices.length > 0 ? 'high' : 'low',
      source: 'model',
      citations: enriched,
    };
  }

  /** Null when there is no model or it fails: the caller then quotes the document instead. */
  private async generate(systemPrompt: string, prompt: string): Promise<string | null> {
    if (!this.llm) return null;
    try {
      const response = await this.llm.generate({
        prompt,
        systemPrompt,
        temperature: 0.2,
        maxTokens: 500,
      });
      return response.text.trim() || null;
    } catch {
      return null;
    }
  }
}
