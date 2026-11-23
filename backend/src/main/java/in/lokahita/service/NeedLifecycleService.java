package in.lokahita.service;

import in.lokahita.config.LokahitaProperties;
import in.lokahita.domain.Enums;
import in.lokahita.domain.Need;
import in.lokahita.domain.Ngo;
import in.lokahita.repository.Repositories.NeedRepository;
import in.lokahita.repository.Repositories.NgoRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Module 3.2 — the need lifecycle engine. */
@Service
public class NeedLifecycleService {

    private final NeedRepository needs;
    private final NgoRepository ngos;
    private final AiGatewayService ai;
    private final LokahitaProperties props;

    public NeedLifecycleService(NeedRepository needs, NgoRepository ngos,
                                AiGatewayService ai, LokahitaProperties props) {
        this.needs = needs;
        this.ngos = ngos;
        this.ai = ai;
        this.props = props;
    }

    /** Parse a plain-text post into a structured preview without persisting. */
    public Map<String, Object> preview(String rawText) {
        if (rawText == null || rawText.trim().length() < 12) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                "Describe the need in at least 12 characters");
        }
        return ai.extractNeed(rawText.trim());
    }

    /** Publish: DRAFT -> OPEN, then push the vector into the FAISS index. */
    @Transactional
    @SuppressWarnings("unchecked")
    public Need publish(UUID ngoId, Map<String, Object> body) {
        Ngo ngo = ngos.findById(ngoId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "NGO not found"));

        Enums.NeedCategory category = Enums.NeedCategory.valueOf(String.valueOf(body.get("category")));
        WorkflowGuards.assertFundsAllowed(ngo.isVerified(), category);

        Need need = new Need();
        need.setNgoId(ngo.getId());
        need.setTitle(String.valueOf(body.get("title")));
        need.setRawText(String.valueOf(body.get("rawText")));
        need.setCategory(category);
        need.setUrgency(Enums.Urgency.valueOf(String.valueOf(body.getOrDefault("urgency", "MEDIUM"))));
        need.setQuantityRequired(((Number) body.get("quantity")).intValue());
        need.setUnit(String.valueOf(body.getOrDefault("unit", "unit")));
        need.setLocationCity(String.valueOf(body.getOrDefault("locationCity", ngo.getCity())));
        need.setLat(ngo.getLat());
        need.setLng(ngo.getLng());
        need.setRequiredSkills((List<String>) body.getOrDefault("requiredSkills", List.of()));
        int deadlineDays = body.get("deadlineDays") == null ? 14 : ((Number) body.get("deadlineDays")).intValue();
        need.setDeadline(OffsetDateTime.now().plusDays(Math.max(1, Math.min(120, deadlineDays))));

        WorkflowGuards.assertNeedTransition(Enums.NeedStatus.DRAFT, Enums.NeedStatus.OPEN);
        need.setStatus(Enums.NeedStatus.OPEN);

        Need saved = needs.save(need);

        Map<String, Object> indexed = ai.indexNeed(Map.of(
            "id", saved.getId().toString(),
            "title", saved.getTitle(),
            "rawText", saved.getRawText(),
            "category", saved.getCategory().name(),
            "locationCity", saved.getLocationCity(),
            "unit", saved.getUnit(),
            "requiredSkills", saved.getRequiredSkills() != null ? saved.getRequiredSkills() : List.of()
        ));
        if (indexed != null && indexed.get("embedding") instanceof List<?> vector) {
            float[] embedding = new float[vector.size()];
            for (int i = 0; i < vector.size(); i++) embedding[i] = ((Number) vector.get(i)).floatValue();
            saved.setEmbedding(embedding);
            saved = needs.save(saved);
        }
        return saved;
    }

    /**
     * Roll quantity forward after a successful contribution.
     * At 100% the need moves FULFILLED -> PROOF_PENDING and the proof timer starts.
     */
    @Transactional
    public Need applyFulfilment(Need need, int units, int amountInPaise) {
        int updated = Math.min(need.getQuantityRequired(), need.getQuantityFulfilled() + units);
        need.setQuantityFulfilled(updated);
        need.setRaisedInPaise(need.getRaisedInPaise() + amountInPaise);

        if (updated >= need.getQuantityRequired()) {
            WorkflowGuards.assertNeedTransition(need.getStatus(), Enums.NeedStatus.PROOF_PENDING);
            need.setStatus(Enums.NeedStatus.PROOF_PENDING);
            need.setProofDueAt(OffsetDateTime.now().plusDays(props.getProof().getWindowDays()));
        } else if (updated > 0 && need.getStatus() == Enums.NeedStatus.OPEN) {
            WorkflowGuards.assertNeedTransition(Enums.NeedStatus.OPEN, Enums.NeedStatus.PARTIALLY_FULFILLED);
            need.setStatus(Enums.NeedStatus.PARTIALLY_FULFILLED);
        }
        return needs.save(need);
    }

    /** Utilization proof: PROOF_PENDING -> CLOSED_VERIFIED. */
    @Transactional
    public Need submitProof(UUID needId, List<String> invoices, List<String> photos) {
        if (invoices == null || invoices.isEmpty() || photos == null || photos.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                "At least one invoice and one distribution photo are required");
        }
        Need need = needs.findById(needId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Need not found"));

        if (need.getStatus() == Enums.NeedStatus.FULFILLED) {
            WorkflowGuards.assertNeedTransition(Enums.NeedStatus.FULFILLED, Enums.NeedStatus.PROOF_PENDING);
            need.setStatus(Enums.NeedStatus.PROOF_PENDING);
        }
        WorkflowGuards.assertNeedTransition(need.getStatus(), Enums.NeedStatus.CLOSED_VERIFIED);

        need.setProofInvoicesUrl(invoices);
        need.setProofPhotosUrl(photos);
        need.setStatus(Enums.NeedStatus.CLOSED_VERIFIED);
        return needs.save(need);
    }

    @Transactional(readOnly = true)
    public List<Need> openNeeds() {
        return needs.findOpenNeeds();
    }

    /** Push every open need into the AI service's FAISS index (bulk). */
    @Transactional(readOnly = true)
    public Map<String, Object> reindexAll() {
        List<Map<String, Object>> payloads = needs.findOpenNeeds().stream()
            .map(n -> {
                Ngo ngo = ngos.findById(n.getNgoId()).orElse(null);
                Map<String, Object> item = new HashMap<>();
                item.put("id", n.getId().toString());
                item.put("title", n.getTitle());
                item.put("rawText", n.getRawText());
                item.put("category", n.getCategory() != null ? n.getCategory().name() : "");
                item.put("urgency", n.getUrgency() != null ? n.getUrgency().name() : "MEDIUM");
                item.put("locationCity", n.getLocationCity());
                item.put("unit", n.getUnit());
                item.put("lat", n.getLat());
                item.put("lng", n.getLng());
                item.put("quantityRequired", n.getQuantityRequired());
                item.put("quantityFulfilled", n.getQuantityFulfilled());
                item.put("ngoName", ngo == null ? "" : ngo.getName());
                item.put("requiredSkills", n.getRequiredSkills() != null ? n.getRequiredSkills() : List.of());
                return item;
            })
            .toList();
        Map<String, Object> result = ai.bulkIndex(payloads);
        return result == null ? Map.of("indexed", 0, "error", "ai service unavailable") : result;
    }
}
