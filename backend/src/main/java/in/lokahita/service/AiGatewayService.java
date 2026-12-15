package in.lokahita.service;

import in.lokahita.config.LokahitaProperties;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;

import java.time.Duration;
import java.util.Map;

/**
 * The Java → Python bridge.
 *
 * Spring Boot owns persistence and the workflow state machines; every AI
 * operation is delegated to the FastAPI service, which runs the NLP,
 * sentiment, SentenceTransformer, FAISS, cosine-similarity, recommendation
 * and RAG stages before Gemini writes the final reply.
 */
@Service
public class AiGatewayService {

    private final WebClient client;
    private final Duration timeout;

    public AiGatewayService(LokahitaProperties props, WebClient.Builder builder) {
        this.client = builder.baseUrl(props.getAi().getBaseUrl()).build();
        this.timeout = Duration.ofMillis(props.getAi().getTimeoutMs());
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> post(String path, Object body) {
        return client.post()
            .uri(path)
            .bodyValue(body)
            .retrieve()
            .bodyToMono(Map.class)
            .timeout(timeout)
            .map(m -> (Map<String, Object>) m)
            .block();
    }

    /** Step 2A — regex + fuzzy bank-name match + OCR pre-screen. */
    public Map<String, Object> verifyDocument(Map<String, Object> payload) {
        return post("/ai/verify-document", payload);
    }

    /** Step 2B — plain text to structured need + 384-dim embedding. */
    public Map<String, Object> extractNeed(String rawText) {
        return post("/ai/extract", Map.of("rawText", rawText));
    }

    /** Step 2C — the full retrieval pipeline and Gemini response synthesis. */
    public Map<String, Object> matchSearch(Map<String, Object> query) {
        return post("/ai/match-search", query);
    }

    /** Predicts fulfilment probability and flags at-risk appeals via Random Forest. */
    public Map<String, Object> predictFulfilment(Map<String, Object> need) {
        return post("/ai/predict-fulfilment", need);
    }

    /** Keeps the FAISS index in sync whenever a need is published. */
    public Map<String, Object> indexNeed(Map<String, Object> need) {
        return post("/ai/index", need);
    }

    /** Full reindex: every open need is pushed in one bulk call. */
    public Map<String, Object> bulkIndex(java.util.List<Map<String, Object>> needsForIndex) {
        return post("/ai/index/bulk", needsForIndex);
    }

    /** Asks the service to rebuild its index straight from PostgreSQL. */
    public Map<String, Object> hydrate() {
        return post("/ai/index/hydrate", Map.of());
    }
}
